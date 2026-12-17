-- ============================================================
-- Migração 410 — a agenda da Estrutura (FASE 10, módulo 3, F8): a agenda padrão da Geral, os domingos do mês, as ceias gerais, os pedidos de
-- mudança e os cultos acrescentados pela congregação.
--
-- As regras dele (docs/plano/fase-10-experiencia-design-performance.md, "Módulo 3"; desenho aprovado: r34-cultos, r35-agenda e a correção de 26/11):
--  - a Geral monta a AGENDA PADRÃO da semana num RASCUNHO e manda; vale a partir do domingo seguinte (EstruturaAgendaVersoes: no máximo um rascunho;
--    as mandadas guardam o "vale desde"); cada culto diz para quem é (todas as igrejas, só a Sede ou só as congregações) e guarda uma CHAVE que passa
--    de versão em versão (o pedido aceito de uma congregação continua valendo quando a Geral manda uma agenda nova);
--  - o culto de domingo das 18h muda de tipo a cada domingo: 1º, 2º, 3º, 4º (só nos meses de 5) e o ÚLTIMO (a ceia local, com a reunião da tarde);
--  - a ceia geral é no SÁBADO antes do último domingo (a Geral marca); no domingo seguinte não há ceia local (shared/estruturaAgenda.js);
--  - a congregação pede a mudança de um culto do padrão (a hora, o dia, o tipo de um domingo, não fazer ali): um pedido aberto por culto; a Geral
--    aceita ou recusa com o motivo; e acrescenta os cultos dela, que entram na hora.
--
-- Faixa 410 a 429 (a metade de baixo da Estrutura, ramo v10-estrutura-f8).
-- Idempotente: seguro para reexecutar sem apagar dados. Nenhum UPDATE regrava o que a tela edita. Sem semente: a Geral monta a primeira agenda.
-- ============================================================

IF OBJECT_ID(N'dbo.EstruturaAgendaVersoes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EstruturaAgendaVersoes (
        VersaoId    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EstruturaAgendaVersoes PRIMARY KEY,
        Estado      NVARCHAR(10) NOT NULL CONSTRAINT CK_EstruturaAgendaVersoes_Estado CHECK (Estado IN (N'RASCUNHO', N'MANDADA')),
        ValeDesde   DATE NULL,
        CriadaEm    DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaAgendaVersoes_CriadaEm DEFAULT SYSUTCDATETIME(),
        CriadaPor   INT NULL,
        MandadaEm   DATETIME2(0) NULL,
        MandadaPor  INT NULL,
        CONSTRAINT CK_EstruturaAgendaVersoes_Mandada CHECK (Estado = N'RASCUNHO' OR (ValeDesde IS NOT NULL AND MandadaEm IS NOT NULL))
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaAgendaVersoes_Rascunho' AND object_id = OBJECT_ID(N'dbo.EstruturaAgendaVersoes'))
    CREATE UNIQUE INDEX UX_EstruturaAgendaVersoes_Rascunho ON dbo.EstruturaAgendaVersoes (Estado) WHERE Estado = N'RASCUNHO';
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaAgendaVersoes_Vale' AND object_id = OBJECT_ID(N'dbo.EstruturaAgendaVersoes'))
    CREATE INDEX IX_EstruturaAgendaVersoes_Vale ON dbo.EstruturaAgendaVersoes (ValeDesde) WHERE Estado = N'MANDADA';
GO

-- os cultos de cada versão: o dia (0 = domingo ... 6 = sábado), a hora, o nome, para quem e se o tipo muda a cada domingo (um só por versão)
IF OBJECT_ID(N'dbo.EstruturaAgendaCultos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EstruturaAgendaCultos (
        CultoId     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EstruturaAgendaCultos PRIMARY KEY,
        VersaoId    INT NOT NULL CONSTRAINT FK_EstruturaAgendaCultos_Versao REFERENCES dbo.EstruturaAgendaVersoes(VersaoId),
        Chave       UNIQUEIDENTIFIER NOT NULL,
        DiaSemana   TINYINT NOT NULL CONSTRAINT CK_EstruturaAgendaCultos_Dia CHECK (DiaSemana BETWEEN 0 AND 6),
        Hora        TIME(0) NOT NULL,
        Nome        NVARCHAR(80) NOT NULL,
        ParaQuem    NVARCHAR(6) NOT NULL CONSTRAINT CK_EstruturaAgendaCultos_ParaQuem CHECK (ParaQuem IN (N'TODAS', N'SEDE', N'CONG')),
        PorDomingo  BIT NOT NULL CONSTRAINT DF_EstruturaAgendaCultos_PorDomingo DEFAULT 0,
        CONSTRAINT UX_EstruturaAgendaCultos_Chave UNIQUE (VersaoId, Chave),
        CONSTRAINT CK_EstruturaAgendaCultos_PorDomingo CHECK (PorDomingo = 0 OR DiaSemana = 0)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaAgendaCultos_PorDomingo' AND object_id = OBJECT_ID(N'dbo.EstruturaAgendaCultos'))
    CREATE UNIQUE INDEX UX_EstruturaAgendaCultos_PorDomingo ON dbo.EstruturaAgendaCultos (VersaoId) WHERE PorDomingo = 1;
GO

-- o tipo de cada domingo (o culto que muda a cada domingo): o nome na Sede e nas congregações; no último, a reunião da tarde
IF OBJECT_ID(N'dbo.EstruturaAgendaDomingos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EstruturaAgendaDomingos (
        VersaoId    INT NOT NULL CONSTRAINT FK_EstruturaAgendaDomingos_Versao REFERENCES dbo.EstruturaAgendaVersoes(VersaoId),
        Qual        NVARCHAR(6) NOT NULL CONSTRAINT CK_EstruturaAgendaDomingos_Qual CHECK (Qual IN (N'1', N'2', N'3', N'4', N'ULTIMO')),
        NomeSede    NVARCHAR(80) NOT NULL,
        NomeCong    NVARCHAR(80) NOT NULL,
        TardeHora   TIME(0) NULL,
        TardeNome   NVARCHAR(80) NULL,
        CONSTRAINT PK_EstruturaAgendaDomingos PRIMARY KEY (VersaoId, Qual),
        CONSTRAINT CK_EstruturaAgendaDomingos_Tarde CHECK ((TardeHora IS NULL AND TardeNome IS NULL) OR (Qual = N'ULTIMO' AND TardeHora IS NOT NULL AND TardeNome IS NOT NULL))
    );
END
GO

-- as ceias gerais: um sábado (1900-01-06 foi um sábado: a conta não depende do DATEFIRST), a hora e onde; desmarcar não apaga
IF OBJECT_ID(N'dbo.EstruturaCeiasGerais', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EstruturaCeiasGerais (
        CeiaId         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EstruturaCeiasGerais PRIMARY KEY,
        Sabado         DATE NOT NULL,
        Hora           TIME(0) NOT NULL,
        Onde           NVARCHAR(80) NOT NULL,
        Ativa          BIT NOT NULL CONSTRAINT DF_EstruturaCeiasGerais_Ativa DEFAULT 1,
        CriadaEm       DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaCeiasGerais_CriadaEm DEFAULT SYSUTCDATETIME(),
        CriadaPor      INT NULL,
        AlteradaEm     DATETIME2(0) NULL,
        AlteradaPor    INT NULL,
        DesmarcadaEm   DATETIME2(0) NULL,
        DesmarcadaPor  INT NULL,
        CONSTRAINT CK_EstruturaCeiasGerais_Sabado CHECK (DATEDIFF(DAY, CONVERT(DATE, '19000106', 112), Sabado) % 7 = 0)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaCeiasGerais_Sabado' AND object_id = OBJECT_ID(N'dbo.EstruturaCeiasGerais'))
    CREATE UNIQUE INDEX UX_EstruturaCeiasGerais_Sabado ON dbo.EstruturaCeiasGerais (Sabado) WHERE Ativa = 1;
GO

-- os pedidos de mudança de um culto do padrão, por congregação: um aberto por culto (a chave do culto passa de versão em versão)
IF OBJECT_ID(N'dbo.EstruturaAgendaPedidos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EstruturaAgendaPedidos (
        PedidoId       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EstruturaAgendaPedidos PRIMARY KEY,
        CongregacaoId  INT NOT NULL CONSTRAINT FK_EstruturaAgendaPedidos_Congregacao REFERENCES dbo.Congregacoes(CongregacaoId),
        CultoChave     UNIQUEIDENTIFIER NOT NULL,
        CultoTexto     NVARCHAR(160) NOT NULL,
        OQue           NVARCHAR(12) NOT NULL CONSTRAINT CK_EstruturaAgendaPedidos_OQue CHECK (OQue IN (N'HORA', N'DIA', N'TIPO_DOMINGO', N'NAO_FAZER')),
        NovaHora       TIME(0) NULL,
        NovoDia        TINYINT NULL CONSTRAINT CK_EstruturaAgendaPedidos_Dia CHECK (NovoDia IS NULL OR NovoDia BETWEEN 0 AND 6),
        Domingo        NVARCHAR(6) NULL CONSTRAINT CK_EstruturaAgendaPedidos_Domingo CHECK (Domingo IS NULL OR Domingo IN (N'1', N'2', N'3', N'4', N'ULTIMO')),
        NovoNome       NVARCHAR(80) NULL,
        EraNome        NVARCHAR(80) NULL,
        Motivo         NVARCHAR(500) NOT NULL,
        Estado         NVARCHAR(10) NOT NULL CONSTRAINT DF_EstruturaAgendaPedidos_Estado DEFAULT N'PENDENTE'
                           CONSTRAINT CK_EstruturaAgendaPedidos_Estado CHECK (Estado IN (N'PENDENTE', N'ACEITO', N'RECUSADO')),
        PedidoPor      INT NULL,
        PedidoEm       DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaAgendaPedidos_PedidoEm DEFAULT SYSUTCDATETIME(),
        RespondidoPor  INT NULL,
        RespondidoEm   DATETIME2(0) NULL,
        MotivoRecusa   NVARCHAR(500) NULL,
        CONSTRAINT CK_EstruturaAgendaPedidos_Valor CHECK (
            (OQue = N'HORA' AND NovaHora IS NOT NULL) OR (OQue = N'DIA' AND NovoDia IS NOT NULL)
            OR (OQue = N'TIPO_DOMINGO' AND Domingo IS NOT NULL AND NovoNome IS NOT NULL) OR OQue = N'NAO_FAZER'),
        CONSTRAINT CK_EstruturaAgendaPedidos_Recusa CHECK (Estado <> N'RECUSADO' OR MotivoRecusa IS NOT NULL),
        CONSTRAINT CK_EstruturaAgendaPedidos_Resposta CHECK (Estado = N'PENDENTE' OR RespondidoEm IS NOT NULL)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaAgendaPedidos_Aberto' AND object_id = OBJECT_ID(N'dbo.EstruturaAgendaPedidos'))
    CREATE UNIQUE INDEX UX_EstruturaAgendaPedidos_Aberto ON dbo.EstruturaAgendaPedidos (CongregacaoId, CultoChave) WHERE Estado = N'PENDENTE';
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaAgendaPedidos_Congregacao' AND object_id = OBJECT_ID(N'dbo.EstruturaAgendaPedidos'))
    CREATE INDEX IX_EstruturaAgendaPedidos_Congregacao ON dbo.EstruturaAgendaPedidos (CongregacaoId, Estado) INCLUDE (CultoChave, RespondidoEm);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaAgendaPedidos_Pendentes' AND object_id = OBJECT_ID(N'dbo.EstruturaAgendaPedidos'))
    CREATE INDEX IX_EstruturaAgendaPedidos_Pendentes ON dbo.EstruturaAgendaPedidos (PedidoEm) WHERE Estado = N'PENDENTE';
GO

-- os cultos que a congregação acrescenta (entram na hora; ela mesma muda ou tira): quando repete no mês
IF OBJECT_ID(N'dbo.EstruturaCultosAcrescentados', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EstruturaCultosAcrescentados (
        AcrescentadoId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EstruturaCultosAcrescentados PRIMARY KEY,
        CongregacaoId  INT NOT NULL CONSTRAINT FK_EstruturaCultosAcrescentados_Congregacao REFERENCES dbo.Congregacoes(CongregacaoId),
        DiaSemana      TINYINT NOT NULL CONSTRAINT CK_EstruturaCultosAcrescentados_Dia CHECK (DiaSemana BETWEEN 0 AND 6),
        Hora           TIME(0) NOT NULL,
        Nome           NVARCHAR(80) NOT NULL,
        Repete         NVARCHAR(6) NOT NULL CONSTRAINT CK_EstruturaCultosAcrescentados_Repete CHECK (Repete IN (N'SEMANA', N'1', N'2', N'3', N'4', N'ULTIMO', N'1_3', N'2_4')),
        Ativo          BIT NOT NULL CONSTRAINT DF_EstruturaCultosAcrescentados_Ativo DEFAULT 1,
        CriadoEm       DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaCultosAcrescentados_CriadoEm DEFAULT SYSUTCDATETIME(),
        CriadoPor      INT NULL,
        AlteradoEm     DATETIME2(0) NULL,
        AlteradoPor    INT NULL,
        TiradoEm       DATETIME2(0) NULL,
        TiradoPor      INT NULL
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaCultosAcrescentados_Congregacao' AND object_id = OBJECT_ID(N'dbo.EstruturaCultosAcrescentados'))
    CREATE INDEX IX_EstruturaCultosAcrescentados_Congregacao ON dbo.EstruturaCultosAcrescentados (CongregacaoId, Ativo);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaCultosAcrescentados_Criado' AND object_id = OBJECT_ID(N'dbo.EstruturaCultosAcrescentados'))
    CREATE INDEX IX_EstruturaCultosAcrescentados_Criado ON dbo.EstruturaCultosAcrescentados (CriadoEm) WHERE Ativo = 1;
GO
