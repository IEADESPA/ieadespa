const { conferirHash } = require("../src/lib/telefone");
const { permitir, contarErros, chaveDoAlvo, ipDoPedido, PESSOAS_POR_CONEXAO } = require("../src/lib/rateLimit");
const fetchComPrazo = require("../src/lib/fetchComPrazo");
const { chamarDaEspera } = require("../src/lib/vagasEvento");

const DIRECTUS_URL = process.env.DIRECTUS_URL;
const DIRECTUS_ADMIN_TOKEN = process.env.DIRECTUS_ADMIN_TOKEN;

const norm = (v) => String(v || "").trim().toLowerCase();

/*
 * Fase 21 (eventos customizáveis): dos gaps reais confirmados contra
 * Sympla/Even3/Eventbrite, este é o que o usuário escolheu construir agora —
 * cancelamento pela própria pessoa (sem depender da equipe), com promoção
 * automática de quem está na lista de espera. Mesma verificação de
 * identidade já usada em certificado/qrcode/crachá (código + telefone
 * conferido por hash, nunca texto puro — ver `VerificarInscricao`), e a
 * mesma ordem de exclusão já usada em `painel-eventos/evento/inscritos.astro`
 * (respostas do formulário antes da inscrição em si).
 */
module.exports = async function (context, req) {
  if (!permitir(`cancelar:${ipDoPedido(req)}`, PESSOAS_POR_CONEXAO)) {
    context.res = { status: 429, body: { erro: "Muitas tentativas. Aguarde alguns minutos." } };
    return;
  }

  if (!DIRECTUS_URL || !DIRECTUS_ADMIN_TOKEN) {
    context.log.error("DIRECTUS_URL/DIRECTUS_ADMIN_TOKEN não configurados nas Application Settings.");
    context.res = { status: 500, body: { erro: "Configuração ausente." } };
    return;
  }

  const body = req.body || {};
  const { evento, codigo, telefone } = body;
  if (!evento || !codigo || !telefone) {
    context.res = { status: 400, body: { erro: "Parâmetros ausentes." } };
    return;
  }

  // a mesma conta de erros de `VerificarInscricao` e `InformarPagamento`
  await contarErros(context, chaveDoAlvo("inscricao", norm(codigo)), () => cancelar(context, body), (res) => res.body.cancelado === false);
};

async function cancelar(context, { evento, codigo, telefone }) {
  const headers = { Authorization: `Bearer ${DIRECTUS_ADMIN_TOKEN}` };
  const andarFila = () => chamarDaEspera({
    directus: (caminho, init = {}) => fetchComPrazo(`${DIRECTUS_URL}${caminho}`, { ...init, headers: { ...headers, "Content-Type": "application/json" } }),
    eventoId: Number(evento), log: (m) => context.log.error(m),
  });

  const rosterRes = await fetchComPrazo(
    `${DIRECTUS_URL}/items/inscricoes_eventos?filter[evento][_eq]=${encodeURIComponent(evento)}&fields=id,codigo,telefone,aguardando_vaga&limit=-1`,
    { headers },
  );
  if (!rosterRes.ok) {
    context.log.error("Falha ao buscar roster no Directus:", rosterRes.status);
    context.res = { status: 502, body: { erro: "Falha ao consultar inscrições." } };
    return;
  }
  const roster = (await rosterRes.json()).data || [];

  const registro = roster.find((r) => norm(r.codigo) === norm(codigo));
  if (!registro || !conferirHash(telefone, registro.telefone)) {
    // Um cancelamento que terminou depois do prazo cai aqui na tentativa seguinte: é a hora de a lista andar.
    if (roster.some((r) => r.aguardando_vaga)) await andarFila();
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { cancelado: false } };
    return;
  }

  const respostasRes = await fetchComPrazo(
    `${DIRECTUS_URL}/items/respostas_inscricao?filter[inscricao][_eq]=${registro.id}&fields=id`,
    { headers },
  );
  const respostas = respostasRes.ok ? (await respostasRes.json()).data || [] : [];
  if (respostas.length) {
    await fetchComPrazo(`${DIRECTUS_URL}/items/respostas_inscricao`, {
      method: "DELETE",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(respostas.map((r) => r.id)),
    });
  }

  const inscricao = `${DIRECTUS_URL}/items/inscricoes_eventos`;
  const delRes = await fetchComPrazo(`${inscricao}/${registro.id}`, { method: "DELETE", headers }).catch((erro) => ({ ok: false, status: erro?.name }));
  if (!delRes.ok) {
    // Sem a confirmação, o que vale é se a inscrição ainda está lá: outro pedido pode ter cancelado, ou só a resposta se perdeu.
    const aindaRes = await fetchComPrazo(`${inscricao}?filter[id][_eq]=${registro.id}&fields=id`, { headers });
    if (!aindaRes.ok || (await aindaRes.json()).data.length) {
      context.log.error("Falha ao excluir inscrição:", delRes.status);
      context.res = { status: 502, body: { erro: "Não foi possível cancelar agora. Tente de novo em instantes." } };
      return;
    }
  }

  const promovido = await andarFila();
  context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { cancelado: true, promovido } };
}
