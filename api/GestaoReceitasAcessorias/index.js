// GestaoReceitasAcessorias (v4.21 — Receitas acessórias e imóveis, itens 1 e 3)
// Súmula Vinculante 52 / RE 578.562: a imunidade do imóvel cedido ou alugado a
// terceiros só se mantém SE o valor arrecadado for aplicado nas finalidades
// essenciais — o ônus da prova é da igreja. Por isso toda receita acessória
// (bazar, estacionamento, cessão de salão, cantina de evento) exige, já na
// criação, a descrição da aplicação finalística (AplicacaoFinalisticaDescricao)
// — nunca nasce como entrada de caixa solta. Quando a aplicação já virou uma
// Saída lançada (v4.5), pode ser vinculada (PUT) como comprovação formal.
// Conectada com a v4.18: GestaoCessoesTemplo gera automaticamente uma receita
// acessória (Tipo = CESSAO_SALAO) sempre que a cessão é onerosa.
// GET  /api/receitas-acessorias -> lista (?bemId=&tipo=)
// GET  /api/receitas-acessorias/relatorio-origem-destino -> agregado por imóvel/evento: origem (arrecadado) x destino (comprovado)
// POST /api/receitas-acessorias -> { congregacaoId? (sem ela: a única de quem pede; na Geral, a sede), tipo, bemId?, eventoDescricao?, valor, dataRecebimento, aplicacaoFinalisticaDescricao, saidaId? }
// PUT  /api/receitas-acessorias -> { id, saidaId } — vincula a Saída que comprova a aplicação declarada
const auth = require("../shared/auth");
const { registrarAuditoria } = require("../shared/auditoria");
const { getPool, sql } = require("../shared/db");
const { afetadas } = require("../shared/entradaFinanceira");
const { ehGeral, congregacaoNoEscopo, FORA_DO_ESCOPO } = require("../shared/escopoRotas");
const { congregacoesDoEscopo } = require("../shared/finLancamentosDb");
const { podeOperarCentroCusto } = require("../shared/tesouraria");

const TIPOS = ["BAZAR", "ESTACIONAMENTO", "CESSAO_SALAO", "CANTINA_EVENTO", "OUTROS"];

function linhaParaJson(r) {
  return {
    receitaAcessoriaId: r.ReceitaAcessoriaId, congregacaoId: r.CongregacaoId, congregacaoNome: r.congregacaoNome,
    tipo: r.Tipo, bemId: r.BemId, bemDescricao: r.bemDescricao, cessaoTemploId: r.CessaoTemploId,
    eventoDescricao: r.EventoDescricao, valor: r.Valor, dataRecebimento: r.DataRecebimento,
    aplicacaoFinalisticaDescricao: r.AplicacaoFinalisticaDescricao,
    saidaId: r.SaidaId, comprovada: r.SaidaId != null,
    // Receita de cessão cancelada (a cobrança foi estornada): continua na lista, marcada, mas não conta em nenhum total.
    cancelada: r.CanceladaEm != null, motivoCancelamento: r.MotivoCancelamento || null
  };
}

// #334 — quem não é da Geral cita a saída e o bem do alcance dele (a mesma régua de GestaoSaidas e de GestaoBensPatrimoniais). false também quando não existe.
async function saidaNoAlcance(pool, usuario, saidaId) {
  const id = auth.idDeRota(saidaId);
  const saida = id && (await pool.request().input("id", sql.Int, id).query(`
    SELECT c.Nome AS congregacaoNome, cs.CentroCusto AS centroCusto FROM SaidasTesouraria s
    JOIN Congregacoes c ON c.CongregacaoId = s.CongregacaoId
    JOIN CategoriasSaida cs ON cs.Codigo = s.Tipo WHERE s.SaidaId = @id`)).recordset[0];
  return !!saida && auth.estaNoEscopo(usuario, saida.congregacaoNome) && podeOperarCentroCusto(usuario, saida.centroCusto);
}
async function bemNoAlcance(pool, usuario, bemId) {
  const id = auth.idDeRota(bemId);
  const bem = id && (await pool.request().input("id", sql.Int, id).query(`
    SELECT c.Nome AS congregacaoNome FROM BensPatrimoniais b LEFT JOIN Congregacoes c ON c.CongregacaoId = b.CongregacaoId WHERE b.BemId = @id`)).recordset[0];
  return !!bem && auth.estaNoEscopo(usuario, bem.congregacaoNome);
}

module.exports = async function (context, req) {
  const recurso = context.bindingData.recurso;
  const usuario = auth.exigirPermissao(req, context, "financeiro");
  if (!usuario) return;
  const pool = await getPool();
  const geral = ehGeral(usuario);

  if (req.method === "GET" && recurso === "relatorio-origem-destino") {
    const result = await pool.request().query(`
      SELECT r.*, b.Descricao AS bemDescricao, c.Nome AS congregacaoNome FROM ReceitasAcessorias r
      LEFT JOIN BensPatrimoniais b ON b.BemId = r.BemId
      LEFT JOIN Congregacoes c ON c.CongregacaoId = r.CongregacaoId WHERE r.CanceladaEm IS NULL ORDER BY r.DataRecebimento DESC
    `);
    const grupos = {};
    result.recordset.filter(r => auth.estaNoEscopo(usuario, r.congregacaoNome)).forEach(r => {
      const chave = r.bemDescricao || r.EventoDescricao || "Sem imóvel/evento vinculado";
      if (!grupos[chave]) grupos[chave] = { origemDestino: chave, totalArrecadado: 0, totalComprovado: 0, totalPendente: 0, lancamentos: 0 };
      const g = grupos[chave];
      g.totalArrecadado += Number(r.Valor);
      g.lancamentos += 1;
      if (r.SaidaId != null) g.totalComprovado += Number(r.Valor); else g.totalPendente += Number(r.Valor);
    });
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: Object.values(grupos) };
    return;
  }

  if (req.method === "GET" && !recurso) {
    const { bemId, tipo } = req.query || {};
    const request = pool.request();
    let where = "1=1";
    if (bemId) { request.input("bemId", sql.Int, bemId); where += " AND r.BemId = @bemId"; }
    if (tipo) { request.input("tipo", sql.NVarChar(30), tipo); where += " AND r.Tipo = @tipo"; }
    const result = await request.query(`
      SELECT r.*, b.Descricao AS bemDescricao, c.Nome AS congregacaoNome FROM ReceitasAcessorias r
      LEFT JOIN BensPatrimoniais b ON b.BemId = r.BemId
      LEFT JOIN Congregacoes c ON c.CongregacaoId = r.CongregacaoId
      WHERE ${where} ORDER BY r.DataRecebimento DESC
    `);
    const lista = result.recordset.filter(r => auth.estaNoEscopo(usuario, r.congregacaoNome)).map(linhaParaJson);
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: lista };
    return;
  }

  if (req.method === "POST" && !recurso) {
    let { congregacaoId } = req.body || {};
    const { tipo, bemId, eventoDescricao, valor, dataRecebimento, aplicacaoFinalisticaDescricao, saidaId } = req.body || {};
    if (!tipo || !valor || !dataRecebimento || !aplicacaoFinalisticaDescricao || !aplicacaoFinalisticaDescricao.trim()) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Campos obrigatórios: tipo, valor, dataRecebimento, aplicacaoFinalisticaDescricao (Súmula Vinculante 52 — toda receita acessória precisa declarar pra onde o valor é aplicado nas finalidades essenciais)." } };
      return;
    }
    if (!TIPOS.includes(tipo)) {
      context.res = { status: 400, body: { sucesso: false, mensagem: `Tipo inválido. Use um de: ${TIPOS.join(", ")}.` } };
      return;
    }
    if (Number(valor) <= 0) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "valor deve ser maior que zero." } };
      return;
    }
    if (congregacaoId) {
      const cong = await pool.request().input("id", sql.Int, congregacaoId).query(`SELECT Nome FROM Congregacoes WHERE CongregacaoId = @id`);
      if (cong.recordset.length === 0 || !auth.estaNoEscopo(usuario, cong.recordset[0].Nome)) {
        context.res = { status: 403, body: FORA_DO_ESCOPO };
        return;
      }
    } else if (!geral) {
      // só a Geral registra na sede (sem congregação): quem tem uma congregação só registra nela; quem tem várias escolhe
      const minhas = await congregacoesDoEscopo(pool, usuario);
      if (minhas.length !== 1) {
        context.res = { status: 400, body: { sucesso: false, mensagem: "Escolha a congregação da receita." } };
        return;
      }
      congregacaoId = minhas[0].id;
    }
    if (!geral && ((saidaId && !(await saidaNoAlcance(pool, usuario, saidaId))) || (bemId && !(await bemNoAlcance(pool, usuario, bemId))))) {
      context.res = { status: 403, body: FORA_DO_ESCOPO };
      return;
    }
    const criada = await pool.request()
      .input("cong", sql.Int, congregacaoId || null).input("tipo", sql.NVarChar(30), tipo).input("bemId", sql.Int, bemId || null)
      .input("evento", sql.NVarChar(300), eventoDescricao || null).input("valor", sql.Decimal(12, 2), valor)
      .input("data", sql.Date, dataRecebimento).input("aplicacao", sql.NVarChar(500), aplicacaoFinalisticaDescricao.trim())
      .input("saidaId", sql.Int, saidaId || null).input("por", sql.Int, usuario.membroId)
      .query(`INSERT INTO ReceitasAcessorias (CongregacaoId, Tipo, BemId, EventoDescricao, Valor, DataRecebimento, AplicacaoFinalisticaDescricao, SaidaId, RegistradoPor)
              OUTPUT INSERTED.ReceitaAcessoriaId VALUES (@cong, @tipo, @bemId, @evento, @valor, @data, @aplicacao, @saidaId, @por)`);
    await registrarAuditoria({
      tabela: "ReceitasAcessorias", registroId: criada.recordset[0].ReceitaAcessoriaId, acao: "Registrou receita acessória", usuarioId: usuario.membroId,
      dadosDepois: { tipo, bemId, valor, aplicacaoFinalisticaDescricao }
    });
    context.res = { status: 201, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Receita acessória registrada.", receitaAcessoriaId: criada.recordset[0].ReceitaAcessoriaId } };
    return;
  }

  if (req.method === "PUT" && !recurso) {
    const { id, saidaId } = req.body || {};
    if (!id || !saidaId) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Informe id e saidaId (a Saída que comprova a aplicação declarada)." } };
      return;
    }
    const numeroValido = geral || auth.idDeRota(id);
    const atual = numeroValido ? await pool.request().input("id", sql.Int, id).query(`SELECT * FROM ReceitasAcessorias WHERE ReceitaAcessoriaId = @id`) : { recordset: [] };
    // fora do alcance e inexistente: a mesma resposta
    if (atual.recordset.length === 0 || (!geral && !(await congregacaoNoEscopo(pool, usuario, atual.recordset[0].CongregacaoId)))) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Receita acessória não encontrada." } };
      return;
    }
    if (atual.recordset[0].CanceladaEm) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Esta receita acessória foi cancelada (a cobrança de origem foi estornada) — não há o que comprovar." } };
      return;
    }
    if (!geral && !(await saidaNoAlcance(pool, usuario, saidaId))) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Saída não encontrada." } };
      return;
    }
    // O estado vai no WHERE (não cancelada): se a conta de origem foi cancelada (e levou esta receita junto) entre a leitura acima e este UPDATE, nada é vinculado.
    const vinculou = await pool.request().input("id", sql.Int, id).input("saidaId", sql.Int, saidaId)
      .query(`UPDATE ReceitasAcessorias SET SaidaId = @saidaId WHERE ReceitaAcessoriaId = @id AND CanceladaEm IS NULL`);
    if (afetadas(vinculou) === 0) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Esta receita acessória mudou de situação (foi cancelada) enquanto você vinculava — atualize a lista." } };
      return;
    }
    await registrarAuditoria({
      tabela: "ReceitasAcessorias", registroId: Number(id), acao: "Vinculou comprovação de aplicação finalística", usuarioId: usuario.membroId,
      dadosDepois: { saidaId }
    });
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Comprovação vinculada." } };
  }
};
