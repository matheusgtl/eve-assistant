// O navegador dela (navegador.js + a ferramenta `navegador` do tools.js),
// contra um sistema FALSO em memória: sem rede, sem Electron, sem dado real.
// A "aba" falsa responde ao script de leitura com a tela da vez e simula o
// clique e o carregar. Rode com: node test/navegador.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const cofre = fs.mkdtempSync(path.join(os.tmpdir(), "ev-nav-"));
process.env.EV_MEMORIA_DIR = cofre;

const { Memoria } = require("../memoria.js");
const {
  Navegador, riscoDoClique, podeExplorar, chaveDaTela, slugDaTela, EXTRAIR, PASTA_SISTEMAS, MARCA_ANOTACOES,
} = require("../navegador.js");
const { runTool, configurar, confirmacoes } = require("../tools.js");

const O = "https://erp.teste";
const link = (n, texto, href) => ({ n, tipo: "link", texto, href: O + href });
const botao = (n, texto, extra = {}) => ({ n, tipo: "botao", texto, ...extra });

// O sistema falso: cada endereço, a tela que o script de leitura devolveria.
const TELAS = {
  "/": {
    titulo: "Painel", titulos: ["Painel"], menus: ["Clientes", "Pedidos"],
    elementos: [
      link(1, "Clientes", "/clientes"), link(2, "Pedidos", "/pedidos"), link(3, "Sair", "/logout"),
      link(4, "Relatório", "/relatorio.pdf"), { n: 5, tipo: "link", texto: "Google", href: "https://google.com/" },
      link(6, "Ajuda", "/ajuda#topo"),
    ],
  },
  "/clientes": {
    titulo: "Clientes", titulos: ["Clientes"], colunas: [["Nome", "CPF", "Cidade"]],
    texto: "Clientes\nNome CPF Cidade\nFulano de Teal 000.000.000-00 Lugar",
    textoSemTabela: "Clientes Buscar cliente",
    elementos: [
      { n: 1, tipo: "campo", campo: "text", rotulo: "Buscar cliente", metodo: "get" },
      botao(2, "Pesquisar", { envia: true, metodo: "get" }),
      link(3, "Fulano", "/clientes/1"), link(4, "Beltrano", "/clientes/2"),
      botao(5, "Excluir selecionados"),
      link(6, "Excluir", "/clientes/1/excluir"),
      link(7, "Painel", "/"),
    ],
  },
  "/clientes/1": { titulo: "Cliente", titulos: ["Ficha do cliente"], elementos: [botao(1, "Salvar", { envia: true, metodo: "post" }), link(2, "Voltar", "/clientes")] },
  "/clientes/2": { titulo: "Cliente", titulos: ["Ficha do cliente"], elementos: [link(1, "Voltar", "/clientes")] },
  "/pedidos": { titulo: "Pedidos", titulos: ["Pedidos"], elementos: [botao(1, "Processar", { envia: true, metodo: "post" }), link(2, "Novo pedido", "/pedidos/novo")] },
  "/pedidos/novo": { titulo: "Novo pedido", elementos: [{ n: 1, tipo: "campo", campo: "select", rotulo: "Cliente", opcoes: ["A", "B"], metodo: "post" }] },
  "/ajuda": { titulo: "Ajuda", elementos: [] },
  "/login": {
    titulo: "Entrar", senha: true,
    elementos: [
      { n: 1, tipo: "campo", campo: "text", rotulo: "Usuário", formSenha: true, metodo: "post" },
      { n: 2, tipo: "campo", campo: "password", rotulo: "Senha", formSenha: true, metodo: "post" },
    ],
  },
};

function abaFalsa() {
  const aba = { atual: "", historico: [], carregados: [], cliques: [], digitados: [], mostrada: false, logado: true };
  aba.tela = () => {
    const u = new URL(aba.atual);
    const t = TELAS[u.pathname] || { titulo: "404", elementos: [] };
    return { url: aba.atual, texto: t.titulo, textoSemTabela: t.titulo, titulos: [], menus: [], colunas: [], senha: false, ...t };
  };
  aba.mostrar = () => (aba.mostrada = true);
  aba.url = () => aba.atual;
  aba.carregar = async (url) => {
    if (/\/logout/.test(url)) throw new Error("o teste não deixa deslogar");
    aba.carregados.push(url);
    if (aba.atual) aba.historico.push(aba.atual);
    const barrado = !aba.logado && !/\/login/.test(url);
    if (barrado) aba.depoisDoLogin = url;
    aba.atual = barrado ? O + "/login" : url;
  };
  aba.focar = () => (aba.focada = (aba.focada || 0) + 1);
  // Ele entra na janela: o sistema manda para a tela que ele tinha pedido.
  aba.entrar = () => {
    aba.logado = true;
    aba.atual = aba.depoisDoLogin || O + "/";
  };
  aba.voltar = async () => {
    aba.atual = aba.historico.pop();
  };
  aba.executar = async (js) => {
    if (js === EXTRAIR) return aba.tela();
    const n = Number((js.match(/data-sexta="(\d+)"/) || [])[1]);
    const el = aba.tela().elementos.find((e) => e.n === n);
    if (!el) return false;
    if (/\.click\(\)/.test(js)) {
      aba.cliques.push(el.texto);
      if (el.href) await aba.carregar(el.href);
      return true;
    }
    aba.digitados.push({ n, js });
    return true;
  };
  return aba;
}

(async () => {
  // -------------------------------------------- 0. os scripts da página compilam
  // (29/11/2026: uma quebra de linha dentro da string do EXTRAIR passou nos
  // testes com a aba falsa e só quebrou no Electron de verdade.)
  assert.doesNotThrow(() => new Function(EXTRAIR), "o EXTRAIR tem erro de sintaxe");

  // -------------------------------------------- 1. regras puras
  for (const t of ["Excluir", "Excluídos", "Salvar", "Enviar", "Aprovar", "Pagar", "Processar", "Confirmar pedido", "Sair", "Cancelar pedido"]) {
    assert.ok(riscoDoClique(botao(1, t)), `"${t}" tem de pedir o sim`);
  }
  for (const t of ["Clientes", "Processos", "Pagamentos", "Enviados", "Pesquisar", "Filtrar", "Próxima", "Relatórios"]) {
    assert.strictEqual(riscoDoClique(botao(1, t)), null, `"${t}" é navegar e segue livre`);
  }
  assert.ok(riscoDoClique(link(1, "Ver", "/cliente_excluir/5")), "o endereço do link também conta");
  assert.ok(riscoDoClique(botao(1, "OK", { envia: true, metodo: "post" })), "botão que manda POST pede o sim, diga o que disser");
  assert.strictEqual(riscoDoClique(botao(1, "OK", { envia: true, metodo: "get" })), null, "formulário GET é busca");

  assert.ok(podeExplorar(link(1, "Clientes", "/clientes"), O));
  assert.ok(!podeExplorar(link(1, "Sair", "/logout"), O), "a exploração nunca desloga");
  assert.ok(!podeExplorar(link(1, "Relatório", "/x/relatorio.pdf"), O), "nem baixa arquivo");
  assert.ok(!podeExplorar({ tipo: "link", texto: "G", href: "https://google.com" }, O), "nem sai do sistema");
  assert.ok(!podeExplorar(botao(1, "Clientes"), O), "nem clica em botão");

  // Registro não é tela: /clientes/1 e /clientes/2 são o mesmo molde.
  assert.strictEqual(chaveDaTela(`${O}/clientes/1`), chaveDaTela(`${O}/clientes/2`));
  assert.strictEqual(chaveDaTela(`${O}/p?id=1`), chaveDaTela(`${O}/p?id=99`));
  assert.notStrictEqual(chaveDaTela(`${O}/app#/clientes`), chaveDaTela(`${O}/app#/pedidos`), "rota de SPA é tela");
  assert.strictEqual(chaveDaTela(`${O}/ajuda#topo`), chaveDaTela(`${O}/ajuda`), "âncora não é tela");
  assert.strictEqual(slugDaTela({ url: `${O}/` }), "inicio");
  assert.strictEqual(slugDaTela({ url: `${O}/clientes/7` }), "clientes-id");

  // -------------------------------------------- 2. pela ferramenta
  const memoria = new Memoria({ pasta: cofre });
  await memoria.preparar();
  const aba = abaFalsa();
  const avisos = [];
  const nav = new Navegador({ aba, memoria, espera: 0, prazoLogin: 40, intervaloLogin: 5, avisar: (m) => avisos.push(m) });
  configurar({ navegador: nav });
  const chamar = async (args) => JSON.parse(await runTool("navegador", args));

  assert.match((await chamar({ acao: "ler" })).error, /abrir/, "ler antes de abrir explica o que fazer");
  assert.match((await chamar({ acao: "pular" })).error, /não existe/);

  const painel = await chamar({ acao: "abrir", url: "erp.teste" });
  assert.strictEqual(painel.url, O, "sem esquema vira https");
  assert.ok(aba.mostrada, "a janela aparece para ele ver (e entrar, se for login)");
  assert.ok(painel.itens.some((l) => /^1\. \[link\] Clientes/.test(l)));
  assert.match((await chamar({ acao: "abrir", url: "ftp://erp.teste" })).error, /http/);
  assert.match((await chamar({ acao: "abrir", url: "https://x.com/?k=ntn_abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHI" })).error, /chave/);

  // Clicar em link segue livre.
  const clientes = await chamar({ acao: "clicar", alvo: 1 });
  assert.strictEqual(clientes.clicado, "Clientes");
  assert.strictEqual(clientes.url, O + "/clientes");

  // Clicar em "Excluir" espera o sim — e o modelo não se confirma sozinho.
  const antes = aba.cliques.length;
  const excluir = await chamar({ acao: "clicar", alvo: 5 });
  assert.ok(excluir.needs_confirmation, "Excluir tem de pedir o sim");
  const auto = await chamar({ acao: "clicar", alvo: 5, confirmed: true });
  assert.ok(auto.needs_confirmation && /sim precisa vir DELE/.test(auto.aviso), "confirmed=true sozinho é ignorado");
  assert.strictEqual(aba.cliques.length, antes, "sem o sim, nada foi clicado");
  confirmacoes.aoFalarDele("Sim, pode");
  const feito = await chamar({ acao: "clicar", alvo: 5, confirmed: true });
  assert.strictEqual(feito.clicado, "Excluir selecionados", "com o sim dele, clica");
  assert.match((await chamar({ acao: "clicar", alvo: 99 })).error, /não há item 99/);

  // Digitar: campo de busca sim; campo que não é campo, não.
  assert.ok((await chamar({ acao: "digitar", alvo: 1, texto: "Fulano" })).digitado);
  assert.match((await chamar({ acao: "digitar", alvo: 3, texto: "x" })).error, /não é campo/);

  // Login: senha é dele. Nem a senha nem o usuário do formulário de login.
  aba.logado = false;
  const login = await chamar({ acao: "abrir", url: O + "/ajuda" });
  assert.match(login.aviso || "", /login/, `tela de login avisa que é ele quem entra: ${JSON.stringify(login)}`);
  assert.match((await chamar({ acao: "digitar", alvo: 2, texto: "123" })).error, /senha é dele/);
  assert.match((await chamar({ acao: "digitar", alvo: 1, texto: "matheus" })).error, /senha é dele/);
  assert.strictEqual(aba.digitados.filter((d) => /123|matheus/.test(d.js)).length, 0, "nada foi digitado no login");
  aba.logado = true;

  // 29/11/2026, 15:39 (log): ela abriu o intraesd, caiu no login e parou —
  // "sempre fica parada e reabre e cai na tela de login". Agora ela traz a
  // janela para a frente, avisa, ESPERA ele entrar e segue da tela pedida.
  aba.logado = false;
  avisos.length = 0;
  const focadaAntes = aba.focada || 0;
  setTimeout(() => aba.entrar(), 15);
  const navNova = new Navegador({ aba, memoria, espera: 0, prazoLogin: 2000, intervaloLogin: 5, avisar: (m) => avisos.push(m) });
  configurar({ navegador: navNova });
  const entrou = await chamar({ acao: "abrir", url: O + "/pedidos" });
  assert.strictEqual(entrou.url, O + "/pedidos", `depois do login ela segue na tela pedida: ${JSON.stringify(entrou)}`);
  assert.ok(!entrou.aviso, "a tela depois do login não é login");
  assert.ok((aba.focada || 0) > focadaAntes, "a janela vem para a frente para ele entrar");
  assert.match(avisos.join(" "), /login/i, "ela avisa que está esperando o login");

  // Abrir de novo a tela em que ela já está não recarrega (recarregar jogava
  // ele de volta ao início).
  const cargas = aba.carregados.length;
  assert.strictEqual((await chamar({ acao: "abrir", url: O + "/pedidos" })).url, O + "/pedidos");
  assert.strictEqual(aba.carregados.length, cargas, "a mesma tela não é recarregada");

  // Esperou e ele não entrou: diz para ler (não abrir) quando ele avisar.
  aba.logado = false;
  const parado = await new Navegador({ aba, memoria, espera: 0, prazoLogin: 30, intervaloLogin: 5 }).abrir(O + "/clientes");
  assert.match(parado.aviso, /ler/, "sem login no prazo, a dica é ler quando ele avisar");
  assert.match(parado.aviso, /não abra de novo/);
  aba.logado = true;
  configurar({ navegador: nav });

  // 29/11/2026, 16:01: acao="abrir url" deu erro e custou uma rodada.
  assert.strictEqual((await chamar({ acao: "abrir url", url: O + "/" })).url, O + "/", "\"abrir url\" é abrir");
  assert.ok((await chamar({ acao: "Explorar", texto: "ERP Teste" })).ok, "explorar é aprender");

  // 16:01 a 16:04: ela clicou nos itens 10, 11, 13… e depois 15, 16… 30, um
  // atrás do outro, como se fossem da mesma lista — mas cada clique abre uma
  // tela nova. O clique avisa que os números mudaram e, depois de vários
  // seguidos, aponta o aprender (que percorre e anota).
  await chamar({ acao: "abrir", url: O + "/" });
  const mudou = await chamar({ acao: "clicar", alvo: 1 });
  assert.match(mudou.tela_nova || "", /números/, "o clique que troca de tela avisa que os números mudaram");
  let ultimo;
  for (let i = 0; i < 5; i++) {
    await chamar({ acao: "abrir", url: O + "/clientes" });
    ultimo = await chamar({ acao: "clicar", alvo: 7 });
  }
  assert.match(ultimo.dica || "", /aprender/, "clicar em sequência aponta o aprender");

  // A leitura de tela ficou menor: 16 dela num pedido são 16 vezes isto.
  TELAS["/ajuda"].texto = "a".repeat(20_000);
  const longa = await chamar({ acao: "abrir", url: O + "/ajuda" });
  assert.ok(longa.texto.length <= 6_000, `a tela veio com ${longa.texto.length} caracteres`);
  delete TELAS["/ajuda"].texto;

  // Voltar.
  await chamar({ acao: "abrir", url: O + "/" });
  await chamar({ acao: "clicar", alvo: 2 });
  assert.strictEqual((await chamar({ acao: "voltar" })).url, O + "/");

  // -------------------------------------------- 3. aprender
  const cargasAntes = aba.carregados.length;
  const r = await chamar({ acao: "aprender", url: O + "/", texto: "ERP Teste" });
  const cargasDoAprender = aba.carregados.slice(cargasAntes);
  assert.ok(r.ok, JSON.stringify(r));
  assert.strictEqual(r.mapa, `${PASTA_SISTEMAS}/erp-teste`);
  const pasta = path.join(cofre, PASTA_SISTEMAS, "erp-teste");
  const notas = fs.readdirSync(pasta).filter((f) => f.endsWith(".md")).sort();
  assert.deepStrictEqual(notas, ["ajuda.md", "clientes-id.md", "clientes.md", "inicio.md", "pedidos-novo.md", "pedidos.md"]);
  assert.ok(!aba.carregados.some((u) => /logout|\.pdf|google|excluir/.test(u)), `a exploração foi onde não devia: ${aba.carregados.join(", ")}`);
  assert.strictEqual(cargasDoAprender.filter((u) => /\/clientes\/\d/.test(u)).length, 1, "um registro basta para aprender a ficha");
  assert.ok(!aba.cliques.includes("Processar") && !aba.cliques.includes("Salvar"), "aprender nunca clica em botão");

  const notaClientes = fs.readFileSync(path.join(pasta, "clientes.md"), "utf8");
  assert.match(notaClientes, /^quando: ele perguntar da tela "Clientes" do ERP Teste/m);
  assert.match(notaClientes, /## Colunas das tabelas\n\n- Nome \| CPF \| Cidade/);
  assert.match(notaClientes, /- Buscar cliente \(text\)/);
  assert.match(notaClientes, /\[\[sistemas\/erp-teste\/clientes-id\]\]/, "a tela aponta para onde leva");
  assert.ok(!/Fulano de Teal|000\.000/.test(notaClientes), "linha de tabela (dado de cliente) não vai para o cofre");

  // O mapa entra no índice; as telas não (não expulsam os fatos dele).
  const indice = (await memoria.indice()).map((i) => i.nome);
  assert.ok(indice.includes("sistemas/erp-teste"), "o mapa do sistema está no índice");
  assert.ok(!indice.some((n) => n.startsWith("sistemas/erp-teste/")), "as telas ficam fora do índice");
  const mapa = fs.readFileSync(path.join(cofre, PASTA_SISTEMAS, "erp-teste.md"), "utf8");
  assert.match(mapa, /6 tela\(s\)/);
  assert.match(mapa, /\[\[sistemas\/erp-teste\/pedidos\|Pedidos\]\]/);
  // E a tela abre pelo nome que o mapa mostra; o mapa é achado pela pergunta.
  const lida = await memoria.consultar("sistemas/erp-teste/clientes");
  assert.match(lida.conteudo, /Colunas das tabelas/);
  assert.ok(!(await memoria.consultar("sistemas/../../etc/passwd")).conteudo, "fora do cofre não abre");
  const relev = await memoria.relevantes("onde fica a tela de pedidos no ERP Teste?");
  assert.ok(relev.some((n) => n.nome === "sistemas/erp-teste"), "a pergunta sobre o sistema abre o mapa");

  // Aprender de novo não apaga o que ele anotou, e guarda .bak.
  const arqPedidos = path.join(pasta, "pedidos.md");
  fs.writeFileSync(arqPedidos, fs.readFileSync(arqPedidos, "utf8").replace(/## Anotações[\s\S]*$/, `${MARCA_ANOTACOES}\n\nProcessar só no fim do mês.\n`));
  TELAS["/pedidos"].titulos = ["Pedidos do mês"];
  await chamar({ acao: "aprender", url: O + "/", texto: "ERP Teste" });
  const depois = fs.readFileSync(arqPedidos, "utf8");
  assert.match(depois, /# Pedidos do mês/, "a tela foi atualizada");
  assert.match(depois, /Processar só no fim do mês\./, "a anotação dele ficou");
  assert.ok(fs.existsSync(arqPedidos + ".bak"), "reescrever guarda backup");

  // Sistema grande: para no teto e continua de onde parou.
  const nav2 = new Navegador({ aba: abaFalsa(), memoria, espera: 0, prazoLogin: 30, intervaloLogin: 5 });
  const parte1 = await nav2.aprender({ url: O + "/", sistema: "Grande", limite: 2 });
  assert.strictEqual(parte1.telas.length, 2);
  assert.ok(parte1.faltaram > 0 && /de novo/.test(parte1.dica));
  const parte2 = await nav2.aprender({ limite: 60 });
  assert.strictEqual(parte2.sistema, "Grande", "continua no mesmo sistema");
  assert.ok(!parte2.telas.includes("Painel"), "não reaprende o que já viu");
  assert.strictEqual(parte1.telas.length + parte2.telas.length, 6);
  assert.match(fs.readFileSync(path.join(cofre, PASTA_SISTEMAS, "grande.md"), "utf8"), /6 tela\(s\)/, "o mapa junta as duas levas");

  // Sessão que cai no login no meio: para, avisa, e não perde a fila.
  const aba3 = abaFalsa();
  const nav3 = new Navegador({ aba: aba3, memoria, espera: 0, prazoLogin: 30, intervaloLogin: 5 });
  await nav3.abrir(O + "/");
  aba3.logado = false;
  const caiu = await nav3.aprender({ sistema: "Caiu" });
  assert.match(caiu.problemas.join(" "), /login/);
  assert.ok(caiu.faltaram > 0);

  // read_webpage numa tela de login: antes voltava "ok" com o texto do login
  // e ela seguia pesquisando no Google (log de 29/11, 15:39). Agora manda
  // para o navegador dela.
  configurar({
    web: { lerPagina: async (url) => ({ url, titulo: "Entrar", texto: "Usuário Senha Entrar", login: true }) },
  });
  const rw = JSON.parse(await runTool("read_webpage", { url: O + "/modulos.html" }));
  assert.ok(rw.error && rw.use === "navegador", `read_webpage no login manda para o navegador: ${JSON.stringify(rw)}`);
  configurar({ web: require("../web.js") });
  assert.strictEqual(require("../web.js").htmlParaTexto('<form><input type="password" name="s"></form>').login, true);
  assert.ok(!require("../web.js").htmlParaTexto("<p>artigo sobre senha</p>").login, "falar de senha não é login");

  // Sem janela (linha de comando, testes antigos): erro claro.
  configurar({ navegador: null });
  assert.match((await chamar({ acao: "abrir", url: O })).error, /dentro do app/);

  fs.rmSync(cofre, { recursive: true, force: true });
  console.log("✓ navegador: travas de clique, senha e exploração; telas no cofre sem dados de tabela");
  console.log("   clicar Excluir → needs_confirmation; confirmed=true sozinho ignorado");
  console.log("   login         → ela não digita (nem usuário, nem senha)");
  console.log("   aprender      → 6 telas, /clientes/1 e /2 viram uma só, sem logout/pdf/externo");
  console.log("   cofre         → mapa no índice, telas fora; Anotações e .bak preservados");
})().catch((e) => {
  fs.rmSync(cofre, { recursive: true, force: true });
  console.error("✗", e);
  process.exit(1);
});
