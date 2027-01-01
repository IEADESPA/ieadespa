// O estado do módulo Departamentos: a tela de agora, o mês escolhido e o que o servidor diz de quem está vendo (o papel, os departamentos e as congregações
// que alcança). O servidor confere tudo de novo a cada pedido.
import { pedir, qs, avisarFalha } from "../comum/api";
import type { PainelDoMes } from "./tipos";
import { mesInicial } from "./relatorio";

export type Rota =
  /** o painel; a Geral escolhe um dos 8 e depois uma área */
  | { readonly tela: "painel"; readonly departamento?: number; readonly area?: number }
  | { readonly tela: "conferir" | "consolidado" | "meses" | "prazos" | "passos" }
  /** as regras da Secretaria Geral: os campos de cada um e, noutra vista, o rateio */
  | { readonly tela: "campos"; readonly rateio?: true }
  /** um relatório; sem o departamento ou a congregação, a tela escolhe (quem só tem um abre direto) */
  | { readonly tela: "relatorio"; readonly departamento: number | null; readonly congregacao: number | null };
export type ChaveMenu = Rota["tela"];

export const nav = $state<{ rota: Rota; pilha: Rota[] }>({ rota: { tela: "painel" }, pilha: [] });
/** abre uma tela; `nova` começa o caminho de novo (o item do menu), sem "voltar" */
export function ir(r: Rota, nova = false): void {
  nav.pilha = nova ? [] : [...nav.pilha.slice(-19), nav.rota];
  nav.rota = r;
  const conteudo = document.querySelector(".conteudo");
  if (conteudo) conteudo.scrollTop = 0;
}
export function voltar(): void {
  const anterior = nav.pilha.at(-1);
  nav.pilha = nav.pilha.slice(0, -1);
  nav.rota = anterior ?? { tela: "painel" };
}

/** o que se olha nos resultados: um dos departamentos (0: todos), o lugar ("", "area:2", "congregacao:12") e a aba; fica ao trocar de mês e de tela */
export const vista = $state<{ departamento: number; lugar: string; aba: string }>({ departamento: 0, lugar: "", aba: "total" });
export function filtrosDaVista(): { departamento: number | null; area: string | null; congregacao: string | null } {
  const [tipo = "", id = ""] = vista.lugar.split(":");
  return { departamento: vista.departamento || null, area: tipo === "area" ? id : null, congregacao: tipo === "congregacao" ? id : null };
}

/** o dia de hoje no relógio da igreja (Brasília), "2027-03-09" */
export const hojeAqui = (): string => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

export const mes = $state<{ agora: string }>({ agora: "" });
/** quem está vendo, neste mês (sem a lista dos relatórios) */
export const base = $state<{ dados: PainelDoMes | null; erro: string }>({ dados: null, erro: "" });
let pedido = 0;
export async function lerBase(): Promise<void> {
  const meu = ++pedido;
  base.erro = "";
  const r = await pedir<PainelDoMes>(`/departamentos/painel${qs({ mes: mes.agora })}`);
  if (meu !== pedido) return;
  if (r.ok) { base.dados = r.dados; return; }
  base.erro = r.mensagem || "Não deu para abrir os Departamentos agora.";
  avisarFalha(r);
}
export function trocarMes(m: string): void { mes.agora = m; void lerBase(); }

/** o cabeçalho do módulo no menu: o que a pessoa alcança ("UMADESPA · Vila Nova", "Os 8 · a Igreja toda") */
export function escopo(d: PainelDoMes): string {
  const deps = d.departamentos.length === 1 ? d.departamentos[0]?.sigla ?? "" : `Os ${d.departamentos.length}`;
  const areas = new Set(d.congregacoes.map((c) => c.area));
  const onde = d.papel === "SECRETARIA" || d.papel === "GERAL" ? "a Igreja toda" : d.congregacoes.length === 1 ? d.congregacoes[0]?.nome ?? "" : `${areas.size === 1 ? [...areas][0] : "as áreas"} · ${d.congregacoes.length} congregações`;
  return d.papel === "LOCAL" && d.departamentos.length > 1 ? `${onde} · os ${d.departamentos.length}` : `${deps} · ${onde}`;
}

export function zerarModulo(): void {
  pedido++;
  nav.rota = { tela: "painel" };
  nav.pilha = [];
  mes.agora = mesInicial(hojeAqui());
  Object.assign(vista, { departamento: 0, lugar: "", aba: "total" });
  base.dados = null;
  base.erro = "";
}
