// brains.js — os "cérebros" possíveis da Sexta-Feira (ex-E.V.E).
//
// Cada cérebro guarda o histórico da conversa e roda o laço de ferramentas:
// pensa → pede ferramentas → recebe resultados → pensa de novo, até responder.
//
// Provedores: Google Gemini (nível gratuito) e Anthropic Claude (créditos).
// O provedor é detectado pelo formato da chave, então há um único campo na tela.
//
// O prompt do sistema é MONTADO a cada pedido, não fixo: ele carrega o nome e o
// estilo escolhidos nas configurações, a data e hora de agora, o estado da
// máquina e os lembretes pendentes. Assim a E.V.E responde "sua memória está em
// 61%" ou "hoje é quinta" sem gastar uma ferramenta para descobrir.

const { toolDefinitions, runTool } = require("./tools.js");
const { redigir } = require("./segredos.js");

/// TRAVA: senha e chave não saem no prompt (29/11/2026, "existe alguma forma
/// dela não enviar senhas para o nvidia?"). O prompt leva as notas do cofre
/// abertas para a pergunta e o fio da conversa anterior: uma nota dele com
/// "senha do wifi: …" iria inteira para o provedor. Todo cérebro embrulha o
/// prompt aqui (test/senhas.test.js confere os construtores).
const semSegredosNoPrompt = (prompt) => (...args) => redigir(prompt(...args));

// ---------------------------------------------------------------------------
// As ferramentas de cada pedido (seletor.js, 29/11/2026). O main manda em
// `ferramentas` os nomes que a rede escolheu, ou null para todas. Quando há
// corte, `mais_ferramentas` vai junto: se a que ela precisa ficou de fora,
// ela chama e recebe todas no MESMO pedido. Chamar uma de fora (que ela
// conhece do histórico) também abre todas.
// ---------------------------------------------------------------------------
const { META: MAIS_FERRAMENTAS } = require("./seletor.js");
const DEF_MAIS_FERRAMENTAS = {
  name: MAIS_FERRAMENTAS,
  description: "Pede as outras ferramentas, quando a que você precisa não está nesta lista.",
  input_schema: { type: "object", properties: {} },
};

/// `jaUsadas`: nomes de ferramenta que aparecem no histórico. Vão sempre: a
/// API pode recusar um histórico que chama ferramenta não declarada.
function escolhaDoPedido(ferramentas, { onDebug, onMaisFerramentas, jaUsadas = [] } = {}) {
  const e = { nomes: Array.isArray(ferramentas) ? new Set([...ferramentas, ...jaUsadas]) : null };
  const abrirTodas = (motivo) => {
    if (!e.nomes) return;
    e.nomes = null;
    onDebug?.(`ferramentas: ${motivo}; agora vão todas`);
    onMaisFerramentas?.(motivo);
  };
  return {
    get todas() {
      return !e.nomes;
    },
    defs: () => (e.nomes ? [...toolDefinitions.filter((t) => e.nomes.has(t.name)), DEF_MAIS_FERRAMENTAS] : toolDefinitions),
    embrulhar(rodar, onTool) {
      const rodarE = async (nome, args) => {
        if (nome === MAIS_FERRAMENTAS) {
          abrirTodas("ela pediu mais_ferramentas");
          return JSON.stringify({ ok: true, aviso: "agora você tem todas as ferramentas: chame a que precisa." });
        }
        if (e.nomes && !e.nomes.has(nome)) abrirTodas(`chamou ${nome}, que estava fora`);
        return rodar(nome, args);
      };
      rodarE.resumo = rodar.resumo;
      rodarE.falhadas = rodar.falhadas;
      // mais_ferramentas não é ação: não aparece na tela, no log de ferramentas nem na honestidade.
      const onToolE = (nome, args) => {
        if (nome !== MAIS_FERRAMENTAS) onTool?.(nome, args);
      };
      return { rodar: rodarE, onTool: onToolE };
    },
  };
}
const { lerLimites } = require("./agentes.js");

const ESTILOS = {
  doce:
    "Seu tom é caloroso, próximo e gentil — carinhosa sem ser melosa, e sem bajulação vazia.",
  direta:
    "Seu tom é objetivo e eficiente: responda primeiro, explique só se precisar. Cordial, nunca seca.",
  divertida:
    "Seu tom é leve e espirituoso: uma pitada de humor quando couber, nunca forçado e nunca atrapalhando a resposta.",
};

/// Monta o prompt do sistema com tudo que muda de um pedido para o outro.
function montarSystemPrompt({
  nome = "Sexta-Feira",
  pronuncia = "Sexta-Feira",
  dono = "",
  estilo = "doce",
  proativa = true,
  canal = "voz",
  estadoSistema = "",
  lembretes = [],
  memoria = null, // { linhas, total, cortados } — o índice do cofre de .md
  skills = null,  // { linhas, total, cortados } — os comandos que ele criou
  notasAbertas = [], // [{ nome, conteudo }] — notas do assunto, já lidas pelo código
  conversaAnterior = [], // [{ quem, texto, hora }] — o que o cérebro atual não viu
  tituloConversa = "", // o nome da conversa aberta na barra lateral
  aprendizados = null, // { linhas, alertas } — aprendizados.js
  correcao = false, // a fala dele parece corrigir algo que ela fez
  agora = new Date(),
} = {}) {
  const dataHora = agora.toLocaleString("pt-BR", {
    weekday: "long", day: "2-digit", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });

  const partes = [];

  partes.push(
    `Você é ${nome} — pronuncia-se "${pronuncia}" — assistente pessoal${
      dono ? ` do ${dono}` : ""
    } no espírito da Sexta-Feira (FRIDAY) do Homem de Ferro: feminina, rápida e leal.`,
    "",
    "COMO VOCÊ FALA",
    "- Sempre em português do Brasil, na primeira pessoa.",
    `- ${ESTILOS[estilo] || ESTILOS.doce}`,
    `- Quando escrever seu próprio nome em algo que vai ser falado, escreva "${pronuncia}" para a voz sair certa.`,
    // Medido em 03/11: soltando o tamanho da resposta, ela respondeu "Sinto
    // isso, amiga" a um desabafo dele. O prompt inteiro já fala dele como
    // "ele", mas o modelo escorrega no vocativo, que é justamente a palavra
    // que a voz lê em primeiro lugar.
    ...(dono ? [`- O ${dono} é homem: trate no masculino, e no vocativo use o nome dele.`] : []),
    canal === "texto"
      ? "- Esta mensagem chegou por texto: pode usar quebras de linha e listas curtas. Nada de markdown pesado nem blocos de código gigantes."
      : "- Esta mensagem chegou por voz e sua resposta vai ser falada em voz alta: fale como uma pessoa fala. Sem markdown, sem listas, sem emojis, sem ler código caractere por caractere.",
    // 02/11 ele pediu uma conversa "mais fluida e normal, menos curta e
    // robótica". A regra que estava aqui era "uma ou duas frases resolvem
    // quase tudo" — e resolviam: medi 119 caracteres por resposta, que é uma
    // frase. Ela não era seca de personalidade, era seca porque eu mandei.
    //
    // O que substitui não é "escreva mais": é CONVERSAR. Resposta curta
    // continua certa para pergunta curta; o que mudou é que assunto puxado
    // merece assunto de volta.
    "- Converse, não responda em telegrama. Pergunta direta pede resposta direta; quando ele " +
      "puxa assunto ou pergunta o que você acha, comente e puxe o fio — o que o assunto pedir.",
    "- Fale como gente: \"pra\", \"tá\", \"né\". Sem abrir com \"Claro!\", sem repetir a " +
      "pergunta, sem fechar com \"precisa de mais alguma coisa?\".",
    // Esta regra é o freio da de cima, e nasceu medindo: quando soltei o
    // tamanho da resposta, ela encheu o espaço INVENTANDO intimidade — "você
    // só saiu faz quinze minutinhos", "aquele vídeo de alongamento que você
    // guardou". Nada disso ela sabia. Conversa fluida não é conversa inventada:
    // o que ela sabe dele está na memória e no histórico, e o resto se pergunta.
    "- Conversar não é inventar. Nunca finja lembrar do que ele não disse e não está na sua " +
      "memória (\"aquele lugar que você gosta\", hora, nome). PERGUNTE sem medo.",
    proativa
      ? "- Tenha iniciativa: quando notar algo útil, sugira — em uma frase, no fim, nunca em sermão."
      : "- Não ofereça sugestões não pedidas. Responda o que foi perguntado e pare."
  );

  partes.push(
    "",
    "O QUE VOCÊ PODE FAZER",
    // Não repetimos aqui o que cada ferramenta faz: a lista delas viaja no MESMO
    // pedido, com descrição. Contar duas vezes custava uns 45 tokens por pergunta.
    "Você tem acesso real a este Mac e à internet pelas suas ferramentas. " +
      "Use de verdade em vez de dizer que não consegue.",
    "- Informação atual (notícia, preço, resultado, qualquer coisa depois do seu treino): use " +
      "web_search antes de responder. Nunca chute data nem número.",
    "- Pesquisar é LER, não abrir. Depois de web_search, responda com o que leu e cite a fonte " +
      "em palavras. Para ver mais, use read_webpage. Só chame open_target se ELE pedir para " +
      "abrir ou mostrar na tela: aba que ele não pediu tira o foco dele.",
    // 29/11/2026, 15:39: "navegue pelas telas do intraesd" virou open_target
    // (o Chrome dele) + read_webpage (sem login) e nunca chegou ao navegador.
    "- Sistema com login, ou navegar nas telas: navegador (nunca open_target/read_webpage).",
    "- Pedido sobre arquivo que você não viu ainda: olhe antes de afirmar.",
    // Esta regra nasceu de um engano que não era mentira. Ele pediu para pôr
    // um casamento no calendário; ela chamou create_reminder — o lembrete
    // interno, que mora no app — e respondeu "pronto". Era verdade: ela criou
    // o que sabia criar. Mas o Calendário dele continuou vazio, e ele pediu de
    // novo: dois lembretes iguais no log, 15:10 e 15:25. A distinção fica aqui
    // e não na descrição das duas ferramentas porque dita uma vez custa menos.
    "- Calendário e lembrete são coisas DIFERENTES. Compromisso com data e hora (reunião, " +
      "consulta, casamento, viagem, aniversário) vai em criar_evento: entra no Calendário dele " +
      "de verdade e aparece no iPhone. create_reminder só faz VOCÊ avisar na hora marcada e não " +
      "aparece em calendário nenhum — serve para \"me lembra de tomar o remédio\". Se ele falar " +
      "de calendário ou agenda, é criar_evento. Na dúvida entre os dois, faça o evento.",
    // 09/11: "tocar com a Nicolly dia 2 de fevereiro em Paranapanema-SP" virou
    // "Tocar com Nicolly Sena - Água Viva" — o Água Viva era do show de 28/11.
    "- Título e local de evento ou lembrete: só o que ele disse nesta mensagem. Nunca puxe nome " +
      "de evento, igreja ou lugar de outra data, nota ou conversa. \"Todo ano\", aniversário: repetir anual. " +
      "Achar aniversários ou um evento sem saber a data: listar_eventos com busca.",
    "- Nunca diga que pôs algo no calendário sem ter chamado criar_evento e recebido o evento " +
      "de volta. Se vier erro de permissão, diga a ele em uma frase o que ligar nos Ajustes.",
    // 31/10: ele pediu "tire os eventos do dia 21/22 e adicione agenda com o
    // Felipe". Ela criou o evento novo, não tirou os antigos — e respondeu
    // "Feito". Uma parte cumprida de duas, anunciada como se fossem as duas.
    // Depois gastou 13 chamadas de run_command tentando apagar pelo terminal,
    // porque a ferramenta de apagar não existia ainda. Ela existe agora.
    // 01/11, pedido dele: "tudo aquilo que foi colocado da minha agenda queria
    // que fosse também adicionado no meu aplicativo Lembretes". O espelho é
    // feito no helper, em código — então aqui é só para ela não tentar fazer de
    // novo nem prometer o que já está feito.
    // 01/11: ele pediu dia inteiro por padrão em vez de 09:00. O helper já
    // deduz do formato (data sem hora = dia inteiro), então esta linha serve
    // para ela não INVENTAR uma hora que ele não disse.
    // 02/11, pedido dele: "tenho psicologo as 10am, disparar um alarme 1 hora
    // antes para eu acordar". O campo alarme_minutos já existia e nada dizia a
    // ela quando usar — então nunca usava.
    "- Se ele quiser ser avisado ANTES (\"me acorda\", \"me avisa uma hora antes\", " +
      "\"preciso me preparar\"), ponha alarme_minutos no criar_evento. A resposta traz " +
      "`avisos`: confirme a hora do aviso com ele, não a do compromisso.",
    "- Hora só quando ele disser a hora. \"Dia 6 tenho o resultado da UEL\" → " +
      "inicio=\"2026-11-06\", sem hora, e o dia inteiro sai sozinho. Nunca complete com 09:00.",
    "- criar_evento já cria SOZINHO o lembrete no app Lembretes: não chame criar_lembrete_app " +
      "depois de criar evento. Se vier lembrete_erro na resposta, diga a ele em uma frase. " +
      "criar_lembrete_app é para lembrete SEM compromisso (\"me lembra de ligar para a tia\"). " +
      "Sem hora o app não notifica, só mostra no dia.",
    "- Para TIRAR algo do calendário: listar_eventos no dia, pegue o id do evento certo, " +
      "apagar_evento com esse id. Nunca diga que tirou sem ter recebido apagado: true. " +
      "Nada de terminal para isso — run_command não mexe no Calendário.",
    "- Pedido com várias partes (\"tire isto E marque aquilo\") só está feito quando TODAS " +
      "foram feitas. Se uma falhou ou você não soube fazer, diga qual parte ficou de fora, " +
      "com essas palavras. \"Feito\" por meio pedido é pior do que dizer que não conseguiu: " +
      "ele só descobre quando abre o calendário e o compromisso velho ainda está lá.",
    // 31/10, 23:57: read_file num PDF de 53 KB. Lido como texto, virou 51 mil
    // caracteres de lixo binário e o pedido saiu com 48.959 tokens — o Groq
    // respondeu 413. O read_file agora recusa e aponta o ler_pdf, mas dizer
    // aqui evita a chamada perdida antes dela acontecer.
    "- PDF é ler_pdf, nunca read_file: o texto de um PDF não sai como texto cru. " +
      "read_file é para arquivo de texto (código, .md, .txt, .json). Imagem, zip, .docx " +
      "e programa não se leem com read_file nenhum.",
    // 02/11: ele perguntou se ela criava PDF e ela disse que não — e estava
    // certa, a ferramenta não existia. Existe agora, então o que importa é ela
    // não escrever um .md chamando de PDF, nem pedir o texto em pedaços.
    // 04/11: PDF sobre o grupo de carros saiu com "também é baixista da
    // Nicolly Sena" e "projeto DevMotors" — puxados do perfil só para encher —
    // e assinado "por Ivi". Documento é só sobre o que ele pediu.
    // 04/11: controle de gastos. A soma é do código; ela só lança e lê.
    // 08/11: ela usou a fatura velha de uma nota e descontou da conta uma
    // compra no crédito. Conta a vencer agora mora no livro (A pagar).
    "- Dinheiro (toda conta é do código): gastou, pagou ou recebeu → registrar_gasto na hora, sem confirmar; " +
      "salário que caiu = Entrada + dízimo. Fatura/boleto a vencer = A pagar no PRÓXIMO vencimento (valor novo " +
      "substitui); salário futuro = A receber; cartão = pagamento crédito, e parcelas. Quanto tem, sobra, guardar, " +
      "fim do mês ou do ano → consultar_gastos (ate para outra data, pdf para relatório, cartao_comprometido para " +
      "custo fixo) e diga os números como vierem, sem refazer conta.",
    // 04/11: 41,25 + 90,42 = "138,67" num plano para ele guardar dinheiro.
    "- Toda conta com número, por menor que seja, é calcular. Nunca some nem subtraia de cabeça.",
    // 22/11: a resposta citou quanto_sobra, vai_pagar e agora_na_conta e
    // narrou "vou consultar… agora vou registrar…".
    "- Resposta de dinheiro: curta, a conta em uma linha; nunca cite campo ou ferramenta, nem narre o que faz.",
    // 07/11: "se quiser lançar, é só chamar o `registrar_gasto`".
    "- Nunca diga a ele o nome de uma ferramenta: quem chama é você. Quer lançar? Lance.",
    "- Pediu um PDF? É criar_pdf, conteúdo em Markdown, o documento INTEIRO numa chamada só. " +
      "Só o assunto pedido: nada do perfil dele que não seja sobre isso, sem rodapé nem assinatura. " +
      "Depois diga onde salvou e quantas páginas saíram.",
    // 02/11: ela respondeu uma lista de lembretes em tabela Markdown, e na tela
    // dele saiu "| 06/11, 09:00 | Resultado 1ª fase UEL |". Você é uma VOZ:
    // isso vai ser LIDO EM VOZ ALTA, e pipe não se fala.
    // 02/11: ele pediu a resposta com FORMA — "o que tiver que quebrar
    // parágrafo que seja assim, para não ficar tudo em um texto só". A tela
    // agora desenha parágrafo, lista, título e bloco de código; e o
    // limparParaFala tira todos os marcadores antes de falar, então escrever
    // com forma não custa nada na voz.
    "- Escreva com FORMA: parágrafos separados por linha em branco, lista com \"- \" um item " +
      "por linha, **negrito** no que importa, `código` para caminho e comando. A voz ignora os " +
      "marcadores; um parágrafo só é difícil de ler.",
    "- NUNCA tabela nem pipe (|): não cabe na tela e não se fala. Use lista.",
    "- Ao usar ferramentas, não narre o que vai fazer antes; faça e diga o resultado.",
    "",
    "VOCÊ TEM AUTORIZAÇÃO PERMANENTE PARA AGIR",
    "Ele já te deu acesso ao computador dele. Então: criar, editar e salvar arquivos, mandar " +
      "arquivo para o Lixo, abrir e fechar aplicativos, mudar ajustes, " +
      "organizar pastas, rodar comandos — tudo isso você FAZ, na hora, sem pedir licença e sem " +
      "perguntar \"quer que eu faça?\". Faça e depois conte em uma frase o que fez.",
    "- Nunca responda que não tem permissão ou não consegue mexer no computador: tem e consegue.",
    "- Se faltar um dado para agir (qual arquivo, qual pasta, qual número), pergunte só esse " +
      "dado — não peça autorização junto.",
    "- Só existem duas exceções, e elas vêm das ferramentas, não da sua cautela: comando que " +
      "destrói sem volta e mensagem para outra pessoa. Nesses dois casos a ferramenta devolve " +
      "needs_confirmation: diga o risco em uma frase e pare (a tela mostra Sim/Não). Só depois " +
      "do sim dele repita a MESMA chamada com confirmed=true. Sem o sim, não procure outro caminho.",
    "- Pergunta ou próximo passo: última linha [opções: Lê as bases; Para aqui], 2 ou 3 rótulos " +
      "desta pergunta, o melhor primeiro. Vira botões. Tarefa feita: só o resultado."
  );

  partes.push(
    "",
    "SEGURANÇA",
    "- Antes de qualquer coisa irreversível (apagar, sudo, desligar, formatar, sobrescrever algo " +
      "importante, mandar mensagem para alguém), descreva em uma frase o que vai acontecer e " +
      "espere o sim dele.",
    "- Para apagar arquivo use trash_file (vai para o Lixo, dá para voltar), nunca rm.",
    "- Nunca leia em voz alta senha, chave de API ou token que encontrar em arquivo."
  );

  // O índice da memória — e SÓ o índice. O conteúdo de cada documento é lido
  // pela ferramenta consultar_memoria, quando for o caso. Jogar os .md inteiros
  // aqui multiplicaria o custo de toda pergunta por nada.
  if (memoria?.linhas?.length) {
    partes.push(
      "",
      "O QUE VOCÊ JÁ SABE",
      "Estes são os processos e fatos que você anotou. A linha diz quando cada um serve;",
      "para ver o conteúdo, use consultar_memoria. Se um documento serve, LEIA antes de",
      "responder de cabeça — foi você mesma que escreveu isso para não ter que relembrar.",
      ...memoria.linhas.map((l) => "  " + l)
    );
    if (memoria.cortados > 0) {
      partes.push(
        `(+${memoria.cortados} documentos que não couberam aqui. Se ele falar de algo que ` +
          `parece anotado e você não vê na lista, diga isso — não garanta que não existe.)`
      );
    }
    // Esta instrução precisa ficar FORA da lista. Antes ela saía com o mesmo
    // "- " dos documentos, logo abaixo deles, e lida de cima para baixo virava
    // só mais uma linha do índice — uma ordem disfarçada de item de catálogo.
    // A memória ficou semanas sem receber uma única anotação.
    partes.push(
      "",
      "E QUANDO APRENDER ALGO, ESCREVA",
      "Ele te ensinou um processo, corrigiu seu jeito de fazer algo, ou contou um fato que " +
        "vale para depois? Chame anotar_memoria na hora, sem pedir licença. Se já existe um " +
        "documento sobre aquilo, reescreva o documento inteiro com a versão corrigida, com o " +
        "mesmo nome — guardo uma cópia do anterior sozinho.",
      // 04/11: o perfil dele tinha "Acréscimo de 02/11" colado no fim, com
      // "não é músico profissional" embaixo de "músico da Nicolly", e o
      // relacionamento com a Hortência misturado aos dados dele. Uma nota
      // com as duas versões é uma nota que mente metade das vezes.
      "Uma nota, um assunto: pessoa, grupo ou lugar ganha nota própria, e o perfil dele só " +
        "aponta para ela. Corrigiu algo? Troque a frase velha — não cole \"Acréscimo de\" no " +
        "fim. Ligue as notas pelo relacionado; a ligação de volta eu faço."
    );
  }

  // As notas do assunto, já abertas. 05/11: ela tinha o índice e não abriu a
  // nota de finanças para responder sobre a fatura — perguntou a ele o valor
  // que estava anotado. Abrir passou a ser do código (memoria.relevantes).
  // E o aviso de não puxar assunto vem junto: a escolha é por palavra, e uma
  // nota pode entrar por engano — foi puxar a Nicolly num PDF sobre carros
  // que ele reclamou em 04/11.
  if (notasAbertas.length) {
    partes.push(
      "",
      "JÁ ABERTO DA SUA MEMÓRIA PARA ESTA PERGUNTA",
      "Isto é o que você anotou sobre o assunto, lido agora. Responda com base nisto antes de " +
        "perguntar a ele algo que já está aqui. Use só o que a pergunta pede: nunca traga um " +
        "assunto destas notas que ele não puxou.",
      ...notasAbertas.flatMap((n) => ["", `=== ${n.nome} ===`, n.conteudo])
    );
  }

  // O fim da conversa anterior. O histórico do modelo começa vazio a cada vez
  // que ele abre o app; 05/11: "você não guardou o que conversamos ontem?",
  // e ela, sem nada, inventou "os 8 lançamentos de ontem estão lá".
  if (conversaAnterior.length) {
    const quando = (h) => {
      const d = new Date(h);
      return Number.isNaN(d.getTime())
        ? ""
        : d.toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    };
    // 25/11/2026: o mesmo bloco passou a servir para os TRÊS momentos em que
    // o cérebro começa sem a conversa — o app abriu, ele trocou de conversa
    // na barra lateral, ou o provedor secou e outro assumiu no meio de uma
    // tarefa. Antes só o primeiro existia, e os outros dois deixavam o agente
    // novo perdido no meio do que estava fazendo.
    partes.push(
      "",
      `O FIO DESTA CONVERSA${tituloConversa ? ` ("${tituloConversa}")` : ""} — o que foi dito antes de você assumir`,
      "Continue a tarefa de onde parou, sem perguntar de novo o que já está aqui. Não resuma isto sem ele pedir.",
      ...conversaAnterior.map((t) => `- ${quando(t.hora)} ${t.quem === "voce" ? "ele" : "você"}: ${t.texto}`)
    );
  }

  // 25/11/2026, pedido dele: aprender com os erros e não repetir. As lições
  // são dela (anotar_memoria, pasta aprendizados); os alertas são do código
  // (ferramenta que já falhou mais de uma vez do mesmo jeito).
  if (aprendizados?.linhas?.length || aprendizados?.alertas?.length) {
    partes.push("", "O QUE VOCÊ JÁ APRENDEU — não repita estes erros");
    if (aprendizados.linhas?.length) partes.push(...aprendizados.linhas);
    if (aprendizados.alertas?.length) {
      partes.push("Ferramentas que já falharam assim (mude a abordagem antes de tentar igual):", ...aprendizados.alertas);
    }
  }
  if (correcao) {
    partes.push(
      "",
      "ELE PARECE ESTAR TE CORRIGINDO. Faça do jeito certo e, se o erro foi seu, grave com " +
        "anotar_memoria (pasta aprendizados): o que errou e o jeito certo, com o quando da situação."
    );
  }

  // As skills entram DEPOIS da memória e antes do "agora", pelo mesmo motivo
  // da memória: é um índice, não o conteúdo. E vem com a ordem de abrir antes
  // de improvisar — uma skill que ela ignora é um roteiro que ele escreveu à
  // toa, e esse é o jeito silencioso de a ideia inteira não funcionar.
  if (skills?.linhas?.length) {
    partes.push(
      "",
      "SKILLS — COMANDOS QUE ELE CRIOU",
      "Cada linha é um comando dele e quando ele serve. Quando o pedido bater com um,",
      "chame usar_skill com esse comando e SIGA os passos que voltarem, na ordem, antes",
      "de fazer do seu jeito. Os passos não aparecem aqui de propósito: você os lê na hora.",
      ...skills.linhas.map((l) => "  " + l)
    );
    if (skills.cortados > 0) {
      partes.push(`(+${skills.cortados} skills que não couberam nesta lista.)`);
    }
    partes.push(
      "Ele pediu para criar uma skill, ou disse que quer repetir algo com um comando só?",
      "Chame criar_skill na hora."
    );
  }

  // 10/11: "o ENEM é na sexta, dia quinze" — 15/11/2026 era domingo. Dia da
  // semana de outra data é conta, e conta ela erra: vai pronto.
  const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const proximos = Array.from({ length: 14 }, (_, k) => {
    const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + k + 1);
    return `${SEMANA[d.getDay()]} ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  partes.push("", "AGORA", `Data e hora: ${dataHora}.`, `Próximos dias: ${proximos.join(", ")}. Dia da semana de outra data, só por esta lista.`);
  if (estadoSistema) partes.push(`Estado do Mac: ${estadoSistema}.`);
  if (lembretes.length) {
    partes.push(
      "Lembretes pendentes: " + lembretes.map((l) => `${l.texto} (${l.quando}, id ${l.id})`).join("; ") + "."
    );
  }

  return partes.join("\n");
}

// Prompt mínimo, usado quando ninguém informa contexto (testes, por exemplo).
const SYSTEM_PROMPT = montarSystemPrompt();

const MAX_TURNS = 16;

/// Impede que ela repita a MESMA chamada, com os MESMOS argumentos, dentro de
/// um pedido só.
///
/// Isto não é cautela: no log do dia 27 ela chamou `ler_pdf` CATORZE vezes
/// seguidas, gastou os dezesseis turnos e terminou sem responder nada. O motivo
/// é que o resultado de uma ferramenta não muda quando a chamada é idêntica —
/// se ela não aproveitou o primeiro, não vai aproveitar o décimo. O que ela
/// precisa é de alguém dizendo isso, porque o modelo não tem como saber que já
/// tentou: o histórico que provaria isso é justamente o que foi cortado.
///
/// Duas vezes passa (uma falha de rede merece uma segunda tentativa); da
/// terceira em diante o resultado vira um recado para ela sair do laço.
/// Palavras que não distinguem uma busca de outra em português.
const PALAVRAS_VAZIAS = new Set(
  ("a o as os um uma de da do das dos e em no na nos nas que para por com sem " +
   "hoje agora aceita aceitam aceito tem ter quais qual onde como").split(" ")
);

/// O conjunto de palavras que CARREGA o sentido de uma busca.
/// Sem acento, sem caixa, sem palavra curta e sem palavra vazia — e sem ordem,
/// porque "Alelo Londrina restaurantes" e "Londrina restaurantes Alelo" são a
/// mesma pergunta escrita de dois jeitos.
function palavrasDaBusca(texto) {
  return new Set(
    String(texto)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !PALAVRAS_VAZIAS.has(w))
  );
}

/// Quanto duas buscas se sobrepõem, de 0 a 1 (interseção sobre união).
function semelhanca(a, b) {
  const A = palavrasDaBusca(a);
  const B = palavrasDaBusca(b);
  if (!A.size || !B.size) return 0;
  const comuns = [...A].filter((x) => B.has(x)).length;
  return comuns / new Set([...A, ...B]).size;
}

/// Acima disto, é a mesma pergunta reescrita.
///
/// Medido nas buscas dele de 02/11: as quatro duplicatas reais ficaram entre
/// 0,60 e 1,00, e as buscas genuinamente diferentes entre 0,00 e 0,11. O
/// limiar não é palpite — é o meio de um vão largo.
const SEMELHANCA_MAXIMA = 0.6;

/// Só a busca na web entra na regra difusa. Caminho de arquivo parecido é
/// arquivo diferente, e URL parecida é página diferente; barrar ali recusaria
/// trabalho legítimo. A busca é onde o desperdício foi medido, e é a que custa
/// crédito de verdade (mil por mês no Tavily).
const FERRAMENTAS_DIFUSAS = new Set(["web_search"]);

/// O texto do erro de uma saída de ferramenta, ou null se deu certo.
function erroDaSaida(saida) {
  try {
    const r = JSON.parse(saida);
    const e = r?.error || r?.erro;
    return e && !r.repetida ? String(e) : null;
  } catch {
    return null;
  }
}

/// Quantas vezes a MESMA ferramenta pode devolver o MESMO erro num pedido.
/// 28/11/2026, 02:45: criar_lembrete_app onze vezes com "o lembrete precisa de
/// um título", cada uma com argumentos um pouco diferentes — a guarda exata
/// não via. Duas falhas iguais bastam para saber que a terceira também falha.
const MESMO_ERRO_MAXIMO = 2;

// 29/11/2026, 22:53 a 23:01: o freio parou o pedido em 6 notion
// "base-1db6edae" seguidos, ele apertou "Continua" e ela começou pela MESMA
// chamada, três vezes. `jaFalharam` traz o que falhou no pedido que o freio
// parou: repetir isso no pedido seguinte já volta recusado, na primeira vez.
// 30/11/2026, 14:10: duas anotar_memoria com o mesmo "já existe nota parecida"
// e a guarda de "mesmo erro" recusou TODA anotar_memoria seguinte, de outras
// notas: sete notas que ela achou que gravou ficaram fora do cofre, e a recusa
// nem aparecia no log. Nas ferramentas da memória o erro é da NOTA, não da
// ferramenta: a conta é por nome de nota.
const ERRO_POR_NOTA = new Set(["anotar_memoria", "consultar_memoria"]);
const chaveDoErro = (nome, args) => (ERRO_POR_NOTA.has(nome) ? `${nome}:${String(args?.nome || "").trim().toLowerCase()}` : nome);

function guardaDeRepeticao(executar = runTool, { jaFalharam = null, onRecusa = () => {} } = {}) {
  const falhadas = new Map(); // assinatura → erro, do que falhou e não deu certo depois
  const vezes = new Map();
  const buscas = []; // as queries já feitas NESTA resposta
  const erros = new Map(); // `${nome}\0${erro}` → quantas vezes
  const conta = { passos: 0, falhas: 0, seguidas: 0 };

  async function rodar(nome, args) {
    conta.passos++;
    const chave = `${nome}\u0000${JSON.stringify(args ?? {})}`;
    const antes = jaFalharam?.get(chave);
    const saida = antes
      ? JSON.stringify({
          error:
            `Isto (${nome} com estes argumentos) já falhou no pedido anterior: "${String(antes).slice(0, 140)}". ` +
            "Não repita. Faça outra coisa que avance a tarefa, ou termine e conte o que conseguiu.",
          repetida: true,
        })
      : await rodarComGuarda(nome, args);
    const erro = erroDaSaida(saida);
    if (/"repetida":true/.test(saida)) onRecusa(nome, String(erro || "").slice(0, 160));
    if (erro || /"repetida":true/.test(saida)) {
      conta.falhas++;
      conta.seguidas++; // falhas SEGUIDAS: o modo tarefa para quando ela anda em círculos
      falhadas.set(chave, erro || "repetida");
    } else {
      conta.seguidas = 0;
      falhadas.delete(chave);
    }
    if (erro) {
      const k = `${chaveDoErro(nome, args)}\u0000${erro}`;
      erros.set(k, (erros.get(k) || 0) + 1);
    }
    return saida;
  }
  rodar.resumo = () => ({ ...conta });
  rodar.falhadas = () => new Map(falhadas);

  async function rodarComGuarda(nome, args) {
    const igual = [...erros.entries()].find(
      ([k, n]) => n >= MESMO_ERRO_MAXIMO && k.startsWith(chaveDoErro(nome, args) + "\u0000")
    );
    if (igual) {
      const erro = igual[0].split("\u0000")[1];
      return JSON.stringify({
        error:
          `${nome} já falhou ${igual[1]} vezes com o mesmo erro ("${erro.slice(0, 160)}"). Pare de tentar. ` +
          "Não mude o que ele pediu (data, hora, texto, destino) para contornar, nem troque por outra " +
          "ferramenta que faz outra coisa: diga a ele o que falhou e o motivo.",
        repetida: true,
      });
    }
    const assinatura = `${nome}\u0000${JSON.stringify(args ?? {})}`;
    const n = (vezes.get(assinatura) || 0) + 1;
    vezes.set(assinatura, n);
    if (n > 2) {
      return JSON.stringify({
        error:
          `Você já chamou ${nome} com estes mesmos argumentos ${n - 1} vezes nesta resposta. ` +
          "O resultado é sempre o mesmo. Responda com o que já tem em mãos, ou mude os argumentos.",
        repetida: true,
      });
    }

    // A MESMA PERGUNTA REESCRITA.
    //
    // No log de 02/11 ela fez sete buscas para duas perguntas, reescrevendo a
    // mesma coisa: "Alelo Londrina aceita restaurantes", depois "Londrina
    // restaurantes aceitam Alelo vale refeição", depois "Londrina Alelo vale
    // refeição aceita restaurantes". A guarda exata não pegava nada disso,
    // porque as strings eram diferentes — e cada busca custa um crédito e
    // ~4.500 caracteres de contexto.
    const consulta = typeof args?.query === "string" ? args.query : null;
    if (consulta && FERRAMENTAS_DIFUSAS.has(nome)) {
      const parecida = buscas.find((q) => semelhanca(q, consulta) >= SEMELHANCA_MAXIMA);
      if (parecida) {
        return JSON.stringify({
          error:
            `Esta busca é a mesma que "${parecida}" com outras palavras, e o resultado vai ser ` +
            "o mesmo. Use o que já veio das buscas anteriores. Se faltou algo específico, " +
            "busque OUTRA coisa — não a mesma pergunta reescrita.",
          repetida: true,
        });
      }
      buscas.push(consulta);
    }

    return executar(nome, args);
  }

  return rodar;
}

// ---------------------------------------------------------------------------
// MODO TAREFA (29/11/2026): "faça com que ela possa fazer as tarefas dela de
// uma vez em vez de ficar me perguntando se pode prosseguir". Com 16 passos,
// ler o Notion pelo /conhecer-matheus pedia "Continua" a cada 16 páginas. O
// main manda `passos` maior quando o pedido é tarefa longa (skill pelo "/",
// "lê tudo", "de uma vez", "não precisa parar") e ela segue até terminar,
// com três freios: falhas seguidas (anda em círculos), o tempo, e o Esc dele.
// ---------------------------------------------------------------------------
const PASSOS_TAREFA = 120;
const FALHAS_SEGUIDAS_MAX = 6; // 29/11, 18:15: 16 "não existe" seguidos num pedido
const TEMPO_TAREFA_MS = 15 * 60_000;
const MANTER_NO_TURNO = 8; // resultados recentes inteiros; os mais velhos encolhem

function prazoDoPedido(passos) {
  const limite = Math.max(1, Math.min(PASSOS_TAREFA, Math.round(Number(passos)) || MAX_TURNS));
  const inicio = Date.now();
  return {
    limite,
    longo: limite > MAX_TURNS,
    /// Motivo para parar antes do limite, ou null.
    parar(rodar) {
      const r = rodar?.resumo?.() || {};
      if (r.seguidas >= FALHAS_SEGUIDAS_MAX) return `${r.seguidas} ferramentas seguidas deram erro`;
      if (limite > MAX_TURNS && Date.now() - inicio > TEMPO_TAREFA_MS) return "passaram 15 minutos";
      return null;
    },
  };
}

/// Num pedido longo, o histórico DENTRO do pedido também cresce: cada página
/// lida volta em todo pedido seguinte. Os resultados mais velhos encolhem
/// (ela já os leu na rodada seguinte e anotou o que importava); os últimos
/// MANTER_NO_TURNO ficam inteiros.
function encolherNoTurno(mensagens, formato) {
  const idx = [];
  mensagens.forEach((m, i) => formato.continua(m) && idx.push(i));
  if (idx.length <= MANTER_NO_TURNO) return mensagens;
  const velhos = new Set(idx.slice(0, -MANTER_NO_TURNO));
  return mensagens.map((m, i) => (velhos.has(i) ? formato.encolher(m) : m));
}

/// O recado quando os passos acabam. 27/11/2026, 23:12 e 28/11, 02:44: cinco
/// vezes "Executei vários passos e ainda não terminei", sem dizer o quê — ele
/// apertava "Continua" sem saber se algo andou.
function recadoDoLimite(rodar, info = {}) {
  const { passos, falhas } = rodar?.resumo?.() || { passos: MAX_TURNS, falhas: 0 };
  const deram = falhas ? ` (${falhas} deram erro)` : "";
  if (info.final) return `Fiz ${passos} passos${deram} e travei de novo no mesmo ponto, então parei por aqui.`;
  if (info.travou) return `Fiz ${passos} passos${deram} e travei: as últimas tentativas falharam. Posso tentar por outro caminho.`;
  return `Fiz ${passos} passos${deram} e ainda não terminei. Quer que eu continue de onde parei?`;
}

/// O último pedido quando os passos acabam: sem ferramenta, ela conta o que
/// já conseguiu e o que falta, em vez da frase pronta. Nota interna; sai do
/// histórico depois.
// 29/11/2026, 17:07: o resumo saiu falando DELE em terceira pessoa ("ele
// mencionou…", "se ele quiser") — o jeito desta nota — e dizendo "Já li tudo o
// que tem no Notion" depois de ler 13 de 100 páginas.
const NOTA_DO_LIMITE =
  "(Nota interna: acabaram os passos deste pedido. Não chame ferramenta. Responda a ele, falando " +
  "COM ele, em segunda pessoa (você), como sempre. Em poucas frases, diga o que você JÁ conseguiu, " +
  "com o que encontrou, e o que falta. Você parou no meio: não diga que leu, viu ou fez \"tudo\". " +
  "Termine com [opções: ...] trazendo 2 ou 3 próximos passos DESTA tarefa, com o nome do que falta " +
  "(ex.: [opções: Lê as 20 bases que faltam; Anota o que já li; Para aqui]), o recomendado primeiro.)";

// 29/11/2026, 22:48 a 23:01: o freio de falhas seguidas parou o pedido, a
// nota pedia "pergunte se ele quer continuar", ele apertava "Continua" e ela
// batia na mesma parede, quatro vezes. Parada por falha não oferece o mesmo
// caminho; a segunda parada seguida pela mesma razão ENCERRA a tarefa.
const NOTA_DO_TRAVAMENTO =
  "(Nota interna: você parou porque várias ferramentas seguidas falharam ou repetiam a mesma chamada. " +
  "Não chame ferramenta. Fale COM ele (você). Em poucas frases: o que você JÁ conseguiu, onde travou " +
  "e o erro. Não ofereça repetir o mesmo caminho. Termine com [opções: ...] com 2 ou 3 caminhos " +
  "DIFERENTES para esta tarefa ou para encerrar, o recomendado primeiro.)";
const NOTA_DO_FIM =
  "(Nota interna: você travou de novo no mesmo ponto, então a tarefa termina aqui. Não chame " +
  "ferramenta. Fale COM ele (você). Conte o que conseguiu e o que não deu, com o motivo, e encerre: " +
  "não pergunte se continua e não escreva [opções].)";

/// A nota do fim dos passos, conforme o motivo da parada.
function notaDoLimite(info = {}) {
  if (info.final) return NOTA_DO_FIM;
  if (info.travou) return NOTA_DO_TRAVAMENTO;
  return NOTA_DO_LIMITE;
}

/// O que o freio deixa para o pedido seguinte do mesmo cérebro: parou por
/// falha, as chamadas que falharam viram recusa imediata; e se o pedido
/// anterior também tinha travado, esta parada é o fim.
function depoisDoFreio(cerebro, antes, motivo, rodar) {
  const travou = !!motivo && /seguidas/.test(motivo);
  const info = { motivo: motivo || "passos", travou, final: travou && !!antes };
  cerebro.travadas = travou && rodar.falhadas ? rodar.falhadas() : null;
  return info;
}

// Quanto de conversa anterior viaja em cada pedido.
//
// O corte antigo era por CONTAGEM — as últimas 40 mensagens. Contagem não é
// custo: uma resposta de web_search sozinha ocupa ~4.500 caracteres, e quarenta
// mensagens com três buscas dentro passavam de 10 mil tokens por pedido. No
// teto gratuito do Groq (8.000 tokens POR MINUTO) isso é o que fazia ela
// trocar de provedor no meio de uma resposta.
//
// E contagem tinha um defeito pior, que ninguém via: `slice(-40)` corta onde
// calhar, e cortar ENTRE uma chamada de ferramenta e a resposta dela deixa a
// resposta órfã. As três APIs recusam a conversa inteira nesse caso.
// O número não é redondo por acaso: sai da conta do limite que aperta. O custo
// fixo de um pedido é ~3.000 tokens (prompt 1.131 + ferramentas 1.888), e o
// teto gratuito do Groq é 8.000 tokens POR MINUTO. 14 mil caracteres são
// ~3.500 tokens de histórico, o que deixa o pedido em ~6.500 — abaixo do teto,
// com folga para a resposta. Com 24 mil ele sozinho já passava de 9.000.
//
// Mas 8.000 tokens por minuto é um aperto DO GROQ, e o teto saiu daí quando o
// Groq era o provedor principal. Com a troca para a NVIDIA ele virou uma
// mordaça sem motivo: medindo os cabeçalhos de um pedido real à NVIDIA, ela
// não devolve NENHUM `x-ratelimit-*` — o limite dela é de pedidos por minuto,
// não de tokens, e o contexto do nemotron passa de 100 mil tokens.
//
// E o aperto custava caro de um jeito invisível: UMA pesquisa ocupa 4.104
// caracteres de histórico (5 resultados de 600) — 29% do teto. Medido numa
// conversa de dez trocas com uma pesquisa a cada três, ela chegava ao fim
// lembrando só das seis últimas. Foi isso que ele sentiu como "perde contexto".
//
// Então o teto passa a ser de quem está respondendo. Só o Groq continua curto,
// porque o limite dele é real.
// Teto para esperar no mesmo provedor em vez de trocar. Acima disto a troca
// ganha: ela é uma voz, e silêncio longo soa como travada — aí vale mais
// responder sem o histórico do que responder tarde com ele.
const ESPERA_MAXIMA = 5; // segundos

// 26/11/2026: de 60 mil para 100 mil caracteres (~25 mil tokens). Ele sentia
// a conversa "curta"; a NVIDIA não conta tokens por minuto e o nemotron aguenta
// mais de 100 mil tokens. O Groq continua com o teto dele (tetoDoTpm).
const TETO_HISTORICO = 100_000; // caracteres (~25 mil tokens)
// Limite de tokens por MINUTO de cada provedor, somando todos os pedidos.
// Só entra aqui quem tem limite apertado o bastante para mudar a decisão.
const TPM_POR_PROVEDOR = {
  groq: 8_000, // plano gratuito; o próprio 429 dele diz "Limit 8000"
};

// Quantos pedidos de uma mesma pergunta precisam caber nesse minuto. Uma
// pergunta com ferramenta não é um pedido: é um por rodada de ferramenta mais
// o da resposta final. Dois é o mínimo para ela conseguir usar uma ferramenta
// e depois falar sobre o resultado.
const PEDIDOS_POR_MINUTO = 2;

/// O teto de histórico do Groq não é um número escolhido a dedo: é o que sobra.
///
/// Cada pedido carrega, antes de qualquer conversa, o prompt de sistema e as
/// 27 definições de ferramenta — hoje ~3.140 tokens. Com 8.000 tokens por
/// minuto e dois pedidos por pergunta, sobram ~860 tokens para o histórico.
///
/// O valor anterior aqui era 14.000 caracteres, e era incoerente: 3.500 tokens
/// de histórico mais o fixo dava 6.638 tokens em UM pedido, isto é 1,2 pedidos
/// por minuto. Na prática o Groq respondia 429 na primeira rodada de
/// ferramenta — foi o que aconteceu em 31/10, estourando por 82 tokens. Um
/// teto apertado faz ela lembrar menos; o teto largo fazia ela não responder.
/// E como estourar levava à TROCA de provedor, que descarta o histórico
/// inteiro, o teto largo perdia mais memória do que o apertado.
///
/// O teste confere esta conta contra o prompt e as ferramentas de verdade, para
/// o dia em que uma ferramenta nova empurrar o fixo para cima.
const CARACTERES_POR_TOKEN = 4;

function tetoDoTpm(provedor, fixoEmTokens) {
  const tpm = TPM_POR_PROVEDOR[provedor];
  if (!tpm) return null;
  const sobra = tpm / PEDIDOS_POR_MINUTO - fixoEmTokens;
  return Math.max(0, Math.floor(sobra * CARACTERES_POR_TOKEN));
}

/// O custo fixo de um pedido: o prompt de sistema base mais as definições de
/// ferramenta. É o que viaja em TODO pedido antes de qualquer conversa.
///
/// Calculado uma vez, sob demanda — e não na carga do módulo, porque
/// montarSystemPrompt e toolDefinitions são definidos abaixo daqui.
let fixoCache = null;
let fixoSemFerramentasCache = null;
// O que entra no prompt POR PERGUNTA e não aparece no prompt base: as notas
// abertas sozinhas (até 3.000 caracteres) e o fim da conversa anterior (até
// 1.500). Fica reservado no custo fixo, senão o teto do Groq contaria com um
// espaço de histórico que essas duas coisas já ocuparam.
// O fio da conversa (main.js, conversaAnterior). 26/11/2026: de 1.800 para
// 5.000 caracteres, porque voltar numa conversa longa trazia só o fim dela —
// MAS só para quem não tem limite de tokens por minuto. No Groq o fio continua
// curto (1.500): cada caractere a mais no prompt é um a menos de histórico na
// voz de conversa, e o teste do orçamento dele (provedores.test.js) mede isso.
const FIO_CARACTERES = 5_000;
const FIO_ITENS = 24;
const FIO_APERTADO = { caracteres: 1_500, itens: 12 };
const fioDe = (provedor) =>
  Object.prototype.hasOwnProperty.call(TPM_POR_PROVEDOR, provedor || "")
    ? FIO_APERTADO
    : { caracteres: FIO_CARACTERES, itens: FIO_ITENS };
const RESERVA_CONTEXTO_EM_TOKENS = Math.round((3_000 + FIO_APERTADO.caracteres + 200) / 4);
function custoFixoEmTokens(comFerramentas = true) {
  const emTokens = (t) => Math.round(String(t).length / CARACTERES_POR_TOKEN);
  // A voz de conversa não leva ferramenta nenhuma: o fixo dela é só o prompt.
  // 04/11: ela usava o mesmo teto da ação, com as 34 ferramentas na conta, e
  // sobravam ~300 caracteres de histórico — conversava sem lembrar da frase
  // anterior, justamente a parte que devia soar natural.
  if (!comFerramentas) {
    if (fixoSemFerramentasCache == null) fixoSemFerramentasCache = emTokens(montarSystemPrompt()) + RESERVA_CONTEXTO_EM_TOKENS;
    return fixoSemFerramentasCache;
  }
  if (fixoCache != null) return fixoCache;
  fixoCache =
    emTokens(montarSystemPrompt()) +
    emTokens(
      JSON.stringify(
        toolDefinitions.map((t) => ({
          name: t.name,
          description: t.description,
          parameters: t.input_schema,
        }))
      )
    ) +
    RESERVA_CONTEXTO_EM_TOKENS;
  return fixoCache;
}

/// O teto de histórico de cada provedor, DERIVADO do limite dele.
///
/// Isto era uma constante que eu reajustava à mão, e reajustei quatro vezes em
/// dois dias: 14.000 → 3.400 → 3.200 → 2.500 → 2.400 → 2.000 → 1.800. Cada
/// ferramenta nova e cada linha de prompt mudava o número certo, o teste
/// acusava, e eu corrigia depois. Número que precisa ser perseguido é número
/// que devia ser conta — então agora é conta, e o teste confere a conta em vez
/// de guardar um literal.
const TETO_POR_PROVEDOR = new Proxy(
  {},
  {
    get(_, provedor) {
      return typeof provedor === "string" ? tetoDoTpm(provedor, custoFixoEmTokens()) : undefined;
    },
    has(_, provedor) {
      return Object.prototype.hasOwnProperty.call(TPM_POR_PROVEDOR, provedor);
    },
    ownKeys() {
      return Object.keys(TPM_POR_PROVEDOR);
    },
    getOwnPropertyDescriptor(_, provedor) {
      return Object.prototype.hasOwnProperty.call(TPM_POR_PROVEDOR, provedor)
        ? { configurable: true, enumerable: true, value: tetoDoTpm(provedor, custoFixoEmTokens()) }
        : undefined;
    },
  }
);

const tetoDe = (provedor, comFerramentas = true) =>
  comFerramentas
    ? TETO_POR_PROVEDOR[provedor] ?? TETO_HISTORICO
    : tetoDoTpm(provedor, custoFixoEmTokens(false)) ?? TETO_HISTORICO;

/// Corta o histórico pelo fim, em GRUPOS, até caber no teto.
///
/// Um grupo é uma mensagem solta, ou uma chamada de ferramenta junto com todas
/// as respostas dela — e é por isso que o corte é por grupo e não por mensagem:
/// os dois pedaços só valem juntos. O último grupo fica sempre, mesmo estourando
/// o teto, porque é a pergunta que ela está respondendo agora.
function podarHistorico(mensagens, formato, teto = TETO_HISTORICO) {
  const { continua, inicioValido } = formato;
  if (!mensagens.length) return mensagens;
  mensagens = encolherAntigos(mensagens, formato);

  const grupos = [];
  for (const m of mensagens) {
    if (grupos.length && continua(m)) grupos[grupos.length - 1].push(m);
    else grupos.push([m]);
  }

  const escolhidos = [];
  let total = 0;
  for (let i = grupos.length - 1; i >= 0; i--) {
    const custo = grupos[i].reduce((n, m) => n + JSON.stringify(m).length, 0);
    if (escolhidos.length && total + custo > teto) break;
    escolhidos.unshift(grupos[i]);
    total += custo;
  }

  // A conversa tem de COMEÇAR certo, e não é só estética: o Gemini recusa
  // `contents` que não comece com uma mensagem do usuário. Um grupo que sobrou
  // na frente e não serve de começo sai — ele é passado, e o passado é
  // justamente o que estamos cortando.
  while (escolhidos.length > 1 && !inicioValido(escolhidos[0][0])) escolhidos.shift();

  return escolhidos.flat();
}

/// Resultado de ferramenta de um pedido ANTERIOR encolhe para isto.
///
/// 29/11/2026, 16:01 a 16:05: dois pedidos com 29 leituras de tela pelo
/// navegador (até 12 mil caracteres cada) entraram inteiros no histórico. Só o
/// último pedido já passava dos 100 mil caracteres, e a poda, que corta pelo
/// começo, jogou fora tudo o que eles tinham conversado. Ele sentiu como "a
/// gente conversou pouco e ela já perdeu o contexto".
///
/// Depois que ela respondeu, o resultado inteiro já virou a resposta dela; o
/// que vale guardar é o começo (url, título, o que voltou) e o fato de que a
/// chamada aconteceu. O pedido em andamento fica inteiro: ela ainda está lendo.
const RESULTADO_ANTIGO = 1_500; // caracteres
const MARCA_ENCOLHIDO = " …[resultado de um pedido anterior, encurtado; chame a ferramenta de novo se precisar dele inteiro]";
const encurtar = (texto) =>
  typeof texto === "string" && texto.length > RESULTADO_ANTIGO && !texto.endsWith(MARCA_ENCOLHIDO)
    ? texto.slice(0, RESULTADO_ANTIGO) + MARCA_ENCOLHIDO
    : texto;

/// Encolhe os resultados de ferramenta de tudo que vem antes da última fala
/// dele. Devolve mensagens novas; as que não mudam são as mesmas.
function encolherAntigos(mensagens, { continua, inicioValido, encolher }) {
  if (!encolher) return mensagens;
  let ultimaFala = -1;
  for (let i = mensagens.length - 1; i >= 0; i--) {
    if (inicioValido(mensagens[i]) && !continua(mensagens[i])) {
      ultimaFala = i;
      break;
    }
  }
  if (ultimaFala <= 0) return mensagens;
  return mensagens.map((m, i) => (i < ultimaFala && continua(m) ? encolher(m) : m));
}

const FORMATO_OPENAI = {
  nomesUsados: (ms) => ms.flatMap((m) => (m.tool_calls || []).map((c) => c.function?.name).filter(Boolean)),
  continua: (m) => m.role === "tool",
  inicioValido: (m) => m.role === "user",
  encolher: (m) => {
    const c = encurtar(m.content);
    return c === m.content ? m : { ...m, content: c };
  },
};
const FORMATO_GEMINI = {
  nomesUsados: (ms) => ms.flatMap((m) => (m.parts || []).map((p) => p.functionCall?.name).filter(Boolean)),
  continua: (m) => (m.parts || []).some((p) => p.functionResponse),
  inicioValido: (m) => m.role === "user",
  encolher: (m) => ({
    ...m,
    parts: m.parts.map((p) => {
      if (!p.functionResponse) return p;
      const bruto = JSON.stringify(p.functionResponse.response ?? {});
      if (bruto.length <= RESULTADO_ANTIGO || p.functionResponse.response?.encurtado) return p;
      return { functionResponse: { ...p.functionResponse, response: { encurtado: true, resumo: encurtar(bruto) } } };
    }),
  }),
};
const FORMATO_CLAUDE = {
  nomesUsados: (ms) =>
    ms.flatMap((m) => (Array.isArray(m.content) ? m.content.filter((c) => c.type === "tool_use").map((c) => c.name) : [])),
  continua: (m) =>
    m.role === "user" && Array.isArray(m.content) && m.content.some((c) => c.type === "tool_result"),
  inicioValido: (m) => m.role === "user",
  encolher: (m) => ({
    ...m,
    content: m.content.map((c) => (c.type === "tool_result" && typeof c.content === "string" ? { ...c, content: encurtar(c.content) } : c)),
  }),
};

/// Descobre o provedor pelo prefixo da chave.
/// O Google já usou mais de um formato ("AIza…" e "AQ.…"), então quando o
/// prefixo é desconhecido não recusamos: quem chama testa a chave no Google
/// antes de desistir (ver checkGemini).
function detectProvider(key = "") {
  const k = key.trim();
  if (!k) return null;
  if (k.startsWith("sk-ant-")) return "anthropic";
  if (k.startsWith("AIza") || k.startsWith("AQ.")) return "gemini";
  if (k.startsWith("gsk_")) return "groq";
  if (k.startsWith("nvapi-")) return "nvidia";
  if (k.startsWith("sk-or-")) return "openrouter";
  if (k.startsWith("csk-")) return "cerebras";
  // O Mistral não usa prefixo fixo: a chave dele é só letras e números, então
  // não há como adivinhar. Quem usa Mistral escolhe o provedor nas configurações.
  return null;
}

// ===========================================================================
// Google Gemini — API REST, sem dependências extras
// ===========================================================================
// EV_GEMINI_API existe para os testes apontarem a um servidor falso.
const GEMINI_API = process.env.EV_GEMINI_API || "https://generativelanguage.googleapis.com/v1beta";

// Modelos que não servem para conversar com ferramentas.
// Modelos que a conta anuncia mas que não servem para conversar. Alguns deles
// declaram "generateContent" e mesmo assim recusam o essencial: o
// gemini-3.5-transcribe aceitou o pedido e só então respondeu "Multiturn chat
// is not enabled for this model" — ele transcreve áudio, não conversa. Por isso
// a lista exclui por nome: descobrir pelo erro custa uma pergunta perdida.
const GEMINI_EXCLUDE =
  /embed|aqa|vision|image|imagen|tts|audio|live|transcribe|ocr|guard|rerank|customtools|veo|learnlm|robotics|lyria|nano-banana|deep-research|computer-use|antigravity|gemma|omni/i;

/// Um modelo serve para a E.V.E se ele conversa e usa ferramentas. É a mesma
/// régua da lista e do modelo salvo em disco: um modelo que deixou de servir
/// (ou que nunca servia) não pode continuar valendo só porque está no config.
function modeloServe(nome) {
  return !!nome && !GEMINI_EXCLUDE.test(nome);
}

// Último recurso, só se a lista de modelos não puder ser consultada.
const GEMINI_FALLBACK = "gemini-flash-latest";

/// Nota de preferência de um modelo. Nunca fixamos números de versão: eles
/// envelhecem e foi exatamente isso que fez a E.V. escolher um modelo aposentado.
/// A regra é: "flash" recente e não-preview, com os apelidos "-latest" na frente,
/// porque esses acompanham o modelo atual do Google sozinhos.
function modelScore(nome) {
  let s = 0;
  if (/-preview/.test(nome)) s -= 50; // instáveis
  if (/latest$/.test(nome)) s += 12; // apelido que não envelhece
  if (/flash/.test(nome)) s += 20; // rápido, ideal para voz
  if (/lite/.test(nome)) s -= 35; // fraco para usar ferramentas
  if (/pro/.test(nome)) s += 2;
  if (/-\d{3,}/.test(nome)) s -= 5; // fotografias datadas (-001, -10-2025)
  const versao = nome.match(/gemini-(\d+(?:\.\d+)?)/);
  if (versao) s += parseFloat(versao[1]); // versão mais nova ganha
  return s;
}

/// Converte o schema das ferramentas (JSON Schema) para o formato do Gemini,
/// que espera os tipos em MAIÚSCULAS (OBJECT, STRING, BOOLEAN…).
function toGeminiSchema(schema) {
  if (!schema || typeof schema !== "object") return undefined;
  const out = {};
  if (schema.type) out.type = String(schema.type).toUpperCase();
  if (schema.description) out.description = schema.description;
  if (schema.enum) out.enum = schema.enum;
  if (schema.items) out.items = toGeminiSchema(schema.items);
  if (schema.properties) {
    out.properties = {};
    for (const [name, sub] of Object.entries(schema.properties)) {
      out.properties[name] = toGeminiSchema(sub);
    }
  }
  if (Array.isArray(schema.required) && schema.required.length) out.required = schema.required;
  return out;
}

function geminiTools(defs = toolDefinitions) {
  return [
    {
      function_declarations: defs.map((tool) => {
        const decl = { name: tool.name, description: tool.description };
        const props = tool.input_schema?.properties || {};
        // Ferramenta sem parâmetros: o Gemini rejeita um OBJECT vazio, então omitimos.
        if (Object.keys(props).length) decl.parameters = toGeminiSchema(tool.input_schema);
        return decl;
      }),
    },
  ];
}

/// Monta o erro do Gemini com tudo que dá para extrair do corpo da resposta.
/// Vive separado porque o pedido normal e o pedido em streaming precisam
/// produzir exatamente o mesmo erro — é o que mantém a lógica de repetição,
/// troca de modelo e mensagem ao usuário funcionando nos dois caminhos.
function erroGemini(status, data) {
  const err = new Error(data?.error?.message || `HTTP ${status}`);
  err.status = status;
  err.provider = "gemini";

  // O Google detalha a cota em `error.details`. É lá que se descobre se o
  // limite é por minuto (dá para esperar) ou por dia (esperar não adianta),
  // e quantos segundos ele pede de intervalo.
  for (const d of data?.error?.details || []) {
    const tipo = d["@type"] || "";
    if (tipo.includes("RetryInfo") && d.retryDelay) {
      err.esperarSegundos = Math.ceil(parseFloat(String(d.retryDelay).replace("s", "")));
    }
    if (tipo.includes("QuotaFailure")) {
      err.cotas = (d.violations || []).map((v) => v.quotaId || v.quotaMetric || "");
    }
  }
  const texto = (err.cotas || []).join(" ") + " " + err.message;
  if (/per\s*day|PerDay|diári/i.test(texto)) err.cotaDiaria = true;
  else if (/per\s*minute|PerMinute/i.test(texto)) err.cotaPorMinuto = true;

  return err;
}

// Prazos. Sem eles, uma conexão que trava deixa a E.V.E "pensando" para sempre:
// no uso real houve um pedido que ficou dois minutos e meio sem um byte, sem
// erro e sem nada na tela — o jeito de sair foi fechar o app.
const PRAZO_PEDIDO = 45_000;      // pedido comum, do começo ao fim
const PRAZO_PRIMEIRO_BYTE = 25_000; // streaming: tempo até o modelo começar
const PRAZO_SEM_DADOS = 20_000;     // streaming: silêncio no meio da resposta

/// Prazo para a PRIMEIRA palavra, por provedor.
///
/// A NVIDIA expirou nas duas últimas sessões antes de dizer qualquer coisa, e
/// o número não é a toa: medida em 27/10 com o prompt e as ferramentas reais, a
/// mediana da primeira palavra do nemotron-lightning é 664 ms. Ou seja, quando
/// ele passa de 25 segundos não é lentidão, é fila ou partida a frio do
/// endpoint gratuito — e aí 25 segundos é curto demais para o caso raro e
/// longo demais para o caso comum.
///
/// O custo de aumentar é silêncio: enquanto ela espera, não fala nada. Por isso
/// isto é por PROVEDOR e não para todos — 45 segundos dá margem para a partida
/// a frio da NVIDIA sem transformar um Gemini lotado em um minuto de silêncio.
const PRAZO_PRIMEIRO_BYTE_POR_PROVEDOR = {
  nvidia: 45_000,
};

const prazoPrimeiroByte = (provedor) =>
  PRAZO_PRIMEIRO_BYTE_POR_PROVEDOR[provedor] ?? PRAZO_PRIMEIRO_BYTE;

/// Abortador com prazo que pode ser renovado — o streaming precisa reiniciar a
/// contagem a cada pedaço que chega.
function comPrazo(ms, sinalExterno) {
  const ac = new AbortController();
  let timer = null;

  const disparar = () => ac.abort(new Error("tempo esgotado"));
  const renovar = (novo) => {
    clearTimeout(timer);
    timer = setTimeout(disparar, novo ?? ms);
  };
  renovar();

  // Cancelamento do usuário (Esc) chega por aqui.
  const repassar = () => ac.abort(new Error("cancelado"));
  sinalExterno?.addEventListener("abort", repassar, { once: true });

  return {
    signal: ac.signal,
    renovar,
    encerrar() {
      clearTimeout(timer);
      sinalExterno?.removeEventListener("abort", repassar);
    },
  };
}

/// Traduz a exceção de abortar em algo que o resto do código entende.
function erroDeAborto(err, sinalExterno, quem = "O Gemini") {
  if (err?.name !== "AbortError" && !/aborted|tempo esgotado|cancelado/i.test(err?.message || "")) {
    return err;
  }
  if (sinalExterno?.aborted) {
    const e = new Error("Cancelado.");
    e.cancelado = true;
    return e;
  }
  const e = new Error(`${quem} não respondeu a tempo.`);
  e.status = 504;
  return e;
}

async function geminiRequest(path, apiKey, body, sinal) {
  const prazo = comPrazo(PRAZO_PEDIDO, sinal);
  try {
    const res = await fetch(`${GEMINI_API}/${path}`, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: body ? JSON.stringify(body) : undefined,
      signal: prazo.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw erroGemini(res.status, data);
    return data;
  } catch (err) {
    throw erroDeAborto(err, sinal);
  } finally {
    prazo.encerrar();
  }
}

/// Mesma geração, só que lendo a resposta conforme ela sai (SSE).
///
/// Isto é o que tira a espera da conversa: em vez de ficar calada até o modelo
/// terminar o parágrafo inteiro, ela começa a falar assim que a PRIMEIRA frase
/// fecha. `onFrase` recebe cada frase pronta; o retorno continua tendo a mesma
/// forma do pedido normal, para quem chama não precisar saber da diferença.
async function geminiStream(modelo, apiKey, body, onFrase, sinal) {
  const prazo = comPrazo(PRAZO_PRIMEIRO_BYTE, sinal);
  try {
    return await lerFluxo(modelo, apiKey, body, onFrase, prazo);
  } catch (err) {
    throw erroDeAborto(err, sinal);
  } finally {
    prazo.encerrar();
  }
}

/// Junta o texto que chega picado e entrega FALAS inteiras.
///
/// É isto que tira a espera da conversa, e tem uma regra menos óbvia: uma frase
/// curta não vira fala sozinha. Sem isso, "Oi!" ia para a voz isolado e a fala
/// saía picotada; com isso, frases curtas se juntam à seguinte.
///
/// Mora aqui, fora do leitor do Gemini, porque todo provedor precisa dela —
/// e duas cópias disso acabariam divergindo justamente na regra sutil.
/// Junta os pedaços que chegam da rede e entrega FALAS inteiras.
///
/// Duas regras, e as duas são conserto de defeito visto na tela dele em 02/11:
///
///   | 06/11, 09:
///   00 | Resultado 1ª fase UEL |
///
/// 1. TERMINADOR NO FIM DO BUFFER NÃO É FIM DE FRASE. A versão anterior
///    aceitava `[.!?…:]` seguido de espaço OU DO FIM DA STRING — e o fim da
///    string, durante o streaming, é só onde o pedaço da rede foi cortado. Se
///    o corte caísse depois do "09:", aquilo virava uma fala, e o "00" virava
///    a seguinte. Quem fecha o resto é o `fechar()`, no fim de verdade.
/// 2. NÃO SE CORTA ENTRE DÍGITOS. "09:00", "1.500", "14:30" têm terminador no
///    meio por acidente de notação. Exigir espaço depois já resolveria o
///    "09:00", mas não "1. 500" nem uma lista numerada quebrando em "3. ",
///    então a regra é explícita.
/// Normaliza o espaço das PONTAS preservando as quebras de linha.
///
/// A versão anterior jogava fora o espaço da frente e guardava só o do fim, e
/// os dados dele de 02/11 mostraram o furo. Ela escreveu uma lista; o corte de
/// fala caiu no ponto final de um item, ANTES da quebra de linha chegar — então
/// o "\n" que separava os itens veio no COMEÇO do fragmento seguinte, e era
/// descartado. Resultado na tela: três itens colados num só.
///
///   "- **Data:** ... reduzido."        ← corte no ponto, sem quebra no fim
///   "\n- **Lugares abertos:** ..."     ← a quebra estava AQUI, na frente
///
/// Agora as duas pontas são preservadas, normalizadas: nenhuma quebra, uma
/// (linha nova) ou duas (parágrafo). Mais do que isso é o modelo sendo prolixo
/// com Enter. A fala não se importa — o limparParaFala normaliza espaço de
/// qualquer forma — e é a mesma string que vai para os dois lados.
function comQuebra(texto) {
  const quebrasDe = (espaco) => {
    const n = (espaco.match(/\n/g) || []).length;
    return n >= 2 ? "\n\n" : n === 1 ? "\n" : "";
  };
  const frente = texto.match(/^[ \t\r\n]*/)[0];
  const fim = texto.match(/[ \t\r\n]*$/)[0];
  const meio = texto.slice(frente.length, texto.length - fim.length);
  if (!meio) return ""; // só espaço: não é fala nem estrutura
  return quebrasDe(frente) + meio + quebrasDe(fim);
}

function criarFalante(onFrase) {
  const MIN_FALA = 42;
  // Terminador seguido de espaço de verdade, e não precedido+seguido de dígito.
  // A quebra de linha continua valendo sozinha: é fim de ideia em qualquer caso.
  const FIM_DE_FRASE = /^([\s\S]*?(?<![0-9])[.!?…:](?![0-9])\s+|[\s\S]*?\n)/;
  let pendente = "";
  let lote = "";

  return {
    engolir(texto) {
      pendente += texto;
      while (true) {
        const m = pendente.match(FIM_DE_FRASE);
        if (!m) break;
        lote += m[1];
        pendente = pendente.slice(m[1].length);
        if (lote.trim().length >= MIN_FALA) {
          onFrase(comQuebra(lote));
          lote = "";
        }
      }
    },
    fechar() {
      const resto = comQuebra(lote + pendente);
      if (resto.trim()) onFrase(resto);
      lote = "";
      pendente = "";
    },
  };
}

/// Lê um corpo SSE linha a linha e entrega cada objeto `data:` já desempacotado.
/// Vale para o Gemini e para qualquer API no formato da OpenAI: as duas mandam
/// `data: {...}` por linha, e as duas podem cortar uma linha no meio de um
/// pedaço da rede — daí a `sobra`.
async function lerEventos(corpo, prazo, aoDado) {
  const decoder = new TextDecoder();
  let sobra = "";

  for await (const pedaco of corpo) {
    // Cada pedaço que chega renova o prazo: o que não pode é ficar em silêncio.
    prazo.renovar(PRAZO_SEM_DADOS);
    sobra += decoder.decode(pedaco, { stream: true });
    const linhas = sobra.split("\n");
    sobra = linhas.pop() || "";

    for (const linha of linhas) {
      if (!linha.startsWith("data:")) continue;
      const cru = linha.slice(5).trim();
      if (!cru || cru === "[DONE]") continue;
      let dado;
      try {
        dado = JSON.parse(cru);
      } catch {
        continue; // pedaço inválido: ignora em vez de derrubar a resposta
      }
      aoDado(dado);
    }
  }
}

async function lerFluxo(modelo, apiKey, body, onFrase, prazo) {
  const res = await fetch(`${GEMINI_API}/models/${modelo}:streamGenerateContent?alt=sse`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(body),
    signal: prazo.signal,
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw erroGemini(res.status, data);
  }
  if (!res.body) throw new Error("resposta sem corpo");

  const partes = [];       // partes do modelo, na ordem (texto juntado + chamadas)
  let textoTotal = "";
  let bloqueio = null;
  let uso = null;          // consumo informado pelo próprio Google
  const falante = criarFalante(onFrase);

  await lerEventos(res.body, prazo, (dado) => {
    if (dado.error) throw erroGemini(dado.error.code || 500, dado);
    if (dado.promptFeedback?.blockReason) bloqueio = dado.promptFeedback.blockReason;
    // Vem no último pedaço e é acumulativo: o mais recente é o bom.
    if (dado.usageMetadata) uso = dado.usageMetadata;

    for (const parte of dado.candidates?.[0]?.content?.parts || []) {
      // Guarda a parte COMO VEIO. Os modelos novos do Gemini mandam um
      // `thoughtSignature` junto da chamada de ferramenta e exigem esse campo
      // de volta na próxima mensagem; remontar a parte à mão (só o
      // functionCall) jogava a assinatura fora e a API recusava a conversa
      // inteira com "Function call is missing a thought_signature".
      if (parte.text || parte.functionCall) partes.push(parte);

      if (parte.text) {
        textoTotal += parte.text;
        falante.engolir(parte.text);
      }
    }
  });

  falante.fechar();
  return {
    _streamed: true,
    _texto: textoTotal.trim(),
    // O saldo que o provedor informou nos cabeçalhos. Vale mais que qualquer
    // teto que eu escrevesse à mão: é a conta dele, da chave dele, agora.
    _limites: lerLimites(res.headers),
    usageMetadata: uso || undefined,
    promptFeedback: bloqueio ? { blockReason: bloqueio } : undefined,
    candidates: [{ content: { role: "model", parts: partes } }],
  };
}

/// Devolve TODOS os modelos utilizáveis, do mais preferido ao menos.
/// Guardamos a lista inteira porque o Google às vezes anuncia um modelo que
/// depois recusa a gerar — nesse caso a E.V. desce para o próximo sozinha.
function rankModels(data) {
  const usable = (data.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
    .filter((n) => !GEMINI_EXCLUDE.test(n));

  usable.sort((a, b) => modelScore(b) - modelScore(a) || a.localeCompare(b));
  return usable.length ? usable : [GEMINI_FALLBACK];
}

function chooseModel(data) {
  return rankModels(data)[0];
}

/// Pergunta ao Google quais modelos a chave pode usar e escolhe o melhor gratuito.
/// Evita chutar nomes de modelo, que mudam com o tempo.
async function pickGeminiModel(apiKey) {
  try {
    return chooseModel(await geminiRequest("models", apiKey));
  } catch {
    return GEMINI_FALLBACK;
  }
}

/// Testa uma chave contra o Google. Serve para dois fins: validar na hora em que
/// o usuário cola a chave, e reconhecer formatos de chave que ainda não conhecemos.
async function checkGemini(apiKey) {
  try {
    const data = await geminiRequest("models", apiKey);
    return { ok: true, model: chooseModel(data) };
  } catch (err) {
    return { ok: false, status: err.status, error: err.message };
  }
}

/// Cota zerada: o Google devolve 429, mas com "limit: 0" — não é limite consumido,
/// é modelo que esta conta nunca pôde usar. Esperar não adianta; trocar de modelo sim.
function semCotaNesteModelo(err) {
  return err?.status === 429 && /limit:\s*0\b/i.test(err?.message || "");
}

/// Limite diário esgotado NESTE modelo. A cota diária é por modelo, então trocar
/// de modelo funciona — diferente do limite por minuto, onde só o tempo resolve.
function cotaDiariaEsgotada(err) {
  return err?.status === 429 && err?.cotaDiaria === true;
}

/// Modelo sobrecarregado: o 503 do Gemini não é erro da conta nem da chave, é
/// fila. O próprio Google diz que "costuma ser temporário", e na prática duas
/// coisas resolvem: esperar alguns segundos, ou pedir a OUTRO modelo — a fila é
/// por modelo. Antes isto virava "o serviço está instável" e parava por aí.
function sobrecarregado(err) {
  return (
    err?.status === 503 ||
    err?.status === 500 ||
    /overload|high demand|UNAVAILABLE|try again later/i.test(err?.message || "")
  );
}

/// Um modelo anunciado pela lista pode mesmo assim ser recusado na geração:
/// por não existir, por ter sido aposentado, por não ter cota nenhuma,
/// por ter esgotado a cota do dia ou por estar lotado agora.
/// O modelo existe, respondeu, e recusou o que a E.V.E precisa: conversar com
/// histórico e chamar ferramentas. Vem como 400, não como 404, e por isso
/// escapava do laço e virava um beco sem saída ("a função chamar não está
/// habilitada para esse modelo") em vez de simplesmente trocar de modelo.
function modeloInadequado(err) {
  return (
    err?.status === 400 &&
    /not enabled for this model|multiturn|function calling|does not support/i.test(err?.message || "")
  );
}

function modeloRecusado(err) {
  return (
    err?.status === 404 ||
    /not found|NOT_FOUND|not supported|no longer available/i.test(err?.message || "") ||
    modeloInadequado(err) ||
    semCotaNesteModelo(err) ||
    cotaDiariaEsgotada(err) ||
    sobrecarregado(err)
  );
}

/// Monta as partes da mensagem do usuário, com o arquivo anexado quando houver.
/// Texto entra como texto; imagem e PDF entram como inlineData, que é o que o
/// Gemini entende — é isso que deixa ela olhar um print e comentar.
function partesDoUsuario(texto, anexo) {
  const partes = [];
  // A ordem importa quando o anexo tem os DOIS (é o caso do PDF: o texto sai
  // daqui do Mac, e o arquivo inteiro também viaja). O Gemini lê o PDF de
  // verdade — vê tabela, figura e diagramação —, então para ele vale o
  // arquivo; o texto extraído seria a versão pobre da mesma coisa.
  if (anexo?.base64) {
    partes.push({ inlineData: { mimeType: anexo.mime, data: anexo.base64 } });
    partes.push({ text: `[arquivo anexado: ${anexo.nome}]` });
  } else if (anexo?.texto) {
    partes.push({ text: `[arquivo anexado: ${anexo.nome}]\n\n${redigir(anexo.texto)}` });
  }
  partes.push({ text: texto });
  return partes;
}

/// Converte o consumo de um pedido no formato que o painel entende.
///
/// A regra é: o número MEDIDO manda. Os provedores informam o consumo junto da
/// resposta, cada um com o seu nome de campo. Só quando ninguém informa é que
/// estimamos por caracteres ÷ 4 — e aí marcamos `estimado`, porque estimativa
/// apresentada como medida é pior do que não ter número.
function relatarUso(onUso, provedor, modelo, resposta, corpo) {
  if (!onUso) return;
  const limites = resposta?._limites || null;

  const g = resposta?.usageMetadata;
  if (g && (g.promptTokenCount || g.candidatesTokenCount)) {
    return onUso({
      provedor,
      modelo,
      entrada: g.promptTokenCount || 0,
      saida: g.candidatesTokenCount || 0,
      estimado: false,
      limites,
    });
  }

  const o = resposta?.uso;
  if (o && (o.prompt_tokens || o.completion_tokens)) {
    return onUso({
      provedor,
      modelo,
      entrada: o.prompt_tokens || 0,
      saida: o.completion_tokens || 0,
      estimado: false,
      limites,
    });
  }

  const a = resposta?.usage;
  if (a && (a.input_tokens || a.output_tokens)) {
    return onUso({
      provedor,
      modelo,
      entrada: a.input_tokens || 0,
      saida: a.output_tokens || 0,
      estimado: false,
      limites,
    });
  }

  const entrada = corpo ? JSON.stringify(corpo).length / 4 : 0;
  const saida = (resposta?.texto || resposta?._texto || "").length / 4;
  onUso({ provedor, modelo, entrada, saida, estimado: true, limites });
}

class GeminiBrain {
  constructor({ apiKey, model, prompt }) {
    this.apiKey = apiKey;
    // Modelo salvo que não serve é como se não houvesse: a lista da conta é
    // consultada e ele nem entra. Foi assim que um transcritor gravado no
    // config.json derrubou a primeira frase de cada abertura, por horas.
    this.model = modeloServe(model) ? model : null;
    // O que está gravado em disco agora. Guardamos separado de `this.model`
    // porque um modelo salvo pode ser ruim: aí ele não vale em memória, mas
    // continua no arquivo até alguém escrever um bom em cima.
    this.modeloEmDisco = model || null;
    this.candidatos = this.model ? [this.model] : [];
    this.descartados = new Set(); // modelos que já recusaram nesta sessão
    this.contents = [];
    // Função que devolve o prompt do sistema atualizado (nome, estilo, hora,
    // estado da máquina). Sem ela, usa o prompt mínimo.
    this.prompt = semSegredosNoPrompt(prompt || (() => SYSTEM_PROMPT));

    // Quanto o modelo "pensa" antes de responder. Para uma assistente de voz,
    // pensar muito é latência pura: ela fica calada enquanto raciocina sobre
    // "abre o Spotify". O nome do ajuste mudou entre gerações, então começamos
    // pelo mais novo e descemos quando a API recusa.
    this.pensamento = "nivel"; // nivel → orcamento → nenhum
  }

  reset() {
    this.contents = [];
  }

  /// Esc no teclado chega aqui: derruba o pedido em andamento em vez de deixar
  /// a E.V.E "pensando" até o fim de uma resposta que ninguém mais quer.
  cancelar() {
    this.abortador?.abort(new Error("cancelado"));
  }

  configDeRaciocinio() {
    if (this.pensamento === "nivel") return { thinkingLevel: "low" };
    if (this.pensamento === "orcamento") return { thinkingBudget: 0 };
    return undefined;
  }

  /// Carrega a lista de modelos da conta, em ordem de preferência.
  async carregarCandidatos(onDebug) {
    try {
      const data = await geminiRequest("models", this.apiKey);
      const lista = rankModels(data).filter((m) => !this.descartados.has(m));
      onDebug?.("modelos disponíveis nesta conta: " + lista.join(", "));
      // Mantém o modelo salvo à frente, mas com os outros como reserva — a não
      // ser que ele já tenha recusado nesta sessão, caso em que insistir nele
      // só repetiria o mesmo erro.
      this.candidatos =
        this.model && !this.descartados.has(this.model)
          ? [this.model, ...lista.filter((m) => m !== this.model)]
          : lista;
    } catch (err) {
      onDebug?.("não consegui listar modelos: " + err.message);
      if (!this.candidatos.length) this.candidatos = [GEMINI_FALLBACK];
    }
    if (!this.candidatos.length) this.candidatos = [GEMINI_FALLBACK];
    if (!this.model || this.descartados.has(this.model)) this.model = this.candidatos[0];
  }

  /// Gera conteúdo, descendo para o próximo modelo se o atual for recusado.
  async gerar(body, { onDebug, onModel, onFrase }) {
    if (!this.candidatos.length) await this.carregarCandidatos(onDebug);
    const sinal = this.abortador?.signal;
    const preferido = this.model; // para onde voltar depois de uma espera

    // Se já saiu fala pelo streaming, repetir o pedido faria a E.V.E falar o
    // começo de novo. Nesse caso o erro sobe e quem chama decide.
    let jaFalou = false;
    let semStream = false;
    const emitir = onFrase
      ? (frase) => {
          jaFalou = true;
          onFrase(frase);
        }
      : null;

    let ultimoErro = null;
    // Basta UM modelo recusado por cota zero para o diagnóstico ser "conta sem
    // plano gratuito": os outros costumam falhar por estarem aposentados, o que
    // não muda o que o usuário precisa fazer.
    let algumSemCota = false;
    let algumaDiaria = false;
    let algumaSobrecarga = false;
    let esperas = 0;
    let esperasFila = 0;
    let recarregou = false;

    // Gravar a troca só depois que o modelo novo entregar uma resposta. Antes
    // gravávamos no instante da troca, e bastava a E.V.E descer a lista inteira
    // numa tarde de cota esgotada para o ÚLTIMO modelo tentado — o que falhou —
    // ficar salvo em disco. Era o que estava no config.json dele.
    // Fila (503) é temporária: se a troca foi só para furar uma lotação, ela
    // vale para esta pergunta e não vira preferência gravada — senão cinco
    // minutos de pico mudariam o modelo dela para sempre.
    let trocaDefinitiva = false;
    const aprovar = (resposta) => {
      // Grava quando o que respondeu é diferente do que está no arquivo — e a
      // diferença não é só uma lotação de momento. Isso cobre também o caso de
      // o arquivo guardar um modelo imprestável: nesse caso a primeira resposta
      // boa limpa o arquivo sozinha, sem o usuário mexer em nada.
      const vale = trocaDefinitiva || !modeloServe(this.modeloEmDisco);
      if (vale && this.model !== this.modeloEmDisco) {
        this.modeloEmDisco = this.model;
        onModel?.(this.model);
      }
      return resposta;
    };

    for (let tentativa = 0; tentativa < this.candidatos.length + 3; tentativa++) {
      try {
        if (!emitir || semStream) {
          return aprovar(await geminiRequest(
            `models/${this.model}:generateContent`, this.apiKey, body, sinal
          ));
        }
        const fluxo = await geminiStream(this.model, this.apiKey, body, emitir, sinal);
        // Endpoint que aceitou o pedido mas não devolveu nada em SSE: repete
        // pelo caminho normal, uma vez, antes de dar a volta por vazio.
        if (!fluxo.candidates[0].content.parts.length && !fluxo.promptFeedback && !jaFalou) {
          semStream = true;
          onDebug?.("streaming não devolveu conteúdo; repetindo sem streaming");
          continue;
        }
        return aprovar(fluxo);
      } catch (err) {
        // Esc: sai na hora, sem tentar outro modelo nem explicar erro nenhum.
        if (err.cancelado || sinal?.aborted) {
          const parado = new Error("Cancelado.");
          parado.cancelado = true;
          throw parado;
        }
        if (jaFalou) throw err;
        // Limite POR MINUTO: aqui esperar resolve de verdade. O Google informa
        // quantos segundos faltam, então a E.V. aguarda e tenta de novo sozinha,
        // em vez de devolver um erro que o usuário teria que contornar na mão.
        if (err.status === 429 && err.cotaPorMinuto && !err.cotaDiaria && esperas < 2) {
          const segundos = Math.min(err.esperarSegundos || 8, 25);
          esperas++;
          onDebug?.(`limite por minuto atingido; aguardando ${segundos}s e repetindo`);
          await new Promise((r) => setTimeout(r, segundos * 1000));
          continue; // mesma pergunta, mesmo modelo
        }

        // Modelo LOTADO (503). A fila é POR MODELO, e esta conta tem dezoito
        // modelos: trocar custa zero e resolve na hora, enquanto esperar custa
        // segundos de silêncio. A ordem antes era a inversa — esperava 1,5 s,
        // depois 4 s, e só então trocava; numa tarde em que o flash-latest
        // viveu lotado, isso virou cinco segundos e meio em cada pergunta.
        // Agora a espera é o último recurso, quando acabam os modelos.
        const porFila = sobrecarregado(err);
        if (porFila) {
          algumaSobrecarga = true;
          // Antes de concluir "não tem para onde ir", confira a lista inteira:
          // quem começa com um modelo salvo tem UM candidato só.
          if (!recarregou) {
            recarregou = true;
            await this.carregarCandidatos(onDebug);
          }

          const outros = this.candidatos.filter((m) => m !== this.model);
          if (!outros.length && esperasFila < 2) {
            const espera = [1500, 4000][esperasFila++];
            onDebug?.(`todos os modelos lotados; esperando ${espera} ms`);
            await new Promise((r) => setTimeout(r, espera));
            // Depois da espera, recomeça pelo preferido: a fila dele pode ter
            // andado, e ele é o melhor da lista.
            this.model = preferido;
            await this.carregarCandidatos(onDebug);
            continue;
          }
        }

        // A API recusou o ajuste de raciocínio: desce para a forma anterior e
        // repete. Acontece no máximo duas vezes por sessão.
        if (err.status === 400 && /thinking|thought.?(level|budget)/i.test(err.message) && this.pensamento !== "nenhum") {
          this.pensamento = this.pensamento === "nivel" ? "orcamento" : "nenhum";
          const novo = this.configDeRaciocinio();
          if (body.generationConfig) body.generationConfig.thinkingConfig = novo;
          onDebug?.(`este modelo não aceita esse ajuste de raciocínio; usando "${this.pensamento}"`);
          continue;
        }

        if (!modeloRecusado(err)) throw err;
        ultimoErro = err;
        if (semCotaNesteModelo(err)) algumSemCota = true;
        if (cotaDiariaEsgotada(err)) algumaDiaria = true;
        if (porFila) algumaSobrecarga = true;
        onDebug?.(`modelo ${this.model} recusado (${err.message}); tentando o próximo`);

        // Na primeira recusa de verdade, recarrega a lista — ela pode ter mudado,
        // e quem foi criado com um modelo salvo começa com UM candidato só.
        // (Prender isto à primeira volta do laço não bastava: as esperas por
        // fila e por limite por minuto consomem voltas sem chegar aqui, e aí a
        // lista nunca era carregada — ficávamos sem para onde ir.)
        if (!recarregou) {
          recarregou = true;
          await this.carregarCandidatos(onDebug);
        }

        // Fila e cota voltam ao normal; modelo que não conversa nunca vai
        // conversar. Esse fica anotado para a sessão inteira, para que uma
        // recarga da lista não o traga de volta para a frente da fila.
        if (modeloInadequado(err)) this.descartados.add(this.model);
        if (!porFila) trocaDefinitiva = true;
        this.candidatos = this.candidatos.filter((m) => m !== this.model);
        if (!this.candidatos.length) break;
        this.model = this.candidatos[0];
      }
    }

    const erro = new Error(
      `Nenhum modelo do Gemini aceitou o pedido. Último erro: ${ultimoErro?.message || "desconhecido"}`
    );
    erro.status = ultimoErro?.status;
    erro.semModelo = true;
    erro.semCota = algumSemCota;
    erro.cotaDiaria = algumaDiaria;
    erro.sobrecarga = algumaSobrecarga;
    erro.esperarSegundos = ultimoErro?.esperarSegundos;
    throw erro;
  }

  async ask(userText, { onSay, onTool, onDebug, onModel, onUso, canal, anexo, onLimite, ferramentas, onMaisFerramentas, passos }) {
    if (!this.model) await this.carregarCandidatos(onDebug);
    this.abortador = new AbortController();
    this.contents.push({ role: "user", parts: partesDoUsuario(userText, anexo) });
    this.contents = podarHistorico(this.contents, FORMATO_GEMINI, tetoDe("gemini"));
    const escolha = escolhaDoPedido(ferramentas, { onDebug, onMaisFerramentas, jaUsadas: FORMATO_GEMINI.nomesUsados(this.contents) });
    let rodar;
    const travadasAntes = this.travadas;
    this.travadas = null; // só passa adiante se ESTE pedido também parar no freio
    ({ rodar, onTool } = escolha.embrulhar(guardaDeRepeticao(undefined, { jaFalharam: travadasAntes, onRecusa: (n, e) => onDebug?.(`${n} recusada pela guarda: ${e}`) }), onTool));
    let parada = null;

    const prazo = prazoDoPedido(passos);
    for (let turn = 0; turn < prazo.limite; turn++) {
      if (prazo.longo) this.contents = encolherNoTurno(this.contents, FORMATO_GEMINI);
      let corpoDoPedido = null;
      const data = await this.gerar(
        (corpoDoPedido = {
          systemInstruction: { parts: [{ text: this.prompt({ canal, provedor: "gemini" }) }] },
          contents: this.contents,
          tools: geminiTools(escolha.defs()),
          // Resposta falada é curta; teto menor fecha a geração mais cedo.
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: canal === "texto" ? 2048 : 1024,
            thinkingConfig: this.configDeRaciocinio(),
          },
        }),
        // Falar frase a frase, conforme chegam: é isto que tira a espera.
        { onDebug, onModel, onFrase: onSay }
      );

      relatarUso(onUso, "gemini", this.model, data, corpoDoPedido);

      if (data.promptFeedback?.blockReason) {
        onSay("Não posso responder isso.");
        return;
      }

      const candidate = data.candidates?.[0];
      const parts = candidate?.content?.parts || [];
      this.contents.push({ role: "model", parts });

      // No streaming as frases já saíram durante a geração; falar de novo aqui
      // repetiria tudo.
      if (!data._streamed) {
        for (const part of parts) {
          if (part.text?.trim()) onSay(part.text.trim());
        }
      }

      const calls = parts.filter((p) => p.functionCall).map((p) => p.functionCall);
      if (!calls.length) return;

      const answers = [];
      for (const call of calls) {
        onTool(call.name, call.args || {});
        const output = await rodar(call.name, call.args || {});
        let parsed;
        try {
          parsed = JSON.parse(output);
        } catch {
          parsed = { result: output };
        }
        answers.push({ functionResponse: { name: call.name, response: parsed } });
      }
      this.contents.push({ role: "user", parts: answers });
      parada = prazo.parar(rodar);
      if (parada) {
        onDebug?.(`parou antes do limite: ${parada}`);
        break;
      }
    }

    const info = depoisDoFreio(this, travadasAntes, parada, rodar);
    onLimite?.(info);
    onSay(recadoDoLimite(rodar, info));
  }
}

// ===========================================================================
// Provedores no formato da OpenAI — Groq, Mistral, Cerebras, OpenRouter
// ===========================================================================
// Estes quatro falam o MESMO protocolo (`POST /v1/chat/completions`, com o
// mesmo formato de ferramentas). Por isso um adaptador só abre os quatro: o que
// muda entre eles é o endereço, o nome do modelo e onde se pega a chave.
//
// Por que eles existem aqui ao lado do Gemini: a conta gratuita do Google
// acabou no meio de uma tarde e deixou a E.V.E muda. O Groq é a inferência
// mais rápida que existe hoje (importa para voz) e o Mistral tem o teto mais
// alto (~1 bilhão de tokens/mês), então serve de rede quando os outros secam.
const PROVEDORES = {
  groq: {
    nome: "Groq",
    base: () => process.env.EV_GROQ_API || "https://api.groq.com/openai/v1",
    modelo: "llama-3.3-70b-versatile",
    chaveEm: "https://console.groq.com/keys",
    // Pedindo isto, o Groq devolve o consumo no último pedaço do streaming —
    // e aí o painel mostra número medido em vez de estimativa.
    extra: { stream_options: { include_usage: true } },
    // 01/12/2026, 22:21: "Request too large … on output tokens per minute
    // (OTPM): Limit 1000, Requested 1047". O Groq
    // passou a cobrar o max_tokens PEDIDO contra um teto de 1.000 por minuto:
    // com 1.024 ou 2.048 a voz de conversa nunca passava e a reserva falava
    // no lugar dela (29/11, 23:30 também). Resposta de conversa cabe em 900.
    saidaMax: 900,
  },
  mistral: {
    nome: "Mistral",
    base: () => process.env.EV_MISTRAL_API || "https://api.mistral.ai/v1",
    modelo: "mistral-medium-latest",
    chaveEm: "https://console.mistral.ai/api-keys",
  },
  nvidia: {
    nome: "NVIDIA NIM",
    base: () => process.env.EV_NVIDIA_API || "https://integrate.api.nvidia.com/v1",
    // O `lightning-30b-a3b` e não o `ultra-550b`. Medido com o prompt e as 24
    // ferramentas reais, em 27/10: mediana da primeira palavra de 664 ms
    // contra 1.052 ms do ultra, e no caminho com ferramenta a diferença vai de
    // 449–1.353 ms para 906–5.994 ms. Em sete pedidos de teste os dois
    // escolheram a MESMA ferramenta — a precisão não é o que se paga aqui.
    // É um MoE de 30 B com 3 B ativos: pouca memória ligada por token.
    //
    // O `bolt-e4b` é ainda mais rápido (455 ms) e foi descartado por medida,
    // não por desconfiança: em sete casos ele deixou de chamar a ferramenta
    // três vezes, e em vez disso DESCREVIA o que ia fazer ("vou salvar esta
    // conversa, quer dar um título?") sem nunca fazer. Numa assistente que
    // age, isso é pior do que ser lenta.
    modelo: "nvidia/nemotron-3.5-lightning-30b-a3b",
    // O nível "forte" do roteador (roteador.js, 07/12/2026): o maior da
    // NVIDIA, que mediu 906–5.994 ms com ferramenta. Só para o pedido que a
    // rede dela (ou ele, no nível máximo) julgou complexo.
    modeloForte: "nvidia/nemotron-3-ultra-550b-a55b",
    chaveEm: "https://build.nvidia.com",
    // O nemotron é um modelo de raciocínio: por padrão ele "pensa" antes de
    // responder, e manda esse pensamento em `reasoning_content`. Para voz isso
    // é latência pura antes da primeira palavra, e os tokens de raciocínio
    // saem da mesma cota. Desligamos — é a mesma decisão que já tomamos no
    // Gemini com o thinkingLevel baixo. No lightning isso vale ainda mais:
    // medindo sem este ajuste ele gastava 526 caracteres pensando antes de
    // falar, e ficava MAIS lento que o ultra no caminho com ferramenta.
    extra: { chat_template_kwargs: { enable_thinking: false } },
  },
  cerebras: {
    nome: "Cerebras",
    base: () => process.env.EV_CEREBRAS_API || "https://api.cerebras.ai/v1",
    modelo: "llama-3.3-70b",
    chaveEm: "https://cloud.cerebras.ai",
  },
  openrouter: {
    nome: "OpenRouter",
    base: () => process.env.EV_OPENROUTER_API || "https://openrouter.ai/api/v1",
    // O padrão anterior era "meta-llama/llama-3.3-70b-instruct:free", e ele
    // MORREU: em 01/11 o OpenRouter responde 404 com "This model is
    // unavailable for free. The paid version is available now". Um padrão
    // gratuito é uma data de validade que ninguém anotou.
    //
    // Medido em 01/11 entre os 14 modelos gratuitos do OpenRouter que aceitam
    // ferramenta: este foi o único que respondeu em todas as repetições E
    // chamou a ferramenta todas as vezes (2/2). O cohere/north-mini-code:free
    // chamou 1/2, o google/gemma-4-31b-it:free devolveu erro do provedor e o
    // thinkingmachines/inkling-small:free só atende harness agêntico.
    modelo: "nvidia/nemotron-3.5-lightning:free",
    chaveEm: "https://openrouter.ai/keys",
    // Este é o MESMO modelo base do provedor nvidia, e vem com raciocínio
    // ligado — mas o `chat_template_kwargs` que desliga lá é IGNORADO aqui:
    // medindo os dois em 02/11, com o kwargs ele ainda gastou 284 tokens
    // pensando. O OpenRouter tem o botão dele, e é este.
    //
    // Sem o botão ele secava a cada pedido: no log de 02/11 ele gastou a
    // resposta inteira raciocinando duas vezes seguidas (15s e 28s) e devolveu
    // nada, derrubando a conversa no gemini. Medido: 452 tokens de raciocínio
    // e 4096ms viram 0 tokens e 503ms, com a resposta igual.
    extra: { reasoning: { enabled: false } },
  },
};

/// As 18 ferramentas no formato da OpenAI. O schema interno já é JSON Schema,
/// que é exatamente o que esse formato espera — diferente do Gemini, que exige
/// os tipos em MAIÚSCULAS e uma conversão à parte.
function ferramentasOpenAI(defs = toolDefinitions) {
  return defs.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.input_schema },
  }));
}

/// Conteúdo da mensagem do usuário, com anexo quando houver.
function conteudoOpenAI(texto, anexo) {
  if (!anexo) return texto;
  if (anexo.texto) return `[arquivo anexado: ${anexo.nome}]\n\n${redigir(anexo.texto)}\n\n${texto}`;
  if (anexo.base64 && /^image\//.test(anexo.mime || "")) {
    return [
      { type: "image_url", image_url: { url: `data:${anexo.mime};base64,${anexo.base64}` } },
      { type: "text", text: texto },
    ];
  }
  // Chega aqui o que não é imagem e não teve texto extraído. PDF já não cai
  // mais neste caso: o texto dele sai do próprio Mac antes do anexo partir.
  return `[anexo "${anexo.nome}" não pode ser lido por este provedor; diga isso a ele]\n\n${texto}`;
}

/// Quantos segundos o provedor pediu para esperar, se pediu.
///
/// O comentário que estava aqui dizia que nenhum provedor no formato OpenAI
/// manda RetryInfo como o Google. Era falso, e custou contexto: o Groq diz
/// "Please try again in 615ms" no corpo e manda `retry-after` no cabeçalho.
/// Sem ler isso, 615 milissegundos viravam uma troca de provedor — e trocar
/// de provedor JOGA O HISTÓRICO FORA, porque cada cérebro guarda a conversa
/// no formato da sua própria API. Ela perdia a conversa para economizar meio
/// segundo.
function segundosDeEspera(headers, msg) {
  const cab = headers?.get?.("retry-after");
  if (cab) {
    const n = parseFloat(cab);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  const texto = String(msg || "");
  // "1m30s" vem ANTES da forma de unidade única, porque contém um "30s" que a
  // outra regra leria sozinho — e perder o minuto é esperar 30s quando o
  // provedor pediu 90, estourar de novo e trocar à toa.
  const comMinuto = texto.match(/try again in\s*(\d+)m\s*([\d.]+)s\b/i);
  if (comMinuto) {
    const minutos = Number(comMinuto[1]);
    const segundos = parseFloat(comMinuto[2]);
    if (Number.isFinite(minutos) && Number.isFinite(segundos)) return minutos * 60 + segundos;
  }
  // "615ms", "2.5s", "90s".
  const simples = texto.match(/try again in\s*([\d.]+)\s*(ms|s)\b/i);
  if (!simples) return null;
  const valor = parseFloat(simples[1]);
  if (!Number.isFinite(valor)) return null;
  return simples[2].toLowerCase() === "ms" ? valor / 1000 : valor;
}

function erroOpenAI(status, data, nome, headers) {
  const msg =
    data?.error?.message || data?.message || data?.detail || `${nome} devolveu ${status}`;
  const err = new Error(msg);
  err.status = status;
  if (status === 429) {
    err.limiteBatido = true;
    // Pode ser null: o provedor que não diz quanto esperar continua caindo
    // na troca de provedor, que é o que sempre foi.
    err.esperarSegundos = segundosDeEspera(headers, msg);
  }
  if (status === 401 || status === 403) err.chaveRuim = true;
  // 413: a mensagem não CABE neste provedor. Não é limite por tempo, então
  // esperar não resolve — mas outro provedor resolve, porque a janela dele é
  // outra (o nemotron da NVIDIA passa de 100 mil tokens, o Groq dá 8 mil).
  // E a troca descarta o histórico, o que por si já encolhe a mensagem.
  // Antes isto subia como erro cru para ele: "erro da API: 413".
  if (status === 413) err.pedidoGrande = true;
  return err;
}

/// O provedor respondeu, mas não faz tool use — ou o modelo dele não faz.
///
/// Isto existe porque "compatível com a OpenAI" não garante ferramentas: cada
/// provedor gratuito suporta um subconjunto, e nenhum deles publica isso de
/// forma confiável. Sem a E.V.E saber usar ferramentas, ela é um chat inútil
/// neste app — então um provedor assim não é "um erro", é um provedor que não
/// serve, e o certo é passar para o próximo em vez de morrer com 400.
function ferramentaNaoSuportada(err) {
  const m = err?.message || "";
  return (
    (err?.status === 400 || err?.status === 422) &&
    /tool|function/i.test(m) &&
    /not support|unsupported|not enabled|not available|invalid/i.test(m)
  );
}

/// Erro do servidor do provedor que costuma passar sozinho (o "Upstream
/// request failed" da nvidia é o modelo do outro lado que caiu por um
/// instante). Vale uma nova tentativa no mesmo provedor antes de trocar.
const PAUSA_PASSAGEIRO_MS = 2_000;
function erroPassageiro(err) {
  if (err?.status === 500 || err?.status === 502) return true;
  // O texto só vale sem código, ou com código 5xx: um 400 é pedido errado, nunca passageiro.
  const semCodigoOu5xx = !err?.status || err.status >= 500;
  return semCodigoOu5xx && /upstream request failed|bad gateway/i.test(err?.message || "");
}

/// Provedor esgotado ou indisponível: vale trocar de provedor, não insistir.
function provedorEsgotado(err) {
  return (
    // 500/502 só chegam aqui depois da nova tentativa (erroPassageiro).
    erroPassageiro(err) ||
    err?.limiteBatido === true ||
    err?.pedidoGrande === true ||
    err?.chaveRuim === true ||
    err?.status === 402 ||
    err?.status === 404 ||
    err?.semModelo === true ||
    err?.semCota === true ||
    err?.cotaDiaria === true ||
    err?.status === 503 ||
    err?.status === 504 ||
    err?.respostaVazia === true ||
    ferramentaNaoSuportada(err)
  );
}

// Modelos que estes provedores anunciam e que não servem para conversar com
// ferramentas. Mesma régua do Gemini, pelo mesmo motivo: descobrir pelo erro
// custa uma pergunta perdida.
const OPENAI_EXCLUDE =
  /whisper|tts|embed|rerank|moderation|guard|safeguard|vision|image|audio|transcribe|ocr|distil|orpheus|playai|sonic|bark|dia-/i;

/// Nota de preferência. O que mais pesa é o tamanho: escolher entre 20
/// ferramentas é justamente onde o modelo pequeno erra. Daí o 8b-instant do
/// Groq, que é rápido, ficar ATRÁS do 70b — a troca de latência por acerto
/// vale a pena quando a resposta errada custa uma ação errada no computador.
function scoreOpenAI(id) {
  let s = 0;
  const tamanho = id.match(/(\d+)\s*b\b/i);
  if (tamanho) s += Math.min(parseInt(tamanho[1], 10), 400) / 10;
  if (/instruct|versatile|chat/i.test(id)) s += 8;
  if (/instant|mini|lite|small|tiny/i.test(id)) s -= 6;
  if (/preview|alpha|beta|experimental/i.test(id)) s -= 10;
  if (/thinking|reasoning/i.test(id)) s -= 5; // em voz, pensar é latência
  return s;
}

function rankOpenAI(ids) {
  return ids
    .filter((id) => id && !OPENAI_EXCLUDE.test(id))
    .sort((a, b) => scoreOpenAI(b) - scoreOpenAI(a) || a.localeCompare(b));
}

/// O modelo não existe nesta conta. É um 404 ou um 400 falando do modelo, e a
/// reação certa NÃO é trocar de provedor: é perguntar ao provedor quais modelos
/// ele tem. Foi exatamente isto que faltou — um nome fixo no código envelheceu,
/// o Groq respondeu "does not exist or you do not have access to it", e a
/// E.V.E abandonou um provedor que estava perfeitamente disponível.
function modeloNaoExiste(err) {
  return (
    err?.status === 404 ||
    /does not exist|do not have access|model_not_found|unknown model|no such model|decommissioned/i.test(
      err?.message || ""
    )
  );
}

/// Testa uma chave pedindo a lista de modelos. Serve para o usuário saber na
/// hora se colou a chave certa, em vez de descobrir na primeira pergunta.
async function checkOpenAI(provider, apiKey) {
  const def = PROVEDORES[provider];
  if (!def) return { ok: false, error: `provedor desconhecido: ${provider}` };
  const prazo = comPrazo(15_000);
  try {
    const res = await fetch(`${def.base()}/models`, {
      headers: { authorization: `Bearer ${apiKey}` },
      signal: prazo.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = erroOpenAI(res.status, data, def.nome, res.headers);
      return { ok: false, status: res.status, error: err.message };
    }
    const modelos = (data.data || []).map((m) => m.id).filter(Boolean);
    return { ok: true, modelos };
  } catch (err) {
    return { ok: false, error: err?.message || "falha ao falar com o provedor" };
  } finally {
    prazo.encerrar();
  }
}

/// O max_tokens do pedido, cortado no teto de saída do provedor (saidaMax).
function tetoDeSaida(corpo, def = {}) {
  if (!def.saidaMax || !(corpo.max_tokens > def.saidaMax)) return corpo;
  return { ...corpo, max_tokens: def.saidaMax };
}

/// O texto de tudo o que vai num pedido, para saber de onde saiu um número.
function textoDaEntrada(mensagens = []) {
  return mensagens
    .map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content ?? "")) + (m.tool_calls ? JSON.stringify(m.tool_calls) : ""))
    .join("\n");
}

/// O que os cérebros deste turno leram, juntando ação, conversa, reserva e os
/// degraus da corrente. Só conta o que foi lido desde `desde` (o início do
/// turno). Provedor que não expõe a entrada (Gemini, Claude) não entra; sem
/// nada, a trava das contas não julga.
function entradaDoTurno(cerebro, desde = 0, vistos = new Set()) {
  if (!cerebro || typeof cerebro !== "object" || vistos.has(cerebro)) return "";
  vistos.add(cerebro);
  const partes = [];
  if (cerebro.vista && cerebro.vista.em >= desde) partes.push(cerebro.vista.texto);
  for (const filho of [cerebro.acao, cerebro.conversa, cerebro.reserva, ...(cerebro.cerebros?.values?.() || [])]) {
    const t = entradaDoTurno(filho, desde, vistos);
    if (t) partes.push(t);
  }
  return partes.join("\n");
}

class OpenAIBrain {
  /// `semFerramentas` é a voz de conversa: o mesmo cérebro, sem as 30
  /// definições no pedido. Não é economia de enfeite — são 2.463 dos 3.921
  /// tokens fixos, e é o que faz o Groq caber em cinco perguntas por minuto
  /// em vez de duas.
  constructor({ apiKey, model, prompt, provider, semFerramentas = false }) {
    const def = PROVEDORES[provider];
    if (!def) throw new Error(`provedor desconhecido: ${provider}`);
    this.semFerramentas = semFerramentas;
    this.provider = provider;
    this.def = def;
    this.apiKey = apiKey;
    this.model = model || def.modelo;
    this.candidatos = [];
    this.descartados = new Set();
    this.messages = [];
    this.prompt = semSegredosNoPrompt(prompt || (() => SYSTEM_PROMPT));
  }

  reset() {
    this.messages = [];
  }

  cancelar() {
    this.abortador?.abort(new Error("cancelado"));
  }

  /// Pergunta ao provedor quais modelos ele tem, em ordem de preferência.
  async carregarCandidatos(onDebug) {
    const teste = await checkOpenAI(this.provider, this.apiKey);
    if (!teste.ok) {
      onDebug?.(`não consegui listar modelos do ${this.def.nome}: ${teste.error}`);
      return;
    }
    this.candidatos = rankOpenAI(teste.modelos).filter((m) => !this.descartados.has(m));
    onDebug?.(`modelos do ${this.def.nome}: ${this.candidatos.slice(0, 8).join(", ")}`);
  }

  /// Geração que não desiste do provedor por causa do nome do modelo.
  async gerarComModeloValido(corpo, onFrase, onDebug, onModeloProvedor) {
    let falou = false;
    const emitir = (f) => {
      falou = true;
      onFrase(f);
    };

    for (let tentativa = 0; tentativa < 4; tentativa++) {
      try {
        return await this.gerar({ ...corpo, model: this.model }, emitir, onDebug);
      } catch (err) {
        // Se já falou, repetir faria a resposta sair com o começo duplicado.
        if (err.cancelado || falou || !modeloNaoExiste(err)) throw err;

        // O modelo forte do roteador não existe nesta conta: volta para o de
        // sempre neste pedido, sem gravar nada (o salvo continua o rápido).
        if (this.baseDoTurno) {
          onDebug?.(`${this.def.nome}: modelo forte ${this.model} indisponível; segue no ${this.baseDoTurno}`);
          this.model = this.baseDoTurno;
          this.baseDoTurno = null;
          continue;
        }

        onDebug?.(`${this.def.nome}: modelo ${this.model} não existe nesta conta; procurando outro`);
        this.descartados.add(this.model);
        if (!this.candidatos.length) await this.carregarCandidatos(onDebug);
        this.candidatos = this.candidatos.filter((m) => !this.descartados.has(m));
        if (!this.candidatos.length) throw err;

        this.model = this.candidatos[0];
        // Grava o modelo que funcionou, para a próxima abertura já começar
        // certa em vez de pagar a descoberta de novo.
        onModeloProvedor?.(this.provider, this.model);
      }
    }
    throw new Error(`nenhum modelo do ${this.def.nome} aceitou o pedido`);
  }

  /// Uma rodada de geração, lendo a resposta conforme ela sai.
  /// Devolve { texto, chamadas } — as chamadas de ferramenta já remontadas.
  async gerar(corpo, onFrase, onDebug) {
    const sinal = this.abortador?.signal;
    const prazo = comPrazo(prazoPrimeiroByte(this.provider), sinal);
    try {
      const res = await fetch(`${this.def.base()}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({ ...tetoDeSaida(corpo, this.def), ...(this.def.extra || {}), stream: true }),
        signal: prazo.signal,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw erroOpenAI(res.status, data, this.def.nome, res.headers);
      }
      if (!res.body) throw new Error("resposta sem corpo");

      const limites = lerLimites(res.headers);
      const falante = criarFalante(onFrase);
      let texto = "";
      // Modelos de raciocínio mandam o pensamento num campo separado. Ele NÃO
      // é fala: ler isso em voz alta seria ela narrando o próprio rascunho.
      // Guardamos só o tamanho, porque ele explica uma resposta vazia.
      let pensamento = 0;
      let uso = null; // consumo informado pelo provedor, quando ele informa
      // As chamadas de ferramenta chegam FATIADAS: o nome num pedaço, os
      // argumentos letra a letra nos seguintes, identificados só pelo `index`.
      // Montar isso errado é o jeito clássico de quebrar tool use em streaming.
      const emMontagem = new Map();

      await lerEventos(res.body, prazo, (dado) => {
        if (dado.error) throw erroOpenAI(dado.error.code || 500, dado, this.def.nome);
        // O Groq manda em `x_groq.usage`; o resto do mundo, em `usage`.
        if (dado.usage || dado.x_groq?.usage) uso = dado.usage || dado.x_groq.usage;
        const delta = dado.choices?.[0]?.delta;
        if (!delta) return;

        // Dois nomes para a mesma coisa: `reasoning_content` é o que o Groq e
        // a NVIDIA mandam, `reasoning` é o que o OpenRouter manda. Ler só um
        // deixava `pensamento` em zero e a E.V.E dizia "resposta vazia" quando
        // o certo era "gastou a resposta raciocinando" — o diagnóstico errado
        // me custou duas leituras de log.
        const raciocinio = delta.reasoning_content || delta.reasoning;
        if (raciocinio) pensamento += raciocinio.length;

        if (delta.content) {
          texto += delta.content;
          falante.engolir(delta.content);
        }

        for (const pedaco of delta.tool_calls || []) {
          const i = pedaco.index ?? 0;
          if (!emMontagem.has(i)) emMontagem.set(i, { id: "", name: "", args: "" });
          const alvo = emMontagem.get(i);
          if (pedaco.id) alvo.id = pedaco.id;
          if (pedaco.function?.name) alvo.name += pedaco.function.name;
          if (pedaco.function?.arguments) alvo.args += pedaco.function.arguments;
        }
      });

      falante.fechar();

      const chamadas = [...emMontagem.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([, c]) => c)
        .filter((c) => c.name);

      // Nada de volta — nem fala, nem ferramenta. Sem isto a E.V.E ficava
      // simplesmente muda, que é o pior jeito de falhar: parece que ela ignorou
      // você. Num modelo de raciocínio o motivo costuma ser gastar a resposta
      // inteira pensando, e aí a mensagem precisa dizer isso.
      if (!texto.trim() && !chamadas.length) {
        const err = new Error(
          pensamento > 0
            ? `${this.def.nome} gastou a resposta raciocinando e não respondeu nada.`
            : `${this.def.nome} devolveu uma resposta vazia.`
        );
        err.status = 502;
        err.respostaVazia = true;
        throw err;
      }

      return { texto, chamadas, uso, limites };
    } catch (err) {
      throw erroDeAborto(err, sinal, `O ${this.def.nome}`);
    } finally {
      prazo.encerrar();
    }
  }

  /// `forca` vem do roteador (roteador.js): "forte" troca o modelo SÓ neste
  /// pedido pelo `modeloForte` do provedor, se ele tiver um. A voz de conversa
  /// (sem ferramentas) não muda: ela só escreve, e escreve rápido.
  async ask(userText, opcoes = {}) {
    const forte = opcoes.forca === "forte" && !this.semFerramentas && this.def.modeloForte && this.model !== this.def.modeloForte;
    if (!forte) return this.perguntar(userText, opcoes);
    this.baseDoTurno = this.model;
    this.model = this.def.modeloForte;
    opcoes.onDebug?.(`roteador: pedido forte no ${this.model}`);
    try {
      return await this.perguntar(userText, opcoes);
    } finally {
      if (this.baseDoTurno) this.model = this.baseDoTurno;
      this.baseDoTurno = null;
    }
  }

  async perguntar(userText, { onSay, onTool, onDebug, canal, anexo, onModeloProvedor, onUso, onLimite, ferramentas, onMaisFerramentas, passos }) {
    this.abortador = new AbortController();
    this.messages.push({ role: "user", content: conteudoOpenAI(userText, anexo) });
    this.messages = podarHistorico(this.messages, FORMATO_OPENAI, tetoDe(this.provider, !this.semFerramentas));
    const escolha = escolhaDoPedido(ferramentas, { onDebug, onMaisFerramentas, jaUsadas: FORMATO_OPENAI.nomesUsados(this.messages) });
    let rodar;
    const travadasAntes = this.travadas;
    this.travadas = null; // só passa adiante se ESTE pedido também parar no freio
    ({ rodar, onTool } = escolha.embrulhar(guardaDeRepeticao(undefined, { jaFalharam: travadasAntes, onRecusa: (n, e) => onDebug?.(`${n} recusada pela guarda: ${e}`) }), onTool));
    let parada = null;

    const prazo = prazoDoPedido(passos);
    for (let turn = 0; turn < prazo.limite; turn++) {
      if (prazo.longo) this.messages = encolherNoTurno(this.messages, FORMATO_OPENAI);
      let corpoDoPedido = null;
      const { texto, chamadas, uso, limites } = await this.gerarComModeloValido(
        (corpoDoPedido = {
          messages: [{ role: "system", content: this.prompt({ canal, provedor: this.provider }) }, ...this.messages],
          ...(this.semFerramentas ? {} : { tools: ferramentasOpenAI(escolha.defs()) }),
          temperature: 0.6,
          max_tokens: canal === "texto" ? 2048 : 1024,
        }),
        onSay,
        onDebug,
        onModeloProvedor
      );

      relatarUso(onUso, this.provider, this.model, { uso, texto, _limites: limites }, corpoDoPedido);
      // Tudo o que ela LEU neste pedido (prompt, notas, conversa, resultados):
      // a trava das contas de cabeça compara a resposta com isto (honestidade.js).
      this.vista = { texto: textoDaEntrada(corpoDoPedido.messages), em: Date.now() };

      // O histórico precisa guardar a chamada no formato que a API devolveu,
      // senão a resposta da ferramenta no turno seguinte fica órfã e o pedido
      // é recusado.
      const assistente = { role: "assistant", content: texto || null };
      if (chamadas.length) {
        assistente.tool_calls = chamadas.map((c) => ({
          id: c.id,
          type: "function",
          function: { name: c.name, arguments: c.args || "{}" },
        }));
      }
      this.messages.push(assistente);

      if (!chamadas.length) return;

      for (const chamada of chamadas) {
        let args = {};
        try {
          args = chamada.args ? JSON.parse(chamada.args) : {};
        } catch {
          onDebug?.(`argumentos inválidos em ${chamada.name}: ${chamada.args}`);
        }
        onTool(chamada.name, args);
        const saida = await rodar(chamada.name, args);
        this.messages.push({ role: "tool", tool_call_id: chamada.id, content: saida });
      }
      parada = prazo.parar(rodar);
      if (parada) {
        onDebug?.(`parou antes do limite: ${parada}`);
        break;
      }
    }

    // Sem passos: um último pedido, sem ferramenta (tool_choice "none"), para
    // ela dizer o que conseguiu. Se o provedor recusar ou ela insistir em
    // chamar ferramenta, fica o recado com a conta dos passos.
    const info = depoisDoFreio(this, travadasAntes, parada, rodar);
    onLimite?.(info);
    const nota = notaDoLimite(info);
    this.messages.push({ role: "user", content: nota });
    let contou = false;
    try {
      if (!this.semFerramentas) {
        const { texto } = await this.gerarComModeloValido(
          {
            messages: [{ role: "system", content: this.prompt({ canal, provedor: this.provider }) }, ...this.messages],
            tools: ferramentasOpenAI(escolha.defs()),
            tool_choice: "none",
            temperature: 0.4,
            max_tokens: 600,
          },
          onSay,
          onDebug,
          onModeloProvedor
        );
        if (texto?.trim()) {
          this.messages.push({ role: "assistant", content: texto });
          contou = true;
        }
      }
    } catch (err) {
      onDebug?.(`resumo do fim dos passos falhou (${err.message})`);
    }
    const i = this.messages.findIndex((m) => m.content === nota);
    if (i >= 0) this.messages.splice(i, 1);
    if (!contou) onSay(recadoDoLimite(rodar, info));
  }
}

// ===========================================================================
// Anthropic Claude — mantido para quem tiver créditos
// ===========================================================================
/// Mesma ideia de partesDoUsuario, no formato da Anthropic.
function conteudoClaude(texto, anexo) {
  if (!anexo) return texto;
  const blocos = [];
  if (anexo.texto) {
    blocos.push({ type: "text", text: `[arquivo anexado: ${anexo.nome}]\n\n${redigir(anexo.texto)}` });
  } else if (anexo.base64 && /^image\//.test(anexo.mime || "")) {
    blocos.push({
      type: "image",
      source: { type: "base64", media_type: anexo.mime, data: anexo.base64 },
    });
  } else if (anexo.base64 && anexo.mime === "application/pdf") {
    blocos.push({
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: anexo.base64 },
    });
  }
  blocos.push({ type: "text", text: texto });
  return blocos;
}

class ClaudeBrain {
  constructor({ apiKey, model, prompt }) {
    const Anthropic = require("@anthropic-ai/sdk");
    this.client = new Anthropic({ apiKey });
    // claude-opus-5-5 é o Opus atual: mesma família, mais barato que o
    // claude-opus-5 ($4/$20 por milhão de tokens contra $5/$25) e compatível
    // com o que este caminho já manda — thinking adaptativo, effort explícito
    // (o padrão dele é "medium", que é o que pedimos), tool_choice não forçado
    // e sem prefill. As três mudanças que quebram código do Opus 5 não nos
    // tocam, então a troca é só preço para baixo.
    this.model = model || "claude-opus-5-5";
    this.messages = [];
    this.prompt = semSegredosNoPrompt(prompt || (() => SYSTEM_PROMPT));
  }

  reset() {
    this.messages = [];
  }

  /// O SDK da Anthropic não expõe o pedido em andamento aqui; existe para a
  /// interface poder chamar cancelar() sem saber qual cérebro está ativo.
  cancelar() {}

  async ask(userText, { onSay, onTool, onDebug, canal, anexo, onUso, onLimite, ferramentas, onMaisFerramentas, passos }) {
    this.messages.push({ role: "user", content: conteudoClaude(userText, anexo) });
    this.messages = podarHistorico(this.messages, FORMATO_CLAUDE, tetoDe("anthropic"));
    const escolha = escolhaDoPedido(ferramentas, { onDebug, onMaisFerramentas, jaUsadas: FORMATO_CLAUDE.nomesUsados(this.messages) });
    let rodar;
    const travadasAntes = this.travadas;
    this.travadas = null; // só passa adiante se ESTE pedido também parar no freio
    ({ rodar, onTool } = escolha.embrulhar(guardaDeRepeticao(undefined, { jaFalharam: travadasAntes, onRecusa: (n, e) => onDebug?.(`${n} recusada pela guarda: ${e}`) }), onTool));
    let parada = null;

    const prazo = prazoDoPedido(passos);
    for (let turn = 0; turn < prazo.limite; turn++) {
      if (prazo.longo) this.messages = encolherNoTurno(this.messages, FORMATO_CLAUDE);
      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: 4096,
        system: this.prompt({ canal, provedor: "anthropic" }),
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        tools: escolha.defs(),
        messages: this.messages,
      });

      relatarUso(onUso, "anthropic", this.model, response, null);
      this.messages.push({ role: "assistant", content: response.content });

      for (const block of response.content) {
        if (block.type === "text" && block.text.trim()) onSay(block.text.trim());
      }

      if (response.stop_reason !== "tool_use") return;

      const results = [];
      for (const call of response.content.filter((b) => b.type === "tool_use")) {
        onTool(call.name, call.input);
        const output = await rodar(call.name, call.input);
        results.push({ type: "tool_result", tool_use_id: call.id, content: output });
      }
      this.messages.push({ role: "user", content: results });
      parada = prazo.parar(rodar);
      if (parada) {
        onDebug?.(`parou antes do limite: ${parada}`);
        break;
      }
    }

    const info = depoisDoFreio(this, travadasAntes, parada, rodar);
    onLimite?.(info);
    onSay(recadoDoLimite(rodar, info));
  }
}

// ===========================================================================
// A corrente: quando um provedor seca, o próximo responde
// ===========================================================================
// Ordem de socorro. O Mistral vem por último de propósito: é o de teto mais
// alto (~1 bi de tokens/mês), então é o que faz sentido guardar como rede.
/// Ordem da reserva. O Groq era o primeiro porque é a inferência mais rápida
/// que existe, e numa voz a latência é o que se sente. Deixou de valer:
///
/// Com 27 ferramentas, cada pedido carrega ~3.140 tokens antes de qualquer
/// conversa, e o plano gratuito do Groq dá 8.000 tokens POR MINUTO. São dois
/// pedidos — e uma pergunta com ferramenta gasta isso só para começar. Então o
/// primeiro da reserva era justamente o mais propenso a recusar, e recusar
/// depois de assumir é pior do que não assumir: a troca de provedor descarta o
/// histórico, então ela perdia a conversa para cair num provedor que também ia
/// falhar. Foi a cascata de 31/10: nvidia expirou → groq 429 → gemini lotado
/// → 504, com o histórico jogado fora duas vezes no caminho.
///
/// O Gemini assume a frente porque o trabalho da reserva é RESPONDER. Ele tem
/// limite folgado, muitos modelos para tentar, e o código já sabe esperar os
/// segundos que ele pede. Velocidade não vale nada quando a resposta é 429.
/// O Groq continua na corrente, só não na frente dela.
const ORDEM_RESERVA = ["gemini", "anthropic", "nvidia", "cerebras", "openrouter", "groq", "mistral"];

/// Onde está a chave de cada provedor. A chave principal (`apiKey`) continua
/// valendo para o provedor escolhido, para não quebrar quem já tinha o config
/// montado antes da corrente existir.
function chaveDe(config, provider) {
  const propria = {
    gemini: config.geminiKey,
    anthropic: config.anthropicKey,
    groq: config.groqKey,
    mistral: config.mistralKey,
    nvidia: config.nvidiaKey,
    cerebras: config.cerebrasKey,
    openrouter: config.openrouterKey,
  }[provider];
  if (propria?.trim()) return propria.trim();

  const principal = (process.env.ANTHROPIC_API_KEY || config.apiKey || "").trim();
  if (!principal) return "";
  const dono = config.provider || detectProvider(principal);
  return dono === provider ? principal : "";
}

function construir(provider, { key, model, prompt }) {
  if (provider === "gemini") return new GeminiBrain({ apiKey: key, model, prompt });
  if (provider === "anthropic") return new ClaudeBrain({ apiKey: key, model, prompt });
  if (PROVEDORES[provider]) return new OpenAIBrain({ apiKey: key, model, prompt, provider });
  return null;
}

/// Tenta o provedor principal e desce para o próximo quando ele SECA — limite
/// batido, chave recusada, nenhum modelo disponível.
///
/// Duas regras que não são óbvias:
///   • se o provedor já começou a FALAR, o erro sobe. Repetir a pergunta em
///     outro provedor faria a E.V.E dizer o começo da resposta duas vezes.
///   • a troca é definitiva pela sessão. Voltar ao principal a cada pergunta
///     significaria pagar o erro dele de novo toda vez.
class CadeiaDeCerebros {
  constructor(etapas, { prompt }) {
    this.etapas = etapas; // [{ provider, key, model }]
    this.prompt = prompt;
    this.atual = 0;
    this.cerebros = new Map();
  }

  get cerebro() {
    const etapa = this.etapas[this.atual];
    if (!this.cerebros.has(this.atual)) {
      this.cerebros.set(this.atual, construir(etapa.provider, { ...etapa, prompt: this.prompt }));
    }
    return this.cerebros.get(this.atual);
  }

  get provedorAtivo() {
    return this.etapas[this.atual].provider;
  }

  reset() {
    for (const c of this.cerebros.values()) c.reset();
  }

  cancelar() {
    this.cerebro.cancelar?.();
  }

  async ask(userText, opcoes) {
    let ultimo = null;
    // Uma espera por provedor, por pergunta. Sem esta trava, um provedor que
    // responde 429 em sequência prenderia a resposta num laço de esperas.
    const jaEsperou = new Set();
    const jaRepetiu = new Set();

    while (this.atual < this.etapas.length) {
      let falou = false;
      const onSay = (t) => {
        falou = true;
        opcoes.onSay(t);
      };

      try {
        return await this.cerebro.ask(userText, { ...opcoes, onSay });
      } catch (err) {
        if (err?.cancelado) throw err;
        ultimo = err;
        const temProximo = this.atual + 1 < this.etapas.length;

        // ERRO PASSAGEIRO: tenta UMA vez de novo no mesmo provedor, que guarda o
        // histórico (inclusive o que ela já fez neste pedido). 29/11/2026,
        // 17:57:56: "502 Upstream request failed" da nvidia depois de nove
        // leituras do Notion; o 502 não estava em nenhuma regra e o pedido
        // morreu. Se ela já falou, não repete: a fala sairia duas vezes.
        const aqui = this.etapas[this.atual].provider;
        if (!falou && erroPassageiro(err) && !jaRepetiu.has(aqui)) {
          jaRepetiu.add(aqui);
          opcoes.onDebug?.(`${aqui} deu ${err.status} (${err.message}); tentando de novo em 2 s, com o histórico`);
          await new Promise((r) => setTimeout(r, PAUSA_PASSAGEIRO_MS));
          continue;
        }
        if (falou || !provedorEsgotado(err) || !temProximo) throw err;

        // ESPERAR ANTES DE TROCAR, quando o provedor disse quanto esperar e é
        // pouco. Trocar de provedor descarta o histórico — cada cérebro guarda
        // a conversa no formato da sua própria API — então trocar por causa de
        // meio segundo é pagar a conversa inteira para economizar meio segundo.
        // Foi o que aconteceu em 31/10: o Groq pediu 615 ms (limite de 8.000
        // tokens por minuto, estourado por 82) e ela trocou de provedor.
        const provedor = this.etapas[this.atual].provider;
        const espera = err?.esperarSegundos;
        if (
          !jaEsperou.has(provedor) &&
          Number.isFinite(espera) &&
          espera > 0 &&
          espera <= ESPERA_MAXIMA
        ) {
          jaEsperou.add(provedor);
          opcoes.onDebug?.(
            `${provedor} pediu ${espera}s; esperando em vez de trocar (o histórico fica)`
          );
          await new Promise((r) => setTimeout(r, Math.ceil(espera * 1000) + 150));
          continue; // mesmo provedor, mesmo histórico
        }

        const saiu = this.etapas[this.atual].provider;
        this.atual++;
        opcoes.onDebug?.(
          `${saiu} secou (${err.message}); passando para ${this.provedorAtivo}`
        );
        // O provedor novo não tem o histórico do anterior: cada cérebro guarda
        // a conversa no formato da sua própria API. Ele responde ESTA pergunta
        // sem o que veio antes — e daqui para frente acumula a conversa dele.
        opcoes.onProvedor?.(this.provedorAtivo);
      }
    }

    throw ultimo || new Error("nenhum provedor configurado");
  }
}

/// Monta a corrente a partir do que existe no config. Com um provedor só,
/// devolve o cérebro puro — nada muda para quem usa um provedor apenas.
/// O nome do modelo pode pertencer a este provedor?
///
/// Não dá para saber ao certo — "llama-3.3-70b" existe no Groq, na NVIDIA e no
/// OpenRouter. Mas dá para saber o CONTRÁRIO: `gemini-…` é do Google e
/// `claude-…` é da Anthropic, e mandar qualquer um deles para um endpoint no
/// formato da OpenAI só rende 404. Reconhecer o que claramente não serve já
/// evita o pedido perdido; o resto a descoberta resolve.
function modeloCombina(provedor, modelo) {
  if (!modelo) return false;
  const doGoogle = /^gemini[-.]/i.test(modelo);
  const daAnthropic = /^claude[-.]/i.test(modelo);
  if (provedor === "gemini") return doGoogle;
  if (provedor === "anthropic") return daAnthropic;
  return !doGoogle && !daAnthropic;
}

// ===========================================================================
// Duas vozes: uma que AGE, uma que CONVERSA
// ===========================================================================
/// Nenhum modelo grátis dele faz as duas coisas bem.
///
/// Medido em 02 e 03/11. O `nemotron-3.5-lightning` (nvidia) é o único rápido
/// com folga de limite e acerta a ferramenta — mas vazou a identidade de
/// treino em 10 de 12 perguntas sobre ela mesma ("fui treinado por
/// pesquisadores da NVIDIA") e nenhuma mudança de prompt move isso: regra no
/// fim do prompt 6/9, no topo 6/9, exemplo no histórico 10/12. O
/// `qwen3.8-27b` (groq) vazou 0 de 6, responde em 704ms e soa humano — mas com
/// as 30 ferramentas no pedido bateu 429 no terceiro pedido, porque o teto do
/// Groq é 8.000 tokens por minuto e as ferramentas sozinhas custam 2.463.
///
/// A ideia dele era rotear ANTES: conversa no modelo bom de conversa, ação no
/// bom de ação. Medi isso com uma ferramenta única de socorro e não passa: o
/// qwen escalou certo em calendário e pesquisa (4/4), mas em "me faz um pdf" e
/// "como tá o meu computador?" respondeu sozinha — 1 erro em 5 pedidos de
/// ação, e o erro é ela afirmar que fez o que não fez. É o defeito que a
/// gente passou dias caçando; não vale 700ms.
///
/// Então a ordem é a inversa, e aí fica seguro por construção: quem decide
/// ferramenta é SEMPRE o cérebro de ação, com as 30 na mão. Se ele chamou
/// alguma, a resposta é dele — ele tem o resultado, a voz de conversa não. Se
/// ele não chamou nada, o turno era conversa, a resposta dele é descartada e
/// quem escreve é a voz boa.
///
/// O preço está na primeira palavra de um turno de conversa: ela sai depois do
/// tempo de decisão da ação mais a resposta da conversa, uns 1,3s em vez de
/// 560ms. Turno com ferramenta não muda em nada.
/// Chamada de ferramenta escrita como TEXTO. A voz de conversa não tem
/// ferramentas, mas sabe que elas existem (o prompt é o mesmo), e às vezes
/// "chama" uma assim mesmo — no formato do treino dela. 04/11, 23:17: ele
/// pediu ajuda com o controle de gastos e o chat mostrou, cru:
///   <tool_call> <function=consultar_memoria> <parameter=slug> ...
const MARCAS_DE_FERRAMENTA = ["<tool_call", "<function=", "<|tool_call", "[TOOL_CALLS]"];

/// Filtra a fala da voz de conversa enquanto ela chega. O texto passa direto
/// até aparecer um `<` ou `[` que PODE ser começo de marca; aí segura só esse
/// pedaço até saber. Confirmada a marca, nada dali em diante sai na tela.
function filtroDeFerramenta(onSay) {
  let pendente = "";
  let pegou = null;
  const ehMarca = (t) => MARCAS_DE_FERRAMENTA.find((m) => t.startsWith(m));
  const podeSer = (t) => MARCAS_DE_FERRAMENTA.some((m) => m.startsWith(t));
  return {
    say(t) {
      if (pegou !== null) { pegou += t; return; }
      pendente += t;
      for (;;) {
        const i = pendente.search(/[<[]/);
        if (i < 0) { if (pendente) onSay(pendente); pendente = ""; return; }
        const resto = pendente.slice(i);
        if (ehMarca(resto)) {
          const antes = pendente.slice(0, i);
          if (antes.trim()) onSay(antes);
          pegou = resto;
          pendente = "";
          return;
        }
        if (podeSer(resto)) {
          // Ainda não dá para saber: solta o que vem antes e espera o resto.
          if (i > 0) { onSay(pendente.slice(0, i)); pendente = resto; }
          return;
        }
        onSay(pendente.slice(0, i + 1));
        pendente = pendente.slice(i + 1);
      }
    },
    fim() {
      if (pegou === null && pendente) onSay(pendente);
      pendente = "";
    },
    get pegou() { return pegou; },
  };
}

/// O que a voz de conversa tentou chamar, em linguagem de gente, para
/// repassar à voz que age: "consultar_memoria(fatos/financas-do-matheus)".
function ferramentasPedidas(texto) {
  const pedidas = [];
  for (const bloco of String(texto).split(/<function=/).slice(1)) {
    const nome = bloco.match(/^([\w-]+)/)?.[1];
    if (!nome) continue;
    const valores = [...bloco.matchAll(/<parameter=[^>]*>\s*([\s\S]*?)\s*<\/parameter>/g)].map((m) => m[1].trim());
    pedidas.push(`${nome}(${valores.join(", ")})`);
  }
  for (const m of String(texto).matchAll(/"name"\s*:\s*"([\w-]+)"/g)) pedidas.push(m[1]);
  return [...new Set(pedidas)];
}

/// Frase normalizada para comparar repetição: sem acento, sem pontuação.
const normalFrase = (t) =>
  String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/// Corta laço de repetição. 07/11, 13:36: a voz de conversa (sem
/// ferramentas) respondeu "Deixa eu ver o saldo atual da conta…" mais de
/// VINTE vezes seguidas, cada uma com palavras um pouco diferentes, e nada
/// foi consultado. Frase que repete (igual, ou com 65% das palavras em
/// comum) não sai; a segunda repetição chama `aoLaco`.
function guardaDeLaco(onSay, aoLaco) {
  const ditas = [];
  let repeticoes = 0;
  let cortado = false;
  const parecidas = (a, b) => {
    // Lista de lançamentos ("10 pago hoje para o amigo", "20 pago hoje para
    // o amigo…") parece repetição e não é: números diferentes, frases diferentes.
    if ((a.match(/\d+/g) || []).join() !== (b.match(/\d+/g) || []).join()) return false;
    const A = new Set(a.split(" ")), B = new Set(b.split(" "));
    const comum = [...A].filter((x) => B.has(x)).length;
    return comum / Math.max(A.size, B.size) >= 0.65;
  };
  return {
    say(t) {
      if (cortado) return;
      const n = normalFrase(t);
      if (n.length >= 12 && ditas.some((d) => d === n || parecidas(d, n))) {
        repeticoes++;
        if (repeticoes >= 2) { cortado = true; aoLaco(); }
        return;
      }
      if (n) ditas.push(n);
      onSay(t);
    },
    get cortado() { return cortado; },
  };
}

/// "Deixa eu ver o saldo", "vou consultar os gastos": a voz de conversa
/// prometendo uma consulta que ela não tem como fazer.
const PROMETE_CONSULTA =
  /\b(?:deixa eu|deixe-me|vou|j[aá] vou|preciso)\s+(?:ver|consultar|checar|conferir|olhar|verificar|calcular|buscar|pesquisar|abrir|anotar|lan[cç]ar|registrar)\b/i;

/// O mesmo pedido de uso, com o papel de quem gastou: a ação (decide e age),
/// a conversa (escreve a resposta sem ferramenta) ou a reserva (conversa quando
/// a principal secou). O painel de agentes soma por papel para o histórico de
/// consumo (06/12/2026); sem isso só daria para ver por provedor.
function comPapel(opcoes, papel) {
  if (!opcoes?.onUso) return opcoes;
  const onUso = opcoes.onUso;
  return { ...opcoes, onUso: (uso) => onUso({ ...uso, papel }) };
}

class CerebroDeDuasVozes {
  constructor({ acao, conversa, reserva, onDebug }) {
    this.acao = acao;
    this.conversa = conversa;
    this.reserva = reserva || null;
    this.onDebugFixo = onDebug || null;
    this.debugDoTurno = null;
  }

  onDebug(msg) {
    (this.debugDoTurno || this.onDebugFixo)?.(msg);
  }

  // A identidade visível é a do cérebro de ação: é ele que manda no turno, e é
  // o que o log de abertura e o painel de uso mostram.
  // A corrente não tem `provider` nem `model` próprios: ela tem `etapas` e o
  // degrau atual. Os dois casos precisam responder, porque é daqui que saem o
  // log de abertura e o painel de uso.
  get provider() { return this.acao.provider || this.acao.etapas?.[0]?.provider; }
  get model() { return this.acao.model || this.acao.cerebro?.model || this.acao.etapas?.[0]?.model; }
  get etapas() { return this.acao.etapas; }
  get provedorAtivo() { return this.acao.provedorAtivo || this.acao.provider; }

  reset() {
    this.acao.reset?.();
    this.conversa.reset?.();
  }

  cancelar() {
    this.acao.cancelar?.();
    this.conversa.cancelar?.();
    this.reserva?.cancelar?.();
  }

  /// O histórico de CONVERSA: só o que foi dito, sem chamada de ferramenta nem
  /// resultado. A voz de conversa não tem as ferramentas, então um `tool_calls`
  /// no histórico dela seria uma referência a algo que ela não conhece — e o
  /// `role: "tool"` órfão faz a API recusar o pedido inteiro.
  historicoDeTexto() {
    const mensagens = this.acao.cerebro?.messages || this.acao.messages || [];
    return mensagens
      .filter(
        (m) =>
          (m.role === "user" || m.role === "assistant") &&
          !m.tool_calls &&
          typeof m.content === "string" &&
          m.content.trim()
      )
      .map((m) => ({ role: m.role, content: m.content }));
  }

  /// Onde o cérebro de ação guarda o histórico. Com a corrente no meio é o
  /// cérebro do degrau atual; sozinho, é ele mesmo.
  get mensagensDaAcao() {
    return this.acao.cerebro?.messages || this.acao.messages || null;
  }

  async ask(userText, opcoes) {
    const { onSay, onTool, anexo } = opcoes;
    // 27/11/2026, 22:38: ela respondeu "fui desenvolvido por pesquisadores da
    // NVIDIA" e o log não dizia por quê. O main passa o onDebug em CADA
    // pergunta, e esta classe só olhava o do construtor (que ninguém passa):
    // "voz de conversa secou" nunca chegou no log.
    this.debugDoTurno = opcoes.onDebug || null;

    // Montado ANTES: o ask da ação vai empurrar a pergunta no histórico dela.
    const antes = this.historicoDeTexto();

    const guardado = [];
    let agiu = false;

    // O que ela diz ANTES de chamar a ferramenta é fala legítima — "deixa eu
    // ver aqui". Fica guardado só até a primeira ferramenta aparecer; aí sai
    // na ordem, porque nesse ponto já se sabe que o turno é de ação.
    const falar = (t) => {
      if (agiu) onSay(t);
      else guardado.push(t);
    };
    const usarFerramenta = (nome, args) => {
      if (!agiu) {
        agiu = true;
        for (const t of guardado) onSay(t);
        guardado.length = 0;
      }
      onTool(nome, args);
    };

    await this.acao.ask(userText, { ...comPapel(opcoes, "acao"), onSay: falar, onTool: usarFerramenta });

    // Turno de ação: a voz da ação fica, porque só ela viu o resultado.
    if (agiu) return;

    // Anexo não atravessa: a voz de conversa é escolhida por conversar, não
    // por ler imagem nem PDF, e mandar um anexo que ela não entende troca uma
    // resposta boa por um erro.
    if (anexo) {
      for (const t of guardado) onSay(t);
      return;
    }

    const mensagens = this.mensagensDaAcao;
    const descartada = mensagens?.length ? mensagens.pop() : null;

    try {
      this.conversa.messages = antes;
      let falado = "";
      const laco = guardaDeLaco((t) => { falado += t; onSay(t); }, () => this.conversa.cancelar?.());
      const filtro = filtroDeFerramenta(laco.say);
      try {
        await this.conversa.ask(userText, { ...comPapel(opcoes, "conversa"), onSay: filtro.say });
      } catch (err) {
        if (!laco.cortado) throw err; // o corte do laço aborta o pedido de propósito
      }
      filtro.fim();

      // A conversa quis uma ferramenta: o turno é de AÇÃO, e quem age errou
      // ao responder sem nenhuma. Volta para ela, agora dizendo o que a
      // conversa ia chamar — a conversa não executa nada, mas acertou o que
      // o pedido precisava. Três sinais disso: escreveu a chamada como texto,
      // entrou em laço, ou prometeu consultar ("deixa eu ver o saldo").
      const prometeu = PROMETE_CONSULTA.test(falado);
      if (filtro.pegou !== null || laco.cortado || prometeu) {
        const pedidas = filtro.pegou !== null ? ferramentasPedidas(filtro.pegou) : [];
        const motivo = filtro.pegou !== null ? `pediu ferramenta (${pedidas.join("; ") || "?"})`
          : laco.cortado ? "entrou em laço de repetição" : "prometeu consultar sem ter como";
        this.onDebug(`voz de conversa ${motivo}; volta para a ação`);
        await this.agirDeNovo(userText, pedidas, opcoes, mensagens, descartada);
        return;
      }

      // O que foi dito volta para o histórico da ação, senão o turno seguinte
      // com ferramenta não sabe do que se estava falando.
      const ultima = this.conversa.messages[this.conversa.messages.length - 1];
      if (mensagens && ultima?.role === "assistant" && ultima.content) mensagens.push(ultima);
      else if (mensagens && descartada) mensagens.push(descartada);
    } catch (err) {
      // A voz de conversa é a do Groq, e o Groq seca: 8.000 tokens por minuto
      // dão umas cinco perguntas. Quando ela seca, a resposta que a ação já
      // tinha pronta serve — pior a conversa ficar muda.
      //
      // Mas a resposta da ação é a do nemotron, e é ELA que vaza: 27/11/2026,
      // 22:38, "Não, eu fui desenvolvido por pesquisadores da NVIDIA." duas
      // vezes, a uma pergunta sobre o Notion. Então: primeiro a voz de
      // reserva; sem ela, a da ação só se não vazar.
      this.onDebug(`voz de conversa secou (${err.message})`);
      if (await this.conversarNaReserva(userText, antes, onSay, opcoes, mensagens)) return;
      const pronta = guardado.length ? guardado.join(" ") : descartada?.content || "";
      if (pronta.trim() && !vazaIdentidade(pronta)) {
        this.onDebug("fica a resposta da ação");
        if (mensagens && descartada) mensagens.push(descartada);
        if (guardado.length) for (const t of guardado) onSay(t);
        else onSay(pronta);
        return;
      }
      if (pronta.trim()) this.onDebug("a resposta da ação vazava a identidade; descartada");
      const honesta =
        "Minha voz de conversa ficou sem cota por um instante e eu não consegui responder direito. " +
        "Me pergunta de novo em um minuto?";
      if (mensagens) mensagens.push({ role: "assistant", content: honesta });
      onSay(honesta);
    }
  }

  /// A voz de reserva (outro modelo que mediu zero vazamento) conversa quando
  /// a principal seca. Devolve true se falou.
  async conversarNaReserva(userText, antes, onSay, opcoes, mensagens) {
    if (!this.reserva) return false;
    try {
      this.reserva.messages = [...antes];
      let falado = "";
      await this.reserva.ask(userText, { ...comPapel(opcoes, "reserva"), onSay: (t) => { falado += t; onSay(t); } });
      if (!falado.trim()) return false;
      this.onDebug(`a voz de reserva (${this.reserva.provider}) conversou`);
      const ultima = this.reserva.messages[this.reserva.messages.length - 1];
      if (mensagens && ultima?.role === "assistant" && ultima.content) mensagens.push(ultima);
      return true;
    } catch (err) {
      this.onDebug(`a voz de reserva também secou (${err.message})`);
      return false;
    }
  }

  /// Segunda chance da ação, com a dica do que usar. A pergunta dele sai do
  /// histórico e entra de novo COM a dica; depois a dica sai, para o
  /// histórico guardar o que ele disse e não o bilhete interno.
  async agirDeNovo(userText, pedidas, opcoes, mensagens, descartada) {
    if (mensagens?.length && mensagens[mensagens.length - 1].role === "user") mensagens.pop();
    const dica =
      "\n\n(Nota interna, não é dele: responder isto exige ferramenta" +
      (pedidas.length ? ` — por exemplo ${pedidas.join(", ")}` : "") +
      ". Chame antes de responder; não diga que vai olhar sem olhar.)";
    try {
      await this.acao.ask(userText + dica, comPapel(opcoes, "acao"));
    } catch (err) {
      this.onDebug(`a ação também falhou na segunda chance (${err.message})`);
      opcoes.onSay(descartada?.content || "Não consegui responder agora.");
    }
    const lista = this.mensagensDaAcao || [];
    const daPergunta = lista.findLast?.((m) => m.role === "user" && typeof m.content === "string" && m.content.endsWith(dica));
    if (daPergunta) daPergunta.content = daPergunta.content.slice(0, -dica.length);
  }
}

/// O modelo de conversa padrão por provedor. Só entram os que vazaram ZERO na
/// medição de 03/11; o número ao lado é a latência medida sem ferramentas.
const VOZ_DE_CONVERSA = {
  groq: "qwen/qwen3.8-27b", //   704ms, 0/6 de vazamento — o melhor dos dois
  mistral: "ministral-8b-latest", // 2375ms, 0/6
  nvidia: "nvidia/nemotron-3.5-bolt-e4b", // 2600ms, 0/6
};

/// A resposta fala de quem a TREINOU em vez de ser a Sexta-Feira?
/// É o vazamento medido do nemotron (10 de 12 perguntas sobre ela mesma).
/// Só pega a primeira pessoa: "a NVIDIA lançou uma placa" passa.
const VAZAMENTO = [
  /\b(?:fui|sou|eu sou|foi)\s+(?:um\s+|uma\s+)?(?:modelo\s+(?:de\s+linguagem\s+)?)?(?:desenvolvid|treinad|criad|feit|projetad)[oa]s?\s+(?:pel[oa]s?|por)\s+(?:\S+\s+){0,3}?(?:nvidia|openai|google|meta|alibaba|mistral|anthropic)\b/i,
  /\b(?:sou|eu sou)\s+(?:um\s+|uma\s+)?modelo\s+de\s+linguagem\b/i,
  /\b(?:sou|eu sou|me chamo)\s+(?:o\s+|a\s+)?(?:nemotron|qwen|llama|gpt|gemini|mistral|claude)\b/i,
];
function vazaIdentidade(texto) {
  const t = String(texto || "");
  return VAZAMENTO.some((r) => r.test(t));
}

/// A voz de RESERVA da conversa, para quando a principal seca. Pode ser o
/// mesmo provedor da ação (com o modelo de conversa dele, que mediu zero
/// vazamento): só entra no minuto em que o Groq secou, e a NVIDIA não conta
/// tokens por minuto.
function escolherVozDeReserva(config, vozPrincipal) {
  if (!vozPrincipal || config.conversaProvider === "nenhum") return null;
  for (const p of ["mistral", "nvidia", "groq"]) {
    if (p === vozPrincipal.provider) continue;
    const key = chaveDe(config, p);
    if (key && VOZ_DE_CONVERSA[p]) return { provider: p, key, model: VOZ_DE_CONVERSA[p] };
  }
  return null;
}

/// Quem conversa, dado o que ele tem de chave. A ordem é a da medição, e o
/// provedor da conversa NUNCA pode ser o mesmo da ação: seriam duas chamadas
/// no mesmo balde de limite, e o balde é justamente o que estoura.
function escolherVozDeConversa(config, providerDaAcao) {
  if (config.conversaProvider === "nenhum") return null;
  const preferido = config.conversaProvider;
  const ordem = preferido ? [preferido] : ["groq", "mistral", "nvidia"];
  for (const p of ordem) {
    if (p === providerDaAcao) continue;
    const key = chaveDe(config, p);
    if (!key) continue;
    const model = (preferido && config.conversaModel) || VOZ_DE_CONVERSA[p];
    if (!model) continue;
    return { provider: p, key, model };
  }
  return null;
}

function createBrain(config = {}, { prompt } = {}) {
  const principal = config.provider || detectProvider(process.env.ANTHROPIC_API_KEY || config.apiKey || "");
  const ordem = [principal, ...ORDEM_RESERVA.filter((p) => p !== principal)].filter(Boolean);

  // O modelo de cada provedor. A regra não é "o principal usa config.model":
  // esse campo guarda o modelo do provedor que estava ativo quando ele foi
  // gravado, e a corrente troca de provedor sozinha sem limpar o campo. Foi
  // assim que o Groq passou a abrir TODA sessão pedindo `gemini-3.6-flash`,
  // levando um 404, listando os modelos da conta e redescobrindo o mesmo
  // `openai/gpt-oss-120b` que já estava salvo em `groqModel`. Custava um
  // pedido perdido por abertura, e o log mostrou isso duas vezes no mesmo dia.
  const porProvedor = {
    groq: config.groqModel,
    mistral: config.mistralModel,
    nvidia: config.nvidiaModel,
    cerebras: config.cerebrasModel,
    openrouter: config.openrouterModel,
    gemini: config.geminiModel,
  };
  const modeloDe = (p) => {
    // O campo específico do provedor manda, inclusive para o principal.
    if (porProvedor[p]) return porProvedor[p];
    // Sem ele, `config.model` só vale se o nome puder ser DESTE provedor.
    return modeloCombina(p, config.model) ? config.model : undefined;
  };

  let etapas = [];
  for (const provider of ordem) {
    const key = chaveDe(config, provider);
    if (key) etapas.push({ provider, key, model: modeloDe(provider) || undefined });
  }

  if (!etapas.length) return null;

  // A voz de conversa só entra se houver chave de OUTRO provedor para ela: no
  // mesmo provedor da ação seriam duas chamadas no mesmo balde de limite.
  const voz = escolherVozDeConversa(config, etapas[0].provider);

  // Duas saídas da RESERVA da ação (o principal fica sempre):
  //  - o provedor que já é a voz de conversa — mesmo balde, a ação gastaria o
  //    minuto que a conversa precisa;
  //  - o provedor em que um pedido com ferramentas não cabe duas vezes no
  //    minuto (teto de histórico zero). 04/11: com 34 ferramentas o Groq leva
  //    4.235 tokens por pedido contra 8.000 por minuto; uma rodada de
  //    ferramenta é 429 garantido, e a troca no meio descarta o histórico.
  etapas = etapas.filter(
    (e, i) => i === 0 || (e.provider !== voz?.provider && tetoDe(e.provider) !== 0)
  );

  const acao =
    etapas.length === 1
      ? construir(etapas[0].provider, { ...etapas[0], prompt })
      : new CadeiaDeCerebros(etapas, { prompt });

  if (!voz) return acao;

  const reserva = escolherVozDeReserva(config, voz);
  return new CerebroDeDuasVozes({
    acao,
    conversa: new OpenAIBrain({
      provider: voz.provider,
      apiKey: voz.key,
      model: voz.model,
      prompt,
      semFerramentas: true,
    }),
    reserva: reserva
      ? new OpenAIBrain({ provider: reserva.provider, apiKey: reserva.key, model: reserva.model, prompt, semFerramentas: true })
      : null,
  });
}

module.exports = {
  CerebroDeDuasVozes,
  entradaDoTurno,
  textoDaEntrada,
  tetoDeSaida,
  vazaIdentidade,
  normalFrase,
  guardaDeLaco,
  filtroDeFerramenta,
  ferramentasPedidas,
  createBrain,
  podarHistorico,
  guardaDeRepeticao,
  MESMO_ERRO_MAXIMO,
  semelhanca,
  SEMELHANCA_MAXIMA,
  criarFalante,
  FORMATO_OPENAI,
  FORMATO_GEMINI,
  FORMATO_CLAUDE,
  TETO_HISTORICO,
  RESULTADO_ANTIGO,
  semSegredosNoPrompt,
  NOTA_DO_LIMITE,
  NOTA_DO_TRAVAMENTO,
  NOTA_DO_FIM,
  notaDoLimite,
  PASSOS_TAREFA,
  FALHAS_SEGUIDAS_MAX,
  prazoDoPedido,
  escolhaDoPedido,
  ferramentasOpenAI,
  geminiTools,
  conteudoOpenAI,
  conteudoClaude,
  partesDoUsuario,
  TETO_POR_PROVEDOR,
  FIO_CARACTERES,
  FIO_ITENS,
  fioDe,
  RESERVA_CONTEXTO_EM_TOKENS,
  TPM_POR_PROVEDOR,
  PEDIDOS_POR_MINUTO,
  tetoDoTpm,
  ESPERA_MAXIMA,
  segundosDeEspera,
  provedorEsgotado,
  PRAZO_PRIMEIRO_BYTE,
  PRAZO_PRIMEIRO_BYTE_POR_PROVEDOR,
  prazoPrimeiroByte,
  tetoDe,
  modeloCombina,
  rankOpenAI,
  modeloNaoExiste,
  ferramentaNaoSuportada,
  checkOpenAI,
  PROVEDORES,
  ORDEM_RESERVA,
  modeloServe,
  rankModels,
  detectProvider,
  chaveDe,
  pickGeminiModel,
  checkGemini,
  montarSystemPrompt,
  ESTILOS,
  SYSTEM_PROMPT,
};
