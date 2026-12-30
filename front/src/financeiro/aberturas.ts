// Os saldos de abertura (parte 7; rodada 27, "r27-saldos-abertura", opção 1, versão única): o que cada centro de custo tinha em 31/12/2026. A
// Tesouraria Geral lança com o comprovante e vale na hora (#313, decisão dele de 29/12/2026: sem o voto do Conselho Fiscal, que só vê); o valor errado
// se corrige com estorno. A área acompanha. Os pedidos ao servidor e os textos; o servidor confere tudo de novo (api/shared/finAbertura.js).
import { pedir, qs } from "../comum/api";
import type { Comprovante } from "./caixa";
import type { CentroAbertura, LinhaAberturaArea, OpcaoAbertura, PainelAberturas, SituacaoAbertura } from "./tipos";
import { centavos, diaComSemana } from "./lancamentos";
import { saldoTexto } from "./saldos";

const BASE = "/financeiro/centros-custo";
export type Sinal = "POSITIVO" | "NEGATIVO";

/** a tela de quem está vendo (o servidor diz o nível: a Geral, o Conselho Fiscal ou a área) */
export const lerAberturas = () => pedir<PainelAberturas & { sucesso: true }>(BASE);
export const lancarAbertura = (d: { readonly centro: number; readonly valor: string; readonly sinal: Sinal; readonly comprovante: Comprovante }) =>
  pedir<{ sucesso: true; id: number; mensagem: string }>(`${BASE}/lancar`, { metodo: "POST", corpo: { centro: d.centro, valor: d.valor, sinal: d.sinal,
    comprovante: { tipo: d.comprovante.tipo, base64: d.comprovante.base64, nome: d.comprovante.nome } } });
export const estornarAbertura = (id: number, motivo: string) =>
  pedir<{ sucesso: true; id: number; mensagem: string }>(`${BASE}/estornar-abertura`, { metodo: "POST", corpo: { id, motivo } });
export const lerComprovanteAbertura = (id: number) => pedir<{ sucesso: true; url: string; tipo: string }>(`${BASE}/comprovante${qs({ id })}`);

/** o saldo que conta: nem devolvido nem estornado (esses ficam só com a etiqueta, sem o valor) */
export const conta = <T extends { readonly situacao: SituacaoAbertura | null }>(s: T | null): s is T => !!s && s.situacao !== "DEVOLVIDO" && s.situacao !== "ESTORNADO";

/** a linha de baixo do título, por nível */
export function subDoTituloAbertura(x: { readonly nivel: "geral" | "conselho" | "area"; readonly hoje: string; readonly hora: string; readonly saldoEm: string }): string {
  const dia = diaComSemana(x.hoje);
  if (x.nivel === "geral") return `o que cada centro de custo tinha em ${x.saldoEm} · vale assim que é lançado · ${dia}, ${x.hora}`;
  if (x.nivel === "conselho") return `o que cada centro de custo tinha em ${x.saldoEm} · com o comprovante · ${dia}, ${x.hora}`;
  return `o que cada congregação tinha em ${x.saldoEm} · a área acompanha · ${dia}`;
}

/** a Convenção é "a"; o Tesouro Geral e o Presidente, "o" */
const artigo = (nome: string): "a" | "o" => (/^Conven/i.test(nome) ? "a" : "o");
/** "o Tesouro Geral e a Convenção" (o cabeçalho dos gerais) */
export function quaisGerais(gerais: readonly { readonly nome: string }[]): string {
  const n = gerais.map((g) => `${artigo(g.nome)} ${g.nome}`);
  return n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}`;
}

/** "+ 42 congregações sem saldo de abertura" (nenhuma: nada) */
export const restoDaGeral = (n: number): string =>
  !n ? "" : `+ ${n} ${n === 1 ? "congregação" : "congregações"} sem saldo de abertura`;
/** "+ 6 congregações da Área 2 sem saldo de abertura" */
export const restoDaArea = (n: number, area: string | null): string =>
  `+ ${n} ${n === 1 ? "congregação" : "congregações"}${area ? ` da ${area}` : ""} sem saldo de abertura`;

/** o centro de custo no formulário: "Congregação Vila Nova", "Tesouro Geral" */
export const rotuloDoCentro = (o: Pick<OpcaoAbertura, "nome" | "tipo">): string => (o.tipo === "CONGREGACAO" ? `Congregação ${o.nome}` : o.nome);
/** a etiqueta de quem ainda não tem o saldo: já lança e repassa do mesmo jeito (#313) */
export const SEM_SALDO = "Sem saldo de abertura";
/** a linha de baixo de um centro no celular: "Vale · com comprovante" */
export const subCelularDoCentro = (s: { readonly etiqueta: string } | null): string => (s ? `${s.etiqueta} · com comprovante` : SEM_SALDO);

/** a nota do sinal no formulário: "O negativo aparece em vermelho, como o da Convenção." (o 1º negativo da tela) */
export function notaDoNegativo(linhas: readonly Pick<CentroAbertura, "nome" | "tipo" | "saldo">[]): string {
  const neg = linhas.find((x) => conta(x.saldo) && x.saldo.valor < 0);
  if (!neg) return "O negativo aparece em vermelho.";
  const de = neg.tipo === "CONGREGACAO" ? "de" : artigo(neg.nome) === "a" ? "da" : "do";
  return `O negativo aparece em vermelho, como o ${de} ${neg.nome}.`;
}

const ZERO = /^\s*0+(,0{1,2})?\s*$/;
/** o valor digitado no formulário, com o sinal, em centavos: o zero vale (não tinha nada); null: vazio ou não dá para ler */
export function valorDigitado(valor: string, sinal: Sinal): number | null {
  const v = ZERO.test(valor) ? 0 : valor.trim() ? centavos(valor) : null;
  return v && sinal === "NEGATIVO" ? -v : v;
}

/** a linha "Lançando agora" na lista das congregações: a congregação escolhida no formulário que ainda não está na lista, com o valor digitado */
export function lancandoAgora(f: { readonly centro: number | null; readonly valor: string; readonly sinal: Sinal },
  opcoes: readonly OpcaoAbertura[],
  naLista: readonly { readonly centro: number }[]): { centro: number; nome: string; valor: number | null } | null {
  const o = opcoes.find((x) => x.centro === f.centro);
  if (!o || o.tipo !== "CONGREGACAO" || naLista.some((x) => x.centro === o.centro)) return null;
  return { centro: o.centro, nome: o.nome, valor: valorDigitado(f.valor, f.sinal) };
}

/** quantas linhas a lista das congregações da Geral mostra no mínimo (o desenho: Vila Nova "Lançando agora" e mais 2 sem saldo) */
const VISTAS_GERAL = 3;
/** as que ainda não têm saldo completam a lista da Geral até 3 linhas, pelo nome; o resto vai para a
 * linha "+ N congregações…". As que já estão na lista (com saldo lançado) e a que está sendo lançada ocupam as 3 primeiro. */
export function semSaldoDaGeral(g: { readonly faltam: number; readonly congregacoes: readonly { readonly centro: number }[];
  readonly opcoes: readonly OpcaoAbertura[] }, lancando: number | null):
  { vistas: { centro: number; nome: string }[]; resto: number } {
  const ja = new Set(g.congregacoes.map((x) => x.centro));
  if (lancando !== null) ja.add(lancando);
  const vistas = g.opcoes.filter((o) => o.tipo === "CONGREGACAO" && !ja.has(o.centro)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, Math.max(0, VISTAS_GERAL - ja.size)).map((o) => ({ centro: o.centro, nome: o.nome }));
  return { vistas, resto: Math.max(0, g.faltam - (lancando === null ? 0 : 1) - vistas.length) };
}

/** o valor do saldo; sem saldo, o traço */
export const valorTexto = (v: number | null): string => (v === null ? "—" : saldoTexto(v));

/** a lista da área: as que têm saldo lançado sempre à vista; completa até 6 com as que não têm; o resto numa linha */
export function dividirArea<T extends Pick<LinhaAberturaArea, "situacao">>(lista: readonly T[]): { vistas: readonly T[]; resto: number } {
  const vistasMin = 6;
  const comecou = lista.filter((x) => x.situacao !== null).length;
  let livres = Math.max(0, vistasMin - comecou);
  const vistas = lista.filter((x) => x.situacao !== null || livres-- > 0);
  return { vistas: vistas.length === lista.length ? lista : vistas, resto: lista.length - vistas.length };
}
/** os 2 números do celular, curtos: "com saldo 3 de 12" e "sem saldo 9" */
export function numerosCelular(n: readonly { readonly valor: string }[]): { rotulo: string; valor: string }[] {
  return [{ rotulo: "com saldo", valor: n[0]?.valor ?? "" }, { rotulo: "sem saldo", valor: n[1]?.valor ?? "" }];
}
/** a linha de baixo da área no celular: "lançado em 05/01 · Vale"; sem saldo, só a etiqueta */
export const subDaLinhaArea = (x: { readonly noSistema: string; readonly etiqueta: string }): string => (x.etiqueta === SEM_SALDO ? x.etiqueta : `${x.noSistema} · ${x.etiqueta}`);

/** a nota da lista dos departamentos e das secretarias, ao lado do título (#313: cada um entra sozinho, em qualquer dia) */
export const NOTA_DEPARTAMENTOS = "um por vez, cada um com o seu comprovante";
