// O estado do módulo Financeiro que as telas dividem: em que tela a pessoa está, o menu aprovado (rodada 13, "por tipo de trabalho", com os
// acréscimos da rodada 17: o resumo no alto de cada grupo, os blocos de recibo e os tipos de entrada e saída) e quem está vendo.
// Os itens do menu que ainda não foram construídos abrem o aviso "em construção" (nunca a tela antiga no lugar). Os itens que as rodadas 18 a
// 26 acrescentaram (despesas congregacionais, caixa único, para o contador, saldo das congregações) entram no incremento da tela de cada um.
import { ponte } from "../comum/ponte";
import { nivelDaPessoa } from "./nivel";
import { soVeAsPermissoes } from "./soVer";
import type { EscopoTela } from "./tipos";

/** a Geral, a área, a congregação e o Conselho Fiscal (quem tem só a permissão do Conselho Fiscal: confere as notas, vota no fechamento e lê os relatórios) */
export type Nivel = "geral" | "area" | "local" | "conselho";
export type AbaBlocos = "blocos" | "folhas" | "livro";
/** as telas do lote da gráfica (#155): cadastrar (r27-lote-grafica), a chegada e os blocos que vieram (r28-lote-chegada); só a Tesouraria Geral */
export type TelaLote = { readonly parte: "cadastrar" } | { readonly parte: "chegada" | "blocos"; readonly id: number; /** a mensagem da chegada recém-confirmada */ readonly feito?: string };

/** os itens do menu (a chave é a tela; o rótulo e o ícone são os do desenho aprovado) */
export type ChaveMenu =
  | "painel"
  | "resumo-tesouraria" | "lancamentos" | "dizimistas" | "blocos" | "saidas" | "fechamento" | "conciliacao" | "fechamentos-area"
  | "resumo-contas" | "contas-receber" | "investimentos" | "seguros" | "obrigacoes" | "saldo-congregacoes" | "saldo-geral" | "departamentos"
  | "resumo-planejamento" | "orcamento" | "campanhas" | "obras" | "pdq"
  | "resumo-patrimonio" | "patrimonio" | "imoveis" | "frota" | "cessoes" | "receitas-acessorias"
  | "resumo-repasses" | "prebenda" | "caixa" | "repasses" | "comprovantes-departamentos" | "repasses-area" | "rateio"
  | "resumo-relatorios" | "visao-geral" | "situacao-tesouro" | "demonstracoes" | "relatorio-mes" | "totais-area" | "consolidado" | "consolidado-area" | "contador"
  | "resumo-regras" | "plano-contas" | "tipos" | "parametros" | "parametros-monetarios" | "imunidade";

export interface ItemMenu { readonly chave: ChaveMenu; readonly rotulo: string; readonly icone: string; readonly niveis: readonly Nivel[] }
export interface GrupoMenu { readonly nome: string; readonly icone: string; readonly itens: readonly ItemMenu[] }

const T: readonly Nivel[] = ["geral", "area", "local"];   // todos os níveis do Financeiro
const TC: readonly Nivel[] = ["geral", "area", "local", "conselho"];   // e o Conselho Fiscal (o r27: a tesouraria e os relatórios, para conferir)
const GA: readonly Nivel[] = ["geral", "area"];
const G: readonly Nivel[] = ["geral"];
const L: readonly Nivel[] = ["local"];
const it = (chave: ChaveMenu, rotulo: string, icone: string, niveis: readonly Nivel[] = T): ItemMenu => ({ chave, rotulo, icone, niveis });

/** o menu aprovado (rodada 17, r17-blocos op. 1): o que cada nível enxerga está em `niveis` (a Geral vê tudo) */
export const MENU: readonly GrupoMenu[] = [
  // #323 (o pedido dele de 30/12/2026): a primeira tela do módulo, como o Painel de Membros e o da Estrutura
  { nome: "Painel", icone: "grafico", itens: [it("painel", "Painel de Finanças", "grafico", TC)] },
  { nome: "Tesouraria do dia a dia", icone: "planilha", itens: [
    it("resumo-tesouraria", "Resumo da tesouraria", "grafico", TC), it("lancamentos", "Lançamentos", "planilha"), it("dizimistas", "Dizimistas", "pessoas"),
    // a rodada 38 (#137): as despesas da congregação moram em "Saídas" (a congregação cadastra; a Geral aceita e paga; o Presidente autoriza)
    it("blocos", "Blocos de recibo", "livro"), it("saidas", "Saídas", "dinheiro"), it("fechamento", "Fechamento do mês", "calendario", TC),
    it("conciliacao", "Conciliação bancária", "check"), it("fechamentos-area", "Fechamentos da área", "pasta", GA)
  ] },
  { nome: "Contas e bancos", icone: "banco", itens: [
    it("resumo-contas", "Resumo de contas", "grafico"), it("contas-receber", "Contas a receber", "calendario"), it("investimentos", "Investimentos", "grafico", G),
    it("seguros", "Seguros", "pasta", G), it("obrigacoes", "Obrigações", "pasta"),
    // a parte 7 (r26-saldo-congregacoes): a Geral e a área veem cada congregação; a congregação, o que ela tem na Geral
    // a rodada 38 (#137): o "Saldo na Geral" passa a se chamar "Caixa da congregação" (o saldo dos comprovantes na Geral, de onde saem as despesas comuns)
    it("saldo-congregacoes", "Saldo das congregações", "pasta", GA), it("saldo-geral", "Caixa da congregação", "banco", L),
    // a issue #86 (aprovado por ele em 03/12/2026): os centros de custo dos departamentos e das secretarias; a Geral lança, o Conselho Fiscal vê
    // o nome abreviado no menu (e no título do celular) é o que ele aprovou em 03/12/2026 (I3 do portão); dentro da tela, o nome inteiro
    it("departamentos", "Deptos. e secretarias", "pessoas", ["geral", "conselho"])
  ] },
  { nome: "Planejamento", icone: "alvo", itens: [
    it("resumo-planejamento", "Resumo do planejamento", "grafico"), it("orcamento", "Orçamento", "pasta"), it("campanhas", "Campanhas", "pasta"),
    it("obras", "Obras", "pasta"), it("pdq", "Plano (PDQ)", "pasta", G)
  ] },
  { nome: "Patrimônio", icone: "casas", itens: [
    it("resumo-patrimonio", "Resumo do patrimônio", "grafico"), it("patrimonio", "Patrimônio", "pasta"), it("imoveis", "Imóveis", "pasta", G),
    it("frota", "Frota", "pasta", G), it("cessoes", "Cessões", "igreja"), it("receitas-acessorias", "Receitas acessórias", "pasta")
  ] },
  { nome: "Pessoas e repasses", icone: "seta", itens: [
    it("resumo-repasses", "Resumo dos repasses", "grafico"), it("prebenda", "Prebenda", "pessoa", G), it("caixa", "Caixa único", "bandeja", G),
    it("repasses", "Repasses", "seta"),
    // a #194 (r39-dinheiro): a Tesouraria Geral confere o que os departamentos mandaram para a conta da igreja
    it("comprovantes-departamentos", "Comprovantes dos departamentos", "recibo", G),
    it("repasses-area", "Repasses da área", "pasta", GA), it("rateio", "Rateio geral", "balanca")
  ] },
  { nome: "Relatórios", icone: "grafico", itens: [
    it("resumo-relatorios", "Resumo dos relatórios", "grafico", TC), it("visao-geral", "Visão geral", "grafico", TC), it("situacao-tesouro", "Situação do tesouro", "grafico", TC),
    it("demonstracoes", "Demonstrações", "doc", TC), it("relatorio-mes", "Relatório do mês", "doc", TC),
    // #330 (30/12/2026): o pastor de área vê só quanto entrou e quanto saiu; quem abre é a permissão própria (acessoTotais), não o nível
    it("totais-area", "Totais da área", "grafico", []), it("consolidado", "Consolidado", "grafico", GA),
    it("consolidado-area", "Consolidado da área", "pasta", GA),
    // a parte 13 (r21-contador, issue #129): só a Tesouraria Geral (a observação dele na r38, 18/12/2026, #137)
    it("contador", "Para o contador", "maleta", G)
  ] },
  { nome: "Regras e cadastros", icone: "engrenagem", itens: [
    it("resumo-regras", "Resumo das regras", "grafico"), it("plano-contas", "Plano de contas", "pasta"), it("tipos", "Tipos de entrada e saída", "planilha"),
    it("parametros", "Parâmetros", "engrenagem"), it("parametros-monetarios", "Parâmetros monetários", "pasta", G), it("imunidade", "Imunidade", "pasta")
  ] }
];

const ITENS = new Map<string, ItemMenu>(MENU.flatMap((g) => g.itens.map((i) => [i.chave, i] as const)));
export const itemDe = (chave: ChaveMenu): ItemMenu | undefined => ITENS.get(chave);

/** o menu de um nível (só os grupos com algum item). comConselho: quem também é do Conselho Fiscal (o tesoureiro de uma congregação que é
 *  conselheiro) vê o que o Conselho vê (os departamentos e as secretarias). despesas (#137): fora da Geral, "Saídas" (as despesas) só aparece a quem tem a permissão
 *  própria das despesas; quem só tem ela (o dirigente) vê só "Saídas": ela não abre o lançar de dízimos (a resposta de 18/12/2026). totais (#330): "Totais da área"
 *  só aparece a quem tem a permissão dela, e quem não tem o resto do Financeiro (o pastor de área) vê só ela */
export function menuDoNivel(n: Nivel, comConselho = false, despesas: AcessoDespesas = "nenhum", totais: AcessoTotais = "nenhum"): readonly GrupoMenu[] {
  const vale = (i: ItemMenu): boolean => {
    if (i.chave === "totais-area") return totais !== "nenhum";
    if (despesas === "so" || totais === "so") return despesas === "so" && i.chave === "saidas";
    if (i.chave === "saidas" && n !== "geral") return despesas === "tambem";
    return i.niveis.includes(n) || (comConselho && i.niveis.includes("conselho"));
  };
  return MENU.map((g) => ({ ...g, itens: g.itens.filter(vale) })).filter((g) => g.itens.length > 0);
}

/** as telas do módulo: as construídas e o aviso "em construção" de um item do menu */
export type Rota =
  | { readonly tela: "painel" }
  | { readonly tela: "blocos"; readonly aba: AbaBlocos; /** no livro: abre o "Registrar saída" já com esta folha (o bloco que voltou em parte) */ readonly saida?: number;
      /** o lote da gráfica, por cima das abas (#155) */ readonly lote?: TelaLote }
  | { readonly tela: "lancamentos"; /** o Painel abre direto nesta congregação (a Geral e a área) */ readonly congregacao?: number }
  | { readonly tela: "caixa" }
  | { readonly tela: "repasses"; readonly congregacao?: number }
  | { readonly tela: "comprovantes-departamentos" }
  | { readonly tela: "repasses-area" }
  | { readonly tela: "saldo-congregacoes" }
  | { readonly tela: "saldo-geral" }
  | { readonly tela: "departamentos"; /** o livro de um centro (sem: o painel do mês) */ readonly centro?: number }
  | { readonly tela: "rateio"; /** a página 2 de um rateio (só a Geral); sem: a página 1 (ou a congregação e a área) */ readonly id?: number }
  | { readonly tela: "situacao-tesouro"; /** o livro de um dos 3 centros da Geral (sem: o painel; a congregação e a área, os 60% delas) */ readonly centro?: number }
  | { readonly tela: "relatorio-mes" }
  | { readonly tela: "totais-area" }
  | { readonly tela: "visao-geral" }
  | { readonly tela: "contador" }
  | { readonly tela: "saidas" }
  /** a rodada 38 (#137): a lista dos tipos de despesa (a Tesouraria Geral mantém) e o valor que leva a despesa ao Presidente (só ele muda); só a Geral */
  | { readonly tela: "tipos" }
  | { readonly tela: "parametros" }
  | { readonly tela: "fechamento"; /** "reabrir": abre direto em reabrir o último mês fechado (o Relatório do mês do Conselho Fiscal leva para lá) */ readonly vista?: "reabrir" }
  | { readonly tela: "obra"; readonly item: ChaveMenu };

/** as telas construídas, pelo item do menu (o resto abre o aviso "em construção"). Ponto de encaixe: os itens novos (os centros de custo de
 *  dezembro, por exemplo) entram aqui, em lerRota e em irItem. */
const CONSTRUIDAS: ReadonlySet<ChaveMenu> = new Set<ChaveMenu>(["painel", "blocos", "lancamentos", "caixa", "repasses", "comprovantes-departamentos", "repasses-area", "saldo-congregacoes", "saldo-geral",
  "departamentos", "rateio", "situacao-tesouro", "relatorio-mes", "totais-area", "visao-geral", "fechamento", "contador", "saidas", "tipos", "parametros"]);

/** a rota que chega de FORA (a casca): só telas conhecidas; o resto é ignorado (fica a tela de agora) */
export function lerRota(x: unknown): Rota | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (o.tela === "painel") return { tela: "painel" };
  if (o.tela === "blocos") return { tela: "blocos", aba: o.aba === "folhas" || o.aba === "livro" ? o.aba : "blocos" };
  if (o.tela === "lancamentos") return { tela: "lancamentos" };
  if (o.tela === "caixa") return { tela: "caixa" };
  if (o.tela === "repasses") return { tela: "repasses" };
  if (o.tela === "comprovantes-departamentos") return { tela: "comprovantes-departamentos" };
  if (o.tela === "repasses-area") return { tela: "repasses-area" };
  if (o.tela === "saldo-congregacoes") return { tela: "saldo-congregacoes" };
  if (o.tela === "saldo-geral") return { tela: "saldo-geral" };
  // a tela "Saldos de abertura" saiu (decisão dele de 30/12/2026): o endereço antigo leva ao Painel
  if (o.tela === "saldos-abertura") return INICIO;
  if (o.tela === "departamentos") return typeof o.centro === "number" && Number.isInteger(o.centro) && o.centro > 0 ? { tela: "departamentos", centro: o.centro } : { tela: "departamentos" };
  if (o.tela === "rateio") return typeof o.id === "number" && Number.isInteger(o.id) && o.id > 0 ? { tela: "rateio", id: o.id } : { tela: "rateio" };
  if (o.tela === "situacao-tesouro") return typeof o.centro === "number" && Number.isInteger(o.centro) && o.centro > 0 ? { tela: "situacao-tesouro", centro: o.centro } : { tela: "situacao-tesouro" };
  if (o.tela === "relatorio-mes") return { tela: "relatorio-mes" };
  if (o.tela === "totais-area") return { tela: "totais-area" };
  if (o.tela === "visao-geral") return { tela: "visao-geral" };
  if (o.tela === "contador") return { tela: "contador" };
  if (o.tela === "saidas") return { tela: "saidas" };
  if (o.tela === "tipos") return { tela: "tipos" };
  if (o.tela === "parametros") return { tela: "parametros" };
  if (o.tela === "fechamento") return o.vista === "reabrir" ? { tela: "fechamento", vista: "reabrir" } : { tela: "fechamento" };
  if (o.tela === "obra" && typeof o.item === "string" && ITENS.has(o.item) && !CONSTRUIDAS.has(o.item as ChaveMenu)) return { tela: "obra", item: o.item as ChaveMenu };
  return null;
}

/** o item do menu de cada tela (o item marcado e o caminho do topo) */
export const itemDoMenu = (r: Rota): ChaveMenu => (r.tela === "obra" ? r.item : r.tela);

/** a 1ª tela do módulo: o Painel, em todos os níveis (#323); quem só tem as despesas não tem o Painel e começa nelas; quem só tem os totais da área, neles (#330) */
const INICIO: Rota = { tela: "painel" };
export const inicioDoNivel = (despesas: AcessoDespesas = "nenhum", totais: AcessoTotais = "nenhum"): Rota =>
  (despesas === "so" ? { tela: "saidas" } : totais === "so" ? { tela: "totais-area" } : INICIO);
export const nav = $state<{ rota: Rota }>({ rota: INICIO });

/** abre uma tela (um item do menu começa o caminho de novo) */
export function ir(r: Rota): void {
  nav.rota = r;
  const conteudo = document.querySelector(".conteudo");
  if (conteudo) conteudo.scrollTop = 0;
}
export function irItem(chave: ChaveMenu): void {
  ir(chave === "painel" ? { tela: "painel" } : chave === "blocos" ? { tela: "blocos", aba: "blocos" } : chave === "lancamentos" ? { tela: "lancamentos" } : chave === "caixa" ? { tela: "caixa" }
    : chave === "repasses" ? { tela: "repasses" }
    : chave === "comprovantes-departamentos" ? { tela: "comprovantes-departamentos" }
    : chave === "repasses-area" ? { tela: "repasses-area" }
    : chave === "saldo-congregacoes" ? { tela: "saldo-congregacoes" } : chave === "saldo-geral" ? { tela: "saldo-geral" }
    : chave === "departamentos" ? { tela: "departamentos" } : chave === "rateio" ? { tela: "rateio" }
    : chave === "situacao-tesouro" ? { tela: "situacao-tesouro" } : chave === "relatorio-mes" ? { tela: "relatorio-mes" }
    : chave === "totais-area" ? { tela: "totais-area" }
    : chave === "visao-geral" ? { tela: "visao-geral" } : chave === "fechamento" ? { tela: "fechamento" } : chave === "contador" ? { tela: "contador" }
    : chave === "saidas" ? { tela: "saidas" } : chave === "tipos" ? { tela: "tipos" } : chave === "parametros" ? { tela: "parametros" }
    : { tela: "obra", item: chave });
}

/** o que a tela de agora pede à barra do alto: o título no celular ("Lançar") e o passo a mais do caminho, com o voltar (a área que abriu a
 *  planilha de uma congregação volta para a lista dela). A tela põe e tira. */
export const barra = $state<{ tituloCelular: string | null; passo: { readonly rotulo: string; readonly voltar: () => void } | null }>({ tituloCelular: null, passo: null });

/** o nível de quem está vendo: a Geral, a área (mais de uma congregação), a congregação ou o Conselho Fiscal (só a permissão dele, sem a do
 *  Financeiro). O servidor confere tudo de novo. A regra está em nivel.ts. */
export const nivelDaSessao = (): Nivel => nivelDaPessoa(ponte().sessao());

/** o nível nas telas da tesouraria (o seletor de congregação conhece a Geral, a área e a congregação): o Conselho Fiscal, que não chega a elas
 *  pelo menu, fica como a congregação (o mais fechado) */
export type NivelTesouraria = Exclude<Nivel, "conselho">;
export function nivelDaTesouraria(): NivelTesouraria {
  const n = nivelDaSessao();
  return n === "conselho" ? "local" : n;
}

/** a permissão própria das despesas (#137, migração 507), fora da Geral: "so" (só ela: o dirigente, a secretaria; não abre o resto do Financeiro),
 *  "tambem" (com o Financeiro: a tesoureira) ou "nenhum". A Geral entra nas despesas pelo Financeiro. */
export type AcessoDespesas = "so" | "tambem" | "nenhum";
const DO_FINANCEIRO = ["financeiro", "financeiro_ver", "conselho_fiscal"];
export function acessoDespesas(): AcessoDespesas {
  const s = ponte().sessao();
  if (nivelDaSessao() === "geral" || !s.permissoes.some((p) => p === "despesas" || p === "despesas_ver")) return "nenhum";
  return s.permissoes.some((p) => DO_FINANCEIRO.includes(p)) ? "tambem" : "so";
}

/** os totais da área (#330, migração 517): "so" (o pastor de área, sem o resto do Financeiro), "tambem" (ele também é, por exemplo, o tesoureiro de uma
 *  congregação) ou "nenhum" */
export type AcessoTotais = "so" | "tambem" | "nenhum";
export function acessoTotais(): AcessoTotais {
  const p = ponte().sessao().permissoes;
  return !p.includes("financeiro_totais") ? "nenhum" : p.some((x) => DO_FINANCEIRO.includes(x)) ? "tambem" : "so";
}

/** quem é do Conselho Fiscal, seja qual for o nível */
export const temConselhoFiscal = (): boolean => ponte().sessao().permissoes.includes("conselho_fiscal");

/** quem só VÊ o Financeiro (issue #142: o Secretário Geral, ou quem tiver só o "financeiro_ver"): as telas escondem lançar, fechar e pagar.
 *  A sessão não muda com o módulo aberto (a saída dela fecha o módulo): cada tela lê uma vez. */
export const soVeOFinanceiro = (): boolean => soVeAsPermissoes(ponte().sessao().permissoes);

/** o alcance de quem está vendo, como o servidor disse (a 1ª lista dos blocos o traz) */
export const escopo = $state<{ tela: EscopoTela | null }>({ tela: null });

/** o cabeçalho do módulo no menu (desenho: "Sede administrativa · Tesouraria Geral", "Área 2 · 12 congregações", "Congregação Vila Nova") */
export function textoEscopoModulo(e: EscopoTela | null): string {
  if (e?.geral || (!e && nivelDaSessao() === "geral")) return "Sede administrativa · Tesouraria Geral";
  if (!e && nivelDaSessao() === "conselho") return "Conselho Fiscal · a Igreja toda";
  if (!e) return "";
  if (e.congregacao) return `Congregação ${e.congregacao}`;
  const n = `${e.congregacoes} ${e.congregacoes === 1 ? "congregação" : "congregações"}`;
  return e.area ? `${e.area} · ${n}` : n;
}

export function zerarModulo(): void {
  let d: AcessoDespesas = "nenhum", t: AcessoTotais = "nenhum";
  try { d = acessoDespesas(); t = acessoTotais(); } catch { /* sem a ponte (a saída da sessão): a 1ª tela de sempre */ }
  nav.rota = inicioDoNivel(d, t);
  escopo.tela = null;
  barra.tituloCelular = null;
  barra.passo = null;
}
