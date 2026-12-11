// main.js — processo principal da Sexta-Feira (a E.V.E até 25/11/2026).
//
// Dono de: janela, configuração, voz, escuta, estado, painel do sistema,
// lembretes e a ponte com a interface. O raciocínio vive em brains.js; as
// ações, em tools.js.
//
// Uma regra de arquitetura que vale a pena manter: o ESTADO é daqui, não da
// interface. A tecla de espaço, o atalho global, o clique na esfera e o modo
// de microfone sempre aberto precisam concordar sobre o que está acontecendo —
// se cada lado guardasse o seu palpite, divergiriam na primeira corrida.

const { app, BrowserWindow, ipcMain, shell, globalShortcut, Notification, dialog, screen, Tray, Menu, nativeImage, powerMonitor, net } = require("electron");
const { spawn, execFile } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const readline = require("node:readline");

const { createBrain, detectProvider, checkGemini, checkOpenAI, montarSystemPrompt, ORDEM_RESERVA, normalFrase, fioDe, PASSOS_TAREFA, entradaDoTurno } = require("./brains.js");

const {
  listarVozesEleven,
  vozesUsaveis,
  cotaEleven,
  sintetizarEleven,
  baixarPreview,
  explicarErroEleven,
  velocidadeValida,
} = require("./tts.js");
const ferramentas = require("./tools.js");
const { Vigia, abertaPeloVigia } = require("./vigia.js");
const { ROTULOS_CONFIRMACAO, filtroDeOpcoes, opcoesDela } = require("./escolhas.js");
const REPETIDAS_PARA_CORTAR = 8;
const registro = require("./registro.js");
const { temSegredo, redigir, servicoDe } = require("./segredos.js");
// O turno em andamento (para o log fechar o bloco) e os botões que a resposta
// vai deixar no chat (o pedido de sim de uma ferramenta, ou o `[opções: …]`)
// moram na SESSÃO de cada conversa desde 26/11/2026: s.turno e s.escolhas.
// Ver "CONVERSAS SIMULTÂNEAS" abaixo.
// "Executei vários passos e ainda não terminei. Quer que eu continue?" vem do
// código (brains.js), então os botões dele também.
const PERGUNTA_CONTINUAR = /ainda não terminei\. Quer que eu continue(?: de onde parei)?\?$/;
const sistema = require("./sistema.js");
const { Mente } = require("./iniciativa.js");
const { Pensamento } = require("./pensamento.js");
const { CerebroRede } = require("./cerebroRede.js");
const { appDaFrente, proximoCompromisso, CPU_ALTA_PCT } = require("./sentidos.js");
const clima = require("./clima.js");
const perguntas = require("./perguntas.js");
const { Lembretes, formatar: formatarQuando } = require("./lembretes.js");
const { Memoria } = require("./memoria.js");
const { Skills, PASTA: PASTA_SKILLS } = require("./skills.js");
const { Agentes } = require("./agentes.js");
const { lerPdf } = require("./pdf.js");
const calendario = require("./calendario.js");
const { Conversas } = require("./conversas.js");
const { Chats, TETO_ITENS } = require("./chats.js");
const { Aprendizados, pareceCorrecao, gerarCerebro } = require("./aprendizados.js");
const { gerarGlossario, gerarTravas } = require("./glossario.js");
const { Honestidade, contasDeCabeca } = require("./honestidade.js");
const { Notion } = require("./notion.js");
const { Navegador } = require("./navegador.js");
const { AchaNota } = require("./achaNota.js");
const seletorDeFerramentas = require("./seletor.js");
const roteadorDeNivel = require("./roteador.js");
const notionCofre = require("./notionCofre.js");
const web = require("./web.js");

// Fixa o nome ANTES de qualquer getPath: o app empacotado e o `npm start`
// passam a usar a mesma pasta de configuração.
//
// 25/11/2026: ela virou Sexta-Feira, mas as PASTAS continuam as da E.V.E.
// O nome do app decide onde o Electron procura o config — e é lá que moram as
// chaves, o histórico, os lembretes e o consumo. Trocar a pasta junto com o
// nome faria ela abrir sem cérebro, pedindo chave de novo. O log também fica
// onde sempre esteve (~/Library/Logs/E.V.E/eve.log).
app.setName("Sexta-Feira");
app.setPath("userData", path.join(app.getPath("appData"), "E.V.E"));
app.setAppLogsPath(path.join(app.getPath("home"), "Library", "Logs", "E.V.E"));

const PADROES = {
  nome: "Sexta-Feira",
  pronuncia: "Sexta-Feira",
  dono: "",
  estilo: "doce", // doce | direta | divertida
  proativa: true,
  tema: "sexta", // o tema do layout novo (25/11/2026); os antigos continuam na tela
  modoMic: "toque", // toque (espaço) | aberto (microfone sempre ligado)
  pausaFala: 2.5,   // segundos de silêncio até ela entender que você terminou
  notificacoes: true,
  // A rede neural (rede.js) pode mandar mensagem por conta própria: pausa,
  // dormir, cumprimentar, bateria. As travas ficam em iniciativa.js.
  iniciativa: true,
  // Fechar a janela tira o ícone do Dock: ela fica só na barra de menus.
  segundoPlano: true,
  abrirNoLogin: false,
  voice: "Luciana",
  rate: 195,
  pitch: 50, // 30…70, pelo comando [[pbas]] do `say`
  tts: "macos",
  mudo: false, // ela responde por escrito, sem falar
  // Velocidade da fala neural (0,7 a 1,2). Vale para a ElevenLabs; na voz do
  // macOS quem manda é `rate`, que já está em palavras por minuto.
  elevenVelocidade: 1.0,
  claro: false, // fundo claro; o tema continua escolhendo a cor de destaque
  // Chaves dos provedores de reserva. Quando há mais de uma configurada, a
  // E.V.E usa a principal e desce para a próxima quando aquela seca — foi o
  // que faltou na tarde em que a cota gratuita do Google acabou e ela emudeceu.
  groqKey: "",
  nvidiaKey: "",
  mistralKey: "",
  cerebrasKey: "",
  openrouterKey: "",
  groqModel: "",
  nvidiaModel: "",
  // Nível de inteligência (roteador.js): leve, equilibrado (a rede escolhe) ou máximo.
  nivelInteligencia: "equilibrado",
  mistralModel: "",
  // Chave e modelo do Gemini guardados à parte: a pesquisa na web usa o
  // grounding do Google e continua precisando deles mesmo se o cérebro mudar.
  geminiKey: "",
  geminiModel: "",
  // Buscadores da pesquisa na web. Nenhum é obrigatório: sem nenhum, sobram as
  // reservas sem chave — que não sabem preço, notícia nem resultado de jogo.
  tavilyKey: "",
  notionKey: "",
  serperKey: "",
  braveKey: "",
  langsearchKey: "",
  searxUrl: "",
  // Vazio = descobrir sozinha (subpasta do cofre do Obsidian, se houver um).
  memoriaDir: "",
  janela: null, // {largura, altura, maximizada} — o tamanho que você deixou
};

const INTERVALO_PAINEL = 2000; // ms entre leituras do estado da máquina
const ESPERA_PRIMEIRA_PALAVRA = 12; // s de silêncio inicial antes de desistir

// Arquivos que a E.V.E consegue olhar por dentro. O resto ela abre com as
// ferramentas, pelo caminho — não adianta mandar um binário para o modelo.
const ANEXO_TEXTO = /\.(txt|md|markdown|json|jsonl|csv|tsv|log|js|mjs|cjs|ts|tsx|jsx|py|rb|go|rs|java|kt|swift|c|h|cpp|hpp|cs|php|sh|zsh|bash|yml|yaml|toml|ini|conf|env|html|css|scss|xml|svg|sql|srt|vtt)$/i;
const ANEXO_IMAGEM = /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i;
const ANEXO_PDF = /\.pdf$/i;
const LIMITE_ANEXO = 8 * 1024 * 1024;

let win = null;
let brain = null;
let listener = null;
let sayProc = null;
let healthProbe = null;
let lembretes = null;
let memoria = null;
let skills = null;
let conversas = null;
let indiceSkills = null;
let agentes = null;
// Índice do cofre de .md já cortado no orçamento. Fica aqui, e não é lido na
// hora, porque o prompt é montado dentro do pedido — ver atualizarIndiceMemoria.
let indiceMemoria = null;
let aprendizados = null;
let indiceAprendizados = null;
let chats = null;

// ---------------------------------------------------------------------------
// CONVERSAS SIMULTÂNEAS (26/11/2026) — a regra mora em sessoes.js
// ---------------------------------------------------------------------------
// Cada conversa tem a sua sessão (cérebro e estado do turno); trocar de
// conversa não cancela a que saiu. Ela só fala em voz alta e só mexe na esfera
// pela conversa que está na tela. A trava do sim continua sendo do código: um
// "sim" numa conversa nunca aprova o que a outra pediu (escolhas.js).
const { Sessoes } = require("./sessoes.js");

function novaSessao(id) {
  const agora = Date.now();
  return {
    id,
    brain: null,
    // A partir de quando o cérebro DESTA sessão acompanha a conversa. O que o
    // histórico tem de antes disso ele não viu, e entra no prompt ("O FIO
    // DESTA CONVERSA"). Anda em três casos (25/11/2026): conversa nova ou
    // reaberta sem cérebro, "limpar", e provedor que secou no meio da tarefa.
    inicio: agora,
    // As notas do assunto, já lidas (memoria.relevantes): a pergunta de
    // continuação usa as do turno anterior.
    notas: [],
    // Notas e aprendizados que a conversa tocou: viram links no diário dela.
    ligacoes: new Set(),
    // A pergunta em andamento e quando começou: a troca de provedor no meio
    // dela move o início para AQUI, porque a pergunta já vai na mensagem.
    pergunta: { texto: "", desde: agora },
    // Os botões que a resposta vai deixar no chat (pedido de sim ou
    // `[opções: …]`). Saem no FIM da resposta, embaixo da fala.
    escolhas: null,
    correcao: false,
    // O que as ferramentas deste turno de fato fizeram (honestidade.js).
    honestidade: new Honestidade(),
    // O bloco do turno no log (registro.Turno).
    turno: null,
    ocupada: 0, // turnos de agente em andamento
    desdeDiario: agora, // o arquivo dela no Obsidian começa aqui
  };
}

const sessoes = new Sessoes({ criarSessao: novaSessao });
const sessaoDoTurno = () => sessoes.doTurno();
const naTela = (s) => sessoes.naTela(s);

/// Os itens da conversa de uma sessão: o historico.json se é a aberta,
/// o chats.json se ela está em segundo plano.
function itensDe(s = sessaoDoTurno()) {
  if (naTela(s) || !chats || !s.id) return lerHistorico();
  return chats.itensDe(s.id);
}

function criarCerebro(s, cfg = loadConfig()) {
  return createBrain(cfg, { prompt: (o = {}) => promptDoSistema({ ...o, sessao: s }) });
}

/// O que a conversa da sessão tem de antes do cérebro dela, para o prompt. Só
/// texto (cartão de arquivo não conta) e no máximo FIO_CARACTERES — contados
/// de trás para frente, porque o que importa é onde a conversa PAROU.
///
/// 26/11/2026: eram 1.800 caracteres e 12 falas, e voltar numa conversa
/// longa trazia só as últimas duas ou três respostas. Agora 5.000 e 24 (a
/// conta do custo em brains.js usa o mesmo número). No Groq, que conta tokens
/// por minuto, continua curto: ver fioDe em brains.js.
///
/// O limite de 48 horas que existia aqui saiu em 25/11/2026: com as conversas
/// na barra lateral, voltar numa de semana passada é justamente o caso em que
/// o fio mais importa.
function conversaAnterior(s = sessaoDoTurno(), provedor = null) {
  const { caracteres: FIO_CARACTERES, itens: FIO_ITENS } = fioDe(provedor);
  const turnos = itensDe(s).filter((i) => {
    const t = new Date(i.hora).getTime();
    return (i.quem === "voce" || i.quem === "eve") && !i.arquivo && t < s.inicio;
  });
  const saida = [];
  let resta = FIO_CARACTERES;
  for (const t of turnos.reverse()) {
    let texto = String(t.texto || "")
      .replace(/^\s*\|.*$/gm, "")     // tabela não cabe aqui
      .replace(/^\s*-{3,}\s*$/gm, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!texto) continue;
    if (texto.length > 300) texto = texto.slice(0, 300) + "…";
    if (texto.length > resta) break;
    resta -= texto.length;
    saida.unshift({ quem: t.quem, texto, hora: t.hora });
    if (saida.length >= FIO_ITENS) break;
  }
  return saida;
}
let painelTimer = null;
let ultimaAmostra = null;

let estadoAtual = "idle"; // idle | listening | thinking | speaking
let micAberto = false; // só no modo "aberto"
let avisouReserva = false;
let anexoPendente = null; // arquivo que vai junto com a próxima mensagem

// Fila de fala: as respostas chegam em pedaços (streaming), e cada pedaço vira
// uma fala. Sem fila, o pedaço novo cortaria o anterior no meio.
const filaFala = [];
let tocando = false;
let sessaoFala = 0;      // muda ao interromper: áudio atrasado é descartado
let ultimaFalada = { sessao: -1, texto: "" };
let preparoAdiantado = null; // {texto, promessa} — próximo áudio já sendo gerado

// ---------------------------------------------------------------------------
// Configuração — ~/Library/Application Support/E.V.E/
// ---------------------------------------------------------------------------
const configPath = () => path.join(app.getPath("userData"), "config.json");
const historicoPath = () => path.join(app.getPath("userData"), "historico.json");
const lembretesPath = () => path.join(app.getPath("userData"), "lembretes.json");

/// Traz a configuração das versões anteriores (E.V e ev-assistant), para a
/// chave da API e a voz escolhida não se perderem na troca de nome.
/// Quem já usava a E.V.E antes dos provedores de reserva tem a chave do Gemini
/// só em `apiKey`. Copiamos para `geminiKey` uma vez, para que trocar o cérebro
/// por outro provedor depois não leve a pesquisa na web embora.
function separarChaveDoGemini() {
  try {
    const cfg = loadConfig();
    if (cfg.geminiKey || cfg.provider !== "gemini" || !cfg.apiKey) return;
    cfg.geminiKey = cfg.apiKey;
    if (/^gemini/.test(cfg.model || "")) cfg.geminiModel = cfg.model;
    saveConfig(cfg);
    log("chave do Gemini separada para a pesquisa na web");
  } catch (err) {
    log("não consegui separar a chave do Gemini:", err.message);
  }
}

function migrarConfigAntiga() {
  try {
    if (fs.existsSync(configPath())) return;
    const antigos = [
      path.join(app.getPath("appData"), "E.V", "config.json"),
      path.join(app.getPath("appData"), "ev-assistant", "config.json"),
    ];
    for (const antigo of antigos) {
      if (!fs.existsSync(antigo)) continue;
      fs.mkdirSync(app.getPath("userData"), { recursive: true });
      fs.copyFileSync(antigo, configPath());
      fs.chmodSync(configPath(), 0o600);
      log("configuração migrada de", antigo);
      return;
    }
  } catch (err) {
    console.error("[Sexta-Feira] falha ao migrar configuração:", err.message);
  }
}

/// O nome novo chega para quem já usava: só troca o que ainda é o padrão
/// antigo. Se ele tinha escolhido outro nome, fica o dele.
function renomearParaSextaFeira() {
  try {
    const cfg = loadConfig();
    if (cfg.renomeadaSexta) return;
    if (!cfg.nome || cfg.nome === "E.V.E") cfg.nome = PADROES.nome;
    if (!cfg.pronuncia || cfg.pronuncia === "Ivi") cfg.pronuncia = PADROES.pronuncia;
    // O holográfico era o padrão, não uma escolha: vai para o tema novo.
    if (!cfg.tema || cfg.tema === "holografico") cfg.tema = PADROES.tema;
    cfg.renomeadaSexta = true;
    saveConfig(cfg);
    log("nome: E.V.E → Sexta-Feira");
  } catch (err) {
    log("não consegui renomear:", err.message);
  }
}

function loadConfig() {
  try {
    return { ...PADROES, ...JSON.parse(fs.readFileSync(configPath(), "utf8")) };
  } catch {
    return { ...PADROES };
  }
}

function saveConfig(cfg) {
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
  fs.writeFileSync(configPath(), JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

/// A chave do provedor principal mora na genérica (`apiKey`) desde antes da
/// corrente existir. Isso funciona enquanto ele é o principal — e só enquanto:
/// trocar de principal fazia o provedor ANTERIOR sair da corrente junto, sem
/// chave nenhuma, porque o `chaveDe` só aceita a genérica para quem está na
/// frente. Copiar para o campo próprio na primeira abertura desarma isso.
function migrarChavePrincipal() {
  const cfg = loadConfig();
  const dono = cfg.provider;
  if (!dono || !cfg.apiKey || cfg[`${dono}Key`]) return;
  cfg[`${dono}Key`] = cfg.apiKey;
  saveConfig(cfg);
  log(`chave do ${dono} copiada para o campo próprio (estava só na genérica)`);
}

/// A configuração que a interface pode ver — sem as chaves de API.
// Todos os provedores no formato OpenAI que a corrente conhece. O OpenRouter e
// o Cerebras estavam fora desta lista e sem campo na interface, embora o
// ORDEM_RESERVA e o chaveDe já os conhecessem — então não havia onde pôr a
// chave deles. Em 01/11 ele colou a do OpenRouter no campo do provedor
// PRINCIPAL, porque era o único campo que aceitava, e sem querer trocou o
// cérebro que estava funcionando. Não foi engano dele: era a interface que não
// tinha o campo.
const RESERVAS = ["groq", "nvidia", "mistral", "cerebras", "openrouter"];

/// Quem tem chave. O provedor que está como PRINCIPAL pode ter a chave na
/// genérica (`apiKey`) em vez do campo próprio — é o caso dele desde 01/11, com
/// o OpenRouter. Escrever essa regra em cada lugar que precisa dela é como
/// aparece um lugar que a esqueceu: a mensagem de "reservas salvas" listava
/// tudo menos o provedor em uso.
const temChave = (cfg, p) => !!(cfg[`${p}Key`] || (cfg.provider === p && cfg.apiKey));

function configPublica() {
  const cfg = loadConfig();
  return {
    nome: cfg.nome,
    pronuncia: cfg.pronuncia,
    dono: cfg.dono,
    estilo: cfg.estilo,
    proativa: cfg.proativa,
    tema: cfg.tema,
    modoMic: cfg.modoMic,
    pausaFala: cfg.pausaFala,
    notificacoes: cfg.notificacoes,
    iniciativa: cfg.iniciativa !== false,
    segundoPlano: cfg.segundoPlano !== false,
    abrirNoLogin: !!cfg.abrirNoLogin,
    voice: cfg.voice,
    rate: cfg.rate,
    pitch: cfg.pitch,
    tts: cfg.tts,
    mudo: !!cfg.mudo,
    claro: !!cfg.claro,
    nivelInteligencia: roteadorDeNivel.nivelValido(cfg.nivelInteligencia),
    temChave: !!cfg.apiKey,
    temEleven: !!cfg.elevenKey,
    // Só o fato de existir: a chave em si nunca desce para a interface.
    // Quais provedores têm chave, para a tela poder oferecer a escolha de quem
    // pensa primeiro sem nunca ver as chaves em si.
    // Quem tem chave. A regra do `apiKey` vale para TODOS e não só para o
    // Gemini e a Anthropic: quem está como principal pode ter a chave na
    // genérica, e tratar isso como ausência fazia o provedor em uso aparecer
    // como "sem chave" no seletor que escolhe justamente ele.
    disponiveis: ["gemini", "anthropic", ...RESERVAS].filter((p) => temChave(cfg, p)),
    // Um mapa em vez de temGroq/temNvidia/temMistral: provedor novo entrava em
    // três lugares e era esquecido em pelo menos um — foi assim que o
    // OpenRouter e o Cerebras ficaram sem campo na tela.
    temChaves: Object.fromEntries(RESERVAS.map((p) => [p, temChave(cfg, p)])),
    elevenVelocidade: cfg.elevenVelocidade,
    provider: cfg.provider || null,
    model: cfg.model || null,
    // Conexões: só se há chave, nunca a chave.
    conexoes: { notion: !!cfg.notionKey },
    // Só os NOMES, nunca as chaves: a tela precisa poder dizer a verdade sobre
    // a pesquisa sem nunca ver uma credencial.
    buscadores: web.buscadoresProntos({
      geminiKey: cfg.geminiKey || (cfg.provider === "gemini" ? cfg.apiKey : null),
      geminiModel: cfg.geminiModel || "gemini-flash-latest",
      tavilyKey: cfg.tavilyKey,
      serperKey: cfg.serperKey,
      braveKey: cfg.braveKey,
      langsearchKey: cfg.langsearchKey,
      searxUrl: cfg.searxUrl,
    }),
  };
}

const send = (channel, payload) => {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
};

// ---------------------------------------------------------------------------
// Diagnóstico — ~/Library/Logs/E.V.E/eve.log
// ---------------------------------------------------------------------------
let logFile = null;
let linhasDesdeRotacao = 0;
let turnosNaSessao = 0;

function log(...parts) {
  // Data em toda linha (registro.js): só a hora tornava um mês de log ilegível.
  const line = registro.linha(parts);
  console.log(line);
  try {
    if (!logFile) {
      logFile = path.join(app.getPath("logs"), "eve.log");
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      registro.rotacionar(logFile);
    }
    // Conferir o tamanho a cada linha seria um stat por linha; a cada 500 basta.
    if (++linhasDesdeRotacao >= 500) {
      linhasDesdeRotacao = 0;
      registro.rotacionar(logFile);
    }
    fs.appendFileSync(logFile, line + "\n");
  } catch {}
}

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------
function setEstado(s, rotulo) {
  // A esfera é da conversa que está na tela: a que trabalha em segundo plano
  // não a põe para "pensar" (CONVERSAS SIMULTÂNEAS).
  if (!naTela()) return;
  const mudou = s !== estadoAtual;
  estadoAtual = s;
  send("ev:state", { state: s, rotulo, micAberto });
  if (mudou) atualizarBandeja();
}

// ---------------------------------------------------------------------------
// Histórico da conversa (o que aparece na tela)
// ---------------------------------------------------------------------------
function lerHistorico() {
  try {
    const h = JSON.parse(fs.readFileSync(historicoPath(), "utf8"));
    return Array.isArray(h) ? h.slice(-TETO_ITENS) : [];
  } catch {
    return [];
  }
}

/// Arquivos que ELA criou e que a interface pode abrir ou copiar.
///
/// Os botões do cartão mandam um caminho de volta para cá, e o caminho vem da
/// interface. Sem esta lista, qualquer coisa que conseguisse falar com a
/// interface pediria "abra /qualquer/coisa" e o processo principal abriria —
/// a lista transforma "abrir arquivo" em "abrir o arquivo que ela fez".
const arquivosLiberados = new Set();

function liberarArquivo(caminho) {
  if (caminho) arquivosLiberados.add(path.resolve(caminho));
}

function arquivoLiberado(caminho) {
  const alvo = path.resolve(String(caminho || ""));
  if (!arquivosLiberados.has(alvo)) return { erro: "esse arquivo não foi criado por ela" };
  if (!fs.existsSync(alvo)) return { erro: "o arquivo não está mais nesse lugar (foi movido ou apagado)" };
  return { alvo };
}

/// Um arquivo novo entra no histórico como item próprio: é o que faz o cartão
/// voltar quando ele fecha e abre o app, em vez de sumir com a sessão.
function anotarArquivo(arquivo) {
  liberarArquivo(arquivo.caminho);
  anotar("eve", `📎 ${arquivo.nome}`, { arquivo });
  sendDaConversa("ev:arquivo", arquivo);
  log("arquivo criado:", arquivo.caminho, `${arquivo.paginas || "?"} página(s)`, `${arquivo.bytes || 0} bytes`);
}

function anotar(quem, texto, extra = {}) {
  if (!texto) return;
  const item = { quem, texto, hora: new Date().toISOString(), ...extra };
  const s = sessaoDoTurno();
  try {
    // A conversa que ele deixou e ela continuou: a resposta entra NELA.
    if (!naTela(s) && chats && s.id) {
      chats.acrescentar(s.id, item);
      return item;
    }
    const h = lerHistorico();
    h.push(item);
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(historicoPath(), JSON.stringify(h.slice(-TETO_ITENS)));
  } catch {}
  return item;
}

/// Manda para a tela só o que é da conversa que está NA tela.
function sendDaConversa(canal, dados) {
  if (naTela()) send(canal, dados);
}

// ---------------------------------------------------------------------------
// Voz
// ---------------------------------------------------------------------------
/// Tira do texto o que não se fala. A resposta é mostrada no chat em markdown
/// leve, mas lida em voz alta precisa virar fala: sem asteriscos, sem crase de
/// código, sem URL soletrada.
/// Tem alguma coisa dita aqui? "...", "—", " . . . " não têm. Serve para não
/// falar enchimento e para não gravar enchimento no histórico da conversa.
// Parágrafo inteiro que é só a oferta de ajuda do fim da resposta.
const FECHO_PRONTO =
  /^(?:se (?:precisar|quiser)[^.!?\n]{0,80}(?:é só|basta|me) (?:avisar|mandar|falar|chamar|pedir)|(?:precisa|quer) de mais alguma coisa|(?:qualquer coisa|estou à disposição)[^.!?\n]{0,40})[.!?]?\s*(?:😊|🙂)?$/i;

function temConteudo(texto) {
  return /[\p{L}\p{N}]/u.test(String(texto || ""));
}

const { numerosParaFala } = require("./falaNumeros.js");

function limparParaFala(texto) {
  return String(texto || "")
    .replace(/```[\s\S]*?```/g, " … o código está na tela … ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " o link que está na tela ")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/[*_#>|]/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    // Por último, com o texto já limpo: "R$ 327,64" vira "trezentos e vinte e
    // sete reais e sessenta e quatro centavos" (ver falaNumeros.js).
    .replace(/[\s\S]+/, (t) => numerosParaFala(t));
}

function vozAtual() {
  const cfg = loadConfig();
  return {
    voice: cfg.voice || PADROES.voice,
    rate: Number(cfg.rate) || PADROES.rate,
    pitch: Number(cfg.pitch) || PADROES.pitch,
  };
}

/// Depois de terminar de falar: no modo de microfone aberto, volta a ouvir.
/// Falar e ouvir ao mesmo tempo faria a E.V.E transcrever a própria voz.
function aoTerminarFala() {
  if (loadConfig().modoMic === "aberto" && micAberto) {
    setTimeout(() => {
      if (micAberto && estadoAtual !== "listening") tell("START");
    }, 350);
  }
}

/// Põe uma fala na fila. As respostas chegam em pedaços, e cada pedaço passa
/// por aqui: sem fila, o pedaço seguinte cortaria o anterior no meio da frase.
function speak(texto) {
  // Mudo: a resposta já está escrita na tela, então não há o que fazer aqui.
  // Nada entra na fila — gerar o áudio e não tocar gastaria cota da ElevenLabs
  // por som que ninguém ia ouvir.
  if (loadConfig().mudo) return;
  // Só a conversa que está na tela fala em voz alta; a outra escreve na dela.
  if (!naTela()) return;

  const fala = limparParaFala(texto);
  if (!fala) return;
  filaFala.push(fala);
  // A fila toca FORA do contexto do turno que a acordou: senão, se ele trocar
  // de conversa no meio, as falas seguintes (já de outra conversa) herdariam a
  // sessão velha e seriam caladas pelo naTela acima.
  if (!tocando) sessoes.fora(() => tocarProxima());
}

/// Gera (ou escolhe) o áudio de uma fala. Devolve o caminho de um MP3 quando a
/// ElevenLabs está em uso, ou null para falar pelo `say` do macOS.
async function prepararAudio(texto, cfg, anterior = "") {
  if (!(cfg.tts === "elevenlabs" && cfg.elevenKey && cfg.elevenVoiceId)) return null;

  const mp3 = await sintetizarEleven(texto, {
    apiKey: cfg.elevenKey,
    voiceId: cfg.elevenVoiceId,
    rapido: !!cfg.elevenRapido,
    velocidade: cfg.elevenVelocidade,
    anterior,
  });
  // A cota da ElevenLabs é em caracteres por mês: entra no histórico de
  // consumo (papel "voz") só depois que a síntese deu certo.
  agentes?.registrarFala(texto.length);
  const arquivo = path.join(os.tmpdir(), `eve-fala-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.mp3`);
  fs.writeFileSync(arquivo, mp3);
  return arquivo;
}

function tocarArquivo(arquivo, sessao) {
  return new Promise((resolve) => {
    sayProc = execFile("/usr/bin/afplay", [arquivo], () => {
      sayProc = null;
      fs.unlink(arquivo, () => {});
      resolve();
    });
    if (sessao !== sessaoFala) stopProcessoAtual();
  });
}

function falarComMacOS(texto) {
  return new Promise((resolve) => {
    const { voice, rate, pitch } = vozAtual();
    // [[pbas N]] é o comando embutido do `say` que muda a altura da voz —
    // é o que dá o controle de "tom" pedido nas configurações.
    const comTom = pitch && pitch !== 50 ? `[[pbas ${Math.round(pitch)}]] ${texto}` : texto;

    sayProc = execFile("/usr/bin/say", ["-v", voice, "-r", String(rate), comTom], (err) => {
      sayProc = null;
      if (err && !err.killed && /Voice.*not found/i.test(err.message || "")) {
        log("voz indisponível:", voice, "— voltando para", PADROES.voice);
        const cfg = loadConfig();
        delete cfg.voice;
        saveConfig(cfg);
        send("ev:error", {
          message: `A voz "${voice}" não está mais instalada. Voltei para a ${PADROES.voice}.`,
        });
      }
      resolve();
    });
  });
}

async function tocarProxima() {
  if (!filaFala.length) {
    tocando = false;
    if (estadoAtual === "speaking") setEstado("idle");
    aoTerminarFala();
    return;
  }

/// Explica a falha da voz neural. Quando o motivo é cota, vai buscar a data em
/// que ela renova — "a cota acabou" sem data não diz se a voz volta hoje ou no
/// mês que vem, e é a primeira coisa que ele quer saber.
async function avisoDaVoz(err, cfg) {
  const base = explicarErroEleven(err);
  if (!/cota da elevenlabs acabou/i.test(base)) return base;
  const cota = await cotaEleven(cfg.elevenKey).catch(() => null);
  if (!cota?.renova) return base;
  const quando = new Date(cota.renova * 1000).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
  });
  return base.replace("Ela renova sozinha;", `Ela renova em ${quando};`);
}

  tocando = true;
  const sessao = sessaoFala;
  const texto = filaFala.shift();
  const cfg = loadConfig();
  setEstado("speaking");

  // Enquanto este pedaço toca, o próximo já está sendo gerado. É o que tira o
  // silêncio entre uma frase e outra quando a voz é da ElevenLabs.
  // A frase anterior DESTA resposta vai junto, para a entonação continuar de
  // onde parou em vez de recomeçar a cada frase.
  const anterior = ultimaFalada.sessao === sessao ? ultimaFalada.texto : "";
  let promessa = null;
  if (preparoAdiantado && preparoAdiantado.texto === texto) promessa = preparoAdiantado.promessa;
  preparoAdiantado = null;

  let arquivo = null;
  try {
    if (promessa) arquivo = await promessa;
    // 05/11: o adiantado que falhava virava `null` em silêncio, e a frase
    // saía na voz do macOS no meio de uma resposta na voz da ElevenLabs —
    // "meio português, meio americano". Falhou adiantado: tenta de novo agora,
    // e só cai para o macOS se falhar outra vez, com o motivo no log.
    if (!arquivo) arquivo = await prepararAudio(texto, cfg, anterior);
  } catch (err) {
    log("elevenlabs falhou:", err.status || "", err.message, "→ voz do macOS");
    if (!avisouReserva) {
      avisouReserva = true;
      send("ev:notice", { message: await avisoDaVoz(err, cfg) });
    }
  }
  if (sessao !== sessaoFala) return; // interrompida enquanto gerava

  ultimaFalada = { sessao, texto };
  if (filaFala.length) {
    const seguinte = filaFala[0];
    preparoAdiantado = {
      texto: seguinte,
      promessa: prepararAudio(seguinte, cfg, texto).catch((err) => {
        log("elevenlabs falhou ao adiantar:", err.status || "", err.message, "— tento de novo na hora");
        return null;
      }),
    };
  }

  if (arquivo) await tocarArquivo(arquivo, sessao);
  else await falarComMacOS(texto);

  if (sessao !== sessaoFala) return;
  tocarProxima();
}

function stopProcessoAtual() {
  if (sayProc) {
    sayProc.kill();
    sayProc = null;
  }
}

/// Cala a boca agora: limpa a fila, derruba o áudio em curso e invalida o que
/// já estava sendo gerado (sessão nova), para nada chegar atrasado e tocar
/// sozinho depois.
function stopSpeaking() {
  sessaoFala++;
  filaFala.length = 0;
  preparoAdiantado = null;
  tocando = false;
  stopProcessoAtual();
}

/// Vozes de português instaladas no macOS. O nome pode conter parênteses e
/// espaços ("Flo (Português (Brasil))"), então o nome é tudo antes do idioma.
function listarVozes() {
  return new Promise((resolve) => {
    execFile("/usr/bin/say", ["-v", "?"], { maxBuffer: 1024 * 1024 }, (err, stdout) => {
      if (err) return resolve([]);
      const NOVIDADE =
        /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Bubbles|Jester|Superstar|Trinoids|Wobble|Bad|Bahh|Bells|Boing)\b/;

      const vozes = [];
      for (const linha of stdout.split("\n")) {
        const m = linha.match(/^(.*?)\s+([a-z]{2}_[A-Z]{2})\s+#\s*(.*)$/);
        if (!m) continue;
        const [, nome, idioma, exemplo] = m;
        if (!/^pt_/.test(idioma)) continue;

        let qualidade = "padrão";
        if (/premium/i.test(nome)) qualidade = "premium";
        else if (/enhanced|aprimorad/i.test(nome)) qualidade = "aprimorada";
        else if (NOVIDADE.test(nome)) qualidade = "novidade";

        vozes.push({ nome, idioma, exemplo, qualidade });
      }

      const peso = { premium: 0, aprimorada: 1, padrão: 2, novidade: 3 };
      vozes.sort(
        (a, b) =>
          peso[a.qualidade] - peso[b.qualidade] ||
          (a.nome === PADROES.voice ? -1 : b.nome === PADROES.voice ? 1 : a.nome.localeCompare(b.nome))
      );
      resolve(vozes);
    });
  });
}

// ---------------------------------------------------------------------------
// Notificações
// ---------------------------------------------------------------------------
// 30/11/2026: "quando ela tiver que me avisar de algo, ela pode tanto mandar a
// msg pelo chat quanto me mandar uma notificação". Os avisos dela vão sempre
// para os dois (chat + notificação), e a notificação aceita RESPOSTA: o que
// ele escreve ali entra na conversa como se fosse no chat (aoResponder).
async function notificar({ titulo, mensagem, aoClicar, aoResponder }) {
  if (!loadConfig().notificacoes) return;
  try {
    if (Notification.isSupported()) {
      const n = new Notification({
        title: titulo || loadConfig().nome || "Sexta-Feira",
        body: mensagem,
        silent: false,
        ...(aoResponder ? { hasReply: true, replyPlaceholder: "Responder…" } : {}),
      });
      n.on("click", () => {
        mostrarJanela();
        aoClicar?.();
      });
      if (aoResponder) {
        n.on("reply", (_e, texto) => {
          const t = String(texto || "").trim();
          if (!t) return;
          log("notificação: ele respondeu por ali");
          aoResponder(t); // a resposta já ensina a rede (Mente.ouviu): sem somar o clique
        });
      }
      n.show();
      return;
    }
  } catch (err) {
    log("notificação pelo Electron falhou:", err.message);
  }
  // Reserva: o próprio macOS, pelo osascript.
  execFile("/usr/bin/osascript", [
    "-e",
    `display notification ${JSON.stringify(mensagem)} with title ${JSON.stringify(titulo || loadConfig().nome || "Sexta-Feira")}`,
  ]);
}

// ---------------------------------------------------------------------------
// Painel do sistema
// ---------------------------------------------------------------------------
async function amostrarPainel() {
  try {
    ultimaAmostra = await sistema.amostrar();
    send("ev:metrics", ultimaAmostra);
  } catch (err) {
    log("painel do sistema falhou:", err.message);
  }
}

function iniciarPainel() {
  clearInterval(painelTimer);
  amostrarPainel();
  painelTimer = setInterval(() => {
    // Janela escondida não precisa de painel atualizado; poupa CPU e bateria.
    if (win && !win.isDestroyed() && win.isVisible() && !win.isMinimized()) amostrarPainel();
  }, INTERVALO_PAINEL);
}

// ---------------------------------------------------------------------------
// Escuta — processo Swift com SFSpeechRecognizer (pt-BR)
// ---------------------------------------------------------------------------
function startListener() {
  const bin = app.isPackaged
    ? path.join(process.resourcesPath, "native", "ev-listen")
    : path.join(__dirname, "native", "ev-listen");

  if (!fs.existsSync(bin)) {
    log("motor de escuta não encontrado em", bin);
    send("ev:error", { message: "Motor de escuta não encontrado. Rode: npm run install-app" });
    return;
  }

  listener = spawn(bin, [], { stdio: ["pipe", "pipe", "pipe"] });

  listener.on("error", (err) => {
    log("falha ao iniciar o motor de escuta:", err.message);
    send("ev:error", { message: "Não consegui iniciar a escuta: " + err.message });
    listener = null;
  });

  listener.stderr.on("data", (d) => log("[ev-listen]", d.toString().trim()));

  readline.createInterface({ input: listener.stdout }).on("line", (line) => {
    let evt;
    try {
      evt = JSON.parse(line);
    } catch {
      return;
    }

    if (evt.type !== "level" && evt.type !== "partial") log("escuta →", line);

    if (evt.type === "listening") setEstado("listening");
    if (evt.type === "partial") send("ev:heard", { text: evt.text, final: false });
    if (evt.type === "level") send("ev:level", { value: evt.value });
    if (evt.type === "error") send("ev:error", { message: evt.message });
    if (evt.type === "pong") healthProbe?.("pong");
    if (evt.type === "timeout") log("escuta: pausa de", evt.silence + "s");
    if (evt.type === "notice") send("ev:notice", { message: evt.message });
    if (evt.type === "waiting-permission") {
      send("ev:notice", { message: "Aguardando sua permissão de microfone…" });
    }

    if (evt.type === "recog-error") {
      const conhecidos = {
        1101: "O modelo de ditado em português não está instalado. Ative o Ditado em Ajustes do Sistema › Teclado › Ditado.",
        1110: "Não ouvi nada. Fale um pouco mais alto ou mais perto do microfone.",
        203: "Não consegui entender o áudio. Verifique se o microfone certo está selecionado.",
        1700: "O reconhecimento de fala não está autorizado para este app.",
      };
      send("ev:error", {
        message:
          conhecidos[evt.code] || `Reconhecimento falhou (${evt.domain} ${evt.code}): ${evt.message}`,
      });
    }

    if (evt.type === "final") {
      const texto = (evt.text || "").trim();
      send("ev:level", { value: 0 });
      if (texto) {
        send("ev:heard", { text: texto, final: true });
        ask(texto, "voz");
      } else if (micAberto && loadConfig().modoMic === "aberto") {
        // Silêncio no modo aberto: volta a escutar em vez de desligar.
        setTimeout(() => micAberto && tell("START"), 400);
      } else {
        setEstado("idle");
      }
    }
  });

  listener.on("exit", (code) => {
    log("motor de escuta encerrou (código " + code + ")");
    listener = null;
  });
}

/// Diz ao motor de escuta quanto silêncio ainda é "a mesma frase". Sem isso ele
/// usa 2,5 s; quem fala pausado prefere mais.
function ajustarEscuta() {
  const cfg = loadConfig();
  tell(`TIMEOUT ${Number(cfg.pausaFala) || PADROES.pausaFala} ${ESPERA_PRIMEIRA_PALAVRA}`);
}

/// Manda um comando para o motor de escuta, reerguendo o processo se ele caiu.
function tell(cmd) {
  if (!listener) {
    startListener();
    if (!listener) return false;
  }
  try {
    listener.stdin.write(cmd + "\n");
    log("escuta ←", cmd);
    return true;
  } catch (err) {
    log("erro ao enviar", cmd, err.message);
    send("ev:error", { message: "A escuta parou de responder. Reinicie a Sexta-Feira." });
    listener = null;
    return false;
  }
}

/// Um único lugar decide o que o espaço, o clique na esfera e o ⌥Espaço fazem.
function mic(acao = "toggle") {
  const cfg = loadConfig();
  const aberto = cfg.modoMic === "aberto";

  if (acao === "start") {
    stopSpeaking();
    // Falar de novo enquanto ela pensa quer dizer "deixa essa pra lá".
    if (estadoAtual === "thinking") brain?.cancelar?.();
    if (aberto) micAberto = true;
    tell("START");
  } else if (acao === "stop") {
    if (aberto) micAberto = false;
    tell("STOP");
  } else {
    // toggle
    if (aberto) {
      micAberto = !micAberto;
      if (micAberto) {
        stopSpeaking();
        if (estadoAtual === "thinking") brain?.cancelar?.();
        tell("START");
      } else {
        tell("STOP");
        stopSpeaking();
        setEstado("idle");
      }
    } else if (estadoAtual === "listening") {
      tell("STOP");
    } else if (estadoAtual === "speaking" || estadoAtual === "thinking") {
      stopSpeaking();
      brain?.cancelar?.();
      setEstado("idle");
    } else {
      tell("START");
    }
  }
  send("ev:mic", { modo: cfg.modoMic, aberto: micAberto });
}

// ---------------------------------------------------------------------------
// Erros da API traduzidos para algo acionável
// ---------------------------------------------------------------------------
function explicarErro(err) {
  const raw = err?.error?.error?.message || err?.message || String(err);
  const status = err?.status;

  if (/api key not valid|API_KEY_INVALID/i.test(raw)) {
    return {
      tela: "Chave do Gemini inválida. Gere outra em aistudio.google.com › Get API key.",
      voz: "Minha chave do Gemini não é válida. Gere uma nova no Google AI Studio.",
    };
  }
  // "limit: 0" não é limite consumido: é conta sem nível gratuito nesse modelo.
  if (err?.semCota || /limit:\s*0\b/i.test(raw)) {
    return {
      tela:
        "Sua chave do Google não tem cota gratuita para nenhum modelo. Gere outra em " +
        "aistudio.google.com usando “Create API key in new project”.",
      voz:
        "Sua chave do Google não tem plano gratuito para nenhum modelo. " +
        "Gere uma chave nova no AI Studio, criando em um projeto novo.",
    };
  }
  if (err?.cotaDiaria) {
    return {
      tela:
        "O limite diário gratuito do Gemini acabou em todos os modelos da sua conta. " +
        "Ele renova à meia-noite no horário do Pacífico — de madrugada aqui.",
      voz: "Acabou meu limite gratuito do Gemini por hoje. Ele renova de madrugada.",
    };
  }
  if (/quota|RESOURCE_EXHAUSTED/i.test(raw) || status === 429) {
    const segundos =
      err?.esperarSegundos || Number((raw.match(/retry in ([\d.]+)s/i) || [])[1]) || null;
    return {
      tela: segundos
        ? `Limite por minuto do Gemini. Já esperei e ainda não liberou; tente em ${Math.ceil(segundos)} segundos.`
        : "Limite de uso do Gemini atingido. Já tentei esperar; tente de novo em um minuto.",
      voz: segundos
        ? `Ainda estou no limite por minuto do Gemini. Tenta de novo em ${Math.ceil(segundos)} segundos.`
        : "Ainda estou no limite de uso do Gemini. Tenta de novo em um minuto.",
    };
  }
  // 503: fila do Google, não problema da conta. Ela já esperou e já tentou
  // outros modelos antes de chegar aqui — por isso a mensagem fala em minutos.
  if (err?.sobrecarga) {
    return {
      tela:
        "Os modelos do Gemini estão lotados agora (erro 503). Já esperei e já tentei outros; " +
        "costuma liberar em alguns minutos.",
      voz: "O Gemini está lotado neste momento. Já tentei esperar e trocar de modelo; me chama de novo daqui a alguns minutos.",
    };
  }
  if (err?.semModelo) {
    return {
      tela: "Nenhum modelo do Gemini aceitou o pedido. A lista da sua conta está em ~/Library/Logs/E.V.E/eve.log.",
      voz: "Nenhum modelo do Gemini aceitou meu pedido. Registrei os detalhes no log.",
    };
  }
  if (/is not found for API version|NOT_FOUND/i.test(raw)) {
    return {
      tela: "O modelo pedido não existe nesta conta. Vou tentar outro automaticamente.",
      voz: "Esse modelo não existe na sua conta. Vou tentar outro.",
    };
  }
  if (/credit balance is too low/i.test(raw)) {
    return {
      tela: "Sua conta da Anthropic está sem créditos. Adicione em console.anthropic.com › Plans & Billing.",
      voz: "Sua conta da Anthropic está sem créditos.",
    };
  }
  // Limite batido em provedor no formato OpenAI (Groq, Mistral, Cerebras,
  // OpenRouter). Nenhum deles manda quantos segundos faltam, como o Google faz,
  // então não há o que esperar: ou tem outro provedor configurado, ou é hora.
  if (err?.limiteBatido || /rate limit|too many requests|quota/i.test(raw)) {
    const cfg = loadConfig();
    const temReserva =
      [cfg.groqKey, cfg.nvidiaKey, cfg.mistralKey, cfg.cerebrasKey, cfg.openrouterKey].filter(Boolean)
        .length > 1;
    return {
      tela: temReserva
        ? "Todos os provedores configurados estão no limite agora. Tente de novo em alguns minutos."
        : "O provedor atual bateu o limite. Em Configurações › Chaves você pode adicionar um provedor de reserva (o Mistral tem o teto mais alto).",
      voz: temReserva
        ? "Todos os provedores que eu tenho bateram o limite agora. Me chama daqui a alguns minutos."
        : "Esse provedor bateu o limite. Você pode me dar uma chave de reserva nas configurações.",
    };
  }
  if (status === 401 || /authentication/i.test(raw)) {
    return {
      tela: "Chave da API inválida ou revogada.",
      voz: "Minha chave de acesso não está funcionando.",
    };
  }
  if (status === 403) {
    return { tela: "Esta chave não tem permissão para o modelo configurado.", voz: "Minha chave não tem permissão para esse modelo." };
  }
  if (status === 404) {
    return {
      tela: `Modelo indisponível para esta conta (${loadConfig().model || "padrão"}).`,
      voz: "O modelo que eu uso não está disponível na sua conta.",
    };
  }
  if (status >= 500) {
    return { tela: "O serviço de IA está instável agora. Tente de novo em instantes.", voz: "O serviço está instável agora." };
  }
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|network|ETIMEDOUT/i.test(raw)) {
    return { tela: "Sem conexão com a internet.", voz: "Estou sem conexão com a internet." };
  }
  return { tela: raw, voz: "Tive um problema ao processar isso." };
}

// ---------------------------------------------------------------------------
// Cérebro
// ---------------------------------------------------------------------------
/// O prompt é montado na hora de cada pedido, com nome, estilo, data, estado
/// da máquina e lembretes pendentes já dentro.
function promptDoSistema({ canal, provedor, sessao } = {}) {
  const cfg = loadConfig();
  const s = sessao || sessaoDoTurno();
  return montarSystemPrompt({
    nome: cfg.nome,
    pronuncia: cfg.pronuncia,
    dono: cfg.dono,
    estilo: cfg.estilo,
    proativa: cfg.proativa,
    canal: canal || "voz",
    estadoSistema: sistema.resumo(ultimaAmostra),
    lembretes: lembretes ? lembretes.listar().slice(0, 8) : [],
    memoria: indiceMemoria,
    skills: indiceSkills,
    notasAbertas: s.notas,
    conversaAnterior: conversaAnterior(s, provedor),
    tituloConversa: (naTela(s) ? chats?.aberta().titulo : chats?.tituloDeId(s.id)) || "",
    aprendizados: indiceAprendizados,
    correcao: s.correcao,
    agora: new Date(),
  });
}

/// O índice do cofre fica em memória porque o prompt é montado de forma
/// síncrona, dentro do pedido. Ler a pasta aqui transformaria cada pergunta em
/// uma ida ao disco; então lemos antes de perguntar e no começo.
/// Manda o painel de agentes para a tela. A ordem é a da corrente de socorro,
/// para o painel mostrar quem substitui quem quando um seca.
function enviarAgentes() {
  if (!agentes) return;
  const cfg = loadConfig();
  const principal = cfg.provider || null;
  const ordem = [principal, ...ORDEM_RESERVA.filter((p) => p !== principal)].filter(Boolean);
  const temChave = (p) =>
    p === "gemini" || p === "anthropic"
      ? !!(cfg[`${p}Key`] || (cfg.provider === p && cfg.apiKey))
      : !!cfg[`${p}Key`];
  send("ev:agents", agentes.resumo(ordem.filter(temChave)));
}

function iniciarMemoria() {
  // `memoriaDir` no config manda; sem ele, a memória vai para uma subpasta do
  // cofre que ele já abre no Obsidian (ver PASTA em memoria.js).
  memoria = new Memoria({
    pasta: loadConfig().memoriaDir || undefined,
    onDebug: (msg) => log("memória:", msg),
  });
  log("memória em:", memoria.pasta);
  // Os aprendizados moram dentro da memória (aprendizados/), para o Obsidian
  // ver um cérebro só: memória, aprendizados, conversas e skills ligados pela
  // nota CEREBRO.md.
  aprendizados = new Aprendizados({ pasta: memoria.pasta, onDebug: (msg) => log(msg) });
  // A rede neural anota no mesmo cérebro, na pasta rede/ (cerebroRede.js).
  cerebroRede = new CerebroRede({
    pasta: memoria.pasta,
    nome: loadConfig().nome || "Sexta-Feira",
    onDebug: (msg) => log(msg),
  });
  for (const e of eventosEsperandoCofre.splice(0)) cerebroRede.registrar(e);
  memoria
    .preparar()
    .then(() => gerarCerebro(memoria.pasta, { nome: loadConfig().nome || "Sexta-Feira" }))
    .then(() => gerarGlossario(memoria.pasta, { nome: loadConfig().nome || "Sexta-Feira" }))
    .then(() => gerarTravas(memoria.pasta, { nome: loadConfig().nome || "Sexta-Feira" }))
    .then(() => aprendizados.gerarMapa())
    .then(() => atualizarIndiceAprendizados())
    .then(() => atualizarIndiceMemoria())
    .then(() => treinarBuscaDeNotas("abertura"))
    .catch((err) => log("memória: não consegui preparar o cofre:", err.message));

  // As skills moram no mesmo cofre, numa pasta à parte — e a memória foi
  // ensinada a ignorar essa pasta, senão cada skill entraria no índice que
  // viaja em toda pergunta.
  // O diário de conversas mora no mesmo cofre, numa pasta à parte — e com
  // `quando: nunca` no topo, para conversa salva não entrar no índice que
  // viaja no contexto dela. Conversa salva é para ELE reler.
  conversas = new Conversas({
    pasta: path.join(memoria.pasta, "Conversas"),
    nomeDela: loadConfig().nome || "Sexta-Feira",
    onDebug: (msg) => log(msg),
    // Esta sessão começa agora. O que foi dito antes pertence às conversas
    // anteriores, mesmo que o histórico ainda o traga.
    desde: Date.now(),
  });

  skills = new Skills({
    pasta: path.join(memoria.pasta, PASTA_SKILLS),
    onDebug: (msg) => log("skills:", msg),
  });
  skills
    .preparar()
    .then(() => atualizarIndiceSkills())
    .catch((err) => log("skills: não consegui preparar a pasta:", err.message));
}

async function atualizarIndiceSkills() {
  if (!skills) return;
  try {
    indiceSkills = await skills.paraPrompt();
    log("skills:", indiceSkills.total, "disponível(is)");
  } catch (err) {
    log("skills: não consegui ler a pasta:", err.message);
  }
}

async function atualizarIndiceAprendizados() {
  if (!aprendizados) return;
  try {
    indiceAprendizados = await aprendizados.paraPrompt();
  } catch (err) {
    log("aprendizados: não consegui ler:", err.message);
  }
}

async function atualizarIndiceMemoria() {
  if (!memoria) return;
  try {
    indiceMemoria = await memoria.paraPrompt();
    log(
      "memória:",
      indiceMemoria.total,
      "documento(s) no índice" + (indiceMemoria.cortados ? `, ${indiceMemoria.cortados} fora do orçamento` : "")
    );
  } catch (err) {
    log("memória: não consegui ler o índice:", err.message);
  }
}

function initBrain() {
  const cfg = loadConfig();
  // Chave ou provedor mudou: as sessões paradas esquecem o cérebro antigo (a
  // que trabalha termina com o dela); a aberta ganha um novo.
  sessoes.esquecerParadas();
  brain = criarCerebro(sessoes.aberta, cfg);
  sessoes.aberta.brain = brain;
  if (brain) {
    // Quem pensa primeiro, e com qual modelo. Sem esta linha o log mostra as
    // TROCAS de provedor e não o ponto de partida: para saber quem estava na
    // frente eu tinha de ir ler o config a cada diagnóstico, e numa abertura
    // sem troca nenhuma não havia como saber.
    // Só provider e model saem daqui. `etapas` guarda a CHAVE de cada
    // provedor ao lado, e o log é permanente.
    const etapas = brain.etapas || [{ provider: cfg.provider, model: brain.model }];
    const frente = etapas[0];
    const reserva = etapas.slice(1).map((e) => e.provider);
    log(
      `cérebro: ${frente.provider} (${frente.model || "modelo padrão"})` +
        (reserva.length ? `; reserva: ${reserva.join(" → ")}` : "; sem reserva") +
        // A segunda voz muda o que ele OUVE, então tem de aparecer no log: sem
        // isto, "por que ela respondeu assim" não tem resposta no arquivo.
        (brain.conversa
          ? `; conversa: ${brain.conversa.provider} (${brain.conversa.model})`
          : "")
    );
  }
  return !!brain;
}

/// Resumo de UMA LINHA dos argumentos de uma ferramenta, para o log.
///
/// Por que isto existe: ela gastou 17 chamadas de run_command tentando apagar
/// um evento do Calendário pelo terminal, e o log guardava só o nome da
/// ferramenta. Dava para ver que ela agiu 17 vezes e não dava para saber o
/// QUE ela rodou — justamente a pergunta que importa quando o que está em
/// jogo é a máquina dele.
///
/// Duas regras de contenção:
///   • campo com cara de segredo nunca é escrito, nem truncado. Hoje nenhuma
///     ferramenta recebe chave, mas o log é permanente e ferramenta nova
///     aparece toda semana;
///   • valor longo (conteúdo de arquivo, texto de memória) entra como tamanho,
///     não como texto. O log serve para reconstruir a INTENÇÃO; despejar um
///     arquivo dentro dele só faz o próximo diagnóstico ser mais difícil.
const CAMPO_SECRETO = /key|token|senha|password|secret|chave|authorization/i;
const TETO_VALOR = 120;

function resumirArgs(args) {
  if (!args || typeof args !== "object") return "";
  const partes = [];
  for (const [campo, valor] of Object.entries(args)) {
    if (CAMPO_SECRETO.test(campo)) {
      partes.push(`${campo}=<oculto>`);
      continue;
    }
    if (valor == null) continue;
    if (typeof valor === "object") {
      partes.push(`${campo}=<${Array.isArray(valor) ? `${valor.length} itens` : "objeto"}>`);
      continue;
    }
    const texto = String(valor);
    partes.push(
      texto.length > TETO_VALOR
        ? `${campo}=<${texto.length} caracteres>`
        : `${campo}=${JSON.stringify(texto)}`
    );
  }
  return partes.length ? `· ${partes.join(" ")}` : "";
}

async function ask(userText, canal = "texto") {
  if (!userText) return;
  // 27/11/2026, 22:51: ele colou a chave do Notion no chat e ela foi para uma
  // busca na web, para catorze curl, para o log e para o cofre. A chave sai
  // do texto ANTES de tudo (rede, pensamento, agentes, histórico, log); o
  // modelo fica sabendo só que havia uma, e onde ela deve ser colada.
  let notaDeSegredo = "";
  if (temSegredo(userText)) {
    const servico = servicoDe(userText);
    userText = redigir(userText);
    notaDeSegredo =
      servico === "senha"
        ? // 29/11/2026, 16:01: a senha do sistema do trabalho colada no chat.
          "\n\n(Nota interna, não é dele: ele colou uma senha aqui e o app a escondeu. Senha é dele: não peça, " +
          "não repita e não tente digitar. Login de sistema ele faz na janela do navegador, que espera ele entrar. " +
          "Diga em uma frase que a senha não fica no chat e que ele entre direto na janela.)"
        : `\n\n(Nota interna, não é dele: ele colou uma chave${servico ? ` do ${servico}` : ""} aqui e o app a escondeu. ` +
          "Não peça a chave no chat nem tente usá-la: diga para colar em Ajustes › Conexões.)";
    log(`segredos: ${servico === "senha" ? "senha" : "chave"} colada no chat foi escondida antes de seguir`);
  }
  // A rede sabe que vocês conversaram; se era resposta a uma iniciativa, aprende.
  let ouvida = null;
  try {
    ouvida = mente?.ouviu(userText) || null;
  } catch (err) {
    log("rede: não consegui registrar a conversa:", err.message);
  }
  // 30/11/2026: resposta a uma pergunta DELA (perguntas.js). O que é ajuste
  // o código lê e grava; o resto vai para os agentes com a pergunta junto.
  let notaDaPergunta = null;
  if (ouvida?.motor === "PERGUNTAR" && ouvida.tema && ouvida.recompensa >= 0 && !userText.startsWith("/")) {
    const feita = await responderPerguntaDela(ouvida.tema, userText);
    if (feita?.resposta) {
      responderLocal(userText, canal, feita.resposta, { intencao: `pergunta:${ouvida.tema}`, confianca: 1 });
      return;
    }
    notaDaPergunta = perguntas.notaParaAgente(ouvida.tema, userText);
  }

  // O PENSAMENTO LOCAL (pensamento.js): a rede de linguagem dela responde o que
  // já sabe resolver em código, sem chamar os agentes. Bloqueado quando ela
  // está esperando um sim/não ou há arquivo anexado — isso é do agente.
  let textoParaAgente = notaDaPergunta || userText;
  // O MENU "/" (29/11/2026, como no Claude): "/comando o resto" chega com o
  // roteiro da skill já aberto, e vai direto para os agentes — skill é ação, e
  // o pensamento local só lê.
  let viaSkill = null;
  if (skills && userText.startsWith("/")) {
    try {
      viaSkill = await skills.expandir(userText);
    } catch (err) {
      log("skills: não consegui abrir pelo /:", err.message);
    }
    if (viaSkill?.passos) {
      textoParaAgente =
        `(Nota interna: ele escolheu a skill "${viaSkill.comando}" pelo menu /. Siga este roteiro agora, na ordem, ` +
        "com as suas ferramentas; não leia os passos em voz alta, faça e conte o resultado.)\n\n" +
        viaSkill.passos +
        (viaSkill.resto ? `\n\nO que ele escreveu junto: ${viaSkill.resto}` : "");
      log(`skills: /${viaSkill.comando} pelo menu${viaSkill.resto ? ` (com "${viaSkill.resto.slice(0, 60)}")` : ""}`);
    } else if (viaSkill?.erro) {
      textoParaAgente =
        `${userText}\n\n(Nota interna: ele usou o menu /, mas ${viaSkill.erro}. As que existem: ` +
        `${viaSkill.disponiveis.join(", ") || "nenhuma"}. Diga isso em uma frase; se ele quiser, ofereça criar.)`;
    }
  }
  if (pensamento && !viaSkill) {
    const decisao = pensamento.avaliar(userText, { bloqueado: !!sessoes.aberta.escolhas || !!anexoPendente });
    if (decisao.acao === "local") {
      const resposta = await pensamento.responder(decisao, userText, contextoDoPensamento());
      if (resposta) {
        responderLocal(userText, canal, resposta, decisao);
        return;
      }
    } else if (decisao.pergunta) {
      // "Não era isso" depois de um lembrete que ela criou sozinha: ele sai.
      if (decisao.desfazer?.lembrete && lembretes) {
        const r = lembretes.cancelar(decisao.desfazer.lembrete);
        log(`pensamento: lembrete ${decisao.desfazer.lembrete} desfeito pela correção (${r.ok ? "ok" : r.erro})`);
      }
      // "Não era isso": a pergunta original vai para os agentes, com a correção.
      textoParaAgente = `Eu tinha perguntado "${decisao.pergunta}" e a resposta automática não serviu. ${userText}`;
      log(`pensamento: corrigido (${decisao.motivo}); a pergunta original vai para os agentes`);
    } else {
      log(`pensamento: para os agentes (${decisao.motivo}${decisao.intencao ? `, ${decisao.intencao} ${Math.round((decisao.confianca || 0) * 100)}%` : ""})`);
    }
  }
  const ferramentasDoTurno = [];
  if (!brain) {
    send("ev:setup", { needed: true });
    return;
  }

  // O turno é DESTA conversa até o fim, mesmo que ele troque de conversa no
  // meio (CONVERSAS SIMULTÂNEAS, no topo).
  const s = sessoes.aberta;
  const andando = sessoes.rodar(s, () =>
    turnoDoAgente(s, { userText, textoParaAgente: textoParaAgente + notaDeSegredo, canal, ferramentasDoTurno, viaSkill: !!viaSkill?.passos })
  );
  enviarChats(); // o ponto de "trabalhando" na barra lateral
  try {
    await andando;
  } finally {
    aoTerminarTurno(s);
  }
}

async function turnoDoAgente(s, { userText, textoParaAgente, canal, ferramentasDoTurno, viaSkill = false }) {
  // O cérebro da sessão, não o da tela: se ele trocar de conversa, este turno
  // continua com o seu.
  const brain = s.brain;

  // Pergunta nova cala a resposta anterior — senão ela responde por cima.
  stopSpeaking();

  // Ela pode ter anotado algo na pergunta anterior; e você pode ter escrito uma
  // nota no Obsidian enquanto isso. Reler antes de montar o prompt é o que faz
  // as duas coisas aparecerem sem nenhum passo de sincronização.
  await atualizarIndiceMemoria();
  // As notas do assunto entram já lidas: esperar que ela decida abrir falhou
  // (05/11, a fatura que estava anotada e ela perguntou o valor).
  if (memoria) {
    try {
      s.notas = await memoria.relevantes(userText, { anteriores: s.notas.map((n) => n.nome) });
      if (s.notas.length) log("memória: abertas para esta pergunta:", s.notas.map((n) => n.nome).join(", "));
    } catch (err) {
      log("memória: não consegui escolher as notas:", err.message);
    }
  }
  // Uma skill escrita no Obsidian agora mesmo já vale nesta pergunta: reler é
  // o que dispensa qualquer passo de sincronização (e reiniciar o app).
  await atualizarIndiceSkills();
  await atualizarIndiceAprendizados();
  s.correcao = pareceCorrecao(userText);
  if (s.correcao) log("aprendizado: a fala parece uma correção");
  for (const n of s.notas) s.ligacoes.add(n.nome);

  // Abre o bloco desta pergunta no log — inclusive o que ele ESCREVEU, que antes
  // não aparecia (só a fala, pela linha da escuta).
  const turno = new registro.Turno(++turnosNaSessao, userText, canal);
  s.turno = turno;
  log(turno.abertura);

  // Ela tinha perguntado algo (botões ou pedido de sim)? A resposta dele é
  // continuação: o seletor de ferramentas repete a escolha anterior.
  const respondendoEla = !!s.escolhas || ferramentas.confirmacoes.temPedido;
  // Respondeu a um pedido de sim? Quem decide é esta fala, não o modelo.
  const decisao = ferramentas.confirmacoes.aoFalarDele(userText, s.id);
  if (decisao) log("confirmação:", decisao, "←", JSON.stringify(userText.slice(0, 40)));
  s.escolhas = null;
  sendDaConversa("ev:escolhas", null); // botões antigos saem: a pergunta já foi respondida

  const anexo = await lerAnexoPendente();

  // A REDE ESCOLHE AS FERRAMENTAS (seletor.js, 29/11/2026): só as famílias
  // do assunto vão para a nvidia, com mais_ferramentas de saída. Na dúvida,
  // todas. A escolha mora na sessão: a continuação desta conversa a herda.
  let escolhaDeFerramentas = { nomes: null, familias: null, motivo: "sem seletor" };
  try {
    if (seletor) {
      escolhaDeFerramentas = seletor.escolher(userText, {
        anterior: s.escolhaDeFerramentas || null,
        usadasAntes: s.ferramentasAnteriores || [],
        esperandoResposta: respondendoEla,
        viaSkill,
        anexo: !!anexo,
      });
    }
  } catch (err) {
    log("ferramentas: o seletor falhou, vão todas:", err.message);
  }
  s.escolhaDeFerramentas = escolhaDeFerramentas;
  s.pediuMaisFerramentas = false;
  s.bateuNoLimite = false;

  // MODO TAREFA: skill pelo "/", "lê tudo", "de uma vez", "não precisa
  // parar"... e o "Continua" de um pedido assim. Os freios estão no brains.js.
  const continuacao = respondendoEla || seletorDeFerramentas.CONTINUACAO.test(userText.trim().toLowerCase());
  const tarefaLonga = viaSkill || seletorDeFerramentas.TAREFA_LONGA.test(userText) || (continuacao && !!s.modoTarefa);
  s.modoTarefa = tarefaLonga;
  if (tarefaLonga) log(`modo tarefa: até ${PASSOS_TAREFA} passos, sem parar para pedir "Continua"`);

  // O ROTEADOR (roteador.js, 07/12/2026): a rede dela decide se o pedido é
  // leve (modelo rápido) ou forte (o maior do provedor de ação). Só muda o
  // modelo de quem age; a regra das duas vozes continua.
  let rota = { forca: "leve", motivo: "sem roteador" };
  try {
    if (roteador) {
      rota = roteador.decidir(userText, {
        nivel: loadConfig().nivelInteligencia,
        anterior: s.forcaAnterior || null,
        tarefaLonga,
        anexo: !!anexo,
        esperandoResposta: respondendoEla,
      });
    }
  } catch (err) {
    log("roteador: falhou, vai no leve:", err.message);
  }
  s.forcaAnterior = rota.forca;
  log(`roteador: ${rota.forca} (${rota.motivo})`);
  agentes?.registrarRota(rota.forca);
  log(
    escolhaDeFerramentas.nomes
      ? `ferramentas: ${escolhaDeFerramentas.nomes.length} de ${ferramentas.toolDefinitions.length} (${escolhaDeFerramentas.motivo})`
      : `ferramentas: todas (${escolhaDeFerramentas.motivo})`
  );
  // Antes do anotar: o item desta pergunta tem hora >= desde, e por isso não
  // entra no "fio" se o provedor trocar no meio dela (a pergunta já vai na
  // própria mensagem).
  s.pergunta = { texto: userText, desde: Date.now() };
  anotar("voce", userText, { canal, anexo: anexo?.nome });
  enviarChats();
  sendDaConversa("ev:message", { quem: "voce", texto: userText, anexo: anexo?.nome });
  setEstado("thinking");

  let vazias = 0;
  let ultimaFalaTeveConteudo = false;
  let marcaSegurada = ""; // "([" esperando o resto do link (falar, abaixo)
  s.honestidade = new Honestidade();
  let respostaDoTurno = "";
  const ditasNesteTurno = new Set();

  // `[opções: A | B]` sai da fala e da tela e vira botões (escolhas.js).
  // 29/11/2026: "deixe ela alterar as opções conforme for necessário para a
  // tarefa do momento/pergunta, em vez de sim ou não, pode continuar ou não".
  // A regra é opcoesDela (escolhas.js). Tarefa encerrada pelo freio
  // (fimDaTarefa) não deixa botão nenhum.
  let fimDaTarefa = false;
  const opcoesDaFala = filtroDeOpcoes(
    (texto) => falar(texto),
    (opcoes) => {
      if (!fimDaTarefa) s.escolhas = opcoesDela(s.escolhas, opcoes);
    }
  );
  // 29/11/2026, 22:49:56: "Vou ler base-1db6edae... já consultei." 70 vezes em
  // 12 s. A frase repetida já não saía, mas a geração seguia até o teto. Oito
  // repetidas seguidas: o código corta o pedido e encerra a resposta.
  let repetidasSeguidas = 0;
  let lacoCortado = false;

  // AVISO DE DEMORA (26/11/2026). Às 17:03 a nvidia ficou 14,8 s sem mandar
  // uma palavra (partida a frio do plano grátis; o prazo dela é 45 s antes da
  // reserva) e a tela só dizia "pensando": parecia que ela tinha ignorado a
  // pergunta, e ele trocou de conversa, o que cancelou o pedido. Agora, 10 s
  // sem nenhuma reação, a tela diz o que está acontecendo.
  let reagiu = false;
  const avisoDeDemora = setTimeout(() => {
    if (reagiu) return;
    const quem = brain?.provedorAtivo || loadConfig().provider || "o provedor";
    log(`aviso de demora: ${quem} sem resposta em 10 s`);
    sendDaConversa("ev:notice", {
      message: `${quem} está demorando para responder. Continuo esperando; se não vier, a reserva assume.`,
    });
  }, 10_000);

  const falar = (texto) => {
        reagiu = true;
        // Texto sem uma letra nem um número não é resposta: é enchimento.
        // O gpt-oss-120b devolveu "..." várias vezes seguidas numa conversa,
        // e ela leu cada um em voz alta, o que soa como gaguejo e polui o
        // histórico que vai de volta ao modelo na pergunta seguinte.
        // 07/11: cinco respostas seguidas terminaram com "Se precisar de mais
        // alguma conta ou lembrete, é só avisar." O prompt proíbe fechar
        // assim, e o nemotron fecha assim mesmo. Como a frase chega sozinha,
        // como um parágrafo à parte, dá para tirá-la aqui.
        // Última trava contra laço, venha de qual voz vier: a mesma frase não
        // sai duas vezes na mesma resposta (07/11, "Deixa eu ver o saldo
        // atual da conta" mais de vinte vezes).
        // 01/12/2026, 21:37: as notícias chegaram com os links partidos —
        // "pasta. ([" num pedaço e "ClicRDC](https://…))" no seguinte. O "(["
        // não tem letra, caía como "resposta vazia" e a tela mostrou
        // "ClicRDC](https://…))" quebrado. Marcação sozinha espera o pedaço
        // seguinte em vez de sumir.
        if (marcaSegurada) {
          texto = marcaSegurada + texto;
          marcaSegurada = "";
        }
        if (!temConteudo(texto) && /[[(*_`]/.test(texto)) {
          marcaSegurada = texto;
          return;
        }
        const normal = normalFrase(texto);
        if (normal.length >= 12 && ditasNesteTurno.has(normal)) {
          log("frase repetida descartada:", JSON.stringify(String(texto).trim().slice(0, 60)));
          if (++repetidasSeguidas >= REPETIDAS_PARA_CORTAR && !lacoCortado) {
            lacoCortado = true;
            log(`laço de texto: ${repetidasSeguidas} frases repetidas seguidas; cortando o pedido`);
            brain?.cancelar?.();
          }
          return;
        }
        repetidasSeguidas = 0;
        if (normal) ditasNesteTurno.add(normal);
        if (FECHO_PRONTO.test(String(texto).trim())) {
          log("fecho pronto descartado:", JSON.stringify(String(texto).trim().slice(0, 60)));
          return;
        }
        if (!temConteudo(texto)) {
          log("resposta vazia descartada:", JSON.stringify(texto.slice(0, 40)));
          vazias++;
          return;
        }
        ultimaFalaTeveConteudo = true;
        if (!s.escolhas && !fimDaTarefa && PERGUNTA_CONTINUAR.test(String(texto).trim())) {
          s.escolhas = { opcoes: ["Continua", "Pode parar"], tipo: "oferta", padrao: true };
        }
        turno.falou(texto);
        respostaDoTurno += " " + texto;
        anotar("eve", texto);
        sendDaConversa("ev:message", { quem: "eve", texto });
        speak(texto);
  };

  try {
    await brain.ask(textoParaAgente, {
      canal,
      anexo,
      ferramentas: escolhaDeFerramentas.nomes,
      passos: tarefaLonga ? PASSOS_TAREFA : undefined,
      forca: rota.forca,
      // A escolha errou para menos: ela pediu as outras. Vira aprendizado.
      onMaisFerramentas: (motivo) => {
        s.pediuMaisFerramentas = true;
        log("ferramentas: abriu todas no meio do pedido —", motivo);
      },
      onSay: (texto) => opcoesDaFala.say(texto),
      // 28/11/2026: no fim dos passos ela agora RESUME o que fez (brains.js),
      // e o texto muda a cada vez; os botões vêm deste sinal, não da frase.
      // 29/11/2026: o motivo da parada decide os botões. Passos acabaram:
      // Continua (ou as opções dela). Travou: outro caminho. Travou de novo:
      // a tarefa acabou, sem botão nenhum para não voltar à mesma parede.
      onLimite: (info = {}) => {
        s.bateuNoLimite = true;
        s.honestidade.noLimite(); // "li tudo" depois de parar no meio é corrigido (honestidade.js)
        if (info.final) {
          fimDaTarefa = true;
          s.modoTarefa = false;
          if (s.escolhas?.tipo !== "confirmacao") s.escolhas = null;
          log("tarefa encerrada: travou duas vezes seguidas no mesmo ponto");
          return;
        }
        if (!s.escolhas) {
          const opcoes = info.travou ? ["Tenta outro caminho", "Pode parar"] : ["Continua", "Pode parar"];
          s.escolhas = { opcoes, tipo: "oferta", padrao: true };
        }
      },
      // O log não registrava ferramenta nenhuma, e por isso não dava para
      // saber, lendo depois, se ela tinha AGIDO ou só conversado. Era o buraco
      // de diagnóstico mais caro que este app tinha.
      onTool: (nome, args) => {
        reagiu = true;
        ferramentasDoTurno.push(nome);
        s.honestidade.chamou(nome, args);
        log("ferramenta:", nome, resumirArgs(args));
        sendDaConversa("ev:tool", { name: nome });
        setEstado("thinking", nome);
      },
      onDebug: (msg) => log("cérebro:", msg),
      // Cada pedido alimenta o painel de agentes. Os planos gratuitos são
      // medidos em tokens por dia, e sem isto a primeira notícia de que a cota
      // acabou é ela parar de responder no meio da conversa.
      onUso: (uso) => {
        agentes?.registrar(uso);
        enviarAgentes();
      },
      // Um provedor secou e outro assumiu. Isso aparece na tela porque muda o
      // que ela sabe: o provedor novo responde esta pergunta SEM o histórico da
      // conversa anterior — cada cérebro guarda a conversa no formato da sua
      // própria API, e não há tradução fiel entre eles.
      // O provedor descobriu sozinho um modelo que existe na conta: grava, para
      // a próxima abertura já começar certa em vez de pagar a descoberta de novo.
      onModeloProvedor: (provedor, model) => {
        const cfg = loadConfig();
        cfg[`${provedor}Model`] = model;
        // `model` é o modelo do provedor ATIVO. Deixá-lo com o nome do
        // provedor anterior é o que fazia o campo mentir depois de uma troca
        // automática — e um nome de outro provedor não abre nada.
        if (provedor === cfg.provider) cfg.model = model;
        saveConfig(cfg);
        log(`modelo do ${provedor} ajustado para ${model} (guardado)`);
        enviarAgentes();
      },
      onProvedor: (provedor) => {
        // O provedor novo não tem o histórico do anterior, mas recebe o fio da
        // conversa no prompt: tudo o que foi dito antes desta pergunta.
        s.inicio = s.pergunta.desde;
        log("provedor trocado para", provedor, "(o fio da conversa vai no prompt)");
        sendDaConversa("ev:notice", { message: `troquei para ${provedor} — o provedor anterior bateu o limite.` });
      },
      onModel: (model) => {
        const cfg = loadConfig();
        // Só o cérebro PRINCIPAL grava aqui. Este callback é do Gemini, e a
        // corrente cai para ele sozinha quando o principal seca — gravando o
        // modelo dele em `model` com `provider` ainda em "groq". Era assim que
        // o campo passava a mentir: na abertura seguinte o Groq pedia
        // `gemini-3.6-flash`, levava 404 e redescobria o que já estava salvo.
        cfg.geminiModel = model;
        if (cfg.provider === "gemini" || !cfg.provider) cfg.model = model;
        saveConfig(cfg);
        log("modelo do gemini ajustado para", model, "(guardado)");
      },
    });
  } catch (err) {
    clearTimeout(avisoDeDemora);
    // Cancelado pelo usuário (Esc, ou ele voltou a falar): não é erro, não tem
    // o que explicar nem o que dizer em voz alta.
    if (err?.cancelado && lacoCortado) {
      // Corte do laço de texto (acima): não é erro nem cancelamento dele. A
      // resposta termina com o que ela já tinha dito, mais um aviso honesto.
      const aviso = "Me enrolei repetindo a mesma frase, então parei aqui.";
      anotar("eve", aviso);
      sendDaConversa("ev:message", { quem: "eve", texto: aviso });
      speak(aviso);
      if (!s.escolhas || s.escolhas.padrao) s.escolhas = { opcoes: ["Tenta outro caminho", "Pode parar"], tipo: "oferta", padrao: true };
    } else {
      if (err?.cancelado) {
        log("pedido cancelado pelo usuário");
        log(turno.fim("cancelado", brain?.provedorAtivo));
        sendDaConversa("ev:notice", { message: "cancelado." });
        setEstado("idle");
        return;
      }
      log("erro da API:", err.status || "", err.message || String(err));
      log(turno.fim(`erro: ${err.status || ""} ${err.message || err}`, brain?.provedorAtivo));
      if (agentes && brain) {
        agentes.registrar({
          provedor: brain.provedorAtivo || brain.provider || loadConfig().provider,
          erro: err.message || String(err),
        });
        enviarAgentes();
      }
      const { tela, voz } = explicarErro(err);
      // Em segundo plano, o erro fica escrito na conversa dele para ele ver ao voltar.
      if (!naTela(s)) anotar("eve", `⚠️ ${tela}`);
      sendDaConversa("ev:error", { message: tela });
      speak(voz);
      setEstado("idle");
      return;
    }
  }
  clearTimeout(avisoDeDemora);
  // Solta o que o filtro ainda segurava (uma marca que nunca fechou vira texto).
  opcoesDaFala.fim();

  // A TRAVA DA HONESTIDADE (25/11/2026). Ação que falhou e não deu certo
  // depois, numa resposta que não admite falha nenhuma: o código acrescenta a
  // verdade, na tela e na voz. Em 25/11, 23:34, ela disse "Tudo certo. Removi…"
  // com três de quatro trash_file em erro. Conta também como erro DELA no
  // diário de aprendizados, para virar alerta se repetir.
  const correcao = s.honestidade.aviso(respostaDoTurno);
  if (correcao) {
    log("honestidade: resposta sem admitir falha; corrigindo:", correcao);
    anotar("eve", correcao);
    sendDaConversa("ev:message", { quem: "eve", texto: correcao });
    speak(correcao);
    if (!s.escolhas) s.escolhas = { opcoes: ["Tenta de novo", "Deixa assim"], tipo: "oferta" };
    aprendizados
      ?.registrarFalha({
        ferramenta: "resposta",
        erro: "disse que fez, mas a ferramenta tinha falhado (a trava corrigiu)",
        pedido: s.pergunta.texto,
      })
      .then(() => atualizarIndiceAprendizados());
  }

  // CONTAS DE CABEÇA (01/12/2026, 22:27): valor em reais que não estava em
  // nada que ela leu neste turno saiu da cabeça dela (honestidade.js).
  const cabeca = contasDeCabeca(respostaDoTurno, entradaDoTurno(brain, s.pergunta.desde));
  if (cabeca) {
    log("honestidade: contas de cabeça:", cabeca);
    anotar("eve", cabeca);
    sendDaConversa("ev:message", { quem: "eve", texto: cabeca });
    speak(cabeca);
    if (!s.escolhas) s.escolhas = { opcoes: ["Confere com a calculadora", "Deixa assim"], tipo: "oferta" };
    aprendizados
      ?.registrarFalha({ ferramenta: "resposta", erro: "fez conta de dinheiro de cabeça (a trava apontou)", pedido: s.pergunta.texto })
      .then(() => atualizarIndiceAprendizados());
  }

  // A volta inteira saiu em enchimento: nenhuma frase com conteúdo. Ficar
  // calada aqui é o pior desfecho — parece que ela ignorou o pedido. Melhor
  // dizer que não entendeu e deixar ele repetir.
  if (vazias > 0 && !ultimaFalaTeveConteudo) {
    log(`resposta só com enchimento (${vazias} trechos); avisando em vez de ficar muda`);
    const aviso = "Não consegui formular a resposta. Pode repetir?";
    anotar("eve", aviso);
    sendDaConversa("ev:message", { quem: "eve", texto: aviso });
    speak(aviso);
  }
  if (s.escolhas) {
    log("botões:", s.escolhas.opcoes.join(" | "));
    sendDaConversa("ev:escolhas", s.escolhas);
  }
  log(turno.fim("ok", brain?.provedorAtivo));
  // O que o agente usou de fato ensina a rede das ferramentas.
  try {
    s.ferramentasAnteriores = [...ferramentasDoTurno];
    if (ferramentasDoTurno.includes("anotar_memoria")) treinarBuscaDepois("nota anotada");
    if (s.pediuMaisFerramentas) s.escolhaDeFerramentas = { nomes: null, familias: null, motivo: "o pedido anterior precisou de todas" };
    if (seletor?.aprender(userText, ferramentasDoTurno, { faltou: s.pediuMaisFerramentas, todas: !escolhaDeFerramentas.nomes })) {
      salvarSeletorDepois();
    }
  } catch (err) {
    log("ferramentas: o seletor não conseguiu aprender:", err.message);
  }
  // O que o pedido exigiu de fato ensina o roteador.
  try {
    const aprendeu = roteador?.aprender(userText, { ferramentas: ferramentasDoTurno, limite: !!s.bateuNoLimite });
    if (aprendeu) {
      log(`roteador: aprendeu "${aprendeu}" com este pedido`);
      salvarRoteadorDepois();
    }
  } catch (err) {
    log("roteador: não conseguiu aprender:", err.message);
  }
  // O que o agente fez ensina a rede de linguagem (ver aposAgente).
  try {
    // A resposta inteira vai junto: conhecimento sem ferramenta vira lembrança
    // (lembrancas.js). Não vira se ela pediu sim/escolha, se a trava da
    // honestidade corrigiu, se havia anexo, se ele estava corrigindo, ou se a
    // pergunta que chegou ao agente não era a que ele digitou.
    const aprendeu = pensamento?.aposAgente(userText, ferramentasDoTurno, Date.now(), {
      resposta: respostaDoTurno.trim(),
      escolhas: !!s.escolhas,
      corrigida: !!correcao || !!anexo || s.correcao || vazias > 0 || textoParaAgente !== userText,
    });
    if (aprendeu === "lembranca") log("pensamento: guardou a resposta do agente; da próxima vez responde sozinha");
    else if (aprendeu) log(`pensamento: aprendeu com o agente que isto é "${aprendeu}"`);
  } catch (err) {
    log("pensamento: não consegui aprender com o agente:", err.message);
  }
  // No mudo não existe fala, e quem devolve a esfera para "parada" é o fim da
  // fala — sem isto ela ficaria "pensando" para sempre, e no modo de microfone
  // aberto a escuta nunca reabriria.
  if (loadConfig().mudo && naTela(s)) {
    setEstado("idle");
    aoTerminarFala();
  }
  // Fora do mudo, nada de setEstado aqui de propósito: a fala continua na fila
  // depois do ask() retornar.

  // A conversa vai para o cofre AGORA, não ao fechar o app. Salvar no
  // before-quit perde tudo se o app cair, se a máquina dormir ou se ele
  // simplesmente nunca mais tocar naquela janela. Reescrever o arquivo da
  // conversa em andamento custa alguns quilobytes e não perde nada.
  //
  // Sem await: ele não precisa esperar o disco para ouvir a resposta.
  conversas
    ?.salvar(itensDe(s), { ligacoes: [...s.ligacoes], desde: s.desdeDiario })
    .catch((err) => log("conversa não salva:", err.message));
  s.correcao = false;
  enviarChats();
}

/// Fim de um turno de agente. Se a conversa dele já não está na tela, ela
/// avisa que terminou lá — na tela e, com a janela escondida, por notificação
/// que abre a conversa certa.
function aoTerminarTurno(s) {
  enviarChats();
  if (naTela(s)) return;
  const titulo = chats?.tituloDeId(s.id) || "a outra conversa";
  log(`conversa em segundo plano terminou: ${JSON.stringify(titulo)}`);
  send("ev:notice", { message: `Terminei em “${titulo}”.` });
  if (!win || win.isDestroyed() || !win.isVisible() || !win.isFocused()) {
    notificar({
      titulo: loadConfig().nome || "Sexta-Feira",
      mensagem: `Terminei em “${titulo}”.`,
      aoClicar: () => {
        const aberta = chats?.abrir(s.id);
        if (aberta) aposTrocarDeConversa(aberta, "aberta");
        mostrarJanela();
      },
    });
  }
  sessoes.aposentar();
}

// ---------------------------------------------------------------------------
// Anexos — o arquivo que o usuário soltou na janela vai junto com a pergunta
// ---------------------------------------------------------------------------
function tipoDeAnexo(caminho) {
  if (ANEXO_TEXTO.test(caminho)) return "texto";
  if (ANEXO_IMAGEM.test(caminho)) return "imagem";
  if (ANEXO_PDF.test(caminho)) return "pdf";
  return "outro";
}

const MIMES = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  gif: "image/gif", bmp: "image/bmp", pdf: "application/pdf",
};

/// Lê o arquivo pendente no formato que o cérebro entende e limpa o pendente.
/// Imagem e PDF vão em base64; texto vai como texto; o resto não vai — ela
/// recebe o caminho e usa as ferramentas, que é mais útil que um binário.
async function lerAnexoPendente() {
  const pendente = anexoPendente;
  anexoPendente = null;
  if (!pendente) return null;
  send("ev:attachment", null);

  try {
    const tipo = tipoDeAnexo(pendente.caminho);
    const info = fs.statSync(pendente.caminho);

    if (tipo === "texto") {
      const conteudo = fs.readFileSync(pendente.caminho, "utf8");
      return {
        nome: pendente.nome,
        texto: conteudo.slice(0, 120_000),
        truncado: conteudo.length > 120_000,
      };
    }

    if (tipo === "imagem" || tipo === "pdf") {
      let caminho = pendente.caminho;
      // HEIC é formato da Apple; os modelos não leem. Converte na hora.
      if (/\.heic|\.heif$/i.test(caminho)) {
        const jpg = path.join(os.tmpdir(), `eve-anexo-${Date.now()}.jpg`);
        await new Promise((resolve, reject) =>
          execFile("/usr/bin/sips", ["-s", "format", "jpeg", caminho, "--out", jpg], (e) =>
            e ? reject(e) : resolve()
          )
        );
        caminho = jpg;
      }
      // O limite é do que VIAJA pela rede. PDF grande não é caso perdido: o
      // texto dele é extraído aqui no Mac e cabe folgado — e PDF escaneado,
      // que é o que mais passa de 8 MB, é justamente o que ela mais precisa
      // ler. Antes, um escaneamento de 12 MB era simplesmente recusado.
      const grandeDemais = fs.statSync(caminho).size > LIMITE_ANEXO;
      if (grandeDemais && tipo !== "pdf") {
        send("ev:error", { message: `"${pendente.nome}" é grande demais para eu olhar (limite de 8 MB).` });
        return null;
      }
      const ext = path.extname(caminho).slice(1).toLowerCase();
      const anexo = {
        nome: pendente.nome,
        mime: MIMES[ext] || "application/octet-stream",
      };
      if (!grandeDemais) anexo.base64 = fs.readFileSync(caminho).toString("base64");

      // PDF vai com as DUAS formas: o arquivo inteiro, para quem lê PDF de
      // verdade (Gemini, Claude), e o texto extraído aqui no Mac, para todo o
      // resto. Sem o texto, um PDF anexado durante uma conversa no Groq virava
      // "este provedor não lê PDF" — e a corrente troca de provedor sozinha,
      // então isso acontecia sem ele ter mudado nada.
      if (tipo === "pdf") {
        try {
          const r = await lerPdf(caminho, { maxPaginas: 40 });
          if (r.texto?.trim()) {
            anexo.texto =
              (grandeDemais ? "(PDF grande: só o texto foi extraído, sem as imagens)\n\n" : "") +
              (r.ocr ? "(texto obtido por OCR; pode ter erros de leitura)\n\n" : "") +
              r.texto +
              (r.lidas < r.paginas ? `\n\n[li ${r.lidas} de ${r.paginas} páginas]` : "");
            log("pdf lido:", pendente.nome, r.paginas, "página(s)", r.ocr ? "(OCR)" : "");
          }
        } catch (err) {
          log("não consegui extrair o texto do PDF:", err.message);
        }
        if (!anexo.base64 && !anexo.texto) {
          send("ev:error", {
            message: `"${pendente.nome}" passa de 8 MB e não consegui extrair o texto dele.`,
          });
          return null;
        }
      }
      return anexo;
    }

    // Formato que não dá para mandar inteiro: entrega o caminho.
    return {
      nome: pendente.nome,
      texto:
        `(arquivo binário, ${(info.size / 1024).toFixed(0)} KB, não dá para ler direto)\n` +
        `Caminho no disco: ${pendente.caminho}\n` +
        `Use suas ferramentas se precisar examinar.`,
    };
  } catch (err) {
    log("anexo falhou:", err.message);
    send("ev:error", { message: `Não consegui ler "${pendente.nome}": ${err.message}` });
    return null;
  }
}

function anexar(caminho) {
  try {
    const info = fs.statSync(caminho);
    if (!info.isFile()) return { erro: "Isso é uma pasta, não um arquivo." };
    anexoPendente = { caminho, nome: path.basename(caminho), tamanho: info.size };
    log("anexo pronto:", caminho, info.size, "bytes");
    const resumo = {
      nome: anexoPendente.nome,
      tamanho: info.size,
      tipo: tipoDeAnexo(caminho),
    };
    send("ev:attachment", resumo);
    return resumo;
  } catch (err) {
    return { erro: err.message };
  }
}

// ---------------------------------------------------------------------------
// Lembretes
// ---------------------------------------------------------------------------
function iniciarLembretes() {
  lembretes = new Lembretes({
    arquivo: lembretesPath(),
    log,
    aoDisparar: (item) => {
      const prefixo = item.atrasado ? "Lembrete atrasado: " : "Lembrete: ";
      log("lembrete disparou:", item.id, item.texto, item.atrasado ? "(atrasado)" : "");
      notificar({
        titulo: loadConfig().nome,
        mensagem: (item.atrasado ? "Atrasado: " : "") + item.texto,
        aoResponder: (resposta) => ask(resposta, "texto").catch((err) => log("resposta pela notificação falhou:", err.message)),
      });
      const texto = prefixo + item.texto;
      anotar("eve", texto, { lembrete: true });
      send("ev:message", { quem: "eve", texto, lembrete: true });
      speak(texto);
    },
  });
  const pendentes = lembretes.carregar();
  log("lembretes carregados:", pendentes.length, "pendentes");
}

// ---------------------------------------------------------------------------
// Conversas da barra lateral (chats.js)
// ---------------------------------------------------------------------------
function gravarHistorico(itens) {
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
  fs.writeFileSync(historicoPath(), JSON.stringify((itens || []).slice(-TETO_ITENS)));
}

/// A lista da barra lateral, com a marca das conversas em que ela ainda
/// está trabalhando (o pontinho que pulsa, como no Claude).
function listarChats() {
  if (!chats) return [];
  return chats.listar().map((c) => ({ ...c, ocupada: sessoes.ocupada(c.id) }));
}

function enviarChats() {
  if (!chats) return;
  try {
    send("ev:chats", listarChats());
  } catch (err) {
    log("conversas: não consegui listar:", err.message);
  }
}

/// Depois de abrir outra conversa (ou uma nova). Até 26/11/2026 isto
/// CANCELAVA o pedido em andamento e zerava o único cérebro. Agora a conversa
/// que sai continua trabalhando, se estava (CONVERSAS SIMULTÂNEAS), e a que
/// entra volta com a sessão dela — o cérebro com o histórico inteiro, se ainda
/// está guardado; senão um cérebro novo que recebe o fio pelo prompt. Nada é
/// apagado: a conversa que saiu fica no chats.json.
function aposTrocarDeConversa(aberta, motivo) {
  stopSpeaking();
  const { s, saiu, voltou } = sessoes.trocar(aberta.id, (nova) => (nova.brain = criarCerebro(nova)));
  if (saiu.ocupada) log(`conversa em segundo plano: ${JSON.stringify(chats?.tituloDeId(saiu.id) || "")} continua trabalhando`);
  // Parada e reaberta: o diário no Obsidian começa um arquivo novo daqui.
  if (voltou && !s.ocupada) s.desdeDiario = Date.now();
  brain = s.brain;
  send("ev:escolhas", s.escolhas);
  for (const item of aberta.itens) liberarArquivo(item.arquivo?.caminho);
  send("ev:history", aberta.itens);
  enviarChats();
  setEstado(s.ocupada ? "thinking" : "idle");
  log(`conversa ${motivo}: ${JSON.stringify(aberta.titulo)} (${aberta.itens.length} itens; ${s.ocupada ? "ainda trabalhando nela" : "o fio vai no prompt"})`);
}

// ---------------------------------------------------------------------------
// Ícone na barra de menus
// ---------------------------------------------------------------------------
let tray = null;
let saindo = false;
let janelaJaMostrada = false;

function mostrarJanela() {
  if (process.platform === "darwin" && app.dock && !app.dock.isVisible()) app.dock.show();
  if (!win || win.isDestroyed()) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  win.webContents.focus();
}

/// O olho em traço (assets/trayTemplate*.png, gerado por build/make-icon.swift).
/// "Template" no nome faz o macOS pintar sozinho de claro ou escuro.
function criarBandeja() {
  try {
    const imagem = nativeImage.createFromPath(path.join(__dirname, "assets", "trayTemplate.png"));
    imagem.setTemplateImage(true);
    tray = new Tray(imagem);
    tray.setToolTip(loadConfig().nome || "Sexta-Feira");
    // Clique no olho abre a conversa (ou esconde, se ela já está na frente);
    // o menu fica no clique direito. Antes, qualquer clique abria o menu.
    tray.on("click", alternarJanela);
    tray.on("right-click", () => tray.popUpContextMenu(menuDaBandeja()));
    atualizarBandeja();
  } catch (err) {
    log("não consegui pôr o ícone na barra de menus:", err.message);
  }
}

/// "Bloqueia o Mac" (11/12/2026): apaga a tela e ela segue rodando. Se a senha
/// não é pedida na hora, o aviso diz onde mudar (sistema.apagarTela).
async function apagarTelaDoMac() {
  try {
    const r = await sistema.apagarTela();
    log("tela apagada", r.aviso ? `· ${r.aviso}` : "");
    if (r.aviso) notificar({ titulo: loadConfig().nome || "Sexta-Feira", mensagem: r.aviso }).catch(() => {});
    return r;
  } catch (err) {
    log("não consegui apagar a tela:", err.message);
    return { ok: false, erro: err.message };
  }
}

function alternarJanela() {
  if (win && !win.isDestroyed() && win.isVisible() && win.isFocused()) {
    win.hide();
    return;
  }
  mostrarJanela();
}

const ROTULO_ESTADO = { idle: "pronta", listening: "ouvindo…", thinking: "pensando…", speaking: "falando…" };

function atualizarBandeja() {
  if (!tray || tray.isDestroyed()) return;
  const nome = loadConfig().nome || "Sexta-Feira";
  const humor = mente && estadoAtual === "idle" ? mente.rede.humor() : null;
  tray.setToolTip(`${nome} — ${ROTULO_ESTADO[estadoAtual] || "pronta"}${humor ? ` · ${humor}` : ""}`);
}

function menuDaBandeja() {
  const cfg = loadConfig();
  const nome = cfg.nome || "Sexta-Feira";
  const humor = mente ? mente.rede.humor() : null;
  return Menu.buildFromTemplate([
      { label: `${nome} · ${ROTULO_ESTADO[estadoAtual] || "pronta"}`, enabled: false },
      ...(humor ? [{ label: `Humor da rede: ${humor}`, enabled: false }] : []),
      { type: "separator" },
      { label: `Abrir ${nome}`, click: mostrarJanela },
      { label: "Falar", accelerator: "Alt+Space", click: () => { mostrarJanela(); mic("start"); } },
      {
        label: "Nova conversa",
        click: () => {
          mostrarJanela();
          aposTrocarDeConversa(chats.nova(), "nova");
        },
      },
      {
        label: "Voz silenciada",
        type: "checkbox",
        checked: !!cfg.mudo,
        click: (item) => {
          const c = loadConfig();
          c.mudo = item.checked;
          saveConfig(c);
          if (c.mudo) stopSpeaking();
          send("ev:config", configPublica());
          atualizarBandeja();
        },
      },
      {
        label: "Mensagens por conta própria",
        type: "checkbox",
        checked: cfg.iniciativa !== false,
        click: (item) => {
          const c = loadConfig();
          c.iniciativa = item.checked;
          saveConfig(c);
          send("ev:config", configPublica());
        },
      },
      {
        label: "Abrir junto com o Mac",
        type: "checkbox",
        checked: !!cfg.abrirNoLogin,
        click: (item) => {
          const c = loadConfig();
          c.abrirNoLogin = item.checked;
          saveConfig(c);
          definirAbrirNoLogin(item.checked);
          send("ev:config", configPublica());
        },
      },
      { label: "Apagar a tela (bloquear)", click: apagarTelaDoMac },
      { type: "separator" },
      { label: `Sair da ${nome}`, accelerator: "Command+Q", click: () => app.quit() },
    ]);
}

// ---------------------------------------------------------------------------
// Segundo plano: Dock, abrir com o Mac
// ---------------------------------------------------------------------------
/// Fechar a janela tira o ícone do Dock (ela continua na barra de menus,
/// ouvindo o ⌥Espaço e a rede rodando). Abrir pelo olho devolve o ícone.
function esconderDoDock() {
  if (process.platform !== "darwin" || !app.dock) return;
  if (loadConfig().segundoPlano === false) return;
  app.dock.hide();
}

/// O vigia (vigia.js, 11/12/2026): "Abrir junto com o Mac" virou um LaunchAgent
/// que também reabre a Sexta se ela cair. Só no app instalado: no `npm start`
/// o executável é o Electron de desenvolvimento, e vigiar isso não faz sentido.
let vigia = null;
let sairDoVigiaAoFechar = false;
function oVigia() {
  if (!app.isPackaged) return null;
  if (!vigia) {
    vigia = new Vigia({
      executavel: app.getPath("exe"),
      log: path.join(os.homedir(), "Library", "Logs", "E.V.E", "vigia.log"),
    });
  }
  return vigia;
}

function definirAbrirNoLogin(ligado) {
  const v = oVigia();
  try {
    // O item de login antigo sai sempre que há vigia: os dois juntos abririam
    // duas cópias no login (a trava de uma cópia só fecharia a segunda, mas
    // não há por que abrir duas).
    app.setLoginItemSettings({ openAtLogin: v ? false : !!ligado });
  } catch (err) {
    log("não consegui mudar o abrir junto com o Mac:", err.message);
  }
  if (!v) {
    log("abrir junto com o Mac:", ligado ? "ligado" : "desligado", "(sem vigia: app de desenvolvimento)");
    return;
  }
  const feito = ligado ? v.ligar() : v.desligar({ souDoVigia: abertaPeloVigia() });
  feito
    .then((r) => {
      if (!ligado && r.depois) sairDoVigiaAoFechar = true;
      if (ligado && !r.depois) sairDoVigiaAoFechar = false;
      log(`vigia: ${ligado ? "ligado" : "desligado"}${r.mudou === false ? " (já estava)" : ""}${r.aviso ? ` · launchctl: ${r.aviso}` : ""}`);
    })
    .catch((err) => log("vigia: não consegui", ligado ? "ligar:" : "desligar:", err.message));
}

/// Aberta pelo login: começa só na barra de menus. O macOS 13+ não informa
/// mais `wasOpenedAtLogin` com certeza, então vale também "o Mac ligou há
/// menos de 3 minutos e a opção está ligada".
function abertaPeloLogin() {
  // Aberta pelo vigia (login ou volta depois de uma queda): só no olho.
  if (abertaPeloVigia()) return true;
  const cfg = loadConfig();
  if (!cfg.abrirNoLogin) return false;
  try {
    if (app.getLoginItemSettings().wasOpenedAtLogin) return true;
  } catch {}
  return os.uptime() < 180;
}

// ---------------------------------------------------------------------------
// O pensamento local (pensamento.js) e o diário da rede no Obsidian
// ---------------------------------------------------------------------------
let pensamento = null;
let cerebroRede = null;
const linguagemPath = () => path.join(app.getPath("userData"), "linguagem.json");

function iniciarPensamento() {
  let salvo = {};
  try {
    salvo = JSON.parse(fs.readFileSync(linguagemPath(), "utf8"));
  } catch {}
  const t0 = Date.now();
  pensamento = new Pensamento(salvo, { log: (m) => log("pensamento:", m), aoEvento: registrarNoCerebro });
  const e = pensamento.estado();
  log(`pensamento: rede de linguagem com ${e.ocultos} ocultos, ${e.exemplos} exemplos, acerto ${e.acerto}% (${Date.now() - t0} ms)`);
}

// ---------------------------------------------------------------------------
// O Notion copiado para o cofre (notionCofre.js, 29/11/2026). Em segundo
// plano: ao abrir (se a última cópia tem mais de 12 h), ao salvar a chave e
// quando ele pede "tudo". Só relê o que mudou no Notion.
// ---------------------------------------------------------------------------
const notionCopiaPath = () => path.join(app.getPath("userData"), "notion-copia.json");
const NOTION_COPIA_INTERVALO = 12 * 60 * 60_000;
let copiaNotion = null; // a cópia em andamento (uma de cada vez)

function copiarNotionParaOCofre(motivo) {
  const chave = loadConfig().notionKey;
  if (!chave) return { error: "o Notion não está conectado: a chave fica em Ajustes › Conexões." };
  if (!memoria?.pasta) return { error: "o cofre da memória ainda não está pronto; tente em alguns segundos." };
  if (copiaNotion) return { ok: true, andando: true, aviso: "a cópia do Notion para o cofre já está rodando." };
  log(`notion → cofre: começando (${motivo})`);
  const pediu = motivo === "ele pediu";
  copiaNotion = notionCofre
    .copiarNotion({ notion: new Notion(chave), memoria, onDebug: (m) => log(m) })
    .then(async (r) => {
      fs.writeFileSync(notionCopiaPath(), JSON.stringify({ ultima: Date.now(), esquema: notionCofre.ESQUEMA, resumo: r }));
      await atualizarIndiceMemoria();
      if (r.copiadas) treinarBuscaDepois("Notion copiado");
      if (pediu || r.copiadas) {
        send("ev:notice", {
          message:
            `Notion copiado para o cofre: ${r.copiadas} página(s) nova(s) ou atualizada(s), ${r.iguais} sem mudança` +
            `${r.falhas.length ? `, ${r.falhas.length} com erro` : ""}. Está em notion/ no Obsidian.`,
        });
      }
    })
    .catch((err) => {
      log("notion → cofre: falhou:", err.message);
      if (pediu) send("ev:notice", { message: `Não consegui copiar o Notion: ${err.message}` });
    })
    .finally(() => (copiaNotion = null));
  return {
    ok: true,
    aviso:
      "comecei a copiar o Notion inteiro para o cofre, em segundo plano (pode levar alguns minutos na primeira vez). " +
      "Quando terminar, as páginas que tratam do assunto de cada pergunta entram sozinhas no seu contexto.",
  };
}

function copiarNotionSeVelho() {
  if (!loadConfig().notionKey) return;
  // Nome das notas mudou (29/11, a colisão): a cópia refaz já, sem esperar 12 h.
  let esquema = 0;
  try {
    esquema = JSON.parse(fs.readFileSync(notionCopiaPath(), "utf8")).esquema || 1;
  } catch {}
  if (esquema && esquema !== notionCofre.ESQUEMA) return copiarNotionParaOCofre("o nome das notas mudou");
  if (Date.now() - notionCofre.ultimaCopia(notionCopiaPath()) < NOTION_COPIA_INTERVALO) return;
  copiarNotionParaOCofre("abertura, última cópia com mais de 12 h");
}

// A rede que acha a nota de cada pergunta (achaNota.js): lê o cofre e
// aprende com ele. Treina em segundo plano, em pedaços, sem travar a janela;
// enquanto treina, vale a rede anterior (ou a busca por raiz).
let treinoDeBusca = null;
let treinoDeBuscaDepois = null;
async function treinarBuscaDeNotas(motivo) {
  if (!memoria) return;
  if (treinoDeBusca) return treinoDeBusca;
  const t0 = Date.now();
  treinoDeBusca = (async () => {
    try {
      const notas = await memoria.notasParaRede();
      const acha = await new AchaNota(notas).treinar({ ceder: () => new Promise((r) => setImmediate(r)) });
      memoria.usarRede(acha);
      log(`busca de notas: rede treinada com ${notas.length} notas e ${acha.dados.length} exemplos em ${Date.now() - t0} ms (${motivo})`);
    } catch (err) {
      log("busca de notas: o treino falhou, fica a busca por raiz:", err.message);
    } finally {
      treinoDeBusca = null;
    }
  })();
  return treinoDeBusca;
}
/// O cofre mudou (nota anotada, Notion copiado): treina de novo daqui a um minuto.
function treinarBuscaDepois(motivo) {
  clearTimeout(treinoDeBuscaDepois);
  treinoDeBuscaDepois = setTimeout(() => treinarBuscaDeNotas(motivo), 60_000);
}

// A rede que decide o nível de cada pedido (roteador.js).
let roteador = null;
let salvarRoteadorTimer = null;
const roteadorPath = () => path.join(app.getPath("userData"), "roteador.json");

function iniciarRoteador() {
  const t0 = Date.now();
  roteador = roteadorDeNivel.carregar(roteadorPath(), { log: (m) => log("roteador:", m) });
  log(`roteador: rede pronta com ${roteador.exemplos.length} exemplo(s) dele (${Date.now() - t0} ms)`);
}

function salvarRoteadorDepois() {
  clearTimeout(salvarRoteadorTimer);
  salvarRoteadorTimer = setTimeout(() => {
    if (!roteador) return;
    try {
      const tmp = roteadorPath() + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(roteador.salvar()));
      fs.renameSync(tmp, roteadorPath());
    } catch (err) {
      log("roteador: não consegui salvar:", err.message);
    }
  }, 30_000);
}

// A rede que escolhe as ferramentas de cada pedido (seletor.js).
let seletor = null;
const seletorPath = () => path.join(app.getPath("userData"), "seletor.json");

function iniciarSeletor() {
  const t0 = Date.now();
  const novo = !fs.existsSync(seletorPath());
  seletor = seletorDeFerramentas.carregar(seletorPath(), { log: (m) => log("ferramentas:", m) });
  // Primeira vez: aprende com o histórico dele (o eve.log já sai sem segredos).
  if (novo) {
    try {
      // O log antigo (antes de 28/11) pode ter chave sem redigir: o
      // importador passa cada pedido pela régua de segredos antes de guardar.
      const arquivo = logFile || path.join(app.getPath("logs"), "eve.log");
      const n = seletor.importarDoLog(fs.readFileSync(arquivo, "utf8"));
      log(`ferramentas: aprendeu ${n} pedido(s) do histórico do log`);
      salvarSeletor();
    } catch (err) {
      log("ferramentas: não consegui ler o histórico do log:", err.message);
    }
  }
  log(`ferramentas: rede pronta com ${seletor.exemplos.length} exemplo(s) dele (${Date.now() - t0} ms)`);
}

function salvarSeletor() {
  if (!seletor) return;
  try {
    const tmp = seletorPath() + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(seletor.salvar()));
    fs.renameSync(tmp, seletorPath());
  } catch (err) {
    log("ferramentas: não consegui salvar o seletor:", err.message);
  }
}

// Salvar a cada pedido seria escrever o arquivo inteiro toda vez; meio minuto
// de folga junta vários pedidos numa gravação só.
let salvarSeletorTimer = null;
function salvarSeletorDepois() {
  clearTimeout(salvarSeletorTimer);
  salvarSeletorTimer = setTimeout(salvarSeletor, 30_000);
}

function salvarPensamento() {
  if (!pensamento) return;
  try {
    const tmp = linguagemPath() + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(pensamento.salvar()));
    fs.renameSync(tmp, linguagemPath());
  } catch (err) {
    log("pensamento: não consegui salvar:", err.message);
  }
}

/// O que as intenções locais podem ler — dados de verdade, nada inventado.
function contextoDoPensamento() {
  const cfg = loadConfig();
  return {
    dono: cfg.dono || "",
    nome: cfg.nome || "Sexta-Feira",
    rede: () => (mente ? mente.estado() : null),
    // Só leitura: títulos e quais ainda trabalham (intenções conversas e trabalhando).
    conversas: () => (chats ? listarChats() : null),
    notion: () => !!loadConfig().notionKey,
    sistema: () => sistema.amostrar(),
    bateria: () => sistema.bateria(),
    lembretes: () => (lembretes ? lembretes.listar() : null),
    // 30/11/2026: o lembrete DELA, criado pela rede sem agente (pensamento.js).
    criarLembrete: (pedido) => (lembretes ? lembretes.criar(pedido) : null),
    agenda: async () => {
      if (!calendario) return null;
      return calendario.listar({});
    },
    // A mesma opção do menu do olho e das Configurações (definirAbrirNoLogin).
    abrirNoLogin: (ligado) => {
      const c = loadConfig();
      c.abrirNoLogin = !!ligado;
      saveConfig(c);
      definirAbrirNoLogin(!!ligado);
      send("ev:config", configPublica());
    },
    mudo: (ligado) => {
      const c = loadConfig();
      c.mudo = !!ligado;
      saveConfig(c);
      if (c.mudo) stopSpeaking();
      send("ev:config", configPublica());
      atualizarBandeja();
    },
  };
}

/// A resposta que a rede de linguagem deu sozinha: mesma tela, mesma voz e
/// mesmo histórico de uma resposta de agente, com a marca de onde veio.
function responderLocal(userText, canal, resposta, decisao) {
  // Pergunta sem token nenhum: conta no histórico de consumo (papel "local").
  agentes?.registrarLocal();
  enviarAgentes();
  log(`pensamento: respondeu sozinha (${decisao.intencao}, ${Math.round(decisao.confianca * 100)}%):`, JSON.stringify(resposta.slice(0, 80)));
  sessoes.aberta.escolhas = null;
  send("ev:escolhas", null);
  anotar("voce", userText, { canal });
  send("ev:message", { quem: "voce", texto: userText });
  anotar("eve", resposta, { local: decisao.intencao });
  send("ev:message", { quem: "eve", texto: resposta, local: decisao.intencao });
  enviarChats();
  // Como no fim do ask(): no mudo não há fala para devolver a esfera e reabrir
  // a escuta (microfone aberto), então isso acontece aqui.
  if (loadConfig().mudo) {
    setEstado("idle");
    aoTerminarFala();
  } else speak(resposta);
  conversas?.salvar(lerHistorico(), { ligacoes: [...sessoes.aberta.ligacoes], desde: sessoes.aberta.desdeDiario }).catch(() => {});
  if (win && !win.isDestroyed() && win.isVisible() && mente) send("ev:rede", estadoParaTela());
}

// Eventos que chegam antes de o cofre estar pronto esperam aqui. A rede
// acorda (iniciarMente) antes da memória (iniciarMemoria), e o "acordou" de
// cada abertura se perdia: o diário de 26/11 não tem nenhum.
const eventosEsperandoCofre = [];
function registrarNoCerebro(e) {
  if (!cerebroRede) {
    if (eventosEsperandoCofre.length < 50) eventosEsperandoCofre.push(e);
    return;
  }
  cerebroRede.registrar(e);
}

function atualizarCerebroRede() {
  if (!cerebroRede || !mente) return;
  const nome = loadConfig().nome || "Sexta-Feira";
  cerebroRede.atualizarIndice(mente.estado(), pensamento?.estado() || null, pensamento?.nota(nome) || null);
}

function estadoParaTela() {
  return { ...mente.estado(), ...mente.paraEsfera(), linguagem: pensamento?.estado() || null };
}

// ---------------------------------------------------------------------------
// A rede neural (rede.js + sentidos.js + iniciativa.js)
// ---------------------------------------------------------------------------
let mente = null;
let menteTimer = null;
let menteLeitura = {
  app: null, appEm: 0, bateria: null, bateriaEm: 0, salvoEm: 0,
  agenda: null, agendaEm: 0, agendaDesligada: false, disco: null, discoEm: 0,
  // 30/11/2026 (2ª leva)
  tela: { bloqueada: false, desde: null }, offlineDesde: null, redeEm: 0,
  cpu: { altaDesde: null, porcento: null, top: null }, cpuEm: 0, cpuTicks: null,
  orcamento: null, orcamentoEm: 0, chuva: null, chuvaEm: 0,
};

/// CPU da rede, com os SEUS contadores: o `sistema.cpuPorcento` guarda a
/// leitura anterior do painel, e duas pessoas lendo o mesmo contador
/// encurtariam a janela uma da outra.
function cpuDaRede() {
  let ocupado = 0;
  let total = 0;
  for (const c of os.cpus()) {
    const t = c.times;
    ocupado += t.user + t.nice + t.sys + t.irq;
    total += t.user + t.nice + t.sys + t.irq + t.idle;
  }
  const antes = menteLeitura.cpuTicks;
  menteLeitura.cpuTicks = { ocupado, total };
  if (!antes || total <= antes.total) return null;
  return Math.max(0, Math.min(100, ((ocupado - antes.ocupado) / (total - antes.total)) * 100));
}

/// O processo que mais usa CPU agora: "Google Chrome Helper", 78.
function quemPesa() {
  return new Promise((resolve) => {
    require("node:child_process").execFile("/bin/ps", ["-Aceo", "pcpu=,comm=", "-r"], { timeout: 3000 }, (err, out) => {
      const linha = err ? "" : String(out).split("\n").map((l) => l.trim()).find(Boolean) || "";
      const m = linha.match(/^([\d.]+)\s+(.+)$/);
      resolve(m ? { porcento: Number(m[1]), nome: m[2] } : null);
    });
  });
}
const redePath = () => path.join(app.getPath("userData"), "rede.json");

function salvarMente() {
  if (!mente) return;
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    const tmp = redePath() + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(mente.salvar()));
    fs.renameSync(tmp, redePath());
  } catch (err) {
    log("rede: não consegui salvar:", err.message);
  }
}

function lembretesNasProximasHoras(horas = 12) {
  if (!lembretes) return 0;
  const agora = Date.now();
  return lembretes.listar().filter((l) => {
    const t = new Date(l.iso).getTime();
    return t >= agora && t - agora <= horas * 3_600_000;
  }).length;
}

/// Ele respondeu a uma pergunta dela. Devolve {resposta} quando o código
/// resolveu sozinho (ajuste gravado, ou ele não quis responder), ou null.
async function responderPerguntaDela(tema, texto) {
  const lida = perguntas.lerResposta(tema, texto);
  const tipo = perguntas.PERGUNTAS.find((p) => p.id === tema)?.tipo;
  if (lida?.pular) {
    mente.respondeuPergunta(tema, { pulada: true });
    return { resposta: "Tudo bem, não pergunto mais isso." };
  }
  if (tipo !== "ajuste") {
    mente.respondeuPergunta(tema); // vai para os agentes anotarem; não pergunta de novo
    return null;
  }
  if (!lida) return null; // o agente entende e, se faltar algo, pergunta
  if (lida.cidade) {
    let local = null;
    try {
      local = await clima.acharCidade(lida.cidade, lida.estado);
    } catch (err) {
      log("clima: não achei a cidade:", err.message);
      return { resposta: "Não consegui confirmar a cidade agora (parece que estou sem internet). Te pergunto de novo mais tarde." };
    }
    if (!local) {
      mente.esperarResposta(tema); // a próxima fala dele ainda é a cidade
      return { resposta: `Não achei uma cidade chamada “${lida.cidade}”. Pode escrever só o nome dela?` };
    }
    const cfg = loadConfig();
    cfg.cidade = local.nome;
    cfg.local = { nome: local.nome, regiao: local.regiao, lat: local.lat, lon: local.lon };
    saveConfig(cfg);
    menteLeitura.chuvaEm = 0; // olha a previsão já no próximo segundo
    mente.respondeuPergunta(tema);
    log(`perguntas: cidade = ${local.nome}${local.regiao ? `, ${local.regiao}` : ""}`);
    return { resposta: `Anotado: ${local.nome}${local.regiao ? `, ${local.regiao}` : ""}. Quando for chover aí, eu te aviso.` };
  }
  if (lida.ajuste) {
    const cfg = loadConfig();
    Object.assign(cfg, lida.ajuste);
    saveConfig(cfg);
    menteLeitura.orcamentoEm = 0;
    mente.respondeuPergunta(tema);
    log(`perguntas: ${tema} = ${JSON.stringify(lida.ajuste)}`);
    return { resposta: lida.frase };
  }
  return null;
}

/// A mensagem que a rede decidiu (e as travas deixaram) mandar.
function entregarIniciativa({ motor, texto }) {
  log(`iniciativa (${motor}):`, texto);
  const nome = loadConfig().nome || "Sexta-Feira";
  notificar({
    titulo: nome,
    mensagem: texto,
    aoClicar: () => mente?.abriuNotificacao(),
    // Responder pela notificação é responder a ela: a rede aprende e, se era
    // uma pergunta, a resposta é lida como no chat.
    aoResponder: (resposta) => ask(resposta, "texto").catch((err) => log("resposta pela notificação falhou:", err.message)),
  });
  anotar("eve", texto, { iniciativa: motor });
  send("ev:message", { quem: "eve", texto, iniciativa: motor });
  // Só fala em voz alta se você está com ela na frente; senão, notificação.
  if (win && !win.isDestroyed() && win.isVisible() && win.isFocused()) speak(texto);
}

async function tiqueDaMente() {
  if (!mente) return;
  const agora = Date.now();
  // O app da frente a cada 3 s e a bateria a cada minuto: o resto é de graça.
  if (agora - menteLeitura.appEm > 3000) {
    menteLeitura.appEm = agora;
    appDaFrente().then((nome) => (menteLeitura.app = nome)).catch(() => {});
  }
  if (agora - menteLeitura.bateriaEm > 60_000) {
    menteLeitura.bateriaEm = agora;
    sistema.bateria().then((b) => (menteLeitura.bateria = b)).catch(() => {});
  }
  // 30/11/2026: a agenda a cada 5 min e o disco a cada 10. Sem acesso ao
  // Calendário (ou sem o helper), ela para de olhar até reabrir: nunca pede.
  if (calendario && !menteLeitura.agendaDesligada && agora - menteLeitura.agendaEm > 5 * 60_000) {
    menteLeitura.agendaEm = agora;
    calendario.proximos(2)
      .then((r) => (menteLeitura.agenda = proximoCompromisso(r.eventos)))
      .catch((err) => {
        menteLeitura.agenda = null;
        if (err.semHelper || err.codigo === "sem_permissao") {
          menteLeitura.agendaDesligada = true;
          log("rede: sem agenda (" + err.message + ")");
        }
      });
  }
  if (agora - menteLeitura.discoEm > 10 * 60_000) {
    menteLeitura.discoEm = agora;
    sistema.disco().then((d) => (menteLeitura.disco = d)).catch(() => {});
  }
  const cfg = loadConfig();
  // 30/11/2026 (2ª leva). Internet a cada 30 s (o Electron sabe sem sair do Mac).
  if (agora - menteLeitura.redeEm > 30_000) {
    menteLeitura.redeEm = agora;
    let online = true;
    try {
      online = net.isOnline();
    } catch {}
    if (online) menteLeitura.offlineDesde = null;
    else if (!menteLeitura.offlineDesde) menteLeitura.offlineDesde = agora;
  }
  // CPU a cada 30 s; quem pesa, só quando já está alta.
  if (agora - menteLeitura.cpuEm > 30_000) {
    menteLeitura.cpuEm = agora;
    const pct = cpuDaRede();
    if (pct !== null) {
      const c = menteLeitura.cpu;
      c.porcento = pct;
      if (pct >= CPU_ALTA_PCT) {
        if (!c.altaDesde) c.altaDesde = agora;
        if (agora - c.altaDesde >= 3 * 60_000) quemPesa().then((t) => (c.top = t)).catch(() => {});
      } else {
        c.altaDesde = null;
        c.top = null;
      }
    }
  }
  // Orçamento a cada 30 min (o livro de gastos mora no cofre).
  if (memoria?.pasta && Number(cfg.orcamentoMensal) > 0 && agora - menteLeitura.orcamentoEm > 30 * 60_000) {
    menteLeitura.orcamentoEm = agora;
    new Gastos({ pasta: memoria.pasta }).gastoDoMes(new Date(agora))
      .then((gasto) => (menteLeitura.orcamento = { gasto, limite: Number(cfg.orcamentoMensal) }))
      .catch((err) => log("rede: não li os gastos do mês:", err.message));
  } else if (!(Number(cfg.orcamentoMensal) > 0)) menteLeitura.orcamento = null;
  // Chuva a cada 30 min, só com a cidade que ele disse.
  if (cfg.local && Number.isFinite(cfg.local.lat) && agora - menteLeitura.chuvaEm > 30 * 60_000) {
    menteLeitura.chuvaEm = agora;
    clima.previsao(cfg.local.lat, cfg.local.lon)
      .then((d) => {
        const c = clima.proximaChuva(d, Date.now());
        menteLeitura.chuva = c ? { ...c, cidade: cfg.local.nome } : null;
      })
      .catch(() => (menteLeitura.chuva = null)); // sem internet: o sentido fica apagado
  }
  // O próximo lembrete dela.
  const proximoLembrete = lembretes?.listar?.()[0];
  try {
    const decisao = mente.tique(
      {
        idleS: powerMonitor.getSystemIdleTime(), app: menteLeitura.app, bateria: menteLeitura.bateria,
        agenda: menteLeitura.agenda, disco: menteLeitura.disco,
        tela: menteLeitura.tela, offlineDesde: menteLeitura.offlineDesde, cpu: menteLeitura.cpu,
        lembrete: proximoLembrete ? { texto: proximoLembrete.texto, inicio: Date.parse(proximoLembrete.iso) } : null,
        orcamento: menteLeitura.orcamento, chuva: menteLeitura.chuva,
        expediente: cfg.expediente || null,
        config: { cidade: cfg.cidade, orcamentoMensal: cfg.orcamentoMensal, expediente: cfg.expediente },
      },
      {
        ligada: cfg.iniciativa !== false,
        ocupada: estadoAtual !== "idle",
        dono: cfg.dono || "",
        lembretesHoje: lembretesNasProximasHoras(),
      },
      agora
    );
    if (decisao) entregarIniciativa(decisao);
  } catch (err) {
    log("rede: o tique falhou:", err.message);
  }
  if (win && !win.isDestroyed() && win.isVisible()) send("ev:rede", estadoParaTela());
  else mente.rede.lerDisparos(); // escondida: zera a contagem, a esfera não está olhando
  if (agora - menteLeitura.salvoEm > 5 * 60_000) {
    menteLeitura.salvoEm = agora;
    salvarMente();
    salvarPensamento();
  }
  if (agora - (menteLeitura.cerebroEm || 0) > 10 * 60_000) {
    menteLeitura.cerebroEm = agora;
    atualizarCerebroRede();
  }
  atualizarBandeja();
}

function iniciarMente() {
  let salvo = {};
  try {
    salvo = JSON.parse(fs.readFileSync(redePath(), "utf8"));
  } catch {}
  mente = new Mente(salvo, { log, aoEvento: registrarNoCerebro });
  // 30/11/2026: tela bloqueada e Mac dormindo, na hora (antes só se sabia
  // depois de 20 min sem teclado e mouse).
  if (!menteLeitura.telaOuvida) {
    menteLeitura.telaOuvida = true;
    const bloquear = () => {
      if (!menteLeitura.tela.bloqueada) menteLeitura.tela = { bloqueada: true, desde: Date.now() };
    };
    const desbloquear = () => (menteLeitura.tela = { bloqueada: false, desde: null });
    powerMonitor.on("lock-screen", bloquear);
    powerMonitor.on("suspend", bloquear);
    powerMonitor.on("unlock-screen", desbloquear);
    powerMonitor.on("resume", () => {
      // Acordou da suspensão: a tela pode continuar bloqueada até ele entrar.
      if (powerMonitor.getSystemIdleState?.(1) !== "locked") desbloquear();
    });
  }
  menteLeitura.salvoEm = Date.now();
  log("rede:", mente.rede.descrever());
  menteLeitura.cerebroEm = Date.now() - 9 * 60_000; // o REDE.md sai um minuto depois de abrir
  registrarNoCerebro({ tipo: "despertar", descricao: mente.rede.descrever(), em: Date.now() });
  clearInterval(menteTimer);
  menteTimer = setInterval(tiqueDaMente, 1000);
}

// ---------------------------------------------------------------------------
// Janela
// ---------------------------------------------------------------------------
function createWindow() {
  // Abre grande: ocupa a maior parte da tela, com uma folga nas bordas. O
  // padrão antigo era 780×860 fixo, que num monitor grande obrigava a
  // redimensionar toda vez. E o tamanho que você deixar fica guardado.
  const area = screen.getPrimaryDisplay().workAreaSize;
  const guardada = loadConfig().janela;
  const largura = guardada?.largura || Math.min(1500, Math.round(area.width * 0.88));
  const altura = guardada?.altura || Math.min(1000, Math.round(area.height * 0.9));

  win = new BrowserWindow({
    width: Math.max(560, Math.min(largura, area.width)),
    height: Math.max(620, Math.min(altura, area.height)),
    minWidth: 560,
    minHeight: 620,
    title: "Sexta-Feira",
    backgroundColor: "#0e1013",
    titleBarStyle: "hiddenInset",
    vibrancy: "under-window",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (guardada?.maximizada) win.maximize();

  // Com o ícone na barra de menus, fechar a janela só a esconde: ela continua
  // ouvindo o ⌥Espaço, avisando lembretes e a um clique no olho lá em cima.
  // Sair de verdade é ⌘Q ou "Sair" no menu do ícone.
  win.on("close", (e) => {
    if (saindo) return;
    e.preventDefault();
    win.hide();
  });
  win.on("hide", esconderDoDock);

  // Guarda o tamanho só quando ele para de mudar: gravar a cada pixel do
  // arrasto escreveria no disco dezenas de vezes por segundo.
  let gravarDepois = null;
  const lembrarTamanho = () => {
    clearTimeout(gravarDepois);
    gravarDepois = setTimeout(() => {
      if (!win || win.isDestroyed() || win.isMinimized()) return;
      const [l, a] = win.getSize();
      const cfg = loadConfig();
      cfg.janela = { largura: l, altura: a, maximizada: win.isMaximized() };
      saveConfig(cfg);
    }, 600);
  };
  win.on("resize", lembrarTamanho);
  win.on("maximize", lembrarTamanho);
  win.on("unmaximize", lembrarTamanho);

  win.loadFile(path.join(__dirname, "renderer", "index.html"));

  // Sem isto a janela pode abrir sem o foco do teclado, e o espaço não chega.
  // Aberta junto com o Mac, ela começa só na barra de menus.
  const escondida = abertaPeloLogin() && !janelaJaMostrada;
  janelaJaMostrada = true;
  win.once("ready-to-show", () => {
    if (escondida) {
      log("aberta junto com o Mac: só na barra de menus");
      esconderDoDock();
      return;
    }
    win.show();
    win.focus();
    win.webContents.focus();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
}

// Uma cópia só (11/12/2026). Com o vigia, o launchd também abre a Sexta; duas
// cópias disputariam o microfone, o ⌥Espaço e os mesmos arquivos de dados. A
// segunda sai na hora com 0 (o launchd não insiste) sem passar pelo before-quit,
// que salvaria a rede e o pensamento ainda vazios por cima dos da primeira.
const primeiraCopia = app.requestSingleInstanceLock();
if (!primeiraCopia) {
  app.exit(0);
} else {
  app.on("second-instance", (_evento, argv) => {
    // Quem abriu de novo pelo ícone quer a janela; o vigia, não.
    if (!abertaPeloVigia(argv)) mostrarJanela();
  });
}

app.whenReady().then(() => {
  if (!primeiraCopia) return;
  migrarConfigAntiga();
  renomearParaSextaFeira();
  separarChaveDoGemini();
  migrarChavePrincipal();
  chats = new Chats({
    arquivo: path.join(app.getPath("userData"), "chats.json"),
    historico: { ler: lerHistorico, gravar: gravarHistorico },
  });
  // A sessão da conversa que já estava aberta ganha o id dela.
  try {
    sessoes.identificarAberta(chats.carregar().atual.id);
  } catch (err) {
    log("conversas: não consegui ler a aberta:", err.message);
  }
  iniciarLembretes();
  iniciarMente();
  iniciarPensamento();
  iniciarSeletor();
  iniciarRoteador();
  // Depois que o cofre e a janela estão prontos, sem disputar a abertura.
  setTimeout(copiarNotionSeVelho, 20_000);
  iniciarMemoria();
  agentes = new Agentes({
    arquivo: path.join(app.getPath("userData"), "agentes.json"),
    onDebug: (msg) => log("agentes:", msg),
  });

  // As ferramentas precisam de lembretes, notificação e da chave do Gemini
  // (a pesquisa na web usa a mesma chave do cérebro).
  // Os cartões que já estão no histórico continuam abrindo depois de reabrir
  // o app: a lista de liberados nasce do que foi gravado.
  for (const item of lerHistorico()) liberarArquivo(item.arquivo?.caminho);

  // O navegador dela (navegador.js, 29/11/2026): uma janela própria com sessão
  // PERSISTENTE ("persist:navegador"), separada da janela dela. Ele entra uma
  // vez no sistema com a senha dele e os cookies ficam; ela nunca digita senha.
  ferramentas.configurar({
    navegador: new Navegador({
      aba: abaDoNavegador(),
      memoria: () => memoria,
      onDebug: (msg) => log(msg),
      // Ele está olhando a janela do navegador, não a dela: o aviso vai na tela
      // dela e como notificação do macOS.
      avisar: (mensagem) => {
        send("ev:notice", { message: mensagem });
        notificar({ titulo: loadConfig().nome || "Sexta-Feira", mensagem }).catch(() => {});
      },
    }),
  });

  // O pedido de sim é da conversa que pediu (escolhas.js).
  ferramentas.confirmacoes.quemPede = () => sessoes.ctx.getStore()?.id ?? null;
  ferramentas.configurar({
    onArquivo: anotarArquivo,
    // Lixo pela função do sistema, não pelo Finder: ver trash_file (25/11/2026).
    lixo: (caminho) => shell.trashItem(caminho),
    // Resultado e tempo de cada ferramenta: antes o log só dizia que ela foi
    // CHAMADA, e não dava para saber se deu certo.
    onResultado: ({ nome, ms, resultado }) => {
      const r = registro.resultadoDeFerramenta(resultado);
      // A sessão do turno que chamou a ferramenta (pode não ser a da tela).
      const s = sessaoDoTurno();
      s.turno?.ferramenta(r.ok);
      s.honestidade.resultado(nome, r);
      log(`  ↳ ${nome} ${r.ok ? "✓" : "✗"} ${ms} ms · ${r.texto}`);
      // Aprender com o erro: toda falha vai para o diário de erros no cofre, e
      // a que se repete volta no prompt como alerta (aprendizados.js).
      if (!r.ok) {
        aprendizados
          ?.registrarFalha({ ferramenta: nome, erro: r.texto.replace(/^erro:\s*/, ""), pedido: s.pergunta.texto })
          .then(() => atualizarIndiceAprendizados());
      }
      // A nota que ela gravou entra nas ligações da conversa.
      if (r.ok && nome === "anotar_memoria") {
        try {
          const dados = typeof resultado === "string" ? JSON.parse(resultado) : resultado;
          const nota = dados?.nota || dados?.nome || dados?.arquivo;
          if (typeof nota === "string") s.ligacoes.add(nota.replace(/\.md$/, ""));
          if (/aprendizados/.test(String(nota))) aprendizados?.gerarMapa().then(() => atualizarIndiceAprendizados());
        } catch {}
      }
    },
    // A ferramenta pediu o sim dele: os botões Sim/Não entram no fim desta resposta.
    onPedidoDeSim: ({ nome }) => {
      sessaoDoTurno().escolhas = { opcoes: ROTULOS_CONFIRMACAO, tipo: "confirmacao" };
      log("confirmação pedida:", nome);
    },
    lembretes,
    memoria,
    skills,
    // O Calendário do macOS, que não é a mesma coisa que `lembretes` — ver o
    // comentário no topo de calendario.js.
    calendario,
    // O histórico já existe em disco e é o que de fato foi dito. Deixar a
    // skill pedir para ela REDIGITAR a conversa daria um resumo do que ela
    // lembra, não a conversa.
    // O pedido do turno que chamou a ferramenta (lancamentoSemFato, gastos.js).
    // O anterior vai junto: "sim, foi isso" responde a uma pergunta dela.
    pedido: () => {
      const s = sessaoDoTurno();
      let dele = [];
      try { dele = (itensDe(s) || []).filter((i) => i.quem === "voce").slice(-2).map((i) => i.texto); } catch {}
      return [...new Set([...dele, s?.pergunta?.texto || ""])].join("\n");
    },
    conversa: {
      // A conversa do turno que pediu, não necessariamente a da tela.
      historico: () => itensDe(),
      pasta: () => path.join(memoria?.pasta || app.getPath("userData"), "Conversas"),
    },
    notificar,
    // A busca na web é do GOOGLE: ela usa o grounding do Gemini, que nenhum
    // outro provedor tem. Então a chave do Gemini vale aqui mesmo quando o
    // cérebro é o Groq ou o Mistral — por isso ela é guardada à parte de
    // `apiKey`, que pertence ao provedor escolhido. Sem isso, trocar de
    // provedor derrubava a pesquisa para as reservas (DuckDuckGo, Wikipédia)
    // sem ninguém pedir.
    chaveGemini: () => {
      const cfg = loadConfig();
      if (cfg.geminiKey) return cfg.geminiKey;
      return cfg.provider === "gemini" ? cfg.apiKey : null;
    },
    // E o modelo tem de ser um modelo do Gemini: mandar "llama-3.3-70b" para o
    // endpoint do Google só renderia um 404.
    modelo: () => {
      const cfg = loadConfig();
      if (cfg.geminiModel) return cfg.geminiModel;
      return /^gemini/.test(cfg.model || "") ? cfg.model : "gemini-flash-latest";
    },
    // A chave do Notion, lida na hora: trocar em Conexões vale já na próxima pergunta.
    notionKey: () => loadConfig().notionKey || null,
    // "Lê tudo do meu Notion": a cópia para o cofre roda aqui, em segundo
    // plano, e a ferramenta volta na hora (notionCofre.js).
    copiarNotion: () => copiarNotionParaOCofre("ele pediu"),
    // A página já copiada é lida do cofre, sem ir ao Notion.
    notionDoCofre: (id) => (memoria?.pasta ? notionCofre.lerDoCofre(memoria.pasta, id) : null),
    // A corrente de buscadores inteira. Cada um entra só se tiver chave; sem
    // nenhuma, sobram as reservas sem chave (DuckDuckGo e Wikipédia).
    chavesDeBusca: () => {
      const cfg = loadConfig();
      const geminiKey = cfg.geminiKey || (cfg.provider === "gemini" ? cfg.apiKey : null);
      const geminiModel = cfg.geminiModel || (/^gemini/.test(cfg.model || "") ? cfg.model : "gemini-flash-latest");
      return {
        geminiKey,
        geminiModel,
        tavilyKey: cfg.tavilyKey || null,
        serperKey: cfg.serperKey || null,
        braveKey: cfg.braveKey || null,
        langsearchKey: cfg.langsearchKey || null,
        searxUrl: cfg.searxUrl || null,
      };
    },
    onDebug: (msg) => log("web:", msg),
  });

  const temChave = initBrain();
  createWindow();
  criarBandeja();
  // Quem já tinha "Abrir junto com o Mac" ligado passa do item de login para o
  // vigia; e o plist é regravado se o app mudou de lugar.
  if (loadConfig().abrirNoLogin && oVigia() && !oVigia().atualizado()) definirAbrirNoLogin(true);
  startListener();
  iniciarPainel();

  win.webContents.once("did-finish-load", () => {
    send("ev:config", configPublica());
    send("ev:history", lerHistorico());
    enviarChats();
    send("ev:setup", { needed: !temChave });
    if (ultimaAmostra) send("ev:metrics", ultimaAmostra);
    enviarAgentes();

    // Checagem de saúde: o motor de escuta deve responder ao PING.
    let vivo = false;
    healthProbe = (evt) => {
      if (evt === "pong") vivo = true;
    };
    tell("PING");
    ajustarEscuta();
    setTimeout(() => {
      if (!vivo) {
        send("ev:error", {
          message: "O motor de escuta não respondeu. Reinstale com: npm run install-app",
        });
      }
    }, 3000);
  });

  // ⌥Espaço chama a Sexta-Feira de qualquer aplicativo.
  const ok = globalShortcut.register("Alt+Space", () => {
    mostrarJanela();
    mic("start");
  });
  if (!ok) log("não consegui registrar ⌥Espaço (outro app já usa)");

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else mostrarJanela();
  });
});

app.on("window-all-closed", () => app.quit());

/// A "aba" que o navegador.js usa: as cinco funções em volta de uma
/// BrowserWindow. A janela nasce na primeira vez e, se ele fechar, nasce de
/// novo na próxima — o login continua, porque mora na partição.
function abaDoNavegador() {
  let janela = null;
  const PRAZO = 30_000;
  const criar = () => {
    if (janela && !janela.isDestroyed()) return janela;
    janela = new BrowserWindow({
      width: 1280,
      height: 860,
      show: false,
      title: "Navegador da Sexta-Feira",
      webPreferences: {
        partition: "persist:navegador",
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    const wc = janela.webContents;
    // Pop-up e target=_blank abrem na mesma janela: ela só enxerga uma tela.
    wc.setWindowOpenHandler(({ url }) => {
      if (/^https?:/i.test(url)) wc.loadURL(url).catch(() => {});
      return { action: "deny" };
    });
    // Arquivo não baixa sozinho: o que ela lê é a tela.
    wc.session.on("will-download", (_e, item) => {
      log("navegador: download cancelado:", item.getFilename());
      item.cancel();
    });
    janela.on("closed", () => (janela = null));
    return janela;
  };
  const comPrazo = (promessa) =>
    Promise.race([
      promessa,
      new Promise((_, rej) => setTimeout(() => rej(new Error("a página demorou mais de 30 s para abrir")), PRAZO)),
    ]);
  const parar = (wc) => new Promise((ok) => (wc.isLoading() ? wc.once("did-stop-loading", ok) : ok()));
  return {
    mostrar: () => {
      const j = criar();
      if (!j.isVisible()) j.showInactive();
    },
    // Login: a janela vem para a frente, com foco, para ele digitar a senha.
    focar: () => {
      const j = criar();
      if (j.isMinimized()) j.restore();
      j.show();
      j.focus();
      app.focus({ steal: true });
    },
    carregar: async (url) => {
      const wc = criar().webContents;
      try {
        await comPrazo(wc.loadURL(url));
      } catch (err) {
        // Redirecionamento (login → painel) chega como ERR_ABORTED: a página abriu.
        if (!/ERR_ABORTED/.test(err.message)) throw err;
        await comPrazo(parar(wc));
      }
    },
    executar: (js) => criar().webContents.executeJavaScript(js, true),
    url: () => (janela && !janela.isDestroyed() ? janela.webContents.getURL() : ""),
    voltar: async () => {
      const wc = criar().webContents;
      if (!wc.navigationHistory.canGoBack()) throw new Error("não há tela anterior");
      wc.navigationHistory.goBack();
      await comPrazo(parar(wc));
    },
  };
}

// Ele desligou o vigia numa cópia que o launchd abriu: o job sai junto com ela.
app.on("will-quit", () => {
  if (sairDoVigiaAoFechar) oVigia()?.sairDoLaunchd();
});

app.on("before-quit", () => {
  saindo = true;
  clearInterval(menteTimer);
  salvarMente();
  salvarPensamento();
  clearTimeout(salvarSeletorTimer);
  salvarSeletor();
  atualizarCerebroRede();
  tray?.destroy();
  stopSpeaking();
  clearInterval(painelTimer);
  lembretes?.parar();
  globalShortcut.unregisterAll();
  if (listener) {
    try {
      listener.stdin.write("QUIT\n");
    } catch {}
  }
});

// ---------------------------------------------------------------------------
// Ponte com a interface
// ---------------------------------------------------------------------------
ipcMain.handle("ev:mic", (_e, acao) => mic(acao));
// As conversas da barra lateral.
ipcMain.handle("ev:chats", () => listarChats());
// O menu "/" do chat: as skills do cofre, relidas a cada abertura do menu.
ipcMain.handle("ev:skills", async () => {
  try {
    return skills ? await skills.menu() : [];
  } catch (err) {
    log("skills: não consegui listar para o menu:", err.message);
    return [];
  }
});
ipcMain.handle("ev:chat-new", () => {
  if (!chats) return { ok: false };
  aposTrocarDeConversa(chats.nova(), "nova");
  return { ok: true };
});
ipcMain.handle("ev:chat-open", (_e, id) => {
  const aberta = chats?.abrir(String(id || ""));
  if (!aberta) return { ok: false, erro: "essa conversa não existe mais" };
  aposTrocarDeConversa(aberta, "aberta");
  return { ok: true };
});
ipcMain.handle("ev:chat-rename", (_e, { id, titulo } = {}) => {
  const ok = !!chats?.renomear(String(id || ""), titulo);
  if (ok) enviarChats();
  return { ok };
});
ipcMain.handle("ev:type", (_e, texto) => ask(String(texto || "").trim(), "texto"));
ipcMain.handle("ev:debug", (_e, msg) => log("interface:", msg));
ipcMain.handle("ev:metrics-now", () => amostrarPainel());
// Os botões do cartão de arquivo no chat.
ipcMain.handle("ev:file-open", async (_e, caminho) => {
  const { alvo, erro } = arquivoLiberado(caminho);
  if (erro) return { ok: false, erro };
  // openPath devolve "" no sucesso e a mensagem de erro no fracasso.
  const falha = await shell.openPath(alvo);
  return falha ? { ok: false, erro: falha } : { ok: true };
});

/// "Baixar" é salvar uma CÓPIA onde ele escolher, começando pelos Downloads.
/// O original fica onde ela gravou: é o caminho que ela disse em voz alta, e
/// movê-lo faria a frase dela virar mentira.
ipcMain.handle("ev:file-save-as", async (_e, caminho) => {
  const { alvo, erro } = arquivoLiberado(caminho);
  if (erro) return { ok: false, erro };
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: "Salvar uma cópia",
    defaultPath: path.join(app.getPath("downloads"), path.basename(alvo)),
    // Da extensão, e não "PDF" fixo: o cartão serve a qualquer arquivo que ela crie.
    filters: [{ name: path.extname(alvo).slice(1).toUpperCase() || "Arquivo", extensions: [path.extname(alvo).slice(1) || "*"] }],
  });
  if (canceled || !filePath) return { ok: false, cancelado: true };
  try {
    if (path.resolve(filePath) !== alvo) await fs.promises.copyFile(alvo, filePath);
    shell.showItemInFolder(filePath);
    return { ok: true, caminho: filePath };
  } catch (err) {
    return { ok: false, erro: err.message };
  }
});

ipcMain.handle("ev:open-external", (_e, url) => {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
});

ipcMain.handle("ev:interrupt", () => {
  stopSpeaking();
  brain?.cancelar?.(); // derruba o pedido em andamento, não só a fala
  micAberto = false;
  tell("STOP");
  setEstado("idle");
});

ipcMain.handle("ev:reset", () => {
  brain?.cancelar?.();
  brain?.reset();
  sessoes.aberta.inicio = Date.now();
  try {
    fs.writeFileSync(historicoPath(), "[]");
  } catch {}
  send("ev:history", []);
  enviarChats();
  const cfg = loadConfig();
  const msg = `Pronto, esqueci nossa conversa. Começando do zero.`;
  anotar("eve", msg);
  send("ev:message", { quem: "eve", texto: msg });
  speak(msg);
  log("conversa limpa; cérebro:", cfg.provider || "nenhum");
});

// --- Configuração ---
ipcMain.handle("ev:get-config", () => configPublica());

ipcMain.handle("ev:set-config", (_e, mudancas = {}) => {
  const cfg = loadConfig();
  // Só os campos que a tela de configuração governa — chaves de API têm o
  // caminho próprio, com validação.
  const permitidos = [
    "nome", "pronuncia", "dono", "estilo", "proativa",
    "tema", "modoMic", "pausaFala", "notificacoes", "voice", "rate", "pitch",
    "mudo", "claro", "iniciativa", "segundoPlano", "abrirNoLogin", "nivelInteligencia",
  ];
  for (const campo of permitidos) {
    if (mudancas[campo] === undefined) continue;
    cfg[campo] = mudancas[campo];
  }
  if (mudancas.nivelInteligencia !== undefined) cfg.nivelInteligencia = roteadorDeNivel.nivelValido(mudancas.nivelInteligencia);
  if (mudancas.modoMic && mudancas.modoMic !== "aberto") micAberto = false;
  if (mudancas.abrirNoLogin !== undefined) definirAbrirNoLogin(!!mudancas.abrirNoLogin);
  if (mudancas.iniciativa !== undefined || mudancas.segundoPlano !== undefined) setImmediate(atualizarBandeja);
  // Ligar o mudo enquanto ela fala cala na hora: esperar a frase terminar
  // seria o contrário do que o botão promete.
  if (mudancas.mudo === true) stopSpeaking();

  // Quem pensa primeiro. Só aceita provedor que TEM chave — senão a troca
  // deixaria ela sem cérebro, e o erro só apareceria na pergunta seguinte.
  if (mudancas.provider && mudancas.provider !== cfg.provider) {
    const temChaveDele =
      mudancas.provider === "gemini" || mudancas.provider === "anthropic"
        ? !!(cfg[`${mudancas.provider}Key`] || cfg.apiKey)
        : !!cfg[`${mudancas.provider}Key`];
    if (temChaveDele) {
      cfg.provider = mudancas.provider;
      // O modelo salvo pertence ao provedor antigo: um nome do Gemini mandado
      // ao Groq só renderia 404.
      delete cfg.model;
      saveConfig(cfg);
      iniciarCerebro();
      log("provedor principal:", mudancas.provider);
    } else {
      log("provedor", mudancas.provider, "pedido sem chave; ignorado");
    }
  }

  saveConfig(cfg);
  if (mudancas.pausaFala !== undefined) ajustarEscuta();
  log("configuração:", JSON.stringify(mudancas));
  send("ev:config", configPublica());
  return configPublica();
});

/// Grava as chaves dos provedores de reserva, validando cada uma antes.
/// Campo vazio APAGA a reserva — é como se desfaz sem precisar de outro botão.
// Provedores de reserva oferecidos na tela, nesta ordem. Acrescentar um aqui e
// um campo no HTML é tudo — a corrente em brains.js já lida com qualquer um.

ipcMain.handle("ev:save-reserves", async (_e, chaves = {}) => {
  const cfg = loadConfig();
  const relato = [];

  for (const provedor of RESERVAS) {
    const campo = `${provedor}Key`;
    const chave = (chaves[provedor] || "").trim();

    // Mesma regra dos buscadores: vazio é "não mexi", traço é "remova".
    if (!chave) continue;
    if (chave === "-") {
      if (cfg[campo]) {
        cfg[campo] = "";
        relato.push(`${provedor}: removido`);
      }
      continue;
    }
    if (chave === cfg[campo]) continue; // não revalida o que já estava lá

    send("ev:notice", { message: `Verificando a chave do ${provedor}…` });
    const teste = await checkOpenAI(provedor, chave);
    if (!teste.ok) {
      log(`chave do ${provedor} recusada:`, teste.status || "", teste.error);
      send("ev:error", { message: `Chave do ${provedor} recusada: ${teste.error}` });
      return { ok: false, provedor };
    }
    cfg[campo] = chave;
    relato.push(`${provedor}: ${teste.modelos.length} modelos`);
    log(`chave de RESERVA do ${provedor} validada;`, teste.modelos.length, "modelos");
  }

  saveConfig(cfg);
  iniciarCerebro(); // a corrente é montada na construção: precisa remontar
  enviarAgentes();
  const ativos = RESERVAS.filter((p) => temChave(cfg, p));
  send("ev:notice", {
    message: ativos.length
      ? `reservas salvas: ${ativos.join(", ")}.`
      : "reservas removidas.",
  });
  return { ok: true, relato };
});

/// Salvar buscador TESTA a chave com uma busca de verdade. Uma busca custa um
/// crédito de mil — e uma chave errada que ninguém testa não dá erro nenhum:
/// a corrente desce calada para a Wikipédia e ele só descobre dias depois.
ipcMain.handle("ev:save-search", async (_e, chaves = {}) => {
  const cfg = loadConfig();
  const relato = [];
  const CAMPOS = ["tavilyKey", "serperKey", "braveKey", "langsearchKey", "searxUrl"];

  for (const campo of CAMPOS) {
    const valor = (chaves[campo] || "").trim();
    const nome = campo.replace(/Key$|Url$/, "");

    // Campo vazio é "não mexi nisto", NÃO "apague". A tela limpa os campos
    // depois de salvar — então salvar uma chave nova deixava todas as outras
    // vazias no envio, e o salvamento apagava as que já funcionavam. Aconteceu:
    // ele salvou a chave do Serper e perdeu a do Tavily, sem aviso nenhum.
    // Para remover de propósito existe o traço, que é explícito e ninguém
    // digita por acidente.
    if (!valor) continue;
    if (valor === "-") {
      if (cfg[campo]) {
        cfg[campo] = "";
        relato.push(`${nome}: removido`);
      }
      continue;
    }
    if (valor === cfg[campo]) continue; // não gasta busca no que já estava lá

    send("ev:notice", { message: `Testando a pesquisa pelo ${nome}…` });
    try {
      // Só este buscador na corrente: assim o teste não pode ser "passado" por
      // outro respondendo no lugar dele.
      web.limparCache();
      // Chave nova: a cota de antes não diz mais nada sobre esta. Só a deste
      // buscador — apagar os descansos de todos faria o Google esgotado voltar
      // a ser sondado em toda busca.
      web.limparDescanso(nome === "searx" ? "searxng" : nome);
      const r = await web.pesquisar("qual é a capital do Brasil", {
        chaves: { [campo]: valor },
        onDebug: (msg) => log("busca:", msg),
      });
      if (r.fonte === "duckduckgo" || r.fonte === "wikipedia") {
        throw new Error("a chave não respondeu; caiu na reserva sem chave");
      }
      cfg[campo] = valor;
      relato.push(`${nome}: ok`);
      log(`buscador ${nome} validado`);
    } catch (err) {
      log(`buscador ${nome} recusado:`, err.message);
      return { ok: false, erro: `${nome}: ${err.message}` };
    }
  }

  saveConfig(cfg);
  web.limparCache();
  send("ev:notice", { message: relato.length ? "buscadores salvos." : "nada mudou." });
  return { ok: true, relato };
});

/// Conexões (27/11/2026): serviços que ela lê. Mesma regra dos buscadores:
/// vazio é "não mexi", "-" remove, e chave nova é TESTADA antes de salvar.
ipcMain.handle("ev:save-connections", async (_e, chaves = {}) => {
  const cfg = loadConfig();
  const relato = [];
  const valor = String(chaves.notionKey || "").trim();
  if (valor === "-") {
    if (cfg.notionKey) {
      cfg.notionKey = "";
      relato.push("notion: removido");
    }
  } else if (valor && valor !== cfg.notionKey) {
    send("ev:notice", { message: "Testando a chave do Notion…" });
    try {
      const { nome } = await new Notion(valor).testar();
      const paginas = await new Notion(valor).buscar("", 100);
      cfg.notionKey = valor;
      relato.push(
        paginas.length
          ? `notion: ok (${nome}, ${paginas.length}${paginas.length === 100 ? "+" : ""} página(s) compartilhada(s))`
          : `notion: ok (${nome}), mas nenhuma página compartilhada ainda — na página: ··· → Conexões → a integração`
      );
      log(`conexão notion validada (${paginas.length} página(s))`);
      // Chave nova: copia o Notion para o cofre logo depois de salvar.
      setTimeout(() => copiarNotionParaOCofre("chave nova em Conexões"), 3_000);
    } catch (err) {
      log("conexão notion recusada:", err.message);
      return { ok: false, erro: `notion: ${err.message}` };
    }
  }
  saveConfig(cfg);
  send("ev:notice", { message: relato.length ? "conexões salvas." : "nada mudou." });
  return { ok: true, relato };
});

ipcMain.handle("ev:save-key", async (_e, key) => {
  const chave = (key || "").trim();
  if (!chave) return false;

  // Chave da ElevenLabs colada no campo errado: ela é de voz, não de raciocínio.
  if (/^sk_/.test(chave)) {
    send("ev:error", {
      message:
        "Essa é uma chave da ElevenLabs — ela vai nas configurações, na aba Voz. " +
        "Aqui eu preciso da chave do Gemini, de aistudio.google.com.",
    });
    return false;
  }

  let provider = detectProvider(chave);
  let modelo = null;

  // Chave de provedor no formato OpenAI (Groq, Cerebras, OpenRouter): confirma
  // na hora, para o usuário não descobrir que errou só na primeira pergunta.
  if (provider && provider !== "gemini" && provider !== "anthropic") {
    send("ev:notice", { message: "Verificando a chave…" });
    const teste = await checkOpenAI(provider, chave);
    if (!teste.ok) {
      log(`chave do ${provider} recusada:`, teste.status || "", teste.error);
      send("ev:error", { message: `Chave do ${provider} recusada: ${teste.error}` });
      return false;
    }
    // "principal" no texto: o ev:save-reserves loga a frase quase igual, e no
    // log do dia 01/11 as duas eram indistinguíveis — foi o que escondeu que
    // uma chave de reserva tinha trocado o provedor principal.
    log(`chave PRINCIPAL do ${provider} validada;`, teste.modelos.length, "modelos");
  }

  // Chave do Google (ou de formato desconhecido): confirma com o próprio Google.
  if (provider === "gemini" || provider === null) {
    send("ev:notice", { message: "Verificando a chave…" });
    const teste = await checkGemini(chave);

    if (teste.ok) {
      provider = "gemini";
      modelo = teste.model;
      log("chave do Gemini validada; modelo escolhido:", modelo);
    } else if (provider === "gemini") {
      log("chave do Gemini recusada:", teste.status || "", teste.error);
      send("ev:error", { message: explicarErro({ status: teste.status, message: teste.error }).tela });
      return false;
    } else {
      send("ev:error", {
        message: "Chave não reconhecida. Use uma do Gemini (aistudio.google.com) ou da Anthropic (sk-ant-…).",
      });
      return false;
    }
  }

  const cfg = loadConfig();
  // Trocar de provedor invalida o modelo salvo do anterior — limpar ANTES de
  // gravar o modelo recém-escolhido, senão apagaríamos justamente ele.
  if (cfg.provider && cfg.provider !== provider) delete cfg.model;
  if (modelo) cfg.model = modelo;
  const anterior = cfg.provider;
  cfg.apiKey = chave;
  cfg.provider = provider;
  // A chave vai TAMBÉM para o campo do provedor dela, e não só para a genérica.
  //
  // 01/11: ele colou a chave do OpenRouter aqui pensando que estava somando uma
  // reserva. Ficou como principal — o que este campo faz — mas `openrouterKey`
  // continuou vazia, então a chave só valia enquanto o OpenRouter FOSSE o
  // principal. No dia em que ele voltasse para a NVIDIA, o OpenRouter sairia da
  // corrente em silêncio, apesar de a chave estar ali no arquivo.
  cfg[`${provider}Key`] = chave;
  // O Gemini também precisa da dele à parte porque a pesquisa na web usa essa
  // chave mesmo quando o cérebro é outro provedor.
  if (provider === "gemini" && modelo) cfg.geminiModel = modelo;
  saveConfig(cfg);

  const ok = initBrain();
  log("cérebro PRINCIPAL configurado:", provider, ok ? "ok" : "falhou");
  // Trocar o principal é uma mudança grande e era muda. Dizer em voz alta,
  // porque quem cola uma chave de reserva no campo errado não tem como saber
  // que acabou de trocar o cérebro que estava funcionando.
  if (ok && anterior && anterior !== provider) {
    send("ev:notice", {
      message:
        `Agora eu respondo pelo ${provider}; o ${anterior} virou reserva. ` +
        `Se você queria só somar uma reserva, o campo é "Reservas" nos ajustes.`,
    });
    log(`principal trocado: ${anterior} → ${provider} (o ${anterior} continua na reserva)`);
  }
  send("ev:setup", { needed: !ok });
  send("ev:config", configPublica());

  if (ok) {
    const nome = cfg.pronuncia || "Ivi";
    const msg = `Prontinho, sou a ${nome} e já estou aqui. Pode falar comigo.`;
    anotar("eve", msg);
    send("ev:message", { quem: "eve", texto: msg });
    speak(msg);
  }
  return ok;
});

// --- Voz ---
ipcMain.handle("ev:voices", async () => {
  const cfg = loadConfig();
  return {
    vozes: await listarVozes(),
    atual: vozAtual(),
    tts: {
      motor: cfg.tts || "macos",
      voiceId: cfg.elevenVoiceId || null,
      rapido: !!cfg.elevenRapido,
      temChave: !!cfg.elevenKey,
    },
  };
});

ipcMain.handle("ev:preview-voice", (_e, { voice, rate, pitch }) => {
  stopSpeaking();
  const cfg = loadConfig();
  const tom = Number(pitch) || cfg.pitch;
  const frase = `Oi, eu sou a ${cfg.pronuncia || "Ivi"}. Assim que eu falo com você.`;
  const texto = tom && tom !== 50 ? `[[pbas ${Math.round(tom)}]] ${frase}` : frase;
  sayProc = execFile(
    "/usr/bin/say",
    ["-v", voice, "-r", String(rate || PADROES.rate), texto],
    () => (sayProc = null)
  );
});

ipcMain.handle("ev:set-voice", (_e, { voice, rate, pitch }) => {
  const cfg = loadConfig();
  cfg.voice = voice;
  cfg.rate = Number(rate) || PADROES.rate;
  if (pitch !== undefined) cfg.pitch = Number(pitch) || PADROES.pitch;
  cfg.tts = "macos"; // escolher aqui desliga a ElevenLabs
  saveConfig(cfg);
  log("voz definida:", voice, "velocidade", cfg.rate, "tom", cfg.pitch);
  send("ev:config", configPublica());
  speak("Pronto, essa é a minha voz agora.");
  return true;
});

ipcMain.handle("ev:open-voice-settings", () => {
  shell.openExternal("x-apple.systempreferences:com.apple.preference.universalaccess?SpokenContent");
});

// --- ElevenLabs ---
ipcMain.handle("ev:eleven-connect", async (_e, key) => {
  const chave = (key || "").trim() || loadConfig().elevenKey || "";
  if (!chave) return { ok: false, erro: "Cole a chave da ElevenLabs." };
  try {
    const [todas, cota] = await Promise.all([listarVozesEleven(chave), cotaEleven(chave)]);
    const { vozes, ocultas } = vozesUsaveis(todas, cota?.plano);
    const cfg = loadConfig();
    cfg.elevenKey = chave;
    saveConfig(cfg);
    log(
      "elevenlabs conectada:", vozes.length, "vozes" +
        (ocultas.length ? ` (fora da lista, precisam de plano pago: ${ocultas.join(", ")})` : "")
    );
    return { ok: true, vozes, cota };
  } catch (err) {
    log("elevenlabs recusou a chave:", err.status || "", err.message);
    return { ok: false, erro: explicarErroEleven(err) };
  }
});

ipcMain.handle("ev:eleven-preview", async (_e, { previewUrl }) => {
  try {
    stopSpeaking();
    const mp3 = await baixarPreview(previewUrl);
    const arquivo = path.join(os.tmpdir(), "eve-preview.mp3");
    fs.writeFileSync(arquivo, mp3);
    sayProc = execFile("/usr/bin/afplay", [arquivo], () => (sayProc = null));
    return { ok: true };
  } catch (err) {
    return { ok: false, erro: explicarErroEleven(err) };
  }
});

ipcMain.handle("ev:set-tts", (_e, { motor, voiceId, rapido, velocidade }) => {
  const cfg = loadConfig();
  cfg.tts = motor; // "macos" ou "elevenlabs"
  if (voiceId) cfg.elevenVoiceId = voiceId;
  // `undefined` aqui é "não mexi nisso", não "desliga". Mandar `!!undefined`
  // desligava o modo rápido sem que ele pedisse — bastava arrastar o controle
  // de velocidade, que é um campo só da velocidade.
  if (rapido !== undefined) cfg.elevenRapido = !!rapido;
  if (velocidade !== undefined) cfg.elevenVelocidade = velocidadeValida(velocidade);
  saveConfig(cfg);
  avisouReserva = false; // configuração nova merece um aviso novo, se falhar
  log("motor de voz:", motor, voiceId || "", rapido ? "(rápido)" : "", "velocidade", cfg.elevenVelocidade);
  send("ev:config", configPublica());
  speak(motor === "elevenlabs" ? "Pronto, essa é a minha voz agora." : "Voltei para a voz do macOS.");
  return true;
});

// --- Lembretes (a interface também os lista) ---
// --- anexos ---
ipcMain.handle("ev:attach-file", (_e, caminho) => anexar(caminho));

/// Imagem colada da área de transferência. Não existe caminho no disco — o que
/// chega é o conteúdo —, então gravamos num temporário e seguimos pelo mesmo
/// caminho de qualquer outro anexo. O arquivo fica na pasta de temporários do
/// sistema, que o macOS limpa sozinho.
ipcMain.handle("ev:attach-data", (_e, dados = {}) => {
  try {
    const { nome, mime, base64 } = dados;
    if (!base64) return { erro: "nada para anexar" };
    const bytes = Buffer.from(base64, "base64");
    if (bytes.length > LIMITE_ANEXO) {
      return { erro: `imagem grande demais (${(bytes.length / 1024 / 1024).toFixed(1)} MB).` };
    }
    const ext = (mime || "image/png").split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "png";
    const seguro = (nome || "colado").replace(/[^\w.-]/g, "_").slice(0, 60);
    const destino = path.join(
      os.tmpdir(),
      `eve-colado-${Date.now()}-${seguro.endsWith(ext) ? seguro : seguro + "." + ext}`
    );
    fs.writeFileSync(destino, bytes);
    log("imagem colada gravada em", destino, bytes.length, "bytes");
    return anexar(destino);
  } catch (err) {
    return { erro: err.message };
  }
});
ipcMain.handle("ev:clear-attachment", () => {
  anexoPendente = null;
  send("ev:attachment", null);
});
ipcMain.handle("ev:choose-file", async () => {
  const r = await dialog.showOpenDialog(win, {
    title: "Mandar um arquivo para a Sexta-Feira",
    properties: ["openFile"],
    buttonLabel: "Anexar",
  });
  if (r.canceled || !r.filePaths.length) return null;
  return anexar(r.filePaths[0]);
});

ipcMain.handle("ev:reminders", () => (lembretes ? lembretes.listar() : []));
ipcMain.handle("ev:rede", () => (mente ? estadoParaTela() : null));

/// A animação de abertura sai uma vez por dia: na primeira vez que a janela
/// aparece (não quando o app abre escondido no login). O dia vira às 5h, como
/// nos sentidos: abrir à 1h da manhã ainda é "ontem".
ipcMain.handle("ev:abertura", () => {
  const cfg = loadConfig();
  const agora = new Date();
  const dia = new Date(agora.getTime() - 5 * 3_600_000).toDateString();
  if (cfg.ultimaAbertura === dia) return { mostrar: false };
  cfg.ultimaAbertura = dia;
  saveConfig(cfg);
  const h = agora.getHours();
  const oi = h >= 5 && h < 12 ? "Bom dia" : h >= 12 && h < 18 ? "Boa tarde" : "Boa noite";
  const e = mente?.estado();
  const nasceram = e?.assembleias?.length || 0;
  const linguagem = pensamento?.estado();
  const rodape = [
    e ? `${e.neuronios} neurônios` : null,
    nasceram ? `${nasceram} ${nasceram === 1 ? "grupo nasceu" : "grupos nasceram"} do que aprendi com você` : null,
    linguagem?.locais ? `${linguagem.locais} respostas sem agente` : null,
  ].filter(Boolean).join(" · ");
  log("abertura do dia: animação");
  return {
    mostrar: true,
    saudacao: `${oi}${cfg.dono ? `, ${cfg.dono}` : ""}`,
    data: agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }),
    rodape,
    neuronios: e?.neuronios || 334,
    nasceram: (e?.assembleias?.length || 0) * 6,
  };
});
ipcMain.handle("ev:cancel-reminder", (_e, id) => {
  const r = lembretes?.cancelar(id);
  return r;
});
