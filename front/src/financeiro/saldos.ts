// O saldo de cada congregação na Geral (parte 7; rodada 26, "r26-saldo-congregacoes", opção 1, com o saldo de abertura da rodada 27 como a 1ª
// linha do extrato e o cartão dele na tela da congregação): os pedidos ao servidor e os textos como o desenho escreve. O servidor confere tudo de
// novo (a regra pura em api/shared/finSaldos.js e api/shared/finAbertura.js).
import { pedir, qs } from "../comum/api";
import type { DespesaNoMes, DespesasNoCaixa, ExtratoCongregacao, LinhaExtrato, PainelSaldos, SaldoAbertura } from "./tipos";
import { diaComSemana, emReais, reais } from "./lancamentos";

const BASE = "/financeiro/saldo-congregacoes";

/** a tela de quem está vendo (a Geral escolhe a área); com `congregacao`, o extrato de uma */
export const lerSaldos = (area: number | null) => pedir<PainelSaldos & { sucesso: true }>(`${BASE}${qs(area === null ? {} : { area })}`);
export const lerExtrato = (congregacao: number) =>
  pedir<{ sucesso: true; hoje: string; congregacao: ExtratoCongregacao }>(`${BASE}${qs({ congregacao })}`);

/** a hora de agora em Brasília, como o desenho escreve ("10h40") */
export function horaAgora(): string {
  try {
    const p = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    return `${p.find((x) => x.type === "hour")?.value ?? ""}h${p.find((x) => x.type === "minute")?.value ?? ""}`;
  } catch { return ""; }
}

/** "2027-01-05" → "05/01" */
export const dm = (d: string | null): string => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "");

/** o que entrou ou saiu: o saldo de abertura positivo sem sinal ("2.450,00"); o resto com o sinal ("+ 2.140,00", "− 9.162,00"); o zero, "—" */
export function valorDaLinha(l: LinhaExtrato): string {
  if (!l.valor) return "—";
  if (l.valor < 0) return `− ${reais(-l.valor)}`;
  return l.tipo === "abertura" ? reais(l.valor) : `+ ${reais(l.valor)}`;
}
/** a cor do valor: entra (verde), sai (vermelho); o saldo de abertura positivo fica sem cor */
export function tomDaLinha(l: LinhaExtrato): "" | "entra" | "sai" {
  if (l.valor < 0) return "sai";
  return l.valor > 0 && l.tipo !== "abertura" ? "entra" : "";
}
/** a linha em destaque: a parte da Geral de cada repasse (no lugar do relatório que fechou do r26: a decisão de 11/12/2026), o acerto dela na
 *  reabertura (#159), a despesa fixa que saiu antes de dividir (#217) e o saldo de abertura (o r27) */
export const destaqueDaLinha = (l: LinhaExtrato): "" | "rel" | "abr" => (l.tipo === "parte" || l.tipo === "acerto" || l.tipo === "fixa" ? "rel" : l.tipo === "abertura" ? "abr" : "");

/** a chave da linha na lista: a entrada e o estorno (#339) pelo número deles, porque dois podem ter o mesmo dia e o mesmo título */
export const chaveDaLinha = (l: LinhaExtrato): string => (l.movimento ? `m${l.movimento.id}` : `${l.tipo}-${l.de}-${l.titulo}-${l.detalhe}`);

/** a linha de baixo de cada linha do extrato: a Geral ("02 a 08/01 · 9 Pix lançados"), a congregação no celular (o dia e quem trouxe) e a
 *  congregação na tabela do notebook (o dia tem a coluna dele) */
export function linhaDeBaixo(l: LinhaExtrato, onde: "geral" | "local" | "tabela"): string {
  if (onde === "tabela") return l.detalheLocal;
  return `${l.dia} · ${onde === "local" ? l.detalheLocal : l.detalhe}`;
}

/** "R$ 9.298,00" e "− R$ 320,00" */
export const saldoTexto = (v: number): string => (v < 0 ? `− ${emReais(-v)}` : emReais(v));
/** com o sinal na frente: "+ R$ 900,00", "− R$ 200,00" */
export const comSinal = (v: number): string => `${v < 0 ? "−" : "+"} ${emReais(Math.abs(v))}`;

/** a linha que explica o caixa mudar sem ser por despesa (#354): o Pix, a espécie e as outras entradas, menos o que saiu quando a Geral aceitou o repasse */
export const ENTROU_NO_MEIO = "O que entrou, menos o que saiu no repasse";
/** uma linha das despesas no caixa: a despesa ou (sem ela) o que entrou no meio, com quanto o caixa mudou e quanto ficou */
export interface LinhaDaConta { readonly despesa: DespesaNoMes | null; readonly valor: number; readonly fica: number }
/** as despesas do mês com o que mais mexeu no caixa entre elas, para a conta fechar sempre: do dia 1º até o caixa de hoje */
export function contaDoCaixa({ inicio, linhas, caixa }: Pick<DespesasNoCaixa, "inicio" | "linhas" | "caixa">): LinhaDaConta[] {
  const conta: LinhaDaConta[] = [];
  let tem = inicio;
  const entrou = (ate: number): void => { if (ate !== tem) conta.push({ despesa: null, valor: ate - tem, fica: ate }); tem = ate; };
  for (const l of linhas) {
    const sai = l.jeito === "FIXA" ? 0 : l.valor;
    entrou(l.fica + sai);
    conta.push({ despesa: l, valor: -sai, fica: l.fica });
    tem = l.fica;
  }
  entrou(caixa.saldo);
  return conta;
}

/** a espécie que a congregação ainda vai entregar ("R$ 410,00"): a lançada que nenhum recibo recebeu. O que ficou com ela num repasse aceito é só
 *  informação dele, não soma aqui (#354). #159 (o M1 do portão): a negativa é a folha corrigida para menos que já tinha ido à Geral, o que
 *  falta acertar ("falta acertar R$ 100,01") */
export const comElaTexto = (v: number): string => (v < 0 ? `falta acertar ${emReais(-v)}` : emReais(v));
/** a linha de baixo da lista no celular: a espécie a entregar; quando falta, o faltou */
export const subDaLista = (x: { readonly falta: boolean; readonly comEla: number; readonly sub: string }): string =>
  (x.falta ? x.sub : x.comEla < 0 ? `falta acertar ${reais(-x.comEla)}` : x.comEla ? `a entregar ${reais(x.comEla)}` : "nada a entregar");

/** quantas a lista mostra antes de somar o resto numa linha (o r26: 6 à vista e "+ 6 congregações da Área 2, …") */
export const VISTAS = 6;
type ParaDividir = { readonly naGeral: number; readonly comEla: number; readonly falta: boolean; readonly obs: string };
/** a lista do r26: as 6 primeiras (a ordem do servidor: o movimento mais novo primeiro) e o resto somado numa linha. A que precisa de atenção (o
 *  que falta cobrir, o relatório atrasado, a espécie a entregar) nunca fica escondida: entra no lugar da mais antiga que não precisa. */
export function dividirLista<T extends ParaDividir>(lista: readonly T[]): { vistas: readonly T[]; resto: { n: number; naGeral: number; comEla: number } | null } {
  if (lista.length <= VISTAS) return { vistas: lista, resto: null };
  const precisa = (x: T): boolean => x.falta || x.obs !== "" || x.comEla !== 0;
  const nPrecisam = lista.filter(precisa).length;
  let livres = Math.max(0, VISTAS - nPrecisam);
  const vistas = lista.filter((x) => precisa(x) || livres-- > 0);
  const fora = lista.filter((x) => !vistas.includes(x));
  if (!fora.length) return { vistas, resto: null };
  return { vistas, resto: { n: fora.length, naGeral: fora.reduce((t, x) => t + x.naGeral, 0), comEla: fora.reduce((t, x) => t + x.comEla, 0) } };
}
/** "+ 6 congregações da Área 2, com R$ 14.302,00 na Geral e nenhuma espécie parada" (a espécie parada sempre fica à vista) */
export function textoDoResto(r: { readonly n: number; readonly naGeral: number }, area: string | null): string {
  return `+ ${r.n} ${r.n === 1 ? "congregação" : "congregações"}${area ? ` da ${area}` : ""}, com ${saldoTexto(r.naGeral)} na Geral e nenhuma espécie a entregar`;
}

/** a linha de baixo do título: a Geral, a área e a congregação (o desenho de cada uma; a congregação antes do saldo de abertura é a do r26) */
export function subDoTitulo(x: { readonly nivel: "geral" | "area" | "local"; readonly hoje: string; readonly hora?: string; readonly area?: string | null;
  readonly comAbertura?: boolean }): string {
  const dia = diaComSemana(x.hoje);
  if (x.nivel === "geral" || (x.nivel === "local" && !x.comAbertura)) return `como um extrato de banco, sem mês · ${dia}, ${x.hora ?? ""}`;
  if (x.nivel === "area") return `${x.area ? `${x.area} · ` : ""}como um extrato, sem mês · ${dia}`;
  return `o extrato começa no saldo anterior · ${dia}, ${x.hora ?? ""}`;
}

/** as linhas do cartão do saldo de abertura (o r27, a tela da congregação); sem saldo lançado, nenhuma */
export function linhasDoCartao(a: Pick<SaldoAbertura, "valor" | "arquivo" | "lancadoEm" | "devolvidoEm" | "estornadoEm"> | null): [string, string][] {
  if (!a) return [];
  const linhas: [string, string][] = [["Quanto tinha em 31/12/2026", saldoTexto(a.valor)], ["Lançado pela Tesouraria Geral", dm(a.lancadoEm)], ["O comprovante", a.arquivo]];
  if (a.estornadoEm) linhas.push(["Estornado pela Tesouraria Geral", dm(a.estornadoEm)]);
  else if (a.devolvidoEm) linhas.push(["Devolvido à Tesouraria Geral", dm(a.devolvidoEm)]);
  return linhas;
}
