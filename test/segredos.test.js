// segredos.test.js — chave colada no chat não sai do Mac.
//
// 27/11/2026, 22:51: a chave do Notion colada no chat foi numa busca na web,
// em catorze curl, no eve.log e na nota da conversa no cofre. As chaves daqui
// são inventadas, no formato dos serviços.
// Rode com: node test/segredos.test.js

const assert = require("node:assert");
const { temSegredo, redigir, servicoDe, MARCA } = require("../segredos.js");
const registro = require("../registro.js");
const ferramentas = require("../tools.js");

const falsa = "ntn_" + "0".repeat(12) + "AbCdEfGhIjKlMnOpQrStUv" + "12345";

(async () => {
  assert.ok(temSegredo(`${falsa} pode testar`));
  assert.strictEqual(redigir(`${falsa} pode testar`), `${MARCA} pode testar`);
  assert.strictEqual(servicoDe(falsa), "Notion");
  for (const t of [
    "gsk_" + "a1".repeat(15), "nvapi-" + "Zz9".repeat(10), "AIza" + "b".repeat(35),
    "sk-proj-" + "c".repeat(30), "tvly-" + "d".repeat(20),
  ]) assert.ok(temSegredo(`a chave é ${t}`), `devia pegar ${t.slice(0, 8)}…`);

  // O que NÃO é segredo passa: id de página do Notion, hash, texto comum.
  for (const t of [
    "https://app.notion.com/p/Meu-Dashboard-253ea19b9a6480fd8face2fcd90a68a5",
    "commit 6fb6ee0a1b2c3d4e5f60718293a4b5c6d7e8f901",
    "o secret_santa da firma é sexta",
    "minha task-list está aqui",
  ]) assert.ok(!temSegredo(t), `não devia pegar: ${t}`);

  // 29/11/2026, 16:01: ele colou o login do sistema do trabalho no chat
  // ("login: … senha: …") e a senha foi para o log, para a nota da conversa
  // e para o provedor. Senha com rótulo agora sai como as chaves. (Senha
  // inventada aqui; a de verdade nunca entra em teste.)
  const comSenha = "login: fulano.teste senha: Xy9-exemplo.";
  assert.ok(temSegredo(comSenha), "senha com rótulo é segredo");
  assert.strictEqual(redigir(comSenha), "login: fulano.teste senha: [senha escondida]");
  assert.strictEqual(servicoDe(comSenha), "senha");
  for (const t of ["password=abcd1234", "Senha = minhaSenha!", "pwd: 12345678"]) {
    assert.ok(temSegredo(t), `devia pegar: ${t}`);
    assert.ok(!/abcd1234|minhaSenha|12345678/.test(redigir(t)), redigir(t));
  }
  for (const t of ["esqueci a senha do banco", "a senha é obrigatória", "campo senha: (vazio)"]) {
    assert.ok(!temSegredo(t), `não devia pegar: ${t}`);
  }
  assert.ok(!registro.linha([JSON.stringify(comSenha)]).includes("Xy9-exemplo"), "o log não escreve a senha");

  // O log nunca escreve a chave.
  const l = registro.linha(["── #5 escreveu:", JSON.stringify(`${falsa} pode testar`)]);
  assert.ok(!l.includes(falsa) && l.includes(MARCA), l);

  // A busca na web recusa a chave.
  const r = JSON.parse(await ferramentas.runTool("web_search", { query: `Notion API test ${falsa}` }));
  assert.ok(r.error && /chave/.test(r.error), JSON.stringify(r));
  const p = JSON.parse(await ferramentas.runTool("read_webpage", { url: `https://x.com/?k=${falsa}` }));
  assert.ok(p.error && /chave/.test(p.error), JSON.stringify(p));

  console.log("✓ segredos: chave escondida no log e recusada na web; id de página passa");
})().catch((e) => {
  console.error("✗", e);
  process.exit(1);
});
