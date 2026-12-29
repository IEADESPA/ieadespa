-- ============================================================
-- Migração 237 — FASE 10, Financeiro (módulo 2), issue #313: O SALDO DE ABERTURA VALE DIRETO (decisão do responsável, 29/12/2026).
--
-- A Tesouraria Geral lança com o comprovante e o saldo vale na hora, sem o voto do Conselho Fiscal, que continua vendo os saldos e fechando o mês.
-- Como não há mais voto que devolva, o valor errado se corrige com ESTORNO e o motivo, e o centro de custo pode receber o saldo certo.
-- 1. FinSaldosAbertura ganha a situação ESTORNADO (EstornadoEm, EstornadoPor e o Motivo). A linha fica, com o movimento ABERTURA dela; o estorno é o
--    movimento contrário no livro do centro (o zero não tem movimento). O índice "um saldo por centro" passa a não contar o estornado, como já não
--    contava o devolvido.
-- 2. Os saldos que esperavam o Conselho Fiscal passam a valer: nasce o movimento ABERTURA de cada um (o zero não tem), em 01/01/2027, em nome de quem
--    lançou. Os votos já dados ficam guardados em FinSaldosAberturaVotos. Os devolvidos não mudam.
-- 3. O nome da funcionalidade "conselho_fiscal" deixa de dizer que ela confirma os saldos.
--
-- Idempotente: a coluna, as travas e o índice só mudam uma vez; a parte 2 só acha quem ainda está em CONSELHO, e quem passou a valer sai dessa conta.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla na main por pull request. A 237 fica no banco. O código de antes lê os que valem como sempre leu; os
--     lançamentos voltam a esperar o Conselho Fiscal. O centro com o saldo ESTORNADO não aceita outro nesse código: lance antes de voltar.
--  B. O banco também: só pela cópia tirada antes do deploy. Os saldos que passaram a valer não voltam a esperar o voto.
-- ============================================================

IF COL_LENGTH(N'dbo.FinSaldosAbertura', N'EstornadoEm') IS NULL
    ALTER TABLE dbo.FinSaldosAbertura ADD EstornadoEm DATETIME2 NULL, EstornadoPor INT NULL REFERENCES dbo.MembroReferencia(MembroId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinSaldosAbertura_Situacao' AND parent_object_id = OBJECT_ID(N'dbo.FinSaldosAbertura')
               AND definition LIKE N'%ESTORNADO%')
BEGIN
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    ALTER TABLE dbo.FinSaldosAbertura DROP CONSTRAINT CK_FinSaldosAbertura_Situacao, CK_FinSaldosAbertura_Vale, CK_FinSaldosAbertura_Devolvido;
    ALTER TABLE dbo.FinSaldosAbertura WITH CHECK ADD
        CONSTRAINT CK_FinSaldosAbertura_Situacao CHECK (Situacao IN (N'CONSELHO', N'VALE', N'DEVOLVIDO', N'ESTORNADO')),
        -- o que vale, ou valeu e foi estornado, tem a data e (se não é zero) o movimento no livro do centro
        CONSTRAINT CK_FinSaldosAbertura_Vale CHECK ((Situacao IN (N'VALE', N'ESTORNADO') AND ValeEm IS NOT NULL AND (Valor = 0 OR MovimentoId IS NOT NULL))
            OR (Situacao IN (N'CONSELHO', N'DEVOLVIDO') AND ValeEm IS NULL AND MovimentoId IS NULL)),
        -- o devolvido e o estornado têm a data e o motivo; o estornado, também quem estornou
        CONSTRAINT CK_FinSaldosAbertura_Devolvido CHECK (
            (Situacao = N'DEVOLVIDO' AND DevolvidoEm IS NOT NULL AND EstornadoEm IS NULL AND EstornadoPor IS NULL AND Motivo IS NOT NULL AND LEN(Motivo) > 0)
            OR (Situacao = N'ESTORNADO' AND EstornadoEm IS NOT NULL AND EstornadoPor IS NOT NULL AND DevolvidoEm IS NULL AND Motivo IS NOT NULL AND LEN(Motivo) > 0)
            OR (Situacao IN (N'CONSELHO', N'VALE') AND DevolvidoEm IS NULL AND EstornadoEm IS NULL AND EstornadoPor IS NULL AND Motivo IS NULL));
    COMMIT TRANSACTION;
END
GO
-- um saldo por centro de custo: os devolvidos e os estornados ficam guardados e não contam
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinSaldosAbertura_Centro' AND object_id = OBJECT_ID(N'dbo.FinSaldosAbertura')
               AND filter_definition LIKE N'%ESTORNADO%')
    CREATE UNIQUE INDEX UX_FinSaldosAbertura_Centro ON dbo.FinSaldosAbertura (CentroCustoId)
        WHERE Situacao <> N'DEVOLVIDO' AND Situacao <> N'ESTORNADO' WITH (DROP_EXISTING = ON);
GO

-- os que esperavam o Conselho Fiscal passam a valer (um por centro: o índice acima garante)
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DECLARE @nasceu TABLE (CentroCustoId INT PRIMARY KEY, MovimentoId INT NOT NULL);
DECLARE @espera TABLE (SaldoAberturaId INT PRIMARY KEY, CentroCustoId INT NOT NULL, Valor DECIMAL(14,2) NOT NULL, LancadoPor INT NOT NULL);
INSERT INTO @espera SELECT SaldoAberturaId, CentroCustoId, Valor, LancadoPor FROM dbo.FinSaldosAbertura WITH (UPDLOCK, HOLDLOCK) WHERE Situacao = N'CONSELHO';
INSERT INTO dbo.FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor)
    OUTPUT INSERTED.CentroCustoId, INSERTED.MovimentoId INTO @nasceu
    SELECT CentroCustoId, 'ABERTURA', Valor, '2027-01-01', N'Saldo de abertura (31/12/2026)', LancadoPor FROM @espera WHERE Valor <> 0;
UPDATE s SET Situacao = N'VALE', ValeEm = SYSUTCDATETIME(), MovimentoId = n.MovimentoId
    FROM dbo.FinSaldosAbertura s JOIN @espera e ON e.SaldoAberturaId = s.SaldoAberturaId LEFT JOIN @nasceu n ON n.CentroCustoId = s.CentroCustoId;
COMMIT TRANSACTION;
GO

UPDATE dbo.Funcionalidades SET Nome = N'Conselho Fiscal — ver os saldos de abertura, conferir as notas e fechar o mês no Financeiro'
    WHERE Chave = 'conselho_fiscal' AND Nome = N'Conselho Fiscal — conferir e confirmar os saldos de abertura do Financeiro';
GO
