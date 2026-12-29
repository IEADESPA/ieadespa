-- ============================================================
-- Migração 192 — o aviso no sino da Secretaria Geral quando uma junção de fichas feita fora da Geral leva um registro que só a Geral vê (#141).
--
-- Decisão do responsável (17/12/2026, a opção A): fora da Secretaria Geral, a dupla de fichas repetidas se junta como qualquer outra, e a resposta é a mesma
-- com e sem esse registro; ele vai junto para a ficha que fica, sem a secretaria ver. A Secretaria Geral recebe um aviso no sino para conferir a junção e,
-- se for o caso, desfazer em até 30 dias (shared/juntarFichasDb.js). Quem recebe: quem tem "pessoas" no nível Geral (como as outras regras da Geral). Só o
-- sino: sem e-mail e sem celular (o aviso leva nomes e matrículas). Obrigatória. Sem detector: quem cria o aviso é a própria junção.
--
-- VOLTA-192 (rodar uma vez, DEPOIS da volta do código; o código de antes não usa a regra, então ela pode também simplesmente ficar):
--   DELETE FROM dbo.Notificacoes WHERE RegraChave = N'JUNCAO_PARA_CONFERIR';
--   DELETE FROM dbo.NotificacaoRegras WHERE Chave = N'JUNCAO_PARA_CONFERIR';
--
-- Número 192: a faixa do Membros (a 191 é a última da main). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'JUNCAO_PARA_CONFERIR')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'JUNCAO_PARA_CONFERIR', N'Junção de fichas para a Secretaria Geral conferir', N'ADMINISTRACAO', N'pessoas', N'GLOBAL', 0, 0, 1);
GO
