// achaNota.js — a rede que lê o cérebro e aprende qual nota responde a cada pergunta.
//
// 30/11/2026: "como podemos fazer a rede neural funcionar da melhor forma?
// existe alguma forma dela ler o cérebro e aprender com ele?". A rede não
// entende texto como a nvidia; o que ela aprende bem é ACHAR: dado o que ele
// perguntou, qual nota do cofre abrir. Era o ponto fraco da memória: a busca
// antiga (memoria.relevantes) comparava as 4 primeiras letras de cada
// palavra, e "quem é o Marcelo" abria a linha do tempo, porque "marc" também
// é o começo de "março".
//
// Duas partes, somadas:
//   1. BM25 com raiz de 5 letras ("marce" ≠ "marco"): o que a pergunta tem
//      de palavra igual à nota, pesando mais as palavras raras.
//   2. Uma rede (uma camada oculta, softmax sobre as notas) treinada com o
//      PRÓPRIO cofre: para cada nota, o `quando`, o título e cada frase do
//      corpo viram exemplos de "pergunta → esta nota". Ela aprende associações
//      que a palavra igual não pega ("niver" e "aniversário" andando juntos
//      nas mesmas notas, nomes que aparecem com um assunto).
// Medido contra perguntas dele (scripts/medir-busca.js); o peso de cada
// parte é o que mediu melhor.
//
// Treina na abertura, em pedaços (sem travar a janela), e de novo quando o
// cofre muda. Até ficar pronta, a busca antiga continua valendo.

"use strict";

const { normalizar } = require("./pensamento.js");

const DIM = 4096;
const OCULTOS = 48;
const POR_NOTA = 80; // frases do corpo por nota de fatos, no máximo
const POR_NOTA_CRUA = 25; // e por página crua do Notion: o diário não domina
const EPOCAS = 10;
const PESO_REDE = 0.35; // medido em 30/11/2026 (scripts/medir-busca.js)
// A página crua do Notion (um dia do diário) cita "Marcelo" ou "igreja" vinte
// vezes e passava na frente da nota de fatos que já resume o assunto. Ela
// ainda vence quando a pergunta é dela de verdade, mas começa atrás.
const PESO_CRUA = 0.35;

// Palavras que aparecem em qualquer pergunta e não dizem o assunto.
const VAZIAS = new Set(
  ("que qual quais quem quando onde como porque por pra para pro com sem uma umas uns dos das nos nas num numa " +
    "isso isto esse essa este esta aqui ali eu voce vc oq meu minha meus minhas seu sua dele dela ele ela tem ter " +
    "foi ser sao era sobre mais muito tudo nada sabe fala falar me te lembra lembrar ta esta estou agora hoje " +
    "ainda tambem entao mas nem pelo pela pelos pelas ate depois antes vai vou fazer fiz fez kkkk kkk hahaha " +
    "de do da em no na um os as ou se eu me te ta vc oq pq so la ai ja to tu ne mim").split(" ")
);

// Palavras de conversa que não dizem o assunto: contam para ordenar, mas não
// bastam para abrir uma nota ("bom dia", "que horas são?", "me conta uma
// piada", "como está o tempo?" abriam a agenda, a rotina, os gastos e a
// linha do tempo; 30/11/2026).
const DE_CONVERSA = new Set(
  ("dia dias bom boa bons noite tarde manha pode podes ser beleza hora horas tempo conta conte contar piada " +
    "tudo bem certo legal show joia blz obrigado obrigada valeu ola tchau ok okay sim nao claro favor sao").split(" ")
);

function palavrasDe(texto) {
  // 2 letras contam ("fé"): as vazias curtas estão na lista acima.
  return normalizar(texto).split(" ").filter((p) => p.length >= 2 && !VAZIAS.has(p));
}
const raiz = (p) => p.slice(0, 5);

function hash(t) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return (h >>> 0) % DIM;
}

/// Traços da rede: palavra, raiz e par de raízes.
function tracos(texto) {
  const ps = palavrasDe(texto);
  const idx = new Set();
  for (let i = 0; i < ps.length; i++) {
    idx.add(hash("w:" + ps[i]));
    idx.add(hash("r:" + raiz(ps[i])));
    if (i + 1 < ps.length) idx.add(hash("b:" + raiz(ps[i]) + " " + raiz(ps[i + 1])));
  }
  return [...idx];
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

// ---------------------------------------------------------------- BM25
class Bm25 {
  /// docs: [{ nome, campos: [[texto, peso]] }]
  constructor(docs) {
    this.nomes = docs.map((d) => d.nome);
    this.tf = docs.map((d) => {
      const m = new Map();
      for (const [texto, peso] of d.campos) for (const p of palavrasDe(texto)) m.set(raiz(p), (m.get(raiz(p)) || 0) + peso);
      return m;
    });
    this.tam = this.tf.map((m) => [...m.values()].reduce((a, b) => a + b, 0));
    this.medio = this.tam.reduce((a, b) => a + b, 0) / (this.tam.length || 1);
    const df = new Map();
    for (const m of this.tf) for (const r of m.keys()) df.set(r, (df.get(r) || 0) + 1);
    const n = docs.length;
    this.idf = new Map([...df].map(([r, d]) => [r, Math.log(1 + (n - d + 0.5) / (d + 0.5))]));
  }

  pontos(pergunta) {
    const rs = [...new Set(palavrasDe(pergunta).map(raiz))];
    return this.tf.map((m, i) => {
      let s = 0;
      for (const r of rs) {
        const f = m.get(r);
        if (!f) continue;
        s += this.idf.get(r) * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (this.tam[i] / this.medio))));
      }
      return s;
    });
  }
}

// ---------------------------------------------------------------- a rede
class RedeDeNotas {
  constructor(nomes, { semente = 13 } = {}) {
    this.nomes = nomes;
    this.rng = semeado(semente);
    const al = (e) => (this.rng() * 2 - 1) * e;
    this.W1 = Array.from({ length: OCULTOS }, () => Float32Array.from({ length: DIM }, () => al(0.1)));
    this.b1 = new Float64Array(OCULTOS);
    this.W2 = nomes.map(() => Float64Array.from({ length: OCULTOS }, () => al(0.1)));
    this.b2 = new Float64Array(nomes.length);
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
    const z = this.W2.map((w, k) => {
      let s = this.b2[k];
      for (let j = 0; j < OCULTOS; j++) s += w[j] * h[j];
      return s;
    });
    const max = Math.max(...z);
    const e = z.map((v) => Math.exp(v - max));
    const soma = e.reduce((a, b) => a + b, 0);
    return { h, p: e.map((v) => v / soma), escala };
  }

  prever(texto) {
    const idx = tracos(texto);
    if (!idx.length) return this.nomes.map(() => 0);
    return this._frente(idx).p;
  }

  passo(idx, alvo, taxa) {
    const { h, p, escala } = this._frente(idx);
    const dh = new Float64Array(OCULTOS);
    for (let k = 0; k < this.W2.length; k++) {
      const dz = p[k] - (k === alvo ? 1 : 0);
      if (Math.abs(dz) < 1e-4) continue;
      const w = this.W2[k];
      for (let j = 0; j < OCULTOS; j++) {
        dh[j] += w[j] * dz;
        w[j] -= taxa * dz * h[j];
      }
      this.b2[k] -= taxa * dz;
    }
    for (let j = 0; j < OCULTOS; j++) {
      const g = dh[j] * (1 - h[j] * h[j]);
      if (g === 0) continue;
      const w = this.W1[j];
      for (const d of idx) w[d] -= taxa * g * escala;
      this.b1[j] -= taxa * g;
    }
  }
}

/// Os exemplos de uma nota: o `quando` e o título (repetidos, valem mais) e
/// cada frase do corpo, em pedaços de até 20 palavras.
function exemplosDaNota({ nome, quando = "", titulo = "", corpo = "" }, rng = Math.random) {
  const doNome = nome.split("/").pop().replace(/-[0-9a-f]{8}$/, "").replace(/-/g, " ");
  const crua = nome.startsWith("notion/paginas/");
  // Com cara de pergunta: cada item do `quando` ("hobbies, gostos, carros,
  // relógios" vira quatro), cada título de seção e cada nome em negrito com
  // o resto da linha ("**Marcelo** — o melhor amigo").
  const itens = String(quando).split(/,|\bou\b|\(|\)|\be\b/).map((t) => t.trim());
  const secoes = [...String(corpo).matchAll(/^#{2,4}\s+(.+)$/gm)].map((m) => `${m[1]} ${titulo}`);
  const negritos = [...String(corpo).matchAll(/\*\*([^*]{2,40})\*\*([^\n]{0,80})/g)].map((m) => `${m[1]} ${m[2]}`);
  const fortes = [quando, titulo, doNome, ...itens, ...secoes, ...negritos].filter((t) => palavrasDe(t).length);
  const frases = [];
  for (const linha of String(corpo).split(/\n+/)) {
    for (const frase of linha.split(/(?<=[.!?;])\s+/)) {
      const ps = frase.replace(/\[\[[^\]]*\]\]/g, " ").split(/\s+/).filter(Boolean);
      for (let i = 0; i < ps.length; i += 20) {
        const pedaco = ps.slice(i, i + 20).join(" ");
        if (palavrasDe(pedaco).length >= 2) frases.push(pedaco);
      }
    }
  }
  // Amostra das frases (a ordem do sorteio é fixa: rng semeado).
  for (let i = frases.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [frases[i], frases[j]] = [frases[j], frases[i]];
  }
  // A nota de fatos (já resumida) ensina mais que a página crua do diário.
  const teto = crua ? POR_NOTA_CRUA : POR_NOTA;
  const vagas = Math.max(0, teto - fortes.length * 2);
  return [...fortes, ...fortes, ...frases.slice(0, vagas)];
}

// ---------------------------------------------------------------- a busca
class AchaNota {
  /// notas: [{ nome, quando, titulo, corpo }]
  constructor(notas, { pesoRede = PESO_REDE, pesoCrua = PESO_CRUA, semente = 13 } = {}) {
    this.notas = notas;
    this.pesoCrua = pesoCrua;
    this.nomes = notas.map((n) => n.nome);
    this.pesoRede = pesoRede;
    this.bm25 = new Bm25(
      notas.map((n) => ({
        nome: n.nome,
        campos: [[n.quando, 3], [n.titulo, 3], [n.nome.split("/").pop().replace(/-/g, " "), 2], [n.corpo, 1]],
      }))
    );
    // O que cada nota diz de si (quando, título, nome): a trava da memória
    // só abre nota que divide uma raiz destas com a pergunta.
    this.fortes = notas.map((n) => new Set(palavrasDe(`${n.quando} ${n.titulo} ${n.nome.split("/").pop().replace(/-/g, " ")}`).map(raiz)));
    this.rede = new RedeDeNotas(this.nomes, { semente });
    const rng = semeado(semente + 1);
    this.dados = [];
    notas.forEach((n, k) => {
      for (const t of exemplosDaNota(n, rng)) {
        const idx = tracos(t);
        if (idx.length) this.dados.push([idx, k]);
      }
    });
    this.rng = rng;
    this.pronta = false;
  }

  /// Treina em pedaços de `lote` exemplos, cedendo a vez entre eles
  /// (`ceder` é setImmediate no app; nos testes, nada).
  async treinar({ epocas = EPOCAS, lote = 400, ceder = null } = {}) {
    const ordem = this.dados.map((_, i) => i);
    for (let ep = 0; ep < epocas; ep++) {
      for (let i = ordem.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
      }
      const taxa = 0.15 * (1 - ep / (epocas + 1));
      for (let c = 0; c < ordem.length; c++) {
        const [idx, k] = this.dados[ordem[c]];
        this.rede.passo(idx, k, taxa);
        if (ceder && c % lote === lote - 1) await ceder();
      }
    }
    this.pronta = true;
    return this;
  }

  /// As notas para a pergunta, da mais provável para a menos: [{ nome, pontos, bm25, rede }].
  /// `pontos` vai de 0 a 1 (as duas partes normalizadas e somadas).
  achar(pergunta, { maximo = 3, pesoRede = this.pesoRede, pesoCrua = this.pesoCrua } = {}) {
    const prior = this.notas.map((n) => (n.nome.startsWith("notion/paginas/") ? pesoCrua : 1));
    const lex = this.bm25.pontos(pergunta);
    const maxLex = Math.max(...lex, 0);
    if (!maxLex && !palavrasDe(pergunta).length) return [];
    const p = this.pronta && pesoRede > 0 ? this.rede.prever(pergunta) : this.nomes.map(() => 0);
    const maxP = Math.max(...p, 1e-9);
    const usaRede = this.pronta && pesoRede > 0;
    // A pergunta tem alguma palavra de assunto (não só "que horas são?").
    const assunto = palavrasDe(pergunta).some((w) => !DE_CONVERSA.has(w));
    return this.nomes
      .map((nome, i) => {
        const l = maxLex ? lex[i] / maxLex : 0;
        const r = usaRede ? p[i] / maxP : 0;
        return { nome, bm25: lex[i], rede: p[i], assunto, forte: palavrasDe(pergunta).some((w) => !DE_CONVERSA.has(w) && this.fortes[i].has(raiz(w))), pontos: prior[i] * (usaRede ? (1 - pesoRede) * l + pesoRede * r : l) };
      })
      .sort((a, b) => b.pontos - a.pontos)
      .slice(0, maximo);
  }
}

module.exports = { AchaNota, Bm25, RedeDeNotas, exemplosDaNota, palavrasDe, tracos, PESO_REDE, PESO_CRUA, EPOCAS };
