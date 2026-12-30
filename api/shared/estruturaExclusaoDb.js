// shared/estruturaExclusaoDb.js — excluir a congregação desativada e vazia, e trazê-la de volta (issue #333, 30/12/2026). As regras puras em
// shared/estruturaExclusao.js; a rota em api/EstruturaIgrejas (só a Geral, com a senha de quem faz).
//
// A TRAVA: a exclusão marca a congregação PRIMEIRO e confere depois, na mesma transação; com alguma coisa, tudo se desfaz. Dois pedidos ao mesmo tempo: o
// segundo espera e recebe "já foi excluída". A conferência lê com trava (REPEATABLE READ): o banco usa a leitura por versão (RCSI), que não veria a pessoa
// que está sendo gravada naquele instante; assim ela espera e vê. Quem grava pessoa ou cargo trava a congregação antes (X.congregacaoExcluida).
// A NUMERAÇÃO desce na mesma transação (as outras descem um número, sem buraco), e por isso toda exclusão entra primeiro na fila da numeração: duas ao mesmo
// tempo, mesmo de congregações diferentes, valem uma depois da outra. Quem volta entra no fim da lista.
// A IMPORTAÇÃO da planilha e a exclusão (ou a volta) nunca andam juntas: a trava dela vem antes de todas (shared/travaImportacao.js).
// Nada se apaga. Cai só a sessão de quem tem no alcance a que saiu ou uma que mudou de nome (o bilhete leva os nomes); a Geral e os membros continuam.
const auth = require("./auth");
const { sql } = require("./db");
const R = require("./estruturaIgrejas");
const X = require("./estruturaExclusao");
const { naTransacao, recusa, NAO_ACHOU } = require("./estruturaMapaDb");
const { numerosOcupados } = require("./estruturaIgrejasDb");
const { CEDE, GUARDA_NUMERO, descerNumeracao, gravarNumeros, derrubarQuemAlcanca, mudouDeNome } = require("./estruturaNumeracaoDb");
const { confirmarCredencial, respostaDaRecusa } = require("./credencialPessoa");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { criarDaCongregacao } = require("./finCentrosDb");
const { importacaoEmAndamento, IMPORTANDO } = require("./travaImportacao");

const OCUPADA = "Alguém está gravando nesta congregação agora mesmo. Tente de novo.";
const disputou = (e) => !!e && (e.number === 1205 || e.number === 1222);   // o impasse e a espera longa demais: nada foi gravado
const violouUnicidade = (e) => !!e && (e.number === 2601 || e.number === 2627);
const A_SEDE = "A Sede não se exclui.";
const MUDOU = "A numeração mudou agora mesmo. Tente de novo.";

// uma consulta só, com uma conta por grupo (as tabelas e os filtros são os de X.GRUPOS, escritos no código: nada vem do pedido)
const CONTAS = `SELECT ${X.GRUPOS.map((g) => [
  ...g.fontes.map(([tabela, coluna, filtro]) => `SELECT COUNT(*) FROM ${tabela} WHERE ${coluna} = @c${filtro ? ` AND ${filtro}` : ""}`), ...(g.extras || [])
].map((s) => `(${s})`).join(" + ") + ` AS ${g.chave}`).join(",\n  ")}`;
// o SET num lote com parâmetros vale só naquele lote (veja shared/transacaoCurta.js)
const COM_TRAVA = CEDE + "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ; SET LOCK_TIMEOUT 8000;\n";
const oQueTem = async (rq, id, hoje, { travar = false } = {}) =>
  X.oQueTem((await rq().input("c", sql.Int, id).input("hoje", sql.Date, hoje).query(`${travar ? COM_TRAVA : ""}${CONTAS}`)).recordset[0]);

const lugarDe = (c) => ({ id: c.CongregacaoId, nome: c.Nome, numero: R.numeroDaCongregacao({ numero: c.Numero, nome: c.Nome }), slug: c.Slug });

// ---------- a tela: a congregação e o que ela ainda tem ----------
async function formExcluir(pool, idRota, hoje) {
  const id = auth.idDeRota(idRota);
  if (!id) return NAO_ACHOU;
  const rq = () => pool.request();
  const todas = (await rq().query(`SELECT c.CongregacaoId, c.Nome, c.Numero, c.Slug, c.Ativa, CASE WHEN ${GUARDA_NUMERO} THEN 1 ELSE 0 END AS Guarda, a.Nome AS AreaNome
    FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.ExcluidaEm IS NULL`)).recordset;
  const fechadas = new Set(todas.filter((x) => !x.Ativa).map((x) => x.CongregacaoId));
  const c = todas.find((x) => x.CongregacaoId === id);
  if (!c) return NAO_ACHOU;
  const curta = (x) => ({ id: x.CongregacaoId, nome: x.Nome, numero: x.Numero === null ? null : Number(x.Numero) });
  return { hoje, congregacao: { id, nome: c.Nome, numero: c.Numero === null ? null : Number(c.Numero), area: c.AreaNome || null, fechada: !c.Ativa }, sede: X.ehSede(lugarDe(c)),
    tem: await oQueTem(rq, id, hoje),
    // o antes e o depois de cada uma que desce (a fechada guarda o número dela, e desce junto)
    numeracao: R.renumeracao(todas.filter((x) => x !== c && x.Guarda).map(curta), curta(c))
      .map((x) => ({ id: x.id, nome: R.nomeSemNumero(x.nome), de: x.de, para: x.para, fechada: fechadas.has(x.id) })) };
}

async function excluir(pool, visao, idRota, corpo, hoje) {
  const id = auth.idDeRota(idRota);
  if (!id) return NAO_ACHOU;
  const conferida = await confirmarCredencial(pool, visao.membroId, corpo.senha);
  if (!conferida.ok) return { erro: respostaDaRecusa(conferida.motivo) };
  const feito = naTransacao(pool, async (t) => {
    const rq = () => new sql.Request(t);
    if (await importacaoEmAndamento(rq)) return recusa(409, IMPORTANDO);
    await numerosOcupados(rq, { travar: true, cede: CEDE });   // a fila da numeração
    const c = (await rq().input("id", sql.Int, id).input("hoje", sql.Date, hoje).input("por", sql.Int, visao.membroId).query(`${CEDE}
      UPDATE Congregacoes SET Ativa = 0, ExcluidaEm = @hoje, ExcluidaPor = @por, FechadaEm = NULL, JuntadaAId = NULL WHERE CongregacaoId = @id AND ExcluidaEm IS NULL;
      DECLARE @agora INT = @@ROWCOUNT;
      SELECT CongregacaoId, Nome, Numero, Slug, AreaId, ExcluidaEm, @agora AS Agora FROM Congregacoes WHERE CongregacaoId = @id`)).recordset[0];
    if (!c) return NAO_ACHOU;
    if (!c.Agora) return recusa(409, `${c.Nome} já foi excluída.`);
    if (X.ehSede(lugarDe(c))) return recusa(409, A_SEDE);
    const tem = await oQueTem(rq, id, hoje, { travar: true });
    if (tem.length) return recusa(409, `${c.Nome} ainda tem ${X.frase(tem)}. Só dá para excluir a congregação vazia.`, { tem });
    // o que o sistema criou sozinho para ela: o órgão e o centro de custo desligam; a área e o número de agora ficam para o passado
    await rq().input("id", sql.Int, id).input("hoje", sql.Date, hoje).query(`
      UPDATE OrgaosLocais SET Ativo = 0 WHERE Nivel = 1 AND ReferenciaId = @id AND Ativo = 1;
      UPDATE FinCentrosCusto SET Ativo = 0 WHERE Tipo = 'CONGREGACAO' AND CongregacaoId = @id;
      UPDATE VinculoCongregacaoArea SET DataFim = CASE WHEN DataInicio > @hoje THEN DataInicio ELSE @hoje END WHERE CongregacaoId = @id AND DataFim IS NULL;
      UPDATE EstruturaNumeroPeriodos SET Ate = CASE WHEN Desde > @hoje THEN Desde ELSE @hoje END WHERE CongregacaoId = @id AND Ate IS NULL;`);
    const desceram = await descerNumeracao(rq, id, R.somaDias(hoje, -1));   // o número novo vale desde hoje
    if (desceram.length) {
      await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: id, acao: "NUMERACAO_DESCEU", usuarioId: visao.membroId,
        dadosDepois: { excluida: c.Nome, saiu: lugarDe(c).numero, desde: hoje, desceram: desceram.length, nomes: desceram.map((x) => [x.id, x.nome, x.nomeNovo]) } });
    }
    await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: id, acao: "CONGREGACAO_EXCLUIDA", usuarioId: visao.membroId,
      dadosAntes: { nome: c.Nome, numero: c.Numero, areaId: c.AreaId || null }, dadosDepois: { excluidaEm: hoje, via: conferida.via } });
    await derrubarQuemAlcanca(rq, [id, ...mudouDeNome(desceram)], { exceto: visao.sid });
    return { status: 200, body: { sucesso: true, congregacao: c.Nome, desceram: desceram.length } };
  });
  return feito.catch((e) => { if (disputou(e)) return recusa(409, OCUPADA); throw e; });
}

// ---------- trazer de volta: aberta de novo, com o que o sistema criou religado ----------
async function trazerDeVolta(pool, visao, idRota, corpo, hoje) {
  const id = auth.idDeRota(idRota);
  if (!id) return NAO_ACHOU;
  const conferida = await confirmarCredencial(pool, visao.membroId, corpo.senha);
  if (!conferida.ok) return { erro: respostaDaRecusa(conferida.motivo) };
  try {
    return await naTransacao(pool, async (t) => {
      const rq = () => new sql.Request(t);
      if (await importacaoEmAndamento(rq)) return recusa(409, IMPORTANDO);
      const ocupados = await numerosOcupados(rq, { travar: true, cede: CEDE });   // a fila da numeração
      const c = (await rq().input("id", sql.Int, id).query(`SELECT c.CongregacaoId, c.Nome, c.Numero, c.Slug, c.Ativa, c.ExcluidaEm, a.AreaId FROM Congregacoes c
        WITH (UPDLOCK, ROWLOCK) LEFT JOIN Areas a ON a.AreaId = c.AreaId AND a.Ativa = 1 WHERE c.CongregacaoId = @id`)).recordset[0];
      if (!c || (!c.ExcluidaEm && !c.Ativa)) return NAO_ACHOU;
      if (!c.ExcluidaEm) return recusa(409, `${c.Nome} já está aberta.`);
      // as outras desceram: ela volta no fim da lista, com o próximo número, onde ela tinha número (a coluna, o nome ou os dois). Quem não tinha volta sem
      const antigo = lugarDe(c).numero;
      const numero = antigo === null ? null : R.proximoNumero(ocupados);
      const nome = numero === null ? c.Nome : R.nomeComNumero(R.semMarcaDeSaida(c.Nome), numero);
      await rq().input("id", sql.Int, id).input("hoje", sql.Date, hoje).query(`
        UPDATE EstruturaNumeroPeriodos SET Ate = CASE WHEN Desde >= @hoje THEN NULL ELSE DATEADD(DAY, -1, @hoje) END WHERE CongregacaoId = @id AND Ate >= @hoje`);
      await gravarNumeros(rq, [{ id, nome: c.Nome, nomeNovo: nome, numero: c.Numero, numeroNovo: c.Numero === null ? null : numero, periodo: true }], R.somaDias(hoje, -1));
      await rq().input("id", sql.Int, id).input("area", sql.Int, c.AreaId || null).input("hoje", sql.Date, hoje).query(`
        UPDATE Congregacoes SET Ativa = 1, ExcluidaEm = NULL, ExcluidaPor = NULL, AreaId = @area WHERE CongregacaoId = @id;
        UPDATE OrgaosLocais SET Ativo = 1 WHERE Nivel = 1 AND ReferenciaId = @id;
        UPDATE FinCentrosCusto SET Ativo = 1 WHERE Tipo = 'CONGREGACAO' AND CongregacaoId = @id;
        -- a área: excluída hoje mesmo, o período de antes reabre; senão, começa um novo hoje
        IF @area IS NOT NULL
        BEGIN
          UPDATE TOP (1) VinculoCongregacaoArea SET DataFim = NULL WHERE CongregacaoId = @id AND AreaId = @area AND DataFim >= @hoje;
          IF @@ROWCOUNT = 0 INSERT INTO VinculoCongregacaoArea (CongregacaoId, AreaId, DataInicio) VALUES (@id, @area, @hoje);
        END`);
      await criarDaCongregacao(rq, id);
      await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: id, acao: "CONGREGACAO_VOLTOU", usuarioId: visao.membroId,
        dadosAntes: { excluidaEm: new Date(c.ExcluidaEm).toISOString().slice(0, 10), numero: antigo }, dadosDepois: { numero, areaId: c.AreaId || null, via: conferida.via } });
      await derrubarQuemAlcanca(rq, [id], { exceto: visao.sid });
      return { status: 200, body: { sucesso: true, congregacaoId: id, congregacao: nome, numero } };
    });
  } catch (e) {
    if (violouUnicidade(e)) return recusa(409, MUDOU);
    if (disputou(e)) return recusa(409, OCUPADA);
    throw e;
  }
}

module.exports = { formExcluir, excluir, trazerDeVolta, oQueTem };
