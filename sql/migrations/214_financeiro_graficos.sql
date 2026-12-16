-- ============================================================
-- Migração 214 — FASE 10, Financeiro (módulo 2), parte 12 (issue #128): OS GRÁFICOS GUARDADOS de "Monte o seu gráfico" (tela aprovada r20
-- "r20-relatorios", opção 3: a aba "Meus gráficos" da Visão geral).
--
-- FinGraficosGuardados: o gráfico que cada pessoa guardou ("Guardar este gráfico"), com o nome que ela deu ("Os 60% da Geral") e a montagem
-- (os números, o jeito, o período e por quem, em JSON curto, conferido pela regra em shared/finGraficos.js ao gravar e ao ler). O nível da tela
-- de quando guardou (geral, area, local): o gráfico só volta na tela do mesmo nível. Até 8 por pessoa (a regra). Só a própria pessoa vê, guarda
-- e apaga os dela. Os valores do gráfico não se guardam: saem na hora dos repasses e do rateio.
--
-- Idempotente: a tabela e o índice só nascem se ainda não existirem.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla na main por pull request. A 214 fica no banco (ela só acrescenta; o código de antes não a vê).
--  B. O banco (só se a própria 214 der defeito): primeiro a volta A; depois o bloco abaixo, uma vez. Perde só os gráficos guardados (a montagem;
--     nenhum dinheiro).
/* VOLTA-214
DROP TABLE dbo.FinGraficosGuardados;
VOLTA-214 */
-- ============================================================

IF OBJECT_ID(N'dbo.FinGraficosGuardados', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinGraficosGuardados (
        GraficoId         INT IDENTITY PRIMARY KEY,
        MembroId          INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        Nivel             NVARCHAR(6) NOT NULL,
        Nome              NVARCHAR(40) NOT NULL,
        Config            NVARCHAR(400) NOT NULL,
        CriadoEm          DATETIME2 NOT NULL CONSTRAINT DF_FinGraficosGuardados_CriadoEm DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_FinGraficosGuardados_Nivel CHECK (Nivel IN (N'geral', N'area', N'local')),
        CONSTRAINT CK_FinGraficosGuardados_Nome CHECK (LEN(Nome) >= 1)
    );
END
GO
-- os gráficos de uma pessoa (a lista "Meus gráficos" e a conta dos 8)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinGraficosGuardados_Membro' AND object_id = OBJECT_ID(N'dbo.FinGraficosGuardados'))
    CREATE INDEX IX_FinGraficosGuardados_Membro ON dbo.FinGraficosGuardados (MembroId, Nivel) INCLUDE (Nome, Config, CriadoEm);
GO
