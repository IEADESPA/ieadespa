// A folha do mural (parte 10, issue #127; rodada 26, "r26-folha-mural", opção 1, versão única): o pedido ao servidor e os textos como o desenho
// escreve. No "Relatório do mês", aba "Folha do mural": as folhas como saem da impressora (50 nomes por folha, sem valor; na última as contas do mês,
// as 3 assinaturas e o QR) e, ao lado ou embaixo, o que vai em cada uma. A folha só existe depois que a Tesouraria Geral aceita o último repasse do
// mês. O servidor monta tudo (a regra pura em api/shared/finMural.js); aqui só o que a tela escreve em volta.
import { pedir } from "../comum/api";
import type { FolhaDoMural, MuralDoMes, RespostaDoMural } from "./tipos";
import { nomeDoMes } from "./lancamentos";

const BASE = "/financeiro/mural";

export const lerMural = (congregacaoId: number | null) => pedir<RespostaDoMural & { sucesso: true }>(congregacaoId ? `${BASE}?congregacaoId=${congregacaoId}` : BASE);

/** "a folha do mural de novembro · Vila Nova" (sem mês fechado, sem o mês) */
export const subDoTituloMural = (x: { readonly mes: string | null; readonly congregacao: string }): string =>
  `a folha do mural${x.mes ? ` de ${nomeDoMes(x.mes)}` : ""} · ${x.congregacao}`;
export const botaoDeImprimir = (total: number): string => (total > 1 ? `Imprimir as ${total} folhas` : "Imprimir a folha");
export const vazioDoMural = (congregacao: string): string =>
  `${congregacao} ainda não tem mês fechado. A folha do mural sai quando a Tesouraria Geral aceitar o último repasse do mês.`;

/** as abas do relatório do mês (no celular, os nomes curtos, em pílulas); só a do mural está construída */
export type AbaDoRelatorio = "sistema" | "mural" | "parametros";
export const ABAS_DO_RELATORIO: readonly { readonly chave: AbaDoRelatorio; readonly rotulo: string; readonly curto: string }[] = [
  { chave: "sistema", rotulo: "Relatório do sistema", curto: "Sistema" },
  { chave: "mural", rotulo: "Folha do mural", curto: "Mural" },
  { chave: "parametros", rotulo: "Parâmetros da congregação", curto: "Parâmetros" }
];
/** no celular, uma folha por vez: "Folha 1", "Folha 2", "Folha 3 (contas)"; com uma folha só, "Folha 1 (tudo)" */
export const abasDasFolhas = (total: number): readonly string[] =>
  total <= 1 ? ["Folha 1 (tudo)"] : Array.from({ length: total }, (_, i) => (i === total - 1 ? `Folha ${i + 1} (contas)` : `Folha ${i + 1}`));

/** um pedaço do texto do papel; os fortes saem em negrito */
export interface PedacoDoPapel { readonly texto: string; readonly forte?: boolean; readonly titulo?: boolean; readonly codigo?: boolean }
const linhasTexto = (f: FolhaDoMural): string =>
  f.quantas === 1 ? `1 linha, a ${f.primeira ?? ""}` : `${f.quantas} linhas, de ${f.primeira ?? ""} a ${f.ultima ?? ""}`;
/** o pé da folha que não é a última: quantas linhas e de qual a qual, o convite a conferir e onde estão as contas */
export const seloDaFolha = (x: { readonly folha: FolhaDoMural; readonly total: number; readonly endereco: string }): readonly PedacoDoPapel[] => [
  { texto: `Folha ${x.folha.n} de ${x.total}`, forte: true, titulo: true },
  { texto: ` · ${linhasTexto(x.folha)}. Esta folha é verdadeira? Aponte a câmera ou abra ` }, { texto: x.endereco, forte: true }, { texto: " e digite " },
  { texto: x.folha.codigo, forte: true, codigo: true }, { texto: `. As contas e as assinaturas estão na folha ${x.total}.` }
];
/** o pé da última folha, embaixo das assinaturas */
export const fechoDaFolha = (x: { readonly folha: FolhaDoMural; readonly total: number; readonly endereco: string }): readonly PedacoDoPapel[] => [
  { texto: `Folha ${x.folha.n} de ${x.total}${x.total > 1 ? ", a última" : ""}.`, forte: true, titulo: true },
  { texto: " Este relatório é verdadeiro? Aponte a câmera do celular para o código. Ou abra " }, { texto: x.endereco, forte: true }, { texto: " e digite " },
  { texto: x.folha.codigo, forte: true, codigo: true }, { texto: "." }
];

/** o cartão "Antes de imprimir": "dezembro · 2 folhas · retrato" */
export const subDoCartao = (x: { readonly mes: string; readonly total: number }): string => `${nomeDoMes(x.mes)} · ${x.total} ${x.total > 1 ? "folhas" : "folha"} · retrato`;
/** a legenda das duas tarjas */
export const LEGENDA: readonly { readonly marca: "posterior" | "anterior"; readonly rotulo: string }[] = [
  { marca: "posterior", rotulo: "referente ao mês posterior" }, { marca: "anterior", rotulo: "referente ao mês anterior" }
];
/** a legenda só aparece quando o mês tem folha de outro mês (a que veio marcada, a de depois ou a de antes); sem nenhuma, o cartão fica sem ela */
export const temLegenda = (m: MuralDoMes["marcas"]): boolean => m.veio.length + m.posterior.length + m.anterior.length > 0;

const mesAo = (mes: string, n: number): string => { const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1)); return d.toISOString().slice(0, 10); };
/** "A 70.161 e a 70.162", "A 70.065", "A 70.161, a 70.162 e a 70.163"; mais de 3: "As 4 folhas da 70.160 à 70.163". `meio`: no meio da frase */
function folhasDaFrase(f: readonly string[], meio = false): string {
  const t = f.length > 3 ? `As ${f.length} folhas da ${f[0]} à ${f[f.length - 1]}`
    : f.length === 1 ? `A ${f[0]}` : `A ${f.slice(0, -1).join(", a ")} e a ${f[f.length - 1]}`;
  return meio ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}
const varios = (f: readonly string[], um: string, muitos: string): string => (f.length === 1 ? um : muitos);
export interface NotaDoMural { readonly icone: string; readonly texto: string }
/** o que vai em cada folha, no cartão "Antes de imprimir" (até 2 folhas) ou no quadro de baixo (3 ou mais, onde o QR e as assinaturas vão juntos) */
export function notasDoMural(x: {
  readonly congregacao: string; readonly mes: string; readonly total: number; readonly primeira: string | null; readonly ultima: string | null; readonly marcas: MuralDoMes["marcas"];
}): readonly NotaDoMural[] {
  const { veio, posterior, anterior } = x.marcas;
  const antes = nomeDoMes(mesAo(x.mes, -1)), depois = nomeDoMes(mesAo(x.mes, 1));
  const notas: NotaDoMural[] = [];
  if (!x.primeira) notas.push({ icone: "livro", texto: "Nenhuma folha neste mês: só as contas" });
  else if (veio.length && !posterior.length) notas.push({ icone: "livro", texto: `Começa na ${veio[0]}, a 1ª folha marcada “mês posterior” em ${antes}` });
  else notas.push({ icone: "livro", texto: `Contínua: ${x.primeira} a ${x.ultima ?? x.primeira}, 50 nomes por folha, sem cortar` });
  const comONome = `${folhasDaFrase(veio)} ${varios(veio, "tem", "têm")} o nome, como as outras linhas`;
  if (posterior.length) notas.push({ icone: "seta", texto: `${folhasDaFrase(posterior)} (${depois}): só a linha “referente ao mês posterior”, sem nome e sem valor` });
  else if (veio.length) notas.push({ icone: "seta", texto: `${comONome}, e ${varios(veio, "soma", "somam")} aqui` });
  if (anterior.length && veio.length && posterior.length) notas.push({ icone: "calendario", texto: `${comONome}; ${folhasDaFrase(anterior, true)} ${varios(anterior, "tem", "têm")} a tarja` });
  else if (anterior.length) notas.push({ icone: "calendario", texto: `${folhasDaFrase(anterior)} ${varios(anterior, "somou", "somaram")} em ${antes}: só a tarja “referente ao mês anterior”` });
  else if (veio.length && posterior.length) notas.push({ icone: "calendario", texto: comONome });
  notas.push({ icone: "banco", texto: `As contas: 60% para a Geral e 40% para o centro de custo de ${x.congregacao}; o retido não entra no relatório` });
  if (x.total <= 1) notas.push({ icone: "qr", texto: "Uma folha: a lista, as contas, as 3 assinaturas e o QR" });
  else if (x.total >= 3) notas.push({ icone: "qr", texto: `Cada folha com o seu QR e o “folha 1 de ${x.total}”; assinam o Tesoureiro Geral, a tesouraria local e o dirigente` });
  else notas.push({ icone: "qr", texto: `Cada folha tem o seu QR, o seu código e o “folha 1 de ${x.total}”` }, { icone: "lapis", texto: "Assinam o Tesoureiro Geral, a tesouraria local e o dirigente" });
  return notas;
}
