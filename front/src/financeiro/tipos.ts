// Os tipos do módulo Financeiro (as respostas de /api/financeiro/...). O servidor confere tudo; estes tipos só dizem o que a tela lê.
import type { CongregacaoDoSeletor } from "../comum/tipos";

/** a situação que a tela mostra (shared/finBlocos.js, situacaoDoBloco): "na-geral" só a Tesouraria Geral vê */
export type SituacaoBloco = "na-geral" | "esperando" | "em-uso" | "fechado";
/** as pílulas do alto da lista */
export type FiltroBlocos = "todos" | "em-uso" | "esperando" | "fechado";

export interface Bloco {
  readonly id: number;
  /** o número do bloco: sai da primeira folha (70.051 → 1.401), ninguém digita */
  readonly numero: number;
  readonly primeiraFolha: number;
  readonly ultimaFolha: number;
  /** null = o bloco ainda está na Tesouraria Geral */
  readonly congregacao: { readonly id: number; readonly nome: string } | null;
  readonly situacao: SituacaoBloco;
  readonly usadas: number;
  readonly livres: number;
  readonly chegouEm: string | null;
  readonly entregueEm: string | null;
  readonly devolvidoEm: string | null;
}

export interface LoteGrafica {
  readonly id: number;
  readonly serie: number;
  readonly primeiraFolha: number;
  readonly ultimaFolha: number;
  readonly folhasPorBloco: number;
  readonly blocos: number;
  readonly folhas: number;
  readonly folhasChegaram: number;
  readonly blocosChegaram: number;
  readonly folhasFaltam: number;
  /** os blocos do pedido que a gráfica pulou (a chegada por faixas, #155) */
  readonly pulados: number;
  /** os blocos do pedido que já estavam com as congregações, registrados antes do lote (#316) */
  readonly jaEstavam: number;
}

/** um lote da gráfica na lista "Os lotes" (#155; r27-lote-grafica e r28-lote-chegada; só a Tesouraria Geral). O pedido é primeiraFolha a
 *  ultimaFolha; pulados = os blocos do pedido que não existem; menorFolha e maiorFolha contam também o que veio fora do pedido. */
export interface LoteDaGrafica {
  readonly id: number;
  readonly serie: number;
  readonly primeiraFolha: number;
  readonly ultimaFolha: number;
  readonly pedidos: number;
  readonly criados: number;
  readonly esperando: number;
  readonly pulados: number;
  /** os do pedido que já estavam com as congregações, registrados antes do lote (#316): não esperam a gráfica nem são pulados */
  readonly jaEstavam: number;
  readonly entregues: number;
  readonly menorFolha: number;
  readonly maiorFolha: number;
  readonly chegadas: number;
  /** o dia do cadastro, em Belém ("2026-01-10"): a chegada não vem antes dele */
  readonly cadastro: string | null;
}
export interface ListaLotes { readonly lotes: readonly LoteDaGrafica[]; readonly proximaFolha: number }
/** um trecho de blocos seguidos do lote: os que chegaram ou os que esperam a gráfica */
export interface IlhaDoLote { readonly primeiraFolha: number; readonly ultimaFolha: number; readonly chegou: boolean }
/** um bloco da ponta de um trecho (os dois primeiros e os dois últimos), com onde está */
export interface BlocoDaBorda {
  readonly numero: number; readonly primeiraFolha: number; readonly ultimaFolha: number;
  readonly situacao: "na-geral" | "entregue" | "devolvido"; readonly congregacao: string | null;
}
/** a trilha do lote: o cadastro e cada chegada (as faixas, na chegada da r28) */
export interface ItemTrilhaLote {
  /** desfeita: a chegada desfeita (a auditoria guarda as faixas que saíram; o livro não tem mais a linha dela) */
  readonly tipo: "cadastro" | "chegada" | "desfeita"; readonly quantidade: number | null; readonly quando: string | null; readonly por: string; readonly faixas: string | null;
}
export interface DetalheLote {
  readonly lote: LoteDaGrafica;
  readonly proximaFolha: number;
  readonly ilhas: readonly IlhaDoLote[];
  readonly borda: readonly BlocoDaBorda[];
  /** os blocos que já estavam com as congregações (#316), no pedido e logo depois dele */
  readonly jaEstavam: readonly BlocoDaBorda[];
  readonly trilha: readonly ItemTrilhaLote[];
}

/** o quadro da direita: o lote da gráfica (Geral e área) ou "Seus blocos" (a congregação) */
export type ResumoBlocos =
  | { readonly tipo: "lote"; readonly lote: LoteGrafica | null }
  | { readonly tipo: "seus"; readonly emUsoOuEsperando: number; readonly folhasLivres: number };

/** quem está vendo: o nível e o alcance (o título da página e o cabeçalho do módulo) */
export interface EscopoTela {
  readonly geral: boolean;
  readonly congregacoes: number;
  /** o nome da área, quando todas as congregações do alcance são de uma área só */
  readonly area: string | null;
  /** o nome da congregação, quando o alcance é uma congregação só */
  readonly congregacao: string | null;
}

export interface PaginaBlocos {
  readonly blocos: readonly Bloco[];
  readonly total: number;
  readonly pagina: number;
  readonly porPagina: number;
  readonly resumo: ResumoBlocos;
  readonly escopo: EscopoTela;
}

// ---- incremento 2 (23/11/2026): as folhas de um bloco e o livro de entrada e saída (r17-blocos-folhas e r17-blocos-livro, opção 1) ----

/** o destino de uma folha (shared/finBlocos.js, destinoDaTela); a folha sem destino é "livre" e não vem na lista. A inexistente (a gráfica não
 *  imprimiu) é a decisão dele de 24/11/2026 */
export type DestinoFolha = "lancada" | "cancelada" | "arrancada" | "extraviada" | "inexistente";
/** o que aconteceu numa exceção (a folha lançada vem do lançamento, nunca daqui) */
export type ExcecaoFolha = Exclude<DestinoFolha, "lancada">;

export interface FolhaComDestino {
  readonly folha: number;
  readonly destino: DestinoFolha;
  /** a observação da exceção (null na lançada) */
  readonly observacao: string | null;
}

/** uma faixa de folhas ("64.436 a 64.450") */
export interface Faixa { readonly primeiraFolha: number; readonly ultimaFolha: number }
/** a última volta do bloco à Tesouraria Geral: de que congregação, quando e quantas folhas a entrega usou (a faixa antes da primeira em branco) */
export interface VoltaBloco { readonly congregacao: string; readonly data: string; readonly usadas: number }

/** o bloco das folhas e do rastreio (sem a chegada da gráfica, que esta parte não usa) */
export interface BlocoDasFolhas {
  readonly id: number;
  readonly numero: number;
  readonly primeiraFolha: number;
  readonly ultimaFolha: number;
  readonly congregacao: { readonly id: number; readonly nome: string } | null;
  readonly situacao: SituacaoBloco;
  readonly entregueEm: string | null;
  readonly devolvidoEm: string | null;
  readonly usadas: number;
  /** as folhas da faixa vista ainda sem destino que podem ter destino (0 na entrega já fechada) */
  readonly livres: number;
  /** nas folhas do bloco, a entrega já fechada: as sem destino que ficaram com a congregação (0 nas outras; o rastreio não manda) */
  readonly pendentes?: number;
  /** a entrega vista voltou em parte (ou, na Geral, o bloco que voltou em parte e está com ela) */
  readonly parcial?: boolean;
  /** a faixa vista: a entrega (da primeira folha da saída ao fim, ou até a folha antes da primeira em branco) ou, na Geral, a que voltou livre */
  readonly faixa?: Faixa;
  /** na Geral, o bloco que voltou em parte e está com ela: de onde voltou */
  readonly volta?: VoltaBloco | null;
  /** os recibos usados antes do sistema, no bloco que já estava com a congregação (#316); null = nenhum */
  readonly usadosAntes?: Faixa | null;
}

/** uma opção do seletor de bloco (r30): "Bloco 1.401 · Vila Nova ▾" (na congregação, "Bloco 1.401 · em uso") */
export interface OpcaoBloco {
  readonly id: number;
  readonly numero: number;
  /** null = o bloco voltou em parte e está com a Tesouraria Geral */
  readonly congregacao: string | null;
  readonly situacao: SituacaoBloco;
  readonly entregueEm: string | null;
  readonly devolvidoEm: string | null;
  readonly parcial: boolean;
  readonly faixa: Faixa;
  /** as folhas da faixa com destino */
  readonly usadas: number;
}

export interface PaginaFolhas {
  /** null = nenhum bloco saiu para as congregações do alcance */
  readonly bloco: BlocoDasFolhas | null;
  readonly folhas: readonly FolhaComDestino[];
  /** as folhas com histórico que a pessoa pode abrir (a r30: a exceção de agora e as já desfeitas); a lançada sem exceção antes dela não tem */
  readonly comHistorico?: readonly number[];
  readonly opcoes: readonly OpcaoBloco[];
  readonly escopo: EscopoTela;
}

/** uma linha do histórico da folha (r30-blocos-desfazer): quem marcou ou desfez, quando (Brasília, "aaaa-mm-ddThh:mm") e o que escreveu */
export interface ItemHistorico {
  readonly tipo: "marcou" | "desfez";
  readonly quando: string;
  readonly nome: string;
  /** o papel NA HORA do ato: "tesoureira de Vila Nova", "Tesouraria Geral"; null na linha de antes da migração 205 (o histórico mostra só o nome) */
  readonly papel: string | null;
  /** o que foi marcado (null no desfez) */
  readonly destino: DestinoFolha | null;
  /** a observação de quem marcou, ou o motivo de quem desfez */
  readonly texto: string;
}

/** GET /financeiro/blocos/historico?folha= */
export interface HistoricoFolha {
  readonly folha: number;
  readonly bloco: number;
  readonly posicao: number;
  readonly itens: readonly ItemHistorico[];
}

/** quantas folhas do bloco têm cada destino (shared/finBlocos.js, contagemDasFolhas) */
export interface ContagemFolhas {
  readonly lancadas: number;
  readonly canceladas: number;
  readonly arrancadas: number;
  readonly extraviadas: number;
  readonly inexistentes: number;
  readonly livres: number;
}

/** um registro do livro do lote da gráfica: o cadastro e a chegada (só a Geral vê) */
export interface RegistroLote {
  readonly id: number; readonly tipo: "cadastro" | "chegada"; readonly data: string; readonly registradoPor: string;
  /** quantos blocos: no cadastro, os do lote; na chegada, os que chegaram */
  readonly quantidade: number | null;
  readonly lote: { readonly serie: number; readonly primeiraFolha: number; readonly ultimaFolha: number; readonly blocos: number };
}
/** um registro do livro de um bloco: a saída (entregue a alguém de uma congregação) e a entrada (devolvido à Tesouraria Geral) */
export interface RegistroBloco {
  readonly id: number; readonly tipo: "saida" | "entrada"; readonly data: string; readonly registradoPor: string;
  readonly bloco: number; readonly congregacao: string; readonly pessoa: string; readonly levadoPelaArea: boolean;
  /** só na entrada: como o bloco voltou */
  readonly contagem: ContagemFolhas | null;
  /** só na saída: as folhas que saíram e a primeira folha do bloco (a saída do bloco que voltou em parte diz as folhas e as posições) */
  readonly folhas?: Faixa;
  readonly blocoPrimeiraFolha?: number;
  /** só na saída: o registro do bloco que já estava com a congregação (#316) */
  readonly jaEstava?: boolean;
  /** só na entrada (r30): a devolução parcial, as usadas da entrega, as folhas sem destino que ficaram com a congregação e a faixa que voltou livre */
  readonly parcial?: boolean;
  readonly usadas?: number;
  readonly pendentes?: number;
  readonly faixaLivre?: Faixa | null;
}
export type RegistroLivro = RegistroLote | RegistroBloco;

/** os blocos "agora" da área e da congregação (shared/finBlocos.js, blocosAgora) */
export interface BlocosAgora { readonly emUso: number; readonly esperando: number; readonly aDevolver: number }

export interface PaginaLivro {
  readonly registros: readonly RegistroLivro[];
  readonly total: number;
  readonly pagina: number;
  readonly porPagina: number;
  /** null na Geral */
  readonly agora: BlocosAgora | null;
  readonly escopo: EscopoTela;
}

/** quem pode devolver o bloco: quem o levou (membroId null = o nome escrito na saída) e a liderança da congregação */
export interface PessoaDevolve { readonly membroId: number | null; readonly nome: string; readonly papel: string }

export interface Rastreio {
  /** com a chegada da gráfica (o "Registrar saída" da r30 confere a data por ela) */
  readonly bloco: BlocoDasFolhas & { readonly chegouEm?: string | null };
  readonly contagem: ContagemFolhas;
  readonly pessoas: readonly PessoaDevolve[];
  /** o bloco que voltou em parte e está na Geral: de onde voltou, quando e as usadas (a r30) */
  readonly volta?: VoltaBloco | null;
  /** entregue: a primeira folha em branco que o sistema sugere para a devolução parcial (null = não sobra nenhuma) */
  readonly primeiraEmBranco?: number | null;
  /** entregue: as folhas inexistentes da entrega (a gráfica não imprimiu); a parcial não as devolve livres */
  readonly inexistentes?: readonly number[];
}

/** o "Registrar saída" (r30): as congregações ativas, com a área de cada uma (a frase do "Levado pela área") */
export interface CongregacaoSaida { readonly id: number; readonly nome: string; readonly area: string | null }
/** a congregação escolhida e a liderança dela (a lista do "Entregue a") */
export interface LiderancaSaida { readonly congregacao: CongregacaoSaida; readonly pessoas: readonly PessoaDevolve[] }

/** um bloco que a congregação tem agora no sistema (#316, ao lado do "Blocos que já estão na congregação") */
export interface BlocoDaCongregacao {
  readonly id: number; readonly primeiraFolha: number; readonly ultimaFolha: number;
  /** o primeiro recibo que o sistema aceita nele */
  readonly inicio: number;
  readonly jaEstava: boolean; readonly pessoa: string; readonly entregueEm: string | null;
  /** o registro ainda se corrige: já estava com ela, e nenhum recibo foi lançado, marcado nem ligado a um Pix */
  readonly corrigivel: boolean;
}

// ---- incremento 3 (26/11/2026): lançar dízimos e ofertas (r24-lancamento, opção 1) ----

/** a linha da planilha: lançada no mês, a marcada "mês posterior" que espera o nome e o valor, a que somou em outro mês (tarja), a marcada
 *  (cancelada, arrancada, inexistente, extraviada) e a sem destino que ficou para trás (pendente) */
export type SituacaoLinha = "pendente" | "anterior" | "excecao" | "preencher" | "lancada" | "posterior" | "depois";
export type TipoLancamento = "DIZIMO" | "OFERTA_CULTO" | "OFERTA_VOLUNTARIA";
export type FormaLancamento = "PIX" | "ESPECIE";
export type ReferenteLancamento = "ESTE_MES" | "MES_POSTERIOR";
export interface LinhaPlanilha {
  readonly folha: number;
  readonly bloco: number;
  readonly situacao: SituacaoLinha;
  /** a marcada: o destino como o banco guarda (CANCELADA, ARRANCADA...) e o motivo */
  readonly destino?: string;
  readonly observacao?: string | null;
  readonly dia?: string | null;
  readonly referente?: ReferenteLancamento;
  readonly mesSoma?: string | null;
  readonly tipo?: TipoLancamento | null;
  readonly forma?: FormaLancamento | null;
  /** em centavos */
  readonly valor?: number | null;
  readonly voluntaria?: number | null;
  readonly membroId?: number | null;
  readonly membro?: string | null;
  readonly nome?: string | null;
  readonly pelaGeral?: boolean;
  readonly corrigida?: boolean;
  readonly veioDoMesAnterior?: boolean;
  /** a lançada que veio de um dízimo por Pix ligado (o chip "Pix ligado", r23/r24) */
  readonly pixLigado?: boolean;
  /** #159: a folha de um repasse aceito que a Tesouraria Geral corrige, com o mês do relatório dela reaberto pelo Conselho Fiscal */
  readonly corrigivel?: boolean;
}
/** a folha reservada para um dízimo por Pix (incremento 4): ainda não lançada; ao lançar, vem preenchida com o membro e o valor (centavos) */
export interface FolhaLigada { readonly folha: number; readonly membroId: number; readonly membro: string; readonly valor: number }
/** os totais do mês (centavos): o que soma nele, com o adiantado (as marcadas "mês posterior" no mês anterior) */
export interface TotaisMes {
  readonly dizimos: number; readonly ofertaCulto: number; readonly ofertaVoluntaria: number; readonly voluntariasJunto: number; readonly voluntariasSozinhas: number;
  readonly total: number; readonly pix: number; readonly especie: number; readonly adiantado: number; readonly folhas: number;
}
export type EstadoTira = "antes-do-sistema" | "antes" | "posterior" | "mes" | "depois" | "proxima" | "livre";
/** a tira do bloco (os 50 quadradinhos) com a legenda escrita pelo servidor */
export interface TiraBloco {
  readonly numero: number; readonly primeiraFolha: number; readonly ultimaFolha: number;
  readonly posicoes: readonly EstadoTira[]; readonly legenda: readonly { readonly estado: EstadoTira; readonly texto: string }[];
}
/** #316: um bloco da congregação com recibo em branco, e o próximo a lançar nele */
export interface BlocoParaLancar { readonly primeiraFolha: number; readonly ultimaFolha: number; readonly proxima: number }
export interface PlanilhaMes {
  readonly congregacao: { readonly id: number; readonly nome: string; readonly area: string | null } | null;
  readonly mes: string;
  readonly hoje?: string;
  readonly podeLancar: boolean;
  readonly lancavel?: boolean;
  readonly mandouAnterior?: boolean;
  /** o 1º mês que ainda se lança ("2026-10-01"): o mais antigo sem o relatório (todo mês tem de vir), o anterior ou o de agora */
  readonly lancaDesde?: string;
  /** #187: o dia em que se começa a lançar ("2027-01-01"), quando ainda não chegou (a produção antes da virada: a planilha não é lançável) */
  readonly lancaAPartirDe?: string | null;
  readonly diaPadrao?: string;
  readonly comeca?: number | null;
  readonly proxima?: { readonly folha: number; readonly bloco: number } | null;
  /** os blocos com recibo em branco: com mais de um, a tesouraria escolhe em qual lança (a `proxima` e a `tira` são do de agora) */
  readonly blocos?: readonly BlocoParaLancar[];
  readonly marcadasNoAnterior?: readonly number[];
  readonly linhas?: readonly LinhaPlanilha[];
  readonly totais?: TotaisMes;
  readonly tira?: TiraBloco | null;
  /** os dízimos por Pix esperando a tesouraria: com algum, a planilha abre para ver, mas não se salva (r22) */
  readonly paraLigar?: number;
  /** as folhas reservadas para um Pix nas entregas da planilha */
  readonly ligadas?: readonly FolhaLigada[];
}
/** o dizimista achado no cadastro: só o nome, o número e a congregação (a resposta 2 de 26/11) */
export interface DizimistaAchado { readonly membroId: number; readonly nome: string; readonly congregacao: string | null }

/** o histórico de uma folha lançada (financeiro/lancamentos/historico): quem lançou, quem preencheu e cada correção, com o antes e o depois */
/** um lado da correção (o antes ou o depois), como o servidor grava: os valores em centavos e o nome de quem deu */
export interface LadoCorrecao {
  readonly tipo: TipoLancamento | null; readonly forma: FormaLancamento | null; readonly valor: number | null; readonly voluntaria: number | null;
  readonly membroId: number | null; readonly quem: string | null;
}
export interface HistoricoLancamento {
  readonly folha: number;
  readonly lancamento: {
    readonly dia: string; readonly referente: ReferenteLancamento; readonly mesSoma: string; readonly pelaGeral: boolean;
    readonly registradoPor: string | null; readonly registradoEm: string | null; readonly preenchidoPor: string | null; readonly preenchidoEm: string | null;
  };
  readonly correcoes: readonly { readonly antes: LadoCorrecao; readonly depois: LadoCorrecao; readonly motivo: string; readonly por: string | null; readonly em: string | null }[];
}

/** a área acompanha (financeiro/lancamentos/area, r20LancArea): cada congregação e os números da área */
export interface CongregacaoDaArea {
  readonly id: number; readonly nome: string; readonly ultimoLancamento: string | null; readonly lancadoNoMes: number; readonly folhasNoMes: number;
  readonly agora: { readonly bloco: number; readonly folha: number } | null; readonly precisa: readonly string[];
  /** a coluna "Entrega" (o r24): "Parcial", "Mensal · 30/11" ou null (sem repasse ainda) */
  readonly entrega?: string | null;
}
export interface AreaLancamentos {
  readonly mes: string;
  readonly congregacoes: readonly CongregacaoDaArea[];
  readonly resumo: { readonly congregacoes: number; readonly lancaram: number; readonly total: number; readonly precisam: number };
}

// ---- incremento 4 (27/11/2026): o dízimo digital (r22-dizimo-digital, opção 1) ----

/** o Pix que o membro informou: esperando a tesouraria (INFORMADO), ligado à folha do recibo de papel (LIGADO) ou excluído com o motivo */
export type SituacaoDigital = "INFORMADO" | "LIGADO" | "EXCLUIDO";
export interface DizimoDigital {
  readonly id: number;
  readonly membro: string;
  /** centavos */
  readonly valor: number;
  /** "AAAA-MM-DDTHH:MM" (a hora de Brasília que o membro informou) */
  readonly pixEm: string;
  readonly situacao: SituacaoDigital;
  /** 1 informado, 2 recibo de papel (o 3º, conferido no extrato, vem com o extrato); 0 o excluído */
  readonly passo: number;
  readonly folha: number | null;
  readonly bloco: number | null;
  readonly lancada: boolean;
  readonly pelaGeral: boolean;
  readonly motivo: string | null;
}
/** a lista da tesouraria de uma congregação (financeiro/dizimo-digital) */
export interface ListaDigitais {
  readonly congregacao: { readonly id: number; readonly nome: string; readonly area: string | null } | null;
  readonly podeLigar: boolean;
  readonly mes?: string;
  readonly hoje?: string;
  readonly paraLigar?: number;
  readonly ultimoLancamento?: { readonly folha: number; readonly dia: string | null } | null;
  readonly blocos?: readonly number[];
  readonly noMesNaIgreja?: number;
  readonly digitais?: readonly DizimoDigital[];
}
/** a área acompanha (financeiro/dizimo-digital/area) */
export interface AreaDigitais {
  readonly mes: string;
  readonly congregacoes: readonly { readonly id: number; readonly nome: string; readonly noMes: number; readonly paraLigar: number }[];
  readonly resumo: { readonly noMes: number; readonly paraLigar: number };
  /** quantos Pix houve no mês na Igreja toda (o "raro", o mesmo número da lista da congregação) */
  readonly noMesNaIgreja?: number;
}
/** a conferência da folha digitada ("livre · bloco 1.401") */
export interface FolhaParaLigar { readonly folha: number; readonly livre: boolean; readonly bloco?: number; readonly mensagem?: string }

// ---- o repasse e o recibo do repasse (parte 5; rodada 27, "r27-repasse"; o servidor: api/shared/finRepassesDb.js) ----

/** o relatório do mês que fecha no último repasse: o líquido e a parte da Geral (60%), em centavos */
/** o fechamento do mês; `provisorio`: só nos gravados antes da #217, que saíram sem as despesas congregacionais */
export interface FechamentoDoMes { readonly arrecadado: number; readonly despesas: number; readonly liquido: number; readonly parteGeral: number; readonly provisorio?: boolean }
/** um repasse do mês (os valores em centavos) */
export interface Repasse {
  readonly id: number;
  readonly numero: number;
  readonly mes: string;
  readonly de: string;
  readonly ate: string;
  /** "21 a 30/11" */
  readonly periodo: string;
  readonly dizimos: number;
  readonly ofertaCulto: number;
  readonly ofertaVoluntaria: number;
  readonly lancado: number;
  readonly pix: number;
  readonly nPix: number;
  readonly especie: number;
  readonly nFolhas: number;
  readonly primeiraFolha: number | null;
  readonly ultimaFolha: number | null;
  readonly vaiLevar: number;
  readonly ultimo: boolean;
  readonly situacao: "MANDADO" | "ACEITO";
  readonly mandadoPor: string | null;
  readonly mandadoEm: string | null;
  readonly pelaGeral: boolean;
  readonly entregue: number | null;
  readonly recebido: number | null;
  /** "2026-0461" */
  readonly recibo: string | null;
  readonly aceitoPor: string | null;
  readonly aceitoEm: string | null;
  readonly fechamento: FechamentoDoMes | null;
  /** a despesa fixa que saiu deste repasse antes de dividir os 60% e 40% (#217); no que espera a Geral, a que vai sair no aceite */
  readonly fixas: number;
}
/** um Pix do repasse que espera a Geral (os 4 primeiros) */
export interface PixDoRepasse { readonly folha: number; readonly dia: string | null; readonly quem: string; readonly valor: number }
/** o próximo repasse a mandar: o período e o que foi lançado e ainda não foi */
export interface ProximoRepasse {
  readonly numero: number;
  readonly de: string;
  readonly ate: string;
  readonly periodo: string;
  readonly dizimos: number;
  readonly ofertaCulto: number;
  readonly ofertaVoluntaria: number;
  readonly lancado: number;
  readonly pix: number;
  readonly nPix: number;
  readonly especie: number;
  readonly nFolhas: number;
  readonly primeiraFolha: number | null;
  readonly ultimaFolha: number | null;
  /** o relatório que fecharia se este for o último do mês */
  readonly seUltimo: FechamentoDoMes;
}
/** os repasses de uma congregação (financeiro/repasses); sem congregação escolhida, só o que a pessoa pode */
export interface PainelRepasses {
  readonly congregacao: { readonly id: number; readonly nome: string; readonly area: string | null } | null;
  readonly podeMandar: boolean;
  readonly podeReceber: boolean;
  readonly hoje?: string;
  /** o mês do repasse ("2026-11-01") */
  readonly mes?: string;
  readonly paraLigar?: number;
  /** o saldo da congregação na Geral e a espécie com ela (centavos) */
  readonly naGeral?: number;
  readonly comEla?: number;
  /** "a cada 10 dias", pelo número de repasses do mês anterior (null: não repassou) */
  readonly comoRepassa?: string | null;
  readonly repasses?: readonly Repasse[];
  readonly fechado?: boolean;
  /** o repasse que espera a Geral: os 4 primeiros Pix, o relatório que fecha (o último) e o número que o recibo vai ter (só a Geral vê) */
  /** parteGeral: a parte da Geral deste repasse, que sai do saldo da congregação no aceite (a decisão de 11/12/2026) */
  readonly esperando?: (Repasse & { readonly pixes: readonly PixDoRepasse[]; readonly parteGeral: number; readonly reciboPrevisto: string | null }) | null;
  readonly proximo?: ProximoRepasse | null;
}
export type TomDoRelatorio = "verde" | "ouro" | "azul" | "verm" | "neutro";
/** a área acompanha (financeiro/repasses/area) */
export interface AreaRepasses {
  readonly mes: string;
  readonly hoje: string;
  readonly congregacoes: readonly {
    readonly id: number;
    readonly nome: string;
    readonly comoRepassa: string | null;
    /** "3 de 3", "1 de 2", "2" */
    readonly repasses: string;
    readonly situacao: { readonly texto: string; readonly tom: TomDoRelatorio };
    readonly recebidoNoMes: number;
    readonly comEla: number;
  }[];
}
/** o recibo do repasse aceito (financeiro/repasses/recibo): o QR vem como o lado e o caminho do SVG */
export interface ReciboRepasse {
  readonly congregacao: { readonly nome: string; readonly area: string | null };
  readonly repasse: Repasse;
  readonly codigo: string;
  readonly url: string;
  readonly qr: { readonly lado: number; readonly caminho: string };
  readonly doMes: readonly { readonly numero: number; readonly periodo: string; readonly recebido: number | null; readonly recibo: string | null; readonly situacao: string; readonly ultimo: boolean }[];
}

/** o que o papel do recibo mostra (telas/repasses/ReciboPapel.svelte): do servidor (aceito) ou a prévia do 4º passo (antes de aceitar) */
export interface DadosDoRecibo {
  readonly numero: string;
  readonly congregacao: string;
  readonly area: string | null;
  readonly quem: string | null;
  readonly periodo: string;
  /** "novembro" e "Novembro" */
  readonly mesNome: string;
  readonly mesTitulo: string;
  readonly dizimos: number;
  readonly ofertaCulto: number;
  readonly ofertaVoluntaria: number;
  readonly pix: number;
  readonly nPix: number;
  readonly especie: number;
  readonly entregue: number;
  readonly folhas: string;
  readonly ultimo: boolean;
  readonly fechamento: FechamentoDoMes | null;
  readonly fixas: number;
  readonly nRepasses: number;
  readonly doMes: readonly { readonly periodo: string; readonly valor: number | null; readonly nota: string }[];
  readonly aceitoPor: string | null;
  readonly emitido: string;
  readonly codigo: string | null;
  readonly endereco: string;
  readonly qr: { readonly lado: number; readonly caminho: string } | null;
}

// ---- o caixa único (parte 6; rodada 21, "r21-caixa", opção 1: só da Tesouraria Geral, em 4 passos) ----

/** uma linha do livro do caixa: o repasse aceito (a espécie entregue e o Pix), a espécie que virou Pix (a espécie desce, o Pix sobe) ou a despesa
 *  da congregação paga (ou reposta) em espécie pela Tesouraria Geral (#137: a espécie desce; sem `congregacao`, que não é "de onde veio") */
export interface LinhaCaixa {
  readonly tipo: "repasse" | "virada" | "despesa";
  readonly id: number;
  readonly em: string;
  /** "15h42" (Brasília) */
  readonly hora: string;
  readonly congregacao?: string;
  readonly titulo: string;
  readonly sub: string;
  /** em centavos, com o sinal; null: "—" */
  readonly especie: number | null;
  readonly pix: number | null;
}
/** as duas contas: a espécie no caixa (de qualquer dia) e o Pix na conta geral hoje */
export interface ContasCaixa {
  readonly especie: number;
  readonly pixHoje: number;
  readonly pixDireto: number;
  readonly especieVirou: number;
  readonly recibos: number;
  readonly congregacoes: number;
  readonly viradas: number;
  readonly horasViradas: readonly string[];
}
/** o dia do caixa: 1 (esperando trazerem), 3 (há espécie para virar Pix) ou 4 (o fim do dia) */
export interface PainelCaixa {
  readonly hoje: string;
  readonly agora: string;
  readonly passo: 1 | 3 | 4;
  readonly contas: ContasCaixa;
  readonly livro: readonly LinhaCaixa[];
}

// ---- o saldo de cada congregação na Geral (parte 7; r26-saldo-congregacoes e o saldo de abertura do r27) ----

/** "acerto" (#159): a diferença da parte da Geral no novo fechamento de um mês reaberto, que volta à congregação (+) ou sai dela (−) */
/** "fixa" (#217): a despesa fixa que saiu do repasse antes de dividir (−) ou a sobra que o mês refeito na reabertura devolveu (+) */
/** "despesa" (#137): a despesa comum paga pela Geral ou reposta à congregação, no dia do pagamento, sai do caixa dela */
export type TipoLinhaExtrato = "abertura" | "pix" | "especie" | "fixa" | "parte" | "acerto" | "despesa";
/** uma linha do extrato sem mês: o dia ("02 a 08/01"), o que aconteceu e o saldo depois dela (centavos) */
export interface LinhaExtrato {
  readonly tipo: TipoLinhaExtrato;
  readonly de: string;
  readonly ate: string;
  readonly dia: string;
  readonly titulo: string;
  /** a linha de baixo da Geral e da área ("recibo 2027-0007") */
  readonly detalhe: string;
  /** a da congregação ("Rute Santos · recibo 2027-0007") */
  readonly detalheLocal: string;
  readonly valor: number;
  readonly saldo: number;
}
/** uma congregação na lista: o que é dela na Geral, a espécie com ela, a linha de baixo, o último movimento e a observação */
export interface ItemSaldo {
  readonly id: number;
  readonly nome: string;
  readonly naGeral: number;
  readonly comEla: number;
  readonly sub: string;
  readonly falta: boolean;
  readonly ultimo: string;
  readonly obs: string;
  readonly ultimoDia: string;
}
export interface NumeroSaldo { readonly valor: number; readonly rotulo: string; readonly sub: string; readonly tom: "" | "verde" | "verm" }
export type SituacaoAbertura = "CONSELHO" | "VALE" | "DEVOLVIDO";
export type TomAbertura = "verde" | "ouro" | "verm" | "cinza";
/** o saldo de abertura de um centro de custo (o cartão da congregação; a lista da Geral) */
export interface SaldoAbertura {
  readonly situacao: SituacaoAbertura;
  readonly valor: number;
  readonly arquivo: string;
  readonly confirmacoes: number;
  readonly lancadoEm: string;
  readonly valeEm: string | null;
  readonly devolvidoEm: string | null;
  readonly motivo: string | null;
  readonly etiqueta: string;
  readonly tom: TomAbertura;
  readonly detalhe: string;
}
/** o extrato de uma congregação */
export interface ExtratoCongregacao {
  readonly id: number;
  readonly nome: string;
  readonly area: string | null;
  readonly naGeral: number;
  readonly comEla: number;
  readonly linhas: readonly LinhaExtrato[];
  readonly abertura: SaldoAbertura | null;
  /** só na tela da própria congregação (a rodada 38) */
  readonly despesas?: DespesasNoCaixa;
}
/** uma despesa paga no mês: a comum sai do caixa; a fixa, não (mes: o do relatório de onde ela sai) */
export interface DespesaNoMes {
  readonly id: number;
  readonly dia: string;
  readonly valor: number;
  readonly tipo: string;
  readonly detalhe: string;
  readonly quemPaga: "GERAL" | "CONGREGACAO";
  readonly jeito: "COMUM" | "FIXA";
  /** o caixa depois dela */
  readonly fica: number;
  readonly mes?: string;
}
/** as despesas do mês no caixa da congregação (#137): o caixa no dia 1º, cada uma, as que esperam e o cartão do caixa */
export interface DespesasNoCaixa {
  readonly mes: string;
  readonly inicio: number;
  readonly linhas: readonly DespesaNoMes[];
  readonly esperando: { readonly n: number; readonly valor: number; readonly tipo: string | null };
  readonly caixa: CaixaDaCongregacao;
}
/** o caixa de uma congregação e a última despesa que saiu dele */
export interface CaixaDaCongregacao { readonly saldo: number; readonly aRecompor: number;
  readonly ultimaDespesa: { readonly dia: string; readonly titulo: string; readonly valor: number; readonly antes: number; readonly depois: number } | null }
/** a Geral: os números da Igreja toda, as áreas e a lista da área escolhida */
export interface SaldosGeral {
  readonly nivel: "geral";
  readonly hoje: string;
  readonly numeros: readonly NumeroSaldo[];
  readonly areas: readonly { readonly id: number; readonly nome: string; readonly quantas: number }[];
  readonly area: number | null;
  readonly lista: readonly ItemSaldo[];
  readonly congregacoes: readonly CongregacaoDoSeletor[];
}
/** a área: as congregações dela */
export interface SaldosArea {
  readonly nivel: "area";
  readonly hoje: string;
  readonly quantas: string;
  readonly numeros: readonly NumeroSaldo[];
  readonly lista: readonly ItemSaldo[];
  readonly congregacoes: readonly CongregacaoDoSeletor[];
}
/** a congregação: o extrato dela */
export interface SaldosLocal { readonly nivel: "local"; readonly hoje: string; readonly congregacao: ExtratoCongregacao }
export type PainelSaldos = SaldosGeral | SaldosArea | SaldosLocal;

// ---- os saldos de abertura (parte 7; rodada 27, "r27-saldos-abertura", opção 1) ----
/** o saldo de um centro de custo como a lista mostra (com o id, para o comprovante) */
export interface SaldoDoCentro extends SaldoAbertura { readonly id: number }
/** um centro de custo na lista da Tesouraria Geral: os gerais (o Tesouro Geral, a Convenção, o Presidente) e as congregações */
export interface CentroAbertura {
  readonly centro: number;
  readonly codigo: string | null;
  readonly tipo: "GERAL" | "CONGREGACAO";
  readonly nome: string;
  readonly saldo: SaldoDoCentro | null;
}
/** a Tesouraria Geral: lança */
export interface AberturasGeral {
  readonly nivel: "geral";
  readonly hoje: string;
  readonly saldoEm: string;
  readonly gerais: readonly CentroAbertura[];
  /** as congregações que já começaram (ou que foram devolvidas), a mais nova primeiro */
  readonly congregacoes: readonly CentroAbertura[];
  /** quantas congregações ainda não começaram no sistema */
  readonly faltam: number;
  /** os centros que podem receber o saldo (sem saldo, ou com o último devolvido) */
  readonly opcoes: readonly { readonly centro: number; readonly nome: string; readonly tipo: "GERAL" | "CONGREGACAO" }[];
  /** issue #86: os centros gerais dos departamentos e das secretarias (o 3º grupo), na ordem do catálogo */
  readonly departamentos: readonly DepartamentoAbertura[];
  /** os que ainda não têm o saldo (nunca lançado ou devolvido): entram juntos no lançamento do grupo */
  readonly livresDoGrupo: readonly { readonly centro: number; readonly nome: string; readonly sub: string }[];
}
export type EstadoDoVoto = "sim" | "nao" | "voce" | "falta";
export interface VotoDoCartao { readonly id: number; readonly nome: string; readonly estado: EstadoDoVoto; readonly texto: string }
/** um saldo que espera o Conselho Fiscal */
export interface ParaConferir {
  readonly id: number;
  readonly nome: string;
  /** "fundo convencional", "congregação", "geral" */
  readonly tipo: string;
  /** "lançado em 04/01", "lançado hoje, 10h05" */
  readonly lancado: string;
  readonly valor: number;
  readonly arquivo: string;
  /** "a Ana confirmou · falta você", "ninguém conferiu ainda" */
  readonly quem: string;
  readonly confirmacoes: number;
  /** "negativo: em 2026, a Convenção pagou mais do que recebeu" */
  readonly sinal: string;
  readonly votos: readonly VotoDoCartao[];
  readonly possoVotar: boolean;
  /** issue #86: o grupo dos departamentos e das secretarias (uma conferência só), com cada um */
  readonly grupo?: boolean;
  readonly itens?: readonly { readonly nome: string; readonly valor: number }[];
}
/** o Conselho Fiscal: confere */
export interface AberturasConselho {
  readonly nivel: "conselho";
  readonly hoje: string;
  readonly saldoEm: string;
  readonly maioria: number;
  readonly conselheiros: number;
  readonly souConselheiro: boolean;
  readonly paraConferir: readonly ParaConferir[];
  readonly jaValem: readonly { readonly id: number; readonly nome: string; readonly arquivo: string; readonly valor: number; readonly detalhe: string }[];
}
/** uma congregação na lista da área */
export interface LinhaAberturaArea {
  readonly id: number;
  readonly nome: string;
  /** "começou em 05/01", "ainda sem data" */
  readonly noSistema: string;
  readonly valor: number | null;
  readonly situacao: SituacaoAbertura | null;
  readonly confirmacoes: number;
  readonly etiqueta: string;
  readonly tom: TomAbertura;
  readonly lancadoEm: string | null;
}
/** a área: acompanha */
export interface AberturasArea {
  readonly nivel: "area";
  readonly hoje: string;
  readonly saldoEm: string;
  readonly area: string | null;
  readonly numeros: readonly { readonly valor: string; readonly rotulo: string; readonly sub: string }[];
  readonly lista: readonly LinhaAberturaArea[];
  readonly congregacoes: readonly CongregacaoDoSeletor[];
}
export type PainelAberturas = AberturasGeral | AberturasConselho | AberturasArea;

// ---- os centros de custo dos departamentos e das secretarias (issue #86, aprovado por ele em 03/12/2026: o painel do r21-tesouro, o livro como o
// extrato do r27, o cartão de lançar do r21-caixa, passo 3). Só a Tesouraria Geral e o Conselho Fiscal veem; só a Geral lança. ----
export type CategoriaEntrada = "OFERTA_CULTO" | "MENSALIDADES" | "OUTRA";
/** "GERAL": um dos 3 centros do tesouro (parte 9), que só aparecem no livro (o painel deles é o PainelTesouro) */
export type TipoDoCentro = "DEPARTAMENTO" | "SECRETARIA" | "GERAL";
/** uma linha de "Cada centro de custo" (partes/CentrosDoPainel.svelte): os departamentos e o tesouro */
export interface LinhaCentroDoPainel {
  readonly id: number; readonly nome: string; readonly sub: string; readonly icone: string; readonly saldo: number;
  /** "+ R$ 4.712,58 hoje", "+ R$ 300,00 em janeiro"; null: nada entrou */
  readonly mais: string | null;
}
export interface NumeroDepartamentos { readonly valor: number; readonly rotulo: string; readonly sub: string; readonly tom: "verde" | "verm" | "azul" | "ouro" }
/** um centro no painel: o saldo (a soma do livro) e o que entrou e saiu no mês (o estornado não conta) */
export interface CentroDepartamento {
  readonly id: number;
  readonly tipo: TipoDoCentro;
  /** false: fechado (saiu do catálogo ou foi fechado); fica no painel enquanto tem saldo ou movimento no mês */
  readonly ativo: boolean;
  readonly nome: string;
  /** "UMADESPA · departamento" (o fechado: "… · fechado") */
  readonly sub: string;
  readonly saldo: number;
  readonly entrou: number;
  readonly saiu: number;
  readonly nEntradas: number;
  readonly nSaidas: number;
}
/** uma entrada ou uma saída do mês, na lista do painel */
export interface MovimentoDoMes {
  readonly id: number;
  readonly centro: number;
  readonly centroNome: string;
  readonly dia: string;
  readonly titulo: string;
  readonly sub: string;
  readonly valor: number;
  readonly estornado: boolean;
}
export interface PainelDepartamentos {
  readonly hoje: string;
  readonly mes: string;
  readonly categorias: readonly { readonly chave: CategoriaEntrada; readonly nome: string }[];
  readonly numeros: readonly NumeroDepartamentos[];
  readonly centros: readonly CentroDepartamento[];
  /** as 20 mais novas do mês (com "todas", todas) */
  readonly entradas: readonly MovimentoDoMes[];
  readonly saidas: readonly MovimentoDoMes[];
  /** quantas entradas e saídas há no mês (o aviso "As 20 mais novas de 35.") */
  readonly totais: { readonly entradas: number; readonly saidas: number };
}
/** "ACERTO" (#159): a diferença da parte da Geral no novo fechamento de um mês reaberto, nos 3 centros da Geral */
export type TipoMovimentoCentro = "ABERTURA" | "ENTRADA" | "SAIDA" | "ESTORNO" | "RATEIO" | "REPASSE" | "ACERTO";
/** uma linha do livro de um centro: o saldo depois dela; o comprovante; se foi estornada e se ainda se estorna */
export interface LinhaLivroCentro {
  readonly id: number;
  readonly dia: string;
  readonly tipo: TipoMovimentoCentro;
  readonly titulo: string;
  readonly sub: string;
  readonly valor: number;
  readonly saldo: number;
  readonly arquivo: string | null;
  readonly estornado: boolean;
  readonly estornoDe: number | null;
  readonly estornavel: boolean;
}
export interface LivroCentro {
  readonly hoje: string;
  readonly centro: { readonly id: number; readonly tipo: TipoDoCentro; readonly ativo: boolean; readonly nome: string; readonly sub: string };
  readonly saldo: number;
  readonly pagina: number;
  readonly paginas: number;
  readonly total: number;
  readonly linhas: readonly LinhaLivroCentro[];
}
/** o saldo de abertura de um departamento ou secretaria (o 3º grupo da tela dos saldos de abertura) */
export interface DepartamentoAbertura {
  readonly centro: number;
  readonly codigo: string;
  readonly tipo: TipoDoCentro;
  readonly nome: string;
  readonly sub: string;
  readonly saldo: SaldoDoCentro | null;
}

// ---- o rateio (parte 8, issue #125; rodada 21, "r21-rateio", opção 1) ----
/** os Parâmetros do rateio: os 60% da Geral em 3 centros; o dízimo do pastor em % dos 30% do Presidente */
export interface PercentuaisRateio { readonly presidente: number; readonly tesouro: number; readonly convencao: number; readonly dizimoPastor: number }
/** a divisão (centavos): o Presidente já sem o dízimo do pastor; a Convenção, o fundo + o dízimo do pastor */
export interface DivisaoRateio {
  readonly parteGeral: number; readonly presidente: number; readonly dizimoPastor: number; readonly tesouro: number; readonly fundo: number; readonly convencao: number;
}
/** um repasse conferido que ainda não foi rateado, com os 60% DELE (ele, 10/12/2026: "O rateio é por repasse, não do mês"): a página 1 */
export interface RepasseParaRatear {
  readonly id: number; readonly congregacao: string; readonly mes: string; readonly periodo: string;
  /** "AAAA-MM-DDTHH:MM", a hora de Brasília */
  readonly conferidoEm: string; readonly recibo: string; readonly parteGeral: number;
}
export interface PaginaUmRateio {
  readonly hoje: string; readonly de: string; readonly ate: string; readonly percentuais: PercentuaisRateio;
  readonly repasses: readonly RepasseParaRatear[]; readonly quantos: number; readonly alem: number; readonly naoAparecem: string;
  /** o último rateio feito (o passo "2 Rateio feito" o abre) */
  readonly ultimo: number | null;
}
export interface LinhaDoRateio extends DivisaoRateio {
  readonly id: number; readonly repasse: number; readonly congregacao: string; readonly mes: string; readonly periodo: string; readonly recibo: string;
  readonly estornado: boolean; readonly estornadoEm: string | null; readonly estornadoPor: string | null; readonly motivo: string | null;
}
export interface RateioFeito {
  readonly hoje: string;
  readonly rateio: { readonly id: number; readonly numero: string; readonly dia: string; readonly feitoEm: string; readonly feitoPor: string | null; readonly percentuais: PercentuaisRateio };
  readonly total: DivisaoRateio; readonly ativas: number; readonly linhas: readonly LinhaDoRateio[];
  readonly ultimoEstorno: { readonly rateio: number; readonly texto: string } | null;
}
/** uma linha da congregação e da área: um repasse do mês, o rateio que o dividiu e os 60% dele */
export interface LinhaRateioDaCongregacao extends DivisaoRateio {
  readonly id: number; readonly congregacao: string; readonly periodo: string; readonly conferido: string | null; readonly rateio: string; readonly rateioDia: string;
}
export interface RateioDaCongregacao {
  readonly hoje: string; readonly mes: string; readonly total: DivisaoRateio; readonly linhas: readonly LinhaRateioDaCongregacao[];
  readonly nivel: "local" | "area"; readonly congregacao: string | null; readonly congregacaoId: number | null; readonly area: string | null;
  readonly congregacoes: readonly { readonly id: number; readonly nome: string }[];
}

// ===== a situação do tesouro (parte 9, issue #126; rodada 21, "r21-tesouro", opção 1) =====
export type CodigoDoTesouro = "GERAL_PRESIDENTE" | "GERAL_TESOURO" | "GERAL_CONVENCAO";
/** um dos 3 centros de custo da Geral: o saldo (a soma do livro) e o que entrou hoje pelo rateio */
export interface CentroDoTesouro {
  readonly id: number; readonly codigo: CodigoDoTesouro; readonly ativo: boolean; readonly nome: string; readonly sub: string; readonly saldo: number; readonly hoje: number;
}
/** uma saída de hoje de um dos 3 centros (o valor com o sinal de menos) */
export interface SaidaDoTesouro {
  readonly id: number; readonly codigo: CodigoDoTesouro; readonly centro: string; readonly valor: number; readonly descricao: string; readonly estornado: boolean;
}
/** o que entrou hoje e no mês (centavos) */
export interface HojeEMes { readonly hoje: number; readonly mes: number }
/** o painel de hoje (a Tesouraria Geral e o Conselho Fiscal) */
export interface PainelTesouro {
  readonly hoje: string; readonly mes: string; readonly numeros: readonly NumeroDepartamentos[]; readonly percentuais: PercentuaisRateio;
  readonly centros: readonly CentroDoTesouro[];
  /** a soma das linhas que valem dos rateios de hoje; o número é o do último */
  readonly rateioHoje: { readonly id: number; readonly numero: string; readonly quantos: number; readonly repasses: number; readonly total: DivisaoRateio } | null;
  /** as 50 mais novas de hoje (a estornada aparece riscada); `totalSaidas`, quantas houve */
  readonly saidas: readonly SaidaDoTesouro[]; readonly totalSaidas: number;
  readonly convencao: { readonly fundo: HojeEMes; readonly dizimoPastor: HojeEMes };
}

// ===== a folha do mural (parte 10, issue #127; rodada 26, "r26-folha-mural", opção 1) =====
/** uma linha do mural: o bloco, a folha e o nome (nunca o valor); a marca diz como se desenha */
export interface LinhaDoMural { readonly bloco: string; readonly folha: string; readonly texto: string; readonly marca: "nome" | "semNome" | "posterior" | "anterior" | "folha" }
/** uma folha do papel: 50 linhas no máximo; o código (o do recibo que fechou o mês com o número da folha) e o QR da conferência pública */
export interface FolhaDoMural {
  readonly n: number; readonly codigo: string; readonly linhas: readonly LinhaDoMural[]; readonly quantas: number; readonly primeira: string | null; readonly ultima: string | null;
  readonly url?: string; readonly qr?: { readonly lado: number; readonly caminho: string };
}
/** o mural de um mês fechado (finMural.montarMural): as contas e as assinaturas vão na última folha */
export interface MuralDoMes {
  readonly congregacao: string; readonly mes: string; readonly mesNome: string; readonly cabecalho: { readonly titulo: string; readonly sub: string };
  readonly total: number; readonly folhas: readonly FolhaDoMural[];
  /** refeito (#159): "Refeito em 12/03/2027, depois da reabertura" no mês refeito no novo fechamento; sem ele, null */
  readonly contas: { readonly titulo: string; readonly linhas: readonly { readonly rotulo: string; readonly valor: number; readonly forte: boolean }[]; readonly refeito?: string | null };
  readonly assinaturas: readonly { readonly nome: string; readonly papel: string }[];
  /** as folhas de outro mês: as que vieram marcadas "mês posterior" do anterior, as do mês seguinte e as que somaram no anterior */
  readonly marcas: { readonly veio: readonly string[]; readonly posterior: readonly string[]; readonly anterior: readonly string[] };
}
/** o que a rota financeiro/mural devolve */
export interface RespostaDoMural {
  readonly congregacao: { readonly id: number; readonly nome: string; readonly area: string | null };
  /** as congregações do seletor (vazio quando é uma só) */
  readonly congregacoes: readonly { readonly id: number; readonly nome: string; readonly area: string | null }[];
  readonly vazio: boolean; readonly mes: string | null; readonly mural: MuralDoMes | null;
  /** o endereço da página pública que o papel mostra ("app.ieadespa.org.br/conferir-financeiro.html") */
  readonly endereco: string;
}

// ===== Monte o seu gráfico (parte 12, issue #128; rodada 20, "r20-relatorios", opção 3: a aba "Meus gráficos" da Visão geral) =====
/** o nível do gráfico, como o servidor diz: a Igreja toda (a Tesouraria Geral e o Conselho Fiscal), a área ou a congregação */
export type NivelDoGrafico = "geral" | "area" | "local";
/** os números que se escolhem (os 3 centros da Geral só na Igreja toda) */
export type ChaveDoNumero = "tesouro" | "presidente" | "convencao" | "retido" | "arrecadado" | "chegou" | "despesas" | "dizimos" | "ofertas";
export type JeitoDoGrafico = "barras" | "linhas" | "faixas";
/** o período: o mês, os 6 meses ou o ano (os 13 meses, com o mesmo mês do ano anterior) até o mês escolhido */
export type PeriodoDoGrafico = "mes" | "6meses" | "ano";
export type PorDoGrafico = "total" | "area" | "congregacao";
/** a montagem: o que se guarda em "Meus gráficos" */
export interface MontagemDoGrafico {
  readonly numeros: readonly ChaveDoNumero[]; readonly jeito: JeitoDoGrafico; readonly periodo: PeriodoDoGrafico; readonly por: PorDoGrafico;
}
/** os valores de um mês de uma congregação (centavos), dos repasses aceitos; os 3 centros, do rateio, só na Igreja toda */
export type LinhaDoGrafico = { readonly congregacaoId: number; readonly mes: string } & { readonly [K in ChaveDoNumero]?: number };
export interface GraficoGuardado { readonly id: number; readonly nome: string; readonly montagem: MontagemDoGrafico }
/** o que a rota financeiro/graficos devolve */
export interface RespostaDosGraficos {
  readonly nivel: NivelDoGrafico;
  /** "Igreja toda", o nome da área ou o da congregação */
  readonly rotulo: string;
  /** o mês até onde vai ("2026-10-01") e os 13 meses da janela, do mais velho ao mais novo */
  readonly ate: string; readonly meses: readonly string[];
  readonly numeros: readonly { readonly chave: ChaveDoNumero; readonly rotulo: string }[];
  readonly padrao: readonly ChaveDoNumero[]; readonly por: readonly PorDoGrafico[];
  readonly congregacoes: readonly { readonly id: number; readonly nome: string; readonly area: string | null }[];
  readonly linhas: readonly LinhaDoGrafico[];
  readonly guardados: readonly GraficoGuardado[]; readonly maxGuardados: number;
}

// ===== O fechamento do mês pelo Conselho Fiscal (parte 11b, issue #135; rodada 28, "r28-fechamento", com o "reabrir" da r27) =====
/** o nível de quem vê, como o servidor diz */
export type NivelDoFechamento = "conselho" | "geral" | "area" | "local";
export type EstadoDaNota = "travada" | "problema" | "conferencia";
export type EstadoDoMesFechamento = "aberto" | "fechado" | "reaberto";
export interface ConselheiroFech { readonly id: number; readonly nome: string }
/** a conferência de cada conselheiro na rodada de agora (null: ainda não conferiu) */
export interface VotoDaNota { readonly id: number; readonly nome: string; readonly eu: boolean; readonly voto: "CONFERE" | "PROBLEMA" | null; readonly em: string | null }
/** uma nota da auditoria: um repasse aceito (R12) ou uma entrada ou saída da Geral (M34); valores em centavos; dia "AAAA-MM-DD" */
export interface NotaFech {
  readonly id: string; readonly tipo: "REPASSE" | "MOVIMENTO" | "DESPESA"; readonly tipoMovimento: "ENTRADA" | "SAIDA" | "ESTORNO" | null;
  readonly natureza: "entrada" | "despesa" | "estorno"; readonly dia: string | null; readonly titulo: string; readonly valor: number;
  readonly lancadaPor: { readonly id: number; readonly nome: string; readonly de: string }; readonly centro: string; readonly categoria: string | null;
  readonly congregacaoId: number | null; readonly comprovante: boolean; readonly arquivo: string | null; readonly estornada: boolean; readonly recibo: string | null;
  /** conta no fechamento (o repasse da congregação que ainda não fechou o relatório não segura o mês) */
  readonly conta: boolean;
  readonly estado: EstadoDaNota; readonly confere: number; readonly travadaEm: string | null;
  readonly problema: { readonly membro: number; readonly nome: string; readonly motivo: string; readonly em: string } | null;
  readonly votos: readonly VotoDaNota[];
  readonly correcao: { readonly id: number; readonly antes: number; readonly depois: number; readonly aceitas: number } | null;
  readonly correcoes: number;
  readonly possoConferir: boolean; readonly possoResponder: boolean; readonly possoPedirCorrecao: boolean;
  /** a despesa da congregação paga pela Geral (#218); null nas outras notas */
  readonly despesa: DespesaNaFila | null;
  /** a despesa sem a nota: fica na fila do conselheiro, e só é conferida quando a nota chegar */
  readonly esperaNota: boolean;
}
/** o que o Conselho Fiscal vê da despesa (r38, "depois"). nota: o nome do arquivo (null: falta a nota); caixa: só na comum, antes e depois dela */
export interface DespesaNaFila {
  readonly congregacao: string; readonly tipo: string; readonly detalhe: string; readonly jeito: "COMUM" | "FIXA"; readonly quemPaga: "GERAL" | "CONGREGACAO";
  readonly de: "CONTA_GERAL" | "ESPECIE"; readonly nota: string | null; readonly aceita: { readonly em: string | null; readonly por: string | null };
  readonly caixa: { readonly antes: number; readonly depois: number } | null;
}
export interface VotoDaCorrecao { readonly id: number; readonly nome: string; readonly eu: boolean; readonly voto: "ACEITA" | "RECUSA" | null; readonly motivo: string | null; readonly em: string | null }
export interface CorrecaoPedida {
  readonly id: number; readonly nota: string; readonly titulo: string; readonly antes: number; readonly depois: number; readonly justificativa: string;
  readonly pedidaPor: { readonly id: number; readonly nome: string }; readonly pedidaEm: string; readonly situacao: "PEDIDA" | "ACEITA" | "RECUSADA";
  readonly votos: readonly { readonly membro: number; readonly nome: string; readonly voto: "ACEITA" | "RECUSA"; readonly motivo: string | null; readonly em: string }[];
  readonly possoVotar: boolean;
}
export interface ItemDaLista { readonly ok: boolean; /** não segura o fechamento, mas avisa (a despesa sem a nota) */ readonly alerta?: boolean; readonly titulo: string; readonly detalhe: string }
export interface VotoDoFinal { readonly id: number; readonly nome: string; readonly eu: boolean; readonly voto: "FECHAR" | "AINDA_NAO" | null; readonly motivo: string | null; readonly em: string | null }
/** o dinheiro de um lado da correção, sem quem deu (o painel do voto: o N1 da reconferência da #159, LGPD) */
export type DinheiroDaCorrecao = Pick<LadoCorrecao, "tipo" | "forma" | "valor" | "voluntaria">;
/** #159: uma folha corrigida pela Geral no mês reaberto (o antes, o depois, o motivo, quem corrigiu e quando), para quem vota o novo fechamento;
 *  de quem deu, só se o nome mudou (`mudouQuem`), sem a ficha nem o nome */
export interface CorrigidaNaReabertura {
  readonly folha: number; readonly congregacao: string; readonly antes: DinheiroDaCorrecao; readonly depois: DinheiroDaCorrecao; readonly mudouQuem: boolean;
  readonly motivo: string; readonly por: string | null; readonly em: string;
}
export interface ReaberturaFech {
  readonly id: number; readonly motivo: string; readonly pedidaPor: { readonly id: number; readonly nome: string }; readonly pedidaEm: string;
  readonly situacao: "PEDIDA" | "REABERTA" | "NEGADA"; readonly decididaEm: string | null;
  /** a data da reunião do Ministério ("AAAA-MM-DD") e a ata, se houver */
  readonly ministerio: string | null; readonly ata: { readonly arquivo: string } | null; readonly ministerioEm: string | null;
  readonly votos: readonly { readonly membro: number; readonly nome: string; readonly voto: "REABRIR" | "NAO"; readonly em: string }[];
}
export interface CongregacaoDoFech {
  readonly id: number; readonly nome: string; readonly area: string | null; readonly notas: number; readonly travadas: number; readonly conferencia: number;
  readonly problema: number; readonly correcoes: number;
}
/** o que a rota financeiro/fechamento devolve: o mês da auditoria ("AAAA-MM"), as notas e, para o Conselho e a Geral, o voto final e o último mês fechado */
export interface PainelFechamento {
  readonly nivel: NivelDoFechamento; readonly hoje: string; readonly mes: string; readonly estado: EstadoDoMesFechamento; readonly fechadoEm: string | null;
  readonly rodada: number; readonly maioria: number; readonly conselheiros: readonly ConselheiroFech[]; readonly souConselheiro: boolean;
  readonly notas: readonly NotaFech[]; readonly correcoesPedidas: readonly CorrecaoPedida[];
  readonly area?: string | null; readonly congregacao?: string | null; readonly congregacoes?: readonly CongregacaoDoFech[];
  readonly final?: {
    readonly acabou: boolean; readonly anteriorFechado: boolean; readonly prestacaoEm: string | null;
    readonly lista: { readonly itens: readonly ItemDaLista[]; readonly pronto: boolean };
    readonly votos: readonly VotoDoFinal[]; readonly possoVotar: boolean;
    /** #159 (o I1 do portão): as folhas que a Geral corrigiu no mês reaberto, e se eu corrigi uma (aí não voto o novo fechamento) */
    readonly corrigidas?: readonly CorrigidaNaReabertura[]; readonly corrigiNaReabertura?: boolean;
  };
  readonly ultimoFechado?: { readonly mes: string; readonly fechadoEm: string | null; readonly reabertura: ReaberturaFech | null } | null;
}
/** uma nota com a trilha (o pedido de correção e o Conselho que confere o pedido) */
export interface NotaComTrilha {
  readonly hoje: string; readonly mes: string; readonly mesFechado: boolean; readonly conselheiros: readonly ConselheiroFech[]; readonly nota: NotaFech;
  readonly trilha: readonly { readonly em: string; readonly quem: string; readonly texto: string }[];
  readonly correcao: (Omit<CorrecaoPedida, "votos" | "nota" | "titulo"> & { readonly votos: readonly VotoDaCorrecao[] }) | null;
}

// ---- o relatório do mês fechado, a aba "Relatório do sistema" (parte 11b, issue #135; rodada 37, "r37-relatorio") ----
export type NivelDoRelatorio = "local" | "area" | "geral" | "conselho";
export interface RepasseDoRelatorio { readonly numero: number; readonly de: string | null; readonly ate: string | null; readonly aceitoEm: string | null; readonly recibo: string | null; readonly valor: number }
export interface DinheiroDoRelatorio {
  readonly dizimos: number; readonly ofertaCulto: number; readonly ofertaVoluntaria: number; readonly nDizimos: number; readonly nCulto: number; readonly nVoluntaria: number;
  readonly nRepasses: number; readonly arrecadado: number; readonly despesas: number; readonly liquido: number; readonly parteGeral: number; readonly provisorio: boolean;
  /** #159: o dia do novo fechamento que refez o relatório pelas folhas, depois de uma reabertura (null: o relatório é o do último repasse) */
  readonly refeitoEm?: string | null;
}
export interface ConselhoDoRelatorio {
  readonly estado: string; readonly fechadoEm: string | null; readonly prestacaoEm: string | null; readonly votos?: readonly string[]; readonly notas?: number; readonly travadas?: number;
}
/** o relatório de uma congregação num mês (os dias em "AAAA-MM-DD"; o dinheiro em centavos; dinheiro null = o relatório ainda não fechou) */
export interface RelatorioDoSistema {
  readonly hoje: string; readonly mes: string; readonly nivel: NivelDoRelatorio; readonly lista: boolean;
  readonly congregacao: { readonly id: number; readonly nome: string; readonly area: string | null };
  readonly repasses: readonly RepasseDoRelatorio[];
  readonly fechou: { readonly dia: string | null; readonly numero: number; readonly recibo: string | null } | null;
  readonly dinheiro: DinheiroDoRelatorio | null;
  readonly folhas: { readonly primeira: number; readonly ultima: number; readonly posterior: number } | null;
  readonly conselho: ConselhoDoRelatorio;
  readonly vaiCom: string | null;
  readonly reabrir: { readonly podePedir: boolean; readonly pedido: boolean } | null;
}
export interface ItemDoRelatorio {
  readonly id: number; readonly nome: string; readonly area: string | null; readonly arrecadado: number | null; readonly liquido: number | null; readonly parteGeral: number | null;
  readonly fechouEm: string | null; readonly vaiCom: string | null;
  /** #159: o dia do novo fechamento que refez o relatório, depois de uma reabertura */
  readonly refeitoEm?: string | null;
}
/** a lista das congregações num mês (a área, a Geral e o Conselho Fiscal) */
export interface ListaDoRelatorio {
  readonly hoje: string; readonly mes: string; readonly nivel: NivelDoRelatorio; readonly itens: readonly ItemDoRelatorio[];
  readonly numeros: { readonly fechados: number; readonly total: number; readonly ultimoAceito: string | null; readonly vaiCom: readonly { readonly nome: string; readonly area?: string | null }[] };
  readonly conselho: ConselhoDoRelatorio;
}

// ---- Para o contador (parte 13, issue #129; rodada 21, "r21-contador", com as respostas dele de 08/12/2026) ----
/** cada mês do ano numa linha: fechado pelo Conselho Fiscal; o 1º que falta fechar; outro que já começou; ainda não começou */
export type EstadoDoMesContador = "fechado" | "agora" | "aberto" | "depois";
export type ChaveDoPacote = "diario" | "razao" | "balancetes" | "base" | "extratos" | "comprovantes" | "patrimonio";
/** pronto até o mês; nenhum mês fechado ainda; sai depois de dezembro; ainda não está no sistema */
export type EstadoDoPacote = "pronto" | "nenhum" | "depois" | "ainda-nao";
export type ItemEntregue = "PACOTE" | "ECD" | "ECF" | "DEMONSTRACOES";
export interface MesDoContador { readonly mes: string; readonly estado: EstadoDoMesContador }
export interface SituacaoDoPacote { readonly itens: readonly { readonly chave: ChaveDoPacote; readonly estado: EstadoDoPacote }[]; readonly emDia: number }
/** o que foi entregue (a mais nova de cada item): o dia, quem anotou e, no pacote, até que mês ia */
export interface EntregaDoContador { readonly dia: string; readonly por: string; readonly ateMes?: number }
export type EntregasDoAno = Partial<Record<ItemEntregue, EntregaDoContador>>;
export interface EscritorioContabil { readonly escritorio: string; readonly contador: string | null }
/** o ano de que a tela fala: os 12 meses, até que mês o pacote está pronto e os prazos (o pacote em janeiro; a ECD e a ECF do ano seguinte) */
export interface AnoDoContador {
  readonly hoje: string; readonly ano: number; readonly anos: readonly number[]; readonly meses: readonly MesDoContador[]; readonly ateMes: number; readonly fechados: number;
  readonly prazos: { readonly pacote: string; readonly ecd: string; readonly ecf: string };
}
/** a Tesouraria Geral: o ano numa linha, o pacote, o escritório e as entregas do ano e do ano passado */
export interface ContadorDaGeral extends AnoDoContador {
  readonly nivel: "geral"; readonly pacote: SituacaoDoPacote; readonly escritorio: EscritorioContabil | null; readonly entregas: EntregasDoAno;
  readonly anoPassado: { readonly ano: number; readonly entregas: EntregasDoAno };
  /** #159 (o M4 do portão): os meses do pacote já mandado refeitos depois do envio ({ mes "AAAA-MM", dia do novo fechamento }) */
  readonly mudouDepoisDoEnvio?: readonly { readonly mes: string; readonly dia: string }[];
}
export interface LinhaDoResultado { readonly rotulo: string; readonly valor: number }
/** o resultado do período no regime de caixa (os centavos) */
export interface ResultadoDoPeriodo {
  readonly receitas: readonly LinhaDoResultado[]; readonly despesas: readonly LinhaDoResultado[]; readonly totalReceitas: number; readonly totalDespesas: number; readonly superavit: number;
}
/** o resumo que abre ao mandar (a Geral) */
export interface ResumoDoContador extends AnoDoContador {
  readonly mesesDoPacote: readonly string[]; readonly pacote: SituacaoDoPacote; readonly escritorio: EscritorioContabil | null; readonly resultado: ResultadoDoPeriodo;
  /** #159: os meses refeitos no novo fechamento de um mês reaberto (o dia do último) */
  readonly refeitos?: readonly { readonly mes: string; readonly dia: string }[];
}
export interface LinhaDoDiario {
  readonly dia: string; readonly tipo: string; readonly historico: string; readonly onde: string; readonly entrada: number; readonly saida: number; readonly entreCentros: number;
}
export interface RazaoDoCentro {
  readonly centro: string; readonly saldoInicial: number; readonly saldoFinal: number;
  readonly linhas: readonly { readonly dia: string; readonly tipo: string; readonly historico: string; readonly valor: number; readonly saldo: number }[];
}
export interface BalanceteDoMes { readonly mes: string; readonly resultado: ResultadoDoPeriodo; readonly saldos: readonly { readonly centro: string; readonly saldo: number }[] }
/** o pacote inteiro, para a planilha: o diário, o razão, os balancetes e o resultado */
export interface PacoteDoContador extends ResumoDoContador {
  readonly diario: readonly LinhaDoDiario[]; readonly razao: readonly RazaoDoCentro[]; readonly balancetes: readonly BalanceteDoMes[];
}
