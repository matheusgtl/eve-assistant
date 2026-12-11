// vigia.test.js — o LaunchAgent que reabre a Sexta se ela cair (vigia.js).
// Sem launchctl de verdade: o executar e a pasta são falsos.
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Vigia, plistDoVigia, abertaPeloVigia, caminhoDoPlist, ROTULO, ARGUMENTO } = require("../vigia.js");

const EXE = "/Users/teste/Applications/Sexta-Feira.app/Contents/MacOS/Sexta-Feira";

// --- o plist ---
const p = plistDoVigia({ executavel: EXE });
assert.ok(p.includes(`<string>${ROTULO}</string>`));
assert.ok(p.includes(`<string>${EXE}</string>`), "roda o executável de dentro do .app, não o open");
assert.ok(p.includes(`<string>${ARGUMENTO}</string>`));
assert.match(p, /<key>RunAtLoad<\/key>\s*<true\/>/);
// ⌘Q (saída 0) não reabre; só queda reabre.
assert.match(p, /<key>KeepAlive<\/key>\s*<dict>\s*<key>SuccessfulExit<\/key>\s*<false\/>/);
assert.match(p, /<key>ThrottleInterval<\/key>\s*<integer>\d+<\/integer>/);
assert.ok(!p.includes("StandardErrorPath"), "sem log, sem caminho de log");
assert.ok(plistDoVigia({ executavel: EXE, log: "/tmp/a&b.log" }).includes("/tmp/a&amp;b.log"), "escapa XML");
assert.throws(() => plistDoVigia({ executavel: "Sexta-Feira" }), /absoluto/);
assert.throws(() => plistDoVigia({}), /absoluto/);

// --- quem abriu ---
assert.strictEqual(abertaPeloVigia(["/x/Sexta-Feira", ARGUMENTO]), true);
assert.strictEqual(abertaPeloVigia(["/x/Sexta-Feira"]), false);

assert.strictEqual(caminhoDoPlist("/Users/teste"), `/Users/teste/Library/LaunchAgents/${ROTULO}.plist`);

(async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "vigia-"));
  const chamadas = [];
  const executar = async (cmd, args) => {
    chamadas.push([cmd, ...args].join(" "));
    return { ok: true, saida: "" };
  };
  const v = new Vigia({ executavel: EXE, home, uid: 501, executar });

  // Ligar: grava e carrega.
  assert.strictEqual(v.instalado(), false);
  let r = await v.ligar();
  assert.strictEqual(r.mudou, true);
  assert.ok(v.instalado() && v.atualizado());
  assert.deepStrictEqual(chamadas, [`launchctl bootstrap gui/501 ${caminhoDoPlist(home)}`]);

  // Ligar de novo sem mudança: não mexe no launchd (não abre outra cópia à toa).
  chamadas.length = 0;
  r = await v.ligar();
  assert.strictEqual(r.mudou, false);
  assert.deepStrictEqual(chamadas, []);

  // O app mudou de lugar: tira o job velho antes de carregar o novo.
  const v2 = new Vigia({ executavel: "/Applications/Sexta-Feira.app/Contents/MacOS/Sexta-Feira", home, uid: 501, executar });
  assert.strictEqual(v2.atualizado(), false);
  await v2.ligar();
  assert.deepStrictEqual(chamadas, [`launchctl bootout gui/501/${ROTULO}`, `launchctl bootstrap gui/501 ${caminhoDoPlist(home)}`]);

  // launchctl falhou: o plist fica (vale no próximo login) e o aviso volta.
  fs.unlinkSync(caminhoDoPlist(home));
  const falha = new Vigia({ executavel: EXE, home, uid: 501, executar: async () => ({ ok: false, saida: "Bootstrap failed: 5" }) });
  r = await falha.ligar();
  assert.strictEqual(r.carregado, false);
  assert.match(r.aviso, /Bootstrap failed/);
  assert.ok(falha.instalado());

  // Desligar numa cópia que NÃO veio do launchd: apaga e tira o job agora.
  chamadas.length = 0;
  r = await v.desligar();
  assert.strictEqual(v.instalado(), false);
  assert.strictEqual(r.depois, false);
  assert.deepStrictEqual(chamadas, [`launchctl bootout gui/501/${ROTULO}`]);

  // Desligar na cópia aberta PELO launchd: o bootout agora mataria ela mesma.
  await v.ligar();
  chamadas.length = 0;
  r = await v.desligar({ souDoVigia: true });
  assert.strictEqual(v.instalado(), false);
  assert.strictEqual(r.depois, true);
  assert.deepStrictEqual(chamadas, [], "o job sai no will-quit, não agora");

  // Desligar sem nada instalado não chama o launchctl.
  r = await v.desligar();
  assert.deepStrictEqual(chamadas, []);

  fs.rmSync(home, { recursive: true, force: true });
  console.log("✓ vigia: plist, ligar, atualizar, desligar");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

// --- apagar a tela (sistema.js): o atraso da senha que o sysadminctl informa ---
const { lerAtrasoDaSenha, apagarTela } = require("../sistema.js");
assert.deepStrictEqual(lerAtrasoDaSenha("2026-12-11 sysadminctl[1:2] screenLock delay is immediate"), { ligada: true, segundos: 0 });
assert.deepStrictEqual(lerAtrasoDaSenha("x screenLock delay is 5 seconds"), { ligada: true, segundos: 5 });
assert.deepStrictEqual(lerAtrasoDaSenha("x screenLock is off"), { ligada: false, segundos: null });
assert.deepStrictEqual(lerAtrasoDaSenha(""), { ligada: null, segundos: null });
// O pmset é falso aqui: o teste não apaga a tela de ninguém.
(async () => {
  const feitos = [];
  const r = await apagarTela({ executar: async (cmd, args) => feitos.push([cmd, ...args].join(" ")) });
  assert.deepStrictEqual(feitos, ["/usr/bin/pmset displaysleepnow"]);
  assert.strictEqual(r.ok, true);
  if (r.senha.segundos) assert.match(r.aviso, /Imediatamente/);
  console.log("✓ apagar a tela: pmset e aviso da senha");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
