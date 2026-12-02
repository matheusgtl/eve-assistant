// lancamento.test.js — o livro de gastos é do que JÁ aconteceu.
//
// Caso de 01/12/2026, 22:25 (valores trocados por fictícios): ele contou o
// salário novo, o vale por dia trabalhado e "desconto de 3 da taxa fixa
// mensal". Ela lançou o salário como Entrada (nem tinha caído), "vale x 3
// dias" de Alimentação e "Taxa fixa 3% do salário".
// Rode com: node test/lancamento.test.js
const assert = require("node:assert");
const { lancamentoSemFato } = require("../gastos.js");

const MUDOU =
  "estou muito feliz, obrigado. agora sou analista. " +
  "meu salário mudou para 1500 + o vale alimentação de 20,00 reais por dia trabalhado, desconto de 3 da taxa fixa mensal.";

// 1. Os três lançamentos do log são recusados.
assert.match(lancamentoSemFato({ valor: 1500, descricao: "Salário novo", categoria: "Entrada" }, MUDOU), /CAIU/);
assert.match(lancamentoSemFato({ valor: 60, descricao: "Vale-alimentação - 20,00 x 3 dias", categoria: "Alimentação" }, MUDOU), /MUDANÇA/);
assert.match(lancamentoSemFato({ valor: 45, descricao: "Taxa fixa 3% do salário", categoria: "Assinaturas" }, MUDOU), /MUDANÇA/);

// 2. O salário que caiu continua entrando (frases como as de novembro).
for (const p of ["recebi 500 desse ultimo pagamento, caiu ontem", "recebei meu pagamento", "caiu o salário"]) {
  assert.strictEqual(lancamentoSemFato({ valor: 500, descricao: "1ª parcela do salário", categoria: "Entrada" }, p), null, p);
}
// "sim" responde a uma pergunta dela: o pedido anterior vai junto (main.js).
assert.strictEqual(lancamentoSemFato({ valor: 500, descricao: "parcela do salário", categoria: "Entrada" }, "o salário caiu\nsim"), null);

// 3. Gasto comum, fatura que mudou e saldo seguem livres.
assert.strictEqual(lancamentoSemFato({ valor: 30, descricao: "iFood", categoria: "Alimentação" }, "gastei 30 no ifood"), null);
assert.strictEqual(lancamentoSemFato({ valor: 300, descricao: "Fatura do cartão", categoria: "A pagar" }, "minha fatura mudou, agora está em 300"), null);
assert.strictEqual(lancamentoSemFato({ valor: 90, descricao: "saldo", categoria: "Saldo" }, "agora sou rico, tenho 90 na conta"), null);
// Mudança contada junto com um gasto feito: o gasto passa.
assert.strictEqual(lancamentoSemFato({ valor: 50, descricao: "almoço de comemoração", categoria: "Alimentação" }, "fui efetivado e paguei um almoço de 50"), null);

// 4. Sem o pedido (chamada direta, testes antigos): nada a conferir.
assert.strictEqual(lancamentoSemFato({ valor: 1500, descricao: "Salário", categoria: "Entrada" }, ""), null);

console.log("✓ lancamento: mudança de salário não vira lançamento; o que caiu entra");
