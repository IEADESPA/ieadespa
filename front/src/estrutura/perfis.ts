// Os textos fixos da tela "O perfil de cada cargo" (r36-perfis). O módulo dado ao cargo já traz as funções do NÍVEL do cargo: a tela mostra essas
// funções só para ler (do desenho aprovado de cada módulo), e o que o cargo não vê do mesmo módulo em outro nível.
import type { ModuloDoPerfil, NivelDoCargo } from "./tipos";

export const MODULOS: readonly { readonly chave: ModuloDoPerfil; readonly nome: string }[] = [
  { chave: "membros", nome: "Membros" }, { chave: "financeiro", nome: "Financeiro" }, { chave: "estrutura", nome: "Estrutura" },
  { chave: "deptos", nome: "Departamentos" }
];
/** as despesas da congregação (#137, a resposta de 18/12/2026): uma chave própria, que não abre o Financeiro; "despesas" cadastra, "despesas_ver" só vê */
export type DespesasDoPerfil = Extract<ModuloDoPerfil, "despesas" | "despesas_ver">;
export const DESPESAS: readonly { readonly valor: DespesasDoPerfil; readonly rotulo: string }[] = [
  { valor: "despesas", rotulo: "Cadastra e acompanha" }, { valor: "despesas_ver", rotulo: "Só vê" }
];
/** o Financeiro do cargo da área (#330, 30/12/2026): o módulo inteiro ou só os totais de cada congregação (o pastor de área); nunca os dois */
export type FinanceiroDoPerfil = Extract<ModuloDoPerfil, "financeiro" | "fin_totais">;
export const FINANCEIRO: readonly { readonly valor: FinanceiroDoPerfil; readonly rotulo: string }[] = [
  { valor: "financeiro", rotulo: "Entra inteiro" }, { valor: "fin_totais", rotulo: "Só os totais" }
];
export const financeiroDe = (lista: readonly ModuloDoPerfil[]): FinanceiroDoPerfil | null =>
  lista.includes("financeiro") ? "financeiro" : lista.includes("fin_totais") ? "fin_totais" : null;
/** a ordem da tela e do servidor: os três módulos, só os totais e as despesas */
export const ORDEM: readonly ModuloDoPerfil[] = [...MODULOS.map((m) => m.chave), "fin_totais", "despesas", "despesas_ver"];
export const despesasDe = (lista: readonly ModuloDoPerfil[]): DespesasDoPerfil | null =>
  lista.includes("despesas") ? "despesas" : lista.includes("despesas_ver") ? "despesas_ver" : null;
export const nomeDoModulo = (m: ModuloDoPerfil): string => (m === "despesas" || m === "despesas_ver" ? "Despesas" : m === "fin_totais" ? "Financeiro" : MODULOS.find((x) => x.chave === m)?.nome ?? m);

/** "na congregação", "na área", "na Geral" */
export const NO_NIVEL: Record<NivelDoCargo, string> = { CONGREGACAO: "na congregação", AREA: "na área", GERAL: "na Geral" };
export const ROTULO_DO_GRUPO: Record<NivelDoCargo, string> = { CONGREGACAO: "Na congregação", AREA: "Na área", GERAL: "Na Geral" };
export const ALCANCE: Record<NivelDoCargo, string> = {
  CONGREGACAO: "só a congregação do cargo", AREA: "as congregações da área do cargo", GERAL: "a igreja toda"
};

/** as funções de cada módulo em cada nível, só para ler */
const FUNCOES: Record<ModuloDoPerfil, Record<NivelDoCargo, readonly string[]>> = {
  financeiro: {
    CONGREGACAO: ["Lançar os dízimos e as ofertas (as folhas do bloco)", "Ligar o dízimo digital a um recibo", "Lançar as saídas da congregação", "Mandar o repasse à Geral",
      "O mural dos dizimistas", "Os relatórios da congregação", "Para onde foram os 60% da congregação"],
    AREA: ["Acompanhar os repasses das congregações da área", "Os relatórios da área", "Para onde foram os 60% da área", "O mural das congregações da área"],
    GERAL: ["Receber o repasse e dar o recibo", "O caixa único (espécie e Pix)", "O extrato da Cora", "O rateio dos 60% da Geral", "O Tesouro Geral e a Convenção",
      "Os centros de custo", "Quanto cada congregação tem na Geral", "Os blocos da gráfica", "O contador (o ano numa linha)",
      "Os relatórios da igreja toda"]
  },
  // só nos cargos da área: nenhum nome e nenhum valor de uma pessoa só
  fin_totais: { CONGREGACAO: [], AREA: ["Quanto entrou no mês em cada congregação da área", "Quanto saiu no mês em cada congregação da área", "O total da área no mês"], GERAL: [] },
  // as despesas não entram no cargo da Geral (a Tesouraria Geral aceita e paga pelo Financeiro)
  despesas: {
    CONGREGACAO: ["Cadastrar a despesa (a luz, a água, o aluguel)", "A foto da nota ou do boleto, que pode vir depois", "Conferir a que repete todo mês",
      "Acompanhar as despesas e o caixa da congregação"],
    AREA: ["Cadastrar a despesa em nome de uma congregação da área", "Conferir a que repete todo mês", "Acompanhar as despesas das congregações da área"],
    GERAL: []
  },
  despesas_ver: {
    CONGREGACAO: ["As despesas da congregação, só para ler", "O caixa da congregação, só para ler"],
    AREA: ["As despesas das congregações da área, só para ler"],
    GERAL: []
  },
  membros: {
    CONGREGACAO: ["As fichas da congregação", "A fila de cadastros", "As cartas e as saídas", "As carteirinhas", "As listas e os aniversariantes"],
    AREA: ["As fichas das congregações da área", "Os pedidos que sobem para a área", "As listas e os números da área"],
    GERAL: ["As fichas da igreja toda", "A fila de cadastros de todas", "As cartas e as saídas de todas", "Juntar cadastros repetidos", "As carteirinhas (os modelos)",
      "As listas e os números da igreja toda"]
  },
  estrutura: {
    CONGREGACAO: ["A ficha da congregação", "Os cultos e os pontos de culto", "A diretoria e os cargos", "Os termos de posse da congregação"],
    AREA: ["A ficha da área", "As congregações da área", "Pôr o dirigente", "Os acessos dos cargos da área"],
    GERAL: ["A agenda padrão", "Os modelos do termo", "Os perfis de acesso", "As áreas e os números", "Os bairros da cidade", "Os termos para assinar"]
  },
  // os relatórios dos departamentos e das secretarias (#194); o cargo de um departamento só alcança o dele
  deptos: {
    CONGREGACAO: ["Preencher e enviar o relatório do mês", "A foto do comprovante", "O painel e os resultados da congregação", "O líder do departamento: só o dele"],
    AREA: ["O painel e os resultados da área", "O líder de área do departamento: conferir e corrigir, só o dele"],
    GERAL: ["Conferir, aceitar ou devolver os relatórios", "Os campos, o rateio e os prazos", "O painel e os resultados da igreja toda"]
  }
};
/** o líder geral de um departamento (#194) tem o papel próprio: só o departamento dele, e quem aceita é a Secretaria Geral */
const DO_LIDER_GERAL: readonly string[] = ["Confirmar ou corrigir os relatórios, só do departamento dele", "O painel e os resultados do departamento, na igreja toda"];
export const funcoesDoCargo = (m: ModuloDoPerfil, nivel: NivelDoCargo, papel: string | null): readonly string[] =>
  (m === "deptos" && papel === "Líder geral pela Estrutura" ? DO_LIDER_GERAL : FUNCOES[m][nivel]);

/** o nome do cargo no meio da frase: "pastor de área"; o do departamento guarda o nome dele: "líder local da UMADESPA" */
export function cargoEmMinusculas(nome: string): string {
  const m = /^(.+ (?:local|de área|geral) da )(.+)$/.exec(nome);
  return m ? (m[1] ?? "").toLowerCase() + (m[2] ?? "") : nome.toLowerCase();
}

/** a linha do que o cargo NÃO vê do dinheiro (o mesmo módulo, de outro nível). As três do desenho (o tesoureiro da congregação, o tesoureiro geral e o
 *  pastor de área); as outras três seguem o mesmo jeito. */
export function oQueNaoVe(nivel: NivelDoCargo, financeiro: FinanceiroDoPerfil | null, soVeOFinanceiro = false, papel: string | null = null): string {
  const comFinanceiro = financeiro === "financeiro";
  // o conselheiro (#242): confere as notas e vota no fechamento; não lança nem paga
  if (papel === "Conselho Fiscal" && soVeOFinanceiro) return "Do Financeiro, confere as notas e os fechamentos, e vota: não lança nem paga.";
  // o Secretário Geral (decisão de 09/12/2026): vê, sem mexer
  if (soVeOFinanceiro) return "Vê o Financeiro da igreja toda, só para ler: receber o repasse, o caixa único e o rateio são do tesoureiro geral.";
  if (nivel === "CONGREGACAO") return comFinanceiro
    ? "Do Financeiro da área e da Geral, não vê nada: o repasse recebido, o caixa único e o rateio são do tesoureiro geral."
    : "O Financeiro não entra: o dinheiro da congregação quem vê é o tesoureiro.";
  // o pastor de área (#330, decisão de 30/12/2026)
  if (financeiro === "fin_totais") return "Do Financeiro, vê só os totais: não vê quem deu, nem o valor de cada dízimo ou oferta, e não lança.";
  if (nivel === "AREA") return comFinanceiro
    ? "Do Financeiro da Geral, não vê nada: o caixa único e o rateio da Geral são do tesoureiro geral."
    : "O Financeiro não entra: o dinheiro da área quem vê é o tesoureiro da área.";
  return comFinanceiro
    ? "Vê o Financeiro da igreja toda. O lançar das folhas fica com cada congregação; aqui ele confere e recebe."
    : "O Financeiro não entra: o dinheiro da igreja toda quem vê é o tesoureiro geral.";
}

/** "Membros e Estrutura", "os 3 módulos", "Financeiro", "nenhum módulo"; com o que só vê: "Membros e Estrutura · vê o Financeiro" */
export function resumoDosModulos(lista: readonly ModuloDoPerfil[], soVe: readonly ModuloDoPerfil[] = []): string {
  const ve = lista.includes("fin_totais") ? " · os totais do Financeiro" : soVe.length ? ` · vê o ${soVe.map(nomeDoModulo).join(" e o ")}` : "";
  // as despesas vêm à parte: "Membros e Estrutura · as despesas", "Financeiro · vê as despesas", "só as despesas"
  const desp = despesasDe(lista);
  const tres = lista.filter((m) => MODULOS.some((x) => x.chave === m));
  if (!desp) return resumoSo(tres) + ve;
  const oQue = desp === "despesas" ? "as despesas" : "vê as despesas";
  return (tres.length ? `${resumoSo(tres)} · ${oQue}` : `só ${oQue}`) + ve;
}
function resumoSo(lista: readonly ModuloDoPerfil[]): string {
  if (!lista.length) return "nenhum módulo";
  if (lista.length === MODULOS.length) return `os ${MODULOS.length} módulos`;
  const nomes = lista.map(nomeDoModulo);
  return nomes.length === 1 ? nomes[0] ?? "" : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1] ?? ""}`;
}

/** "Tesoureiro (1º e 2º)" para o cargo de duas posições */
export const nomeNaLista = (nome: string, posicoes: number): string => (posicoes > 1 ? `${nome} (1º e 2º)` : nome);
export const pessoas = (n: number): string => (n === 0 ? "nenhuma pessoa" : n === 1 ? "1 pessoa" : `${n} pessoas`);
