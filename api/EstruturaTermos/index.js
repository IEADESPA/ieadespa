// EstruturaTermos (FASE 10, módulo 3, F4) — o termo de posse (r34-posse, r35-assinar; a resposta dele de 03/12: só a senha, nada de código por e-mail).
//
// A PESSOA (a sessão dela, também a de PIN; os termos da liderança antigos não bloqueiam: é o dado dela):
//   GET  /api/termos-posse/meus           -> os meus termos (o cartão "Termo de posse para aceitar" de Minha vida)
//   GET  /api/termos-posse/meu/{id}        -> o meu termo, com as três partes (o CPF inteiro, que é dela)
//   POST /api/termos-posse/meu/{id}        -> { frase: true, senha } aceitar as três partes com a minha senha
//   GET  /api/termos-posse/meu-acesso      -> F6d (r36-varios): o meu acesso no sistema — os meus cargos, cada um no nível dele, onde vejo cada módulo e o que
//                                            não vejo (shared/estruturaVariosCargos.js); sempre o da sessão, nunca o de outra pessoa
// A SECRETARIA (a permissão "estrutura"; o alcance do nível: local, área ou Geral):
//   GET  /api/termos-posse/lista?ano=      -> os termos do alcance (r34-area), os números e o PDF de quem eu pus no cargo
//   GET  /api/termos-posse/guardados?ano=&situacao=&q=&pagina=&congregacaoId= -> os termos guardados de todos os anos (F10c, r35-guardados:
//                                             shared/estruturaTermosGuardadosDb.js)
//   POST /api/termos-posse/balcao/{id}     -> { frase: true, senha } o aceite no balcão: a pessoa digita a senha DELA (r34-balcao)
//   GET  /api/termos-posse/modelos         -> os modelos da parte 1 (só a Geral, r34-modelos)
//   GET  /api/termos-posse/modelos/{chave} -> "Ver como fica no PDF": o termo de EXEMPLO do modelo (marcado, sem pessoa, sem QR)
//   POST /api/termos-posse/modelos/{chave} -> { texto } salvar um modelo (o do dirigente é o Art. 117 e não se muda)
//   POST /api/termos-posse/modelos         -> { nome, cargoIds, texto } "+ Modelo novo" (r37-modelo): para os cargos que hoje usam "Outras funções com
//                                            acesso"; 201; o nome repetido e o cargo que já tem modelo, 409
//   POST /api/termos-posse/modelos/exemplo -> { texto } "Ver como fica no PDF" do modelo novo, antes de salvar (o rascunho não se guarda)
// O PRESIDENTE E O SECRETÁRIO GERAL (o mandato vigente do cargo da Geral):
//   GET  /api/termos-posse/assinar?ano=    -> os termos de todo mundo, com o que está pronto para eu assinar (r34-pres, r34-secg)
//   POST /api/termos-posse/assinar         -> { termoIds: [...], frase: true, senha } assinar os marcados, de uma vez (r35-pres)
// QUALQUER UM DOS QUE PODEM VER O TERMO:
//   GET  /api/termos-posse/termo/{id}      -> o termo aberto (a situação e as assinaturas; o texto, só para quem baixa o PDF)
//   GET  /api/termos-posse/pdf/{id}        -> o PDF de duas folhas com o QR: só a pessoa, quem a pôs no cargo, o Presidente e o Secretário Geral
// O termo que não existe e o que está fora do alcance recebem a MESMA resposta (404). Id malformado ou pedido lixo: 400, sem ir ao banco.
// A senha errada é 422 (a sessão continua); o bloqueio por tentativas é 429 (shared/credencialPessoa.js).
// F5 (04/12/2026): o aceite diz o acesso que o termo liga (`acesso`: já vale, ou a partir de quando) e, quando já vale, devolve a MESMA sessão reassinada com
// o crachá relido do banco (`entrada`, como auth/renovar): o menu já mostra o que é do cargo (r35-assinar: "O seu acesso de 1ª secretária já vale.").
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const regras = require("../shared/estruturaTermo");
const { nivelDaVisao } = require("../shared/estrutura");
const db = require("../shared/estruturaTermoDb");
const { gerarPdfTermo } = require("../shared/pdfTermoPosse");
const entrada = require("../shared/entradaPessoa");
const variosDb = require("../shared/estruturaVariosCargos");
const guardados = require("../shared/estruturaTermosGuardadosDb");
const { validarPedido } = require("../shared/estruturaTermosGuardados");

const SEM_CACHE = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const ROTAS = { GET: ["meus", "meu", "meu-acesso", "lista", "guardados", "modelos", "assinar", "termo", "pdf"], POST: ["meu", "balcao", "modelos", "assinar"] };
const COM_ID = new Set(["meu", "termo", "pdf", "balcao"]);
const CHAVE_MODELO = /^[A-Z_]{3,20}$/;

// A MESMA sessão (o mesmo sid), reassinada com o crachá relido do banco e a senha que a pessoa acabou de digitar como a confirmação recente. Sem sid (a sessão
// sem linha) ou com o cargo suspenso: nada (o acesso vale na próxima entrada).
async function sessaoComOCargo(pool, req, usuario) {
  if (!usuario.sid) return null;
  const { cargo, suspenso } = await entrada.cargoDaPessoa(pool, usuario.membroId);
  if (suspenso) return null;
  // a chave do aparelho nunca se ganha nem se perde aqui: quem entrou com ela fica com ela; quem precisa dela (a Geral, o Conselho Fiscal) e está numa sessão
  // sem ela não ganha a sessão nova (o acesso chega na próxima entrada, com a chave)
  const comChave = !!(usuario.fator && usuario.fator.via === "CHAVE");
  if (!comChave && (await entrada.pedeChave(pool, usuario.membroId, cargo || null))) return null;
  const { body } = await entrada.concluir(pool, req, { membroId: usuario.membroId, nome: usuario.nome }, cargo || null,
    { fator: comChave ? usuario.fator : { via: "SENHA", em: Date.now() }, sid: usuario.sid });
  return body && body.sucesso ? body : null;
}

module.exports = async function (context, req) {
  const dados = context.bindingData || {};
  const acao = dados.acao || "";
  const metodo = String(req.method || "GET").toUpperCase();
  const responder = (status, body) => { context.res = { status, headers: SEM_CACHE, body }; };
  if (!(ROTAS[metodo] || []).includes(acao)) {
    // sem sessão, a porta responde 401 antes (quem não entrou não fica sabendo quais ações existem; a varredura de rotasAnonimas.test.js)
    if (!auth.exigirLoginIgnorandoTermos(req, context)) return;
    context.res = { status: 405, body: { sucesso: false, mensagem: "Método/rota não suportado." } };
    return;
  }

  // quem é: a pessoa (meus, meu, pdf, termo, assinar) ou a secretaria (lista, guardados, balcao, modelos)
  let usuario;
  let visao = null;
  if (["lista", "guardados", "balcao", "modelos"].includes(acao)) {
    visao = auth.exigirPermissao(req, context, "estrutura");
    if (!visao) return;
    usuario = visao;
  } else if (acao === "assinar") {
    usuario = auth.exigirLogin(req, context);
    if (!usuario) return;
  } else {
    usuario = auth.exigirLoginIgnorandoTermos(req, context);
    if (!usuario) return;
  }

  let id = null;
  if (COM_ID.has(acao)) {
    id = auth.idDeRota(dados.id);
    if (!id) { responder(400, { sucesso: false, mensagem: "Termo inválido." }); return; }
  }
  const ano = (() => { const a = Number(req.query && req.query.ano); return Number.isInteger(a) && a >= 2020 && a <= 2100 ? a : null; })();
  const ua = (req.headers && (req.headers["user-agent"] || req.headers["User-Agent"])) || "";
  const aparelho = regras.aparelhoDe(ua);

  try {
    const hoje = hojeBrasilia();
    const devolver = (r, ok = 200) => { if (r.erro) responder(r.erro.status, r.erro.body); else responder(ok, { sucesso: true, ...r }); };

    if (acao === "meu-acesso") { responder(200, { sucesso: true, hoje, ...(await variosDb.meuAcessoDb(await getPool(), usuario.membroId, hoje)) }); return; }
    if (acao === "meus") { responder(200, { sucesso: true, hoje, lista: await db.meusTermos(await getPool(), usuario.membroId, hoje) }); return; }
    if (acao === "meu" && metodo === "GET") { devolver(await db.meuTermo(await getPool(), usuario.membroId, id, hoje)); return; }
    if (acao === "meu" || acao === "balcao") {
      const pedido = regras.validarAceite(req.body);
      if (pedido.erro) { responder(400, { sucesso: false, mensagem: pedido.erro }); return; }
      const pool = await getPool();
      const r = acao === "meu"
        ? await db.aceitarMeu(pool, usuario.membroId, id, pedido.senha, aparelho, hoje)
        : await db.aceitarNoBalcao(pool, visao, id, pedido.senha, aparelho, hoje);
      if (acao === "meu" && !r.erro && r.acesso && r.acesso.vale) {
        const nova = await sessaoComOCargo(pool, req, usuario);
        if (nova) r.entrada = nova;
      }
      devolver(r);
      return;
    }
    if (acao === "guardados") {
      const pedido = validarPedido(req.query);
      if (!pedido.ok) { responder(400, { sucesso: false, mensagem: pedido.mensagem }); return; }
      devolver(await guardados.termosGuardados(await getPool(), visao, hoje, pedido.dados));
      return;
    }
    if (acao === "lista") { devolver({ hoje, ...(await db.listaDoNivel(await getPool(), visao, hoje, ano)) }); return; }
    if (acao === "modelos") {
      if (nivelDaVisao(visao) !== "geral") { responder(403, { sucesso: false, mensagem: "Os modelos do termo, só a Secretaria Geral cuida." }); return; }
      // o termo de EXEMPLO em PDF (marcado, sem pessoa, sem QR): o de um modelo salvo ou o do rascunho do modelo novo
      const exemploEmPdf = async (termo) => {
        const pdf = await gerarPdfTermo(termo, { emitidoEm: hoje, exemplo: true });
        context.res = { status: 200, isRaw: true, body: pdf,
          headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="${termo.arquivo}"` } };
      };
      if (metodo === "GET" && !dados.id) { devolver({ hoje, ...(await db.modelos(await getPool(), hoje)) }); return; }
      if (metodo === "POST" && !dados.id) {
        // r37-modelo: "+ Modelo novo" (o nome, os cargos que hoje usam "Outras funções com acesso" e o texto do serviço)
        const pedido = regras.validarModeloNovo(req.body);
        if (pedido.erro) { responder(400, { sucesso: false, mensagem: pedido.erro }); return; }
        devolver(await db.criarModelo(await getPool(), visao, pedido, hoje), 201);
        return;
      }
      if (metodo === "POST" && dados.id === "exemplo") {
        // r37-modelo: "Ver como fica no PDF" antes de salvar (o rascunho não se guarda)
        const pedido = regras.validarModelo(req.body);
        if (pedido.erro) { responder(400, { sucesso: false, mensagem: pedido.erro }); return; }
        await exemploEmPdf(db.exemploDoRascunho(pedido.texto, hoje).termo);
        return;
      }
      const chave = typeof dados.id === "string" && CHAVE_MODELO.test(dados.id) ? dados.id : null;
      if (!chave) { responder(400, { sucesso: false, mensagem: "Modelo inválido." }); return; }
      if (metodo === "GET") {
        const r = await db.exemploDoModelo(await getPool(), chave, hoje);
        if (r.erro) { responder(r.erro.status, r.erro.body); return; }
        await exemploEmPdf(r.termo);
        return;
      }
      const pedido = regras.validarModelo(req.body);
      if (pedido.erro) { responder(400, { sucesso: false, mensagem: pedido.erro }); return; }
      devolver(await db.salvarModelo(await getPool(), visao, chave, pedido.texto));
      return;
    }
    if (acao === "assinar" && metodo === "GET") { devolver({ hoje, ...(await db.loteDoAssinante(await getPool(), usuario.membroId, hoje, ano)) }); return; }
    if (acao === "assinar") {
      const pedido = regras.validarLote(req.body);
      if (pedido.erro) { responder(400, { sucesso: false, mensagem: pedido.erro }); return; }
      devolver(await db.assinarLote(await getPool(), usuario.membroId, pedido, aparelho, hoje));
      return;
    }
    if (acao === "termo") { devolver(await db.abrir(await getPool(), usuario, id, hoje)); return; }
    if (acao === "pdf") {
      const r = await db.dadosDoPdf(await getPool(), usuario, id, hoje);
      if (r.erro) { responder(r.erro.status, r.erro.body); return; }
      const pdf = await gerarPdfTermo(r.termo, { emitidoEm: hoje });
      context.res = { status: 200, isRaw: true, body: pdf,
        headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="${r.termo.arquivo}"` } };
      return;
    }
  } catch (e) {
    context.log.error("[EstruturaTermos]", acao, e && e.message);
    responder(500, { sucesso: false, mensagem: metodo === "POST" ? "Não deu para assinar agora. Tente de novo em instantes." : acao === "meu-acesso" ? "Não deu para abrir o seu acesso agora. Tente de novo em instantes." : "Não deu para abrir os termos agora. Tente de novo em instantes." });
  }
};
