// notionCofre.js — o Notion dele copiado para o cofre, pelo código.
//
// 29/11/2026, 17:06: "leia tudo do meu notion para te ajudar a entender melhor
// sobre mim". Ela leu 13 de 100 páginas, uma por chamada, os 16 passos do
// pedido acabaram e nada foi anotado no cérebro — e ainda respondeu "Já li tudo
// o que tem no Notion". Ler 100 páginas pelo modelo custa no mínimo 20 passos,
// e o que vira nota fica a critério dele. É o mesmo problema do intraesd, e a
// mesma saída: quem copia é o CÓDIGO, sem gastar passo nenhum.
//
// Cada página (e cada base) vira `notion/paginas/<título>-<id>.md`, com o
// texto inteiro e as propriedades. `notion/mapa-do-notion.md` lista todas e é
// a ÚNICA que entra no índice da memória (cem páginas expulsariam os fatos
// dele do índice que viaja em toda pergunta). As páginas entram no contexto
// pelo outro caminho: memoria.relevantes também procura nelas, então a página
// que fala do assunto da pergunta chega aberta, sem ela decidir abrir.
//
// Só relê o que mudou: a data de edição do Notion fica no frontmatter de cada
// nota, e a página com a mesma data não é lida de novo. Reescrever guarda .bak
// (memoria.gravarGerada) e mantém a seção "Anotações", que é dele e dela.
// Só leitura no Notion: nada daqui escreve lá.

"use strict";

// Data local, não UTC: depois das 21h o UTC já é amanhã (01/12/2026).
const diaLocal = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { apelido, lerFrontmatter } = require("./memoria.js");
const { redigir } = require("./segredos.js");

const PASTA = "notion";
const PAGINAS = "notion/paginas";
const MAPA = "notion/mapa-do-notion";
const MARCA_ANOTACOES = "## Anotações";
const TETO_PAGINAS = 500;
const PAUSA_MS = 350; // o Notion aceita ~3 pedidos por segundo

// 29/11/2026, 17:55: 165 páginas copiadas e 161 arquivos. O nome usava o
// COMEÇO do id, e o começo é igual entre páginas criadas juntas (13 dele
// começam com 27fea19b): dois "📁" viravam o mesmo arquivo. O FIM é que muda.
// 29/11/2026, 23:25 (esquema 3): a pasta ("📁") listava as páginas de dentro
// por id do Notion, sem o nome da nota no cofre, e ela relia a pasta sem
// conseguir chegar às páginas. Agora cada linha leva o link da nota. Os nomes
// do esquema 2 continuam valendo.
const ESQUEMA = 3;
const curto = (id) => String(id || "").replace(/-/g, "").slice(-8);
const semHifen = (id) => String(id || "").replace(/-/g, "");

/// O nome da nota: a base na frente ("diario-01-04-…" diz o que "01/04"
/// sozinho não diz) e o fim do id para nunca colidir.
function notaDa(item, tituloDaBase) {
  let titulo = apelido(item.titulo);
  if (titulo === "nota" || titulo === "sem-titulo") titulo = item.tipo === "base" ? "base" : "pagina";
  const base = tituloDaBase ? apelido(tituloDaBase).slice(0, 25) + "-" : "";
  return `${PAGINAS}/${(base + titulo).slice(0, 55)}-${curto(item.id)}`;
}

/// A seção "Anotações" de uma nota que já existe, ou uma vazia.
function anotacoesDe(texto) {
  const i = texto ? texto.indexOf(MARCA_ANOTACOES) : -1;
  if (i >= 0) return texto.slice(i).trimEnd() + "\n";
  return `${MARCA_ANOTACOES}\n\n*O que vocês anotarem aqui fica: copiar o Notion de novo não apaga.*\n`;
}

/// As notas que já estão no cofre: id do Notion → { nota, editado, texto }.
async function copiaAtual(raiz) {
  const pasta = path.join(raiz, PAGINAS);
  const atual = new Map();
  let arquivos = [];
  try {
    arquivos = (await fsp.readdir(pasta)).filter((f) => f.endsWith(".md"));
  } catch {
    return atual;
  }
  for (const f of arquivos) {
    try {
      const texto = await fsp.readFile(path.join(pasta, f), "utf8");
      const { dados } = lerFrontmatter(texto);
      if (dados.notion_id) {
        atual.set(dados.notion_id, {
          nota: `${PAGINAS}/${f.replace(/\.md$/, "")}`,
          editado: dados.notion_editado || "",
          esquema: Number(dados.notion_esquema) || 1,
          texto,
        });
      }
    } catch {}
  }
  return atual;
}

/// Copia tudo que ele compartilhou. `notion` é um Notion (notion.js);
/// `memoria`, a Memoria (grava por gravarGerada). Devolve o resumo.
async function copiarNotion({ notion, memoria, onDebug = () => {}, onProgresso = () => {}, pausa = PAUSA_MS, teto = TETO_PAGINAS } = {}) {
  if (!memoria?.pasta) throw new Error("o cofre da memória não está pronto");
  const inicio = Date.now();
  const itens = await notion.todas(teto);
  const atual = await copiaAtual(memoria.pasta);
  const resumo = { total: itens.length, copiadas: 0, iguais: 0, vazias: 0, falhas: [], mapa: MAPA };
  const basePorId = new Map(itens.filter((i) => i.tipo === "base").map((i) => [semHifen(i.id), i.titulo]));
  const tituloDaBase = (item) => (item.base ? basePorId.get(semHifen(item.base)) : undefined);
  const noMapa = [];
  const hoje = diaLocal();
  // O nome de cada nota, antes de copiar: a pasta precisa dos nomes das
  // páginas de dentro para ligar a elas. Nome do esquema 2 em diante fica.
  const notaPorId = new Map();
  for (const item of itens) {
    const antes = atual.get(item.id);
    notaPorId.set(semHifen(item.id), antes && antes.esquema >= 2 ? antes.nota : notaDa(item, tituloDaBase(item)));
  }
  const comLinks = (texto) =>
    texto.replace(/\s*\(id ([0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12})\)/gi, (todo, id) => {
      const nota = notaPorId.get(semHifen(id));
      return nota ? ` → [[${nota}]]` : todo;
    });

  for (const [i, item] of itens.entries()) {
    const antes = atual.get(item.id);
    // Mesma data de edição e o nome no formato atual: a nota já é esta página.
    if (antes && antes.editado === item.editado && antes.esquema === ESQUEMA) {
      resumo.iguais++;
      noMapa.push({ ...item, nota: antes.nota });
      continue;
    }
    try {
      if (pausa && i) await new Promise((r) => setTimeout(r, pausa));
      const lida = await notion.ler(item.id);
      const texto = String(lida.texto || "").trim();
      if (!texto || texto === "(página vazia)") {
        resumo.vazias++;
        continue;
      }
      // A nota mantém o nome que já tinha, mesmo se o título mudou no
      // Notion: os links [[...]] para ela continuam valendo. Exceto a do nome
      // antigo (esquema 1), que podia estar dividindo o arquivo com outra.
      const nota = notaPorId.get(semHifen(item.id));
      const base = tituloDaBase(item);
      const corpo = [
        "---",
        `quando: ele perguntar sobre "${item.titulo.replace(/"/g, "'")}"${base ? ` (${base})` : ""} (do Notion dele)`,
        `notion_id: ${item.id}`,
        `notion_editado: ${item.editado}`,
        `notion_esquema: ${ESQUEMA}`,
        `atualizado: ${hoje}`,
        `tags: [notion${item.tipo === "base" ? ", base" : ""}]`,
        "---",
        "",
        `# ${item.titulo}`,
        "",
        `*Copiada do Notion dele (${item.tipo}${base ? ` da base ${base}` : ""}, editada em ${item.editado.slice(0, 10)}). Só leitura: mudar aqui não muda lá.*`,
        "",
        // Senha ou chave que ele tenha escrito no Notion não entra no cofre
        // (e por isso nunca chega ao provedor pelo prompt).
        redigir(comLinks(texto)),
        lida.cortado ? "\n*(A página é maior: isto é o começo.)*" : "",
        "",
        anotacoesDe(antes?.texto),
      ].join("\n");
      await memoria.gravarGerada(nota + ".md", corpo);
      // A nota do nome antigo sai do caminho, como .bak (memória não apaga).
      if (antes && antes.nota !== nota) await aposentar(memoria.pasta, antes.nota);
      resumo.copiadas++;
      noMapa.push({ ...item, nota });
      onProgresso({ feitas: i + 1, total: itens.length });
    } catch (err) {
      resumo.falhas.push(`${item.titulo}: ${err.message}`);
      if (antes) noMapa.push({ ...item, nota: antes.nota }); // a cópia antiga continua valendo
      if (err.status === 401) break; // chave recusada: as outras também vão falhar
    }
  }

  await gravarMapa(memoria, noMapa, hoje);
  resumo.ms = Date.now() - inicio;
  onDebug(
    `notion → cofre: ${resumo.copiadas} copiada(s), ${resumo.iguais} sem mudança, ${resumo.vazias} vazia(s), ` +
      `${resumo.falhas.length} falha(s), de ${resumo.total} (${Math.round(resumo.ms / 1000)} s)`
  );
  return resumo;
}

/// O mapa: a porta de entrada, e a única nota do Notion no índice. Os títulos
/// estão no corpo para a pergunta certa achar o mapa pelas palavras.
async function gravarMapa(memoria, itens, hoje) {
  const linha = (i) => `- [[${i.nota}|${i.titulo.replace(/[\]|]/g, " ").trim() || "(sem título)"}]] — ${i.tipo}, editada em ${String(i.editado).slice(0, 10)}`;
  const ordenadas = itens.slice().sort((a, b) => a.titulo.localeCompare(b.titulo));
  // As pastas (bases) vão para o fim: só listam as páginas, que já estão acima.
  const paginas = ordenadas.filter((i) => i.tipo !== "base").map(linha);
  const pastas = ordenadas.filter((i) => i.tipo === "base").map(linha);
  const texto = [
    "---",
    "quando: ele perguntar sobre a vida dele, os dias, os planos, os hobbies, os gostos ou o que ele anotou no Notion",
    `atualizado: ${hoje}`,
    "tags: [notion]",
    "---",
    "",
    "# O Notion dele",
    "",
    `${itens.length} página(s) copiadas do Notion para o cofre pelo código (só leitura). ` +
      "Cada uma abre com consultar_memoria pelo nome abaixo; as que tratam do assunto da pergunta já chegam abertas.",
    "",
    "## Páginas",
    "",
    ...paginas,
    "",
    ...(pastas.length ? ["## Pastas", "", "Só listam as páginas de dentro (que já estão acima).", "", ...pastas, ""] : []),
  ].join("\n");
  await memoria.gravarGerada(MAPA + ".md", texto);
}

/// A página que já está no cofre, pelo id do Notion (com ou sem hífens), no
/// formato da ferramenta notion. Null se não estiver copiada. 29/11, 18:34:
/// ela leu 48 páginas pela API, meio segundo cada, com tudo já no cofre.
async function lerDoCofre(raiz, id) {
  const alvo = semHifen(id).toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(alvo)) return null;
  const pasta = path.join(raiz, PAGINAS);
  let arquivos = [];
  try {
    arquivos = (await fsp.readdir(pasta)).filter((f) => f.endsWith(".md"));
  } catch {
    return null;
  }
  // O fim do id está no nome do arquivo: só abre os que podem ser.
  for (const f of arquivos.filter((x) => x.endsWith(`-${alvo.slice(-8)}.md`))) {
    const texto = await fsp.readFile(path.join(pasta, f), "utf8");
    const { dados, corpo } = lerFrontmatter(texto);
    if (semHifen(dados.notion_id).toLowerCase() !== alvo) continue;
    const titulo = (corpo.match(/^#\s+(.+)$/m) || [])[1] || "";
    return {
      titulo,
      texto: corpo.replace(/^#\s+.+\n/m, "").split(MARCA_ANOTACOES)[0].trim(),
      fonte: "cofre",
      nota: `${PAGINAS}/${f.replace(/\.md$/, "")}`,
      copiada_em: dados.atualizado,
    };
  }
  return null;
}

/// Nota com o nome antigo: vira .bak ao lado (o Obsidian não a lista, nada se perde).
async function aposentar(raiz, nota) {
  const arquivo = path.join(raiz, nota + ".md");
  try {
    await fsp.rename(arquivo, arquivo + ".bak");
  } catch {}
}

/// Quando foi a última cópia (para a cópia automática de cada abertura).
function ultimaCopia(arquivo) {
  try {
    return JSON.parse(fs.readFileSync(arquivo, "utf8")).ultima || 0;
  } catch {
    return 0;
  }
}

module.exports = { copiarNotion, lerDoCofre, ultimaCopia, notaDa, ESQUEMA, PASTA, PAGINAS, MAPA, MARCA_ANOTACOES };
