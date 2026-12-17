-- ============================================================
-- Migração 414 — a REGRA das ceias gerais (FASE 10, módulo 3; desenho aprovado: r36-agenda, com a observação dele sobre a ceia geral, 08/12/2026).
--
-- As regras dele:
--  - a ceia geral segue uma regra que a Secretaria Geral configura: quantas por ano (a cada quantos meses, desde que mês), o dia da semana e a posição no
--    mês (o 1º..4º, o último, ou o "antes do último domingo"; o padrão aprovado é o sábado antes do último domingo, 4 por ano, desde fevereiro, às 19h, na
--    Sede): dbo.EstruturaCeiaRegras, uma por vez valendo (Atual = 1); a troca guarda a antiga;
--  - a regra GERA as datas em dbo.EstruturaCeiasGerais (RegraId e Mes: de que regra e de que mês do ciclo); cada uma a Geral muda (MovidaEm) ou tira
--    (Ativa = 0, como já era) sem mexer nas outras, e a regra não a recria;
--  - trocar a regra recalcula só as futuras: as que a regra antiga gerou e ninguém mudou saem (Ativa = 0, TrocadaPelaRegra = a nova; ficam guardadas);
--  - a data pode cair em qualquer dia da semana: o CHECK do sábado (da 410) sai. A coluna continua com o nome Sabado (é o dia da ceia geral).
--
-- Faixa 410 a 429 (a metade de baixo da Estrutura, ramo v10-estrutura-f8). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

IF OBJECT_ID(N'dbo.EstruturaCeiaRegras', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EstruturaCeiaRegras (
        RegraId     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EstruturaCeiaRegras PRIMARY KEY,
        PorAno      TINYINT NOT NULL CONSTRAINT CK_EstruturaCeiaRegras_PorAno CHECK (PorAno IN (1, 2, 3, 4, 6, 12)),
        MesInicial  TINYINT NOT NULL CONSTRAINT CK_EstruturaCeiaRegras_Mes CHECK (MesInicial BETWEEN 1 AND 12),
        -- 0 = domingo … 6 = sábado (a conta é feita no servidor, sem depender do DATEFIRST)
        DiaSemana   TINYINT NOT NULL CONSTRAINT CK_EstruturaCeiaRegras_Dia CHECK (DiaSemana BETWEEN 0 AND 6),
        Posicao     NVARCHAR(12) NOT NULL CONSTRAINT CK_EstruturaCeiaRegras_Posicao
                    CHECK (Posicao IN (N'PRIMEIRO', N'SEGUNDO', N'TERCEIRO', N'QUARTO', N'ULTIMO', N'ANTES_ULTIMO')),
        Hora        TIME(0) NOT NULL,
        Onde        NVARCHAR(80) NOT NULL,
        ValeDesde   DATE NOT NULL,
        Atual       BIT NOT NULL CONSTRAINT DF_EstruturaCeiaRegras_Atual DEFAULT 1,
        CriadaEm    DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaCeiaRegras_CriadaEm DEFAULT SYSUTCDATETIME(),
        CriadaPor   INT NULL
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaCeiaRegras_Atual' AND object_id = OBJECT_ID(N'dbo.EstruturaCeiaRegras'))
    CREATE UNIQUE INDEX UX_EstruturaCeiaRegras_Atual ON dbo.EstruturaCeiaRegras (Atual) WHERE Atual = 1;
GO

IF COL_LENGTH('dbo.EstruturaCeiasGerais', 'RegraId') IS NULL
    ALTER TABLE dbo.EstruturaCeiasGerais ADD RegraId INT NULL CONSTRAINT FK_EstruturaCeiasGerais_Regra REFERENCES dbo.EstruturaCeiaRegras(RegraId);
GO
IF COL_LENGTH('dbo.EstruturaCeiasGerais', 'Mes') IS NULL
    ALTER TABLE dbo.EstruturaCeiasGerais ADD Mes DATE NULL;
GO
IF COL_LENGTH('dbo.EstruturaCeiasGerais', 'MovidaEm') IS NULL
    ALTER TABLE dbo.EstruturaCeiasGerais ADD MovidaEm DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.EstruturaCeiasGerais', 'TrocadaPelaRegra') IS NULL
    ALTER TABLE dbo.EstruturaCeiasGerais ADD TrocadaPelaRegra INT NULL CONSTRAINT FK_EstruturaCeiasGerais_TrocadaPor REFERENCES dbo.EstruturaCeiaRegras(RegraId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaCeiasGerais_Regra')
    ALTER TABLE dbo.EstruturaCeiasGerais ADD CONSTRAINT CK_EstruturaCeiasGerais_Regra CHECK (
        (RegraId IS NULL AND Mes IS NULL) OR (RegraId IS NOT NULL AND Mes IS NOT NULL AND DAY(Mes) = 1));
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaCeiasGerais_Regra' AND object_id = OBJECT_ID(N'dbo.EstruturaCeiasGerais'))
    CREATE INDEX IX_EstruturaCeiasGerais_Regra ON dbo.EstruturaCeiasGerais (Sabado) INCLUDE (RegraId, Mes, Ativa, MovidaEm, TrocadaPelaRegra);
GO
-- o dia da ceia geral pode ser qualquer dia da semana (a regra configurável)
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaCeiasGerais_Sabado' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaCeiasGerais'))
    ALTER TABLE dbo.EstruturaCeiasGerais DROP CONSTRAINT CK_EstruturaCeiasGerais_Sabado;
GO
