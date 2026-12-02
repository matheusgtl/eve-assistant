// memoria.js — o cérebro de arquivos .md: processos e fatos que a E.V.E consulta.
//
// A pasta é um cofre do Obsidian (~/Documents/E.V.E). Isso não é detalhe de
// conveniência: é o que torna a memória dela AUDITÁVEL. Quando ela anotar algo
// torto, você abre no Obsidian e corrige — é texto puro, seu, em disco.
//
// A decisão central aqui é o que vai para o prompt. O jeito óbvio — jogar os
// .md todos no contexto — estoura o orçamento: cada arquivo entraria em TODA
// pergunta, três vezes por pergunta. Então o prompt recebe só um ÍNDICE (uma
// linha por documento, "nome — quando usar") e o conteúdo é lido sob demanda,
// pela ferramenta consultar_memoria.
//
// E o índice é DERIVADO dos arquivos, não um arquivo que ela mantém. Índice à
// mão sai de sincronia com a pasta no primeiro dia, e pior: uma nota que você
// escrevesse no Obsidian ficaria invisível para ela. Assim não há sincronia
// para quebrar — a pasta é a verdade.

const { FilaDoNotion } = require("./filaDoNotion.js");
// 01/12/2026, 22:28: a nota gravada às 22h28 saiu com "atualizado:
// 2026-12-02". toISOString dá a data em UTC, que em Londrina já é amanhã
// depois das 21h. A data é a local, como em gastos.js.
const diaLocal = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

/// Onde o Obsidian guarda os cofres que o usuário abriu. Se ele já usa um,
/// a memória dela deve morar LÁ DENTRO — um cofre separado que o Obsidian
/// nunca abre não é um segundo cérebro, é uma pasta solta no disco.
function cofreDoObsidian() {
  try {
    const registro = path.join(
      os.homedir(),
      "Library",
      "Application Support",
      "obsidian",
      "obsidian.json"
    );
    const dados = JSON.parse(fs.readFileSync(registro, "utf8"));
    const cofres = Object.values(dados.vaults || {})
      .filter((v) => v?.path && fs.existsSync(v.path))
      // O mais recentemente aberto primeiro: é o que ele usa de verdade.
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
    return cofres[0]?.path || null;
  } catch {
    return null;
  }
}

/// A pasta da memória, em ordem de preferência:
///   1. o que estiver no config (ele mandou);
///   2. uma subpasta dentro do cofre que ele já usa no Obsidian;
///   3. um cofre próprio em ~/Documents/E.V.E.
///
/// A subpasta importa: as notas dela ficam visíveis no Obsidian que ele já
/// abre, sem se misturar com as notas dele.
/// A E.V.E virou Sexta-Feira em 25/11/2026, e a pasta do cofre foi junto.
/// A antiga é MOVIDA (não copiada) na primeira abertura: ver mudarDeNome.
const NOME_DA_PASTA = "Sexta-Feira";
const NOME_ANTIGO = "E.V.E";

function PASTA(configurada) {
  if (process.env.EV_MEMORIA_DIR) return process.env.EV_MEMORIA_DIR;
  if (configurada) return configurada;
  const cofre = cofreDoObsidian();
  if (cofre) return path.join(cofre, NOME_DA_PASTA);
  return path.join(os.homedir(), "Documents", NOME_DA_PASTA);
}

const PASTA_ANTIGA = path.join(os.homedir(), "Documents", "E.V.E");

/// Alguma pasta acima desta já é um cofre?
function dentroDeUmCofre(pasta) {
  let atual = path.dirname(path.resolve(pasta));
  const raiz = path.parse(atual).root;
  while (atual && atual !== raiz) {
    if (fs.existsSync(path.join(atual, ".obsidian"))) return true;
    atual = path.dirname(atual);
  }
  return false;
}

// Teto do índice no prompt. Ele viaja em todo pedido, então cresce junto com o
// custo de cada pergunta: ~900 tokens é o que cabe sem desfazer o enxugamento
// das ferramentas. Passando disso, os mais antigos saem e ela é AVISADA de que
// saíram — melhor do que fingir que a memória inteira está à vista.
const TETO_INDICE = 3600; // caracteres (~900 tokens)
const LIMITE_LEITURA = 20_000; // caracteres por documento lido
const MAPA = "MEMORIA.md"; // mapa gerado, para navegar no Obsidian

// Pastas que moram no mesmo cofre mas NÃO são memória. Sem isto, cada skill e
// cada conversa salva entraria no índice que viaja em toda pergunta — e o
// índice tem orçamento (TETO_INDICE). Uma semana de conversas salvas expulsaria
// os fatos dela do próprio contexto.
// "rede": o diário da rede neural (cerebroRede.js) cresce todo dia e não pode
// entrar no índice que viaja em toda pergunta.
const FORA_DA_MEMORIA = new Set(["skills", "conversas", "gastos", "rede"]);

/// Nome de arquivo seguro, sem acento e sem espaço, preservando a legibilidade.
function apelido(texto) {
  return (texto || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "nota";
}

/// Desfaz duas coisas que ela manda por engano e que estragam a nota em
/// silêncio. Nenhuma das duas encolhe o arquivo, então a guarda de perda não
/// vê, e nem ele nem eu notaríamos olhando o tamanho.
///
/// 1. `\n` LITERAL em vez de quebra de linha. Em 02/11, às 18:32, ela gravou a
///    nota do Alelo inteira numa única linha, com os `\n` como dois caracteres
///    — o arquivo CRESCEU de 490 para 1.044 bytes e virou ilegível. Acontece
///    quando ela remonta o texto a partir do JSON sem desescapar.
///
/// 2. O frontmatter do arquivo DENTRO do corpo. A guarda de perda devolve a
///    nota completa, com frontmatter, para ela juntar o acréscimo; ela devolve
///    tudo de volta, e aqui se escreve um frontmatter novo em cima — a nota
///    fica com dois, e o segundo aparece como texto no Obsidian.
function normalizarConteudo(bruto) {
  let texto = String(bruto);

  // Só desescapa quando o `\n` literal é claramente a quebra de linha que
  // falta. Uma nota normal tem muitas quebras e nenhum `\n` escrito; uma que
  // CITA `\n` num trecho de código tem uma ocorrência e muitas quebras.
  const literais = (texto.match(/\\n/g) || []).length;
  const reais = (texto.match(/\n/g) || []).length;
  if (literais > reais) {
    texto = texto.replace(/\\r\\n|\\n/g, "\n").replace(/\\t/g, "\t");
  }

  // O frontmatter que vier no corpo sai: quem escreve o frontmatter é o anotar.
  const { corpo } = lerFrontmatter(texto.trim());
  return corpo.trim();
}

/// Tira o H1 da frente do conteúdo e devolve os dois separados.
///
/// Ela quase sempre escreve um título no começo do conteúdo. Mantendo esse
/// título E acrescentando `# ${nome}` saíam dois H1 — foi o que aconteceu em
/// metade das notas do cofre dele. Aproveitar o dela é melhor que descartar:
/// é um título humano, e o slug não é.
function separarTitulo(conteudo) {
  const m = conteudo.match(/^#{1,2}\s+(.+?)\s*\n+([\s\S]*)$/);
  if (m) return { titulo: m[1].trim(), corpo: m[2].trim() };
  return { titulo: null, corpo: conteudo };
}

/// "uso-e-troca-de-agentes" → "Uso e troca de agentes".
/// Serve de último recurso para o título, quando não há nenhum.
function humanizar(slug) {
  const texto = String(slug).replace(/[-_]+/g, " ").trim();
  return texto ? texto[0].toUpperCase() + texto.slice(1) : "Nota";
}

/// A seção de links. É o que faz as notas se conversarem no Obsidian — sem ela
/// o cofre é uma pasta com arquivos, e o grafo não mostra nada. Recebe nomes
/// já resolvidos (`fatos/x`), e escreve sempre com a pasta: em 02/11 o cofre
/// tinha `[[perfil-matheus]]` numa nota e `[[fatos/perfil-matheus]]` na
/// outra, e ninguém sabia dizer qual era o certo.
function secaoRelacionado(relacionado, proprioSlug) {
  const itens = [...new Set(
    (Array.isArray(relacionado) ? relacionado : [relacionado])
      .filter((x) => typeof x === "string" && x.trim())
      .map((x) => limparLink(x))
      // Link para si mesma não é link. Em 02/11 ela pôs
      // [[hortencia-barbosa-leote]] dentro de hortencia-barbosa-leote.md.
      .filter((x) => path.basename(x) !== proprioSlug)
  )];
  if (!itens.length) return [];
  return ["", "## Relacionado", ...itens.map((i) => `- [[${i}]]`)];
}

/// "[[fatos/x|apelido]]", "[[x#seção]]", "x.md" → "fatos/x" ou "x".
function limparLink(bruto) {
  return String(bruto).trim()
    .replace(/^\[\[|\]\]$/g, "")
    .split("|")[0].split("#")[0]
    .replace(/\.md$/, "")
    .trim();
}

/// Tira a seção "## Relacionado" do corpo e devolve os links que estavam nela.
///
/// Ela escreve essa seção no conteúdo E manda `relacionado` — saíam duas
/// seções iguais no fim da nota. Agora a seção é uma só, e quem a escreve é o
/// anotar, juntando as duas fontes.
// As mesmas palavras de conversa de achaNota.js, em raiz de 4 (a da busca antiga).
const RAIZES_DE_CONVERSA = new Set(["hora", "temp", "cont", "piad", "bele", "pode", "noit", "tard", "obri", "vale", "cert", "lega"]);

/// A ordem no índice que viaja no prompt: o que é dele antes do resto.
function prioridadeNoIndice(nome) {
  if (nome === "fatos/perfil-matheus" || /^fatos\/perfil/.test(nome)) return 0;
  if (nome.startsWith("fatos/")) return 1;
  if (nome.startsWith("processos/")) return 2;
  if (nome.startsWith("notion/") || nome.startsWith("sistemas/")) return 3;
  if (nome.startsWith("aprendizados/")) return 5;
  return 4;
}

/// O `quando` para o índice: sem "ele perguntar sobre" (que toda nota diz) e
/// com até 100 caracteres, cortado no fim de uma palavra.
function quandoCurto(quando) {
  let q = String(quando || "")
    .replace(/^(quando |sempre que )?precisar (saber|do|da|de|dos|das)?\s*/i, "")
    .replace(/^(quando |sempre que )?(ele |eu )?(perguntar|falar|citar|pedir|contar|mencionar|quiser|disser)( sobre| de| do| da| dos| das| para| pra| que| se| o que| quem| como)?\s+/i, "")
    .trim();
  if (q.length > 100) q = q.slice(0, 100).replace(/\s+\S*$/, "") + "…";
  return q;
}

/// O orçamento é em caracteres e é TOTAL: a segunda nota recebe o que a
/// primeira deixou, cortada no fim de uma linha.
function cortarNoOrcamento(escolhidas, orcamento) {
  const saida = [];
  let resta = orcamento;
  for (const p of escolhidas) {
    if (resta < 300) break;
    let texto = p.conteudo;
    if (texto.length > resta) {
      texto = texto.slice(0, resta);
      texto = texto.slice(0, Math.max(texto.lastIndexOf("\n"), 200)) + "\n[…]";
    }
    resta -= texto.length;
    saida.push({ nome: p.nome, conteudo: texto, pontos: p.pontos });
  }
  return saida;
}

/// O texto de uma página do Notion copiada sem o que a cópia acrescenta
/// (título, "Copiada do Notion", seção Anotações) e sem links e listas de
/// páginas: o que sobra é o que ele escreveu. Página que é só índice fica vazia.
function textoProprio(corpo) {
  return String(corpo || "")
    .split(/^## Anotações/m)[0]
    .replace(/^#\s.*$|^\*Copiada do Notion.*$|🗂.*$|📄.*$|^- \*\*.*$/gm, "")
    .replace(/\[\[[^\]]*\]\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/// A nota que já existe mais as linhas do texto novo que ela ainda não tem.
/// Nada sai: é a saída da trava de perda quando o texto é da MESMA nota
/// (29/11/2026). Compara linha a linha sem acento, marcador nem pontuação;
/// o título do texto novo e a seção Relacionado dele ficam de fora (os links
/// são juntados depois, no anotar). Devolve { texto, novas }.
function juntarNotas(anterior, novo) {
  const chave = (l) =>
    l.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^[\s>*+-]+|^\d+[.)]\s*/g, "").replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim();
  const velho = lerFrontmatter(anterior).corpo.trim();
  const ja = new Set(velho.split("\n").map(chave).filter(Boolean));
  const { corpo: novoSemLinks } = extrairRelacionado(normalizarConteudo(novo));
  const blocos = []; // [{ titulo, linhas }]
  let atual = { titulo: null, linhas: [] };
  for (const linha of novoSemLinks.split("\n")) {
    if (/^#\s/.test(linha)) continue; // o título é o da nota que já existe
    if (/^#{2,6}\s/.test(linha)) {
      blocos.push(atual);
      atual = { titulo: linha, linhas: [] };
      continue;
    }
    const k = chave(linha);
    if (k && !ja.has(k)) {
      atual.linhas.push(linha);
      ja.add(k);
    }
  }
  blocos.push(atual);
  const novas = blocos.reduce((n, b) => n + b.linhas.length, 0);
  if (!novas) return { texto: velho, novas: 0 };
  const hoje = diaLocal();
  const partes = [];
  for (const b of blocos) {
    if (!b.linhas.length) continue;
    partes.push(b.titulo || (partes.length ? "" : `## Acrescentado em ${hoje}`), ...b.linhas, "");
  }
  return { texto: `${velho}\n\n${partes.join("\n").replace(/\n{3,}/g, "\n\n").trim()}`, novas };
}

function extrairRelacionado(corpo) {
  const m = corpo.match(/(^|\n)#{2,3}\s+Relacionad[oa]s?\s*\n([\s\S]*?)(?=\n#{1,3}\s|$)/i);
  if (!m) return { corpo, links: [] };
  const links = [...m[2].matchAll(/\[\[([^\]]+)\]\]/g)].map((x) => limparLink(x[1]));
  return { corpo: (corpo.slice(0, m.index) + corpo.slice(m.index + m[0].length)).trim(), links };
}

/// Um link aponta para uma nota que EXISTE? Devolve o nome com pasta, ou null.
/// Link para nota que não existe vira nó fantasma no grafo do Obsidian — e
/// quase sempre é o modelo errando o nome de uma que existe.
function resolverLink(link, itens) {
  const pedido = limparLink(link).toLowerCase();
  if (!pedido) return null;
  const base = path.basename(pedido);
  const alvo =
    itens.find((i) => i.nome.toLowerCase() === pedido) ||
    itens.find((i) => path.basename(i.nome).toLowerCase() === base) ||
    itens.find((i) => path.basename(i.nome).toLowerCase() === apelido(base));
  return alvo ? alvo.nome : null;
}

// Quanto texto de notas entra sozinho no prompt a cada pergunta. É caro: vai
// em todo pedido daquele turno. 3.000 caracteres são ~750 tokens — cabe a
// nota de finanças inteira e um pedaço de outra.
const TETO_NOTAS_ABERTAS = 3_000;

// Palavras que aparecem em qualquer pergunta e não dizem o assunto.
const VAZIAS = new Set(
  ("aqui agora ainda algo alguma algum assim aquele aquela cada coisa como comigo " +
    "consegue contigo depois desde disso disto entao esse essa esta este estou estava " +
    "fazer fale falar fala gente hoje isso isto mais mesmo minha minhas muito nada " +
    "nossa nosso onde ontem outro outra para pela pelo pode porque porfavor pois pouco " +
    "quando quanto quantos quero qual quem sabe sempre seja seus suas sobre tambem " +
    "tenho tem tinha todo toda tudo voce vamos vai vou voces amanha favor dela dele " +
    "deles elas eles pfv voltar sera seria").split(" ")
);

/// "Fatura do Nubank, quanto vai sobrar?" → ["fatu", "nuba", "sobr"]. Raiz de 4
/// letras porque "gastei", "gastou" e "gastos" têm de cair na mesma.
function raizesDe(texto) {
  return [...new Set(
    String(texto || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .match(/[a-z0-9]+/g) || []
  )]
    .filter((p) => p.length >= 4 && !VAZIAS.has(p))
    .map((p) => p.slice(0, 4));
}

/// Lê o frontmatter YAML simples do topo do arquivo (chave: valor).
/// Não usamos biblioteca de YAML: o que precisamos é uma linha por chave, e
/// uma dependência a mais por isso não se paga.
function lerFrontmatter(texto) {
  const m = texto.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { dados: {}, corpo: texto };
  const dados = {};
  for (const linha of m[1].split(/\r?\n/)) {
    const par = linha.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
    if (par) dados[par[1].toLowerCase()] = par[2].trim().replace(/^["']|["']$/g, "");
  }
  return { dados, corpo: texto.slice(m[0].length) };
}

/// "Quando usar" de um documento. A ordem importa: o frontmatter é o que a
/// E.V.E escreve, mas uma nota que VOCÊ criou no Obsidian não tem frontmatter —
/// nesse caso valem o primeiro título e, por último, o nome do arquivo.
function quandoUsar({ dados, corpo }, nome) {
  if (dados.quando) return dados.quando;
  if (dados.descricao) return dados.descricao;
  const titulo = corpo.match(/^#{1,3}\s+(.+)$/m);
  if (titulo) return titulo[1].trim();
  const primeira = corpo.split(/\r?\n/).find((l) => l.trim());
  return (primeira || nome).trim().slice(0, 120);
}

async function listarArquivos(raiz, relativo = "") {
  const achados = [];
  let itens = [];
  try {
    itens = await fsp.readdir(path.join(raiz, relativo), { withFileTypes: true });
  } catch {
    return achados;
  }
  for (const item of itens) {
    // .obsidian é configuração do editor; .trash é lixeira dele.
    if (item.name.startsWith(".")) continue;
    if (!relativo && item.isDirectory() && FORA_DA_MEMORIA.has(item.name.toLowerCase())) continue;
    // sistemas/: só o mapa de cada sistema entra no índice. As telas
    // (sistemas/<sistema>/*.md) ficam fora: um sistema de 60 telas expulsaria
    // os fatos dele do índice que viaja em toda pergunta (navegador.js).
    // notion/ (notionCofre.js, 29/11/2026): o mesmo, só o mapa no índice; as
    // páginas (notion/paginas/) entram pela busca do relevantes().
    if (["sistemas", "notion"].includes(relativo.toLowerCase()) && item.isDirectory()) continue;
    const rel = relativo ? path.join(relativo, item.name) : item.name;
    if (item.isDirectory()) {
      achados.push(...(await listarArquivos(raiz, rel)));
    } else if (item.name.endsWith(".md") && item.name !== MAPA) {
      achados.push(rel);
    }
  }
  return achados;
}

class Memoria {
  constructor({ pasta, onDebug } = {}) {
    pasta = pasta || PASTA();
    this.pasta = pasta;
    this.onDebug = onDebug || (() => {});
    this.cache = null;
  }

  /// Cria o cofre na primeira execução, com uma nota explicando o lugar.
  /// A pasta .obsidian existir é o que faz o Obsidian reconhecer isto como
  /// cofre, em vez de pedir "abrir pasta como cofre" na mão.
  async preparar() {
    await this.mudarDeNome();
    await this.mudarDeCasa();
    await fsp.mkdir(path.join(this.pasta, "processos"), { recursive: true });
    await fsp.mkdir(path.join(this.pasta, "fatos"), { recursive: true });
    // O .obsidian é o que faz uma pasta ser um cofre — mas só vale na RAIZ.
    // Dentro de um cofre que já existe ele é lixo: um cofre aninhado em outro
    // não abre, só polui a árvore de quem navega no Obsidian.
    if (!dentroDeUmCofre(this.pasta)) {
      await fsp.mkdir(path.join(this.pasta, ".obsidian"), { recursive: true });
      const config = path.join(this.pasta, ".obsidian", "app.json");
      if (!fs.existsSync(config)) await fsp.writeFile(config, "{}\n");
    }

    const leiame = path.join(this.pasta, "fatos", "sobre-esta-pasta.md");
    if (!fs.existsSync(leiame)) {
      await fsp.writeFile(
        leiame,
        [
          "---",
          "quando: ele perguntar como a sua memória funciona",
          "---",
          "",
          "# Sobre esta pasta",
          "",
          "Isto é a memória da Sexta-Feira, e é um cofre do Obsidian.",
          "",
          "Cada arquivo é um processo (como fazer algo) ou um fato (algo que vale lembrar).",
          "O `quando:` no topo é o que a Sexta-Feira lê em toda pergunta para saber que o",
          "documento existe — o conteúdo ela só abre quando precisa.",
          "",
          "Pode escrever notas aqui pelo Obsidian: ela enxerga sozinha, sem sincronizar nada.",
          "Sem `quando:`, o primeiro título do arquivo faz esse papel.",
          "",
        ].join("\n")
      );
      this.onDebug("cofre de memória criado em " + this.pasta);
    }
    // Gera o mapa já na preparação: quem abrir o cofre no Obsidian pela
    // primeira vez encontra uma porta de entrada em vez de uma pasta crua.
    await this.gerarMapa();
  }

  /// O cofre dela se chamava "E.V.E" até 25/11/2026. Se a pasta nova ainda não
  /// existe e a antiga está ao lado, ela é RENOMEADA: mover não perde nada, os
  /// links do Obsidian são por nome de nota, e copiar deixaria duas memórias
  /// divergindo. Se as duas existirem, nada é mexido — decidir qual vale é dele.
  async mudarDeNome() {
    if (path.basename(this.pasta) !== NOME_DA_PASTA || fs.existsSync(this.pasta)) return;
    const antiga = path.join(path.dirname(this.pasta), NOME_ANTIGO);
    if (!fs.existsSync(antiga)) return;
    try {
      await fsp.rename(antiga, this.pasta);
      this.onDebug(`cofre renomeado: ${antiga} → ${this.pasta}`);
    } catch (err) {
      this.onDebug(`não consegui renomear ${antiga}: ${err.message}`);
    }
  }

  /// A memória já morou em ~/Documents/E.V.E, fora do Obsidian. Se ela mudou
  /// de lugar, as anotações vão junto — perder memória numa mudança de pasta
  /// seria a pior maneira de "melhorar" isso. A pasta antiga fica onde está:
  /// apagar dado do usuário por conta própria não é mudança, é descuido.
  async mudarDeCasa() {
    if (this.pasta === PASTA_ANTIGA) return;
    if (!fs.existsSync(PASTA_ANTIGA)) return;
    const jaTem = await listarArquivos(this.pasta);
    if (jaTem.length) return; // destino já em uso: não mexe

    const antigos = await listarArquivos(PASTA_ANTIGA);
    if (!antigos.length) return;
    for (const rel of antigos) {
      const destino = path.join(this.pasta, rel);
      await fsp.mkdir(path.dirname(destino), { recursive: true });
      await fsp.copyFile(path.join(PASTA_ANTIGA, rel), destino);
    }
    this.onDebug(
      `memória mudou de ${PASTA_ANTIGA} para ${this.pasta} (${antigos.length} documento(s) copiados; a pasta antiga continua lá)`
    );
  }

  /// Índice de tudo que existe, para entrar no prompt.
  /// Relê quando a pasta muda — reler 30 arquivos pequenos custa milissegundos,
  /// e o cache aqui serve para não fazer isso a cada pergunta.
  async indice() {
    const arquivos = await listarArquivos(this.pasta);
    const assinatura = arquivos.join("|");
    let marca = "";
    for (const rel of arquivos) {
      try {
        marca += (await fsp.stat(path.join(this.pasta, rel))).mtimeMs + ",";
      } catch {}
    }
    if (this.cache?.assinatura === assinatura && this.cache?.marca === marca) {
      return this.cache.itens;
    }

    const itens = [];
    for (const rel of arquivos) {
      try {
        const bruto = await fsp.readFile(path.join(this.pasta, rel), "utf8");
        const partes = lerFrontmatter(bruto);
        const nome = rel.replace(/\.md$/, "");
        itens.push({ nome, quando: quandoUsar(partes, path.basename(nome)) });
      } catch {}
    }
    itens.sort((a, b) => a.nome.localeCompare(b.nome));
    this.cache = { assinatura, marca, itens };
    return itens;
  }

  /// As linhas do índice já cortadas no orçamento. Devolve também quantas
  /// ficaram de fora, para ela poder dizer a verdade em vez de supor.
  async paraPrompt() {
    // 30/11/2026, 14:59: 37 notas, 4.960 caracteres de índice, teto de 3.600 —
    // e a ordem alfabética cortava justo as notas sobre ele (fatos/notion-*),
    // os processos e o mapa do Notion. Agora as linhas vêm sem o começo que
    // toda nota repete ("ele perguntar sobre"), com até 100 caracteres, e na
    // ordem do que mais importa: os fatos dele primeiro; aprendizados (que já
    // têm bloco próprio no prompt) e as notas que o código gera por último.
    const itens = [...(await this.indice())].sort((a, b) => prioridadeNoIndice(a.nome) - prioridadeNoIndice(b.nome) || a.nome.localeCompare(b.nome));
    const linhas = [];
    let tamanho = 0;
    for (const item of itens) {
      const linha = `- ${item.nome} — ${quandoCurto(item.quando)}`;
      if (tamanho + linha.length > TETO_INDICE) break;
      linhas.push(linha);
      tamanho += linha.length + 1;
    }
    return { linhas, total: itens.length, cortados: itens.length - linhas.length };
  }

  /// As notas que tratam do assunto da pergunta, JÁ LIDAS, para entrarem no
  /// prompt sem depender de ela decidir abrir.
  ///
  /// 05/11, 19:55: "assim que eu pagar a minha fatura, quanto vai sobrar?" —
  /// e ela respondeu "sem lançamentos de fatura ainda, me diga o valor". O
  /// valor (R$ 327,64), o dia e o plano inteiro estavam em
  /// fatos/financas-do-matheus, cujo `quando:` diz "fatura". O índice estava no
  /// prompt; ela simplesmente não abriu. Pedir no prompt "LEIA antes" não
  /// bastou — então quem abre agora é o código.
  ///
  /// A escolha é por palavras: cada palavra da pergunta (sem acento, raiz de 5
  /// letras) vale 3 se aparece no `quando:` ou no título, 1 se aparece no
  /// corpo. Pergunta de continuação ("e aí, quanto sobra?") quase não tem
  /// palavra própria — aí ficam as notas do turno anterior.
  /// Candidatas para um nome de página do Notion que não existe: pelo pedaço
  /// de id (8 hexadecimais, do começo ou do fim do id do Notion) e pelo
  /// título (as palavras do nome, na ordem). Devolve nomes de nota.
  async procurarPaginaDoNotion(pedido) {
    const pasta = path.join(this.pasta, "notion", "paginas");
    let arquivos = [];
    try {
      arquivos = (await fsp.readdir(pasta)).filter((f) => f.endsWith(".md"));
    } catch {
      return [];
    }
    // O pedaço pode vir cortado ("base-c97f", 29/11 22:46): de 4 a 8, com um
    // número pelo menos (senão "cafe" seria id).
    const pedaco = (pedido.match(/(?:^|-)((?=[0-9a-f]*\d)[0-9a-f]{4,8})$/i) || [])[1]?.toLowerCase();
    const titulo = apelido(pedaco ? pedido.slice(0, -pedaco.length).replace(/-$/, "") : pedido);
    const porId = [];
    const porTitulo = [];
    for (const f of arquivos) {
      const nome = `notion/paginas/${f.replace(/\.md$/, "")}`;
      const semId = f.replace(/-[0-9a-f]{8}\.md$/i, "");
      if (titulo && titulo !== "nota" && (semId === titulo || semId.endsWith("-" + titulo))) porTitulo.push(nome);
      if (pedaco) {
        try {
          const { dados } = lerFrontmatter(await fsp.readFile(path.join(pasta, f), "utf8"));
          if (String(dados.notion_id || "").replace(/-/g, "").toLowerCase().includes(pedaco)) porId.push(nome);
        } catch {}
      }
    }
    // Os dois juntos são o mais certo; depois título; depois só o id.
    const ambos = porId.filter((n) => porTitulo.includes(n));
    if (ambos.length) return ambos;
    if (porTitulo.length) return porTitulo;
    return porId;
  }

  /// As páginas do Notion copiadas no cofre (notionCofre.js): fora do índice,
  /// mas dentro da busca do relevantes — é por aqui que o Notion dele vira
  /// contexto sem ela decidir abrir.
  async paginasDoNotion() {
    const pasta = path.join(this.pasta, "notion", "paginas");
    let arquivos = [];
    try {
      arquivos = (await fsp.readdir(pasta)).filter((f) => f.endsWith(".md"));
    } catch {
      return [];
    }
    return arquivos.map((f) => ({ nome: `notion/paginas/${f.replace(/\.md$/, "")}`, quando: "" }));
  }

  /// As notas que a rede de busca (achaNota.js) aprende: as do índice e as
  /// páginas do Notion que têm texto dele (as que são só índice ficam fora).
  async notasParaRede() {
    const itens = [...(await this.indice()), ...(await this.paginasDoNotion())];
    const notas = [];
    for (const item of itens) {
      let lida;
      try {
        lida = await this.paraBusca(item);
      } catch {
        continue;
      }
      if (!lida) continue;
      const notion = item.nome.startsWith("notion/paginas/");
      if (notion && textoProprio(lida.limpo).length < 40) continue;
      const titulo = (lida.limpo.match(/^#\s+(.+)$/m) || [])[1] || "";
      // Do link fica só o texto que aparece ("[[fatos/x|Santa Rosa]]" → "Santa
      // Rosa"): o endereço de cada nota ligada não é assunto desta (30/11/2026,
      // depois de ligar as notas, a busca caiu de 34 para 32 acertos).
      const semEndereco = (t) => t.replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, "$1").replace(/\[\[[^\]]+\]\]/g, " ");
      const corpo = semEndereco(notion ? textoProprio(lida.limpo) : lida.limpo.replace(/^#\s+.+$/m, ""));
      notas.push({ nome: item.nome, quando: lida.quando || item.quando || "", titulo, corpo });
    }
    return notas;
  }

  /// O que a busca precisa de uma nota, guardado por data de modificação:
  /// com o Notion copiado são centenas de notas, lidas a cada pergunta.
  async paraBusca(item) {
    const arquivo = path.join(this.pasta, item.nome + ".md");
    let mtime;
    try {
      mtime = (await fsp.stat(arquivo)).mtimeMs;
    } catch {
      return null;
    }
    this.buscaCache ||= new Map();
    const guardado = this.buscaCache.get(item.nome);
    if (guardado?.mtime === mtime) return guardado;
    const bruto = await fsp.readFile(arquivo, "utf8");
    const partes = lerFrontmatter(bruto);
    const quando = item.quando || quandoUsar(partes, path.basename(item.nome));
    const limpo = extrairRelacionado(partes.corpo).corpo.trim();
    const novo = {
      mtime,
      limpo,
      quando,
      forte: new Set(raizesDe(`${quando} ${path.basename(item.nome)} ${(limpo.match(/^#\s+(.+)$/m) || [])[1] || ""}`)),
      fraco: new Set(raizesDe(limpo)),
    };
    this.buscaCache.set(item.nome, novo);
    return novo;
  }

  /// A rede que acha a nota (achaNota.js), treinada pelo main com este cofre.
  /// Sem ela (ou antes de terminar o treino), vale a busca por raiz.
  usarRede(acha) {
    this.acha = acha;
  }

  async relevantes(pergunta, { anteriores = [], maximo = 2, orcamento = TETO_NOTAS_ABERTAS, soIndice = false } = {}) {
    const raizes = raizesDe(pergunta);
    if (this.acha?.pronta && !soIndice) {
      // 30/11/2026: a rede ordena (scripts/medir-busca.js: 33 de 42 na 1ª e
      // 37 entre as 2, contra 32 e 35 da busca por raiz). A trava é a de
      // sempre: só abre nota que tem palavra da pergunta no `quando`, no
      // título ou no nome, ou que a rede tem certeza e tem palavra em comum
      // ("valeu" e "oi, tudo bem?" não abrem nada).
      const doIndice = new Map((await this.indice()).map((i) => [i.nome, i]));
      const escolhidas = [];
      for (const a of this.acha.achar(pergunta, { maximo: maximo + 3 })) {
        if (escolhidas.length >= maximo) break;
        let lida;
        try {
          lida = await this.paraBusca(doIndice.get(a.nome) || { nome: a.nome });
        } catch {
          continue;
        }
        if (!lida) continue;
        // Raiz de 4 (a antiga) ou a da rede (5 letras, e palavra de 2 como "fé").
        const forte = a.forte || raizes.some((r) => !RAIZES_DE_CONVERSA.has(r) && lida.forte.has(r));
        if (forte || (a.assunto && a.rede >= 0.6 && a.bm25 >= 2)) escolhidas.push({ nome: a.nome, pontos: Math.round(a.pontos * 10), conteudo: lida.limpo });
      }
      if (escolhidas.length || !anteriores.length) return cortarNoOrcamento(escolhidas, orcamento);
    }
    // soIndice: a guarda de nota parecida só compara com as notas DELA; as
    // páginas do Notion ocupariam as vagas e esconderiam a parecida de verdade.
    const itens = [...(await this.indice()), ...(soIndice ? [] : await this.paginasDoNotion())];
    const pontuadas = [];
    for (const item of itens) {
      let lida;
      try {
        lida = await this.paraBusca(item);
      } catch {
        continue;
      }
      if (!lida) continue;
      const { limpo, forte, fraco } = lida;
      // 30/11/2026: "o que eu fiz em junho" abria a página "Junho - 26" do
      // Notion, que só tem um link, e não a linha do tempo dele. Página do
      // Notion que é só índice (links, sem texto) não entra.
      const notion = item.nome.startsWith("notion/paginas/");
      if (notion && textoProprio(limpo).length < 40) continue;
      let pontos = 0;
      for (const r of raizes) pontos += forte.has(r) ? 3 : fraco.has(r) ? 1 : 0;
      pontuadas.push({ nome: item.nome, pontos, conteudo: limpo, notion });
    }
    // Empate: a nota de fatos dele (já resumida) antes da página crua do Notion.
    pontuadas.sort((a, b) => b.pontos - a.pontos || a.notion - b.notion);
    let escolhidas = pontuadas.filter((p) => p.pontos >= 3).slice(0, maximo);
    if (!escolhidas.length && anteriores.length) {
      escolhidas = pontuadas.filter((p) => anteriores.includes(p.nome)).slice(0, maximo);
    }
    return cortarNoOrcamento(escolhidas, orcamento);
  }

  /// A fila de leitura do Notion copiado (filaDoNotion.js), uma por cofre.
  filaDoNotion() {
    if (!this._fila || this._fila.raiz !== this.pasta) this._fila = new FilaDoNotion(this.pasta);
    return this._fila;
  }

  /// Toda leitura de página do Notion copiado passa pela fila: quantas já
  /// foram, qual é a próxima, e o aviso de quem relê (29/11/2026, 23:25).
  async consultar(nome) {
    const r = await this.lerDocumento(nome);
    if (r?.erro || r?.leitura || typeof r?.nome !== "string") return r;
    if (r.nome === "notion/mapa-do-notion") return { ...r, leitura: this.filaDoNotion().estado() };
    if (!r.nome.startsWith("notion/paginas/")) return r;
    const extra = this.filaDoNotion().registrar(r.nome);
    const conteudo = extra.relida ? r.conteudo.slice(0, 400) + "…" : r.conteudo;
    return { ...r, conteudo, ...extra, aviso: [r.aviso, extra.aviso].filter(Boolean).join(" ") || undefined };
  }

  /// Lê um documento. Aceita o nome com ou sem pasta e com ou sem .md, porque
  /// o modelo vai errar isso — e errar aqui não pode virar "não encontrei".
  async lerDocumento(nome) {
    const pedido = (nome || "").trim().replace(/\.md$/, "");
    if (!pedido) return { erro: "diga qual documento" };

    const itens = await this.indice();
    const alvo =
      itens.find((i) => i.nome === pedido) ||
      itens.find((i) => path.basename(i.nome) === path.basename(pedido)) ||
      itens.find((i) => i.nome.toLowerCase().includes(pedido.toLowerCase()));

    // Tela de sistema aprendida pelo navegador: fora do índice, mas abre
    // pelo nome que o mapa do sistema mostra.
    if (/^(sistemas\/[^/]+|notion\/paginas)\/./i.test(pedido)) {
      const arquivo = path.resolve(this.pasta, pedido + ".md");
      if (arquivo.startsWith(path.resolve(this.pasta) + path.sep) && fs.existsSync(arquivo)) {
        const { dados, corpo } = lerFrontmatter(await fsp.readFile(arquivo, "utf8"));
        return {
          nome: pedido,
          quando: dados.quando,
          conteudo: corpo.trim().slice(0, LIMITE_LEITURA),
          truncado: corpo.length > LIMITE_LEITURA || undefined,
        };
      }
    }

    // Página do Notion com o nome errado (29/11, 18:15: 16 "não existe"
    // seguidos — o nome antigo, de antes da cópia refazer, e nomes inventados
    // como "nota-255ea19b"). Procura pelo pedaço do id e pelo título.
    if (!alvo && /^notion\/paginas\//i.test(pedido)) {
      const achadas = await this.procurarPaginaDoNotion(pedido.slice("notion/paginas/".length));
      if (achadas.length === 1) {
        const lida = await this.lerDocumento(achadas[0]);
        return { ...lida, aviso: `"${pedido}" não existe; esta é "${achadas[0]}". Use os nomes exatos do mapa.` };
      }
      return {
        erro:
          `não existe "${pedido}". Os nomes das páginas do Notion estão em notion/mapa-do-notion: ` +
          "abra o mapa e copie o nome exato (não invente pelo padrão).",
        parecidas: achadas.length ? achadas.slice(0, 8) : undefined,
      };
    }

    if (!alvo) {
      return {
        erro: `não existe "${pedido}" na memória`,
        disponiveis: itens.map((i) => i.nome).slice(0, 30),
      };
    }

    const bruto = await fsp.readFile(path.join(this.pasta, alvo.nome + ".md"), "utf8");
    const { dados, corpo } = lerFrontmatter(bruto);
    // As notas ligadas a esta, para ela saber o que abrir em seguida sem
    // adivinhar nome: o perfil aponta para a Hortência, a Hortência para a
    // igreja, e é seguindo isso que o cofre vira um cérebro e não uma gaveta.
    const ligadas = [...new Set(
      [...corpo.matchAll(/\[\[([^\]]+)\]\]/g)]
        .map((x) => resolverLink(x[1], itens))
        .filter((n) => n && n !== alvo.nome)
    )];
    return {
      nome: alvo.nome,
      quando: dados.quando || alvo.quando,
      ligadas: ligadas.length ? ligadas : undefined,
      conteudo: corpo.trim().slice(0, LIMITE_LEITURA),
      truncado: corpo.length > LIMITE_LEITURA || undefined,
    };
  }

  /// Escreve ou atualiza um documento.
  /// Sobrescrever guarda .bak: uma memória apagada por engano é pior que um
  /// arquivo apagado por engano, porque ela some sem ninguém notar na hora.
  /// Grava uma nota no cofre, num formato só.
  ///
  /// O que estava torto antes, e dá para ver no cofre dele:
  ///
  ///   # fatos-perfil-matheus-atualizacao     ← slug como título
  ///   # Atualizações de perfil - Matheus     ← e o título de verdade embaixo
  ///
  /// Dois H1 no mesmo arquivo, porque esta função escrevia `# ${nome}` e ela
  /// também escrevia um título no conteúdo. E o nome carregava o nome da pasta
  /// de novo (`fatos/fatos-perfil-matheus`), o que no Obsidian lê como gagueira.
  ///
  /// Agora: um H1, humano; o slug não repete a pasta; e a nota pode apontar
  /// para outras com [[link]], que é o que faz o cofre virar um cofre em vez de
  /// quinze arquivos soltos.
  async anotar({ nome, titulo, quando, conteudo, pasta, relacionado } = {}) {
    if (!nome?.trim()) return { erro: "a nota precisa de nome" };
    // 29/11/2026, 22:49: nome "fatos/notion-rotina" sem `pasta` virou
    // processos/fatos-notion-rotina. A pasta no nome vale quando a chamada
    // não diz outra.
    const pastaNoNome = String(nome).trim().match(/^(fatos|processos|aprendizados)\//i);
    if (!pasta && pastaNoNome) pasta = pastaNoNome[1].toLowerCase();
    pasta = pasta || "processos";
    if (!conteudo?.trim()) return { erro: "a nota precisa de conteúdo" };

    // Antes de qualquer medida: o texto limpo. A guarda de perda compara
    // tamanhos, e o `\n` literal INFLA o tamanho — o blob de uma linha que
    // estragou a nota do Alelo passou pela guarda justamente por ser maior.
    conteudo = normalizarConteudo(conteudo);
    if (!conteudo) return { erro: "a nota precisa de conteúdo" };

    // 24/11: "quando: agora, ao analisar o calendário". Essa linha é o que faz
    // a nota abrir depois; um momento que já passou não abre nunca mais.
    const semPrefixo = String(quando || "").trim().replace(/^quando:?\s*/i, "");
    if (/^(agora|hoje|ontem|amanhã|neste momento|nesta conversa|imediatamente)(?![\p{L}\d])/iu.test(semPrefixo)) {
      return {
        erro:
          `"quando: ${quando}" só vale para este momento, e a nota não abriria depois. Chame de novo ` +
          "dizendo que pergunta FUTURA dele precisa dela (ex.: \"ele perguntar de aniversário ou data de alguém\").",
      };
    }

    const subpasta = /^fatos/i.test(pasta) ? "fatos" : /^aprend/i.test(pasta) ? "aprendizados" : "processos";
    if (subpasta === "fatos") this._fila?.anotou();
    // O nome não repete a pasta: "fatos/fatos-perfil" vira "fatos/perfil".
    const slug = apelido(String(nome).replace(new RegExp(`^${subpasta}[-/\\s]+`, "i"), ""));
    const arquivo = path.join(subpasta, slug + ".md");
    const caminho = path.join(this.pasta, arquivo);
    await fsp.mkdir(path.dirname(caminho), { recursive: true });

    // SUBSTITUIR UMA NOTA GRANDE POR UM PEDAÇO DELA NÃO PASSA.
    //
    // 02/11: ela leu `hortencia-barbosa-leote` (3.106 bytes, o perfil acadêmico
    // inteiro, tirado de um PDF dele), e depois gravou uma atualização de 809
    // bytes com o MESMO nome. O backup salvou, mas nem ele nem eu teríamos
    // notado — a nota simplesmente perdeu dois terços.
    //
    // A recusa devolve o conteúdo atual junto. Assim ela não precisa de outra
    // rodada para descobrir o que apagaria: já tem o texto em mãos para juntar
    // com o acréscimo e gravar de uma vez.
    // NOTA NOVA SOBRE ASSUNTO QUE JÁ TEM NOTA NÃO PASSA DE PRIMEIRA.
    //
    // 04/11 e 07/11: com fatos/financas-do-matheus já dizendo "10% de cada
    // parcela, assim que cai", ela criou fatos/regra-dizimo-matheus, depois
    // processos/despesas-variaveis-matheus, depois
    // processos/regra-dizimo-pagamento-cai — três notas soltas do mesmo
    // assunto, e a principal sem a informação nova. A recusa devolve a nota
    // que já existe, para ela reescrever ali. Se for mesmo outro assunto,
    // a segunda chamada com o mesmo nome passa.
    if (!fs.existsSync(caminho) && this.recusadaPorParecida !== slug) {
      // Só nota DELA conta (fatos/, processos/, aprendizados/). As da raiz
      // (CEREBRO, MEMORIA, GLOSSARIO…) o código gera a cada abertura; em
      // 27/11/2026, 17:29 a CEREBRO.md recusou duas notas novas e a recusa
      // mandou gravar numa "pasta CEREBRO" que não existe.
      // 29/11/2026, 18:10: "notion-estudos" recusada por parecer
      // "notion-hobbies-e-gostos". O que casava era o de todo `quando:`
      // ("ele PERGUNTAR sobre ... de MATHEUS"). Raiz que está no `quando` de
      // muitas notas (40%+, com 3 ou mais notas) não diz o assunto: sai daqui.
      const minhas = (await this.indice()).filter((i) => /^(fatos|processos|aprendizados)\//.test(i.nome));
      const contagem = new Map();
      for (const i of minhas) for (const r of new Set(raizesDe(i.quando))) contagem.set(r, (contagem.get(r) || 0) + 1);
      const comuns = new Set([...contagem].filter(([, n]) => minhas.length >= 3 && n / minhas.length >= 0.4).map(([r]) => r));
      const consulta = raizesDe(`${quando || ""} ${titulo || ""} ${nome}`).filter((r) => !comuns.has(r)).join(" ");
      const parecidas = await this.relevantes(consulta, { maximo: 3, orcamento: 4000, soIndice: true });
      // 30/11/2026, 14:10: "notion-pessoas" e "notion-estudos" recusadas por
      // parecer "notion-hobbies-e-gostos". Nota de uma SÉRIE (o mesmo começo
      // em 2 ou mais notas, como notion-*) com outro nome é outro assunto.
      const primeiro = (n) => path.basename(n).split("-")[0];
      const serie = (n) => minhas.filter((i) => primeiro(i.nome) === primeiro(n)).length >= 2;
      const irma = (p) => primeiro(p.nome) === primeiro(slug) && path.basename(p.nome) !== slug && serie(p.nome);
      const parecida = parecidas.find((p) => /^(fatos|processos|aprendizados)\//.test(p.nome) && !irma(p));
      if (parecida && parecida.pontos >= 5) {
        this.recusadaPorParecida = slug;
        return {
          erro:
            `já existe "${parecida.nome}" sobre este assunto. Reescreva ELA com anotar_memoria ` +
            `(nome "${path.basename(parecida.nome)}", pasta "${parecida.nome.split("/")[0]}"), juntando o ` +
            "que é novo ao texto abaixo — não crie outra nota. Se for mesmo outro assunto, chame de novo " +
            "com o mesmo nome e eu crio.",
          conteudo_atual: parecida.conteudo,
        };
      }
    }
    this.recusadaPorParecida = null;

    let anterior = null;
    let juntou = 0; // linhas novas que o código juntou à nota (ver juntarNotas)
    if (fs.existsSync(caminho)) {
      anterior = await fsp.readFile(caminho, "utf8");
      const vaiVirar = conteudo.trim().length;
      const era = anterior.replace(/^---[\s\S]*?---\n/, "").trim().length;
      // 10/11: "leia o projeto do app e anote" — a nota do app foi recusada
      // por parecer a do grupo, e ela escreveu o app POR CIMA da do grupo:
      // 3.541 caracteres novos, nada dos membros, do Instagram e dos encontros.
      // O tamanho subiu, então a trava de baixo não viu. Esta olha o que FICA.
      const palavrasDe = (t) => new Set((t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]{5,}/g)) || []);
      const velhas = [...palavrasDe(anterior.replace(/^---[\s\S]*?---\n/, ""))];
      const novas = palavrasDe(conteudo);
      const ficam = velhas.filter((w) => novas.has(w)).length / (velhas.length || 1);
      const encolhe = era > 500 && vaiVirar < era * 0.5;
      // 29/11/2026, 22:43 a 22:49: sete recusas seguidas de "fatos/notion-rotina"
      // (40% a 49% do texto ficavam), e ela foi gravar cópias soltas no home
      // e pedir para apagá-las. Recusar o texto da MESMA nota só fazia ela
      // andar em círculos. Agora o código junta: tudo o que a nota dizia
      // fica, e o que é novo entra no fim. Só o outro assunto (quase nada em
      // comum) continua recusado, como em 10/11.
      const outroAssunto = !encolhe && era > 200 && velhas.length >= 15 && ficam < 0.25;
      if ((encolhe || (era > 200 && velhas.length >= 15 && ficam < 0.5)) && !outroAssunto) {
        const juntado = juntarNotas(anterior, conteudo);
        if (!juntado.novas) {
          return { ok: true, igual: true, nome: arquivo.replace(/\.md$/, ""), aviso: "a nota já dizia tudo isso: nada mudou." };
        }
        conteudo = juntado.texto;
        juntou = juntado.novas;
      }
      if (outroAssunto) {
        return {
          erro:
            `a nota "${arquivo}" seria SUBSTITUÍDA: só ${Math.round(ficam * 100)}% do que ela diz continua no texto novo. ` +
            "Se é outro assunto, anote com OUTRO nome (e ponha esta nota em relacionado). Se é a mesma, " +
            "mande o texto abaixo inteiro mais o que é novo.",
          conteudo_atual: anterior,
        };
      }
      if (!juntou && era > 500 && vaiVirar < era * 0.5) {
        return {
          erro:
            `a nota "${arquivo}" tem ${era} caracteres e você mandou ${vaiVirar}: isso APAGA ` +
            "mais da metade dela. Se é um acréscimo, chame anotar_memoria DE NOVO com o " +
            "texto abaixo mais o seu acréscimo — não use write_file, que não escreve no cofre. " +
            "O conteúdo atual segue aqui.",
          conteudo_atual: anterior,
        };
      }
    }

    let backup;
    if (anterior !== null) {
      backup = caminho + ".bak";
      await fsp.copyFile(caminho, backup);
    }

    const { titulo: tituloDoCorpo, corpo: corpoComLinks } = separarTitulo(conteudo.trim());
    const cabeca = (titulo || tituloDoCorpo || humanizar(slug)).trim();

    // Os links vêm de três lugares e viram UMA seção: o `relacionado` da
    // chamada, a seção que ela escreveu no conteúdo, e os que a nota já tinha
    // — reescrever a nota inteira para corrigir uma linha não pode desligá-la
    // do resto do cofre. Só fica o que aponta para nota que existe.
    const { corpo, links: doCorpo } = extrairRelacionado(corpoComLinks);
    const deAntes = anterior !== null ? extrairRelacionado(lerFrontmatter(anterior).corpo).links : [];
    const pedidos = [
      ...(Array.isArray(relacionado) ? relacionado : relacionado ? [relacionado] : []),
      ...doCorpo,
      ...deAntes,
    ].filter((x) => typeof x === "string" && x.trim());
    const itens = await this.indice();
    const proprio = `${subpasta}/${slug}`;
    const ligadas = [], semNota = [];
    for (const pedido of pedidos) {
      const nome = resolverLink(pedido, itens);
      if (!nome) semNota.push(limparLink(pedido));
      else if (nome !== proprio && !ligadas.includes(nome)) ligadas.push(nome);
    }

    const texto = [
      "---",
      `quando: ${(quando || nome).replace(/\n/g, " ").trim()}`,
      `atualizado: ${diaLocal()}`,
      `tags: [${subpasta === "fatos" ? "fato" : "processo"}]`,
      "---",
      "",
      `# ${cabeca}`,
      "",
      corpo,
      ...secaoRelacionado(ligadas, slug),
      "",
    ].join("\n");

    await fsp.writeFile(caminho, texto);
    const devolvidas = await this.ligarDeVolta(proprio, ligadas);
    this.cache = null;
    await this.gerarMapa();
    this.onDebug(`memória anotada: ${arquivo}${backup ? " (com backup)" : ""}`);
    return {
      ok: true,
      nome: arquivo.replace(/\.md$/, ""),
      titulo: cabeca,
      backup: backup ? path.basename(backup) : undefined,
      ligada_a: ligadas.length ? ligadas : undefined,
      juntou: juntou
        ? `o texto novo apagaria parte da nota, então juntei: ficou tudo o que ela dizia, mais ${juntou} linha(s) nova(s) no fim. Não precisa gravar de novo.`
        : undefined,
      ligacao_de_volta: devolvidas.length ? devolvidas : undefined,
      links_sem_nota: semNota.length
        ? `${[...new Set(semNota)].join(", ")}: não existe nota com esse nome, então não liguei. ` +
          "Se a pessoa ou o assunto merece nota própria, crie e ligue."
        : undefined,
    };
  }

  /// Grava uma nota que o CÓDIGO gera (hoje, as telas e o mapa de um sistema,
  /// do navegador.js). Não passa pelas guardas do anotar — o texto não vem do
  /// modelo —, mas segue a regra da memória: só dentro do cofre, e quem
  /// reescreve guarda .bak antes.
  async gravarGerada(relativo, texto) {
    const raiz = path.resolve(this.pasta);
    const arquivo = path.resolve(raiz, relativo);
    if (!arquivo.startsWith(raiz + path.sep) || !arquivo.endsWith(".md")) throw new Error(`fora do cofre: ${relativo}`);
    await fsp.mkdir(path.dirname(arquivo), { recursive: true });
    if (fs.existsSync(arquivo)) {
      const antes = await fsp.readFile(arquivo, "utf8");
      if (antes === texto) return { ok: true, igual: true };
      await fsp.copyFile(arquivo, arquivo + ".bak");
    }
    await fsp.writeFile(arquivo, texto);
    this.cache = null;
    return { ok: true };
  }

  /// Link nos dois sentidos. Quando a nota da igreja aponta para a Hortência,
  /// a da Hortência passa a apontar para a igreja — sem isso, quem abre a
  /// Hortência não fica sabendo que existe a outra, e o grafo só tem setas que
  /// saem das notas novas. Só ACRESCENTA uma linha na seção Relacionado da
  /// outra nota; o texto dela não é tocado.
  async ligarDeVolta(proprio, ligadas) {
    const feitas = [];
    for (const outra of ligadas) {
      const arquivo = path.join(this.pasta, outra + ".md");
      try {
        const texto = await fsp.readFile(arquivo, "utf8");
        const jaTem = [...texto.matchAll(/\[\[([^\]]+)\]\]/g)]
          .some((x) => path.basename(limparLink(x[1])) === path.basename(proprio));
        if (jaTem) continue;
        const linha = `- [[${proprio}]]`;
        const secao = texto.match(/\n#{2,3}\s+Relacionad[oa]s?\s*\n([\s\S]*?)(?=\n#{1,3}\s|$)/i);
        let novo;
        if (secao) {
          const fim = secao.index + secao[0].length;
          novo = texto.slice(0, fim).replace(/\s*$/, "") + "\n" + linha + "\n" + texto.slice(fim).replace(/^\s*\n/, "");
        } else {
          novo = texto.replace(/\s*$/, "") + "\n\n## Relacionado\n" + linha + "\n";
        }
        await fsp.writeFile(arquivo, novo);
        feitas.push(outra);
      } catch {}
    }
    return feitas;
  }

  /// Mapa com links do Obsidian, para VOCÊ navegar. É gerado, não é a verdade:
  /// a verdade são os arquivos. Por isso o aviso no topo.
  async gerarMapa() {
    try {
      const itens = await this.indice();
      const linhas = [
        "---",
        "quando: nunca — este arquivo é gerado automaticamente",
        "---",
        "",
        "# Memória da Sexta-Feira",
        "",
        `*Gerado automaticamente. ${itens.length} documento(s). Editar aqui não muda nada —`,
        "o que vale é o `quando:` dentro de cada arquivo.*",
        "",
        "Ver também: [[CEREBRO]] · [[APRENDIZADOS]] · [[CONVERSAS]]",
        "",
      ];
      for (const grupo of ["processos", "fatos", "aprendizados", "sistemas"]) {
        const doGrupo = itens.filter((i) => i.nome.startsWith(grupo + "/"));
        if (!doGrupo.length) continue;
        linhas.push(`## ${grupo}`, "");
        for (const i of doGrupo) linhas.push(`- [[${i.nome}]] — ${i.quando}`);
        linhas.push("");
      }
      const soltos = itens.filter((i) => !i.nome.includes("/"));
      if (soltos.length) {
        linhas.push("## soltos", "");
        for (const i of soltos) linhas.push(`- [[${i.nome}]] — ${i.quando}`);
      }
      await fsp.writeFile(path.join(this.pasta, MAPA), linhas.join("\n") + "\n");
    } catch (err) {
      this.onDebug("não consegui gerar o mapa: " + err.message);
    }
  }
}

module.exports = {
  Memoria,
  apelido,
  lerFrontmatter,
  quandoUsar,
  PASTA,
  cofreDoObsidian,
  TETO_INDICE,
  FORA_DA_MEMORIA,
  TETO_NOTAS_ABERTAS,
  raizesDe,
};
