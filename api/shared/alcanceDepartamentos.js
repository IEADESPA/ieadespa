// O alcance de quem lê os relatórios dos departamentos nas rotas de antes de 2027 (a lista e o consolidado): o par congregação + departamento, concessão por
// concessão, como no caminho novo (depRelatorios.papeisNoRelatorio). Quem tem dois cargos soma os dois alcances; um nunca alarga o outro. Concessão de uma
// Extensão não alcança: o relatório é da congregação.
const auth = require("./auth");
const { sql } = require("./db");

/** `usuario` é a visão que auth.exigirPermissao devolve. A lista das congregações só se lê quando alguma concessão é de um território. */
async function lerAlcance(pool, usuario) {
  const concessoes = auth.concessoesDaVisao(usuario).filter((c) => !c.escopoExtensaoNome && (c.escopoCongregacoes === "TODAS" || Array.isArray(c.escopoCongregacoes)));
  const todasAsCongregacoes = concessoes.some((c) => c.escopoCongregacoes === "TODAS");
  const tudo = concessoes.some((c) => c.escopoCongregacoes === "TODAS" && !c.departamentoId);
  const nomes = tudo || concessoes.every((c) => c.escopoCongregacoes === "TODAS") ? [] : (await pool.request().query("SELECT CongregacaoId, Nome FROM Congregacoes")).recordset;
  const partes = concessoes.map((c) => ({ dep: Number(c.departamentoId) || null,
    ids: c.escopoCongregacoes === "TODAS" ? null : nomes.filter((n) => auth.estaNoEscopo(c, n.Nome)).map((n) => Number(n.CongregacaoId)) })).filter((p) => !p.ids || p.ids.length);
  return {
    todasAsCongregacoes,
    vazio: partes.length === 0,
    /** alcança a congregação (o nome), em pelo menos um departamento */
    congregacao: (nome) => concessoes.some((c) => auth.estaNoEscopo(c, nome)),
    /** alcança o departamento em pelo menos uma congregação */
    departamento: (id) => partes.some((p) => !p.dep || p.dep === Number(id)),
    /** alcança o relatório deste departamento nesta congregação (o nome) */
    relatorio: (nome, departamentoId) => concessoes.some((c) => auth.estaNoEscopo(c, nome) && (!c.departamentoId || Number(c.departamentoId) === Number(departamentoId))),
    /** a mesma regra para o banco: " AND (...)", ou "" para quem alcança tudo. As colunas são do código, nunca do pedido. */
    condicao(pedido, colCongregacaoId, colDepartamentoId) {
      if (tudo) return "";
      if (!partes.length) return " AND 1 = 0";
      const lista = (coluna, nome, valores) => { pedido.input(nome, sql.NVarChar(sql.MAX), JSON.stringify(valores)); return `${coluna} IN (SELECT CAST(value AS INT) FROM OPENJSON(@${nome}))`; };
      return ` AND (${partes.map((p, i) => `(${[p.ids && lista(colCongregacaoId, `alcanceCong${i}`, p.ids), p.dep && lista(colDepartamentoId, `alcanceDep${i}`, [p.dep])].filter(Boolean).join(" AND ")})`).join(" OR ")})`;
    }
  };
}

module.exports = { lerAlcance };
