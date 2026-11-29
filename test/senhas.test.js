// senhas.test.js — senha não sai do Mac para o provedor (nvidia, groq…).
//
// 29/11/2026: "existe alguma forma dela não enviar senhas para o nvidia?
// adicione travas". Às 16:01 ele colou "login: … senha: …" no chat e a senha
// foi para o provedor, o log e o cofre. A primeira trava (segredos.js) só
// pegava "senha:" com dois-pontos digitado no chat. Este teste cobre cada
// CAMINHO por onde uma senha chega ao modelo:
//   1. o que ele fala ou escreve, em qualquer forma comum;
//   2. o arquivo anexado;
//   3. o resultado de ferramenta (ler arquivo, terminal, navegador…);
//   4. o prompt (notas do cofre e o fio da conversa anterior);
// e o caminho de volta: o "[senha escondida]" nunca é gravado por cima da
// senha de verdade num arquivo.
// Todas as senhas daqui são inventadas. Rode com: node test/senhas.test.js

const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { temSegredo, redigir, redigirProfundo, MARCA, MARCA_SENHA } = require("../segredos.js");
const brains = require("../brains.js");
const { runTool } = require("../tools.js");

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "ev-senhas-"));
const SENHA = "Qz7kTeste!42";

(async () => {
  // ------------------------------------------------ 1. as formas de dizer
  for (const frase of [
    `login: fulano senha: ${SENHA}`,
    `a senha é ${SENHA}`,
    `minha senha eh ${SENHA}`,
    `usuário fulano e senha ${SENHA}`,
    `password ${SENHA}`,
    `DB_PASSWORD=${SENHA}`,
    `export API_TOKEN="${SENHA}abcdef"`,
    `client_secret: ${SENHA}abcdef`,
    `{"password": "${SENHA}"}`,
  ]) {
    assert.ok(temSegredo(frase), `devia pegar: ${frase}`);
    assert.ok(!redigir(frase).includes(SENHA), `a senha passou: ${redigir(frase)}`);
  }
  // O JSON continua JSON depois de esconder (é o que vai para a API).
  assert.deepStrictEqual(JSON.parse(redigir(`{"password": "${SENHA}"}`)), { password: MARCA_SENHA });

  // Conversa sobre senha não é senha: nada some do que ele disse.
  for (const frase of [
    "esqueci a senha do banco",
    "a senha é obrigatória",
    "a senha é muito fraca",
    "campo senha: (vazio)",
    "trocar a senha amanhã",
    "o token: 2796 por pedido",
    "senha do wifi da casa",
  ]) {
    assert.ok(!temSegredo(frase), `não devia pegar: ${frase}`);
    assert.strictEqual(redigir(frase), frase);
  }

  // Objeto inteiro (resultado de ferramenta): esconde em cada texto, sem
  // quebrar a estrutura.
  const obj = redigirProfundo({ texto: `DB_PASSWORD=${SENHA}`, lista: [`senha: ${SENHA}`], n: 3, ok: true });
  assert.ok(!JSON.stringify(obj).includes(SENHA));
  assert.strictEqual(obj.n, 3);
  assert.strictEqual(obj.ok, true);

  // ------------------------------------------------ 2. arquivo anexado
  const anexo = { nome: ".env", texto: `HOST=x\nDB_PASSWORD=${SENHA}\n` };
  assert.ok(!JSON.stringify(brains.conteudoOpenAI("lê isso", anexo)).includes(SENHA), "anexo no formato OpenAI (nvidia)");
  assert.ok(!JSON.stringify(brains.conteudoClaude("lê isso", anexo)).includes(SENHA), "anexo no formato Claude");
  assert.ok(!JSON.stringify(brains.partesDoUsuario("lê isso", anexo)).includes(SENHA), "anexo no formato Gemini");

  // ------------------------------------------------ 3. resultado de ferramenta
  const env = path.join(pasta, ".env");
  fs.writeFileSync(env, `HOST=localhost\nDB_PASSWORD=${SENHA}\n`);
  const lido = await runTool("read_file", { filepath: env });
  assert.ok(!lido.includes(SENHA), `read_file entregou a senha ao modelo: ${lido}`);
  assert.ok(JSON.parse(lido).content.includes("HOST=localhost"), "o resto do arquivo chega");
  const cat = await runTool("run_command", { command: `cat ${env}` });
  assert.ok(!cat.includes(SENHA), "o terminal também passa pela trava");

  // ------------------------------------------------ 4. o prompt
  const prompt = brains.semSegredosNoPrompt(() => `## Notas\nsenha do wifi: ${SENHA}\nfim`);
  assert.ok(!prompt().includes(SENHA), "nota do cofre com senha não vai no prompt");
  assert.match(prompt(), /fim/);
  // Os três tipos de cérebro passam o prompt pela trava (leitura do código:
  // um cérebro novo que esquecesse dela mandaria o prompt cru).
  const fonte = fs.readFileSync(path.join(__dirname, "..", "brains.js"), "utf8");
  const construtores = fonte.match(/this\.prompt = [^\n]+/g) || [];
  assert.ok(construtores.length >= 3, "achei os construtores");
  for (const linha of construtores.filter((l) => !/this\.prompt = prompt;$/.test(l))) {
    assert.match(linha, /semSegredosNoPrompt\(/, `cérebro sem a trava: ${linha}`);
  }

  // ------------------------------------------------ 5. o caminho de volta
  // Ela leu o .env com a senha escondida; regravar o arquivo assim trocaria a
  // senha de verdade pela marca.
  const volta = JSON.parse(await runTool("write_file", { filepath: env, content: `HOST=localhost\nDB_PASSWORD=${MARCA_SENHA}\n` }));
  assert.ok(volta.error && /escondida/.test(volta.error), JSON.stringify(volta));
  assert.ok(fs.readFileSync(env, "utf8").includes(SENHA), "o arquivo dele ficou intacto");
  const edit = JSON.parse(await runTool("edit_file", { filepath: env, old: "HOST=localhost", new: `HOST=x\nAPI=${MARCA}` }));
  assert.ok(edit.error && /escondida/.test(edit.error), JSON.stringify(edit));

  fs.rmSync(pasta, { recursive: true, force: true });
  console.log("✓ senhas: fala, anexo, ferramenta e prompt passam pela trava; a marca nunca é gravada em arquivo");
})().catch((e) => {
  fs.rmSync(pasta, { recursive: true, force: true });
  console.error("✗", e);
  process.exit(1);
});
