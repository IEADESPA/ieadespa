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
  | { readonly tela: "preencher"; readonly alvo: AlvoPosse; readonly de?: "departamentos" }
  /** os cultos e pontos (r34-cultos): a congregação (null = a da pessoa, ou a área inteira para o pastor de área, r33CultosArea) */
  | { readonly tela: "cultos"; readonly congregacaoId: number | null }
  /** só por dentro: os domingos da congregação e o fim de semana da ceia geral (r36AgLocal), pedir mudança (r34Pedir), acrescentar ou mudar um culto (r33Acrescentar) */
  | { readonly tela: "domingosLocal"; readonly congregacaoId: number }
  | { readonly tela: "pedirMudanca"; readonly congregacaoId: number; readonly chave: string }
  | { readonly tela: "acrescentar"; readonly congregacaoId: number; readonly acrescentadoId: number | null }
  /** só por dentro: o ponto de culto novo ou o que se muda (r35Ponto) */
  | { readonly tela: "ponto"; readonly congregacaoId: number; readonly pontoId: number | null }
  | { readonly tela: "mapa" }
  | { readonly tela: "diretoria" }
  /** os acessos dos cargos (r36-varios): sem lugar, o do nível de quem vê; a área abre a congregação, e a Geral escolhe a área */
  | { readonly tela: "acessos"; readonly lugar?: { readonly tipo: "congregacao" | "area"; readonly id: number } }
  | { readonly tela: "termos" }
  /** o termo em PDF, as duas folhas (r34-termo): só por dentro (a lista dos termos ou a do lote) */
  | { readonly tela: "termo"; readonly termoId: number; readonly de: "termos" | "assinar" }
  /** os termos guardados de todos os anos (r35-guardados): só por dentro (o "Termos guardados" dos termos de posse); congregacaoId: a área abre uma congregação */
  | { readonly tela: "guardados"; readonly congregacaoId: number | null }
  /** o aceite no balcão (r34-balcao, r35AsBalcao só com a senha): só por dentro; o termo já escolhido, ou null para escolher */
  | { readonly tela: "balcao"; readonly termoId: number | null }
  | { readonly tela: "assinar" }
  | { readonly tela: "agenda" }
  /** só por dentro (a Geral): os domingos do mês (r35AgGeral), as ceias gerais no sábado (r36AgGeral) e os pedidos de mudança (r34Pedidos) */
  | { readonly tela: "agendaDomingos" }
  | { readonly tela: "ceias" }
  | { readonly tela: "pedidosAgenda"; readonly pedidoId: number | null; readonly enderecoId?: number }   // enderecoId: o pedido de endereço (#222)
  /** os modelos do termo (r34-modelos); depois de salvar um modelo novo, `salvo` (r37-modelo: o aviso e "O que acontece agora") */
  | { readonly tela: "modelos"; readonly salvo?: ModeloSalvo }
  /** "+ Modelo novo" do termo (r37-modelo): só por dentro (a lista dos modelos), só a Geral */
  | { readonly tela: "modeloNovo" }
  | { readonly tela: "perfis" }
  /** dar acesso sem cargo, a exceção (r36-varios "dar"): só por dentro (o cabeçalho dos perfis), só a Geral */
  | { readonly tela: "semCargo" }
  /** "O 2º passa a 1º" (r36-subir): só por dentro (o "o que fazer" do painel ou a lista dos vagos); o mandato do 2º */
  | { readonly tela: "subir"; readonly mandatoId: number }
  /** "Tirar do cargo" (#271): só por dentro (a diretoria da ficha, "Quem tem este cargo" e o aviso do painel); `de`: o item do menu que fica marcado */
  | { readonly tela: "tirar"; readonly mandatoId: number; readonly de: "ficha" | "perfis" | "painel" | "departamentos" }
  /** quem lidera cada departamento e secretaria (r41-deptos): a Geral vê um departamento (e, com `areaId`, uma área dele), a área vê um por vez, e a congregação, todos */
  | { readonly tela: "departamentos"; readonly departamentoId: number | null; readonly areaId: number | null; readonly congregacaoId: number | null }
  /** a virada do ano da Geral (r33-posse "virada"): o "Diretoria e cargos" da Geral e o "Montar ›" do painel */
  | { readonly tela: "virada" }
  /** a diretoria de janeiro (r33-posse "janeiro"): em janeiro, o "Diretoria e cargos" do local (a congregação) e do pastor de área (a área); id null = a do
   *  lugar da pessoa */
  | { readonly tela: "diretoria-do-ano"; readonly tipo: "congregacao" | "area"; readonly id: number | null }
  /** os cargos vagos da área e da Geral (r36-area, r36-geral): só por dentro (o número "cargos vagos" do painel) */
  | { readonly tela: "vagos" }
  | { readonly tela: "bairros" }
  | { readonly tela: "areas" }
  /** só por dentro (a Geral, de "Áreas e números"): a congregação nova (r35Nova), a área nova (r36AreaNova) e trocar o pastor de uma área (r36Trocar) */
  | { readonly tela: "nova" }
  | { readonly tela: "areaNova" }
  | { readonly tela: "trocarPastor"; readonly areaId: number }
  /** só por dentro (a Geral, da ficha da congregação): mudar de área (r35Mudar) e fechar ou juntar (r35Juntar, com a numeração nova, r35Numeros) */
  | { readonly tela: "mudar"; readonly congregacaoId: number }
  | { readonly tela: "juntar"; readonly congregacaoId: number }
  /** só por dentro (a ficha da congregação que recebeu os membros de outra que fechou): os que chegaram (r35MuLocal) */
  | { readonly tela: "chegaram"; readonly congregacaoId: number };

export type AbaFicha = "resumo" | "diretoria" | "cultos" | "endereco" | "historico";
const ABAS: readonly AbaFicha[] = ["resumo", "diretoria", "cultos", "endereco", "historico"];

export type ChaveMenu = "painel" | "ficha" | "cultos" | "mapa" | "diretoria" | "acessos" | "termos" | "assinar" | "agenda" | "modelos" | "perfis" | "bairros" | "areas" | "departamentos";
const TELAS_SIMPLES = ["painel", "mapa", "diretoria", "acessos", "termos", "assinar", "agenda", "modelos", "perfis", "bairros", "areas"] as const;

const inteiro = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);
/** a rota que chega de FORA (a casca): só telas conhecidas, com ids inteiros; o resto é ignorado */
export function lerRota(x: unknown): Rota | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if ((TELAS_SIMPLES as readonly unknown[]).includes(o.tela)) return { tela: o.tela as (typeof TELAS_SIMPLES)[number] };
  if (o.tela === "ficha") return { tela: "ficha", congregacaoId: inteiro(o.congregacaoId), aba: ABAS.includes(o.aba as AbaFicha) ? (o.aba as AbaFicha) : "resumo" };
  if (o.tela === "area") return { tela: "area", areaId: inteiro(o.areaId) };
  if (o.tela === "cultos") return { tela: "cultos", congregacaoId: inteiro(o.congregacaoId) };
  if (o.tela === "departamentos") return { tela: "departamentos", departamentoId: inteiro(o.departamentoId), areaId: inteiro(o.areaId), congregacaoId: inteiro(o.congregacaoId) };
  return null;
}

/** a qual item do menu cada tela pertence (o item marcado) */
export function itemDoMenu(r: Rota): ChaveMenu {
  if (r.tela === "domingosLocal" || r.tela === "pedirMudanca" || r.tela === "acrescentar" || r.tela === "ponto") return "cultos";
  if (r.tela === "agendaDomingos" || r.tela === "ceias" || r.tela === "pedidosAgenda") return "agenda";
  if (r.tela === "nova" || r.tela === "areaNova" || r.tela === "trocarPastor" || r.tela === "mudar" || r.tela === "juntar") return "areas";
  if (r.tela === "chegaram") return "ficha";
  if (r.tela === "tirar") return r.de;
  if (r.tela === "preencher" && r.de) return r.de;
  return r.tela === "area" ? "ficha" : r.tela === "preencher" || r.tela === "subir" || r.tela === "virada" || r.tela === "diretoria-do-ano" ? "diretoria" : r.tela === "termo" ? r.de
    : r.tela === "balcao" || r.tela === "guardados" ? "termos" : r.tela === "semCargo" ? "perfis" : r.tela === "vagos" ? "painel"
    : r.tela === "modeloNovo" ? "modelos" : r.tela;
}

/** `fora` = a Geral está numa aba antiga da casca (Órgãos, Catálogos): só o menu está montado, e nenhum item fica marcado (#196) */
export const nav = $state<{ rota: Rota; pilha: Rota[]; fora: boolean }>({ rota: { tela: "painel" }, pilha: [], fora: false });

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
  nav.fora = false;
  inicio.dados = null;
  inicio.erro = "";
  inicio.carregando = false;
}
