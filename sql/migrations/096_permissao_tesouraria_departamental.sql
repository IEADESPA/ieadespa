-- ============================================================
-- Migração 096 — Concede a permissão `tesouraria_departamental` (v5.4,
-- migração 095) aos papéis de nível GLOBAL (Presidente e Secretário Geral).
--
-- Mesmo achado da migração 093 (v5.2), verificado ao vivo de novo:
-- permissão nova nunca é concedida automaticamente a papel nenhum. Concessão
-- aditiva na string CSV de `Papeis.Permissoes`, idempotente.
--
-- Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

-- #142 (09/12/2026): só até a migração 303. Depois dela o Secretário Geral só VÊ o Financeiro ("financeiro_ver") e esta concessão, que roda a cada
-- deploy, devolveria a ele a "tesouraria_departamental" (lançar e pagar as Saídas dos departamentos). O Presidente já a tem e fica com ela. A funcionalidade "financeiro_ver" é a
-- marca de que a 303 rodou.
IF NOT EXISTS (SELECT 1 FROM dbo.Funcionalidades WHERE Chave = N'financeiro_ver')
    UPDATE dbo.Papeis
    SET Permissoes = Permissoes + ',tesouraria_departamental'
    WHERE Nome IN ('Presidente', 'Secretário Geral')
      AND (',' + ISNULL(Permissoes, '') + ',') NOT LIKE '%,tesouraria_departamental,%';
GO
