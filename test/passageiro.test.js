// passageiro.test.js — erro passageiro do provedor não derruba o pedido.
//
// 29/11/2026, 17:57:56 (log): no meio de "Continua" — nove leituras do Notion
// já feitas — a nvidia respondeu "502 Upstream request failed". O código só
// tentava de novo ou trocava de provedor em 503/504; o 502 ficou de fora, o
// pedido morreu e nada do que ela tinha lido foi aproveitado. 500 e 502 agora
// valem UMA nova tentativa no mesmo provedor (o histórico fica) antes de trocar.
// Contra uma nvidia FALSA aqui. Rode com: node test/passageiro.test.js

const assert = require("node:assert");
const http = require("node:http");

function sse(res, eventos) {
  res.setHeader("content-type", "text/event-stream");
  for (const e of eventos) res.write("data: " + JSON.stringify(e) + "\n\n");
  res.write("data: [DONE]\n\n");
  res.end();
}
const delta = (d) => ({ choices: [{ index: 0, delta: d }] });

const pedidos = [];
let roteiro = [];
const servidor = http.createServer((req, res) => {
  let corpo = "";
  req.on("data", (c) => (corpo += c));
  req.on("end", () => {
    const qual = req.url.startsWith("/mistral") ? "mistral" : "nvidia";
    pedidos.push({ qual, ...JSON.parse(corpo || "{}") });
    // A reserva (mistral) sempre responde; o roteiro é da nvidia.
    const passo = qual === "mistral" ? { texto: "Respondi pela reserva." } : roteiro.shift() || { texto: "Pronto." };
    if (passo.status) {
      res.statusCode = passo.status;
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ error: { message: "Upstream request failed" } }));
    }
    if (passo.ferramenta) {
      return sse(res, [delta({ tool_calls: [{ index: 0, id: "c1", type: "function", function: { name: passo.ferramenta, arguments: "{}" } }] })]);
    }
    return sse(res, [delta({ content: passo.texto })]);
  });
});

servidor.listen(0, async () => {
  try {
    const base = `http://127.0.0.1:${servidor.address().port}`;
    process.env.EV_NVIDIA_API = `${base}/nvidia`;
    process.env.EV_MISTRAL_API = `${base}/mistral`;
    const { createBrain } = require("../brains.js");
    const debug = [];
    const falas = [];
    const opcoes = { canal: "texto", onSay: (t) => falas.push(t), onTool: () => {}, onDebug: (m) => debug.push(m) };

    // a) 502 no meio do pedido, depois de uma ferramenta: tenta de novo e termina.
    // Como o dele: nvidia na frente e uma reserva atrás (a corrente).
    const cerebro = createBrain({ provider: "nvidia", nvidiaKey: "nvapi-falsa", mistralKey: "m_falsa", conversaProvider: "nenhum" });
    assert.ok(cerebro.etapas?.length >= 2, "o teste precisa da corrente, como a configuração dele");
    roteiro = [{ ferramenta: "system_status" }, { status: 502 }, { texto: "O Mac está bem." }];
    await cerebro.ask("como está o mac?", opcoes);
    assert.ok(falas.join(" ").includes("O Mac está bem."), `o pedido terminou depois do 502: ${falas}`);
    assert.ok(debug.some((m) => /502/.test(m) && /de novo/.test(m)), `o log diz que tentou de novo: ${debug}`);
    // O histórico ficou: o último pedido ainda leva o resultado da ferramenta.
    const ultimo = pedidos.at(-1);
    assert.ok(ultimo.messages.some((m) => m.role === "tool"), "a nova tentativa leva o que ela já tinha feito");

    // b) Dois 502 seguidos: aí troca para a reserva (antes, o 502 nem trocava).
    falas.length = 0;
    roteiro = [{ status: 502 }, { status: 502 }];
    await cerebro.ask("oi", opcoes);
    assert.ok(falas.join(" ").includes("Respondi pela reserva."), `o segundo 502 passa para a reserva: ${falas}`);

    // c) 400 (pedido errado) não é passageiro: não tenta de novo no mesmo.
    const outro = createBrain({ provider: "nvidia", nvidiaKey: "nvapi-falsa", mistralKey: "m_falsa", conversaProvider: "nenhum" });
    pedidos.length = 0;
    roteiro = [{ status: 400 }];
    await outro.ask("oi", opcoes).catch(() => {});
    assert.strictEqual(pedidos.filter((p) => p.qual === "nvidia").length, 1, "erro de pedido não se repete na nvidia");

    console.log("✓ passageiro: 502 da nvidia tenta de novo uma vez, com o histórico; o segundo passa para a reserva");
  } catch (err) {
    console.error("✗", err);
    process.exitCode = 1;
  } finally {
    servidor.close();
  }
});
