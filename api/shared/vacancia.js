// shared/vacancia.js
// Vacância automática ao perder a membresia (v1.5 — Estatuto, Art. 11 §7º): encerra
// Assentos ativos, desativa Liderança e zera Cargo Ministerial/Departamento/Função —
// mesmo UPDATE de Assentos que já existia isolado em EvoluirProcessoDisciplinar
// (exclusão disciplinar), agora generalizado e reaproveitado por qualquer fluxo de
// saída (desligamento manual, Carta de Mudança, abandono material).
const MOTIVOS_QUE_MANTEM_ALUNO_EBD = new Set(["DISCIPLINA", "LICENCA_CANDIDATURA"]);

// Trava 8-A — o motivo gravado no processo de cargo que a vacância encerra (CK_Consagracoes_Encerramento, migração 160).
const motivoDoProcesso = (motivo) => (motivo === "DISCIPLINA" ? "DISCIPLINA" : motivo === "LICENCA_CANDIDATURA" ? "LICENCA_CANDIDATURA" : "SAIDA_DO_ROL");
// Trava 9-B — o fundamento escrito no motivo, pelo caso (antes, todos citavam o Estatuto, Art. 11 §7º, que é a perda da membresia): a decisão disciplinar
// (Disciplina Rigorosa tira o mandato sem tirar a membresia; a exclusão tira os direitos) é o Regimento, Art. 95 §2º, III e IV; a licença de candidatura, o
// Art. 157 §2º; a saída do rol, o Estatuto, Art. 11 §7º.
const fundamentoDaVacancia = (motivo) => (motivo === "DISCIPLINA" ? "Regimento, Art. 95 §2º, III e IV" : motivo === "LICENCA_CANDIDATURA" ? "Regimento, Art. 157 §2º" : "Estatuto, Art. 11 §7º");

// `por`: quem registrou a saída (sem ele, a própria pessoa)
async function encerrarVinculos(pool, sql, membroId, motivo, por = membroId) {
  // Decisão do responsável (29/10/2026) — Regimento Art. 157 §2º: a licença de candidatura afasta das FUNÇÕES (púlpito, Ceia, dirigir culto — a licença para
  // oficiar já cai com o status) e dos cargos que poderiam servir à campanha (dirigente, tesouraria, diretoria, conselho: Assentos e Liderança), mas não tira o
  // título (o Presbítero continua Presbítero e volta a exercer depois do pleito, "a critério da Diretoria") nem trava os processos de consagração.
  const licenca = motivo === "LICENCA_CANDIDATURA";
  // Trava 8-A — PRIMEIRO os processos de cargo em andamento (protocolado até homologado): fecham como REPROVADO com o motivo, soltando a cerimônia e o código de
  // diploma reservado. Vem antes de zerar o cargo de propósito: se uma cerimônia está registrando esta pessoa agora, ela segura a linha do processo; este UPDATE
  // espera ela terminar e só então o cargo é zerado — a cerimônia nunca escreve o cargo DEPOIS da vacância (revisão independente da Trava 8-A).
  if (!licenca) await pool.request()
    .input("id", sql.Int, membroId)
    .input("motivo", sql.NVarChar(24), motivoDoProcesso(motivo))
    .input("hoje", sql.Date, require("./dataBrasilia").hojeBrasilia())
    .query(`UPDATE c SET Status = N'REPROVADO', MotivoEncerramento = @motivo, DataConclusao = @hoje, CerimoniaId = NULL, DiplomaCodigo = NULL
            FROM Consagracoes c LEFT JOIN TiposConsagracao t ON t.Nome = c.Assunto
            WHERE c.MembroId = @id AND c.Status IN (N'PROTOCOLADO', N'EM_ANALISE_CONSELHO', N'AGUARDANDO_PLENARIO', N'HOMOLOGADO')
              AND ISNULL(c.CargoAlvo, t.CargoMinisterialResultante) IS NOT NULL`);
  // Trava 8-A — o CHM (Art. 67) não sobrevive à saída nem à exclusão / Disciplina Rigorosa: o certificado público é revogado e a matrícula perde a marca (quem volta,
  // volta sem o CHM antigo). A licença de candidatura é temporária (Art. 157): o CHM fica.
  if (!licenca) {
    await pool.request()
      .input("id", sql.Int, membroId)
      .input("motivoRev", sql.NVarChar(300), motivo === "DISCIPLINA" ? "Revogado pela decisão disciplinar (Regimento, Art. 95 §2º, III e IV)." : "Revogado na saída do rol de membros.")
      .query(`UPDATE ce SET RevogadoEm = SYSUTCDATETIME(), MotivoRevogacao = @motivoRev
              FROM CertificadosEmitidos ce WHERE ce.MembroId = @id AND ce.Natureza = N'CHM' AND ce.RevogadoEm IS NULL;
              UPDATE CertificadosEmitidos SET MotivoRevogacao = LEFT(MotivoRevogacao + N' Perdeu o efeito na saída ou na decisão disciplinar.', 300)
              WHERE MembroId = @id AND Natureza = N'CHM' AND MotivoRevogacao LIKE N'Usado na consagração%' AND MotivoRevogacao NOT LIKE N'%Perdeu o efeito%';
              UPDATE Matriculas_AFM SET CertificadoHabilitacao = 0, CHMEm = NULL, CHMPor = NULL, CHMCertificadoId = NULL WHERE MembroId = @id AND CertificadoHabilitacao = 1;
              -- v8.7: a declaração de matrícula da AFM que ainda valia deixa de dizer "regularmente matriculado"
              UPDATE CertificadosEmitidos SET RevogadoEm = SYSUTCDATETIME(), MotivoRevogacao = N'Saída do rol ou decisão disciplinar: a matrícula deixou de valer.'
              WHERE MembroId = @id AND Natureza = N'DECLARACAO' AND RevogadoEm IS NULL;`);
  }

  await pool.request()
    .input("id", sql.Int, membroId)
    .input("motivo", sql.NVarChar(200), motivo)
    .query(`UPDATE Assentos SET DataFim = CAST(SYSUTCDATETIME() AS DATE), MotivoEncerramento = @motivo
            WHERE MembroId = @id AND DataFim IS NULL`);

  // v7.6 — "ontem", não hoje: o login confere AtivoAte < hoje (mesmo padrão das medidas cautelares e da dissolução de diretoria em shared/psc.js). Com "hoje",
  // quem perdeu a membresia entrava de novo com a senha até a meia-noite — e as sessões derrubadas logo abaixo voltavam no login seguinte. "Hoje" é o de
  // Brasília, a régua do login (shared/dataBrasilia.js).
  await pool.request()
    .input("id", sql.Int, membroId)
    .input("h", sql.Date, require("./dataBrasilia").hojeBrasilia())
    .query(`UPDATE Lideranca SET AtivoAte = DATEADD(day, -1, @h)
            WHERE MembroId = @id AND (AtivoAte IS NULL OR AtivoAte >= @h)`);

  // FASE 10, a Estrutura (módulo 3, 02/12/2026; mudança pequena num arquivo comum): o cargo da diretoria (dirigente, vice, secretários, tesoureiros, a
  // diretoria da área e os cargos da Geral) SÓ acaba por causa (r35, a regra dele): a disciplina, a licença de candidatura e a saída do rol. Fecha os
  // mandatos ainda valendo no dia de Brasília; o cargo fica vago ("vago desde hoje · o X saiu"). A tabela entra com a migração 400.
  // F6e (r36-vago, 09/12/2026): a Geral vê a causa de cada cargo vago, e a carta de mudança é uma das três; ela grava CARTA_MUDANCA (a migração 433 põe o
  // motivo no CK). Antes da 433 (as bases antigas dos roteiros), a carta continua SAIDA_DO_ROL; a coluna SubiuDeMandatoId, da mesma migração, é a marca.
  const carta = motivo === "CARTA_MUDANCA" || /^carta de mudan/i.test(String(motivo || ""));
  await pool.request()
    .input("id", sql.Int, membroId)
    .input("hoje", sql.Date, require("./dataBrasilia").hojeBrasilia())
    .input("motivoMandato", sql.NVarChar(20), motivo === "DISCIPLINA" ? "DISCIPLINA" : licenca ? "CANDIDATURA" : carta ? "CARTA_MUDANCA" : "SAIDA_DO_ROL")
    .query(`IF OBJECT_ID(N'dbo.EstruturaMandatos', N'U') IS NOT NULL
            BEGIN
              DECLARE @motivoGravado NVARCHAR(20) = @motivoMandato;
              IF @motivoGravado = N'CARTA_MUDANCA' AND COL_LENGTH(N'dbo.EstruturaMandatos', N'SubiuDeMandatoId') IS NULL SET @motivoGravado = N'SAIDA_DO_ROL';
              UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > @hoje THEN Inicio ELSE @hoje END, Motivo = @motivoGravado
              WHERE MembroId = @id AND EncerradoEm IS NULL AND Fim >= @hoje;
            END`);

  await pool.request()
    .input("id", sql.Int, membroId)
    .query(licenca
      ? `UPDATE MembroReferencia SET DepartamentoId = NULL WHERE MembroId = @id`
      : `UPDATE MembroReferencia SET CargoMinisterial = NULL, DepartamentoId = NULL, Funcao = NULL WHERE MembroId = @id`);
  // v8.2 — o histórico de cargos fecha junto (a data de saída nunca fica antes da de entrada). Na licença de candidatura o cargo fica, e o histórico também.
  if (!licenca) await pool.request()
    .input("id", sql.Int, membroId)
    .input("hoje", sql.Date, require("./dataBrasilia").hojeBrasilia())
    .query(`UPDATE CargosMinisteriaisHistorico SET Ate = CASE WHEN Desde IS NOT NULL AND Desde > @hoje THEN Desde ELSE @hoje END
            WHERE MembroId = @id AND Ate IS NULL`);

  // Trava 6-B — EBD: lecionar é função, então sai junto com as outras
  // (quem saiu continuava professor ativo, recebendo aviso de ausência e
  // lançando chamada). A matrícula de ALUNO só se encerra quando a pessoa
  // deixa a igreja: disciplina e licença de candidatura tiram o mandato, não
  // o direito de estudar na EBD. Nada é apagado (Ativo = 0, como em
  // shared/ebdTurmas.js::encerrarMatricula).
  await pool.request()
    .input("id", sql.Int, membroId)
    .query(`UPDATE EbdTurmaProfessores SET Ativo = 0, EncerradoEm = SYSUTCDATETIME() WHERE MembroId = @id AND Ativo = 1`);
  if (!MOTIVOS_QUE_MANTEM_ALUNO_EBD.has(motivo)) {
    await pool.request()
      .input("id", sql.Int, membroId)
      .query(`UPDATE EbdAlunos SET Ativo = 0, EncerradoEm = SYSUTCDATETIME(), AtualizadoEm = SYSUTCDATETIME() WHERE MembroId = @id AND Ativo = 1`);
  }

  // Quem sai do rol não muda mais de congregação: o pedido de transferência que esperava o destino se cancela junto. Quem fica no rol (a disciplina e a licença
  // de candidatura) continua com o pedido.
  if (!MOTIVOS_QUE_MANTEM_ALUNO_EBD.has(motivo)) {
    await pool.request().input("id", sql.Int, membroId).input("por", sql.Int, por)
      .query(`IF OBJECT_ID(N'dbo.TransferenciasCongregacao', N'U') IS NOT NULL
                UPDATE TransferenciasCongregacao SET Situacao = N'CANCELADA', CanceladoPor = @por, CanceladoEm = SYSUTCDATETIME()
                WHERE MembroId = @id AND Situacao = N'PENDENTE'`);
  }

  // Trava 8-B — AFM e Seminário (v8.1, v8.7). O Corpo Docente é função (como lecionar na EBD): sai em toda vacância — a Reitoria fica vaga. Quem deixa a igreja
  // (não a disciplina nem a licença de candidatura, que mantêm o aluno, como na EBD): a matrícula atual da AFM fica INATIVA (quem voltar recomeça como candidato — o
  // Regimento Art. 132 §2º, III: "não se restaurando registro anterior"), os cursos "cursando" e as inscrições em turma ainda aberta se cancelam.
  await pool.request().input("id", sql.Int, membroId).input("hoje", sql.Date, require("./dataBrasilia").hojeBrasilia())
    .query(`IF OBJECT_ID(N'dbo.AFMCorpoDocente', N'U') IS NOT NULL
              UPDATE AFMCorpoDocente SET DataFim = CASE WHEN DataInicio > @hoje THEN DataInicio ELSE @hoje END, MotivoFim = N'Vacância (saída, disciplina ou licença)'
              WHERE MembroId = @id AND DataFim IS NULL`);
  if (!MOTIVOS_QUE_MANTEM_ALUNO_EBD.has(motivo)) {
    await pool.request().input("id", sql.Int, membroId).input("hoje", sql.Date, require("./dataBrasilia").hojeBrasilia())
      .query(`UPDATE a SET StatusMatricula = N'INATIVA' FROM Matriculas_AFM a WHERE a.MembroId = @id AND a.StatusMatricula = N'ATIVA'
                AND a.MatriculaId = (SELECT MAX(a2.MatriculaId) FROM Matriculas_AFM a2 WHERE a2.MembroId = @id);
              IF OBJECT_ID(N'dbo.AFMCursoMatriculas', N'U') IS NOT NULL
              BEGIN
                UPDATE ta SET Situacao = N'CANCELADO', CanceladoEm = SYSUTCDATETIME(), MotivoCancelamento = N'Saída do rol de membros', Nota = NULL, HorasPresentes = NULL,
                       Resultado = NULL, LancadoPor = NULL, LancadoEm = NULL
                FROM AFMTurmaAlunos ta JOIN AFMTurmas t ON t.TurmaId = ta.TurmaId
                WHERE ta.MembroId = @id AND ta.Situacao = N'INSCRITO' AND t.Situacao = N'ABERTA' AND NOT (t.PrimeiroEncerramentoEm IS NOT NULL AND ta.Resultado IS NOT NULL);
                UPDATE AFMCursoMatriculas SET Situacao = N'CANCELADA', CanceladaEm = @hoje, MotivoCancelamento = N'Saída do rol de membros' WHERE MembroId = @id AND Situacao = N'CURSANDO';
              END`);
  }

  // Trava 9-A — as funções das v9.1 e v9.2 saem como os outros cargos: o Encarregado da Extensão (Regimento Art. 109-A) e o dirigente de entidade vinculada
  // (indicado ou homologado; a licença de candidatura também afasta da diretoria, Art. 157 §2º). Antes, o falecido ou desligado continuava "dirigente atual".
  await pool.request().input("id", sql.Int, membroId).input("hoje", sql.Date, require("./dataBrasilia").hojeBrasilia())
    .input("motivoEnt", sql.NVarChar(25), motivo === "FALECIMENTO" ? "FALECIMENTO" : "OUTRO")
    .input("obs", sql.NVarChar(500), `Vacância (${motivo === "DISCIPLINA" ? "decisão disciplinar" : motivo === "LICENCA_CANDIDATURA" ? "licença de candidatura" : "saída do rol de membros"}) — ${fundamentoDaVacancia(motivo)}.`)
    .query(`IF OBJECT_ID(N'dbo.ExtensaoEncarregados', N'U') IS NOT NULL
              UPDATE ExtensaoEncarregados SET Ate = CASE WHEN Desde > @hoje THEN Desde ELSE @hoje END, MotivoSaida = @obs WHERE MembroId = @id AND Ate IS NULL;
            IF OBJECT_ID(N'dbo.EntidadeDirigentes', N'U') IS NOT NULL
              UPDATE EntidadeDirigentes SET Status = N'ENCERRADO', EncerradoEm = CASE WHEN IndicadoEm > @hoje THEN IndicadoEm ELSE @hoje END, MotivoEncerramento = @motivoEnt,
                     EncerramentoObs = @obs
              WHERE MembroId = @id AND Status IN (N'INDICADO', N'HOMOLOGADO')`);

  // v9.4 — o envio missionário (Regimento Art. 44): quem sai do rol (ou perde o mandato por disciplina) deixa o campo — o pedido em andamento é retirado e o envio
  // ativo se encerra; o último mês de sustento é o mês da vacância (ainda pode ser gerado) e o relatório que faltava fica dispensado (não há mais quem o mande).
  // A licença de candidatura não encerra o envio: a pessoa fica fora do estado ativo e o sustento para enquanto durar (shared/missoesDb.js, impedimentoDaPessoa) —
  // volta sozinho no retorno (decisão de 05/11/2026, que o responsável pode mudar).
  if (!licenca) await pool.request().input("id", sql.Int, membroId).input("hoje", sql.Date, require("./dataBrasilia").hojeBrasilia())
    .input("obs", sql.NVarChar(1000), `Vacância (${motivo === "DISCIPLINA" ? "decisão disciplinar" : "saída do rol de membros"}) — ${fundamentoDaVacancia(motivo)}.`)
    .query(`IF OBJECT_ID(N'dbo.EnviosMissionarios', N'U') IS NOT NULL
            BEGIN
              UPDATE EnviosMissionarios SET Status = N'DESISTIDO', DesistidoEm = @hoje, DesistenciaMotivo = @obs
              WHERE MembroId = @id AND Status IN (N'EM_PARECER', N'AGUARDANDO_CLI', N'AGUARDANDO_PRESIDENTE');
              UPDATE EnviosMissionarios SET Status = N'ENCERRADO', EncerradoEm = @hoje, FimMes = CONVERT(char(7), @hoje, 120), MotivoEncerramento = @obs, EncerradoPorVacancia = 1
              WHERE MembroId = @id AND Status = N'ATIVO';
            END`);

  // As delegações da pessoa (dadas e recebidas) ficam canceladas e as sessões abertas de quem recebeu uma delegação dela caem (shared/delegacoes.js).
  await require("./delegacoes").encerrarDelegacoesDaPessoa(pool, sql, membroId);

  // v7.6 — sessão revogável: quem perde a membresia, o mandato (disciplina, licença de candidatura) ou sai do rol perde também as sessões abertas, na hora
  // (antes o token valia até expirar sozinho, 12 h). Usa o mesmo `pool` (dentro da transação de quem chamou, se houver).
  await require("./auth").revogarSessoesDoMembro(pool, sql, membroId);
}

module.exports = { encerrarVinculos };
