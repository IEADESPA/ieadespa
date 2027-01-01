// shared/notificacaoDetectores.js
// Um detector por Chave de NotificacaoRegras: consulta a tabela de origem e
// devolve os fatos geradores (quem recebe + de qual registro). O motor
// (shared/notificacoes.js) é quem decide se cria/envia — o detector só
// reaproveita a MESMA leitura que já existe no "alertas" de cada módulo
// (GestaoSeguros, FecharMesTesouraria/PrestacoesContas, RepassesInstitucionais),
// pra não duplicar a regra de negócio de "o que é vencido/atrasado".
//
// Registrar uma regra nova = 1 linha em NotificacaoRegras (migração) + 1
// entrada aqui. O motor em si (AvaliarNotificacoes) não muda.
const { sql } = require("./db");
const trilhas = require("./trilhas");
const ebdSalaAula = require("./ebdSalaAula");

// Seguros (v4.16) — mesma janela de 30 dias e mesmo critério de "vencida"
// que GET /api/seguros/alertas já usa.
async function detectarSegurosVencendo(pool) {
  const result = await pool.request().query(`
    SELECT ApoliceId, Tipo, Seguradora, NumeroApolice, DataFim
    FROM ApolicesSeguro
    WHERE Status = 'ATIVA' AND DataFim <= DATEADD(DAY, 30, CAST(SYSUTCDATETIME() AS DATE))
  `);
  return result.recordset.map(a => ({
    referenciaId: a.ApoliceId,
    fatoGerador: new Date(a.DataFim) < new Date()
      ? `Apólice ${a.NumeroApolice} (${a.Seguradora}, ${a.Tipo}) está VENCIDA desde ${new Date(a.DataFim).toLocaleDateString("pt-BR")}.`
      : `Apólice ${a.NumeroApolice} (${a.Seguradora}, ${a.Tipo}) vence em ${new Date(a.DataFim).toLocaleDateString("pt-BR")}.`
  }));
}

// Prestação de contas (v4.12/Reg. Art. 120) — atrasada é qualquer mês de
// referência anterior ao atual que ainda não fechou PENDENTE→COMPLETA.
async function detectarPrestacaoContasAtrasada(pool) {
  const mesAtual = new Date().toISOString().slice(0, 7);
  const result = await pool.request().input("mesAtual", sql.Char(7), mesAtual).query(`
    SELECT p.PrestacaoId, p.MesReferencia, c.Nome AS congregacaoNome
    FROM PrestacoesContas p
    JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId
    WHERE p.Status = 'PENDENTE' AND p.MesReferencia < @mesAtual
  `);
  return result.recordset.map(p => ({
    referenciaId: p.PrestacaoId,
    fatoGerador: `Prestação de contas de ${p.congregacaoNome} (${p.MesReferencia}) ainda está pendente.`
  }));
}

// Repasse institucional (v4.15) — "parado no malote": mês de referência
// anterior ao atual, ainda sem repasse confirmado.
async function detectarRepasseMaloteParado(pool) {
  const mesAtual = new Date().toISOString().slice(0, 7);
  const result = await pool.request().input("mesAtual", sql.Char(7), mesAtual).query(`
    SELECT RepasseId, OrigemNome, MesReferencia, ValorRepasse
    FROM RepassesInstitucionais
    WHERE Status = 'PENDENTE' AND MesReferencia < @mesAtual
      AND OrigemTipo <> N'DISTRITO'   -- Trava 9-A: o do Distrito tem o aviso próprio (DISTRITO_REPASSE_VENCIDO), com o motivo; aqui sairia em dobro
  `);
  return result.recordset.map(r => ({
    referenciaId: r.RepasseId,
    fatoGerador: `Repasse de ${r.OrigemNome} (${r.MesReferencia}, R$ ${Number(r.ValorRepasse).toFixed(2)}) ainda não foi confirmado.`
  }));
}

// Escalas de Serviço (v5.6) — quem não confirmou recebimento até
// PrazoConfirmacaoDias depois de a escala publicar vira pendência.
// CONVIDADO ou ACEITO (mas não CONFIRMADO/RECUSADO/CANCELADO) do lado do
// serviço já publicado — mesmo critério de shared/escalas.js::
// listarPendenciasConfirmacao, só que aqui é a rodada diária (cron, vB.2)
// que varre TODAS as congregações de uma vez pros administradores de
// escala (PermissaoAlvo 'escalas'); o líder de cada equipe já vê a mesma
// lista em tempo real na tela "Pendências de Confirmação" (GestaoEscalas).
async function detectarConfirmacaoEscalaPendente(pool) {
  const result = await pool.request().query(`
    SELECT a.AlocacaoId, m.Nome AS membroNome, eq.Nome AS equipeNome, s.Descricao AS servicoDescricao, s.DataHora AS dataHora
    FROM EscalasAlocacoes a
    JOIN EscalasServicos s ON s.ServicoId = a.ServicoId
    JOIN EscalasEquipes eq ON eq.EquipeId = a.EquipeId
    JOIN MembroReferencia m ON m.MembroId = a.MembroId
    WHERE s.Status = 'PUBLICADA' AND a.Status IN ('CONVIDADO','ACEITO')
      AND DATEDIFF(DAY, s.PublicadaEm, SYSUTCDATETIME()) >= s.PrazoConfirmacaoDias
  `);
  return result.recordset.map(a => ({
    referenciaId: a.AlocacaoId,
    fatoGerador: `${a.membroNome} (equipe ${a.equipeNome}) ainda não confirmou presença no serviço "${a.servicoDescricao || ""}" de ${new Date(a.dataHora).toLocaleDateString("pt-BR")}.`
  }));
}

// Educação continuada (v6.9) — certificado de trilha vencido ou dentro da
// janela de aviso da trilha (Trilhas.AvisoDias, padrão 60 dias). Reaproveita
// a MESMA leitura que a tela de pendências usa (shared/trilhas.js), com
// escopo "tudo" (a rodada diária varre todas as congregações pra quem tem
// `trilhas_gestao`). A chave de deduplicação é o id da matrícula: VENCENDO
// usa o id positivo e VENCIDA o NEGATIVO — assim o aviso "vence em breve" e
// o aviso "venceu" são dois fatos geradores distintos (a deduplicação de
// criarNotificacao só deixa passar um aviso por chave).
async function detectarFormacaoVencendo(pool) {
  const pendencias = await trilhas.listarPendenciasVencimento(pool);
  return pendencias
    .filter(p => !p.renovacaoEmAndamento)
    .map(p => ({
      referenciaId: p.situacao === "VENCIDA" ? -p.matriculaId : p.matriculaId,
      fatoGerador: p.situacao === "VENCIDA"
        ? `O certificado de ${p.membroNome} na trilha "${p.trilhaNome}" VENCEU em ${trilhas.formatarDataBr(p.validoAte)}${p.congregacaoNome ? ` (${p.congregacaoNome})` : ""}.`
        : `O certificado de ${p.membroNome} na trilha "${p.trilhaNome}" vence em ${trilhas.formatarDataBr(p.validoAte)} (${p.diasParaVencer} dia(s))${p.congregacaoNome ? ` (${p.congregacaoNome})` : ""}.`
    }));
}

// EBD (v6.10) — aluno sem presença há N domingos seguidos (N = Prazos
// EBD_AUSENCIA_DOMINGOS, padrão 3), pelo mesmo cálculo da tela "Alunos
// ausentes" (shared/ebdSalaAula.js). Vai DIRETO para os professores ativos da
// turma (cada fato traz `destinatarios`) — turma sem professor não gera aviso,
// só aparece na tela. A chave é a sequência de faltas (EbdAlertasAusencia):
// a mesma sequência avisa uma vez; se o aluno voltar e sumir de novo, avisa
// de novo.
async function detectarAlunoAusenteEbd(pool) {
  const minimo = await ebdSalaAula.lerMinimoDomingosAusencia(pool);
  const porTurma = await ebdSalaAula.calcularAusenciasPorTurma(pool, { minimo });
  if (porTurma.length === 0) return [];
  const professores = await ebdSalaAula.listarProfessoresAtivosPorTurma(pool);
  const fatos = [];
  for (const turma of porTurma) {
    const destinatarios = professores.get(turma.turmaId) || [];
    if (destinatarios.length === 0) continue;
    for (const sequencia of turma.sequencias) {
      const alertaId = await ebdSalaAula.registrarSequenciaAusencia(pool, { turmaId: turma.turmaId, sequencia });
      fatos.push({
        referenciaId: alertaId,
        destinatarios,
        fatoGerador: ebdSalaAula.textoAlertaAusencia({ ...sequencia, turmaNome: turma.turmaNome, congregacaoNome: turma.congregacaoNome })
      });
    }
  }
  return fatos;
}

// PSC (v7.1) — as quatro regras vêm de shared/psc.js. "Pendente" e "para
// validar" avisam só quem tem psc_gestao E alcança a congregação (cada fato
// traz os próprios destinatários); "para homologar" e "reclassificação
// proposta" vão para quem tem psc_homologacao (a CLI, escopo global). A chave
// de "pendente" é congregação * 10000 + ano: um aviso por exercício.
const psc = require("./psc");
const calendarioDb = require("./calendarioDb");
const canaisDb = require("./canaisDb");
const eventosDb = require("./eventosDb");
const voluntariadoDb = require("./voluntariadoDb");
const setoresTecnicosDb = require("./setoresTecnicosDb");
const vistoriaDb = require("./vistoriaAntecedentesDb");
const mmDb = require("./ministerioMenoresDb");
const protecaoDb = require("./protecaoDb");
const checkinDb = require("./checkinInfantilDb");
const cuidadoDb = require("./cuidadoPastoralDb");
const identidadeDb = require("./identidadeVisualDb");
const criseDb = require("./criseSegurancaDb");

const DETECTORES = {
  SEGUROS_VENCENDO: { tabela: "ApolicesSeguro", detectar: detectarSegurosVencendo },
  PRESTACAO_CONTAS_ATRASADA: { tabela: "PrestacoesContas", detectar: detectarPrestacaoContasAtrasada },
  REPASSE_MALOTE_PARADO: { tabela: "RepassesInstitucionais", detectar: detectarRepasseMaloteParado },
  ESCALA_CONFIRMACAO_PENDENTE: { tabela: "EscalasAlocacoes", detectar: detectarConfirmacaoEscalaPendente },
  FORMACAO_VENCENDO: { tabela: "TrilhaMatriculas", detectar: detectarFormacaoVencendo },
  EBD_ALUNO_AUSENTE: { tabela: "EbdAlertasAusencia", detectar: detectarAlunoAusenteEbd },
  PSC_AVALIACAO_PENDENTE: { tabela: "PscExercicio", detectar: (pool) => psc.detectarAvaliacoesPendentes(pool) },
  PSC_PARA_VALIDAR: { tabela: "PscAvaliacoes", detectar: (pool) => psc.detectarAvaliacoesParaValidar(pool) },
  PSC_PARA_HOMOLOGAR: { tabela: "PscAvaliacoes", detectar: (pool) => psc.detectarAvaliacoesParaHomologar(pool) },
  PSC_RECLASSIFICACAO_PROPOSTA: { tabela: "PscReclassificacoes", detectar: (pool) => psc.detectarReclassificacoesPropostas(pool) },
  // Calendário (v7.2): o prazo de 15/jan avisa quem pode propor e ainda não propôs (30 e 7 dias antes);
  // proposta recusada/absorvida avisa SÓ o proponente; consolidar e homologar vão a quem decide.
  CALENDARIO_PRAZO_PROPOSTAS: { tabela: "CalendarioAnos", detectar: (pool) => calendarioDb.detectarPrazoPropostas(pool, { janelaDias: 30 }) },
  CALENDARIO_PRAZO_URGENTE: { tabela: "CalendarioAnos", detectar: (pool) => calendarioDb.detectarPrazoPropostas(pool, { janelaDias: 7 }) },
  CALENDARIO_PROPOSTA_RECUSADA: { tabela: "CalendarioEventos", detectar: (pool) => calendarioDb.detectarPropostasRecusadas(pool) },
  CALENDARIO_PARA_CONSOLIDAR: { tabela: "CalendarioAnos", detectar: (pool) => calendarioDb.detectarParaConsolidar(pool) },
  CALENDARIO_PARA_HOMOLOGAR: { tabela: "CalendarioAnos", detectar: (pool) => calendarioDb.detectarParaHomologar(pool) },
  // Canais (v7.3): o aviso imediato de conteúdo irregular (CANAIS_OCORRENCIA_NOVA) sai na hora, no ato de avisar,
  // e por isso não tem detector; aqui ficam o prazo vencido, o termo pendente, a troca de senha (que antes confere
  // quem saiu da liderança), canal sem administrador e conferência vencida.
  CANAIS_OCORRENCIA_VENCIDA: { tabela: "CanalOcorrencias", detectar: (pool) => canaisDb.detectarOcorrenciasVencidas(pool) },
  CANAIS_TERMO_PENDENTE: { tabela: "CanalAdministradores", detectar: (pool) => canaisDb.detectarTermosPendentes(pool) },
  CANAIS_TROCA_CREDENCIAL: {
    tabela: "CanalTrocasCredencial",
    detectar: async (pool) => {
      try { await canaisDb.sincronizarSucessoes(pool); } catch (e) { console.error("[CANAIS] sucessão:", e.message); }
      return canaisDb.detectarTrocasCredencial(pool);
    }
  },
  CANAIS_SEM_ADMINISTRADOR: { tabela: "CanaisOficiaisComunicacao", detectar: (pool) => canaisDb.detectarSemAdministrador(pool) },
  CANAIS_CONFERENCIA_VENCIDA: { tabela: "CanaisOficiaisComunicacao", detectar: (pool) => canaisDb.detectarConferenciasVencidas(pool) },
  // Eventos (v7.4): os avisos de organizador designado, convidado para análise/decidido e caixa para conferir saem NA HORA,
  // no ato (por isso não têm detector); aqui ficam a cobrança do convidado sem decisão com o evento perto e o caixa fora do prazo.
  EVENTOS_CONVIDADO_ATRASADO: { tabela: "EventoConvidados", detectar: (pool) => eventosDb.detectarConvidadosAtrasados(pool) },
  EVENTOS_CAIXA_ENCERRAR: { tabela: "EventoCaixas", detectar: (pool) => eventosDb.detectarCaixasForaDoPrazo(pool) },
  // Voluntariado (v7.5): remoção da escala, vaga aberta e rodízio publicado avisam NA HORA, no ato (sem detector); aqui ficam a trava de
  // habitualidade (Art. 135 §1º, II — quem serve escala após escala numa equipe operacional) e o Termo de Adesão ainda sem registro (Art. 133 §8º).
  ESCALA_HABITUALIDADE: { tabela: "EscalasEquipes", detectar: (pool) => voluntariadoDb.detectarHabitualidade(pool) },
  VOLUNTARIADO_TERMO_PENDENTE: { tabela: "VoluntariadoAdesoes", detectar: (pool) => voluntariadoDb.detectarTermosPendentes(pool) },
  // Setores Técnicos (v7.6): a indicação, a candidatura, a interdição emitida, a decisão sobre ela e o pedido de remoção avisam NA HORA, no ato (sem detector); aqui
  // ficam a cobrança DIÁRIA da Diretoria pela interdição sem ratificação e do pedido de remoção ainda não atendido (Art. 50), e o aviso mensal das lideranças
  // em exercício sem Termo de Vistoria de antecedentes (Art. 133 §5º, II, "a").
  SETOR_INTERDICAO_PENDENTE: { tabela: "SetoresTecnicosIntervencoes", detectar: (pool) => setoresTecnicosDb.detectarInterdicoesPendentes(pool) },
  SETOR_REMOCAO_PENDENTE: { tabela: "SetoresTecnicosIntervencoes", detectar: (pool) => setoresTecnicosDb.detectarRemocoesPendentes(pool) },
  VISTORIA_PENDENTES: { tabela: "VistoriasAntecedentes", detectar: (pool) => vistoriaDb.detectarLiderancasSemVistoria(pool) },
  // Ministério com menores (v7.7, Lei 14.811/2024): a retirada da escala, a vaga aberta e a auto-denúncia avisam NA HORA, no ato (sem detector). Aqui ficam a escada
  // de vencimento (60, 30 e 15 dias antes — a renovação leva dias para sair), a sala com menos de dois adultos nos próximos dias, o aviso mensal à Diretoria das
  // certidões a renovar e a cobrança DIÁRIA da auto-denúncia sem decisão.
  MENORES_VENCE_60: { tabela: "VoluntariosHabilitacao", detectar: (pool) => mmDb.detectarVencimentos(pool, { faixa: 60 }) },
  MENORES_VENCE_30: { tabela: "VoluntariosHabilitacao", detectar: (pool) => mmDb.detectarVencimentos(pool, { faixa: 30 }) },
  MENORES_VENCE_15: { tabela: "VoluntariosHabilitacao", detectar: (pool) => mmDb.detectarVencimentos(pool, { faixa: 15 }) },
  MENORES_SALA_SEM_SEGUNDO_ADULTO: { tabela: "EscalasServicos", detectar: (pool) => mmDb.detectarSalasSemSegundoAdulto(pool) },
  MENORES_VISTORIAS_A_RENOVAR: { tabela: "VistoriasAntecedentes", detectar: (pool) => mmDb.detectarVistoriasARenovar(pool) },
  MENORES_AUTODENUNCIA_PENDENTE: { tabela: "MinisterioMenoresAutoDenuncias", detectar: (pool) => mmDb.detectarAutoDenunciaPendente(pool) },
  // Canal com menores fora da regra (dois administradores adultos habilitados e responsável com acesso): um aviso por mês por canal (canaisDb.detectarCanaisComMenoresIrregulares).
  MENORES_CANAL_IRREGULAR: { tabela: "CanaisOficiaisComunicacao", detectar: (pool) => canaisDb.detectarCanaisComMenoresIrregulares(pool) },
  // Proteção de crianças (v7.8, ECA Art. 13): o aviso do incidente novo sai NA HORA, no ato; estes detectores são a rede de segurança e o relógio (12 h, 4 h, vencido) — rodam de
  // hora em hora (ProtecaoVerificador) e na rodada diária, e o motor não duplica aviso.
  PROTECAO_INCIDENTE_NOVO: { tabela: "IncidentesProtecao", detectar: (pool) => protecaoDb.detectarIncidentesNovos(pool) },
  PROTECAO_PRAZO_24H: { tabela: "IncidentesProtecao", detectar: (pool) => protecaoDb.detectarPrazos(pool) },
  PROTECAO_PADRAO_QUEBRAS: { tabela: "IncidentesProtecao", detectar: (pool) => protecaoDb.detectarPadroes(pool) },
  PROTECAO_COMITE_INCOMPLETO: { tabela: "Papeis", detectar: (pool) => protecaoDb.detectarComiteIncompleto(pool) },
  PROTECAO_RESUMO_DIARIO: { tabela: "IncidentesProtecao", detectar: (pool) => protecaoDb.detectarResumoDiario(pool) },
  PROTECAO_CAUTELAR_SEM_DECISAO: { tabela: "IncidenteEnvolvidos", detectar: (pool) => protecaoDb.detectarCautelarSemDecisao(pool) },
  // Check-in infantil (v7.10): a retirada divergente e a segunda via avisam NA HORA, no ato (sem detector). Aqui fica a manhã seguinte: criança que ficou "na sala"
  // depois do serviço, sem retirada registrada (a Igreja precisa provar a quem entregou cada criança).
  CHECKIN_SEM_RETIRADA: { tabela: "CheckinInfantilRegistros", detectar: (pool) => checkinDb.detectarCriancasSemRetirada(pool) },
  // Cuidado pastoral (v7.11): "você é o responsável" e o sinal de risco avisam NA HORA, no ato (sem detector). Aqui fica a manhã: o resumo de cada responsável, o item vencido que subiu
  // de degrau (a rotina diária de NotificacoesAgendador sobe a escada ANTES desta rodada) e os pedidos de oração esperando moderação.
  CUIDADO_RESUMO_DIARIO: { tabela: "CuidadoResumo", detectar: (pool) => cuidadoDb.detectarResumoDiario(pool) },
  CUIDADO_DEGRAU: { tabela: "CuidadoEventos", detectar: (pool) => cuidadoDb.detectarDegraus(pool) },
  CUIDADO_MODERACAO: { tabela: "CuidadoModeracao", detectar: (pool) => cuidadoDb.detectarModeracao(pool) },
  // Identidade Visual (v7.14, Art. 159): só a Diretoria (identidade_visual, nível GLOBAL) é avisada — nada vai aos membros. Um aviso por ciclo quando a triagem começa (16/11),
  // quando a votação abre (ou, se não abriu por falta de finalistas, um por dia até abrir), quando ela é apurada e quando chega a fase da arte (dezembro). A rotina diária
  // (NotificacoesAgendador) abre e apura a votação ANTES desta rodada.
  IDENTIDADE_TRIAGEM: { tabela: "IdentidadeCiclos", detectar: (pool) => identidadeDb.detectarTriagem(pool) },
  IDENTIDADE_VOTACAO: { tabela: "IdentidadeCiclos", detectar: (pool) => identidadeDb.detectarVotacao(pool) },
  IDENTIDADE_APURACAO: { tabela: "IdentidadeCiclos", detectar: (pool) => identidadeDb.detectarApuracao(pool) },
  IDENTIDADE_ARTE: { tabela: "IdentidadeCiclos", detectar: (pool) => identidadeDb.detectarArte(pool) },
  // Segurança da congregação (v7.15): um aviso por regra e por pessoa (Dirigente e Pastor de Área), juntando as congregações dela; repete uma vez por mês e na hora em que mais uma
  // congregação entra na lista (o pedido da imprensa e o aviso da crise saem NA HORA, no ato, sem detector).
  SEGURANCA_PLANO_REVISAO: { tabela: "Congregacoes", detectar: (pool) => criseDb.detectar(pool, "SEGURANCA_PLANO_REVISAO") },
  SEGURANCA_SEM_SIMULADO: { tabela: "Congregacoes", detectar: (pool) => criseDb.detectar(pool, "SEGURANCA_SEM_SIMULADO") },
  SEGURANCA_SEM_VISTORIA: { tabela: "Congregacoes", detectar: (pool) => criseDb.detectar(pool, "SEGURANCA_SEM_VISTORIA") },
  SEGURANCA_AVCB_SEGURO: { tabela: "Congregacoes", detectar: (pool) => criseDb.detectar(pool, "SEGURANCA_AVCB_SEGURO") },
  // Trava 7-C (decisões de 23/10/2026). Regras de dinheiro do voluntário (só avisar): o aviso ao tesoureiro sai NA HORA, ao lançar a saída; aqui fica o resumo do mês para a
  // Tesouraria geral (quem recebeu pagamento com aviso confirmado), uma vez por mês e só se houver caso. Aptidão em departamentos e cargos com crianças: quem ocupa e não está
  // apto, um aviso por pessoa e função a cada mês, à Diretoria e à Proteção de crianças do nível geral (nunca à própria pessoa; sem o motivo).
  TESOURARIA_VOLUNTARIO_PAGO: { tabela: "SaidaAvisosVoluntario", detectar: (pool) => require("./voluntarioPagamentoDb").detectarMensal(pool) },
  MENORES_FUNCAO_SEM_APTIDAO: { tabela: "Lideranca", detectar: (pool) => require("./funcoesMenoresDb").detectar(pool) },
  // v8.1 — AFM e faltas da CLI (Estatuto Art. 27; Regimento Art. 68 e 69). A exclusão e a desmatrícula são apuradas na hora (ao encerrar a reunião) e de novo pela rotina diária
  // ANTES desta rodada; aqui saem os avisos: à pessoa na 2ª falta seguida (antes, não depois), à pessoa e à Secretaria/AFM do nível geral quando a exclusão ou a desmatrícula
  // acontece, e à AFM quando a Reitoria precisa de providência (uma vez por mês enquanto durar).
  CLI_FALTAS_ALERTA: { tabela: "Sessoes", detectar: (pool) => require("./afmDb").detectarAlertaCLI(pool) },
  CLI_EXCLUSAO_FALTAS: { tabela: "CLIExclusoesFaltas", detectar: (pool) => require("./afmDb").detectarExclusoesCLI(pool) },
  AFM_FALTAS_ALERTA: { tabela: "Sessoes", detectar: (pool) => require("./afmDb").detectarAlertaAFM(pool) },
  AFM_DESMATRICULA: { tabela: "AFMDesmatriculas", detectar: (pool) => require("./afmDb").detectarDesmatriculas(pool) },
  AFM_REITORIA: { tabela: "AFMCorpoDocente", detectar: (pool) => require("./afmDb").detectarReitoria(pool) },
  // v8.6 — educação continuada (Regimento Art. 68 §3º e Art. 70 §3º): antes de vencer, não depois — de outubro a dezembro, quem ainda não tem a reciclagem do ano aprovada (e
  // a AFM do nível geral, com a contagem); e, uma vez por mês, quem está sob observação, suspenso ou devendo a repescagem do exame bienal.
  AFM_RECICLAGEM_PENDENTE: { tabela: "AFMReciclagemEdicoes", detectar: (pool) => require("./educacaoContinuadaDb").detectarReciclagemPendente(pool) },
  AFM_EXAME_PENDENTE: { tabela: "AFMExames", detectar: (pool) => require("./educacaoContinuadaDb").detectarExamePendente(pool) },
  // v9.1 — entidades vinculadas: a decretação avisa NA HORA, no ato (sem detector). Aqui ficam o aviso DIÁRIO enquanto corre o prazo de 15 dias da ratificação pela CLI
  // (Regimento Art. 47-A §2º), a caducidade (a rotina também a marca: a intervenção sem ratificação perde a eficácia) e, uma vez por mês, a prestação de contas atrasada (Art. 67).
  ENTIDADE_INTERVENCAO_PRAZO: { tabela: "EntidadeIntervencoes", detectar: (pool) => require("./entidadesVinculadasDb").detectarPrazoIntervencao(pool) },
  ENTIDADE_INTERVENCAO_CADUCADA: { tabela: "EntidadeIntervencoes", detectar: (pool) => require("./entidadesVinculadasDb").detectarCaducadas(pool) },
  ENTIDADE_PRESTACAO_ATRASADA: { tabela: "EntidadesVinculadas", detectar: (pool) => require("./entidadesVinculadasDb").detectarPrestacoesAtrasadas(pool) },
  // v9.2 — expansão: o pedido novo e a decisão da CLI avisam NA HORA, no ato. Aqui fica o parecer da CME vencido (15 dias, Regimento Art. 24 §2º): um aviso por pedido,
  // à CME e ao nível geral (o próprio fato traz os destinatários).
  EXPANSAO_PARECER_VENCIDO: { tabela: "PedidosExpansao", detectar: (pool) => require("./expansaoDb").detectarParecerVencido(pool) },
  // v9.3 — Distrito: o Dízimo Institucional vencido sem repasse (a "retenção da cota", Regimento Art. 126-N, III; um aviso por Distrito e mês) e o balanço anual não
  // enviado ao NIF até 31/03 (um por Distrito e ano), ao nível geral e a quem tem acesso de escopo do Distrito. A análise do NIF avisa NA HORA quem enviou.
  DISTRITO_REPASSE_VENCIDO: { tabela: "RepassesInstitucionais", detectar: (pool) => require("./distritosDb").detectarRepasseVencido(pool) },
  DISTRITO_BALANCO_ATRASADO: { tabela: "DistritoBalancos", detectar: (pool) => require("./distritosDb").detectarBalancoAtrasado(pool) },
  // v9.4 — Missões: o pedido de envio, a espera do Presidente e a decisão avisam NA HORA, no ato. Aqui ficam o parecer da CME vencido (15 dias, Regimento Art. 24 §2º;
  // um por envio, à CME e ao nível geral) e o relatório de campo vencido, que suspende o sustento (um por envio e período, à SEMIADESPA e ao nível geral).
  MISSOES_PARECER_VENCIDO: { tabela: "EnviosMissionarios", detectar: (pool) => require("./missoesDb").detectarParecerVencido(pool) },
  MISSOES_RELATORIO_ATRASADO: { tabela: "RelatoriosCampo", detectar: (pool) => require("./missoesDb").detectarRelatorioAtrasado(pool) },
  // #352 — a revisão do acesso avulso, 1 vez por ano: o aviso à própria pessoa, um por mês, dos 10 meses em diante. O prazo não tira o acesso.
  REVISAO_DE_ACESSO: { tabela: "RecertificacoesAcesso", detectar: (pool) => require("./compliance").detectarRevisaoDeAcesso(pool) }
};

module.exports = { DETECTORES };
