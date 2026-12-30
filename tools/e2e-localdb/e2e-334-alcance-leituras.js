// e2e-334-alcance-leituras.js — o alcance das leituras do Financeiro segue a congregação de cada um (#334, 30/12/2026), pelas rotas de verdade contra o SQL
// Server de verdade: a conciliação por congregação e o relatório de origem e destino das receitas acessórias. Dados de mentira ("... E2E334").
// Quem é da Geral, e o Secretário Geral (o papel lido do banco, só consulta), vê todas.
// Base: BASE=cenario-509 bash rodar.sh roteiro e2e-334-alcance-leituras.js
const L = require("./lib");
const { ok, q, escalar, fim, path, API } = L;
const { chamarRota } = require("./lib-afm");
const st = require(path.join(API, "shared/storage.js"));
st.urlDocumentoComSas = (nome) => `https://blob.e2e/${nome}`;

async function principal() {
  const marca = `E2E${__filename.match(/e2e-(\d+)/)[1]}`;
  const nomes = [1, 2, 3].map((i) => `Congregação ${i} ${marca}`);
  const ids = [];
  for (let i = 0; i < 3; i++) ids[i] = await escalar("INSERT INTO Congregacoes (Nome) OUTPUT INSERTED.CongregacaoId VALUES (@n)", { n: nomes[i] });
  await q("INSERT INTO MembroReferencia (MembroId, Nome, Status, CongregacaoId) VALUES (998001, @n, N'ATIVO', @c)", { n: `Pessoa ${marca}`, c: ids[0] });
  for (let i = 0; i < 3; i++) {
    await q(`INSERT INTO ConciliacoesTesouraria (CongregacaoId, MesReferencia, ValorTotal, ComprovanteUrl, CriadoPor) VALUES (@c, '2026-12', @v, @u, 998001);
      INSERT INTO BensPatrimoniais (CongregacaoId, Tipo, Descricao, ValorAquisicao, DataAquisicao, RegistradoPor) VALUES (@c, N'EQUIPAMENTO', @d, 10, '2026-01-01', 998001);
      INSERT INTO ReceitasAcessorias (CongregacaoId, Tipo, BemId, Valor, DataRecebimento, AplicacaoFinalisticaDescricao, RegistradoPor) VALUES (@c, N'BAZAR', SCOPE_IDENTITY(), @v, '2026-12-10', N'uso', 998001)`,
    { c: ids[i], v: 100 * (i + 1), u: `extrato-${i + 1}`, d: `Bem ${i + 1} ${marca}` });
  }
  const doSecretario = String(await escalar("SELECT Permissoes FROM Papeis WHERE Nome = N'Secretário Geral'")).split(",").map((x) => x.trim());
  ok(doSecretario.includes("financeiro_ver") && !doSecretario.includes("financeiro"), "o papel do Secretário Geral, do banco: só consulta o Financeiro");
  const ATORES = [
    ["a tesouraria da congregação 1", L.LIDER(998001, ["financeiro"], [nomes[0]]), [1]],
    ["a tesouraria da área (1 e 2)", L.LIDER(998001, ["financeiro"], [nomes[0], nomes[1]], "AREA"), [1, 2]],
    ["a tesouraria da congregação 3", L.LIDER(998001, ["financeiro"], [nomes[2]]), [3]],
    ["a Tesouraria Geral", L.GERAL(998001, ["financeiro"]), [1, 2, 3]],
    ["o Secretário Geral, que só consulta", L.GERAL(998001, doSecretario), [1, 2, 3]],
    ["a secretaria da congregação 1, sem o Financeiro", L.LIDER(998001, ["pessoas", "despesas"], [nomes[0]]), []]
  ];
  for (const [quem, token, suas] of ATORES) {
    const conciliacao = [];
    let recusas = 0;
    for (let i = 0; i < 3; i++) {
      const r = await chamarRota("ConciliarPixTesouraria/index.js", { metodo: "GET", token, query: { congregacaoId: String(ids[i]), mesReferencia: "2026-12" } });
      if (r.status === 200 && r.body.length === 1 && JSON.stringify(r.body).includes(`extrato-${i + 1}`)) conciliacao.push(i + 1);
      else if (r.status === 403) recusas++;
    }
    ok(conciliacao.join() === suas.join() && recusas === 3 - suas.length, `conciliação: ${quem} vê ${suas.join(", ") || "nada"}`, [conciliacao, recusas]);
    const r = await chamarRota("GestaoReceitasAcessorias/index.js", { metodo: "GET", token, binding: { recurso: "relatorio-origem-destino" } });
    const vistos = r.status === 200 ? r.body.filter((g) => g.origemDestino.endsWith(marca)).map((g) => `${g.origemDestino.split(" ")[1]}=${g.totalArrecadado}`).sort() : [];
    ok(vistos.join() === suas.map((n) => `${n}=${n * 100}`).join() && (suas.length > 0 || r.status === 403), `origem e destino: ${quem} vê ${suas.join(", ") || "nada"}`, [r.status, vistos]);
  }
  // o que quem só consulta a Geral vê é igual ao que a Tesouraria Geral vê, na resposta inteira
  const inteira = async (token) => JSON.stringify((await chamarRota("GestaoReceitasAcessorias/index.js", { metodo: "GET", token, binding: { recurso: "relatorio-origem-destino" } })).body);
  ok(await inteira(ATORES[3][1]) === await inteira(ATORES[4][1]), "o Secretário Geral recebe o mesmo relatório da Tesouraria Geral");
  fim("O alcance das leituras do Financeiro");
}
principal().catch((e) => { console.error("ERRO NO ROTEIRO:", e); process.exit(2); });
