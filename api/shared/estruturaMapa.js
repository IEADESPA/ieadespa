// shared/estruturaMapa.js — as regras puras do mapa da Estrutura (FASE 10, módulo 3, F9; desenho aprovado: r32-mapa e r33-mapa, 25/11/2026).
// Decidido por ele (25/11): a contagem por bairro usa o bairro da FICHA, escolhido numa lista fixa de Parauapebas que a Geral cuida (a tabela Bairros da
// v9.5); os escritos à mão antes da lista ficam fora da contagem até a Geral passar cada um para a lista. O ponto de cada membro (só a congregação vê) começa
// no meio do bairro e a secretaria arrasta o alfinete até a casa (erro de uns 50 m não tem problema). O banco fica em estruturaMapaDb.js.
const ABREVIACOES = new Map([["v", "vila"], ["vl", "vila"], ["cid", "cidade"], ["jd", "jardim"], ["jdm", "jardim"], ["jard", "jardim"], ["res", "residencial"],
  ["cj", "conjunto"], ["conj", "conjunto"], ["pq", "parque"], ["sta", "santa"], ["sto", "santo"]]);

// "V. Nova" e "vila nova" são o mesmo nome: sem acento, sem pontuação, sem maiúscula, com as abreviações por extenso
function normalizarNome(texto) {
  if (typeof texto !== "string") return "";
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean)
    .map((p) => ABREVIACOES.get(p) || p).join(" ");
}

function distancia(a, b) {
  const linha = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let anterior = linha[0];
    linha[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const guardado = linha[j];
      linha[j] = Math.min(linha[j] + 1, linha[j - 1] + 1, anterior + (a[i - 1] === b[j - 1] ? 0 : 1));
      anterior = guardado;
    }
  }
  return linha[b.length];
}

// O bairro da lista que o escrito parece: o igual depois de arrumar ou, se nenhum, o único com um erro pequeno de digitação (até 2 letras e até 15% do
// nome). Dois parecidos do mesmo jeito: nenhum (a Geral escolhe).
function sugerirBairro(texto, bairros) {
  const n = normalizarNome(texto);
  if (n.length < 2) return null;
  const lista = (bairros || []).map((b) => ({ b, n: normalizarNome(b.nome) }));
  const igual = lista.find((x) => x.n === n);
  if (igual) return { bairroId: igual.b.bairroId, nome: igual.b.nome };
  let melhor = null, empate = false;
  for (const x of lista) {
    const d = distancia(n, x.n);
    if (d > 2 || d > Math.floor(Math.max(n.length, x.n.length) * 0.15)) continue;
    if (!melhor || d < melhor.d) { melhor = { d, b: x.b }; empate = false; } else if (d === melhor.d) empate = true;
  }
  return melhor && !empate ? { bairroId: melhor.b.bairroId, nome: melhor.b.nome } : null;
}

// Os escritos à mão (a fila: cada texto e quantas fichas) juntos pelo bairro que parecem; os que não parecem nenhum, cada um sozinho. Os maiores primeiro.
function agruparEscritos(fila, bairros) {
  const grupos = new Map();
  for (const f of fila || []) {
    const parece = sugerirBairro(f.texto, bairros);
    const chave = parece ? `B${parece.bairroId}` : `T${normalizarNome(f.texto)}`;
    if (!grupos.has(chave)) grupos.set(chave, { textos: [], fichas: 0, parece });
    const g = grupos.get(chave);
    g.textos.push(f.texto);
    g.fichas += Number(f.fichas) || 0;
  }
  return [...grupos.values()].sort((a, b) => b.fichas - a.fichas || String(a.textos[0]).localeCompare(String(b.textos[0]), "pt-BR"));
}

const numero = (v) => (typeof v === "number" && Number.isFinite(v) ? v : v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

// A casa de um membro é a rua e o número (o bairro renomeado ou o repetido juntado não muda a casa); sem as linhas (a ficha antiga), a linha única.
const arrumar = (t) => String(t || "").trim().toLowerCase().replace(/\s+/g, " ");
function chaveDaCasa(m) {
  if (arrumar(m.logradouro)) return `${arrumar(m.logradouro)}|${arrumar(m.numero)}`;
  return arrumar(m.endereco) ? `linha|${arrumar(m.endereco)}` : "";
}

// O ponto de um membro: o arrastado até a casa (enquanto a casa for a mesma de quando foi posto: PontoEndereco guarda a chave da casa); senão, o meio do
// bairro da ficha; sem bairro da lista, nenhum (falta escolher); o bairro sem o meio marcado, nenhum (a Geral marca em "Bairros da cidade").
function pontoDoMembro(m) {
  const lat = numero(m.pontoLat), lng = numero(m.pontoLng);
  const casa = chaveDaCasa(m);
  if (lat !== null && lng !== null && casa && String(m.pontoEndereco || "") === casa) return { lat, lng, origem: "CASA" };
  if (!m.bairroId) return { lat: null, lng: null, origem: "SEM_BAIRRO" };
  const blat = numero(m.bairroLat), blng = numero(m.bairroLng);
  if (blat === null || blng === null) return { lat: null, lng: null, origem: "BAIRRO_SEM_PONTO" };
  return { lat: blat, lng: blng, origem: "MEIO_BAIRRO" };
}

function resumoDosPontos(pontos) {
  const r = { total: 0, naCasa: 0, meioDoBairro: 0, semBairro: 0, bairroSemPonto: 0 };
  for (const p of pontos || []) {
    r.total += 1;
    if (p.origem === "CASA") r.naCasa += 1;
    else if (p.origem === "MEIO_BAIRRO") r.meioDoBairro += 1;
    else if (p.origem === "SEM_BAIRRO") r.semBairro += 1;
    else r.bairroSemPonto += 1;
  }
  return r;
}

const objeto = (b) => !!b && typeof b === "object" && !Array.isArray(b);

function validarPedidoBairro(b) {
  if (!objeto(b) || typeof b.nome !== "string") return { erro: "Escreva o nome do bairro." };
  const nome = b.nome.trim().replace(/\s+/g, " ");
  if (nome.length < 2 || nome.length > 150) return { erro: "O nome do bairro tem de 2 a 150 letras." };
  return { nome };
}

// Só há congregações em Parauapebas (r33): o lugar arrastado fica numa caixa folgada em volta do município (as vilas da zona rural dentro), para o alfinete
// solto por engano no mar ou noutro estado não valer.
const CAIXA = { latMin: -7.0, latMax: -5.0, lngMin: -51.0, lngMax: -49.0 };
function validarLugar(b) {
  if (!objeto(b) || typeof b.lat !== "number" || typeof b.lng !== "number" || !Number.isFinite(b.lat) || !Number.isFinite(b.lng)) return { erro: "O lugar do alfinete não veio." };
  if (b.lat < CAIXA.latMin || b.lat > CAIXA.latMax || b.lng < CAIXA.lngMin || b.lng > CAIXA.lngMax) return { erro: "O alfinete ficou fora de Parauapebas. Arraste de novo." };
  return { lat: Math.round(b.lat * 1e6) / 1e6, lng: Math.round(b.lng * 1e6) / 1e6 };
}

module.exports = { normalizarNome, sugerirBairro, agruparEscritos, chaveDaCasa, pontoDoMembro, resumoDosPontos, validarPedidoBairro, validarLugar, CAIXA };
