// SolicitarCarta — auto-atendimento (Meu Painel): o PRÓPRIO membro solicita a
// Carta de Recomendação pela própria matrícula (Reg. Art. 131, § 1º). Ninguém
// pode solicitar no lugar de outra pessoa — a matrícula é a identidade do solicitante (mesmo modelo de
// autoatendimento do MeusDadosLGPD).
//
// GET  /api/cartas/minhas?matricula=123        -> lista as cartas do próprio membro
// POST /api/cartas/minhas                      -> body: { matricula, tipo }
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
// sem comunhão, em disciplina, congregado, ficha a completar), sem ninguém liberar. A carta diz a situação de hoje (shared/cartaSituacao.js)
// e fica registrada (EMITIDA, válida por 30 dias, com a trilha). Não ponha aqui conferência de situação nem "uma por vez". Depois do portão (22/12/2026):
//  - só quem está no rol (a ficha ATIVA, sem a exclusão que já vale) tem a carta; aos outros, a frase neutra;
//  - pedir de novo no mesmo dia, com a mesma situação, devolve a carta já tirada (o mesmo protocolo); mudou a situação, sai outra (SituacaoNaCarta);
//  - a pessoa só diz que quer a carta: o destino e a observação que vierem no pedido são ignorados.
const { getPool, sql } = require("../shared/db");
const { registrarAuditoriaNaTransacao } = require("../shared/auditoria");
const { emTransacao } = require("../shared/transacaoCurta");
const { obterTrava } = require("../shared/financeiroSeguro");
const auth = require("../shared/auth");
const { comSituacaoDaCarta, codigoDaSituacao, recusaDaRecomendacao } = require("../shared/cartaSituacao");
const { COLUNAS_DA_CARTA } = require("../shared/disciplina");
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
         ${COLUNAS_DA_CARTA("m")},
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
  const { tipo, confirmar } = corpoCarta;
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

  const pool = await getPool();
  context.res = await emTransacao(pool, async ({ rq, transacao, desistir }) => {
    const responder = async (status, sucesso, mensagem) => { await desistir(); return { status, body: { sucesso, mensagem } }; };
    // um pedido por vez de cada pessoa: dois toques juntos não tiram duas cartas do mesmo dia
    if (!(await obterTrava(rq, `carta_${matricula}`))) return responder(409, false, "O seu pedido de agora há pouco ainda está em andamento. Tente de novo.");
    const membro = (await rq().input("id", sql.Int, matricula)
      .query(`SELECT m.Nome, m.SituacaoMembro AS situacaoMembro, ${COLUNAS_DA_CARTA("m")} FROM MembroReferencia m WHERE m.MembroId = @id`)).recordset[0];
    if (!membro) return responder(200, false, "Matrícula não encontrada.");
    const recusa = recusaDaRecomendacao(membro);
    if (recusa) return responder(422, false, recusa);

    // sai direto como EMITIDA, com validade de 30 dias
    const hoje = hojeBrasilia();   // o dia de Brasília: das 21h à meia-noite o servidor (UTC) já está no dia seguinte
    const situacao = codigoDaSituacao(membro);
    const jaTirada = (await rq().input("id", sql.Int, matricula).input("hoje", sql.Date, hoje).input("situacao", sql.NVarChar(20), situacao)
      .query(`SELECT TOP 1 CartaId FROM CartasTransito WHERE MembroId = @id AND Tipo = 'RECOMENDACAO' AND Status = 'EMITIDA' AND DataEmissao = @hoje AND SituacaoNaCarta = @situacao
              ORDER BY CartaId DESC`)).recordset[0];
    if (jaTirada) {
      return { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ A sua carta de hoje já está na lista — pode imprimir.", cartaId: jaTirada.CartaId } };
    }
    const validade = somarDias(hoje, 30);
    const result = await rq()
      .input("membroId", sql.Int, matricula)
      .input("tipo", sql.NVarChar(30), tipo)
      .input("declaracao", sql.NVarChar(500), `Eu, ${membro.Nome}, solicito esta Carta de Recomendação diretamente pelo sistema (Reg. Art. 131 §1º).`)
      .input("situacao", sql.NVarChar(20), situacao)
      .input("hoje", sql.Date, hoje)
      .input("validade", sql.Date, validade)
      .query(`INSERT INTO CartasTransito (MembroId, Tipo, SolicitadoPor, EmitidoPor, DeclaracaoCiencia, SituacaoNaCarta, Status, DataConfirmacao, DataEmissao, DataValidade)
              OUTPUT INSERTED.CartaId
              VALUES (@membroId, @tipo, @membroId, @membroId, @declaracao, @situacao, 'EMITIDA', SYSUTCDATETIME(), @hoje, @validade)`);
    const cartaId = result.recordset[0].CartaId;
    // a situação não vai para a trilha: quem lê a trilha nem sempre pode ver a disciplina
    await registrarAuditoriaNaTransacao(transacao, { tabela: "CartasTransito", registroId: Number(cartaId), acao: "Emitiu carta (autoatendimento)", usuarioId: matricula, dadosDepois: { tipo, validade } });
    return { status: 201, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Carta emitida — já pode imprimir.", cartaId } };
  });
};
