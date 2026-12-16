-- ============================================================
-- Migração 191 — a marca do vínculo de família que o próprio membro ligou no autoatendimento antigo (#144, o P-4 do portão de 10/12/2026).
--
-- Desde 09/12/2026 (M-1 da #90, decisão do Presidente: "só a secretaria liga"), o "Meus vínculos" do membro mostra só o vínculo que a secretaria ligou.
-- Até aqui isso se media por "quem ligou (CriadoPor) não é nenhuma das duas pontas", o que escondia também o vínculo que a secretária liga na PRÓPRIA
-- família (CriadoPor = ela, uma das pontas): gravado (201), mas fora do "Meus vínculos" das duas pessoas.
--
-- A coluna nova PeloAutoatendimento marca o vínculo do autoatendimento antigo (v1.11), que o membro não vê. Ela é preenchida UMA vez, no deploy em que
-- nasce, com a regra de antes (quem ligou é uma das pontas): os vínculos de antes desta migração ficam como estavam (não há como separar o autoatendimento
-- antigo da secretária que ligou a própria família antes desta data; a secretaria vê os dois e, se precisar, desliga e liga de novo). Daqui para a frente
-- todo vínculo nasce com 0: só a secretaria liga (o autoatendimento responde 403 desde 09/12/2026).
--
-- O preenchimento fica dentro da guarda, na mesma transação da coluna: nos deploys seguintes ele não roda de novo (senão esconderia outra vez o vínculo que
-- a secretária ligou na própria família), e um deploy que caia no meio não deixa a coluna sem o preenchimento. O UPDATE vai por EXEC porque a coluna ainda
-- não existe quando o lote é compilado. Sem índice: a lista filtra pela pessoa (os índices de sempre) e a marca só se confere nas poucas linhas dela.
--
-- VOLTA-191 (rodar uma vez, DEPOIS da volta do código; o código de antes não lê a coluna, então ela pode também simplesmente ficar):
--   IF COL_LENGTH(N'dbo.VinculosFamiliares', N'PeloAutoatendimento') IS NOT NULL
--   BEGIN
--       ALTER TABLE dbo.VinculosFamiliares DROP CONSTRAINT DF_VinculosFamiliares_PeloAutoatendimento;
--       ALTER TABLE dbo.VinculosFamiliares DROP COLUMN PeloAutoatendimento;
--   END
--
-- Número 191: a faixa do Membros (a 190 é a última da main). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

IF COL_LENGTH(N'dbo.VinculosFamiliares', N'PeloAutoatendimento') IS NULL
BEGIN
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    ALTER TABLE dbo.VinculosFamiliares ADD PeloAutoatendimento BIT NOT NULL
        CONSTRAINT DF_VinculosFamiliares_PeloAutoatendimento DEFAULT 0;
    EXEC (N'UPDATE dbo.VinculosFamiliares SET PeloAutoatendimento = 1 WHERE CriadoPor IN (MembroId, MembroParenteId);');
    COMMIT TRANSACTION;
END
GO
