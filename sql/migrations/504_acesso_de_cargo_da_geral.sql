-- ============================================================
-- Migração 504 — o aviso quando outra pessoa mexe no acesso de um cargo da Geral, e as delegações da Geral de antes (login novo, issue #120, 03/12/2026).
--
-- 1) Decisão do responsável (03/12/2026, na reconferência do login): o e-mail e o celular de quem tem cargo só são trocados pela própria pessoa ou pela
--    secretaria do nível de cima, e juntar a ficha de quem tem cargo segue a mesma régua; na Geral, por OUTRA pessoa da Secretaria Geral, com o aviso no
--    sino (shared/avisoCargoDaGeral.js: ao Presidente; quando o alvo é o Presidente, ou não há Presidente, ao 1º vice-presidente em exercício). A senha
--    provisória continua com a regra da migração 503. Só o sino: sem e-mail e sem celular (o aviso leva nomes e matrículas). Obrigatória.
-- 2) Decisão do responsável (03/12/2026, no portão do login): na Geral não existe delegação. A entrada já ignora as delegações de papel da Geral
--    (shared/delegacoes.js); as que estavam ATIVAS antes dessa decisão passam a CANCELADA, para a tela de quem delegou e os avisos da crise não contarem
--    com elas. As de outros níveis não mudam.
-- Número 504: a faixa do login (500–509). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'ACESSO_DE_CARGO_DA_GERAL')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'ACESSO_DE_CARGO_DA_GERAL', N'Contato ou ficha de um cargo da Geral', N'ADMINISTRACAO', NULL, NULL, 0, 0, 1);
GO

IF OBJECT_ID(N'dbo.DelegacoesAcesso', N'U') IS NOT NULL
    UPDATE d SET Status = N'CANCELADA'
    FROM dbo.DelegacoesAcesso d
    JOIN dbo.Lideranca l ON l.LiderancaId = d.LiderancaId
    JOIN dbo.Papeis p ON p.PapelId = l.PapelId
    WHERE d.Status = N'ATIVA' AND p.Nivel = N'GLOBAL';
GO
