// shared/pdfTermoPosse.js — o termo de posse em PDF (FASE 10, módulo 3, F4; r34-posse "termo" e r35-assinar "pdf", com a senha no lugar do código):
// duas folhas A4. A 1ª: a qualificação, a parte 1 (o cargo) e a parte 2 (a LGPD). A 2ª: a parte 3 (o acesso), a frase do aceite, as quatro assinaturas
// com o como de cada uma, a linha da assinatura eletrônica (a lei, o código de conferência e o resumo do texto) e o QR da página pública.
// Quem baixa e com que CPF (inteiro ou mascarado) decide shared/estruturaTermoDb.js (dadosDoPdf); aqui só se desenha o que chega.
const PDFDocument = require("pdfkit");
const { desenharQrNoPdf } = require("./certificadoQr");
const { urlPublicaBase } = require("./certificados");
const { gerarBuffer } = require("./pdfInstitucional");
const regras = require("./estruturaTermo");

const MARINHO = "#0A2342";
const CINZA = "#5B6678";
const LINHA = "#D5DBE5";
const OURO = "#D9B34F";
const M = 48;                                   // a margem

// o endereço que o QR abre (a página pública, sem CPF nem endereço)
const urlDoQr = (codigo) => `${urlPublicaBase()}/conferir-termo.html?c=${encodeURIComponent(String(codigo).replace(/-/g, ""))}`;

function cabecalho(doc, termo, folha) {
  const largura = doc.page.width - 2 * M;
  doc.font("Helvetica-Bold").fontSize(11).fillColor(MARINHO).text("IEADESPA · Termo de posse e serviço voluntário", M, M, { width: largura - 130 });
  doc.font("Helvetica").fontSize(8.5).fillColor(CINZA).text(termo.cabecalho, M, doc.y + 1, { width: largura - 130 });
  doc.font("Helvetica").fontSize(7.5).fillColor(CINZA).text(`Protocolo · folha ${folha} de 2`, M + largura - 130, M, { width: 130, align: "right" });
  doc.font("Helvetica-Bold").fontSize(9).fillColor(MARINHO).text(termo.protocolo, M + largura - 130, M + 10, { width: 130, align: "right" });
  const y = M + 32;
  doc.moveTo(M, y).lineTo(M + largura, y).lineWidth(1.2).strokeColor(OURO).stroke();
  doc.y = y + 12;
  doc.x = M;
}
function secao(doc, titulo) {
  const largura = doc.page.width - 2 * M;
  doc.moveDown(0.4);
  doc.font("Helvetica-Bold").fontSize(9).fillColor(MARINHO).text(titulo, M, doc.y, { width: largura, characterSpacing: 0.3 });
  const y = doc.y + 2;
  doc.moveTo(M, y).lineTo(M + largura, y).lineWidth(0.6).strokeColor(LINHA).stroke();
  doc.y = y + 6;
}
function paragrafo(doc, titulo, texto, { tamanho = 9.5 } = {}) {
  const largura = doc.page.width - 2 * M;
  doc.fontSize(tamanho).fillColor("#1F2A3D");
  if (titulo) {
    doc.font("Helvetica-Bold").text(`${titulo}${texto ? " " : ""}`, M, doc.y, { width: largura, align: "justify", continued: !!texto, lineGap: 1.5 });
    if (texto) doc.font("Helvetica").text(texto, { width: largura, align: "justify", lineGap: 1.5 });
  } else {
    doc.font("Helvetica").text(texto, M, doc.y, { width: largura, align: "justify", lineGap: 1.5 });
  }
  doc.moveDown(0.35);
}

// A linha do pé da folha 2: a assinatura eletrônica com o código de conferência; no EXEMPLO do modelo (r34-modelos, "Ver como fica no PDF"), o aviso de
// que é exemplo, sem código, sem QR e sem assinatura.
const linhaDoPe = (termo, { exemplo = false } = {}) => (exemplo
  ? "EXEMPLO DO MODELO, SEM VALOR: o termo de verdade sai com o nome, o CPF e o endereço da pessoa, as quatro assinaturas, o código de conferência e o QR."
  : `Assinado eletronicamente pelo sistema da IEADESPA (MP nº 2.200-2/2001, art. 10, § 2º, e Lei nº 14.063/2020), com a senha de cada um. `
    + `Código de conferência: ${termo.codigo}. Resumo do texto assinado: ${regras.resumoCurto(termo.resumo)}.`);

function gerarPdfTermo(termo, { emitidoEm, exemplo = false } = {}) {
  const doc = new PDFDocument({ size: "A4", margins: { top: M, bottom: 24, left: M, right: M }, info: { Title: `Termo de posse ${termo.protocolo}`, Author: "IEADESPA", Lang: "pt-BR" } });
  const largura = doc.page.width - 2 * M;

  // ---- folha 1: o título, a parte 1 e a LGPD ----
  cabecalho(doc, termo, 1);
  doc.font("Helvetica-Bold").fontSize(11.5).fillColor(MARINHO).text(termo.titulo, M, doc.y + 4, { width: largura, align: "center" });
  secao(doc, regras.SECOES[0]);
  for (const [tit, txt] of termo.parte1) paragrafo(doc, tit, txt);
  secao(doc, regras.SECOES[1]);
  paragrafo(doc, "", termo.parte2);
  doc.font("Helvetica").fontSize(8).fillColor(CINZA)
    .text("Continua na folha 2: o acesso ao sistema, as quatro assinaturas e o QR.", M, doc.page.height - M - 14, { width: largura });

  // ---- folha 2: o acesso, a frase, as assinaturas, a linha da assinatura eletrônica e o QR ----
  doc.addPage();
  cabecalho(doc, termo, 2);
  secao(doc, regras.SECOES[2]);
  paragrafo(doc, "", termo.parte3);
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#1F2A3D").text(termo.frase, M, doc.y, { width: largura, align: "justify" });
  doc.moveDown(0.8);

  // as quatro assinaturas
  const yCaixa = doc.y;
  doc.font("Helvetica-Bold").fontSize(9).fillColor(MARINHO).text("AS QUATRO ASSINATURAS", M + 10, yCaixa + 8, { width: largura - 20, characterSpacing: 0.3 });
  let y = doc.y + 4;
  for (const a of termo.assinaturas) {
    doc.moveTo(M + 10, y).lineTo(M + largura - 10, y).lineWidth(0.5).strokeColor("#E6EAF0").stroke();
    doc.font("Helvetica").fontSize(9).fillColor(CINZA).text(a.papel, M + 10, y + 5, { width: 100 });
    const quem = a.feita ? `${a.nome} · ${a.quando}` : "ainda não assinou";
    doc.font(a.feita ? "Helvetica-Bold" : "Helvetica").fontSize(9).fillColor(a.feita ? MARINHO : CINZA).text(quem, M + 115, y + 5, { width: largura - 135 });
    if (a.feita && a.como) doc.font("Helvetica").fontSize(8).fillColor(CINZA).text(a.como, M + 115, doc.y + 1, { width: largura - 135 });
    y = doc.y + 5;
  }
  doc.roundedRect(M, yCaixa, largura, y - yCaixa + 3, 6).lineWidth(0.8).strokeColor(LINHA).stroke();
  doc.y = y + 12;
  if (!exemplo) {
    doc.font("Helvetica").fontSize(8.5).fillColor("#3B4A63")
      .text("Baixam este PDF, que tem o CPF e o endereço: a própria pessoa, quem a pôs no cargo, o Presidente e o Secretário Geral.", M, doc.y, { width: largura });
  }

  // a linha da assinatura eletrônica (r35), embaixo, com o QR ao lado
  const qr = 92;
  const yBase = doc.page.height - M - qr;
  const linha = linhaDoPe(termo, { exemplo });
  const larguraLinha = exemplo ? largura : largura - qr - 16;
  doc.font("Helvetica").fontSize(8.5);
  const alturaLinha = doc.heightOfString(linha, { width: larguraLinha - 16 }) + 14;
  doc.roundedRect(M, yBase - 4, larguraLinha, alturaLinha, 5).lineWidth(1.2).strokeColor(MARINHO).fillAndStroke("#F7F9FC", MARINHO);
  doc.fillColor(MARINHO).font("Helvetica").fontSize(8.5).text(linha, M + 8, yBase + 3, { width: larguraLinha - 16 });
  const emitido = emitidoEm || new Date().toISOString().slice(0, 10);
  const dia = `${emitido.slice(8, 10)}/${emitido.slice(5, 7)}/${emitido.slice(0, 4)}`;
  doc.font("Helvetica").fontSize(8).fillColor("#3B4A63")
    .text(exemplo ? `Exemplo gerado pelo sistema da IEADESPA em ${dia}.` : `Emitido pelo sistema da IEADESPA em ${dia}. Vale sem assinatura de caneta: confira pelo QR.`,
      M, yBase + alturaLinha + 4, { width: larguraLinha });
  if (exemplo) return gerarBuffer(doc);
  desenharQrNoPdf(doc, urlDoQr(termo.codigo), { x: M + largura - qr, y: yBase - 18, tamanho: qr });
  doc.font("Helvetica").fontSize(7).fillColor(CINZA)
    .text("Confira se este termo é verdadeiro: aponte a câmera do celular para o código.", M + largura - qr - 8, yBase + qr - 14, { width: qr + 8, align: "center" });

  return gerarBuffer(doc);
}

module.exports = { gerarPdfTermo, linhaDoPe, urlDoQr };
