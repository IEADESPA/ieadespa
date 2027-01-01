// As formas das respostas do servidor que as telas de Membros usam (o contrato das rotas que já existem; nenhum campo inventado).

export type Situacao = "EM_COMUNHAO" | "CONGREGADO" | "SEM_COMUNHAO" | (string & {});
export type StatusFicha = "ATIVO" | "DESLIGADO" | "FALECIDO" | (string & {});

/** uma pessoa da lista em páginas (GET /api/pessoas?pagina=) */
export interface PessoaLista {
  readonly membroId: number;
  readonly nome: string;
  readonly funcao: string | null;
  readonly cargoMinisterial?: string | null;
  readonly congregacaoId: number | null;
  readonly congregacao: string | null;
  readonly areaNome?: string | null;
  readonly status: StatusFicha | null;
  readonly situacaoMembro: Situacao | null;
  readonly departamentoId: number | null;
  readonly dataNascimento: string | null;
  readonly dataAdmissao: string | null;
  readonly dataBatismo?: string | null;
  readonly telefone: string | null;
  readonly email: string | null;
  readonly estadoCivil: string | null;
  readonly escolaridade?: string | null;
  readonly sexo: string | null;
  readonly cpfMascarado: string | null;
  readonly extensao: string | null;
  readonly fotoUrl: string | null;
  readonly motivoSaida: string | null;
  readonly dataSaida: string | null;
  readonly nomeMae?: string | null;
  readonly nomePai?: string | null;
  readonly cargoDesde?: string | null;
  readonly enderecoLogradouro?: string | null;
  readonly enderecoNumero?: string | null;
  readonly enderecoComplemento?: string | null;
  readonly enderecoBairroId?: number | null;
  readonly enderecoBairroNome?: string | null;
  readonly enderecoBairroTexto?: string | null;
  readonly enderecoCidade?: string | null;
  readonly enderecoUF?: string | null;
  readonly enderecoCep?: string | null;
  readonly capacidade?: { readonly capacidadeAtiva?: boolean; readonly emPeriodoIntegracao?: boolean; readonly categoria?: string } | null;
  readonly menorDeIdade?: boolean;
  /** só quando a lista é pedida com ?acesso= (#356) */
  readonly acesso?: EstadoAcesso;
}
/** #356: em que pé está o acesso de uma pessoa ao sistema; `em` = o dia do envio (AAAA-MM-DD) */
export interface EstadoAcesso { readonly estado: "SEM_ACESSO" | "NA_FILA" | "ENVIADO" | "NAO_SAIU" | "VENCEU" | "CRIOU"; readonly em: string | null }
/** GET /api/acesso-email?ids=: cada pessoa, com o que a impede de receber (null = recebe); o e-mail vem encurtado; `soFaltaEmail`: o e-mail na ficha é a única coisa que falta */
export interface PessoaAcesso { readonly membroId: number; readonly nome: string; readonly congregacao: string | null; readonly email: string | null; readonly acesso: EstadoAcesso; readonly impede: string | null; readonly soFaltaEmail: boolean }
/** POST /api/acesso-email: quem recebeu, quem espera a vez na fila, para quem não saiu e quem ficou de fora */
export interface EnvioAcesso { readonly enviados: readonly PessoaAcesso[]; readonly naFila: readonly PessoaAcesso[]; readonly naoSairam: readonly PessoaAcesso[]; readonly ficam: readonly PessoaAcesso[]; readonly naoAchadas: readonly number[]; readonly ate: string }
/** GET /api/excluir-fichas (#341): a função vale até `ate`; com ?ids=, as fichas pedidas, cada uma com o que a impede de sair (vazio = sai) */
export interface ExclusaoRapida { readonly pode: boolean; readonly ate: string; readonly maximo: number; readonly motivos: readonly { readonly chave: string; readonly rotulo: string }[] }
export interface FichaParaExcluir { readonly membroId: number; readonly nome: string; readonly congregacao: string | null; readonly impede: readonly string[]; readonly naTrilha: boolean }
export interface PaginaPessoas {
  readonly itens: readonly PessoaLista[];
  readonly total: number;
  readonly pagina: number;
  readonly porPagina: number;
}

export interface GrupoPainel {
  readonly nome: string;
  readonly total: number;
  readonly es: number;
  readonly aguas: number;
  readonly cpf: number;
  readonly comunhao: number;
  readonly completo: number;
}
export type Recorte = "es" | "aguas" | "cpf" | "comunhao" | "completo";
export type Agrupamento = "departamento" | "congregacao" | "sexo" | "faixa";
export interface ResumoPainel {
  readonly total: number;
  readonly emComunhao: number;
  readonly congregados: number;
  readonly semComunhao: number;
  /** o 4º grupo (rodada 28): quem veio do sistema pago e ainda espera a secretaria completar (sem voto) */
  readonly arrolamento: number;
  readonly semCpf: number;
  readonly semNascimento: number;
  readonly semContato: number;
  readonly semDepartamento: number;
  readonly completos: number;
  readonly batizadosEspirito: number;
  readonly batizadosAguas: number;
  readonly novosNoMes: number;
  readonly mesAtual: string;
  readonly novosPorForma: readonly { readonly forma: string; readonly n: number }[];
  readonly grupos: Readonly<Record<Agrupamento, readonly GrupoPainel[]>>;
  readonly congregacoes: readonly { readonly congregacaoId: number; readonly nome: string; readonly total: number }[];
  readonly movimento: readonly { readonly mes: string; readonly entradas: number; readonly saidas: number }[];
  /** só a Geral recebe (volta 9): as cadeiras e as vagas de comissão ainda abertas de quem não é membro (congregado ou arrolamento), até 3 nomes */
  readonly cadeirasForaDoRol?: CadeirasForaDoRol;
}
export interface CadeirasForaDoRol {
  readonly cadeiras: number;
  readonly vagas: number;
  readonly itens: readonly { readonly tipo: "CADEIRA" | "COMISSAO"; readonly onde: string; readonly nome: string }[];
}

/** COMPLETAR O ARROLAMENTO (rodada 28): os tipos moram em ../comum/arrolamento.ts, junto com a conferência das respostas */
export type { Andamento, LugarArrolamento, PainelArrolamento, FichaArrolamento, RespostaFichaArrolamento } from "../comum/arrolamento";

/** um acontecimento da linha do tempo (GET /api/pessoas/{id}/linha-do-tempo) */
export interface EventoVida {
  readonly data: string | null;
  readonly aproximada?: boolean;
  readonly tipo: string;
  readonly categoria: string;
  readonly titulo: string;
  readonly detalhe: string | null;
  readonly origem?: string;
}
export interface VidaEspiritual {
  readonly conversao?: { readonly data: string | null; readonly aproximada?: boolean; readonly detalhe?: string | null } | null;
  readonly batismoAguas?: { readonly data: string | null; readonly local?: string | null; readonly oficiantes?: string | null; readonly emOutraIgreja?: string | null } | null;
  readonly batismoEspiritoSanto?: { readonly data: string | null; readonly aproximada?: boolean; readonly detalhe?: string | null } | null;
  readonly procedencia?: { readonly formaAdmissao?: string | null; readonly dataAdmissao?: string | null; readonly igrejaAnterior?: string | null; readonly origem?: string | null } | null;
}
export interface LinhaDoTempo {
  readonly membroId: number;
  readonly nome: string;
  readonly vidaEspiritual: VidaEspiritual | null;
  readonly eventos: readonly EventoVida[];
  readonly total: number;
  readonly pagina: number;
  readonly porPagina: number;
}

/** um campo da ficha para a edição campo a campo (GET /api/pessoas/{id}/ficha/campos) */
export interface CampoFicha {
  readonly chave: string;
  readonly rotulo: string;
  readonly grupo: string;
  readonly tipo: "texto" | "data" | "lista" | "cpf" | "filiacao" | "telefone" | "email" | "endereco" | "departamento" | (string & {});
  readonly opcoes: readonly string[] | null;
  readonly valor: string | null;
  readonly pode: boolean;
  readonly motivo: string | null;
}
export interface CamposFicha {
  readonly membroId: number;
  readonly papel: string;
  readonly emProcessoDeCargo: boolean;
  readonly campos: readonly CampoFicha[];
}
export interface Mudanca { readonly campo: string; readonly rotulo: string; readonly antes: string | null; readonly depois: string | null }
export interface Alteracao {
  readonly id: number;
  readonly quando: string;
  readonly acao: string;
  readonly quem: { readonly matricula: number | null; readonly nome: string | null } | null;
  readonly mudancas: readonly Mudanca[];
}
export interface PaginaAlteracoes { readonly itens: readonly Alteracao[]; readonly total: number }

// tipo: DEPARTAMENTO (a faixa de idade) ou o de um ministério/secretaria (SECRETARIA_ADJUNTA...) — o mesmo catálogo, separados pela regra do responsável
export interface Departamento { readonly departamentoId: number; readonly nome: string; readonly ativo?: boolean; readonly tipo?: string | null }
/** as congregações de destino (GET /transferencias?destinos=1) */
export interface Congregacao { readonly congregacaoId: number; readonly nome: string; readonly areaNome: string | null }

// os valores fechados do banco (CK_Transferencias_*, migração 176)
export type SituacaoTransferencia = "PENDENTE" | "CONCLUIDA" | "RECUSADA" | "CANCELADA";
export type RegraTransferencia = "GERAL" | "MESMA_AREA" | "ENTRE_AREAS";
export type PedidoComo = "GERAL" | "ORIGEM" | "PROPRIO";
export interface Transferencia {
  readonly transferenciaId: number;
  readonly membroId: number;
  readonly pessoaNome: string;
  readonly origemId: number;
  readonly origemNome: string;
  readonly origemAreaNome: string | null;
  readonly destinoId: number;
  readonly destinoNome: string;
  readonly destinoAreaNome: string | null;
  readonly regra: RegraTransferencia;
  readonly pedidoComo: PedidoComo;
  readonly pedidoPorNome: string | null;
  readonly pedidoEm: string;
  readonly motivo: string | null;
  readonly situacao: SituacaoTransferencia;
  readonly decididoEm: string | null;
  readonly canceladoEm?: string | null;
  readonly motivoRecusa: string | null;
  readonly diasParado: number | null;
  readonly podeDecidir: boolean;
  readonly podeCancelar: boolean;
}
export interface PaginaTransferencias { readonly itens: readonly Transferencia[]; readonly total: number }

export interface Pendencia { readonly codigo: string; readonly rotulo: string; readonly quem: string }
// CK_PreCadastros_Origem (migração 177): o líder e o professor da EBD entram os dois como LIDER
export type OrigemPreCadastro = "SITE" | "LIDER" | "SECRETARIA";
export interface PreCadastro {
  readonly preCadastroId: number;
  readonly origem: OrigemPreCadastro;
  readonly congregacaoId?: number | null;
  readonly congregacao?: string | null;
  readonly nome: string;
  readonly cpfMascarado?: string | null;
  readonly email?: string | null;
  readonly telefone?: string | null;
  readonly dataNascimento?: string | null;
  readonly sexo?: string | null;
  readonly estadoCivil?: string | null;
  readonly situacao: string;
  readonly pendencias?: readonly Pendencia[];
  readonly matricula?: number | null;
  /** a ficha (ou o pré-cadastro) que parece a mesma pessoa: 3 formas (shared/preCadastroDb.js) — a ficha no escopo, fora do escopo (sem nome) ou outro pré-cadastro */
  readonly repetido?: Repetido | null;
  /** #338: o site não conseguiu confirmar o envio; a secretaria olha melhor antes de aceitar */
  readonly conferirAtencao?: boolean;
  readonly criadoEm: string;
  readonly decididoEm?: string | null;
  /** só no descartado: por que, e o nome de quem descartou */
  readonly motivoDescarte?: string | null;
  readonly descartadoPor?: string | null;
  readonly versao?: string;
  readonly podeResolver?: boolean;
  /** a própria pessoa foi chamada a completar pelo e-mail e ainda não respondeu (migração 183) */
  readonly pedidoPessoa?: { readonly em: string; readonly expiraEm: string; readonly vencido: boolean } | null;
}
/** `hoje`: só na caixa "sozinhos" (o total é o dos últimos 7 dias; hoje, os do dia de Belém) */
export interface PaginaPreCadastros { readonly itens: readonly PreCadastro[]; readonly total: number; readonly hoje?: number }

export interface CampoSugestao {
  readonly campoId: number;
  readonly nomeCampo: string;
  readonly rotulo: string;
  readonly valorAnterior: string | null;
  readonly valorProposto: string | null;
  readonly status: string;
  readonly podeAplicar: boolean;
  readonly podeRecusar: boolean;
  readonly motivoNaoAplica?: string | null;
  readonly motivo?: string | null;
}
export interface Sugestao {
  readonly solicitacaoId: number;
  readonly membroId: number;
  readonly nome: string;
  readonly congregacao: string | null;
  readonly dataSolicitacao: string;
  readonly status: string;
  readonly podeAplicar: boolean;
  /** o membro mandou a foto do documento (migração 182) */
  readonly temAnexo?: boolean;
  readonly campos: readonly CampoSugestao[];
}

export type Repetido =
  | { readonly matricula: number; readonly nome: string; readonly congregacao: string | null; /** a ficha é de quem saiu do rol: é uma volta */ readonly volta?: boolean }
  | { readonly foraDoEscopo: true; readonly mensagem: string }
  | { readonly preCadastroId: number };

/** o endereço em linhas (a gravação do campo "endereco" pede as partes) */
export interface Endereco { logradouro: string; numero: string; complemento: string; bairroTexto: string; cidade: string; uf: string; cep: string; bairroId?: number | null }

// ---------------------------------------------------------------- Fichas repetidas (r37-repetidas, aprovada em 08/12/2026; GET /fichas-repetidas...)
/** uma das duas fichas de uma dupla */
export interface PessoaDaDupla {
  readonly matricula: number;
  readonly nome: string;
  readonly congregacao: string | null;
  readonly nascimento: string | null;
}
/** onde está a dupla: na mesma congregação, em duas congregações da mesma área, ou em áreas diferentes */
export type OndeDupla = "MESMA" | "CONGREGACOES" | "AREAS";
/** uma dupla que parece a mesma pessoa (o servidor manda o motivo já escrito e se quem vê pode juntar) */
export interface DuplaRepetida {
  readonly a: number;
  readonly b: number;
  readonly tipo: "NOME_NASCIMENTO" | "NOME_PARECIDO" | "MARCADA";
  readonly onde: OndeDupla;
  readonly quemJunta: "CONGREGACAO" | "AREA" | "GERAL";
  readonly podeJuntar: boolean;
  readonly marcada: boolean;
  readonly motivo: string;
  readonly pessoas: readonly PessoaDaDupla[];
}
/** quem está vendo a tela (o alto da tela e as regras embaixo das listas) */
export interface EscopoRepetidas {
  readonly nivel: "GERAL" | "AREA" | "LOCAL";
  readonly area: string | null;
  readonly congregacao: string | null;
  readonly congregacoes: number | null;
}
/** uma linha "rótulo | valor" dos cartões */
export interface FatoRotulado {
  readonly rotulo: string;
  readonly valor: string;
}
/** um número a conferir (a importação deu número novo a quem veio sem matrícula ou com matrícula repetida) */
export interface NumeroAConferir {
  readonly pendenciaId: number;
  readonly matricula: number;
  readonly nome: string;
  readonly congregacao: string | null;
  readonly area: string | null;
  readonly abertaEm: string | null;
  readonly detalhe: string | null;
  readonly nota: string;
  readonly podeConferir: boolean;
  readonly fatos: readonly FatoRotulado[];
}
/** o estado de uma junção feita: dá para desfazer, mexeram depois (a Geral desfaz assim mesmo, desde 17/12/2026), passou do prazo, o número que saiu já é de
 *  outra pessoa, ou desfeita */
export type EstadoJuncao = "PODE" | "MEXEU" | "PRAZO" | "OCUPADO" | "DESFEITA";
/** uma junção feita (as datas "Dia" já no calendário de Brasília) */
export interface JuncaoFeita {
  readonly juncaoId: number;
  readonly fica: number;
  readonly sai: number;
  readonly nome: string;
  readonly congregacao: string | null;
  readonly juntadaDia: string | null;
  readonly juntadaPor: string | null;
  readonly situacao: "FEITA" | "DESFEITA";
  readonly desfeitaDia: string | null;
  readonly registrosMovidos: number;
  readonly motivoDesfazer: string | null;
  readonly estado: EstadoJuncao;
  readonly prazoAte: string | null;
  readonly faltamDias: number;
  readonly mexeuEm: string | null;
  /** só para a Geral: os campos da ficha que ficou que mudaram depois da junção (ao desfazer, ficam como estão, para ela conferir) */
  readonly editadosDepois: readonly string[];
  /** só para a Geral: o CPF, o e-mail ou o celular que a ficha que ficou recebeu depois e que era da que sai (ao desfazer, volta para ela) */
  readonly voltamParaASai: readonly string[];
  /** só para a Geral: o que, ao desfazer, a ficha que ficou perde de vez (o CPF de antes não fica guardado): ela fica sem, e a Geral cadastra de novo */
  readonly ficaSemAoDesfazer: readonly string[];
  /** só para a Geral: o que volta para a que sai e a ficha que ficou não tinha antes da junção: ela fica sem, como era */
  readonly semComoAntes: readonly string[];
  readonly podeDesfazer: boolean;
}
/** o que cada aba lê do servidor e mostra (os números das abas vêm do total) */
export interface CaixaRepetidas<T> {
  itens: T[];
  total: number;
  lido: boolean;
  erro: string;
}
