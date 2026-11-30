// notion-cofre.test.js — o Notion dele copiado para o cofre pelo código.
//
// 29/11/2026, 17:06: "leia tudo do meu notion e anote no cérebro". Ela leu 13
// de 100 páginas, uma por chamada, os passos acabaram, nada foi anotado e ela
// disse "Já li tudo". Agora quem copia é o código (notionCofre.js), contra um
// Notion FALSO aqui: sem rede, sem chave nem página de verdade.
// Também confere as duas correções de honestidade do mesmo log: o resumo do
// limite em segunda pessoa e o "li tudo" depois de parar no meio.
// Rode com: node test/notion-cofre.test.js

const assert = require("node:assert");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const CHAVE = "ntn_teste_falsa_do_cofre";
const cofre = fs.mkdtempSync(path.join(os.tmpdir(), "ev-notion-cofre-"));
const txt = (t) => [{ plain_text: t }];
// Como os ids de verdade: o COMEÇO é igual para páginas criadas juntas (29/11:
// 13 páginas dele começam com 27fea19b), o fim é que muda.
const id = (n) => `27fea19b-9a64-80fd-8fac-${String(n).padStart(12, "0")}`;
const BASE_DIARIO = "254ea19b-9a64-8070-93bb-f9807d87121e";

// 120 páginas: o /search devolve 100 de cada vez, a cópia tem de seguir o cursor.
const editado = new Map();
// 3 e 4: o mesmo título (no Notion dele, vários "📁" e "(sem título)"); 5 e 6:
// entradas da base Diário, com a data como título.
const titulos = { 0: "Meus dias de novembro", 1: "Ficha do carro", 2: "Rascunho vazio", 3: "📁", 4: "📁", 5: "01/04", 6: "10/04" };
const PAGINAS = Array.from({ length: 120 }, (_, i) => ({ n: i, titulo: titulos[i] || `Página ${i}`, base: i === 5 || i === 6 ? BASE_DIARIO : undefined }));
for (const p of PAGINAS) editado.set(id(p.n), "2026-11-20T10:00:00.000Z");
const leituras = [];

const servidor = http.createServer((req, res) => {
  let corpo = "";
  req.on("data", (c) => (corpo += c));
  req.on("end", () => {
    const json = (status, d) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(d));
    };
    if (req.headers.authorization !== `Bearer ${CHAVE}`) return json(401, { code: "unauthorized", message: "API token is invalid." });
    const u = req.url;
    if (u === "/v1/search") {
      const pedido = JSON.parse(corpo || "{}");
      const de = pedido.start_cursor ? Number(pedido.start_cursor) : 0;
      const fatia = PAGINAS.slice(de, de + 100);
      return json(200, {
        has_more: de + 100 < PAGINAS.length,
        next_cursor: de + 100 < PAGINAS.length ? String(de + 100) : null,
        results: [
          ...fatia.map((p) => ({
            object: "page", id: id(p.n), url: `https://www.notion.so/${p.n}`, last_edited_time: editado.get(id(p.n)),
            parent: p.base ? { type: "database_id", database_id: p.base } : { type: "workspace" },
            properties: { Nome: { type: "title", title: txt(p.titulo) } },
          })),
          // A base também aparece na busca, com o título dela.
          ...(de === 0 ? [{ object: "database", id: BASE_DIARIO, url: "https://www.notion.so/diario", last_edited_time: "2026-11-20T10:00:00.000Z", title: txt("Diário") }] : []),
        ],
      });
    }
    if (u === `/v1/pages/${BASE_DIARIO}`) return json(400, { code: "validation_error", message: "is a database" });
    if (u === `/v1/databases/${BASE_DIARIO}`) return json(200, { id: BASE_DIARIO, title: txt("Diário"), url: "https://www.notion.so/diario" });
    if (u === `/v1/databases/${BASE_DIARIO}/query`) return json(200, { has_more: false, results: [] });
    const pg = u.match(/^\/v1\/pages\/([\w-]+)$/);
    if (pg) {
      leituras.push(pg[1]);
      const p = PAGINAS.find((x) => id(x.n) === pg[1]);
      const props = { Nome: { type: "title", title: txt(p.titulo) } };
      // Linha de base: o que importa está nas propriedades, o corpo é vazio.
      if (p.n === 1) Object.assign(props, { Modelo: { type: "rich_text", rich_text: txt("Civic 2012") }, Status: { type: "status", status: { name: "quero ter" } } });
      return json(200, { id: pg[1], url: `https://www.notion.so/${p.n}`, properties: props });
    }
    const bl = u.match(/^\/v1\/blocks\/([\w-]+)\/children/);
    if (bl) {
      const p = PAGINAS.find((x) => id(x.n) === bl[1]);
      if (!p || p.n === 1 || p.n === 2) return json(200, { has_more: false, results: [] });
      const linhas =
        p.n === 0
          ? ["Fui ao encontro do Midnight Racers no sábado.", "Comecei a estudar redes neurais.", "senha do wifi: Qz7kTeste!42"]
          : [`Conteúdo da página ${p.n}.`];
      return json(200, { has_more: false, results: linhas.map((t, i) => ({ id: `b${i}`, type: "paragraph", paragraph: { rich_text: txt(t) } })) });
    }
    return json(404, { code: "object_not_found", message: "Could not find" });
  });
});

servidor.listen(0, async () => {
  try {
    process.env.EV_NOTION_API = `http://127.0.0.1:${servidor.address().port}/v1`;
    const { Notion } = require("../notion.js");
    const { Memoria } = require("../memoria.js");
    const { copiarNotion, MAPA, PAGINAS: PASTA_PAGINAS, MARCA_ANOTACOES } = require("../notionCofre.js");
    const memoria = new Memoria({ pasta: cofre });
    await memoria.preparar();
    const notion = new Notion(CHAVE);

    // ------------------------------------------------ 0. a cópia de antes (nome antigo)
    // A primeira cópia (29/11, 17:55) gravou com o começo do id no nome. A nota
    // dela, com uma anotação dele, tem de virar a nova sem perder a anotação.
    const velha = path.join(cofre, "notion", "paginas", "meus-dias-de-novembro-27fea19b.md");
    fs.mkdirSync(path.dirname(velha), { recursive: true });
    fs.writeFileSync(velha, `---\nquando: x\nnotion_id: ${id(0)}\nnotion_editado: 2026-11-20T10:00:00.000Z\n---\n\n# Meus dias\n\n${MARCA_ANOTACOES}\n\nNovembro foi corrido.\n`);

    // ------------------------------------------------ 1. copia tudo
    const r = await copiarNotion({ notion, memoria, pausa: 0 });
    assert.ok(!fs.existsSync(velha) && fs.existsSync(velha + ".bak"), "a nota do nome antigo vira .bak");
    assert.strictEqual(r.total, 121, "seguiu o cursor: as 120 páginas e a base, não só as 100 primeiras");
    assert.strictEqual(r.copiadas, 119, "a página vazia e a base sem linhas não viram nota");
    assert.strictEqual(r.vazias, 2);
    assert.deepStrictEqual(r.falhas, []);
    const pasta = path.join(cofre, PASTA_PAGINAS);
    // 29/11, 17:55: 165 copiadas e 161 arquivos. O nome usava o COMEÇO do id,
    // que é igual entre páginas criadas juntas: dois "📁" viravam um arquivo só.
    assert.strictEqual(fs.readdirSync(pasta).filter((f) => f.endsWith(".md")).length, 119, "uma nota por página, sem uma apagar a outra");
    const nomes = fs.readdirSync(pasta);
    assert.ok(nomes.some((f) => /^diario-01-04-/.test(f)), `entrada de base leva o nome da base: ${nomes.filter((f) => /01-04/.test(f))}`);
    assert.match(fs.readFileSync(path.join(pasta, nomes.find((f) => /^diario-01-04-/.test(f))), "utf8"), /^quando: .*"01\/04" \(Diário\)/m);

    const dias = fs.readdirSync(pasta).find((f) => f.startsWith("meus-dias-de-novembro-") && f.endsWith(".md"));
    assert.match(fs.readFileSync(path.join(pasta, dias), "utf8"), /Novembro foi corrido/, "a anotação dele veio para a nota nova");
    const nota = fs.readFileSync(path.join(pasta, dias), "utf8");
    assert.match(nota, /^quando: ele perguntar sobre "Meus dias de novembro" \(do Notion dele\)/m);
    assert.match(nota, /Midnight Racers/);
    assert.ok(!nota.includes("Qz7kTeste!42"), "senha escrita no Notion não entra no cofre");
    const carro = fs.readFileSync(path.join(pasta, fs.readdirSync(pasta).find((f) => f.startsWith("ficha-do-carro-"))), "utf8");
    assert.match(carro, /\*\*Modelo:\*\* Civic 2012/, "as propriedades da página vêm junto (linha de base)");

    // ------------------------------------------------ 2. o índice e o contexto
    const indice = (await memoria.indice()).map((i) => i.nome);
    assert.ok(indice.includes(MAPA), "o mapa do Notion está no índice");
    assert.ok(!indice.some((n) => n.startsWith(PASTA_PAGINAS + "/")), "as 119 páginas ficam fora do índice");
    const abertas = await memoria.relevantes("o que eu fiz no encontro do midnight racers?");
    assert.ok(abertas.some((a) => a.nome.startsWith(PASTA_PAGINAS + "/meus-dias")), `a página do assunto entra sozinha: ${abertas.map((a) => a.nome)}`);
    const lida = await memoria.consultar(`${PASTA_PAGINAS}/${dias.replace(/\.md$/, "")}`);
    assert.match(lida.conteudo, /redes neurais/, "e abre pelo nome que o mapa mostra");

    // 29/11, 18:15: a cópia trocou os nomes no meio da skill e ela pediu 16
    // notas pelo nome antigo (e inventou "nota-255ea19b"): 16 "não existe".
    // Nome errado de página do Notion procura pelo pedaço do id e pelo título.
    const pelaVelha = await memoria.consultar("notion/paginas/meus-dias-de-novembro-27fea19b");
    assert.match(pelaVelha.conteudo || "", /Midnight Racers/, `nome antigo (começo do id) acha a página: ${JSON.stringify(pelaVelha).slice(0, 200)}`);
    assert.match(pelaVelha.aviso || "", /meus-dias-de-novembro-/, "e diz o nome certo para usar");
    const peloTitulo = await memoria.consultar("notion/paginas/ficha-do-carro");
    assert.match(peloTitulo.conteudo || "", /Civic 2012/, "sem o id, acha pelo título");
    const inventada = await memoria.consultar("notion/paginas/nota-999zzz99");
    assert.ok(inventada.erro && /mapa-do-notion/.test(inventada.erro), `nome inventado: erro que manda olhar o mapa: ${JSON.stringify(inventada)}`);
    const duas = await memoria.consultar("notion/paginas/pagina");
    assert.ok(duas.erro && duas.parecidas?.length >= 2, "vários candidatos: lista os nomes, não escolhe às cegas");

    // ------------------------------------------------ 3. de novo: só o que mudou
    fs.appendFileSync(path.join(pasta, dias), "\nEle prefere que eu chame a página de diário.\n");
    leituras.length = 0;
    editado.set(id(0), "2026-11-29T18:00:00.000Z");
    const r2 = await copiarNotion({ notion, memoria, pausa: 0 });
    assert.strictEqual(r2.copiadas, 1, "só a página editada é relida");
    assert.strictEqual(r2.iguais, 118);
    assert.ok(leituras.length <= 2, `leu ${leituras.length} páginas; devia ler só a mudada (e a vazia)`);
    const depois = fs.readFileSync(path.join(pasta, dias), "utf8");
    assert.match(depois, new RegExp(MARCA_ANOTACOES), "a seção Anotações continua");
    assert.match(depois, /chame a página de diário/, "o que ele anotou na nota ficou");
    assert.ok(fs.existsSync(path.join(pasta, dias + ".bak")), "reescrever guarda .bak");
    assert.match(fs.readFileSync(path.join(cofre, MAPA + ".md"), "utf8"), /119 página\(s\)/, "o mapa lista todas, as relidas e as iguais");

    // Chave recusada: para na primeira, com erro claro, e não apaga o que já tinha.
    await assert.rejects(copiarNotion({ notion: new Notion("ntn_errada"), memoria, pausa: 0 }), /token|chave|inv[áa]lid/i);
    assert.strictEqual(fs.readdirSync(pasta).filter((f) => f.endsWith(".md")).length, 119);

    // ------------------------------------------------ 4. a ferramenta: "tudo" vira a cópia
    const { runTool, configurar } = require("../tools.js");
    let pediu = 0;
    configurar({ notionKey: () => CHAVE, copiarNotion: () => (pediu++, { ok: true, aviso: "comecei a copiar" }) });
    const t = JSON.parse(await runTool("notion", { consulta: "tudo" }));
    assert.strictEqual(pediu, 1, "\"tudo\" começa a cópia em vez de listar");

    // 29/11, 18:34: 48 chamadas de notion com o ID no campo da busca
    // (consulta="253ea19b-…"), que procurava o id como título. Id na consulta
    // é id; e a página que já está no cofre é lida de lá, sem ir ao Notion.
    const { lerDoCofre } = require("../notionCofre.js");
    configurar({ notionDoCofre: (i) => lerDoCofre(cofre, i) });
    leituras.length = 0;
    const doCofre = JSON.parse(await runTool("notion", { consulta: id(0) }));
    assert.match(doCofre.texto || "", /Midnight Racers/, `id na consulta lê a página: ${JSON.stringify(doCofre).slice(0, 200)}`);
    assert.strictEqual(doCofre.fonte, "cofre");
    assert.strictEqual(leituras.length, 0, "não foi ao Notion: a cópia do cofre basta");
    const pelaUrl = JSON.parse(await runTool("notion", { id: `https://www.notion.so/Meus-dias-${id(0).replace(/-/g, "")}` }));
    assert.strictEqual(pelaUrl.fonte, "cofre", "link também lê do cofre");
    assert.match(t.instrucao, /Não leia as páginas uma por uma/);
    // 29/11/2026, 22:52 a 23:01: o NOME DA NOTA do cofre ("base-1db6edae")
    // como busca no Notion, dezenas de vezes, sem achar nada. Abre a nota.
    configurar({ memoria });
    const pelaNota = JSON.parse(await runTool("notion", { consulta: dias.replace(/\.md$/, "") }));
    assert.strictEqual(pelaNota.fonte, "cofre", `nome de nota na busca abre a nota: ${JSON.stringify(pelaNota).slice(0, 200)}`);
    assert.match(pelaNota.texto || "", /Midnight Racers/);
    assert.strictEqual(leituras.length, 0, "e não foi ao Notion");


    // ------------------------------------------------ 5. honestidade no limite
    const { Honestidade } = require("../honestidade.js");
    const h = new Honestidade();
    assert.strictEqual(h.aviso("Já li tudo o que tem no Notion."), null, "sem limite, \"tudo\" pode ser verdade");
    h.noLimite();
    assert.match(h.aviso("Já li tudo o que tem no Notion sobre ele."), /não terminei/, "parou no meio e disse \"tudo\": o código corrige");
    assert.strictEqual(h.aviso("Li 13 páginas e faltam 87. Quer que eu continue?"), null, "quem admite que faltou não é corrigido");
    const { NOTA_DO_LIMITE } = require("../brains.js");
    assert.match(NOTA_DO_LIMITE, /segunda pessoa/, "o resumo do limite fala COM ele");
    assert.ok(!/não é dele/.test(NOTA_DO_LIMITE), "e a nota não fala dele em terceira pessoa");

    console.log("✓ notion → cofre: 120 páginas com cursor, só relê o que mudou, Anotações e .bak ficam, página do assunto entra no contexto");
    console.log("✓ honestidade: \"li tudo\" depois do limite é corrigido; resumo em segunda pessoa");
  } catch (err) {
    console.error("✗", err);
    process.exitCode = 1;
  } finally {
    servidor.close();
    fs.rmSync(cofre, { recursive: true, force: true });
  }
});
