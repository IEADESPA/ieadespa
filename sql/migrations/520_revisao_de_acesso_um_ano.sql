-- ============================================================
-- Migração 520 — a revisão dos acessos avulsos passa a ser de 1 ano, e o prazo dela só avisa (issue #352, decisão do responsável de 31/12/2026).
--
-- O que muda: a permissão avulsa não sai mais sozinha quando a revisão vence. O código novo parou de marcar EXPIRADA pelo relógio; aqui, uma vez só:
--  1. a periodicidade passa de 3 para 12 meses;
--  2. a revisão pendente passa a vencer 1 ano depois do dia em que foi aberta (CriadoEm, em Belém). Ela se abre quando a anterior é confirmada, na mesma
--     tela, ou foi renovada pela 518: é a data da última revisão. O prazo nunca encurta;
--  3. a que ainda estiver vencida só pelo relógio (ninguém a expirou: RecertificadoPor vazio) ganha uma revisão nova de 1 ano, como na 518;
--  4. nasce a regra do aviso no sino, dos 10 meses em diante (shared/compliance.js, detectarRevisaoDeAcesso).
-- O que NÃO muda: a que uma pessoa expirou continua expirada; e a data de fim de verdade (o fim do cargo ou do acesso e a delegação), que mora em outras
-- tabelas, continua tirando o acesso no dia.
--
-- Uma vez só: as migrações rodam a cada deploy, e tudo aqui depende de a regra do aviso ainda não existir. No deploy seguinte nada anda: o prazo não vai
-- para a frente, e a periodicidade que a Geral mudar depois não volta para 12. A 518 também não encurta nada: ela só abre revisão para a vencida pelo
-- relógio, que deixa de existir.
-- ============================================================
/* VOLTA-520 (rodar uma vez, DEPOIS da volta do código, que tira também este arquivo; sem ela o código de antes funciona igual, com o prazo de 1 ano).
   Os prazos de 1 ano FICAM: com o código de antes, encurtá-los tiraria os módulos da liderança de novo, ao abrir Conformidade & Auditoria.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DELETE FROM dbo.Notificacoes WHERE RegraChave = N'REVISAO_DE_ACESSO';
DELETE FROM dbo.NotificacaoRegras WHERE Chave = N'REVISAO_DE_ACESSO';
UPDATE dbo.ParametrosCompliance SET PeriodicidadeRecertificacaoMeses = 3 WHERE ParametroId = 1;
COMMIT TRANSACTION;
VOLTA-520 */

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

SET XACT_ABORT ON;
IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'REVISAO_DE_ACESSO')
BEGIN
    BEGIN TRANSACTION;

    UPDATE dbo.ParametrosCompliance SET PeriodicidadeRecertificacaoMeses = 12 WHERE ParametroId = 1;

    UPDATE dbo.RecertificacoesAcesso SET Prazo = DATEADD(YEAR, 1, CAST(DATEADD(HOUR, -3, CriadoEm) AS DATE))
    WHERE Status = N'PENDENTE' AND Prazo < DATEADD(YEAR, 1, CAST(DATEADD(HOUR, -3, CriadoEm) AS DATE));

    INSERT INTO dbo.RecertificacoesAcesso (MembroId, PapelId, Permissao, Prazo)
    SELECT r.MembroId, r.PapelId, r.Permissao, DATEADD(YEAR, 1, CAST(DATEADD(HOUR, -3, SYSUTCDATETIME()) AS DATE))
    FROM dbo.RecertificacoesAcesso r
    WHERE r.Status = N'EXPIRADA' AND r.RecertificadoPor IS NULL
      AND r.RecertificacaoId = (SELECT MAX(r2.RecertificacaoId) FROM dbo.RecertificacoesAcesso r2 WHERE r2.MembroId = r.MembroId AND r2.Permissao = r.Permissao);

    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'REVISAO_DE_ACESSO', N'O seu acesso avulso precisa de revisão', N'ADMINISTRACAO', NULL, NULL, 0, 0, 1);

    COMMIT TRANSACTION;
END
GO
