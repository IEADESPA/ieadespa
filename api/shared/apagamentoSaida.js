// shared/apagamentoSaida.js (FASE 10, Membros, missão B, r29-guardado, 23/12/2026) — o APAGAMENTO de quem saiu do rol, na rotina diária. Os prazos são da decisão do
// responsável (docs/plano/fase-10-registro-ate-02-12-2026.md, "O que fica guardado para sempre"); o que fica é o do Regimento, art. 132, § 2º, II, e § 3º:
//   30 dias depois da saída: a carta, a função e a consagração, os ministérios, as escalas, os contatos e a família;
//   1 ano depois: a linha do tempo, a EBD e os cursos, o resto da ficha;
//   ficam para sempre: o nome, a matrícula, o nascimento, a admissão, o batismo e o casamento (os livros, de onde sai a certidão), os cargos que ocupou (os mandatos, história da
//   igreja), a data e a causa da saída, a congregação de onde saiu e o que a contabilidade e a lei mandam guardar.
//
// Só roda LIGADO: a linha LIGADO de PoliticasRetencao, que nasce desligada (migração 231) e se liga em Proteção de Dados › Políticas de retenção, por decisão do responsável.
// Desligado, a rotina só conta quem entraria.
//
// A conta começa no dia da saída com carta (SaidasDoRol.DiaSaida) ou no dia em que a pessoa foi avisada da aprovação do abandono (ProcedimentosAbandono.CienciaEm; Estatuto,
// art. 11, § 3º, IV); com recurso sem resposta, espera. O abandono sem a ciência (homologado antes desta regra) nunca entra. Vale só a saída aberta mais nova. Quem voltou
// (VoltouEm) ou já não está DESLIGADO não tem mais nada apagado; só a carta, que vence para todos.
//
// Cada pessoa é uma transação curta com a trava da escada, e tudo se confere de novo lá dentro: a volta no mesmo instante espera, ou é ela que para o apagamento.
// Os arquivos (a foto, os documentos da indicação) saem depois do commit. O passo é idempotente. A pessoa que falhou não para as outras nem derruba a rotina: a Geral recebe o
// aviso no sino (uma vez por pessoa), a trilha guarda, e a próxima rodada tenta de novo.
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

const LIGADO = "Ficha de quem saiu do rol (apagamento automático)";   // PoliticasRetencao.Categoria
const LOTE = 200;            // pessoas por rodada (o resto fica para o dia seguinte)
const ORCAMENTO_MS = 20000;  // o tempo que a rotina diária dá a este passo

const TABELAS = Object.freeze({
  // a primeira leva
  ETAPA_1: ["CargosMinisteriaisHistorico", "Consagracoes", "MembrosMinisterios", "EbdTurmaProfessores", "EscalasTrocas", "EscalasAlocacoes", "EscalasEquipeMembros", "EscalasRodizioGrupoMembros",
    "EscalasIndisponibilidades", "VinculosFamiliares", "ComunicacaoConsentimentos", "ComunicacaoEntregas", "NotificacaoPreferencias", "PushInscricoesMembro", "CodigosAcessoMembro", "MembroPins",
    "SenhasPessoa", "SolicitacoesEdicaoPessoa", "PreCadastros"],
  // o resto, com 1 ano
  ETAPA_2: ["MarcosMembro", "ApresentacoesCrianca", "EbdAlunos", "TrilhaMatriculas", "CertificadosEmitidos", "AFMReciclagemResultados", "AFMExameResultados",
    "AFMTurmaAlunos", "AFMAproveitamentos", "AFMCursoMatriculas", "TransferenciasCongregacao", "CartasTransito", "LicencasCandidatura", "CredenciaisEclesiasticas", "CarteirinhasQr",
    "CarteirinhasPedidos", "CarteirinhasImpressas", "ConquistasDesbloqueadas", "ConquistasEventos", "FichasPendencias", "CasosCadastroGeral", "TentativasContatoAbandono", "Notificacoes"],
  // os livros da igreja (Regimento, art. 132, § 2º, II): o casamento fica como está; do candidato ao batismo fica quem foi batizado, sem os pareceres
  LIVROS: ["CandidatosBatismo", "Casamentos"],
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
  // o histórico antes: ele aponta para a consagração
  await id().query("DELETE FROM CargosMinisteriaisHistorico WHERE MembroId = @m");
  const documentos = await minimizacao.apagarConsagracoes(t.executor, membroId);
  await id().query(`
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
    DELETE FROM CandidatosBatismo WHERE MembroId = @m AND Status <> N'BATIZADO';
    UPDATE CandidatosBatismo SET ParecerVidaPregressa = NULL, ParecerObservacao = NULL, ParecerPor = NULL, MotivoReprovacao = NULL, UrgenciaMotivo = NULL, UrgenciaDetalhe = NULL,
      UrgenciaTermoEm = NULL WHERE MembroId = @m;
    DELETE FROM LicencasCandidatura WHERE MembroId = @m;
    DELETE FROM TransferenciasCongregacao WHERE MembroId = @m;
    DELETE FROM CartasTransito WHERE MembroId = @m;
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
  await id().query(`UPDATE MembroReferencia SET FormaAdmissao = NULL, DizimistaFiel = NULL, Origem = NULL, IgrejaAnterior = NULL,
      DataRitoRecebimento = NULL, NomeLidoRito = NULL, MinistranteRito = NULL, EstadoCivil = NULL, DataAfastamento = NULL, FotoUrl = NULL, Sexo = NULL, Cpf = NULL, Escolaridade = NULL,
      ExtensaoId = NULL WHERE MembroId = @m`);
}

// ---------- uma pessoa ----------
// x: a linha da saída. `dia`: de quando se conta
const ORIGENS = {
  CARTA: { tabela: "SaidasDoRol", chave: "SaidaId", dia: "DiaSaida", aberta: "x.VoltouEm IS NULL" },
  ABANDONO: { tabela: "ProcedimentosAbandono", chave: "ProcedimentoId", dia: "CienciaEm",
    aberta: "x.VoltouEm IS NULL AND x.CienciaEm IS NOT NULL AND x.Status = N'HOMOLOGADO' AND (x.RecursoInterposto = 0 OR x.ResultadoRecurso = N'MANTIDO')" }
};
// a saída que vale: aberta e sem outra mais nova da mesma pessoa
const VALE = (o) => `${o.aberta}
        AND NOT EXISTS (SELECT 1 FROM SaidasDoRol n WHERE n.MembroId = x.MembroId AND n.VoltouEm IS NULL AND n.DiaSaida > x.${o.dia})
        AND NOT EXISTS (SELECT 1 FROM ProcedimentosAbandono n WHERE n.MembroId = x.MembroId AND n.VoltouEm IS NULL AND n.Status = N'HOMOLOGADO' AND n.CienciaEm > x.${o.dia})`;
/** as etapas que faltam de uma saída, numa transação. Devolve { etapa (a que ficou), arquivos, comFoto } ou null: voltou, mudou ou a trava não veio (fica para amanhã) */
async function apagarPessoa(pool, { origem, id, membroId, hoje }) {
  const o = ORIGENS[origem];
  return emTransacao(pool, async ({ rq, executor, transacao, desistir }) => {
    const nada = async () => { await desistir(); return null; };
    if (!(await obterTrava(rq, `escada_${membroId}`))) return nada();
    const ficha = (await rq().input("m", sql.Int, membroId).query("SELECT Status FROM MembroReferencia WITH (UPDLOCK, HOLDLOCK) WHERE MembroId = @m")).recordset[0];
    const s = (await rq().input("id", sql.Int, id).input("m", sql.Int, membroId)
      .query(`SELECT x.EtapaApagamento AS Etapa, CONVERT(char(10), x.${o.dia}, 23) AS Dia FROM ${o.tabela} x WITH (UPDLOCK, HOLDLOCK)
        WHERE x.${o.chave} = @id AND x.MembroId = @m AND ${VALE(o)}`)).recordset[0];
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
      acao: devida === 2 ? "Apagou o resto da ficha de quem saiu (1 ano)" : "Apagou a primeira parte da ficha de quem saiu (30 dias)", dadosDepois: { membroId, contaDe: s.Dia, etapa: devida } });
    return { etapa: devida, arquivos, comFoto: devida === 2 };
  });
}

// ---------- a rotina diária ----------
const CARTA_VENCIDA = "ConteudoApagadoEm IS NULL AND DiaSaida < DATEADD(DAY, -30, @hoje)";
// quem tem uma etapa por fazer hoje
const FILA = Object.entries(ORIGENS).map(([origem, o]) => `SELECT N'${origem}' AS Origem, x.${o.chave} AS Id, x.MembroId, x.${o.dia} AS Dia, x.EtapaApagamento AS Etapa
      FROM ${o.tabela} x JOIN MembroReferencia m ON m.MembroId = x.MembroId AND m.Status = N'DESLIGADO'
      WHERE ${VALE(o)}
        AND ((x.EtapaApagamento = 0 AND x.${o.dia} < DATEADD(DAY, -30, @hoje)) OR (x.EtapaApagamento = 1 AND x.${o.dia} < DATEADD(YEAR, -1, @hoje)))`).join("\n UNION ALL ");

async function estaLigado(pool) {
  const r = await pool.request().input("categoria", sql.NVarChar(60), LIGADO).query("SELECT Ativo FROM PoliticasRetencao WHERE Categoria = @categoria AND Ativo = 1");
  return (r.recordset || []).length > 0;
}
/** desligado: quantas cartas e fichas entrariam hoje */
async function contarQuemEntraria(pool, hoje) {
  const r = await pool.request().input("hoje", sql.Date, hoje).query(`SELECT (SELECT COUNT(*) FROM SaidasDoRol WHERE ${CARTA_VENCIDA}) AS Cartas,
      ISNULL(SUM(CASE WHEN f.Dia < DATEADD(YEAR, -1, @hoje) THEN 0 ELSE 1 END), 0) AS Etapa1, ISNULL(SUM(CASE WHEN f.Dia < DATEADD(YEAR, -1, @hoje) THEN 1 ELSE 0 END), 0) AS Etapa2 FROM (${FILA}) f`);
  const l = (r.recordset || [])[0] || {};
  return { cartas: Number(l.Cartas) || 0, etapa1: Number(l.Etapa1) || 0, etapa2: Number(l.Etapa2) || 0 };
}
/** a carta vence com 30 dias para todos, também para quem já voltou: o conteúdo e o destino saem; ficam o protocolo e a impressão digital, para a conferência */
async function apagarCartasVencidas(pool, hoje) {
  const r = await pool.request().input("hoje", sql.Date, hoje)
    .query(`UPDATE SaidasDoRol SET Conteudo = NULL, DestinoCidade = NULL, ConteudoApagadoEm = SYSUTCDATETIME() WHERE ${CARTA_VENCIDA}; SELECT @@ROWCOUNT AS n`);
  return Number(((r.recordset || [])[0] || {}).n) || 0;
}
async function lerFila(pool, hoje) {
  const r = await pool.request().input("hoje", sql.Date, hoje).query(`SELECT TOP (${LOTE}) f.Origem, f.Id, f.MembroId FROM (${FILA}) f ORDER BY f.Dia, f.MembroId`);
  return (r.recordset || []).map((l) => ({ origem: l.Origem, id: l.Id, membroId: l.MembroId }));
}

/** a ficha que não foi apagada (ou um arquivo dela): a Geral recebe o aviso no sino, uma vez por pessoa, e a trilha guarda. Devolve false se ninguém foi avisado */
async function avisarQueNaoApagou(pool, membroId, dadosDepois) {
  try {
    const { resolverDestinatariosPorPermissao, criarNotificacao } = require("./notificacoes");
    const daGeral = await resolverDestinatariosPorPermissao(pool, { permissao: "pessoas", nivel: "GLOBAL", soEscopoGeral: true });
    let nova = !!dadosDepois.arquivos;   // o arquivo a apagar à mão vai sempre à trilha: é o único lugar em que ficou o nome dele
    for (const d of daGeral) {
      const { criada } = await criarNotificacao(pool, { regraChave: "SAIDA_NAO_APAGADA", destinatarioMembroId: d.membroId, categoria: "MEMBROS", referenciaTabela: "MembroReferencia",
        referenciaId: membroId, titulo: "A ficha de quem saiu não foi apagada por inteiro",
        mensagem: `O apagamento da ficha da matrícula ${membroId}, que saiu do rol, não terminou. O sistema tenta de novo todo dia; avise o suporte do sistema.` });
      nova = nova || criada;
    }
    if (nova) await registrarAuditoria({ tabela: "MembroReferencia", registroId: membroId, acao: "O apagamento de quem saiu não terminou", usuarioId: null, dadosDepois });
    return daGeral.length > 0;
  } catch (e) {
    console.error("[SAIDA] apagamento, o aviso à Geral:", e.message);
    return false;
  }
}

/**
 * Ligada: { ligado, cartas, etapa1, etapa2, adiadas, naoApagadas, falhas }. Desligada: { ligado: false, entrariam: { cartas, etapa1, etapa2 }, falhas }.
 * `falhas`: o que parou a rotina (a leitura, a fila, ou ninguém para avisar), sem dado de pessoa: vai para o registro público dela; o erro do banco fica no servidor.
 */
async function rotinaDiaria(pool, { hoje, orcamentoMs = ORCAMENTO_MS } = {}) {
  const fim = Date.now() + orcamentoMs;
  const falhas = [];
  const tentar = async (passo, senao, fazer) => { try { return await fazer(); } catch (e) { falhas.push(passo); console.error(`[SAIDA] apagamento, ${passo}:`, e.message); return senao; } };
  const ligado = await tentar("ligado", null, () => estaLigado(pool));
  if (ligado === null) return { ligado: false, falhas };
  if (!ligado) return { ligado, entrariam: await tentar("contagem", null, () => contarQuemEntraria(pool, hoje)), falhas };

  const saldo = { ligado, cartas: await tentar("cartas", 0, () => apagarCartasVencidas(pool, hoje)), etapa1: 0, etapa2: 0, adiadas: 0, naoApagadas: 0, falhas };
  const naoApagou = async (membroId, dados) => { saldo.naoApagadas++; if (!(await avisarQueNaoApagou(pool, membroId, dados)) && !falhas.includes("aviso")) falhas.push("aviso"); };
  for (const p of await tentar("fila", [], () => lerFila(pool, hoje))) {
    if (Date.now() > fim) { saldo.adiadas++; continue; }
    try {
      const r = await apagarPessoa(pool, { ...p, hoje });
      if (!r) { saldo.adiadas++; continue; }
      saldo[r.etapa === 2 ? "etapa2" : "etapa1"]++;
      const sobraram = await minimizacao.excluirDocumentos(r.arquivos);
      if (r.comFoto && (await require("./storage").excluirFoto(p.membroId)) === false) sobraram.push(`membro-${p.membroId}`);
      // o banco já não tem o endereço: a trilha guarda quais arquivos apagar à mão (o nome do arquivo é aleatório, sem dado de pessoa)
      if (sobraram.length) await naoApagou(p.membroId, { arquivos: sobraram.map((u) => String(u).split("/").pop()) });
    } catch (e) {
      console.error(`[SAIDA] apagamento, ${p.origem} ${p.id}:`, e.message);
      await naoApagou(p.membroId, { origem: p.origem, id: p.id });
    }
  }
  return saldo;
}

module.exports = { TABELAS, LIGADO, apagarPessoa, apagarCartasVencidas, rotinaDiaria };
