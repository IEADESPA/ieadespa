-- ============================================================
-- Migração 216 — FASE 10, Financeiro (módulo 2), parte 13 (issue #129): PARA O CONTADOR (tela aprovada r21 "r21-contador", versão única: o ano
-- numa linha e, ao mandar, o resumo; com as respostas dele de 08/12/2026 em docs/gestao/MUDANCAS.md).
--
-- O contador é anual. A Tesouraria Geral baixa a planilha do pacote (o regime de caixa, sem nome de membro: o livro diário, o razão por centro
-- de custo, um balancete por mês fechado pelo Conselho Fiscal e o resultado do período) e manda ela mesma ao escritório; o sistema só ANOTA
-- "mandado em dd/mm por fulano". Sem e-mail. A ECD e a ECF o contador entrega à Receita: a Geral anota o dia em que ele avisou.
--
-- 1. FinContadorEscritorio: o escritório de contabilidade (e o contador, se quiser), que a Tesouraria Geral cadastra. Cada troca é uma linha nova
--    (a de agora é a mais nova): a trilha fica.
-- 2. FinContadorEntregas: o que foi entregue de cada ano: o PACOTE mandado ao contador (com até que mês ele ia), e a ECD, a ECF e as
--    DEMONSTRACOES (aprovadas na assembleia), anotadas pela Geral. Nada se apaga: anotar de novo é outra linha (vale a mais nova).
--
-- Idempotente: as tabelas e os índices só nascem se ainda não existirem.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla na main por pull request. A 216 fica no banco (ela só acrescenta; o código de antes não a vê).
--  B. O banco (só se a própria 216 der defeito): primeiro a volta A; depois o bloco abaixo, uma vez, num lote só. Ele para sem mexer em nada se
--     já houver escritório cadastrado ou entrega anotada (aí a escolha é ficar com a 216 ou restaurar a cópia do banco).
/* VOLTA-216
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.FinContadorEscritorio) OR EXISTS (SELECT 1 FROM dbo.FinContadorEntregas)
    THROW 50216, N'A volta da 216 parou sem mexer em nada: já há escritório ou entrega anotada. Fique com a 216 (a volta A) ou restaure a cópia do banco.', 1;
DROP TABLE dbo.FinContadorEntregas;
DROP TABLE dbo.FinContadorEscritorio;
COMMIT TRANSACTION;
VOLTA-216 */
-- ============================================================

-- ---- 1. o escritório de contabilidade ----
IF OBJECT_ID(N'dbo.FinContadorEscritorio', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinContadorEscritorio (
        EscritorioId      INT IDENTITY PRIMARY KEY,
        Escritorio        NVARCHAR(120) NOT NULL,
        Contador          NVARCHAR(120) NULL,
        RegistradoPor     INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        RegistradoEm      DATETIME2 NOT NULL CONSTRAINT DF_FinContadorEscritorio_RegistradoEm DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_FinContadorEscritorio_Nome CHECK (LEN(LTRIM(RTRIM(Escritorio))) >= 2 AND (Contador IS NULL OR LEN(LTRIM(RTRIM(Contador))) >= 2))
    );
END
GO

-- ---- 2. as entregas de cada ano ----
IF OBJECT_ID(N'dbo.FinContadorEntregas', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinContadorEntregas (
        EntregaId         INT IDENTITY PRIMARY KEY,
        Ano               SMALLINT NOT NULL,
        Item              NVARCHAR(14) NOT NULL,
        Dia               DATE NOT NULL,
        -- o pacote: até que mês ele ia (os meses fechados pelo Conselho Fiscal naquele dia); as outras entregas não têm
        AteMes            TINYINT NULL,
        RegistradoPor     INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        RegistradoEm      DATETIME2 NOT NULL CONSTRAINT DF_FinContadorEntregas_RegistradoEm DEFAULT SYSUTCDATETIME(),
        -- o ano de 2026 entra para a Geral anotar o que o contador entregou do último ano antes do sistema
        CONSTRAINT CK_FinContadorEntregas_Ano CHECK (Ano BETWEEN 2026 AND 2100),
        CONSTRAINT CK_FinContadorEntregas_Item CHECK (Item IN (N'PACOTE', N'ECD', N'ECF', N'DEMONSTRACOES')),
        CONSTRAINT CK_FinContadorEntregas_AteMes CHECK ((Item = N'PACOTE' AND AteMes BETWEEN 1 AND 12) OR (Item <> N'PACOTE' AND AteMes IS NULL)),
        -- no máximo 2 anos depois do ano a que se refere (o pacote pode ir durante o próprio ano; a regra conferida no código é a do dia anotado)
        CONSTRAINT CK_FinContadorEntregas_Dia CHECK (YEAR(Dia) <= Ano + 2)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinContadorEntregas_Ano' AND object_id = OBJECT_ID(N'dbo.FinContadorEntregas'))
    CREATE INDEX IX_FinContadorEntregas_Ano ON dbo.FinContadorEntregas (Ano, Item, EntregaId);
GO
