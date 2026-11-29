// segredos.js — chave colada no chat não sai do Mac.
//
// 27/11/2026, 22:51: ele colou a chave do Notion no chat ("ntn_… pode
// testar"). Ela foi parar em quatro lugares onde não devia: numa busca na web
// (a chave dentro da query, mandada ao Google e ao Tavily), em catorze `curl`
// pelo terminal, no eve.log e na nota da conversa no cofre do Obsidian. A
// chave certa mora em Ajustes › Conexões, que grava em Application Support.
//
// Só padrões de chave com prefixo conhecido: id de página do Notion (32
// hexadecimais) e hash de commit NÃO são segredo, e esconder isso quebraria
// trabalho legítimo.

"use strict";

const PADROES = [
  /\bntn_[A-Za-z0-9]{20,}/g, // Notion (integração interna, novo)
  /\bsecret_[A-Za-z0-9]{20,}/g, // Notion (antigo)
  /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/g, // Anthropic, OpenAI
  /\bsk_[A-Za-z0-9]{30,}/g, // ElevenLabs
  /\bgsk_[A-Za-z0-9]{20,}/g, // Groq
  /\bnvapi-[A-Za-z0-9_-]{20,}/g, // NVIDIA
  /\bAIza[0-9A-Za-z_-]{30,}/g, // Google
  /\btvly-[A-Za-z0-9_-]{16,}/g, // Tavily
  /\bgh[pousr]_[A-Za-z0-9]{30,}/g, // GitHub
  /\bgithub_pat_[A-Za-z0-9_]{30,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g, // Slack
  /\bsk-or-v1-[a-f0-9]{30,}/g, // OpenRouter
];

const MARCA = "[chave escondida]";

// 29/11/2026, 16:01: "login: … senha: …" colado no chat foi para o log, para
// a nota da conversa e para o provedor. Senha não tem prefixo, então o que
// marca é o RÓTULO seguido de ":" ou "=" (só "a senha é obrigatória" é
// conversa, não senha). Sai só o valor; o rótulo fica, para a frase ainda
// fazer sentido para ela.
//
// 29/11/2026, mais tarde: "existe alguma forma dela não enviar senhas para o
// nvidia? adicione travas". Três formas, cada uma com a sua régua:
//   SENHA      rótulo + ":" ou "=" (também em .env e JSON: DB_PASSWORD=…,
//              "password": "…"). Qualquer valor de 4+ caracteres.
//   SENHA_DITA "a senha é X", "senha X", "password X": sem separador, o valor
//              precisa PARECER senha (letra e número ou símbolo, 6+), senão
//              "a senha é obrigatória" sumiria da conversa.
//   CHAVE_ROTULADA token/secret/api_key… + ":" ou "=" e valor de 12+
//              ("o token: 2796" é conversa; um token de verdade é longo).
// O `(?<!\[)` e o `(?!\[)` impedem de esconder a própria marca de novo.
const ANTES = "(?<![A-Za-z\\[])";
const VALOR = "(?![(\\[])[^\\s\"'`,;]";
// "senha do wifi: X", "senha do banco = X": até 4 palavras entre o rótulo e o separador.
const SENHA = new RegExp(
  `${ANTES}(senha|password|passwd|pwd)((?:\\s+[^\\s:=]{1,20}){0,4}["'\`]?\\s*[:=]\\s*["'\`]?)${VALOR}{4,}`,
  "gi"
);
const SENHA_DITA = new RegExp(
  `${ANTES}(senha|password)(\\s+(?:(?:é|eh|e|era|nova|atual)\\s+)?)(?=\\S*[A-Za-z])(?=\\S*[\\d!@#$%&*?+=._-])${VALOR}{6,}`,
  "gi"
);
const CHAVE_ROTULADA = new RegExp(
  `${ANTES}(token|secret|api[_-]?key|apikey|access[_-]?key|auth)(["'\`]?\\s*[:=]\\s*["'\`]?)${VALOR}{12,}`,
  "gi"
);
const MARCA_SENHA = "[senha escondida]";

function temSegredo(texto) {
  const t = String(texto ?? "");
  return [...PADROES, SENHA, SENHA_DITA, CHAVE_ROTULADA].some((r) => {
    r.lastIndex = 0;
    return r.test(t);
  });
}

/// O texto com cada chave trocada pela marca.
function redigir(texto) {
  let t = String(texto ?? "");
  for (const r of PADROES) t = t.replace(r, MARCA);
  t = t.replace(SENHA, (_, rotulo, sep) => `${rotulo}${sep}${MARCA_SENHA}`);
  t = t.replace(SENHA_DITA, (_, rotulo, sep) => `${rotulo}${sep}${MARCA_SENHA}`);
  return t.replace(CHAVE_ROTULADA, (_, rotulo, sep) => `${rotulo}${sep}${MARCA}`);
}

/// O mesmo, em cada texto de um objeto (resultado de ferramenta), sem mexer
/// na estrutura: esconder no JSON já montado podia comer uma aspa e quebrá-lo.
function redigirProfundo(v) {
  if (typeof v === "string") return redigir(v);
  if (Array.isArray(v)) return v.map(redigirProfundo);
  if (v && typeof v === "object") {
    const saida = {};
    for (const [k, x] of Object.entries(v)) saida[k] = redigirProfundo(x);
    return saida;
  }
  return v;
}

/// Qual serviço a chave parece ser, para dizer a ele onde colar.
function servicoDe(texto) {
  const t = String(texto ?? "");
  SENHA.lastIndex = 0;
  SENHA_DITA.lastIndex = 0;
  if (SENHA.test(t) || SENHA_DITA.test(t)) return "senha";
  if (/\b(?:ntn_|secret_)[A-Za-z0-9]{20,}/.test(t)) return "Notion";
  if (/\bgsk_/.test(t)) return "Groq";
  if (/\bnvapi-/.test(t)) return "NVIDIA";
  if (/\bAIza/.test(t)) return "Google";
  if (/\btvly-/.test(t)) return "Tavily";
  if (/\bsk_[A-Za-z0-9]{30,}/.test(t)) return "ElevenLabs";
  return null;
}

/// O texto leva uma marca de segredo escondido? Gravar isso num arquivo
/// trocaria a senha de verdade pela marca (ver write_file e edit_file).
const temMarca = (texto) => String(texto ?? "").includes(MARCA) || String(texto ?? "").includes(MARCA_SENHA);

module.exports = { temSegredo, redigir, redigirProfundo, servicoDe, temMarca, MARCA, MARCA_SENHA };
