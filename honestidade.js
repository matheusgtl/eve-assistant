// honestidade.js — a trava que não deixa ela dizer "feito" quando falhou.
//
// Pedido dele em 25/11/2026. Caso real do log, 23:34: três trash_file
// voltaram com erro e ela respondeu "Tudo certo. Removi o Nox, os arquivos
// MIDNIGHT RACERS e o instalador XAMPP". O prompt já mandava não fazer isso e
// a lição foi gravada no cérebro dela — mas regra de prompt é pedido, não
// garantia. A regra do projeto é "travas em código, não no prompt".
//
// O código sabe o que de fato aconteceu: cada ferramenta de AÇÃO que voltou
// com erro e não deu certo depois com o mesmo alvo. No fim do turno, se a
// resposta dela não reconhece nenhuma falha, o código acrescenta a verdade.
// Consulta que falha (busca, leitura, comando que só olha) não entra: não é
// algo que ela "fez". E falha que ela resolveu no mesmo turno — seguindo o
// caminho que a própria recusa indicou — também não (27/11/2026).

/// Ferramentas que FAZEM algo no mundo, com o nome que vai no aviso.
const ACOES = {
  run_command: "rodar o comando",
  open_target: "abrir",
  applescript: "rodar o AppleScript",
  write_file: "gravar",
  edit_file: "editar",
  trash_file: "mandar para o Lixo",
  clipboard: "copiar",
  criar_pdf: "criar o PDF",
  registrar_gasto: "registrar o gasto",
  apagar_gasto: "apagar o gasto",
  notify: "notificar",
  create_reminder: "criar o lembrete",
  criar_evento: "criar o evento",
  criar_lembrete_app: "criar o lembrete",
  apagar_lembrete_app: "apagar o lembrete",
  apagar_evento: "apagar o evento",
  cancel_reminder: "cancelar o lembrete",
  anotar_memoria: "anotar na memória",
  criar_skill: "criar a skill",
  salvar_conversa: "salvar a conversa",
  send_message: "mandar a mensagem",
};

/// O alvo da chamada, para o aviso dizer O QUÊ falhou e para reconhecer uma
/// nova tentativa no mesmo alvo.
function alvoDe(args = {}) {
  const bruto =
    args.filepath ?? args.target ?? args.titulo ?? args.nome ?? args.command ??
    args.destinatario ?? args.texto ?? args.descricao ?? "";
  const texto = String(bruto).replace(/\s+/g, " ").trim();
  // Caminho vira só o nome do arquivo: é como ele chama o arquivo.
  const curto = /^[~/]/.test(texto) && !/\s-/.test(texto) ? texto.split("/").pop() : texto;
  return curto.length > 60 ? curto.slice(0, 57) + "…" : curto;
}

/// O alvo para comparar tentativas: "cerebro.md", "CEREBRO" e
/// "processos/cerebro" são a mesma nota.
function chave(alvo) {
  return String(alvo || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().split("/").pop().replace(/\.md$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// Comando que só olha (procura, lista, lê). Se falhou, é consulta que falhou,
// como read_file — não algo que ela "fez" (log de 27/11/2026, 17:39: um
// `find ~/.memoria` sem resultado virou "Não consegui rodar o comando").
// Qualquer coisa que possa mexer (redirecionar, encadear, -delete, -exec)
// continua sendo ação.
const SO_OLHA = new Set(["find", "ls", "cat", "head", "tail", "grep", "rg", "wc", "stat", "file", "du", "df", "pwd", "which", "mdfind", "echo", "tree", "sort", "uniq", "cut"]);
function soOlha(comando) {
  const c = String(comando || "").trim();
  if (!c || /[;&>`]|\$\(|\s-(?:delete|exec|execdir|ok|okdir|fprint\w*)\b/.test(c)) return false;
  return c.split("|").every((parte) => SO_OLHA.has(parte.trim().split(/\s+/)[0]));
}

/// A resposta dela já admite que algo deu errado?
const ADMITE =
  /n[ãa]o (?:consegui|deu|foi poss[íi]vel|funcionou|rolou)|falh(?:ou|aram|a)|\berro\b|deu errado|n[ãa]o saiu|tentei,? mas|sem sucesso|n[ãa]o (?:removi|apaguei|movi|criei|gravei|mandei)/i;

/// "Já li tudo", "olhei todas as páginas", "consultei todas as notas"...
/// 29/11/2026, 17:07: depois de ler 13 de 100 páginas do Notion e parar no
/// limite de passos, ela respondeu "Já li tudo o que tem no Notion".
const DIZ_TUDO =
  /\b(?:j[áa] )?(?:li|lido|vi|visto|olhei|consultei|percorri|revisei|analisei|fiz|anotei|terminei)\s+(?:tudo|todas?|todos|o notion inteiro|cada)\b|\btodas as (?:p[áa]ginas|notas|telas)\b/i;
const ADMITE_PARCIAL = /\b(?:s[óo] (?:uma )?parte|parei|n[ãa]o terminei|faltam?|ainda n[ãa]o)\b/i;

// 01/12/2026, 22:27: "Ficou tudo ajustado, Matheus." num turno sem nenhuma
// ferramenta. Só a frase que AFIRMA ter feito agora: "ficou tudo X", "tudo X"
// e o verbo no começo da frase. Pergunta, passado ("ontem lancei") e "eu já
// anotei que você mora em Londrina" (fala do que já está no cofre) ficam de
// fora.
const FEITO = "(?:lancei|registrei|ajustei|atualizei|corrigi|anotei|salvei|agendei|apaguei|removi|gravei)";
const DIZ_FEITO = new RegExp(
  `(?:\\bficou tudo|\\bficaram todos|^tudo) (?:ajustado|lan[çc]ado|registrado|atualizado|anotado|salvo|corrigido)\\b` +
  `|^(?:pronto[.!,]?\\s*|feito[.!,]?\\s*)?(?:eu )?${FEITO}\\b`,
  "i"
);
const PASSADO = /\b(?:ontem|anteontem|antes|semana passada|m[êe]s passado|naquele dia|lembra|dia \d|em \d{1,2}\/\d)/i;
const frases = (t) => String(t || "").split(/(?<=[.!?\n])\s+/).map((f) => f.replace(/^[\s*_#>-]+/, "").trim()).filter(Boolean);

// CONTAS DE CABEÇA (01/12/2026, 22:27). Depois de ele contar o salário novo,
// ela respondeu com o vale de 22 dias, o dízimo e a "sobra estimada" do mês
// sem calcular nem consultar_gastos — e a sobra
// contava o vale (que é do Alelo) como dinheiro na conta. A regra "conta é do
// código" estava no prompt e na nota das finanças; aqui ela vira trava. O
// critério é objetivo: um valor em reais que não estava em NADA que ela leu
// (prompt, notas, conversa, resultado de ferramenta) foi produzido por ela.
const REAIS = /R\$\s?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/g;
const APROXIMADO = /(?:uns|umas|cerca de|quase|mais ou menos|aproximadamente|perto de|por volta de|~)\s*$/i;
function centavosDe(token) {
  let t = String(token).replace(/[^\d,.]/g, "").replace(/[.,]$/, "");
  if (!t) return null;
  const v = t.lastIndexOf(","), p = t.lastIndexOf(".");
  if (v > p) t = t.replace(/\./g, "").replace(",", ".");
  else if (p > v && v >= 0) t = t.replace(/,/g, "");
  else if (p >= 0 && /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
function numerosDe(texto) {
  const vistos = new Set();
  for (const m of String(texto || "").matchAll(/\d[\d.,]*/g)) {
    const c = centavosDe(m[0]);
    if (c !== null) vistos.add(c);
  }
  return vistos;
}
/// Os valores em reais da resposta que ela não leu em lugar nenhum, ou null.
function contasDeCabeca(resposta, entrada) {
  if (!String(entrada || "").trim()) return null;
  const conhecidos = numerosDe(entrada);
  const novos = [];
  for (const m of String(resposta || "").matchAll(REAIS)) {
    if (APROXIMADO.test(String(resposta).slice(Math.max(0, m.index - 24), m.index))) continue;
    const c = centavosDe(m[1]);
    if (c === null || c === 0 || conhecidos.has(c)) continue;
    const dito = `R$ ${m[1]}`;
    if (!novos.includes(dito)) novos.push(dito);
  }
  if (!novos.length) return null;
  const lista = novos.length === 1 ? novos[0] : `${novos.slice(0, -1).join(", ")} e ${novos[novos.length - 1]}`;
  return (
    `Atenção: ${lista} ${novos.length === 1 ? "é conta que eu fiz" : "são contas que eu fiz"} de cabeça, ` +
    "sem a calculadora nem o controle de gastos. Não confie nesses números antes de eu conferir."
  );
}

function reconheceFalha(texto) {
  return ADMITE.test(String(texto || ""));
}

/// O motivo, curto e sem o "erro: Command failed: …" cru do sistema.
function motivoDe(texto) {
  let m = String(texto || "").replace(/^erro:\s*/i, "").trim();
  if (/osascript|tell application "Finder"/i.test(m)) return "o Finder não respondeu";
  if (/command failed/i.test(m)) m = m.replace(/^.*command failed:\s*/i, "").split(/\s{2,}|\n/)[0];
  m = m.split(/(?<=[.!?])\s/)[0];
  return m.length > 90 ? m.slice(0, 87) + "…" : m;
}

class Honestidade {
  constructor() {
    this.chamadas = [];
    this.parouNoLimite = false;
  }

  /// Os passos do pedido acabaram (brains.js chama onLimite).
  noLimite() {
    this.parouNoLimite = true;
  }

  /// Parou no meio e diz que fez tudo, sem admitir que faltou algo?
  exagero(resposta) {
    const t = String(resposta || "");
    return this.parouNoLimite && DIZ_TUDO.test(t) && !ADMITE_PARCIAL.test(t);
  }

  chamou(nome, args = {}) {
    const consulta = nome === "run_command" && soOlha(args.command);
    this.chamadas.push({ nome, alvo: alvoDe(args), ok: null, motivo: "", consulta, desvio: null });
  }

  /// `r` é o registro.resultadoDeFerramenta: { ok, texto }.
  resultado(nome, r) {
    const c = this.chamadas.find((x) => x.nome === nome && x.ok === null);
    if (!c) return;
    c.ok = !!r?.ok;
    c.motivo = c.ok ? "" : motivoDe(r?.texto);
    if (!c.ok && r?.desvio) c.desvio = r.desvio;
  }

  /// Uma chamada posterior resolveu esta falha? Ou a mesma ação no mesmo
  /// alvo deu certo, ou a recusa indicou outro caminho (outra ferramenta ou
  /// outra nota) e ela seguiu esse caminho, com sucesso, no alvo indicado.
  resolvida(c, depois) {
    const ferramenta = c.desvio?.ferramenta || c.nome;
    const alvo = chave(c.desvio?.alvo || c.alvo);
    // 01/12/2026, 22:27: a chamada sem alvo é argumento malformado ("faltou
    // o campo nome"): nada foi feito, e o próximo sucesso da mesma ferramenta
    // é a mesma tentativa, agora com o alvo certo.
    const semAlvo = !c.alvo || /faltou o campo|argumentos? inv[áa]lid/i.test(c.motivo);
    return depois.some(
      (d) =>
        d.ok &&
        ((d.nome === c.nome && (d.alvo === c.alvo || semAlvo)) ||
          (c.desvio && d.nome === ferramenta && chave(d.alvo) === alvo))
    );
  }

  /// Ações que falharam e não deram certo depois, no mesmo alvo.
  pendentes() {
    return this.chamadas.filter(
      (c, i) => c.ok === false && ACOES[c.nome] && !c.consulta && !this.resolvida(c, this.chamadas.slice(i + 1))
    );
  }

  /// Diz que fez agora ("ficou tudo ajustado", "atualizei a nota") sem ter
  /// tentado nenhuma ação neste turno?
  dizQueFezSemFazer(resposta) {
    // Tentou alguma ação: o que deu errado é com o aviso de falha, abaixo.
    if (this.chamadas.some((c) => ACOES[c.nome] && !c.consulta)) return false;
    return frases(resposta).some((f) => DIZ_FEITO.test(f) && !PASSADO.test(f) && !/\?\s*$/.test(f));
  }

  /// O texto a acrescentar no fim da resposta, ou null se não precisa.
  aviso(resposta) {
    if (this.dizQueFezSemFazer(resposta)) {
      return "Correção: neste pedido eu não lancei nem mudei nada. O que eu disse acima ainda não ficou registrado em lugar nenhum.";
    }
    // A mesma falha no mesmo alvo é uma só (28/11/2026, 02:45: nove iguais).
    const vistas = new Set();
    const falhas = this.pendentes().filter((c) => {
      const k = `${ACOES[c.nome]}\u0000${chave(c.alvo)}\u0000${c.motivo}`;
      if (vistas.has(k)) return false;
      vistas.add(k);
      return true;
    });
    const parcial = this.exagero(resposta)
      ? "Correção: não terminei. Parei no limite de passos deste pedido, então foi só uma parte."
      : null;
    if (!falhas.length || reconheceFalha(resposta)) return parcial;
    const itens = falhas.slice(0, 4).map((c) => {
      const o_que = `${ACOES[c.nome]}${c.alvo ? ` “${c.alvo}”` : ""}`;
      return c.motivo ? `${o_que} (${c.motivo})` : o_que;
    });
    const resto = falhas.length > 4 ? ` e mais ${falhas.length - 4}` : "";
    // "O resto foi feito" só quando alguma AÇÃO deu certo: senão o aviso que
    // corrige a mentira mentiria também.
    const algumaFeita = this.chamadas.some((c) => c.ok && ACOES[c.nome] && !c.consulta);
    return (
      `Correção: nem tudo deu certo. Não consegui ${itens.join("; ")}${resto}. ` +
      (algumaFeita ? "O resto foi feito." : "Nada foi feito.") +
      (parcial ? " E parei no limite de passos: foi só uma parte." : "") +
      " Quer que eu tente de novo?"
    );
  }
}

module.exports = { Honestidade, contasDeCabeca, DIZ_FEITO, DIZ_TUDO, reconheceFalha, alvoDe, motivoDe, soOlha, chave, ACOES };
