// A PONTE entre a casca (o JavaScript de hoje, app/modulos/casca.js) e as telas Svelte. A casca monta este objeto e o entrega ao
// módulo quando a pessoa entra nele (abrirModuloSvelte). Nada aqui lê variável global solta: tudo o que a tela usa da casca passa por aqui.

/** Quem está vendo: a sessão aberta na casca (o servidor confere tudo de novo; isto só escolhe o que mostrar). */
export interface Sessao {
  readonly matricula: string;
  readonly nome: string;
  readonly permissoes: readonly string[];
  /** a sessão é da Secretaria Geral (nível geral) */
  readonly geral: boolean;
  /** em quais permissões a sessão é do nível geral (o conselheiro é geral só no Conselho Fiscal); null na sessão aberta antes de o servidor mandar a lista */
  readonly permissoesGerais: readonly string[] | null;
  /** "GLOBAL", "AREA", "CONGREGACAO"... ou null para o membro */
  readonly nivel: string | null;
  /** o nível do cargo que dá o Financeiro (o `nivel` é o mais alto de todos os cargos); null sem o Financeiro ou na sessão antiga */
  readonly nivelFinanceiro: string | null;
  /** a congregação da pessoa logada, quando a casca já sabe */
  readonly congregacao: string | null;
}

/** Uma parte do caminho do topo: o rótulo e, se clicável, o que abrir. */
export interface ParteTrilha {
  readonly rotulo: string;
  readonly ir?: () => void;
  /** a pessoa já está neste lugar (a primeira tela do módulo): o ← do tablet não volta para ele (#319) */
  readonly aqui?: boolean;
}

export type TipoAviso = "sucesso" | "erro";

export interface Ponte {
  readonly apiBase: string;
  /** o fetch autenticado da casca (fetchProtegido): põe o token, trata 401/403/428 e a falta de rede */
  pedir(url: string, opcoes?: RequestInit): Promise<Response>;
  sessao(): Sessao;
  /** os desenhos dos ícones de traço da casca (ICONES_CASCA): as MESMAS formas, de uma fonte só */
  readonly icones: Readonly<Record<string, string>>;
  avisar(texto: string, tipo?: TipoAviso): void;
  /** o caminho na barra do topo ("Membros › Pessoas › Ana"), o título do topo no celular e o ← das telas internas */
  trilha(partes: readonly ParteTrilha[], tituloCelular: string, voltar: (() => void) | null): void;
  /** volta ao menu principal (sai do módulo) */
  sairDoModulo(): void;
  /** abre uma parte do Meu Painel da casca */
  irMeuPainel(sub: ParteMeuPainel): void;
  /** abre o módulo Membros já numa tela (a rota é conferida na chegada: membros.ts, lerRota) */
  abrirMembros(rota: unknown): void;
  /** abre a Estrutura já num lugar (a ficha da congregação, a área); a rota é conferida na chegada. Opcional: a casca antiga não tem, e a tela avisa o caminho */
  abrirEstrutura?(rota: unknown): void;
  /** no celular, fecha a gaveta do menu (☰) depois de escolher uma função */
  fecharGavetaCelular(): void;
  /** abre uma aba da casca fora do módulo: "orgaos" (o aviso das cadeiras antigas da Geral) ou "estrutura" (das abas antigas de volta às telas novas).
   * Opcional: a casca antiga não tem, e a tela avisa o caminho */
  abrirAba?(aba: "orgaos" | "estrutura"): void;
  /** o texto de "quem está vendo" no cabeçalho do módulo, no menu da esquerda */
  escopoDoModulo(texto: string): void;
  /** F4: abre "o meu termo de posse" (a tela do módulo Estrutura) dentro da Minha vida. Opcional: a casca antiga não tem, e o cartão não aparece */
  abrirMeuTermo?(termoId: number): void;
  /** F6d: abre "o meu acesso no sistema" (a tela do módulo Estrutura) dentro da Minha vida. Opcional: a casca antiga não tem, e o cartão não aparece */
  abrirMeuAcesso?(): void;
  /** F5: a MESMA sessão reassinada com o crachá novo (o aceite do termo liga o acesso do cargo): a casca troca o crachá, o cartão e o menu sem sair da
   * tela. Opcional: a casca antiga não tem, e o acesso chega na próxima entrada */
  sessaoNova?(entrada: unknown): void;
  /** depois da saída do rol: guarda a sessão nova, que só abre as cartas, e abre "Minhas cartas" (a casca só das cartas). Opcional: a casca antiga não
   *  tem, e a tela pede para entrar de novo */
  entrarSoNasCartas?(token: string): void;
}

/** as partes do Meu Painel que as telas Svelte abrem */
export type ParteMeuPainel = "perfil" | "minhavida" | "credencial" | "minhaformacao";

let atual: Ponte | null = null;
const METODOS: readonly (keyof Ponte)[] = ["pedir", "sessao", "avisar", "trilha", "sairDoModulo", "irMeuPainel", "abrirMembros", "fecharGavetaCelular", "escopoDoModulo"];
/** a casca é JavaScript (o TypeScript não a vê): a ponte é conferida quando chega, e uma ponte incompleta falha AQUI, com o nome do que falta */
export function guardarPonte(p: unknown): asserts p is Ponte {
  const o = p as Record<string, unknown> | null;
  const faltam = !o || typeof o !== "object" ? ["a ponte inteira"]
    : [...METODOS.filter((m) => typeof o[m] !== "function"), ...(typeof o.apiBase !== "string" ? ["apiBase"] : []), ...(!o.icones || typeof o.icones !== "object" ? ["icones"] : [])];
  if (faltam.length) throw new Error(`A ponte da casca veio incompleta: ${faltam.join(", ")}.`);
  atual = p as Ponte;
}
export function ponte(): Ponte {
  if (!atual) throw new Error("A ponte da casca não foi entregue ao módulo.");
  return atual;
}
