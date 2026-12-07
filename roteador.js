// roteador.js — a rede dela decide o NÍVEL de cada pedido: leve ou forte.
//
// 07/12/2026, do reel do "Jarvis": "um modelo decide se é uma tarefa mais
// simples ou mais complexa e roteia para um modelo de raciocínio", com o
// nível de inteligência em leve, equilibrado e máximo. Aqui quem decide é uma
// rede DELA (sem internet, sem token, alguns milissegundos), do mesmo tipo da
// de linguagem e da que escolhe ferramentas (os mesmos traços de pensamento.js).
//
// O que muda com a decisão: SÓ o modelo da voz de ação, dentro do mesmo
// provedor. Na nvidia, leve é o `lightning-30b-a3b` de sempre (rápido) e forte
// é o `ultra-550b-a55b`, que é o maior (medido em 27/10: acerta a ferramenta
// tanto quanto o lightning, mas no caminho com ferramenta vai de 0,9 a 6 s).
// A regra das duas vozes não muda: a nvidia continua decidindo e agindo, o
// groq/qwen continua só conversando. Provedor sem modelo forte conhecido
// (`modeloForte` em brains.PROVEDORES) ignora a decisão.
//
// Os níveis (Configurações › Cérebro):
//   leve        → sempre o rápido;
//   equilibrado → a rede decide (o padrão);
//   máximo      → sempre o forte.
//
// No equilibrado, antes da rede, o que não deixa dúvida (em código):
//   • ele pediu para pensar melhor ("pensa melhor", "capricha", "com calma")
//     → forte;
//   • modo tarefa (skill pelo "/", "lê tudo", "de uma vez"), anexo, pedido
//     longo → forte;
//   • continuação curta ("continua", "sim") → herda o nível do pedido anterior.
//
// De onde ela aprende: as sementes daqui (escritas à mão, 07/12/2026) e cada
// pedido de verdade. Pedido que usou 4 ou mais ferramentas ou bateu no limite
// de passos era forte; pedido que usou no máximo uma, e ele não pediu para
// pensar de novo, era leve.

"use strict";

const fs = require("node:fs");
const { tracos, normalizar } = require("./pensamento.js");
const { redigir } = require("./segredos.js");

const VERSAO = 1;
const DIM = 2048;
const OCULTOS = 16;
const LIMIAR_FORTE = 0.6; // na dúvida, leve: o rápido erra pouco e o forte custa segundos
const MAX_EXEMPLOS = 800;
const PALAVRAS_LONGO = 40;
const NIVEIS = ["leve", "equilibrado", "maximo"];
const NIVEL_PADRAO = "equilibrado";
const FERRAMENTAS_FORTE = 4;

// Ele pedindo mais cabeça. Vale em qualquer frase, mesmo curta.
const PENSAR_MELHOR =
  /\b(pensa (melhor|direito|de novo|com calma|bem)|pense (melhor|direito|com calma|bem)|capricha|caprich(e|ar)|com calma|raciocin\w*|analis\w* (a fundo|com cuidado|direito)|mais intelig\w*|modo (forte|m[aá]ximo)|usa o (modelo )?(forte|ultra|maior))\b/i;
// Mesma régua do seletor: "continua", "sim", "pode".
const CONTINUACAO = /^(continua(r)?|segue|prossegue|pode (continuar|seguir|prosseguir)|sim\b|pode\b|ok\b|isso\b|vai\b|faz(e)? isso|tenta (de novo|novamente)|de novo|manda ver|bora|claro)/i;
// Palavras de trabalho pesado. Só ACRESCENTAM força, nunca tiram.
const PISTAS_FORTE =
  /\b(analis\w*|compar\w*|planej\w*|plano de|estrat[eé]gi\w*|arquitetur\w*|refator\w*|depur\w*|debug\w*|investig\w*|diagn[oó]stic\w*|passo a passo|detalhad\w*|aprofund\w*|relat[oó]rio|pr[oó]s e contras|vantagens e desvantagens|otimiz\w*|organiza (todos|todas|tudo)|cada (arquivo|nota|p[aá]gina|tela))\b/i;

// ------------------------------------------------------------------ sementes
// Escritas à mão (07/12/2026), a partir do que eu sei de como um modelo
// pequeno e um grande se saem em cada tipo de pedido. O "leve" é tudo que uma
// ferramenta resolve de uma vez ou é conversa; o "forte" é o que pede várias
// etapas, juntar fontes, escrever algo longo ou raciocinar com números.
const SEMENTES = [
  // leve: uma ferramenta, uma resposta
  ["abre o spotify", "leve"],
  ["fecha o safari", "leve"],
  ["aumenta o volume", "leve"],
  ["abaixa o brilho da tela", "leve"],
  ["que horas são em tóquio", "leve"],
  ["quanto está o dólar hoje", "leve"],
  ["vai chover amanhã", "leve"],
  ["qual a previsão do tempo para hoje", "leve"],
  ["me lembra de ligar pro joão amanhã às 10", "leve"],
  ["marca uma reunião sexta às 14h", "leve"],
  ["o que eu tenho na agenda amanhã", "leve"],
  ["gastei 40 reais no mercado", "leve"],
  ["quanto eu gastei esse mês", "leve"],
  ["paguei a conta de luz", "leve"],
  ["quanto é 15% de 340", "leve"],
  ["manda um oi pra minha mãe no whatsapp", "leve"],
  ["envia um email pro pedro dizendo que chego às 8", "leve"],
  ["anota que a senha do wifi está no caderno", "leve"],
  ["o que você sabe sobre mim", "leve"],
  ["salva essa conversa", "leve"],
  ["roda a skill de backup", "leve"],
  ["cria uma pasta chamada projetos na mesa", "leve"],
  ["apaga o arquivo teste.txt dos downloads", "leve"],
  ["toca uma música", "leve"],
  ["quem ganhou o jogo ontem", "leve"],
  ["notícias de hoje", "leve"],
  ["qual a capital da austrália", "leve"],
  ["o que é fotossíntese", "leve"],
  ["me conta uma piada", "leve"],
  ["traduz bom dia para inglês", "leve"],
  ["como se escreve exceção", "leve"],
  ["quanto tem de disco livre", "leve"],
  ["lê esse link para mim", "leve"],
  ["procura o pdf do contrato nos downloads", "leve"],
  ["me dá uma ideia de almoço", "leve"],
  ["tudo bem com você", "leve"],
  ["valeu, ficou ótimo", "leve"],
  ["cancela o lembrete do pão", "leve"],
  ["copia esse texto", "leve"],
  ["qual o meu saldo", "leve"],
  // forte: várias etapas, várias fontes, texto longo, raciocínio
  ["analisa os arquivos da pasta de downloads e me diz o que dá para apagar", "forte"],
  ["lê todas as notas do notion sobre o projeto e me faz um resumo", "forte"],
  ["compara os três notebooks que eu te mandei e me diz qual vale mais a pena", "forte"],
  ["faz um plano de estudos para eu passar no concurso em seis meses", "forte"],
  ["monta um relatório dos meus gastos do mês com o que posso cortar", "forte"],
  ["pesquisa sobre a empresa, compara com as concorrentes e anota no cérebro", "forte"],
  ["por que meu código está dando erro de undefined nessa função", "forte"],
  ["revisa esse texto e reescreve mais formal mantendo as ideias", "forte"],
  ["escreve um email explicando o atraso do projeto para o cliente com calma", "forte"],
  ["organiza todos os arquivos da mesa em pastas por assunto", "forte"],
  ["navega pelo sistema do trabalho e aprende todas as telas", "forte"],
  ["descobre por que o mac está lento e o que eu posso fazer", "forte"],
  ["calcula quanto eu preciso guardar por mês para juntar 20 mil até dezembro com rendimento de 1% ao mês", "forte"],
  ["me explica detalhadamente como funciona uma rede neural e como treinar uma", "forte"],
  ["quais são os prós e contras de mudar de emprego agora", "forte"],
  ["resume esse pdf de 40 páginas e tira os pontos principais", "forte"],
  ["lê o contrato e me diz se tem alguma cláusula perigosa", "forte"],
  ["cria uma skill que todo dia lê minha agenda, o clima e meus lembretes e me dá um resumo", "forte"],
  ["planeja minha viagem de cinco dias para o rio com orçamento de 3 mil", "forte"],
  ["compara o preço do iphone em três lojas e me diz onde comprar", "forte"],
  ["investiga no log por que você não respondeu ontem à noite", "forte"],
  ["me ajuda a montar a estratégia de lançamento do app", "forte"],
  ["refatora esse script para ficar mais rápido", "forte"],
  ["faz um passo a passo para eu configurar o servidor", "forte"],
  ["lê minhas conversas da semana e me diz o que ficou pendente", "forte"],
  ["escreve um artigo sobre inteligência artificial para o meu blog", "forte"],
  ["analisa minhas finanças e me diz se dá para comprar um carro", "forte"],
  ["vê os aplicativos instalados e os que eu não uso há meses", "forte"],
  ["resolve esse problema de matemática e explica cada etapa", "forte"],
  ["faz uma pesquisa completa sobre placas de vídeo e me recomenda uma", "forte"],
];

function palavrasDe(texto) {
  return normalizar(texto).split(/\s+/).filter(Boolean);
}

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

/// Uma camada oculta (tanh) e uma sigmoide: a chance de o pedido ser forte.
class RedeDeRota {
  constructor({ semente = 11 } = {}) {
    const rng = semeado(semente);
    const al = (e) => (rng() * 2 - 1) * e;
    this.rng = rng;
    this.W1 = Array.from({ length: OCULTOS }, () => Float32Array.from({ length: DIM }, () => al(0.1)));
    this.b1 = new Float64Array(OCULTOS);
    this.W2 = Float64Array.from({ length: OCULTOS }, () => al(0.1));
    this.b2 = -0.5; // começa achando que é leve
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
    let z = this.b2;
    for (let j = 0; j < OCULTOS; j++) z += this.W2[j] * h[j];
    return { h, p: 1 / (1 + Math.exp(-z)), escala };
  }

  prever(texto) {
    return this._frente(tracos(texto)).p;
  }

  _passo(idx, alvo, taxa) {
    const { h, p, escala } = this._frente(idx);
    const dz = p - alvo;
    for (let j = 0; j < OCULTOS; j++) {
      const g = this.W2[j] * dz * (1 - h[j] * h[j]);
      this.W2[j] -= taxa * dz * h[j];
      if (g === 0) continue;
      const w = this.W1[j];
      for (const d of idx) w[d] -= taxa * g * escala;
      this.b1[j] -= taxa * g;
    }
    this.b2 -= taxa * dz;
  }

  treinar(exemplos, { epocas = 60, taxa = 0.15 } = {}) {
    const dados = exemplos.map(([t, nivel]) => [tracos(t), nivel === "forte" ? 1 : 0]);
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

const nivelValido = (n) => (NIVEIS.includes(n) ? n : NIVEL_PADRAO);

class Roteador {
  constructor(salvo = {}, { log = () => {} } = {}) {
    this.log = log;
    this.exemplos = Array.isArray(salvo.exemplos) && salvo.versao === VERSAO
      ? salvo.exemplos.filter((e) => Array.isArray(e) && typeof e[0] === "string" && (e[1] === "leve" || e[1] === "forte")).slice(-MAX_EXEMPLOS)
      : [];
    this.estatistica = { leve: 0, forte: 0, ...(salvo.estatistica || {}) };
    this.treinar();
  }

  treinar() {
    this.rede = new RedeDeRota();
    // As sementes entram uma vez; cada pedido real dele, duas.
    this.rede.treinar([...SEMENTES, ...this.exemplos, ...this.exemplos]);
  }

  /// Decide o nível do pedido. Devolve { forca: "leve"|"forte", motivo, p }.
  decidir(texto, { nivel = NIVEL_PADRAO, anterior = null, tarefaLonga = false, anexo = false, esperandoResposta = false } = {}) {
    const resultado = (forca, motivo, p = null) => {
      this.estatistica[forca]++;
      return { forca, motivo, p };
    };
    nivel = nivelValido(nivel);
    if (nivel === "leve") return resultado("leve", "nível leve");
    if (nivel === "maximo") return resultado("forte", "nível máximo");

    if (PENSAR_MELHOR.test(texto)) return resultado("forte", "ele pediu para pensar melhor");
    const palavras = palavrasDe(texto);
    const continua = esperandoResposta || (CONTINUACAO.test(normalizar(texto)) && palavras.length <= 6);
    if (continua && anterior) return resultado(anterior, "continuação do pedido anterior");
    if (tarefaLonga) return resultado("forte", "modo tarefa");
    if (anexo) return resultado("forte", "tem anexo");
    if (palavras.length > PALAVRAS_LONGO) return resultado("forte", "pedido longo");

    const p = this.rede.prever(texto);
    if (p >= LIMIAR_FORTE) return resultado("forte", `rede ${Math.round(p * 100)}%`, p);
    if (PISTAS_FORTE.test(texto)) return resultado("forte", "pela palavra", p);
    return resultado("leve", `rede ${Math.round(p * 100)}%`, p);
  }

  /// Depois do pedido: o que aconteceu de fato vira exemplo.
  /// Devolve o rótulo aprendido, ou null se o pedido não ensina nada.
  aprender(texto, { ferramentas = [], limite = false, cancelado = false } = {}) {
    if (cancelado) return null;
    const palavras = palavrasDe(texto);
    if (!palavras.length) return null;
    if (CONTINUACAO.test(normalizar(texto)) && palavras.length <= 6) return null; // "continua" não diz o assunto
    if (PENSAR_MELHOR.test(texto)) return null; // o nível veio do pedido dele, não do assunto
    const reais = (ferramentas || []).filter((n) => n !== "mais_ferramentas");
    let rotulo = null;
    if (limite || reais.length >= FERRAMENTAS_FORTE) rotulo = "forte";
    else if (reais.length <= 1 && palavras.length <= 20) rotulo = "leve";
    if (!rotulo) return null;
    const novo = [redigir(String(texto)).slice(0, 300), rotulo];
    this.exemplos.push(novo);
    if (this.exemplos.length > MAX_EXEMPLOS) this.exemplos.shift();
    // Treino rápido: o novo, uma amostra dos antigos e um punhado de sementes.
    const amostra = [];
    for (let i = 0; i < 30 && this.exemplos.length > 1; i++) {
      amostra.push(this.exemplos[Math.floor(this.rede.rng() * (this.exemplos.length - 1))]);
    }
    this.rede.treinar([novo, novo, ...amostra, ...SEMENTES.filter((_, i) => i % 6 === 0)], { epocas: 8 });
    return rotulo;
  }

  salvar() {
    return { versao: VERSAO, exemplos: this.exemplos, estatistica: this.estatistica };
  }
}

function carregar(caminho, opcoes) {
  let salvo = {};
  try {
    salvo = JSON.parse(fs.readFileSync(caminho, "utf8"));
  } catch {}
  return new Roteador(salvo, opcoes);
}

module.exports = {
  Roteador, RedeDeRota, carregar, nivelValido,
  SEMENTES, NIVEIS, NIVEL_PADRAO, LIMIAR_FORTE, PENSAR_MELHOR, PISTAS_FORTE, FERRAMENTAS_FORTE,
};
