-- ============================================================
-- Migração 215 — FASE 10, Financeiro (módulo 2), parte 11b (issue #135): O FECHAMENTO DO MÊS PELO CONSELHO FISCAL (tela aprovada r28
-- "r28-fechamento", 23/11/2026, e o "reabrir" da r27) e o RELATÓRIO DO MÊS FECHADO (r37 "r37-relatorio", 08/12/2026).
--
-- A auditoria ao vivo: o Conselho Fiscal confere cada nota logo que ela entra; a nota conferida por 2 dos 3 conselheiros TRAVA. As notas são os
-- repasses aceitos (as entradas de cada congregação) e as entradas, as saídas e os estornos da Geral (FinMovimentosCentro). O mês fecha de vez pelo
-- voto da maioria; reabrir, só com a maioria do Conselho Fiscal e a autorização do Ministério, com a data. Regras de 08/12 (MUDANCAS.md): a
-- congregação que não fechou não segura o fechamento (vai junto com o mês seguinte); na reabertura, a diferença da parte da Geral entra no próprio
-- mês reaberto, com o acerto no extrato no dia do novo fechamento (o retrato de cada fechamento guarda o relatório antigo).
--
-- 1. FinNotas: a âncora de cada nota (um repasse aceito OU um movimento da Geral), nascida na primeira ação sobre ela; a rodada da conferência
--    (a resposta da tesouraria a um problema abre a rodada seguinte, com os votos zerados; a trilha guarda os de antes).
-- 2. FinNotasVotos: o voto de cada conselheiro em cada rodada: CONFERE, ou PROBLEMA com o motivo.
-- 3. FinNotasRespostas: a tesouraria corrigiu o problema (o que fez); fecha a rodada.
-- 4. FinNotasCorrecoes e FinNotasCorrecoesVotos: o pedido de correção de uma nota travada (o valor de uma entrada ou de uma saída da Geral), com a
--    justificativa; o Conselho confere de novo (2 de 3 aceitam: a própria nota fica corrigida, sem estorno; 2 de 3 recusam: fica como está).
-- 5. FinMesesFechamento e FinMesesFechamentoVotos: cada rodada do fechamento de um mês (a 1ª; depois de cada reabertura, outra), a data da
--    prestação de contas e o voto de cada conselheiro (FECHAR, ou AINDA_NAO com o motivo); com 2 FECHAR, FechadoEm.
-- 6. FinMesesRelatorios: o retrato dos relatórios que entraram em cada fechamento (o relatório antigo fica guardado; o acerto da reabertura é a
--    diferença entre os retratos).
-- 7. FinMesesReaberturas e FinMesesReaberturaVotos: o pedido de reabertura de um mês fechado, com o motivo, os votos e a autorização do
--    Ministério (a data da reunião e, se houver, a ata no container privado, "ata-…").
--
-- Nada se apaga. Idempotente: as tabelas e os índices só nascem se ainda não existirem.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla na main por pull request. A 215 fica no banco (ela só acrescenta; o código de antes não a vê).
--  B. O banco (só se a própria 215 der defeito): primeiro a volta A; depois o bloco abaixo, uma vez, num lote só. Ele para sem mexer em nada se
--     o Conselho Fiscal já conferiu alguma nota ou votou algum fechamento (aí a escolha é ficar com a 215 ou restaurar a cópia do banco).
/* VOLTA-215
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.FinNotasVotos) OR EXISTS (SELECT 1 FROM dbo.FinMesesFechamentoVotos)
    THROW 50215, N'A volta da 215 parou sem mexer em nada: o Conselho Fiscal já conferiu ou votou. Fique com a 215 (a volta A) ou restaure a cópia do banco.', 1;
DROP TABLE dbo.FinMesesReaberturaVotos;
DROP TABLE dbo.FinMesesReaberturas;
DROP TABLE dbo.FinMesesRelatorios;
DROP TABLE dbo.FinMesesFechamentoVotos;
DROP TABLE dbo.FinMesesFechamento;
DROP TABLE dbo.FinNotasCorrecoesVotos;
DROP TABLE dbo.FinNotasCorrecoes;
DROP TABLE dbo.FinNotasRespostas;
DROP TABLE dbo.FinNotasVotos;
DROP TABLE dbo.FinNotas;
COMMIT TRANSACTION;
VOLTA-215 */
-- ============================================================

-- ---- 1. as notas ----
IF OBJECT_ID(N'dbo.FinNotas', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinNotas (
        NotaId            INT IDENTITY PRIMARY KEY,
        RepasseId         INT NULL REFERENCES dbo.FinRepasses(RepasseId),
        MovimentoId       INT NULL REFERENCES dbo.FinMovimentosCentro(MovimentoId),
        Rodada            INT NOT NULL CONSTRAINT DF_FinNotas_Rodada DEFAULT 1,
        CriadaEm          DATETIME2 NOT NULL CONSTRAINT DF_FinNotas_CriadaEm DEFAULT SYSUTCDATETIME(),
        -- uma nota é um repasse OU um movimento, nunca os dois
        CONSTRAINT CK_FinNotas_Uma CHECK ((RepasseId IS NOT NULL AND MovimentoId IS NULL) OR (RepasseId IS NULL AND MovimentoId IS NOT NULL)),
        CONSTRAINT CK_FinNotas_Rodada CHECK (Rodada > 0)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinNotas_Repasse' AND object_id = OBJECT_ID(N'dbo.FinNotas'))
    CREATE UNIQUE INDEX UX_FinNotas_Repasse ON dbo.FinNotas (RepasseId) WHERE RepasseId IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinNotas_Movimento' AND object_id = OBJECT_ID(N'dbo.FinNotas'))
    CREATE UNIQUE INDEX UX_FinNotas_Movimento ON dbo.FinNotas (MovimentoId) WHERE MovimentoId IS NOT NULL;
GO

-- ---- 2. a conferência de cada conselheiro, por rodada ----
IF OBJECT_ID(N'dbo.FinNotasVotos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinNotasVotos (
        VotoId            INT IDENTITY PRIMARY KEY,
        NotaId            INT NOT NULL REFERENCES dbo.FinNotas(NotaId),
        Rodada            INT NOT NULL,
        MembroId          INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        Voto              NVARCHAR(8) NOT NULL,
        Motivo            NVARCHAR(300) NULL,
        Em                DATETIME2 NOT NULL CONSTRAINT DF_FinNotasVotos_Em DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_FinNotasVotos UNIQUE (NotaId, Rodada, MembroId),
        CONSTRAINT CK_FinNotasVotos_Voto CHECK ((Voto = N'CONFERE' AND Motivo IS NULL) OR (Voto = N'PROBLEMA' AND Motivo IS NOT NULL AND LEN(LTRIM(RTRIM(Motivo))) > 0))
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinNotasVotos_Membro' AND object_id = OBJECT_ID(N'dbo.FinNotasVotos'))
    CREATE INDEX IX_FinNotasVotos_Membro ON dbo.FinNotasVotos (MembroId);
GO

-- ---- 3. a resposta da tesouraria ao problema (fecha a rodada) ----
IF OBJECT_ID(N'dbo.FinNotasRespostas', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinNotasRespostas (
        RespostaId        INT IDENTITY PRIMARY KEY,
        NotaId            INT NOT NULL REFERENCES dbo.FinNotas(NotaId),
        Rodada            INT NOT NULL,
        Texto             NVARCHAR(300) NOT NULL,
        Por               INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        Em                DATETIME2 NOT NULL CONSTRAINT DF_FinNotasRespostas_Em DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_FinNotasRespostas UNIQUE (NotaId, Rodada),
        CONSTRAINT CK_FinNotasRespostas_Texto CHECK (LEN(LTRIM(RTRIM(Texto))) > 0)
    );
END
GO

-- ---- 4. o pedido de correção de uma nota travada ----
IF OBJECT_ID(N'dbo.FinNotasCorrecoes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinNotasCorrecoes (
        CorrecaoId        INT IDENTITY PRIMARY KEY,
        NotaId            INT NOT NULL REFERENCES dbo.FinNotas(NotaId),
        Antes             DECIMAL(14,2) NOT NULL,
        Depois            DECIMAL(14,2) NOT NULL,
        Justificativa     NVARCHAR(300) NOT NULL,
        PedidaPor         INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        PedidaEm          DATETIME2 NOT NULL CONSTRAINT DF_FinNotasCorrecoes_PedidaEm DEFAULT SYSUTCDATETIME(),
        Situacao          NVARCHAR(8) NOT NULL CONSTRAINT DF_FinNotasCorrecoes_Situacao DEFAULT N'PEDIDA',
        DecididaEm        DATETIME2 NULL,
        CONSTRAINT CK_FinNotasCorrecoes_Valores CHECK (Antes > 0 AND Depois > 0 AND Antes <> Depois),
        CONSTRAINT CK_FinNotasCorrecoes_Justificativa CHECK (LEN(LTRIM(RTRIM(Justificativa))) > 0),
        CONSTRAINT CK_FinNotasCorrecoes_Situacao CHECK ((Situacao = N'PEDIDA' AND DecididaEm IS NULL)
                                                        OR (Situacao IN (N'ACEITA', N'RECUSADA') AND DecididaEm IS NOT NULL))
    );
END
GO
-- um pedido esperando por nota
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinNotasCorrecoes_Pedida' AND object_id = OBJECT_ID(N'dbo.FinNotasCorrecoes'))
    CREATE UNIQUE INDEX UX_FinNotasCorrecoes_Pedida ON dbo.FinNotasCorrecoes (NotaId) WHERE Situacao = N'PEDIDA';
GO
IF OBJECT_ID(N'dbo.FinNotasCorrecoesVotos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinNotasCorrecoesVotos (
        VotoId            INT IDENTITY PRIMARY KEY,
        CorrecaoId        INT NOT NULL REFERENCES dbo.FinNotasCorrecoes(CorrecaoId),
        MembroId          INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        Voto              NVARCHAR(7) NOT NULL,
        Motivo            NVARCHAR(300) NULL,
        Em                DATETIME2 NOT NULL CONSTRAINT DF_FinNotasCorrecoesVotos_Em DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_FinNotasCorrecoesVotos UNIQUE (CorrecaoId, MembroId),
        CONSTRAINT CK_FinNotasCorrecoesVotos_Voto CHECK ((Voto = N'ACEITA' AND Motivo IS NULL) OR (Voto = N'RECUSA' AND Motivo IS NOT NULL AND LEN(LTRIM(RTRIM(Motivo))) > 0))
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinNotasCorrecoesVotos_Membro' AND object_id = OBJECT_ID(N'dbo.FinNotasCorrecoesVotos'))
    CREATE INDEX IX_FinNotasCorrecoesVotos_Membro ON dbo.FinNotasCorrecoesVotos (MembroId);
GO

-- ---- 5. o fechamento de cada mês, por rodada ----
IF OBJECT_ID(N'dbo.FinMesesFechamento', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinMesesFechamento (
        FechamentoId      INT IDENTITY PRIMARY KEY,
        Mes               DATE NOT NULL,
        Rodada            INT NOT NULL,
        PrestacaoEm       DATE NULL,
        CriadoEm          DATETIME2 NOT NULL CONSTRAINT DF_FinMesesFechamento_CriadoEm DEFAULT SYSUTCDATETIME(),
        FechadoEm         DATETIME2 NULL,
        ReabertoEm        DATETIME2 NULL,
        CONSTRAINT UQ_FinMesesFechamento UNIQUE (Mes, Rodada),
        CONSTRAINT CK_FinMesesFechamento_Mes CHECK (Mes = DATEFROMPARTS(YEAR(Mes), MONTH(Mes), 1)),
        CONSTRAINT CK_FinMesesFechamento_Rodada CHECK (Rodada > 0),
        -- só reabre o que fechou
        CONSTRAINT CK_FinMesesFechamento_Reaberto CHECK (ReabertoEm IS NULL OR FechadoEm IS NOT NULL)
    );
END
GO
-- a rodada que vale (a que não foi reaberta): uma por mês
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinMesesFechamento_Vale' AND object_id = OBJECT_ID(N'dbo.FinMesesFechamento'))
    CREATE UNIQUE INDEX UX_FinMesesFechamento_Vale ON dbo.FinMesesFechamento (Mes) WHERE ReabertoEm IS NULL;
GO
IF OBJECT_ID(N'dbo.FinMesesFechamentoVotos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinMesesFechamentoVotos (
        VotoId            INT IDENTITY PRIMARY KEY,
        FechamentoId      INT NOT NULL REFERENCES dbo.FinMesesFechamento(FechamentoId),
        MembroId          INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        Voto              NVARCHAR(9) NOT NULL,
        Motivo            NVARCHAR(300) NULL,
        Em                DATETIME2 NOT NULL CONSTRAINT DF_FinMesesFechamentoVotos_Em DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_FinMesesFechamentoVotos UNIQUE (FechamentoId, MembroId),
        CONSTRAINT CK_FinMesesFechamentoVotos_Voto CHECK ((Voto = N'FECHAR' AND Motivo IS NULL) OR (Voto = N'AINDA_NAO' AND Motivo IS NOT NULL AND LEN(LTRIM(RTRIM(Motivo))) > 0))
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinMesesFechamentoVotos_Membro' AND object_id = OBJECT_ID(N'dbo.FinMesesFechamentoVotos'))
    CREATE INDEX IX_FinMesesFechamentoVotos_Membro ON dbo.FinMesesFechamentoVotos (MembroId);
GO

-- ---- 6. o retrato dos relatórios de cada fechamento ----
IF OBJECT_ID(N'dbo.FinMesesRelatorios', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinMesesRelatorios (
        FechamentoId      INT NOT NULL REFERENCES dbo.FinMesesFechamento(FechamentoId),
        RepasseId         INT NOT NULL REFERENCES dbo.FinRepasses(RepasseId),
        CongregacaoId     INT NOT NULL REFERENCES dbo.Congregacoes(CongregacaoId),
        Mes               DATE NOT NULL,
        Arrecadado        DECIMAL(14,2) NOT NULL,
        Despesas          DECIMAL(14,2) NOT NULL,
        Liquido           DECIMAL(14,2) NOT NULL,
        ParteGeral        DECIMAL(14,2) NOT NULL,
        CONSTRAINT PK_FinMesesRelatorios PRIMARY KEY (FechamentoId, RepasseId),
        CONSTRAINT CK_FinMesesRelatorios_Valores CHECK (Arrecadado >= 0 AND Despesas >= 0 AND Liquido >= 0 AND ParteGeral >= 0 AND ParteGeral <= Liquido)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinMesesRelatorios_Repasse' AND object_id = OBJECT_ID(N'dbo.FinMesesRelatorios'))
    CREATE INDEX IX_FinMesesRelatorios_Repasse ON dbo.FinMesesRelatorios (RepasseId);
GO
-- o relatório de cada congregação nos fechamentos (o mês da auditoria de um repasse; o acerto da reabertura)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinMesesRelatorios_CongregacaoMes' AND object_id = OBJECT_ID(N'dbo.FinMesesRelatorios'))
    CREATE INDEX IX_FinMesesRelatorios_CongregacaoMes ON dbo.FinMesesRelatorios (CongregacaoId, Mes) INCLUDE (FechamentoId, ParteGeral);
GO

-- ---- 7. a reabertura ----
IF OBJECT_ID(N'dbo.FinMesesReaberturas', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinMesesReaberturas (
        ReaberturaId      INT IDENTITY PRIMARY KEY,
        FechamentoId      INT NOT NULL REFERENCES dbo.FinMesesFechamento(FechamentoId),
        Motivo            NVARCHAR(300) NOT NULL,
        PedidaPor         INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        PedidaEm          DATETIME2 NOT NULL CONSTRAINT DF_FinMesesReaberturas_PedidaEm DEFAULT SYSUTCDATETIME(),
        MinisterioData    DATE NULL,
        AtaNome           NVARCHAR(60) NULL,
        AtaTipo           NVARCHAR(40) NULL,
        AtaArquivo        NVARCHAR(120) NULL,
        MinisterioPor     INT NULL REFERENCES dbo.MembroReferencia(MembroId),
        MinisterioEm      DATETIME2 NULL,
        Situacao          NVARCHAR(8) NOT NULL CONSTRAINT DF_FinMesesReaberturas_Situacao DEFAULT N'PEDIDA',
        DecididaEm        DATETIME2 NULL,
        CONSTRAINT CK_FinMesesReaberturas_Motivo CHECK (LEN(LTRIM(RTRIM(Motivo))) > 0),
        -- a autorização do Ministério: a data, quem registrou e quando, juntos; a ata (opcional) só com a data, com o nome "ata-" e o tipo de foto ou PDF
        CONSTRAINT CK_FinMesesReaberturas_Ministerio CHECK ((MinisterioData IS NULL AND MinisterioPor IS NULL AND MinisterioEm IS NULL AND AtaNome IS NULL)
                                                           OR (MinisterioData IS NOT NULL AND MinisterioPor IS NOT NULL AND MinisterioEm IS NOT NULL)),
        CONSTRAINT CK_FinMesesReaberturas_Ata CHECK ((AtaNome IS NULL AND AtaTipo IS NULL AND AtaArquivo IS NULL)
                                                     OR (AtaNome IS NOT NULL AND AtaNome LIKE N'ata-%' AND AtaTipo IS NOT NULL
                                                         AND AtaTipo IN (N'image/jpeg', N'image/png', N'image/webp', N'application/pdf')
                                                         AND AtaArquivo IS NOT NULL AND LEN(AtaArquivo) > 0)),
        -- reaberta só com a autorização do Ministério
        CONSTRAINT CK_FinMesesReaberturas_Situacao CHECK ((Situacao = N'PEDIDA' AND DecididaEm IS NULL)
                                                          OR (Situacao = N'REABERTA' AND DecididaEm IS NOT NULL AND MinisterioData IS NOT NULL)
                                                          OR (Situacao = N'NEGADA' AND DecididaEm IS NOT NULL))
    );
END
GO
-- um pedido esperando por fechamento
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinMesesReaberturas_Pedida' AND object_id = OBJECT_ID(N'dbo.FinMesesReaberturas'))
    CREATE UNIQUE INDEX UX_FinMesesReaberturas_Pedida ON dbo.FinMesesReaberturas (FechamentoId) WHERE Situacao = N'PEDIDA';
GO
IF OBJECT_ID(N'dbo.FinMesesReaberturaVotos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinMesesReaberturaVotos (
        VotoId            INT IDENTITY PRIMARY KEY,
        ReaberturaId      INT NOT NULL REFERENCES dbo.FinMesesReaberturas(ReaberturaId),
        MembroId          INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        Voto              NVARCHAR(7) NOT NULL,
        Em                DATETIME2 NOT NULL CONSTRAINT DF_FinMesesReaberturaVotos_Em DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_FinMesesReaberturaVotos UNIQUE (ReaberturaId, MembroId),
        CONSTRAINT CK_FinMesesReaberturaVotos_Voto CHECK (Voto IN (N'REABRIR', N'NAO'))
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinMesesReaberturaVotos_Membro' AND object_id = OBJECT_ID(N'dbo.FinMesesReaberturaVotos'))
    CREATE INDEX IX_FinMesesReaberturaVotos_Membro ON dbo.FinMesesReaberturaVotos (MembroId);
GO
