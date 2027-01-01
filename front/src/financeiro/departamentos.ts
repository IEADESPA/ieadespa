// Os centros de custo dos departamentos e das secretarias (issue #86, aprovado por ele em 03/12/2026): o painel do mês (o r21-tesouro, opção 1), o
// livro de cada centro (o extrato do r27) e o cartão de lançar a entrada ou a saída (o do r21-caixa, passo 3), com o cartão do motivo para estornar.
// O dinheiro está todo na conta geral; o livro separa quanto é de cada departamento e secretaria. Só a Tesouraria Geral e o Conselho Fiscal veem; só
// a Geral lança. Os pedidos ao servidor e os textos como a tela escreve; o servidor confere tudo de novo (a regra pura em api/shared/finCentros.js).
import { pedir, qs } from "../comum/api";
import type { Comprovante } from "./caixa";
import type { CategoriaEntrada, CentroDepartamento, LinhaLivroCentro, LivroCentro, MovimentoDoMes, PainelDepartamentos, SaldoAnterior, TipoDoCentro, TipoMovimentoCentro } from "./tipos";
import { diaComSemana, reais } from "./lancamentos";
import { dm, saldoTexto } from "./saldos";

const BASE = "/financeiro/centros-custo";
export type TipoDoLancamento = "ENTRADA" | "SAIDA";
export const POR_PAGINA = 40;
/** os tipos da entrada, para o livro aberto sem passar pelo painel (o painel traz os mesmos do servidor, api/shared/finCentros.js) */
export const CATEGORIAS_DA_ENTRADA: readonly { readonly chave: CategoriaEntrada; readonly nome: string }[] = [
  { chave: "OFERTA_CULTO", nome: "Oferta de culto" }, { chave: "MENSALIDADES", nome: "Mensalidades" }, { chave: "OUTRA", nome: "Outra entrada" },
  { chave: "ANTERIOR", nome: "Saldo anterior" }];
/** no tesouro e no caixa da congregação (#339), só a "outra" e o saldo anterior: o resto passa pela folha, pelo repasse e pelo rateio */
const CATEGORIAS_DA_GERAL = CATEGORIAS_DA_ENTRADA.filter((x) => x.chave === "OUTRA" || x.chave === "ANTERIOR");

/** o painel do mês: as 20 entradas e as 20 saídas mais novas; com "todas", todas as do mês (M5 do portão: o "Ver todas") */
export const lerPainelDepartamentos = (todas = false) => pedir<PainelDepartamentos & { sucesso: true }>(`${BASE}/departamentos${todas ? "?todas=1" : ""}`);
/** o livro de um centro: sem página, a última (a de agora). `base`: o endereço do conjunto (os departamentos ou o tesouro, LIVROS) */
export const lerLivroDoCentro = (centro: number, pagina: number | null, base = BASE) =>
  pedir<LivroCentro & { sucesso: true }>(`${base}/livro${qs(pagina === null ? { centro } : { centro, pagina })}`);
export const lancarNoCentro = (tipo: TipoDoLancamento, d: { readonly centro: number; readonly dia: string; readonly categoria: CategoriaEntrada | null;
  readonly valor: string; readonly descricao: string; readonly comprovante: Comprovante | null }, base = BASE) =>
  pedir<{ sucesso: true; id: number; mensagem: string }>(`${base}/${tipo === "ENTRADA" ? "entrada" : "saida"}`, { metodo: "POST", corpo: {
    centro: d.centro, dia: d.dia, valor: d.valor, descricao: d.descricao, ...(tipo === "ENTRADA" ? { categoria: d.categoria } : {}),
    ...(d.comprovante ? { comprovante: { tipo: d.comprovante.tipo, base64: d.comprovante.base64, nome: d.comprovante.nome } } : {}) } });
export const estornarNoCentro = (movimento: number, motivo: string, base = BASE) =>
  pedir<{ sucesso: true; id: number; mensagem: string }>(`${base}/estornar`, { metodo: "POST", corpo: { movimento, motivo } });
export const lerComprovanteDoMovimento = (id: number, base = BASE) =>
  pedir<{ sucesso: true; url: string; tipo: string }>(`${base}/comprovante-movimento${qs({ id })}`);

/** o cartão de lançar e o de estornar (partes/LancarNoCentro.svelte e partes/EstornarNoCentro.svelte) servem aos departamentos e às secretarias (#86),
 *  aos 3 centros do tesouro (parte 9, #126) e ao caixa das congregações (#339): o endereço no servidor, o que se lança e os textos */
export type ConjuntoDoCartao = "departamentos" | "tesouro" | "congregacoes";
export interface CartaoDoConjunto {
  readonly base: string; readonly tipos: readonly TipoDoLancamento[]; readonly categorias: typeof CATEGORIAS_DA_ENTRADA;
  readonly exemploDaEntrada: string; readonly exemploDaSaida: string; readonly exemploDoMotivo: string;
}
export const CARTOES: Readonly<Record<ConjuntoDoCartao, CartaoDoConjunto>> = {
  departamentos: { base: BASE, tipos: ["ENTRADA", "SAIDA"], categorias: CATEGORIAS_DA_ENTRADA, exemploDaEntrada: "o culto de sábado, as mensalidades de janeiro",
    exemploDaSaida: "o aluguel do ônibus do congresso", exemploDoMotivo: "lançada em dobro; a nota era de outro departamento" },
  tesouro: { base: "/financeiro/tesouro", tipos: ["ENTRADA", "SAIDA"], categorias: CATEGORIAS_DA_GERAL, exemploDaEntrada: "uma doação, a venda de um bem",
    exemploDaSaida: "a energia da Sede administrativa", exemploDoMotivo: "lançada em dobro; a nota era de outro centro de custo" },
  congregacoes: { base: "/financeiro/saldo-congregacoes", tipos: ["ENTRADA"], categorias: CATEGORIAS_DA_GERAL, exemploDaEntrada: "uma doação, a venda de um bem",
    exemploDaSaida: "", exemploDoMotivo: "lançada em dobro; era de outra congregação" }
};
/** a nota debaixo do botão de lançar; a da congregação diz o que a entrada não mexe */
export const notaDoCartao = (conjunto: ConjuntoDoCartao, nome: string): string => (conjunto === "congregacoes"
  ? `Entra inteira no caixa de ${nome}, na conta geral. Não vai para a folha de recibo, para o relatório do mês nem para a divisão 60/40. Um erro se corrige com estorno, com o motivo.`
  : `Lança na conta geral, no livro de ${nome}. Um erro se corrige com estorno, com o motivo.`);
/** o valor de um aviso, sem quebrar no meio da linha */
const inteiroNaLinha = (v: number): string => saldoTexto(v).replace(/ /g, "\u00a0");
/** o aviso de que o centro já tem um saldo anterior (não trava: pode haver outro de verdade) */
export const avisoDoAnterior = (a: SaldoAnterior | null, categoria: CategoriaEntrada | null): string =>
  (a && categoria === "ANTERIOR" ? `Já há um saldo anterior aqui: ${inteiroNaLinha(a.valor)}, em ${dm(a.dia)}. Confira antes de lançar outro.` : "");
/** "Outra entrada" escrita "Saldo anterior" entra como saldo anterior: a mesma regra do servidor (ehSaldoAnterior, api/shared/finCentros.js) */
const LIGA = "(?: (?:de|do|da|dos|das|em|no|na|o|a|que|tinha|havia|ficou|sobrou|caixa|conta|ano|mes|fim|final|dia|igreja|congregacao))*";
const DE_ANTES = "(?:anterior|anteriores|inicial|iniciais|abertura|dezembro|2026|passado|31 12)";
const RX_SALDO_ANTERIOR = new RegExp(`(?:^| )saldos?${LIGA} ${DE_ANTES}(?: |$)|(?:^| )${DE_ANTES}${LIGA} saldos?${LIGA}$`);
const RX_DEVOLUCAO = /(?:^| )(?:devol|reembols)/;
const falaEmSaldoAnterior = (texto: string): boolean => {
  const t = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/saldo(?=anterior|inicial)/, "saldo ").trim();
  return RX_SALDO_ANTERIOR.test(t) && !RX_DEVOLUCAO.test(t);
};
export const tipoQueVale = (categoria: CategoriaEntrada | null, descricao: string): CategoriaEntrada | null =>
  (categoria === "OUTRA" && falaEmSaldoAnterior(descricao) ? "ANTERIOR" : categoria);
export const VAI_COMO_ANTERIOR = "Vai entrar como saldo anterior: não conta como receita.";
/** o estorno que deixa o centro no vermelho: avisa antes, não trava */
export const avisoDoEstorno = (saldo: number, valor: number): string =>
  (valor > 0 && saldo - valor < 0 ? `Com o estorno, o saldo fica negativo: ${inteiroNaLinha(saldo - valor)}. Confira antes.` : "");

/** o que a pessoa já digitou no cartão de lançar: fica com a tela, para não se perder ao abrir o estorno ou ao voltar ao livro */
export interface RascunhoDoCartao { tipo: TipoDoLancamento; categoria: CategoriaEntrada | null; valor: string; dia: string; descricao: string; comprovante: Comprovante | null }
export const rascunhoNovo = (dia = ""): RascunhoDoCartao => ({ tipo: "ENTRADA", categoria: null, valor: "", dia, descricao: "", comprovante: null });

/** a tela do livro (telas/Departamentos.svelte), com os departamentos ou com o tesouro: o título no celular, o botão de voltar ao painel e os textos */
export type ConjuntoDoLivro = Exclude<ConjuntoDoCartao, "congregacoes">;
export interface LivroDoConjunto { readonly base: string; readonly tituloCelular: string; readonly voltar: string; readonly botaoCelular: string; readonly naoLanca: string }
export const LIVROS: Readonly<Record<ConjuntoDoLivro, LivroDoConjunto>> = {
  departamentos: { base: BASE, tituloCelular: "Deptos. e secretarias", voltar: "Todos os departamentos", botaoCelular: "Lançar uma entrada ou uma saída",
    naoLanca: "Quem lança no livro dos departamentos e das secretarias é a Tesouraria Geral. O Conselho Fiscal confere." },
  tesouro: { base: "/financeiro/tesouro", tituloCelular: "Situação do tesouro", voltar: "Situação do tesouro", botaoCelular: "Lançar uma entrada ou uma saída",
    naoLanca: "Quem lança no tesouro é a Tesouraria Geral. O Conselho Fiscal confere." }
};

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
export const rotuloDoSaldoDoCentro = (tipo: TipoDoCentro): string =>
  (tipo === "GERAL" ? "O saldo do centro de custo" : tipo === "SECRETARIA" ? "É da secretaria, na Geral" : "É do departamento, na Geral");
/** o centro do tesouro é da própria Geral: só diz onde está o dinheiro */
export const subDoSaldoDoCentro = (celular: boolean, tipo: TipoDoCentro = "DEPARTAMENTO"): string =>
  (tipo === "GERAL" ? "na conta geral" : celular ? "a Geral não gasta" : "a Geral não pode gastar");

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

/** a nota debaixo do livro: o negativo, o centro fechado e o livro ainda vazio (a 1ª linha é o 1º lançamento) */
export function notaDoCentro(x: { readonly saldo: number; readonly ativo: boolean; readonly total: number }): string {
  if (!x.ativo) return "Este centro está fechado: o livro fica, e não recebe lançamento.";
  if (!x.total) return "Nada no livro ainda: ele começa no primeiro lançamento.";
  return x.saldo < 0 ? "O livro está negativo: o departamento gastou mais do que tinha na conta geral." : "";
}

/** o cartão de lançar: o título, o botão, a descrição e a foto (obrigatória só na saída) */
export const tituloDoCartao = (tipo: TipoDoLancamento, nome: string): string => `${tipo === "ENTRADA" ? "Lançar uma entrada" : "Lançar uma saída"}: ${nome}`;
export const botaoDoCartao = (tipo: TipoDoLancamento): string => (tipo === "ENTRADA" ? "Lançar a entrada" : "Lançar a saída");
/** null: o saldo anterior já diz o que é, e a tela não pergunta de onde veio (#339) */
export const rotuloDaDescricao = (tipo: TipoDoLancamento, categoria: CategoriaEntrada | null): { rotulo: string; obrig: boolean } | null =>
  tipo === "SAIDA" ? { rotulo: "O que foi pago", obrig: true } : categoria === "ANTERIOR" ? null : { rotulo: "De onde veio", obrig: categoria === "OUTRA" };
export const precisaDaFoto = (tipo: TipoDoLancamento): boolean => tipo === "SAIDA";
export const dicaDaFoto = (tipo: TipoDoLancamento): string =>
  tipo === "SAIDA" ? "Tirar ou escolher a foto da nota ou do recibo" : "Anexar o comprovante, se tiver (foto ou PDF)";

/** a linha que vai ser estornada, como o cartão do motivo mostra, e o que o estorno faz no livro */
export function linhaParaEstornar(l: Pick<LinhaLivroCentro, "id" | "dia" | "tipo" | "titulo" | "sub" | "valor">): { titulo: string; sub: string; valor: string; volta: string } {
  return { titulo: l.titulo, sub: [dm(l.dia), l.sub].filter(Boolean).join(" · "), valor: valorComSinal(l.valor, l.tipo),
    volta: l.valor < 0 ? `Volta ao livro: + ${reais(-l.valor)}` : `Sai do livro: − ${reais(l.valor)}` };
}
