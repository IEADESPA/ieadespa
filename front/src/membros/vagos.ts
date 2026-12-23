// Os cargos vagos em Membros (FASE 10, missão B, fatia 5, #78; r29-vagos, com o acerto da r31 e a regra da r36: só a Geral vê quem deixou o cargo). A lista é a
// da Estrutura (GET /estrutura/vagos): aqui se acompanha, e o "Preencher ›" abre o lugar na Estrutura, onde os cargos são cadastrados.
import { pedir, type Resultado } from "../comum/api";
import { diaCurto } from "./saidas";
import type { CargosVagos, LinhaDoVago } from "../estrutura/tipos";

export type { LinhaDoVago };
/** as congregações de quem olha, com a área: para as que não têm cargo vago também aparecerem */
export interface VagosEmMembros extends CargosVagos { readonly lugares: readonly { readonly id: number; readonly nome: string; readonly area: string | null }[] }
export const lerVagos = (): Promise<Resultado<VagosEmMembros>> => pedir<VagosEmMembros>("/estrutura/vagos");

const DIAS_DE_ATRASO = 30;
const maiuscula = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/** "7 · Vila Nova" -> "Vila Nova" */
const lugarDe = (l: LinhaDoVago): string => l.congregacao.replace(/^[^·]+· /, "");
const congregacaoDe = (v: VagosEmMembros, l: LinhaDoVago) => (l.lugarTipo === "CONGREGACAO" ? v.lugares.find((c) => c.id === l.lugarId) : undefined);

/** "Tesoureiro de Vila Nova", "Secretário da Área 2", "2º tesoureiro geral"; a Geral vê também a área do dirigente ("Dirigente de Monte Sião (Área 2)") */
export function nomeDoCargo(v: VagosEmMembros, l: LinhaDoVago): string {
  if (l.lugarTipo === "GLOBAL") return maiuscula(l.cargo);
  if (l.lugarTipo === "AREA") return `${maiuscula(l.cargo.replace(/ d[ae] área$/i, ""))} da ${lugarDe(l)}`;
  const area = v.nivel === "geral" ? congregacaoDe(v, l)?.area : null;
  return `${maiuscula(l.cargo)} de ${lugarDe(l)}${area ? ` (${area})` : ""}`;
}
/** "desde 25/11"; para a Geral, com quem deixou o cargo; sem data, o cargo que ninguém teve ainda */
export const subDoCargo = (l: LinhaDoVago): string => (!l.desde ? "ainda sem ninguém" : `desde ${diaCurto(l.desde)}${l.quemSaiu ? ` · ${l.quemSaiu} deixou o cargo` : ""}`)
  + (l.voce ? "" : ` · quem põe: ${l.quemResolve}`);
export const iconeDoCargo = (l: LinhaDoVago): string => (l.tipo === "dirigente" || l.tipo === "pastor" ? "igreja" : /tesour/i.test(l.cargo) ? "dinheiro" : /secret/i.test(l.cargo) ? "livro" : "maleta");
/** os que a tela lista à esquerda: na congregação, todos; na área, os que ela preenche; na Geral, os gerais e o dirigente ou o pastor que falta */
export const osDeQuemOlha = (v: VagosEmMembros): readonly LinhaDoVago[] => (v.nivel === "local" ? v.linhas : v.nivel === "area" ? v.linhas.filter((l) => l.voce)
  : v.linhas.filter((l) => l.lugarTipo === "GLOBAL" || l.tipo === "dirigente" || l.tipo === "pastor"));

const maisAntigo = (linhas: readonly LinhaDoVago[]): LinhaDoVago | undefined => [...linhas].sort((a, b) => (a.desde ?? "9999").localeCompare(b.desde ?? "9999"))[0];
export interface DaCongregacao { readonly nome: string; readonly vagos: number; readonly texto: string; readonly tom: "atrasado" | "pendente" | "verde" }
/** a área: cada congregação, a do cargo vago mais antigo primeiro e as completas no fim */
export function porCongregacao(v: VagosEmMembros): readonly DaCongregacao[] {
  return v.lugares.map((c) => {
    const dela = v.linhas.filter((l) => l.lugarTipo === "CONGREGACAO" && l.lugarId === c.id);
    const antigo = maisAntigo(dela);
    const semDirigente = dela.some((l) => l.tipo === "dirigente");
    return { nome: c.nome, vagos: dela.length, desde: antigo ? antigo.desde ?? "9998" : "9999", tom: !dela.length ? "verde" as const : semDirigente ? "atrasado" as const : "pendente" as const,
      texto: !antigo ? "—" : `${antigo.cargo.charAt(0).toLowerCase()}${antigo.cargo.slice(1)}, ${antigo.desde ? `desde ${diaCurto(antigo.desde)}` : "ainda sem ninguém"}${antigo.tipo === "dirigente" ? " (você ou a Geral põe)" : ""}` };
  }).sort((a, b) => a.desde.localeCompare(b.desde) || a.nome.localeCompare(b.nome, "pt-BR"));
}
export interface DaArea { readonly nome: string; readonly vagos: number; readonly atrasados: number }
/** a Geral: por área, os cargos das congregações e os da própria área; "há mais de 30 dias" só conta o que tem data */
export function porArea(v: VagosEmMembros): readonly DaArea[] {
  const limite = new Date(Date.parse(`${v.hoje}T00:00:00Z`) - DIAS_DE_ATRASO * 86400000).toISOString().slice(0, 10);
  const areas = new Map<string, { vagos: number; atrasados: number }>(v.lugares.map((c) => [c.area ?? "Sem área", { vagos: 0, atrasados: 0 }]));
  for (const l of v.linhas) {
    if (l.lugarTipo === "GLOBAL") continue;
    const nome = l.lugarTipo === "AREA" ? lugarDe(l) : congregacaoDe(v, l)?.area ?? "Sem área";
    const a = areas.get(nome) ?? { vagos: 0, atrasados: 0 };
    areas.set(nome, { vagos: a.vagos + 1, atrasados: a.atrasados + (l.desde && l.desde < limite ? 1 : 0) });
  }
  return [...areas].map(([nome, n]) => ({ nome, ...n })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
}
/** onde o "Preencher ›" abre na Estrutura: a diretoria da congregação, a ficha da área ou a diretoria da Geral */
export const lugarNaEstrutura = (l: LinhaDoVago): unknown => (l.lugarTipo === "CONGREGACAO" ? { tela: "ficha", congregacaoId: l.lugarId, aba: "diretoria" }
  : l.lugarTipo === "AREA" ? { tela: "area", areaId: l.lugarId } : { tela: "diretoria" });
