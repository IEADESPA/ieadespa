-- ============================================================
-- Migração 411 — o mapa da Estrutura (FASE 10, módulo 3, F9; desenho aprovado: r32-mapa e r33-mapa, 25/11/2026).
--
-- As regras dele (docs/plano/fase-10-experiencia-design-performance.md, "Módulo 3", e a conferência da rodada 32):
--  - a contagem por bairro usa o bairro da FICHA, escolhido numa lista fixa de Parauapebas que a Geral cuida: a tabela dbo.Bairros da v9.5 (migração
--    170), com o meio de cada bairro (Lat, Lng). Os escritos à mão antes da lista (MembroReferencia.EnderecoBairroTexto) ficam fora da contagem até a
--    Geral passar para a lista;
--  - quando o bairro não está na lista, a congregação pede à Geral (dbo.EstruturaBairroPedidos): um pedido aberto por nome; a Geral põe na lista, diz
--    que é o mesmo de um que já existe ou recusa;
--  - o ponto de cada membro (só a congregação vê) começa no meio do bairro e a secretaria arrasta o alfinete até a casa: o lugar arrastado fica em
--    MembroReferencia (PontoLat, PontoLng) com a casa de quando foi posto (PontoEndereco: a rua e o número): se a casa muda, o ponto deixa de valer e volta ao
--    meio do bairro (shared/estruturaMapa.js). A LGPD apaga o ponto junto com o endereço (shared/territorio.js, LIMPAR_ENDERECO_LINHAS).
--
-- Faixa 410 a 429 (a metade de baixo da Estrutura, ramo v10-estrutura-f8).
-- Idempotente: seguro para reexecutar sem apagar dados. Sem semente.
-- ============================================================

IF COL_LENGTH('dbo.MembroReferencia', 'PontoLat') IS NULL
    ALTER TABLE dbo.MembroReferencia ADD PontoLat DECIMAL(9,6) NULL;
GO
IF COL_LENGTH('dbo.MembroReferencia', 'PontoLng') IS NULL
    ALTER TABLE dbo.MembroReferencia ADD PontoLng DECIMAL(9,6) NULL;
GO
IF COL_LENGTH('dbo.MembroReferencia', 'PontoEndereco') IS NULL
    ALTER TABLE dbo.MembroReferencia ADD PontoEndereco NVARCHAR(300) NULL;
GO
IF COL_LENGTH('dbo.MembroReferencia', 'PontoEm') IS NULL
    ALTER TABLE dbo.MembroReferencia ADD PontoEm DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.MembroReferencia', 'PontoPor') IS NULL
    ALTER TABLE dbo.MembroReferencia ADD PontoPor INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_MembroReferencia_Ponto' AND parent_object_id = OBJECT_ID(N'dbo.MembroReferencia'))
    ALTER TABLE dbo.MembroReferencia ADD CONSTRAINT CK_MembroReferencia_Ponto CHECK ((PontoLat IS NULL AND PontoLng IS NULL)
        OR (PontoLat IS NOT NULL AND PontoLng IS NOT NULL AND PontoLat BETWEEN -90 AND 90 AND PontoLng BETWEEN -180 AND 180));
GO

-- a lista é de "bairros e vilas" (r33): a vila da zona rural leva a marca, que a ficha do membro mostra ao escolher ("Vila Sansão · zona rural")
IF COL_LENGTH('dbo.Bairros', 'Rural') IS NULL
    ALTER TABLE dbo.Bairros ADD Rural BIT NOT NULL CONSTRAINT DF_Bairros_Rural DEFAULT 0;
GO

IF OBJECT_ID(N'dbo.EstruturaBairroPedidos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EstruturaBairroPedidos (
        PedidoId       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EstruturaBairroPedidos PRIMARY KEY,
        -- comparado sem maiúscula e sem acento, como dbo.Bairros: "Jardim dos Ipês" e "jardim dos ipes" são o mesmo pedido
        Nome           NVARCHAR(150) COLLATE Latin1_General_CI_AI NOT NULL,
        CongregacaoId  INT NOT NULL CONSTRAINT FK_EstruturaBairroPedidos_Congregacao REFERENCES dbo.Congregacoes(CongregacaoId),
        Estado         NVARCHAR(10) NOT NULL CONSTRAINT DF_EstruturaBairroPedidos_Estado DEFAULT N'PENDENTE'
                       CONSTRAINT CK_EstruturaBairroPedidos_Estado CHECK (Estado IN (N'PENDENTE', N'POSTO', N'MESMO', N'RECUSADO')),
        BairroId       INT NULL CONSTRAINT FK_EstruturaBairroPedidos_Bairro REFERENCES dbo.Bairros(BairroId),
        PedidoPor      INT NULL,
        PedidoEm       DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaBairroPedidos_PedidoEm DEFAULT SYSUTCDATETIME(),
        RespondidoPor  INT NULL,
        RespondidoEm   DATETIME2(0) NULL,
        CONSTRAINT CK_EstruturaBairroPedidos_Nome CHECK (LEN(Nome) >= 2 AND Nome = LTRIM(RTRIM(Nome))),
        CONSTRAINT CK_EstruturaBairroPedidos_Resposta CHECK ((Estado = N'PENDENTE' AND RespondidoEm IS NULL)
            OR (Estado = N'RECUSADO' AND RespondidoEm IS NOT NULL)
            OR (Estado IN (N'POSTO', N'MESMO') AND RespondidoEm IS NOT NULL AND BairroId IS NOT NULL))
    );
END
GO
-- um pedido aberto por nome (duas congregações pedindo o mesmo bairro: o segundo pedido soma ao primeiro, não abre outro)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaBairroPedidos_Aberto' AND object_id = OBJECT_ID(N'dbo.EstruturaBairroPedidos'))
    CREATE UNIQUE INDEX UX_EstruturaBairroPedidos_Aberto ON dbo.EstruturaBairroPedidos (Nome) WHERE Estado = N'PENDENTE';
GO
