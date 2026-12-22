// SolicitarCarta — auto-atendimento (Meu Painel): o PRÓPRIO membro solicita a
// Carta de Recomendação pela própria matrícula (Reg. Art. 131, § 1º). Ninguém
// pode solicitar no lugar de outra pessoa — a matrícula é a identidade do solicitante (mesmo modelo de
// autoatendimento do MeusDadosLGPD).
//
// GET  /api/cartas/minhas?matricula=123        -> lista as cartas do próprio membro
// POST /api/cartas/minhas                      -> body: { matricula, tipo, destino?, motivoSaida?, confirmar?, manterAcessoSite? }
//
// #118 (04/12/2026): a Carta de Mudança NÃO sai mais por aqui. Os dois passos (SOLICITADA e a confirmação com a declaração de ciência) ficavam esperando o
// "processar" de 30 dias da GestaoCartas, que só a tela antiga "Cartas" da secretaria acionava — e ela saiu do menu: o pedido ficava "confirmado" sem chegar a
// ninguém (achado T41 da conferência #106). Pedir ou confirmar a MUDANCA aqui é recusado, sem gravar nada, com a frase de hoje: a carta de mudança nova é a
// saída do rol da #78 (rodadas 29 e 31), que ainda não está no ar. É o pedaço da fatia 1 da #78 (ramo v10-membros-svelte, c2f60fa8) que serve sem ela; lá a
// frase aponta a porta nova. As cartas antigas já confirmadas seguem para o "processar" como antes. Com a MUDANCA fora, a confirmação (confirmar=true) não
// tem mais o que confirmar: a Recomendação sai na hora.
//
// #226 (22/12/2026): o Atestado de Trânsito Supletivo também não é pedido por aqui: quem emite é o CEI (Reg. Art. 131, § 2º, III). Os já emitidos continuam
// na lista do GET, no histórico e no PDF (CartaPdf).
//
// #241 (22/12/2026, decisão do responsável): a Carta de Recomendação não tem empecilho. A própria pessoa tira a sua na hora, em qualquer situação (em comunhão,
// sem comunhão, em disciplina, congregado, ficha a completar), quantas vezes precisar, sem ninguém liberar. A carta diz a situação de hoje
// (shared/cartaSituacao.js) e fica registrada (EMITIDA, válida por 30 dias, com a trilha). Não ponha aqui conferência de situação nem "uma por vez".
const { getPool, sql } = require("../shared/db");
const { registrarAuditoria } = require("../shared/auditoria");
const auth = require("../shared/auth");
const { comSituacaoDaCarta } = require("../shared/cartaSituacao");
const { SOB_DISCIPLINA_SQL } = require("../shared/disciplina");
const { hojeBrasilia, diaBrasiliaSql } = require("../shared/dataBrasilia");
const { somarDias } = require("../shared/calendario");

// os tipos que não saem pelo aplicativo: a frase da recusa
const FORA_DO_APLICATIVO = {
  MUDANCA: "A carta de mudança ainda não sai pelo aplicativo. Por enquanto, fale com a secretaria da sua congregação.",
  ATESTADO_SUPLETIVO: "O Atestado de Trânsito Supletivo não sai pelo aplicativo: quem emite é o Conselho de Ética e Integridade (CEI). Fale com a secretaria da sua congregação."
};
const TIPOS = ["RECOMENDACAO", ...Object.keys(FORA_DO_APLICATIVO)];

const SELECT_CARTA = `
  SELECT c.CartaId AS cartaId, c.MembroId AS membroId, m.Nome AS nome, cg.Nome AS congregacao,
         c.Tipo AS tipo, c.Status AS status, c.Destino AS destino,
         c.MotivoSaida AS motivoSaida, c.DeclaracaoCiencia AS declaracaoCiencia,
         CONVERT(varchar(10), c.DataEmissao, 120) AS dataEmissao,
         CONVERT(varchar(10), c.DataValidade, 120) AS dataValidade,
         ${diaBrasiliaSql("ISNULL(c.DataConfirmacao, c.DataSolicitacao)")} AS dataPedido,
         CONVERT(varchar(10), m.DataAdmissao, 120) AS dataAdmissao,
         COALESCE(cm.Nome, m.Funcao) AS funcao, m.CargoMinisterial AS cargoMinisterial,
         m.SituacaoMembro AS situacaoMembro, m.EstadoCivil AS estadoCivil,
         ${SOB_DISCIPLINA_SQL("m")} AS sobDisciplina,
         c.ManterAcessoSite AS manterAcessoSite
  FROM CartasTransito c
  JOIN MembroReferencia m ON m.MembroId = c.MembroId
  LEFT JOIN Congregacoes cg ON cg.CongregacaoId = m.CongregacaoId
  LEFT JOIN CargosMinisteriais cm ON cm.Sigla = m.CargoMinisterial
  WHERE c.MembroId = @id`;

module.exports = async function (context, req) {
  const method = req.method;

  // fecho da v7.5 — exige sessão e só a matrícula da própria sessão (o comentário acima já dizia "ninguém pode solicitar no lugar de outra pessoa", mas
  // bastava informar o número). A matrícula informada na query (GET) ou no corpo (POST) é conferida contra a da sessão.
  if (method === "GET") {
    const usuario = auth.exigirTitular(req, context, (req.query || {}).matricula);
    if (!usuario) return;
    const mat = Number(usuario.membroId);
    const pool = await getPool();
    const result = await pool.request().input("id", sql.Int, mat).query(`${SELECT_CARTA} ORDER BY c.CartaId DESC`);
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: result.recordset.map(comSituacaoDaCarta) };
    return;
  }

  if (method !== "POST") {
    context.res = { status: 405, body: { sucesso: false, mensagem: "Método não suportado." } };
    return;
  }

  const corpoCarta = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const usuarioCarta = auth.exigirTitular(req, context, corpoCarta.matricula);
  if (!usuarioCarta) return;
  const matricula = Number(usuarioCarta.membroId);
  const { tipo, destino, motivoSaida, confirmar } = corpoCarta;
  if (!tipo || !TIPOS.includes(tipo)) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe o tipo válido (RECOMENDACAO)." } };
    return;
  }
  // a carta de mudança (a nova vem com a #78) e o atestado (é do CEI) não são pedidos nem confirmados aqui
  if (tipo !== "RECOMENDACAO") {
    context.res = { status: 200, body: { sucesso: false, mensagem: FORA_DO_APLICATIVO[tipo] } };
    return;
  }
  // a Recomendação sai na hora: não há o que confirmar
  if (confirmar) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Nenhuma solicitação pendente para confirmar." } };
    return;
  }
  const textoOk = (v, max) => v == null || v === "" || (typeof v === "string" && v.length <= max);
  if (!textoOk(destino, 150) || !textoOk(motivoSaida, 200)) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Destino (até 150 caracteres) e motivo (até 200) precisam ser texto." } };
    return;
  }

  const pool = await getPool();
  const membro = await pool.request().input("id", sql.Int, matricula)
    .query(`SELECT Nome FROM MembroReferencia WHERE MembroId = @id`);
  if (membro.recordset.length === 0) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Matrícula não encontrada." } };
    return;
  }
  const nome = membro.recordset[0].Nome;

  // sai direto como EMITIDA, com validade de 30 dias
  const hoje = hojeBrasilia();   // o dia de Brasília: das 21h à meia-noite o servidor (UTC) já está no dia seguinte
  const validade = somarDias(hoje, 30);
  const declaracao = `Eu, ${nome}, solicito esta Carta de Recomendação diretamente pelo sistema (Reg. Art. 131 §1º).`;
  const result = await pool.request()
    .input("membroId", sql.Int, matricula)
    .input("tipo", sql.NVarChar(30), tipo)
    .input("destino", sql.NVarChar(150), destino || null)
    .input("motivoSaida", sql.NVarChar(200), motivoSaida || null)
    .input("solicitadoPor", sql.Int, matricula)
    .input("declaracao", sql.NVarChar(500), declaracao)
    .input("hoje", sql.Date, hoje)
    .input("validade", sql.Date, validade)
    .query(`INSERT INTO CartasTransito (MembroId, Tipo, Destino, MotivoSaida, SolicitadoPor, EmitidoPor, DeclaracaoCiencia, Status, DataConfirmacao, DataEmissao, DataValidade)
            OUTPUT INSERTED.CartaId
            VALUES (@membroId, @tipo, @destino, @motivoSaida, @solicitadoPor, @solicitadoPor, @declaracao, 'EMITIDA', SYSUTCDATETIME(), @hoje, @validade)`);
  const cartaId = result.recordset[0].CartaId;
  await registrarAuditoria({ tabela: "CartasTransito", registroId: Number(cartaId), acao: "Emitiu carta (autoatendimento)", usuarioId: Number(matricula), dadosDepois: { tipo, destino, validade } });
  context.res = { status: 201, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Carta emitida — já pode imprimir.", cartaId } };
};
