-- ============================================================
-- Migração 225 — a Estrutura: o PEDIDO DE MUDANÇA DO ENDEREÇO da congregação (#222, decisão do responsável de 22/12/2026).
--
-- O endereço, o bairro, o CEP e o telefone da congregação vão ao site: só a Secretaria Geral muda. A congregação e a área mandam o pedido com o porquê, e
-- nada muda até a Geral aceitar (api/EstruturaAgenda; shared/estruturaEnderecoPedidosDb.js). O mesmo desenho do pedido dos cultos (a 410): um pedido
-- esperando por congregação, a recusa com o motivo, quem respondeu e quando. A cidade não vai no pedido: o bairro é da lista de Parauapebas.
-- As colunas "Antes" são a ficha na hora do pedido: o pedido vale só para o campo que quem pediu mudou, e a Geral fica sabendo se a ficha mudou depois dele.
-- PedidoPor e RespondidoPor têm chave estrangeira: é por ela que o juntar fichas leva o pedido para a ficha que fica.
-- A regra de aviso é a do "quem pediu fica sabendo": nasce na hora da resposta, sem detector na rodada horária, sem e-mail; obrigatória (é do trabalho).
--
-- Faixa 225 a 229 (a Estrutura). Idempotente: seguro para reexecutar sem apagar dados. Só cria; não mexe em dado que existe.
-- ============================================================

IF OBJECT_ID(N'dbo.EstruturaEnderecoPedidos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EstruturaEnderecoPedidos (
        PedidoId       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EstruturaEnderecoPedidos PRIMARY KEY,
        CongregacaoId  INT NOT NULL CONSTRAINT FK_EstruturaEnderecoPedidos_Congregacao REFERENCES dbo.Congregacoes(CongregacaoId),
        Endereco       NVARCHAR(300) NOT NULL,
        BairroId       INT NOT NULL CONSTRAINT FK_EstruturaEnderecoPedidos_Bairro REFERENCES dbo.Bairros(BairroId),
        Bairro         NVARCHAR(150) NOT NULL,
        Cep            NVARCHAR(10) NULL,
        Telefone       NVARCHAR(30) NULL,
        AntesEndereco  NVARCHAR(300) NULL,
        AntesBairroId  INT NULL,
        AntesBairro    NVARCHAR(150) NULL,
        AntesCep       NVARCHAR(10) NULL,
        AntesTelefone  NVARCHAR(30) NULL,
        Motivo         NVARCHAR(500) NOT NULL,
        Estado         NVARCHAR(10) NOT NULL CONSTRAINT DF_EstruturaEnderecoPedidos_Estado DEFAULT N'PENDENTE'
                           CONSTRAINT CK_EstruturaEnderecoPedidos_Estado CHECK (Estado IN (N'PENDENTE', N'ACEITO', N'RECUSADO')),
        PedidoPor      INT NULL CONSTRAINT FK_EstruturaEnderecoPedidos_PedidoPor REFERENCES dbo.MembroReferencia(MembroId),
        PedidoEm       DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaEnderecoPedidos_PedidoEm DEFAULT SYSUTCDATETIME(),
        RespondidoPor  INT NULL CONSTRAINT FK_EstruturaEnderecoPedidos_RespondidoPor REFERENCES dbo.MembroReferencia(MembroId),
        RespondidoEm   DATETIME2(0) NULL,
        MotivoRecusa   NVARCHAR(500) NULL,
        CONSTRAINT CK_EstruturaEnderecoPedidos_Recusa CHECK (Estado <> N'RECUSADO' OR MotivoRecusa IS NOT NULL),
        CONSTRAINT CK_EstruturaEnderecoPedidos_Resposta CHECK (Estado = N'PENDENTE' OR RespondidoEm IS NOT NULL)
    );
END
GO
-- um pedido esperando por congregação
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaEnderecoPedidos_Aberto' AND object_id = OBJECT_ID(N'dbo.EstruturaEnderecoPedidos'))
    CREATE UNIQUE INDEX UX_EstruturaEnderecoPedidos_Aberto ON dbo.EstruturaEnderecoPedidos (CongregacaoId) WHERE Estado = N'PENDENTE';
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaEnderecoPedidos_Congregacao' AND object_id = OBJECT_ID(N'dbo.EstruturaEnderecoPedidos'))
    CREATE INDEX IX_EstruturaEnderecoPedidos_Congregacao ON dbo.EstruturaEnderecoPedidos (CongregacaoId, PedidoId DESC);
GO
IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'ENDERECO_PEDIDO_RESPONDIDO')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'ENDERECO_PEDIDO_RESPONDIDO', N'A Geral respondeu o pedido do endereço', N'ESTRUTURA', NULL, NULL, 0, 1, 1);
GO
