// seletor.js — a rede dela escolhe quais ferramentas vão para a nvidia.
//
// 29/11/2026: "precisamos fazer a Sexta-Feira usar mais a rede neural para
// agir/pensar". Medido no log de 25 a 29/11: 0 de 47 perguntas respondidas
// pela rede de linguagem, e não por defeito dela — 46 eram trabalho de
// raciocínio com várias ferramentas, que só um modelo grande faz. Agir
// sozinha a rede não pode (02/11: rotear antes fez ela afirmar o que não
// fez). O que ela PODE é pensar antes da nvidia: ler o pedido e decidir quais
// FAMÍLIAS de ferramenta fazem sentido. Todo pedido levava as 37 (~2.800
// tokens); com a escolha, leva o núcleo e as famílias do assunto.
//
// A rede é do mesmo tipo da de linguagem (pensamento.js, os mesmos traços),
// mas com várias respostas de uma vez (sigmoide por família, não softmax):
// "lê o PDF e anota no cérebro" é arquivos E memória.
//
// O QUE IMPEDE A ESCOLHA DE ATRAPALHAR (as travas, em código):
//   1. Na dúvida, todas. Nenhuma família passou do limiar → as 37 vão, como
//      sempre foram.
//   2. Continuação ("continua", "sim, pode", "tenta de novo", resposta a um
//      botão dela) repete a escolha anterior mais o que o pedido anterior usou.
//   3. Skill pelo menu "/" e pedido longo → todas.
//   4. A ferramenta `mais_ferramentas` vai sempre junto quando há corte. Se a
//      nvidia precisar de uma que ficou de fora, chama e recebe todas no
//      MESMO pedido (brains.js). E a rede aprende com esse erro.
//
// De onde ela aprende: sementes daqui, o histórico real dele (na primeira
// abertura, lido do eve.log: que ferramentas cada pedido usou de fato) e
// cada pedido novo.

"use strict";

const fs = require("node:fs");
const { tracos, normalizar } = require("./pensamento.js");
const { redigir } = require("./segredos.js");

const VERSAO = 1;
const DIM = 2048; // o mesmo espaço de traços da rede de linguagem
const OCULTOS = 32;
const LIMIAR = 0.3; // baixo de propósito: errar para MAIS ferramentas custa tokens; para menos, uma rodada
const MAX_EXEMPLOS = 1200;
const PALAVRAS_LONGO = 40; // pedido maior que isto é trabalho de várias etapas: todas
const META = "mais_ferramentas";

/// As famílias. Uma ferramenta pode estar em mais de uma (criar_pdf serve a
/// arquivos e a gastos). O NÚCLEO vai sempre: memória (ela consulta antes de
/// responder de cabeça) e o terminal, que é a saída geral dela.
const NUCLEO = ["consultar_memoria", "anotar_memoria", "run_command"];
const FAMILIAS = {
  arquivos: ["read_file", "write_file", "edit_file", "trash_file", "list_directory", "find_files", "ler_pdf", "criar_pdf", "clipboard"],
  mac: ["open_target", "applescript", "system_status", "notify", "clipboard", "list_directory"],
  web: ["web_search", "read_webpage", "navegador", "notion", "open_target"],
  agenda: [
    "create_reminder", "list_reminders", "cancel_reminder", "criar_evento", "listar_eventos", "apagar_evento",
    "criar_lembrete_app", "listar_lembretes_app", "apagar_lembrete_app", "notify",
  ],
  gastos: ["registrar_gasto", "consultar_gastos", "apagar_gasto", "calcular", "criar_pdf"],
  mensagens: ["send_message"],
  skills: ["usar_skill", "criar_skill", "salvar_conversa"],
  calculo: ["calcular"],
};
const NOMES_FAMILIAS = Object.keys(FAMILIAS);

/// De que famílias é cada ferramenta (para aprender com o que o agente usou).
const FAMILIAS_DE = {};
for (const [f, nomes] of Object.entries(FAMILIAS)) for (const n of nomes) (FAMILIAS_DE[n] ||= []).push(f);

// Frases de partida, como as da rede de linguagem. O que vale mesmo é o que
// ela aprende com ele; isto só dá o empurrão do primeiro dia.
const SEMENTES = [
  ["lê o arquivo da minha pasta de documentos", ["arquivos"]],
  ["abre o pdf do contrato e me resume", ["arquivos"]],
  ["procura o arquivo do curso nos downloads", ["arquivos"]],
  ["cria um pdf com esse texto", ["arquivos"]],
  ["apaga esses arquivos da pasta", ["arquivos"]],
  ["analisa os arquivos de download e os aplicativos instalados", ["arquivos", "mac"]],
  ["edita o arquivo e troca o nome", ["arquivos"]],
  ["o que tem na minha área de transferência", ["arquivos", "mac"]],
  ["como está meu computador", ["mac"]],
  ["abre o spotify", ["mac"]],
  ["aumenta o volume", ["mac"]],
  ["abre o finder na pasta de downloads", ["mac"]],
  ["quanto tem de bateria e disco livre", ["mac"]],
  ["liga para abrir junto com o mac", ["mac"]],
  ["pesquisa as notícias de hoje", ["web"]],
  ["quanto está o dólar hoje", ["web"]],
  ["lê esse link para mim", ["web"]],
  ["abre o sistema do trabalho no navegador", ["web"]],
  ["navega pelas telas do intraesd", ["web"]],
  ["aprende o sistema intraesd", ["web"]],
  ["lê o meu notion", ["web"]],
  ["pesquise sobre a empresa e anote no cérebro", ["web"]],
  ["me lembra amanhã às 9 de pagar a conta", ["agenda"]],
  ["cria um lembrete para quinta que vem", ["agenda"]],
  ["o que tenho na agenda esta semana", ["agenda"]],
  ["marca uma reunião no calendário sexta às 14h", ["agenda"]],
  ["apaga o lembrete de amanhã", ["agenda"]],
  ["quais lembretes eu tenho", ["agenda"]],
  ["gastei 30 reais no mercado", ["gastos"]],
  ["quanto sobra este mês", ["gastos"]],
  ["paguei a fatura do cartão", ["gastos"]],
  ["tenho 500 reais na conta", ["gastos"]],
  ["relatório dos meus gastos do mês em pdf", ["gastos", "arquivos"]],
  ["quanto é 15% de 2300", ["calculo"]],
  ["manda uma mensagem no whatsapp para a mãe", ["mensagens"]],
  ["envia um email para o joão", ["mensagens"]],
  ["manda um imessage dizendo que chego às 8", ["mensagens"]],
  ["salva esta conversa", ["skills"]],
  ["cria uma skill para resumir o dia", ["skills"]],
  ["roda a skill de resumir o dia", ["skills"]],
  // O que não precisa de família nenhuma: conversa e memória (o núcleo).
  ["me explica o que são redes neurais", []],
  ["o que você sabe sobre o meu trabalho", []],
  ["anota no cérebro o que conversamos", []],
  ["me fala sobre você", []],
  ["quanto ganha um trainee", ["web"]],
  // 07/12/2026: mais sementes escritas à mão, uma ou duas por família, nos
  // jeitos de pedir que ainda faltavam.
  ["transcreve esse vídeo do instagram", ["web", "arquivos"]],
  ["baixa o arquivo desse link", ["web", "arquivos"]],
  ["fecha os aplicativos que eu não estou usando", ["mac"]],
  ["muda o papel de parede", ["mac"]],
  ["qual a previsão do tempo para amanhã", ["web"]],
  ["quem ganhou o jogo ontem", ["web"]],
  ["muda a reunião de amanhã para as 16h", ["agenda"]],
  ["tenho algum compromisso na sexta", ["agenda"]],
  ["recebi meu salário de 3 mil", ["gastos"]],
  ["quanto gastei com mercado esse mês", ["gastos"]],
  ["divide 1250 por 7", ["calculo"]],
  ["responde a mensagem da maria no whatsapp", ["mensagens"]],
  ["lista minhas skills", ["skills"]],
  ["me conta uma curiosidade", []],
  ["me ajuda a escrever um texto para o linkedin", []],
];

// Palavras que não deixam dúvida. Valem como um voto ao lado da rede: com
// pouco histórico (45 pedidos dele em 29/11) a rede fica insegura e manda
// todas; a palavra certa resolve o óbvio. Só ACRESCENTAM família, nunca tiram.
const PISTAS = {
  arquivos: /\b(arquivos?|pastas?|pdf|planilha|documentos?|downloads?|desktop|mesa|txt|csv|docx?|xlsx?|\.md\b|leia o|ler o arquivo|curso)\b/,
  mac: /\b(abr(e|a|ir)( o| a)? (app|aplicativo|spotify|finder|safari|chrome)|volume|bateria|disco|mem[oó]ria ram|computador|mac\b|aplicativos?|apps?|instalad[oa]s?|tela cheia|brilho)\b/,
  web: /(https?:\/\/|www\.|\.com(\.br)?\b|\b(pesquis\w*|not[ií]cias?|internet|google|site|link|navega\w*|navegador|notion|intra\w*|sistema do trabalho|telas?|login|cota[cç][aã]o|d[oó]lar|pre[cç]o de|quanto (ganha|custa)|empresa)\b)/,
  agenda: /\b(lembr\w*|agenda|calend[aá]rio|compromisso|evento|reuni[aã]o|marca(r)? (uma|um|para)|amanh[aã]|semana que vem|que vem|segunda|ter[cç]a|quarta|quinta|sexta-feira que|s[aá]bado|domingo)\b/,
  gastos: /(r\$|\b(gast\w*|paguei|pagar|pagamento|saldo|fatura|cart[aã]o|reais|dinheiro|sobra\w*|entrada|sal[aá]rio|conta de luz|boleto|parcela\w*)\b)/,
  mensagens: /\b(whats(app)?|zap|e-?mail|imessage|sms|manda(r)? (uma )?(mensagem|msg)|envia(r)? (uma )?(mensagem|msg)|mensagem para)\b/,
  skills: /\b(skills?|salva(r)? (a |esta |essa )?conversa)\b/,
  calculo: /\b(calcul\w*|quanto (é|e|da|dá)|porcent\w*|\d+\s*%|\d+\s*[x*\/+-]\s*\d+)\b/,
};

/// Pedido de tarefa longa: ela vai até o fim (brains.PASSOS_TAREFA) em vez de
/// parar a cada 16 passos e pedir "Continua". 29/11/2026: "faça com que ela
/// possa fazer as tarefas dela de uma vez em vez de ficar me perguntando".
const TAREFA_LONGA =
  /\b(?:l[eê](?:ia|r)? (?:tud[oa]|todas?|todos|o resto)|fa[cç]a tudo|de uma vez|sem parar|at[ée] (?:o fim|terminar|acabar)|n[aã]o (?:precisa|precisa ficar|fique|fica) (?:parar|parando|perguntar|perguntando|me perguntar)|pode (?:ir|seguir|continuar) at[ée]|todas as (?:p[aá]ginas|telas|notas)|cada (?:tela|p[aá]gina|nota|arquivo))\b/i;

// Continuação: a escolha vem do pedido anterior.
const CONTINUACAO = /^(continua(r)?|segue|prossegue|pode (continuar|seguir|prosseguir)|sim\b|pode\b|ok\b|isso\b|vai\b|faz(e)? isso|tenta (de novo|novamente)|de novo|manda ver|bora|claro)/i;

function semeado(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/// Uma camada oculta (tanh) e uma sigmoide por família.
class RedeDeFerramentas {
  constructor({ semente = 7 } = {}) {
    const rng = semeado(semente);
    const al = (e) => (rng() * 2 - 1) * e;
    this.rng = rng;
    this.W1 = Array.from({ length: OCULTOS }, () => Float32Array.from({ length: DIM }, () => al(0.1)));
    this.b1 = new Float64Array(OCULTOS);
    this.W2 = NOMES_FAMILIAS.map(() => Float64Array.from({ length: OCULTOS }, () => al(0.1)));
    this.b2 = new Float64Array(NOMES_FAMILIAS.length).fill(-1); // começa achando que nenhuma família serve
  }

  _frente(idx) {
    const escala = 1 / Math.sqrt(idx.length || 1);
    const h = new Float64Array(OCULTOS);
    for (let j = 0; j < OCULTOS; j++) {
      let s = this.b1[j];
      const w = this.W1[j];
      for (const d of idx) s += w[d] * escala;
      h[j] = Math.tanh(s);
    }
    const p = this.W2.map((w, k) => {
      let s = this.b2[k];
      for (let j = 0; j < OCULTOS; j++) s += w[j] * h[j];
      return 1 / (1 + Math.exp(-s));
    });
    return { h, p, escala };
  }

  prever(texto) {
    const { p } = this._frente(tracos(texto));
    return Object.fromEntries(NOMES_FAMILIAS.map((f, k) => [f, p[k]]));
  }

  _passo(idx, alvo, taxa) {
    const { h, p, escala } = this._frente(idx);
    const dz = p.map((v, k) => v - (alvo.has(NOMES_FAMILIAS[k]) ? 1 : 0));
    const dh = new Float64Array(OCULTOS);
    for (let k = 0; k < this.W2.length; k++) {
      const w = this.W2[k];
      for (let j = 0; j < OCULTOS; j++) {
        dh[j] += w[j] * dz[k];
        w[j] -= taxa * dz[k] * h[j];
      }
      this.b2[k] -= taxa * dz[k];
    }
    for (let j = 0; j < OCULTOS; j++) {
      const g = dh[j] * (1 - h[j] * h[j]);
      if (g === 0) continue;
      const w = this.W1[j];
      for (const d of idx) w[d] -= taxa * g * escala;
      this.b1[j] -= taxa * g;
    }
  }

  treinar(exemplos, { epocas = 40, taxa = 0.1 } = {}) {
    const dados = exemplos.map(([t, fams]) => [tracos(t), new Set(fams)]);
    const ordem = dados.map((_, i) => i);
    for (let ep = 0; ep < epocas; ep++) {
      for (let i = ordem.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
      }
      for (const i of ordem) this._passo(dados[i][0], dados[i][1], taxa);
    }
  }
}

/// As famílias de um conjunto de ferramentas usadas (fora o núcleo).
function familiasDasFerramentas(nomes) {
  const fams = new Set();
  for (const n of nomes || []) {
    if (NUCLEO.includes(n) || n === META) continue;
    for (const f of FAMILIAS_DE[n] || []) fams.add(f);
  }
  // Uma ferramenta em duas famílias (criar_pdf): fica a que mais explica as
  // outras usadas; se não der para saber, as duas. Simples: mantém todas.
  return [...fams];
}

/// Os nomes de ferramenta que uma escolha de famílias libera.
function nomesDasFamilias(fams) {
  const nomes = new Set(NUCLEO);
  for (const f of fams) for (const n of FAMILIAS[f] || []) nomes.add(n);
  return [...nomes];
}

const palavrasDe = (t) => normalizar(t).split(" ").filter(Boolean);
// As pistas leem com acento (o "é" de "quanto é" importa) e em minúsculas.
const normalizarComAcento = (t) => String(t || "").toLowerCase();

class Seletor {
  constructor(salvo = {}, { log = () => {} } = {}) {
    this.log = log;
    this.exemplos = Array.isArray(salvo.exemplos) && salvo.versao === VERSAO ? salvo.exemplos.slice(-MAX_EXEMPLOS) : [];
    this.estatistica = { escolhas: 0, todas: 0, faltou: 0, ...(salvo.estatistica || {}) };
    this.treinar();
  }

  treinar() {
    this.rede = new RedeDeFerramentas();
    // As sementes contam menos que o histórico dele: entram uma vez, e cada
    // exemplo real entra duas.
    const dados = [...SEMENTES, ...this.exemplos, ...this.exemplos];
    this.rede.treinar(dados);
  }

  /// Decide as ferramentas do pedido. Devolve { nomes: [...] | null, familias, motivo }.
  /// `nomes: null` quer dizer TODAS (o comportamento de sempre).
  escolher(texto, { anterior = null, usadasAntes = [], esperandoResposta = false, viaSkill = false, anexo = false } = {}) {
    const todas = (motivo) => {
      this.estatistica.todas++;
      return { nomes: null, familias: null, motivo };
    };
    this.estatistica.escolhas++;
    if (viaSkill) return todas("skill pelo menu /");
    const palavras = palavrasDe(texto);
    if (palavras.length > PALAVRAS_LONGO) return todas("pedido longo");

    // Trava 2: continuação herda a escolha anterior e o que foi usado nela.
    const continua = esperandoResposta || CONTINUACAO.test(normalizar(texto)) && palavras.length <= 6;
    if (continua) {
      if (!anterior) return todas("continuação sem escolha anterior");
      const fams = new Set([...(anterior.familias || []), ...familiasDasFerramentas(usadasAntes)]);
      if (anterior.familias === null) return todas("continuação de um pedido com todas");
      return this._resultado(fams, "continuação");
    }

    const p = this.rede.prever(texto);
    const fams = new Set(NOMES_FAMILIAS.filter((f) => p[f] >= LIMIAR));
    const baixo = normalizarComAcento(texto);
    const pistas = NOMES_FAMILIAS.filter((f) => PISTAS[f].test(baixo) && !fams.has(f));
    for (const f of pistas) fams.add(f);
    if (anexo) fams.add("arquivos");
    // Trava 1: nenhuma família clara → todas. Medido no histórico dele
    // (29/11): o atalho "só o núcleo" para o que parecia conversa errou 8 de
    // 40 ("quais as notícias de hoje" sem web_search). Conversa de verdade não
    // chama ferramenta nenhuma, então mandar todas só custa tokens.
    if (!fams.size) {
      const maior = Math.max(...Object.values(p));
      return todas(`nenhuma família clara (maior ${Math.round(maior * 100)}%)`);
    }
    const porque = [...fams].map((f) => (pistas.includes(f) ? `${f} pela palavra` : `${f} ${Math.round(p[f] * 100)}%`));
    return this._resultado(fams, `rede (${porque.join(", ")})`);
  }

  _resultado(fams, motivo) {
    const familias = [...fams];
    return { nomes: nomesDasFamilias(familias), familias, motivo };
  }

  /// Depois do pedido: o que o agente usou de fato vira exemplo. `faltou`
  /// = ele precisou chamar mais_ferramentas (a escolha errou para menos).
  aprender(texto, usadas = [], { faltou = false, todas = false } = {}) {
    if (faltou) this.estatistica.faltou++;
    const reais = (usadas || []).filter((n) => n !== META);
    // Pedido que não usou ferramenta: só ensina quando a escolha tinha sido
    // "todas" (assim ela aprende que conversa não precisa de família).
    if (!reais.length && !todas) return false;
    if (CONTINUACAO.test(normalizar(texto)) && palavrasDe(texto).length <= 6) return false; // "continua" não diz nada do assunto
    const novo = [redigir(String(texto)).slice(0, 300), familiasDasFerramentas(reais)];
    this.exemplos.push(novo);
    if (this.exemplos.length > MAX_EXEMPLOS) this.exemplos.shift();
    // Treino rápido: o exemplo novo e uma amostra dos antigos (para não
    // esquecer o resto). Treinar tudo leva ~0,8 s com 1.200 exemplos e roda no
    // processo principal: travaria a janela depois de cada pedido. O treino
    // completo é na abertura.
    const amostra = [];
    for (let i = 0; i < 40 && this.exemplos.length > 1; i++) {
      amostra.push(this.exemplos[Math.floor(this.rede.rng() * (this.exemplos.length - 1))]);
    }
    this.rede.treinar([novo, novo, ...amostra, ...SEMENTES.slice(0, 10)], { epocas: 8 });
    return true;
  }

  /// Na primeira abertura: o histórico dele, do eve.log (já sem segredos:
  /// registro.js redige cada linha). Cada pedido e as ferramentas que usou.
  importarDoLog(texto) {
    const pares = [];
    let pedido = null;
    let usadas = [];
    for (const linha of String(texto).split("\n")) {
      const m = linha.match(/── #\d+ (?:escreveu|falou|disse): "(.*)"\s*$/);
      if (m) {
        pedido = m[1];
        usadas = [];
        continue;
      }
      const f = linha.match(/\] ferramenta: ([\w-]+)/);
      if (f && pedido) usadas.push(f[1]);
      if (/── #\d+ fim/.test(linha) && pedido) {
        if (!(CONTINUACAO.test(normalizar(pedido)) && palavrasDe(pedido).length <= 6) && !/cancelado/.test(linha)) {
          // O log antigo (antes de 28/11) tem chave sem redigir: não entra aqui.
          pares.push([redigir(pedido).slice(0, 300), familiasDasFerramentas(usadas)]);
        }
        pedido = null;
      }
    }
    this.exemplos.push(...pares);
    this.exemplos = this.exemplos.slice(-MAX_EXEMPLOS);
    if (pares.length) this.treinar();
    return pares.length;
  }

  salvar() {
    return { versao: VERSAO, exemplos: this.exemplos, estatistica: this.estatistica };
  }
}

/// Ler e salvar no disco, para o main.js.
function carregar(caminho, opcoes) {
  let salvo = {};
  try {
    salvo = JSON.parse(fs.readFileSync(caminho, "utf8"));
  } catch {}
  return new Seletor(salvo, opcoes);
}

module.exports = {
  Seletor, RedeDeFerramentas, carregar, familiasDasFerramentas, nomesDasFamilias,
  FAMILIAS, NUCLEO, META, LIMIAR, SEMENTES, CONTINUACAO, PALAVRAS_LONGO, TAREFA_LONGA,
};
