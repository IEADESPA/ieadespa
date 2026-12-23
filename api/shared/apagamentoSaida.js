// shared/apagamentoSaida.js (FASE 10, Membros, missão B, r29-guardado, 23/12/2026) — o APAGAMENTO de quem saiu do rol, sozinho, na rotina diária. Os prazos são da
// decisão do responsável (docs/plano/fase-10-registro-ate-02-12-2026.md, "O que fica guardado para sempre"):
//   30 dias depois da saída: a carta, os cargos e funções, as escalas, os contatos e a família;
//   1 ano depois: a linha do tempo, a EBD e os cursos, o batismo e o casamento, o resto da ficha;
//   ficam para sempre: o nome, a matrícula, o nascimento, a data e a causa da saída, a congregação de onde saiu e o que a contabilidade e a lei mandam guardar.
// A conta começa no dia da saída com carta (SaidasDoRol.DiaSaida) ou no dia da reunião que aprovou o abandono (ProcedimentosAbandono.DataHomologacao; com
// recurso sem resposta, espera). Quem voltou (VoltouEm) ou já não está DESLIGADO não tem mais nada apagado; só a carta, que vence para todos.
//
// Cada pessoa é uma transação curta com a trava da escada, e tudo se confere de novo lá dentro: a volta no mesmo instante espera, ou é ela que para o apagamento.
// Os arquivos (a foto, os documentos da indicação) saem depois do commit. O passo é idempotente: o que falhou fica para a próxima rodada, e a rotina diz que falhou.
//
// TABELAS diz o destino de cada tabela com a pessoa. O roteiro e2e-113 confere esta lista com o catálogo do banco: tabela nova sem decisão aqui o derruba.
const { sql } = require("./db");
const { emTransacao } = require("./transacaoCurta");
const { obterTrava } = require("./financeiroSeguro");
const { registrarAuditoria, registrarAuditoriaNaTransacao } = require("./auditoria");
const { LIMPAR_ENDERECO_LINHAS } = require("./territorio");
const { etapaDevida } = require("./saidaMembro");
const minimizacao = require("./minimizacaoLgpd");
const { nomeAnonimizadoAluno } = require("./ebdLgpd");

const LOTE = 200;            // pessoas por rodada (o resto fica para o dia seguinte)
const ORCAMENTO_MS = 20000;  // o tempo que a rotina diária dá a este passo

const TABELAS = Object.freeze({
  // a primeira leva
  ETAPA_1: ["CargosMinisteriaisHistorico", "Consagracoes", "MembrosMinisterios", "EbdTurmaProfessores", "EscalasTrocas", "EscalasAlocacoes", "EscalasEquipeMembros", "EscalasRodizioGrupoMembros",
    "EscalasIndisponibilidades", "VinculosFamiliares", "ComunicacaoConsentimentos", "ComunicacaoEntregas", "NotificacaoPreferencias", "PushInscricoesMembro", "CodigosAcessoMembro", "MembroPins",
    "SenhasPessoa", "SolicitacoesEdicaoPessoa", "PreCadastros"],
  // o resto, com 1 ano
  ETAPA_2: ["MarcosMembro", "CandidatosBatismo", "Casamentos", "ApresentacoesCrianca", "EbdAlunos", "TrilhaMatriculas", "CertificadosEmitidos", "AFMReciclagemResultados", "AFMExameResultados",
    "AFMTurmaAlunos", "AFMAproveitamentos", "AFMCursoMatriculas", "TransferenciasCongregacao", "CartasTransito", "LicencasCandidatura", "CredenciaisEclesiasticas", "CarteirinhasQr",
    "CarteirinhasPedidos", "CarteirinhasImpressas", "ConquistasDesbloqueadas", "ConquistasEventos", "FichasPendencias", "CasosCadastroGeral", "TentativasContatoAbandono", "Notificacoes"],
  // o próprio registro da saída (a data, o protocolo, a ata): fica
  A_SAIDA: ["SaidasDoRol", "ProcedimentosAbandono", "Falecimentos"],
  // a contabilidade e o dinheiro
  CONTABILIDADE: ["Dizimistas", "FinLancamentos", "FinDizimosDigitais", "FinLivroBlocos", "FinMesesFechamentoVotos", "FinMesesReaberturaVotos", "FinNotasCorrecoesVotos", "FinNotasVotos",
    "FinSaldosAberturaVotos", "FinGraficosGuardados", "Fornecedores", "Prebendados", "EnviosMissionarios", "CasaPastoralOcupacoes", "RetiradasChave", "TermosAutorizacaoConducao"],
  // o registro da instituição e a memória dos cargos ocupados: os mandatos, os órgãos, as atas, os votos (a cópia do CPF e do endereço nos termos de posse sai com 30 dias)
  INSTITUICAO: ["EstruturaMandatos", "EstruturaMembrosJuntados", "Assentos", "Lideranca", "DelegacoesAcesso", "RecertificacoesAcesso", "AtosDesignacao", "ComissaoMembros", "CerimoniasComissaoUncao",
    "ExtensaoEncarregados", "ExtensoesTenda", "EntidadeDirigentes", "EntidadeIntervencoes", "DistritoIntervencoes", "SetoresTecnicosMembros", "SetoresTecnicosAdesoes", "AFMCorpoDocente", "AFMTurmas",
    "Matriculas_AFM", "AFMDesmatriculas", "CLIExclusoesFaltas", "Presencas", "CredenciamentosAssembleia", "OficiantesBatismo", "CanaisOficiaisComunicacao", "CanalAdministradores", "CanalTrocasCredencial",
    "EscalasEquipes", "EventoOrganizadores", "PedidosExpansao", "PdqProjetos", "Projetos", "PscReclassificacoes", "FluxoInstancias", "FluxoHistorico", "CriseRegimes", "CriseHistorico", "SegurancaEquipe",
    "AprovacoesRelatorioDepartamental", "RespostasEnquete", "VotosEnquete", "PublicoEnqueteCustom", "DeclaracoesConflitoInteresse", "CatalogoMediadoresArbitros"],
  // o que a lei manda guardar ou tem prazo próprio noutra rotina: a disciplina, a proteção de menores, o voluntariado, o cuidado, a LGPD, os acessos
  PRAZO_PROPRIO: ["ProcessosDisciplinares", "MedidasCautelares", "DenunciasOuvidoria", "MediacoesArbitragens", "AceitesMediacao", "TermosAssinados", "ConsentimentosLGPD", "SolicitacoesTitularLGPD",
    "CodigoCondutaAceites", "CpfLeituras", "AcessoTentativas", "SessoesAtivas", "CheckinInfantilAutorizados", "CheckinInfantilEventos", "CheckinInfantilRegistros", "CheckinInfantilSaude",
    "CheckinInfantilSegundasVias", "CheckinInfantilVoluntarios", "MinisterioMenoresAutoDenuncias", "MinisterioMenoresCadastroNacional", "MinisterioMenoresConsentimentos",
    "MinisterioMenoresPoliticaAceites", "MinisterioMenoresRetiradas", "IncidenteEnvolvidos", "IncidenteLeituras", "VistoriasAntecedentes", "VoluntariadoAdesoes", "VoluntariadoResponsaveis",
    "VoluntariosDesligamentos", "VoluntariosHabilitacao", "CuidadoItens", "CuidadoEventos", "NotasPastorais", "NotasPastoraisLeituras", "PedidosOracao", "AssistenciaSocialFamilias",
    "AssistenciaSocialProfissionais", "IdentidadeArtes", "IdentidadeSugestoes"]
});

// ---------- a primeira leva: 30 dias ----------
async function etapa1(t, membroId) {
  const id = () => t.executor.request().input("m", sql.Int, membroId);
  const documentos = await minimizacao.apagarConsagracoes(t.executor, membroId);
  await id().query(`
    DELETE FROM CargosMinisteriaisHistorico WHERE MembroId = @m;
    DELETE FROM MembrosMinisterios WHERE MembroId = @m;
    DELETE FROM EbdTurmaProfessores WHERE MembroId = @m;
    UPDATE ProcedimentosAbandono SET CargosNaSaida = NULL WHERE MembroId = @m;
    DELETE tr FROM EscalasTrocas tr JOIN EscalasAlocacoes a ON a.AlocacaoId = tr.AlocacaoOrigemId WHERE a.MembroId = @m OR tr.MembroDestinoId = @m OR tr.SolicitadaPorMembroId = @m;
    DELETE FROM EscalasAlocacoes WHERE MembroId = @m;
    DELETE FROM EscalasEquipeMembros WHERE MembroId = @m;
    DELETE FROM EscalasRodizioGrupoMembros WHERE MembroId = @m;
    DELETE FROM EscalasIndisponibilidades WHERE MembroId = @m;
    DELETE FROM VinculosFamiliares WHERE MembroId = @m OR MembroParenteId = @m`);
  // os contatos: a ficha, os avisos, a entrada no aplicativo, as sugestões e o pré-cadastro que trouxeram o telefone e o endereço, a cópia guardada ao juntar fichas
  await require("./comunicacaoDb").exclusaoLgpd(id0(t), membroId);
  await require("./estruturaTermoDb").exclusaoLgpd(id0(t), membroId);
  await require("./juntarFichasDb").apagarArquivosDaPessoa(id0(t), membroId);
  const anexos = await id().query(`
    DELETE FROM CodigosAcessoMembro WHERE MembroId = @m;
    DELETE FROM MembroPins WHERE MembroId = @m;
    DELETE FROM SenhasPessoa WHERE MembroId = @m;
    DELETE FROM ChavesAcesso WHERE MembroId = @m;
    DELETE FROM DesafiosWebAuthn WHERE MembroId = @m;
    UPDATE PreCadastros SET Cpf = NULL, Email = NULL, Telefone = NULL, EstadoCivil = NULL, AtualizadoEm = SYSUTCDATETIME() WHERE MembroIdResultado = @m;
    DELETE c FROM SolicitacoesEdicaoCampos c JOIN SolicitacoesEdicaoPessoa s ON s.SolicitacaoId = c.SolicitacaoId WHERE s.MembroId = @m;
    DELETE FROM SolicitacoesEdicaoPessoa OUTPUT DELETED.AnexoNome WHERE MembroId = @m`);
  await id().query(`UPDATE MembroReferencia SET Telefone = NULL, Email = NULL, Endereco = NULL, ${LIMPAR_ENDERECO_LINHAS}, NomeMae = NULL, NomePai = NULL, CargoMinisterial = NULL,
      Funcao = NULL, DepartamentoId = NULL WHERE MembroId = @m`);
  return [...documentos, ...(anexos.recordset || []).map((a) => a.AnexoNome).filter(Boolean)];
}
const id0 = (t) => () => t.executor.request();

// ---------- o resto: 1 ano ----------
async function etapa2(t, membroId) {
  const id = () => t.executor.request().input("m", sql.Int, membroId);
  await id().query(`
    DELETE FROM MarcosMembro WHERE MembroId = @m;
    DELETE FROM CandidatosBatismo WHERE MembroId = @m;
    DELETE FROM LicencasCandidatura WHERE MembroId = @m;
    DELETE FROM TransferenciasCongregacao WHERE MembroId = @m;
    DELETE FROM CartasTransito WHERE MembroId = @m;
    -- o casamento é também do cônjuge que ficou: a linha passa para ele, com o nome de quem saiu; sem ninguém do outro lado, sai
    UPDATE k SET NomeConjuge = m.Nome, MembroConjugeId = NULL FROM Casamentos k JOIN MembroReferencia m ON m.MembroId = @m WHERE k.MembroConjugeId = @m AND k.MembroId <> @m;
    UPDATE k SET MembroId = k.MembroConjugeId, NomeConjuge = m.Nome, MembroConjugeId = NULL FROM Casamentos k JOIN MembroReferencia m ON m.MembroId = @m
     WHERE k.MembroId = @m AND k.MembroConjugeId IS NOT NULL AND k.MembroConjugeId <> @m;
    DELETE FROM Casamentos WHERE MembroId = @m;
    -- a apresentação é da criança: com o outro responsável na linha, sai só a ligação com quem saiu
    UPDATE ApresentacoesCrianca SET MembroIdPai = NULL WHERE MembroIdPai = @m AND MembroIdMae <> @m;
    UPDATE ApresentacoesCrianca SET MembroIdMae = NULL WHERE MembroIdMae = @m AND MembroIdPai <> @m;
    DELETE FROM ApresentacoesCrianca WHERE MembroIdPai = @m OR MembroIdMae = @m`);
  // a EBD: a presença da turma continua contando, sem dizer de quem (a mesma forma do aluno anonimizado em shared/ebdLgpd.js)
  await id().input("prefixo", sql.NVarChar(40), nomeAnonimizadoAluno(""))
    .query(`UPDATE EbdAlunos SET MembroId = NULL, NomeNaoMembro = @prefixo + CAST(AlunoId AS NVARCHAR(20)), Ativo = 0, EncerradoEm = COALESCE(EncerradoEm, SYSUTCDATETIME()),
              AtualizadoEm = SYSUTCDATETIME() WHERE MembroId = @m`);
  await minimizacao.apagarEstudos(t.executor, membroId);
  await id().query(`
    DELETE FROM CertificadosEmitidos WHERE MembroId = @m;
    DELETE c FROM TrilhaModuloConclusoes c JOIN TrilhaMatriculas x ON x.MatriculaId = c.MatriculaId WHERE x.MembroId = @m;
    DELETE FROM TrilhaMatriculas WHERE MembroId = @m;
    DELETE FROM ConquistasDesbloqueadas WHERE MembroId = @m;
    DELETE FROM ConquistasEventos WHERE MembroId = @m;
    DELETE FROM CarteirinhasPedidos WHERE MembroId = @m;
    DELETE FROM CarteirinhasImpressas WHERE MembroId = @m;
    DELETE FROM CarteirinhasQr WHERE MembroId = @m;
    DELETE FROM CredenciaisEclesiasticas WHERE MembroId = @m;
    DELETE FROM FichasPendencias WHERE MembroId = @m OR OutroMembroId = @m;
    DELETE FROM CasosCadastroGeral WHERE MembroIdExistente = @m;
    DELETE FROM Notificacoes WHERE DestinatarioMembroId = @m;
    UPDATE ProcedimentosAbandono SET TentativaNotificacaoFinalId = NULL WHERE MembroId = @m;
    DELETE FROM TentativasContatoAbandono WHERE MembroId = @m`);
  await id().query(`UPDATE MembroReferencia SET DataAdmissao = NULL, FormaAdmissao = NULL, DataBatismo = NULL, DizimistaFiel = NULL, Origem = NULL, IgrejaAnterior = NULL,
      DataRitoRecebimento = NULL, NomeLidoRito = NULL, MinistranteRito = NULL, EstadoCivil = NULL, DataAfastamento = NULL, FotoUrl = NULL, Sexo = NULL, Cpf = NULL, Escolaridade = NULL,
      ExtensaoId = NULL WHERE MembroId = @m`);
}

// ---------- uma pessoa ----------
const ORIGENS = {
  CARTA: { tabela: "SaidasDoRol", chave: "SaidaId", dia: "DiaSaida", aberta: "VoltouEm IS NULL" },
  ABANDONO: { tabela: "ProcedimentosAbandono", chave: "ProcedimentoId", dia: "DataHomologacao", aberta: "VoltouEm IS NULL AND Status = N'HOMOLOGADO' AND (RecursoInterposto = 0 OR ResultadoRecurso = N'MANTIDO')" }
};
/** as etapas que faltam de uma saída, numa transação. Devolve { etapa (a que ficou), arquivos, comFoto } ou null: voltou, mudou ou a trava não veio (fica para amanhã) */
async function apagarPessoa(pool, { origem, id, membroId, hoje }) {
  const o = ORIGENS[origem];
  return emTransacao(pool, async ({ rq, executor, transacao, desistir }) => {
    const nada = async () => { await desistir(); return null; };
    if (!(await obterTrava(rq, `escada_${membroId}`))) return nada();
    const ficha = (await rq().input("m", sql.Int, membroId).query("SELECT Status FROM MembroReferencia WITH (UPDLOCK, HOLDLOCK) WHERE MembroId = @m")).recordset[0];
    const s = (await rq().input("id", sql.Int, id).input("m", sql.Int, membroId)
      .query(`SELECT EtapaApagamento AS Etapa, CONVERT(char(10), ${o.dia}, 23) AS Dia FROM ${o.tabela} WITH (UPDLOCK, HOLDLOCK) WHERE ${o.chave} = @id AND MembroId = @m AND ${o.aberta}`)).recordset[0];
    if (!ficha || ficha.Status !== "DESLIGADO" || !s) return nada();
    const devida = etapaDevida(s.Dia, hoje);
    if (devida <= Number(s.Etapa)) return nada();
    const t = { executor, transacao };
    let arquivos = [];
    if (Number(s.Etapa) < 1) arquivos = await etapa1(t, membroId);
    if (devida === 2) await etapa2(t, membroId);
    await rq().input("id", sql.Int, id).input("e", sql.TinyInt, devida)
      .query(`UPDATE ${o.tabela} SET EtapaApagamento = @e, Etapa1Em = COALESCE(Etapa1Em, SYSUTCDATETIME()), Etapa2Em = CASE WHEN @e = 2 THEN SYSUTCDATETIME() END WHERE ${o.chave} = @id`);
    await registrarAuditoriaNaTransacao(transacao, { tabela: o.tabela, registroId: id, usuarioId: null,
      acao: devida === 2 ? "Apagou o resto da ficha de quem saiu (1 ano)" : "Apagou a primeira parte da ficha de quem saiu (30 dias)", dadosDepois: { membroId, saiuEm: s.Dia, etapa: devida } });
    return { etapa: devida, arquivos, comFoto: devida === 2 };
  });
}

// ---------- a rotina diária ----------
/** a carta vence com 30 dias para todos, também para quem já voltou: o conteúdo e o destino saem; ficam o protocolo e a impressão digital, para a conferência */
async function apagarCartasVencidas(pool, hoje) {
  const r = await pool.request().input("hoje", sql.Date, hoje)
    .query(`UPDATE SaidasDoRol SET Conteudo = NULL, DestinoCidade = NULL, ConteudoApagadoEm = SYSUTCDATETIME()
             WHERE ConteudoApagadoEm IS NULL AND DiaSaida < DATEADD(DAY, -30, @hoje); SELECT @@ROWCOUNT AS n`);
  return Number(((r.recordset || [])[0] || {}).n) || 0;
}
async function lerFila(pool, hoje) {
  const parte = (origem, o) => `SELECT N'${origem}' AS Origem, x.${o.chave} AS Id, x.MembroId, x.${o.dia} AS Dia FROM ${o.tabela} x JOIN MembroReferencia m ON m.MembroId = x.MembroId AND m.Status = N'DESLIGADO'
      WHERE ${o.aberta.replace(/\b(VoltouEm|Status|RecursoInterposto|ResultadoRecurso)\b/g, "x.$1")}
        AND ((x.EtapaApagamento = 0 AND x.${o.dia} < DATEADD(DAY, -30, @hoje)) OR (x.EtapaApagamento = 1 AND x.${o.dia} < DATEADD(YEAR, -1, @hoje)))`;
  const r = await pool.request().input("hoje", sql.Date, hoje)
    .query(`SELECT TOP (${LOTE}) f.Origem, f.Id, f.MembroId FROM (${Object.entries(ORIGENS).map(([k, o]) => parte(k, o)).join("\n UNION ALL ")}) f ORDER BY f.Dia, f.MembroId`);
  return (r.recordset || []).map((l) => ({ origem: l.Origem, id: l.Id, membroId: l.MembroId }));
}
/** { cartas, etapa1, etapa2, adiadas, falhas: [o passo que falhou, sem dado de pessoa: vai para o registro público da rotina; o erro do banco fica no registro do servidor] } */
async function rotinaDiaria(pool, { hoje, orcamentoMs = ORCAMENTO_MS } = {}) {
  const fim = Date.now() + orcamentoMs;
  const saldo = { cartas: 0, etapa1: 0, etapa2: 0, adiadas: 0, falhas: [] };
  const falhou = (passo, e) => { saldo.falhas.push(passo); console.error(`[SAIDA] apagamento, ${passo}:`, e.message); };
  try { saldo.cartas = await apagarCartasVencidas(pool, hoje); } catch (e) { falhou("cartas", e); }
  let fila = [];
  try { fila = await lerFila(pool, hoje); } catch (e) { falhou("fila", e); }
  for (const p of fila) {
    if (Date.now() > fim) { saldo.adiadas++; continue; }
    try {
      const r = await apagarPessoa(pool, { ...p, hoje });
      if (!r) { saldo.adiadas++; continue; }
      saldo[r.etapa === 2 ? "etapa2" : "etapa1"]++;
      const sobraram = await minimizacao.excluirDocumentos(r.arquivos);
      if (r.comFoto && (await require("./storage").excluirFoto(p.membroId)) === false) sobraram.push(`membro-${p.membroId}`);
      if (sobraram.length) {
        // o banco já não tem o endereço: a trilha guarda quais arquivos apagar à mão (o nome do arquivo é aleatório, sem dado de pessoa)
        saldo.falhas.push(`arquivos: ${sobraram.length}`);
        await registrarAuditoria({ tabela: "MembroReferencia", registroId: p.membroId, acao: "Arquivos da minimização não apagados do armazenamento", usuarioId: null,
          dadosDepois: { arquivos: sobraram.map((u) => String(u).split("/").pop()) } });
      }
    } catch (e) { falhou(`${p.origem} ${p.id}`, e); }
  }
  return saldo;
}

module.exports = { TABELAS, apagarPessoa, apagarCartasVencidas, rotinaDiaria };
