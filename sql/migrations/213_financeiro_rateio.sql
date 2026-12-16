-- ============================================================
-- Migração 213 — FASE 10, Financeiro (módulo 2), parte 8 (issue #125): O RATEIO (tela aprovada r21 "r21-rateio", opção 1, versão única).
--
-- O rateio divide só os 60% da Geral, REPASSE POR REPASSE (ele, 10/12/2026: "O rateio é por repasse, não do mês"): cada repasse conferido (aceito,
-- com dinheiro) entra com os 60% do que trouxe (a conta em api/shared/finRateio.js, parteDoRepasse). Os 40% da congregação ficam com ela no
-- repasse. Presidente 30%, Tesouro Geral 60%, Convenção 10%; o dízimo do pastor (10% dos 30% do Presidente)
-- vai para a Convenção. O rateio lança sozinho no livro de cada centro de custo da Geral (FinMovimentosCentro, tipo RATEIO, que a 200 já aceita).
--
-- 1. FinRateios: cada rateio feito pela Tesouraria Geral: o número do ano (R-2027-0001), o dia, quem fez e os percentuais da hora (os Parâmetros
--    podem mudar um dia; o rateio de antes guarda os dele).
-- 2. FinRateioRepasses: cada repasse conferido dentro de um rateio, com a divisão dele em centavos. A chave composta (RepasseId, CongregacaoId,
--    Mes) aponta para o FinRepasses (a congregação e o mês certos). Um repasse só está num rateio que vale (o índice único filtrado): o ESTORNO,
--    com o motivo, quem e quando, tira a linha do rateio e o repasse volta à lista do que ratear.
-- 3. FinMovimentosCentro ganha a linha do rateio que lançou cada movimento RATEIO (RateioRepasseId) e a parte (PRESIDENTE, TESOURO, FUNDO,
--    DIZIMO_PASTOR): cada parte de cada linha, uma vez só. O estorno da linha é o movimento ESTORNO de cada uma (o índice único do estorno, da 200).
-- 4. FinRepasses ganha o índice dos repasses aceitos pelo dia da conferência: a página 1 lê por ele. O índice da 1ª versão (só o último repasse
--    do mês, IX_FinRepasses_Fechados) sai onde já existir (a homologação e as bases de teste): a página 1 lê todo repasse aceito.
--
-- Nada se apaga nem se reabre. Idempotente: as tabelas, as colunas, os CHECKs e os índices só nascem se ainda não existirem.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla na main por pull request. A 213 fica no banco (ela só acrescenta; o código de antes não a vê).
--     Enquanto o código de antes roda, o r26 volta a tirar a parte da Geral só quando o relatório do mês fecha (a 1ª leva; com a 2ª, ela sai
--     a cada repasse conferido, decisão dele de 11/12/2026) e não conta as saídas do tesouro (as saídas da parte 9).
--  B. O banco (só se a própria 213 der defeito): primeiro a volta A; depois o bloco abaixo, uma vez, num lote só. Ele para sem mexer em nada se
--     já houver rateio feito (aí a escolha é ficar com a 213 ou restaurar a cópia do banco).
/* VOLTA-213
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.FinRateios) OR EXISTS (SELECT 1 FROM dbo.FinMovimentosCentro WHERE Tipo = 'RATEIO')
    THROW 50213, N'A volta da 213 parou sem mexer em nada: já há rateio feito. Fique com a 213 (a volta A) ou restaure a cópia do banco.', 1;
DROP INDEX IX_FinRepasses_Conferidos ON dbo.FinRepasses;
DROP INDEX UX_FinMovimentosCentro_ParteDaLinha ON dbo.FinMovimentosCentro;
DROP INDEX IX_FinMovimentosCentro_RateioRepasse ON dbo.FinMovimentosCentro;
ALTER TABLE dbo.FinMovimentosCentro DROP CONSTRAINT CK_FinMovimentosCentro_Rateio, FK_FinMovimentosCentro_RateioRepasse;
ALTER TABLE dbo.FinMovimentosCentro DROP COLUMN RateioRepasseId, ParteRateio;
DROP TABLE dbo.FinRateioRepasses;
DROP TABLE dbo.FinRateios;
COMMIT TRANSACTION;
VOLTA-213 */
-- ============================================================

IF OBJECT_ID(N'dbo.FinRateios', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinRateios (
        RateioId          INT IDENTITY PRIMARY KEY,
        Ano               INT NOT NULL,
        Numero            INT NOT NULL,
        Dia               DATE NOT NULL,
        FeitoPor          INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        FeitoEm           DATETIME2 NOT NULL CONSTRAINT DF_FinRateios_FeitoEm DEFAULT SYSUTCDATETIME(),
        PctPresidente     DECIMAL(5,2) NOT NULL,
        PctTesouro        DECIMAL(5,2) NOT NULL,
        PctConvencao      DECIMAL(5,2) NOT NULL,
        PctDizimoPastor   DECIMAL(5,2) NOT NULL,
        CONSTRAINT UQ_FinRateios_Numero UNIQUE (Ano, Numero),
        CONSTRAINT CK_FinRateios_Numero CHECK (Numero > 0 AND Ano = YEAR(Dia)),
        CONSTRAINT CK_FinRateios_Percentuais CHECK (PctPresidente >= 0 AND PctTesouro >= 0 AND PctConvencao >= 0 AND PctDizimoPastor >= 0
                                                    AND PctDizimoPastor <= 100 AND PctPresidente + PctTesouro + PctConvencao = 100)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinRateios_Dia' AND object_id = OBJECT_ID(N'dbo.FinRateios'))
    CREATE INDEX IX_FinRateios_Dia ON dbo.FinRateios (Dia);
GO
IF OBJECT_ID(N'dbo.FinRateioRepasses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinRateioRepasses (
        RateioRepasseId   INT IDENTITY PRIMARY KEY,
        RateioId          INT NOT NULL REFERENCES dbo.FinRateios(RateioId),
        RepasseId         INT NOT NULL,
        CongregacaoId     INT NOT NULL REFERENCES dbo.Congregacoes(CongregacaoId),
        Mes               DATE NOT NULL,
        ParteGeral        DECIMAL(14,2) NOT NULL,
        Presidente        DECIMAL(14,2) NOT NULL,
        DizimoPastor      DECIMAL(14,2) NOT NULL,
        Tesouro           DECIMAL(14,2) NOT NULL,
        Fundo             DECIMAL(14,2) NOT NULL,
        EstornadoEm       DATETIME2 NULL,
        EstornadoPor      INT NULL REFERENCES dbo.MembroReferencia(MembroId),
        MotivoEstorno     NVARCHAR(300) NULL,
        CONSTRAINT CK_FinRateioRepasses_Divisao CHECK (ParteGeral > 0 AND Presidente >= 0 AND DizimoPastor >= 0 AND Tesouro >= 0 AND Fundo >= 0
                                                       AND Presidente + DizimoPastor + Tesouro + Fundo = ParteGeral),
        -- o estorno: quem, quando e o motivo, todos juntos (ou nenhum)
        CONSTRAINT CK_FinRateioRepasses_Estorno CHECK (
            (EstornadoEm IS NULL AND EstornadoPor IS NULL AND MotivoEstorno IS NULL)
            OR (EstornadoEm IS NOT NULL AND EstornadoPor IS NOT NULL AND MotivoEstorno IS NOT NULL AND LEN(LTRIM(RTRIM(MotivoEstorno))) > 0))
    );
END
GO
-- a linha aponta para o repasse que fechou o mês, da mesma congregação e do mesmo mês (a chave composta da 207)
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_FinRateioRepasses_Repasse' AND parent_object_id = OBJECT_ID(N'dbo.FinRateioRepasses'))
    ALTER TABLE dbo.FinRateioRepasses WITH CHECK ADD CONSTRAINT FK_FinRateioRepasses_Repasse FOREIGN KEY (RepasseId, CongregacaoId, Mes)
        REFERENCES dbo.FinRepasses (RepasseId, CongregacaoId, Mes);
GO
-- um repasse só num rateio que vale (o estornado sai e pode ser rateado de novo)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinRateioRepasses_Ativo' AND object_id = OBJECT_ID(N'dbo.FinRateioRepasses'))
    CREATE UNIQUE INDEX UX_FinRateioRepasses_Ativo ON dbo.FinRateioRepasses (RepasseId) WHERE EstornadoEm IS NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinRateioRepasses_Repasse' AND object_id = OBJECT_ID(N'dbo.FinRateioRepasses'))
    CREATE INDEX IX_FinRateioRepasses_Repasse ON dbo.FinRateioRepasses (RepasseId, CongregacaoId, Mes);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinRateioRepasses_Rateio' AND object_id = OBJECT_ID(N'dbo.FinRateioRepasses'))
    CREATE INDEX IX_FinRateioRepasses_Rateio ON dbo.FinRateioRepasses (RateioId);
GO
-- a congregação e a área veem para onde foram os 60% delas, por mês
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinRateioRepasses_Congregacao' AND object_id = OBJECT_ID(N'dbo.FinRateioRepasses'))
    CREATE INDEX IX_FinRateioRepasses_Congregacao ON dbo.FinRateioRepasses (CongregacaoId, Mes) INCLUDE (RateioId, ParteGeral, EstornadoEm);
GO
-- o último estorno (a caixa "Último estorno" da página 2)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinRateioRepasses_Estornado' AND object_id = OBJECT_ID(N'dbo.FinRateioRepasses'))
    CREATE INDEX IX_FinRateioRepasses_Estornado ON dbo.FinRateioRepasses (EstornadoEm) WHERE EstornadoEm IS NOT NULL;
GO
IF COL_LENGTH(N'dbo.FinMovimentosCentro', N'RateioRepasseId') IS NULL
    ALTER TABLE dbo.FinMovimentosCentro ADD RateioRepasseId INT NULL CONSTRAINT FK_FinMovimentosCentro_RateioRepasse REFERENCES dbo.FinRateioRepasses(RateioRepasseId);
GO
IF COL_LENGTH(N'dbo.FinMovimentosCentro', N'ParteRateio') IS NULL
    ALTER TABLE dbo.FinMovimentosCentro ADD ParteRateio NVARCHAR(13) NULL;
GO
-- o movimento RATEIO sempre diz a linha e a parte (e entra positivo); nenhum outro tipo as tem
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Rateio' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Rateio CHECK (
        (Tipo = 'RATEIO' AND RateioRepasseId IS NOT NULL AND Valor > 0 AND ParteRateio IS NOT NULL
            AND ParteRateio IN (N'PRESIDENTE', N'TESOURO', N'FUNDO', N'DIZIMO_PASTOR'))
        OR (Tipo <> 'RATEIO' AND RateioRepasseId IS NULL AND ParteRateio IS NULL));
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinMovimentosCentro_RateioRepasse' AND object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
    CREATE INDEX IX_FinMovimentosCentro_RateioRepasse ON dbo.FinMovimentosCentro (RateioRepasseId) WHERE RateioRepasseId IS NOT NULL;
GO
-- cada parte de cada linha, uma vez só
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinMovimentosCentro_ParteDaLinha' AND object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
    CREATE UNIQUE INDEX UX_FinMovimentosCentro_ParteDaLinha ON dbo.FinMovimentosCentro (RateioRepasseId, ParteRateio) WHERE RateioRepasseId IS NOT NULL;
GO
-- a página 1 do rateio: os repasses aceitos, pelo dia em que foram conferidos (o da 1ª versão, só do último repasse do mês, sai)
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinRepasses_Fechados' AND object_id = OBJECT_ID(N'dbo.FinRepasses'))
    DROP INDEX IX_FinRepasses_Fechados ON dbo.FinRepasses;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinRepasses_Conferidos' AND object_id = OBJECT_ID(N'dbo.FinRepasses'))
    CREATE INDEX IX_FinRepasses_Conferidos ON dbo.FinRepasses (AceitoEm)
        INCLUDE (CongregacaoId, Mes, Numero, De, Ate, ReciboAno, ReciboNumero, Dizimos, OfertaCulto, OfertaVoluntaria) WHERE Situacao = N'ACEITO';
GO
