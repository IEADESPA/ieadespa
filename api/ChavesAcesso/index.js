// ChavesAcesso (vD.4, 07/10/2026; login novo, issue #120, 03/12/2026) — cadastro e gestão das chaves de acesso (passkeys) e a CONFIRMAÇÃO REFORÇADA.
// Exige sessão de liderança. Decisão do responsável (03/12/2026): na Geral, a confirmação é a chave do aparelho; nos outros cargos, a senha digitada de
// novo (a mesma do login, nas mesmas tentativas); nada de código por e-mail.
//
// GET  /api/chaves-acesso                      -> { chaves:[{chaveId, apelido, dispositivoInfo, criadoEm, ultimoUsoEm}], fator, fatorRecente, confirmarCom }
// POST /api/chaves-acesso/registrar/opcoes     -> { opcoes }                  (desafio de cadastro para ESTE aparelho)
// POST /api/chaves-acesso/registrar            body:{resposta, apelido}       (guarda a chave pública)
// POST /api/chaves-acesso/remover              body:{chaveId}                 (a própria pessoa remove uma chave sua)
// POST /api/chaves-acesso/confirmar/opcoes     -> { opcoes }                  (confirmação reforçada: desafio para a chave)
// POST /api/chaves-acesso/confirmar            body:{resposta}                -> { token } (sessão reassinada com o fator recente)
// POST /api/chaves-acesso/confirmar/senha      body:{senha}                   -> { token } (os cargos que não são da Geral: a senha de novo)
// POST /api/chaves-acesso/confirmar/codigo[/enviar]                           -> 410 (o código por e-mail acabou)
// GET  /api/chaves-acesso/admin                (nível geral) -> { lideres:[{membroId, nome, papel, chaves, ultimoUsoEm, temEmail}] }
// POST /api/chaves-acesso/admin/remover        (nível geral) body:{membroId, motivo} — quem perdeu o aparelho; fica na auditoria
const auth = require("../shared/auth");
const { getPool, sql } = require("../shared/db");
const { registrarAuditoria } = require("../shared/auditoria");
const { criarLimitador, chaveDeOrigem } = require("../shared/limiteTaxa");
const segundoFator = require("../shared/segundoFator");
const senhas = require("../shared/senhaPessoa");
const rotaAposentada = require("../shared/rotaAposentada");

const limitador = criarLimitador({ janelaMs: 60000, maximo: 60 });

module.exports = async function (context, req) {
  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) {
    context.res = { status: 429, headers: { "Retry-After": String(limite.retryAposSegundos) }, body: { sucesso: false, mensagem: "Muitas chamadas seguidas. Aguarde um minuto." } };
    return;
  }
  const usuario = auth.exigirSessaoDeLideranca(req, context);
  if (!usuario) return;
  const acao = String(context.bindingData.acao || "");
  const metodo = String(req.method || "GET").toUpperCase();
  const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const pool = await getPool();
  const dispositivoInfo = (req.headers && (req.headers["user-agent"] || req.headers["User-Agent"])) || null;
  const responder = (status, body) => { context.res = { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body }; };

  if (metodo === "GET" && acao === "") {
    const s = await segundoFator.situacaoDaPessoa(pool, usuario.membroId);
    responder(200, { sucesso: true, chaves: s.chaves.map(segundoFator.semSegredos), fator: usuario.fator || null, fatorRecente: segundoFator.fatorRecente(usuario),
      confirmarCom: auth.confirmarCom(usuario) });
    return;
  }

  if (metodo === "GET" && acao === "admin") {
    if (!auth.exigirNivelGlobal(req, context)) return;
    const r = await pool.request().query(`
      SELECT l.MembroId AS membroId, m.Nome AS nome, p.Nome AS papel,
             (SELECT COUNT(*) FROM dbo.ChavesAcesso c WHERE c.MembroId = l.MembroId AND c.Ativa = 1) AS chaves,
             (SELECT MAX(c.UltimoUsoEm) FROM dbo.ChavesAcesso c WHERE c.MembroId = l.MembroId AND c.Ativa = 1) AS ultimoUsoEm
      FROM Lideranca l JOIN Papeis p ON p.PapelId = l.PapelId JOIN MembroReferencia m ON m.MembroId = l.MembroId
      WHERE p.Nivel = 'GLOBAL' OR EXISTS (SELECT 1 FROM dbo.ChavesAcesso c WHERE c.MembroId = l.MembroId AND c.Ativa = 1)
      GROUP BY l.MembroId, m.Nome, p.Nome
      ORDER BY m.Nome`);
    responder(200, { sucesso: true, lideres: r.recordset });
    return;
  }

  if (metodo !== "POST") { responder(405, { sucesso: false, mensagem: "Método não suportado." }); return; }

  // Cadastrar ou remover uma chave (a própria, ou as de alguém, pela gestão da Geral) pede a confirmação recente: a sessão aberta (o aparelho lembrado, que
  // não pede a digital) não basta para pôr uma chave nova, que depois confirmaria os atos de dinheiro grande. Na Geral, com a chave que já existe; nos
  // outros cargos, com a senha de novo. (A 1ª chave da Geral se cadastra na entrada, com a senha: auth/segundo-fator.)
  if (["registrar/opcoes", "registrar", "remover", "admin/remover"].includes(acao) && !auth.exigirFatorRecente(req, context)) return;

  if (acao === "registrar/opcoes") {
    const o = await segundoFator.opcoesDeCadastro(pool, req, { membroId: usuario.membroId, nome: usuario.nome });
    responder(o.erro ? 400 : 200, o.erro ? { sucesso: false, mensagem: o.erro } : { sucesso: true, opcoes: o.opcoes });
    return;
  }
  if (acao === "registrar") {
    const r = await segundoFator.concluirCadastro(pool, req, { membroId: usuario.membroId, resposta: corpo.resposta, apelido: corpo.apelido, dispositivoInfo });
    if (r.erro) { responder(200, { sucesso: false, mensagem: r.erro }); return; }
    await registrarAuditoria({ tabela: "ChavesAcesso", registroId: usuario.membroId, acao: "CHAVE_ACESSO_CADASTRADA", usuarioId: usuario.membroId, dadosDepois: { apelido: corpo.apelido || null, dispositivoInfo } }).catch(() => {});
    responder(200, { sucesso: true, mensagem: "Chave de acesso cadastrada neste aparelho." });
    return;
  }
  if (acao === "remover") {
    const chaveId = auth.idDeRota(corpo.chaveId);
    if (!chaveId) { responder(400, { sucesso: false, mensagem: "Informe a chave." }); return; }
    const ok = await segundoFator.removerChave(pool, { membroId: usuario.membroId, chaveId, por: usuario.membroId });
    // a chave tirada (o aparelho perdido) leva junto os aparelhos lembrados e as sessões abertas da pessoa; a sessão de agora continua
    const encerradas = ok ? await auth.revogarSessoesDoMembro(pool, sql, usuario.membroId, { exceto: usuario.sid }) : 0;
    if (ok) await registrarAuditoria({ tabela: "ChavesAcesso", registroId: chaveId, acao: "CHAVE_ACESSO_REMOVIDA", usuarioId: usuario.membroId, dadosDepois: { chaveId, sessoesEncerradas: encerradas } }).catch(() => {});
    responder(200, ok ? { sucesso: true, mensagem: "Chave removida. Os outros aparelhos lembrados também foram encerrados." } : { sucesso: false, mensagem: "Chave não encontrada." });
    return;
  }

  // ---- confirmação reforçada (os quatro atos pedem o fator de novo se a última confirmação passou de 10 minutos) ----
  if (acao === "confirmar/opcoes") {
    const o = await segundoFator.opcoesDeUso(pool, req, usuario.membroId, "CONFIRMAR");
    responder(o.erro ? 400 : 200, o.erro ? { sucesso: false, mensagem: o.erro } : { sucesso: true, opcoes: o.opcoes });
    return;
  }
  if (acao === "confirmar/codigo/enviar" || acao === "confirmar/codigo") { rotaAposentada(context); return; }
  // a sessão continua a mesma (mesmo sid, mesma validade): só o carimbo do fator é renovado
  const renovarFator = (via) => responder(200, { sucesso: true, token: auth.reassinarMantendoValidade(auth.extrairToken(req), { fator: { via, em: Date.now() } }) });
  if (acao === "confirmar") {
    const r = await segundoFator.conferirUso(pool, req, usuario.membroId, "CONFIRMAR", corpo.resposta);
    if (r.erro) { responder(200, { sucesso: false, mensagem: r.erro }); return; }
    renovarFator("CHAVE");
    return;
  }
  if (acao === "confirmar/senha") {
    // A Geral confirma com a chave do aparelho (a decisão de 03/12/2026: a digital nos atos de dinheiro grande); a senha não serve de atalho.
    if (auth.confirmarCom(usuario) === "CHAVE") { responder(403, { sucesso: false, mensagem: "Na Geral, a confirmação é a chave do aparelho (a digital ou o rosto)." }); return; }
    if (typeof corpo.senha !== "string" || !corpo.senha || corpo.senha.length > senhas.TAMANHO_MAXIMO) { responder(400, { sucesso: false, mensagem: "Digite a sua senha." }); return; }
    const r = await senhas.conferir(pool, usuario.membroId, corpo.senha);
    if (!r.ok) { responder(403, { sucesso: false, mensagem: "A senha não confere, ou há muitas tentativas seguidas. Aguarde alguns minutos." }); return; }
    renovarFator("SENHA");
    return;
  }

  if (acao === "admin/remover") {
    if (!auth.exigirNivelGlobal(req, context)) return;
    const membroId = auth.idDeRota(corpo.membroId);
    if (!membroId) { responder(400, { sucesso: false, mensagem: "Informe a matrícula." }); return; }
    const n = await segundoFator.removerTodasAsChaves(pool, { membroId, por: usuario.membroId });
    // "quem perdeu o aparelho": as sessões abertas e os aparelhos lembrados da pessoa caem junto (o celular perdido não abre mais nada). Se for a própria
    // pessoa da gestão, a sessão de agora continua.
    const encerradas = await auth.revogarSessoesDoMembro(pool, sql, membroId, { exceto: Number(membroId) === Number(usuario.membroId) ? usuario.sid : null });
    await registrarAuditoria({ tabela: "ChavesAcesso", registroId: membroId, acao: "CHAVES_ACESSO_REMOVIDAS_PELA_GESTAO", usuarioId: usuario.membroId, dadosDepois: { alvoMembroId: membroId, removidas: n, sessoesEncerradas: encerradas, motivo: String(corpo.motivo || "").slice(0, 200) } }).catch(() => {});
    responder(200, { sucesso: true, mensagem: `${n ? `${n} chave(s) removida(s). Na próxima entrada, com a senha, a pessoa cadastra a chave do aparelho de novo.` : "A pessoa não tinha chave ativa."}`
      + (encerradas ? " Os aparelhos lembrados e as sessões abertas dela foram encerrados." : " Ela não tinha aparelhos lembrados nem sessões abertas.")
      // o navegador do aparelho perdido pode ter guardado a matrícula e a senha (o login novo): com elas, quem está com o aparelho cadastraria outra chave
      + " Se o aparelho foi perdido, gere também a senha provisória na ficha da pessoa: o navegador dele pode ter guardado a senha dela." });
    return;
  }

  responder(404, { sucesso: false, mensagem: "Ação inválida." });
};
