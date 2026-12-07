// duas-vozes.test.js — o cérebro que AGE e o cérebro que CONVERSA.
//
// Nenhum modelo grátis dele faz as duas coisas. O nemotron da nvidia acerta a
// ferramenta e vaza a identidade de treino em 10 de 12 perguntas sobre ela
// mesma; o qwen do Groq vazou 0 de 6 e soa humano, mas com as 30 ferramentas
// no pedido bate 429 no terceiro, porque o teto de lá é 8.000 tokens por
// minuto e as ferramentas sozinhas custam 2.463.
//
// A ordem é o que faz isto ser seguro, e ela é CONTRAINTUITIVA: quem decide
// ferramenta é sempre o cérebro de ação. Rotear antes — mandar para a conversa
// e deixar ela pedir socorro — foi medido e reprovado: o qwen respondeu
// sozinha a "me faz um pdf" e a "como tá o meu computador?", 1 erro em 5
// pedidos de ação, e o erro é ela afirmar que fez o que não fez.
//
// O que este arquivo guarda:
//   • turno com ferramenta → a voz da AÇÃO responde (só ela viu o resultado);
//   • turno sem ferramenta → a resposta da ação é descartada e a CONVERSA fala;
//   • o pedido da conversa NUNCA leva as ferramentas (é o ponto da economia);
//   • o histórico da conversa não leva chamada nem resultado de ferramenta;
//   • conversa secou (429 do Groq) → a voz de RESERVA conversa; sem reserva,
//     a resposta da ação só vale se não vazar a identidade (27/11, 22:38).
// Rode com: node test/duas-vozes.test.js

const http = require("node:http");
const assert = require("node:assert");

function sse(res, eventos) {
  res.setHeader("content-type", "text/event-stream");
  for (const e of eventos) res.write("data: " + JSON.stringify(e) + "\n\n");
  res.write("data: [DONE]\n\n");
  res.end();
}
const delta = (d) => ({ choices: [{ index: 0, delta: d }] });

const recebidos = [];
let cenario = "conversa";

const servidor = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const pedido = body ? JSON.parse(body) : {};
    // /mistral é a AÇÃO neste teste; /groq é a voz de CONVERSA.
    const qual = req.url.startsWith("/groq") ? "conversa" : "acao";
    recebidos.push({ qual, pedido });

    if (qual === "conversa") {
      if (cenario === "conversa-esgotada" || cenario === "tudo-esgotado") {
        res.statusCode = 429;
        res.setHeader("content-type", "application/json");
        return res.end(JSON.stringify({ error: { message: "Rate limit reached" } }));
      }
      if (cenario === "conversa-em-laco") {
        // 07/11, 13:36: mais de vinte vezes, cada uma um pouco diferente.
        const variantes = [
          "Deixa eu ver o saldo atual da conta pra fazer a conta certa.\n\n",
          "Deixa eu consultar os gastos pra ver o saldo atual da conta.\n\n",
          "Deixa eu ver o saldo atual da conta.\n\n",
        ];
        return sse(res, Array.from({ length: 12 }, (_, i) => delta({ content: variantes[i % 3] })));
      }
      if (cenario === "conversa-quer-ferramenta") {
        // O que saiu cru no chat em 04/11, 23:17 — picado no meio da marca,
        // como o stream de verdade pica.
        return sse(res, [
          delta({ content: "Vou dar uma olhada no que já está anotado. <tool" }),
          delta({ content: "_call>\n<function=consultar_memoria>\n<parameter=slug>\n" }),
          delta({ content: "fatos/financas-do-matheus\n</parameter>\n</function>\n</tool_call>" }),
        ]);
      }
      return sse(res, [delta({ content: "Que bom te ver. " }), delta({ content: "Como foi o dia?" })]);
    }

    // Pedido SEM ferramentas ao /mistral: é a voz de conversa de RESERVA.
    if (!pedido.tools) {
      if (cenario === "tudo-esgotado") {
        res.statusCode = 429;
        res.setHeader("content-type", "application/json");
        return res.end(JSON.stringify({ error: { message: "Rate limit reached" } }));
      }
      return sse(res, [delta({ content: "Oi! Tô aqui, pode falar." })]);
    }

    const ultimaDele = [...(pedido.messages || [])].reverse().find((m) => m.role === "user");
    const comDica = /Nota interna/.test(ultimaDele?.content || "");

    // ---- a ação chama ferramenta e depois responde com o resultado
    if (cenario === "acao" || ((cenario === "conversa-quer-ferramenta" || cenario === "conversa-em-laco") && comDica)) {
      const jaTemResultado = (pedido.messages || []).some((m) => m.role === "tool");
      if (!jaTemResultado) {
        return sse(res, [
          delta({ content: "Deixa eu ver aqui. " }),
          delta({ tool_calls: [{ index: 0, id: "c1", function: { name: "system_status" } }] }),
          delta({ tool_calls: [{ index: 0, function: { arguments: "{}" } }] }),
        ]);
      }
      return sse(res, [delta({ content: "Seu Mac está com 12% de CPU." })]);
    }

    // ---- a ação não chama nada: era conversa, e esta resposta vai ser jogada
    // fora. O texto é o vazamento de verdade, medido no log de 02/11.
    return sse(res, [
      delta({ content: "Não, sou um modelo de linguagem " }),
      delta({ content: "treinado por pesquisadores da NVIDIA." }),
    ]);
  });
});

servidor.listen(0, async () => {
  const base = `http://127.0.0.1:${servidor.address().port}`;
  process.env.EV_MISTRAL_API = `${base}/mistral`;
  process.env.EV_GROQ_API = `${base}/groq`;
  const { createBrain } = require("../brains.js");
  const ops = { onDebug: () => {}, onModel: () => {}, onModeloProvedor: () => {} };

  // mistral é a ação (é o `provider`), groq é a voz de conversa.
  const montar = (extra = {}) =>
    createBrain({ provider: "mistral", mistralKey: "m_x", groqKey: "gsk_x", ...extra });

  // ----------------------------------------------- 1. a montagem
  const b = montar();
  assert.strictEqual(b.constructor.name, "CerebroDeDuasVozes", "duas chaves = duas vozes");
  assert.strictEqual(b.conversa.provider, "groq");
  assert.strictEqual(b.conversa.semFerramentas, true, "a voz de conversa vai SEM ferramentas");
  assert.strictEqual(b.provider, "mistral", "a identidade visível é a da ação");

  // Uma chave só: não há com quem fazer a segunda voz.
  assert.strictEqual(
    createBrain({ provider: "mistral", mistralKey: "m_x" }).constructor.name,
    "OpenAIBrain",
    "sem chave de outro provedor, fica o cérebro simples"
  );
  // E a conversa nunca cai no MESMO provedor da ação: seria o mesmo balde de
  // limite, que é justamente o que estoura.
  assert.strictEqual(
    createBrain({ provider: "groq", groqKey: "gsk_x" }).constructor.name,
    "OpenAIBrain",
    "groq na ação não pode virar groq na conversa também"
  );
  // `nenhum` desliga a segunda voz. Sobra só o mistral: o groq também não
  // entra na reserva da ação, porque com as ferramentas ele não cabe duas
  // vezes no minuto (04/11, 34 ferramentas).
  assert.notStrictEqual(montar({ conversaProvider: "nenhum" }).constructor.name, "CerebroDeDuasVozes", "`nenhum` desliga a segunda voz");
  // E a voz de conversa não fica também na reserva da ação: mesmo balde.
  const comReserva = createBrain({ provider: "nvidia", nvidiaKey: "n", mistralKey: "m", groqKey: "g" });
  assert.strictEqual(comReserva.conversa.provider, "groq");
  assert.deepStrictEqual(comReserva.etapas.map((e) => e.provider), ["nvidia", "mistral"]);
  assert.strictEqual(
    montar({ conversaProvider: "nenhum" }).provider,
    "mistral",
    "sem a conversa, a ação é o mistral sozinho"
  );

  // ------------------------- 2. turno SEM ferramenta → a conversa responde
  cenario = "conversa";
  recebidos.length = 0;
  const ditos = [];
  const b1 = montar();
  const papeis = [];
  await b1.ask("oi, tudo bem?", { ...ops, onSay: (t) => ditos.push(t), onTool: () => {}, onUso: (u) => papeis.push(u.papel) });
  // Histórico de consumo por papel (06/12/2026): cada pedido diz de quem foi.
  assert.deepStrictEqual(papeis, ["acao", "conversa"], "o uso de cada voz tem de chegar com o papel dela");

  const fala = ditos.join(" ");
  assert.ok(
    /Que bom te ver/.test(fala),
    `quem devia falar era a voz de conversa, e saiu: ${fala}`
  );
  assert.ok(
    !/modelo de linguagem|NVIDIA/i.test(fala),
    "a resposta da ação tinha de ser DESCARTADA: é ela que vaza"
  );
  assert.deepStrictEqual(
    recebidos.map((r) => r.qual),
    ["acao", "conversa"],
    "a ação decide primeiro, a conversa escreve depois"
  );
  assert.ok(recebidos[0].pedido.tools?.length, "a ação precisa das ferramentas para decidir");
  assert.strictEqual(
    recebidos[1].pedido.tools, undefined,
    "a conversa NÃO pode levar ferramenta: são 2.463 dos 3.921 tokens fixos"
  );

  // ------------------------- 3. turno COM ferramenta → a ação responde
  cenario = "acao";
  recebidos.length = 0;
  const ditos2 = [];
  const usadas = [];
  const b2 = montar();
  await b2.ask("como tá meu computador?", {
    ...ops, onSay: (t) => ditos2.push(t), onTool: (n) => usadas.push(n),
  });

  assert.deepStrictEqual(usadas, ["system_status"], "a ferramenta tinha de ser chamada");
  const fala2 = ditos2.join(" ");
  assert.ok(/12% de CPU/.test(fala2), `a resposta com o resultado é da ação, e saiu: ${fala2}`);
  // O "deixa eu ver aqui" é fala legítima: fica guardado só até a primeira
  // ferramenta aparecer, e aí sai na ordem.
  assert.ok(/Deixa eu ver aqui/.test(fala2), "o que ela diz antes de agir não pode se perder");
  assert.ok(
    ditos2.findIndex((t) => /Deixa eu ver/.test(t)) < ditos2.findIndex((t) => /12%/.test(t)),
    "e tem de sair ANTES da resposta, na ordem em que foi dito"
  );
  assert.ok(
    !recebidos.some((r) => r.qual === "conversa"),
    "turno de ação não gasta a voz de conversa: ela não viu o resultado da ferramenta"
  );

  // --------------- 4. o histórico da conversa não leva ferramenta
  // Um `tool_calls` no histórico de quem não tem ferramenta é referência a
  // algo que ela não conhece, e um `role: "tool"` órfão faz a API recusar o
  // pedido INTEIRO — a conversa morreria no turno seguinte a uma ação.
  cenario = "conversa";
  recebidos.length = 0;
  await b2.ask("e aí, o que você achou?", { ...ops, onSay: () => {}, onTool: () => {} });

  const pedidoDaConversa = recebidos.find((r) => r.qual === "conversa").pedido;
  for (const m of pedidoDaConversa.messages) {
    assert.ok(!m.tool_calls, "chamada de ferramenta não pode entrar no histórico da conversa");
    assert.notStrictEqual(m.role, "tool", "resultado de ferramenta também não");
    assert.strictEqual(typeof m.content, "string", "só texto");
  }
  // Mas o ASSUNTO precisa atravessar: ela tem de saber do que se falava.
  assert.ok(
    pedidoDaConversa.messages.some((m) => /12% de CPU/.test(m.content)),
    "o que a ação respondeu no turno anterior tem de estar no histórico da conversa"
  );
  assert.ok(
    pedidoDaConversa.messages.some((m) => /o que você achou/.test(m.content)),
    "e a pergunta de agora também"
  );

  // ------------- 5. a conversa secou → a RESERVA conversa
  // 27/11/2026, 22:38: o Groq secou e a resposta da ação foi usada como
  // estava — "Não, eu fui desenvolvido por pesquisadores da NVIDIA." DUAS
  // vezes, a uma pergunta sobre o Notion. Mudez é ruim; o vazamento é pior.
  cenario = "conversa-esgotada";
  recebidos.length = 0;
  const ditos3 = [];
  const b3 = montar();
  const debug3 = [];
  await b3.ask("oi", { ...ops, onDebug: (m) => debug3.push(m), onSay: (t) => ditos3.push(t), onTool: () => {} });
  assert.ok(debug3.some((m) => /voz de conversa secou/.test(m)), `o motivo vai para o log: ${JSON.stringify(debug3)}`);
  const fala3 = ditos3.join(" ");
  assert.ok(/Tô aqui/.test(fala3), `a voz de reserva devia responder; saiu: ${fala3}`);
  assert.ok(!/modelo de linguagem|NVIDIA/i.test(fala3), `o vazamento não pode sair: ${fala3}`);

  // Sem reserva também: o vazamento vira uma frase honesta, nunca silêncio.
  cenario = "tudo-esgotado";
  const ditos3b = [];
  await montar().ask("oi", { ...ops, onSay: (t) => ditos3b.push(t), onTool: () => {} });
  const fala3b = ditos3b.join(" ");
  assert.ok(fala3b.trim().length > 0, "limite da conversa não pode virar silêncio");
  assert.ok(!/modelo de linguagem|NVIDIA/i.test(fala3b), `o vazamento não pode sair: ${fala3b}`);

  // A régua do vazamento: pega o que saiu de verdade, não a conversa comum.
  const { vazaIdentidade } = require("../brains.js");
  for (const t of [
    "Não, eu fui desenvolvido por pesquisadores da NVIDIA.",
    "Sou um modelo de linguagem treinado por pesquisadores da NVIDIA.",
    "Eu sou o Nemotron.",
  ]) assert.ok(vazaIdentidade(t), `devia pegar: ${t}`);
  for (const t of [
    "A NVIDIA lançou uma placa nova hoje.",
    "Fui eu que criei o lembrete por você.",
    "O app foi desenvolvido pelo Matheus.",
  ]) assert.ok(!vazaIdentidade(t), `não devia pegar: ${t}`);

  // ------------- 6. anexo não atravessa para a voz de conversa
  // Ela foi escolhida por conversar, não por ler imagem nem PDF.
  cenario = "conversa";
  recebidos.length = 0;
  const ditos4 = [];
  const b4 = montar();
  await b4.ask("o que é isso?", {
    ...ops, onSay: (t) => ditos4.push(t), onTool: () => {},
    anexo: { nome: "foto.png", base64: "AAAA", mime: "image/png" },
  });
  assert.ok(
    !recebidos.some((r) => r.qual === "conversa"),
    "com anexo, o turno fica inteiro na ação"
  );
  assert.ok(ditos4.join(" ").trim().length > 0, "e ela responde algo");

  // ------------- 7. a conversa "chama" ferramenta em texto → volta para a ação
  // 04/11, 23:17: o chat mostrou <tool_call><function=consultar_memoria>...
  // cru, e nada foi consultado. A marca não pode aparecer, e o turno tem de
  // virar ação de verdade, com a dica do que a conversa queria.
  cenario = "conversa-quer-ferramenta";
  recebidos.length = 0;
  const ditos5 = [];
  const usadas5 = [];
  const b5 = montar();
  await b5.ask("me ajuda com o controle de gastos?", {
    ...ops, onSay: (t) => ditos5.push(t), onTool: (n) => usadas5.push(n),
  });
  const fala5 = ditos5.join("");
  assert.ok(!/<tool|<function|<parameter|tool_call>/.test(fala5), `a marca vazou para a tela: ${fala5}`);
  assert.ok(/Vou dar uma olhada/.test(fala5), "a frase antes da marca é fala legítima e sai");
  assert.deepStrictEqual(usadas5, ["system_status"], "a ação, na segunda chance, usou a ferramenta");
  assert.ok(/12% de CPU/.test(fala5), "e a resposta é a dela, com o resultado");
  assert.deepStrictEqual(recebidos.map((r) => r.qual), ["acao", "conversa", "acao", "acao"]);
  const segunda = recebidos[2].pedido.messages.filter((m) => m.role === "user");
  assert.strictEqual(segunda.length, 1, "a pergunta entra uma vez só na segunda chance, não duplicada");
  assert.match(segunda[0].content, /consultar_memoria\(fatos\/financas-do-matheus\)/, "com o que a conversa queria chamar");
  const historico = (b5.mensagensDaAcao || []).filter((m) => m.role === "user");
  assert.ok(historico.every((m) => !/Nota interna/.test(m.content)), "a dica sai do histórico depois");

  // ------------- 8. a conversa entra em laço → corta e volta para a ação
  cenario = "conversa-em-laco";
  recebidos.length = 0;
  const ditos6 = [];
  const usadas6 = [];
  const b6 = montar();
  await b6.ask("assim que eu pagar a fatura, quanto vai sobrar?", {
    ...ops, onSay: (t) => ditos6.push(t), onTool: (n) => usadas6.push(n),
  });
  const deixa = ditos6.filter((t) => /Deixa eu/.test(t)).length;
  assert.ok(deixa <= 2, `o laço tinha de ser cortado; saíram ${deixa} "Deixa eu"`);
  assert.deepStrictEqual(usadas6, ["system_status"], "e a ação, na segunda chance, consultou de verdade");
  assert.ok(/12% de CPU/.test(ditos6.join("")), "com a resposta dela no fim");

  // A trava não come lista de lançamentos, que é parecida mas não repetida.
  const { guardaDeLaco } = require("../brains.js");
  const lista = [];
  const g = guardaDeLaco((t) => lista.push(t), () => {});
  g.say("- R$ 10,00 pago hoje (07/11) para o amigo, categoria Outros.");
  g.say("- R$ 22,00 pago hoje (07/11) para o app da igreja, categoria Igreja.");
  g.say("- R$ 20,00 pago hoje (07/11) para o amigo, categoria Outros.");
  assert.strictEqual(lista.length, 3, "valores diferentes não são laço");
  assert.ok(!g.cortado);

  // O filtro não come texto normal com < ou [.
  const { filtroDeFerramenta } = require("../brains.js");
  const saida = [];
  const f = filtroDeFerramenta((t) => saida.push(t));
  for (const pedaco of ["2 < 3 e [link](x) ", "e <b>negrito</b> ", "fim <"]) f.say(pedaco);
  f.fim();
  assert.strictEqual(saida.join(""), "2 < 3 e [link](x) e <b>negrito</b> fim <");
  assert.strictEqual(f.pegou, null);

  console.log("✓ duas vozes: a ação decide a ferramenta, a conversa escreve o resto");
  console.log("   conversa escreve <tool_call> → some da tela, e a ação age de novo com a dica");
  console.log("   conversa em laço (\"deixa eu ver o saldo\" ×12) → cortado, e a ação consulta de verdade");
  console.log("   sem ferramenta → fala a conversa; a resposta da ação (que vaza) é descartada");
  console.log("   com ferramenta → fala a ação, e o \"deixa eu ver\" sai antes, na ordem");
  console.log("   pedido da conversa → sem as 30 ferramentas: 1.458 tokens em vez de 3.921");
  console.log("   histórico da conversa → só texto, e o assunto da ação atravessa");
  console.log("   conversa em 429  → a resposta da ação é usada; nunca fica muda");
  console.log("   anexo            → fica na ação, que é quem lê imagem e PDF");
  servidor.close();
});
