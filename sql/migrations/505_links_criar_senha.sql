-- ============================================================
-- Migração 505 — o LINK de criar a senha quando a pessoa RECEBE um cargo (login novo, issue #120; decisão do Presidente de 04/12/2026).
--
-- Quando a pessoa recebe um cargo (o 1º cargo pela tela de Permissões, o cargo que sobe de nível, o cargo que chega pela junção de fichas), a senha, a
-- provisória, o PIN e os aparelhos lembrados de antes deixam de valer e as sessões caem; em seguida vai um link para o e-mail da ficha, onde ela cria a
-- senha que quiser (api/shared/linkCriarSenha.js e api/shared/cargoRecebido.js). Sem e-mail na ficha, nada de link: a senha provisória da secretaria do
-- nível de cima (a regra de 03/12/2026).
--
-- O link: uso único (UsadoEm, gravado na mesma transação que cria a senha), 24 horas (ExpiraEm), cai quando sai outro link para a mesma pessoa ou quando o
-- cargo sai (CanceladoEm). O segredo do link nunca é guardado: só o SHA-256 dele (64 letras hexadecimais), procurado pelo índice único.
-- Número 505: a faixa do login (500–509). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID(N'dbo.LinksCriarSenha', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.LinksCriarSenha (
        LinkId          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_LinksCriarSenha PRIMARY KEY,
        MembroId        INT NOT NULL CONSTRAINT FK_LinksCriarSenha_Membro REFERENCES dbo.MembroReferencia(MembroId),
        SegredoHash     CHAR(64) NOT NULL,                                                -- SHA-256 do segredo do link, em hexadecimal; o segredo não fica
        Motivo          NVARCHAR(30) NOT NULL,                                            -- PRIMEIRO_CARGO | CARGO_SUBIU | JUNCAO
        CriadoPor       INT NULL,                                                         -- quem deu o cargo ou juntou as fichas (sem chave estrangeira: a trilha)
        CriadoEm        DATETIME2 NOT NULL CONSTRAINT DF_LinksCriarSenha_Criado DEFAULT SYSUTCDATETIME(),
        ExpiraEm        DATETIME2 NOT NULL,
        UsadoEm         DATETIME2 NULL,
        CanceladoEm     DATETIME2 NULL,
        CONSTRAINT CK_LinksCriarSenha_Prazo CHECK (ExpiraEm > CriadoEm),
        CONSTRAINT CK_LinksCriarSenha_Hash CHECK (SegredoHash NOT LIKE '%[^0-9a-f]%')
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_LinksCriarSenha_Hash' AND object_id = OBJECT_ID(N'dbo.LinksCriarSenha'))
    CREATE UNIQUE INDEX UX_LinksCriarSenha_Hash ON dbo.LinksCriarSenha (SegredoHash);
GO

-- os links pendentes da pessoa (cancelar ao sair outro, ao sair o cargo, ao criar a senha) e a chave estrangeira (a junção de fichas e a exclusão)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LinksCriarSenha_Membro' AND object_id = OBJECT_ID(N'dbo.LinksCriarSenha'))
    CREATE INDEX IX_LinksCriarSenha_Membro ON dbo.LinksCriarSenha (MembroId) INCLUDE (UsadoEm, CanceladoEm, ExpiraEm);
GO
