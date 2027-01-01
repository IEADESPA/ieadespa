// shared/cartaMudancaPdf.js (FASE 10, Membros, missão B, fatia 1, 02/12/2026) — o PDF da carta de mudança nova: os textos de shared/cartaMudanca.js
// desenhados numa folha A4, como a carta da r31 (o cabeçalho com o protocolo à direita, o título, a apresentação, a situação, o quadro do histórico, quem
// acompanha e, no pé, quem emitiu, os nomes impressos no lugar da assinatura e o quadro do QR com o código curto).
//
// A carta cabe SEMPRE numa folha: o corpo é medido antes de desenhar e, se não couber entre o cabeçalho e o pé, a letra diminui um pouco de cada vez (a
// carta curta do ajuste de 24/11 quase nunca precisa). O pé fica preso no fim da folha. Sem rodapé de "quem emitiu e quando" do pdfInstitucional: a carta
// nova já diz isso na linha "Emitida pelo sistema da IEADESPA em ...", e o protocolo é o da saída (não se gera outro a cada download).
const path = require("path");
const PDFDocument = require("pdfkit");
const { desenharQrNoPdf } = require("./certificadoQr");
const { gerarBuffer, MARINHO, CINZA } = require("./pdfInstitucional");

const LOGO = path.join(__dirname, "recursos", "logo-ieadespa.png");
const BORDA = "#D5DAE1", LINHA = "#E6E9EE", TEXTO = "#1F2937";
const ESQ = 56, TOPO = 44, PE = 40;
const NORMAL = "Helvetica", NEGRITO = "Helvetica-Bold";
const TAMANHOS = [10.5, 10, 9.5, 9, 8.5, 8, 7.5, 7];

const largura = (doc) => doc.page.width - 2 * ESQ;
const plano = (pedacos) => pedacos.map((x) => (typeof x === "string" ? x : x.forte)).join("");

/** um parágrafo com pedaços em negrito; mede (desenhar = false) com o negrito, que é o mais largo, para nunca faltar lugar */
function paragrafo(doc, pedacos, { x, y, largura: w, tamanho, desenhar, cor = TEXTO }) {
  const opcoes = { width: w, lineGap: tamanho * 0.25 };
  doc.fontSize(tamanho);
  if (!desenhar) return doc.font(NEGRITO).heightOfString(plano(pedacos), opcoes);
  doc.fillColor(cor);
  pedacos.forEach((p, i) => {
    const ultimo = i === pedacos.length - 1;
    doc.font(typeof p === "string" ? NORMAL : NEGRITO);
    const texto = typeof p === "string" ? p : p.forte;
    if (i === 0) doc.text(texto, x, y, { ...opcoes, continued: !ultimo });
    else doc.text(texto, { ...opcoes, continued: !ultimo });
  });
  return doc.y - y;
}

/** "(X) Membro   ( ) Congregado · Situação: em Comunhão." (a frase do arrolamento vai na linha de baixo, sem caixa marcada) */
function pedacosDaSituacao(s) {
  const caixa = (marcada) => ({ forte: marcada ? "(X)" : "( )" });
  const pedacos = [caixa(s.membro), " Membro   ", caixa(s.congregado), " Congregado"];
  if (s.texto) pedacos.push(" · Situação: ", { forte: `${s.texto}.` });
  return pedacos;
}

/** o quadro "O HISTÓRICO NA IEADESPA": o rótulo à esquerda, o valor à direita, uma linha fina entre as linhas */
function quadroDoHistorico(doc, linhas, { y, tamanho, desenhar }) {
  const x = ESQ, w = largura(doc), pad = 10, rotuloW = Math.round(w * 0.27), valorX = x + pad + rotuloW + 8, valorW = x + w - pad - valorX;
  const fonte = tamanho * 0.92, folga = 3.5;
  let cursor = y + pad;
  doc.font(NEGRITO).fontSize(fonte * 0.85);
  const tituloH = doc.heightOfString("O HISTÓRICO NA IEADESPA", { width: w - 2 * pad });
  if (desenhar) doc.fillColor(MARINHO).text("O HISTÓRICO NA IEADESPA", x + pad, cursor, { width: w - 2 * pad, characterSpacing: 0.3 });
  cursor += tituloH + 5;
  linhas.forEach(([rotulo, valor], i) => {
    doc.fontSize(fonte);
    const alturaRotulo = doc.font(NORMAL).heightOfString(rotulo, { width: rotuloW });
    const alturaValor = doc.font(NORMAL).heightOfString(valor, { width: valorW, lineGap: 1 });
    const h = Math.max(alturaRotulo, alturaValor) + 2 * folga;
    if (desenhar) {
      if (i > 0) doc.moveTo(x + pad, cursor).lineTo(x + w - pad, cursor).lineWidth(0.5).strokeColor(LINHA).stroke();
      doc.font(NORMAL).fontSize(fonte).fillColor(CINZA).text(rotulo, x + pad, cursor + folga, { width: rotuloW });
      doc.font(NORMAL).fontSize(fonte).fillColor(TEXTO).text(valor, valorX, cursor + folga, { width: valorW, lineGap: 1 });
    }
    cursor += h;
  });
  cursor += pad - folga;
  if (desenhar) doc.roundedRect(x, y, w, cursor - y, 4).lineWidth(0.75).strokeColor(BORDA).stroke();
  return cursor - y;
}

/** o corpo da carta, do lugar e data até quem acompanha; devolve a altura (mede ou desenha com o mesmo cálculo) */
function corpo(doc, t, { y, tamanho, desenhar }) {
  const w = largura(doc), espaco = tamanho * 0.75;
  let cursor = y;
  const bloco = (pedacos, extra = {}) => { cursor += paragrafo(doc, pedacos, { x: ESQ, y: cursor, largura: w, tamanho, desenhar, ...extra }) + espaco; };
  bloco([t.local]);
  bloco([t.saudacao]);
  bloco(t.apresentacao);
  bloco(pedacosDaSituacao(t.situacao));
  if (t.situacao.frase) bloco([t.situacao.frase]);
  bloco([t.recomendacao]);
  cursor += quadroDoHistorico(doc, t.historico, { y: cursor, tamanho, desenhar }) + espaco;
  if (t.acompanham) bloco([t.acompanham]);
  return cursor - y;
}

function cabecalho(doc, t) {
  const w = largura(doc), direita = ESQ + w;
  try { doc.image(LOGO, ESQ, TOPO, { width: 30, height: 30 }); } catch (_) { /* sem o logo, a carta sai igual (o texto é o que vale) */ }
  doc.font(NEGRITO).fontSize(11).fillColor(MARINHO).text(t.cabecalho.igreja, ESQ + 38, TOPO + 3, { width: w * 0.6, lineBreak: false });
  if (t.cabecalho.congregacao) doc.font(NORMAL).fontSize(8.5).fillColor(CINZA).text(t.cabecalho.congregacao, ESQ + 38, TOPO + 17, { width: w * 0.6, lineBreak: false });
  doc.font(NORMAL).fontSize(7.5).fillColor(CINZA).text("Protocolo", direita - 160, TOPO + 3, { width: 160, align: "right" });
  doc.font(NEGRITO).fontSize(10).fillColor(TEXTO).text(t.cabecalho.protocolo, direita - 160, TOPO + 13, { width: 160, align: "right" });
  const linhaY = TOPO + 38;
  doc.moveTo(ESQ, linhaY).lineTo(direita, linhaY).lineWidth(1.5).strokeColor(MARINHO).stroke();
  doc.font(NEGRITO).fontSize(15).fillColor(MARINHO).text(t.titulo, ESQ, linhaY + 14, { width: w, align: "center", characterSpacing: 0.5 });
  return linhaY + 44;
}

/** o pé: a linha de quem emitiu, "Vale sem assinatura", os nomes impressos e o quadro do QR; preso no fim da folha. Devolve onde ele começa. */
function pe(doc, t) {
  const w = largura(doc), qrLado = 62, pad = 10, quadroH = qrLado + 2 * pad;
  const quadroY = doc.page.height - PE - quadroH;
  const assinY = quadroY - 22, valeY = assinY - 14, emitidaY = valeY - 12, linhaY = emitidaY - 10;
  doc.moveTo(ESQ, linhaY).lineTo(ESQ + w, linhaY).lineWidth(0.5).strokeColor(BORDA).stroke();
  doc.font(NORMAL).fontSize(8).fillColor(CINZA).text(t.emitida, ESQ, emitidaY, { width: w, lineBreak: false });
  doc.font(NEGRITO).fontSize(8).fillColor(TEXTO).text(t.valeSemAssinatura, ESQ, valeY, { width: w, lineBreak: false });
  let x = ESQ;
  t.assinaturas.forEach((a) => {
    const partes = a.nome ? [{ forte: a.nome }, ` · ${a.rotulo}`] : [a.rotulo];
    partes.forEach((p, i) => {
      const forte = typeof p !== "string", texto = forte ? p.forte : p;
      doc.font(forte ? NEGRITO : NORMAL).fontSize(8.5).fillColor(forte ? TEXTO : CINZA);
      doc.text(texto, x, assinY, { lineBreak: false });
      x += doc.widthOfString(texto) + (i === partes.length - 1 ? 22 : 0);
    });
  });
  doc.roundedRect(ESQ, quadroY, w, quadroH, 4).lineWidth(0.75).strokeColor(BORDA).stroke();
  desenharQrNoPdf(doc, t.qr.url, { x: ESQ + pad, y: quadroY + pad, tamanho: qrLado });
  const textoX = ESQ + pad + qrLado + 14, textoW = w - (textoX - ESQ) - pad;
  doc.fontSize(8.5);
  const h = doc.font(NEGRITO).heightOfString(plano(t.qr.pedacos), { width: textoW, lineGap: 2 });
  paragrafo(doc, t.qr.pedacos, { x: textoX, y: quadroY + (quadroH - h) / 2, largura: textoW, tamanho: 8.5, desenhar: true, cor: CINZA });
  return linhaY;
}

/** os textos (cartaMudanca.textosDaCarta) → o PDF (Buffer) de uma folha */
async function desenharCarta(t) {
  const nome = plano(t.apresentacao.filter((p) => typeof p !== "string").slice(0, 1));
  const doc = new PDFDocument({ size: "A4", margins: { top: TOPO, left: ESQ, right: ESQ, bottom: 8 }, autoFirstPage: true,
    info: { Title: `Carta de mudança — ${nome}`, Author: "IEADESPA", Subject: t.cabecalho.protocolo }, lang: "pt-BR" });
  const inicio = cabecalho(doc, t);
  const fimDoCorpo = pe(doc, t) - 12;
  const cabe = TAMANHOS.find((tamanho) => corpo(doc, t, { y: inicio, tamanho, desenhar: false }) <= fimDoCorpo - inicio) || TAMANHOS[TAMANHOS.length - 1];
  corpo(doc, t, { y: inicio, tamanho: cabe, desenhar: true });
  return gerarBuffer(doc);
}

module.exports = { desenharCarta };
