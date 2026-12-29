// MeusVinculosFamiliares — os parentes ligados à ficha do próprio membro (a tela antiga "Meus vínculos" e a nova Minha vida, "Parentes ligados à minha
// ficha"). Desde 09/12/2026 (M-1 da #90, decisão do responsável: "SÓ A SECRETARIA LIGA"), o membro só LÊ: ligar a própria ficha à matrícula de outra
// pessoa (de qualquer congregação) e desligar um vínculo é da secretaria (GestaoVinculosFamiliares, com a pessoa no escopo). A lista só traz o vínculo
// que a secretaria ligou: o que o membro ligou sozinho antes (o autoatendimento da v1.11) não mostra mais o nome da outra pessoa a ele.
// GET    /api/meus-vinculos/{matricula}      -> os vínculos da própria matrícula que a secretaria ligou
// POST   /api/meus-vinculos/{matricula}      -> 403 (só a secretaria liga)
// DELETE /api/meus-vinculos/{matricula}/{id} -> 403 (só a secretaria desliga)
const { getPool, sql } = require("../shared/db");
const vinculos = require("../shared/vinculosFamiliares");
const auth = require("../shared/auth");

const SO_A_SECRETARIA = "Quem liga e desliga os parentes da sua ficha é a secretaria da sua congregação.";

module.exports = async function (context, req) {
  // fecho da v7.5 — exige sessão e só a matrícula da própria sessão (401 sem sessão, 400 matrícula malformada, 403 a de outra pessoa, sem consultar o banco).
  const matricula = context.bindingData.matricula;
  if (!auth.exigirTitular(req, context, matricula)) return;
  const method = req.method;

  if (method === "POST" || method === "DELETE") {
    context.res = { status: 403, body: { sucesso: false, mensagem: SO_A_SECRETARIA } };
    return;
  }

  if (method === "GET") {
    const pool = await getPool();
    const lista = await vinculos.listarVinculosDeMembro(pool, sql, matricula, { soDaSecretaria: true });
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: lista };
    return;
  }

  context.res = { status: 405, body: { sucesso: false, mensagem: "Método não suportado." } };
};
