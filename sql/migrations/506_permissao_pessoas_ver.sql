-- ============================================================
-- Migração 506 — o "só ver" do cadastro de membros: a funcionalidade "pessoas_ver" (issue #147, decisão do responsável de 10/12/2026).
--
-- Cada papel se personaliza pela tela (Catálogos › Papéis, só a Geral): ver × editar por módulo. O Financeiro já tem o "financeiro_ver" (migração 303);
-- esta é a do Membros. Quem tem "pessoas_ver" VÊ o cadastro do seu lugar (a lista, a ficha com o CPF mascarado, o painel, as transferências) e não
-- cadastra, não muda, não exclui, não vê o CPF inteiro nem emite documento (shared/auth.js: PERMISSAO_DE_VER e visaoParaAgir).
-- Exemplo: o Pastor de Área só vê; se um dia faltar o dirigente, a Geral marca "Pessoas" no papel dele, e ele passa a cadastrar, sem código novo.
--
-- Só a caixinha nova: nenhum papel muda aqui (a Geral escolhe na tela; README 2.4, nenhuma migração regrava o que a tela edita).
-- Número 506: depois da 505 (já usada no ramo da Estrutura). Idempotente: seguro para reexecutar.
-- ============================================================
IF NOT EXISTS (SELECT 1 FROM dbo.Funcionalidades WHERE Chave = N'pessoas_ver')
    INSERT INTO dbo.Funcionalidades (Chave, Nome) VALUES (N'pessoas_ver', N'Membros — só ver o cadastro (sem cadastrar, mudar nem excluir)');
GO
