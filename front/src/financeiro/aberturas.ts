// Os saldos de abertura (parte 7; rodada 27, "r27-saldos-abertura", opção 1, versão única): o que cada centro de custo tinha em 31/12/2026. A
// Tesouraria Geral lança com o comprovante, o Conselho Fiscal confere e confirma (vale com a maioria) e a área acompanha. Os pedidos ao servidor e os
// textos como o desenho escreve; o servidor confere tudo de novo (a regra pura em api/shared/finAbertura.js).
import { pedir, qs } from "../comum/api";
import type { Comprovante } from "./caixa";
import type { CentroAbertura, LinhaAberturaArea, PainelAberturas } from "./tipos";
import { centavos, diaComSemana } from "./lancamentos";
import { saldoTexto } from "./saldos";

const BASE = "/financeiro/centros-custo";
export type Sinal = "POSITIVO" | "NEGATIVO";

/** a tela de quem está vendo (o servidor diz o nível: a Geral, o Conselho Fiscal ou a área) */
export const lerAberturas = () => pedir<PainelAberturas & { sucesso: true }>(BASE);
export const lancarAbertura = (d: { readonly centro: number; readonly valor: string; readonly sinal: Sinal; readonly comprovante: Comprovante }) =>
  pedir<{ sucesso: true; id: number; mensagem: string }>(`${BASE}/lancar`, { metodo: "POST", corpo: { centro: d.centro, valor: d.valor, sinal: d.sinal,
    comprovante: { tipo: d.comprovante.tipo, base64: d.comprovante.base64, nome: d.comprovante.nome } } });
export const votarAbertura = (id: number, voto: "CONFIRMA" | "DEVOLVE", motivo?: string) =>
  pedir<{ sucesso: true; id: number; situacao: string; mensagem: string }>(`${BASE}/votar`, { metodo: "POST", corpo: { id, voto, ...(voto === "DEVOLVE" ? { motivo } : {}) } });
export const lerComprovanteAbertura = (id: number) => pedir<{ sucesso: true; url: string; tipo: string }>(`${BASE}/comprovante${qs({ id })}`);

/** os 3 passos do desenho: o título e a linha de baixo */
export const PASSOS_ABERTURA: readonly (readonly [string, string])[] = [["A Tesouraria Geral lança", "com o comprovante anexado"],
  ["O Conselho Fiscal confere", "e confirma, pela maioria"], ["Vale", "entra no tesouro ou no extrato"]];
/** a Geral está no 1º passo; o Conselho Fiscal, no 2º (o 1º já foi feito) */
export function estadoDoPassoAbertura(i: number, nivel: "geral" | "conselho"): "ok" | "agora" | "depois" {
  const agora = nivel === "geral" ? 0 : 1;
  return i < agora ? "ok" : i === agora ? "agora" : "depois";
}

/** a linha de baixo do título, por nível */
export function subDoTituloAbertura(x: { readonly nivel: "geral" | "conselho" | "area"; readonly hoje: string; readonly hora: string; readonly saldoEm: string }): string {
  const dia = diaComSemana(x.hoje);
  if (x.nivel === "geral") return `o que cada centro de custo tinha em ${x.saldoEm} · só vale depois que o Conselho Fiscal confirma · ${dia}, ${x.hora}`;
  if (x.nivel === "conselho") return `conferir com o comprovante e confirmar · ${dia}, ${x.hora}`;
  return `as congregações começam no sistema aos poucos · a área acompanha · ${dia}`;
}

/** "2 para conferir" (a pílula do alto) e "2 saldos" (o cabeçalho da lista) */
export const quantosParaConferir = (n: number): { pilula: string; cab: string } => ({ pilula: `${n} para conferir`, cab: `${n} ${n === 1 ? "saldo" : "saldos"}` });

/** a Convenção é "a"; o Tesouro Geral e o Presidente, "o" */
const artigo = (nome: string): "a" | "o" => (/^Conven/i.test(nome) ? "a" : "o");
/** "o Tesouro Geral e a Convenção" (o cabeçalho dos gerais) */
export function quaisGerais(gerais: readonly { readonly nome: string }[]): string {
  const n = gerais.map((g) => `${artigo(g.nome)} ${g.nome}`);
  return n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}`;
}

/** "+ 42 congregações que ainda não começaram no sistema" (nenhuma: nada) */
export const restoDaGeral = (n: number): string =>
  !n ? "" : n === 1 ? "+ 1 congregação que ainda não começou no sistema" : `+ ${n} congregações que ainda não começaram no sistema`;
/** "+ 6 congregações da Área 2 que ainda não começaram" */
export const restoDaArea = (n: number, area: string | null): string =>
  `+ ${n} ${n === 1 ? "congregação" : "congregações"}${area ? ` da ${area}` : ""} que ainda não ${n === 1 ? "começou" : "começaram"}`;

/** o centro de custo no formulário: "Congregação Vila Nova", "Tesouro Geral" */
export const rotuloDoCentro = (o: { readonly nome: string; readonly tipo: "GERAL" | "CONGREGACAO" }): string => (o.tipo === "CONGREGACAO" ? `Congregação ${o.nome}` : o.nome);
/** a linha de baixo de um centro no celular: "Vale · com comprovante" */
export const subCelularDoCentro = (s: { readonly etiqueta: string } | null): string => (s ? `${s.etiqueta} · com comprovante` : "Ainda não começou");

/** a nota do sinal no formulário: "O negativo aparece em vermelho, como o da Convenção." (o 1º negativo da tela) */
export function notaDoNegativo(linhas: readonly Pick<CentroAbertura, "nome" | "tipo" | "saldo">[]): string {
  const neg = linhas.find((x) => x.saldo && x.saldo.situacao !== "DEVOLVIDO" && x.saldo.valor < 0);
  if (!neg) return "O negativo aparece em vermelho.";
  const de = neg.tipo === "CONGREGACAO" ? "de" : artigo(neg.nome) === "a" ? "da" : "do";
  return `O negativo aparece em vermelho, como o ${de} ${neg.nome}.`;
}

/** a linha "Lançando agora" na lista das congregações: a congregação escolhida no formulário que ainda não está na lista, com o valor digitado */
export function lancandoAgora(f: { readonly centro: number | null; readonly valor: string; readonly sinal: Sinal },
  opcoes: readonly { readonly centro: number; readonly nome: string; readonly tipo: "GERAL" | "CONGREGACAO" }[],
  naLista: readonly { readonly centro: number }[]): { centro: number; nome: string; valor: number | null } | null {
  const o = opcoes.find((x) => x.centro === f.centro);
  if (!o || o.tipo !== "CONGREGACAO" || naLista.some((x) => x.centro === o.centro)) return null;
  const v = f.valor.trim() ? centavos(f.valor) : null;
  return { centro: o.centro, nome: o.nome, valor: v === null ? null : f.sinal === "NEGATIVO" && v ? -v : v };
}

/** quantas linhas a lista das congregações da Geral mostra no mínimo (o desenho: Vila Nova "Lançando agora" e mais 2 que ainda não começaram) */
const VISTAS_GERAL = 3;
/** as que ainda não começaram completam a lista da Geral até 3 linhas, pelo nome (a data prevista de começar não é guardada); o resto vai para a
 * linha "+ N congregações…". As que já estão na lista (começaram ou foram devolvidas) e a que está sendo lançada ocupam as 3 primeiro. */
export function naoComecadasDaGeral(g: { readonly faltam: number; readonly congregacoes: readonly { readonly centro: number }[];
  readonly opcoes: readonly { readonly centro: number; readonly nome: string; readonly tipo: "GERAL" | "CONGREGACAO" }[] }, lancando: number | null):
  { vistas: { centro: number; nome: string }[]; resto: number } {
  const ja = new Set(g.congregacoes.map((x) => x.centro));
  if (lancando !== null) ja.add(lancando);
  const vistas = g.opcoes.filter((o) => o.tipo === "CONGREGACAO" && !ja.has(o.centro)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, Math.max(0, VISTAS_GERAL - ja.size)).map((o) => ({ centro: o.centro, nome: o.nome }));
  return { vistas, resto: Math.max(0, g.faltam - (lancando === null ? 0 : 1) - vistas.length) };
}

/** a pílula do cartão: "1 de 3 · vale com 2" */
export const pilulaDoCartao = (confirmacoes: number, maioria: number, total: number): string => `${confirmacoes} de ${total} · vale com ${maioria}`;
/** o tipo do comprovante, pela extensão do nome ("PDF", "JPG") */
export function tipoDoArquivo(nome: string): string {
  const ext = /\.([a-z0-9]{2,5})$/i.exec(nome)?.[1]?.toLowerCase() ?? "";
  return ext === "jpeg" || ext === "jpg" ? "JPG" : ["pdf", "png", "webp"].includes(ext) ? ext.toUpperCase() : "";
}
/** o valor do saldo; sem saldo, o traço */
export const valorTexto = (v: number | null): string => (v === null ? "—" : saldoTexto(v));

/** a lista da área: as que já começaram (e as devolvidas) sempre à vista; completa até 6 com as que ainda não começaram; o resto numa linha */
export function dividirArea<T extends Pick<LinhaAberturaArea, "situacao">>(lista: readonly T[]): { vistas: readonly T[]; resto: number } {
  const vistasMin = 6;
  const comecou = lista.filter((x) => x.situacao !== null).length;
  let livres = Math.max(0, vistasMin - comecou);
  const vistas = lista.filter((x) => x.situacao !== null || livres-- > 0);
  return { vistas: vistas.length === lista.length ? lista : vistas, resto: lista.length - vistas.length };
}
/** os 3 números do celular, curtos: "começaram 3 de 12", "no Conselho Fiscal 1" e "não começaram 9" (a regra de 11/12/2026: o que o notebook
 *  mostra, o celular também mostra; o desenho tinha só os 2 primeiros) */
export function numerosCelular(n: readonly { readonly valor: string }[]): { rotulo: string; valor: string }[] {
  return [{ rotulo: "começaram", valor: n[0]?.valor ?? "" }, { rotulo: "no Conselho Fiscal", valor: n[1]?.valor ?? "" },
    { rotulo: "não começaram", valor: n[2]?.valor ?? "" }];
}
/** a linha de baixo da área no celular: "começou em 05/01 · Vale" */
export const subDaLinhaArea = (x: { readonly noSistema: string; readonly etiqueta: string }): string => `${x.noSistema} · ${x.etiqueta}`;

// ---- issue #86 (aprovado por ele em 03/12/2026): o saldo de abertura dos departamentos e das secretarias gerais, num lançamento só, com um comprovante,
// e uma conferência só no Conselho Fiscal (o voto vale para o grupo inteiro) ----

/** o valor e o sinal de cada um, como a pessoa digitou */
export type ItemDoGrupo = { readonly valor: string; readonly sinal: Sinal };
type Livre = { readonly centro: number; readonly nome: string };

export const lancarGrupoAbertura = (d: { readonly valores: readonly { readonly centro: number; readonly valor: string; readonly sinal: Sinal }[]; readonly comprovante: Comprovante }) =>
  pedir<{ sucesso: true; id: number; mensagem: string }>(`${BASE}/lancar-grupo`, { metodo: "POST", corpo: { valores: d.valores,
    comprovante: { tipo: d.comprovante.tipo, base64: d.comprovante.base64, nome: d.comprovante.nome } } });

/** a opção do grupo no formulário: "Os departamentos e as secretarias (os 8, juntos)" */
export const rotuloDoGrupo = (n: number): string => `Os departamentos e as secretarias (${n === 1 ? "falta 1" : `os ${n}, juntos`})`;
/** a nota da lista dos departamentos e das secretarias, ao lado do título */
export const quaisDepartamentos = (n: number): string => (n > 1 ? `os ${n} num lançamento só` : `${n} centro geral`);

const ZERO = /^\s*0+(,0{1,2})?\s*$/;
/** o valor de um deles, em centavos: o zero vale (não tinha nada); null: não dá para ler */
export const valorDoItem = (v: string): number | null => (ZERO.test(v) ? 0 : centavos(v));

/** confere o grupo antes de mandar (o servidor confere de novo): cada um com o valor (o zero vale e vai positivo) e o sinal; e o total, com o sinal */
export function conferirGrupo(livres: readonly Livre[], valores: Readonly<Record<number, ItemDoGrupo>>, saldoEm: string):
  { ok: true; total: number; valores: { centro: number; valor: string; sinal: Sinal }[] } | { ok: false; mensagem: string } {
  const lista: { centro: number; valor: string; sinal: Sinal }[] = [];
  let total = 0;
  for (const l of livres) {
    const x = valores[l.centro];
    if (!x || !x.valor.trim()) return { ok: false, mensagem: `${l.nome}: digite quanto tinha em ${saldoEm} (0,00 se não tinha nada).` };
    const v = valorDoItem(x.valor);
    if (v === null) return { ok: false, mensagem: `${l.nome}: confira o valor, como 2.450,00.` };
    const sinal: Sinal = v === 0 ? "POSITIVO" : x.sinal;
    lista.push({ centro: l.centro, valor: x.valor, sinal });
    total += sinal === "NEGATIVO" ? -v : v;
  }
  return { ok: true, total, valores: lista };
}

/** a soma ao pé do formulário do grupo: "Faltam 2 dos 8" enquanto falta algum; depois "A soma dos 8: − R$ 250,00" */
export function somaDoGrupo(livres: readonly Livre[], valores: Readonly<Record<number, ItemDoGrupo>>): string {
  let total = 0, faltam = 0;
  for (const l of livres) {
    const x = valores[l.centro];
    const v = x && x.valor.trim() ? valorDoItem(x.valor) : null;
    if (v === null || !x) { faltam++; continue; }
    total += x.sinal === "NEGATIVO" ? -v : v;
  }
  if (faltam) return `Faltam ${faltam} dos ${livres.length}`;
  return `A soma${livres.length > 1 ? ` dos ${livres.length}` : ""}: ${saldoTexto(total)}`;
}

/** o rótulo do valor grande no cartão do Conselho Fiscal: o saldo de um centro, ou a soma do grupo */
export const rotuloDoValorDoCartao = (x: { readonly grupo?: boolean; readonly itens?: readonly unknown[] }, saldoEm: string): string =>
  x.grupo ? `A soma dos ${x.itens?.length ?? 0} em ${saldoEm}` : `Saldo em ${saldoEm}`;

/** a nota do cartão quando a pessoa não vota: já conferiu, não é titular, ou foi quem lançou */
export function notaSemVoto(x: { readonly jaConferiu: boolean; readonly souConselheiro: boolean; readonly grupo: boolean }): string {
  const o = x.grupo ? "o grupo" : "o saldo";
  if (x.jaConferiu) return `Você já conferiu ${x.grupo ? "este grupo" : "este saldo"}.`;
  if (!x.souConselheiro) return "Só os titulares do Conselho Fiscal conferem o saldo de abertura.";
  return `Quem lançou ${o} não confere o próprio lançamento.`;
}
