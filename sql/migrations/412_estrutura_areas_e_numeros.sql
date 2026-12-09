-- ============================================================
-- Migração 412 — as áreas, os números e as congregações que nascem, mudam de área ou fecham (FASE 10, módulo 3, F10; desenho aprovado:
-- r35-igrejas e r35-mudar, 27/11/2026).
--
-- As regras dele (respostas de 23 e 24/11/2026, docs/plano/fase-10-experiencia-design-performance.md, "Módulo 3"):
--  - a Geral cadastra a congregação nova direto, quando o Presidente decide; o número é o de abertura (o "número de filial": a Sede é a 1) e a ordem é
--    pelo número; a área também tem número (a Área 1 é o "Distrito Sede", de uma congregação só);
--  - só a Geral muda uma congregação de área: o PASSADO fica com a área antiga e dali em diante conta para a nova (dbo.VinculoCongregacaoArea, da 001: a
--    área de cada época, DataFim = o último dia na área; Congregacoes.AreaId continua sendo a de hoje, que o acesso e as telas leem);
--  - a congregação que fecha se junta a outra (a Geral escolhe a que recebe): todos os membros passam de uma vez, o ponto de culto passa, os cargos dela
--    acabam (Motivo FECHAMENTO) e o acesso acaba junto; o histórico e o dinheiro de antes ficam com o nome antigo (Congregacoes.FechadaEm e JuntadaAId:
--    "Monte Sião (nº 12, fechada em 28/02/2027)"); a numeração desce no dia seguinte, e o histórico guarda o número de cada época
--    (dbo.EstruturaNumeroPeriodos);
--  - mudar de área e fechar têm DATA (de hoje até um ano): ficam marcados em dbo.EstruturaMudancas e valem no dia (a rotina das 7h, ou na hora quando a
--    data é hoje). Uma mudança marcada por congregação;
--  - o ponto de culto novo guarda o bairro da LISTA (ExtensoesTenda.BairroId; o nome continua em Bairro, que o site lê).
--
-- Faixa 410 a 429 (a metade de baixo da Estrutura, ramo v10-estrutura-f8).
-- Idempotente: seguro para reexecutar sem apagar dados. A semente dos períodos só entra para quem ainda não tem nenhum.
-- ============================================================

IF COL_LENGTH('dbo.Areas', 'Numero') IS NULL
    ALTER TABLE dbo.Areas ADD Numero INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Areas_Numero')
    ALTER TABLE dbo.Areas ADD CONSTRAINT CK_Areas_Numero CHECK (Numero IS NULL OR Numero BETWEEN 1 AND 999);
GO
-- o número que o nome já diz ("Área 2", "Área 1 · Distrito Sede"); a Geral corrige o resto na tela
UPDATE dbo.Areas SET Numero = TRY_CONVERT(INT, SUBSTRING(Nome, 6, PATINDEX(N'%[^0-9]%', SUBSTRING(Nome, 6, 10) + N'x') - 1))
WHERE Numero IS NULL AND Nome LIKE N'Área [0-9]%' AND TRY_CONVERT(INT, SUBSTRING(Nome, 6, PATINDEX(N'%[^0-9]%', SUBSTRING(Nome, 6, 10) + N'x') - 1)) BETWEEN 1 AND 999;
GO

-- dois números iguais não passam (a área e a congregação ativa): a corrida de duas "Área nova" ou "Congregação nova" ao mesmo tempo, o índice decide.
-- Só cria se o que já existe não tiver repetido (o repetido de antes a Geral corrige na tela, e a próxima execução cria o índice).
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Areas_Numero' AND object_id = OBJECT_ID(N'dbo.Areas'))
   AND NOT EXISTS (SELECT Numero FROM dbo.Areas WHERE Numero IS NOT NULL GROUP BY Numero HAVING COUNT(*) > 1)
    CREATE UNIQUE INDEX UX_Areas_Numero ON dbo.Areas (Numero) WHERE Numero IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Congregacoes_NumeroAtiva' AND object_id = OBJECT_ID(N'dbo.Congregacoes'))
   AND NOT EXISTS (SELECT Numero FROM dbo.Congregacoes WHERE Ativa = 1 AND Numero IS NOT NULL GROUP BY Numero HAVING COUNT(*) > 1)
    CREATE UNIQUE INDEX UX_Congregacoes_NumeroAtiva ON dbo.Congregacoes (Numero) WHERE Ativa = 1 AND Numero IS NOT NULL;
GO

IF COL_LENGTH('dbo.Congregacoes', 'FechadaEm') IS NULL
    ALTER TABLE dbo.Congregacoes ADD FechadaEm DATE NULL;
GO
IF COL_LENGTH('dbo.Congregacoes', 'JuntadaAId') IS NULL
    ALTER TABLE dbo.Congregacoes ADD JuntadaAId INT NULL CONSTRAINT FK_Congregacoes_JuntadaA REFERENCES dbo.Congregacoes(CongregacaoId);
GO
-- fechada = inativa, com a data e a que recebeu (as três juntas)
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Congregacoes_Fechada')
    ALTER TABLE dbo.Congregacoes ADD CONSTRAINT CK_Congregacoes_Fechada CHECK (
        (FechadaEm IS NULL AND JuntadaAId IS NULL) OR (FechadaEm IS NOT NULL AND JuntadaAId IS NOT NULL AND Ativa = 0 AND JuntadaAId <> CongregacaoId));
GO

IF COL_LENGTH('dbo.ExtensoesTenda', 'BairroId') IS NULL
    ALTER TABLE dbo.ExtensoesTenda ADD BairroId INT NULL CONSTRAINT FK_ExtensoesTenda_Bairro REFERENCES dbo.Bairros(BairroId);
GO

-- a área de cada época: dbo.VinculoCongregacaoArea (001), até aqui só semeado pela homologação. Antes do índice do vínculo aberto, o que não bate com a área
-- de hoje (ou sobra, ou é de congregação inativa) fecha no dia anterior ao começo da faxina; depois, quem não tem vínculo aberto ganha um "desde sempre".
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_VinculoCongregacaoArea_Aberto' AND object_id = OBJECT_ID(N'dbo.VinculoCongregacaoArea'))
BEGIN
    DECLARE @hoje DATE = CAST(SYSUTCDATETIME() AS DATE);
    -- o vínculo aberto que não é o certo: área diferente da de hoje, congregação inativa ou sem área, ou um repetido (fica o mais novo)
    ;WITH abertos AS (
        SELECT v.VinculoId, v.DataInicio, v.DataFim, v.AreaId, c.AreaId AS AreaHoje, c.Ativa,
               ROW_NUMBER() OVER (PARTITION BY v.CongregacaoId, CASE WHEN v.AreaId = c.AreaId THEN 0 ELSE 1 END ORDER BY v.DataInicio DESC, v.VinculoId DESC) AS ordem
        FROM dbo.VinculoCongregacaoArea v JOIN dbo.Congregacoes c ON c.CongregacaoId = v.CongregacaoId
        WHERE v.DataFim IS NULL)
    UPDATE abertos SET DataFim = CASE WHEN DataInicio > DATEADD(DAY, -1, @hoje) THEN DataInicio ELSE DATEADD(DAY, -1, @hoje) END
    WHERE Ativa = 0 OR AreaHoje IS NULL OR AreaId <> AreaHoje OR ordem > 1;
END
GO
UPDATE dbo.VinculoCongregacaoArea SET DataFim = DataInicio WHERE DataFim < DataInicio;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_VinculoCongregacaoArea_Datas')
    ALTER TABLE dbo.VinculoCongregacaoArea ADD CONSTRAINT CK_VinculoCongregacaoArea_Datas CHECK (DataFim IS NULL OR DataFim >= DataInicio);
GO
INSERT INTO dbo.VinculoCongregacaoArea (CongregacaoId, AreaId, DataInicio)
SELECT c.CongregacaoId, c.AreaId, COALESCE(c.AbertaEm, '1900-01-01') FROM dbo.Congregacoes c
WHERE c.Ativa = 1 AND c.AreaId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.VinculoCongregacaoArea v WHERE v.CongregacaoId = c.CongregacaoId AND v.DataFim IS NULL);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_VinculoCongregacaoArea_Aberto' AND object_id = OBJECT_ID(N'dbo.VinculoCongregacaoArea'))
    CREATE UNIQUE INDEX UX_VinculoCongregacaoArea_Aberto ON dbo.VinculoCongregacaoArea (CongregacaoId) WHERE DataFim IS NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_VinculoCongregacaoArea_Area' AND object_id = OBJECT_ID(N'dbo.VinculoCongregacaoArea'))
    CREATE INDEX IX_VinculoCongregacaoArea_Area ON dbo.VinculoCongregacaoArea (AreaId, DataInicio) INCLUDE (CongregacaoId, DataFim);
GO

-- o número de cada época (Ate NULL = o de hoje); um período aberto por congregação
IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'dbo.EstruturaNumeroPeriodos') AND type = N'U')
BEGIN
    CREATE TABLE dbo.EstruturaNumeroPeriodos (
        PeriodoId     INT IDENTITY CONSTRAINT PK_EstruturaNumeroPeriodos PRIMARY KEY,
        CongregacaoId INT NOT NULL CONSTRAINT FK_EstruturaNumeroPeriodos_Cong REFERENCES dbo.Congregacoes(CongregacaoId),
        Numero        INT NOT NULL CONSTRAINT CK_EstruturaNumeroPeriodos_Numero CHECK (Numero BETWEEN 1 AND 9999),
        Desde         DATE NOT NULL,
        Ate           DATE NULL,
        CONSTRAINT CK_EstruturaNumeroPeriodos_Datas CHECK (Ate IS NULL OR Ate >= Desde)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaNumeroPeriodos_Aberto' AND object_id = OBJECT_ID(N'dbo.EstruturaNumeroPeriodos'))
    CREATE UNIQUE INDEX UX_EstruturaNumeroPeriodos_Aberto ON dbo.EstruturaNumeroPeriodos (CongregacaoId) WHERE Ate IS NULL;
GO

-- a semente do número: o que existe hoje vale "desde sempre" (a abertura, ou 01/01/1900 sem ela), só para quem ainda não tem período
INSERT INTO dbo.EstruturaNumeroPeriodos (CongregacaoId, Numero, Desde)
SELECT c.CongregacaoId, c.Numero, COALESCE(c.AbertaEm, '1900-01-01') FROM dbo.Congregacoes c
WHERE c.Ativa = 1 AND c.Numero IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.EstruturaNumeroPeriodos p WHERE p.CongregacaoId = c.CongregacaoId);
GO

-- as mudanças marcadas: AREA (vai para AreaId a partir de Em) ou FECHAR (fecha em Em e se junta a RecebeId). Valem no dia (AplicadaEm); uma marcada por
-- congregação. Resultado: o que a mudança fez (quantos membros, pontos, cargos, números), em JSON, para as telas de depois.
IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'dbo.EstruturaMudancas') AND type = N'U')
BEGIN
    CREATE TABLE dbo.EstruturaMudancas (
        MudancaId     INT IDENTITY CONSTRAINT PK_EstruturaMudancas PRIMARY KEY,
        Tipo          NVARCHAR(10) NOT NULL CONSTRAINT CK_EstruturaMudancas_Tipo CHECK (Tipo IN (N'AREA', N'FECHAR')),
        CongregacaoId INT NOT NULL CONSTRAINT FK_EstruturaMudancas_Cong REFERENCES dbo.Congregacoes(CongregacaoId),
        AreaDeId      INT NULL CONSTRAINT FK_EstruturaMudancas_AreaDe REFERENCES dbo.Areas(AreaId),
        AreaId        INT NULL CONSTRAINT FK_EstruturaMudancas_Area REFERENCES dbo.Areas(AreaId),
        RecebeId      INT NULL CONSTRAINT FK_EstruturaMudancas_Recebe REFERENCES dbo.Congregacoes(CongregacaoId),
        Em            DATE NOT NULL,
        Motivo        NVARCHAR(500) NULL,
        PorMembroId   INT NOT NULL,
        CriadoEm      DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaMudancas_CriadoEm DEFAULT SYSUTCDATETIME(),
        AplicadaEm    DATETIME2(0) NULL,
        -- o fechamento vale no dia; a numeração desce no dia seguinte (a rotina das 7h): quando desceu
        RenumeradaEm  DATETIME2(0) NULL,
        Resultado     NVARCHAR(2000) NULL,
        CONSTRAINT CK_EstruturaMudancas_Alvo CHECK ((Tipo = N'AREA' AND AreaId IS NOT NULL AND RecebeId IS NULL)
            OR (Tipo = N'FECHAR' AND RecebeId IS NOT NULL AND AreaId IS NULL AND RecebeId <> CongregacaoId))
    );
END
GO
IF COL_LENGTH('dbo.EstruturaMudancas', 'RenumeradaEm') IS NULL
    ALTER TABLE dbo.EstruturaMudancas ADD RenumeradaEm DATETIME2(0) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaMudancas_Marcada' AND object_id = OBJECT_ID(N'dbo.EstruturaMudancas'))
    CREATE UNIQUE INDEX UX_EstruturaMudancas_Marcada ON dbo.EstruturaMudancas (CongregacaoId) WHERE AplicadaEm IS NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaMudancas_Dia' AND object_id = OBJECT_ID(N'dbo.EstruturaMudancas'))
    CREATE INDEX IX_EstruturaMudancas_Dia ON dbo.EstruturaMudancas (Em) WHERE AplicadaEm IS NULL;
GO
-- "Chegaram de Monte Sião" (a que recebe) e "vai receber" (o formulário de juntar); a mudança marcada para a área (o aviso da área); as chaves estrangeiras
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaMudancas_Recebe' AND object_id = OBJECT_ID(N'dbo.EstruturaMudancas'))
    CREATE INDEX IX_EstruturaMudancas_Recebe ON dbo.EstruturaMudancas (RecebeId) INCLUDE (Tipo, Em, AplicadaEm) WHERE RecebeId IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaMudancas_Area' AND object_id = OBJECT_ID(N'dbo.EstruturaMudancas'))
    CREATE INDEX IX_EstruturaMudancas_Area ON dbo.EstruturaMudancas (AreaId) WHERE AreaId IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaMudancas_AreaDe' AND object_id = OBJECT_ID(N'dbo.EstruturaMudancas'))
    CREATE INDEX IX_EstruturaMudancas_AreaDe ON dbo.EstruturaMudancas (AreaDeId) WHERE AreaDeId IS NOT NULL;
GO
-- o número de cada época de uma congregação (o histórico) e a congregação que recebeu (o nome do passado: "fechada em…, juntou-se a…")
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaNumeroPeriodos_Cong' AND object_id = OBJECT_ID(N'dbo.EstruturaNumeroPeriodos'))
    CREATE INDEX IX_EstruturaNumeroPeriodos_Cong ON dbo.EstruturaNumeroPeriodos (CongregacaoId, Desde) INCLUDE (Numero, Ate);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Congregacoes_JuntadaA' AND object_id = OBJECT_ID(N'dbo.Congregacoes'))
    CREATE INDEX IX_Congregacoes_JuntadaA ON dbo.Congregacoes (JuntadaAId) WHERE JuntadaAId IS NOT NULL;
GO

-- quem passou quando a congregação fechou (a tela "Chegaram de Monte Sião" da que recebe)
IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'dbo.EstruturaMembrosJuntados') AND type = N'U')
BEGIN
    CREATE TABLE dbo.EstruturaMembrosJuntados (
        MudancaId INT NOT NULL CONSTRAINT FK_EstruturaMembrosJuntados_Mudanca REFERENCES dbo.EstruturaMudancas(MudancaId),
        MembroId  INT NOT NULL CONSTRAINT FK_EstruturaMembrosJuntados_Membro REFERENCES dbo.MembroReferencia(MembroId),
        CONSTRAINT PK_EstruturaMembrosJuntados PRIMARY KEY (MudancaId, MembroId)
    );
END
GO
-- a chave estrangeira do membro (a ficha que se apaga ou se junta procura por ele)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaMembrosJuntados_Membro' AND object_id = OBJECT_ID(N'dbo.EstruturaMembrosJuntados'))
    CREATE INDEX IX_EstruturaMembrosJuntados_Membro ON dbo.EstruturaMembrosJuntados (MembroId);
GO

-- o cargo que acaba porque a congregação fechou (os outros motivos ficam como estão: o que a 401 ou outra migração já pôs continua valendo)
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaMandatos')
           AND definition NOT LIKE N'%FECHAMENTO%')
BEGIN
    DECLARE @def NVARCHAR(MAX) = (SELECT definition FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaMandatos'));
    EXEC (N'ALTER TABLE dbo.EstruturaMandatos DROP CONSTRAINT CK_EstruturaMandatos_Motivo');
    EXEC (N'ALTER TABLE dbo.EstruturaMandatos ADD CONSTRAINT CK_EstruturaMandatos_Motivo CHECK (' + @def + N' OR [Motivo]=N''FECHAMENTO'')');
END
GO

-- A troca do pastor de área com data (r36-area, aprovada em 08/12/2026): o pastor de hoje segue até a véspera, com o acesso, e o novo começa no dia — os
-- dois mandatos abertos no mesmo ano. O índice da 400 ("um mandato aberto por cargo, posição, lugar e ano") passa a contar também o início; a sobreposição
-- continua barrada pela posse (shared/estruturaDb.porNoCargo, com a trava do cargo naquele lugar e ano: o segundo espera e vê o primeiro), que agora só
-- fecha como VENCIDO o mandato cujo fim já passou (a 401).
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaMandatos_Aberto' AND object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
   AND NOT EXISTS (SELECT 1 FROM sys.index_columns ic JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id
                   JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
                   WHERE i.name = N'UX_EstruturaMandatos_Aberto' AND i.object_id = OBJECT_ID(N'dbo.EstruturaMandatos') AND c.name = N'Inicio')
    DROP INDEX UX_EstruturaMandatos_Aberto ON dbo.EstruturaMandatos;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaMandatos_Aberto' AND object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    CREATE UNIQUE INDEX UX_EstruturaMandatos_Aberto ON dbo.EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, Ano, Inicio) WHERE EncerradoEm IS NULL;
GO
