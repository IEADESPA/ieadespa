-- ============================================================
-- Migração 518 — devolve as permissões que venceram só pelo relógio na revisão periódica de acessos (issue #352, 31/12/2026).
--
-- O que houve: a revisão periódica (vB.9) dá 3 meses para outra pessoa confirmar cada permissão. Em 30/12/2026, ao abrir Conformidade & Auditoria, as que
-- passaram do prazo viraram EXPIRADA, e a entrada seguinte tirou os módulos da liderança, inclusive de quem administra o sistema.
-- O que faz: abre uma revisão nova (PENDENTE, com o prazo da periodicidade configurada) para cada permissão cuja revisão MAIS RECENTE venceu pelo relógio.
-- É o mesmo que a tela já faz sozinha quando é aberta de novo (compliance.gerarRecertificacoesTodasPermissoes); a linha vencida fica como histórico.
-- O que NÃO faz: a que uma pessoa marcou como expirada (RecertificadoPor preenchido) continua expirada. Não dá permissão nova: a entrada segue lendo o cargo.
-- Idempotente e de uma vez só: as migrações rodam a cada deploy, e o corte pelo Prazo (antes de 01/01/2027) impede que os vencimentos futuros voltem por aqui.
--
-- Plano de volta: o código de antes funciona com a 518 aplicada. Para desfazer, apagar as linhas PENDENTE criadas por ela (CriadoEm do dia do deploy).
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

DECLARE @hoje DATE = CAST(DATEADD(HOUR, -3, SYSUTCDATETIME()) AS DATE);
DECLARE @meses INT = ISNULL((SELECT PeriodicidadeRecertificacaoMeses FROM dbo.ParametrosCompliance WHERE ParametroId = 1), 3);

INSERT INTO dbo.RecertificacoesAcesso (MembroId, PapelId, Permissao, Prazo)
SELECT r.MembroId, r.PapelId, r.Permissao, DATEADD(DAY, 30 * @meses, @hoje)
FROM dbo.RecertificacoesAcesso r
WHERE r.Status = N'EXPIRADA' AND r.RecertificadoPor IS NULL AND r.Prazo < '20270101'
  AND r.RecertificacaoId = (SELECT MAX(r2.RecertificacaoId) FROM dbo.RecertificacoesAcesso r2 WHERE r2.MembroId = r.MembroId AND r2.Permissao = r.Permissao);

PRINT CONCAT('Migração 518: ', @@ROWCOUNT, ' permissão(ões) vencida(s) pelo relógio com revisão nova.');
GO
