// e2e-333-excluir-congregacao.js — EXCLUIR A CONGREGAÇÃO desativada e vazia, e trazer de volta (issue #333; migração 512; 30/12/2026), contra o SQL
// Server de verdade. Só dados de mentira. Prova:
//  - só a Geral, com a SENHA; a que não existe tem a MESMA resposta 403 para quem não pode; a senha errada e o lixo não gravam nada, nunca 500;
//  - a vazia sai (o que o sistema criou não conta) e some das listas, do site, do mapa e das contagens; nada se apaga; as sessões caem, menos a de quem fez;
//  - cada caso de não vazia é recusado, com o que falta (pessoa, cargo, ponto, dinheiro, bloco, pedido, mudança marcada, outros), e nada muda; a Sede nunca;
//  - trazer de volta religa o centro, o órgão, a área e o número; a congregação nova não repete número (nem com o número só no nome);
//  - dois ao mesmo tempo: duas exclusões, uma só vale; uma pessoa entrando na hora, a exclusão espera e recusa; a volta e a nova, números diferentes;
//  - a importação avisa quem está numa excluída (na prévia e na que foi excluída depois da prévia) e não cria a pessoa nela.
// `BASE=cenario-509 bash rodar.sh roteiro e2e-333-excluir-congregacao.js`
process.env.AUTH_SECRET = "segredo-da-exclusao-de-congregacao-" + "x".repeat(24);
const crypto = require("crypto");
const { spawn } = require("child_process");
const L = require("./lib");
const { path } = L;

const T = "E2E333";
const M = { geral: 997331, local: 997332 };
const SENHA = "Geral-Senha-333";
const S = {};
const fator = () => ({ via: "CHAVE", em: Date.now() });
const TOKENS = {
  geral: () => L.sessao(M.geral, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura", "pessoas"], sid: S.geral || process.env.SID_E2E333 }),
  local: () => L.sessao(M.local, { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [`Casa ${T}`], permissoes: ["estrutura"], sid: S.local }),
  area: () => L.LIDER(M.local, ["estrutura"], [`Casa ${T}`], "AREA"),
  semEstrutura: () => L.GERAL(M.local, ["pessoas"])
};

// a corrida de verdade: cada pedido num processo próprio, soltos no mesmo instante; `sqlSolto`: um comando de outro cadastro no meio
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const espera = spec.t0 + (spec.depois || 0) - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  let saida;
  try {
    if (spec.sqlSolto) { await L.q(spec.sqlSolto); saida = { status: 0 }; }
    else if (spec.rota) {
      const res = await chamarRota(spec.rota, { metodo: "POST", binding: spec.binding, token: TOKENS.geral(), corpo: spec.corpo });
      saida = { status: res.status, body: res.body };
    }
    else {
      const res = await chamarRota("EstruturaIgrejas/index.js", { metodo: "POST", binding: { acao: spec.acao, id: spec.id }, token: TOKENS.geral(), corpo: spec.corpo });
      saida = { status: res.status, body: res.body };
    }
  } catch (e) { saida = { status: 500, erro: e && e.message }; }
  process.stdout.write("@@RESULTADO@@" + JSON.stringify(saida) + "\n");
  L.shimEncerrar();
}
async function disparar(specs) {
  const t0 = Date.now() + 7000 + specs.length * 800;
  return Promise.all(specs.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { erro: "sem resultado" }); });
  })));
}

async function principal() {
  const { ok, q, escalar, um } = L;
  const { chamarRota } = require("./lib-afm");
  const pool = await L.obterPool();
  await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  await L.aplicarMigracao(512);
  await L.aplicarMigracao(512);   // repetível
  ok(await escalar("SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Congregacoes') AND name IN (N'ExcluidaEm', N'ExcluidaPor')") === 2
    && await escalar("SELECT COUNT(*) FROM sys.check_constraints WHERE name = N'CK_Congregacoes_Excluida'") === 1, "a migração 512, duas vezes: as duas colunas e a trava, uma vez só");

  const I = (quem, metodo, acao, id, corpo) => chamarRota("EstruturaIgrejas/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: quem ? TOKENS[quem]() : undefined, corpo });
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4));
  const amanha = new Date(Date.parse(hoje + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);
  const senhaDePe = () => require(path.join(L.API, "shared/senhaPessoa")).gravarSenha(pool, M.geral, SENHA);
  const novaSessao = async (...quem) => {
    for (const k of quem) { S[k] = crypto.randomUUID(); await q("INSERT INTO SessoesAtivas (SessaoId, MembroId) VALUES (@s, @m)", { s: S[k], m: M[k] }); }
  };
  const caiu = (k) => escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: S[k] });
  const linha = (id) => um(`SELECT CAST(Ativa AS INT) AS Ativa, CONVERT(char(10), ExcluidaEm, 23) AS Em, ExcluidaPor, FechadaEm, Numero, AreaId, Nome FROM Congregacoes WHERE CongregacaoId = @c`, { c: id });
  const semTransacao = async (r) => ok(await escalar("SELECT @@TRANCOUNT") === 0, `${r}: nenhuma transação ficou aberta`);

  console.log("== o cenário ==");
  await q(`INSERT INTO Areas (Nome, Ativa, Numero) VALUES (N'Área ${T}', 1, 833)`);
  const area = await escalar(`SELECT AreaId FROM Areas WHERE Nome = N'Área ${T}'`);
  const pess = (id, nome, c) => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento)
    VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'M', '1980-01-01')`, { id, n: nome, c });
  // a casa das pessoas do roteiro, direto no banco, com o número SÓ no nome (como na produção)
  const base = Math.max(800, Number(await escalar("SELECT ISNULL(MAX(Numero), 0) FROM Congregacoes")) + 1);
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Slug) VALUES (@n, 1, @a, N'casa-e2e333')`, { n: `Casa ${T}`, a: area });
  const casa = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: `Casa ${T}` });
  await pess(M.geral, `Gilda da Geral ${T}`, casa);
  await pess(M.local, `Lauro do Local ${T}`, casa);
  await senhaDePe();
  await novaSessao("geral", "local");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Slug) VALUES (@n, 1, @a, N'so-no-nome-e2e333')`, { n: `${base} - Só no Nome ${T}`, a: area });
  const soNome = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Slug = N'so-no-nome-e2e333'");
  // as outras nascem pela rota, como na vida: com o órgão, o centro de custo, a área e o número
  const nova = async (nome) => {
    const r = await I("geral", "POST", "nova", undefined, { nome: `${nome} ${T}`, areaId: area, abertaEm: hoje, senha: SENHA });
    if (r.status !== 201) console.log("  [nova]", r.status, JSON.stringify(r.body));
    return { id: r.body.congregacaoId, numero: await escalar("SELECT Numero FROM Congregacoes WHERE CongregacaoId = @c", { c: r.body.congregacaoId || 0 }), r };
  };
  const vazia = await nova("Vazia");
  ok(vazia.r.status === 201 && vazia.numero === base + 1, `a nova conta o número que só o nome guarda (${base}): recebe ${base + 1}, sem repetir`, JSON.stringify([vazia.numero, vazia.r.body]));
  const cheia = await nova("Cheia");
  ok(cheia.numero === base + 2, "a seguinte, mais um");
  await novaSessao("geral", "local");

  console.log("== quem pode ==");
  for (const quem of ["local", "area", "semEstrutura"]) {
    for (const [metodo, acao] of [["GET", "excluir"], ["POST", "excluir"], ["POST", "trazer"]]) {
      const a = await I(quem, metodo, acao, vazia.id, { senha: SENHA }), b = await I(quem, metodo, acao, 99999999, { senha: SENHA });
      ok(a.status === 403 && JSON.stringify(a.body) === JSON.stringify(b.body), `${quem}: ${metodo} ${acao}, 403 (o MESMO para a que não existe)`, JSON.stringify([a.status, b.status]));
    }
  }
  ok((await I(null, "POST", "excluir", vazia.id, { senha: SENHA })).status === 401, "sem sessão: 401");
  ok((await I("geral", "GET", "excluir", 99999999)).status === 404 && (await I("geral", "POST", "excluir", 99999999, { senha: SENHA })).status === 404
    && (await I("geral", "POST", "trazer", 99999999, { senha: SENHA })).status === 404, "a que não existe: 404 nos três");
  for (const lixo of L.LIXO) {
    for (const acao of ["excluir", "trazer"]) {
      const r = await I("geral", "POST", acao, vazia.id, { senha: lixo });
      ok([400, 422, 429].includes(r.status), `lixo na senha de ${acao}: recusado, nunca 500`, r.status);
    }
  }
  await senhaDePe();
  ok((await I("geral", "POST", "excluir", vazia.id, { senha: "outra-senha" })).status === 422, "a senha errada: 422");
  await senhaDePe();
  ok((await linha(vazia.id)).Ativa === 1, "nada disso excluiu");

  console.log("== cada caso de não vazia ==");
  const recusada = async (rotulo, chave, por, tirar, id = cheia.id) => {
    await por();
    const f = await I("geral", "GET", "excluir", id);
    const antes = JSON.stringify(await linha(id));
    const r = await I("geral", "POST", "excluir", id, { senha: SENHA });
    ok(f.body.tem && f.body.tem.map((x) => x.chave).join() === chave && r.status === 409 && r.body.tem && r.body.tem.map((x) => x.chave).join() === chave,
      `com ${rotulo}: a tela diz o que falta e a exclusão é recusada (409)`, JSON.stringify([f.body.tem, r.status, r.body]));
    ok(JSON.stringify(await linha(id)) === antes && await escalar("SELECT CAST(Ativo AS INT) FROM FinCentrosCusto WHERE CongregacaoId = @c", { c: id }) === 1, `com ${rotulo}: nada mudou`);
    await tirar();
  };
  const c = cheia.id;
  await recusada("uma pessoa", "pessoas", () => pess(997340, `Pedro ${T}`, c), () => q("DELETE FROM MembroReferencia WHERE MembroId = 997340"));
  await recusada("uma pessoa já desligada", "pessoas", async () => { await pess(997340, `Pedro ${T}`, c); await q("UPDATE MembroReferencia SET Status = N'DESLIGADO' WHERE MembroId = 997340"); },
    () => q("DELETE FROM MembroReferencia WHERE MembroId = 997340"));
  await recusada("um cargo", "cargos", () => q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim)
    SELECT TOP 1 CargoId, 1, N'CONGREGACAO', @c, @m, @i, @f FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Dirigente'`, { c, m: M.local, i: `${ano}-01-01`, f: `${ano}-12-31` }),
  () => q("DELETE FROM EstruturaMandatos WHERE EscopoTipo = N'CONGREGACAO' AND EscopoId = @c", { c }));
  await recusada("um acesso", "cargos", () => q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) SELECT TOP 1 @m, PapelId, N'CONGREGACAO', @c FROM Papeis", { m: M.local, c }),
    () => q("DELETE FROM Lideranca WHERE EscopoTipo = N'CONGREGACAO' AND EscopoId = @c", { c }));
  await recusada("um ponto de culto", "pontos", () => q("INSERT INTO ExtensoesTenda (Nome, CongregacaoMaeId, Ativa) VALUES (N'Ponto E2E333', @c, 1)", { c }),
    () => q("DELETE FROM ExtensoesTenda WHERE CongregacaoMaeId = @c", { c }));
  await recusada("saldo de abertura", "dinheiro", () => q(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, CriadoPor)
    SELECT CentroCustoId, 'ABERTURA', 150.50, @h, @m FROM FinCentrosCusto WHERE CongregacaoId = @c`, { c, h: hoje, m: M.geral }),
  () => q("DELETE m FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId WHERE cc.CongregacaoId = @c", { c }));
  await recusada("um bloco de recibo", "blocos", async () => {
    const cols = (await q("SELECT name, TYPE_NAME(user_type_id) AS t FROM sys.columns WHERE object_id = OBJECT_ID(N'FinLotesGrafica') AND is_nullable = 0 AND default_object_id = 0 AND is_identity = 0 AND is_computed = 0"));
    const valor = (x) => (/date/.test(x.t) ? `'${hoje}'` : /char/.test(x.t) ? "N'E'" : x.name === "RegistradoPor" || x.name === "CriadoPor" || /Por$/.test(x.name) ? M.geral : 901);
    await q("ALTER TABLE FinLotesGrafica NOCHECK CONSTRAINT ALL");
    await q(`INSERT INTO FinLotesGrafica (${cols.map((x) => x.name).join(", ")}) VALUES (${cols.map(valor).join(", ")})`);
    await q(`INSERT INTO FinBlocos (LoteId, Numero, PrimeiraFolha, UltimaFolha, Situacao, CongregacaoId, ChegouEm, EntregueEm)
      SELECT MAX(LoteId), 99001, 9900001, 9900050, 'ENTREGUE', @c, @h, @h FROM FinLotesGrafica`, { c, h: hoje });
  }, () => q("DELETE FROM FinBlocos WHERE CongregacaoId = @c", { c }));
  await recusada("uma transferência esperando", "pedidos", () => q(`INSERT INTO TransferenciasCongregacao (MembroId, CongregacaoOrigemId, CongregacaoDestinoId, Regra, PedidoComo, PedidoPor)
    VALUES (@m, @o, @c, N'ENTRE_AREAS', N'GERAL', @g)`, { m: M.local, o: casa, c, g: M.geral }), () => q("DELETE FROM TransferenciasCongregacao WHERE CongregacaoDestinoId = @c", { c }));
  await recusada("uma mudança marcada", "marcada", () => q(`INSERT INTO EstruturaMudancas (Tipo, CongregacaoId, RecebeId, Em, PorMembroId) VALUES (N'FECHAR', @s, @c, @a, @g)`,
    { s: soNome, c, a: amanha, g: M.geral }), () => q("DELETE FROM EstruturaMudancas WHERE RecebeId = @c", { c }));
  await recusada("um culto na escala de voluntários ou patrimônio", "outros", () => q(`INSERT INTO BensPatrimoniais (Tipo, Descricao, ValorAquisicao, DataAquisicao, RegistradoPor, CongregacaoId)
    VALUES ((SELECT TOP 1 v FROM (VALUES (N'MOVEL')) x(v)), N'Som ${T}', 10, @h, @g, @c)`, { h: hoje, g: M.geral, c }), () => q("DELETE FROM BensPatrimoniais WHERE CongregacaoId = @c", { c }));
  const antigoSlug = await escalar("SELECT Slug FROM Congregacoes WHERE CongregacaoId = @c", { c });
  const slugDaSede = await escalar("SELECT COUNT(*) FROM Congregacoes WHERE Slug = N'sede'");
  if (!slugDaSede) {
    await q("UPDATE Congregacoes SET Slug = N'sede' WHERE CongregacaoId = @c", { c });
    const r = await I("geral", "POST", "excluir", c, { senha: SENHA });
    ok(r.status === 409 && /Sede/.test(r.body.mensagem) && (await linha(c)).Ativa === 1, "a Sede, mesmo vazia: nunca", JSON.stringify(r.body));
    await q("UPDATE Congregacoes SET Slug = @s WHERE CongregacaoId = @c", { c, s: antigoSlug });
  }
  await semTransacao("depois das recusas");

  console.log("== excluir a vazia ==");
  const lista = async (rota, opc = {}) => JSON.stringify((await chamarRota(rota, { token: TOKENS.geral(), ...opc })).body);
  const onde = async () => ({
    site: await lista("CongregacoesPublico/index.js", { token: undefined }), cadastro: await lista("GestaoCongregacoes/index.js"),
    catalogo: await lista("GestaoCatalogos/index.js", { binding: { catalogo: "congregacoes" } }), inicio: await lista("Estrutura/index.js", { binding: { acao: "inicio" } }),
    contagem: await lista("EstruturaMapa/index.js", { binding: { acao: "contagem" } }) });
  const nomeV = `Vazia ${T}`;
  const antes = await onde();
  ok(["site", "cadastro", "catalogo", "inicio"].every((k) => antes[k].includes(nomeV)), "antes: ela aparece no site, no cadastro, no catálogo e no \"Vendo\"", JSON.stringify(Object.fromEntries(Object.entries(antes).map(([k, v]) => [k, v && v.includes(nomeV)]))));
  const numerosAntes = (await I("geral", "GET", "areas")).body.numeros;
  let r = await I("geral", "GET", "excluir", vazia.id);
  ok(r.status === 200 && r.body.tem.length === 0 && r.body.sede === false && r.body.congregacao.nome === nomeV, "o formulário: vazia (o que o sistema criou não conta)", JSON.stringify(r.body));
  r = await I("geral", "POST", "excluir", vazia.id, { senha: SENHA });
  ok(r.status === 200 && r.body.sucesso, "excluída", JSON.stringify(r.body));
  await semTransacao("excluir");
  let v = await linha(vazia.id);
  ok(v.Ativa === 0 && v.Em === hoje && v.ExcluidaPor === M.geral && v.FechadaEm === null && v.Numero === vazia.numero && v.Nome === nomeV, "a linha continua no banco: a data, quem excluiu, o nome e o número", JSON.stringify(v));
  ok(await escalar("SELECT COUNT(*) FROM FinCentrosCusto WHERE CongregacaoId = @c AND Ativo = 1", { c: vazia.id }) === 0
    && await escalar("SELECT COUNT(*) FROM OrgaosLocais WHERE Nivel = 1 AND ReferenciaId = @c AND Ativo = 1", { c: vazia.id }) === 0
    && await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c AND DataFim IS NULL", { c: vazia.id }) === 0
    && await escalar("SELECT COUNT(*) FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @c AND Ate IS NULL", { c: vazia.id }) === 0, "o centro, o órgão, a área e o número: desligados");
  ok(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'Congregacoes' AND RegistroId = @c AND Acao = N'CONGREGACAO_EXCLUIDA'", { c: vazia.id }) === 1, "a trilha guarda quem e quando");
  ok(await caiu("local") === 1 && await caiu("geral") === 0, "as sessões caem, menos a de quem fez");
  const depois = await onde();
  for (const k of Object.keys(depois)) ok(!depois[k].includes(nomeV) && depois[k].length > 2, `depois: não aparece em ${k}`, depois[k].slice(0, 200));
  const a2 = (await I("geral", "GET", "areas")).body;
  ok(a2.numeros.congregacoes === numerosAntes.congregacoes - 1 && a2.numeros.proximo === numerosAntes.proximo, "uma a menos na contagem; o próximo número é o mesmo", JSON.stringify([numerosAntes, a2.numeros]));
  ok(a2.excluidas.length === 1 && a2.excluidas[0].id === vazia.id && a2.excluidas[0].excluidaEm === hoje && !JSON.stringify(a2.areas).includes(nomeV), "a Geral a vê só entre as excluídas", JSON.stringify(a2.excluidas));
  ok((await I("geral", "POST", "excluir", vazia.id, { senha: SENHA })).status === 409, "excluir de novo: 409");
  ok((await I("geral", "GET", "excluir", vazia.id)).status === 404 && (await I("geral", "GET", "juntar", vazia.id)).status === 404, "a tela dela não abre mais (404)");
  r = await nova("Vazia");
  ok(r.r.status === 409 && /excluídas/.test(r.r.body.mensagem), "criar outra com o mesmo nome: a resposta aponta para o \"Trazer de volta\"", JSON.stringify(r.r.body));
  const depoisDela = await nova("Depois Dela");
  ok(depoisDela.numero === base + 3, "a nova não pega o número da excluída nem de ninguém", depoisDela.numero);
  await require(path.join(L.API, "shared/estruturaMudancasDb")).aplicarMudancas(pool, amanha);
  for (const n of [412]) await L.aplicarMigracao(n);
  ok((await linha(vazia.id)).Ativa === 0 && await escalar("SELECT COUNT(*) FROM FinCentrosCusto WHERE CongregacaoId = @c AND Ativo = 1", { c: vazia.id }) === 0, "a rotina das 7h e as migrações do deploy não a trazem de volta");

  console.log("== trazer de volta ==");
  ok((await I("geral", "POST", "trazer", vazia.id, { senha: "errada" })).status === 422, "a senha errada: 422");
  await senhaDePe();
  r = await I("geral", "POST", "trazer", vazia.id, { senha: SENHA });
  ok(r.status === 200 && r.body.numero === vazia.numero && r.body.numeroNovo === false, "voltou, com o número dela", JSON.stringify(r.body));
  await semTransacao("trazer de volta");
  v = await linha(vazia.id);
  ok(v.Ativa === 1 && v.Em === null && v.ExcluidaPor === null && v.Numero === vazia.numero && v.AreaId === area, "aberta, na mesma área", JSON.stringify(v));
  ok(await escalar("SELECT COUNT(*) FROM FinCentrosCusto WHERE CongregacaoId = @c AND Ativo = 1", { c: vazia.id }) === 1
    && await escalar("SELECT COUNT(*) FROM OrgaosLocais WHERE Nivel = 1 AND ReferenciaId = @c AND Ativo = 1", { c: vazia.id }) >= 1
    && await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c AND DataFim IS NULL", { c: vazia.id }) === 1
    && await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c", { c: vazia.id }) === 1
    && await escalar("SELECT COUNT(*) FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @c AND Ate IS NULL", { c: vazia.id }) === 1, "o centro, o órgão, a área e o número: ligados de novo, sem repetir");
  const volta = await onde();
  ok(Object.entries(volta).every(([k, t]) => t.includes(nomeV) === antes[k].includes(nomeV)), "aparece de novo onde aparecia");
  ok((await I("geral", "POST", "trazer", vazia.id, { senha: SENHA })).status === 409, "trazer de novo: 409");
  // a que guarda o número só no nome, e a excluída há tempo com o número já usado por outra
  ok((await I("geral", "POST", "excluir", soNome, { senha: SENHA })).status === 200, "a do número só no nome também sai");
  r = await I("geral", "POST", "trazer", soNome, { senha: SENHA });
  ok(r.status === 200 && r.body.numero === base && (await linha(soNome)).Numero === null, "e volta com o número continuando só no nome", JSON.stringify(r.body));
  await I("geral", "POST", "excluir", vazia.id, { senha: SENHA });
  await q("UPDATE Congregacoes SET ExcluidaEm = '2026-01-10' WHERE CongregacaoId = @c; UPDATE VinculoCongregacaoArea SET DataInicio = '2025-01-01', DataFim = '2026-01-10' WHERE CongregacaoId = @c; UPDATE EstruturaNumeroPeriodos SET Desde = '2025-01-01', Ate = '2026-01-10' WHERE CongregacaoId = @c", { c: vazia.id });
  await q("UPDATE Congregacoes SET Numero = @n WHERE CongregacaoId = @c", { n: vazia.numero, c: cheia.id });
  r = await I("geral", "POST", "trazer", vazia.id, { senha: SENHA });
  ok(r.status === 200 && r.body.numeroNovo === true && r.body.numero === base + 4, "o número dela já é de outra: volta com o próximo, e a resposta avisa", JSON.stringify(r.body));
  ok(await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c", { c: vazia.id }) === 2, "o tempo em que esteve excluída fica na história da área");
  await q("UPDATE Congregacoes SET Numero = @n WHERE CongregacaoId = @c", { n: cheia.numero, c: cheia.id });

  console.log("== dois ao mesmo tempo ==");
  process.env.SID_E2E333 = S.geral;
  let res = await disparar([{ acao: "excluir", id: String(vazia.id), corpo: { senha: SENHA } }, { acao: "excluir", id: String(vazia.id), corpo: { senha: SENHA } }]);
  ok(res.map((x) => x.status).sort().join() === "200,409", "duas exclusões da mesma: uma vale, a outra recebe 409", JSON.stringify(res));
  ok(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'Congregacoes' AND RegistroId = @c AND Acao = N'CONGREGACAO_EXCLUIDA'", { c: vazia.id }) === 3, "uma linha só na trilha por exclusão");
  res = await disparar([{ sqlSolto: `BEGIN TRAN; INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId) VALUES (997341, N'Na Hora ${T}', N'ATIVO', N'EM_COMUNHAO', ${cheia.id}); WAITFOR DELAY '00:00:05'; COMMIT` },
    { acao: "excluir", id: String(cheia.id), corpo: { senha: SENHA }, depois: 1500 }]);
  ok(res[0].status === 0 && res[1].status === 409 && /1 pessoa/.test(res[1].body.mensagem) && (await linha(cheia.id)).Ativa === 1, "uma pessoa entrando na hora: a exclusão espera, vê a pessoa e recusa", JSON.stringify(res));
  // ao contrário: a exclusão terminando, e o cadastro e o cargo chegando (leram a congregação aberta antes); os dois esperam e são recusados
  const excluindo = { sqlSolto: `BEGIN TRAN; UPDATE Congregacoes SET Ativa = 0, ExcluidaEm = '${hoje}', ExcluidaPor = ${M.geral} WHERE CongregacaoId = ${depoisDela.id}; UPDATE VinculoCongregacaoArea SET DataFim = '${hoje}' WHERE CongregacaoId = ${depoisDela.id}; UPDATE EstruturaNumeroPeriodos SET Ate = '${hoje}' WHERE CongregacaoId = ${depoisDela.id}; WAITFOR DELAY '00:00:06'; COMMIT` };
  const cargoDir = await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Dirigente'");
  await q("UPDATE MembroReferencia SET CargoMinisterial = N'PASTOR' WHERE MembroId = @m", { m: M.local });
  await q("UPDATE MembroReferencia SET CongregacaoId = NULL WHERE MembroId = 997341");
  await pess(997343, `Tito Transferido ${T}`, casa);
  res = await disparar([excluindo,
    { rota: "GestaoPessoas/index.js", binding: {}, depois: 1500, corpo: { membroId: 997341, nome: `Na Hora ${T}`, congregacaoId: depoisDela.id, status: "ATIVO", situacaoMembro: "EM_COMUNHAO" } },
    { rota: "Estrutura/index.js", binding: { acao: "mandatos" }, depois: 1500, corpo: { cargoId: cargoDir, posicao: 1, lugar: { tipo: "CONGREGACAO", id: depoisDela.id }, membroId: M.local, inicio: hoje, fim: `${ano}-12-31` } },
    { rota: "GestaoTransferencias/index.js", binding: {}, depois: 1500, corpo: { membroId: 997343, congregacaoDestinoId: depoisDela.id, motivo: "Mudou de bairro" } }]);
  ok(/excluída agora há pouco/.test(JSON.stringify(res[1])) && /excluída agora há pouco/.test(JSON.stringify(res[2])) && res[3].body.sucesso === false && !/erro/i.test(res[3].body.mensagem),
    "a exclusão primeiro: a pessoa, o cargo e a transferência que chegam no mesmo instante são recusados", JSON.stringify(res));
  ok(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE CongregacaoId = @c", { c: depoisDela.id }) === 0
    && await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE EscopoTipo = N'CONGREGACAO' AND EscopoId = @c", { c: depoisDela.id }) === 0, "e nada ficou gravado nela");
  r = await I("geral", "POST", "trazer", depoisDela.id, { senha: SENHA });
  ok(r.status === 200, "e ela volta", JSON.stringify(r.body));
  res = await disparar([{ acao: "trazer", id: String(vazia.id), corpo: { senha: SENHA } },
    { acao: "nova", corpo: { nome: `Corrida ${T}`, areaId: area, abertaEm: hoje, senha: SENHA } }]);
  ok(res.map((x) => x.status).sort().join() === "200,201", "a volta e a congregação nova juntas: as duas valem", JSON.stringify(res));
  ok(await escalar("SELECT COUNT(*) FROM (SELECT Numero FROM Congregacoes WHERE Ativa = 1 AND Numero IS NOT NULL GROUP BY Numero HAVING COUNT(*) > 1) x") === 0, "nenhum número repetido entre as abertas");

  console.log("== a importação ==");
  await novaSessao("geral");
  await q("DELETE FROM ImportacoesMembrosLinhas; DELETE FROM ImportacoesMembros");
  const deQuem = depoisDela.id;
  ok((await I("geral", "POST", "excluir", vazia.id, { senha: SENHA })).status === 200, "a Vazia excluída de novo");
  const R = (acao, corpo) => chamarRota("ImportacaoMembros/index.js", { metodo: "POST", token: TOKENS.geral(), binding: { acao }, corpo });
  const texto = ["MATRÍCULA;NOME;IGREJA", `997351;Ana Planilha;IEADESPA - Vazia ${T}`, `997352;Beto Planilha;IEADESPA - Depois Dela ${T}`, `997353;Caio Planilha;IEADESPA - Casa ${T}`].join("\r\n");
  r = await R("previa", { texto });
  const linhas = await q("SELECT Linha, Acao, Problemas, CongregacaoId FROM ImportacoesMembrosLinhas ORDER BY Linha");
  ok(r.status === 200 && linhas[0].Problemas === "CONGREGACAO_EXCLUIDA" && linhas[0].CongregacaoId === null && linhas[1].Acao === "NOVA", "a prévia: quem está na excluída fica de fora, com o motivo", JSON.stringify([r.body.mensagem, linhas]));
  ok((r.body.resumo.avisosGerais || []).some((x) => x.codigo === "CONGREGACAO_EXCLUIDA" && /1 pessoa está numa congregação que foi excluída/.test(x.texto)), "e o aviso claro no alto", JSON.stringify(r.body.resumo.avisosGerais));
  const imp = r.body.importacaoId;
  ok((await I("geral", "POST", "excluir", deQuem, { senha: SENHA })).status === 200, "outra congregação é excluída DEPOIS da prévia");
  const conf = await R("confirmar", { importacaoId: imp });
  ok(conf.status === 200, "a confirmação", JSON.stringify(conf.body));
  const lote = await R("lote", { importacaoId: imp });
  ok(lote.status === 200 && lote.body.importadas === 1, "o lote: entra só quem está na aberta", JSON.stringify(lote.body));
  ok(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE CongregacaoId IN (@a, @b)", { a: vazia.id, b: deQuem }) === 0
    && (await um("SELECT Estado, Problemas FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND Linha = 3", { i: imp })).Problemas === "CONGREGACAO_EXCLUIDA",
  "ninguém foi criado em congregação excluída; a linha fica de fora com o motivo");

  L.fim("e2e-333-excluir-congregacao");
}

if (process.argv[2] === "filho") filho(); else principal().catch((e) => { console.error(e); process.exit(1); });
