// Os centros de custo dos departamentos e das secretarias (issue #86, aprovado por ele em 03/12/2026): o painel do mês (o r21-tesouro, opção 1), o
// livro de cada centro (o extrato do r27) e o cartão de lançar a entrada ou a saída (o do r21-caixa, passo 3), com o cartão do motivo para estornar.
// O dinheiro está todo na conta geral; o livro separa quanto é de cada departamento e secretaria. Só a Tesouraria Geral e o Conselho Fiscal veem; só
// a Geral lança. Os pedidos ao servidor e os textos como a tela escreve; o servidor confere tudo de novo (a regra pura em api/shared/finCentros.js).
import { pedir, qs } from "../comum/api";
import type { Comprovante } from "./caixa";
import type { CategoriaEntrada, CentroDepartamento, LinhaLivroCentro, LivroCentro, MovimentoDoMes, PainelDepartamentos, TipoDoCentro, TipoMovimentoCentro } from "./tipos";
import { diaComSemana, reais } from "./lancamentos";
import { dm } from "./saldos";

const BASE = "/financeiro/centros-custo";
export type TipoDoLancamento = "ENTRADA" | "SAIDA";
export const POR_PAGINA = 40;
/** os tipos da entrada, para o livro aberto sem passar pelo painel (o painel traz os mesmos do servidor, api/shared/finCentros.js) */
export const CATEGORIAS_DA_ENTRADA: readonly { readonly chave: CategoriaEntrada; readonly nome: string }[] = [
  { chave: "OFERTA_CULTO", nome: "Oferta de culto" }, { chave: "MENSALIDADES", nome: "Mensalidades" }, { chave: "OUTRA", nome: "Outra entrada" }];

/** o painel do mês: as 20 entradas e as 20 saídas mais novas; com "todas", todas as do mês (M5 do portão: o "Ver todas") */
export const lerPainelDepartamentos = (todas = false) => pedir<PainelDepartamentos & { sucesso: true }>(`${BASE}/departamentos${todas ? "?todas=1" : ""}`);
/** o livro de um centro: sem página, a última (a de agora) */
export const lerLivroDoCentro = (centro: number, pagina: number | null) =>
  pedir<LivroCentro & { sucesso: true }>(`${BASE}/livro${qs(pagina === null ? { centro } : { centro, pagina })}`);
export const lancarNoCentro = (tipo: TipoDoLancamento, d: { readonly centro: number; readonly dia: string; readonly categoria: CategoriaEntrada | null;
  readonly valor: string; readonly descricao: string; readonly comprovante: Comprovante | null }) =>
  pedir<{ sucesso: true; id: number; mensagem: string }>(`${BASE}/${tipo === "ENTRADA" ? "entrada" : "saida"}`, { metodo: "POST", corpo: {
    centro: d.centro, dia: d.dia, valor: d.valor, descricao: d.descricao, ...(tipo === "ENTRADA" ? { categoria: d.categoria } : {}),
    ...(d.comprovante ? { comprovante: { tipo: d.comprovante.tipo, base64: d.comprovante.base64, nome: d.comprovante.nome } } : {}) } });
export const estornarNoCentro = (movimento: number, motivo: string) =>
  pedir<{ sucesso: true; id: number; mensagem: string }>(`${BASE}/estornar`, { metodo: "POST", corpo: { movimento, motivo } });
export const lerComprovanteDoMovimento = (id: number) => pedir<{ sucesso: true; url: string; tipo: string }>(`${BASE}/comprovante-movimento${qs({ id })}`);

/** a linha de baixo do título: "sexta, 15/01/2027, às 16h40 · os centros de custo dos departamentos e das secretarias" */
export const subDoTituloDepartamentos = (hoje: string, hora: string): string =>
  `${diaComSemana(hoje)}, às ${hora} · os centros de custo dos departamentos e das secretarias`;

/** o ícone de cada centro, pela sigla da linha de baixo ("UMADESPA · departamento"; a Ação Social, "Ação da Fé · secretaria"); o que não está na lista, as pessoas */
const ICONES: Readonly<Record<string, string>> = { UCADESPA: "crianca", UMADESPA: "broto", USADESPA: "coracao", UHADESPA: "pessoa", SEMIADESPA: "globo",
  "Ação da Fé": "maos", EBD: "livro", FAMILIA: "casas" };
export function iconeDoCentro(sub: string): string {
  const sigla = sub.split(" · ")[0] ?? "";
  return Object.prototype.hasOwnProperty.call(ICONES, sigla) ? (ICONES[sigla] ?? "pessoas") : "pessoas";
}

/** a barra de cada centro (como a do tesouro): a parte dele no que está nos centros, em %, no mínimo 3; o negativo e o zero, só o mínimo */
export function barrasDosCentros(centros: readonly Pick<CentroDepartamento, "id" | "saldo">[]): number[] {
  const tot = centros.reduce((t, x) => t + Math.max(0, x.saldo), 0);
  return centros.map((x) => (tot > 0 && x.saldo > 0 ? Math.max(3, Math.round((x.saldo / tot) * 1000) / 10) : 3));
}

/** "+ 300,00", "− 4.000,00"; o saldo de abertura positivo sem sinal ("3.400,50"), como a 1ª linha do extrato do r27 */
export function valorComSinal(v: number, tipo: TipoMovimentoCentro): string {
  if (v < 0) return `− ${reais(-v)}`;
  return tipo === "ABERTURA" ? reais(v) : `+ ${reais(v)}`;
}
/** a cor do valor: entra (verde), sai (vermelho); o saldo de abertura positivo fica sem cor */
export const tomDoValor = (v: number, tipo: TipoMovimentoCentro): "" | "entra" | "sai" => (v < 0 ? "sai" : v > 0 && tipo !== "ABERTURA" ? "entra" : "");

/** o aviso debaixo da lista do mês quando há mais do que as que aparecem (o botão "Ver todas" vem junto): "As 20 mais novas de 35." */
export const avisoDaLista = (aparecem: number, total: number): string => (total > aparecem ? `As ${aparecem} mais novas de ${total}.` : "");

/** uma entrada do mês na lista: o tipo, de quem, o dia e a descrição */
export function linhaDaEntrada(m: MovimentoDoMes): { titulo: string; sub: string; valor: string; estornado: boolean } {
  return { titulo: m.titulo, sub: [m.centroNome, dm(m.dia), m.sub].filter(Boolean).join(" · "), valor: valorComSinal(m.valor, "ENTRADA"), estornado: m.estornado };
}
/** uma saída do mês na lista: o que foi pago, de quem e o dia */
export function linhaDaSaida(m: MovimentoDoMes): { titulo: string; sub: string; valor: string; estornado: boolean } {
  return { titulo: m.titulo, sub: `${m.centroNome} · ${dm(m.dia)}`, valor: valorComSinal(m.valor, "SAIDA"), estornado: m.estornado };
}

/** a caixa do saldo do centro no alto do livro, como a "É dela, na Geral" do extrato do r27: de quem é e o que a Geral não faz com ele */
export const rotuloDoSaldoDoCentro = (tipo: TipoDoCentro): string => (tipo === "SECRETARIA" ? "É da secretaria, na Geral" : "É do departamento, na Geral");
export const subDoSaldoDoCentro = (celular: boolean): string => (celular ? "a Geral não gasta" : "a Geral não pode gastar");

/** a linha de baixo de cada linha do livro: o dia (só no celular, onde a coluna Dia some), a descrição e "estornada", só o que tem */
export const subDaLinhaDoLivro = (x: Pick<LinhaLivroCentro, "dia" | "sub" | "estornado">, celular: boolean): string =>
  [celular ? dm(x.dia) : "", x.sub, x.estornado ? "estornada" : ""].filter(Boolean).join(" · ");

/** o rodapé das páginas do livro: "41 a 46 de 46 linhas" */
export function quantasLinhas(x: { readonly pagina: number; readonly paginas: number; readonly total: number; readonly porPagina: number }): string {
  if (!x.total) return "nenhuma linha ainda";
  if (x.paginas <= 1) return `${x.total} ${x.total === 1 ? "linha" : "linhas"}`;
  const ini = (x.pagina - 1) * x.porPagina + 1;
  return `${ini} a ${Math.min(x.total, x.pagina * x.porPagina)} de ${x.total} linhas`;
}

/** a nota debaixo do livro: o negativo, o centro fechado e o livro ainda vazio (o saldo de abertura zero não entra no livro: a 1ª linha é o 1º lançamento) */
export function notaDoCentro(x: { readonly saldo: number; readonly ativo: boolean; readonly total: number }): string {
  if (!x.ativo) return "Este centro está fechado: o livro fica, e não recebe lançamento.";
  if (!x.total) return "Nada no livro ainda: o saldo de abertura entra quando o Conselho Fiscal confirmar (se era zero, o livro começa no 1º lançamento).";
  return x.saldo < 0 ? "O livro está negativo: o departamento gastou mais do que tinha na conta geral." : "";
}

/** o cartão de lançar: o título, o botão, a descrição e a foto (obrigatória só na saída) */
export const tituloDoCartao = (tipo: TipoDoLancamento, nome: string): string => `${tipo === "ENTRADA" ? "Lançar uma entrada" : "Lançar uma saída"}: ${nome}`;
export const botaoDoCartao = (tipo: TipoDoLancamento): string => (tipo === "ENTRADA" ? "Lançar a entrada" : "Lançar a saída");
export const rotuloDaDescricao = (tipo: TipoDoLancamento, categoria: CategoriaEntrada | null): { rotulo: string; obrig: boolean } =>
  tipo === "SAIDA" ? { rotulo: "O que foi pago", obrig: true } : { rotulo: "De onde veio", obrig: categoria === "OUTRA" };
export const precisaDaFoto = (tipo: TipoDoLancamento): boolean => tipo === "SAIDA";
export const dicaDaFoto = (tipo: TipoDoLancamento): string =>
  tipo === "SAIDA" ? "Tirar ou escolher a foto da nota ou do recibo" : "Anexar o comprovante, se tiver (foto ou PDF)";

/** a linha que vai ser estornada, como o cartão do motivo mostra, e o que o estorno faz no livro */
export function linhaParaEstornar(l: Pick<LinhaLivroCentro, "id" | "dia" | "tipo" | "titulo" | "sub" | "valor">): { titulo: string; sub: string; valor: string; volta: string } {
  return { titulo: l.titulo, sub: [dm(l.dia), l.sub].filter(Boolean).join(" · "), valor: valorComSinal(l.valor, l.tipo),
    volta: l.valor < 0 ? `Volta ao livro: + ${reais(-l.valor)}` : `Sai do livro: − ${reais(l.valor)}` };
}
