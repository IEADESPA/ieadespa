-- ============================================================
-- Migração 222 — issue #194: OS COMPROVANTES DO DINHEIRO DOS DEPARTAMENTOS (r39-dinheiro, aprovada em 18/12/2026; P4 a P7 na issue).
--
-- O local anexa a foto do Pix da parte da Geral e, se marcou "na conta da igreja", a do que ficou no local. A Tesouraria Geral confere assim que chega:
-- - bate com a conta: o valor entra no centro de custo que o Financeiro já tem (FinMovimentosCentro, uma ENTRADA por comprovante): o geral do
--   departamento (DEP_<id>, da 212) ou o do departamento naquela congregação, que nasce no primeiro comprovante conferido;
-- - não bate: nada entra; fica o motivo e o valor visto, e o local corrige o dinheiro ou manda o que falta.
--
-- 1. DepComprovantes. Valor vazio = cobre o que falta da conta (só um assim por parte, esperando).
-- 2. FinCentrosCusto: um centro por departamento e congregação.
-- 3. NotificacaoRegras: os dois avisos dos relatórios (o comprovante que não bate e o "Lembrar" do painel).
--
-- Idempotente. PLANO DE VOLTA: reverter o código por pull request; a 222 FICA (só acrescenta). O dinheiro já conferido continua no livro do centro; o dos
-- centros locais só não aparece no "quanto é dos departamentos" do código de antes (finCentrosDb.dosDepartamentos somava só os gerais): antes de voltar,
-- a Tesouraria Geral anota a soma deles. Para tirar do banco (sem nenhum comprovante):
/* VOLTA-222
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.DepComprovantes)
   OR EXISTS (SELECT 1 FROM dbo.FinMovimentosCentro m JOIN dbo.FinCentrosCusto c ON c.CentroCustoId = m.CentroCustoId WHERE c.DepartamentoId IS NOT NULL AND c.CongregacaoId IS NOT NULL)
    THROW 50222, N'A volta da 222 parou sem mexer em nada: já há comprovante dos departamentos.', 1;
DROP TABLE dbo.DepComprovantes;
DROP INDEX UX_FinCentrosCusto_DepartamentoLocal ON dbo.FinCentrosCusto;
DELETE g FROM dbo.NotificacaoRegras g WHERE g.Chave IN (N'DEP_COMPROVANTE_NAO_BATE', N'DEP_LEMBRAR_RELATORIO') AND NOT EXISTS (SELECT 1 FROM dbo.Notificacoes n WHERE n.RegraChave = g.Chave);
COMMIT TRANSACTION;
VOLTA-222 */
-- ============================================================

IF OBJECT_ID(N'dbo.DepComprovantes', N'U') IS NULL
    CREATE TABLE dbo.DepComprovantes (
        ComprovanteId            INT IDENTITY PRIMARY KEY,
        RelatorioDepartamentalId INT NOT NULL REFERENCES dbo.RelatoriosDepartamentais(RelatorioDepartamentalId),
        Destino                  NVARCHAR(10) NOT NULL CONSTRAINT CK_DepComprovantes_Destino CHECK (Destino IN ('GERAL', 'LOCAL')),
        Situacao                 NVARCHAR(12) NOT NULL CONSTRAINT DF_DepComprovantes_Situacao DEFAULT 'PENDENTE',
        Valor                    DECIMAL(14,2) NULL,         -- vazio: cobre o que falta da conta
        ValorVisto               DECIMAL(14,2) NULL,         -- o que a Tesouraria Geral viu na foto que não bate
        Motivo                   NVARCHAR(300) NULL,
        ArquivoNome              NVARCHAR(60) NOT NULL,      -- no container privado dos documentos, "ccm-..."
        ArquivoTipo              NVARCHAR(40) NOT NULL,
        Arquivo                  NVARCHAR(120) NOT NULL,
        MovimentoId              INT NULL REFERENCES dbo.FinMovimentosCentro(MovimentoId),
        EnviadoPor               INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        EnviadoEm                DATETIME2 NOT NULL CONSTRAINT DF_DepComprovantes_EnviadoEm DEFAULT SYSUTCDATETIME(),
        ConferidoPor             INT NULL REFERENCES dbo.MembroReferencia(MembroId),
        ConferidoEm              DATETIME2 NULL,
        CONSTRAINT CK_DepComprovantes_Valor CHECK ((Valor IS NULL OR Valor > 0) AND (ValorVisto IS NULL OR ValorVisto >= 0)),
        CONSTRAINT CK_DepComprovantes_Arquivo CHECK (ArquivoNome LIKE N'ccm-%' AND LEN(Arquivo) > 0 AND ArquivoTipo IN (N'image/jpeg', N'image/png', N'image/webp', N'application/pdf')),
        -- SUBSTITUIDO: o local mandou outra foto no lugar (fica só no histórico)
        CONSTRAINT CK_DepComprovantes_Situacao CHECK (
            (Situacao = 'PENDENTE' AND MovimentoId IS NULL)
            OR (Situacao = 'CONFERIDO' AND MovimentoId IS NOT NULL AND Valor IS NOT NULL AND ConferidoPor IS NOT NULL AND ConferidoEm IS NOT NULL)
            OR (Situacao = 'NAO_BATE' AND MovimentoId IS NULL AND ValorVisto IS NOT NULL AND Motivo IS NOT NULL AND ConferidoPor IS NOT NULL AND ConferidoEm IS NOT NULL)
            OR (Situacao = 'SUBSTITUIDO' AND MovimentoId IS NULL))
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DepComprovantes_Relatorio' AND object_id = OBJECT_ID(N'dbo.DepComprovantes'))
    CREATE INDEX IX_DepComprovantes_Relatorio ON dbo.DepComprovantes (RelatorioDepartamentalId, Destino) INCLUDE (Situacao, Valor, ValorVisto);
GO
-- um só "cobre o que falta" esperando, em cada parte
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_DepComprovantes_Aberto' AND object_id = OBJECT_ID(N'dbo.DepComprovantes'))
    CREATE UNIQUE INDEX UX_DepComprovantes_Aberto ON dbo.DepComprovantes (RelatorioDepartamentalId, Destino) WHERE Situacao = 'PENDENTE' AND Valor IS NULL;
GO
-- a fila da Tesouraria Geral
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DepComprovantes_Fila' AND object_id = OBJECT_ID(N'dbo.DepComprovantes'))
    CREATE INDEX IX_DepComprovantes_Fila ON dbo.DepComprovantes (Situacao, ComprovanteId) INCLUDE (RelatorioDepartamentalId, Destino);
GO
-- um lançamento é de um comprovante só
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_DepComprovantes_Movimento' AND object_id = OBJECT_ID(N'dbo.DepComprovantes'))
    CREATE UNIQUE INDEX UX_DepComprovantes_Movimento ON dbo.DepComprovantes (MovimentoId) WHERE MovimentoId IS NOT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinCentrosCusto_DepartamentoLocal' AND object_id = OBJECT_ID(N'dbo.FinCentrosCusto'))
    CREATE UNIQUE INDEX UX_FinCentrosCusto_DepartamentoLocal ON dbo.FinCentrosCusto (DepartamentoId, CongregacaoId) WHERE DepartamentoId IS NOT NULL AND CongregacaoId IS NOT NULL;
GO

-- o aviso do comprovante que não bate (P7), pelo sino que já existe (079). Só no sistema, sem e-mail
IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'DEP_COMPROVANTE_NAO_BATE')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, Obrigatoria)
    VALUES (N'DEP_COMPROVANTE_NAO_BATE', N'O comprovante do departamento não bate com a conta', N'FINANCEIRO', N'relatorios_departamentais', NULL, 0, 1);
GO
-- o "Lembrar" do painel do mês (r39-painel): vai ao líder local que ainda não enviou
IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'DEP_LEMBRAR_RELATORIO')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, Obrigatoria)
    VALUES (N'DEP_LEMBRAR_RELATORIO', N'O relatório do departamento ainda não foi enviado', N'SECRETARIA', N'relatorios_departamentais', NULL, 0, 1);
GO
