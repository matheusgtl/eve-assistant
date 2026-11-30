// perguntas.test.js — as perguntas dela (perguntas.js), a chuva (clima.js) e o
// leitor de pedido de lembrete (lembretes.js). Sem rede, sem Electron.
// Rode com: node test/perguntas.test.js

const assert = require("node:assert");
const { PERGUNTAS, proximaPergunta, lerResposta, notaParaAgente, DE_NOVO_EM } = require("../perguntas.js");
const { proximaChuva } = require("../clima.js");
const { pedidoDeLembrete, naSegundaPessoa } = require("../lembretes.js");

let ok = 0;
const teste = (nome, fn) => {
  fn();
  ok++;
  console.log("  ✓", nome);
};

const t0 = new Date(2026, 10, 30, 20, 0).getTime();

console.log("perguntas");

teste("começa pelo que liga um sentido (ajuste) e depois quer te conhecer", () => {
  assert.strictEqual(proximaPergunta({}, {}, t0).id, "cidade");
  assert.strictEqual(proximaPergunta({ cidade: "X" }, {}, t0).id, "orcamento");
  assert.strictEqual(proximaPergunta({ cidade: "X", orcamentoMensal: 2000, expediente: { de: 8, ate: 17 } }, {}, t0).tipo, "conhecer");
});

teste("pergunta sem resposta volta só depois de uns dias; respondida ou pulada nunca", () => {
  assert.strictEqual(proximaPergunta({}, { cidade: { em: t0 } }, t0 + 1000).id, "orcamento");
  assert.strictEqual(proximaPergunta({}, { cidade: { em: t0 } }, t0 + DE_NOVO_EM + 1).id, "cidade");
  const todas = Object.fromEntries(PERGUNTAS.map((p) => [p.id, { em: t0, respondida: true }]));
  assert.strictEqual(proximaPergunta({}, todas, t0 + 99 * DE_NOVO_EM), null);
  assert.strictEqual(proximaPergunta({}, { cidade: { em: t0, pulada: true } }, t0 + 99 * DE_NOVO_EM).id, "orcamento");
});

teste("lê o orçamento em reais, com 'mil' e com R$", () => {
  assert.strictEqual(lerResposta("orcamento", "uns 2000").ajuste.orcamentoMensal, 2000);
  assert.strictEqual(lerResposta("orcamento", "R$ 2.500,00 por mês").ajuste.orcamentoMensal, 2500);
  assert.strictEqual(lerResposta("orcamento", "3 mil").ajuste.orcamentoMensal, 3000);
  assert.match(lerResposta("orcamento", "1500").frase, /1\.500,00 por mês/);
  assert.strictEqual(lerResposta("orcamento", "não sei bem, depende do mês"), null, "sem número: agentes");
  assert.strictEqual(lerResposta("orcamento", "10"), null, "valor sem sentido não vira limite");
});

teste("lê o expediente: 'das 8 às 17', '9h-18h', 'das 8 às 5'", () => {
  assert.deepStrictEqual(lerResposta("expediente", "das 8 às 17").ajuste.expediente, { de: 8, ate: 17 });
  assert.deepStrictEqual(lerResposta("expediente", "9h-18h").ajuste.expediente, { de: 9, ate: 18 });
  assert.deepStrictEqual(lerResposta("expediente", "das 8 às 5").ajuste.expediente, { de: 8, ate: 17 });
  assert.deepStrictEqual(lerResposta("expediente", "das 7:30 às 16h30").ajuste.expediente, { de: 7.5, ate: 16.5 });
  assert.strictEqual(lerResposta("expediente", "depende do dia"), null);
});

teste("cidade: tira o 'moro em' e deixa a confirmação para a previsão", () => {
  assert.strictEqual(lerResposta("cidade", "Moro em Londrina.").cidade, "Londrina");
  assert.strictEqual(lerResposta("cidade", "estou em São José dos Pinhais").cidade, "São José dos Pinhais");
  assert.strictEqual(lerResposta("cidade", "é uma longa história, morei em vários lugares e agora estou aqui de passagem"), null);
});

teste("cidade como ele respondeu de verdade: 'eu sou de londrina - paraná' (30/11/2026, 20:48)", () => {
  assert.deepStrictEqual(lerResposta("cidade", "eu sou de londrina - paraná"), { cidade: "londrina", estado: "paraná" });
  assert.deepStrictEqual(lerResposta("cidade", "moro em Curitiba, PR"), { cidade: "Curitiba", estado: "PR" });
  assert.deepStrictEqual(lerResposta("cidade", "sou de São José (SC)"), { cidade: "São José", estado: "SC" });
  assert.deepStrictEqual(lerResposta("cidade", "aqui é Maringá"), { cidade: "Maringá" });
  assert.deepStrictEqual(lerResposta("cidade", "Londrina"), { cidade: "Londrina" });
});

teste("entre cidades de mesmo nome, vale o estado que ele disse (nome ou sigla)", () => {
  const { escolherCidade } = require("../clima.js");
  const achados = [
    { name: "São José", admin1: "Santa Catarina", country: "Brasil", latitude: -27.6, longitude: -48.6 },
    { name: "São José", admin1: "Paraná", country: "Brasil", latitude: -25.5, longitude: -49.2 },
  ];
  assert.strictEqual(escolherCidade(achados, "PR").regiao, "Paraná");
  assert.strictEqual(escolherCidade(achados, "paraná").regiao, "Paraná");
  assert.strictEqual(escolherCidade(achados, "").regiao, "Santa Catarina", "sem estado: o primeiro");
  assert.strictEqual(escolherCidade([], "PR"), null);
});

teste("'prefiro não dizer' não insiste; pergunta de conhecer vai para os agentes com nota", () => {
  assert.deepStrictEqual(lerResposta("orcamento", "prefiro não dizer"), { pular: true });
  assert.deepStrictEqual(lerResposta("hobby", "não quero falar disso"), { pular: true });
  assert.strictEqual(lerResposta("hobby", "jogar bola"), null);
  const nota = notaParaAgente("hobby", "jogar bola");
  assert.match(nota, /Anote na memória/);
  assert.match(nota, /jogar bola$/);
});

console.log("chuva");

const hora = (h) => Math.floor(new Date(2026, 10, 30, h).getTime() / 1000);
const dados = (chances, mms) => ({
  hourly: { time: [hora(20), hora(21), hora(22), hora(23), hora(24)], precipitation_probability: chances, precipitation: mms },
});

teste("acha a primeira hora com chuva de verdade (chance e milímetros)", () => {
  const c = proximaChuva(dados([10, 40, 80, 90, 90], [0, 0.1, 1.2, 2, 2]), t0);
  assert.strictEqual(c.emMin, 120);
  assert.strictEqual(c.chance, 80);
});

teste("chance alta sem milímetro, ou garoa, não é aviso; chuva agora é emMin 0", () => {
  assert.strictEqual(proximaChuva(dados([90, 90, 90, 90, 90], [0, 0.1, 0.2, 0, 0]), t0), null);
  assert.strictEqual(proximaChuva(dados([70, 0, 0, 0, 0], [1, 0, 0, 0, 0]), t0 + 20 * 60_000).emMin, 0);
  assert.strictEqual(proximaChuva(null, t0), null);
});

console.log("pedido de lembrete");

const agora = new Date(2026, 10, 30, 20, 0);
const CASOS = [
  ["me avisa daqui 5 minutos para eu tomar meu remédio", "Tomar meu remédio", new Date(2026, 10, 30, 20, 5)],
  ["me lembra de comprar pão amanhã às 9", "Comprar pão", new Date(2026, 11, 1, 9, 0)],
  ["Sexta, me lembra de ligar pro João às 15h30", "Ligar pro João", new Date(2026, 11, 1, 15, 30)],
  ["me lembra de pagar a fatura na segunda às 8 da noite", "Pagar a fatura", new Date(2026, 11, 7, 20, 0)],
  ["me lembra em meia hora de tirar a roupa da máquina", "Tirar a roupa da máquina", new Date(2026, 10, 30, 20, 30)],
  ["me lembra de comprar 2 pães amanhã", "Comprar 2 pães", new Date(2026, 11, 1, 9, 0)],
  ["lembrete: reunião dia 5 de dezembro às 10h", "Reunião", new Date(2026, 11, 5, 10, 0)],
  ["coloca um alarme para as 6h", "Lembrete", new Date(2026, 11, 1, 6, 0)],
  ["me lembra às 19:45 de ligar pra minha mãe", "Ligar pra minha mãe", new Date(2026, 11, 1, 19, 45)],
  ["me lembra de cancelar o netflix amanhã", "Cancelar o netflix", new Date(2026, 11, 1, 9, 0)],
];
for (const [frase, texto, quando] of CASOS) {
  teste(`"${frase}"`, () => {
    const p = pedidoDeLembrete(frase, agora);
    assert.ok(p, "devia entender");
    assert.strictEqual(p.texto, texto);
    assert.strictEqual(p.quando.getTime(), quando.getTime(), p.quando.toString());
  });
}

const NAO = [
  "me lembra que eu gosto de café", "me avisa quando acabar o download", "me lembra dia 25 de comprar presente",
  "me lembra todo dia às 8 de beber água", "cancela o lembrete do pão", "lembrete cancela o lembrete de amanhã",
  "me lembra amanhã de abrir o spotify e manda oi pro joão", "coloca no calendário amanhã às 10",
  "me lembra às 25h de dormir", "abre o spotify amanhã às 9",
];
for (const frase of NAO) {
  teste(`não é dela: "${frase}"`, () => assert.strictEqual(pedidoDeLembrete(frase, agora), null));
}

teste("a resposta fala com ele: 'meu' vira 'seu'", () => {
  assert.strictEqual(naSegundaPessoa("tomar meu remédio e ligar pra minha mãe"), "tomar seu remédio e ligar pra sua mãe");
});

console.log(`\nperguntas: ${ok} verificações passaram`);
