// shared/cartaEntrega.js (FASE 10, Membros, #78) — a carta de mudança entregue, na tela ou em PDF, igual nas duas portas: "Minhas cartas" de quem saiu
// (api/MinhasCartas) e a lista das saídas da secretaria (api/SaidasDoRol). A carta sai SÓ do conteúdo guardado na saída (a vacância já apagou os cargos).
// `linha`: { SaidaId, MembroId, Protocolo, ImpressaoDigital, Conteudo } da dbo.SaidasDoRol.
const { papelDaCarta, rotuloDaSituacao } = require("./saidaRol");
const { seloDoQr } = require("./saidaMembro");
const { textosDaCarta, nomeDoArquivo } = require("./cartaMudanca");
const { desenharCarta } = require("./cartaMudancaPdf");
const { gerarMatriz, sequenciasEscuras, MARGEM_MODULOS } = require("./certificadoQr");

/** o QR da tela: o lado (em módulos, com a margem) e o caminho dos traços escuros, que a tela desenha num <path> (nada de HTML vindo do servidor) */
function qrDaTela(url) {
  const matriz = gerarMatriz(url);
  const caminho = sequenciasEscuras(matriz).map((s) => `M${s.coluna + MARGEM_MODULOS} ${s.linha + MARGEM_MODULOS}h${s.largura}v1h-${s.largura}z`).join("");
  return { lado: matriz.size + 2 * MARGEM_MODULOS, caminho };
}

function lerConteudo(linha) {
  try { return JSON.parse(linha.Conteudo); } catch (_) { return null; }
}

/** a carta na lista. `titularId`: de quem é a lista ("a sua", "a filha"); null na secretaria, onde o papel de cada um não aparece */
function resumoDaCarta(linha, titularId) {
  const c = lerConteudo(linha);
  if (!c || !c.pessoa) return null;
  return { saidaId: linha.SaidaId, nome: c.pessoa.nome, papel: titularId == null ? "" : papelDaCarta({ titular: linha.MembroId === titularId, sexo: c.pessoa.sexo }),
    situacao: rotuloDaSituacao(c.situacao, c.pessoa.sexo), protocolo: linha.Protocolo, codigo: c.codigo, emitidaEm: c.emitidaEm, arquivo: nomeDoArquivo(c) };
}

function cartaParaATela(linha, titularId = null) {
  const textos = textosDaCarta(lerConteudo(linha), { selo: seloDoQr(linha.ImpressaoDigital) });
  return { ...resumoDaCarta(linha, titularId), textos, qr: qrDaTela(textos.qr.url) };
}

/** a resposta HTTP com o PDF */
async function pdfDaCarta(linha) {
  const conteudo = lerConteudo(linha);
  return {
    status: 200, isRaw: true, body: await desenharCarta(textosDaCarta(conteudo, { selo: seloDoQr(linha.ImpressaoDigital) })),
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${nomeDoArquivo(conteudo)}"`, "Cache-Control": "no-store" }
  };
}

module.exports = { lerConteudo, resumoDaCarta, cartaParaATela, pdfDaCarta };
