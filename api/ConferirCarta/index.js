// ConferirCarta (FASE 10, Membros, missão B, fatia 2, #78) — a leitura PÚBLICA (sem login) da carta de mudança: o que a página app.ieadespa.org.br/carta
// mostra (r31-qr). O que se mostra e o que se esconde está em shared/cartaConferencia.js.
//
// GET /api/conferir-carta?p={protocolo}&s={selo do QR}  ou  ?c={código curto do rodapé}
// Os limites (por instância, shared/limiteTaxa.js): 30 leituras por minuto por origem, como a carteirinha. O código curto tem 6 símbolos: além disso, 10 erros
// da mesma rede param os códigos daquela rede (15 min, depois 1 h, 4 h e 24 h), e 300 erros por hora de todas as redes juntas param os códigos para todos. O
// QR não passa por esses dois: o selo longo não se adivinha.
const { getPool, sql } = require("../shared/db");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { lerPedido, conferirCarta } = require("../shared/cartaConferencia");
const { criarLimitador, criarFreioDeFalhas, chaveDeOrigem, chaveDeRede } = require("../shared/limiteTaxa");

const HORA_MS = 3600000, ERROS_DE_TODOS = 300;
const limitador = criarLimitador({ janelaMs: 60000, maximo: 30 });
const freioDaRede = criarFreioDeFalhas({ limite: 10 });
let erros = { inicio: 0, total: 0 }; // os códigos errados de todas as redes na hora corrente

module.exports = async function (context, req) {
  const cabecalhos = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  const responder = (status, body, extra) => { context.res = { status, headers: { ...cabecalhos, ...extra }, body }; };
  const espere = (segundos, mensagem) => responder(429, { sucesso: false, mensagem }, { "Retry-After": String(segundos) });
  const naoEncontrada = () => responder(404, { sucesso: false, situacao: "NAO_ENCONTRADA", mensagem: "Carta não encontrada. Confira o código no rodapé do papel." });

  const limite = limitador.registrar(chaveDeOrigem(req));
  if (!limite.permitido) return espere(limite.retryAposSegundos, "Muitas leituras seguidas. Aguarde um minuto e tente de novo.");
  const pedido = lerPedido(req.query);
  if (!pedido) return naoEncontrada();

  const rede = pedido.codigo ? chaveDeRede(req) : null;
  let reserva = null;
  if (rede) {
    const agora = Date.now();
    if (agora - erros.inicio >= HORA_MS) erros = { inicio: agora, total: 0 };
    if (erros.total >= ERROS_DE_TODOS) return espere(Math.ceil((erros.inicio + HORA_MS - agora) / 1000), "Muitos códigos errados agora. Aponte a câmera para o QR da carta ou tente mais tarde.");
    reserva = freioDaRede.reservar(rede, agora);
    if (reserva.bloqueado) return espere(reserva.retryAposSegundos, "Muitos códigos errados. Aponte a câmera para o QR da carta ou tente mais tarde.");
    erros.total++;
  }
  const devolver = () => { if (reserva) { freioDaRede.devolver(rede, reserva); erros.total--; reserva = null; } };
  try {
    const r = await conferirCarta(await getPool(), sql, pedido, hojeBrasilia());
    if (!r) return naoEncontrada();
    devolver();
    responder(200, { sucesso: true, ...r });
  } catch (e) {
    devolver(); // a falha do servidor não é erro de quem digitou
    context.log.error("[ConferirCarta] erro:", e && e.message);
    responder(500, { sucesso: false, mensagem: "Não foi possível conferir agora. Tente de novo." });
  }
};
