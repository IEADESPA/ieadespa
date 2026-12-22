// O que o servidor manda (api/DepRelatorios/index.js). O dinheiro vem em centavos; nas correções da trilha, em reais.
export type Situacao = "RASCUNHO" | "NA_AREA" | "NA_GERAL" | "NA_SECRETARIA" | "DEVOLVIDO" | "ACEITO";
export type Papel = "SECRETARIA" | "GERAL" | "AREA" | "LOCAL";
export type Acao = "GUARDAR" | "ENVIAR" | "CONFIRMAR" | "CORRIGIR" | "CORRIGIR_DINHEIRO" | "ACEITAR" | "DEVOLVER";
export type Destino = "GERAL" | "LOCAL";
export type SituacaoDaParte = "NAO_PRECISA" | "FALTA" | "PENDENTE" | "NAO_BATE" | "CONFERIDO";

export interface Departamento { readonly id: number; readonly nome: string; readonly sigla: string; readonly tipo: "DEPARTAMENTO" | "SECRETARIA" }
export interface Congregacao { readonly id: number; readonly nome: string; readonly areaId: number; readonly area: string }
export interface Limites { readonly comeca: string; readonly abre: string; readonly local: string; readonly area: string; readonly geral: string; readonly secretaria: string }

export interface CampoDoMes {
  readonly nome: string; readonly rotulo: string; readonly grupo: "CONTAGEM" | "ACOES" | "FINANCEIRO"; readonly tipo: "INTEIRO" | "MOEDA"; readonly porDomingo: boolean;
  readonly origem: "CADASTRO" | "CONTA" | "MES_ANTERIOR" | "ANOTA"; readonly valor: number; readonly anterior: number | null;
}
export interface Extra { readonly nome: string; readonly rotulo: string; readonly valor: number }
export interface Domingo { readonly numero: number; readonly dia: string; readonly valores: Readonly<Record<string, number>> | null; readonly naoTeve: boolean }
export interface ComprovanteDoMes {
  readonly id: number; readonly destino: Destino; readonly situacao: "PENDENTE" | "CONFERIDO" | "NAO_BATE"; readonly valor: number | null; readonly valorVisto: number | null;
  readonly motivo: string | null; readonly arquivo: string; readonly enviadoEm: string; readonly conferidoEm: string | null;
}
export interface Rateio { readonly tipo: "PERCENTUAL" | "POR_CONTRIBUINTE" | "TUDO_NO_LOCAL"; readonly percentual: number | null; readonly valorPorContribuinte: number | null }
export interface DinheiroDoMes {
  readonly mensalidades: number; readonly total: number; readonly geral: number | null; readonly local: number | null; readonly semRegra: boolean; readonly regra: string | null;
  readonly mensalidade: number | null; readonly rateio: Rateio | null; readonly naContaDaIgreja: boolean; readonly partes: Readonly<Record<Destino, SituacaoDaParte>>;
  readonly comprovantes: readonly ComprovanteDoMes[];
}
export interface Correcao { readonly campo: string; readonly domingo: number | null; readonly antes: number; readonly depois: number }
export interface Passo {
  readonly nivel: Papel | "TESOURARIA"; readonly acao: "ENVIOU" | "CONFIRMOU" | "CORRIGIU" | "DEVOLVEU" | "ACEITOU" | "ANEXOU" | "CONFERIU" | "NAO_BATE";
  readonly comentario: string | null; readonly quando: string; readonly quem: string; readonly correcoes: readonly Correcao[];
}
export interface RelatorioDoMes {
  readonly hoje: string; readonly mes: string; readonly departamento: Departamento; readonly congregacao: { readonly id: number; readonly nome: string };
  readonly area: { readonly id: number; readonly nome: string } | null; readonly limites: Limites; readonly situacao: Situacao; readonly vezDe: Papel | null;
  readonly preenchidoPor: Papel | null; readonly enviadoEm: string | null; readonly guardadoEm: string | null; readonly devolvidoAte: string | null;
  readonly papel: Papel | "VE"; readonly acoes: readonly Acao[]; readonly campos: readonly CampoDoMes[]; readonly eventosEIntegracao: readonly Extra[];
  readonly domingos: readonly Domingo[] | null; readonly emBranco: readonly string[]; readonly domingosQueFaltam: readonly number[]; readonly dinheiro: DinheiroDoMes;
  readonly trilha: readonly Passo[];
}

export interface Numeros {
  readonly de: number; readonly enviados: number; readonly rascunhos: number; readonly naoComecaram: number; readonly semLider: number; readonly aceitos: number;
  readonly naoBatem: number; readonly paraGeral: number;
}
export interface GrupoDoPainel extends Numeros { readonly id: number; readonly nome: string }
export interface ItemDoPainel {
  readonly departamento: number; readonly sigla: string; readonly congregacao: number; readonly congregacaoNome: string; readonly areaId: number; readonly area: string;
  readonly comecou: boolean; readonly situacao: Situacao; readonly lider: string | null; readonly enviadoEm: string | null; readonly preenchidoPor: Papel | null;
  readonly total: number; readonly paraGeral: number; readonly naoBate: boolean; readonly acoes: readonly Acao[];
}
export interface PainelDoMes {
  readonly hoje: string; readonly mes: string; readonly papel: Papel | "VE" | null; readonly limites: Limites; readonly vezDe: Papel; readonly departamentos: readonly Departamento[];
  readonly congregacoes: readonly Congregacao[]; readonly numeros: Numeros; readonly porDepartamento: readonly GrupoDoPainel[]; readonly porArea: readonly GrupoDoPainel[];
  readonly itens?: readonly ItemDoPainel[];
}

export interface Ponto {
  readonly tipo: "COMPROVANTE" | "CORRIGIDO" | "FORA_DO_COMUM"; readonly destino?: Destino; readonly situacao?: string; readonly campo?: string; readonly rotulo?: string;
  readonly antes?: number; readonly agora?: number;
}
/** um relatório que espera quem confere, com os pontos para olhar (GET departamentos/fila) */
export interface ItemDaFila {
  readonly departamento: number; readonly sigla: string; readonly congregacao: number; readonly congregacaoNome: string; readonly area: string; readonly situacao: Situacao;
  readonly acao: "CONFIRMAR" | "ACEITAR"; readonly preenchidoPor: Papel | null; readonly enviadoEm: string | null; readonly total: number; readonly paraGeral: number;
  readonly mudancasDaArea: number; readonly pontos: readonly Ponto[];
}
export interface Fila {
  readonly hoje: string; readonly mes: string; readonly limites: Limites; readonly departamentos: readonly Departamento[]; readonly de: number; readonly aceitos: number;
  readonly semNadaParaOlhar: number; readonly itens: readonly ItemDaFila[];
}
