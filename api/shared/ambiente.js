// shared/ambiente.js (FASE 10, Financeiro, I1 do portão da issue #86, 03/12/2026) — a HOMOLOGAÇÃO ou a PRODUÇÃO, pelo NOME DO BANCO: o jeito que o
// projeto já usa (o api/scripts/semear-homologacao.js só roda num banco cujo nome tem "homolog"; a homologação é o "ieadespa-homolog", migrado
// pelo fluxo do pull request do ramo homolog). Sem variável nova: é o banco da conexão que decide, e o que não é da homologação é a produção (a
// regra mais estreita). Quem usa: a regra da virada do Financeiro (shared/finLancamentos.js, jaNoSaldoDeAbertura): o livro dos departamentos e das
// secretarias, o lançar, o Pix do membro e o repasse.
const RX_HOMOLOGACAO = /homolog/i;

/** o nome é de um banco da homologação? */
const ehNomeDeHomologacao = (nome) => typeof nome === "string" && RX_HOMOLOGACAO.test(nome);

// o nome do banco não muda enquanto o pool vive: pergunta uma vez por pool
const guardado = new WeakMap();
/** o banco do pool é o da homologação? (SELECT DB_NAME(); sem resposta, a produção) */
async function ehHomologacao(pool) {
  if (guardado.has(pool)) return guardado.get(pool);
  const r = await pool.request().query("SELECT DB_NAME() AS Banco");
  const v = ehNomeDeHomologacao(r.recordset && r.recordset[0] ? r.recordset[0].Banco : null);
  guardado.set(pool, v);
  return v;
}

module.exports = { ehHomologacao, ehNomeDeHomologacao };
