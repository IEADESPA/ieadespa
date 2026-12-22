-- ============================================================
-- Migração 230 — a medida cautelar que a Geral encerrou ao repor a pessoa num cargo (#224, 22/12/2026).
--
-- A medida com o acesso suspenso (Art. 45) não tem "levantar": a Secretaria Geral repõe a pessoa dando um cargo de novo, na tela de Liderança ou na
-- Estrutura (a decisão de 16/12/2026). Até aqui isso se deduzia do dia do fim do cargo, e o dia não basta: não via a posse da Estrutura e, com a medida, a
-- reposição e o fim do cargo no mesmo dia, barrava quem já tinha sido reposto.
--
-- RepostaEm = o instante em que a Geral repôs. Vazia: a medida vale. A regra mora em api/shared/medidaCautelar.js, um lugar só.
--
-- As medidas de antes desta migração: preenchidas UMA vez, no deploy em que a coluna nasce, pela regra do dia que valia (#212): o cargo de Liderança que
-- chegou ao dia da medida, ou a posse da Estrutura num dia DEPOIS do dela, foi dado depois. A renovação em lote da virada do ano não repõe ninguém e não conta:
-- a trilha guarda, no registro do lote, os mandatos que ela criou (estruturaViradaDb.js). O que os dados antigos não decidem (a posse ou a mudança do cargo
-- no próprio dia da medida) fica como está, isto é, barrado, e a contagem sai no log do deploy, sem nome: a Geral confere e, se for o caso, repõe de novo.
--
-- O preenchimento fica dentro da guarda e na mesma transação da coluna: nos deploys seguintes não roda de novo. Vai por EXEC porque a coluna (e, num banco
-- novo, a tabela da migração 400) ainda não existe quando o lote é compilado. Sem índice: a tabela tem poucas linhas.
--
-- O código de antes funciona com a coluna criada: ele não a lê, e o INSERT dele deixa RepostaEm vazia (a coluna aceita nulo).
--
-- VOLTA-230 (rodar uma vez, DEPOIS da volta do código; a coluna pode também simplesmente ficar):
--   IF COL_LENGTH(N'dbo.MedidasCautelares', N'RepostaEm') IS NOT NULL
--       ALTER TABLE dbo.MedidasCautelares DROP COLUMN RepostaEm;
--
-- Número 230: a faixa reservada ao Membros para este lote (230 a 234). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

IF COL_LENGTH(N'dbo.MedidasCautelares', N'RepostaEm') IS NULL
BEGIN
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    ALTER TABLE dbo.MedidasCautelares ADD RepostaEm DATETIME2(0) NULL;
    EXEC (N'UPDATE mc SET RepostaEm = SYSUTCDATETIME() FROM dbo.MedidasCautelares mc
      WHERE mc.SuspenderAcessoSistema = 1
        AND EXISTS (SELECT 1 FROM dbo.Lideranca l WHERE l.MembroId = mc.MembroId AND (l.AtivoAte IS NULL OR l.AtivoAte >= mc.DataAplicacao));');
    IF OBJECT_ID(N'dbo.EstruturaMandatos', N'U') IS NOT NULL
        EXEC (N'DECLARE @posses TABLE (MembroId INT NOT NULL, Dia DATE NOT NULL);
        INSERT INTO @posses (MembroId, Dia)
          SELECT em.MembroId, CAST(DATEADD(HOUR, -3, em.PostoEm) AS DATE) FROM dbo.EstruturaMandatos em
          WHERE em.MembroId IN (SELECT mc.MembroId FROM dbo.MedidasCautelares mc WHERE mc.SuspenderAcessoSistema = 1)
            AND NOT EXISTS (SELECT 1 FROM dbo.AuditLog a
              CROSS APPLY OPENJSON(CASE WHEN ISJSON(a.DadosDepois) = 1 THEN CASE WHEN JSON_VALUE(a.DadosDepois, ''$.virada'') IS NOT NULL THEN a.DadosDepois END END, ''$.lote'')
                WITH (mandatoId INT ''$.mandatoId'') v
              WHERE a.Tabela = N''EstruturaMandatos'' AND a.RegistroId = 0 AND a.Acao = N''INSERT'' AND v.mandatoId = em.MandatoId);
        UPDATE mc SET RepostaEm = SYSUTCDATETIME() FROM dbo.MedidasCautelares mc
          WHERE mc.SuspenderAcessoSistema = 1 AND mc.RepostaEm IS NULL
            AND EXISTS (SELECT 1 FROM @posses p WHERE p.MembroId = mc.MembroId AND p.Dia > mc.DataAplicacao);
        DECLARE @n INT = (SELECT COUNT(*) FROM dbo.MedidasCautelares mc
          WHERE mc.SuspenderAcessoSistema = 1 AND mc.RepostaEm IS NULL
            AND (EXISTS (SELECT 1 FROM @posses p WHERE p.MembroId = mc.MembroId AND p.Dia = mc.DataAplicacao)
              OR EXISTS (SELECT 1 FROM dbo.AuditLog a WHERE a.Tabela = N''Lideranca'' AND a.RegistroId = mc.MembroId
                   AND a.Acao IN (N''Concedeu liderança'', N''Atualizou liderança'') AND CAST(DATEADD(HOUR, -3, a.DataHora) AS DATE) >= mc.DataAplicacao)));
        IF @n > 0 PRINT CONCAT(N''AVISO migração 230: '', @n, N'' medida(s) cautelar(es) em que os dados antigos não dizem se a Geral já repôs a pessoa. Continuam valendo; a Secretaria Geral confere.'');');
    COMMIT TRANSACTION;
END
GO
