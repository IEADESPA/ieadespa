-- ============================================================
-- Migração 208 — FASE 10, Financeiro (módulo 2), parte 6: O CAIXA ÚNICO (tela aprovada r21 "r21-caixa", opção 1, versão única, só da Tesouraria
-- Geral, em 4 passos).
--
-- Os passos 1 e 2 (a congregação traz o repasse; o caixa anota a espécie e o Pix e dá o recibo) são o "Receber o repasse" do r27 (migração 207): o
-- repasse aceito (FinRepasses, Situacao = 'ACEITO') já é a linha do livro do caixa, com a espécie entregue e o Pix. Esta migração guarda o passo 3:
--
-- 1. FinCaixaViradas: cada vez que a espécie do caixa virou Pix. A Tesouraria levou a espécie ao banco (BANCO) ou fez um Pix com ela à conta geral
--    (PIX: alguém faz o Pix e leva a espécie, o caso que ele contou na aprovação). O valor é toda a espécie do caixa naquela hora (o sistema confere),
--    com a foto do comprovante (obrigatória: o nome do arquivo no container privado dos documentos, começando por "cxa-"), quem e quando.
--    A espécie no caixa = a espécie entregue nos repasses aceitos − a que virou Pix. Ela nunca fica negativa: a trava de aplicação "fin-caixa" faz
--    uma virada por vez, e cada uma é exatamente a espécie do caixa naquela hora (shared/finCaixaDb.js). Nada se apaga nem se desfaz.
--
-- Idempotente: a tabela e o índice só são criados se ainda não existirem.
-- ============================================================

IF OBJECT_ID(N'dbo.FinCaixaViradas', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinCaixaViradas (
        ViradaId          INT IDENTITY PRIMARY KEY,
        Valor             DECIMAL(14,2) NOT NULL,
        Como              NVARCHAR(5) NOT NULL,
        ComprovanteNome   NVARCHAR(60) NOT NULL,
        ComprovanteTipo   NVARCHAR(40) NOT NULL,
        AnotadoPor        INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        AnotadoEm         DATETIME2 NOT NULL CONSTRAINT DF_FinCaixaViradas_AnotadoEm DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_FinCaixaViradas_Valor CHECK (Valor > 0),
        CONSTRAINT CK_FinCaixaViradas_Como CHECK (Como IN (N'BANCO', N'PIX')),
        CONSTRAINT CK_FinCaixaViradas_Comprovante CHECK (ComprovanteNome LIKE N'cxa-%'
            AND ComprovanteTipo IN (N'image/jpeg', N'image/png', N'image/webp', N'application/pdf'))
    );
END
GO
-- o livro do dia lê pela hora
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinCaixaViradas_AnotadoEm' AND object_id = OBJECT_ID(N'dbo.FinCaixaViradas'))
    CREATE INDEX IX_FinCaixaViradas_AnotadoEm ON dbo.FinCaixaViradas (AnotadoEm) INCLUDE (Valor, Como);
GO
-- o livro do dia também lê os repasses aceitos pela hora
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinRepasses_AceitoEm' AND object_id = OBJECT_ID(N'dbo.FinRepasses'))
    CREATE INDEX IX_FinRepasses_AceitoEm ON dbo.FinRepasses (AceitoEm) INCLUDE (CongregacaoId, Entregue, Pix, Especie, MandadoPor, ReciboAno, ReciboNumero)
        WHERE Situacao = N'ACEITO';
GO
