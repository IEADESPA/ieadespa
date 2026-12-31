// e2e-330-pastor-area-totais.js — o pastor de área vê SÓ OS TOTAIS do Financeiro das congregações da área dele (#330, 31/12/2026), contra o SQL Server de verdade
// e pelas rotas de verdade, com o acesso que o CARGO dá (o mandato, o termo aceito e o perfil), lido do banco como na entrada. Dados de mentira
// ("... Dentro E2E330", "... Fora E2E330"; matrículas 997300 a 997399). Prova:
//   1. a migração 517: roda duas vezes e a segunda não muda nada; os outros cargos ficam iguais; o que a Geral tirou na tela não volta;
//   2. as somas: iguais ao total da planilha da congregação e às despesas pagas, só as congregações da área, e nada além de nome, número, entrou e saiu;
//   3. a VARREDURA das leituras: TODAS as rotas da API, em cada ação, com os números das congregações: nenhum valor, recibo nem despesa sai; as do Financeiro recusam;
//   4. a varredura das gravações: cada rota do Financeiro, cada ação, na congregação da área: recusa, e nada muda no banco;
//   5. quem é também tesoureiro de uma congregação lança só nela; o dirigente e a secretária continuam como antes, sem os totais.
//   6. a congregação que fecha (pela rotina de sempre) continua nos meses em que funcionava, na área em que estava, e o total deles não cai.
// Base: um banco com todas as migrações até a 509:  BASE=cenario-509 bash rodar.sh roteiro e2e-330-pastor-area-totais.js
const RELOGIO = require("./relogio"); RELOGIO.fixar("2027-02-16T15:00:00Z");
const fs = require("fs");
const L = require("./lib");
const { ok, q, um, escalar, fim, path, API, GET, POST } = L;
const { chamarRota } = require("./lib-afm");
const A = (f) => require(path.join(API, f));
const st = A("shared/storage.js");
let guardados = 0;
for (const k of Object.keys(st)) if (/^salvar/.test(k)) st[k] = async () => `${{ salvarNotaDespesa: "dsn", salvarComprovanteDespesa: "dsc" }[k] || "arq"}-${++guardados}-e2e330`;
st.excluirDocumento = async () => true;
st.urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas=teste`;
const H = Object.fromEntries(["FinBlocos", "FinLancamentos", "FinRepasses", "FinDizimoDigital", "FinDespesas", "FinMural", "FinRelatorioMes", "FinSaldoCongregacoes", "FinRateio", "FinGraficos", "FinTotaisArea"]
  .map((n) => [n, A(`${n}/index.js`)]));

const M = { pastor: 997300, tes: 997301, dentro: 997302, fora: 997303, dentro2: 997308, tesDentro: 997304, tesFora: 997305, dirigente: 997306, secretaria: 997307 };
const DENTRO = "Congregação Dentro E2E330", FORA = "Congregação Fora E2E330", SEGUNDA = "Congregação Segunda Dentro E2E330";
const PDF = { tipo: "application/pdf", nome: "nota-de-mentira.pdf", base64: Buffer.from("%PDF-1.4 nota de mentira").toString("base64") };
const res = (r) => `${r && r.status} ${JSON.stringify((r && r.body && (r.body.mensagem || r.body)) || null).slice(0, 260)}`;
const geral = L.GERAL(M.tes, ["financeiro", "estrutura", "permissoes", "tesouraria_departamental"]);
const pelosCargos = async (id) => L.sessao(id, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, concessoes: (await A("shared/acessoPeloCargo.js").lerAcessoDoCargo(await L.obterPool(), id, L.hojeBr())).concessoes });
const cargoDe = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c AND Ativo = 1", { n: nivel, c: nome });
const perfilDe = async (cargoId) => (await q("SELECT Modulo FROM EstruturaPerfis WHERE CargoId = @c ORDER BY Modulo", { c: cargoId })).map((x) => x.Modulo).join();
let termos = 0;
async function porNoCargo(membroId, nivel, nome, escopoId) {
  await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) VALUES (@c, 1, @t, @e, @m, '2027-01-01', '2027-12-31');
    INSERT INTO EstruturaTermos (MandatoId, Ano, Codigo, AceitoEm, AceitoComo, Texto, Resumo) VALUES (SCOPE_IDENTITY(), 2027, @cod, '2027-01-01T12:00:00', N'PESSOA', N'termo de mentira', REPLICATE('0', 64))`,
  { c: await cargoDe(nivel, nome), t: nivel, e: escopoId, m: membroId, cod: `E330-${++termos}` });
}
// todas as tabelas, menos a trilha e as sessões: a leitura e a recusa não gravam em nenhuma
async function retrato() {
  const t = await q("SELECT name FROM sys.tables WHERE name NOT LIKE '%Auditoria%' AND name NOT IN ('SessoesAtivas') ORDER BY name");
  const partes = [];
  for (const { name } of t) partes.push(`${name}=${(await um(`SELECT COUNT(*) n FROM [${name}]`)).n}`);
  for (const f of t.filter((x) => /^Fin|Tesouraria$|^EstruturaPerfis$/.test(x.name))) {
    partes.push(`${f.name}#${(await um(`SELECT CHECKSUM_AGG(BINARY_CHECKSUM(*)) c FROM [${f.name}]`).catch(() => ({ c: "?" }))).c}`);
  }
  return partes.join(" ");
}

async function principal() {
  // a base não tem as do pacote de 30/12
  for (const n of [236, 237, 238, 512]) await L.aplicarMigracao(n);
  console.log("== 1. a migração 517 ==");
  const pastorCargo = await cargoDe("AREA", "Pastor de área");
  const outros = () => q("SELECT CargoId, Modulo FROM EstruturaPerfis WHERE CargoId <> @c ORDER BY CargoId, Modulo", { c: pastorCargo }).then(JSON.stringify);
  const outrosAntes = await outros();
  ok(await perfilDe(pastorCargo) === "estrutura,membros", "antes: o pastor de área tem Membros e Estrutura", await perfilDe(pastorCargo));
  await L.aplicarMigracao(517);
  ok(await perfilDe(pastorCargo) === "estrutura,fin_totais,membros", "depois: ganha só os totais", await perfilDe(pastorCargo));
  let antes = await retrato();
  await L.aplicarMigracao(517); await L.aplicarMigracao(507);
  ok((await retrato()) === antes, "a segunda vez (e a 507 de novo) não muda nada");
  ok((await outros()) === outrosAntes, "nenhum outro cargo mudou");
  const salvarPerfil = (modulos, cargo = pastorCargo) => chamarRota("Estrutura/index.js", { metodo: "POST", token: geral, corpo: { modulos }, binding: { acao: "perfis", id: String(cargo) } });
  let r = await salvarPerfil(["membros", "financeiro", "fin_totais"]);
  ok(r.status === 400, "o Financeiro inteiro e os totais juntos: 400", res(r));
  r = await salvarPerfil(["membros", "fin_totais"], await cargoDe("CONGREGACAO", "Dirigente"));
  ok(r.status === 400, "os totais num cargo da congregação: 400", res(r));
  r = await salvarPerfil(["membros", "estrutura"]);
  ok(r.status === 200, "a Geral tira os totais do pastor na tela", res(r));
  await L.aplicarMigracao(517);
  ok(await perfilDe(pastorCargo) === "estrutura,membros", "o que a Geral tirou não volta com a migração", await perfilDe(pastorCargo));
  r = await salvarPerfil(["membros", "estrutura", "fin_totais"]);
  ok(r.status === 200 && await perfilDe(pastorCargo) === "estrutura,fin_totais,membros", "e ela devolve pela tela", res(r));

  console.log("== o cenário: duas áreas, com dinheiro nas duas ==");
  const regiao = await escalar("SELECT TOP 1 RegiaoId FROM Areas ORDER BY AreaId");
  const area = async (nome) => escalar("INSERT INTO Areas (Nome, RegiaoId) OUTPUT INSERTED.AreaId VALUES (@n, @r)", { n: nome, r: regiao });
  const a1 = await area("Área Dentro E2E330"), a2 = await area("Área Fora E2E330");
  const cong = async (nome, a, n) => escalar("INSERT INTO Congregacoes (Nome, Ativa, Numero, AreaId) OUTPUT INSERTED.CongregacaoId VALUES (@n, 1, @num, @a)", { n: nome, a, num: n });
  const c1 = await cong(DENTRO, a1, 7331), c3 = await cong(SEGUNDA, a1, 7333), c2 = await cong(FORA, a2, 7332);
  for (const c of [c1, c2, c3]) await q(`INSERT INTO FinCentrosCusto (Codigo, Nome, Tipo, CongregacaoId) SELECT CONCAT(N'CONG_', CongregacaoId), Nome, 'CONGREGACAO', CongregacaoId
    FROM Congregacoes c WHERE CongregacaoId = @c AND NOT EXISTS (SELECT 1 FROM FinCentrosCusto f WHERE f.CongregacaoId = c.CongregacaoId)`, { c });
  const NOMES = { pastor: "Pastor", tes: "Tesoureiro da Geral", dentro: "Dizimista Dentro", fora: "Dizimista Fora", dentro2: "Outra Dizimista Dentro", tesDentro: "Tesoureira Dentro", tesFora: "Tesoureira Fora", dirigente: "Dirigente Dentro", secretaria: "Secretaria Dentro" };
  for (const [k, id] of Object.entries(M)) await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
    VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'M', DATEADD(MONTH, (@id - 997300) * 17, '1970-01-01'), '2020-01-01')`, { id, n: `${NOMES[k]} E2E330`, c: /ora$/.test(k) ? c2 : c1 });
  await porNoCargo(M.pastor, "AREA", "Pastor de área", a1);
  await porNoCargo(M.tesDentro, "CONGREGACAO", "Tesoureiro", c1);
  await porNoCargo(M.tesFora, "CONGREGACAO", "Tesoureiro", c2);
  await porNoCargo(M.dirigente, "CONGREGACAO", "Dirigente", c1);
  await porNoCargo(M.secretaria, "CONGREGACAO", "Secretário", c1);
  const pastor = await pelosCargos(M.pastor);
  const visao = L.auth.getSessao(pastor);
  ok(visao.nivel === "AREA" && [...visao.escopoCongregacoes].sort().join() === [DENTRO, SEGUNDA].sort().join() && visao.permissoes.includes("financeiro_totais")
    && !visao.permissoes.some((p) => ["financeiro", "financeiro_ver", "despesas", "despesas_ver", "conselho_fiscal"].includes(p)), "o cargo dá só os totais, na área dele", [visao.nivel, visao.escopoCongregacoes, visao.permissoes]);

  const tipoId = await escalar("SELECT TOP 1 TipoId FROM FinDespesaTipos WHERE Ativo = 1 ORDER BY TipoId");
  const blocoDe = {};
  // o lote, a chegada e a entrega de sempre
  r = await POST(H.FinBlocos, "lote", geral, { serie: 2027, primeiraFolha: 730001, totalFolhas: 2000 });
  ok(r.status === 201, "o lote da gráfica", res(r));
  r = await POST(H.FinBlocos, "chegada", geral, { loteId: r.body.loteId, ateFolha: 732000, data: "2027-02-01" });
  ok(r.status === 200, "a chegada dos blocos", res(r));
  const entregar = (c, folha, nome) => POST(H.FinBlocos, "entregar", geral, { primeiraFolha: folha, congregacaoId: c, pessoa: { nome }, data: "2027-02-02" });
  for (const [c, folha] of [[c1, 730001], [c2, 731001]]) {
    r = await entregar(c, folha, c === c1 ? NOMES.tesDentro : NOMES.tesFora);
    blocoDe[c] = await escalar("SELECT TOP 1 BlocoId FROM FinBlocos WHERE CongregacaoId = @c", { c });
    ok(!!blocoDe[c], `um bloco entregue à congregação ${c}`, res(r));
  }
  const tesDentro = await pelosCargos(M.tesDentro), tesFora = await pelosCargos(M.tesFora);
  for (const [token, c, folha, quem, valor] of [[tesDentro, c1, 730001, M.dentro, "4321,09"], [tesFora, c2, 731001, M.fora, "7531,09"]]) {
    r = await POST(H.FinLancamentos, "salvar", token, { congregacaoId: c, dia: "2027-02-07", linhas: [{ folha, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor, pessoa: { membroId: quem } }] });
    ok(r.status === 200, `um dízimo na congregação ${c}`, res(r));
    if (c === c1) {   // a segunda pessoa: o total da congregação não é o valor de ninguém
      r = await POST(H.FinLancamentos, "salvar", token, { congregacaoId: c, dia: "2027-02-07", linhas: [{ folha: 730002, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor: "1234,56", pessoa: { membroId: M.dentro2 } }] });
      ok(r.status === 200, "o dízimo de outra pessoa na mesma congregação", res(r));
    }
    r = await POST(H.FinDespesas, "cadastrar", token, { congregacaoId: c, tipoId, detalhe: c === c1 ? "Conta Dentro E2E330" : "Conta Fora E2E330",
      valor: c === c1 ? "643,27" : "75,32", quemPaga: "GERAL", dia: "2027-02-20", repete: false });
    ok(r.status === 201, `uma despesa na congregação ${c}`, res(r));
    // duas despesas pagas e uma que ainda espera (só as pagas são "saiu")
    await q(`UPDATE FinDespesas SET Situacao = N'PAGA', Jeito = N'COMUM', DecididoPor = @m, DecididoEm = SYSUTCDATETIME(), PagoPor = @m, PagoEm = SYSUTCDATETIME(), PagoDia = '2027-02-10', PagoDe = N'CONTA_GERAL' WHERE CongregacaoId = @c;
      INSERT INTO FinDespesas (CongregacaoId, TipoId, Detalhe, Valor, Dia, Mes, QuemPaga, CriadoPor, Situacao, Jeito, DecididoPor, DecididoEm, PagoPor, PagoEm, PagoDia, PagoDe)
        SELECT CongregacaoId, TipoId, CONCAT(N'Outra ', Detalhe), 831.46, Dia, Mes, QuemPaga, CriadoPor, Situacao, Jeito, DecididoPor, DecididoEm, PagoPor, PagoEm, PagoDia, PagoDe FROM FinDespesas WHERE CongregacaoId = @c;
      INSERT INTO FinDespesas (CongregacaoId, TipoId, Detalhe, Valor, Dia, Mes, QuemPaga, CriadoPor) SELECT TOP 1 CongregacaoId, TipoId, CONCAT(N'Espera ', Detalhe), 977.71, Dia, Mes, QuemPaga, CriadoPor FROM FinDespesas WHERE CongregacaoId = @c`,
    { c, m: M.tes });
    r = await POST(H.FinRepasses, "mandar", token, { congregacaoId: c, vaiLevar: c === c1 ? "5555,65" : "7531,09", ultimo: false });
    ok(r.status === 200, `o repasse da congregação ${c}`, res(r));
    await q("INSERT INTO FinDizimosDigitais (MembroId, CongregacaoId, Valor, PixEm) VALUES (@m, @c, @v, '2027-02-08T08:00:00')", { m: quem, c, v: c === c1 ? 43.21 : 75.31 });
    // as telas antigas, que ainda têm as rotas no ar
    await q(`INSERT INTO ConciliacoesTesouraria (CongregacaoId, MesReferencia, ValorTotal, ComprovanteUrl, CriadoPor) VALUES (@c, '2026-12', @v, @u, @m);
      INSERT INTO BensPatrimoniais (CongregacaoId, Tipo, Descricao, ValorAquisicao, DataAquisicao, RegistradoPor) VALUES (@c, N'EQUIPAMENTO', @d, @v, '2026-01-01', @m);
      INSERT INTO ReceitasAcessorias (CongregacaoId, Tipo, BemId, Valor, DataRecebimento, AplicacaoFinalisticaDescricao, RegistradoPor) VALUES (@c, N'BAZAR', SCOPE_IDENTITY(), @v, '2026-12-10', N'uso', @m)`,
    { c, v: c === c1 ? 4321.1 : 7531.1, u: c === c1 ? "extrato-Dentro-E2E330" : "extrato-Fora-E2E330", d: c === c1 ? "Som Dentro E2E330" : "Som Fora E2E330", m: quem });
  }
  const depto = await escalar("SELECT TOP 1 DepartamentoId FROM Departamentos ORDER BY DepartamentoId");
  await q("INSERT INTO DespesasTesourariaDepartamento (DepartamentoId, MesReferencia, AnoReferencia, Descricao, Valor, LancadoPor) VALUES (@d, 12, 2026, N'Compra do departamento Fora E2E330', 7531.2, @m)", { d: depto, m: M.fora });

  console.log("== 2. as somas ==");
  const totais = (token, query = {}) => GET(H.FinTotaisArea, "", token, query);
  const planilha = async (c) => (await GET(H.FinLancamentos, "", geral, { congregacaoId: c })).body.totais.total;
  r = await totais(pastor);
  ok(r.status === 200 && r.body.mes === "2027-02-01" && r.body.area === "Área Dentro E2E330", "abre no mês de hoje, com o nome da área", res(r));
  ok(JSON.stringify(r.body.congregacoes) === JSON.stringify([{ nome: DENTRO, numero: 7331, entrou: 555565, saiu: 147473 }, { nome: SEGUNDA, numero: 7333, entrou: 0, saiu: 0 }]),
    "as duas congregações da área, na ordem do número, só com nome, número, entrou e saiu (a despesa que espera não conta)", r.body.congregacoes);
  ok(JSON.stringify(r.body.total) === JSON.stringify({ entrou: 555565, saiu: 147473 }), "o total da área", r.body.total);
  ok(r.body.congregacoes[0].entrou === await planilha(c1), "Entrou é igual ao total da planilha da congregação", await planilha(c1));
  ok(Object.keys(r.body).sort().join() === "area,congregacoes,desde,hoje,mes,sucesso,total", "a resposta não tem mais nada", Object.keys(r.body));
  r = await totais(pastor, { mes: "2027-02", congregacaoId: c2, congregacao: c2, area: a2, areaId: a2 });
  ok(r.status === 200 && r.body.total.entrou === 555565 && !JSON.stringify(r.body).includes("Fora"), "pedir a outra área não muda nada: a rota não recebe congregação", res(r));
  r = await totais(pastor, { mes: "2027-01" });
  ok(r.status === 200 && r.body.total.entrou === 0 && r.body.total.saiu === 0 && r.body.desde === "2027-01-01", "um mês sem movimento: zero", res(r));
  for (const mes of ["2027-13", "abc", "' OR 1=1 --", "2027-02-01'; DROP TABLE x", "2026-12", "2027-03"]) { r = await totais(pastor, { mes }); ok(r.status === 422, `mês ${JSON.stringify(mes)}: 422`, res(r)); }
  for (const [quem, token] of [["a tesoureira da congregação", await pelosCargos(M.tesDentro)], ["o dirigente", await pelosCargos(M.dirigente)], ["a secretária", await pelosCargos(M.secretaria)], ["o membro comum", await pelosCargos(M.dentro)]]) {
    r = await totais(token); ok(r.status === 403, `${quem}: sem os totais (403)`, res(r));
  }
  r = await totais(undefined); ok(r.status === 401, "sem entrar: 401", res(r));

  console.log("== 3. a varredura das leituras ==");
  const pastas = fs.readdirSync(API).filter((d) => fs.existsSync(path.join(API, d, "function.json"))
    && fs.existsSync(path.join(API, d, "index.js")) && d !== "FinTotaisArea");
  // as que pedem alguma permissão do dinheiro (todas as perguntas); as outras, com menos perguntas
  const doDinheiro = new Set(pastas.filter((d) => /"(financeiro|financeiro_ver|conselho_fiscal|tesouraria_departamental|despesas|despesas_ver)"|exigirAcessoPdq/.test(fs.readFileSync(path.join(API, d, "index.js"), "utf8"))));
  const ids = [];
  for (const [t, col, where] of [["FinLancamentos", "LancamentoId", "CongregacaoId"], ["FinRepasses", "RepasseId", "CongregacaoId"], ["FinDespesas", "DespesaId", "CongregacaoId"], ["FinDizimosDigitais", "DizimoDigitalId", "CongregacaoId"],
    ["ConciliacoesTesouraria", "ConciliacaoId", "CongregacaoId"], ["BensPatrimoniais", "BemId", "CongregacaoId"], ["FinBlocos", "BlocoId", "CongregacaoId"]]) {
    for (const x of await q(`SELECT ${col} id FROM ${t} WHERE ${where} IN (@c, @d)`, { c: c2, d: c1 }).catch(() => [])) ids.push(Number(x.id));
  }
  const unicos = [...new Set(ids)];
  const consultas = [{}, { mes: "2027-02-01" }, { mes: "2027-01-01" }, { ano: 2026, mes: 12, departamentoId: depto }, { mesReferencia: "2026-12", mes: "2026-12", ano: 2026, congregacaoId: c2, congregacao: c2 },
    { congregacaoId: c2, congregacao: c2, mes: "2027-02-01", bloco: blocoDe[c2], folha: 731001, centroCusto: "LOCAL" }, { q: "E2E330", procura: "E2E330", termo: "E2E330", buscaMembro: "E2E330", busca: "E2E330" }, { centroCusto: "GERAL", todas: 1, nivel: "conselho", minhas: 1 },
    { congregacaoId: c1, congregacao: c1, mes: "2027-02-01", bloco: blocoDe[c1], folha: 730001, membroId: M.dentro, id: M.dentro, matricula: M.dentro }, { mes: "2027-02", congregacaoId: c1, congregacao: c1, ano: 2027 }];
  // os valores de cada dízimo, despesa e Pix (dentro e fora da área), os recibos e as despesas; e, da outra área, as pessoas e o dinheiro
  const DETALHE = /4321[.,]?09|1234[.,]?56|7531|643[.,]?27|831[.,]?46|977[.,]?71|75[.,]3[12]|43[.,]21|73000[1-9]|73100[1-9]|730[.]00|731[.]00|(Conta|Som|extrato).(Dentro|Fora).E2E330|(Dizimista|Tesoureira) Fora E2E330|Compra do departamento/;
  const lista = [], estouros = [], abertas = new Set();
  antes = await retrato();
  let pedidos = 0;
  const varrer = async (token) => {
  const alheias = []; lista.length = 0; pedidos = 0;
  for (const d of pastas) {
    const fonte = fs.readFileSync(path.join(API, d, "index.js"), "utf8");
    const http = JSON.parse(fs.readFileSync(path.join(API, d, "function.json"), "utf8")).bindings.find((b) => b.type === "httpTrigger");
    if (!http) continue;
    const nomes = [...String(http.route || "").matchAll(/\{\*?([^:?}]+)/g)].map((m) => m[1]);
    const palavra = nomes.find((n) => ["acao", "recurso", "catalogo", "sigla"].includes(n));
    const acoes = [undefined, ...new Set([...fonte.matchAll(/(?:acao|recurso)\s*===\s*"([a-z-]+)"/g), ...fonte.matchAll(/\["([a-z-]+)",\s*"(?:GET|POST)"\]/g)].map((m) => m[1]))];
    lista.push({ d, nomes, palavra, acoes, metodos: (http.methods || []).map((x) => x.toUpperCase()) });
    if (!lista[lista.length - 1].metodos.includes("GET")) continue;
    for (const acao of palavra ? acoes : [undefined]) for (const query of !doDinheiro.has(d) ? consultas.filter((_, i) => i === 0 || i >= consultas.length - 2 || i === 6) : [...consultas, ...unicos.slice(0, 8).map((id) => ({ id, folha: id, bemId: id, congregacao: c1, congregacaoId: c1, bloco: id, qual: "nota" }))]) {
      for (const id of nomes.some((n) => /id$/i.test(n)) ? [undefined, ...unicos.slice(0, doDinheiro.has(d) ? 8 : 2), ...(doDinheiro.has(d) ? [] : [M.dentro])] : [undefined]) {
        const binding = {}; if (palavra && acao) binding[palavra] = acao;
        for (const n of nomes) if (/id$/i.test(n) && id !== undefined) binding[n] = String(id);
        let x; try { x = await chamarRota(`${d}/index.js`, { metodo: "GET", token, query, binding }); } catch (e) { estouros.push(`${d}/${acao || ""} ${e.message.slice(0, 80)}`); continue; }
        pedidos++;
        if (doDinheiro.has(d) && /^Fin/.test(d) && ![401, 403, 404, 405].includes(x.status)) abertas.add(`${d}${acao ? `/${acao}` : ""} ${x.status}`);
        const texto = Buffer.isBuffer(x.body) ? x.body.toString("latin1") : JSON.stringify(x.body === undefined ? null : x.body);   // o PDF, lido como texto
        if (x.status >= 500) estouros.push(`${d}/${acao || ""} ${x.status}`);
        if (DETALHE.test(texto)) alheias.push(`${d}${acao ? `/${acao}` : ""} ${JSON.stringify(query)} → ${texto.slice(Math.max(0, texto.search(DETALHE) - 60), texto.search(DETALHE) + 40)}`);
      }
    }
  }
  return [...new Map(alheias.map((x) => [x.split(" ")[0], x])).values()];
  };
  const unicas = await varrer(pastor);
  console.log(`      ${lista.filter((x) => x.metodos.includes("GET")).length} rotas de leitura, ${pedidos} pedidos`);
  ok(unicas.length === 0, "nenhum valor, recibo, despesa nem pessoa da outra área sai em nenhuma leitura", unicas.length ? `\n${unicas.join("\n")}` : undefined);
  ok(abertas.size === 0, `as ${[...doDinheiro].filter((d) => /^Fin/.test(d)).length} rotas do Financeiro recusam toda leitura do pastor`, [...abertas]);
  if (estouros.length) console.log(`      (erros com pedidos malformados, de antes: ${[...new Set(estouros)].slice(0, 12).join(" | ")})`);
  const depois = (await retrato()).split(" "), antesDe = new Set(antes.split(" "));
  // fora do dinheiro, abrir a carteirinha cria o modelo e o QR dela, e ler uma ficha sensível deixa a linha na trilha (como para qualquer pessoa)
  const mudou = depois.filter((x) => !antesDe.has(x) && !/^(AuditLog|CarteirinhaModelos|CarteirinhasQr)=/.test(x));
  ok(mudou.length === 0, "nenhuma leitura gravou nada no Financeiro nem no resto do cadastro", mudou);
  // a contraprova: os mesmos pedidos com quem vê o detalhe acham o que procuram (a varredura vazia acima não é por falta de dado)
  const daGeral = await varrer(geral);
  ok(daGeral.length >= 8, "a contraprova: os mesmos pedidos, com a Geral, acham o detalhe", daGeral.length);
  console.log(`      a Geral acha em: ${daGeral.map((x) => x.split(" ")[0]).join(", ")}`);
  antes = await retrato();

  console.log("== 4. a varredura das gravações, na congregação dele ==");
  const meus = {}; for (const [t, col] of [["FinLancamentos", "LancamentoId"], ["FinRepasses", "RepasseId"], ["FinDespesas", "DespesaId"], ["FinDizimosDigitais", "DizimoDigitalId"]]) meus[t] = await escalar(`SELECT TOP 1 ${col} FROM ${t} WHERE CongregacaoId = @c`, { c: c1 });
  const passou = []; let gravacoes = 0;
  for (const { d, nomes, palavra, acoes, metodos } of lista.filter((x) => doDinheiro.has(x.d))) for (const metodo of metodos.filter((m) => ["POST", "PUT", "PATCH", "DELETE"].includes(m))) for (const acao of palavra ? acoes : [undefined]) for (const id of [meus.FinDespesas, meus.FinDizimosDigitais]) {
    const binding = {}; if (palavra && acao) binding[palavra] = acao; for (const n of nomes) if (/id$/i.test(n)) binding[n] = String(id);
    const corpo = { id, congregacaoId: c1, congregacao: c1, dia: "2027-02-09", folha: 730005, vaiLevar: "10,00", ultimo: false, motivo: "teste da varredura", valor: "10,00", nota: PDF, comprovante: PDF, mes: "2027-02-01", bloco: blocoDe[c1],
      descricao: "varredura", tipoId: 1, tipo: "BAZAR", linhas: [{ folha: 730005, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor: "10,00", pessoa: { membroId: M.dentro } }], situacao: "CANCELADA", membroId: M.dentro, departamentoId: depto };
    let x; try { x = await chamarRota(`${d}/index.js`, { metodo, token: pastor, corpo, query: {}, binding }); } catch (e) { x = { status: 599, body: e.message }; }
    gravacoes++;
    if (![401, 403, 404, 405].includes(x.status)) passou.push(`${metodo} ${d}${acao ? `/${acao}` : ""} → ${res(x)}`);
  }
  console.log(`      ${gravacoes} pedidos de gravação`);
  // fora do dinheiro: os gráficos guardados de cada um, a Estrutura (que o cargo já tinha) e as comissões e os eventos, que respondem 400 ao pedido malformado antes de olhar quem pede
  const dele = passou.filter((x) => !/^POST (FinGraficos|Estrutura|GestaoComissoes|GestaoEventos\/convidados)/.test(x));
  ok(dele.length === 0, "toda gravação do Financeiro é recusada", dele.length ? `\n${[...new Set(dele)].join("\n")}` : undefined);
  ok((await retrato()) === antes, "nada mudou no banco");

  console.log("== 5. um cargo não alarga o outro ==");
  await q("UPDATE EstruturaMandatos SET EncerradoEm = '2027-02-01', Motivo = N'TROCA' WHERE MembroId = @m", { m: M.tesDentro });
  await porNoCargo(M.pastor, "CONGREGACAO", "Tesoureiro", c1);
  await q("DELETE FROM FinDizimosDigitais");   // o Pix por ligar segura o lançamento
  const dois = await pelosCargos(M.pastor);
  const linhas = (folha) => [{ folha, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor: "10,00", pessoa: { membroId: M.dentro } }];
  r = await POST(H.FinLancamentos, "salvar", dois, { congregacaoId: c1, dia: "2027-02-14", linhas: linhas(730003) });
  ok(r.status === 200, "pastor de área e tesoureiro da congregação: lança nela", res(r));
  const naOutra = await POST(H.FinLancamentos, "salvar", dois, { congregacaoId: c3, dia: "2027-02-14", linhas: linhas(730004) });
  ok(naOutra.status === 404, "e não lança na outra da área", res(naOutra));
  r = await GET(H.FinLancamentos, "", dois, { congregacaoId: c3 });
  ok(r.status === 404, "nem abre a planilha da outra: os totais não abrem o detalhe", res(r));
  r = await totais(dois);
  ok(r.status === 200 && r.body.congregacoes.length === 2 && r.body.congregacoes[0].entrou === 556565, "e continua com os totais das duas, já com o dízimo novo", res(r));
  for (const k of ["dirigente", "secretaria"]) {
    const t = await pelosCargos(M[k]);
    ok((await GET(H.FinLancamentos, "", t, { congregacaoId: c1 })).status === 403 && (await GET(H.FinDespesas, "", t, { congregacaoId: c1 })).status === 200, `${k}: continua só com as Saídas`);
  }

  console.log("== 6. a congregação que fecha ==");
  r = await entregar(c3, 730051, "Tesoureira da Segunda E2E330");
  ok(r.status === 200, "um bloco para a segunda congregação da área", res(r));
  r = await POST(H.FinLancamentos, "salvar", geral, { congregacaoId: c3, dia: "2027-02-14", linhas: [{ ...linhas(730051)[0], valor: "300,00" }] });
  ok(r.status === 200, "um dízimo nela", res(r));
  const so = async (query) => { const x = await totais(await pelosCargos(M.pastor), query); return { nomes: (x.body.congregacoes || []).map((c) => c.nome).join(), total: x.body.total, status: x.status }; };
  const aberta = await so({ mes: "2027-02" });
  ok(aberta.nomes === [DENTRO, SEGUNDA].join() && aberta.total.entrou === 586565, "antes de fechar: as duas, com o dízimo novo", aberta);
  // fecham hoje, pela rotina: a segunda da área (junta-se à primeira) e a da OUTRA área (também se junta à primeira daqui)
  for (const c of [c3, c2]) await q("INSERT INTO EstruturaMudancas (Tipo, CongregacaoId, RecebeId, Em, PorMembroId) VALUES (N'FECHAR', @c, @r, '2027-02-16', @m)", { c, r: c1, m: M.tes });
  const feito = await A("shared/estruturaMudancasDb.js").aplicarMudancas(await L.obterPool(), "2027-02-16");
  ok(feito.fechadas === 2 && feito.falhas === 0, "a rotina fecha as duas", feito);
  RELOGIO.fixar("2027-03-10T15:00:00Z");
  const fev = await so({ mes: "2027-02" }), jan = await so({ mes: "2027-01" }), mar = await so({ mes: "2027-03" });
  ok(JSON.stringify(fev) === JSON.stringify(aberta), "fevereiro continua igual: a que fechou aparece, o total não cai, e a da outra área não entra", fev);
  ok(jan.nomes === [DENTRO, SEGUNDA].join() && jan.total.entrou === 0, "janeiro, em que ela funcionava sem movimento: aparece com zero", jan);
  ok(mar.nomes === DENTRO, "março, depois de fechar: só a que está aberta", mar);
  // a desativada de antes da tela de fechar, sem a data: só no mês em que teve movimento
  await q("UPDATE Congregacoes SET FechadaEm = NULL, JuntadaAId = NULL WHERE CongregacaoId = @c", { c: c3 });
  ok((await so({ mes: "2027-02" })).nomes === fev.nomes && (await so({ mes: "2027-01" })).nomes === DENTRO, "sem a data do fechamento: só no mês com movimento");

  fim("O pastor de área vê só os totais do Financeiro (#330)");
}
principal().catch((e) => { console.error("ERRO NO ROTEIRO:", e); process.exit(2); });
