-- ============================================================
-- Migração 207 — FASE 10, Financeiro (módulo 2), parte 5: O REPASSE E O RECIBO DO REPASSE (tela aprovada r27 "r27-repasse", opção 1).
--
-- 1. FinRepasses: cada repasse de uma congregação à Tesouraria Geral.
--    - A congregação MANDA (MANDADO): o mês do relatório (Mes, dia 1), o número no mês (1º, 2º...: o mês pode ter QUALQUER número de repasses,
--      a regra dele na aprovação da 27), o período (De a Ate, dentro do mês: o sistema continua de onde parou), o que foi lançado no bloco e ainda
--      não tinha ido (os dízimos, a oferta de culto, a voluntária; em Pix e em espécie, com o número de Pix e as folhas), quanto ela diz que leva
--      em espécie (VaiLevar) e se é o último do mês (Ultimo: o relatório vai junto). Um só esperando a Geral por congregação.
--    - A Tesouraria Geral ACEITA (ACEITO): a espécie contada na hora (Entregue), quem e quando, e o recibo (o número do ano e o código do QR).
--    - O último aceito FECHA o relatório do mês: o arrecadado no mês (todos os repasses dele), as despesas congregacionais, o líquido e a parte da
--      Geral (60% do líquido), que é o que sai do saldo da congregação na Geral (o resto já é dela; a regra da rodada 25).
--    - Nada se apaga nem se reabre; o banco confere as contas (o lançado em Pix e em espécie soma o mesmo que os dízimos e as ofertas).
-- 2. FinLancamentos.RepasseId: o repasse em que a folha lançada foi (a mesma congregação e o mesmo mês, pela chave composta). A folha lançada sem
--    repasse ainda espera o próximo.
--
-- Idempotente: a tabela, a coluna, as chaves e cada índice só são criados se ainda não existirem.
-- ============================================================

IF OBJECT_ID(N'dbo.FinRepasses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinRepasses (
        RepasseId         INT IDENTITY PRIMARY KEY,
        CongregacaoId     INT NOT NULL REFERENCES dbo.Congregacoes(CongregacaoId),
        Mes               DATE NOT NULL,
        Numero            INT NOT NULL,
        De                DATE NOT NULL,
        Ate               DATE NOT NULL,
        Dizimos           DECIMAL(14,2) NOT NULL,
        OfertaCulto       DECIMAL(14,2) NOT NULL,
        OfertaVoluntaria  DECIMAL(14,2) NOT NULL,
        Pix               DECIMAL(14,2) NOT NULL,
        NPix              INT NOT NULL,
        Especie           DECIMAL(14,2) NOT NULL,
        NFolhas           INT NOT NULL,
        PrimeiraFolha     INT NULL,
        UltimaFolha       INT NULL,
        VaiLevar          DECIMAL(14,2) NOT NULL,
        Ultimo            BIT NOT NULL,
        Situacao          NVARCHAR(7) NOT NULL CONSTRAINT DF_FinRepasses_Situacao DEFAULT N'MANDADO',
        MandadoPor        INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        MandadoEm         DATETIME2 NOT NULL CONSTRAINT DF_FinRepasses_MandadoEm DEFAULT SYSUTCDATETIME(),
        MandadoPelaGeral  BIT NOT NULL CONSTRAINT DF_FinRepasses_MandadoPelaGeral DEFAULT 0,
        Entregue          DECIMAL(14,2) NULL,
        AceitoPor         INT NULL REFERENCES dbo.MembroReferencia(MembroId),
        AceitoEm          DATETIME2 NULL,
        ReciboAno         INT NULL,
        ReciboNumero      INT NULL,
        Codigo            NVARCHAR(9) NULL,
        Arrecadado        DECIMAL(14,2) NULL,
        Despesas          DECIMAL(14,2) NULL,
        Liquido           DECIMAL(14,2) NULL,
        ParteGeral        DECIMAL(14,2) NULL,
        CONSTRAINT UQ_FinRepasses_Numero UNIQUE (CongregacaoId, Mes, Numero),
        -- a chave composta que FinLancamentos usa (a folha só vai num repasse da mesma congregação e do mesmo mês)
        CONSTRAINT UQ_FinRepasses_IdCongregacaoMes UNIQUE (RepasseId, CongregacaoId, Mes),
        CONSTRAINT CK_FinRepasses_Situacao CHECK (Situacao IN (N'MANDADO', N'ACEITO')),
        CONSTRAINT CK_FinRepasses_Mes CHECK (Mes = DATEFROMPARTS(YEAR(Mes), MONTH(Mes), 1)),
        CONSTRAINT CK_FinRepasses_Numero CHECK (Numero > 0),
        CONSTRAINT CK_FinRepasses_Periodo CHECK (De <= Ate AND De >= Mes AND Ate < DATEADD(MONTH, 1, Mes)),
        CONSTRAINT CK_FinRepasses_Valores CHECK (Dizimos >= 0 AND OfertaCulto >= 0 AND OfertaVoluntaria >= 0 AND Pix >= 0 AND Especie >= 0 AND VaiLevar >= 0
                                                 AND NPix >= 0 AND NFolhas >= 0 AND Dizimos + OfertaCulto + OfertaVoluntaria = Pix + Especie),
        CONSTRAINT CK_FinRepasses_Folhas CHECK ((NFolhas = 0 AND PrimeiraFolha IS NULL AND UltimaFolha IS NULL)
                                                OR (NFolhas > 0 AND PrimeiraFolha IS NOT NULL AND UltimaFolha >= PrimeiraFolha)),
        -- aceito: a espécie contada, quem, quando e o recibo, todos juntos; esperando, nenhum deles
        CONSTRAINT CK_FinRepasses_Aceito CHECK (
            (Situacao = N'ACEITO' AND Entregue IS NOT NULL AND Entregue >= 0 AND AceitoPor IS NOT NULL AND AceitoEm IS NOT NULL
                AND ReciboAno IS NOT NULL AND ReciboNumero > 0 AND Codigo IS NOT NULL)
            OR (Situacao = N'MANDADO' AND Entregue IS NULL AND AceitoPor IS NULL AND AceitoEm IS NULL AND ReciboAno IS NULL AND ReciboNumero IS NULL AND Codigo IS NULL)),
        -- o relatório fechado: só no último aceito, com as contas certas (o líquido nunca negativo; a parte da Geral cabe no líquido)
        CONSTRAINT CK_FinRepasses_Fechamento CHECK (
            (Ultimo = 1 AND Situacao = N'ACEITO' AND Arrecadado >= 0 AND Despesas >= 0 AND Liquido >= 0 AND ParteGeral >= 0 AND ParteGeral <= Liquido
                AND Liquido = CASE WHEN Arrecadado > Despesas THEN Arrecadado - Despesas ELSE 0 END)
            OR (NOT (Ultimo = 1 AND Situacao = N'ACEITO') AND Arrecadado IS NULL AND Despesas IS NULL AND Liquido IS NULL AND ParteGeral IS NULL))
    );
END
GO
-- um só repasse esperando a Geral por congregação
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinRepasses_Esperando' AND object_id = OBJECT_ID(N'dbo.FinRepasses'))
    CREATE UNIQUE INDEX UX_FinRepasses_Esperando ON dbo.FinRepasses (CongregacaoId) WHERE Situacao = N'MANDADO';
GO
-- um só último por mês (o relatório fecha uma vez)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinRepasses_Ultimo' AND object_id = OBJECT_ID(N'dbo.FinRepasses'))
    CREATE UNIQUE INDEX UX_FinRepasses_Ultimo ON dbo.FinRepasses (CongregacaoId, Mes) WHERE Ultimo = 1;
GO
-- o número do recibo, único no ano; o código do QR, único
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinRepasses_Recibo' AND object_id = OBJECT_ID(N'dbo.FinRepasses'))
    CREATE UNIQUE INDEX UX_FinRepasses_Recibo ON dbo.FinRepasses (ReciboAno, ReciboNumero) WHERE ReciboNumero IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinRepasses_Codigo' AND object_id = OBJECT_ID(N'dbo.FinRepasses'))
    CREATE UNIQUE INDEX UX_FinRepasses_Codigo ON dbo.FinRepasses (Codigo) WHERE Codigo IS NOT NULL;
GO
-- os repasses do mês de todas as congregações (a área e a lista da Geral)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinRepasses_Mes' AND object_id = OBJECT_ID(N'dbo.FinRepasses'))
    CREATE INDEX IX_FinRepasses_Mes ON dbo.FinRepasses (Mes, CongregacaoId) INCLUDE (Situacao, Ultimo, Pix, Entregue, AceitoEm);
GO

-- ---- 2. a folha lançada guarda o repasse em que foi ----

IF COL_LENGTH(N'dbo.FinLancamentos', N'RepasseId') IS NULL
    ALTER TABLE dbo.FinLancamentos ADD RepasseId INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_FinLancamentos_Repasse' AND parent_object_id = OBJECT_ID(N'dbo.FinLancamentos'))
    ALTER TABLE dbo.FinLancamentos WITH CHECK ADD CONSTRAINT FK_FinLancamentos_Repasse FOREIGN KEY (RepasseId, CongregacaoId, MesSoma)
        REFERENCES dbo.FinRepasses (RepasseId, CongregacaoId, Mes);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinLancamentos_Repasse' AND object_id = OBJECT_ID(N'dbo.FinLancamentos'))
    CREATE INDEX IX_FinLancamentos_Repasse ON dbo.FinLancamentos (RepasseId) INCLUDE (Folha, Dia, Tipo, Forma, Valor, Voluntaria, MembroId, NomeDigitado)
        WHERE RepasseId IS NOT NULL;
GO
