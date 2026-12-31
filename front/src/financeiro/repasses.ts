// O repasse e o recibo do repasse (parte 5; rodada 27, "r27-repasse", opção 1): os pedidos ao servidor e os textos e as contas como o desenho
// escreve. O servidor confere tudo de novo (a regra pura está em api/shared/finRepasses.js); aqui só se escreve o que ele mandou.
import { pedir, qs } from "../comum/api";
import type { AreaRepasses, DadosDoRecibo, PainelRepasses, ReciboRepasse, Repasse } from "./tipos";
import { diaComSemana, emReais, folhaTxt, nomeDoMes, NomeDoMes, reais } from "./lancamentos";

const BASE = "/financeiro/repasses";
export const lerRepasses = (congregacaoId: number | null) =>
  pedir<PainelRepasses & { sucesso: true }>(`${BASE}${qs({ congregacaoId: congregacaoId ?? undefined })}`);
export const lerAreaRepasses = () => pedir<AreaRepasses & { sucesso: true }>(`${BASE}/area`);
export const lerRecibo = (id: number) => pedir<ReciboRepasse & { sucesso: true }>(`${BASE}/recibo${qs({ id })}`);
export const mandarRepasse = (congregacaoId: number, vaiLevar: string, ultimo: boolean | null) =>
  pedir<{ sucesso: true; id: number; mensagem: string }>(`${BASE}/mandar`, { metodo: "POST", corpo: { congregacaoId, vaiLevar, ultimo } });
export const aceitarRepasse = (id: number, entregue: string) =>
  pedir<{ sucesso: true; id: number; recibo: string; mensagem: string }>(`${BASE}/aceitar`, { metodo: "POST", corpo: { id, entregue } });

/** a espécie digitada em centavos ("1.110,00" → 111000); o zero vale (o repasse todo em Pix); null quando não confere (o servidor recusa) */
export function valorDigitado(v: string): number | null {
  const t = v.trim();
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(t)) return null;
  const [inteiro = "", frac = ""] = t.split(",");
  return Number(inteiro.replace(/\./g, "")) * 100 + Number(frac.padEnd(2, "0"));
}

const dm = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** "21 a 30/11/2026"; o dia só: "10/11/2026" */
export function periodoComAno(de: string, ate: string): string {
  const ano = ate.slice(0, 4);
  if (de === ate) return `${dm(ate)}/${ano}`;
  return de.slice(5, 7) === ate.slice(5, 7) ? `${de.slice(8, 10)} a ${dm(ate)}/${ano}` : `${dm(de)} a ${dm(ate)}/${ano}`;
}
/** o instante (UTC) na hora de Belém: "quinta, 03/12/2026, 10h20" */
export function quandoFoi(iso: string): string {
  const d = new Date(new Date(iso).getTime() - 3 * 60 * 60 * 1000);
  if (Number.isNaN(d.getTime())) return "";
  return `${diaComSemana(d.toISOString().slice(0, 10))}, ${String(d.getUTCHours()).padStart(2, "0")}h${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
/** "da 70.128 à 70.164, 35 folhas"; "a 70.128, 1 folha"; "nenhuma folha" */
export function folhasDoPeriodo(r: { readonly primeiraFolha: number | null; readonly ultimaFolha: number | null; readonly nFolhas: number }): string {
  if (!r.nFolhas || r.primeiraFolha === null || r.ultimaFolha === null) return "nenhuma folha";
  if (r.primeiraFolha === r.ultimaFolha) return `a ${folhaTxt(r.primeiraFolha)}, ${r.nFolhas === 1 ? "1 folha" : `${r.nFolhas} folhas`}`;
  return `da ${folhaTxt(r.primeiraFolha)} à ${folhaTxt(r.ultimaFolha)}, ${r.nFolhas} folhas`;
}
/** "2026-0412" → "0412" (o número do recibo, como o desenho escreve na tela; no papel vai inteiro) */
export const reciboCurto = (recibo: string | null): string => (recibo ? recibo.slice(5) : "");

/** um cartão dos repasses do mês, no alto da tela da Geral */
export interface CartaoDoMes { readonly id: number; readonly estado: "ok" | "agora" | "depois"; readonly numero: number; readonly titulo: string; readonly curto: string; readonly sub: string }
/** o último dia do mês ("2026-11-01" → "2026-11-30") */
function fimDoMes(mes: string): string {
  const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0));
  return d.toISOString().slice(0, 10);
}
/** "21 a 30/11"; o dia só ("28/02"): o mesmo texto do servidor */
const periodoCurto = (de: string, ate: string): string => (de === ate ? dm(de) : `${de.slice(8, 10)} a ${dm(ate)}`);
/** os repasses do mês, no alto (o r27Mes): o aceito com o recibo e o valor; o que espera a Geral é o de agora. Quando o de agora não é o
 *  último, vem depois um cartão com o resto do mês (o último, como o desenho; quem repassa toda semana tem mais: para conferir). */
export function cartoesDoMes(repasses: readonly Repasse[]): CartaoDoMes[] {
  const cartoes: CartaoDoMes[] = repasses.map((r) => {
    const ok = r.situacao === "ACEITO";
    return { id: r.id, estado: ok ? "ok" : "agora", numero: r.numero, titulo: `${r.numero}º repasse · ${r.periodo}`, curto: r.periodo,
      sub: ok ? `recibo ${reciboCurto(r.recibo)} · ${emReais(r.recebido)}` : `agora${r.ultimo ? " · o último do mês" : ""}` };
  });
  const u = repasses[repasses.length - 1];
  if (!u || u.situacao !== "MANDADO" || u.ultimo) return cartoes;
  const fim = fimDoMes(u.mes);
  if (u.ate >= fim) return cartoes;
  const de = new Date(Date.UTC(Number(u.ate.slice(0, 4)), Number(u.ate.slice(5, 7)) - 1, Number(u.ate.slice(8, 10)) + 1)).toISOString().slice(0, 10);
  const p = periodoCurto(de, fim);
  cartoes.push({ id: 0, estado: "depois", numero: u.numero + 1, titulo: `${u.numero + 1}º repasse · ${p}`, curto: p, sub: "o último do mês" });
  return cartoes;
}

/** a espécie contada na hora: o que fica com a congregação (o lançado em espécie menos o entregue) e se bate */
export function contaEspecie(especie: number, entregue: number | null): { fica: number; bate: boolean } {
  const fica = especie - (entregue ?? 0);
  return { fica, bate: entregue !== null && fica === 0 };
}

/** uma linha dos repasses do mês, na tela da congregação: o aceito com o recibo; o que espera, o que vai */
export function linhaDoMesLocal(r: Repasse): { titulo: string; sub: string; valor: number; aceito: boolean } {
  const titulo = `${r.numero}º · ${r.periodo}`;
  if (r.situacao === "ACEITO") {
    const ficou = r.especie - (r.entregue ?? 0);
    const dia = r.aceitoEm ? dm(new Date(new Date(r.aceitoEm).getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10)) : "";
    return { titulo, sub: `recebido em ${dia} · recibo ${reciboCurto(r.recibo)}${ficou > 0 ? ` · ficou ${reais(ficou)} com a congregação` : ""}`, valor: r.recebido ?? 0, aceito: true };
  }
  return { titulo, sub: `vai: Pix ${reais(r.pix)} + espécie ${reais(r.vaiLevar)} · esperando a Geral`, valor: r.pix + r.vaiLevar, aceito: false };
}

type DaArea = AreaRepasses["congregacoes"][number];
/** os números do alto da área: os relatórios fechados, os esperando (a conferir e falta o último) e os atrasados */
export function resumoDaArea(lista: readonly DaArea[]): { total: number; fechadas: number; esperando: number; aConferir: number; faltaUltimo: number; atrasadas: string[]; nenhum: number } {
  const tom = (t: string) => lista.filter((c) => c.situacao.tom === t);
  const aConferir = tom("ouro").length, faltaUltimo = tom("azul").length;
  return { total: lista.length, fechadas: tom("verde").length, esperando: aConferir + faltaUltimo, aConferir, faltaUltimo,
    atrasadas: tom("verm").map((c) => c.nome), nenhum: tom("neutro").length };
}
/** "1 a conferir e 1 falta o último repasse" */
export function textoEsperando(aConferir: number, faltaUltimo: number): string {
  const a = aConferir ? `${aConferir} a conferir` : "";
  const f = faltaUltimo ? `${faltaUltimo} ${faltaUltimo === 1 ? "falta" : "faltam"} o último repasse` : "";
  return [a, f].filter(Boolean).join(" e ");
}
/** a tabela da área: até `max` linhas, as que precisam de atenção sempre (na ordem da lista); as outras fechadas viram uma linha só */
export function linhasDaArea(lista: readonly DaArea[], max: number): { linhas: DaArea[]; resto: number } {
  if (lista.length <= max) return { linhas: [...lista], resto: 0 };
  const fica = new Set(lista.filter((c) => c.situacao.tom !== "verde").map((c) => c.id));
  for (const c of lista) { if (fica.size >= max) break; fica.add(c.id); }
  return { linhas: lista.filter((c) => fica.has(c.id)), resto: lista.length - fica.size };
}

/** "em 20/11/2026, às 15h51" (o rodapé do recibo) */
function emitidoEm(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() - 3 * 60 * 60 * 1000);
  return `em ${dm(d.toISOString().slice(0, 10))}/${d.getUTCFullYear()}, às ${String(d.getUTCHours()).padStart(2, "0")}h${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
type PapelBase = Omit<DadosDoRecibo, "numero" | "entregue" | "fechamento" | "nRepasses" | "doMes" | "aceitoPor" | "emitido" | "codigo" | "endereco" | "qr">;
const base = (congregacao: { readonly nome: string; readonly area: string | null }, r: Repasse): PapelBase => ({
  congregacao: congregacao.nome, area: congregacao.area, quem: r.mandadoPor, periodo: periodoComAno(r.de, r.ate), mesNome: nomeDoMes(r.mes), mesTitulo: NomeDoMes(r.mes),
  dizimos: r.dizimos, ofertaCulto: r.ofertaCulto, ofertaVoluntaria: r.ofertaVoluntaria, pix: r.pix, nPix: r.nPix, especie: r.especie, folhas: folhasDoPeriodo(r), ultimo: r.ultimo, fixas: r.fixas
});
/** o recibo aceito, como o servidor mandou: os repasses do mês até este, o endereço da conferência e o QR */
export function reciboDoServidor(x: ReciboRepasse): DadosDoRecibo {
  const r = x.repasse;
  const doMes = x.doMes.filter((m) => m.numero <= r.numero);
  let endereco = "";
  try { const u = new URL(x.url); endereco = `${u.host}${u.pathname}`; } catch { endereco = x.url; }
  return {
    ...base(x.congregacao, r), numero: r.recibo ?? "", entregue: r.entregue ?? 0, fechamento: r.fechamento, nRepasses: doMes.length,
    doMes: doMes.map((m) => ({ periodo: m.periodo, valor: m.recebido, nota: m.numero === r.numero ? "este recibo" : `recibo ${reciboCurto(m.recibo)}` })),
    aceitoPor: r.aceitoPor, emitido: emitidoEm(r.aceitoEm), codigo: x.codigo, endereco, qr: x.qr
  };
}
/** a prévia do 4º passo (antes de aceitar): o número que o recibo vai ter, a espécie digitada e quem vai aceitar; o QR sai ao aceitar */
export function reciboPrevisto(p: Pick<PainelRepasses, "congregacao" | "repasses" | "esperando">, entregue: number | null, aceitoPor: string | null, host: string): DadosDoRecibo {
  const e = p.esperando;
  const c = p.congregacao;
  if (!e || !c) throw new Error("sem repasse esperando");
  const doMes = (p.repasses ?? []).filter((m) => m.numero <= e.numero);
  return {
    ...base(c, e), numero: e.reciboPrevisto ?? "", entregue: entregue ?? 0, fechamento: e.fechamento, nRepasses: doMes.length,
    doMes: doMes.map((m) => ({ periodo: m.periodo, valor: m.id === e.id ? e.pix + (entregue ?? 0) : m.recebido,
      nota: m.id === e.id ? "este recibo" : `recibo ${reciboCurto(m.recibo)}` })),
    aceitoPor, emitido: "ao aceitar", codigo: null, endereco: `${host}/conferir-financeiro.html`, qr: null
  };
}
