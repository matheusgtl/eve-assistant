// iniciativa.js — quando a rede quer falar, e as travas que decidem se pode.
//
// A rede (rede.js) diz QUANTO ela quer sugerir uma pausa, mandar dormir,
// cumprimentar, avisar da bateria ou puxar papo. Quem decide se a mensagem
// SAI é este arquivo, com regras em código (não no prompt, não na rede):
//
//   1. a vontade tem que durar — um pico não basta (como a fuga do Pestinha);
//   2. o fato tem que ser verdade — "pausa" só com 90 min de uso contínuo de
//      verdade, "dormir" só de madrugada, "bateria" só com a leitura do pmset;
//   3. respeito — nunca numa chamada, nunca com você longe, nunca enquanto
//      ela fala, ouve ou pensa, nunca logo depois de vocês conversarem;
//   4. intervalo — no mínimo 10 min entre iniciativas, um intervalo próprio
//      por tipo e no máximo 14 por dia.
//
// 30/11/2026 ("a rede pode aumentar?"): duas iniciativas novas, AGENDA (o
// compromisso do Calendário que começa em até 20 min) e ESPACO (disco com
// 10 GB livres ou menos). A AGENDA avisa cada evento uma vez só e não espera o
// intervalo geral: compromisso tem hora, e "falou há pouco" não adia reunião.
//
// Depois que ela fala, a sua resposta ensina a rede: agradecer ou responder
// reforça aquele contexto; "agora não", "para de" e afins enfraquecem e dão
// receio. Ignorar pesa pouco (a notificação pode nem ter sido vista).

"use strict";

const { Rede } = require("./rede.js");
const { Sentidos } = require("./sentidos.js");
const { proximaPergunta, reais } = require("./perguntas.js");

const MIN = 60_000;
// 26/11/2026, "quero que ela interaja melhor e com menos travas": as travas
// de RITMO afrouxaram (vontade, intervalos, limite do dia). As de RESPEITO e de
// VERDADE ficam como estavam: nunca em chamada, nunca com ele longe, nunca
// enquanto ela trabalha, e só o que é verdade (FATO) — essas não são travas
// de timidez, são o que faz a iniciativa não virar incômodo nem mentira.
// Antes: limiar 10 Hz, acúmulo 40, intervalo 20 min, 8 por dia, 5 min depois
// de uma conversa; PAUSA 90/90 min, DORMIR 3 h, SAUDAR 4 h, AVISAR 60 min,
// PAPO 24/24 h.
const LIMIAR_HZ = 8; // vontade mínima
const ACUMULO = 34; // Hz·s acima do limiar (~3 s a 20 Hz); um pico de 1 s a 40 Hz (32) ainda não basta
const INTERVALO_GERAL = 10 * MIN;
const MAX_POR_DIA = 14;
const DEPOIS_DE_CONVERSAR = 2 * MIN;
const JANELA_RESPOSTA = 10 * MIN;
const INTERVALO = {
  PAUSA: 60 * MIN,
  DORMIR: 90 * MIN,
  SAUDAR: 3 * 60 * MIN,
  AVISAR: 30 * MIN,
  PAPO: 8 * 60 * MIN,
  AGENDA: 10 * MIN,
  ESPACO: 24 * 60 * MIN,
  // 30/11/2026 (2ª leva)
  INTERNET: 60 * MIN,
  PESADO: 2 * 60 * MIN,
  GASTOS: 3 * 24 * 60 * MIN,
  CHUVA: 6 * 60 * MIN,
  PERGUNTAR: 3 * 60 * MIN,
};
// Faixa em que o aviso da agenda vale: menos de 2 min já é tarde para avisar.
const AGENDA_DE_MIN = 2;
const AGENDA_ATE_MIN = 20;
const ESPACO_GB = 10;
const INTERNET_MIN = 2; //  fora do ar há 2 min (piscada não conta)
const PESADO_MIN = 5; //    CPU acima de 85% há 5 min
const GASTOS_FRACAO = 0.8; // 80% do que ele disse que quer gastar no mês
const CHUVA_ATE_MIN = 180; // chuva nas próximas 3 h
const AVISADOS_MAX = 30;

// As condições de VERDADE de cada iniciativa (trava 2).
const FATO = {
  PAUSA: (f) => f.sessaoMin >= 75,
  DORMIR: (f) => {
    const h = new Date(f.agora).getHours();
    return (h >= 23 || h < 5) && f.idleS < 60;
  },
  // 01/12/2026, 03:59: "Boa noite, Matheus! Bem-vindo de volta." De
  // madrugada (0h às 5h) não é hora de dar boas-vindas: é a do DORMIR.
  SAUDAR: (f) => !!(f.voltou || f.primeiroDoDia) && new Date(f.agora).getHours() >= 5,
  AVISAR: (f) => f.naBateria && Number.isFinite(f.bateria) && f.bateria <= 20,
  PAPO: (f) => f.semConversaH >= 8,
  AGENDA: (f) => !!f.compromisso && f.compromisso.faltaMin >= AGENDA_DE_MIN && f.compromisso.faltaMin <= AGENDA_ATE_MIN,
  ESPACO: (f) => Number.isFinite(f.discoLivreGB) && f.discoLivreGB <= ESPACO_GB,
  INTERNET: (f) => f.offlineMin >= INTERNET_MIN,
  PESADO: (f) => f.cpuAltaMin >= PESADO_MIN && !!f.cpuTop?.nome,
  GASTOS: (f) => !!f.orcamento && f.orcamento.fracao >= GASTOS_FRACAO,
  CHUVA: (f) => !!f.chuva && f.chuva.emMin >= 0 && f.chuva.emMin <= CHUVA_ATE_MIN && !!f.chuva.cidade,
  PERGUNTAR: (f) => !!f.pergunta?.id,
};

// Escolha determinística por instante (testável); varia ao longo do dia.
const escolher = (lista, agora) => lista[Math.floor(agora / 997) % lista.length];

function duracao(min) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m} minutos`;
  const hs = h === 1 ? "uma hora" : h === 2 ? "duas horas" : `${h} horas`;
  return m >= 10 ? `${hs} e ${m} minutos` : hs;
}

const horaDe = (t) => {
  const d = new Date(t);
  return `${d.getHours()}h${String(d.getMinutes()).padStart(2, "0")}`;
};

function saudacao(agora) {
  const h = new Date(agora).getHours();
  return h >= 5 && h < 12 ? "Bom dia" : h >= 12 && h < 18 ? "Boa tarde" : "Boa noite";
}

/// O texto de cada iniciativa, com os números dos fatos — nunca da rede.
function frase(motor, f, { dono = "", lembretesHoje = 0 } = {}) {
  const voce = dono ? `, ${dono}` : "";
  const agora = f.agora;
  switch (motor) {
    case "PAUSA":
      return escolher([
        `Você está há ${duracao(f.sessaoMin)} no computador sem parar${voce}. Que tal levantar, beber uma água e voltar em cinco minutos?`,
        `Já são ${duracao(f.sessaoMin)} direto. Uma pausa curta agora rende mais do que forçar mais meia hora.`,
        `${duracao(f.sessaoMin)} seguidas na frente da tela. Alonga um pouco e descansa a vista, eu seguro as pontas.`.replace(/^./, (c) => c.toUpperCase()),
      ], agora);
    case "DORMIR": {
      const d = new Date(agora);
      const hora = `${d.getHours()}h${String(d.getMinutes()).padStart(2, "0")}`;
      return escolher([
        `Já são ${hora}${voce}. Amanhã você agradece se for dormir agora.`,
        `${hora} e você ainda acordado. O que faltar, eu te lembro amanhã. Vai descansar?`,
      ], agora);
    }
    case "SAUDAR": {
      const oi = `${saudacao(agora)}${voce}!`;
      const extra = lembretesHoje
        ? ` Você tem ${lembretesHoje === 1 ? "um lembrete" : `${lembretesHoje} lembretes`} para as próximas horas.`
        : "";
      if (f.primeiroDoDia) return `${oi} Estou aqui se precisar de alguma coisa hoje.${extra}`;
      return `${oi} Bem-vindo de volta.${extra}`;
    }
    case "AVISAR":
      return `A bateria está em ${f.bateria}% e o Mac não está na tomada. Melhor ligar o carregador.`;
    case "AGENDA": {
      const c = f.compromisso;
      if (!c) return null;
      const falta = Math.max(1, Math.round(c.faltaMin));
      const onde = c.local ? `, em ${c.local}` : "";
      return `Daqui a ${falta} ${falta === 1 ? "minuto" : "minutos"} você tem “${c.titulo}”${onde} (às ${horaDe(c.inicio)}).`;
    }
    case "ESPACO": {
      if (!Number.isFinite(f.discoLivreGB)) return null;
      return `O disco está com só ${f.discoLivreGB} GB livres${voce}. Quer que eu procure o que dá para apagar? Eu só mostro, quem decide é você.`;
    }
    case "INTERNET":
      return `A internet caiu há ${Math.max(INTERNET_MIN, Math.round(f.offlineMin))} minutos. Até voltar, eu respondo o que dá sem ela: hora, lembretes, agenda e o Mac.`;
    case "PESADO": {
      if (!f.cpuTop?.nome) return null;
      const pct = Number.isFinite(f.cpuPorcento) ? ` em ${Math.round(f.cpuPorcento)}%` : " alta";
      const dele = Number.isFinite(f.cpuTop.porcento) ? ` (${Math.round(f.cpuTop.porcento)}% de um núcleo)` : "";
      return `O Mac está com a CPU${pct} há ${Math.round(f.cpuAltaMin)} minutos. Quem mais puxa é o ${f.cpuTop.nome}${dele}.`;
    }
    case "GASTOS": {
      const o = f.orcamento;
      if (!o) return null;
      const mes = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][new Date(agora).getMonth()];
      const pct = Math.round(o.fracao * 100);
      return o.fracao >= 1
        ? `Você já passou do que separou para ${mes}: ${reais(o.gasto)} de ${reais(o.limite)} (${pct}%).`
        : `Você já gastou ${reais(o.gasto)} dos ${reais(o.limite)} que separou para ${mes} (${pct}%).`;
    }
    case "CHUVA": {
      const c = f.chuva;
      if (!c?.cidade) return null;
      const quando = c.emMin <= 15 ? "daqui a pouco" : `por volta das ${horaDe(c.inicio)}`;
      return `Vai chover em ${c.cidade} ${quando} (${Math.round(c.chance)}% de chance). Se for sair, leva guarda-chuva.`;
    }
    case "PERGUNTAR":
      return f.pergunta?.texto || null;
    case "PAPO":
      return escolher([
        `Faz tempo que a gente não conversa${voce}. Quer que eu organize alguma coisa para você?`,
        `Sumido${voce}! Se tiver algo para eu pesquisar, lembrar ou resolver, é só chamar.`,
      ], agora);
    default:
      return null;
  }
}

// Respostas que contam como "não gostei" e "gostei".
const DISPENSA = /^(para|pare|chega|shh|xiu)\b|\b(para de|pare de|agora n[aã]o|n[aã]o precisa|me deixa|n[aã]o enche|n[aã]o quero|sem (essas )?mensage|desliga isso|depois)\b/i;
const AGRADECE = /\b(obrigad[oa]|valeu|brigad[oa]|boa ideia|verdade|vou sim|bem lembrado|tem raz[aã]o|ok|beleza|t[aá] bom)\b/i;

// 01/12/2026, 23:09: o aviso de dormir saiu e, 4 s depois, numa conversa nova,
// "quanto tenho na conta agora e quanto sobra no fim do mês?" contou como
// "DORMIR +0.3". E o "depois" da DISPENSA pegaria "quanto sobra depois de
// pagar a fatura?" como "não quero". Agora a fala só é resposta à iniciativa
// quando é sobre ela: curta ("já vou", "tá"), do assunto (TEMA) ou com uma
// palavra da mensagem. Fora disso, a janela continua aberta. A dispensa forte
// ("para de me mandar isso") vale em qualquer frase.
const DISPENSA_FORTE = /\b(para de|pare de|me deixa|n[aã]o enche|sem (essas )?mensage|desliga isso)\b|^(para|pare|chega|shh|xiu)[\s.!]*$/i;
const RESPOSTA_CURTA = 4; // palavras
const TEMA = {
  PAUSA: /pausa|levant|[aá]gua|along|descans|interval|vista|caf[eé]/i,
  DORMIR: /dorm|sono|cansad|deit|descans|cama|acordad|amanh[aã]|j[aá] vou/i,
  SAUDAR: /\b(oi|ol[aá]|bom dia|boa tarde|boa noite|e a[ií]|tudo bem|voltei)\b/i,
  AVISAR: /bateria|carreg|tomada/i,
  PAPO: /\b(oi|tudo|bem|dia|hoje)\b/i,
  AGENDA: /reuni|compromiss|evento|agenda|hor[aá]rio|lembr/i,
  ESPACO: /disco|espa[cç]o|limp|apag|arquivo/i,
  INTERNET: /internet|wi-?fi|rede|conex/i,
  PESADO: /pesad|lent|cpu|fech|trav/i,
  GASTOS: /gast|or[cç]amento|limite|dinheiro/i,
  CHUVA: /chuv|guarda|tempo|clima/i,
};
const PALAVRA_VAZIA = new Set(["voce", "agora", "isso", "esta", "estou", "quando", "para", "mais", "muito", "aqui", "esse", "essa", "minha", "meu", "como", "quanto", "fazer", "matheus", "sexta", "feira"]);
const raizes = (t) =>
  new Set(
    String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !PALAVRA_VAZIA.has(w)).map((w) => w.slice(0, 5))
  );
/// A fala dele é sobre a iniciativa pendente?
function sobreAIniciativa(texto, p) {
  if (p.motor === "PERGUNTAR") return true; // qualquer fala é a resposta à pergunta dela (perguntas.js lê)
  const t = String(texto || "").trim();
  if (t.split(/\s+/).filter(Boolean).length <= RESPOSTA_CURTA) return true;
  if (TEMA[p.motor]?.test(t)) return true;
  const dela = raizes(p.texto);
  return [...raizes(t)].some((r) => dela.has(r));
}
// Cumprimento e aviso não pedem resposta: ignorar não é não gostar (01/12/2026,
// 04:09 e 19:35, "Bem-vindo de volta" sem resposta tirou 0,1 duas vezes).
// Sugestão e pergunta (PAUSA, DORMIR, PAPO, PERGUNTAR) pedem: ignorar pesa -0,1.
const SO_AVISO = new Set(["SAUDAR", "AVISAR", "AGENDA", "ESPACO", "INTERNET", "PESADO", "GASTOS", "CHUVA"]);

class Iniciativa {
  constructor(salvo = {}) {
    this.acumulo = {};
    this.ultimaPor = { ...(salvo.ultimaPor || {}) };
    this.ultima = Number(salvo.ultima) || 0;
    this.dia = salvo.dia || null;
    this.hojeN = Number(salvo.hojeN) || 0;
    // Eventos da agenda já avisados: cada um uma vez só.
    this.avisados = Array.isArray(salvo.avisados) ? salvo.avisados.filter((x) => typeof x === "string").slice(-AVISADOS_MAX) : [];
    // As perguntas dela: {id: {em, respondida?, pulada?}} (perguntas.js).
    this.perguntadas = {};
    for (const [id, v] of Object.entries(salvo.perguntadas && typeof salvo.perguntadas === "object" ? salvo.perguntadas : {})) {
      if (v && Number.isFinite(Number(v.em))) this.perguntadas[id] = { em: Number(v.em), respondida: !!v.respondida, pulada: !!v.pulada };
    }
    this.pendente = null; // {motor, em, contexto}
    this.ultimaDecisao = null;
  }

  salvar() {
    return { ultimaPor: this.ultimaPor, ultima: this.ultima, dia: this.dia, hojeN: this.hojeN, avisados: this.avisados, perguntadas: this.perguntadas };
  }

  /// Por que ela NÃO pode falar agora (ou null se pode). Trava 3 e 4.
  bloqueio(motor, f, { ligada = true, ocupada = false } = {}, agora = f.agora) {
    if (!ligada) return "desligada";
    if (ocupada) return "ocupada";
    if (f.categoria === "CHAMADA") return "chamada";
    if ((f.idleS >= 120 || f.telaBloqueada) && motor !== "SAUDAR") return "longe";
    if (agora - (this.ultimaConversaEm || 0) < DEPOIS_DE_CONVERSAR) return "conversando";
    if (motor !== "AGENDA" && agora - this.ultima < INTERVALO_GERAL) return "intervalo";
    if (motor === "AGENDA" && f.compromisso && this.avisados.includes(f.compromisso.id)) return "já avisou";
    if (agora - (this.ultimaPor[motor] || 0) < INTERVALO[motor]) return "intervalo do tipo";
    const dia = new Date(agora).toDateString();
    if (this.dia === dia && this.hojeN >= MAX_POR_DIA) return "limite do dia";
    if (!FATO[motor](f)) return "fato";
    return null;
  }

  /// Um tique: acumula a vontade e devolve {motor, texto} quando ela fala.
  avaliar(motores, canais, f, opcoes = {}, dtS = 1) {
    const agora = f.agora;
    this.ultimaConversaEm = opcoes.ultimaConversa || 0;
    this.expirar(agora);

    let melhor = null;
    for (const motor of Object.keys(INTERVALO)) {
      const hz = motores[motor] || 0;
      const a = (this.acumulo[motor] || 0) * Math.exp(-dtS / 30) + Math.max(0, hz - LIMIAR_HZ) * dtS;
      this.acumulo[motor] = a;
      if (a >= ACUMULO && (!melhor || a > this.acumulo[melhor])) melhor = motor;
    }
    if (!melhor) return null;

    const motivo = this.bloqueio(melhor, f, opcoes, agora);
    this.ultimaDecisao = { motor: melhor, em: agora, motivo };
    if (motivo) return null;

    const texto = frase(melhor, f, opcoes);
    if (!texto) return null;
    const dia = new Date(agora).toDateString();
    if (this.dia !== dia) {
      this.dia = dia;
      this.hojeN = 0;
    }
    this.hojeN++;
    this.ultima = agora;
    this.ultimaPor[melhor] = agora;
    this.acumulo[melhor] = 0;
    if (melhor === "AGENDA") this.avisados = [...this.avisados, f.compromisso.id].slice(-AVISADOS_MAX);
    if (melhor === "PERGUNTAR") this.perguntadas[f.pergunta.id] = { em: agora };
    this.pendente = { motor: melhor, em: agora, contexto: { ...canais }, tema: melhor === "PERGUNTAR" ? f.pergunta.id : null, texto };
    return { motor: melhor, texto };
  }

  /// Sua fala depois de uma iniciativa: devolve a recompensa (ou null).
  resposta(texto, agora = Date.now()) {
    this.expirar(agora);
    if (!this.pendente) return null;
    const t = String(texto || "").trim();
    const p = this.pendente;
    const forte = DISPENSA_FORTE.test(t);
    if (!forte && !sobreAIniciativa(t, p)) return null; // outro assunto: a janela segue aberta
    const recompensa = forte || DISPENSA.test(t) ? -1 : AGRADECE.test(t) ? 1 : 0.3;
    this.pendente = null;
    // Pergunta dela que ele dispensou: não insiste nela.
    if (p.tema && recompensa < 0) this.perguntadas[p.tema] = { ...this.perguntadas[p.tema], pulada: true };
    return { motor: p.motor, recompensa, contexto: p.contexto, tema: p.tema || null };
  }

  /// Ela pediu para ele repetir ("não achei essa cidade"): a próxima fala
  /// dele, em até 10 min, ainda é resposta àquela pergunta. 30/11/2026,
  /// 20:48: o "Londrina" seguinte foi para os agentes e a cidade não gravou.
  reabrir(tema, agora = Date.now()) {
    if (tema) this.pendente = { motor: "PERGUNTAR", em: agora, contexto: {}, tema };
  }

  /// A pergunta foi respondida (ou ele não quis responder): não volta.
  respondeu(tema, { pulada = false } = {}, agora = Date.now()) {
    if (!tema) return;
    this.perguntadas[tema] = { em: this.perguntadas[tema]?.em || agora, respondida: !pulada, pulada };
  }

  /// Clicou na notificação: um pouco de reforço.
  abriu(agora = Date.now()) {
    if (!this.pendente || agora - this.pendente.em > JANELA_RESPOSTA) return null;
    return { motor: this.pendente.motor, recompensa: 0.2, contexto: this.pendente.contexto };
  }

  /// Sem resposta em 10 min: leve desconto, e a janela fecha.
  expirar(agora) {
    if (this.pendente && agora - this.pendente.em > JANELA_RESPOSTA) {
      const p = this.pendente;
      this.pendente = null;
      this.ignorada = { motor: p.motor, recompensa: SO_AVISO.has(p.motor) ? 0 : -0.1, contexto: p.contexto };
    }
  }
}

const ativos = (canais) =>
  Object.fromEntries(Object.entries(canais || {}).filter(([, v]) => v > 0).map(([k, v]) => [k, Math.round(v * 100) / 100]));

/// Junta rede, sentidos e iniciativa. Sem Electron: main.js passa as leituras.
class Mente {
  constructor(salvo = {}, { log = () => {}, aoEvento = () => {} } = {}) {
    this.log = log;
    this.aoEvento = aoEvento;
    this.rede = new Rede({ assembleias: salvo.rede?.assembleias });
    if (salvo.rede && !this.rede.carregar(salvo.rede)) log("rede: estado salvo inválido; começando do zero");
    this.sentidos = new Sentidos(salvo.sentidos || {});
    this.iniciativa = new Iniciativa(salvo.iniciativa || {});
    this.canais = {};
  }

  salvar(agora = Date.now()) {
    return {
      rede: this.rede.salvar(agora),
      sentidos: this.sentidos.salvar(),
      iniciativa: this.iniciativa.salvar(),
    };
  }

  /// Um segundo de vida. leitura: {idleS, app, bateria, agenda, disco, tela,
  /// offlineDesde, cpu, lembrete, orcamento, chuva, expediente, config}. opcoes: {ligada,
  /// ocupada, dono, lembretesHoje}. Devolve {motor, texto} ou null.
  tique(leitura, opcoes = {}, agora = Date.now(), ms = 1000) {
    // O que ela quer saber de você: vem da configuração (o que falta) e do
    // que ela já perguntou (perguntas.js).
    const pergunta = leitura.config ? proximaPergunta(leitura.config, this.iniciativa.perguntadas, agora) : null;
    this.canais = this.sentidos.ler({ ...leitura, pergunta }, agora);
    this.rede.estimular(this.canais);
    this.rede.passo(ms);
    const decisao = this.iniciativa.avaliar(
      this.rede.motores(),
      this.canais,
      this.sentidos.fatos,
      { ...opcoes, ultimaConversa: this.sentidos.ultimaConversa },
      ms / 1000
    );
    const ignorada = this.iniciativa.ignorada;
    if (ignorada) {
      this.iniciativa.ignorada = null;
      this.evento({ tipo: "ignorada", motor: ignorada.motor, recompensa: ignorada.recompensa }, agora);
      if (ignorada.recompensa) this.aprender(ignorada, agora); // aviso ignorado: nada a aprender
    }
    if (decisao) this.evento({ tipo: "iniciativa", motor: decisao.motor, texto: decisao.texto, canais: ativos(this.canais) }, agora);
    return decisao;
  }

  /// Você falou com ela. Se foi resposta a uma iniciativa, a rede aprende.
  ouviu(texto, agora = Date.now()) {
    const r = this.iniciativa.resposta(texto, agora);
    this.sentidos.conversou(agora);
    if (r) {
      this.evento({ tipo: "resposta", motor: r.motor, recompensa: r.recompensa, texto: String(texto).slice(0, 160) }, agora);
      this.aprender(r, agora);
      if (r.recompensa < 0) this.sentidos.pulsar("DISPENSA", agora, 10 * MIN);
      else if (r.recompensa >= 1) this.sentidos.pulsar("AGRADECE", agora, 2 * MIN);
    }
    return r;
  }

  /// Ela precisa que ele repita a resposta (iniciativa.reabrir).
  esperarResposta(tema, agora = Date.now()) {
    this.iniciativa.reabrir(tema, agora);
  }

  /// Ele respondeu (ou não quis responder) a uma pergunta dela.
  respondeuPergunta(tema, { pulada = false } = {}, agora = Date.now()) {
    this.iniciativa.respondeu(tema, { pulada }, agora);
    this.evento({ tipo: "respondeu-pergunta", tema, pulada }, agora);
  }

  abriuNotificacao(agora = Date.now()) {
    const r = this.iniciativa.abriu(agora);
    if (r) {
      this.evento({ tipo: "notificacao", motor: r.motor, recompensa: r.recompensa }, agora);
      this.aprender(r, agora);
    }
    return r;
  }

  aprender({ motor, recompensa, contexto }, agora = Date.now()) {
    this.rede.aprender(recompensa, motor, contexto);
    this.log(`rede aprendeu: ${motor} ${recompensa > 0 ? "+" : ""}${recompensa}`);
    this.crescer(agora);
  }

  /// Associação forte vira neurônios novos: reconstrói a rede com as
  /// assembleias a mais e devolve o que ela já sabia (aprendido e habituação).
  crescer(agora = Date.now()) {
    const novas = this.rede.paraCrescer().map((a) => ({ ...a, nasceuEm: agora }));
    if (!novas.length) return [];
    const estado = this.rede.salvar(agora);
    const maior = new Rede({ assembleias: [...this.rede.assembleias, ...novas] });
    maior.carregar(estado, agora);
    const antes = this.rede.N;
    this.rede = maior;
    for (const a of novas) {
      this.log(`rede cresceu: assembleia ${a.canal}>${a.motor} (${a.sinal > 0 ? "excitatória" : "inibitória"})`);
      this.evento({ tipo: "cresceu", assembleia: a, neuronios: maior.N, antes }, agora);
    }
    return novas;
  }

  evento(e, agora = Date.now()) {
    try {
      this.aoEvento({ ...e, em: agora });
    } catch (err) {
      this.log("rede: evento não registrado:", err.message);
    }
  }

  /// Para o painel e o menu do ícone.
  estado() {
    const taxas = this.rede.taxas();
    const r = (n) => Math.round(n * 10) / 10;
    const grupo = (g) =>
      this.rede.pools.filter((p) => p.grupo === g).map((p) => ({ nome: p.nome, hz: r(taxas[p.nome]) }));
    return {
      humor: this.rede.humor(),
      descricao: this.rede.descrever(),
      sentidos: Object.entries(this.canais).filter(([, v]) => v > 0).map(([nome, v]) => ({ nome, nivel: r(v) })),
      inter: grupo("inter"),
      motores: grupo("motor"),
      ultimaDecisao: this.iniciativa.ultimaDecisao,
      aprendizados: this.rede.aprendizados(5),
      assembleias: this.rede.assembleias,
      neuronios: this.rede.N,
      hoje: this.iniciativa.hojeN,
    };
  }

  /// Para a esfera: a forma da rede e os disparos desde a última leitura.
  paraEsfera() {
    return { topologia: this.rede.topologia(), disparos: this.rede.lerDisparos() };
  }
}

module.exports = {
  Mente, Iniciativa, frase, duracao, DISPENSA, AGRADECE, INTERVALO, INTERVALO_GERAL, DEPOIS_DE_CONVERSAR, FATO,
  LIMIAR_HZ, ACUMULO, MAX_POR_DIA, AGENDA_DE_MIN, AGENDA_ATE_MIN, ESPACO_GB,
  INTERNET_MIN, PESADO_MIN, GASTOS_FRACAO, CHUVA_ATE_MIN,
};
