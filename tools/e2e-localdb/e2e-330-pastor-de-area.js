// e2e-330-pastor-de-area.js — o pastor de área VÊ, sem lançar, o Financeiro das congregações da área dele (#330, 30/12/2026), contra o SQL Server de verdade
// e pelas rotas de verdade, com o acesso que o CARGO dá (o mandato, o termo aceito e o perfil), lido do banco como na entrada. Dados de mentira
// ("... Dentro E2E330", "... Fora E2E330"; matrículas 997300 a 997399). Prova:
//   1. a migração 510: roda duas vezes e a segunda não muda nada; os outros cargos ficam iguais; o que a Geral tirou na tela não volta;
//   2. ele vê a congregação da área em cada tela, sem poder agir em nenhuma;
//   3. a VARREDURA: cada rota que pede o Financeiro, em cada ação de leitura, com os números da congregação de fora: nada de fora sai na resposta;
//   4. a varredura das gravações: cada rota, cada ação, na congregação DELE: 403 (ou 404/405) e nada muda no banco;
//   5. quem é também tesoureiro de uma congregação lança só nela; o dirigente e a secretária continuam sem o Financeiro.
// Base: um banco com todas as migrações até a 509:  BASE=cenario-509 bash rodar.sh roteiro e2e-330-pastor-de-area.js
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
const H = Object.fromEntries(["FinBlocos", "FinLancamentos", "FinRepasses", "FinDizimoDigital", "FinDespesas", "FinMural", "FinRelatorioMes", "FinSaldoCongregacoes", "FinRateio", "FinGraficos"]
  .map((n) => [n, A(`${n}/index.js`)]));

const M = { pastor: 997300, tes: 997301, dentro: 997302, fora: 997303, tesDentro: 997304, tesFora: 997305, dirigente: 997306, secretaria: 997307 };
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
  for (const n of [236, 237, 238]) await L.aplicarMigracao(n);
  console.log("== 1. a migração 510 ==");
  const pastorCargo = await cargoDe("AREA", "Pastor de área");
  const outros = () => q("SELECT CargoId, Modulo FROM EstruturaPerfis WHERE CargoId <> @c ORDER BY CargoId, Modulo", { c: pastorCargo }).then(JSON.stringify);
  const outrosAntes = await outros();
  ok(await perfilDe(pastorCargo) === "estrutura,membros", "antes: o pastor de área tem Membros e Estrutura", await perfilDe(pastorCargo));
  await L.aplicarMigracao(510);
  ok(await perfilDe(pastorCargo) === "despesas_ver,estrutura,financas_ver,membros", "depois: vê o Financeiro e as despesas", await perfilDe(pastorCargo));
  let antes = await retrato();
  await L.aplicarMigracao(510); await L.aplicarMigracao(507);
  ok((await retrato()) === antes, "a segunda vez (e a 507 de novo) não muda nada");
  ok((await outros()) === outrosAntes, "nenhum outro cargo mudou");
  const salvarPerfil = (modulos) => chamarRota("Estrutura/index.js", { metodo: "POST", token: geral, corpo: { modulos }, binding: { acao: "perfis", id: String(pastorCargo) } });
  let r = await salvarPerfil(["membros", "financeiro", "financas_ver"]);
  ok(r.status === 400, "o Financeiro inteiro e o só ver juntos: 400", res(r));
  r = await salvarPerfil(["membros", "estrutura"]);
  ok(r.status === 200, "a Geral tira o Financeiro do pastor na tela", res(r));
  await L.aplicarMigracao(510);
  ok(await perfilDe(pastorCargo) === "estrutura,membros", "o que a Geral tirou não volta com a migração", await perfilDe(pastorCargo));
  r = await salvarPerfil(["membros", "estrutura", "financas_ver", "despesas_ver"]);
  ok(r.status === 200 && await perfilDe(pastorCargo) === "despesas_ver,estrutura,financas_ver,membros", "e ela devolve pela tela", res(r));

  console.log("== o cenário: duas áreas, com dinheiro nas duas ==");
  const regiao = await escalar("SELECT TOP 1 RegiaoId FROM Areas ORDER BY AreaId");
  const area = async (nome) => escalar("INSERT INTO Areas (Nome, RegiaoId) OUTPUT INSERTED.AreaId VALUES (@n, @r)", { n: nome, r: regiao });
  const a1 = await area("Área Dentro E2E330"), a2 = await area("Área Fora E2E330");
  const cong = async (nome, a, n) => escalar("INSERT INTO Congregacoes (Nome, Ativa, Numero, AreaId) OUTPUT INSERTED.CongregacaoId VALUES (@n, 1, @num, @a)", { n: nome, a, num: n });
  const c1 = await cong(DENTRO, a1, 7331), c3 = await cong(SEGUNDA, a1, 7333), c2 = await cong(FORA, a2, 7332);
  for (const c of [c1, c2, c3]) await q(`INSERT INTO FinCentrosCusto (Codigo, Nome, Tipo, CongregacaoId) SELECT CONCAT(N'CONG_', CongregacaoId), Nome, 'CONGREGACAO', CongregacaoId
    FROM Congregacoes c WHERE CongregacaoId = @c AND NOT EXISTS (SELECT 1 FROM FinCentrosCusto f WHERE f.CongregacaoId = c.CongregacaoId)`, { c });
  const NOMES = { pastor: "Pastor", tes: "Tesoureiro da Geral", dentro: "Dizimista Dentro", fora: "Dizimista Fora", tesDentro: "Tesoureira Dentro", tesFora: "Tesoureira Fora", dirigente: "Dirigente Dentro", secretaria: "Secretaria Dentro" };
  for (const [k, id] of Object.entries(M)) await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
    VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'M', '1980-01-01', '2020-01-01')`, { id, n: `${NOMES[k]} E2E330`, c: /ora$/.test(k) ? c2 : c1 });
  await porNoCargo(M.pastor, "AREA", "Pastor de área", a1);
  await porNoCargo(M.tesDentro, "CONGREGACAO", "Tesoureiro", c1);
  await porNoCargo(M.tesFora, "CONGREGACAO", "Tesoureiro", c2);
  await porNoCargo(M.dirigente, "CONGREGACAO", "Dirigente", c1);
  await porNoCargo(M.secretaria, "CONGREGACAO", "Secretário", c1);
  const pastor = await pelosCargos(M.pastor);
  const visao = L.auth.getSessao(pastor);
  ok(visao.nivel === "AREA" && [...visao.escopoCongregacoes].sort().join() === [DENTRO, SEGUNDA].sort().join() && visao.permissoes.includes("financeiro_ver") && !visao.permissoes.includes("financeiro")
    && visao.permissoes.includes("despesas_ver") && !visao.permissoes.includes("despesas"), "o cargo dá o só ver, na área dele", [visao.nivel, visao.escopoCongregacoes, visao.permissoes]);

  const tipoId = await escalar("SELECT TOP 1 TipoId FROM FinDespesaTipos WHERE Ativo = 1 ORDER BY TipoId");
  const blocoDe = {};
  for (const [c, folha] of [[c1, 730001], [c2, 731001]]) {
    r = await POST(H.FinBlocos, "ja-entregues", geral, { congregacaoId: c, pessoa: { membroId: c === c1 ? M.tesDentro : M.tesFora }, linhas: [{ recibo: folha }] });
    blocoDe[c] = await escalar("SELECT TOP 1 BlocoId FROM FinBlocos WHERE CongregacaoId = @c", { c });
    ok(!!blocoDe[c], `um bloco na congregação ${c}`, res(r));
  }
  const tesDentro = await pelosCargos(M.tesDentro), tesFora = await pelosCargos(M.tesFora);
  for (const [token, c, folha, quem, valor] of [[tesDentro, c1, 730001, M.dentro, "4321,09"], [tesFora, c2, 731001, M.fora, "7531,09"]]) {
    r = await POST(H.FinLancamentos, "salvar", token, { congregacaoId: c, dia: "2027-02-07", linhas: [{ folha, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor, pessoa: { membroId: quem } }] });
    ok(r.status === 200, `um dízimo na congregação ${c}`, res(r));
    r = await POST(H.FinDespesas, "cadastrar", token, { congregacaoId: c, tipoId, detalhe: c === c1 ? "Conta Dentro E2E330" : "Conta Fora E2E330",
      valor: c === c1 ? "43,20" : "75,32", quemPaga: "GERAL", dia: "2027-02-20", repete: false });
    ok(r.status === 201, `uma despesa na congregação ${c}`, res(r));
    r = await POST(H.FinRepasses, "mandar", token, { congregacaoId: c, vaiLevar: c === c1 ? "4321,09" : "7531,09", ultimo: false });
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

  console.log("== 2. o que ele vê, e que em nada age ==");
  const ver = async (nome, acao, query) => { const x = await GET(H[nome], acao, pastor, query); return { x, t: JSON.stringify(x.body) }; };
  for (const [titulo, nome, campo] of [["Lançamentos", "FinLancamentos", "podeLancar"], ["Repasses", "FinRepasses", "podeMandar"], ["Dízimos por Pix", "FinDizimoDigital", "podeLigar"], ["Despesas", "FinDespesas", "cadastra"]]) {
    const { x } = await ver(nome, "", { congregacaoId: c1 });
    ok(x.status === 200 && x.body[campo] === false, `${titulo}: vê a congregação da área e não age`, [x.status, x.body && x.body[campo]]);
  }
  let v = await ver("FinLancamentos", "", { congregacaoId: c1 });
  console.log(`      na planilha dos lançamentos: o nome da pessoa ${v.t.includes("Dizimista Dentro E2E330") ? "APARECE" : "não aparece"}, o valor ${/4321[.,]09|432109/.test(v.t) ? "APARECE" : "não aparece"}`);
  ok(v.t.includes("Dizimista Dentro E2E330") && /4321[.,]?09/.test(v.t), "a planilha traz o nome e o valor de cada dízimo, como para a tesouraria da área");
  v = await ver("FinMural", "", { congregacaoId: c1 });
  ok(v.x.status === 200, "o mural da congregação da área abre", res(v.x));
  for (const [nome, acao] of [["FinLancamentos", "area"], ["FinRepasses", "area"], ["FinDizimoDigital", "area"], ["FinDespesas", "area"], ["FinRelatorioMes", ""], ["FinSaldoCongregacoes", ""], ["FinRateio", ""], ["FinGraficos", ""], ["FinBlocos", ""], ["FinLancamentos", "congregacoes"]]) {
    v = await ver(nome, acao);
    ok(v.x.status === 200 && v.t.includes(DENTRO) && !v.t.includes("Fora E2E330"), `${nome}${acao ? `/${acao}` : ""}: a lista da área, só com as congregações dela`, res(v.x));
  }

  console.log("== 3. a varredura das leituras ==");
  const pastas = fs.readdirSync(API).filter((d) => fs.existsSync(path.join(API, d, "function.json"))
    && /"(financeiro|tesouraria_departamental)"|exigirAcessoPdq/.test(fs.readFileSync(path.join(API, d, "index.js"), "utf8")));
  const ids = [];
  for (const [t, col, where] of [["FinLancamentos", "LancamentoId", "CongregacaoId"], ["FinRepasses", "RepasseId", "CongregacaoId"], ["FinDespesas", "DespesaId", "CongregacaoId"], ["FinDizimosDigitais", "DizimoDigitalId", "CongregacaoId"],
    ["ConciliacoesTesouraria", "ConciliacaoId", "CongregacaoId"], ["BensPatrimoniais", "BemId", "CongregacaoId"], ["FinBlocos", "BlocoId", "CongregacaoId"]]) {
    for (const x of await q(`SELECT ${col} id FROM ${t} WHERE ${where} = @c`, { c: c2 }).catch(() => [])) ids.push(Number(x.id));
  }
  const unicos = [...new Set(ids)];
  const consultas = [{}, { mes: "2027-02-01" }, { mes: "2027-01-01" }, { ano: 2026, mes: 12, departamentoId: depto }, { mesReferencia: "2026-12", mes: "2026-12", ano: 2026, congregacaoId: c2, congregacao: c2 },
    { congregacaoId: c2, congregacao: c2, mes: "2027-02-01", bloco: blocoDe[c2], folha: 731001, centroCusto: "LOCAL" }, { q: "E2E330", procura: "E2E330", termo: "E2E330", buscaMembro: "E2E330", busca: "E2E330" }, { centroCusto: "GERAL", todas: 1, nivel: "conselho", minhas: 1 }];
  const DE_FORA = /Fora E2E330|Fora-E2E330|7531|753109|75[.,]3[12]/;
  const lista = [], estouros = [];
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
    for (const acao of palavra ? acoes : [undefined]) for (const query of [...consultas, ...unicos.map((id) => ({ id, folha: id, bemId: id, congregacao: c2, congregacaoId: c2, bloco: id, qual: "nota" }))]) {
      for (const id of nomes.some((n) => /id$/i.test(n)) ? [undefined, ...unicos.slice(0, 12)] : [undefined]) {
        const binding = {}; if (palavra && acao) binding[palavra] = acao;
        for (const n of nomes) if (/id$/i.test(n) && id !== undefined) binding[n] = String(id);
        let x; try { x = await chamarRota(`${d}/index.js`, { metodo: "GET", token, query, binding }); } catch (e) { estouros.push(`${d}/${acao || ""} ${e.message.slice(0, 80)}`); continue; }
        pedidos++;
        const texto = JSON.stringify(x.body === undefined ? null : x.body);
        if (x.status >= 500) estouros.push(`${d}/${acao || ""} ${x.status}`);
        if (DE_FORA.test(texto)) alheias.push(`${d}${acao ? `/${acao}` : ""} ${JSON.stringify(query)} → ${texto.slice(Math.max(0, texto.search(DE_FORA) - 60), texto.search(DE_FORA) + 40)}`);
      }
    }
  }
  return [...new Map(alheias.map((x) => [x.split(" ")[0], x])).values()];
  };
  const unicas = await varrer(pastor);
  console.log(`      ${lista.filter((x) => x.metodos.includes("GET")).length} rotas de leitura, ${pedidos} pedidos`);
  ok(unicas.length === 0, "nada da outra área sai em nenhuma leitura", unicas.length ? `\n${unicas.join("\n")}` : undefined);
  if (estouros.length) console.log(`      (erros com pedidos malformados, de antes: ${[...new Set(estouros)].slice(0, 12).join(" | ")})`);
  ok((await retrato()) === antes, "nenhuma leitura gravou nada");
  // a contraprova: os mesmos pedidos com quem vê a outra área acham o que é dela (a varredura vazia acima não é por falta de dado)
  const daFora = await varrer(tesFora), daGeral = await varrer(geral);
  ok(daFora.length >= 5 && daGeral.length >= 8, "a contraprova: a tesoureira da outra congregação e a Geral acham o que é dela", [daFora.length, daGeral.length]);
  console.log(`      a Geral acha em: ${daGeral.map((x) => x.split(" ")[0]).join(", ")}`);
  antes = await retrato();

  console.log("== 4. a varredura das gravações, na congregação dele ==");
  const meus = {}; for (const [t, col] of [["FinLancamentos", "LancamentoId"], ["FinRepasses", "RepasseId"], ["FinDespesas", "DespesaId"], ["FinDizimosDigitais", "DizimoDigitalId"]]) meus[t] = await escalar(`SELECT TOP 1 ${col} FROM ${t} WHERE CongregacaoId = @c`, { c: c1 });
  const passou = []; let gravacoes = 0;
  for (const { d, nomes, palavra, acoes, metodos } of lista) for (const metodo of metodos.filter((m) => ["POST", "PUT", "PATCH", "DELETE"].includes(m))) for (const acao of palavra ? acoes : [undefined]) for (const id of [meus.FinDespesas, meus.FinDizimosDigitais]) {
    const binding = {}; if (palavra && acao) binding[palavra] = acao; for (const n of nomes) if (/id$/i.test(n)) binding[n] = String(id);
    const corpo = { id, congregacaoId: c1, congregacao: c1, dia: "2027-02-09", folha: 730002, vaiLevar: "10,00", ultimo: false, motivo: "teste da varredura", valor: "10,00", nota: PDF, comprovante: PDF, mes: "2027-02-01", bloco: blocoDe[c1],
      descricao: "varredura", tipoId: 1, tipo: "BAZAR", linhas: [{ folha: 730002, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor: "10,00", pessoa: { membroId: M.dentro } }], situacao: "CANCELADA", membroId: M.dentro, departamentoId: depto };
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
  r = await POST(H.FinLancamentos, "salvar", dois, { congregacaoId: c1, dia: "2027-02-14", linhas: linhas(730002) });
  ok(r.status === 200, "pastor de área e tesoureiro da congregação: lança nela", res(r));
  const naOutra = await POST(H.FinLancamentos, "salvar", dois, { congregacaoId: c3, dia: "2027-02-14", linhas: linhas(730003) });
  ok(naOutra.status === 404, "e não lança na outra da área, que ele só vê", res(naOutra));
  r = await GET(H.FinLancamentos, "", dois, { congregacaoId: c3 });
  ok(r.status === 200 && r.body.podeLancar === false, "a outra, ele vê sem lançar", res(r).slice(0, 80));
  for (const k of ["dirigente", "secretaria"]) {
    const t = await pelosCargos(M[k]);
    ok((await GET(H.FinLancamentos, "", t, { congregacaoId: c1 })).status === 403 && (await GET(H.FinDespesas, "", t, { congregacaoId: c1 })).status === 200, `${k}: continua só com as Saídas`);
  }
  fim("O pastor de área vê o Financeiro da área (#330)");
}
principal().catch((e) => { console.error("ERRO NO ROTEIRO:", e); process.exit(2); });
