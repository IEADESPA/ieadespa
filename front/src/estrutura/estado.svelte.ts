// O estado do módulo Estrutura que as telas dividem: em que tela a pessoa está (com o "voltar") e o início (o nível de quem vê, o texto de
// "quem está vendo", as congregações e as áreas que alcança), lido uma vez por entrada no módulo.
import { pedir, avisarFalha } from "../comum/api";
import type { AlvoPosse, Inicio, ModeloSalvo } from "./tipos";

/** as telas do módulo (o menu aprovado na rodada 35: r35Grupos) */
export type Rota =
  | { readonly tela: "painel" }
  | { readonly tela: "ficha"; readonly congregacaoId: number | null; readonly aba: AbaFicha }
  | { readonly tela: "area"; readonly areaId: number | null }
  /** "Preencher o cargo" / "Pôr o dirigente" (r32-posse): só por dentro (o "Preencher ›" da diretoria), nunca pela rota de fora */
  | { readonly tela: "preencher"; readonly alvo: AlvoPosse }
  | { readonly tela: "cultos" }
  | { readonly tela: "mapa" }
  | { readonly tela: "diretoria" }
  /** os acessos dos cargos (r36-varios): sem lugar, o do nível de quem vê; a área abre a congregação, e a Geral escolhe a área */
  | { readonly tela: "acessos"; readonly lugar?: { readonly tipo: "congregacao" | "area"; readonly id: number } }
  | { readonly tela: "termos" }
  /** o termo em PDF, as duas folhas (r34-termo): só por dentro (a lista dos termos ou a do lote) */
  | { readonly tela: "termo"; readonly termoId: number; readonly de: "termos" | "assinar" }
  /** o aceite no balcão (r34-balcao, r35AsBalcao só com a senha): só por dentro; o termo já escolhido, ou null para escolher */
  | { readonly tela: "balcao"; readonly termoId: number | null }
  | { readonly tela: "assinar" }
  | { readonly tela: "agenda" }
  /** os modelos do termo (r34-modelos); depois de salvar um modelo novo, `salvo` (r37-modelo: o aviso e "O que acontece agora") */
  | { readonly tela: "modelos"; readonly salvo?: ModeloSalvo }
  /** "+ Modelo novo" do termo (r37-modelo): só por dentro (a lista dos modelos), só a Geral */
  | { readonly tela: "modeloNovo" }
  | { readonly tela: "perfis" }
  /** dar acesso sem cargo, a exceção (r36-varios "dar"): só por dentro (o cabeçalho dos perfis), só a Geral */
  | { readonly tela: "semCargo" }
  /** "O 2º passa a 1º" (r36-subir): só por dentro (o "o que fazer" do painel ou a lista dos vagos); o mandato do 2º */
  | { readonly tela: "subir"; readonly mandatoId: number }
  /** os cargos vagos da área e da Geral (r36-area, r36-geral): só por dentro (o número "cargos vagos" do painel) */
  | { readonly tela: "vagos" }
  | { readonly tela: "bairros" }
  | { readonly tela: "areas" };

export type AbaFicha = "resumo" | "diretoria" | "cultos" | "endereco" | "historico";
const ABAS: readonly AbaFicha[] = ["resumo", "diretoria", "cultos", "endereco", "historico"];

export type ChaveMenu = "painel" | "ficha" | "cultos" | "mapa" | "diretoria" | "acessos" | "termos" | "assinar" | "agenda" | "modelos" | "perfis" | "bairros" | "areas";
const TELAS_SIMPLES = ["painel", "cultos", "mapa", "diretoria", "acessos", "termos", "assinar", "agenda", "modelos", "perfis", "bairros", "areas"] as const;

const inteiro = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);
/** a rota que chega de FORA (a casca): só telas conhecidas, com ids inteiros; o resto é ignorado */
export function lerRota(x: unknown): Rota | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if ((TELAS_SIMPLES as readonly unknown[]).includes(o.tela)) return { tela: o.tela as (typeof TELAS_SIMPLES)[number] };
  if (o.tela === "ficha") return { tela: "ficha", congregacaoId: inteiro(o.congregacaoId), aba: ABAS.includes(o.aba as AbaFicha) ? (o.aba as AbaFicha) : "resumo" };
  if (o.tela === "area") return { tela: "area", areaId: inteiro(o.areaId) };
  return null;
}

/** a qual item do menu cada tela pertence (o item marcado) */
export function itemDoMenu(r: Rota): ChaveMenu {
  return r.tela === "area" ? "ficha" : r.tela === "preencher" || r.tela === "subir" ? "diretoria" : r.tela === "termo" ? r.de : r.tela === "balcao" ? "termos"
    : r.tela === "semCargo" ? "perfis" : r.tela === "vagos" ? "painel" : r.tela === "modeloNovo" ? "modelos" : r.tela;
}

export const nav = $state<{ rota: Rota; pilha: Rota[] }>({ rota: { tela: "painel" }, pilha: [] });

/** abre uma tela; `nova` = começa o caminho de novo (item do menu), sem "voltar" */
export function ir(r: Rota, nova = false): void {
  if (nova) nav.pilha = [];
  else nav.pilha = [...nav.pilha.slice(-19), nav.rota];
  nav.rota = r;
  const conteudo = document.querySelector(".conteudo");
  if (conteudo) conteudo.scrollTop = 0;
}
export function voltar(padrao: Rota = { tela: "painel" }): void {
  const anterior = nav.pilha.at(-1);
  nav.pilha = nav.pilha.slice(0, -1);
  nav.rota = anterior ?? padrao;
}

/** o início, lido do servidor uma vez por entrada no módulo */
export const inicio = $state<{ dados: Inicio | null; erro: string; carregando: boolean }>({ dados: null, erro: "", carregando: false });
let pedido = 0;
export async function lerInicio(): Promise<void> {
  const meu = ++pedido;
  inicio.carregando = true;
  inicio.erro = "";
  const r = await pedir<Inicio & { sucesso: true }>("/estrutura/inicio");
  if (meu !== pedido) return;
  inicio.carregando = false;
  if (r.ok) inicio.dados = r.dados;
  else { inicio.erro = r.mensagem || "Não deu para abrir a Estrutura agora."; avisarFalha(r); }
}

export function zerarModulo(): void {
  pedido++;
  nav.rota = { tela: "painel" };
  nav.pilha = [];
  inicio.dados = null;
  inicio.erro = "";
  inicio.carregando = false;
}
