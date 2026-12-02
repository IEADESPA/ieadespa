// Os tipos do módulo Estrutura (o que a rota api/Estrutura devolve).

export type Nivel = "local" | "area" | "geral";
export type Tom = "verm" | "ouro" | "verde";

export interface CongregacaoCurta {
  readonly id: number;
  readonly nome: string;
  readonly numero: number | null;
  readonly areaId: number | null;
  readonly areaNome: string | null;
}
export interface AreaCurta { readonly id: number; readonly nome: string; readonly congregacoes: number }

export interface Inicio {
  /** a data de hoje no servidor (Brasília), aaaa-mm-dd */
  readonly hoje: string;
  readonly nivel: Nivel;
  readonly escopo: string;
  readonly congregacoes: readonly CongregacaoCurta[];
  readonly areas: readonly AreaCurta[];
}

export interface LinhaDiretoria {
  readonly cargoId: number;
  readonly posicao: number;
  readonly rotulo: string;
  readonly cobrado: boolean;
  readonly vago: boolean;
  readonly membroId?: number;
  readonly nome?: string;
  readonly ate?: string;
  readonly vagoDesde?: string | null;
  readonly quemSaiu?: string | null;
  /** só nas linhas vagas: quem vê pode pôr alguém neste cargo (o "Preencher ›") */
  readonly podePreencher?: boolean;
}
export interface Diretoria { readonly linhas: readonly LinhaDiretoria[]; readonly vagos: number }

export interface PontoDeCulto {
  readonly id: number;
  readonly nome: string;
  readonly bairro: string | null;
  readonly diaSemana: number | null;
  readonly hora: string | null;
  readonly endereco: string | null;
  readonly responsavel: string | null;
}

export interface FichaCongregacao {
  readonly congregacao: {
    readonly id: number; readonly nome: string; readonly ativa: boolean; readonly numero: number | null;
    readonly area: { readonly id: number; readonly nome: string } | null;
    readonly abertaEm: string | null; readonly fundacaoAno: number | null; readonly conferidoEm: string | null;
    readonly endereco: string | null; readonly bairro: string | null; readonly cidade: string | null; readonly estado: string | null; readonly cep: string | null;
    readonly telefone: string | null; readonly site: string | null; readonly horariosTexto: string | null;
  };
  readonly ano: number;
  readonly diretoria: Diretoria;
  readonly pontos: readonly PontoDeCulto[];
  readonly pessoas: { readonly membros: number; readonly emComunhao: number; readonly congregados: number; readonly criancas: number };
}

export interface CongregacaoDaArea {
  readonly id: number; readonly nome: string; readonly numero: number | null; readonly dirigente: string | null; readonly vagos: number;
  readonly situacao: { readonly texto: string; readonly tom: Tom };
}
export interface FichaArea {
  readonly area: { readonly id: number; readonly nome: string; readonly ativa: boolean };
  readonly ano: number;
  readonly diretoria: Diretoria;
  readonly congregacoes: readonly CongregacaoDaArea[];
  readonly pontos: { readonly total: number; readonly congregacoes: number };
  readonly pessoas: { readonly membros: number; readonly congregados: number };
}

/** o cargo vago que o "Preencher ›" leva para o formulário (r32-posse) */
export type LugarDoCargo = "CONGREGACAO" | "AREA" | "GLOBAL";
export interface AlvoPosse {
  readonly cargoId: number;
  readonly posicao: number;
  readonly lugarTipo: LugarDoCargo;
  readonly lugarId: number | null;
  /** "1º tesoureiro", "Dirigente", "Secretário da área" */
  readonly rotulo: string;
  /** "Vila Nova", "Área 2" (a Geral: "a Geral") */
  readonly lugarNome: string;
  readonly vagoDesde: string | null;
}

/** quem pode tomar posse (GET estrutura/candidatos) */
export interface Candidato {
  readonly membroId: number;
  readonly nome: string;
  readonly matricula: number;
  readonly funcao: string;
  readonly congregacao: string | null;
  /** a admissão (aaaa-mm-dd), quando o cadastro tem */
  readonly membroDesde: string | null;
  readonly diasDeMembro: number | null;
  /** quem ainda não tem os 90 dias de membro: a data em que poderá (r35-perfis, a recusa); null para quem pode */
  readonly podeAPartirDe: string | null;
  /** a frase da recusa, a mesma do servidor no "Dar a posse" */
  readonly aindaNaoPode: string | null;
}
/** a resposta do "Dar a posse" (POST estrutura/mandatos) */
export interface PosseFeita {
  readonly mandatoId: number;
  readonly rotulo: string;
  readonly lugar: string;
  readonly nome: string;
  readonly inicio: string;
  readonly fim: string;
}
