// GestaoComissoes (v2.4; v4.8 segunda parte generaliza pra PMO)
// Comissões Permanentes (Regimento, Art. 19-23) — CFO e CEP são calculadas
// (shared/comissoes.js), CCJ é a única com cadastro manual (eleita pelo
// Plenário, Art. 19, I — máximo 3 membros ativos). PMO (Comissão de
// Acompanhamento de Projetos / PMO Eclesiástico, Art. 30, monitora o PDQ)
// reaproveita o mesmo cadastro manual — mesma tabela ComissaoMembros, só
// muda a sigla e o limite de membros (sem tabela nova por comissão).
// GET  /api/comissoes                      -> { CCJ: [...], CFO: [...], CEP: [...], PMO: [...] }
// POST /api/comissoes/{ccj|pmo}                  -> body: { membroId }
// POST /api/comissoes/{ccj|pmo}/{id}/encerrar    -> body: { motivoEncerramento }  (obrigatório desde a volta 10, até 200 caracteres)
// ESCOPO: a composição de comissão (CCJ, PMO) é INSTITUCIONAL e dá o direito de emitir parecer sobre projeto da igreja inteira (GestaoProjetos). Adicionar e encerrar
// membro é só do nível GERAL (papel Global com escopo "TODAS"); "pessoas"/"financeiro" também são do Dirigente, do Pastor de Área e dos Tesoureiros locais. Ler a composição
// (GET) segue para quem tem as permissões de hoje.
const auth = require("../shared/auth");
const { exigirGeral } = require("../shared/escopoRotas");
const { registrarAuditoria } = require("../shared/auditoria");
const { getPool, sql } = require("../shared/db");
const { desfazerTransacao } = require("../shared/transacao");
const { composicaoCFO, composicaoCEP, composicaoCCJ, composicaoPorSiglaEleita, composicaoCDER, composicaoCME } = require("../shared/comissoes");
const { comConflito } = require("../shared/violacaoUnica");
const { composicaoCLI } = require("../shared/universo");
const { recusaDeCadeira } = require("../shared/estatuto");
const { reitorAtual } = require("../shared/afmDb");
const { hojeBrasilia } = require("../shared/dataBrasilia");
const { obterTrava } = require("../shared/financeiroSeguro");

// Limite de membros ativos por comissão de cadastro manual — CCJ é eleita
// pelo Plenário com número fixo (Art. 19, I); PMO não tem número fixo no
// Regimento, um teto prático evita uma comissão inchada sem propósito.
// v8.1 — CDER: 2 mestres de teologia da CLI (Art. 22, I), além do Reitor (calculado).
const LIMITES_COMISSAO_MANUAL = { CCJ: 3, PMO: 9, CDER: 2 };

async function idsDaCLI(pool) {
  const orgao = (await pool.request().query(`SELECT OrgaoId FROM Orgaos WHERE Sigla = 'CLI'`)).recordset[0];
  if (!orgao) return new Set();
  return new Set((await composicaoCLI(pool, orgao.OrgaoId)).map(m => Number(m.membroId)));
}

// A mesma pessoa ativa duas vezes na mesma comissão também é recusada pelo banco (índice UX_ComissaoMembros_Ativo, migração 127): dois pedidos ao mesmo tempo furam a conferência
// "já está na comissão", e o perdedor recebe o 409 em vez de um 500.
module.exports = comConflito(async function (context, req) {
  // O Azure entrega um segmento numérico da URL (/comissoes/1) como número: sem String(), .toUpperCase() estoura e a resposta vira 500.
  const sigla = String(context.bindingData.sigla || "").toUpperCase();
  const id = context.bindingData.id;
  const acao = context.bindingData.acao;
  const pool = await getPool();

  if (req.method === "GET" && !sigla) {
    const usuario = auth.exigirAlgumaPermissao(req, context, ["reunioes", "assembleia", "cli"]);
    if (!usuario) return;
    const [ccj, cfo, cep, pmo] = await Promise.all([composicaoCCJ(pool), composicaoCFO(pool), composicaoCEP(pool), composicaoPorSiglaEleita(pool, "PMO")]);
    const cder = await composicaoCDER(pool, hojeBrasilia(), await idsDaCLI(pool));
    // v9.2 — CME (Art. 23): calculada (o Secretário de Missões e os Pastores de Área); o e-mail, que a composição traz para os avisos, não sai daqui.
    const cme = (await composicaoCME(pool)).map((m) => ({ membroId: m.membroId, nome: m.nome, cargoOuFuncao: m.cargoOuFuncao, origemSigla: m.origemSigla }));
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { CCJ: ccj, CFO: cfo, CEP: cep, PMO: pmo, CDER: cder, CME: cme } };
    return;
  }

  if (!LIMITES_COMISSAO_MANUAL[sigla]) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Só CCJ, PMO e os mestres da CDER têm cadastro manual — CFO e CEP são calculadas." } };
    return;
  }
  const limite = LIMITES_COMISSAO_MANUAL[sigla];

  const usuario = exigirGeral(req, context, sigla === "PMO" ? "financeiro" : "pessoas");
  if (!usuario) return;

  if (req.method === "POST" && id && acao === "encerrar") {
    // volta 10 (importante 2 do portão v9, decisão do coordenador): encerrar pede o motivo, para todos e em todos os botões; vazio ou só espaços: recusa. O
    // motivo vai sem os espaços das pontas para a vaga e para a trilha.
    const corpoEnc = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const motivoEncerramento = typeof corpoEnc.motivoEncerramento === "string" ? corpoEnc.motivoEncerramento.trim() : "";
    if (!motivoEncerramento || motivoEncerramento.length > 200) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Informe o motivo do encerramento (até 200 caracteres)." } };
      return;
    }
    const comissaoMembroId = auth.idDeRota(id);
    const antes = comissaoMembroId
      ? await pool.request().input("id", sql.Int, comissaoMembroId).input("sigla", sql.NVarChar(10), sigla).query(`SELECT * FROM ComissaoMembros WHERE ComissaoMembroId = @id AND Sigla = @sigla`)
      : { recordset: [] };
    if (!antes.recordset[0]) {
      context.res = { status: 200, body: { sucesso: false, mensagem: `Membro da ${sigla} não encontrado.` } };
      return;
    }
    if (antes.recordset[0].DataFim) {
      context.res = { status: 200, body: { sucesso: false, mensagem: `Esse membro já saiu da ${sigla}.` } };
      return;
    }
    await pool.request().input("id", sql.Int, comissaoMembroId).input("motivo", sql.NVarChar(200), motivoEncerramento)
      .query(`UPDATE ComissaoMembros SET DataFim = CAST(SYSUTCDATETIME() AS DATE), MotivoEncerramento = @motivo WHERE ComissaoMembroId = @id AND DataFim IS NULL`);
    await registrarAuditoria({
      tabela: "ComissaoMembros", registroId: comissaoMembroId, acao: `Encerrou membro da ${sigla}`, usuarioId: usuario.membroId,
      dadosAntes: antes.recordset[0], dadosDepois: { motivoEncerramento }
    });
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: `✅ Membro removido da ${sigla}.` } };
    return;
  }

  if (req.method === "POST" && !id) {
    const { membroId: membroIdBruto } = req.body || {};
    if (!membroIdBruto) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Informe a matrícula." } };
      return;
    }
    // A matrícula só vale na forma canônica de número (auth.idDeRota); o malformado cai na mesma resposta de "não encontrada".
    const membroId = auth.idDeRota(membroIdBruto);
    const membro = membroId
      ? await pool.request().input("id", sql.Int, membroId).query(`SELECT MembroId, SituacaoMembro FROM MembroReferencia WHERE MembroId = @id`)
      : { recordset: [] };
    if (membro.recordset.length === 0) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Matrícula não encontrada." } };
      return;
    }
    // a comissão também é órgão: o congregado e quem está em arrolamento não têm vaga nela (decisão dele de 25/11/2026)
    const semCadeira = recusaDeCadeira(membro.recordset[0].SituacaoMembro);
    if (semCadeira) {
      context.res = { status: 200, body: { sucesso: false, mensagem: semCadeira } };
      return;
    }
    // v8.1 — CDER (Art. 22): os 2 mestres são "da CLI" (precisam compor a CLI hoje), com a titulação registrada; o Reitor entra calculado, não por aqui.
    let qualificacao = null;
    if (sigla === "CDER") {
      const q = typeof (req.body || {}).qualificacao === "string" ? req.body.qualificacao.trim() : "";
      if (q.length < 5 || q.length > 150) {
        context.res = { status: 400, body: { sucesso: false, mensagem: "Informe a titulação em teologia do mestre (5 a 150 caracteres)." } };
        return;
      }
      if (!(await idsDaCLI(pool)).has(Number(membroId))) {
        context.res = { status: 200, body: { sucesso: false, mensagem: "A CDER é formada por mestres de teologia DA CLI (Regimento, Art. 22): esta pessoa não compõe a CLI hoje." } };
        return;
      }
      const { reitor } = await reitorAtual(() => pool.request(), hojeBrasilia());
      if (reitor && Number(reitor.membroId) === Number(membroId)) {
        context.res = { status: 200, body: { sucesso: false, mensagem: "O Reitor já integra a CDER pelo cargo: escolha outro mestre." } };
        return;
      }
      qualificacao = q;
    }
    const ativos = sigla === "CCJ" ? await composicaoCCJ(pool) : await composicaoPorSiglaEleita(pool, sigla);
    if (ativos.some(m => m.membroId === Number(membroId))) {
      context.res = { status: 200, body: { sucesso: false, mensagem: `Essa pessoa já está na ${sigla}.` } };
      return;
    }
    if (ativos.length >= limite) {
      context.res = { status: 200, body: { sucesso: false, mensagem: `A ${sigla} já tem ${limite} membros ativos — encerre um antes de adicionar outro.` } };
      return;
    }

    // v8.1 (e2e-49): quatro inclusões ao mesmo tempo passavam todas pela conferência acima e a comissão ficava acima do limite. A contagem é refeita e a gravação feita sob a
    // trava da comissão (sp_getapplock), numa transação: a 2ª inclusão simultânea já vê a 1ª.
    const transacao = new sql.Transaction(pool);
    await transacao.begin();
    let comissaoMembroId;
    try {
      if (!(await obterTrava(() => new sql.Request(transacao), `comissao_${sigla}`))) {
        await desfazerTransacao(transacao);
        context.res = { status: 409, body: { sucesso: false, mensagem: "Outra inclusão nesta comissão está em andamento. Tente de novo." } };
        return;
      }
      const contagem = await new sql.Request(transacao).input("sigla", sql.NVarChar(10), sigla)
        .query(`SELECT COUNT(*) AS n FROM ComissaoMembros WHERE Sigla = @sigla AND DataFim IS NULL`);
      const agora = Number(((contagem.recordset || [])[0] || {}).n) || 0;
      if (agora >= limite) {
        await desfazerTransacao(transacao);
        context.res = { status: 200, body: { sucesso: false, mensagem: `A ${sigla} já tem ${limite} membros ativos — encerre um antes de adicionar outro.` } };
        return;
      }
      const result = await new sql.Request(transacao).input("sigla", sql.NVarChar(10), sigla).input("membroId", sql.Int, membroId).input("qualificacao", sql.NVarChar(150), qualificacao)
        .input("hoje", sql.Date, hojeBrasilia())   // o padrão da coluna é o dia em UTC: depois das 21h, seria o de amanhã
        .query(`INSERT INTO ComissaoMembros (Sigla, MembroId, Qualificacao, DataInicio) OUTPUT INSERTED.ComissaoMembroId VALUES (@sigla, @membroId, @qualificacao, @hoje)`);
      comissaoMembroId = result.recordset[0].ComissaoMembroId;
      await transacao.commit();
    } catch (e) {
      await desfazerTransacao(transacao);
      throw e;
    }

    await registrarAuditoria({
      tabela: "ComissaoMembros", registroId: comissaoMembroId, acao: `Adicionou membro à ${sigla}`,
      usuarioId: usuario.membroId, dadosDepois: { membroId, qualificacao }
    });

    context.res = { status: 201, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: `✅ Membro adicionado à ${sigla}.` } };
    return;
  }

  context.res = { status: 405, body: { sucesso: false, mensagem: "Método/rota não suportado." } };
}, (_erro, context) => `Essa pessoa já está na ${String(context.bindingData.sigla || "comissão").toUpperCase()}.`);
