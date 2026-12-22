// MinhasCartas (FASE 10, Membros, missão B, fatia 1, 02/12/2026) — "Minhas cartas" (r31-pronto e r31-carta): quem saiu do rol com a carta de mudança
// baixa, nos 30 dias, a própria carta e as dos filhos menores que saíram junto. É a única tela da sessão restrita às cartas (shared/sessaoRestrita.js).
//
// GET /api/minhas-cartas?matricula=123                 -> a lista: o dia da saída, o último dia, a congregação, a cidade de destino, o e-mail (mascarado) para
//                                                         onde as cartas foram, se foram, e cada carta (o papel, a situação curta, o protocolo, o código)
// GET /api/minhas-cartas/{saidaId}?matricula=123       -> os textos da carta (shared/cartaMudanca.js) e o QR em traços, para a tela mostrar a carta
// GET /api/minhas-cartas/{saidaId}?matricula=123&formato=pdf -> o PDF (shared/cartaMudancaPdf.js)
// A carta sai SÓ do conteúdo guardado na saída (a vacância já apagou os cargos), sempre igual. A de outra pessoa, a vencida, a que não existe e o lixo no
// número dão a mesma resposta (404). Autoatendimento: a matrícula é a da sessão (auth.exigirTitular).
const { getPool, sql } = require("../shared/db");
const auth = require("../shared/auth");
const { lerCartasVivas } = require("../shared/saidaRolDb");
const { mascararEmail } = require("../shared/saidaRol");
const { ultimoDiaDaCarta } = require("../shared/saidaMembro");
const { lerConteudo, resumoDaCarta, cartaParaATela, pdfDaCarta } = require("../shared/cartaEntrega");
const { hojeBrasilia } = require("../shared/dataBrasilia");

const NAO_ENCONTRADA = { sucesso: false, mensagem: "Carta não encontrada." };
const json = (context, status, body) => { context.res = { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body }; };
const numeroDaCarta = (texto) => (/^[1-9]\d{0,9}$/.test(String(texto)) && Number(texto) <= 2147483647 ? Number(texto) : null);

module.exports = async function (context, req) {
  if (String(req.method || "").toUpperCase() !== "GET") return json(context, 405, { sucesso: false, mensagem: "Método não suportado." });
  const usuario = auth.exigirTitular(req, context, (req.query || {}).matricula);
  if (!usuario) return;
  const membroId = Number(usuario.membroId);
  const bruto = ((context && context.bindingData) || {}).id;
  const pedida = bruto === undefined || bruto === null || bruto === "" ? null : numeroDaCarta(bruto);
  if (bruto !== undefined && bruto !== null && bruto !== "" && pedida === null) return json(context, 404, NAO_ENCONTRADA);

  const pool = await getPool();
  const linhas = await lerCartasVivas(pool, sql, membroId, hojeBrasilia());

  if (pedida === null) {
    const cartas = linhas.map((l) => resumoDaCarta(l, membroId)).filter(Boolean);
    const propria = linhas.find((l) => l.MembroId === membroId) || linhas[0];
    const conteudo = propria ? lerConteudo(propria) : null;
    if (!propria || !conteudo) return json(context, 200, { sucesso: true, cartas: [] });
    return json(context, 200, {
      sucesso: true, dia: propria.DiaSaida, ultimoDia: ultimoDiaDaCarta(propria.DiaSaida), congregacao: conteudo.congregacao || null,
      cidade: String(conteudo.destino || "").replace(/\s+-\s+[A-Z]{2}$/, "") || null,
      emailMascarado: propria.AvisoPorEmail ? mascararEmail(propria.Email) : null, cartas
    });
  }

  const linha = linhas.find((l) => l.SaidaId === pedida);
  if (!linha || !lerConteudo(linha)) return json(context, 404, NAO_ENCONTRADA);
  if (String((req.query || {}).formato || "").toLowerCase() === "pdf") { context.res = await pdfDaCarta(linha); return; }
  return json(context, 200, { sucesso: true, ...cartaParaATela(linha, membroId) });
};
