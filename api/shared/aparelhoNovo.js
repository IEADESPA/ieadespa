// shared/aparelhoNovo.js (issue #320, 29/12/2026) — o aviso no sino da pessoa quando a conta dela entra, com a senha, num aparelho em que ainda não tinha
// entrado. É o que compensa a senha bastar para todo cargo: quem descobrir a senha de alguém não entra calado.
//
// Como: cada navegador guarda um número sorteado só dele (localStorage, app/script.js `idDoAparelho`) e o manda na entrada; a sessão o guarda
// (SessoesAtivas.AparelhoId, migração 509). Se nenhuma OUTRA sessão da pessoa tem esse número, o aparelho é novo. Sem número (a tela antiga, um pedido montado
// à mão) ou com um que não tem a forma certa, também avisa: na dúvida, a pessoa fica sabendo. O número não dá acesso a nada: só decide se o aviso sai.
//
// Nunca impede nem segura a entrada: a falha vai para o log, e a entrada espera no máximo TETO_MS (o aviso segue por conta própria).
//
// No sino (api/Notificacoes): o aviso é da pessoa, não do aparelho que entrou. Quem o tira de vez é um aparelho que ela já usava antes dele; em qualquer
// outro, "lido" e "arquivado" valem só ali (SessoesAtivas.AvisosVistos, por exemplo ",L12,A12"), e o aviso continua nos demais.
const { sql } = require("./db");
const auth = require("./auth");
const { aparelhoDe } = require("./estruturaTermo");
const { criarNotificacao } = require("./notificacoes");
const { agora } = require("./avisoCargoDaGeral");

const REGRA = "APARELHO_NOVO";
const TETO_MS = 1500;
const FOLGA_MS = 60000;   // o aviso nasce logo depois da sessão que o causou: "já usava antes" é um minuto antes do aviso, no mínimo
const FORMA_GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idDoPedido = (req) => { const v = req && req.body && req.body.aparelho; return typeof v === "string" && FORMA_GUID.test(v) ? v : null; };

async function semSegurar(nome, tarefa) {
  let relogio;
  const teto = new Promise((r) => { relogio = setTimeout(r, TETO_MS); });
  const feita = tarefa().catch((e) => console.error(`[APARELHO NOVO] ${nome}:`, e && e.message));
  await Promise.race([feita, teto]);
  clearTimeout(relogio);
}

// Guarda o número do aparelho na sessão e diz se a pessoa já tinha entrado nele ANTES: só conta a sessão mais antiga que esta (duas entradas juntas no mesmo
// aparelho novo: a primeira delas sempre avisa).
async function guardar(pool, sid, membroId, aparelhoId) {
  const r = await pool.request().input("sid", sql.UniqueIdentifier, sid).input("m", sql.Int, membroId).input("a", sql.UniqueIdentifier, aparelhoId).query(`
    UPDATE SessoesAtivas SET AparelhoId = @a WHERE SessaoId = @sid AND (AparelhoId IS NULL OR AparelhoId <> @a);
    SELECT TOP 1 1 AS conhecido FROM SessoesAtivas eu
    JOIN SessoesAtivas s ON s.MembroId = eu.MembroId AND s.AparelhoId = @a AND (s.CriadoEm < eu.CriadoEm OR (s.CriadoEm = eu.CriadoEm AND s.SessaoId < eu.SessaoId))
    WHERE eu.SessaoId = @sid AND eu.MembroId = @m`);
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
    await criarNotificacao(pool, { regraChave: REGRA, destinatarioMembroId: membroId, categoria: "ADMINISTRACAO", titulo: "A sua conta entrou num aparelho novo",
      mensagem: `Em ${agora()}, com a sua matrícula e a sua senha. Aparelho: ${aparelhoDe(ua)}. Se foi você, não precisa fazer nada. `
        + "Se não foi, troque a sua senha agora, em Meu Perfil: os outros aparelhos saem na hora.",
      referenciaTabela: "SessoesAtivas", referenciaId: Date.now() % 2147483647 });   // a sessão é um GUID e a coluna é INT: o instante da entrada (o sino não repete a mesma referência)
  });
}

// O aparelho desta sessão (ela e as outras da pessoa com o mesmo número): desde quando a pessoa o usa e o que já viu nele. Sem a sessão ou sem a coluna (o
// servidor na frente do banco), nada foi visto e nada se tira de vez.
async function doAparelho(pool, { membroId, sid }) {
  let sessoes = [];
  try {
    sessoes = (await pool.request().input("membroId", sql.Int, membroId).input("sid", sql.UniqueIdentifier, sid || null).query(`
      SELECT s.CriadoEm, s.AvisosVistos FROM SessoesAtivas s
      WHERE s.MembroId = @membroId AND (s.SessaoId = @sid OR s.AparelhoId = (SELECT eu.AparelhoId FROM SessoesAtivas eu WHERE eu.SessaoId = @sid AND eu.MembroId = @membroId))`)).recordset || [];
  } catch (e) { console.error("[APARELHO NOVO] não li o que este aparelho já viu:", e && e.message); }
  const desde = Math.min(...sessoes.map((s) => new Date(s.CriadoEm).getTime()));   // sem sessão: Infinity
  const marcas = new Set(sessoes.flatMap((s) => String(s.AvisosVistos || "").split(",")).filter(Boolean));
  const vistos = [...new Set([...marcas].map((m) => Number(m.slice(1))))];
  return { marcas, vistos, tiraDeVez: (aviso) => new Date(aviso.CriadaEm).getTime() > desde + FOLGA_MS };
}

// "Lido" (L) ou "arquivado" (A) só neste aparelho.
async function verSoAqui(pool, { membroId, sid }, aparelho, letra, ids) {
  const novas = ids.map((id) => letra + id).filter((m) => !aparelho.marcas.has(m));
  if (!novas.length) return;
  try {
    await pool.request().input("membroId", sql.Int, membroId).input("sid", sql.UniqueIdentifier, sid || null).input("marcas", sql.NVarChar(sql.MAX), "," + novas.join(","))
      .query("UPDATE SessoesAtivas SET AvisosVistos = CONCAT(AvisosVistos, @marcas) WHERE SessaoId = @sid AND MembroId = @membroId");
  } catch (e) { console.error("[APARELHO NOVO] não guardei o que este aparelho viu:", e && e.message); }   // sem guardar, o aviso só continua no sino
}

module.exports = { avisarSeNovo, marcarAparelho, doAparelho, verSoAqui, REGRA, TETO_MS };
