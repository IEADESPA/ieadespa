// shared/apagamentoSaida.js (FASE 10, Membros, missão B, #78) — o APAGAMENTO de quem saiu do rol, na rotina diária. A regra é a decisão do responsável de 30/12/2026:
//   30 dias depois da saída: a função e a consagração, as escalas, os contatos e a família;
//   1 ano depois: TUDO o que a lei deixa apagar. Na ficha ficam só o nome e a matrícula (a lista do rol precisa deles) e a condição de fora do rol, que é técnica.
//   Depois, a guarda: o que a lei manda guardar sai sozinho no fim do prazo. O nome sai dos recibos de dízimos e ofertas em 1º de janeiro do 6º ano depois do último
//   (CTN, arts. 14, III, e 173, I); a disciplina, os consentimentos e os termos, em 1º de janeiro do 5º ano depois do apagamento (LGPD, art. 16, I).
//
// A conta começa:
//   CARTA      no dia da saída com a carta (SaidasDoRol.DiaSaida), que é o dia do pedido;
//   ABANDONO   no dia em que a pessoa foi avisada da aprovação (ProcedimentosAbandono.CienciaEm; Estatuto, art. 11, § 3º, IV); com recurso sem resposta, espera;
//   REGISTRO   (ApagamentoDoRol.ContaDe) no dia em que o falecimento foi registrado ou, em quem saiu pela ficha antiga, no dia em que a rotina o viu fora do rol: uma data de
//              saída antiga nunca apaga de um dia para o outro. Só tem a etapa de 1 ano.
// Vale só a saída aberta mais nova. Quem voltou (VoltouEm, ou a linha de ApagamentoDoRol que sumiu) ou já não está fora do rol não tem mais nada apagado; só a carta, que vence
// para todos. Quem já foi apagado (ApagadoEm) nunca mais entra.
//
// LIGADO: a linha de PoliticasRetencao que nasce ligada (migração 521). É só o freio de emergência: desligada, a rotina só conta quem entraria.
//
// Cada pessoa é uma transação curta com a trava da escada, e tudo se confere de novo lá dentro: a volta no mesmo instante espera, ou é ela que para o apagamento.
// Os arquivos (a foto, a certidão, os documentos) entram na fila ApagamentoArquivos na mesma transação e saem do armazenamento depois dela: o que falhou, ou ficou porque o
// processo caiu, é pedido de novo todo dia. A pessoa que falhou não para as outras nem derruba a rotina: a Geral recebe o aviso no sino (uma vez por pessoa), a trilha guarda, e a
// próxima rodada tenta de novo.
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
    "CarteirinhasPedidos", "CarteirinhasImpressas", "ConquistasDesbloqueadas", "ConquistasEventos", "FichasPendencias", "CasosCadastroGeral", "TentativasContatoAbandono", "Notificacoes",
    // o registro da saída, os livros e os cargos que ocupou
    "SaidasDoRol", "ProcedimentosAbandono", "Falecimentos", "CandidatosBatismo", "Casamentos", "EstruturaMandatos", "EstruturaMembrosJuntados", "Assentos", "Lideranca", "DelegacoesAcesso",
    "RecertificacoesAcesso", "ComissaoMembros", "CerimoniasComissaoUncao", "ExtensaoEncarregados", "ExtensoesTenda", "AFMCorpoDocente", "EventoOrganizadores", "DeclaracoesConflitoInteresse",
    "CatalogoMediadoresArbitros", "FinGraficosGuardados", "PublicoEnqueteCustom", "CpfLeituras", "AcessoTentativas", "SessoesAtivas", "CheckinInfantilSaude", "VoluntariosHabilitacao",
    // o cuidado, a identidade visual e a segurança perdem a pessoa (os mesmos ajudantes da exclusão a pedido)
    "CuidadoItens", "CuidadoEventos", "NotasPastorais", "NotasPastoraisLeituras", "PedidosOracao", "IdentidadeArtes", "IdentidadeSugestoes", "SegurancaEquipe"],
  // a própria fila do apagamento: a marca de que já foi apagado (o dia, sem dizer quando saiu)
  A_FILA: ["ApagamentoDoRol"],
  // os recibos: o nome sai no fim da guarda da contabilidade
  RECIBOS: ["Dizimistas", "FinLancamentos", "FinDizimosDigitais"],
  // a prova do que a igreja decidiu e do que a pessoa autorizou: sai 5 anos depois do apagamento
  PROVAS: ["ProcessosDisciplinares", "MedidasCautelares", "ConsentimentosLGPD", "CodigoCondutaAceites", "SolicitacoesTitularLGPD", "TermosAssinados"],
  // as contas da igreja: quem votou, quem levou o bloco, quem recebeu; só o número da matrícula
  CONTABILIDADE: ["FinLivroBlocos", "FinMesesFechamentoVotos", "FinMesesReaberturaVotos", "FinNotasCorrecoesVotos", "FinNotasVotos", "FinSaldosAberturaVotos", "Fornecedores", "Prebendados",
    "EnviosMissionarios", "CasaPastoralOcupacoes", "RetiradasChave", "TermosAutorizacaoConducao"],
  // o ato da igreja ou o registro de outra pessoa: fica só o número da matrícula (o texto livre que a pessoa escreveu sai com 1 ano)
  INSTITUICAO: ["AtosDesignacao", "EntidadeDirigentes", "EntidadeIntervencoes", "DistritoIntervencoes", "AFMTurmas", "Presencas", "CredenciamentosAssembleia", "OficiantesBatismo",
    "CanaisOficiaisComunicacao", "CanalAdministradores", "CanalTrocasCredencial", "EscalasEquipes", "PedidosExpansao", "PdqProjetos", "Projetos", "PscReclassificacoes", "FluxoInstancias",
    "FluxoHistorico", "CriseRegimes", "CriseHistorico", "AprovacoesRelatorioDepartamental", "RespostasEnquete", "VotosEnquete"],
  // o que tem prazo próprio nas Políticas de retenção e outra rotina: o voluntariado, os menores, o check-in e os setores técnicos (5 anos), a AFM e as faltas da CLI (10 anos),
  // a proteção (20 anos), a ouvidoria, a mediação e a assistência social
  PRAZO_PROPRIO: ["DenunciasOuvidoria", "MediacoesArbitragens", "AceitesMediacao", "Matriculas_AFM", "AFMDesmatriculas", "CLIExclusoesFaltas", "SetoresTecnicosMembros", "SetoresTecnicosAdesoes",
    "CheckinInfantilAutorizados", "CheckinInfantilEventos", "CheckinInfantilRegistros", "CheckinInfantilSegundasVias", "CheckinInfantilVoluntarios", "MinisterioMenoresAutoDenuncias",
    "MinisterioMenoresCadastroNacional", "MinisterioMenoresConsentimentos", "MinisterioMenoresPoliticaAceites", "MinisterioMenoresRetiradas", "IncidenteEnvolvidos", "IncidenteLeituras",
    "VistoriasAntecedentes", "VoluntariadoAdesoes", "VoluntariadoResponsaveis", "VoluntariosDesligamentos", "AssistenciaSocialFamilias", "AssistenciaSocialProfissionais"]
});
const FORA_DO_ROL = "(N'DESLIGADO', N'FALECIDO')";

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

// ---------- a trilha e os arquivos ----------
// As linhas da trilha sobre a pessoa ficam (o ato, quem fez e quando), sem os valores de antes e de depois, que traziam o endereço, as datas e os nomes. O hash não muda: a linha
// continua a ser o elo da cadeia, e a conferência (GestaoAuditoria, recurso `cadeia`) sabe que os valores saíram por ValoresApagadosEm. Só as da pessoa: a matrícula que já foi
// de outra ficha (juntada ou excluída) tem linhas que não são dela, e a ficha juntada nesta deixou as dela no número antigo (as mesmas contas de edicaoFichaDb.lerAlteracoes).
// Roda antes do resto: depois, as linhas que dizem de quem é cada registro já não existem.
async function limparTrilha(t, membroId) {
  // a vez na fila da trilha da ficha, antes das linhas mais antigas: quem grava espera, em vez de se cruzar com este passo
  await t.executor.request().query("SELECT TOP 1 AuditId FROM AuditLog WITH (UPDLOCK, HOLDLOCK) WHERE Tabela = N'MembroReferencia' ORDER BY AuditId DESC");
  const daPessoa = (tabela, chave, coluna = "MembroId") => `(a.Tabela = N'${tabela}' AND a.RegistroId IN (SELECT ${chave} FROM ${tabela} WHERE ${coluna} = @m))`;
  const linhas = (await t.executor.request().input("m", sql.Int, membroId).query(`
    SELECT a.AuditId FROM AuditLog a WHERE (a.DadosAntes IS NOT NULL OR a.DadosDepois IS NOT NULL) AND (
         (a.Tabela = N'MembroReferencia' AND a.RegistroId = @m
            AND NOT EXISTS (SELECT 1 FROM JuncoesFichas j WHERE j.MatriculaSai = @m AND j.Situacao = N'FEITA' AND a.DataHora < j.JuntadaEm)
            AND NOT EXISTS (SELECT 1 FROM FichasExcluidas x WHERE x.MembroId = @m AND a.DataHora <= x.ExcluidaEm))
      OR (a.Tabela = N'MembroReferencia' AND EXISTS (SELECT 1 FROM JuncoesFichas j WHERE j.MatriculaFica = @m AND j.Situacao = N'FEITA' AND j.MatriculaSai = a.RegistroId AND a.DataHora < j.JuntadaEm))
      OR (a.Tabela = N'SolicitacoesEdicaoPessoa' AND a.UsuarioId = @m)
      OR ${daPessoa("SaidasDoRol", "SaidaId")} OR ${daPessoa("ProcedimentosAbandono", "ProcedimentoId")} OR ${daPessoa("Falecimentos", "FalecimentoId")}
      OR ${daPessoa("PreCadastros", "PreCadastroId", "MembroIdResultado")})`)).recordset || [];
  if (!linhas.length) return;
  await t.executor.request().input("ids", sql.NVarChar(sql.MAX), JSON.stringify(linhas.map((l) => Number(l.AuditId))))
    .query(`UPDATE a SET DadosAntes = NULL, DadosDepois = NULL, ValoresApagadosEm = SYSUTCDATETIME() FROM AuditLog a JOIN OPENJSON(@ids) j ON a.AuditId = CAST(j.value AS BIGINT)`);
}

const FOTO = "foto";   // ApagamentoArquivos.Arquivo: a foto do cadastro, que se acha pela matrícula
const guardarArquivos = (t, membroId, arquivos, hoje) => t.executor.request().input("m", sql.Int, membroId).input("arquivos", sql.NVarChar(sql.MAX), JSON.stringify(arquivos)).input("hoje", sql.Date, hoje)
  .query("INSERT INTO ApagamentoArquivos (Matricula, Arquivo, Desde) SELECT @m, j.value, @hoje FROM OPENJSON(@arquivos) j");
/** os arquivos por apagar, os de hoje e os que ficaram de outro dia. FotoNova: a matrícula já tem outra foto (a pessoa voltou), e essa não se apaga */
async function lerArquivos(pool) {
  const r = await pool.request().input("foto", sql.NVarChar(500), FOTO).query(`
    SELECT p.ArquivoId, p.Matricula, p.Arquivo, CASE WHEN p.Arquivo = @foto AND EXISTS (SELECT 1 FROM MembroReferencia m WHERE m.MembroId = p.Matricula AND m.FotoUrl IS NOT NULL) THEN 1 ELSE 0 END AS FotoNova
      FROM ApagamentoArquivos p ORDER BY p.Desde DESC, p.ArquivoId`);
  return r.recordset || [];
}
/** apaga um arquivo do armazenamento e tira da fila; false: não deu, fica para amanhã */
async function apagarArquivo(pool, a) {
  if (a.Arquivo === FOTO) {
    if (!Number(a.FotoNova) && (await require("./storage").excluirFoto(a.Matricula)) === false) return false;
  } else if ((await minimizacao.excluirDocumentos([a.Arquivo])).length) return false;
  await pool.request().input("id", sql.Int, a.ArquivoId).query("DELETE FROM ApagamentoArquivos WHERE ArquivoId = @id");
  return true;
}

// ---------- o resto: 1 ano ----------
/** apaga tudo o que a lei deixa apagar e marca a pessoa. Devolve { arquivos, itensSoltos } (o que se faz depois do commit) */
async function etapa2(t, membroId, hoje) {
  const r = id0(t), id = () => r().input("m", sql.Int, membroId);
  // os arquivos do registro da saída (a certidão que a família entregou, os anexos do abandono) antes das linhas que dizem de quem são
  const anexos = await id().query(`
    DELETE a OUTPUT DELETED.Url FROM AnexosGenericos a WHERE (a.Tabela = N'Falecimentos' AND a.RegistroId IN (SELECT FalecimentoId FROM Falecimentos WHERE MembroId = @m))
        OR (a.Tabela = N'ProcedimentosAbandono' AND a.RegistroId IN (SELECT ProcedimentoId FROM ProcedimentosAbandono WHERE MembroId = @m))`);
  await id().query(`
    DELETE FROM MarcosMembro WHERE MembroId = @m;
    DELETE FROM CandidatosBatismo WHERE MembroId = @m;
    -- o casamento também é registro do cônjuge: com ele ainda na igreja, a linha fica (é a ficha dele); sai com o último dos dois
    DELETE c FROM Casamentos c WHERE (c.MembroId = @m OR c.MembroConjugeId = @m)
      AND NOT EXISTS (SELECT 1 FROM MembroReferencia o WHERE o.MembroId = CASE WHEN c.MembroId = @m THEN c.MembroConjugeId ELSE c.MembroId END
                        AND NOT EXISTS (SELECT 1 FROM ApagamentoDoRol a WHERE a.MembroId = o.MembroId AND a.ApagadoEm IS NOT NULL));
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
    DELETE FROM CasosCadastroGeral WHERE MembroIdExistente = @m OR PreCadastroId IN (SELECT PreCadastroId FROM PreCadastros WHERE MembroIdResultado = @m);
    DELETE FROM PreCadastros WHERE MembroIdResultado = @m;
    DELETE FROM ImportacoesMembrosLinhas WHERE MatriculaFinal = @m;
    DELETE FROM Notificacoes WHERE DestinatarioMembroId = @m`);
  // os cargos que ocupou, os acessos e o que só dizia respeito a ela
  await id().query(`
    DELETE t FROM EstruturaTermos t JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId WHERE em.MembroId = @m;
    DELETE ac FROM EstruturaAcessosConfirmados ac JOIN EstruturaMandatos em ON em.MandatoId = ac.MandatoId WHERE em.MembroId = @m;
    UPDATE EstruturaMandatos SET SubiuDeMandatoId = NULL WHERE SubiuDeMandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId = @m);
    DELETE FROM EstruturaMandatos WHERE MembroId = @m;
    DELETE FROM EstruturaMembrosJuntados WHERE MembroId = @m;
    DELETE FROM Assentos WHERE MembroId = @m;
    DELETE FROM DelegacoesAcesso WHERE DeleganteMembroId = @m OR DelegadoMembroId = @m OR LiderancaId IN (SELECT LiderancaId FROM Lideranca WHERE MembroId = @m);
    DELETE FROM Lideranca WHERE MembroId = @m;
    DELETE FROM RecertificacoesAcesso WHERE MembroId = @m;
    DELETE FROM ComissaoMembros WHERE MembroId = @m;
    DELETE FROM CerimoniasComissaoUncao WHERE MembroId = @m;
    DELETE FROM ExtensaoEncarregados WHERE MembroId = @m;
    UPDATE ExtensoesTenda SET ResponsavelMembroId = NULL WHERE ResponsavelMembroId = @m;
    DELETE FROM AFMCorpoDocente WHERE MembroId = @m;
    DELETE FROM EventoOrganizadores WHERE MembroId = @m;
    DELETE FROM DeclaracoesConflitoInteresse WHERE MembroId = @m;
    DELETE FROM CatalogoMediadoresArbitros WHERE MembroId = @m;
    DELETE FROM FinGraficosGuardados WHERE MembroId = @m;
    DELETE FROM PublicoEnqueteCustom WHERE MembroId = @m;
    DELETE FROM CpfLeituras WHERE MembroId = @m;
    DELETE FROM AcessoTentativas WHERE MembroId = @m;
    DELETE FROM SessoesAtivas WHERE MembroId = @m;
    DELETE FROM VoluntariosHabilitacao WHERE MembroId = @m`);
  // a presença, o voto e a entrega da criança são registro da igreja (só o número); o que a pessoa escreveu e a saúde saem
  await id().query(`
    DELETE FROM CheckinInfantilSaude WHERE MenorMembroId = @m;
    UPDATE CheckinInfantilRegistros SET SaudeTexto = NULL, SaudeOrigem = NULL, SaudeTextoVersao = NULL, SaudeTextoHash = NULL WHERE MenorMembroId = @m AND SaudeTexto IS NOT NULL;
    UPDATE Presencas SET MotivoJustificativa = NULL, JustificativaPendente = NULL, MotivoCodigo = NULL, PendenteCodigo = NULL WHERE MembroId = @m;
    UPDATE CredenciamentosAssembleia SET MotivoDetalhe = NULL WHERE MembroId = @m;
    UPDATE RespostasEnquete SET TextoResposta = NULL WHERE MembroId = @m;
    UPDATE VotosEnquete SET TextoResposta = NULL WHERE MembroId = @m`);
  const cuidado = await require("./cuidadoPastoralDb").exclusaoLgpd(r, membroId);
  const identidade = await require("./identidadeVisualDb").exclusaoLgpd(r, membroId);
  await require("./criseSegurancaDb").exclusaoLgpd(r, membroId, hoje);
  // o registro da saída. O filho que saiu junto tem a saída dele, com a conta dele: só a ligação se solta
  await id().query(`
    UPDATE SaidasDoRol SET JuntoComSaidaId = NULL, PedidoComo = CASE WHEN PedidoComo = N'RESPONSAVEL' THEN N'SECRETARIA' ELSE PedidoComo END
     WHERE JuntoComSaidaId IN (SELECT SaidaId FROM SaidasDoRol WHERE MembroId = @m);
    DELETE FROM SaidasDoRol WHERE MembroId = @m;
    UPDATE ProcedimentosAbandono SET TentativaNotificacaoFinalId = NULL WHERE MembroId = @m;
    DELETE FROM TentativasContatoAbandono WHERE MembroId = @m;
    DELETE FROM ProcedimentosAbandono WHERE MembroId = @m;
    DELETE FROM Falecimentos WHERE MembroId = @m`);
  // a ficha: ficam o nome, a matrícula e a condição de fora do rol (Status); a situação volta à de quem tem a ficha a completar
  await id().query(`UPDATE MembroReferencia SET SituacaoMembro = N'ARROLAMENTO', CongregacaoId = NULL, ExtensaoId = NULL, DataNascimento = NULL, DataAdmissao = NULL, FormaAdmissao = NULL,
      DataBatismo = NULL, DataSaida = NULL, MotivoSaida = NULL, DataAfastamento = NULL, CriadoEm = NULL, DizimistaFiel = NULL, Origem = NULL, IgrejaAnterior = NULL, DataRitoRecebimento = NULL,
      NomeLidoRito = NULL, MinistranteRito = NULL, EstadoCivil = NULL, FotoUrl = NULL, Sexo = NULL, Cpf = NULL, Escolaridade = NULL,
      PontoLat = NULL, PontoLng = NULL, PontoEndereco = NULL, PontoEm = NULL, PontoPor = NULL WHERE MembroId = @m`);
  await id().input("hoje", sql.Date, hoje).query(`
    UPDATE ApagamentoDoRol SET ContaDe = NULL, ApagadoEm = @hoje WHERE MembroId = @m;
    IF @@ROWCOUNT = 0 INSERT INTO ApagamentoDoRol (MembroId, ApagadoEm) VALUES (@m, @hoje)`);
  return { arquivos: [...(anexos.recordset || []).map((a) => a.Url), ...((identidade && identidade.arquivos) || [])].filter(Boolean), itensSoltos: (cuidado && cuidado.itensSoltos) || [] };
}

// ---------- uma pessoa ----------
// x: a linha da saída. `dia`: de quando se conta. `etapa`: a coluna da etapa; o REGISTRO só tem a de 1 ano
const ORIGENS = {
  CARTA: { tabela: "SaidasDoRol", chave: "SaidaId", dia: "DiaSaida", etapa: "x.EtapaApagamento", aberta: "x.VoltouEm IS NULL" },
  ABANDONO: { tabela: "ProcedimentosAbandono", chave: "ProcedimentoId", dia: "CienciaEm", etapa: "x.EtapaApagamento",
    aberta: "x.VoltouEm IS NULL AND x.CienciaEm IS NOT NULL AND x.Status = N'HOMOLOGADO' AND (x.RecursoInterposto = 0 OR x.ResultadoRecurso = N'MANTIDO')" },
  REGISTRO: { tabela: "ApagamentoDoRol", chave: "MembroId", dia: "ContaDe", etapa: "0", aberta: "x.ContaDe IS NOT NULL AND x.ApagadoEm IS NULL", soUmAno: true }
};
// a saída que vale: aberta e sem outra mais nova da mesma pessoa
const VALE = (o) => `${o.aberta}
        AND NOT EXISTS (SELECT 1 FROM SaidasDoRol n WHERE n.MembroId = x.MembroId AND n.VoltouEm IS NULL AND n.DiaSaida > x.${o.dia})
        AND NOT EXISTS (SELECT 1 FROM ProcedimentosAbandono n WHERE n.MembroId = x.MembroId AND n.VoltouEm IS NULL AND n.Status = N'HOMOLOGADO' AND n.CienciaEm > x.${o.dia})`;
/** as etapas que faltam de uma saída, numa transação. Devolve { etapa (a que ficou), itensSoltos } ou null: voltou, mudou ou a trava não veio (fica para amanhã) */
async function apagarPessoa(pool, { origem, id, membroId, hoje }) {
  const o = ORIGENS[origem];
  return emTransacao(pool, async ({ rq, executor, transacao, desistir }) => {
    const nada = async () => { await desistir(); return null; };
    if (!(await obterTrava(rq, `escada_${membroId}`))) return nada();
    const ficha = (await rq().input("m", sql.Int, membroId).query("SELECT Status FROM MembroReferencia WITH (UPDLOCK, HOLDLOCK) WHERE MembroId = @m")).recordset[0];
    const s = (await rq().input("id", sql.Int, id).input("m", sql.Int, membroId)
      .query(`SELECT ${o.etapa} AS Etapa, CONVERT(char(10), x.${o.dia}, 23) AS Dia FROM ${o.tabela} x WITH (UPDLOCK, HOLDLOCK)
        WHERE x.${o.chave} = @id AND x.MembroId = @m AND ${VALE(o)}`)).recordset[0];
    if (!ficha || !["DESLIGADO", "FALECIDO"].includes(ficha.Status) || !s) return nada();
    const devida = etapaDevida(s.Dia, hoje);
    if (devida <= Number(s.Etapa) || (o.soUmAno && devida < 2)) return nada();
    const t = { executor, transacao };
    // a mesma trava da gravação da saúde da criança, antes de mexer nela
    if (devida === 2 && !(await require("./checkinInfantilDb").travarSaude(rq, [membroId]))) return nada();
    let arquivos = [], itensSoltos = [];
    if (devida === 2) await limparTrilha(t, membroId);
    if (Number(s.Etapa) < 1) arquivos = await etapa1(t, membroId);
    if (devida === 2) {
      const r = await etapa2(t, membroId, hoje);
      arquivos = [...arquivos, ...r.arquivos, FOTO];
      itensSoltos = r.itensSoltos;
    } else {
      await rq().input("id", sql.Int, id).query(`UPDATE ${o.tabela} SET EtapaApagamento = 1, Etapa1Em = COALESCE(Etapa1Em, SYSUTCDATETIME()) WHERE ${o.chave} = @id`);
    }
    if (arquivos.length) await guardarArquivos(t, membroId, arquivos, hoje);
    // com 1 ano, a trilha também não diz quando a pessoa saiu
    await registrarAuditoriaNaTransacao(transacao, { tabela: o.tabela, registroId: id, usuarioId: null,
      acao: devida === 2 ? "Apagou a ficha de quem saiu: ficaram o nome e a matrícula (1 ano)" : "Apagou a primeira parte da ficha de quem saiu (30 dias)",
      dadosDepois: { membroId, etapa: devida, ...(devida === 2 ? {} : { contaDe: s.Dia }) } });
    return { etapa: devida, itensSoltos };
  });
}

// ---------- a guarda: o que a lei manda guardar sai no fim do prazo ----------
const ANOS_DO_RECIBO = 6, ANOS_DA_PROVA = 5;   // em 1º de janeiro do ano do último recibo + 6; do ano do apagamento + 5
/** os anos dos recibos de dízimos e ofertas da pessoa (`coluna`: a matrícula), para a tela e para o prazo */
const ANOS_DOS_RECIBOS = (coluna) => `SELECT YEAR(f.Dia) AS Ano FROM FinLancamentos f WHERE f.MembroId = ${coluna}
        UNION ALL SELECT CAST(LEFT(l.MesReferencia, 4) AS INT) FROM LancamentosTesouraria l JOIN Dizimistas z ON z.DizimistaId = l.DizimistaId WHERE z.MembroId = ${coluna}
        UNION ALL SELECT YEAR(d.PixEm) FROM FinDizimosDigitais d WHERE d.MembroId = ${coluna}`;
/** o dia em que o nome sai do recibo (nunca antes de a ficha ser apagada) */
const nomeSaiDoReciboEm = (ultimoAno, fichaSaiEm) => { const dia = `${Number(ultimoAno) + ANOS_DO_RECIBO}-01-01`; return fichaSaiEm && fichaSaiEm > dia ? fichaSaiEm : dia; };
// o termo que também é prova de uma mediação fica com ela
const TERMO_SOLTO = `NOT EXISTS (SELECT 1 FROM AceitesMediacao am WHERE am.TermoAssinadoId = TermosAssinados.TermoAssinadoId) AND NOT EXISTS (SELECT 1 FROM MediacoesArbitragens ma
      WHERE TermosAssinados.TermoAssinadoId IN (ma.TermoAcordoParteAAssinadoId, ma.TermoAcordoParteBAssinadoId, ma.CompromissoArbitralParteAAssinadoId, ma.CompromissoArbitralParteBAssinadoId))`;
const tem = (tabela, pessoa, e = "") => `EXISTS (SELECT 1 FROM ${tabela} WHERE ${tabela}.MembroId = ${pessoa}${e && ` AND ${e}`})`;
// quem já foi apagado e tem um prazo vencido hoje
const VENCIDAS = `SELECT TOP (${LOTE}) g.MembroId, 1 AS NaGuarda, g.Recibos, g.Provas FROM (
      SELECT a.MembroId,
        CASE WHEN (${TABELAS.RECIBOS.map((t) => tem(t, "a.MembroId")).join(" OR ")})
              AND ISNULL((SELECT MAX(y.Ano) FROM (${ANOS_DOS_RECIBOS("a.MembroId")}) y), 0) <= YEAR(@hoje) - ${ANOS_DO_RECIBO} THEN 1 ELSE 0 END AS Recibos,
        CASE WHEN YEAR(a.ApagadoEm) <= YEAR(@hoje) - ${ANOS_DA_PROVA}
              AND (${TABELAS.PROVAS.map((t) => tem(t, "a.MembroId", t === "TermosAssinados" ? TERMO_SOLTO : "")).join(" OR ")}) THEN 1 ELSE 0 END AS Provas
      FROM ApagamentoDoRol a WHERE a.ApagadoEm IS NOT NULL) g
    WHERE g.Recibos + g.Provas > 0`;
const lerVencidas = async (executor, hoje, membroId = null) => (await executor.request().input("hoje", sql.Date, hoje).input("m", sql.Int, membroId)
  .query(`${VENCIDAS} AND (@m IS NULL OR g.MembroId = @m) ORDER BY g.MembroId`)).recordset || [];

/** o fim da guarda de uma pessoa, numa transação. Devolve true, ou null: voltou, ou a trava não veio */
async function encerrarGuarda(pool, { membroId, hoje }) {
  return emTransacao(pool, async ({ rq, executor, transacao, desistir }) => {
    const nada = async () => { await desistir(); return null; };
    if (!(await obterTrava(rq, `escada_${membroId}`))) return nada();
    const g = (await lerVencidas(executor, hoje, membroId))[0];
    if (!g) return nada();
    const id = () => rq().input("m", sql.Int, membroId);
    if (Number(g.Recibos)) {
      // o valor, o dia e a folha ficam, para as contas fecharem; a correção guarda o nome de cada lado
      await id().query(`
        UPDATE FinLancamentosCorrecoes SET Antes = JSON_MODIFY(JSON_MODIFY(Antes, '$.quem', N'(nome apagado)'), '$.membroId', NULL) WHERE JSON_VALUE(Antes, '$.membroId') = CAST(@m AS NVARCHAR(12));
        UPDATE FinLancamentosCorrecoes SET Depois = JSON_MODIFY(JSON_MODIFY(Depois, '$.quem', N'(nome apagado)'), '$.membroId', NULL) WHERE JSON_VALUE(Depois, '$.membroId') = CAST(@m AS NVARCHAR(12));
        UPDATE FinLancamentos SET MembroId = NULL, NomeDigitado = CASE WHEN Tipo = 'DIZIMO' THEN N'(nome apagado)' END WHERE MembroId = @m;
        UPDATE Dizimistas SET Nome = N'(nome apagado)', MembroId = NULL, Ativo = 0 WHERE MembroId = @m;
        DELETE FROM FinDizimosDigitais WHERE MembroId = @m`);
    }
    if (Number(g.Provas)) {
      await id().query(`
        UPDATE DenunciasOuvidoria SET ProcessoDisciplinarId = NULL WHERE ProcessoDisciplinarId IN (SELECT ProcessoId FROM ProcessosDisciplinares WHERE MembroId = @m);
        UPDATE MediacoesArbitragens SET ProcessoDisciplinarBifurcadoId = NULL WHERE ProcessoDisciplinarBifurcadoId IN (SELECT ProcessoId FROM ProcessosDisciplinares WHERE MembroId = @m);
        UPDATE ProcessosDisciplinares SET ProcessoOrigemId = NULL WHERE ProcessoOrigemId IN (SELECT ProcessoId FROM ProcessosDisciplinares WHERE MembroId = @m);
        DELETE i FROM ProcessoInfracoes i JOIN ProcessosDisciplinares p ON p.ProcessoId = i.ProcessoId WHERE p.MembroId = @m;
        DELETE FROM ProcessosDisciplinares WHERE MembroId = @m;
        DELETE FROM MedidasCautelares WHERE MembroId = @m;
        DELETE FROM ConsentimentosLGPD WHERE MembroId = @m;
        DELETE FROM CodigoCondutaAceites WHERE MembroId = @m;
        DELETE FROM SolicitacoesTitularLGPD WHERE MembroId = @m;
        DELETE FROM TermosAssinados WHERE MembroId = @m AND ${TERMO_SOLTO}`);
    }
    await registrarAuditoriaNaTransacao(transacao, { tabela: "ApagamentoDoRol", registroId: membroId, usuarioId: null, acao: "Fim da guarda de quem saiu do rol",
      dadosDepois: { recibosSemNome: !!Number(g.Recibos), provasApagadas: !!Number(g.Provas) } });
    return true;
  });
}

// ---------- a rotina diária ----------
const CARTA_VENCIDA = "ConteudoApagadoEm IS NULL AND DiaSaida < DATEADD(DAY, -30, @hoje)";
// quem tem uma etapa por fazer hoje
const FILA = Object.entries(ORIGENS).map(([origem, o]) => `SELECT N'${origem}' AS Origem, x.${o.chave} AS Id, x.MembroId, x.${o.dia} AS Dia, ${o.etapa} AS Etapa
      FROM ${o.tabela} x JOIN MembroReferencia m ON m.MembroId = x.MembroId AND m.Status IN ${FORA_DO_ROL}
      WHERE ${VALE(o)}
        AND (x.${o.dia} < DATEADD(YEAR, -1, @hoje)${o.soUmAno ? "" : ` OR (${o.etapa} = 0 AND x.${o.dia} < DATEADD(DAY, -30, @hoje))`})`).join("\n UNION ALL ");

/** quem está fora do rol sem carta nem abandono valendo (o falecido, a exclusão, quem saiu pela ficha antiga) entra na fila contando de hoje; quem já não está fora sai dela, e a
 * saída que ficou aberta (a volta gravada por um código que não a fecha) se fecha: aberta, apagaria pela data antiga quem saísse de novo */
async function verQuemSaiu(pool, hoje) {
  await pool.request().input("hoje", sql.Date, hoje).query(`
    UPDATE s SET VoltouEm = @hoje FROM SaidasDoRol s JOIN MembroReferencia m ON m.MembroId = s.MembroId AND m.Status NOT IN ${FORA_DO_ROL} WHERE s.VoltouEm IS NULL AND s.DiaSaida < @hoje;
    UPDATE p SET VoltouEm = @hoje FROM ProcedimentosAbandono p JOIN MembroReferencia m ON m.MembroId = p.MembroId AND m.Status NOT IN ${FORA_DO_ROL}
     WHERE p.Status = N'HOMOLOGADO' AND p.VoltouEm IS NULL AND ISNULL(p.CienciaEm, p.DataHomologacao) < @hoje;
    DELETE a FROM ApagamentoDoRol a JOIN MembroReferencia m ON m.MembroId = a.MembroId AND m.Status NOT IN ${FORA_DO_ROL};
    INSERT INTO ApagamentoDoRol (MembroId, ContaDe)
    SELECT m.MembroId, @hoje FROM MembroReferencia m WHERE m.Status IN ${FORA_DO_ROL}
       AND NOT EXISTS (SELECT 1 FROM ApagamentoDoRol a WHERE a.MembroId = m.MembroId)
       AND NOT EXISTS (SELECT 1 FROM SaidasDoRol s WHERE s.MembroId = m.MembroId AND s.VoltouEm IS NULL)
       AND NOT EXISTS (SELECT 1 FROM ProcedimentosAbandono p WHERE p.MembroId = m.MembroId AND p.Status = N'HOMOLOGADO' AND p.VoltouEm IS NULL
                         AND (p.CienciaEm IS NOT NULL OR (p.RecursoInterposto = 1 AND ISNULL(p.ResultadoRecurso, N'') <> N'MANTIDO')))`);
}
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
    let nova = false;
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
 * Ligada: { ligado, cartas, etapa1, etapa2, guardas, adiadas, naoApagadas, falhas }. Desligada: { ligado: false, entrariam: { cartas, etapa1, etapa2 }, falhas }.
 * `falhas`: o que parou a rotina (a leitura, a fila, ou ninguém para avisar), sem dado de pessoa: vai para o registro público dela; o erro do banco fica no servidor.
 */
async function rotinaDiaria(pool, { hoje, orcamentoMs = ORCAMENTO_MS } = {}) {
  const fim = Date.now() + orcamentoMs;
  const falhas = [];
  const tentar = async (passo, senao, fazer) => { try { return await fazer(); } catch (e) { falhas.push(passo); console.error(`[SAIDA] apagamento, ${passo}:`, e.message); return senao; } };
  const ligado = await tentar("ligado", null, () => estaLigado(pool));
  if (ligado === null) return { ligado: false, falhas };
  if (!ligado) return { ligado, entrariam: await tentar("contagem", null, () => contarQuemEntraria(pool, hoje)), falhas };

  await tentar("quem saiu", null, () => verQuemSaiu(pool, hoje));
  const saldo = { ligado, cartas: await tentar("cartas", 0, () => apagarCartasVencidas(pool, hoje)), etapa1: 0, etapa2: 0, guardas: 0, adiadas: 0, naoApagadas: 0, falhas };
  const naoApagou = async (membroId, dados) => { saldo.naoApagadas++; if (!(await avisarQueNaoApagou(pool, membroId, dados)) && !falhas.includes("aviso")) falhas.push("aviso"); };
  for (const p of await tentar("fila", [], () => lerFila(pool, hoje))) {
    if (Date.now() > fim) { saldo.adiadas++; continue; }
    try {
      const r = await apagarPessoa(pool, { ...p, hoje });
      if (!r) { saldo.adiadas++; continue; }
      saldo[r.etapa === 2 ? "etapa2" : "etapa1"]++;
      if (r.itensSoltos.length) await require("./cuidadoPastoralDb").avisarItensSoltos(pool, r.itensSoltos, p.membroId);
    } catch (e) {
      console.error(`[SAIDA] apagamento, ${p.origem} ${p.id}:`, e.message);
      await naoApagou(p.membroId, { origem: p.origem, id: p.id });
    }
  }
  // os arquivos, numa passada só: os de quem foi apagado agora e os que ficaram de outro dia
  const sobraram = new Map();
  for (const a of await tentar("arquivos", [], () => lerArquivos(pool))) {
    if (Date.now() > fim) { saldo.adiadas++; break; }
    const saiu = await apagarArquivo(pool, a).catch((e) => { console.error(`[SAIDA] apagamento, arquivo ${a.ArquivoId}:`, e.message); return false; });
    // o nome do arquivo é aleatório, sem dado de pessoa: pode ir à trilha
    if (!saiu) sobraram.set(a.Matricula, [...(sobraram.get(a.Matricula) || []), a.Arquivo === FOTO ? `membro-${a.Matricula}` : String(a.Arquivo).split("/").pop()]);
  }
  for (const [membroId, nomes] of sobraram) await naoApagou(membroId, { arquivos: nomes });
  for (const { MembroId: membroId } of await tentar("guarda", [], () => lerVencidas(pool, hoje))) {
    if (Date.now() > fim) { saldo.adiadas++; continue; }
    try {
      if (await encerrarGuarda(pool, { membroId, hoje })) saldo.guardas++; else saldo.adiadas++;
    } catch (e) {
      console.error(`[SAIDA] guarda, ${membroId}:`, e.message);
      await naoApagou(membroId, { guarda: true });
    }
  }
  return saldo;
}

module.exports = { TABELAS, LIGADO, ANOS_DOS_RECIBOS, nomeSaiDoReciboEm, apagarPessoa, apagarCartasVencidas, encerrarGuarda, rotinaDiaria };
