-- ============================================================
-- Migração 235 — FASE 10, Financeiro (módulo 2), a 2ª leva, issue #217 (22/12/2026): A DESPESA FIXA SAI ANTES DE DIVIDIR OS 60% E 40%.
--
-- O sim dele em 22/12/2026, com a conta: 3.000,00 − 900,00 = 2.100,00; a Geral 1.260,00 e a congregação 840,00. A fixa paga (o aluguel, o lote) vai
-- consumindo os repasses na ordem, até ser coberta (a regra de 19/11); o repasse já aceito não se refaz.
-- 1. FinRepasses.Fixas: quanto de despesa fixa aquele repasse cobriu, gravado no aceite dele (zero em todos os de antes: nada muda neles). O que se
--    divide é o que o repasse trouxe menos isto. Nunca passa do que ele trouxe, e só o repasse aceito cobre.
-- 2. FinDespesasCobertas: qual despesa cada repasse cobriu, e quanto (a mesma despesa pode levar vários repasses). A linha negativa é a do mês
--    reaberto que ficou menor que as fixas dele: a sobra deixa de estar coberta e espera o próximo repasse (ligada ao acerto da reabertura).
-- 3. FinMesesAcertos.DespesasVolta: a soma dessa sobra no acerto (zero nos de antes).
--
-- A CONFERÊNCIA DA PRIMEIRA VEZ (o portão de 22/12/2026, I-1): o mês fechado como provisório (a 210) foi dividido sem as fixas, e nada o refaz. Se houver
-- algum quando a coluna Fixas ainda não existe, a 235 para antes de mexer, a publicação falha e o código de antes continua no ar. Nas publicações
-- seguintes a coluna já existe e a conferência não roda: um provisório que apareça depois não trava nada.
--
-- Nada se apaga e nenhum valor gravado muda. Idempotente: as colunas, a tabela, os CHECKs e os índices só nascem se ainda não existirem.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código: reverter a mescla na main por pull request. É livre ENQUANTO nenhuma fixa saiu de um repasse; depois, o código de antes mostraria a
--     parte da Geral maior do que foi, e a correção é para a frente. Confere: SELECT COUNT(*) FROM FinDespesasCobertas tem de dar 0.
--  B. O banco (só se a própria 235 der defeito): primeiro a volta A; depois o bloco abaixo, uma vez, num lote só. Ele para sem mexer em nada se
--     alguma fixa já saiu de um repasse. Para voltar também a 219, esta VOLTA-235 vem ANTES da VOLTA-219 (a FinDespesasCobertas aponta para ela).
/* VOLTA-235
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.FinDespesasCobertas) OR EXISTS (SELECT 1 FROM dbo.FinRepasses WHERE Fixas <> 0)
    THROW 50235, N'A volta da 235 parou sem mexer em nada: já há despesa fixa tirada de um repasse. Corrija para a frente ou restaure a cópia do banco.', 1;
DROP TABLE dbo.FinDespesasCobertas;
ALTER TABLE dbo.FinMesesAcertos DROP CONSTRAINT CK_FinMesesAcertos_DespesasVolta;
ALTER TABLE dbo.FinMesesAcertos DROP CONSTRAINT DF_FinMesesAcertos_DespesasVolta;
ALTER TABLE dbo.FinMesesAcertos DROP COLUMN DespesasVolta;
ALTER TABLE dbo.FinRepasses DROP CONSTRAINT CK_FinRepasses_Fixas;
ALTER TABLE dbo.FinRepasses DROP CONSTRAINT DF_FinRepasses_Fixas;
ALTER TABLE dbo.FinRepasses DROP COLUMN Fixas;
COMMIT TRANSACTION;
VOLTA-235 */
-- ============================================================

-- ---- 1. quanto de despesa fixa cada repasse cobriu ----
-- na primeira vez (a coluna ainda não existe), mês fechado provisório para tudo aqui, no mesmo lote e antes do ALTER
IF COL_LENGTH(N'dbo.FinRepasses', N'Fixas') IS NULL AND EXISTS (SELECT 1 FROM dbo.FinRepasses WHERE FechamentoProvisorio = 1)
    THROW 50235, N'A migração 235 parou sem mudar nada: há mês fechado como provisório (FinRepasses.FechamentoProvisorio = 1), dividido sem as despesas fixas, e a regra nova não o refaz. O sistema de antes continua no ar. Resolva esse mês com o responsável e rode a publicação de novo.', 1;
IF COL_LENGTH(N'dbo.FinRepasses', N'Fixas') IS NULL
    ALTER TABLE dbo.FinRepasses ADD Fixas DECIMAL(14,2) NOT NULL CONSTRAINT DF_FinRepasses_Fixas DEFAULT 0;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinRepasses_Fixas' AND parent_object_id = OBJECT_ID(N'dbo.FinRepasses'))
    ALTER TABLE dbo.FinRepasses WITH CHECK ADD CONSTRAINT CK_FinRepasses_Fixas
        CHECK (Fixas >= 0 AND Fixas <= Dizimos + OfertaCulto + OfertaVoluntaria AND (Fixas = 0 OR Situacao = N'ACEITO'));
GO

-- ---- 2. qual despesa cada repasse cobriu ----
IF OBJECT_ID(N'dbo.FinDespesasCobertas', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinDespesasCobertas (
        CobertaId         INT IDENTITY PRIMARY KEY,
        DespesaId         INT NOT NULL REFERENCES dbo.FinDespesas(DespesaId),
        RepasseId         INT NULL REFERENCES dbo.FinRepasses(RepasseId),
        AcertoId          INT NULL REFERENCES dbo.FinMesesAcertos(AcertoId),
        Valor             DECIMAL(14,2) NOT NULL,
        CriadoEm          DATETIME2 NOT NULL CONSTRAINT DF_FinDespesasCobertas_CriadoEm DEFAULT SYSUTCDATETIME(),
        -- o repasse cobre (positivo); o acerto da reabertura devolve (negativo); um dos dois, nunca os dois
        CONSTRAINT CK_FinDespesasCobertas_Origem CHECK ((RepasseId IS NOT NULL AND AcertoId IS NULL AND Valor > 0)
            OR (RepasseId IS NULL AND AcertoId IS NOT NULL AND Valor < 0))
    );
END
GO
-- a mesma despesa sai de um repasse uma vez só (e volta uma vez só em cada acerto): a corrida de dois aceites é recusada pelo banco
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinDespesasCobertas_Repasse' AND object_id = OBJECT_ID(N'dbo.FinDespesasCobertas'))
    CREATE UNIQUE INDEX UX_FinDespesasCobertas_Repasse ON dbo.FinDespesasCobertas (RepasseId, DespesaId) INCLUDE (Valor) WHERE RepasseId IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinDespesasCobertas_Acerto' AND object_id = OBJECT_ID(N'dbo.FinDespesasCobertas'))
    CREATE UNIQUE INDEX UX_FinDespesasCobertas_Acerto ON dbo.FinDespesasCobertas (AcertoId, DespesaId) INCLUDE (Valor) WHERE AcertoId IS NOT NULL;
GO
-- quanto falta cobrir de cada despesa (o aceite do repasse e a chave estrangeira)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinDespesasCobertas_Despesa' AND object_id = OBJECT_ID(N'dbo.FinDespesasCobertas'))
    CREATE INDEX IX_FinDespesasCobertas_Despesa ON dbo.FinDespesasCobertas (DespesaId) INCLUDE (Valor);
GO

-- ---- 3. a sobra que volta a esperar, no acerto da reabertura ----
IF COL_LENGTH(N'dbo.FinMesesAcertos', N'DespesasVolta') IS NULL
    ALTER TABLE dbo.FinMesesAcertos ADD DespesasVolta DECIMAL(14,2) NOT NULL CONSTRAINT DF_FinMesesAcertos_DespesasVolta DEFAULT 0;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMesesAcertos_DespesasVolta' AND parent_object_id = OBJECT_ID(N'dbo.FinMesesAcertos'))
    ALTER TABLE dbo.FinMesesAcertos WITH CHECK ADD CONSTRAINT CK_FinMesesAcertos_DespesasVolta CHECK (DespesasVolta >= 0);
GO
