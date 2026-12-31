// e2e-334-alcance-leituras.js — o alcance das leituras do Financeiro segue a congregação de cada um (#334, 30/12/2026), pelas rotas de verdade contra o SQL
// Server de verdade: a conciliação por congregação e o relatório de origem e destino das receitas acessórias. Dados de mentira ("... E2E334").
// E as receitas acessórias: registrar e ligar a saída, cada um nas suas. Quem é da Geral, e o Secretário Geral (o papel lido do banco, só consulta), vê todas.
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

  // ---- registrar a receita e ligar a saída que comprova: cada um nas suas; o que não é do alcance responde como o que não existe ----
  const receitas = [], saidas = [], bens = [];
  const forn = await escalar("INSERT INTO Fornecedores (Nome, Tipo, CpfCnpj, CriadoPor) OUTPUT INSERTED.FornecedorId VALUES (@n, 'PJ', @d, 998001)", { n: `Fornecedor ${marca}`, d: "00000000000000" });
  const cat = await escalar("SELECT TOP 1 Codigo FROM CategoriasSaida WHERE CentroCusto = 'LOCAL' ORDER BY CategoriaId");
  const catGeral = await escalar("SELECT TOP 1 Codigo FROM CategoriasSaida WHERE CentroCusto = 'GERAL' ORDER BY CategoriaId");
  const saida = (c, tipo) => escalar(`INSERT INTO SaidasTesouraria (CongregacaoId, FornecedorId, Tipo, Descricao, Valor, DocumentoFiscalUrl, SolicitadoPor) OUTPUT INSERTED.SaidaId VALUES (@c, @f, @t, @d, 10, N'nota', 998001)`, { c, f: forn, t: tipo, d: `Saída ${marca}` });
  for (let i = 0; i < 3; i++) {
    receitas[i] = await escalar("SELECT TOP 1 ReceitaAcessoriaId FROM ReceitasAcessorias WHERE CongregacaoId = @c", { c: ids[i] });
    bens[i] = await escalar("SELECT TOP 1 BemId FROM BensPatrimoniais WHERE CongregacaoId = @c", { c: ids[i] });
    saidas[i] = await saida(ids[i], cat);
  }
  const saidaDaIgreja = await saida(ids[0], catGeral);
  const daSede = await escalar("INSERT INTO ReceitasAcessorias (Tipo, Valor, DataRecebimento, AplicacaoFinalisticaDescricao, RegistradoPor) OUTPUT INSERTED.ReceitaAcessoriaId VALUES (N'BAZAR', 9, '2026-12-10', N'uso', 998001)");
  const retrato = async () => JSON.stringify([await q("SELECT ReceitaAcessoriaId, CongregacaoId, SaidaId, BemId FROM ReceitasAcessorias ORDER BY 1"), await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'ReceitasAcessorias'")]);
  const pedir = async (token, metodo, corpo) => { const r = await chamarRota("GestaoReceitasAcessorias/index.js", { metodo, token, corpo }).catch((e) => ({ status: 500, body: { sucesso: false, mensagem: e.message } })); return { status: r.status, body: r.body }; };
  const nova = (extra) => ({ tipo: "BAZAR", valor: 70, dataRecebimento: "2026-12-11", aplicacaoFinalisticaDescricao: "uso", ...extra });
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const [local, area, , geral, secretario, secretaria] = ATORES.map((a) => a[1]);
  let antes = await retrato();
  const semReceita = await pedir(local, "PUT", { id: 2147483000, saidaId: saidas[0] }), semSaida = await pedir(local, "PUT", { id: receitas[0], saidaId: 2147483000 }), semNada = await pedir(local, "POST", nova({ congregacaoId: 2147483000 }));
  ok(semReceita.body.sucesso === false && semSaida.body.sucesso === false && semNada.status === 403, "o que não existe é recusado", [semReceita, semSaida, semNada]);
  for (const [nome, id] of [["da congregação 2", receitas[1]], ["da congregação 3", receitas[2]], ["da sede", daSede]]) ok(igual(await pedir(local, "PUT", { id, saidaId: saidas[0] }), semReceita), `ligar: a receita ${nome} responde como a que não existe`);
  for (const [nome, id] of [["da congregação 2", saidas[1]], ["da igreja inteira", saidaDaIgreja]]) ok(igual(await pedir(local, "PUT", { id: receitas[0], saidaId: id }), semSaida), `ligar: a saída ${nome} responde como a que não existe`);
  ok(igual(await pedir(area, "PUT", { id: receitas[2], saidaId: saidas[0] }), semReceita), "ligar: a área, na receita da congregação 3, a mesma resposta");
  for (const [nome, extra] of [["a congregação 3", { congregacaoId: ids[2] }], ["a saída da 2", { saidaId: saidas[1] }], ["o bem da 2", { bemId: bens[1] }]]) ok(igual(await pedir(local, "POST", nova(extra)), semNada), `registrar citando ${nome}: a mesma resposta`);
  let r = await pedir(area, "POST", nova());
  ok(r.status === 400 && r.body.mensagem === "Escolha a congregação da receita.", "registrar: quem tem várias escolhe a congregação", r);
  for (const [nome, token] of [["o Secretário Geral", secretario], ["a secretaria", secretaria]]) ok((await pedir(token, "PUT", { id: receitas[0], saidaId: saidas[0] })).status === 403 && (await pedir(token, "POST", nova())).status === 403, `${nome} não grava`);
  ok(await retrato() === antes, "nenhuma recusa gravou nada");
  const dona = async (x) => escalar("SELECT CongregacaoId FROM ReceitasAcessorias WHERE ReceitaAcessoriaId = @id", { id: x.body.receitaAcessoriaId });
  r = await pedir(local, "POST", nova({ saidaId: saidas[0], bemId: bens[0] }));
  ok(r.status === 201 && Number(await dona(r)) === Number(ids[0]), "a tesouraria da congregação 1 registra sem escolher: vai para a 1", r);
  r = await pedir(area, "POST", nova({ congregacaoId: ids[1] }));
  ok(r.status === 201 && Number(await dona(r)) === Number(ids[1]), "a área registra na 2, que escolheu", r);
  r = await pedir(geral, "POST", nova());
  ok(r.status === 201 && (await dona(r)) === null, "a Geral continua a registrar na sede", r);
  ok((await pedir(local, "PUT", { id: receitas[0], saidaId: saidas[0] })).body.sucesso && (await pedir(area, "PUT", { id: receitas[1], saidaId: saidas[1] })).body.sucesso
    && (await pedir(geral, "PUT", { id: receitas[2], saidaId: saidas[2] })).body.sucesso && (await pedir(geral, "PUT", { id: daSede, saidaId: saidaDaIgreja })).body.sucesso, "cada um liga a saída nas suas; a Geral, em qualquer uma");
  // a conciliação: só na congregação do alcance (o pedido para aqui antes de olhar os lançamentos)
  const conciliar = async (token, congregacaoId) => { const x = await chamarRota("ConciliarPixTesouraria/index.js", { metodo: "POST", token, corpo: { congregacaoId, mesReferencia: "2026-12", lancamentoIds: [2147483000], valorTotal: 10, comprovanteBase64: "eA==", mimeType: "image/png" } }); return { status: x.status, body: x.body }; };
  const semCongregacao = await conciliar(local, 2147483000);
  ok(semCongregacao.status === 403 && igual(await conciliar(local, ids[2]), semCongregacao) && (await conciliar(local, ids[0])).status === 400 && (await conciliar(secretario, ids[0])).status === 403,
    "conciliar: a congregação 3 responde como a que não existe; na 1, segue para os lançamentos; quem só consulta não grava");
  fim("O alcance das leituras do Financeiro");
}
principal().catch((e) => { console.error("ERRO NO ROTEIRO:", e); process.exit(2); });
