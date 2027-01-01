// MinhaFrequencia (Painel Pessoal)
// Perfil (nome, matrícula, função, congregação, status), resumo (contagens +
// % de presença) e histórico do próprio membro em todas as sessões.
// Autenticação real (ligar isso à matrícula logada) fica para quando o painel
// pessoal se integrar ao sistema de membros/credenciais existente — por ora,
// consulta por matrícula digitada, igual ao check-in da Portaria.
const { getPool, sql } = require("../shared/db");
const auth = require("../shared/auth");
const { cadeiraComecou, hojeBrasilia } = require("../shared/dataBrasilia");
const { SEM_FIM, ocupantes, orgaosDosCargos } = require("../shared/cargosDaGeral");

module.exports = async function (context, req) {
  // fecho da v7.5 — a "autenticação real" que o comentário acima deixava para depois: exige sessão e só a matrícula da própria sessão.
  const matricula = context.bindingData.matricula;
  if (!auth.exigirTitular(req, context, matricula)) return;

  const pool = await getPool();
  const membroResult = await pool.request().input("mat", sql.Int, matricula).query(`
    SELECT m.MembroId AS membroId, m.Nome AS nome, COALESCE(cm.Nome, m.Funcao) AS funcao, m.CongregacaoId AS congregacaoId,
           c.Nome AS congregacao, m.Status AS status
    FROM MembroReferencia m
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    LEFT JOIN CargosMinisteriais cm ON cm.Sigla = m.CargoMinisterial
    WHERE m.MembroId = @mat`);
  const membro = membroResult.recordset[0];
  if (!membro) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Matrícula não encontrada." } };
    return;
  }

  const assentosResult = await pool.request().input("mat", sql.Int, matricula).query(`
    SELECT o.Nome AS orgao, o.Sigla AS orgaoSigla, a.TipoAssento AS tipoAssento, a.CargoOuFuncao AS cargoOuFuncao,
           CONVERT(varchar(10), a.DataInicio, 120) AS dataInicio, CONVERT(varchar(10), a.DataTerminoPrevisao, 120) AS dataTerminoPrevisao,
           CAST(CASE WHEN ${cadeiraComecou("a")} THEN 0 ELSE 1 END AS BIT) AS aComecar   -- #295: a tela diz "a partir de"
    FROM Assentos a JOIN Orgaos o ON o.OrgaoId = a.OrgaoId
    WHERE a.MembroId = @mat AND a.DataFim IS NULL
    ORDER BY o.Nome`);
  // #227 — e os cargos da Diretoria e do Conselho Fiscal postos na Estrutura. O mesmo cargo nos dois lugares aparece uma vez; a cadeira já vencida de quem foi
  // reeleito dá lugar ao cargo novo.
  const hoje = hojeBrasilia();
  const vencida = (a) => !!a.dataTerminoPrevisao && a.dataTerminoPrevisao < hoje;
  const postos = (await ocupantes(() => pool.request(), { ate: SEM_FIM })).filter((p) => p.membroId === Number(matricula)
    && !assentosResult.recordset.some((a) => a.orgaoSigla === p.orgao && a.cargoOuFuncao === p.cadeira && !vencida(a)));
  const assentos = assentosResult.recordset.filter((a) => !(vencida(a) && postos.some((p) => p.orgao === a.orgaoSigla)));
  const orgaos = postos.length ? await orgaosDosCargos(() => pool.request()) : new Map();
  const daEstrutura = postos.filter((p) => orgaos.has(p.orgao)).map((p) => ({ orgao: orgaos.get(p.orgao).nome, orgaoSigla: p.orgao, tipoAssento: "FUNCAO", cargoOuFuncao: p.cadeira,
    dataInicio: p.inicio, aComecar: p.inicio > hoje }));

  const historicoResult = await pool.request().input("mat", sql.Int, matricula).query(`
    SELECT s.SessaoId AS sessaoId, s.Descricao AS descricao, CONVERT(varchar(10), s.DataSessao, 120) AS dataSessao,
           p.Presente AS presente, p.FaltaJustificada AS faltaJustificada, p.MotivoJustificativa AS motivoJustificativa,
           p.JustificativaPendente AS justificativaPendente,
           -- v8.1 — reunião da CLI pede o catálogo do Regimento Art. 149 §2º no pedido de justificativa
           CASE WHEN o.Sigla = 'CLI' THEN 1 ELSE 0 END AS ehCLI, s.TipoSessao AS tipoSessao, p.PendenteCodigo AS pendenteCodigo
    FROM Presencas p
    JOIN Sessoes s ON s.SessaoId = p.SessaoId
    LEFT JOIN Orgaos o ON o.OrgaoId = s.OrgaoId
    WHERE p.MembroId = @mat
    ORDER BY s.DataSessao DESC`);
  const historico = historicoResult.recordset;

  const totalReunioes = historico.length;
  const totalPresencas = historico.filter(h => h.presente).length;
  const totalFaltas = historico.filter(h => !h.presente).length;
  const totalJustificadas = historico.filter(h => !h.presente && h.faltaJustificada).length;
  const resumo = {
    totalReunioes,
    totalPresencas,
    totalFaltas,
    totalJustificadas,
    percentualPresenca: totalReunioes > 0 ? Math.round((totalPresencas / totalReunioes) * 100) : null
  };

  context.res = {
    status: 200,
    headers: { "Content-Type": "application/json" },
    body: { sucesso: true, membro, resumo, historico, assentos: assentos.concat(daEstrutura) }
  };
};
