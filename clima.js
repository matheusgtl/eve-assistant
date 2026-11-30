// clima.js — vai chover? Previsão do Open-Meteo (sem chave, sem conta).
//
// 30/11/2026: sentido CHUVA_VEM da rede. A cidade vem da resposta dele à
// pergunta "em que cidade você está?" (perguntas.js); o nome vira
// coordenadas uma vez só (geocodificação) e fica na configuração. A cada 30
// min o main pede as próximas horas e `proximaChuva` decide, em código, se e
// quando chove. Sem internet ou com erro: null, e o sentido fica apagado.

"use strict";

const PRAZO = 8000;
// Chuva que vale aviso: chance de 60% ou mais e pelo menos 0,3 mm na hora.
const CHANCE_MIN = 60;
const MM_MIN = 0.3;
const HORAS = 4;

async function pegar(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), PRAZO);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": "Sexta-Feira (assistente pessoal)" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

const UF = {
  ac: "acre", al: "alagoas", ap: "amapa", am: "amazonas", ba: "bahia", ce: "ceara", df: "distrito federal",
  es: "espirito santo", go: "goias", ma: "maranhao", mt: "mato grosso", ms: "mato grosso do sul", mg: "minas gerais",
  pa: "para", pb: "paraiba", pr: "parana", pe: "pernambuco", pi: "piaui", rj: "rio de janeiro", rn: "rio grande do norte",
  rs: "rio grande do sul", ro: "rondonia", rr: "roraima", sc: "santa catarina", sp: "sao paulo", se: "sergipe", to: "tocantins",
};
const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/// Entre os achados, o do estado que ele disse ("Paraná", "PR"); sem estado,
/// o primeiro (o Open-Meteo já ordena por população).
function escolherCidade(resultados, estado) {
  const lista = (resultados || []).filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude));
  if (!lista.length) return null;
  const e = semAcento(estado);
  const alvo = UF[e] || e;
  const r = (alvo && lista.find((x) => semAcento(x.admin1) === alvo || semAcento(x.country) === alvo)) || lista[0];
  return { nome: r.name, regiao: r.admin1 || "", pais: r.country || "", lat: r.latitude, lon: r.longitude };
}

/// "Londrina" (+ "Paraná") → {nome, regiao, pais, lat, lon} ou null.
async function acharCidade(nome, estado = "") {
  const q = encodeURIComponent(String(nome || "").trim());
  if (!q) return null;
  const d = await pegar(`https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=10&language=pt&format=json`);
  return escolherCidade(d?.results, estado);
}

/// As próximas horas de chuva para as coordenadas.
function previsao(lat, lon) {
  const u =
    `https://api.open-meteo.com/v1/forecast?latitude=${Number(lat)}&longitude=${Number(lon)}` +
    `&hourly=precipitation_probability,precipitation&forecast_hours=${HORAS + 1}&timezone=auto&timeformat=unixtime`;
  return pegar(u);
}

/// Pura: a primeira hora com chuva de verdade nas próximas HORAS, ou null.
/// {emMin, chance, mm, inicio(ms)}. Chuva que já está caindo também conta (emMin 0).
function proximaChuva(dados, agora = Date.now()) {
  const h = dados?.hourly;
  if (!h || !Array.isArray(h.time)) return null;
  for (let i = 0; i < h.time.length; i++) {
    const inicio = Number(h.time[i]) * 1000;
    if (!Number.isFinite(inicio) || inicio + 3_600_000 <= agora) continue; // hora que já acabou
    if (inicio - agora > HORAS * 3_600_000) break;
    const chance = Number(h.precipitation_probability?.[i]);
    const mm = Number(h.precipitation?.[i]);
    if (chance >= CHANCE_MIN && mm >= MM_MIN) {
      return { emMin: Math.max(0, Math.round((inicio - agora) / 60_000)), chance, mm, inicio };
    }
  }
  return null;
}

module.exports = { acharCidade, escolherCidade, previsao, proximaChuva, CHANCE_MIN, MM_MIN, HORAS };
