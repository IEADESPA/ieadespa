-- ============================================================
-- Migração 209 — FASE 10, Financeiro (módulo 2), parte 7: OS SALDOS DE ABERTURA e o SALDO DE CADA CONGREGAÇÃO NA GERAL (telas aprovadas
-- r27 "r27-saldos-abertura", opção 1, e r26 "r26-saldo-congregacoes", opção 1, as duas em versão única).
--
-- O ano de 2026 não vem para o sistema: entra só o que cada centro de custo tinha em 31/12/2026 (positivo: tinha; negativo: devia). A Tesouraria
-- Geral lança, com o comprovante anexado, e manda ao Conselho Fiscal; o saldo só vale quando a maioria dos 3 titulares confirma (2 de 3). Uma
-- devolução (com o motivo) basta para voltar à Geral, que lança de novo. Quem lançou não confere o próprio lançamento.
--
-- 1. FinSaldosAbertura: um lançamento do saldo de abertura de um centro de custo (FinCentrosCusto, migração 200). O valor tem sinal (zero vale:
--    o centro não tinha nada). A situação: CONSELHO (esperando os votos), VALE (a maioria confirmou: nasce o movimento ABERTURA no livro do centro,
--    FinMovimentosCentro, no 1º dia de 2027; o zero não tem movimento) ou DEVOLVIDO (com o motivo; fica guardado e não conta). Um só saldo por
--    centro que não foi devolvido (o índice único filtrado). O comprovante fica no container privado dos documentos, com o nome começando por "abr-"
--    (o banco só aceita esses nomes), e o nome do arquivo de quem mandou (para a lista e o Conselho Fiscal acharem o papel).
-- 2. FinSaldosAberturaVotos: o voto de cada conselheiro (CONFIRMA ou DEVOLVE com o motivo), um por pessoa em cada lançamento.
-- 3. A funcionalidade "conselho_fiscal": o acesso do Conselho Fiscal ao Financeiro (dado em Permissões, como as outras). Quem vota são os titulares
--    com assento ativo no órgão Conselho Fiscal (a Estrutura); a permissão só abre a tela.
-- 4. O índice do extrato de cada congregação: o Pix lançado, somado por dia.
--
-- Nada se apaga nem se desfaz: depois de valer, um erro só se corrige com estorno (FinMovimentosCentro, ESTORNO, com o motivo).
-- Idempotente: as tabelas, os índices e a funcionalidade só são criados se ainda não existirem.
-- ============================================================

IF OBJECT_ID(N'dbo.FinSaldosAbertura', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinSaldosAbertura (
        SaldoAberturaId   INT IDENTITY PRIMARY KEY,
        CentroCustoId     INT NOT NULL REFERENCES dbo.FinCentrosCusto(CentroCustoId),
        Valor             DECIMAL(14,2) NOT NULL,
        Situacao          NVARCHAR(9) NOT NULL CONSTRAINT DF_FinSaldosAbertura_Situacao DEFAULT N'CONSELHO',
        ComprovanteNome   NVARCHAR(60) NOT NULL,
        ComprovanteTipo   NVARCHAR(40) NOT NULL,
        ComprovanteArquivo NVARCHAR(120) NOT NULL,
        LancadoPor        INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        LancadoEm         DATETIME2 NOT NULL CONSTRAINT DF_FinSaldosAbertura_LancadoEm DEFAULT SYSUTCDATETIME(),
        ValeEm            DATETIME2 NULL,
        MovimentoId       INT NULL REFERENCES dbo.FinMovimentosCentro(MovimentoId),
        DevolvidoEm       DATETIME2 NULL,
        Motivo            NVARCHAR(300) NULL,
        CONSTRAINT CK_FinSaldosAbertura_Situacao CHECK (Situacao IN (N'CONSELHO', N'VALE', N'DEVOLVIDO')),
        CONSTRAINT CK_FinSaldosAbertura_Comprovante CHECK (ComprovanteNome LIKE N'abr-%'
            AND ComprovanteTipo IN (N'image/jpeg', N'image/png', N'image/webp', N'application/pdf') AND LEN(ComprovanteArquivo) > 0),
        -- o que vale tem a data e (se não é zero) o movimento no livro do centro; o devolvido tem a data e o motivo; o que espera não tem nenhum
        CONSTRAINT CK_FinSaldosAbertura_Vale CHECK ((Situacao = N'VALE' AND ValeEm IS NOT NULL AND (Valor = 0 OR MovimentoId IS NOT NULL))
            OR (Situacao <> N'VALE' AND ValeEm IS NULL AND MovimentoId IS NULL)),
        CONSTRAINT CK_FinSaldosAbertura_Devolvido CHECK ((Situacao = N'DEVOLVIDO' AND DevolvidoEm IS NOT NULL AND Motivo IS NOT NULL AND LEN(Motivo) > 0)
            OR (Situacao <> N'DEVOLVIDO' AND DevolvidoEm IS NULL AND Motivo IS NULL))
    );
END
GO
-- um saldo por centro de custo (o que espera o Conselho Fiscal ou o que já vale); os devolvidos ficam guardados
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinSaldosAbertura_Centro' AND object_id = OBJECT_ID(N'dbo.FinSaldosAbertura'))
    CREATE UNIQUE INDEX UX_FinSaldosAbertura_Centro ON dbo.FinSaldosAbertura (CentroCustoId) WHERE Situacao <> N'DEVOLVIDO';
GO
-- a lista de cada centro lê também os devolvidos (o índice acima não os tem)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinSaldosAbertura_CentroTodos' AND object_id = OBJECT_ID(N'dbo.FinSaldosAbertura'))
    CREATE INDEX IX_FinSaldosAbertura_CentroTodos ON dbo.FinSaldosAbertura (CentroCustoId) INCLUDE (Situacao);
GO
-- um movimento ABERTURA para um saldo só
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinSaldosAbertura_Movimento' AND object_id = OBJECT_ID(N'dbo.FinSaldosAbertura'))
    CREATE UNIQUE INDEX UX_FinSaldosAbertura_Movimento ON dbo.FinSaldosAbertura (MovimentoId) WHERE MovimentoId IS NOT NULL;
GO

IF OBJECT_ID(N'dbo.FinSaldosAberturaVotos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinSaldosAberturaVotos (
        VotoId            INT IDENTITY PRIMARY KEY,
        SaldoAberturaId   INT NOT NULL REFERENCES dbo.FinSaldosAbertura(SaldoAberturaId),
        MembroId          INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        Voto              NVARCHAR(8) NOT NULL,
        Motivo            NVARCHAR(300) NULL,
        Em                DATETIME2 NOT NULL CONSTRAINT DF_FinSaldosAberturaVotos_Em DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_FinSaldosAberturaVotos UNIQUE (SaldoAberturaId, MembroId),
        CONSTRAINT CK_FinSaldosAberturaVotos_Voto CHECK ((Voto = N'CONFIRMA' AND Motivo IS NULL) OR (Voto = N'DEVOLVE' AND Motivo IS NOT NULL AND LEN(Motivo) > 0))
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinSaldosAberturaVotos_Membro' AND object_id = OBJECT_ID(N'dbo.FinSaldosAberturaVotos'))
    CREATE INDEX IX_FinSaldosAberturaVotos_Membro ON dbo.FinSaldosAberturaVotos (MembroId);
GO

-- o extrato de cada congregação: o Pix lançado, somado por dia
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinLancamentos_PixDia' AND object_id = OBJECT_ID(N'dbo.FinLancamentos'))
    CREATE INDEX IX_FinLancamentos_PixDia ON dbo.FinLancamentos (CongregacaoId, Dia) INCLUDE (Valor, Voluntaria) WHERE Forma = N'PIX';
GO
-- a espécie entregue e o relatório fechado entram no extrato pelo dia em que a Geral aceitou
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinRepasses_CongregacaoAceito' AND object_id = OBJECT_ID(N'dbo.FinRepasses'))
    CREATE INDEX IX_FinRepasses_CongregacaoAceito ON dbo.FinRepasses (CongregacaoId, AceitoEm)
        INCLUDE (Entregue, ParteGeral, Mes, ReciboAno, ReciboNumero, MandadoPor) WHERE Situacao = N'ACEITO';
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Funcionalidades WHERE Chave = 'conselho_fiscal')
BEGIN
    INSERT INTO dbo.Funcionalidades (Chave, Nome) VALUES ('conselho_fiscal', N'Conselho Fiscal — conferir e confirmar os saldos de abertura do Financeiro');
END
GO
