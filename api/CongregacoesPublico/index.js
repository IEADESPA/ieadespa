// CongregacoesPublico (vC.2; F2 da FASE 10, 04/12/2026)
// Fonte única de congregações pro site institucional — substitui a coleção
// "congregacoes" do Directus. Sem login (anonymous): só devolve dado que já
// é público por natureza (endereço, bairro, cidade, mapa, horário, nome do
// dirigente), nunca dado pessoal do dirigente (telefone/e-mail/CPF ficam em
// MembroReferencia, fora daqui). Só lista congregação Ativa = 1.
// Os horários vêm da agenda da Estrutura (a mesma fonte da tela dos cultos);
// sem agenda mandada, o texto antigo da congregação (shared/congregacoesPublicas.js).
// GET /api/congregacoes-publico          -> lista todas as ativas
// GET /api/congregacoes-publico/{slug}   -> uma congregação por slug
const { getPool } = require("../shared/db");
const publicas = require("../shared/congregacoesPublicas");

module.exports = async function (context, req) {
  if (req.method !== "GET") {
    context.res = { status: 405, body: { sucesso: false, mensagem: "Método não suportado." } };
    return;
  }

  const slug = context.bindingData.slug;
  const pool = await getPool();

  if (slug) {
    const item = await publicas.porSlug(pool, slug);
    if (!item) {
      context.res = { status: 404, body: { sucesso: false, mensagem: "Congregação não encontrada." } };
      return;
    }
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: item };
    return;
  }

  const itens = await publicas.listar(pool);
  context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: itens };
};
