// GestaoRateioGeral (v4.10, fundação)
// O "malote": controle interno dos repasses de 60% que a Tesouraria Geral
// já liberou (v4.1.3) mas ainda não dividiu entre Convenção, Prebenda
// Pastoral, Fundo PDQ e Tesouro Geral (RateioGeralDestinos, configurável).
// Cada congregação reporta em ritmo próprio — semanal, mensal, às vezes
// atrasada vários meses — então o malote vai acumulando repasses
// liberados de fechamentos de meses diferentes, de congregações
// diferentes, até a Tesouraria Geral fechar o Rateio Geral do mês
// (mesmo espírito do fechamento local, um nível acima). Regra de ouro:
// um repasse (FechamentoTesouraria) só entra em UM Rateio Geral — nunca
// dois (UNIQUE em RateioGeralItens.FechamentoId, trava física, não só
// checagem de aplicação) — "o que já foi rateado não pode misturar com o
// que ainda não foi".
// GET  /api/rateio-geral -> lista dos rateios já fechados
// GET  /api/rateio-geral/pendentes -> preview do malote acumulado (ainda não fechado)
// GET  /api/rateio-geral/{id} -> detalhe de um rateio fechado (itens + valores por destino)
// POST /api/rateio-geral -> { mesReferencia? } fecha o rateio com tudo que está pendente
// O Rateio Geral inteiro (leitura e fechamento) é matéria da Tesouraria Geral — só o nível GERAL (papel Global com escopo de todas as
// congregações): o malote lista o repasse de TODAS as congregações, então um tesoureiro local não lê nem os GET.
const { exigirGeral } = require("../shared/escopoRotas");
const { registrarAuditoria } = require("../shared/auditoria");
const { getPool, sql } = require("../shared/db");
const { desfazerTransacao } = require("../shared/transacao");
const { round2 } = require("../shared/tesouraria");
const { mesReferenciaValido, idOpcional, obterTrava } = require("../shared/financeiroSeguro");
const { REPASSE_DO_DISTRITO } = require("../shared/distritos");
const { ordemPorNumero } = require("../shared/ordemCongregacoes");

// v9.3 — o repasse das congregações de um Distrito ativo por decreto da CLI, nos meses do período dele, é do Distrito (Regimento Art. 126-N, I: ele retém 100% e
// repassa só o Dízimo Institucional): não entra no malote da Sede.
async function buscarPendentes(executor) {
  const result = await executor().query(`
    SELECT f.FechamentoId AS fechamentoId, f.CongregacaoId AS congregacaoId, c.Nome AS congregacaoNome,
           f.MesReferencia AS mesReferencia, f.ValorRepasseGeral AS valor,
           CONVERT(varchar(10), f.DataRepasse, 120) AS dataRepasse,
           DATEDIFF(MONTH, CAST(f.MesReferencia + '-01' AS DATE), CAST(SYSUTCDATETIME() AS DATE)) AS mesesAtraso
    FROM FechamentosTesouraria f
    JOIN Congregacoes c ON c.CongregacaoId = f.CongregacaoId
    WHERE f.Status = 'REPASSADO'
      AND NOT EXISTS (SELECT 1 FROM RateioGeralItens ri WHERE ri.FechamentoId = f.FechamentoId)
      AND NOT ${REPASSE_DO_DISTRITO("f", "c")}
    ORDER BY f.MesReferencia, ${ordemPorNumero("c")}
  `);
  return result.recordset;
}

module.exports = async function (context, req) {
  const usuario = exigirGeral(req, context, "financeiro");
  if (!usuario) return;
  const idBruto = context.bindingData.id;
  const pendentes = idBruto === "pendentes";
  const rota = pendentes ? { presente: true, id: null } : idOpcional(idBruto);
  const id = rota.id;
  const pool = await getPool();

  if (req.method === "GET" && pendentes) {
    const itens = await buscarPendentes(() => pool.request());
    const totalBase = round2(itens.reduce((soma, i) => soma + Number(i.valor), 0));
    const destinos = await pool.request().query(`SELECT * FROM RateioGeralDestinos WHERE Ativo = 1 ORDER BY DestinoId`);
    const previsao = destinos.recordset.map(d => ({ codigo: d.Codigo, nome: d.Nome, percentual: d.Percentual, valor: round2(totalBase * Number(d.Percentual) / 100) }));
    const valorTesouroGeral = round2(totalBase - previsao.reduce((soma, p) => soma + p.valor, 0));
    context.res = {
      status: 200, headers: { "Content-Type": "application/json" },
      body: { totalItens: itens.length, totalBase, previsaoDestinos: previsao, previsaoTesouroGeral: valorTesouroGeral, itens }
    };
    return;
  }

  if (req.method === "GET" && !rota.presente) {
    const result = await pool.request().query(`
      SELECT RateioGeralId AS rateioGeralId, MesReferencia AS mesReferencia, TotalBase AS totalBase,
             ValorTesouroGeral AS valorTesouroGeral, TotalItens AS totalItens, CONVERT(varchar(33), FechadoEm, 126) AS fechadoEm
      FROM RateiosGerais ORDER BY RateioGeralId DESC
    `);
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: result.recordset };
    return;
  }

  if (req.method === "GET" && rota.presente) {
    if (!id) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Rateio Geral não encontrado." } };
      return;
    }
    const rateio = await pool.request().input("id", sql.Int, id).query(`SELECT * FROM RateiosGerais WHERE RateioGeralId = @id`);
    if (rateio.recordset.length === 0) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Rateio Geral não encontrado." } };
      return;
    }
    const valores = await pool.request().input("id", sql.Int, id).query(`SELECT DestinoCodigo AS destinoCodigo, DestinoNome AS destinoNome, Percentual AS percentual, Valor AS valor FROM RateioGeralValores WHERE RateioGeralId = @id`);
    const itens = await pool.request().input("id", sql.Int, id).query(`
      SELECT ri.FechamentoId AS fechamentoId, c.Nome AS congregacaoNome, ri.MesReferenciaCongregacao AS mesReferenciaCongregacao, ri.Valor AS valor
      FROM RateioGeralItens ri JOIN Congregacoes c ON c.CongregacaoId = ri.CongregacaoId
      WHERE ri.RateioGeralId = @id ORDER BY ${ordemPorNumero("c")}
    `);
    const r = rateio.recordset[0];
    context.res = {
      status: 200, headers: { "Content-Type": "application/json" },
      body: {
        rateioGeralId: r.RateioGeralId, mesReferencia: r.MesReferencia, totalBase: r.TotalBase,
        valorTesouroGeral: r.ValorTesouroGeral, totalItens: r.TotalItens,
        valores: valores.recordset, itens: itens.recordset
      }
    };
    return;
  }

  if (req.method === "POST") {
    const hoje = new Date();
    const mesReferencia = (req.body && req.body.mesReferencia) || `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
    if (!mesReferenciaValido(mesReferencia)) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "mesReferencia deve estar no formato AAAA-MM." } };
      return;
    }

    // Tudo dentro de UMA transação — ou fecha por completo (rateio + valores
    // por destino + todos os itens do malote), ou não fecha nada. sp_getapplock
    // serializa fechamentos concorrentes (dois cliques quase juntos não podem
    // gerar dois rateios disputando os mesmos repasses pendentes) — sem isso,
    // a UNIQUE em RateioGeralItens.FechamentoId ainda impediria duplicar um
    // repasse em dois rateios, mas deixaria pra trás um RateioGeralId "quebrado"
    // (criado, mas com itens faltando) se a segunda chamada topasse com a
    // trava no meio do caminho.
    const transaction = new sql.Transaction(pool);
    const r = () => new sql.Request(transaction);
    await transaction.begin();
    try {
      // O resultado do sp_getapplock é conferido: espera esgotada (negativo) não segue como se tivesse travado.
      if (!(await obterTrava(r, "RateioGeral"))) {
        await desfazerTransacao(transaction);
        context.res = { status: 409, body: { sucesso: false, mensagem: "Já existe um fechamento de Rateio Geral em andamento — aguarde e confira o resultado antes de tentar de novo." } };
        return;
      }

      const itens = await buscarPendentes(r);
      if (itens.length === 0) {
        await desfazerTransacao(transaction);
        context.res = { status: 200, body: { sucesso: false, mensagem: "Nada pendente no malote — todos os repasses liberados já foram rateados." } };
        return;
      }
      const totalBase = round2(itens.reduce((soma, i) => soma + Number(i.valor), 0));
      const destinos = await r().query(`SELECT * FROM RateioGeralDestinos WHERE Ativo = 1 ORDER BY DestinoId`);

      const criado = await r()
        .input("mesReferencia", sql.Char(7), mesReferencia).input("totalBase", sql.Decimal(12, 2), totalBase)
        .input("totalItens", sql.Int, itens.length).input("fechadoPor", sql.Int, usuario.membroId)
        .query(`INSERT INTO RateiosGerais (MesReferencia, TotalBase, ValorTesouroGeral, TotalItens, FechadoPor)
                OUTPUT INSERTED.RateioGeralId VALUES (@mesReferencia, @totalBase, 0, @totalItens, @fechadoPor)`);
      const rateioGeralId = criado.recordset[0].RateioGeralId;

      let somaDestinos = 0;
      const valoresPorDestino = [];
      for (const d of destinos.recordset) {
        const valor = round2(totalBase * Number(d.Percentual) / 100);
        somaDestinos = round2(somaDestinos + valor);
        valoresPorDestino.push({ codigo: d.Codigo, nome: d.Nome, percentual: d.Percentual, valor });
        await r().input("rateioGeralId", sql.Int, rateioGeralId).input("destinoCodigo", sql.NVarChar(30), d.Codigo)
          .input("destinoNome", sql.NVarChar(150), d.Nome).input("percentual", sql.Decimal(5, 2), d.Percentual).input("valor", sql.Decimal(12, 2), valor)
          .query(`INSERT INTO RateioGeralValores (RateioGeralId, DestinoCodigo, DestinoNome, Percentual, Valor) VALUES (@rateioGeralId, @destinoCodigo, @destinoNome, @percentual, @valor)`);
      }
      const valorTesouroGeral = round2(totalBase - somaDestinos);
      await r().input("id", sql.Int, rateioGeralId).input("valor", sql.Decimal(12, 2), valorTesouroGeral)
        .query(`UPDATE RateiosGerais SET ValorTesouroGeral = @valor WHERE RateioGeralId = @id`);

      for (const item of itens) {
        await r().input("rateioGeralId", sql.Int, rateioGeralId).input("fechamentoId", sql.Int, item.fechamentoId)
          .input("congregacaoId", sql.Int, item.congregacaoId).input("mesReferenciaCongregacao", sql.Char(7), item.mesReferencia)
          .input("valor", sql.Decimal(12, 2), item.valor)
          .query(`INSERT INTO RateioGeralItens (RateioGeralId, FechamentoId, CongregacaoId, MesReferenciaCongregacao, Valor)
                  VALUES (@rateioGeralId, @fechamentoId, @congregacaoId, @mesReferenciaCongregacao, @valor)`);
      }

      await transaction.commit();

      await registrarAuditoria({
        tabela: "RateiosGerais", registroId: rateioGeralId, acao: "Fechou Rateio Geral (malote)", usuarioId: usuario.membroId,
        dadosDepois: { mesReferencia, totalBase, totalItens: itens.length, valoresPorDestino, valorTesouroGeral }
      });
      context.res = {
        status: 201, headers: { "Content-Type": "application/json" },
        body: {
          sucesso: true,
          mensagem: `✅ Rateio Geral de ${mesReferencia} fechado — ${itens.length} repasse(s) de ${new Set(itens.map(i => i.congregacaoId)).size} congregação(ões), total R$ ${totalBase.toFixed(2)}.`,
          rateioGeralId, totalBase, valoresPorDestino, valorTesouroGeral
        }
      };
    } catch (erro) {
      await desfazerTransacao(transaction);
      context.log.error("Falha ao fechar Rateio Geral:", erro.message);
      context.res = { status: 500, body: { sucesso: false, mensagem: "Falha ao fechar o Rateio Geral — nada foi alterado. Avise a equipe técnica." } };
    }
    return;
  }
};
