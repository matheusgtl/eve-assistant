// navegador.js — o navegador dela: abre um sistema web, lê as telas, navega
// por elas e aprende como o sistema é.
//
// 29/11/2026: "queria que ela lesse o sistema que desenvolvi no trabalho para
// ela ter contexto e ir aprendendo". O read_webpage não serve para isso: é um
// GET solto, sem cookie, então um sistema com login só devolve a tela de
// login, e um sistema montado em JavaScript devolve uma página vazia. Aqui é
// uma janela de navegador de verdade (Electron), com sessão própria e
// PERSISTENTE: ele entra uma vez com o usuário e a senha dele, e ela continua
// entrando nas próximas vezes.
//
// Este arquivo não conhece o Electron. Quem mostra a janela é o main.js, que
// entrega aqui uma "aba" com cinco funções (carregar, executar, url, voltar,
// mostrar). Assim as travas e o aprendizado são testados sem abrir nada.
//
// AS TRAVAS (em código, como o resto dela):
//   1. SENHA É DELE. Ela não digita em campo de senha, nem em formulário que
//      tem campo de senha. Tela de login volta com um aviso para ele entrar
//      na janela.
//   2. CLIQUE QUE MUDA DADO ESPERA O SIM. É um sistema de trabalho: "Excluir",
//      "Salvar", "Enviar", "Aprovar", "Pagar", "Sair"... e qualquer botão que
//      manda formulário com POST pedem confirmação. Navegar (link, menu, aba,
//      filtro, pesquisar) segue livre, porque não muda nada.
//   3. APRENDER SÓ NAVEGA. A exploração segue apenas links do mesmo endereço,
//      nunca clica em botão, nunca manda formulário, nunca segue link de
//      sair/excluir, e não baixa arquivo. Tem teto de telas.
//   4. O QUE FICA NO COFRE É A ESTRUTURA. Cada tela vira uma nota com título,
//      seções, campos, botões, colunas e para onde ela leva — o "mapa" do
//      sistema. O texto vai só num trecho curto, e linhas de tabela (os dados
//      de cliente, de pedido) não vão: é sistema de trabalho, e o que ensina o
//      sistema é a forma das telas, não o conteúdo de cada registro.

"use strict";

// Data local, não UTC: depois das 21h o UTC já é amanhã (01/12/2026).
const diaLocal = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fsp = require("node:fs/promises");
const path = require("node:path");
const { temSegredo } = require("./segredos.js");
const { apelido } = require("./memoria.js");

// 29/11/2026: de 12 mil para 6 mil. Num pedido ela leu 16 telas, e cada
// leitura volta inteira em cada rodada seguinte do mesmo pedido.
const LIMITE_TEXTO = 6_000; // caracteres do texto da tela por leitura
const CLIQUES_ATE_A_DICA = 5; // cliques seguidos antes de apontar o aprender
const LIMITE_ELEMENTOS = 120; // itens numerados entregues ao cérebro
const TRECHO_NA_NOTA = 1_500; // texto da tela que vai para a nota no cofre
const APRENDER_PADRAO = 25; // telas por exploração
const APRENDER_MAXIMO = 60;
const PASTA_SISTEMAS = "sistemas";
const PRAZO_LOGIN = 3 * 60_000; // quanto ela espera ele entrar na janela

/// O mesmo endereço, sem contar barra no fim nem âncora.
function mesmoEndereco(a, b) {
  const norma = (x) => {
    try {
      const u = new URL(x);
      if (!/^#!?\//.test(u.hash)) u.hash = "";
      return u.href.replace(/\/+$/, "");
    } catch {
      return String(x || "");
    }
  };
  return !!a && norma(a) === norma(b);
}
const MARCA_ANOTACOES = "## Anotações";

// O que um clique pode fazer de irreversível num sistema de trabalho. Fica no
// texto do botão, no title/aria-label e no endereço do link.
// Verbos, não substantivos: "Processos" e "Pagamentos" são menus e navegam;
// "Processar" e "Pagar" fazem. Apagar fica largo de propósito ("Excluídos"
// pedir o sim custa uma pergunta; um "Excluir" que passa não tem volta).
const PALAVRAS_DE_RISCO = new RegExp(
  "(?<![a-zà-ú])(" +
    [
      "exclu", "apag", "delet", "remov", "descart(ar|e)\\b", "cancel(ar|e)\\b", "estorn(ar|e|o)\\b", "revog(ar|ue)\\b",
      "salv(ar|e)\\b", "grav(ar|e)\\b", "envi(ar|e)\\b", "submit", "send\\b", "save\\b", "cancel\\b",
      "confirm(ar|e)?\\b", "conclu(ir|a)\\b", "finaliz(ar|e)\\b", "efetiv(ar|e)\\b", "aprov(ar|e)\\b", "approve",
      "reprov(ar|e)\\b", "rejeit(ar|e)\\b", "reject", "recus(ar|e)\\b", "assin(ar|e)\\b", "pag(ar|ue)\\b", "pay\\b",
      "transfer(ir|e)\\b", "public(ar|e)\\b", "import(ar|e)\\b", "process(ar|e)\\b", "fatur(ar|e)\\b",
      "encerr(ar|e)\\b", "desativ(ar|e)\\b", "inativ(ar|e)\\b", "bloque(ar|ie)\\b", "reset", "zerar", "limpar\\b",
      "restaur(ar|e)\\b", "sair\\b", "logout", "log out", "logoff", "sign ?out", "desconect",
    ].join("|") +
    ")",
  "i"
);

// "Sair" desloga ele; na exploração isso acabaria com a sessão no meio.
const ARQUIVO_PARA_BAIXAR = /\.(pdf|xlsx?|csv|zip|rar|7z|docx?|pptx?|xml|ofx|txt|png|jpe?g|gif|mp4|mp3)(\?|#|$)/i;

/// Script que roda DENTRO da página e devolve o que ela precisa ver. Marca
/// cada item clicável com data-sexta="N" para o clique achar o mesmo item.
/// É string porque vai pelo executeJavaScript do Electron.
const EXTRAIR = `(() => {
  const visivel = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };
  const limpo = (t) => String(t || "").replace(/\\s+/g, " ").trim();
  const rotulo = (el) => {
    if (el.id) {
      const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
      if (l) return limpo(l.innerText);
    }
    const pai = el.closest("label");
    if (pai) return limpo(pai.innerText);
    return limpo(el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("title") || el.name || "");
  };
  document.querySelectorAll("[data-sexta]").forEach((el) => el.removeAttribute("data-sexta"));
  const seletor = 'a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=link], [role=tab], [role=menuitem], [onclick]';
  const elementos = [];
  let n = 0;
  for (const el of document.querySelectorAll(seletor)) {
    if (elementos.length >= ${LIMITE_ELEMENTOS}) break;
    if (!visivel(el) || el.closest("[data-sexta]")) continue;
    const tag = el.tagName.toLowerCase();
    const tipoInput = (el.getAttribute("type") || "").toLowerCase();
    const campo = tag === "select" || tag === "textarea" || (tag === "input" && !["button", "submit", "reset", "image", "checkbox", "radio"].includes(tipoInput));
    const form = el.form || el.closest("form");
    const item = {
      n: ++n,
      tipo: tag === "a" ? "link" : campo ? "campo" : tipoInput === "checkbox" || tipoInput === "radio" ? tipoInput : "botao",
      texto: limpo(
        tag === "select" ? (el.selectedOptions[0] || {}).text
        : campo ? (tipoInput === "password" ? "" : el.value)
        : el.innerText || el.value || el.getAttribute("aria-label") || el.getAttribute("title") || el.getAttribute("alt") || ""
      ).slice(0, 80),
    };
    if (tag === "a") item.href = el.href;
    if (campo) {
      item.campo = tag === "input" ? tipoInput || "text" : tag;
      item.rotulo = rotulo(el).slice(0, 80);
      if (tag === "select") item.opcoes = [...el.options].slice(0, 12).map((o) => limpo(o.text)).filter(Boolean);
    }
    if (!campo && (tag === "button" || tag === "input")) {
      item.envia = (tag === "input" ? tipoInput === "submit" || tipoInput === "image" : (el.getAttribute("type") || "submit") === "submit") && !!form;
    }
    if (form) {
      item.metodo = (form.getAttribute("method") || "get").toLowerCase();
      item.formSenha = !!form.querySelector("input[type=password]");
    }
    if (el.getAttribute("title") || el.getAttribute("aria-label")) item.dica = limpo(el.getAttribute("title") || el.getAttribute("aria-label")).slice(0, 80);
    el.setAttribute("data-sexta", String(item.n));
    elementos.push(item);
  }
  const colunas = [...document.querySelectorAll("table")].slice(0, 6).map((t) =>
    [...t.querySelectorAll("thead th, tr:first-child th")].map((th) => limpo(th.innerText)).filter(Boolean).slice(0, 20)
  ).filter((c) => c.length);
  const titulos = [...document.querySelectorAll("h1, h2, h3, legend, [role=heading]")].filter(visivel).map((h) => limpo(h.innerText)).filter(Boolean).slice(0, 25);
  const menus = [...document.querySelectorAll("nav a, [role=navigation] a, aside a, [role=menu] a, [role=menuitem]")].filter(visivel).map((a) => limpo(a.innerText)).filter(Boolean).slice(0, 40);
  // Texto sem as linhas das tabelas: o que ensina é a forma da tela. Sai do
  // innerText da página viva (um clone solto perde as quebras e mostra o oculto).
  let textoSemTabela = document.body ? document.body.innerText : "";
  for (const tb of document.querySelectorAll("tbody")) {
    const linhas = tb.innerText;
    if (linhas && linhas.trim()) textoSemTabela = textoSemTabela.split(linhas).join("\\n");
  }
  textoSemTabela = limpo(textoSemTabela);
  return {
    url: location.href,
    titulo: limpo(document.title),
    texto: (document.body ? document.body.innerText : "").replace(/\\n{3,}/g, "\\n\\n").trim(),
    textoSemTabela,
    elementos,
    titulos,
    menus,
    colunas,
    // Só campo de senha VISÍVEL é login: sistema logado costuma ter um "trocar
    // senha" escondido no DOM, e contar esse travaria tudo como se fosse login.
    senha: [...document.querySelectorAll("input[type=password]")].some(visivel),
  };
})()`;

/// Clique pelo número marcado. Devolve false se o item sumiu (a tela mudou).
const clicarEm = (n) => `(() => {
  const el = document.querySelector('[data-sexta="${Number(n)}"]');
  if (!el) return false;
  el.scrollIntoView({ block: "center" });
  el.click();
  return true;
})()`;

/// Digitar como gente: pelo setter nativo, para React/Vue/Angular verem a
/// mudança (atribuir `.value` direto não dispara o estado deles).
const digitarEm = (n, texto, enter) => `(() => {
  const el = document.querySelector('[data-sexta="${Number(n)}"]');
  if (!el) return false;
  el.focus();
  const valor = ${JSON.stringify(String(texto))};
  if (el.tagName === "SELECT") {
    const op = [...el.options].find((o) => o.text.trim().toLowerCase() === valor.toLowerCase() || o.value === valor);
    if (!op) return "sem-opcao";
    el.value = op.value;
  } else {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, valor);
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  if (${!!enter}) {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
    if (el.form) el.form.requestSubmit ? el.form.requestSubmit() : el.form.submit();
  }
  return true;
})()`;

// ---------------------------------------------------------------------------
// Regras puras (testadas sem navegador)
// ---------------------------------------------------------------------------

/// Por que este clique precisa do sim dele, ou null se é só navegar.
function riscoDoClique(el) {
  if (!el) return null;
  const onde = `${el.texto || ""} ${el.dica || ""} ${el.tipo === "link" ? decodeURIComponentSeguro(el.href || "") : ""}`;
  const palavra = onde.match(PALAVRAS_DE_RISCO);
  if (palavra) return `"${el.texto || el.dica || palavra[0]}" pode mudar ou apagar dado no sistema`;
  if (el.envia && el.metodo === "post") return `"${el.texto || "este botão"}" envia um formulário`;
  return null;
}

function decodeURIComponentSeguro(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/// O "molde" de uma tela. Duas regras:
///   • /clientes/1 e /clientes/2 são a MESMA tela com registros diferentes:
///     número, uuid e código longo no caminho viram ":id", e da busca (?id=7)
///     ficam só os nomes. Sem isto a exploração percorreria os dados (cliente
///     por cliente) em vez das telas, e cada registro viraria uma nota.
///   • outro #fragmento é a mesma tela — exceto rota de SPA (#/clientes,
///     #!/pedidos), que é tela diferente.
function chaveDaTela(url) {
  try {
    const u = new URL(url);
    const molde = (caminho) =>
      caminho
        .split("/")
        .map((seg) => (/^\d+$|^[0-9a-f]{8}-[0-9a-f-]{27,}$|^(?=.*\d)[\w-]{16,}$/i.test(seg) ? ":id" : seg))
        .join("/")
        .replace(/\/+$/, "") || "/";
    const nomes = [...new Set([...u.searchParams.keys()])].sort();
    const busca = nomes.length ? `?${nomes.join("&")}` : "";
    let hash = "";
    if (/^#!?\//.test(u.hash)) {
      const [rota, q] = u.hash.replace(/^#!?/, "").split("?");
      const nomesHash = q ? [...new Set([...new URLSearchParams(q).keys()])].sort() : [];
      hash = `#${molde(rota)}${nomesHash.length ? `?${nomesHash.join("&")}` : ""}`;
    }
    return `${u.origin}${molde(u.pathname)}${busca}${hash}`;
  } catch {
    return String(url || "");
  }
}

/// Link que a exploração pode seguir: mesmo endereço, http(s), sem risco, sem
/// arquivo para baixar.
function podeExplorar(el, origem) {
  if (el?.tipo !== "link" || !el.href) return false;
  let u;
  try {
    u = new URL(el.href);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(u.protocol) || u.origin !== origem) return false;
  if (ARQUIVO_PARA_BAIXAR.test(u.pathname)) return false;
  return !riscoDoClique(el);
}

/// O que o cérebro recebe de uma tela: o texto e os itens numerados, curtos.
function resumoDaTela(t, { de = 0 } = {}) {
  const texto = String(t.texto || "");
  const pedaco = texto.slice(de, de + LIMITE_TEXTO);
  const itens = (t.elementos || []).map((e) => {
    let linha;
    if (e.tipo === "campo") {
      linha = `${e.n}. [campo ${e.campo}] ${e.rotulo || "(sem rótulo)"}${e.texto ? ` = "${e.texto}"` : ""}`;
    } else {
      linha = `${e.n}. [${e.tipo}] ${e.texto || e.dica || "(sem texto)"}`;
      if (e.dica && e.texto && e.dica !== e.texto) linha += ` (${e.dica})`;
    }
    if (e.opcoes?.length) linha += ` (opções: ${e.opcoes.join(", ")})`;
    return linha;
  });
  const r = { url: t.url, titulo: t.titulo, texto: pedaco, itens };
  if (de + LIMITE_TEXTO < texto.length) r.truncado = `texto cortado em ${LIMITE_TEXTO} caracteres`;
  if (t.senha) {
    r.aviso =
      "esta tela ainda pede login e eu esperei ele entrar, sem sucesso. Senha é dele: peça para ele entrar " +
      "na janela \"Navegador da Sexta-Feira\" e avisar. Quando ele avisar, chame acao \"ler\" (não abra de " +
      "novo: recarregar pode voltar ao login). Nunca peça a senha no chat.";
  }
  return r;
}

// ---------------------------------------------------------------------------
// O cofre: sistemas/<sistema>.md (mapa) e sistemas/<sistema>/<tela>.md
// ---------------------------------------------------------------------------

function nomeDoSistema(sistema, url) {
  if (sistema && String(sistema).trim()) return String(sistema).trim();
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "sistema";
  }
}

/// Nome da nota de uma tela, a partir do molde (chaveDaTela): /clientes/:id
/// vira "clientes-id", e a página inicial vira "inicio".
function slugDaTela(t) {
  let caminho = "";
  try {
    caminho = chaveDaTela(t.url).slice(new URL(t.url).origin.length);
  } catch {}
  const base = apelido(caminho.replace(/[#!?&:=]/g, "/"));
  return !base || base === "nota" ? "inicio" : base;
}

const unicos = (xs) => [...new Set((xs || []).filter(Boolean))];

/// A nota de uma tela. Só estrutura e um trecho curto de texto (ver topo).
function notaDaTela(t, { sistema, leva = [] }) {
  const titulo = t.titulos?.[0] || t.titulo || slugDaTela(t);
  const campos = (t.elementos || [])
    .filter((e) => e.tipo === "campo" && e.campo !== "password")
    .map((e) => `- ${e.rotulo || e.texto || "(sem rótulo)"} (${e.campo}${e.opcoes?.length ? `: ${e.opcoes.join(", ")}` : ""})`);
  const botoes = unicos((t.elementos || []).filter((e) => e.tipo === "botao").map((e) => e.texto || e.dica));
  const trecho = String(t.textoSemTabela || "").slice(0, TRECHO_NA_NOTA);
  const linhas = [
    `# ${titulo}`,
    "",
    `Tela do ${sistema}. Endereço: ${t.url}`,
    "",
  ];
  const secao = (nome, itens) => {
    if (itens.length) linhas.push(`## ${nome}`, "", ...itens, "");
  };
  secao("Seções", unicos(t.titulos).map((x) => `- ${x}`));
  secao("Menu", unicos(t.menus).map((x) => `- ${x}`));
  secao("Campos", campos);
  secao("Botões", botoes.map((x) => `- ${x}`));
  secao("Colunas das tabelas", (t.colunas || []).map((c) => `- ${c.join(" | ")}`));
  secao("Leva para", leva.map((l) => `- ${l.texto ? `${l.texto} → ` : ""}[[${l.nota}]]`));
  if (trecho) linhas.push("## Trecho da tela", "", trecho + (t.textoSemTabela.length > TRECHO_NA_NOTA ? " […]" : ""), "");
  return { titulo, corpo: linhas.join("\n") };
}

class Navegador {
  /// aba: { carregar(url), executar(js), url(), voltar(), mostrar() } — do main.js.
  /// memoria: a Memoria (só a `pasta` é usada, e o `cache` é limpo ao gravar).
  /// avisar: mensagem curta na tela dela (o main manda como aviso). prazoLogin:
  /// quanto ela espera ele entrar na janela antes de devolver a vez.
  constructor({ aba, memoria, onDebug, avisar, espera = 900, prazoLogin = PRAZO_LOGIN, intervaloLogin = 1_500 } = {}) {
    this.aba = aba;
    this.avisar = avisar || (() => {});
    this.prazoLogin = prazoLogin;
    this.intervaloLogin = intervaloLogin;
    this._memoria = memoria; // a Memoria, ou uma função que a devolve (no main ela nasce depois)
    this.onDebug = onDebug || (() => {});
    this.espera = espera;
    this.ultima = null; // a última tela lida: os números dos itens são dela
  }

  get memoria() {
    return typeof this._memoria === "function" ? this._memoria() : this._memoria;
  }

  async lerTela() {
    const t = await this.aba.executar(EXTRAIR);
    if (!t || typeof t !== "object") throw new Error("não consegui ler a tela do navegador");
    this.ultima = t;
    return t;
  }

  async assentar() {
    // SPA não "termina de carregar": espera a tela se ajeitar depois do clique.
    if (this.espera) await new Promise((r) => setTimeout(r, this.espera));
  }

  /// Tela de login: traz a janela para a frente, avisa e ESPERA ele entrar,
  /// relendo a tela até o campo de senha sumir (ou o prazo acabar). É o que
  /// faltava em 29/11/2026, 15:39: ela parava no login e, ao ser chamada de
  /// novo, reabria a página e caía no login outra vez.
  async esperarLogin(t) {
    if (!t?.senha || !this.prazoLogin) return t;
    this.aba.mostrar?.();
    this.aba.focar?.();
    this.avisar("Faça o login na janela do navegador da Sexta-Feira. Eu espero e continuo daí.");
    this.onDebug("navegador: tela de login, esperando ele entrar");
    const fim = Date.now() + this.prazoLogin;
    while (Date.now() < fim) {
      await new Promise((r) => setTimeout(r, this.intervaloLogin));
      if (!this.aba.url()) break; // ele fechou a janela
      let agora;
      try {
        agora = await this.lerTela();
      } catch {
        continue; // a página está trocando (o envio do login): tenta de novo
      }
      if (!agora.senha) {
        await this.assentar();
        this.onDebug("navegador: ele entrou, seguindo");
        this.avisar("Entrou. Seguindo no sistema.");
        return this.lerTela();
      }
      t = agora;
    }
    this.onDebug("navegador: o prazo do login acabou");
    return t;
  }

  async abrir(url) {
    if (!url) return { error: "diga o endereço (url) para abrir" };
    // Abrir não zera a conta dos cliques: abrir-clicar-abrir-clicar também é
    // percorrer o sistema na mão. Só o aprender zera.
    if (temSegredo(url)) return { error: "o link levava uma chave secreta dele. Chave nunca vai para a web." };
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = (/^(localhost|127\.|\d+\.\d+\.\d+\.\d+)/.test(url) ? "http://" : "https://") + url;
    if (!/^https?:\/\//i.test(url)) return { error: "só abro endereços http ou https" };
    this.aba.mostrar?.();
    // Já está nesta tela (ele acabou de entrar, ou ela pediu de novo): não
    // recarrega. Recarregar perdia o que ele fez na tela e podia voltar ao login.
    if (!mesmoEndereco(this.aba.url(), url)) {
      await this.aba.carregar(url);
      await this.assentar();
    }
    return resumoDaTela(await this.esperarLogin(await this.lerTela()));
  }

  async ler({ de = 0 } = {}) {
    if (!this.aba.url()) return { error: "o navegador ainda não abriu nada: use acao \"abrir\" com a url" };
    return resumoDaTela(await this.esperarLogin(await this.lerTela()), { de: Math.max(0, Number(de) || 0) });
  }

  itemDaUltima(alvo) {
    const n = Number(alvo);
    if (!this.ultima) return { error: "leia a tela antes (acao \"ler\"): os números vêm dela" };
    const el = (this.ultima.elementos || []).find((e) => e.n === n);
    if (!el) return { error: `não há item ${alvo} nesta tela. Os números vêm da última leitura; leia de novo se a tela mudou.` };
    return { el };
  }

  async clicar({ alvo, confirmed } = {}) {
    const { el, error } = this.itemDaUltima(alvo);
    if (error) return { error };
    const risco = riscoDoClique(el);
    if (risco && !confirmed) {
      return {
        needs_confirmation: true,
        message:
          `${risco}. Diga a ele em UMA frase o que o clique faz no sistema, pergunte se pode, e só repita ` +
          "com confirmed=true depois do sim dele.",
      };
    }
    const antes = this.aba.url();
    const ok = await this.aba.executar(clicarEm(el.n));
    if (!ok) return { error: "o item sumiu da tela (ela mudou). Leia de novo e use o número novo." };
    await this.assentar();
    const r = resumoDaTela(await this.lerTela());
    r.clicado = el.texto || el.dica || `item ${el.n}`;
    // 29/11/2026, 16:01 a 16:04: cliques em 15, 16, 17… 30, um atrás do outro,
    // como se fossem da mesma lista. Cada clique abriu uma tela nova.
    if (!mesmoEndereco(antes, this.aba.url())) {
      r.tela_nova = "a tela mudou: os números acima são DESTA tela, não da anterior. Para voltar à lista, acao voltar.";
    }
    this.cliques = (this.cliques || 0) + 1;
    if (this.cliques >= CLIQUES_ATE_A_DICA) {
      r.dica = "para conhecer o sistema inteiro e anotar as telas no cofre, use acao aprender (uma chamada percorre tudo).";
    }
    return r;
  }

  async digitar({ alvo, texto, enter, confirmed } = {}) {
    const { el, error } = this.itemDaUltima(alvo);
    if (error) return { error };
    if (el.tipo !== "campo") return { error: `o item ${el.n} não é campo de texto; para ele, acao "clicar".` };
    // Trava 1: a senha é dele.
    if (el.campo === "password" || el.formSenha) {
      return { error: "isso é login: senha é dele. Peça para ele entrar na janela do navegador; não peça a senha no chat." };
    }
    if (temSegredo(texto)) return { error: "o texto levava uma chave secreta dele. Chave não vai para site nenhum." };
    if (enter && el.metodo === "post" && !confirmed) {
      // Enter num formulário POST é o mesmo que "Salvar": espera o sim.
      if (!confirmed) {
        return {
          needs_confirmation: true,
          message:
            "o Enter aqui envia um formulário do sistema. Diga a ele o que vai ser enviado, pergunte e só " +
            "repita com confirmed=true depois do sim.",
        };
      }
    }
    const ok = await this.aba.executar(digitarEm(el.n, texto ?? "", enter));
    if (ok === "sem-opcao") return { error: `"${texto}" não é uma das opções: ${(el.opcoes || []).join(", ")}` };
    if (!ok) return { error: "o campo sumiu da tela (ela mudou). Leia de novo." };
    if (enter) await this.assentar();
    const r = resumoDaTela(await this.lerTela());
    r.digitado = `${el.rotulo || el.texto || `campo ${el.n}`}`;
    return r;
  }

  async voltar() {
    await this.aba.voltar();
    await this.assentar();
    return resumoDaTela(await this.lerTela());
  }

  // -------------------------------------------------------------------------
  // Aprender: percorre as telas pelos links e grava cada uma no cofre
  // -------------------------------------------------------------------------
  /// Um sistema de 200 telas não cabe numa chamada: a exploração guarda a
  /// fila e o que já viu, e "aprender" de novo (sem url, no mesmo sistema)
  /// continua de onde parou em vez de recomeçar pela tela inicial.
  async aprender({ url, sistema, limite } = {}) {
    if (!this.memoria?.pasta) return { error: "o cofre da memória não está pronto" };
    if (url) {
      const aberta = await this.abrir(url);
      if (aberta.error) return aberta;
    } else if (!this.aba.url()) {
      return { error: "diga a url do sistema (ou abra a tela antes)" };
    }
    const teto = Math.min(APRENDER_MAXIMO, Math.max(1, Number(limite) || APRENDER_PADRAO));
    this.cliques = 0;
    const inicio = await this.esperarLogin(await this.lerTela());
    if (inicio.senha) return resumoDaTela(inicio);
    const origem = new URL(inicio.url).origin;

    const anterior = !url && this.exploracao?.origem === origem && this.exploracao.fila.length ? this.exploracao : null;
    const nome = anterior && !sistema ? anterior.nome : nomeDoSistema(sistema, inicio.url);
    const jaVistas = new Set(anterior ? anterior.vistas : []); // de chamadas anteriores
    const fila = anterior ? [...anterior.fila] : [];
    const vistas = new Map(); // desta chamada: chave da tela → { tela, links }
    const conhecida = (k) => vistas.has(k) || jaVistas.has(k);
    const visitar = (t) => {
      const links = (t.elementos || []).filter((e) => podeExplorar(e, origem));
      vistas.set(chaveDaTela(t.url), { tela: t, links });
      for (const l of links) {
        const k = chaveDaTela(l.href);
        if (!conhecida(k) && !fila.some((f) => f.chave === k)) fila.push({ chave: k, href: l.href });
      }
    };
    if (!conhecida(chaveDaTela(inicio.url))) visitar(inicio);

    const pulos = [];
    while (vistas.size < teto && fila.length) {
      const { chave, href } = fila.shift();
      if (conhecida(chave)) continue;
      try {
        await this.aba.carregar(href);
        await this.assentar();
        let t = await this.lerTela();
        // A sessão caiu no meio: espera ele entrar de novo e refaz esta tela.
        if (t.senha && (t = await this.esperarLogin(t)) && !t.senha && chaveDaTela(t.url) !== chave) {
          await this.aba.carregar(href);
          await this.assentar();
          t = await this.lerTela();
        }
        // Ele não entrou no prazo: para aqui, sem perder a fila.
        if (t.senha) {
          fila.unshift({ chave, href });
          pulos.push("a sessão caiu no login no meio do caminho; parei ali (peça para ele entrar de novo)");
          break;
        }
        if (new URL(t.url).origin !== origem) continue;
        if (conhecida(chaveDaTela(t.url))) continue; // redirecionou para uma já vista
        visitar(t);
      } catch (err) {
        pulos.push(`${href}: ${err.message}`);
      }
    }

    const gravadas = await this.gravar(nome, [...vistas.values()], jaVistas);
    this.exploracao = { origem, nome, vistas: [...jaVistas, ...vistas.keys()], fila };
    // Volta para a tela de onde partiu, para a janela não ficar numa qualquer.
    try {
      await this.aba.carregar(inicio.url);
    } catch {}
    this.onDebug(`navegador: aprendeu ${gravadas.length} tela(s) de ${nome}`);
    return {
      ok: true,
      sistema: nome,
      mapa: `${PASTA_SISTEMAS}/${apelido(nome)}`,
      telas: gravadas.map((g) => g.titulo),
      faltaram: fila.length || undefined,
      problemas: pulos.length ? pulos.slice(0, 5) : undefined,
      dica:
        fila.length
          ? `ficaram ${fila.length} tela(s) por ver; chame aprender de novo, sem url, para continuar.`
          : "para ler uma tela aprendida, consultar_memoria com o nome dela (está no mapa).",
    };
  }

  /// Grava as telas e o mapa. Cada nota guarda a seção "Anotações" que já
  /// tinha (dele ou dela) e um .bak antes de ser reescrita: memória não apaga.
  async gravar(sistema, vistas, jaVistas = new Set()) {
    const raiz = this.memoria.pasta;
    const slugSistema = apelido(sistema);
    const notaPara = (url) => `${PASTA_SISTEMAS}/${slugSistema}/${slugDaTela({ url })}`;
    // As telas desta leva e as das levas anteriores: "Leva para" liga as duas.
    const notaDe = new Map([
      ...[...jaVistas].map((k) => [k, notaPara(k)]),
      ...vistas.map((v) => [chaveDaTela(v.tela.url), notaPara(v.tela.url)]),
    ]);
    const hoje = diaLocal();
    const gravadas = [];
    for (const { tela, links } of vistas) {
      const leva = unicos(links.map((l) => chaveDaTela(l.href)))
        .filter((k) => notaDe.has(k) && k !== chaveDaTela(tela.url))
        .map((k) => ({ nota: notaDe.get(k), texto: links.find((l) => chaveDaTela(l.href) === k)?.texto }));
      const { titulo, corpo } = notaDaTela(tela, { sistema, leva });
      const arquivo = path.join(raiz, notaDe.get(chaveDaTela(tela.url)) + ".md");
      const texto = [
        "---",
        `quando: ele perguntar da tela "${titulo.replace(/"/g, "'")}" do ${sistema}`,
        `url: ${tela.url}`,
        `atualizado: ${hoje}`,
        "tags: [sistema, tela]",
        "---",
        "",
        corpo.trim(),
        "",
        await anotacoesDe(arquivo),
      ].join("\n");
      await this.memoria.gravarGerada(notaDe.get(chaveDaTela(tela.url)) + ".md", texto);
      gravadas.push({ titulo, nota: notaDe.get(chaveDaTela(tela.url)), url: tela.url, tela });
    }
    await this.gravarMapa(sistema, gravadas);
    return gravadas;
  }

  /// O mapa do sistema: a única nota dele que entra no índice da memória (as
  /// telas ficam fora, senão um sistema de 60 telas expulsaria os fatos dele
  /// do índice que viaja em toda pergunta). Junta as telas de antes com as
  /// novas: aprender de novo não esquece o que já tinha.
  async gravarMapa(sistema, gravadas) {
    const slug = apelido(sistema);
    const arquivo = path.join(this.memoria.pasta, PASTA_SISTEMAS, slug + ".md");
    const antigas = new Map();
    try {
      const velho = await fsp.readFile(arquivo, "utf8");
      for (const m of velho.matchAll(/^- \[\[([^\]|]+)\|([^\]]+)\]\](.*)$/gm)) antigas.set(m[1], `- [[${m[1]}|${m[2]}]]${m[3]}`);
    } catch {}
    for (const g of gravadas) {
      const campos = (g.tela.elementos || []).filter((e) => e.tipo === "campo" && e.campo !== "password").length;
      const caminho = (() => {
        try {
          const u = new URL(g.url);
          return u.pathname + (/^#!?\//.test(u.hash) ? u.hash : "");
        } catch {
          return g.url;
        }
      })();
      antigas.set(g.nota, `- [[${g.nota}|${g.titulo.replace(/[\]|]/g, " ")}]] — \`${caminho}\`${campos ? `, ${campos} campo(s)` : ""}`);
    }
    let origem = "";
    try {
      origem = new URL(gravadas[0]?.url).origin;
    } catch {}
    const linhas = [...antigas.values()].sort();
    const texto = [
      "---",
      `quando: ele perguntar do sistema ${sistema}${origem ? ` (${new URL(origem).host})` : ""}: telas, menus, campos, onde fica cada coisa`,
      `atualizado: ${diaLocal()}`,
      "tags: [sistema]",
      "---",
      "",
      `# Sistema ${sistema}`,
      "",
      `${origem ? `Endereço: ${origem}. ` : ""}${linhas.length} tela(s) aprendidas pelo navegador da Sexta-Feira.`,
      "Cada tela tem a nota dela (consultar_memoria com o nome); a seção Anotações de cada uma é de vocês e não é apagada.",
      "",
      "## Telas",
      "",
      ...linhas,
      "",
      await anotacoesDe(arquivo),
    ].join("\n");
    await this.memoria.gravarGerada(path.join(PASTA_SISTEMAS, slug + ".md"), texto);
  }
}

/// A seção "Anotações" de uma nota que já existe, ou uma vazia para ele usar.
async function anotacoesDe(arquivo) {
  try {
    const velho = await fsp.readFile(arquivo, "utf8");
    const i = velho.indexOf(MARCA_ANOTACOES);
    if (i >= 0) return velho.slice(i).trimEnd() + "\n";
  } catch {}
  return `${MARCA_ANOTACOES}\n\n*O que vocês aprenderem sobre esta tela vai aqui; aprender de novo não apaga.*\n`;
}

module.exports = {
  Navegador,
  riscoDoClique,
  podeExplorar,
  chaveDaTela,
  resumoDaTela,
  notaDaTela,
  slugDaTela,
  nomeDoSistema,
  EXTRAIR,
  PALAVRAS_DE_RISCO,
  PASTA_SISTEMAS,
  MARCA_ANOTACOES,
  APRENDER_PADRAO,
  APRENDER_MAXIMO,
  PRAZO_LOGIN,
  mesmoEndereco,
};
