-- ============================================================
-- Migração 514 — excluir a ficha que não devia ter entrado (issue #341, 30/12/2026).
--
-- Pedido do responsável (30/12/2026): na planilha vem gente que já tinha saído do ministério. Até 31/01/2027 a Geral exclui essas fichas, e a matrícula fica
-- vaga para outra pessoa. Quem sai do rol (carta, abandono, falecimento) não passa por aqui: continua no registro.
--   FichasExcluidas: o número, quem excluiu, quando e o motivo. Nenhum nome. O número não tem chave estrangeira: a ficha deixou de existir e ele pode ser de
--   outra pessoa. É por esta data que a ficha nova não mostra a trilha da anterior (shared/edicaoFichaDb.js).
--   SessoesRevogadas: as sessões que estavam abertas na ficha excluída. A linha de SessoesAtivas sai com a ficha, e a sessão precisa continuar recusada até
--   vencer (12 horas); a linha daqui se apaga depois de um dia.
-- As regras: api/shared/excluirFicha.js e excluirFichaDb.js. Idempotente: seguro para reexecutar sem apagar dados.
--
-- Plano de volta: o código de antes funciona com a 514 aplicada (ninguém mais lê as duas tabelas). A ficha excluída não volta: quem foi excluído por engano se
-- cadastra de novo. Para tirar também as tabelas, um dia depois da última exclusão e com o código já de volta:
/* VOLTA-514
DROP TABLE dbo.SessoesRevogadas;
DROP TABLE dbo.FichasExcluidas;
VOLTA-514 */
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID(N'dbo.FichasExcluidas', N'U') IS NULL
    CREATE TABLE dbo.FichasExcluidas (
        ExclusaoId   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_FichasExcluidas PRIMARY KEY,
        MembroId     INT NOT NULL,
        Motivo       NVARCHAR(20) NOT NULL,
        ExcluidaEm   DATETIME2 NOT NULL CONSTRAINT DF_FichasExcluidas_Em DEFAULT SYSUTCDATETIME(),
        ExcluidaPor  INT NOT NULL CONSTRAINT FK_FichasExcluidas_Por REFERENCES dbo.MembroReferencia(MembroId),
        CONSTRAINT CK_FichasExcluidas_Motivo CHECK (Motivo IN (N'SAIU_ANTES', N'FALECEU_ANTES', N'NAO_E_MEMBRO'))
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FichasExcluidas_Membro' AND object_id = OBJECT_ID(N'dbo.FichasExcluidas'))
    CREATE INDEX IX_FichasExcluidas_Membro ON dbo.FichasExcluidas (MembroId, ExcluidaEm);
GO

IF OBJECT_ID(N'dbo.SessoesRevogadas', N'U') IS NULL
    CREATE TABLE dbo.SessoesRevogadas (
        SessaoId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_SessoesRevogadas PRIMARY KEY,
        EncerradaEm  DATETIME2 NOT NULL CONSTRAINT DF_SessoesRevogadas_Em DEFAULT SYSUTCDATETIME()
    );
GO
