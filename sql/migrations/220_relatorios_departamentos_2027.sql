-- ============================================================
-- Migração 220 — issue #194: OS RELATÓRIOS DOS DEPARTAMENTOS E DAS SECRETARIAS A PARTIR DE 2027 (r39, aprovada por ele em 18/12/2026; P1 a P7 na issue).
-- Regras em api/shared/depRelatorios.js e depDinheiro.js.
--
-- Usa as tabelas da 092 e da 094 (o formulário por versões, o relatório, os valores e a trilha). O que muda é o caminho do relatório de 2027 em diante:
-- as situações RASCUNHO, NA_AREA, NA_GERAL, NA_SECRETARIA, DEVOLVIDO e ACEITO, na coluna Status que já existe. Os relatórios de 2026 ficam como estão:
-- as colunas novas aceitam vazio e nenhum dado antigo é regravado. A lista com o nome dos contribuintes (092) não se usa mais: em 2027 vai só o número.
--
-- 1. RelatoriosDepartamentais: quem preencheu (o local, a área, a Geral do departamento ou a Secretaria Geral), se o que ficou no local está na conta da
--    igreja, o total do mês, a regra de rateio que valeu no envio e até quando vai a devolução. A parte da Geral e a do local usam ValorParaGeral e
--    ValorParaLocal (097).
-- 2. DepRegrasRateio: a mensalidade e o rateio de cada departamento, com o mês desde quando valem. Nascem vazias: a Secretaria Geral cadastra na tela.
-- 3. DepPrazos: os quatro limites, com o mês desde quando valem. Nasce com 10, 15, 20 e 25 (P1).
-- 4. DepCorrecoes: o número antigo e o novo de cada correção, presos à linha da trilha (que guarda quem, quando e o motivo).
--
-- Idempotente: cada tabela, coluna e índice só nasce se faltar; o prazo só é semeado se não houver nenhum.
--
-- PLANO DE VOLTA: reverter o código por pull request (git revert -m 1). A 220 FICA no banco: só acrescenta, e o código de antes não lê nada dela.
-- Tirar do banco (só se a própria migração der defeito, depois da volta do código e só se ninguém tiver relatório de 2027):
/* VOLTA-220
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.RelatoriosDepartamentais WHERE PreenchidoNivel IS NOT NULL OR RegraId IS NOT NULL OR TotalDoMes IS NOT NULL OR DevolvidoAte IS NOT NULL OR NaContaDaIgreja IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.DepRegrasRateio) OR EXISTS (SELECT 1 FROM dbo.DepCorrecoes)
    THROW 50220, N'A volta da 220 parou sem mexer em nada: já há relatório de 2027 ou regra cadastrada.', 1;
DROP INDEX IX_RelatoriosDepartamentais_Regra ON dbo.RelatoriosDepartamentais;
DROP INDEX IX_RelatoriosDepartamentais_Mes ON dbo.RelatoriosDepartamentais;
ALTER TABLE dbo.RelatoriosDepartamentais DROP CONSTRAINT CK_RelatoriosDepartamentais_PreenchidoNivel, FK_RelatoriosDepartamentais_Regra;
ALTER TABLE dbo.RelatoriosDepartamentais DROP COLUMN PreenchidoNivel, NaContaDaIgreja, TotalDoMes, RegraId, DevolvidoAte;
DROP TABLE dbo.DepCorrecoes;
DROP TABLE dbo.DepPrazos;
DROP TABLE dbo.DepRegrasRateio;
COMMIT TRANSACTION;
VOLTA-220 */
-- ============================================================

-- ---- 2. a mensalidade e o rateio de cada departamento ----
IF OBJECT_ID(N'dbo.DepRegrasRateio', N'U') IS NULL
    CREATE TABLE dbo.DepRegrasRateio (
        RegraId              INT IDENTITY PRIMARY KEY,
        DepartamentoId       INT NOT NULL REFERENCES dbo.Departamentos(DepartamentoId),
        ValeDesde            DATE NOT NULL,                 -- o dia 1º do 1º mês em que vale
        Mensalidade          DECIMAL(14,2) NOT NULL,        -- zero: o departamento não tem mensalidade
        Tipo                 NVARCHAR(20) NOT NULL,
        Percentual           DECIMAL(5,2) NULL,             -- a parte da Geral, em % do total
        ValorPorContribuinte DECIMAL(14,2) NULL,            -- a parte da Geral, de cada contribuinte
        CriadoPor            INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        CriadoEm             DATETIME2 NOT NULL CONSTRAINT DF_DepRegrasRateio_CriadoEm DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_DepRegrasRateio UNIQUE (DepartamentoId, ValeDesde),
        CONSTRAINT CK_DepRegrasRateio_ValeDesde CHECK (DAY(ValeDesde) = 1 AND ValeDesde >= '20270101'),
        -- cada tipo com o seu número (o "IS NOT NULL" explícito: o CHECK aceita o desconhecido do NULL)
        CONSTRAINT CK_DepRegrasRateio_Conta CHECK (Mensalidade >= 0 AND (
            (Tipo = 'PERCENTUAL' AND Percentual IS NOT NULL AND Percentual > 0 AND Percentual <= 100 AND ValorPorContribuinte IS NULL)
            OR (Tipo = 'POR_CONTRIBUINTE' AND ValorPorContribuinte IS NOT NULL AND ValorPorContribuinte > 0 AND ValorPorContribuinte <= Mensalidade AND Percentual IS NULL)
            OR (Tipo = 'TUDO_NO_LOCAL' AND Percentual IS NULL AND ValorPorContribuinte IS NULL)))
    );
GO

-- ---- 3. os quatro limites ----
IF OBJECT_ID(N'dbo.DepPrazos', N'U') IS NULL
    CREATE TABLE dbo.DepPrazos (
        PrazoId       INT IDENTITY PRIMARY KEY,
        ValeDesde     DATE NOT NULL CONSTRAINT UQ_DepPrazos_ValeDesde UNIQUE,
        DiaLocal      TINYINT NOT NULL,
        DiaArea       TINYINT NOT NULL,
        DiaGeral      TINYINT NOT NULL,
        DiaSecretaria TINYINT NOT NULL,
        CriadoPor     INT NULL REFERENCES dbo.MembroReferencia(MembroId),   -- vazio: a semente
        CriadoEm      DATETIME2 NOT NULL CONSTRAINT DF_DepPrazos_CriadoEm DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_DepPrazos_Dias CHECK (DAY(ValeDesde) = 1 AND DiaLocal >= 1 AND DiaLocal < DiaArea AND DiaArea < DiaGeral AND DiaGeral < DiaSecretaria AND DiaSecretaria <= 28)
    );
GO
IF NOT EXISTS (SELECT 1 FROM dbo.DepPrazos)
    INSERT INTO dbo.DepPrazos (ValeDesde, DiaLocal, DiaArea, DiaGeral, DiaSecretaria) VALUES ('20270101', 10, 15, 20, 25);
GO

-- ---- 1. o relatório ----
IF COL_LENGTH(N'dbo.RelatoriosDepartamentais', N'PreenchidoNivel') IS NULL
    ALTER TABLE dbo.RelatoriosDepartamentais ADD PreenchidoNivel NVARCHAR(12) NULL
        CONSTRAINT CK_RelatoriosDepartamentais_PreenchidoNivel CHECK (PreenchidoNivel IN ('LOCAL', 'AREA', 'GERAL', 'SECRETARIA'));
GO
IF COL_LENGTH(N'dbo.RelatoriosDepartamentais', N'NaContaDaIgreja') IS NULL
    ALTER TABLE dbo.RelatoriosDepartamentais ADD NaContaDaIgreja BIT NULL;
GO
IF COL_LENGTH(N'dbo.RelatoriosDepartamentais', N'TotalDoMes') IS NULL
    ALTER TABLE dbo.RelatoriosDepartamentais ADD TotalDoMes DECIMAL(14,2) NULL;
GO
IF COL_LENGTH(N'dbo.RelatoriosDepartamentais', N'RegraId') IS NULL
    ALTER TABLE dbo.RelatoriosDepartamentais ADD RegraId INT NULL CONSTRAINT FK_RelatoriosDepartamentais_Regra REFERENCES dbo.DepRegrasRateio(RegraId);
GO
IF COL_LENGTH(N'dbo.RelatoriosDepartamentais', N'DevolvidoAte') IS NULL
    ALTER TABLE dbo.RelatoriosDepartamentais ADD DevolvidoAte DATE NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_RelatoriosDepartamentais_Regra' AND object_id = OBJECT_ID(N'dbo.RelatoriosDepartamentais'))
    CREATE INDEX IX_RelatoriosDepartamentais_Regra ON dbo.RelatoriosDepartamentais (RegraId);
GO
-- o painel e o consolidado: um mês (ou doze), de um departamento ou de todos
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_RelatoriosDepartamentais_Mes' AND object_id = OBJECT_ID(N'dbo.RelatoriosDepartamentais'))
    CREATE INDEX IX_RelatoriosDepartamentais_Mes ON dbo.RelatoriosDepartamentais (AnoReferencia, MesReferencia, DepartamentoId, CongregacaoId) INCLUDE (Status);
GO

-- ---- 4. o número antigo e o novo de cada correção ----
IF OBJECT_ID(N'dbo.DepCorrecoes', N'U') IS NULL
    CREATE TABLE dbo.DepCorrecoes (
        CorrecaoId    INT IDENTITY PRIMARY KEY,
        AprovacaoId   INT NOT NULL REFERENCES dbo.AprovacoesRelatorioDepartamental(AprovacaoId),
        Campo         NVARCHAR(60) NOT NULL,
        NumeroDomingo TINYINT NULL CONSTRAINT CK_DepCorrecoes_Domingo CHECK (NumeroDomingo BETWEEN 1 AND 5),
        ValorAntes    DECIMAL(14,2) NOT NULL,
        ValorDepois   DECIMAL(14,2) NOT NULL
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DepCorrecoes_Aprovacao' AND object_id = OBJECT_ID(N'dbo.DepCorrecoes'))
    CREATE INDEX IX_DepCorrecoes_Aprovacao ON dbo.DepCorrecoes (AprovacaoId);
GO
