// medir-busca.js — a busca de notas contra perguntas dele, antes de mudar pesos.
//
// Compara a busca antiga (memoria.relevantes, raiz de 4 letras), o BM25, a
// rede sozinha e as duas somadas (achaNota.js), no cofre de verdade. As
// perguntas ficam em ~/Library/Application Support/E.V.E/avaliacao-busca.json
// (dados dele: fora do repositório). Acerta se uma nota aceita vier entre as
// 2 primeiras (o que o prompt abre).
// Rode com: node scripts/medir-busca.js

"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Memoria } = require("../memoria.js");
const { AchaNota } = require("../achaNota.js");

(async () => {
  const arquivo = path.join(os.homedir(), "Library/Application Support/E.V.E/avaliacao-busca.json");
  const { perguntas } = JSON.parse(fs.readFileSync(arquivo, "utf8"));
  const memoria = new Memoria({ onDebug: () => {} });
  const notas = await memoria.notasParaRede();
  const inicio = Date.now();
  const acha = await new AchaNota(notas).treinar();
  console.log(`${notas.length} notas, ${acha.dados.length} exemplos, treino em ${Date.now() - inicio} ms`);

  const medir = async (nome, buscar) => {
    let em1 = 0, em2 = 0;
    const erros = [];
    for (const [q, aceitas] of perguntas) {
      const achadas = await buscar(q);
      if (aceitas.includes(achadas[0])) em1++;
      if (achadas.slice(0, 2).some((n) => aceitas.includes(n))) em2++;
      else erros.push(`   ${q} → ${achadas.slice(0, 2).join(", ") || "(nada)"}`);
    }
    console.log(`${nome.padEnd(30)} 1ª: ${em1}/${perguntas.length}   entre as 2: ${em2}/${perguntas.length}`);
    if (process.argv.includes("--erros")) console.log(erros.join("\n"));
  };

  await medir("antiga (raiz de 4)", async (q) => (await memoria.relevantes(q, { maximo: 2, orcamento: 1e9 })).map((n) => n.nome));
  memoria.usarRede(acha);
  await medir("nova, com a trava", async (q) => (await memoria.relevantes(q, { maximo: 2, orcamento: 1e9 })).map((n) => n.nome));
  const toa = ["oi", "oi tudo bem?", "bom dia", "obrigado", "valeu", "kkkkk", "beleza, pode ser", "tá bom", "que horas são?", "me conta uma piada", "como está o tempo hoje?"];
  const abriu = [];
  for (const q of toa) {
    const r = await memoria.relevantes(q, { maximo: 2 });
    if (r.length) abriu.push(`${q} → ${r.map((n) => n.nome).join(", ")}`);
  }
  console.log(`conversa à toa que abriu nota: ${abriu.length}/${toa.length}${abriu.length ? "\n   " + abriu.join("\n   ") : ""}`);
  memoria.usarRede(null);
  const crua = process.argv.find((a) => a.startsWith("--crua="));
  for (const pesoCrua of crua ? [Number(crua.split("=")[1])] : [1, 0.55, 0.35]) {
    for (const peso of [0, 0.2, 0.35, 0.5, 1]) {
      const nome = (peso === 0 ? "bm25" : peso === 1 ? "rede" : `bm25 + rede ${peso}`) + ` · crua ${pesoCrua}`;
      await medir(nome, async (q) => acha.achar(q, { pesoRede: peso, pesoCrua, maximo: 2 }).map((n) => n.nome));
    }
  }
})();
