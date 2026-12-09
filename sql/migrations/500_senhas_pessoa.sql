-- ============================================================
-- Migração 500 — a SENHA PRÓPRIA da pessoa (login novo, issue #120, 03/12/2026).
--
-- Decisão do responsável (03/12/2026): o membro e a liderança entram com a matrícula e uma senha própria, que o navegador guarda; nada de código por
-- e-mail para entrar nem para assinar. Uma senha por pessoa (não por cargo): api/shared/senhaPessoa.js é a única conferência dela.
-- Guarda só o hash (scrypt com sal, preso à matrícula e ao segredo do sistema). A provisória (a secretaria gera para quem não tem e-mail) só serve para
-- criar a própria e vence em 7 dias.
--
-- Nada é apagado: MembroPins (o PIN) e Lideranca.SenhaHash (a senha velha do cargo) ficam para a passagem, que acontece na hora da entrada, pessoa por
-- pessoa (a senha velha boa vira a senha própria; o PIN só abre a tela de criar a senha). Limpar o que sobrar é outra issue, depois.
-- Número 500: a faixa do login (500–509), acima das faixas em construção (Financeiro 200–299, Membros 300, Estrutura 400–499).
-- Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

IF OBJECT_ID(N'dbo.SenhasPessoa', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SenhasPessoa (
        MembroId             INT NOT NULL CONSTRAINT PK_SenhasPessoa PRIMARY KEY REFERENCES dbo.MembroReferencia(MembroId),
        SenhaHash            NVARCHAR(200) NOT NULL,
        Provisoria           BIT NOT NULL CONSTRAINT DF_SenhasPessoa_Prov DEFAULT 0,      -- gerada pela secretaria: a pessoa cria a própria ao entrar
        ProvisoriaExpiraEm   DATETIME2 NULL,                                             -- a provisória vale 7 dias
        DefinidaPorMembroId  INT NULL REFERENCES dbo.MembroReferencia(MembroId),          -- quem gerou a provisória; nulo = a própria pessoa
        CriadaEm             DATETIME2 NOT NULL CONSTRAINT DF_SenhasPessoa_Criada DEFAULT SYSUTCDATETIME(),
        AtualizadaEm         DATETIME2 NOT NULL CONSTRAINT DF_SenhasPessoa_Atual DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_SenhasPessoa_Provisoria CHECK ((Provisoria = 0 AND ProvisoriaExpiraEm IS NULL AND DefinidaPorMembroId IS NULL)
                                                  OR (Provisoria = 1 AND ProvisoriaExpiraEm IS NOT NULL AND DefinidaPorMembroId IS NOT NULL))
    );
END
GO
