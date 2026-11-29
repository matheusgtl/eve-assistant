// seletor.test.js — a rede dela escolhe quais ferramentas vão para a nvidia.
//
// 29/11/2026: "precisamos fazer a Sexta-Feira usar mais a rede neural para
// agir/pensar". A rede não age; ela PENSA antes: decide as famílias de
// ferramenta de cada pedido (seletor.js). O que este teste garante é que a
// escolha nunca atrapalha: na dúvida vão todas, a continuação herda, e
// `mais_ferramentas` abre todas no mesmo pedido — conferido contra um
// provedor FALSO no formato da nvidia, sem rede e sem chave de verdade.
// Rode com: node test/seletor.test.js

const assert = require("node:assert");
const http = require("node:http");

const { Seletor, familiasDasFerramentas, nomesDasFamilias, FAMILIAS, NUCLEO, META } = require("../seletor.js");
const { toolDefinitions } = require("../tools.js");

const todosOsNomes = new Set(toolDefinitions.map((t) => t.name));

function sse(res, eventos) {
  res.setHeader("content-type", "text/event-stream");
  for (const e of eventos) res.write("data: " + JSON.stringify(e) + "\n\n");
  res.write("data: [DONE]\n\n");
  res.end();
}
const delta = (d) => ({ choices: [{ index: 0, delta: d }] });
const chamada = (id, nome, args = "{}") =>
  delta({ tool_calls: [{ index: 0, id, type: "function", function: { name: nome, arguments: args } }] });

(async () => {
  // ------------------------------------------------ 1. as famílias são reais
  for (const [f, nomes] of Object.entries(FAMILIAS)) {
    for (const n of nomes) assert.ok(todosOsNomes.has(n), `a família ${f} cita ${n}, que não existe`);
  }
  for (const n of NUCLEO) assert.ok(todosOsNomes.has(n), `núcleo cita ${n}, que não existe`);
  // Toda ferramenta pertence a alguma família ou ao núcleo: senão ela só
  // apareceria com "todas", e a rede nunca aprenderia a pedir por ela.
  const cobertas = new Set([...NUCLEO, ...Object.values(FAMILIAS).flat()]);
  for (const n of todosOsNomes) assert.ok(cobertas.has(n), `${n} não está em família nenhuma`);
  assert.ok(!todosOsNomes.has(META), "mais_ferramentas não é ferramenta do tools.js");

  // ------------------------------------------------ 2. o óbvio sai certo
  const sel = new Seletor({});
  const caso = (texto, opcoes) => sel.escolher(texto, opcoes);
  const lembrete = caso("me lembra amanhã às 9 de pagar o boleto");
  assert.ok(lembrete.nomes, `lembrete devia cortar: ${lembrete.motivo}`);
  assert.ok(lembrete.nomes.includes("create_reminder") && lembrete.nomes.includes("criar_lembrete_app"));
  assert.ok(!lembrete.nomes.includes("send_message"), "lembrete não leva mensagem para outra pessoa");
  for (const n of NUCLEO) assert.ok(lembrete.nomes.includes(n), `o núcleo vai sempre: falta ${n}`);
  for (const n of lembrete.nomes) assert.ok(todosOsNomes.has(n), `nome inventado na escolha: ${n}`);

  const noticia = caso("quais as notícias de hoje?");
  assert.ok(noticia.nomes?.includes("web_search"), `notícia leva web_search: ${noticia.motivo}`);
  const intra = caso("abre o intraesd e navega pelas telas");
  assert.ok(intra.nomes?.includes("navegador"), `sistema do trabalho leva o navegador: ${intra.motivo}`);
  assert.ok(caso("gastei 45 reais no mercado").nomes?.includes("registrar_gasto"));
  assert.ok(caso("manda um whatsapp para a minha mãe").nomes?.includes("send_message"));

  // ------------------------------------------------ 3. as travas
  // Trava 1: nada claro → todas.
  assert.strictEqual(caso("hmm").nomes, null, "sem família clara, vão todas");
  // Trava 3: skill pelo menu e pedido longo → todas.
  assert.strictEqual(caso("salvar conversa", { viaSkill: true }).nomes, null);
  assert.strictEqual(caso(Array.from({ length: 60 }, (_, i) => "palavra" + i).join(" ")).nomes, null);
  // Anexo leva arquivos, diga o que disser.
  const comAnexo = caso("o que acha disso?", { anexo: true });
  assert.ok(comAnexo.nomes === null || comAnexo.nomes.includes("read_file"), "com anexo, arquivos vai junto (ou todas)");
  // Trava 2: continuação herda a escolha anterior MAIS o que foi usado.
  const cont = caso("continua", { anterior: lembrete, usadasAntes: ["navegador"] });
  assert.ok(cont.nomes?.includes("create_reminder") && cont.nomes.includes("navegador"), `continuação herda: ${cont.motivo}`);
  assert.strictEqual(caso("sim, pode", { anterior: null }).nomes, null, "continuação sem nada antes: todas");
  // Resposta a um botão dela é continuação, mesmo sem palavra de continuação.
  assert.strictEqual(caso("Pode parar", { anterior: lembrete, esperandoResposta: true }).motivo, "continuação");
  assert.strictEqual(caso("tenta de novo", { anterior: { nomes: null, familias: null } }).nomes, null, "o anterior foi com todas: continua com todas");

  // ------------------------------------------------ 4. aprende com ele
  const antes = sel.escolher("organiza a planilha do estoque da ESD");
  for (let i = 0; i < 6; i++) sel.aprender(`organiza a planilha do estoque da ESD ${i}`, ["read_file", "write_file"]);
  const depois = sel.escolher("organiza a planilha do estoque da ESD");
  assert.ok(depois.nomes?.includes("read_file"), `depois de aprender, arquivos vem (antes: ${antes.motivo}; depois: ${depois.motivo})`);
  assert.strictEqual(sel.aprender("continua", ["read_file"]), false, "\"continua\" não ensina assunto");
  assert.deepStrictEqual(familiasDasFerramentas(["run_command", "consultar_memoria"]), [], "o núcleo não vira família");
  assert.ok(nomesDasFamilias(["web"]).includes("navegador"));

  // O histórico do log: cada pedido e as ferramentas que usou. Segredo fica de fora.
  const chaveFalsa = "ntn_" + "0".repeat(12) + "AbCdEfGhIjKlMnOpQrStUv12345";
  const log = [
    '[2026-11-29 10:00:00] ── #1 escreveu: "pesquisa o preço do dólar"',
    "[2026-11-29 10:00:01] ferramenta: web_search · query=\"dólar\"",
    "[2026-11-29 10:00:03] ── #1 fim · 3 s · nvidia",
    `[2026-11-29 10:01:00] ── #2 escreveu: "${chaveFalsa} pode testar"`,
    "[2026-11-29 10:01:01] ferramenta: notion",
    "[2026-11-29 10:01:03] ── #2 fim · 2 s · nvidia",
    '[2026-11-29 10:02:00] ── #3 escreveu: "continua"',
    "[2026-11-29 10:02:03] ── #3 fim · 1 s · nvidia",
  ].join("\n");
  const doLog = new Seletor({});
  assert.strictEqual(doLog.importarDoLog(log), 2, "dois pedidos com assunto (o \"continua\" não conta)");
  assert.deepStrictEqual(doLog.exemplos[0], ["pesquisa o preço do dólar", ["web"]]);
  assert.ok(!JSON.stringify(doLog.salvar()).includes(chaveFalsa), "chave do log antigo não vai para o seletor.json");

  // Salvar e carregar mantém o que aprendeu.
  const recarregado = new Seletor(JSON.parse(JSON.stringify(sel.salvar())));
  assert.strictEqual(recarregado.exemplos.length, sel.exemplos.length);

  // ------------------------------------------------ 5. contra um provedor falso
  const pedidos = [];
  let roteiro = [];
  const servidor = http.createServer((req, res) => {
    let corpo = "";
    req.on("data", (c) => (corpo += c));
    req.on("end", () => {
      pedidos.push(JSON.parse(corpo || "{}"));
      sse(res, roteiro.shift() || [delta({ content: "Pronto." })]);
    });
  });
  await new Promise((r) => servidor.listen(0, r));
  process.env.EV_NVIDIA_API = `http://127.0.0.1:${servidor.address().port}`;
  const { createBrain } = require("../brains.js");
  const nomesDo = (p) => (p.tools || []).map((t) => t.function.name);
  const cerebro = createBrain({ provider: "nvidia", nvidiaKey: "nvapi-falsa", conversaProvider: "nenhum" });
  const usadas = [];
  let abriu = null;
  const opcoes = (ferramentas) => ({
    canal: "texto",
    ferramentas,
    onSay: () => {},
    onTool: (n) => usadas.push(n),
    onMaisFerramentas: (m) => (abriu = m),
  });

  // a) Com escolha: o pedido leva só as escolhidas, mais mais_ferramentas.
  roteiro = [[delta({ content: "Anotado." })]];
  await cerebro.ask("me lembra amanhã de pagar o boleto", opcoes(lembrete.nomes));
  const p1 = nomesDo(pedidos.at(-1));
  assert.strictEqual(p1.length, lembrete.nomes.length + 1, "só as escolhidas, mais mais_ferramentas");
  assert.ok(p1.length < toolDefinitions.length, `o pedido foi com ${p1.length} de ${toolDefinitions.length}`);
  assert.ok(p1.includes(META) && p1.includes("create_reminder") && !p1.includes("navegador"));

  // b) A que precisa ficou de fora: ela chama mais_ferramentas e o PRÓXIMO
  //    pedido do mesmo turno já vai com todas. Não aparece como ferramenta.
  pedidos.length = 0;
  roteiro = [[chamada("c1", META)], [delta({ content: "Agora sim." })]];
  await cerebro.ask("me lembra de ver o sistema do trabalho", opcoes(lembrete.nomes));
  assert.ok(nomesDo(pedidos[0]).includes(META));
  assert.strictEqual(nomesDo(pedidos[1]).length, toolDefinitions.length, "depois de pedir, vão todas");
  assert.ok(!nomesDo(pedidos[1]).includes(META), "com todas, mais_ferramentas sai");
  assert.match(abriu || "", /mais_ferramentas/, "o main fica sabendo (vira aprendizado)");
  assert.ok(!usadas.includes(META), "mais_ferramentas não é ação: não vai para o log, a tela nem a honestidade");

  // c) Sem escolha (null): todas, como sempre foi.
  pedidos.length = 0;
  await cerebro.ask("oi", opcoes(null));
  assert.strictEqual(nomesDo(pedidos[0]).length, toolDefinitions.length);

  // d) Ferramenta que já está no histórico vai sempre (a API pode recusar
  //    um histórico que chama ferramenta não declarada).
  pedidos.length = 0;
  roteiro = [[chamada("c2", "system_status")], [delta({ content: "Tudo bem com o Mac." })]];
  abriu = null;
  await cerebro.ask("como está o mac", opcoes(nomesDasFamilias(["mac"])));
  pedidos.length = 0;
  await cerebro.ask("me lembra amanhã", opcoes(lembrete.nomes));
  assert.ok(nomesDo(pedidos[0]).includes("system_status"), "a ferramenta do histórico continua declarada");

  servidor.close();
  console.log("✓ seletor: a rede escolhe as famílias; na dúvida todas; continuação herda; mais_ferramentas abre todas no mesmo pedido");
  console.log(`   lembrete → ${lembrete.nomes.length} de ${toolDefinitions.length} ferramentas · notícia → ${noticia.nomes.length} · "hmm" → todas`);
})().catch((e) => {
  console.error("✗", e);
  process.exit(1);
});
