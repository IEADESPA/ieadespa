// Para o contador (parte 13, issue #129; rodada 21, "r21-contador", versão única: o ano numa linha e, ao mandar, o resumo; com as respostas dele de
// 08/12/2026, em docs/gestao/MUDANCAS.md). A Tesouraria Geral vê o ano numa linha (os 12 meses pelo fechamento do Conselho Fiscal), o pacote, os
// prazos da Receita, o escritório e o ano passado; ao mandar, o resumo (a prévia do resultado e o que vai no pacote). Ela baixa a planilha e manda
// ela mesma ao escritório: o sistema só anota "mandado em dd/mm por fulano" (sem e-mail). A área e a congregação veem o que falta no ano: os meses
// que acabaram sem o relatório fechado. O que o sistema ainda não guarda (as notas das despesas, a conta e os bens da congregação, os extratos, os
// comprovantes e o patrimônio) aparece como "ainda não no sistema" (a #137, em janeiro). Os pedidos ao servidor, os textos como o desenho escreve
// e a planilha (testados em api/shared/__tests__/finContadorTela.test.js); o servidor monta os números (api/shared/finContadorDb.js).
import { pedir, qs } from "../comum/api";
import type { AnoDoContador, ChaveDoPacote, ContadorDaGeral, ContadorDasCongregacoes, CongregacaoDoContador, EntregaDoContador, EntregasDoAno, EscritorioContabil,
  EstadoDoPacote, ItemEntregue, MesDoContador, PacoteDoContador, ResultadoDoPeriodo, ResumoDoContador } from "./tipos";
import { emReais, nomeDoMes, NomeDoMes } from "./lancamentos";

export type TomDoContador = "" | "verde" | "azul";

// ---- os pedidos ao servidor ----
/** a Geral: o ano numa linha; a área: as congregações dela (com congregacao, uma só); a congregação: o que falta dela */
export const lerContador = (o: { ano: number | null; congregacao: number | null }) =>
  pedir<(ContadorDaGeral | ContadorDasCongregacoes) & { sucesso: true }>(`/financeiro/contador${qs({ ano: o.ano ?? undefined, congregacao: o.congregacao ?? undefined })}`);
export const ehDaGeral = (d: ContadorDaGeral | ContadorDasCongregacoes): d is ContadorDaGeral => d.nivel === "geral";
export const lerResumo = (ano: number) => pedir<ResumoDoContador & { sucesso: true }>(`/financeiro/contador/resumo${qs({ ano })}`);
export const lerPacote = (ano: number) => pedir<PacoteDoContador & { sucesso: true }>(`/financeiro/contador/pacote${qs({ ano })}`);
/** anota "mandado em dd/mm por fulano" (a planilha a Geral já baixou) */
export const anotarMandado = (ano: number) => pedir<{ sucesso: true; entrega: EntregaDoContador }>("/financeiro/contador/mandar", { metodo: "POST", corpo: { ano } });
export const guardarEscritorio = (d: { escritorio: string; contador: string }) =>
  pedir<{ sucesso: true; escritorio: EscritorioContabil }>("/financeiro/contador/escritorio", { metodo: "POST", corpo: d });
export const anotarEntrega = (d: { ano: number; item: ItemEntregue; dia: string }) =>
  pedir<{ sucesso: true; ano: number; entregas: EntregasDoAno }>("/financeiro/contador/anotar", { metodo: "POST", corpo: d });

// ---- os dias e os meses ----
/** "2027-06-26" → "26/06/2027" */
const dma = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const doAno = (ano: number, m: number): string => `${ano}-${String(m).padStart(2, "0")}`;
/** o nome do último mês do pacote ("outubro") */
const mesDoPacote = (d: Pick<AnoDoContador, "ano" | "ateMes">): string => nomeDoMes(doAno(d.ano, d.ateMes));
const e = (nomes: readonly string[]): string => (nomes.length <= 1 ? nomes.join("") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`);
/** os meses do pacote: "janeiro de 2027" ou "janeiro a outubro de 2027" (curto: "jan a out de 2027") */
function periodo(meses: readonly string[], curto = false): string {
  if (!meses.length) return "";
  const n = (m: string): string => (curto ? nomeDoMes(m).slice(0, 3) : nomeDoMes(m));
  const ano = meses[0]!.slice(0, 4);
  return meses.length === 1 ? `${nomeDoMes(meses[0]!)} de ${ano}` : `${n(meses[0]!)} a ${n(meses[meses.length - 1]!)} de ${ano}`;
}
/** centavos → reais (o número da planilha) */
const emNumero = (c: number): number => Math.round(c) / 100;

// ---- a Tesouraria Geral: o ano numa linha ----
export const subDoAno = (d: Pick<AnoDoContador, "ano" | "fechados">, nome?: string | null): string =>
  `${nome ? `${nome} · ` : ""}o ano de ${d.ano} · ${d.fechados} de 12 meses fechados pelo Conselho Fiscal`;
export const tituloDoAno = (d: Pick<AnoDoContador, "ano">): string => `O ano de ${d.ano} e a entrega`;
const LEITURA_DO_MES: Record<MesDoContador["estado"], string> = { fechado: "fechado pelo Conselho Fiscal", agora: "o próximo a fechar", aberto: "ainda aberto",
  depois: "ainda não começou" };
export const barraDoMes = (m: MesDoContador): { curto: string; leitura: string; visto: boolean } =>
  ({ curto: nomeDoMes(m.mes).slice(0, 3), leitura: `${nomeDoMes(m.mes)}: ${LEITURA_DO_MES[m.estado]}`, visto: m.estado === "fechado" });
export const mandadoTexto = (x: EntregaDoContador): string =>
  `mandado em ${dma(x.dia)} por ${x.por}${x.ateMes ? `, até ${nomeDoMes(doAno(2000, x.ateMes))}` : ""}`;
export interface MarcoDoAno { readonly dia: string; readonly titulo: string; readonly sub: string; readonly tom: "forte" | "azul" }
/** os 3 marcos: a Igreja manda o pacote (em janeiro do ano seguinte, ou quando quiser durante o ano), a ECD e a ECF que o contador envia */
export function marcosDoAno(d: Pick<ContadorDaGeral, "ano" | "prazos" | "entregas">, celular: boolean): MarcoDoAno[] {
  const so = (s: string): string => (celular ? "" : s);
  const p = d.entregas.PACOTE, ecd = d.entregas.ECD, ecf = d.entregas.ECF;
  return [
    { dia: `${nomeDoMes(d.prazos.pacote)} de ${d.prazos.pacote.slice(0, 4)}`, titulo: "A Igreja manda o pacote",
      sub: so(p ? mandadoTexto(p) : "depois que o Conselho Fiscal fechar dezembro"), tom: "forte" },
    { dia: `até ${dma(d.prazos.ecd)}`, titulo: "O contador envia a ECD", sub: so(ecd ? `enviada em ${dma(ecd.dia)}` : "obrigatória: receitas acima de R$ 4,8 milhões"), tom: "azul" },
    { dia: `até ${dma(d.prazos.ecf)}`, titulo: "O contador envia a ECF", sub: so(ecf ? `enviada em ${dma(ecf.dia)}` : "toda igreja entrega, mesmo imune"), tom: "azul" }
  ];
}

/** os 7 itens do pacote, na ordem do desenho (o ícone de cada um) */
export const ITENS_DO_PACOTE: readonly { readonly chave: ChaveDoPacote; readonly rotulo: string; readonly icone: string }[] = [
  { chave: "diario", rotulo: "Livro diário", icone: "livro" }, { chave: "razao", rotulo: "Livro razão", icone: "pasta" },
  { chave: "balancetes", rotulo: "Balancetes", icone: "planilha" }, { chave: "base", rotulo: "Base das demonstrações", icone: "grafico" },
  { chave: "extratos", rotulo: "Extratos conciliados", icone: "banco" }, { chave: "comprovantes", rotulo: "Comprovantes", icone: "doc" },
  { chave: "patrimonio", rotulo: "Patrimônio", icone: "casas" }
];
export const subDoPacote = (d: Pick<ContadorDaGeral, "ano" | "ateMes" | "pacote">): string =>
  (d.ateMes ? `${d.pacote.emDia} de ${ITENS_DO_PACOTE.length} em dia até ${mesDoPacote(d)}` : "nenhum mês fechado ainda");
/** a etiqueta de cada item: pronto até o mês (no celular, "10 de 12"); a base sai depois de dezembro; o que ainda não está no sistema */
export function etiquetaDoPacote(x: { readonly chave: ChaveDoPacote; readonly estado: EstadoDoPacote }, d: Pick<AnoDoContador, "ano" | "ateMes">, celular: boolean): { texto: string; tom: TomDoContador } {
  if (x.estado === "ainda-nao") return { texto: celular ? "ainda não" : "ainda não no sistema", tom: "" };
  if (x.chave === "base") return x.estado === "pronto" ? { texto: celular ? "12 de 12" : "pronto: o ano inteiro", tom: "verde" } : { texto: celular ? "em janeiro" : "sai depois de dezembro", tom: "azul" };
  if (x.estado === "pronto") return { texto: celular ? `${d.ateMes} de 12` : `pronto até ${mesDoPacote(d)}`, tom: "verde" };
  return { texto: celular ? "0 de 12" : "nenhum mês fechado", tom: "" };
}

export function textoDoEscritorio(x: EscritorioContabil | null): { titulo: string; sub: string; etiqueta: string; cadastrado: boolean } {
  if (!x) return { titulo: "Cadastre o escritório de contabilidade", sub: "quem recebe o pacote e envia à Receita", etiqueta: "Cadastrar", cadastrado: false };
  return { titulo: x.contador ? `${x.escritorio} · ${x.contador}` : x.escritorio, sub: "contador anual · recebe o pacote quando a Igreja manda e envia à Receita",
    etiqueta: "Atualizado todo mês", cadastrado: true };
}

export interface LinhaDoAnoPassado { readonly item: ItemEntregue; readonly rotulo: string; readonly texto: string; readonly feito: boolean; readonly anotavel: boolean }
/** o ano passado: o pacote (mandado pelo sistema; o de 2026 foi fora dele), a ECD, a ECF e as demonstrações (a Geral anota o dia) */
export function linhasDoAnoPassado(ap: { readonly ano: number; readonly entregas: EntregasDoAno }): LinhaDoAnoPassado[] {
  const x = ap.entregas;
  const anotar = (item: ItemEntregue, rotulo: string, feito: (d: string) => string): LinhaDoAnoPassado => {
    const en = x[item];
    return en ? { item, rotulo, texto: feito(en.dia), feito: true, anotavel: false } : { item, rotulo, texto: "Anotar", feito: false, anotavel: true };
  };
  const p = x.PACOTE;
  return [
    p ? { item: "PACOTE", rotulo: "Pacote mandado ao contador", texto: dma(p.dia), feito: true, anotavel: false }
      : { item: "PACOTE", rotulo: "Pacote mandado ao contador", texto: ap.ano < 2027 ? "fora do sistema" : "não foi mandado", feito: false, anotavel: false },
    anotar("ECD", "ECD enviada pelo contador", dma), anotar("ECF", "ECF enviada pelo contador", dma),
    anotar("DEMONSTRACOES", `Demonstrações de ${ap.ano}`, (d) => `aprovadas em ${dma(d)}`)
  ];
}

export function botaoMandar(d: Pick<AnoDoContador, "ano" | "ateMes"> & { readonly mudouDepoisDoEnvio?: ContadorDaGeral["mudouDepoisDoEnvio"] }):
  { texto: string; nota: string; ativo: boolean } {
  if (!d.ateMes) return { texto: "Mandar o pacote", nota: "abre quando o Conselho Fiscal fechar janeiro", ativo: false };
  // #159 (o M4 do portão): o mês do pacote já mandado refeito depois do envio (o novo fechamento de um mês reaberto)
  const m = d.mudouDepoisDoEnvio ?? [];
  const nomes = m.map((x) => nomeDoMes(x.mes));
  const nota = !m.length ? "abre o resumo para conferir antes de mandar"
    : m.length === 1 ? `${NomeDoMes(m[0]!.mes)} mudou depois do envio (refeito em ${dma(m[0]!.dia)}): mande o pacote de novo.`
      : `${nomes.slice(0, -1).join(", ").replace(/^./, (c) => c.toUpperCase())} e ${nomes[nomes.length - 1]} mudaram depois do envio (refeitos na reabertura): mande o pacote de novo.`;
  return { texto: `Mandar o pacote (até ${mesDoPacote(d)})`, nota, ativo: true };
}

// ---- a Tesouraria Geral: o resumo que abre ao mandar ----
export const subDoResumo = (r: Pick<ResumoDoContador, "ano" | "ateMes" | "escritorio">): string =>
  `confira antes de mandar · ${r.ano} até ${mesDoPacote(r)} (${r.ateMes} de 12 meses) · ${r.escritorio ? r.escritorio.escritorio : "sem escritório cadastrado"}`;
export const ABAS_DO_RESUMO: readonly string[] = ["Balanço patrimonial", "Resultado do período", "Mutações do patrimônio social", "Fluxos de caixa", "Notas"];
/** a aba que vale (o resultado do período, o único que o sistema monta) */
export const ABA_DO_RESULTADO = 1;
export const abaAindaNao = (aba: string): string =>
  `${aba}: ainda não no sistema. O contador monta as demonstrações com o pacote, no formato da norma das entidades sem fins lucrativos (ITG 2002).`;
export const subDaDemonstracao = (r: Pick<ResumoDoContador, "mesesDoPacote">): string => `prévia · ${periodo(r.mesesDoPacote)} · superávit ou déficit`;
/** #159: a nota debaixo do resultado com os meses refeitos no novo fechamento de um mês reaberto ("Janeiro refeito em 12/03/2027, depois da
 *  reabertura."); sem nenhum, null */
export function notaDosRefeitos(r: Pick<ResumoDoContador, "refeitos">): string | null {
  const l = (r.refeitos ?? []).map((x) => `${nomeDoMes(x.mes)} refeito em ${dma(x.dia)}`);
  if (!l.length) return null;
  const t = l.length === 1 ? l[0]! : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`;
  return `${t.charAt(0).toUpperCase()}${t.slice(1)}, depois da reabertura.`;
}
export const tituloDoResultadoCelular = (r: Pick<ResumoDoContador, "mesesDoPacote">): string => `Resultado: ${periodo(r.mesesDoPacote, true)}`;
export const totalDoResultado = (r: Pick<ResultadoDoPeriodo, "superavit">): { rotulo: string; valor: string } =>
  ({ rotulo: r.superavit >= 0 ? "Superávit do período" : "Déficit do período", valor: emReais(Math.abs(r.superavit)) });
export const AVISO_DO_RESUMO = { forte: "Fica fora do pacote o que ainda não está no sistema:",
  texto: "os gastos das congregações com os 40% delas, os extratos, os comprovantes e o patrimônio. O contador recebe essa parte por fora." } as const;

// ---- a congregação e a área: o que falta no ano ----
export function avisoDasCongregacoes(nivel: "local" | "area", nome: string | null): { forte: string; texto: string } {
  return { forte: "O contador é anual e quem manda o pacote é a Tesouraria Geral.",
    texto: nivel === "area" ? "A área vê o que falta de cada congregação para o ano ficar completo." : `Aqui está só o que falta de ${nome ?? "a congregação"} no ano. Nada precisa ser redigitado.` };
}
export const tituloDaFalta = (ano: number, nivel: "local" | "area", nome: string | null): string =>
  (nivel === "area" ? `${ano}: o que falta na ${nome ?? "área"}` : `${ano}: o que falta de ${nome ?? "a congregação"}`);
export interface LinhaDaFalta { readonly icone: "alerta" | "check" | "calendario"; readonly titulo: string; readonly sub: string }
/** a congregação: cada relatório que falta; os relatórios em dia; os repasses aceitos; e o que ainda não está no sistema */
export function linhasDaCongregacao(c: CongregacaoDoContador, ano: number): LinhaDaFalta[] {
  const l: LinhaDaFalta[] = c.pendentes.map((x) => ({ icone: "alerta" as const, titulo: `O relatório de ${nomeDoMes(x.mes)}`,
    sub: x.vaiCom ? `não fechou: vai junto com o de ${nomeDoMes(x.vaiCom)}` : "o mês acabou sem o relatório fechado" }));
  if (!c.pendentes.length) l.push({ icone: "check", titulo: `Os relatórios de ${ano}`, sub: c.ate ? `todos fechados até ${nomeDoMes(c.ate)}` : `nenhum mês de ${ano} acabou ainda` });
  if (c.repasses > 0) l.push({ icone: "check", titulo: c.repasses === 1 ? `1 repasse de ${ano}` : `Os ${c.repasses} repasses de ${ano}`, sub: "aceitos pela Tesouraria Geral" });
  l.push({ icone: "calendario", titulo: `As notas das despesas, o extrato e os bens de ${c.nome}`, sub: "ainda não no sistema" });
  return l;
}
/** a área: uma linha por congregação, com o que falta dela */
export function linhaDaArea(c: Pick<CongregacaoDoContador, "nome" | "ate" | "pendentes">): { pend: boolean; titulo: string; sub: string } {
  const n = c.pendentes.length;
  if (!n) return { pend: false, titulo: c.nome, sub: c.ate ? `tudo pronto até ${nomeDoMes(c.ate)}` : "nenhum mês acabou ainda" };
  const meses = c.pendentes.map((x) => nomeDoMes(x.mes));
  return { pend: true, titulo: c.nome, sub: n === 1 ? `o relatório de ${meses[0]} sem fechar` : `${n} relatórios sem fechar: ${e(meses)}` };
}
/** as que faltam primeiro (a ordem do servidor dentro de cada grupo) */
export const ordemDaArea = <C extends Pick<CongregacaoDoContador, "pendentes">>(cs: readonly C[]): C[] =>
  [...cs.filter((x) => x.pendentes.length), ...cs.filter((x) => !x.pendentes.length)];
export const notaDaArea = "As notas das despesas, os extratos e os bens das congregações ainda não estão no sistema.";

// ---- a planilha do pacote (o regime de caixa, sem nome de membro) ----
export interface AbaDaPlanilha { readonly nome: string; readonly linhas: readonly (readonly (string | number)[])[]; readonly larguras: readonly number[] }
export const nomeDaPlanilha = (p: Pick<PacoteDoContador, "ano" | "ateMes">): string => `pacote-do-contador-${p.ano}-ate-${mesDoPacote(p)}.xlsx`;
function linhasDoResultado(r: ResultadoDoPeriodo): (string | number)[][] {
  const t = totalDoResultado(r);
  return [["RECEITAS"], ...r.receitas.map((x) => [x.rotulo, emNumero(x.valor)]), ["Total das receitas", emNumero(r.totalReceitas)], [],
    ["DESPESAS"], ...r.despesas.map((x) => [x.rotulo, emNumero(x.valor)]), ["Total das despesas", emNumero(r.totalDespesas)], [],
    [t.rotulo, emNumero(Math.abs(r.superavit))]];
}
/** as 5 abas: o pacote (a capa), o resultado do período, o livro diário, o livro razão e os balancetes. O dinheiro vai em reais (número, para o
 *  contador somar); as datas, dd/mm/aaaa */
export function planilhaDoPacote(p: PacoteDoContador): AbaDaPlanilha[] {
  const meses = p.mesesDoPacote;
  const capa: (string | number)[][] = [[`O pacote do contador · ${p.ano}`], [], ["Ano", String(p.ano)],
    ["Meses", `${periodo(meses)} (${meses.length === 1 ? "fechado" : "fechados"} pelo Conselho Fiscal)`],
    ["Regime", "de caixa: o que a Tesouraria Geral recebeu e pagou"], ["Escritório", p.escritorio ? textoDoEscritorio(p.escritorio).titulo : "não cadastrado"],
    ["Gerado em", dma(p.hoje)], [], ["O que vai no pacote"],
    ["Resultado do período", "as receitas e as despesas dos meses fechados"],
    ["Livro diário", "cada repasse, as despesas congregacionais e cada entrada e saída da Tesouraria Geral, com o rateio"],
    ["Livro razão", "o diário separado por centro de custo, com o saldo"], ["Balancetes", "um por mês fechado pelo Conselho Fiscal"], [],
    ["Ainda não no sistema (o contador recebe por fora)"], ["Extratos conciliados", "ainda não no sistema"], ["Comprovantes", "ainda não no sistema"],
    ["Patrimônio", "ainda não no sistema"], ["Os gastos das congregações com os 40% delas", "ainda não no sistema"]];
  // #159: os meses refeitos no novo fechamento de um mês reaberto (a marca também no balancete de cada um)
  const refeitos = new Map((p.refeitos ?? []).map((x) => [x.mes, `Refeito em ${dma(x.dia)}, depois da reabertura`]));
  if (refeitos.size) {
    capa.push([], ["Refeitos na reabertura", (p.refeitos ?? []).map((x) => `${nomeDoMes(x.mes)} (refeito em ${dma(x.dia)}, depois da reabertura)`).join("; ")]);
  }
  const resultado: (string | number)[][] = [["Resultado do período", periodo(meses)], [], ...linhasDoResultado(p.resultado)];
  const diario: (string | number)[][] = [["Dia", "Tipo", "Histórico", "Onde", "Entrada (R$)", "Saída (R$)", "Entre centros (R$)"],
    ...p.diario.map((x) => [dma(x.dia), x.tipo, x.historico, x.onde, emNumero(x.entrada), emNumero(x.saida), emNumero(x.entreCentros)])];
  const razao: (string | number)[][] = [["Dia", "Tipo", "Histórico", "Valor (R$)", "Saldo (R$)"]];
  for (const c of p.razao) {
    razao.push([], [c.centro, "", "Saldo antes do ano", "", emNumero(c.saldoInicial)]);
    for (const x of c.linhas) razao.push([dma(x.dia), x.tipo, x.historico, emNumero(x.valor), emNumero(x.saldo)]);
    razao.push(["", "", "Saldo final", "", emNumero(c.saldoFinal)]);
  }
  const balancetes: (string | number)[][] = [];
  for (const b of p.balancetes) {
    if (balancetes.length) balancetes.push([]);
    const marca = refeitos.get(b.mes);
    balancetes.push([`Balancete de ${nomeDoMes(b.mes)} de ${b.mes.slice(0, 4)}${marca ? ` · ${marca}` : ""}`], ...linhasDoResultado(b.resultado), [],
      ["O saldo de cada centro de custo no fim do mês"],
      ...b.saldos.map((x) => [x.centro, emNumero(x.saldo)]));
  }
  return [{ nome: "O pacote", linhas: capa, larguras: [44, 90] }, { nome: "Resultado do período", linhas: resultado, larguras: [44, 18] },
    { nome: "Livro diário", linhas: diario, larguras: [12, 22, 64, 28, 14, 14, 16] }, { nome: "Livro razão", linhas: razao, larguras: [24, 22, 56, 14, 14] },
    { nome: "Balancetes", linhas: balancetes.length ? balancetes : [["Nenhum mês fechado pelo Conselho Fiscal ainda."]], larguras: [48, 18] }];
}

/** o SheetJS que o app/index.html já carrega (app/vendor/xlsx.full.min.js): só o que a planilha usa */
interface Xlsx {
  readonly utils: { book_new(): unknown; aoa_to_sheet(linhas: readonly (readonly (string | number)[])[]): Record<string, unknown>; book_append_sheet(wb: unknown, ws: unknown, nome: string): void };
  writeFile(wb: unknown, nome: string): void;
}
/** baixa a planilha (o dinheiro com 2 casas e o milhar); sem o SheetJS, a mensagem para a tela */
export function baixarPlanilha(p: PacoteDoContador): { ok: true } | { ok: false; motivo: string } {
  const X = (window as unknown as { XLSX?: Xlsx }).XLSX;
  if (!X) return { ok: false, motivo: "A planilha não abriu neste navegador. Atualize a página e tente de novo." };
  try {
    const wb = X.utils.book_new();
    for (const a of planilhaDoPacote(p)) {
      const ws = X.utils.aoa_to_sheet(a.linhas);
      for (const [ref, cel] of Object.entries(ws)) {
        if (!ref.startsWith("!") && cel && typeof cel === "object" && (cel as { t?: unknown }).t === "n") (cel as { z?: string }).z = "#,##0.00";
      }
      ws["!cols"] = a.larguras.map((wch) => ({ wch }));
      X.utils.book_append_sheet(wb, ws, a.nome);
    }
    X.writeFile(wb, nomeDaPlanilha(p));
    return { ok: true };
  } catch (err) {
    console.error("planilha do contador", err);
    return { ok: false, motivo: "Não deu para montar a planilha agora. Tente de novo." };
  }
}
