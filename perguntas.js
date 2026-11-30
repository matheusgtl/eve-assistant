// perguntas.js — o que ela quer saber de você, e como ler a sua resposta.
//
// 30/11/2026, pedido dele: "quero que ela não tenha medo de me fazer
// perguntas". A rede ganhou a iniciativa PERGUNTAR (iniciativa.js) e um
// sentido, DUVIDA: aceso quando há algo nesta lista que ela ainda não sabe.
//
// Dois tipos de pergunta:
//   • de AJUSTE — a resposta liga um sentido dela (cidade → chuva, quanto
//     gastar por mês → orçamento, horário de trabalho → expediente). Quem lê a
//     resposta é o CÓDIGO (`lerResposta`), e o valor vai para a configuração.
//     Resposta que o código não entende vai para os agentes, com a pergunta.
//   • de CONHECER — sobre ele (o que gosta, o que quer fazer no mês). A
//     resposta vai para os agentes, com a nota de anotar na memória.
//
// Cada pergunta é feita uma vez; sem resposta, volta depois de alguns dias.
// "Prefiro não dizer" ou "agora não" (que também ensina a rede) não insistem.

"use strict";

const { valorDe } = require("./gastos.js");

const DIA = 24 * 3_600_000;
const DE_NOVO_EM = 3 * DIA; // sem resposta: pergunta de novo depois disto

const PERGUNTAS = [
  {
    id: "cidade",
    tipo: "ajuste",
    falta: (cfg) => !cfg.cidade,
    texto: "Em que cidade você está? Com isso eu consigo te avisar quando for chover.",
  },
  {
    id: "orcamento",
    tipo: "ajuste",
    falta: (cfg) => !(Number(cfg.orcamentoMensal) > 0),
    texto: "Quanto você quer gastar por mês, mais ou menos? Aí eu te aviso quando os gastos chegarem perto disso.",
  },
  {
    id: "expediente",
    tipo: "ajuste",
    falta: (cfg) => !cfg.expediente,
    texto: "Qual é o seu horário de trabalho ou de estudo, tipo \"das 8 às 17\"? Nesse horário eu fico mais quieta.",
  },
  {
    id: "hobby",
    tipo: "conhecer",
    texto: "Posso te perguntar uma coisa? O que você mais gosta de fazer quando não está no computador?",
  },
  {
    id: "objetivo",
    tipo: "conhecer",
    texto: "Tem alguma coisa que você quer conseguir este mês em que eu possa te ajudar a lembrar ou organizar?",
  },
  {
    id: "musica",
    tipo: "conhecer",
    texto: "Fiquei curiosa: que tipo de música você mais ouve?",
  },
  {
    id: "rotina",
    tipo: "conhecer",
    texto: "Como costuma ser o seu dia? Saber a sua rotina me ajuda a não te interromper na hora errada.",
  },
];
const POR_ID = Object.fromEntries(PERGUNTAS.map((p) => [p.id, p]));

/// A próxima pergunta que ela pode fazer, ou null.
/// perguntadas: {id: {em, respondida, pulada}} (guardado em iniciativa.js).
function proximaPergunta(cfg = {}, perguntadas = {}, agora = Date.now()) {
  for (const p of PERGUNTAS) {
    if (p.falta && !p.falta(cfg)) continue;
    const r = perguntadas[p.id];
    if (r && (r.respondida || r.pulada)) continue;
    if (r && agora - (Number(r.em) || 0) < DE_NOVO_EM) continue;
    return { id: p.id, tipo: p.tipo, texto: p.texto };
  }
  return null;
}

const NAO_QUER = /\b(prefiro n[aã]o|n[aã]o quero (dizer|falar|responder)|n[aã]o vou (dizer|falar)|deixa (pra l[aá]|quieto)|n[aã]o pergunta (mais )?isso|pula essa)\b/i;

/// Lê a resposta a uma pergunta de AJUSTE. Devolve:
///   {pular: true}                       ele não quer responder
///   {ajuste: {chave: valor}, frase}     o código entendeu
///   null                                não entendeu: vai para os agentes
function lerResposta(id, texto) {
  const t = String(texto || "").trim();
  if (!t) return null;
  if (NAO_QUER.test(t)) return { pular: true };
  if (id === "orcamento") {
    const m = t.match(/(?:r\$\s*)?(\d[\d.,]*)\s*(mil|k)?/i);
    if (!m) return null;
    let v = valorDe(m[1]);
    if (!Number.isFinite(v)) return null;
    if (m[2]) v *= 1000;
    if (!(v >= 50 && v <= 1_000_000)) return null;
    return { ajuste: { orcamentoMensal: Math.round(v * 100) / 100 }, frase: `Anotado: ${reais(v)} por mês. Quando os gastos chegarem perto disso, eu te aviso.` };
  }
  if (id === "expediente") {
    const m = t.match(/(\d{1,2})(?:[:h](\d{2}))?\s*h?\s*(?:as|às|a|até|ate|-|–)\s*(\d{1,2})(?:[:h](\d{2}))?/i);
    if (!m) return null;
    const de = Number(m[1]) + Number(m[2] || 0) / 60;
    let ate = Number(m[3]) + Number(m[4] || 0) / 60;
    if (ate <= de && ate < 12) ate += 12; // "das 8 às 5" é até as 17h
    if (!(de >= 0 && de < 24 && ate > de && ate <= 24)) return null;
    return {
      ajuste: { expediente: { de, ate } },
      frase: `Anotado: das ${horaCurta(de)} às ${horaCurta(ate)}, de segunda a sexta. Nesse horário eu fico mais quieta.`,
    };
  }
  if (id === "cidade") {
    // O nome sai do jeito que ele escreveu; quem confirma que existe é a
    // previsão do tempo (clima.js), no main, antes de gravar.
    // 30/11/2026, 20:48: "eu sou de londrina - paraná" virou a cidade inteira.
    // Agora "sou de", "aqui é" e afins saem, e o estado depois de "-", "," ou
    // "/" vira dica para escolher entre cidades de mesmo nome.
    const limpo = t
      .replace(/^(?:eu\s+)?(?:sou|estou|to|tô|moro|fico|vivo|t[oô]\s+morando|estou\s+morando)\s+(?:de|em|no|na|do|da)\s+/i, "")
      .replace(/^(?:aqui\s+(?:é|e)|é|e|em|no|na|de)\s+/i, "")
      .replace(/[.!?]+$/, "")
      .trim();
    // Resposta comprida não é nome de cidade (com estado, cabe em 8 palavras).
    if (limpo.split(/\s+/).length > 8) return null;
    const [nome, ...resto] = limpo.split(/\s*(?:[-–,\/]|\()\s*/);
    const estado = resto.join(" ").replace(/\)$/, "").trim();
    if (!nome || nome.length > 60 || nome.split(/\s+/).length > 6) return null;
    return { cidade: nome.trim(), ...(estado ? { estado } : {}) };
  }
  return null;
}

function horaCurta(h) {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return mm ? `${hh}h${String(mm).padStart(2, "0")}` : `${hh}h`;
}

function reais(v) {
  return Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/// A nota que vai para os agentes quando a resposta é deles.
function notaParaAgente(id, texto) {
  const p = POR_ID[id];
  if (!p) return texto;
  const anotar = p.tipo === "conhecer"
    ? "Anote na memória o que ele contou sobre si (sem inventar nada além disso) e converse sobre isso, com uma pergunta de volta se fizer sentido."
    : "Você não conseguiu ler a resposta em código: entenda o que ele quis dizer e, se faltar algo, pergunte só isso.";
  return `(Nota interna: ele está respondendo à pergunta que você fez por conta própria: "${p.texto}". ${anotar})\n\n${texto}`;
}

module.exports = { PERGUNTAS, proximaPergunta, lerResposta, notaParaAgente, horaCurta, reais, DE_NOVO_EM };
