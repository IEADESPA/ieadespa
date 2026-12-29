// shared/aparelhoNovo.js (issue #320, 29/12/2026) — o aviso no sino da pessoa quando a conta dela entra, com a senha, num aparelho em que ainda não tinha
// entrado. É o que compensa a senha bastar para todo cargo: quem descobrir a senha de alguém não entra calado.
//
// Como: cada navegador guarda um número sorteado só dele (localStorage, app/script.js `idDoAparelho`) e o manda na entrada; a sessão o guarda
// (SessoesAtivas.AparelhoId, migração 509). Se nenhuma OUTRA sessão da pessoa tem esse número, o aparelho é novo. Sem número (a tela antiga, um pedido montado
// à mão) ou com um que não tem a forma certa, também avisa: na dúvida, a pessoa fica sabendo. O número não dá acesso a nada: só decide se o aviso sai.
//
// Nunca impede nem segura a entrada: a falha vai para o log, e a entrada espera no máximo TETO_MS (o aviso segue por conta própria).
const { sql } = require("./db");
const auth = require("./auth");
const { aparelhoDe } = require("./estruturaTermo");
const { criarNotificacao } = require("./notificacoes");
const { agora } = require("./avisoCargoDaGeral");

const TETO_MS = 1500;
const FORMA_GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idDoPedido = (req) => { const v = req && req.body && req.body.aparelho; return typeof v === "string" && FORMA_GUID.test(v) ? v : null; };

async function semSegurar(nome, tarefa) {
  let relogio;
  const teto = new Promise((r) => { relogio = setTimeout(r, TETO_MS); });
  const feita = tarefa().catch((e) => console.error(`[APARELHO NOVO] ${nome}:`, e && e.message));
  await Promise.race([feita, teto]);
  clearTimeout(relogio);
}

// Guarda o número do aparelho na sessão e diz se a pessoa já tinha entrado nele.
async function guardar(pool, sid, membroId, aparelhoId) {
  const r = await pool.request().input("sid", sql.UniqueIdentifier, sid).input("m", sql.Int, membroId).input("a", sql.UniqueIdentifier, aparelhoId).query(`
    UPDATE SessoesAtivas SET AparelhoId = @a WHERE SessaoId = @sid AND (AparelhoId IS NULL OR AparelhoId <> @a);
    SELECT TOP 1 1 AS conhecido FROM SessoesAtivas WHERE MembroId = @m AND AparelhoId = @a AND SessaoId <> @sid`);
  return (r.recordset || []).length > 0;
}

// O aparelho lembrado que renovou a entrada (auth/renovar): fica conhecido, sem aviso.
async function marcarAparelho(pool, req, { sid, membroId }) {
  const id = idDoPedido(req);
  if (id) await semSegurar("o aparelho lembrado não ficou marcado", () => guardar(pool, sid, membroId, id));
}

// Depois da senha certa, com a sessão já aberta (o `token` dela).
async function avisarSeNovo(pool, req, token) {
  await semSegurar("o aviso não saiu", async () => {
    const { sid, membroId } = auth.getSessao(token);
    const id = idDoPedido(req);
    if (id && await guardar(pool, sid, membroId, id)) return;
    const ua = req && req.headers && (req.headers["user-agent"] || req.headers["User-Agent"]);
    await criarNotificacao(pool, { regraChave: "APARELHO_NOVO", destinatarioMembroId: membroId, categoria: "ADMINISTRACAO", titulo: "A sua conta entrou num aparelho novo",
      mensagem: `Em ${agora()}, com a sua matrícula e a sua senha. Aparelho: ${aparelhoDe(ua)}. Se foi você, não precisa fazer nada. `
        + "Se não foi, troque a sua senha agora, em Meu Perfil: os outros aparelhos saem na hora.",
      referenciaTabela: "SessoesAtivas", referenciaId: Date.now() % 2147483647 });   // a sessão é um GUID e a coluna é INT: o instante da entrada (o sino não repete a mesma referência)
  });
}

module.exports = { avisarSeNovo, marcarAparelho, TETO_MS };
