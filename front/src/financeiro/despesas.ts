// As despesas da congregação (a 2ª leva do Financeiro, issue #137; desenho aprovado: rodada 38, 18/12/2026, versão única): os pedidos ao servidor
// e os textos como o desenho escreve. A congregação (ou a área, por uma congregação dela) cadastra; a Tesouraria Geral aceita (fixa ou comum) e
// paga ou repõe, do caixa da congregação; acima do valor do Presidente, ele autoriza. O servidor confere tudo de novo (a regra pura em
// api/shared/finDespesas.js; as consultas em api/shared/finDespesasDb.js).
import { pedir, qs } from "../comum/api";
import type { Comprovante } from "./caixa";
import { emReais, mesVizinho } from "./lancamentos";
import type { CaixaDaCongregacao, DespesaNoMes } from "./tipos";
import { dm } from "./saldos";

const BASE = "/financeiro/despesas";

export type Situacao = "ESPERA" | "NAO_ACEITA" | "PRESIDENTE" | "NAO_AUTORIZADA" | "ACEITA" | "PAGA" | "NAO_HOUVE";
export type QuemPaga = "GERAL" | "CONGREGACAO";
export type Jeito = "COMUM" | "FIXA";
export type PagoDe = "CONTA_GERAL" | "ESPECIE";

/** uma despesa como a lista a traz (sem nome de pessoa: os nomes só no "ver"); o dinheiro em centavos, as datas "AAAA-MM-DD" */
export interface Despesa {
  readonly id: number; readonly congregacaoId: number; readonly congregacao: string; readonly area: string | null;
  readonly tipoId: number; readonly tipo: string; readonly detalhe: string; readonly valor: number; readonly dia: string; readonly mes: string;
  readonly foraDoPrazo: boolean; readonly quemPaga: QuemPaga; readonly repete: boolean; readonly serieId: number | null; readonly situacao: Situacao;
  readonly jeito: Jeito | null; readonly pelaArea: boolean; readonly criadoEm: string | null; readonly peloPresidente: boolean; readonly pagoDia: string | null;
  readonly pagoDe: PagoDe | null; readonly motivo: string | null; readonly temNota: boolean; readonly temComprovante: boolean; readonly faltaNota: boolean;
  readonly situacaoTexto: string;
  /** quando o Presidente decidiu (a que foi a ele); no painel da congregação, se a Geral pagou a conta inteira, além do caixa */
  readonly presidenteEm?: string | null; readonly inteira?: boolean;
  /** só na fila da Geral: o caixa da congregação, se vai ao Presidente e se o caixa deixa pagar */
  readonly caixa?: number; readonly vaiAoPresidente?: boolean; readonly podePagar?: boolean;
  /** só na fila da Geral: a que quem está vendo autorizou (outra pessoa anota o pagamento, a regra dele de 22/12/2026) */
  readonly autorizeiEu?: boolean;
}
/** a próxima de uma série que repete: nasce no dia 1º com o último valor, para conferir e mandar */
export interface Nasceu { readonly serieId: number; readonly serieMes: string; readonly valor: number; readonly dia: string; readonly tipoId: number; readonly tipo: string;
  readonly detalhe: string; readonly quemPaga: QuemPaga; /** a última da série (o "ver" dela diz desde quando repete e quem marcou) */ readonly ultimaId?: number }
export interface Repete { readonly id: number; readonly serieId: number; readonly tipo: string; readonly detalhe: string; readonly valor: number;
  readonly jeito?: Jeito | null }
export interface PainelDespesas {
  readonly congregacao: { readonly id: number; readonly nome: string } | null; readonly cadastra: boolean; readonly mes?: string; readonly limite?: number | null;
  readonly caixa?: CaixaDaCongregacao; readonly numeros?: { readonly faltaNota: number; readonly conferir: number; readonly esperando: number };
  readonly despesas?: readonly Despesa[]; readonly repetem?: readonly Repete[]; readonly nasceram?: readonly Nasceu[];
}
export interface CongregacaoDaArea { readonly id: number; readonly nome: string; readonly numero?: number | null; readonly area: string | null; readonly noMes: number; readonly esperando: number;
  readonly noPresidente: number; readonly semNota: number; readonly caixa: number; readonly aRecompor: number }
export interface Fila { readonly limite: number | null; readonly aceitar: readonly Despesa[]; readonly presidente: readonly Despesa[]; readonly pagar: readonly Despesa[];
  readonly feitas: readonly Despesa[]; readonly ehPresidente?: boolean;
  /** quem só vê a Geral e cadastra as despesas de uma congregação (ou de uma área): onde; null, não cadastra em nenhuma */
  readonly minhas?: Minhas | null }
export interface Minhas { readonly pelaArea: boolean; readonly congregacoes: readonly { readonly id: number; readonly nome: string }[] }
/** a área (ou quem tem mais de uma): as congregações e em quais delas a pessoa cadastra */
export interface AreaDespesas { readonly mes: string; readonly congregacoes: readonly CongregacaoDaArea[]; readonly cadastraEm: readonly number[] }
export interface Quem { readonly em: string | null; readonly por: string | null }
export interface DespesaInteira extends Despesa {
  readonly caixa: number; readonly comoFica: { readonly depois: number; readonly aRecompor: number }; readonly serieMes: string | null;
  readonly cadastrada: Quem & { /** o cargo na congregação, no dia ("dirigente") */ readonly cargo?: string | null }; readonly decidida: Quem | null; readonly presidente: Quem | null;
  readonly paga: (Quem & { readonly dia: string | null; readonly de: PagoDe | null }) | null;
  readonly nota: { readonly arquivo: string; readonly em: string | null } | null; readonly comprovante: { readonly arquivo: string } | null;
  /** a que repete: desde quando (a primeira da série) e quem marcou */
  readonly serie?: { readonly desde: string | null; readonly por: string | null } | null;
}
export interface TipoDespesa { readonly id: number; readonly nome: string; readonly exemplo: string | null; readonly ativo?: boolean; readonly noAno?: number;
  readonly desligado?: { readonly em: string | null; readonly motivo: string } | null }
export interface Limite { readonly valor: number | null; readonly mudancas: readonly { readonly valor: number; readonly em: string | null; readonly por: string | null; readonly inicial: boolean }[];
  /** quem vê é o Presidente (só ele muda o valor) */ readonly ehPresidente?: boolean }

type Ok<T> = T & { sucesso: true };
type Feito = { sucesso: true; mensagem: string; id?: number };
const anexo = (a: Comprovante | null) => (a ? { nome: a.nome, tipo: a.tipo, base64: a.base64 } : undefined);

/** minhas: quem só vê a Geral lê a congregação (ou a área) em que cadastra, e não a visão da Geral */
const soMinhas = (minhas: boolean) => (minhas ? "1" : undefined);
export const lerPainel = (congregacaoId: number | null, minhas = false) => pedir<Ok<PainelDespesas>>(`${BASE}${qs({ congregacaoId: congregacaoId ?? undefined, minhas: soMinhas(minhas) })}`);
export const lerArea = (minhas = false) => pedir<Ok<AreaDespesas>>(`${BASE}/area${qs({ minhas: soMinhas(minhas) })}`);
export const lerFila = () => pedir<Ok<Fila>>(`${BASE}/fila`);
export const verDespesa = (id: number) => pedir<Ok<{ despesa: DespesaInteira }>>(`${BASE}/ver${qs({ id })}`);
export const lerArquivoDaDespesa = (id: number, qual: "nota" | "comprovante") => pedir<Ok<{ url: string; tipo: string }>>(`${BASE}/${qual}${qs({ id })}`);
/** paraEscolher: a lista do cadastro (só os ligados); sem isso, a Geral recebe todos, com o uso no ano */
export const lerTipos = (paraEscolher = false) => pedir<Ok<{ tipos: readonly TipoDespesa[] }>>(`${BASE}/tipos${qs({ minhas: soMinhas(paraEscolher) })}`);
export const lerLimite = () => pedir<Ok<Limite>>(`${BASE}/limite`);

export interface Cadastro { readonly congregacaoId?: number; readonly tipoId: number; readonly detalhe: string; readonly valor: string; readonly dia: string;
  readonly quemPaga: QuemPaga; readonly repete: boolean }
export const cadastrar = (c: Cadastro, nota: Comprovante | null) => pedir<Feito>(`${BASE}/cadastrar`, { metodo: "POST", corpo: { ...c, nota: anexo(nota) } });
export const conferirNasceu = (serieId: number, valor: string, dia: string, repete: boolean, nota: Comprovante | null) =>
  pedir<Feito>(`${BASE}/conferir`, { metodo: "POST", corpo: { serieId, valor, dia, repete, nota: anexo(nota) } });
export const naoHouve = (serieId: number) => pedir<Feito>(`${BASE}/nao-houve`, { metodo: "POST", corpo: { serieId } });
export const anexarNota = (id: number, nota: Comprovante) => pedir<Feito>(`${BASE}/anexar-nota`, { metodo: "POST", corpo: { id, nota: anexo(nota) } });
export const tirarRepeticao = (id: number) => pedir<Feito>(`${BASE}/tirar-repeticao`, { metodo: "POST", corpo: { id } });
export const aceitar = (id: number, jeito: Jeito) => pedir<Feito>(`${BASE}/aceitar`, { metodo: "POST", corpo: { id, jeito } });
export const naoAceitar = (id: number, motivo: string) => pedir<Feito>(`${BASE}/nao-aceitar`, { metodo: "POST", corpo: { id, motivo } });
/** nota: a que faltava, anexada pela Geral no pagamento (#354: a comum não se paga sem ela) */
export const pagar = (id: number, dia: string, de: PagoDe, comprovante: Comprovante | null, nota: Comprovante | null = null) =>
  pedir<Feito>(`${BASE}/pagar`, { metodo: "POST", corpo: { id, dia, de, comprovante: anexo(comprovante), nota: anexo(nota) } });
export const autorizar = (id: number) => pedir<Feito>(`${BASE}/autorizar`, { metodo: "POST", corpo: { id } });
export const naoAutorizar = (id: number, motivo: string) => pedir<Feito>(`${BASE}/nao-autorizar`, { metodo: "POST", corpo: { id, motivo } });
export const tipoNovo = (nome: string, exemplo: string) => pedir<Feito>(`${BASE}/tipo-novo`, { metodo: "POST", corpo: { nome, exemplo: exemplo || undefined } });
export const tipoDesligar = (id: number, motivo: string) => pedir<Feito>(`${BASE}/tipo-desligar`, { metodo: "POST", corpo: { id, motivo } });
export const tipoLigar = (id: number) => pedir<Feito>(`${BASE}/tipo-ligar`, { metodo: "POST", corpo: { id } });
export const mudarLimite = (valor: string) => pedir<Feito & { valor: number }>(`${BASE}/limite`, { metodo: "POST", corpo: { valor } });

// ---------------------------------------------------------------- os textos do desenho ----------------------------------------------------------------

/** o dinheiro com o sinal de menos à frente (o caixa negativo: "−R$ 30,00") */
export const negTexto = (c: number): string => (c < 0 ? `−${emReais(-c)}` : emReais(c));

/** a despesa na lista do caixa (o R38_EXT do desenho): "Luz · conta de janeiro · comum · a Geral pagou inteira"; no celular, "conta de janeiro · comum" */
export function tituloNoMes(l: Pick<DespesaNoMes, "tipo" | "detalhe" | "jeito" | "quemPaga" | "fica">, congregacao: string, celular: boolean): string {
  const curto = `${l.detalhe} · ${l.jeito === "FIXA" ? "fixa" : "comum"}`;
  if (celular) return curto;
  const inteira = l.jeito === "COMUM" && l.fica < 0 ? " inteira" : "";
  return `${l.tipo} · ${curto} · ${l.quemPaga === "CONGREGACAO" ? `reposta${inteira} a ${congregacao}` : `a Geral pagou${inteira}`}`;
}

export type Tom = "ouro" | "roxo" | "azul" | "verde" | "verm";
/** a etiqueta da situação (o R38_SIT do desenho): o texto e a cor */
export function etiquetaDaSituacao(d: Pick<Despesa, "situacao" | "quemPaga" | "jeito" | "situacaoTexto">): { texto: string; tom: Tom } {
  switch (d.situacao) {
    case "ESPERA": return { texto: "esperando a Geral", tom: "ouro" };
    case "PRESIDENTE": return { texto: "no Presidente", tom: "roxo" };
    case "ACEITA": return { texto: d.quemPaga === "CONGREGACAO" ? "aceita · a Geral repõe" : "aceita · a Geral paga", tom: "azul" };
    case "PAGA": return { texto: d.quemPaga === "CONGREGACAO" ? "reposta" : "paga pela Geral", tom: "verde" };
    case "NAO_AUTORIZADA": return { texto: "não autorizada", tom: "verm" };
    case "NAO_HOUVE": return { texto: "não houve", tom: "verm" };
    default: return { texto: "não aceita", tom: "verm" };
  }
}
export const ETIQUETA_NASCEU = { texto: "confira e mande", tom: "ouro" as Tom };

/** "fixa", "comum · repete", "repete" ou "" (a marca da Geral e a repetição) */
export function marcasDa(d: Pick<Despesa, "jeito" | "repete">): string {
  return [d.jeito === "FIXA" ? "fixa" : d.jeito === "COMUM" ? "comum" : "", d.repete ? "repete" : ""].filter(Boolean).join(" · ");
}
/** o que aconteceu com a despesa (a linha de baixo da lista da congregação; o desenho: "paga inteira em 12/02", "o Presidente autorizou em 02/02",
 *  "caixa negativo: espera dinheiro"). caixa: o da congregação (com ele zerado ou negativo, a que espera a Geral espera também o dinheiro) */
export function oQueAconteceu(d: Despesa, caixa?: number): string {
  switch (d.situacao) {
    case "PAGA": {
      if (d.peloPresidente) return `o Presidente autorizou${d.presidenteEm ? ` em ${quandoTexto(d.presidenteEm)}` : ""}`;
      return `${d.quemPaga === "CONGREGACAO" ? "reposta" : "paga"}${d.inteira ? " inteira" : ""}${d.pagoDia ? ` em ${dm(d.pagoDia)}` : ""}`;
    }
    case "ACEITA": return d.situacaoTexto;
    case "ESPERA":
      if (d.foraDoPrazo) return "depois do prazo: entra com advertência";
      if (caixa !== undefined && caixa <= 0) return caixa < 0 ? "caixa negativo: espera dinheiro" : "caixa zerado: espera dinheiro";
      return "a Tesouraria Geral aceita";
    case "PRESIDENTE": return "acima do valor: o Presidente decide";
    default: return d.motivo ?? d.situacaoTexto;
  }
}
/** a linha de baixo dos números "Confira o valor" e "Esperando a Geral" (o desenho: "a internet, que repete", "a água, de 15/02"; sem o artigo,
 *  que depende do tipo) */
export function subConferir(nasceram: readonly Nasceu[]): string {
  if (nasceram.length === 1) return `${nasceram[0]!.tipo.toLowerCase()}, que repete`;
  return nasceram.length ? "as que repetem, para conferir" : "nenhuma para conferir";
}
export function subEsperando(despesas: readonly Despesa[]): string {
  const esperam = despesas.filter((d) => d.situacao === "ESPERA" || d.situacao === "PRESIDENTE");
  if (!esperam.length) return "nenhuma esperando";
  const mais = esperam.reduce((a, d) => (d.dia < a.dia ? d : a));
  return esperam.length === 1 ? `${mais.tipo.toLowerCase()}, de ${dm(mais.dia)}` : `a mais antiga de ${dm(mais.dia)}`;
}
/** a linha de baixo de cada uma que repete (o desenho: "fixa · último valor", "último valor · nasceu em 01/02") */
export function subRepete(r: Repete, nasceu: Nasceu | undefined): string {
  return [r.jeito === "FIXA" ? "fixa" : "", "último valor", nasceu ? `nasceu em ${dm(nasceu.serieMes)}` : ""].filter(Boolean).join(" · ");
}

/** "Internet e telefone · plano de fevereiro" (no celular, "Internet" curto, como o desenho) */
export const tituloDa = (tipo: string, detalhe: string, celular: boolean): string => `${celular && tipo.startsWith("Internet") ? "Internet" : tipo} · ${detalhe}`;

/** o ícone de cada tipo (o R38_ICO do desenho); o tipo novo, o recibo */
const ICONES: Record<string, string> = { Luz: "sol", Água: "recibo", Aluguel: "casa", Limpeza: "bandeja", Manutenção: "obra", Gás: "recibo", "Internet e telefone": "celular",
  "Material de escritório": "doc", "Som e instrumentos": "megafone", Outras: "pasta" };
export const iconeDoTipo = (tipo: string): string => ICONES[tipo] ?? "recibo";

/** "Como fica" o caixa com esta despesa: a conta, se cobre, e o texto do aviso (o r38ComoFica) */
export function comoFica(caixa: number, valor: number, pagou: boolean, congregacao: string): { depois: number; falta: number; cobre: boolean; forte: string; resto: string } {
  const falta = Math.max(0, valor - caixa);
  const depois = caixa - valor;
  if (caixa <= 0) {
    return { depois, falta, cobre: false, forte: `O caixa de ${congregacao} está ${caixa < 0 ? "negativo" : "zerado"}.`,
      resto: `Se a Geral aceitar como comum, a despesa espera entrar dinheiro no caixa: a Geral não ${pagou ? "repõe" : "paga"} com o caixa ${caixa < 0 ? "negativo" : "zerado"}.` };
  }
  if (falta) {
    return { depois, falta, cobre: false, forte: "Se a Geral aceitar como comum, o caixa não cobre tudo, mas tem saldo.",
      resto: `A Geral ${pagou ? "repõe" : "paga"} os ${emReais(valor)} inteiros e o caixa fica em ${negTexto(-falta)}, a recompor com o que entrar no caixa: uma contribuição extra ou as entradas do mês seguinte.` };
  }
  return { depois, falta, cobre: true, forte: "Se a Geral aceitar como comum, o caixa cobre.",
    resto: pagou ? `A Geral repõe ${emReais(valor)} a ${congregacao}.` : `A Geral paga e ${emReais(valor)} saem do caixa de ${congregacao}.` };
}

/** o mês em que a despesa entra (a mesma regra do servidor): o da data; passado o dia 5 do mês seguinte, cai no outro mês, com advertência. Os meses
 *  "AAAA-MM-01"; sem data válida, null */
export function mesQueEntra(dia: string, hoje: string): { readonly doDia: string; readonly entra: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null;
  const doDia = `${dia.slice(0, 7)}-01`;
  let entra = doDia;
  for (let i = 0; i < 24 && `${mesVizinho(entra, 1).slice(0, 8)}05` < hoje; i++) entra = mesVizinho(entra, 1);
  return { doDia, entra };
}

/** "08/02" ou "08/02, 19h20" (a hora de Brasília) de um instante do servidor */
export function quandoTexto(iso: string | null, comHora = false): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const p = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(t)).reduce<Record<string, string>>((o, x) => ({ ...o, [x.type]: x.value }), {});
  return comHora ? `${p.day}/${p.month}, ${p.hour}h${p.minute}` : `${p.day}/${p.month}`;
}
/** "2027-02-09": o dia de Brasília de um instante (ou "") */
export function diaBrasilia(iso: string | null): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t)) : "";
}
/** "03/11/2026" (o dia, com o ano, no fuso de Brasília) */
export function dataTexto(iso: string | null): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(t)) : "";
}
/** o que a Tesouraria Geral fez com a despesa (o "A Geral" do cartão) */
export function oQueAGeralFez(d: DespesaInteira, celular: boolean): string {
  const jeito = d.jeito === "FIXA" ? "fixa" : "comum";
  const aceitou = d.decidida ? (celular ? `aceitou (${jeito})` : `aceitou como ${jeito} em ${quandoTexto(d.decidida.em)}`) : "";
  switch (d.situacao) {
    case "ESPERA": return "ainda não aceitou";
    case "PRESIDENTE": return `${aceitou}; está no Presidente`;
    case "ACEITA": return aceitou;
    case "PAGA": {
      const quando = d.paga?.dia ? dm(d.paga.dia) : "";
      if (celular) return `${aceitou} e ${d.quemPaga === "CONGREGACAO" ? "repôs" : "pagou"} em ${quando}`;
      return `${aceitou} e ${d.quemPaga === "CONGREGACAO" ? "repôs" : "pagou"} ${emReais(d.valor)} em ${quando}`;
    }
    case "NAO_ACEITA": return `não aceitou: ${d.motivo ?? ""}`;
    case "NAO_AUTORIZADA": return `o Presidente não autorizou: ${d.motivo ?? ""}`;
    default: return d.situacaoTexto;
  }
}
