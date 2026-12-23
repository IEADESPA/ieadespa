// GestaoMesesBatismo (#247 — decisão do responsável, 22/12/2026): a Secretaria Geral escolhe os meses em que há batismo.
// Permissão "consagracoes", a mesma das turmas de batismo (GestaoTurmasBatismo).
// GET /api/meses-batismo  -> { meses: [5, 10], texto: "maio e outubro" }; para a Geral, também foraDosMeses: as turmas abertas em outro mês
// PUT /api/meses-batismo  -> { meses: [3, 7, 11] }: só o nível GERAL. Não move nem apaga turma marcada; fica na Auditoria.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { exigirGeral, ehGeral } = require("../shared/escopoRotas");
const { lerMeses, mesesPedidos, mudarMeses, textoDosMeses, turmasForaDosMeses } = require("../shared/batismo");

const responder = (context, status, body) => { context.res = { status, headers: { "Content-Type": "application/json" }, body }; };

module.exports = async function (context, req) {
  const mudar = req.method === "PUT";
  const usuario = mudar ? exigirGeral(req, context, "consagracoes") : auth.exigirPermissao(req, context, "consagracoes");
  if (!usuario) return;

  if (!mudar) {
    const pool = await getPool();
    const meses = await lerMeses(pool.request());
    const corpo = { sucesso: true, meses, texto: textoDosMeses(meses) };
    if (ehGeral(usuario)) corpo.foraDosMeses = await turmasForaDosMeses(pool, meses);
    responder(context, 200, corpo);
    return;
  }

  const meses = mesesPedidos(req.body && req.body.meses);
  if (!meses) {
    responder(context, 400, { sucesso: false, mensagem: "Escolha pelo menos um mês para o batismo." });
    return;
  }
  const pool = await getPool();
  await mudarMeses(pool, meses, usuario.membroId);
  const texto = textoDosMeses(meses);
  responder(context, 200, { sucesso: true, mensagem: `Meses do batismo gravados: ${texto}.`, meses, texto, foraDosMeses: await turmasForaDosMeses(pool, meses) });
};
