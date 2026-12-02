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
const { papelDaCarta, rotuloDaSituacao, mascararEmail } = require("../shared/saidaRol");
const { seloDoQr, ultimoDiaDaCarta } = require("../shared/saidaMembro");
const { textosDaCarta, nomeDoArquivo } = require("../shared/cartaMudanca");
const { desenharCarta } = require("../shared/cartaMudancaPdf");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { gerarMatriz, sequenciasEscuras, MARGEM_MODULOS } = require("../shared/certificadoQr");

const NAO_ENCONTRADA = { sucesso: false, mensagem: "Carta não encontrada." };
const json = (context, status, body) => { context.res = { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body }; };
const numeroDaCarta = (texto) => (/^[1-9]\d{0,9}$/.test(String(texto)) && Number(texto) <= 2147483647 ? Number(texto) : null);

/** o QR da tela: o lado (em módulos, com a margem) e o caminho dos traços escuros, que a tela desenha num <path> (nada de HTML vindo do servidor) */
function qrDaTela(url) {
  const matriz = gerarMatriz(url);
  const caminho = sequenciasEscuras(matriz).map((s) => `M${s.coluna + MARGEM_MODULOS} ${s.linha + MARGEM_MODULOS}h${s.largura}v1h-${s.largura}z`).join("");
  return { lado: matriz.size + 2 * MARGEM_MODULOS, caminho };
}

function lerConteudo(linha) {
  try { return JSON.parse(linha.Conteudo); } catch (_) { return null; }
}

function resumoDaCarta(linha, membroId) {
  const c = lerConteudo(linha);
  if (!c || !c.pessoa) return null;
  return { saidaId: linha.SaidaId, nome: c.pessoa.nome, papel: papelDaCarta({ titular: linha.MembroId === membroId, sexo: c.pessoa.sexo }),
    situacao: rotuloDaSituacao(c.situacao, c.pessoa.sexo), protocolo: linha.Protocolo, codigo: c.codigo, emitidaEm: c.emitidaEm, arquivo: nomeDoArquivo(c) };
}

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
  const conteudo = linha ? lerConteudo(linha) : null;
  if (!conteudo) return json(context, 404, NAO_ENCONTRADA);
  const textos = textosDaCarta(conteudo, { selo: seloDoQr(linha.ImpressaoDigital) });
  const arquivo = nomeDoArquivo(conteudo);
  if (String((req.query || {}).formato || "").toLowerCase() !== "pdf") {
    return json(context, 200, { sucesso: true, ...resumoDaCarta(linha, membroId), arquivo, textos, qr: qrDaTela(textos.qr.url) });
  }
  const pdf = await desenharCarta(textos);
  context.res = {
    status: 200, isRaw: true, body: pdf,
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${arquivo}"`, "Cache-Control": "no-store" }
  };
};
