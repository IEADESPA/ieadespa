// CartaPdf (vB.6 — Documento institucional: geração de PDF no servidor)
// Mesmo conteúdo que app/script.js::renderizarImpressaoCarta já imprime
// via window.print() — só que gerado no servidor, com protocolo
// institucional único (vB.4) e rodapé de emissão, pra sair igual em
// qualquer máquina (não depender de driver de impressão/navegador de quem
// está solicitando).
// GET /api/cartas/{id}/pdf?matricula=123 — mesmo modelo de autoatendimento
// de SolicitarCarta: só quem informa a PRÓPRIA matrícula baixa a própria carta.
// #241: a Recomendação diz a situação de hoje, então o papel é só da própria pessoa e de quem tem a permissão "disciplina" no escopo dela; a secretaria
// ("pessoas") vê na lista (GestaoCartas) que ela foi tirada e o dia. A Mudança e o Atestado continuam com a secretaria.
const { getPool, sql } = require("../shared/db");
const auth = require("../shared/auth");
const { exigirTitularOuPermissao } = require("../shared/titular");
const { gerarProtocolo } = require("../shared/protocolo");
const { novoDocumento, cabecalhoInstitucional, rodapeInstitucional, gerarBuffer } = require("../shared/pdfInstitucional");
const { comSituacaoDaCarta, recusaDoDocumento, rotuloSituacaoCartaAntiga } = require("../shared/cartaSituacao");
const { COLUNAS_DA_CARTA } = require("../shared/disciplina");
const { emTransacao } = require("../shared/transacaoCurta");

const ROTULO_CARTA = { RECOMENDACAO: "CARTA DE RECOMENDAÇÃO", MUDANCA: "CARTA DE MUDANÇA", ATESTADO_SUPLETIVO: "ATESTADO SUPLETIVO" };
const LABEL_ESTADO_CIVIL = { SOLTEIRO: "Solteiro(a)", CASADO: "Casado(a)", VIUVO: "Viúvo(a)", DIVORCIADO: "Divorciado(a)", UNIAO_ESTAVEL: "União Estável" };
const LABEL_CARGO_MINISTERIAL = { AUXILIAR: "Auxiliar", MISSIONARIO: "Missionário(a)", DIACONO: "Diácono", PRESBITERO: "Presbítero", EVANGELISTA: "Evangelista", PASTOR: "Pastor" };

function fmtData(iso) {
  if (!iso) return null;
  return iso.split("-").reverse().join("/");
}

module.exports = async function (context, req) {
  // fecho da v7.5 — exige sessão: o titular baixa a própria carta; outra pessoa, só com a permissão do tipo da carta, no escopo.
  const pool = await getPool();
  const acesso = await exigirTitularOuPermissao(req, context, pool, (req.query || {}).matricula, ["pessoas", "disciplina"]);
  if (!acesso) return;
  const matricula = acesso.alvo;
  const cartaId = auth.idDeRota(context.bindingData.id);
  if (!cartaId) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe a carta e a matrícula: /api/cartas/{id}/pdf?matricula=123" } };
    return;
  }
  const linha = (await pool.request().input("id", sql.Int, cartaId).query(`
    SELECT c.CartaId AS cartaId, c.MembroId AS membroId, m.Nome AS nome, cg.Nome AS congregacao,
           c.Tipo AS tipo, c.Status AS status, c.Destino AS destino, c.Protocolo AS protocolo,
           c.MotivoSaida AS motivoSaida, c.DeclaracaoCiencia AS declaracaoCiencia,
           CONVERT(varchar(10), c.DataEmissao, 120) AS dataEmissao,
           CONVERT(varchar(10), c.DataValidade, 120) AS dataValidade,
           CONVERT(varchar(10), m.DataAdmissao, 120) AS dataAdmissao,
           COALESCE(cm.Nome, m.Funcao) AS funcao, m.CargoMinisterial AS cargoMinisterial,
           m.SituacaoMembro AS situacaoMembro, m.EstadoCivil AS estadoCivil,
           ${COLUNAS_DA_CARTA("m")}
    FROM CartasTransito c
    JOIN MembroReferencia m ON m.MembroId = c.MembroId
    LEFT JOIN Congregacoes cg ON cg.CongregacaoId = m.CongregacaoId
    LEFT JOIN CargosMinisteriais cm ON cm.Sigla = m.CargoMinisterial
    WHERE c.CartaId = @id
  `)).recordset[0];

  // o papel que a permissão não alcança tem a mesma resposta da carta que não existe
  const podeVer = linha && (acesso.proprio || acesso.permissoes.includes(linha.tipo === "RECOMENDACAO" ? "disciplina" : "pessoas"));
  if (!podeVer || linha.membroId !== matricula) {
    context.res = { status: 404, body: { sucesso: false, mensagem: "Carta não encontrada." } };
    return;
  }
  const carta = comSituacaoDaCarta(linha);
  if (!["EMITIDA", "CONFIRMADA"].includes(carta.status)) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Esta carta ainda não foi emitida/confirmada." } };
    return;
  }
  // volta 10 do Membros (25/11/2026): a Mudança e o Atestado de quem está em arrolamento (a ficha a completar) não têm documento. Vale para o titular e para a
  // secretaria; não gasta protocolo. A Recomendação dessa pessoa sai (#241) e diz "cadastro em atualização"; só quem não é mais do rol não a tem (`recusa`).
  const recusaSituacao = carta.recusa || recusaDoDocumento(carta.tipo, carta.situacaoMembro);
  if (recusaSituacao) {
    context.res = { status: 422, body: { sucesso: false, mensagem: recusaSituacao } };
    return;
  }

  // Protocolo único (vB.4) gerado sob demanda, na 1ª vez que a carta sai em
  // PDF — nunca antes (rascunho nunca "gasta" número da sequência).
  // Baixar de novo usa o mesmo; dois cliques juntos também (a linha da carta fica travada até o commit).
  const protocolo = carta.protocolo || await emTransacao(pool, async ({ rq, executor }) => {
    const atual = (await rq().input("id", sql.Int, cartaId).query(`SELECT Protocolo FROM CartasTransito WITH (UPDLOCK, HOLDLOCK) WHERE CartaId = @id`)).recordset[0];
    if (atual && atual.Protocolo) return atual.Protocolo;
    const novo = await gerarProtocolo(executor, "CARTA");
    await rq().input("id", sql.Int, cartaId).input("protocolo", sql.NVarChar(30), novo).query(`UPDATE CartasTransito SET Protocolo = @protocolo WHERE CartaId = @id`);
    return novo;
  });

  const doc = novoDocumento({ titulo: ROTULO_CARTA[carta.tipo] || carta.tipo });
  cabecalhoInstitucional(doc);

  const opcoes = ["RECOMENDACAO", "MUDANCA", "ATESTADO_SUPLETIVO"]
    .map((t) => `${t === carta.tipo ? "(X)" : "( )"} ${ROTULO_CARTA[t]}`).join("   ");
  doc.fontSize(12).font("Helvetica-Bold").text(opcoes, { align: "right" }).moveDown(1);

  doc.fontSize(11).font("Helvetica");
  const recomendacao = carta.tipo === "RECOMENDACAO";
  const ehCongregado = carta.situacaoMembro === "CONGREGADO";
  // a situação: a da Recomendação vem pronta (null = a ficha a completar); a do modelo antigo, fora da lista, deixa a linha em branco, como no papel
  const situacao = recomendacao ? carta.situacaoCarta : { membro: !ehCongregado, rotulo: rotuloSituacaoCartaAntiga(carta.situacaoMembro) || "______________" };
  const dataEmissaoFmt = fmtData(carta.dataEmissao) || "____/____/______";
  doc.text(`Parauapebas, PA, ${dataEmissaoFmt}.`).moveDown(0.5);
  doc.text("Saudações no SENHOR JESUS.").moveDown(0.5);
  doc.text(
    `Apresentamos à Igreja em ${carta.destino || "______________________"} o(a) portador(a) desta carta o(a) Sr(a). ${carta.nome} (${situacao ? "Cartão de Membro" : "matrícula"} nº ${carta.membroId}).`
  ).moveDown(0.5);

  if (situacao) {
    doc.text(`${situacao.membro ? "(X)" : "( )"} Membro     ${situacao.membro ? "( )" : "(X)"} Congregado`).moveDown(0.5);
    doc.text(`Nesta Igreja desde ${fmtData(carta.dataAdmissao) || "____/____/______"}, por se achar em: ${situacao.rotulo}.`).moveDown(0.5);
  } else {
    doc.text("Situação nesta Igreja: cadastro em atualização.").moveDown(0.5);
  }
  doc.text("Nós o(a) recomendamos que recebais no Senhor, como usam os Santos.").moveDown(0.5);

  doc.text(
    `Função: ${carta.funcao || "—"}     Cargo: ${LABEL_CARGO_MINISTERIAL[carta.cargoMinisterial] || "—"}     Estado Civil: ${LABEL_ESTADO_CIVIL[carta.estadoCivil] || "—"}`
  ).moveDown(0.8);

  if (carta.declaracaoCiencia) {
    doc.font("Helvetica-Oblique").fontSize(10).text(carta.declaracaoCiencia, { align: "justify" }).font("Helvetica").fontSize(11).moveDown(0.8);
  }
  if (carta.motivoSaida || carta.destino) {
    doc.fontSize(10).text(`OBS: ${carta.motivoSaida || ""}`).fontSize(11).moveDown(0.8);
  }

  doc.moveDown(3);
  if (recomendacao) {   // #241: a Recomendação não espera a assinatura de ninguém
    doc.text("Emitida pelo sistema da IEADESPA. Vale sem assinatura.", { align: "center" });
  } else {
    const larguraAssinatura = 200;
    const y = doc.y;
    doc.text("_______________________________", doc.page.margins.left, y, { width: larguraAssinatura, align: "center" });
    doc.text("Pastor Congregacional", doc.page.margins.left, doc.y, { width: larguraAssinatura, align: "center" });
    doc.text("_______________________________", doc.page.width - doc.page.margins.right - larguraAssinatura, y, { width: larguraAssinatura, align: "center" });
    doc.text("Secretário Local(a)", doc.page.width - doc.page.margins.right - larguraAssinatura, doc.y, { width: larguraAssinatura, align: "center" });
  }

  doc.moveDown(2).fontSize(9).fillColor("#555555");
  const validadeTexto = carta.dataValidade ? `VALIDADE: até ${fmtData(carta.dataValidade)}` : (carta.tipo === "MUDANCA" ? "" : "VALIDADE: 30 dias a partir da data de emissão");
  if (validadeTexto) doc.text(validadeTexto, { align: "center" });

  rodapeInstitucional(doc, { protocolo, emitidoPor: null });
  const buffer = await gerarBuffer(doc);

  context.res = {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="carta-${carta.tipo.toLowerCase()}-${carta.membroId}.pdf"`
    },
    body: buffer,
    isRaw: true
  };
};
