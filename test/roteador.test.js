// roteador.test.js — a rede dela decide se o pedido é leve ou forte.
//
// 07/12/2026, do reel do "Jarvis": nível de inteligência leve, equilibrado e
// máximo, e um roteador que manda o pedido complexo para o modelo maior. O que
// este teste garante: os níveis fixos mandam; no equilibrado a rede separa
// as sementes e os pedidos novos óbvios; ela aprende com o que o pedido exigiu;
// e o modelo forte vai SÓ no pedido forte, voltando ao rápido depois (e
// voltando sozinho se o forte não existir na conta), conferido contra uma
// NVIDIA falsa, sem rede e sem chave de verdade.
// Rode com: node test/roteador.test.js

const assert = require("node:assert");
const http = require("node:http");

const { Roteador, SEMENTES, nivelValido, NIVEL_PADRAO } = require("../roteador.js");

function sse(res, eventos) {
  res.setHeader("content-type", "text/event-stream");
  for (const e of eventos) res.write("data: " + JSON.stringify(e) + "\n\n");
  res.write("data: [DONE]\n\n");
  res.end();
}
const delta = (d) => ({ choices: [{ index: 0, delta: d }] });

(async () => {
  const r = new Roteador();

  // ------------------------------------------------ 1. os níveis fixos mandam
  assert.strictEqual(r.decidir("analisa todos os arquivos e compara", { nivel: "leve" }).forca, "leve");
  assert.strictEqual(r.decidir("que horas são", { nivel: "maximo" }).forca, "forte");
  assert.strictEqual(nivelValido("qualquer"), NIVEL_PADRAO, "nível estranho vira o padrão");
  assert.strictEqual(NIVEL_PADRAO, "equilibrado");

  // ------------------------------------------------ 2. a rede separa as sementes
  let certas = 0;
  for (const [t, nivel] of SEMENTES) if (r.decidir(t).forca === nivel) certas++;
  assert.ok(certas / SEMENTES.length >= 0.95, `acertou ${certas} de ${SEMENTES.length} sementes`);

  // E pedidos que ela nunca viu, dos dois lados.
  const leves = ["abre o chrome", "quanto tem de bateria", "me lembra de beber água às 15h", "qual a cotação do euro", "manda oi pro carlos"];
  const fortes = [
    "analisa minha pasta de documentos e me diz o que está duplicado",
    "faz um plano de treino para eu correr 10 km em três meses",
    "compara os planos de celular das três operadoras e me recomenda um",
    "investiga por que o app não abre e me explica a causa",
  ];
  for (const t of leves) assert.strictEqual(r.decidir(t).forca, "leve", `"${t}" devia ser leve`);
  for (const t of fortes) assert.strictEqual(r.decidir(t).forca, "forte", `"${t}" devia ser forte`);

  // ------------------------------------------------ 3. o que não deixa dúvida
  assert.match(r.decidir("pensa melhor nisso").motivo, /pensar melhor/);
  assert.strictEqual(r.decidir("pensa melhor nisso").forca, "forte");
  assert.strictEqual(r.decidir("abre o spotify", { tarefaLonga: true }).forca, "forte", "modo tarefa é forte");
  assert.strictEqual(r.decidir("o que é isso", { anexo: true }).forca, "forte", "anexo é forte");
  assert.strictEqual(r.decidir("continua", { anterior: "forte" }).forca, "forte", "continuação herda");
  assert.strictEqual(r.decidir("sim", { anterior: "leve" }).forca, "leve", "continuação herda");
  const longo = Array.from({ length: 45 }, (_, i) => `palavra${i}`).join(" ");
  assert.strictEqual(r.decidir(longo).forca, "forte", "pedido longo é forte");

  // ------------------------------------------------ 4. aprende com o que aconteceu
  const novo = new Roteador();
  assert.strictEqual(novo.aprender("vê as fotos do iphone e separa as repetidas", { ferramentas: ["a", "b", "c", "d"] }), "forte");
  assert.strictEqual(novo.aprender("qual o volume agora", { ferramentas: ["system_status"] }), "leve");
  assert.strictEqual(novo.aprender("continua", { ferramentas: ["a", "b", "c", "d", "e"] }), null, "continua não ensina");
  assert.strictEqual(novo.aprender("pensa melhor", { ferramentas: [] }), null, "pedido de pensar não ensina o assunto");
  assert.strictEqual(novo.aprender("faz aquilo", { ferramentas: ["a", "b"] }), null, "meio-termo não ensina");
  assert.strictEqual(novo.aprender("lê o site", { ferramentas: ["web"], limite: true }), "forte", "bateu no limite é forte");
  assert.strictEqual(novo.aprender("x", { cancelado: true }), null);
  assert.strictEqual(novo.exemplos.length, 3);

  // Exemplos salvos voltam; arquivo com lixo não derruba nada.
  const salvo = JSON.parse(JSON.stringify(novo.salvar()));
  salvo.exemplos.push(["lixo", "talvez"], [42, "forte"], "nada");
  const relido = new Roteador(salvo);
  assert.strictEqual(relido.exemplos.length, 3, "só os exemplos válidos voltam");
  assert.ok(new Roteador({ versao: 99, exemplos: [["a", "forte"]] }).exemplos.length === 0, "versão estranha começa do zero");

  // Treinar várias vezes com um pedido do mesmo tipo muda a decisão dela.
  const aprendiz = new Roteador();
  const frase = "renomeia as fotos da viagem pela data";
  for (let i = 0; i < 6; i++) aprendiz.aprender(frase, { ferramentas: ["a", "b", "c", "d", "e"] });
  aprendiz.treinar();
  assert.strictEqual(aprendiz.decidir(frase).forca, "forte", "aprendeu que esse tipo de pedido é forte");

  // ------------------------------------------------ 5. o modelo forte vai só no pedido forte
  const pedidos = [];
  let roteiro = [];
  const servidor = http.createServer((req, res) => {
    let corpo = "";
    req.on("data", (c) => (corpo += c));
    req.on("end", () => {
      const p = JSON.parse(corpo || "{}");
      pedidos.push(p);
      const passo = roteiro.shift();
      if (passo === 404) {
        res.statusCode = 404;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ error: { message: `The model ${p.model} does not exist`, code: 404 } }));
        return;
      }
      sse(res, passo || [delta({ content: "Pronto." })]);
    });
  });
  await new Promise((ok) => servidor.listen(0, ok));
  process.env.EV_NVIDIA_API = `http://127.0.0.1:${servidor.address().port}`;
  const { createBrain, PROVEDORES } = require("../brains.js");
  const rapido = PROVEDORES.nvidia.modelo;
  const forte = PROVEDORES.nvidia.modeloForte;
  assert.ok(forte && forte !== rapido, "a nvidia tem um modelo forte diferente do rápido");

  const cerebro = createBrain({ provider: "nvidia", nvidiaKey: "nvapi-falsa", conversaProvider: "nenhum" });
  const debug = [];
  const opcoes = (forca) => ({ canal: "texto", forca, onSay: () => {}, onTool: () => {}, onDebug: (m) => debug.push(m) });

  await cerebro.ask("abre o spotify", opcoes("leve"));
  assert.strictEqual(pedidos.at(-1).model, rapido, "leve vai no rápido");
  await cerebro.ask("analisa meus arquivos", opcoes("forte"));
  assert.strictEqual(pedidos.at(-1).model, forte, "forte vai no forte");
  await cerebro.ask("que horas são", opcoes(undefined));
  assert.strictEqual(pedidos.at(-1).model, rapido, "depois do forte, volta para o rápido");

  // O forte não existe na conta: o mesmo pedido segue no rápido, sem gravar nada.
  let gravou = null;
  roteiro = [404, [delta({ content: "Feito no rápido." })]];
  await cerebro.ask("compara as planilhas", { ...opcoes("forte"), onModeloProvedor: (p, m) => (gravou = m) });
  assert.strictEqual(pedidos.at(-2).model, forte);
  assert.strictEqual(pedidos.at(-1).model, rapido, "caiu para o rápido no mesmo pedido");
  assert.strictEqual(gravou, null, "não grava modelo nenhum: o salvo continua o rápido");
  assert.ok(debug.some((m) => /modelo forte .* indisponível/.test(m)), "o log diz por quê");
  await cerebro.ask("oi", opcoes("leve"));
  assert.strictEqual(pedidos.at(-1).model, rapido);

  servidor.close();
  console.log("roteador: ok");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
