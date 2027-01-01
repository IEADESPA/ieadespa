// Os tipos do módulo Estrutura (o que a rota api/Estrutura devolve).

import type { FichaBase } from "../comum/arrolamento";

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
  /** o Presidente e o Secretário Geral (o mandato vigente): o item "Termos para assinar" do menu */
  readonly assinante?: Assinante | null;
}

/** #255: quem já foi posto e ainda não começou ("Pr. Abel Nogueira começa em 01/01/2027"); só na linha que tem */
export interface ProximoNoCargo { readonly nome: string; readonly inicio: string; readonly texto: string;
  /** #271: o mandato que ainda vai começar e se quem vê pode tirá-lo (só na ficha da congregação e da área) */
  readonly mandatoId?: number | null; readonly podeTirar?: boolean }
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
  /** #271, nas ocupadas: o mandato de quem está e se quem vê pode tirá-lo (o "Tirar ›") */
  readonly mandatoId?: number | null;
  readonly podeTirar?: boolean;
  readonly proximo?: ProximoNoCargo;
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
  /** as linhas do cartão "Cultos" (F2: da agenda da Estrutura; vazio sem agenda mandada) */
  readonly cultos: readonly { readonly dia: number; readonly hora: string; readonly nome: string }[];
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
  /** F6e (r36-novo2): o 2º vago porque o 2º subiu a 1º ("a Sueli"): a tela vira "Escolher o novo 2º ..." */
  readonly subiu?: string;
  /** AAAA-MM-DD: o "Começa em" já escrito (a virada: o "Pôr o novo ›" põe o de AAAA a partir de 01/01) */
  readonly inicio?: string;
  /** #255: o ano que vem já tem alguém: o "Começa em" vem com hoje */
  readonly jaPosto?: boolean;
  /** #325, só na Geral (o cargo dá o acesso sem termo): quem já foi posto e quando começa; o "Começa em" nunca vem com hoje */
  readonly proximo?: { readonly texto: string; readonly inicio: string };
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
  /** #325: veio da planilha e a ficha ainda não está completa: completa-se ali mesmo, antes de pôr no cargo */
  readonly completar?: boolean;
}
/** #325: o que falta na ficha da pessoa escolhida (GET estrutura/candidatos/{membroId}), para quem completa cadastro; para os outros, a quem pedir */
export type FichaACompletar = { readonly pode: true; readonly ficha: FichaBase } | { readonly pode: false; readonly motivo: string };
/** a resposta do "Dar a posse" (POST estrutura/mandatos) */
export interface PosseFeita {
  readonly mandatoId: number;
  readonly rotulo: string;
  readonly lugar: string;
  readonly nome: string;
  readonly inicio: string;
  readonly fim: string;
}
/** F6d (r36-varios): um cargo que a pessoa escolhida já tem — "1º tesoureiro de Liberdade (nº 31)"; `acessoDe`: "tesoureiro de Liberdade" */
export interface CargoQueTem {
  readonly mandatoId: number;
  readonly texto: string;
  readonly acessoDe: string;
  readonly nivel: LugarDoCargo;
  readonly semCargo: boolean;
}
/** uma linha de "Como fica o acesso do João": o módulo, hoje (null: não entra), com o novo cargo e por que cargo */
export interface ModuloComoFica {
  readonly modulo: string;
  readonly nome: string;
  readonly hoje: string | null;
  readonly depois: string | null;
  readonly pelo: string;
  readonly muda: boolean;
}
/** "Um cargo não alarga o outro": as partes da frase (o nome da pessoa entra na tela) */
export interface RegraVariosCargos {
  readonly ganha: string;
  readonly fica: string;
  readonly naoTraz: string;
  readonly soDe: string | null;
}
/** GET estrutura/candidatos/{membroId}: null quando a pessoa não tem cargo nenhum (a tela de sempre) */
export interface JaTem {
  readonly cargos: readonly CargoQueTem[];
  /** o lugar do cargo novo: "Área 4 · 7 congregações", "Liberdade (nº 31)", "a igreja toda" */
  readonly onde: string;
  readonly modulos: readonly ModuloComoFica[];
  readonly regra: RegraVariosCargos | null;
}

/** "O meu acesso no sistema" (GET termos-posse/meu-acesso; r36-varios, o João): um dos meus cargos, no nível dele */
export interface CargoDoMeuAcesso {
  readonly mandatoId: number;
  /** "Pastor da Área 4", "1º tesoureiro de Liberdade", "Sem cargo, perfil de secretário" */
  readonly titulo: string;
  /** "as 7 congregações da Área 4", "só Liberdade (nº 31)", "a igreja toda" */
  readonly onde: string;
  /** "Membros e Estrutura" ou "nenhum módulo ainda" */
  readonly modulos: string;
  readonly nivel: "GLOBAL" | "AREA" | "CONGREGACAO" | "SEM_CARGO";
  /** já vale (o termo aceito e os 90 dias de membro; o da Geral, confirmado por quem dá os acessos) */
  readonly vale: boolean;
  /** "confirmacao": o cargo da Geral que espera a confirmação de quem dá os acessos (#242) */
  readonly falta: "termo" | "tempo" | "confirmacao" | null;
  readonly aPartirDe: string | null;
  /** o acesso sem cargo: até quando */
  readonly ate: string | null;
}
/** onde vejo um módulo: "a Área 4 inteira", "pelo cargo de pastor de área" (só o que já vale) */
export interface ModuloDoMeuAcesso { readonly modulo: string; readonly nome: string; readonly onde: string; readonly pelo: string }
export interface MeuAcesso {
  readonly hoje: string;
  readonly cargos: readonly CargoDoMeuAcesso[];
  readonly modulos: readonly ModuloDoMeuAcesso[];
  /** "O Financeiro das outras 6 congregações da Área 4: o cargo de pastor não traz o Financeiro." */
  readonly naoVe: readonly string[];
  /** "O Financeiro abre direto em Liberdade; o seletor de congregação não mostra as outras." */
  readonly abre: readonly string[];
  /** F6e (r36-saiu): o cargo que acabou há pouco pela disciplina ou pela candidatura (o aviso na Minha vida) */
  readonly acabou: CargoQueAcabou | null;
}
export interface CargoQueAcabou {
  /** "O seu cargo de 1º tesoureiro de Vila Nova acabou" e " em 30/01/2027, com a decisão do processo disciplinar. O Financeiro ... saiu do seu menu." */
  readonly aviso: { readonly forte: string; readonly texto: string };
  /** [["Cargo", ...], ["Acabou em", ...], ["Por quê", ...], ["Depois", ...]] */
  readonly fatos: readonly (readonly [string, string])[];
}
/** GET termos-posse/meus: os meus termos de posse (os do mandato que vale) */
export interface TermoMeuCurto { readonly termoId: number; readonly ano: number; readonly cargo: string; readonly aceito: boolean }

/** o painel da estrutura (GET estrutura/painel; r32-painel, com o texto da virada da r33) */
export type AcaoDoAviso =
  | { readonly rotulo: string; readonly tela: "preencher"; readonly alvo: AlvoPosse }
  | { readonly rotulo: string; readonly tela: "cultos"; readonly congregacaoId: number }
  | { readonly rotulo: string; readonly tela: "assinar" }
  /** F6e (r36-vago): o cargo que acabou por causa: o "Resolver" abre o "o que fazer" (o cartão de `resolver` com a mesma chave) */
  | { readonly rotulo: string; readonly tela: "resolver"; readonly chave: string }
  /** F6e: o termo pendente: "Lembrar" põe o aviso no sino de quem ainda não aceitou */
  | { readonly rotulo: string; readonly tela: "lembrar"; readonly mandatoId: number }
  /** #242: o cargo da Geral que já existia: "Confirmar" (em dois toques) dá o acesso e a cadeira */
  | { readonly rotulo: string; readonly tela: "confirmar"; readonly mandatoId: number }
  /** a Geral, em dezembro: "A diretoria geral de AAAA · Montar ›" abre a virada do executivo (r33-posse "virada") */
  | { readonly rotulo: string; readonly tela: "virada" };
export interface AvisoDoPainel {
  /** #271: o cargo que espera a confirmação também se tira daqui (o mandato), quando quem vê pode */
  readonly tirar?: number;
  readonly chave: string;
  readonly icone: string;
  readonly tom: Tom;
  readonly titulo: string;
  readonly sub: string;
  /** quem vê pode resolver ("Só o que eu preciso resolver") */
  readonly meu: boolean;
  readonly acao: AcaoDoAviso | null;
  readonly etiqueta: { readonly texto: string; readonly tom: Tom } | null;
  /** #255: no cargo vago, quem já foi posto e quando começa */
  readonly depois?: string;
}
export interface Feitos { readonly feitos: number; readonly total: number }
export interface CongregacaoDoPainel {
  readonly id: number; readonly numero: number | null; readonly nome: string;
  /** "sem dirigente · 2 vagos · cultos há 7 meses" */
  readonly texto: string;
  /** a primeira parte, para o celular */
  readonly curto: string;
  readonly etiqueta: { readonly texto: string; readonly tom: Tom };
  readonly emDia: boolean;
}
export interface AreaDoPainel {
  /** null: as congregações sem área */
  readonly id: number | null; readonly nome: string;
  readonly vagos: number; readonly semDirigente: number; readonly termos: number; readonly paraConferir: number;
  /** os dirigentes e o pastor renovados para o ano que vem (r33); só em dezembro ou quando já há renovado */
  readonly renovados: Feitos | null;
}
export interface Painel {
  readonly hoje: string;
  readonly nivel: Nivel;
  /** "em Vila Nova", "na Área 2", "na igreja toda" */
  readonly onde: string;
  readonly numeros: {
    readonly vagos: number; readonly semDirigente: number; readonly termos: number; readonly paraConferir: number; readonly vencem: number;
    readonly renovados: Feitos | null;
    /** F6e (r36-vago): o local, "6 de 7 cargos com gente" (fora de dezembro) */
    readonly comGente: Feitos | null;
  };
  readonly precisa: readonly AvisoDoPainel[];
  /** F6e (r36-vago): os cartões "o que fazer" dos cargos que acabaram por causa (o local; só quem põe o cargo) */
  readonly resolver: readonly OQueFazer[];
  /** o local: quem vence em 31/12 e o que perde */
  readonly virada: { readonly ano: number; readonly faltam: string; readonly vencem: readonly { readonly nome: string; readonly sub: string }[]; readonly nota: string } | null;
  /** a área: quem precisa de atenção primeiro */
  readonly congregacoes: readonly CongregacaoDoPainel[] | null;
  /** a Geral: as áreas */
  readonly areas: readonly AreaDoPainel[] | null;
}

// ---------- F6e, O CARGO VAGO (r36-vago) ----------
/** "1º tesoureiro vago: o que fazer": a 2ª passa a 1ª e depois se escolhe o novo 2º */
export interface OQueFazer {
  readonly chave: string;
  readonly titulo: string;
  /** "desde 30/01" */
  readonly desde: string | null;
  readonly passos: readonly {
    readonly titulo: string; readonly sub: string; readonly subCurto?: string; readonly depois?: boolean;
    readonly acao?: { readonly rotulo: string; readonly tela: "subir"; readonly mandatoId: number };
  }[];
  readonly nota: string;
  readonly notaCurta: string;
  /** "Passar a Sueli a 1ª" (o botão do celular) */
  readonly botao: string;
}
/** GET estrutura/subir/{mandatoId}: a tela "O 2º passa a 1º" (r36-subir) */
export interface TelaDoSubir {
  readonly titulo: string; readonly sub: string;
  readonly sobe: { readonly mandatoId: number; readonly nome: string; readonly sub: string };
  /** "2º tesoureiro" → "1º tesoureiro", até o fim do mandato */
  readonly de: string; readonly para: string; readonly ate: string;
  readonly confirmo: string;
  readonly termo: { readonly titulo: string; readonly assinaturas: readonly { readonly quem: string; readonly situacao: string; readonly dono: boolean }[] } | null;
  readonly vai: readonly { readonly icone: string; readonly forte: string; readonly texto: string }[];
  readonly nota: string;
  readonly botao: string;
  readonly lugar: { readonly tipo: LugarDoCargo; readonly id: number | null; readonly nome: string };
}
export interface SubiuFeito { readonly mandatoId: number; readonly termoId: number | null; readonly nome: string; readonly rotulo: string; readonly lugar: string }
export type TipoDoVago = "subir" | "novo2" | "primeiro" | "dirigente" | "pastor" | "geral" | "outro";
export type AcaoDoVago =
  | { readonly tela: "subir"; readonly mandatoId: number }
  | { readonly tela: "preencher"; readonly alvo: AlvoPosse }
  | { readonly tela: "ficha"; readonly congregacaoId: number }
  | { readonly tela: "area"; readonly areaId: number };
export interface CausaDoFim { readonly chave: string; readonly texto: string; readonly curto: string; readonly tom: "verm" | "roxo" | "azul" | "cinza" }
/** uma linha dos cargos vagos (r36-area; a Geral, r36-geral, com a causa e quem saiu) */
export interface LinhaDoVago {
  readonly chave: string; readonly tipo: TipoDoVago; readonly lugarTipo: LugarDoCargo; readonly lugarId: number | null;
  /** "7 · Vila Nova" ou "Área 2" */
  readonly congregacao: string;
  readonly cargo: string; readonly desde: string | null;
  readonly oQueFalta: string; readonly quemResolve: string; readonly voce: boolean; readonly daGeral: boolean;
  readonly acao: AcaoDoVago | null;
  /** #255: quem já foi posto e quando começa */
  readonly depois?: string;
  /** só a Geral */
  readonly quemSaiu?: string | null; readonly causa?: CausaDoFim | null; readonly cargoGeral?: string; readonly onde?: string;
  readonly desdeGeral?: string | null; readonly oQueFaltaGeral?: string;
}
export interface CargosVagos {
  readonly hoje: string; readonly nivel: Nivel;
  /** "da Área 2", "a igreja toda", "de Vila Nova" */
  readonly onde: string;
  readonly numeros: { readonly vagos: number; readonly semDirigente: number; readonly esperandoSubir: number; readonly seus: number; readonly daGeral: number };
  readonly linhas: readonly LinhaDoVago[];
  /** a área: a diretoria da área está toda com gente */
  readonly areaCompleta: boolean | null;
}

// ---------- o TERMO DE POSSE (F4: r34-posse e r35-assinar, só com a senha) — o que a rota api/EstruturaTermos devolve ----------
export type Assinante = "PRESIDENTE" | "SECRETARIO";
/** uma das quatro assinaturas: quem tomou posse, quem deu a posse, o Presidente e o Secretário Geral */
export interface AssinaturaTermo {
  readonly papel: string;
  readonly nome: string;
  /** "05/01/2027, às 18h20" (Brasília) ou "" */
  readonly quando: string;
  /** "com a senha · celular Android", "ao pôr no cargo"... ou "" */
  readonly como: string;
  readonly feita: boolean;
}
/** o termo sem o texto: os fatos, as assinaturas e o que falta */
export interface ResumoTermo {
  readonly termoId: number;
  readonly ano: number;
  readonly protocolo: string;
  readonly codigo: string;
  /** o cargo em minúsculas ("1º secretário") */
  readonly rotulo: string;
  /** "Vila Nova (7)" ou "Área 2" */
  readonly onde: string;
  /** "1º secretário de Vila Nova (nº 7), Área 2" */
  readonly cargo: string;
  /** a função como sai no termo ("1º Secretário", "Dirigente", "Pastor de área") */
  readonly funcao: string;
  /** o termo do dirigente: a parte 1 é o Art. 117 do Regimento */
  readonly dirigente: boolean;
  readonly mandato: string;
  readonly inicio: string;
  readonly fim: string;
  readonly pessoa: string;
  readonly postoPor: string | null;
  readonly postoEm: string;
  readonly aceito: boolean;
  readonly aceitoEm: string;
  readonly aparelho: string | null;
  /** quantas das quatro assinaturas estão feitas */
  readonly feitas: number;
  /** "falta a pessoa aceitar", "faltam o Presidente e o Sec. Geral", "falta o Secretário Geral", "falta o Presidente" ou "completo" */
  readonly falta: string;
  readonly assinaturas: readonly AssinaturaTermo[];
  readonly resumoCurto: string | null;
}
/** uma cláusula da parte 1: [o título, o texto] ("QUALIFICAÇÃO:", "...") */
export type ClausulaTermo = readonly [string, string];
/** as três partes do texto e a frase do aceite */
export interface PartesTermo {
  readonly titulo: string;
  readonly parte1: readonly ClausulaTermo[];
  readonly parte2: string;
  readonly parte3: string;
  readonly frase: string;
}
/** o meu termo, com o texto (GET /termos-posse/meu/{id}) */
export interface MeuTermo extends ResumoTermo, PartesTermo {
  /** o mandato ainda vale (o aceite só vale com o mandato aberto) */
  readonly aberto: boolean;
  /** r37-modelo: de que modelo vem a parte 1 ("o modelo “Líder da EBD”, de hoje"); null no termo já aceito */
  readonly modeloDaParte1: string | null;
}
/** o aceite feito (POST /termos-posse/meu/{id} e /balcao/{id}) */
/** F5: o acesso que o aceite liga (null: o cargo não dá acesso por aqui) */
export interface AcessoDoAceite {
  readonly vale: boolean;
  readonly rotulo: string;
  /** AAAA-MM-DD: o mandato do ano que vem (a virada) ou os 90 dias de membro */
  readonly aPartirDe: string | null;
}

export interface AceiteFeito {
  readonly aceitoEm: string;
  readonly codigo: string;
  readonly aparelho: string;
  readonly resumoCurto: string;
  readonly acesso?: AcessoDoAceite | null;
  /** F5: a MESMA sessão reassinada com o crachá novo (a resposta de entrada do login), quando o acesso já vale */
  readonly entrada?: unknown;
}

/** os grupos das pílulas de r34-area */
export type GrupoTermo = "AREA" | "DIRIGENTE" | "LOCAL" | "OUTRAS";
/** uma linha de "Termos de posse" (r34-area): o PDF, só de quem a pessoa pôs no cargo (ou o Presidente e o Secretário Geral) */
export interface TermoDaLista extends ResumoTermo {
  readonly grupo: GrupoTermo;
  readonly pdf: boolean;
}
/** GET /termos-posse/lista: os termos do alcance de quem vê */
export interface TermosDoNivel {
  readonly hoje: string;
  readonly nivel: Nivel;
  readonly ano: number;
  readonly lugar: string;
  readonly numeros: { readonly termos: number; readonly completos: number; readonly faltaGeral: number; readonly esperandoPessoa: number };
  readonly lista: readonly TermoDaLista[];
}
/** uma linha de "Termos para assinar" (r34-pres, r34-secg): o termo de todo mundo, com o que está pronto para eu assinar */
export interface TermoDoLote {
  readonly termoId: number;
  readonly ano: number;
  readonly pessoa: string;
  readonly rotulo: string;
  readonly onde: string;
  readonly areaId: number | null;
  readonly area: string;
  readonly grupo: GrupoTermo;
  readonly aceito: boolean;
  /** "05/01, 18h20" ou "05/01, no balcão" */
  readonly aceitoEm: string;
  readonly deuPosse: string;
  readonly presidenteAssinou: boolean;
  readonly secretarioAssinou: boolean;
  /** aceito pela pessoa, ainda sem a minha assinatura, com o mandato valendo */
  readonly pronto: boolean;
  readonly euAssinei: boolean;
}
/** GET /termos-posse/assinar: o lote do Presidente ou do Secretário Geral */
export interface LoteDoAssinante {
  readonly hoje: string;
  readonly papel: Assinante;
  readonly papelNome: string;
  readonly ano: number;
  readonly numeros: { readonly termos: number; readonly aceitos: number; readonly prontos: number; readonly esperandoPessoa: number; readonly euAssinei: number; readonly presidenteAssinou: number };
  readonly lista: readonly TermoDoLote[];
}
/** POST /termos-posse/assinar: quantos assinei e quantos ficaram de fora (a lista mudou no meio) */
export interface LoteAssinado { readonly assinados: number; readonly deFora: number }
/** GET /termos-posse/termo/{id}: o termo aberto; o texto e as folhas (r34-termo), só para quem baixa o PDF */
export interface TermoAberto extends ResumoTermo, Partial<PartesTermo> {
  readonly modelo: string;
  readonly pdf: boolean;
  readonly cabecalho?: string;
  readonly emitidoEm?: string;
  readonly qrSvg?: string;
  /** "termo-2027-debora-lima.pdf" */
  readonly arquivo?: string;
  /** a secretaria que não baixa o PDF lê as três partes sem a qualificação (o CPF e o endereço) */
  readonly semQualificacao?: boolean;
}

/** os modelos da parte 1 do termo (r34-modelos; só a Geral): GET /api/termos-posse/modelos. O `exemplo` é a parte 1 montada com o texto de hoje,
 *  com o que o sistema preenche entre colchetes ("[congregação]"); o modelo do dirigente (`regimento`) é o Art. 117 e não se muda. */
export interface ModeloTermo {
  readonly chave: string; readonly nome: string; readonly quemUsa: string; readonly texto: string; readonly regimento: boolean; readonly termos: number;
  /** r37-modelo: criado hoje (a lista mostra "novo hoje") */
  readonly novoHoje: boolean;
  readonly exemplo: readonly (readonly [string, string])[];
}
/** r37-modelo, "+ Modelo novo": um cargo da lista com termo. `modelo` null = usa hoje "Outras funções com acesso" (se escolhe); com nome = já tem modelo
 *  (travado). `aceitos`: os termos do cargo já aceitos no ano (ficam como foram aceitos). */
export interface CargoDoModelo { readonly id: number; readonly nome: string; readonly nivel: string; readonly modelo: string | null; readonly aceitos: number }
export interface ModelosDoTermo {
  readonly hoje: string; readonly ano: number; readonly lista: readonly ModeloTermo[];
  /** r37-modelo: o começo da cláusula do serviço, igual em todos ("O OUTORGADO assume, de [data da posse] ... para "), e os cargos */
  readonly novo: { readonly prefixo: string; readonly cargos: readonly CargoDoModelo[] };
}
/** r37-modelo: o modelo que se acabou de salvar (POST /api/termos-posse/modelos, 201): a lista mostra o aviso e "O que acontece agora" */
export interface ModeloSalvo {
  readonly chave: string; readonly nome: string; readonly quemUsa: string; readonly cargos: readonly string[]; readonly aceitos: number; readonly ano: number;
}

/** #330: "fin_totais" são só os totais do Financeiro (quanto entrou e saiu por mês), no lugar do "financeiro", só nos cargos da área.
 *  os módulos que um cargo pode ter no perfil (os três do lançamento), os departamentos (#194) e as despesas da congregação (#137: "despesas" cadastra, "despesas_ver" só vê;
 *  um ou outro, só nos cargos da congregação e da área) */
export type ModuloDoPerfil = "membros" | "financeiro" | "estrutura" | "fin_totais" | "deptos" | "despesas" | "despesas_ver";
export type NivelDoCargo = "CONGREGACAO" | "AREA" | "GERAL";
/** o perfil de acesso de um cargo (r36-perfis; só a Geral): GET /api/estrutura/perfis. `pessoas`: quantas estão no cargo hoje. */
export interface PerfilDoCargo {
  readonly cargoId: number; readonly nome: string; readonly nivel: NivelDoCargo; readonly posicoes: number;
  readonly modulos: readonly ModuloDoPerfil[]; readonly pessoas: number;
  /** o cargo da Geral (#242): o papel de onde vem o acesso (Permissões › Papéis); null nos outros. O perfil dele é só para ler nesta tela */
  readonly papel: string | null;
  /** o módulo que o cargo só VÊ (o Secretário Geral: o Financeiro; decisão de 09/12/2026): não se liga, a tela diz "só vê" */
  readonly soVe: readonly ModuloDoPerfil[];
}
export interface PerfisDosCargos { readonly hoje: string; readonly grupos: readonly { readonly nivel: NivelDoCargo; readonly cargos: readonly PerfilDoCargo[] }[] }
/** "Quem tem este cargo": GET /api/estrutura/perfis/{cargoId}. `valendo`: o termo aceito; na Geral, desde a posse (null: só a cadeira, o papel não dá acesso).
    `espera`: o cargo da Geral que ainda espera a confirmação de quem dá os acessos */
export interface QuemTemOCargo {
  readonly cargo: { readonly cargoId: number; readonly nome: string };
  readonly pessoas: readonly { readonly mandatoId: number; readonly nome: string; readonly rotulo: string; readonly lugar: string; readonly numero: number | null; readonly valendo: boolean | null; readonly espera?: true;
    /** #271: quem foi posto e ainda não começou (o dia), e se quem vê pode tirar */
    readonly comeca?: string; readonly podeTirar?: true;
    /** #325: o cargo da Geral que acaba em 31/12: pôr o nome do ano que vem */
    readonly porONovo?: AlvoPosse }[];
}
/** POST /api/estrutura/perfis/{cargoId} */
export interface PerfilSalvo { readonly mudou: boolean; readonly sessoesEncerradas: number; readonly cargo: PerfilDoCargo }

/** os acessos dos cargos (r36-varios, local e área; a Geral escolhe a área): GET /api/estrutura/acessos[?congregacao=|?area=] */
/** "geral": o acesso sem cargo, dado pela Geral, com o termo aceito (F6c) */
export type SituacaoDoAcesso = "ok" | "termo" | "vago" | "geral";
export interface LinhaDoAcesso {
  readonly cargoId: number; readonly posicao: number; readonly rotulo: string; readonly cobrado: boolean;
  readonly lugarTipo: "CONGREGACAO" | "AREA"; readonly lugarId: number; readonly lugarNome: string;
  readonly situacao: SituacaoDoAcesso;
  /** o vago */
  readonly vagoDesde?: string | null; readonly podePreencher?: boolean;
  readonly proximo?: ProximoNoCargo;
  /** quem está no cargo */
  readonly mandatoId?: number; readonly membroId?: number; readonly nome?: string; readonly aceitoEm?: string | null; readonly postoEm?: string | null;
  /** F6e: subiu de 2º a 1º e o acesso vale pelo termo de 2º já aceito ("subiu de 2ª em 01/02") */
  readonly subiuEm?: string; readonly subiuDe?: string;
  readonly voce?: boolean;
  /** os outros cargos da pessoa, noutros lugares ("tesoureiro da Área 2") */
  readonly outros?: readonly { readonly nivel: "CONGREGACAO" | "AREA" | "GLOBAL"; readonly texto: string }[];
  /** o acesso sem cargo (F6c): o cargo de que vem o perfil e até quando vale */
  readonly semCargo?: boolean; readonly perfil?: string | null; readonly ate?: string;
}
export interface AcessosDaCongregacao {
  readonly tipo: "congregacao"; readonly hoje: string; readonly nivel: "local" | "area" | "geral";
  readonly congregacao: { readonly id: number; readonly nome: string; readonly numero: number | null; readonly area: { readonly id: number; readonly nome: string } | null };
  readonly numeros: { readonly comAcesso: number; readonly peloCargo: number; readonly semCargo: number; readonly esperando: number; readonly vagos: number };
  readonly linhas: readonly LinhaDoAcesso[];
}
export interface AcessosDaArea {
  readonly tipo: "area"; readonly hoje: string; readonly nivel: "local" | "area" | "geral";
  readonly area: { readonly id: number; readonly nome: string; readonly congregacoes: number };
  /** só para a Geral: as áreas para escolher */
  readonly areas?: readonly { readonly id: number; readonly nome: string }[];
  readonly numeros: { readonly comAcesso: number; readonly esperando: number; readonly vagos: number; readonly doisNiveis: number };
  readonly congregacoes: readonly { readonly id: number; readonly nome: string; readonly numero: number | null; readonly comAcesso: number; readonly esperando: number;
    readonly vagos: number; readonly olhar: { readonly texto: string; readonly tom: "verm" | "ouro" | "verde" } }[];
  readonly diretoria: readonly LinhaDoAcesso[];
  readonly doisNiveis: readonly { readonly membroId: number; readonly nome: string; readonly cargos: readonly string[] }[];
}
export type AcessosDosCargos = AcessosDaCongregacao | AcessosDaArea;
export interface Lembrado { readonly criada: boolean; readonly nome: string }
/** POST /api/estrutura/confirmar/{mandatoId} (#242) */
/** #271, "Tirar do cargo": GET e POST /api/estrutura/tirar/{mandatoId} */
export interface TelaDoTirar { readonly hoje: string; readonly mandatoId: number; readonly pessoa: string; readonly rotulo: string; readonly situacao: string;
  readonly lugar: { readonly tipo: "CONGREGACAO" | "AREA" | "GLOBAL"; readonly id: number | null; readonly nome: string };
  readonly vai: readonly { readonly icone: string; readonly forte: string; readonly texto: string }[] }
export interface TiradoDoCargo { readonly mandatoId: number; readonly rotulo: string; readonly lugar: string; readonly nome: string }
export interface CargoConfirmado { readonly mandatoId: number; readonly rotulo: string; readonly nome: string; readonly inicio: string; readonly fim: string }

/** o acesso sem cargo, a exceção (r36-varios "dar"; só a Geral): GET /api/estrutura/sem-cargo */
export interface AcessoSemCargo {
  readonly mandatoId: number; readonly membroId: number; readonly nome: string;
  readonly lugarTipo: "CONGREGACAO" | "AREA"; readonly lugarId: number; readonly lugarNome: string; readonly numero: number | null;
  /** "Secretário (1º e 2º) · na congregação" */
  readonly perfil: string; readonly inicio: string; readonly ate: string; readonly postoEm: string | null; readonly aceitoEm: string | null; readonly motivo: string;
}
export interface PerfilParaDar { readonly cargoId: number; readonly nome: string; readonly nivel: "CONGREGACAO" | "AREA"; readonly posicoes: number; readonly rotulo: string }
export interface TelaSemCargo {
  readonly hoje: string;
  readonly semCargo: readonly AcessoSemCargo[];
  readonly perfis: readonly PerfilParaDar[];
  readonly lugares: { readonly congregacoes: readonly { readonly id: number; readonly nome: string; readonly numero: number | null; readonly area: string | null }[];
    readonly areas: readonly { readonly id: number; readonly nome: string }[] };
  /** o "Até" vai no máximo a 31/12 do ano de hoje */
  readonly ateMaximo: string;
}
/** POST /api/estrutura/sem-cargo */
export interface SemCargoDado { readonly mandatoId: number; readonly termoId: number | null; readonly nome: string; readonly lugar: string; readonly perfil: string; readonly fim: string }
/** POST /api/estrutura/sem-cargo/{mandatoId} */
export interface SemCargoTirado { readonly nome: string; readonly sessoesEncerradas: number }

/** a virada do ano da Geral (GET estrutura/virada; r33-posse "virada"): os dirigentes e os pastores de área de agora e quem continua no ano que vem */
export type EstadoDaVirada = "A_MANDAR" | "MANDADO" | "NAO_CONTINUA" | "NOVO_POSTO" | "SEM_NINGUEM";
export interface LinhaDaVirada {
  readonly chave: string;
  readonly lugarTipo: "CONGREGACAO" | "AREA";
  readonly lugarId: number;
  readonly numero: number | null;
  /** "7 · Vila Nova" ou "Área 2" */
  readonly titulo: string;
  /** "Pr. Abel Nogueira · continua em 2027", "Pb. Sérgio Alves não continua · sai em 31/12" */
  readonly sub: string;
  readonly estado: EstadoDaVirada;
  readonly marcada: boolean;
  /** a marca se tira (e se põe de volta) só até o termo do ano que vem sair */
  readonly podeMarcar: boolean;
  /** o mandato de agora (o que vence em 31/12); null sem ninguém no cargo */
  readonly mandatoId: number | null;
  /** "Pôr o novo ›": o cargo do ano que vem, a partir de 01/01 */
  readonly porONovo: AlvoPosse | null;
}
export interface GrupoDaVirada { readonly linhas: readonly LinhaDaVirada[]; readonly continuam: number; readonly total: number }
export interface Virada {
  readonly hoje: string;
  /** o ano que vem (2027) e o de agora (2026) */
  readonly ano: number;
  readonly deAno: number;
  readonly numeros: {
    readonly dirigentes: { readonly continuam: number; readonly total: number };
    readonly pastores: { readonly continuam: number; readonly total: number };
    readonly paraPor: number;
    /** o que vai no "Mandar os N termos" (os marcados ainda sem o termo do ano que vem) */
    readonly aMandar: { readonly total: number; readonly dirigentes: number; readonly pastores: number };
    /** os dias até 31/12 */
    readonly dias: number;
  };
  /** os dirigentes, por área (a congregação sem área no fim, em "Sem área", com id null) */
  readonly areas: readonly (GrupoDaVirada & { readonly id: number | null; readonly nome: string })[];
  readonly pastores: GrupoDaVirada;
}
/** POST /api/estrutura/virada */
export interface ViradaMandada { readonly ano: number; readonly mandados: number; readonly dirigentes: number; readonly pastores: number }

/** a linha da diretoria de janeiro (r33-posse "janeiro"): VALENDO (com o aceite, ou sem termo), TERMO (esperando o aceite) ou VAGO (com o "Preencher ›") */
export type EstadoDoAno = "VALENDO" | "TERMO" | "VAGO";
export interface LinhaDoAno {
  readonly chave: string;
  readonly cargoId: number;
  readonly posicao: number;
  readonly rotulo: string;
  readonly cobrado: boolean;
  readonly estado: EstadoDoAno;
  /** "Dirigente · Pr. Abel Nogueira" ou "Vice-dirigente: vago" */
  readonly titulo: string;
  /** "renovado pela Geral · aceito em 18/12", "posta hoje · esperando o aceite dela", "vago desde 01/01" */
  readonly sub: string;
  readonly nome?: string;
  readonly mandatoId?: number | null;
  readonly vagoDesde?: string | null;
  /** só no vago: quem vê pode pôr aquele cargo (o servidor marca, como na ficha) */
  readonly podePreencher: boolean;
  readonly proximo?: ProximoNoCargo;
}
/** GET /estrutura/diretoria-do-ano/{id} (?tipo=area): a diretoria do ano novo de um lugar */
export interface DiretoriaDoAno {
  readonly hoje: string;
  readonly ano: number;
  readonly deAno: number;
  readonly lugar: { readonly tipo: "CONGREGACAO" | "AREA"; readonly id: number; readonly nome: string; readonly numero: number | null };
  readonly linhas: readonly LinhaDoAno[];
  readonly vagos: number;
  readonly total: number;
  /** quem vê é o dirigente (ou o pastor de área) que a Geral renovou: o aviso diz "Você continua, porque a Geral renovou" */
  readonly voceRenovado: boolean;
  /** o exemplo do aviso: o primeiro tesoureiro vago ("o 2º tesoureiro não entra na tesouraria"), ou null */
  readonly tesoureiroVago: string | null;
}

/** #244: quem lidera cada departamento e secretaria (GET estrutura/departamentos), no nível de quem vê */
export interface DepartamentoCurto { readonly id: number; readonly nome: string; readonly curto: string; readonly tipo: "DEPARTAMENTO" | "SECRETARIA_ADJUNTA" }
export interface LiderancaDoLugar {
  readonly cargoId: number | null;
  /** "Líder local" */
  readonly cargo: string;
  /** "Líder local da UMADESPA" */
  readonly cargoNome: string | null;
  readonly lider: { readonly mandatoId: number; readonly nome: string; readonly inicio: string; readonly fim: string; readonly comecou: boolean } | null;
  /** o que quem vê pode fazer aqui */
  readonly acao: "POR" | "TROCAR" | null;
}
interface Lugar { readonly id: number; readonly nome: string }
interface UmDepartamento {
  readonly hoje: string;
  readonly pilulas: readonly DepartamentoCurto[];
  readonly departamento: DepartamentoCurto & { readonly sigla: string; readonly gente: string; readonly quem: string };
  readonly pessoas: number;
  readonly lider: LiderancaDoLugar;
}
export interface DepartamentosDaCongregacao { readonly nivel: "local"; readonly hoje: string; readonly lugar: Lugar; readonly lugares: readonly Lugar[]; readonly linhas: readonly (DepartamentoCurto & LiderancaDoLugar & { readonly pessoas: number })[] }
export interface DepartamentosDaArea extends UmDepartamento { readonly nivel: "area"; readonly area: Lugar; readonly linhas: readonly (Lugar & LiderancaDoLugar & { readonly pessoas: number })[] }
export interface DepartamentosDaGeral extends UmDepartamento { readonly nivel: "geral"; readonly comLider: number; readonly congregacoes: number;
  readonly linhas: readonly (Lugar & LiderancaDoLugar & { readonly comLider: number; readonly congregacoes: number })[] }
export type DepartamentosDoNivel = DepartamentosDaCongregacao | DepartamentosDaArea | DepartamentosDaGeral;
