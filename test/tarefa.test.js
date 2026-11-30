// tarefa.test.js — o modo tarefa: ela vai até o fim sem pedir "Continua".
//
// 29/11/2026: "faça com que ela possa ler tudo de uma vez/fazer as tarefas
// dela de uma vez em vez de ficar me perguntando em tudo se ela pode
// prosseguir". Com 16 passos por pedido, o /conhecer-matheus parava a cada
// 16 páginas. Agora o pedido de tarefa vai até PASSOS_TAREFA, com três
// freios: falhas seguidas, tempo e o Esc dele. Contra uma nvidia FALSA aqui.
// Rode com: node test/tarefa.test.js

const assert = require("node:assert");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const { TAREFA_LONGA } = require("../seletor.js");

function sse(res, eventos) {
  res.setHeader("content-type", "text/event-stream");
  for (const e of eventos) res.write("data: " + JSON.stringify(e) + "\n\n");
  res.write("data: [DONE]\n\n");
  res.end();
}
const delta = (d) => ({ choices: [{ index: 0, delta: d }] });

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "ev-tarefa-"));
// 40 arquivos diferentes de ~13 mil caracteres (como páginas diferentes:
// ler o MESMO arquivo várias vezes é barrado pela guarda de repetição).
for (let i = 0; i < 40; i++) fs.writeFileSync(path.join(pasta, `pagina-${i}.txt`), `página ${i}\n` + "linha de texto do arquivo grande\n".repeat(400));
let lidos = 0;

const pedidos = [];
let chamadasAntesDeResponder = 0;
let ferramenta = { name: "read_file", get arguments() { return JSON.stringify({ filepath: path.join(pasta, `pagina-${lidos++ % 40}.txt`) }); } };
const servidor = http.createServer((req, res) => {
  let corpo = "";
  req.on("data", (c) => (corpo += c));
  req.on("end", () => {
    const pedido = JSON.parse(corpo || "{}");
    pedidos.push(pedido);
    // O resumo do limite vem sem ferramenta (tool_choice none).
    if (pedido.tool_choice === "none") return sse(res, [delta({ content: "Parei no limite e conto o que fiz." })]);
    if (chamadasAntesDeResponder-- > 0) {
      return sse(res, [delta({ tool_calls: [{ index: 0, id: "c" + pedidos.length, type: "function", function: ferramenta }] })]);
    }
    sse(res, [delta({ content: "Terminei tudo." })]);
  });
});

servidor.listen(0, async () => {
  try {
    // ------------------------------------------------ 0. o que é tarefa
    for (const t of [
      "pode continuar, leia todas e nao precisa ficar parando para me perguntar",
      "leia tudo do meu notion",
      "faz isso de uma vez",
      "olhe dentro de cada tela que existe",
      "navegue por todas as telas",
    ]) assert.ok(TAREFA_LONGA.test(t), `devia ser tarefa: ${t}`);
    for (const t of ["que horas são?", "lê o arquivo do curso", "tudo bem?", "como está o mac"]) {
      assert.ok(!TAREFA_LONGA.test(t), `não é tarefa: ${t}`);
    }

    process.env.EV_NVIDIA_API = `http://127.0.0.1:${servidor.address().port}`;
    const { createBrain, PASSOS_TAREFA, FALHAS_SEGUIDAS_MAX, RESULTADO_ANTIGO } = require("../brains.js");
    const novo = () => createBrain({ provider: "nvidia", nvidiaKey: "nvapi-falsa", conversaProvider: "nenhum" });
    let limite = 0;
    const debug = [];
    const opcoes = (extra = {}) => ({
      canal: "texto", onSay: () => {}, onTool: () => {}, onDebug: (m) => debug.push(m), onLimite: () => limite++, ...extra,
    });

    // ------------------------------------------------ 1. pedido normal: 16 e pede "Continua"
    chamadasAntesDeResponder = 30;
    await novo().ask("lê o arquivo", opcoes());
    assert.strictEqual(limite, 1, "pedido normal para nos 16 passos");

    // ------------------------------------------------ 2. modo tarefa: vai até o fim
    limite = 0;
    pedidos.length = 0;
    chamadasAntesDeResponder = 30;
    await novo().ask("lê tudo", opcoes({ passos: PASSOS_TAREFA }));
    assert.strictEqual(limite, 0, "30 passos de uma vez, sem parar para perguntar");
    assert.strictEqual(pedidos.length, 31, "30 ferramentas e a resposta final");

    // Dentro do pedido longo, os resultados velhos encolhem; os últimos 8 ficam inteiros.
    const ultimo = pedidos.at(-1).messages.filter((m) => m.role === "tool");
    assert.strictEqual(ultimo.length, 30);
    const inteiros = ultimo.filter((m) => m.content.length > RESULTADO_ANTIGO + 200);
    assert.ok(inteiros.length <= 8 && inteiros.length >= 1, `ficaram ${inteiros.length} resultados inteiros`);
    assert.ok(JSON.stringify(pedidos.at(-1)).length < 30 * 13_000 / 2, "o pedido não cresce com cada página lida");

    // ------------------------------------------------ 3. freio: falhas seguidas
    limite = 0;
    pedidos.length = 0;
    debug.length = 0;
    chamadasAntesDeResponder = 50;
    let n = 0;
    ferramenta = { name: "read_file", get arguments() { return JSON.stringify({ filepath: path.join(pasta, `nao-existe-${n++}.txt`) }); } };
    await novo().ask("lê tudo", opcoes({ passos: PASSOS_TAREFA }));
    assert.strictEqual(limite, 1, "andando em círculos, para e conta");
    assert.ok(pedidos.length <= FALHAS_SEGUIDAS_MAX + 2, `parou depois de ${FALHAS_SEGUIDAS_MAX} falhas seguidas (foram ${pedidos.length} pedidos)`);
    assert.ok(debug.some((m) => /seguidas deram erro/.test(m)), "o log diz por que parou");

    // ------------------------------------------------ 4. "Continua" depois do freio
    // 29/11/2026, 22:53 a 23:01: o freio parou em 6 "base-1db6edae" seguidos,
    // ele apertou "Continua" e ela recomeçou pela MESMA chamada, três vezes.
    const cerebro = novo();
    const infos = [];
    const comInfo = opcoes({ passos: PASSOS_TAREFA, onLimite: (i) => infos.push(i) });
    ferramenta = { name: "read_file", arguments: JSON.stringify({ filepath: path.join(pasta, "nao-existe.txt") }) };
    chamadasAntesDeResponder = 50;
    pedidos.length = 0;
    await cerebro.ask("lê tudo", comInfo);
    assert.ok(infos[0]?.travou && !infos[0].final, `a primeira parada é travamento: ${JSON.stringify(infos[0])}`);
    const notaTravou = pedidos.at(-1).messages.at(-1).content;
    assert.match(notaTravou, /caminhos DIFERENTES/, "o resumo não oferece o mesmo caminho");
    assert.match(notaTravou, /\[opções/, "e pede as opções dela");
    pedidos.length = 0;
    chamadasAntesDeResponder = 50;
    debug.length = 0;
    await cerebro.ask("Continua", comInfo);
    assert.ok(infos[1]?.final, `a segunda parada seguida encerra a tarefa: ${JSON.stringify(infos[1])}`);
    const comFerramenta = pedidos.filter((p) => p.tool_choice !== "none");
    assert.ok(comFerramenta.length <= FALHAS_SEGUIDAS_MAX + 1, `a repetida já volta recusada (foram ${comFerramenta.length} pedidos)`);
    const recusa = comFerramenta[1].messages.filter((m) => m.role === "tool").at(-1).content;
    assert.match(recusa, /já falhou no pedido anterior/, "a chamada que falhou antes é recusada de cara");
    const notaFim = pedidos.at(-1).messages.at(-1).content;
    assert.match(notaFim, /a tarefa termina aqui/, "e o resumo encerra");
    assert.match(notaFim, /não escreva \[opções\]/);
    // Depois de um pedido que terminou bem, nada fica travado.
    chamadasAntesDeResponder = 0;
    infos.length = 0;
    await cerebro.ask("oi", comInfo);
    assert.strictEqual(cerebro.travadas, null, "pedido normal limpa as recusas");

    console.log(`✓ tarefa: pedido normal para em 16; tarefa vai até o fim (30 de uma vez); ${FALHAS_SEGUIDAS_MAX} falhas seguidas param; resultados velhos encolhem no meio; "Continua" depois do freio não repete o que falhou e a segunda parada encerra`);
  } catch (err) {
    console.error("✗", err);
    process.exitCode = 1;
  } finally {
    servidor.close();
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});
