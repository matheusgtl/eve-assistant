// achaNota.test.js — a rede que lê o cofre e acha a nota de cada pergunta.
//
// 30/11/2026: "existe alguma forma dela ler o cérebro e aprender com ele?".
// A busca antiga comparava 4 letras: "quem é o Marcelo" abria a linha do
// tempo ("marc" de março), e uma página crua do diário que cita o nome vinte
// vezes passava na frente da nota que resume a pessoa. Aqui, num cofre
// FALSO (pessoa inventada): BM25 com raiz de 5 letras, a rede treinada com as
// próprias notas, o peso menor da página crua, e a trava contra conversa à toa.
// O número com as perguntas dele sai de scripts/medir-busca.js (dados reais,
// fora do repositório).
// Rode com: node test/achaNota.test.js

const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { AchaNota, palavrasDe } = require("../achaNota.js");
const { Memoria } = require("../memoria.js");

const nota = (quando, corpo) => `---\nquando: ${quando}\natualizado: 2026-11-30\ntags: [fato]\n---\n\n${corpo}\n`;

(async () => {
  const cofre = fs.mkdtempSync(path.join(os.tmpdir(), "ev-acha-"));
  try {
    const memoria = new Memoria({ pasta: cofre, onDebug: () => {} });
    await memoria.preparar();
    const escrever = (rel, texto) => {
      fs.mkdirSync(path.dirname(path.join(cofre, rel)), { recursive: true });
      fs.writeFileSync(path.join(cofre, rel), texto);
    };
    escrever("fatos/amigos.md", nota("ele citar um amigo (Marcelo, Bruno) ou perguntar quem é alguém",
      "# Amigos\n\n- **Marcelo** — o melhor amigo; saem todo sábado para conversar.\n- **Bruno** — amigo da escola, toca bateria."));
    escrever("fatos/linha-do-tempo.md", nota("ele perguntar o que aconteceu num mês (janeiro, março, junho)",
      "# Linha do tempo\n\n- Março: mudou de apartamento.\n- Junho: fez 21 anos e comprou um perfume."));
    escrever("fatos/carros.md", nota("ele perguntar de carros, o carro que quer ter ou o posto",
      "# Carros\n\n- Sonha com um Skyline importado.\n- Vai ao posto toda quinta com o grupo.\n- Gosta de turbina e de arrancada."));
    escrever("fatos/igreja.md", nota("ele falar de igreja, culto, louvor ou fé",
      "# Igreja\n\n- O culto é domingo às 19h.\n- Toca baixo no louvor.\n- A fé é o centro da vida dele."));
    escrever("fatos/financas.md", nota("ele falar de dinheiro, salário, fatura ou quanto sobra",
      "# Finanças\n\n- Recebe dia 5 e dia 20.\n- Separa o dízimo assim que o salário cai."));
    // Uma página crua do diário que cita o Marcelo várias vezes.
    escrever("notion/paginas/nota-12-03-aaaa1111.md",
      "---\nquando: ele perguntar sobre \"12/03\" (do Notion dele)\nnotion_id: x\nnotion_editado: 2026-03-12T10:00:00.000Z\n---\n\n# 12/03\n\n" +
        "*Copiada do Notion dele.*\n\nSaí com o Marcelo de novo. O Marcelo pediu um lanche, o Marcelo dirigiu, conversei com o Marcelo até tarde. " +
        "Depois o Marcelo me deixou em casa.\n\n## Anotações\n\n*O que vocês anotarem aqui fica.*\n");

    // ------------------------------------------------ 1. o que a rede aprende
    const notas = await memoria.notasParaRede();
    const nomes = notas.map((n) => n.nome);
    assert.ok(nomes.includes("fatos/amigos") && nomes.includes("notion/paginas/nota-12-03-aaaa1111"), `as notas e as páginas com texto: ${nomes}`);
    let cedeu = 0;
    const acha = await new AchaNota(notas).treinar({ ceder: async () => cedeu++, lote: 50 });
    assert.ok(acha.pronta && acha.dados.length > 30, `treinou com ${acha.dados.length} exemplos`);
    assert.ok(cedeu > 0, "o treino cede a vez em pedaços (não trava a janela do app)");

    // ------------------------------------------------ 2. acha a nota certa
    const primeira = (q) => acha.achar(q, { maximo: 1 })[0]?.nome;
    assert.strictEqual(primeira("quem é o marcelo?"), "fatos/amigos", "Marcelo não é março, e a nota que resume vence a página crua");
    assert.strictEqual(primeira("o que aconteceu em março"), "fatos/linha-do-tempo");
    assert.strictEqual(primeira("qual carro eu quero ter"), "fatos/carros");
    assert.strictEqual(primeira("me fala da minha fé"), "fatos/igreja", "\"fé\" (2 letras) conta");
    assert.strictEqual(primeira("quando cai meu salário"), "fatos/financas");
    assert.deepStrictEqual(palavrasDe("oq vc sabe do intra?"), ["intra"], "as palavras vazias, curtas ou não, saem");
    // A rede sozinha também aprendeu (não é só a palavra igual).
    const soRede = (q) => acha.achar(q, { maximo: 1, pesoRede: 1 })[0]?.nome;
    assert.strictEqual(soRede("quem toca bateria"), "fatos/amigos", "a rede leu o corpo da nota");
    // Sempre o mesmo resultado (rng semeado).
    const outra = await new AchaNota(notas).treinar();
    assert.deepStrictEqual(outra.achar("quem é o bruno", { maximo: 3 }).map((n) => n.nome), acha.achar("quem é o bruno", { maximo: 3 }).map((n) => n.nome));

    // ------------------------------------------------ 3. ligada na memória, com a trava
    memoria.usarRede(acha);
    const abertas = await memoria.relevantes("quem é o Marcelo?");
    assert.strictEqual(abertas[0]?.nome, "fatos/amigos", `a memória abre a nota pela rede: ${abertas.map((n) => n.nome)}`);
    assert.match(abertas[0].conteudo, /melhor amigo/, "com o texto da nota");
    for (const q of ["oi, tudo bem?", "valeu", "kkkkk", "bom dia", "que horas são?", "me conta uma piada", "beleza, pode ser"]) {
      assert.deepStrictEqual(await memoria.relevantes(q), [], `conversa à toa não abre nada: ${q}`);
    }
    // A guarda de nota parecida (soIndice) continua na busca por raiz.
    assert.ok(Array.isArray(await memoria.relevantes("amigos", { soIndice: true })));
    memoria.usarRede(null);

    console.log("✓ achaNota: a rede lê o cofre e acha a nota (Marcelo ≠ março, resumo antes do diário, \"fé\" conta); conversa à toa não abre nada");
  } catch (err) {
    console.error("✗", err);
    process.exitCode = 1;
  } finally {
    fs.rmSync(cofre, { recursive: true, force: true });
  }
})();
