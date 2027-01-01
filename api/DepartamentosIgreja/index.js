// DepartamentosIgreja (#244, rodada 41, r41-deptos: Configurações › Listas do sistema › Departamentos) — os departamentos e as secretarias da Igreja.
// GET  /api/departamentos-igreja                          -> { departamentos: [{ id, nome, sigla, curto, tipo, quem, pessoas, lider, cargo, podeExcluir }] }
// GET  /api/departamentos-igreja/previa?de=&ate=&paraQuem= -> o que acontece se criar um departamento com essa idade: { recusa } ou { choques, semDepartamento, total }
// POST /api/departamentos-igreja/criar                    -> { tipo, nome, de, ate, paraQuem, servico, porQue }: cria e passa as pessoas daquela idade, na mesma transação
// GET  /api/departamentos-igreja/previa-excluir/{id}       -> para onde voltam as pessoas: { nome, tipo, total, destinos, semDepartamento, voltam }
// POST /api/departamentos-igreja/excluir/{id}             -> { porQue }: só o criado pela tela, enquanto não tem história; as pessoas voltam ao departamento da idade
// Só a Secretaria Geral, com a permissão "pessoas" (a mesma do catálogo). Quem lidera se põe na Estrutura (GET /api/estrutura/departamentos).
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { exigirGeral } = require("../shared/escopoRotas");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const deps = require("../shared/departamentosIgreja");
const { lerMotivo } = require("../shared/estrutura");

module.exports = async function (context, req) {
  const visao = exigirGeral(req, context, "pessoas");
  if (!visao) return;
  const { acao, id } = context.bindingData || {}, hoje = hojeBrasilia(), chave = `${req.method} ${acao || ""}`;
  const responder = (status, body) => { context.res = { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body }; };
  if (chave === "GET ") return responder(200, { sucesso: true, departamentos: await deps.listar(await getPool(), hoje) });
  if (chave === "GET previa") {
    const faixa = deps.lerFaixa(req.query);
    if (faixa.erro) return responder(400, { sucesso: false, mensagem: faixa.erro });
    const pool = await getPool();
    return responder(200, { sucesso: true, ...(await deps.previa(() => pool.request(), faixa, hoje)) });
  }
  if (chave === "POST criar") {
    const novo = deps.lerNovo(req.body);
    if (novo.erro) return responder(400, { sucesso: false, mensagem: novo.erro });
    const r = await deps.criar(await getPool(), visao, novo, hoje);
    return responder(r.status, r.body);
  }
  if (chave === "GET previa-excluir" || chave === "POST excluir") {
    const depId = auth.idDeRota(id);
    if (!depId) return responder(400, { sucesso: false, mensagem: "Departamento inválido." });
    const { motivo, erro } = req.method === "POST" ? lerMotivo(req.body && req.body.porQue) : {};
    if (erro) return responder(400, { sucesso: false, mensagem: "Escreva por que excluir, com 10 a 500 letras (fica guardado)." });
    const r = req.method === "GET" ? await deps.previaDeExcluir(await getPool(), depId, hoje) : await deps.excluir(await getPool(), visao, depId, motivo, hoje);
    return responder(r.status, r.body);
  }
  return responder(404, { sucesso: false, mensagem: "Rota não encontrada." });
};
