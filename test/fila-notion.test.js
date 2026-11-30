// fila-notion.test.js — o código conta o que ela leu do Notion e diz a próxima.
//
// 29/11/2026, 23:25: no /conhecer-matheus ela releu as mesmas ~20 pastas ("📁",
// que listavam as páginas de dentro só por id) cinco, seis vezes, por
// consultar_memoria, read_file e cópia em /tmp. A nota de progresso DELA dizia
// "90 páginas lidas"; tinham sido 7 páginas de verdade e nenhum fato anotado.
// Aqui: a pasta liga às páginas de dentro, o mapa põe as pastas no fim, e a
// fila conta, aponta a próxima, avisa quem relê e lembra de anotar.
// Tudo com um Notion FALSO (objeto) e um cofre temporário.
// Rode com: node test/fila-notion.test.js

const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { Memoria } = require("../memoria.js");
const { copiarNotion, MAPA } = require("../notionCofre.js");
const { FilaDoNotion, ARQUIVO } = require("../filaDoNotion.js");

const id = (n) => `416ea19b-9a64-80${String(n).padStart(2, "0")}-87ba-e6811db6e${String(n).padStart(3, "0")}`;
const PASTA = "421ea19b-9a64-806b-8931-d30557ac0999";

(async () => {
  const cofre = fs.mkdtempSync(path.join(os.tmpdir(), "ev-fila-"));
  try {
    const memoria = new Memoria({ pasta: cofre, onDebug: () => {} });
    await memoria.preparar();

    // Uma pasta "📁" (base) com 3 dias dentro, e 6 páginas soltas.
    const dias = [1, 2, 3].map((n) => ({ id: id(n), titulo: `0${n}/11`, tipo: "página", editado: "2026-11-20T10:00:00.000Z", base: PASTA }));
    const soltas = [4, 5, 6, 7, 8, 9].map((n) => ({ id: id(n), titulo: `Página ${n}`, tipo: "página", editado: "2026-11-20T10:00:00.000Z" }));
    const itens = [{ id: PASTA, titulo: "📁", tipo: "base", editado: "2026-11-20T10:00:00.000Z" }, ...dias, ...soltas];
    const notion = {
      todas: async () => itens,
      ler: async (qual) =>
        qual === PASTA
          ? { texto: dias.map((d) => `- **${d.titulo}** (id ${d.id})`).join("\n") }
          : { texto: `Conteúdo de ${itens.find((i) => i.id === qual).titulo}: ele gosta de relógios.` },
    };
    await copiarNotion({ notion, memoria, pausa: 0 });

    // ------------------------------------------------ 1. a pasta liga às páginas
    const arquivos = fs.readdirSync(path.join(cofre, "notion", "paginas"));
    const notaDaPasta = arquivos.find((f) => f.startsWith("base-"));
    const pasta = fs.readFileSync(path.join(cofre, "notion", "paginas", notaDaPasta), "utf8");
    assert.ok(!/\(id /.test(pasta), "a pasta não lista mais as páginas por id");
    const links = [...pasta.matchAll(/\[\[(notion\/paginas\/[^\]]+)\]\]/g)].map((m) => m[1]);
    assert.strictEqual(links.length, 3, `a pasta liga às 3 páginas de dentro: ${pasta}`);
    for (const l of links) assert.ok(fs.existsSync(path.join(cofre, l + ".md")), `o link aponta para nota que existe: ${l}`);
    const mapa = fs.readFileSync(path.join(cofre, MAPA + ".md"), "utf8");
    assert.ok(mapa.indexOf("## Pastas") > mapa.indexOf("Página 4"), "as pastas vão para o fim do mapa");

    // ------------------------------------------------ 2. a fila conta e aponta a próxima
    const doMapa = await memoria.consultar("notion/mapa-do-notion");
    assert.strictEqual(doMapa.leitura.lidas, "0 de 9 páginas", "o mapa diz onde a leitura está (as pastas não contam)");
    const primeira = doMapa.leitura.proxima.split(" ")[0];
    const r1 = await memoria.consultar(primeira);
    assert.match(r1.conteudo, /relógios/);
    assert.strictEqual(r1.leitura.lidas, "1 de 9 páginas");
    assert.ok(r1.leitura.proxima && !r1.leitura.proxima.startsWith(primeira), "a próxima é outra");

    // Reler logo depois: aviso, sem o texto inteiro, com a próxima.
    const relida = await memoria.consultar(primeira);
    assert.ok(relida.relida, "releitura é marcada");
    assert.match(relida.aviso, /já leu esta/);
    assert.match(relida.aviso, /a próxima que falta é notion\/paginas\//);
    assert.strictEqual(relida.leitura.lidas, "1 de 9 páginas", "reler não conta de novo");

    // A pasta: aviso de que só lista as páginas.
    const daPasta = await memoria.consultar(`notion/paginas/${notaDaPasta.replace(/\.md$/, "")}`);
    assert.match(daPasta.aviso, /é uma pasta/);
    assert.strictEqual(daPasta.leitura.lidas, "1 de 9 páginas", "a pasta não conta como página lida");

    // ------------------------------------------------ 3. o lembrete de anotar
    let r = null;
    for (let i = 0; i < 4; i++) r = await memoria.consultar(r?.leitura?.proxima?.split(" ")[0] || (await memoria.consultar("notion/mapa-do-notion")).leitura.proxima.split(" ")[0]);
    assert.strictEqual(r.leitura.lidas, "5 de 9 páginas");
    assert.match(r.lembrete || "", /sem anotar nenhum fato/, "5 páginas sem nota: lembra de anotar");
    await memoria.anotar({ nome: "fatos/notion-gostos", quando: "ele perguntar dos gostos dele", conteudo: "# Gostos\n\nGosta de relógios." });
    const depoisDeAnotar = await memoria.consultar(r.leitura.proxima.split(" ")[0]);
    assert.ok(!depoisDeAnotar.lembrete, "anotou um fato: o lembrete some");

    // ------------------------------------------------ 4. read_file passa pela fila
    const { runTool, configurar } = require("../tools.js");
    configurar({ memoria });
    const porArquivo = JSON.parse(await runTool("read_file", { filepath: path.join(cofre, primeira + ".md") }));
    assert.ok(porArquivo.relida, `read_file de página do cofre também é releitura: ${JSON.stringify(porArquivo).slice(0, 200)}`);

    // ------------------------------------------------ 5. o "Continua" de outro dia
    assert.ok(fs.existsSync(path.join(cofre, ARQUIVO)), "o que foi lido fica no cofre");
    const outroDia = new Memoria({ pasta: cofre, onDebug: () => {} });
    assert.strictEqual((await outroDia.consultar("notion/mapa-do-notion")).leitura.lidas, "6 de 9 páginas", "abre de novo e continua de onde parou");
    // Recopiar sem o Notion mudar nada (30/11, 14:08: o esquema 3 reescreveu
    // as 165 notas no meio da leitura) não devolve página para a fila.
    const arquivoDaPrimeira = path.join(cofre, primeira + ".md");
    const futuro = new Date(Date.now() + 60_000);
    fs.utimesSync(arquivoDaPrimeira, futuro, futuro);
    assert.strictEqual(new FilaDoNotion(cofre).estado().lidas, "6 de 9 páginas", "reescrever o arquivo não é a página mudar");
    // O Notion editou a página depois de lida: volta a faltar.
    fs.writeFileSync(arquivoDaPrimeira, fs.readFileSync(arquivoDaPrimeira, "utf8").replace(/^notion_editado: .*$/m, "notion_editado: 2026-12-01T10:00:00.000Z"));
    assert.strictEqual(new FilaDoNotion(cofre).estado().lidas, "5 de 9 páginas", "a página que mudou no Notion volta a faltar");

    // ------------------------------------------------ 6. página que é só índice não abre sozinha
    // 30/11/2026: "o que eu fiz em junho" abria "Junho - 26", que só tem um link.
    fs.writeFileSync(path.join(cofre, "notion", "paginas", "2026-junho-26-4cab4e3d.md"),
      "---\nquando: ele perguntar sobre \"Junho - 26\" (do Notion dele)\nnotion_id: x\n---\n\n# Junho - 26\n\n*Copiada do Notion dele (página).*\n\n🗂 base: 📁 → [[notion/paginas/base-x]]\n\n## Anotações\n\n*O que vocês anotarem aqui fica.*\n");
    await memoria.anotar({ nome: "fatos/linha-do-tempo", quando: "ele perguntar o que aconteceu num mês (junho, julho)", conteudo: "# Linha\n\n- Junho: fez 21 anos." });
    const junho = await memoria.relevantes("o que eu fiz em junho", { maximo: 2 });
    assert.ok(!junho.some((n) => n.nome.includes("junho-26")), `a página só de link não abre: ${junho.map((n) => n.nome)}`);
    assert.strictEqual(junho[0]?.nome, "fatos/linha-do-tempo", "a nota de fatos abre no lugar dela");

    console.log("✓ fila do notion: a pasta liga às páginas; o código conta as lidas, aponta a próxima, avisa a releitura (até por read_file) e lembra de anotar");
  } catch (err) {
    console.error("✗", err);
    process.exitCode = 1;
  } finally {
    fs.rmSync(cofre, { recursive: true, force: true });
  }
})();
