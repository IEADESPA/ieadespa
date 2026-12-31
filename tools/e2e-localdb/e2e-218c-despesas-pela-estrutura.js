// e2e-218c-despesas-pela-estrutura.js — as despesas da congregação (#137, #217 e #218) com os cargos postos pela ESTRUTURA (#242, #265 e #271), contra o SQL Server
// de verdade e pelas rotas de verdade, sem nenhuma cadeira em Órgãos. Dados de mentira ("... E2E218C", matrículas 997800 a 997899). Prova:
//   1. as migrações 219, 235, 236 e 507 num banco que já tem a 226: rodam duas vezes, e a segunda não muda nada;
//   2. o perfil: o cargo da Geral não recebe as despesas (409); o da congregação recebe;
//   3. o Presidente posto pela Estrutura define o valor e autoriza; quem autorizou não paga; tirado do cargo (#271), não autoriza mais;
//   4. os titulares do Conselho Fiscal postos pela Estrutura conferem a despesa paga (2 de 3 travam); o suplente, não;
//   5. quem tem os dois cargos: a área que só vê não alarga o cadastrar da congregação.
// Base: `BASE=cenario-242 bash rodar.sh roteiro e2e-218c-despesas-pela-estrutura.js`.
const RELOGIO = require("./relogio"); RELOGIO.fixar("2027-02-16T15:00:00Z");
const L = require("./lib");
const { ok, q, um, escalar, fim, path, API, GET, POST } = L;
const { chamarRota } = require("./lib-afm");
const A = (f) => require(path.join(API, f));
const st = A("shared/storage.js");
let guardadas = 0;
st.salvarNotaDespesa = async () => `dsn-${Date.now()}-e2e${++guardadas}`;
st.salvarComprovanteDespesa = async () => `dsc-${Date.now()}-e2e${++guardadas}`;
st.excluirDocumento = async () => true;
st.urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas=teste`;
const HD = A("FinDespesas/index.js"), HF = A("FinFechamento/index.js");

const NOMES = ["adm", "pres", "tes", "cf1", "cf2", "cf3", "suplente", "dirigente"];
const M = Object.fromEntries(NOMES.map((k, i) => [k, 997800 + i]));
const VN = "Vila Nova E2E218C", CE = "Central E2E218C";
const PDF = { tipo: "application/pdf", nome: "nota-de-mentira.pdf", base64: Buffer.from("%PDF-1.4 nota de mentira").toString("base64") };
const res = (r) => `${r && r.status} ${JSON.stringify((r && r.body && (r.body.mensagem || r.body)) || null).slice(0, 260)}`;
const ADM = () => L.GERAL(M.adm, ["estrutura", "permissoes", "pessoas"]);
const estrutura = (acao, corpo, id) => chamarRota("Estrutura/index.js", { metodo: "POST", token: ADM(), corpo, query: {}, headers: {}, binding: { acao, ...(id ? { id: String(id) } : {}) } });
const cargo = (nome, nivel = "GERAL") => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c AND Ativo = 1", { c: nome, n: nivel });
const por = async (nome, k) => estrutura("mandatos", { cargoId: await cargo(nome), posicao: 1, lugar: { tipo: "GLOBAL", id: null }, membroId: M[k], inicio: "2027-02-16" });
const comConcessoes = (k, concessoes) => L.sessao(M[k], { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, concessoes });
/** a sessão com o acesso que os cargos dão de verdade, lido do banco como na entrada */
const pelosCargos = async (k) => comConcessoes(k, (await A("shared/acessoPeloCargo.js").lerAcessoDoCargo(await L.obterPool(), M[k], L.hojeBr())).concessoes);
const TABELAS = ["FinDespesaTipos", "FinDespesasLimites", "EstruturaPerfis", "Funcionalidades", "Papeis"];
async function retrato() {
  const p = [JSON.stringify(await um(`SELECT (SELECT COUNT(*) FROM sys.columns) c, (SELECT COUNT(*) FROM sys.check_constraints) k, (SELECT COUNT(*) FROM sys.indexes) i, (SELECT COUNT(*) FROM sys.foreign_keys) f,
    (SELECT COUNT(*) FROM sys.default_constraints) d`))];
  for (const t of TABELAS) p.push(`${t} ${JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`))}`);
  return p.join(" ");
}

async function principal() {
  console.log("== 1. as migrações num banco que já tem a 226 ==");
  const aplicar = async () => { for (const n of [218, 219, 235, 236, 237, 507]) await L.aplicarMigracao(n); };
  await aplicar();
  const antes = await retrato();
  await aplicar();
  const depois = await retrato();
  ok(antes === depois, "a segunda vez não muda nada (as peças do banco, os tipos, o valor, os perfis, as caixinhas e os papéis)", [antes, depois]);

  await q("INSERT INTO Congregacoes (Nome, Ativa, Numero) VALUES (@a, 1, 7281), (@b, 1, 7282)", { a: VN, b: CE });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @a", { a: VN }), ce = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @a", { a: CE });
  for (const c of [vn, ce]) await q(`INSERT INTO FinCentrosCusto (Codigo, Nome, Tipo, CongregacaoId) SELECT CONCAT(N'CONG_', CongregacaoId), Nome, 'CONGREGACAO', CongregacaoId
    FROM Congregacoes c WHERE CongregacaoId = @c AND NOT EXISTS (SELECT 1 FROM FinCentrosCusto f WHERE f.CongregacaoId = c.CongregacaoId)`, { c });
  for (const k of NOMES) await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
    VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'M', '1980-01-01', '2020-01-01')`, { id: M[k], n: `Pessoa ${k} E2E218C`, c: vn });
  await q("UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > '2027-02-15' THEN Inicio ELSE '2027-02-15' END, Motivo = N'SAIDA_DO_ROL' WHERE EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL; UPDATE Assentos SET DataFim = '2026-01-01' WHERE DataFim IS NULL");

  console.log("== 2. o perfil do cargo ==");
  const tesGeral = await cargo("Tesoureiro Geral"), secLocal = await cargo("Secretário", "CONGREGACAO");
  let r = await estrutura("perfis", { modulos: ["financeiro", "despesas"] }, tesGeral);
  ok(r.status === 409 && /vem do papel/.test(r.body.mensagem), "o cargo da Geral não recebe as despesas: o acesso dele é o do papel", res(r));
  r = await estrutura("perfis", { modulos: ["membros", "despesas_ver"] }, secLocal);
  ok(r.status === 200 && (await q("SELECT Modulo FROM EstruturaPerfis WHERE CargoId = @c", { c: secLocal })).map((x) => x.Modulo).sort().join() === "despesas_ver,membros", "o da congregação recebe", res(r));
  r = await estrutura("perfis", { modulos: ["despesas", "despesas_ver"] }, secLocal);
  ok(r.status === 400, "as duas chaves das despesas juntas: 400", res(r));

  console.log("== 3. o Presidente e a Tesouraria Geral postos pela Estrutura ==");
  for (const [nome, k] of [["Presidente", "pres"], ["Tesoureiro Geral", "tes"], ["1º Titular do Conselho Fiscal", "cf1"], ["2º Titular do Conselho Fiscal", "cf2"], ["3º Titular do Conselho Fiscal", "cf3"],
    ["1º Suplente do Conselho Fiscal", "suplente"]]) { r = await por(nome, k); ok(r.status === 201, `${nome}: posto pela Estrutura`, res(r)); }
  ok(Number(await escalar("SELECT COUNT(*) FROM Assentos WHERE DataFim IS NULL")) === 0, "nenhuma cadeira aberta em Órgãos");
  const pres = await pelosCargos("pres"), tes = await pelosCargos("tes");
  const local = comConcessoes("dirigente", [{ origem: "CARGO", mandatoId: 1, permissoes: ["despesas"], nivel: "CONGREGACAO", escopoCongregacoes: [VN] }]);
  r = await GET(HD, "fila", pres); const doTes = await GET(HD, "fila", tes);
  ok(r.status === 200 && r.body.ehPresidente === true && doTes.status === 200 && doTes.body.ehPresidente === false, "a fila reconhece o Presidente, e só ele", [res(r).slice(0, 80), res(doTes).slice(0, 80)]);
  r = await POST(HD, "limite", tes, { valor: "1.000,00" });
  ok(r.status === 403, "a Tesouraria Geral não muda o valor do Presidente", res(r));
  r = await POST(HD, "limite", pres, { valor: "1.000,00" });
  ok(r.status === 200, "o Presidente define o valor", res(r));
  const tipo = Number(await escalar("SELECT TOP 1 TipoId FROM FinDespesaTipos WHERE Ativo = 1 ORDER BY TipoId"));
  const cadastrar = (token, congregacaoId, detalhe, valor) => POST(HD, "cadastrar", token, { congregacaoId, tipoId: tipo, detalhe, valor, dia: "2027-02-10", quemPaga: "GERAL", nota: PDF });
  const nova = async (detalhe) => { const x = await cadastrar(local, vn, detalhe, "1.500,00"); if (x.status !== 201) throw new Error(`cadastrar: ${res(x)}`);
    const y = await POST(HD, "aceitar", tes, { id: x.body.id, jeito: "FIXA" }); if (y.status !== 200) throw new Error(`aceitar: ${res(y)}`); return x.body.id; };
  const id = await nova("primeira"), segunda = await nova("segunda");
  ok((await escalar("SELECT Situacao FROM FinDespesas WHERE DespesaId = @i", { i: id })) === "PRESIDENTE", "acima do valor, vai ao Presidente");
  ok((await POST(HD, "autorizar", tes, { id })).status === 403, "a Tesouraria Geral não autoriza");
  ok((await POST(HD, "autorizar", pres, { id })).status === 200, "o Presidente autoriza");
  r = await POST(HD, "pagar", pres, { id, de: "CONTA_GERAL", dia: "2027-02-15", comprovante: PDF });
  ok(r.status >= 400 && r.status < 500 && !(await escalar("SELECT PagoPor FROM FinDespesas WHERE DespesaId = @i", { i: id })), "quem autorizou não paga", res(r));
  r = await POST(HD, "pagar", tes, { id, de: "CONTA_GERAL", dia: "2027-02-15", comprovante: PDF });
  ok(r.status === 200, "a Tesouraria Geral paga", res(r));

  console.log("== 4. o Conselho Fiscal posto pela Estrutura ==");
  const cf1 = await pelosCargos("cf1"), cf2 = await pelosCargos("cf2"), suplente = await pelosCargos("suplente");
  const conferir = (token) => POST(HF, "conferir", token, { nota: `D${id}`, voto: "CONFERE" });
  const naFila = async (token) => { const x = await GET(HF, "", token, { mes: "2027-02", nivel: "conselho" }); return { x, nota: ((x.body && x.body.notas) || []).find((n) => n.id === `D${id}`) }; };
  let f = await naFila(cf1);
  ok(f.x.status === 200 && f.nota && f.nota.possoConferir === true && f.nota.votos.length === 3, "a despesa paga está na fila, com os 3 titulares", f.nota || res(f.x));
  r = await conferir(suplente);
  ok(r.status === 403, "o suplente não confere", res(r));
  r = await conferir(cf1); const r2 = await conferir(cf2);
  f = await naFila(cf1);
  ok([200, 201].includes(r.status) && [200, 201].includes(r2.status) && f.nota.estado === "travada", "2 dos 3 conferem e a despesa trava", [res(r), res(r2), f.nota.estado]);

  console.log("== 5. os dois cargos: a congregação cadastra, a área só vê ==");
  const DA_CONG = { origem: "CARGO", mandatoId: 1, permissoes: ["despesas"], nivel: "CONGREGACAO", escopoCongregacoes: [VN] };
  const area = (permissao) => ({ origem: "CARGO", mandatoId: 2, permissoes: [permissao], nivel: "AREA", escopoCongregacoes: [VN, CE] });
  const dois = comConcessoes("dirigente", [DA_CONG, area("despesas_ver")]), areaCadastra = comConcessoes("dirigente", [DA_CONG, area("despesas")]);
  const ver = async (token, c) => (await GET(HD, "", token, { congregacaoId: c })).body.cadastra;
  ok((await ver(dois, vn)) === true && (await ver(dois, ce)) === false, "vê as duas; o cadastrar é só o da congregação dela");
  const quantas = () => escalar("SELECT COUNT(*) FROM FinDespesas"), n0 = await quantas();
  r = await cadastrar(dois, ce, "fora", "90,00");
  ok(r.status === 404 && (await quantas()) === n0, "cadastrar na outra congregação: recusado, nada muda", res(r));
  ok((await cadastrar(dois, vn, "dela", "90,00")).status === 201, "na dela, cadastra");
  ok((await cadastrar(areaCadastra, ce, "pela área", "90,00")).status === 201, "a área com a permissão de cadastrar segue cadastrando pela congregação dela (r38)");

  console.log("== 6. tirado do cargo (#271) ==");
  const mandato = await escalar("SELECT MandatoId FROM EstruturaMandatos WHERE MembroId = @m AND EncerradoEm IS NULL", { m: M.pres });
  r = await estrutura("tirar", { motivo: "Posto por engano: era outro irmão com o mesmo nome." }, mandato);
  ok(r.status === 200, "a Geral tira o Presidente do cargo", res(r));
  ok((await GET(HD, "fila", await pelosCargos("pres"))).status === 403, "na entrada seguinte, ele não abre mais as despesas da Geral");
  r = await POST(HD, "autorizar", pres, { id: segunda });
  ok(r.status === 403 && (await escalar("SELECT Situacao FROM FinDespesas WHERE DespesaId = @i", { i: segunda })) === "PRESIDENTE", "quem deixou de ser o Presidente não autoriza mais, nem com a sessão ainda aberta", res(r));
}
principal().catch((e) => ok(false, "o roteiro não acabou", String((e && e.stack) || e).slice(0, 600))).finally(() => fim("e2e-218c"));
