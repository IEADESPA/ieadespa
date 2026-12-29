// A conta dos desenhos de mapa (comum/DesenhoMapa.svelte): o lugar de cada ponto no quadro e a volta (onde a pessoa soltou o alfinete). Usada pela
// Estrutura (o mapa, os bairros da cidade) e por Membros (o alfinete da casa, na ficha).

export interface Lugar { readonly lat: number; readonly lng: number }

/** o meio de Parauapebas: onde o alfinete começa quando não há nada para medir */
export const PARAUAPEBAS: Lugar = { lat: -6.0675, lng: -49.9025 };

export const temLugar = <T extends { lat: number | null; lng: number | null }>(x: T): x is T & Lugar =>
  typeof x.lat === "number" && typeof x.lng === "number" && Number.isFinite(x.lat) && Number.isFinite(x.lng);

/** A conta do desenho: os lugares dados cabem no quadro (com a folga), sem achatar (a longitude encolhe com o cosseno da latitude). */
export interface Projecao {
  readonly x: (l: Lugar) => number;
  readonly y: (l: Lugar) => number;
  /** a volta: o ponto do quadro vira o lugar (o alfinete solto) */
  readonly lugar: (x: number, y: number) => Lugar;
  /** quantos pontos do quadro dá um quilômetro (o círculo dos 3 km) */
  readonly porKm: number;
}
export function projetar(lugares: readonly Lugar[], largura: number, altura: number, folga = 0.08, minimoKm = 1.2): Projecao {
  const lista = lugares.length ? lugares : [PARAUAPEBAS];
  let latMin = Math.min(...lista.map((l) => l.lat)), latMax = Math.max(...lista.map((l) => l.lat));
  let lngMin = Math.min(...lista.map((l) => l.lng)), lngMax = Math.max(...lista.map((l) => l.lng));
  const meioLat = (latMin + latMax) / 2;
  const cos = Math.cos((meioLat * Math.PI) / 180);
  // um quadro mínimo (um ponto só, ou todos juntos): uns 1,2 km de cada lado
  const minimoGraus = minimoKm / 111.32;
  if (latMax - latMin < minimoGraus) { const m = (latMin + latMax) / 2; latMin = m - minimoGraus / 2; latMax = m + minimoGraus / 2; }
  if ((lngMax - lngMin) * cos < minimoGraus) { const m = (lngMin + lngMax) / 2; lngMin = m - minimoGraus / (2 * cos); lngMax = m + minimoGraus / (2 * cos); }
  const largGraus = (lngMax - lngMin) * cos, altGraus = latMax - latMin;
  const util = { l: largura * (1 - 2 * folga), a: altura * (1 - 2 * folga) };
  const escala = Math.min(util.l / largGraus, util.a / altGraus);
  const sobraX = (largura - largGraus * escala) / 2, sobraY = (altura - altGraus * escala) / 2;
  return {
    x: (l) => sobraX + (l.lng - lngMin) * cos * escala,
    y: (l) => sobraY + (latMax - l.lat) * escala,
    lugar: (x, y) => ({ lat: latMax - (y - sobraY) / escala, lng: lngMin + (x - sobraX) / (cos * escala) }),
    porKm: escala / 111.32
  };
}

