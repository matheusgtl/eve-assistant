// filaDoNotion.js — o que ela já leu do Notion copiado, contado pelo CÓDIGO.
//
// 29/11/2026, 23:25: no /conhecer-matheus ela leu as mesmas ~20 pastas
// ("📁", "💭", que só listam datas) cinco, seis vezes cada, pelo
// consultar_memoria, pelo read_file e copiando para /tmp. A nota de progresso
// que ELA mantinha dizia "90 páginas lidas"; tinham sido 7 páginas de verdade,
// e nenhum fato anotado. Contar e escolher a próxima não pode ficar com o
// modelo: cada leitura de página do cofre passa por aqui, que devolve quantas
// já foram, qual é a próxima que falta e um lembrete de anotar.
//
// O que foi lido fica em `<cofre>/notion/.lidas.json` (o Obsidian não lista
// arquivo com ponto): o "Continua" do dia seguinte começa de onde parou.
// Página que o Notion editou depois de lida volta para a fila.

"use strict";

const fs = require("node:fs");
const path = require("node:path");

const MAPA = "notion/mapa-do-notion";
const ARQUIVO = "notion/.lidas.json";
const RELIDA_MS = 20 * 60_000; // ler de novo antes disso é andar em círculos
const PAGINAS_SEM_ANOTAR = 5;

class FilaDoNotion {
  constructor(raiz) {
    this.raiz = raiz;
    this.lidas = this.carregar();
    this.semAnotar = 0;
  }

  carregar() {
    try {
      return JSON.parse(fs.readFileSync(path.join(this.raiz, ARQUIVO), "utf8")) || {};
    } catch {
      return {};
    }
  }

  salvar() {
    try {
      fs.writeFileSync(path.join(this.raiz, ARQUIVO), JSON.stringify(this.lidas, null, 1));
    } catch {}
  }

  /// As notas do mapa, na ordem dele: [{ nome, titulo, base }].
  ordem() {
    let texto = "";
    try {
      texto = fs.readFileSync(path.join(this.raiz, MAPA + ".md"), "utf8");
    } catch {
      return [];
    }
    return [...texto.matchAll(/^- \[\[(notion\/paginas\/[^|\]]+)\|?([^\]]*)\]\]\s*—\s*(\S+?),/gm)].map((m) => ({
      nome: m[1],
      titulo: m[2].trim(),
      base: m[3] === "base",
    }));
  }

  /// A data de edição NO NOTION (frontmatter `notion_editado`). 30/11/2026,
  /// 14:08: a cópia do esquema 3 reescreveu as 165 notas enquanto ela lia, e
  /// a hora do arquivo dizia que todas tinham mudado. Mudou é o Notion mudar.
  editado(nome) {
    try {
      const texto = fs.readFileSync(path.join(this.raiz, nome + ".md"), "utf8").slice(0, 600);
      return (texto.match(/^notion_editado:\s*(\S+)/m) || [])[1] || "";
    } catch {
      return "";
    }
  }

  /// { em, editado } (o formato antigo era só o número).
  registro(nome) {
    const r = this.lidas[nome];
    return typeof r === "number" ? { em: r, editado: "" } : r || null;
  }

  /// Lida, e o Notion não mudou a página desde então?
  jaLida(nome) {
    const r = this.registro(nome);
    return !!r && (!r.editado || r.editado === this.editado(nome));
  }

  /// Onde a leitura está: páginas (as pastas não contam), lidas e a próxima.
  estado() {
    const paginas = this.ordem().filter((i) => !i.base);
    const faltam = paginas.filter((i) => !this.jaLida(i.nome));
    const proxima = faltam[0];
    return {
      lidas: `${paginas.length - faltam.length} de ${paginas.length} páginas`,
      faltam: faltam.length,
      proxima: proxima ? `${proxima.nome}${proxima.titulo ? ` (${proxima.titulo})` : ""}` : undefined,
      fim: !faltam.length && paginas.length ? "todas as páginas do mapa já foram lidas" : undefined,
    };
  }

  /// Ela abriu `nome`. Devolve o que acrescentar ao resultado da leitura.
  registrar(nome) {
    const item = this.ordem().find((i) => i.nome === nome);
    const antes = this.registro(nome)?.em;
    const relida = !!antes && Date.now() - antes < RELIDA_MS && this.jaLida(nome);
    this.lidas[nome] = { em: Date.now(), editado: this.editado(nome) };
    this.salvar();
    if (!relida && !item?.base) this.semAnotar++;
    const leitura = this.estado();
    const extra = { leitura };
    if (relida) {
      const min = Math.max(1, Math.round((Date.now() - antes) / 60_000));
      extra.relida = true;
      extra.aviso =
        `Você já leu esta há ${min} min. Não leia de novo (nem por read_file ou cópia): ` +
        (leitura.proxima ? `a próxima que falta é ${leitura.proxima}.` : "todas as páginas já foram lidas; anote e termine.");
    } else if (item?.base) {
      extra.aviso = "Isto é uma pasta: só lista as páginas de dentro. Abra as páginas pelos links, não a pasta de novo.";
    }
    if (this.semAnotar >= PAGINAS_SEM_ANOTAR) {
      extra.lembrete =
        `Você leu ${this.semAnotar} páginas sem anotar nenhum fato. Antes da próxima, anote com anotar_memoria ` +
        "(pasta fatos, nome fatos/notion-<assunto>) o que aprendeu delas sobre ele.";
    }
    return extra;
  }

  /// Ela anotou um fato: o lembrete recomeça.
  anotou() {
    this.semAnotar = 0;
  }
}

module.exports = { FilaDoNotion, RELIDA_MS, PAGINAS_SEM_ANOTAR, ARQUIVO };
