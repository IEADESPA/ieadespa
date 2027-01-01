-- ============================================================
-- Migração 519 — o acesso por e-mail (issue #356, 31/12/2026): quem ainda não tem senha recebe no e-mail da ficha a matrícula e um botão, e cria a senha dela.
--
-- AcessosPorEmail: um pedido de envio por linha. É a fila (PENDENTE: o serviço de e-mail tem limite por minuto e por hora) e é o botão (TokenHash).
--   * o número do botão nunca é guardado: só o hash dele (SHA-256), e só depois que chega a vez do envio;
--   * EmailHash: o hash do e-mail da ficha na hora do envio. Se o e-mail da ficha mudar, o botão mandado ao antigo não vale mais;
--   * um pedido na fila por pessoa (o índice único). O botão que a pessoa já tem vale até o novo sair: só aí é cancelado;
--   * IX_AcessosPorEmail_Membro: quem cria a senha chega direto às linhas dele. Sem isso, cada gravação lia a tabela inteira, e duas pessoas criando a senha
--     na mesma hora se travavam uma à outra (a consulta pede este índice pelo nome: api/shared/acessoEmail.js, SO_DA_PESSOA).
-- E a regra do aviso no sino a quem pediu o envio, quando o e-mail não sai depois que a tela fechou (ACESSO_EMAIL_NAO_SAIU; o aviso nasce na rodada da fila).
-- As regras: api/shared/acessoEmail.js e acessoEmailDb.js. Idempotente.
--
-- Plano de volta: a tabela é nova e o código de antes não a conhece (ela pode ficar). Para tirar: DROP TABLE dbo.AcessosPorEmail;
-- (os botões já mandados param de valer; as senhas criadas continuam em SenhasPessoa).
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID(N'dbo.AcessosPorEmail', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AcessosPorEmail (
        AcessoId      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AcessosPorEmail PRIMARY KEY,
        MembroId      INT NOT NULL CONSTRAINT FK_AcessosPorEmail_Membro REFERENCES dbo.MembroReferencia(MembroId),
        EnviadoPor    INT NOT NULL CONSTRAINT FK_AcessosPorEmail_Por REFERENCES dbo.MembroReferencia(MembroId),   -- quem pediu o envio (a secretaria)
        Situacao      NVARCHAR(10) NOT NULL CONSTRAINT DF_AcessosPorEmail_Sit DEFAULT N'PENDENTE',
        TokenHash     CHAR(64) NULL,
        EmailHash     BINARY(32) NULL,
        CriadoEm      DATETIME2 NOT NULL CONSTRAINT DF_AcessosPorEmail_Criado DEFAULT SYSUTCDATETIME(),
        EnviadoEm     DATETIME2 NULL,             -- a hora do envio: é por ela que se conta o limite por minuto e por hora
        ExpiraEm      DATETIME2 NULL,
        UsadoEm       DATETIME2 NULL,
        CONSTRAINT CK_AcessosPorEmail_Situacao CHECK (Situacao IN (N'PENDENTE', N'ENVIANDO', N'ENVIADO', N'FALHOU', N'USADO', N'CANCELADO'))
    );
    PRINT N'Migração 519: tabela AcessosPorEmail criada.';
END
GO

-- o banco que já rodou a primeira versão desta migração (só os de teste) tinha um índice único mais largo
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_AcessosPorEmail_Vivo' AND object_id = OBJECT_ID(N'dbo.AcessosPorEmail'))
    DROP INDEX UX_AcessosPorEmail_Vivo ON dbo.AcessosPorEmail;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_AcessosPorEmail_NaFila' AND object_id = OBJECT_ID(N'dbo.AcessosPorEmail'))
    CREATE UNIQUE INDEX UX_AcessosPorEmail_NaFila ON dbo.AcessosPorEmail (MembroId) WHERE Situacao IN (N'PENDENTE', N'ENVIANDO');
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AcessosPorEmail_Membro' AND object_id = OBJECT_ID(N'dbo.AcessosPorEmail'))
    CREATE INDEX IX_AcessosPorEmail_Membro ON dbo.AcessosPorEmail (MembroId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_AcessosPorEmail_Token' AND object_id = OBJECT_ID(N'dbo.AcessosPorEmail'))
    CREATE UNIQUE INDEX UX_AcessosPorEmail_Token ON dbo.AcessosPorEmail (TokenHash) WHERE TokenHash IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AcessosPorEmail_Envio' AND object_id = OBJECT_ID(N'dbo.AcessosPorEmail'))
    CREATE INDEX IX_AcessosPorEmail_Envio ON dbo.AcessosPorEmail (EnviadoEm) INCLUDE (Situacao);
GO
IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'ACESSO_EMAIL_NAO_SAIU')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'ACESSO_EMAIL_NAO_SAIU', N'O e-mail do acesso não saiu', N'ADMINISTRACAO', NULL, NULL, 0, 0, 1);
GO
