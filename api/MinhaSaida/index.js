// MinhaSaida (FASE 10, Membros, missão B, fatia 1: o membro sai, 02/12/2026) — o próprio membro sai do rol pelo aplicativo, na hora, com a carta de mudança
// (rodadas 29 e 31, "Pedir a minha carta"). Ninguém aprova; os cargos ficam vagos na hora; os filhos menores escolhidos saem junto, cada um com a sua carta.
//
// GET  /api/minha-saida?matricula=123            -> a prévia (shared/saidaRol.js::lerPrevia) e o jeito de confirmar: "PIN", ou "CODIGO" para quem não tem
//                                                   PIN (o código no e-mail, decisão D8 "para conferir")
// POST /api/minha-saida/codigo { matricula }      -> manda ao e-mail da ficha o código que confirma a saída (o mesmo mecanismo e os mesmos limites do código de
//                                                   entrada, shared/codigoAcesso.js); sem e-mail, a pessoa procura a secretaria
// POST /api/minha-saida/sair { matricula, destino, filhos, pin | codigo }
//                                                 -> confere o PIN (a tentativa contada antes, como na entrada) ou o código; depois a saída numa transação
//                                                   (shared/saidaRol.js::sairDoRol). Depois do commit: a sessão nova só das cartas (a vacância derrubou as
//                                                   outras), o e-mail com os protocolos e os códigos (o e-mail do sistema não leva anexo: "para conferir") e,
//                                                   se quem saiu era o último que administra os acessos, o aviso à Geral.
// Autoatendimento: a matrícula é a da sessão (auth.exigirTitular). Toda recusa é 200 com a mensagem (a tela mostra), menos o pedido malformado (400).
const { getPool, sql } = require("../shared/db");
const auth = require("../shared/auth");
const pinMembro = require("../shared/pinMembro");
const codigoAcesso = require("../shared/codigoAcesso");
const { enviarEmailNotificacao } = require("../shared/notificacaoEmail");
const saidaRol = require("../shared/saidaRol");
const travaPermissoes = require("../shared/travaPermissoes");
const { registrarAuditoria } = require("../shared/auditoria");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { dataBr, ultimoDiaDaCarta } = require("../shared/saidaMembro");

const MSG_PIN = "PIN incorreto, ou bloqueado por muitas tentativas. Se esqueceu o PIN, confirme com o código no e-mail.";
const MSG_CONFIRMAR = "Para confirmar, digite o seu PIN (ou o código que chegou no seu e-mail).";
const MSG_SEM_EMAIL = "A sua ficha não tem e-mail para mandar o código. Procure a secretaria da sua congregação para pedir a carta.";

const json = (context, status, body) => { context.res = { status, headers: { "Content-Type": "application/json" }, body }; };
const corpoDe = (req) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});

// o e-mail de quem saiu: os protocolos e os códigos de cada carta, e o prazo para baixar. Nunca derruba a resposta (a saída já valeu).
async function mandarEmailDasCartas(titular, saidas, dia) {
  if (!titular.email) return false;
  const linhas = saidas.map((s) => `- ${s.nome} (${s.papel}): ${s.protocolo}, código ${s.codigo}`).join("\n");
  const qtd = saidas.length === 1 ? "A carta" : `As ${saidas.length} cartas`;
  try {
    return !!(await enviarEmailNotificacao({
      email: titular.email,
      titulo: `A sua carta de mudança (${saidas[0].protocolo})`,
      mensagem: `Olá, ${titular.nome}. Você saiu do rol de membros em ${dataBr(dia)}, com a carta de mudança.\n\n${qtd}:\n${linhas}\n\n`
        + `Até ${dataBr(ultimoDiaDaCarta(dia))} você ainda entra no aplicativo, só para baixar as cartas em PDF, em “Minhas cartas”. Depois disso o acesso acaba.\n`
        + "Na igreja nova, entregue a carta: lá eles conferem pelo QR ou pelo código.\nQue Deus abençoe a caminhada."
    }));
  } catch (e) {
    console.error("[SAIDA] o e-mail das cartas não saiu:", e && e.message);
    return false;
  }
}

// se o e-mail saiu, nas saídas do pedido (a de quem pediu e as dos filhos que saíram junto): as "Minhas cartas" dizem "Mandamos as cartas também para ...".
// Nunca derruba a resposta: a saída já valeu, e sem a marca a tela só não diz para onde o e-mail foi.
async function marcarAvisoPorEmail(pool, saidaId, enviado) {
  try {
    await pool.request().input("saidaId", sql.Int, saidaId).input("enviado", sql.Bit, enviado)
      .query("UPDATE SaidasDoRol SET AvisoPorEmail = @enviado WHERE SaidaId = @saidaId OR JuntoComSaidaId = @saidaId");
  } catch (e) {
    console.error("[SAIDA] a marca do e-mail não foi gravada:", e && e.message);
  }
}

module.exports = async function (context, req) {
  const acao = String(((context && context.bindingData) || {}).acao || "").toLowerCase();
  const metodo = String(req.method || "").toUpperCase();

  if (metodo === "GET" && !acao) {
    const usuario = auth.exigirTitular(req, context, (req.query || {}).matricula);
    if (!usuario) return;
    const membroId = Number(usuario.membroId);
    const pool = await getPool();
    const previa = await saidaRol.lerPrevia(pool, membroId, hojeBrasilia());
    if (!previa.ok) return json(context, 200, { sucesso: false, motivo: previa.motivo, mensagem: previa.mensagem });
    const pin = await pinMembro.lerPin(pool, membroId);
    const { ok: _ok, ...dados } = previa;
    return json(context, 200, { sucesso: true, ...dados, confirmarCom: pin && !pin.provisorio ? "PIN" : "CODIGO" });
  }
  if (metodo !== "POST") return json(context, 405, { sucesso: false, mensagem: "Método não suportado." });
  // a sessão antes de tudo (sem ela, 401 em qualquer ação)
  const corpo = corpoDe(req);
  const usuario = auth.exigirTitular(req, context, corpo.matricula);
  if (!usuario) return;
  if (acao !== "codigo" && acao !== "sair") return json(context, 404, { sucesso: false, mensagem: "Ação não reconhecida." });
  const membroId = Number(usuario.membroId);
  const pool = await getPool();

  if (acao === "codigo") {
    const ficha = (await pool.request().input("id", sql.Int, membroId)
      .query(`SELECT Nome, Email FROM MembroReferencia WHERE MembroId = @id AND Status NOT IN (N'DESLIGADO', N'FALECIDO')`)).recordset[0];
    if (!ficha || !ficha.Email) return json(context, 200, { sucesso: false, mensagem: MSG_SEM_EMAIL });
    const pode = await codigoAcesso.podeSolicitarCodigo(pool, membroId);
    // o código que ainda vale (pedido há menos de 1 minuto) continua: a mensagem é a mesma
    if (pode.podeEnviar) {
      const codigo = codigoAcesso.gerarCodigo();
      await codigoAcesso.registrarCodigo(pool, membroId, codigo);
      await enviarEmailNotificacao({
        email: ficha.Email,
        titulo: `O código para confirmar a sua saída: ${codigo}`,
        mensagem: `Olá, ${ficha.Nome}. O código para confirmar a sua saída do rol de membros, com a carta de mudança, é ${codigo}. Vale por 10 minutos. `
          + "Se não foi você que pediu, não faça nada e avise a secretaria da sua congregação."
      });
    }
    return json(context, 200, { sucesso: true, mensagem: `Mandamos um código para ${saidaRol.mascararEmail(ficha.Email)}. Ele vale por 10 minutos.` });
  }

  // ---- sair: primeiro quem é (o PIN ou o código), depois a saída ----
  const temPin = corpo.pin !== undefined && corpo.pin !== null && corpo.pin !== "";
  const temCodigo = typeof corpo.codigo === "string" && corpo.codigo.trim() !== "";
  if (temPin === temCodigo) return json(context, 400, { sucesso: false, mensagem: MSG_CONFIRMAR });
  if (temPin) {
    if (!pinMembro.formatoPinValido(corpo.pin)) return json(context, 400, { sucesso: false, mensagem: "O PIN tem 4 números." });
    const registro = await pinMembro.lerPin(pool, membroId);
    if (!registro || registro.provisorio) {
      pinMembro.conferenciaFalsa(corpo.pin);
      return json(context, 200, { sucesso: false, mensagem: MSG_PIN });
    }
    // a tentativa é contada ANTES de conferir (a mesma conta da entrada por PIN: chutes aqui também bloqueiam)
    const reserva = await pinMembro.reservarTentativa(pool, membroId, "PIN");
    if (reserva.bloqueado || !pinMembro.verificarPin(corpo.pin, membroId, registro.pinHash)) {
      if (reserva.bloqueado) pinMembro.conferenciaFalsa(corpo.pin);
      return json(context, 200, { sucesso: false, mensagem: MSG_PIN });
    }
    await pinMembro.limparTentativas(pool, membroId, "PIN");
  } else {
    const conferido = await codigoAcesso.confirmarCodigo(pool, membroId, corpo.codigo.trim());
    if (!conferido.valido) return json(context, 200, { sucesso: false, mensagem: conferido.mensagem });
  }

  const dia = hojeBrasilia();
  const feito = await saidaRol.sairDoRol(pool, { membroId, filhos: corpo.filhos, destino: corpo.destino, dia, via: usuario.via || null });
  if (!feito.ok) return json(context, 200, { sucesso: false, motivo: feito.motivo, mensagem: feito.mensagem });

  // depois do commit. A sessão nova só abre as cartas (shared/entrada.js nega o resto); as de antes caíram na vacância.
  const dispositivoInfo = (req.headers && (req.headers["user-agent"] || req.headers["User-Agent"])) || null;
  const token = await auth.criarSessao(pool, sql, {
    membroId, nome: feito.titular.nome, tipo: "Membro (cartas)", nivel: null, escopoCongregacoes: [], permissoes: [], termosPendentes: [],
    via: usuario.via || null, restrita: "CARTAS"
  }, dispositivoInfo);
  const emailEnviado = await mandarEmailDasCartas(feito.titular, feito.saidas, dia);
  await marcarAvisoPorEmail(pool, feito.saidas[0].saidaId, emailEnviado);
  if (feito.ultimoAdministrador) {
    const aviso = await travaPermissoes.avisarGeralSaidaDoUltimoPelaCarta(pool, { saidaId: feito.saidas[0].saidaId, protocolo: feito.saidas[0].protocolo, membroId });
    await registrarAuditoria({ tabela: "SaidasDoRol", registroId: feito.saidas[0].saidaId, acao: "Avisou a Geral: saiu o último que administra os acessos",
      usuarioId: membroId, dadosDepois: aviso });
  }
  return json(context, 200, {
    sucesso: true, token, dia, ultimoDia: ultimoDiaDaCarta(dia), emailEnviado, emailMascarado: saidaRol.mascararEmail(feito.titular.email),
    saidas: feito.saidas.map((s) => ({ saidaId: s.saidaId, membroId: s.membroId, nome: s.nome, papel: s.papel, situacao: s.situacao, protocolo: s.protocolo }))
  });
};
