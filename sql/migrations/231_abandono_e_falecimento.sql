-- ============================================================
-- Migração 231 — a saída do rol sem carta (#78, 23/12/2026): o abandono com a conferência da Geral e a aprovação da Câmara de liderança (telas r29-abandono e
-- r31-abandono) e o falecimento com quem informou (tela r29-falecimento).
--
-- ---- O abandono ----
-- A regra do responsável (24/11/2026): a congregação pede, a pessoa tem 15 dias para se manifestar, a Geral confere e o caso só vale depois de aprovado na
-- reunião da Câmara de liderança. No sistema entra só o registro: a data da reunião e o número da ata. Até lá a pessoa continua no rol.
--
-- dbo.ProcedimentosAbandono já existe (019, 020 e 134). Os estados (Status), com os dois do meio e os dois fins novos:
--   NOTIFICADO (os 15 dias) -> CONFERIDO (aguardando a Câmara) -> HOMOLOGADO (aprovado; DataHomologacao = o dia da reunião)
--   e, sem perda: DEVOLVIDO (a Geral devolveu, com o motivo) · NAO_APROVADO (a Câmara não aprovou) · ARQUIVADO (voltou, pediu a carta ou outro motivo).
-- Colunas novas, todas anuláveis: os procedimentos de antes ficam como estão.
--   ConferidoPor, ConferidoEm      quem conferiu na Geral e o dia
--   AtaNumero                      o número da ata da reunião que aprovou ou não aprovou
--   MotivoDevolucao                o que a Geral escreveu ao devolver (a congregação vê)
--   EncerradoEm, EncerradoPor      o dia e quem encerrou sem perda (vazio em EncerradoPor: a própria pessoa, ao responder ou ao pedir a carta)
--   MotivoEncerramento             VOLTOU, CARTA, FALECEU ou vazio (arquivado à mão)
--   PedidoOnde                     de onde se pediu ("secretaria de Vila Nova"); vazio nos abertos pela tela antiga
--   RespostaMembro, RespondidoEm   o que a pessoa respondeu ao aviso: VOLTAR ou PASTOR
--   CargosNaSaida                  os cargos que ficaram vagos na aprovação (lista de nomes em JSON), lidos antes da vacância
--
-- EncerradoEm no NAO_APROVADO é o dia da reunião, e EncerradoPor, quem a registrou.
--
-- E as três regras de aviso: o aviso à pessoa (obrigatório: abre o prazo dela), "quero voltar" (a quem pediu) e o recado ao pastor. Nascem na hora do ato, sem
-- detector na rodada horária (shared/notificacaoMotor.js deixa a regra inerte, como na 503).
--
-- ---- O falecimento ----
-- dbo.Falecimentos: o que a ficha não guarda — quem informou, quem registrou e os cargos que ficaram vagos (lista de nomes em JSON, lida antes da vacância). A
-- data continua na ficha (DataSaida, com Status FALECIDO), onde sempre esteve; os falecidos de antes não têm linha aqui. A certidão, quando a família entrega,
-- é um anexo (AnexosGenericos, Tabela = N'Falecimentos'). Sem unicidade por pessoa: o registro desfeito e refeito deixa as duas linhas, e vale a última.
--
-- ---- A volta e o apagamento ----
-- O apagamento de quem saiu (30 dias e 1 ano, decidido em 02/12/2026) já tem as colunas em SaidasDoRol (189). A saída por abandono não tem carta nem linha lá:
-- as mesmas quatro colunas entram em ProcedimentosAbandono, e mais uma, de onde a conta começa:
--   CienciaEm                             o dia em que a aprovação foi registrada no sistema e a pessoa, avisada (Estatuto, art. 11, § 3º, IV: o recurso conta da
--                                         ciência da decisão). Vazia nos homologados de antes: esses nunca entram no apagamento. Com recurso à espera, não começa.
--   EtapaApagamento, Etapa1Em, Etapa2Em   0 = nada apagado; 1 = a primeira leva (30 dias); 2 = o resto (1 ano)
--   VoltouEm                              o dia em que a pessoa voltou ao rol (nada mais se apaga)
--
-- O apagamento nasce DESLIGADO: a linha de dbo.PoliticasRetencao "Ficha de quem saiu do rol (apagamento automático)" entra com Ativo = 0, e a rotina diária só conta
-- quem entraria (shared/apagamentoSaida.js). Liga-se em Proteção de Dados > Políticas de retenção, por decisão do responsável. As outras três linhas são o registro
-- do que fica guardado e por quê.
-- E mais duas regras de aviso: a aprovação à pessoa, com o prazo do recurso, e à Geral, a ficha que o apagamento não conseguiu apagar.
--
-- O código de antes funciona com as colunas e a tabela criadas: não as lê, e grava os estados que já gravava.
-- VOLTA-231 (rodar uma vez, DEPOIS da volta do código; as colunas podem também simplesmente ficar): UPDATE dbo.ProcedimentosAbandono SET Status =
--   N'NOTIFICADO' WHERE Status = N'CONFERIDO'; e SET Status = N'ARQUIVADO' WHERE Status IN (N'DEVOLVIDO', N'NAO_APROVADO').
-- Número 231: a faixa reservada ao Membros para este lote (230 a 234). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

IF COL_LENGTH(N'dbo.ProcedimentosAbandono', N'ConferidoPor') IS NULL
    ALTER TABLE dbo.ProcedimentosAbandono ADD
        ConferidoPor       INT NULL CONSTRAINT FK_ProcedimentosAbandono_ConferidoPor REFERENCES dbo.MembroReferencia(MembroId),
        ConferidoEm        DATE NULL,
        AtaNumero          NVARCHAR(20) NULL,
        MotivoDevolucao    NVARCHAR(500) NULL,
        EncerradoEm        DATE NULL,
        EncerradoPor       INT NULL CONSTRAINT FK_ProcedimentosAbandono_EncerradoPor REFERENCES dbo.MembroReferencia(MembroId),
        PedidoOnde         NVARCHAR(200) NULL,
        MotivoEncerramento NVARCHAR(10) NULL CONSTRAINT CK_ProcedimentosAbandono_MotivoEncerramento CHECK (MotivoEncerramento IN (N'VOLTOU', N'CARTA', N'FALECEU')),
        RespostaMembro     NVARCHAR(10) NULL CONSTRAINT CK_ProcedimentosAbandono_RespostaMembro CHECK (RespostaMembro IN (N'VOLTAR', N'PASTOR')),
        RespondidoEm       DATE NULL,
        CargosNaSaida      NVARCHAR(MAX) NULL;
GO
IF COL_LENGTH(N'dbo.ProcedimentosAbandono', N'EtapaApagamento') IS NULL
    ALTER TABLE dbo.ProcedimentosAbandono ADD
        EtapaApagamento    TINYINT NOT NULL CONSTRAINT DF_ProcedimentosAbandono_Etapa DEFAULT 0,
        Etapa1Em           DATETIME2(0) NULL,
        Etapa2Em           DATETIME2(0) NULL,
        VoltouEm           DATE NULL,
        CONSTRAINT CK_ProcedimentosAbandono_Etapa CHECK (EtapaApagamento IN (0, 1, 2) AND (EtapaApagamento = 0 OR Etapa1Em IS NOT NULL)
                                                    AND (EtapaApagamento < 2 OR Etapa2Em IS NOT NULL));
GO

IF COL_LENGTH(N'dbo.ProcedimentosAbandono', N'CienciaEm') IS NULL
    ALTER TABLE dbo.ProcedimentosAbandono ADD CienciaEm DATE NULL;
GO

IF OBJECT_ID(N'dbo.Falecimentos', N'U') IS NULL
    CREATE TABLE dbo.Falecimentos (
        FalecimentoId    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Falecimentos PRIMARY KEY,
        MembroId         INT NOT NULL CONSTRAINT FK_Falecimentos_Membro REFERENCES dbo.MembroReferencia(MembroId),
        DataFalecimento  DATE NOT NULL,
        InformadoPor     NVARCHAR(120) NOT NULL,
        RegistradoPor    INT NOT NULL CONSTRAINT FK_Falecimentos_RegistradoPor REFERENCES dbo.MembroReferencia(MembroId),
        RegistradoEm     DATETIME2 NOT NULL CONSTRAINT DF_Falecimentos_RegistradoEm DEFAULT SYSUTCDATETIME(),
        CargosNaSaida    NVARCHAR(MAX) NULL
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Falecimentos_Membro' AND object_id = OBJECT_ID(N'dbo.Falecimentos'))
    CREATE INDEX IX_Falecimentos_Membro ON dbo.Falecimentos (MembroId);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Falecimentos_RegistradoPor' AND object_id = OBJECT_ID(N'dbo.Falecimentos'))
    CREATE INDEX IX_Falecimentos_RegistradoPor ON dbo.Falecimentos (RegistradoPor);
GO

IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'ABANDONO_AVISO')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'ABANDONO_AVISO', N'O aviso à pessoa: 15 dias para se manifestar', N'MEMBROS', NULL, NULL, 1, 0, 1);
IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'ABANDONO_VOLTAR')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'ABANDONO_VOLTAR', N'Quem recebeu o aviso quer voltar a frequentar', N'MEMBROS', NULL, NULL, 0, 0, 1);
IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'ABANDONO_PASTOR')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'ABANDONO_PASTOR', N'Quem recebeu o aviso quer conversar com o pastor', N'MEMBROS', NULL, NULL, 0, 0, 1);
IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'ABANDONO_APROVADO')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'ABANDONO_APROVADO', N'A aprovação à pessoa: 30 dias para recorrer à Assembleia', N'MEMBROS', NULL, NULL, 1, 0, 1);
IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'SAIDA_NAO_APAGADA')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'SAIDA_NAO_APAGADA', N'A ficha de quem saiu do rol não foi apagada por inteiro', N'MEMBROS', NULL, NULL, 0, 0, 1);
GO

INSERT INTO dbo.PoliticasRetencao (Categoria, BaseLegal, DiasRetencao, Ativo)
SELECT v.Categoria, v.BaseLegal, v.DiasRetencao, v.Ativo FROM (VALUES
    (N'Ficha de quem saiu do rol (apagamento automático)',
     N'Regimento, art. 132, §§ 2º e 3º; LGPD, arts. 15 e 16. Carta e abandono: contatos, escalas, consagração e família em 30 dias; o resto em 1 ano. Os prazos são fixos no sistema: esta linha só liga ou desliga o apagamento.', 30, 0),
    (N'Quem saiu do rol: o registro que fica',
     N'Regimento, art. 132, § 2º, II; LGPD, art. 16, I. Matrícula, nome, nascimento, admissão, data e motivo da saída, os livros de batismo e casamento (a certidão é do próprio titular) e os cargos que ocupou. Sem prazo.', NULL, 1),
    (N'Abandono: o procedimento e a ata',
     N'Estatuto, art. 11; Regimento, art. 132, § 3º; LGPD, art. 16, I. O pedido, o aviso, a conferência, a reunião, a ata e o recurso. As tentativas de contato saem com o resto da ficha, em 1 ano.', NULL, 1),
    (N'Falecimento: o registro e a certidão',
     N'LGPD, art. 16, I (o registro da saída do rol). A data, quem informou e a certidão de óbito, quando a família entrega. A ficha de quem faleceu fica guardada inteira.', NULL, 1)
) AS v(Categoria, BaseLegal, DiasRetencao, Ativo)
WHERE NOT EXISTS (SELECT 1 FROM dbo.PoliticasRetencao p WHERE p.Categoria = v.Categoria);
GO
