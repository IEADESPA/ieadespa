-- ============================================================
-- Migração 218 — FASE 10, Financeiro (módulo 2), issue #159 (16/12/2026; o plano aprovado em docs/plano/fin-reabrir-159-plano.md): REABRIR UM
-- MÊS FECHADO REFAZ O RELATÓRIO DA CONGREGAÇÃO.
--
-- Com o mês reaberto pelo Conselho Fiscal, a Tesouraria Geral corrige a folha de um repasse aceito (o recibo dado não muda). No novo fechamento, o
-- relatório de cada congregação sai refeito pela soma das folhas, com a marca "Refeito em dd/mm/aaaa, depois da reabertura", e a diferença da parte
-- da Geral volta ao saldo da congregação e sai dos 3 centros da Geral (a linha de 15/12/2026 do MUDANCAS.md):
-- 1. FinMesesAcertos: uma linha por relatório refeito (o fechamento novo, a congregação, o mês, os dízimos e as ofertas refeitos, a parte da Geral
--    antes e depois, a diferença e o dia do novo fechamento). No extrato da congregação, a linha de acerto é a diferença com o sinal trocado.
-- 2. FinMovimentosCentro: o tipo novo ACERTO, ligado à linha do acerto (AcertoId): a diferença sai dos 3 centros da Geral (ou entra neles) na
--    proporção do rateio, no mesmo dia. O tipo RATEIO não serve: o banco o quer positivo e ligado a um repasse (a 213).
--
-- Nada se apaga. Idempotente: a tabela, a coluna, os CHECKs e os índices só nascem se ainda não existirem.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla na main por pull request. A 218 fica no banco (ela só acrescenta; o código de antes não a vê).
--  B. O banco (só se a própria 218 der defeito): primeiro a volta A; depois o bloco abaixo, uma vez, num lote só. Ele para sem mexer em nada se
--     algum acerto já foi gravado (aí a escolha é ficar com a 218 ou restaurar a cópia do banco).
--  A ORDEM com a 215: se for preciso voltar também a 215 (o fechamento do mês, a 2ª leva), esta VOLTA-218 vem ANTES da VOLTA-215. Com a 218
--  no banco, a VOLTA-215 para sem mexer em nada, com o erro 3726: a FinMesesAcertos aponta para a FinMesesFechamento.
/* VOLTA-218
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.FinMesesAcertos) OR EXISTS (SELECT 1 FROM dbo.FinMovimentosCentro WHERE Tipo = 'ACERTO')
    THROW 50218, N'A volta da 218 parou sem mexer em nada: já há acerto gravado. Fique com a 218 (a volta A) ou restaure a cópia do banco.', 1;
ALTER TABLE dbo.FinMovimentosCentro DROP CONSTRAINT CK_FinMovimentosCentro_Acerto;
DROP INDEX IX_FinMovimentosCentro_Acerto ON dbo.FinMovimentosCentro;
ALTER TABLE dbo.FinMovimentosCentro DROP CONSTRAINT FK_FinMovimentosCentro_Acerto;
ALTER TABLE dbo.FinMovimentosCentro DROP COLUMN AcertoId;
ALTER TABLE dbo.FinMovimentosCentro DROP CONSTRAINT CK_FinMovimentosCentro_Tipo;
ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Tipo
    CHECK (Tipo IS NOT NULL AND Tipo IN ('ABERTURA', 'ESTORNO', 'RATEIO', 'REPASSE', 'SAIDA', 'ENTRADA'));
DROP TABLE dbo.FinMesesAcertos;
COMMIT TRANSACTION;
VOLTA-218 */
-- ============================================================

-- ---- 1. o acerto de cada relatório refeito ----
IF OBJECT_ID(N'dbo.FinMesesAcertos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinMesesAcertos (
        AcertoId          INT IDENTITY PRIMARY KEY,
        FechamentoId      INT NOT NULL REFERENCES dbo.FinMesesFechamento(FechamentoId),
        CongregacaoId     INT NOT NULL REFERENCES dbo.Congregacoes(CongregacaoId),
        Mes               DATE NOT NULL,
        Dizimos           DECIMAL(14,2) NOT NULL,
        OfertaCulto       DECIMAL(14,2) NOT NULL,
        OfertaVoluntaria  DECIMAL(14,2) NOT NULL,
        ParteAntes        DECIMAL(14,2) NOT NULL,
        ParteDepois       DECIMAL(14,2) NOT NULL,
        Diferenca         DECIMAL(14,2) NOT NULL,
        Dia               DATE NOT NULL,
        CriadoEm          DATETIME2 NOT NULL CONSTRAINT DF_FinMesesAcertos_CriadoEm DEFAULT SYSUTCDATETIME(),
        -- um acerto por relatório em cada fechamento (o mesmo mês reaberto de novo acerta contra o fechamento de antes, nunca duas vezes)
        CONSTRAINT UQ_FinMesesAcertos UNIQUE (FechamentoId, CongregacaoId, Mes),
        CONSTRAINT CK_FinMesesAcertos_Mes CHECK (Mes = DATEFROMPARTS(YEAR(Mes), MONTH(Mes), 1)),
        CONSTRAINT CK_FinMesesAcertos_Valores CHECK (Dizimos >= 0 AND OfertaCulto >= 0 AND OfertaVoluntaria >= 0 AND ParteAntes >= 0 AND ParteDepois >= 0
            AND Diferenca = ParteDepois - ParteAntes AND Dia > Mes)
    );
END
GO
-- o extrato de cada congregação (finSaldosDb) e o relatório do mês (finRelatorioMesDb) leem os acertos dela
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinMesesAcertos_Congregacao' AND object_id = OBJECT_ID(N'dbo.FinMesesAcertos'))
    CREATE INDEX IX_FinMesesAcertos_Congregacao ON dbo.FinMesesAcertos (CongregacaoId, Mes) INCLUDE (Dia, Diferenca);
GO

-- ---- 2. o tipo ACERTO nos movimentos dos centros ----
SET XACT_ABORT ON;
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE name = N'CK_FinMovimentosCentro_Tipo' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro') AND definition LIKE N'%''ACERTO''%')
BEGIN
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Tipo' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
        ALTER TABLE dbo.FinMovimentosCentro DROP CONSTRAINT CK_FinMovimentosCentro_Tipo;
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Tipo
        CHECK (Tipo IS NOT NULL AND Tipo IN ('ABERTURA', 'ESTORNO', 'RATEIO', 'REPASSE', 'SAIDA', 'ENTRADA', 'ACERTO'));
    COMMIT TRANSACTION;
END
GO
IF COL_LENGTH(N'dbo.FinMovimentosCentro', N'AcertoId') IS NULL
    ALTER TABLE dbo.FinMovimentosCentro ADD AcertoId INT NULL CONSTRAINT FK_FinMovimentosCentro_Acerto REFERENCES dbo.FinMesesAcertos(AcertoId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinMovimentosCentro_Acerto' AND object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
    CREATE INDEX IX_FinMovimentosCentro_Acerto ON dbo.FinMovimentosCentro (AcertoId) WHERE AcertoId IS NOT NULL;
GO
-- o movimento ACERTO sempre diz de qual acerto é; nenhum outro tipo diz
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Acerto' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Acerto
        CHECK ((Tipo = 'ACERTO' AND AcertoId IS NOT NULL) OR (Tipo <> 'ACERTO' AND AcertoId IS NULL));
GO
