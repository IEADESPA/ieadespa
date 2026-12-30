// O Painel de Finanças (issue #323, pedido dele de 30/12/2026): a primeira tela do módulo. Aqui, os números e "o que falta fazer" de cada nível, a
// partir do que as rotas das outras telas já respondem: nenhuma conta de dinheiro é refeita aqui, só se conta quantos estão em cada situação.
// O recibo é sempre dito pelo número dele (não há outro número para a tesouraria).
import type { AberturasGeral, AreaLancamentos, AreaRepasses, CongregacaoDaArea, PainelFechamento, PainelRepasses, TomDoRelatorio } from "./tipos";
import type { Despesa, Fila } from "./despesas";
import type { Rota } from "./estado.svelte";
import { numero } from "../comum/formato";
import { plural } from "./blocos";
import { emReais, folhaTxt, nomeDoMes } from "./lancamentos";
import { numerosDoConselho } from "./fechamento";
import { saldoTexto } from "./saldos";

/** uma leitura do Painel: cada uma chega (ou falha) sozinha, sem derrubar as outras. dados null e erro "" = ainda lendo */
export interface Peca<T> { readonly dados: T | null; readonly erro: string }
export type TomDoPainel = "" | "verm" | "ouro" | "verde";
/** valor null = ainda lendo; "—" = esta leitura falhou */
export interface NumeroDoPainel { readonly valor: string | null; readonly rotulo: string; readonly tom: TomDoPainel; readonly rota?: Rota }
export interface Tarefa { readonly chave: string; readonly tom: Exclude<TomDoPainel, "">; readonly icone: string; readonly titulo: string; readonly sub: string; readonly rota: Rota }

/** com até este tanto de recibos em branco, o Painel avisa que o bloco está acabando */
const RECIBOS_ACABANDO = 10;

const num = <T>(p: Peca<T>, rotulo: string, valor: (d: T) => string, tom: (d: T) => TomDoPainel = () => "", rota?: Rota): NumeroDoPainel =>
  // o zero é número: só o null é "ainda lendo"
  ({ valor: p.dados !== null ? valor(p.dados) : p.erro ? "—" : null, rotulo, tom: p.dados !== null ? tom(p.dados) : "", ...(rota ? { rota } : {}) });
const seHouver = (n: number, tom: TomDoPainel): TomDoPainel => (n > 0 ? tom : "");

/** "Betel", "Betel e Sede", "Betel, Sede e mais 3" (sem repetir) */
export function listaCurta(nomes: readonly string[]): string {
  const l = [...new Set(nomes)];
  return l.length <= 2 ? l.join(" e ") : `${l.slice(0, 2).join(", ")} e mais ${l.length - 2}`;
}

/** "A, B e C" */
export const enumerar = (l: readonly string[]): string => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);

// ---- a congregação ----
const anteriorAberto = (r: Pick<PainelRepasses, "mes" | "fechado" | "esperando">, hoje: string): boolean =>
  !!r.mes && r.mes.slice(0, 7) < hoje.slice(0, 7) && !r.fechado && !r.esperando;

export function numerosDaCongregacao(x: { readonly rep: Peca<PainelRepasses>; readonly livres: Peca<number> }): NumeroDoPainel[] {
  const e = x.rep.dados?.esperando;
  // o dinheiro com ela abaixo de zero é o que falta acertar, como no Caixa da congregação (comElaTexto)
  const falta = (x.rep.dados?.comEla ?? 0) < 0;
  return [
    num(x.rep, "no caixa da congregação", (r) => saldoTexto(r.naGeral ?? 0), (r) => seHouver(-(r.naGeral ?? 0), "verm"), { tela: "saldo-geral" }),
    num(x.rep, e ? "esperando a Geral conferir" : "a mandar no próximo repasse", (r) => emReais(r.esperando ? r.esperando.lancado : r.proximo?.lancado), undefined, { tela: "repasses" }),
    num(x.rep, falta ? "falta acertar, do dinheiro com a congregação" : "em dinheiro com a congregação", (r) => emReais(Math.abs(r.comEla ?? 0)), () => (falta ? "verm" : ""), { tela: "repasses" }),
    num(x.livres, x.livres.dados === 1 ? "recibo em branco" : "recibos em branco", numero, (n) => (n <= RECIBOS_ACABANDO ? "ouro" : ""), { tela: "blocos", aba: "blocos" })
  ];
}

/** cada parte que ainda não chegou (ou falhou) vem null: as outras continuam valendo */
export function tarefasDaCongregacao(x: { readonly lanc: CongregacaoDaArea | null; readonly rep: PainelRepasses | null; readonly livres: number | null; readonly hoje: string }): Tarefa[] {
  const l: Tarefa[] = [];
  const { lanc, rep } = x;
  if (lanc && !lanc.agora) {
    l.push({ chave: "sem-bloco", tom: "verm", icone: "livro", titulo: "Sem bloco de recibo para lançar", sub: "peça um bloco à Tesouraria Geral", rota: { tela: "blocos", aba: "blocos" } });
  }
  const lancado = rep?.proximo?.lancado ?? 0;
  if (rep?.mes && anteriorAberto(rep, x.hoje)) {
    l.push({ chave: "mes-anterior", tom: "verm", icone: "calendario", titulo: `Falta fechar ${nomeDoMes(rep.mes)}: mandar o último repasse`,
      sub: lancado > 0 ? `${emReais(lancado)} ainda não foram mandados` : "é ele que fecha o relatório do mês", rota: { tela: "repasses" } });
  }
  for (const p of lanc?.precisa ?? []) l.push({ chave: `lanc:${p}`, tom: "ouro", icone: "planilha", titulo: p, sub: "nos lançamentos do mês", rota: { tela: "lancamentos" } });
  if (rep && !rep.esperando && lancado > 0 && !anteriorAberto(rep, x.hoje)) {
    l.push({ chave: "repasse", tom: "ouro", icone: "dinheiro", titulo: `Repasse a mandar: ${emReais(lancado)}`, sub: `o que foi lançado de ${rep.proximo?.periodo ?? ""}`, rota: { tela: "repasses" } });
  }
  if (lanc?.agora && x.livres !== null && x.livres > 0 && x.livres <= RECIBOS_ACABANDO) {
    l.push({ chave: "acabando", tom: "ouro", icone: "livro", titulo: `Só ${plural(x.livres, "recibo", "recibos")} em branco`, sub: "peça outro bloco à Tesouraria Geral", rota: { tela: "blocos", aba: "blocos" } });
  }
  if (lanc?.agora && lanc.folhasNoMes === 0) {
    l.push({ chave: "comecar", tom: "verde", icone: "planilha", titulo: `Nenhum lançamento em ${nomeDoMes(x.hoje)} ainda`, sub: `comece pelo recibo ${folhaTxt(lanc.agora.folha)}`, rota: { tela: "lancamentos" } });
  }
  return l;
}

// ---- a área ----
const semBloco = (a: AreaLancamentos): readonly CongregacaoDaArea[] => a.congregacoes.filter((c) => !c.agora);
const aConferir = (r: AreaRepasses): AreaRepasses["congregacoes"] => r.congregacoes.filter((c) => c.aConferir);
const lancadoNoMes = (p: Peca<AreaLancamentos>, rota?: Rota): NumeroDoPainel => num(p, p.dados ? `lançado em ${nomeDoMes(p.dados.mes)}` : "lançado no mês", (a) => emReais(a.resumo.total), undefined, rota);
const jaLancaram = (p: Peca<AreaLancamentos>, rotulo: string, rota?: Rota): NumeroDoPainel => num(p, rotulo, (a) => `${numero(a.resumo.lancaram)} de ${numero(a.resumo.congregacoes)}`, undefined, rota);

export function numerosDaArea(x: { readonly lanc: Peca<AreaLancamentos>; readonly rep: Peca<AreaRepasses> }): NumeroDoPainel[] {
  const n = x.rep.dados ? aConferir(x.rep.dados).length : 0;
  return [
    lancadoNoMes(x.lanc, { tela: "lancamentos" }), jaLancaram(x.lanc, "já lançaram no mês", { tela: "lancamentos" }),
    num(x.lanc, "sem bloco de recibo", (a) => numero(semBloco(a).length), (a) => seHouver(semBloco(a).length, "verm"), { tela: "blocos", aba: "blocos" }),
    num(x.rep, n === 1 ? "repasse esperando a Geral" : "repasses esperando a Geral", (r) => numero(aConferir(r).length), undefined, { tela: "repasses-area" })
  ];
}

export interface LinhaDoPainel { readonly id: number; readonly nome: string; readonly pendente: string; readonly emDia: boolean; readonly repasse: { readonly texto: string; readonly tom: TomDoRelatorio } | null; readonly rota: Rota }
/** cada congregação e o que está pendente nela; as que têm pendência primeiro */
export function linhasDaArea(lanc: AreaLancamentos, rep: AreaRepasses | null): LinhaDoPainel[] {
  const doRepasse = new Map((rep?.congregacoes ?? []).map((c) => [c.id, c.situacao] as const));
  const passou = !!rep && rep.mes.slice(0, 7) < rep.hoje.slice(0, 7);
  const linhas = lanc.congregacoes.map((c): LinhaDoPainel => {
    const repasse = doRepasse.get(c.id) ?? null;
    const nosLancamentos = [...(c.agora ? [] : ["sem bloco de recibo"]), ...c.precisa];
    const falta = [...nosLancamentos, ...(repasse && (repasse.tom === "verm" || (repasse.tom === "azul" && passou)) ? [`o último repasse de ${nomeDoMes(rep?.mes ?? "")}`] : [])];
    return { id: c.id, nome: c.nome, pendente: falta.join(" · ") || "nada pendente", emDia: falta.length === 0, repasse,
      rota: { tela: falta.length && !nosLancamentos.length ? "repasses" : "lancamentos", congregacao: c.id } };
  });
  return [...linhas.filter((l) => !l.emDia), ...linhas.filter((l) => l.emDia)];
}

// ---- a Tesouraria Geral ----
export function numerosDaGeral(x: { readonly lanc: Peca<AreaLancamentos>; readonly rep: Peca<AreaRepasses>; readonly desp: Peca<Fila> }): NumeroDoPainel[] {
  const n = x.rep.dados ? aConferir(x.rep.dados).length : 0;
  return [
    // sem a rota: nenhuma tela da Geral mostra estes dois números (a Visão geral conta os repasses aceitos)
    lancadoNoMes(x.lanc), jaLancaram(x.lanc, "congregações que já lançaram"),
    num(x.rep, n === 1 ? "repasse para conferir" : "repasses para conferir", (r) => numero(aConferir(r).length), (r) => seHouver(aConferir(r).length, "ouro"), { tela: "repasses" }),
    num(x.desp, x.desp.dados?.aceitar.length === 1 ? "despesa para aceitar" : "despesas para aceitar", (d) => numero(d.aceitar.length), (d) => seHouver(d.aceitar.length, "ouro"), { tela: "saidas" })
  ];
}

export function tarefasDaGeral(x: { readonly lanc: AreaLancamentos | null; readonly rep: AreaRepasses | null; readonly desp: Fila | null; readonly aber: AberturasGeral | null }): Tarefa[] {
  const l: Tarefa[] = [];
  const sem = x.lanc ? semBloco(x.lanc) : [];
  if (sem.length) {
    l.push({ chave: "sem-bloco", tom: "verm", icone: "livro", titulo: `${plural(sem.length, "congregação", "congregações")} sem bloco de recibo`, sub: listaCurta(sem.map((c) => c.nome)), rota: { tela: "blocos", aba: "livro" } });
  }
  for (const c of x.rep ? aConferir(x.rep) : []) {
    l.push({ chave: `repasse:${c.id}`, tom: "ouro", icone: "dinheiro", titulo: `Repasse de ${c.nome} para conferir`, sub: "a congregação mandou e espera o recibo", rota: { tela: "repasses", congregacao: c.id } });
  }
  const despesas = (chave: string, lista: readonly Despesa[], fim: string): void => {
    if (lista.length) l.push({ chave, tom: "ouro", icone: "maleta", titulo: `${plural(lista.length, "despesa", "despesas")} ${fim}`, sub: listaCurta(lista.map((d) => d.congregacao)), rota: { tela: "saidas" } });
  };
  if (x.desp) {
    despesas("aceitar", x.desp.aceitar, "para aceitar");
    if (x.desp.ehPresidente) despesas("presidente", x.desp.presidente, "para o Presidente autorizar");
    despesas("pagar", x.desp.pagar, "para pagar");
  }
  if (x.aber) {
    // as opções são os centros sem saldo, também os estornados; os departamentos entram aos poucos e não se cobram aqui (#313)
    const gerais = listaCurta(x.aber.opcoes.filter((o) => o.tipo === "GERAL").map((o) => o.nome));
    const faltam = x.aber.opcoes.filter((o) => o.tipo === "CONGREGACAO").length;
    if (faltam || gerais) {
      l.push({ chave: "abertura", tom: "ouro", icone: "balanca", titulo: faltam ? `${plural(faltam, "congregação", "congregações")} sem o saldo de abertura` : `Falta o saldo de abertura de ${gerais}`,
        sub: faltam && gerais ? `falta também o de ${gerais}` : "sem prazo: entra quando houver o valor e o comprovante", rota: { tela: "saldos-abertura" } });
    }
  }
  return l;
}

// ---- o Conselho Fiscal ----
export function numerosDoFechamento(p: Peca<PainelFechamento>): NumeroDoPainel[] {
  if (p.dados) return numerosDoConselho(p.dados).map((n) => ({ valor: n.valor, rotulo: n.valor === "1" && n.rotulo === "Travadas" ? "travada" : n.rotulo.toLowerCase(), tom: n.tom === "ouro" && n.valor !== "0" ? "ouro" : "", rota: { tela: "fechamento" } }));
  return ["notas do mês", "travadas", "esperando você", "pedidos de correção"].map((r) => num(p, r, () => ""));
}

export function tarefasDoConselho(p: Pick<PainelFechamento, "mes" | "notas" | "correcoesPedidas" | "final" | "ultimoFechado">): Tarefa[] {
  const l: Tarefa[] = [];
  const mes = nomeDoMes(p.mes), rota: Rota = { tela: "fechamento" };
  const notas = p.notas.filter((n) => n.possoConferir).length, correcoes = p.correcoesPedidas.filter((c) => c.possoVotar).length;
  if (p.final?.possoVotar && !p.final.votos.some((v) => v.eu && v.voto)) l.push({ chave: "voto", tom: "verm", icone: "calendario", titulo: `O fechamento de ${mes} espera o seu voto`, sub: "o mês fecha com a maioria", rota });
  if (notas) l.push({ chave: "notas", tom: "ouro", icone: "check", titulo: `${plural(notas, "nota", "notas")} de ${mes} para conferir`, sub: "a nota trava com 2 dos 3 conselheiros", rota });
  if (correcoes) l.push({ chave: "correcoes", tom: "ouro", icone: "doc", titulo: `${plural(correcoes, "pedido", "pedidos")} de correção para votar`, sub: "a Tesouraria Geral pediu", rota });
  if (p.ultimoFechado?.reabertura?.situacao === "PEDIDA") {
    l.push({ chave: "reabrir", tom: "ouro", icone: "cadeado", titulo: `Pedido para reabrir ${nomeDoMes(p.ultimoFechado.mes)}`, sub: "depende da maioria do Conselho e do Ministério", rota: { tela: "fechamento", vista: "reabrir" } });
  }
  return l;
}
