// e2e-333-excluir-congregacao.js — EXCLUIR A CONGREGAÇÃO desativada e vazia, e trazer de volta (issue #333; migração 512; 30/12/2026), contra o SQL
// Server de verdade. Só dados de mentira. Prova:
//  - só a Geral, com a SENHA; a que não existe tem a MESMA resposta 403 para quem não pode; a senha errada e o lixo não gravam nada, nunca 500;
//  - a vazia sai (o que o sistema criou não conta) e some das listas, do site, do mapa e das contagens; nada se apaga; as sessões caem, menos a de quem fez;
//  - cada caso de não vazia é recusado, com o que falta (pessoa, cargo, ponto, dinheiro, bloco, pedido, mudança marcada, outros), e nada muda; a Sede nunca;
//  - as outras DESCEM um número na hora, na coluna e no começo do nome (com o centro de custo, o órgão e o período), sem buraco nem repetido: três seguidas em
//    ordens diferentes, duas ao mesmo tempo, nomes iguais em fila, número só na coluna ou só no nome, e a que cede o nome;
//  - trazer de volta religa o centro, o órgão e a área e a põe no fim da lista, com o próximo número;
//  - a planilha escrita ANTES das exclusões: cada pessoa cai na congregação do NOME, nunca na que herdou o número;
//  - dois ao mesmo tempo: duas exclusões, uma só vale; uma pessoa entrando na hora, a exclusão espera e recusa; a volta e a nova, números diferentes;
//  - a importação e a exclusão nunca andam juntas: com a importação em andamento, excluir, trazer de volta e a rotina da numeração não mexem; e o começo da
//    importação espera a exclusão que está no meio;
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
  ok(await caiu("local") === 0 && await caiu("geral") === 0, "ninguém cai à toa: quem não tem a congregação no alcance continua trabalhando");
  const depois = await onde();
  for (const k of Object.keys(depois)) ok(!depois[k].includes(nomeV) && depois[k].length > 2, `depois: não aparece em ${k}`, depois[k].slice(0, 200));
  const a2 = (await I("geral", "GET", "areas")).body;
  ok(a2.numeros.congregacoes === numerosAntes.congregacoes - 1 && a2.numeros.proximo === numerosAntes.proximo - 1, "uma a menos na contagem, e o próximo número desce junto", JSON.stringify([numerosAntes, a2.numeros]));
  ok(a2.excluidas.length === 1 && a2.excluidas[0].id === vazia.id && a2.excluidas[0].excluidaEm === hoje && !JSON.stringify(a2.areas).includes(nomeV), "a Geral a vê só entre as excluídas", JSON.stringify(a2.excluidas));
  ok((await I("geral", "POST", "excluir", vazia.id, { senha: SENHA })).status === 409, "excluir de novo: 409");
  const fichaDe = async (id) => (await chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "congregacoes", id: String(id) }, token: TOKENS.geral() })).status;
  ok(await fichaDe(vazia.id) === 404 && await fichaDe(cheia.id) === 200, "a ficha dela também não abre pela rota (404); a das abertas abre");
  ok((await I("geral", "GET", "excluir", vazia.id)).status === 404 && (await I("geral", "GET", "juntar", vazia.id)).status === 404, "a tela dela não abre mais (404)");
  r = await nova("Vazia");
  ok(r.r.status === 409 && /excluídas/.test(r.r.body.mensagem), "criar outra com o mesmo nome: a resposta aponta para o \"Trazer de volta\"", JSON.stringify(r.r.body));
  const depoisDela = await nova("Depois Dela");
  ok((await linha(cheia.id)).Numero === base + 1 && depoisDela.numero === base + 2, "a que vinha depois desceu um número, e a nova entra no fim, sem buraco", JSON.stringify([(await linha(cheia.id)).Numero, depoisDela.numero]));
  await require(path.join(L.API, "shared/estruturaMudancasDb")).aplicarMudancas(pool, amanha);
  for (const n of [412]) await L.aplicarMigracao(n);
  ok((await linha(vazia.id)).Ativa === 0 && await escalar("SELECT COUNT(*) FROM FinCentrosCusto WHERE CongregacaoId = @c AND Ativo = 1", { c: vazia.id }) === 0, "a rotina das 7h e as migrações do deploy não a trazem de volta");

  console.log("== trazer de volta ==");
  ok((await I("geral", "POST", "trazer", vazia.id, { senha: "errada" })).status === 422, "a senha errada: 422");
  await senhaDePe();
  r = await I("geral", "POST", "trazer", vazia.id, { senha: SENHA });
  ok(r.status === 200 && r.body.numero === base + 3, "voltou, com o próximo número, no fim da lista", JSON.stringify(r.body));
  await semTransacao("trazer de volta");
  v = await linha(vazia.id);
  ok(v.Ativa === 1 && v.Em === null && v.ExcluidaPor === null && v.Numero === base + 3 && v.AreaId === area, "aberta, na mesma área", JSON.stringify(v));
  ok(await escalar("SELECT COUNT(*) FROM FinCentrosCusto WHERE CongregacaoId = @c AND Ativo = 1", { c: vazia.id }) === 1
    && await escalar("SELECT COUNT(*) FROM OrgaosLocais WHERE Nivel = 1 AND ReferenciaId = @c AND Ativo = 1", { c: vazia.id }) >= 1
    && await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c AND DataFim IS NULL", { c: vazia.id }) === 1
    && await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c", { c: vazia.id }) === 1
    && await escalar("SELECT COUNT(*) FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @c AND Ate IS NULL", { c: vazia.id }) === 1, "o centro, o órgão, a área e o número: ligados de novo, sem repetir");
  const volta = await onde();
  ok(Object.entries(volta).every(([k, t]) => t.includes(nomeV) === antes[k].includes(nomeV)), "aparece de novo onde aparecia");
  ok((await I("geral", "POST", "trazer", vazia.id, { senha: SENHA })).status === 409, "trazer de novo: 409");
  // a que guarda o número só no nome, e a excluída há tempo
  ok((await I("geral", "POST", "excluir", soNome, { senha: SENHA })).status === 200, "a do número só no nome também sai");
  r = await I("geral", "POST", "trazer", soNome, { senha: SENHA });
  ok(r.status === 200 && r.body.numero === base + 3 && (await linha(soNome)).Numero === null && (await linha(soNome)).Nome === `${base + 3} - Só no Nome ${T}`, "e volta no fim, com o número continuando só no nome", JSON.stringify(r.body));
  await I("geral", "POST", "excluir", vazia.id, { senha: SENHA });
  await q("UPDATE Congregacoes SET ExcluidaEm = '2026-01-10' WHERE CongregacaoId = @c; UPDATE VinculoCongregacaoArea SET DataInicio = '2025-01-01', DataFim = '2026-01-10' WHERE CongregacaoId = @c; UPDATE EstruturaNumeroPeriodos SET Desde = '2025-01-01', Ate = '2026-01-10' WHERE CongregacaoId = @c", { c: vazia.id });
  r = await I("geral", "POST", "trazer", vazia.id, { senha: SENHA });
  ok(r.status === 200 && r.body.numero === base + 3, "a excluída há tempo também volta no fim", JSON.stringify(r.body));
  ok(await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c", { c: vazia.id }) === 2, "o tempo em que esteve excluída fica na história da área");

  console.log("== as outras descem um número ==");
  // como na produção: o número no começo do nome; uma só com a coluna (criada pela tela), uma só com o nome, e duas com o mesmo nome em fila
  const abertas = async () => (await q("SELECT CongregacaoId, Nome, Numero FROM Congregacoes WHERE Ativa = 1 OR FechadaEm IS NOT NULL"))   // a fechada guarda o número dela
    .map((x) => ({ id: x.CongregacaoId, nome: x.Nome, coluna: x.Numero,
    noNome: (/^(\d+) - /.exec(x.Nome) || [])[1] ? Number(/^(\d+) - /.exec(x.Nome)[1]) : null }));
  const semBuraco = async () => {
    const l = (await abertas()).filter((x) => (x.coluna ?? x.noNome) >= base);
    const n = l.map((x) => x.coluna ?? x.noNome).sort((a, b) => a - b);
    return n.every((x, i) => x === base + i) && l.every((x) => x.coluna === null || x.noNome === null || x.coluna === x.noNome);
  };
  const G = {};
  for (const [k, nome] of [["a", "Peniel"], ["b", "Gêmea"], ["c", "Ebenézer"], ["d", "Gêmea2"], ["e", "Só Coluna"], ["f", "Betânia"], ["g", "Só Nome"], ["h", "Moriá"], ["i", "Sinai"]]) {
    G[k] = await nova(nome);
    if (k === "e") continue;
    const inteiro = `${G[k].numero} - ${nome.replace("2", "")} ${T}`;
    await q(`UPDATE Congregacoes SET Nome = @i WHERE CongregacaoId = @c; UPDATE FinCentrosCusto SET Nome = @i WHERE CongregacaoId = @c;
      UPDATE OrgaosLocais SET Nome = N'Junta de Articulação Institucional — ' + @i WHERE Nivel = 1 AND ReferenciaId = @c;`, { i: inteiro, c: G[k].id });
  }
  await q("UPDATE Congregacoes SET Numero = NULL WHERE CongregacaoId = @c", { c: G.g.id });
  // dois órgãos que não são da congregação h, com o nome dela no fim: não podem mudar
  const nomeH = (await linha(G.h.id)).Nome;
  await q(`INSERT INTO OrgaosLocais (Sigla, Nome, Nivel, ReferenciaId, Ativo) VALUES (N'E333', @n, 2, @h, 1), (N'E333', @n, 1, @s, 1)`, { n: `Outro órgão — ${nomeH}`, h: G.h.id, s: casa });
  ok(await semBuraco(), "antes: a numeração sem buraco", JSON.stringify(await abertas()));
   const planilha = ["MATRÍCULA;NOME;IGREJA"];
  const naPlanilha = [];
  for (const [i, k] of ["a", "b", "c", "e", "f", "g", "h", "i"].entries()) {
    const nome = (await linha(G[k].id)).Nome;
    planilha.push(`${997360 + i};Pessoa ${"ABCDEFGH"[i]} Planilha;IEADESPA - ${nome.toUpperCase()}`);
    naPlanilha.push({ k, mat: 997360 + i });
  }
  planilha.push(`997370;Pessoa Numero Planilha;IEADESPA - ${G.h.numero}`, `997371;Pessoa Sem Numero Planilha;IEADESPA - Moriá ${T}`);
  const excluirVendo = async (k, rotulo) => {
    const f = (await I("geral", "GET", "excluir", G[k].id)).body.numeracao;
    const tinha = await abertas();
    const x = await I("geral", "POST", "excluir", G[k].id, { senha: SENHA });
    const depoisD = new Map((await abertas()).map((y) => [y.id, y]));
    ok(x.status === 200 && x.body.desceram === f.length && f.length > 0 && f.every((y) => y.para === y.de - 1 && (depoisD.get(y.id).coluna ?? depoisD.get(y.id).noNome) === y.para)
      && tinha.filter((y) => y.id !== G[k].id && !f.some((z) => z.id === y.id)).every((y) => depoisD.get(y.id).nome === y.nome && depoisD.get(y.id).coluna === y.coluna),
    `${rotulo}: desceram as ${f.length} que a tela mostrou, e só elas`, JSON.stringify([x.status, x.body, f]));
    ok(await semBuraco(), `${rotulo}: sem buraco e sem repetido, na coluna e no nome`, JSON.stringify(await abertas()));
  };
  // quem cai: o acesso na que saiu ou numa que mudou de nome, na área delas e o recebido de outro; continuam o de outra congregação, a Geral e o sem cargo
  const quemCai = { naQueDesce: ["CONGREGACAO", G.i.id], naArea: ["AREA", area], emOutra: ["CONGREGACAO", casa], naGeral: ["GLOBAL", null], semCargo: null };
  const papel = await escalar("SELECT TOP 1 PapelId FROM Papeis");
  for (const [i, k] of Object.keys(quemCai).entries()) {
    M[k] = 997380 + i;
    await pess(M[k], `Sessão ${k} ${T}`, casa);
    if (quemCai[k]) await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, @t, @e)", { m: M[k], p: papel, t: quemCai[k][0], e: quemCai[k][1] });
  }
  await novaSessao(...Object.keys(quemCai));
  // três seguidas, em ordens diferentes: do meio, uma maior e uma menor
  await excluirVendo("c", "a do meio (a Gêmea de baixo passa a ter o número dela; a troca é em fila)");
  const cairam = {};
  for (const k of Object.keys(quemCai)) cairam[k] = await caiu(k);
  ok(JSON.stringify(cairam) === JSON.stringify({ naQueDesce: 1, naArea: 1, emOutra: 0, naGeral: 0, semCargo: 0 }) && await caiu("geral") === 0,
    "cai só quem tem no alcance uma que saiu ou mudou de nome; quem está em outra, a Geral e o membro sem cargo continuam", JSON.stringify(cairam));
  await excluirVendo("f", "depois, uma maior");
  await excluirVendo("a", "depois, uma menor");
  await semTransacao("as três exclusões");
  // o caso comum na produção: a coluna vazia em todas, e o número só no nome ("11 - Nova Jerusalém"). Depois, tudo volta como estava
  const colunas = (await q("SELECT CongregacaoId AS id, Numero AS n FROM Congregacoes WHERE Ativa = 1 AND Numero IS NOT NULL AND Nome LIKE '[0-9]%-%'"));
  const j = JSON.stringify(colunas), so = "(SELECT id, n FROM OPENJSON(@j) WITH (id INT, n INT))";
  const extra = [await nova("Só No Nome A"), await nova("Só No Nome B"), await nova("Só No Nome C")];
  for (const x of extra) {
    await q("UPDATE Congregacoes SET Numero = NULL, Nome = @i WHERE CongregacaoId = @c; UPDATE FinCentrosCusto SET Nome = @i WHERE CongregacaoId = @c", { i: `${x.numero} - Nova ${x.id} ${T}`, c: x.id });
  }
  await q(`UPDATE c SET Numero = NULL FROM Congregacoes c JOIN ${so} v ON v.id = c.CongregacaoId`, { j });
  ok(colunas.length > 3 && await semBuraco(), "a coluna vazia: sem buraco antes", JSON.stringify(await abertas()));
  r = await I("geral", "GET", "excluir", extra[0].id);
  const x0 = await I("geral", "POST", "excluir", extra[0].id, { senha: SENHA });
  const noFim = [await linha(extra[1].id), await linha(extra[2].id)];
  ok(x0.status === 200 && x0.body.desceram === 2 && r.body.numeracao.length === 2 && await semBuraco() && noFim.every((y, i) => y.Numero === null && y.Nome === `${extra[i].numero} - Nova ${extra[i + 1].id} ${T}`),
    "a coluna vazia em todas: o número do nome desce, sem buraco nem repetido, como a tela mostrou", JSON.stringify([x0.body, r.body, noFim]));
  ok(await escalar("SELECT Nome FROM FinCentrosCusto WHERE CongregacaoId = @c", { c: extra[2].id }) === noFim[1].Nome, "e o centro de custo acompanha");
  for (const x of [extra[2], extra[1]]) ok((await I("geral", "POST", "excluir", x.id, { senha: SENHA })).status === 200, "sai também (para o roteiro continuar)");
  await q(`UPDATE c SET Numero = v.n FROM Congregacoes c JOIN ${so} v ON v.id = c.CongregacaoId`, { j });
  ok(await semBuraco(), "a coluna de volta: sem buraco", JSON.stringify(await abertas()));

  console.log("== fechar não é excluir: a fechada guarda o número ==");
  // A, B, C, D, E em fila: a B e a C com a coluna e o nome, a D só com o nome, a A e a E só com a coluna. Fecham a C (do meio, hoje) e a E (a última, amanhã)
  const F = {};
  for (const k of ["A", "B", "C", "D", "E"]) F[k] = await nova(`Fila ${k}`);
  for (const k of ["B", "C", "D"]) await q(`UPDATE Congregacoes SET Nome = @i${k === "D" ? ", Numero = NULL" : ""} WHERE CongregacaoId = @c; UPDATE FinCentrosCusto SET Nome = @i WHERE CongregacaoId = @c`, { i: `${F[k].numero} - Fila ${k} ${T}`, c: F[k].id });
  const listaF = async () => JSON.stringify((await abertas()).sort((x, y) => x.id - y.id));
  const antesDeFechar = await listaF();
  r = await I("geral", "GET", "juntar", F.C.id);
  ok(r.status === 200 && r.body.numero === F.C.numero && r.body.numeracao === undefined, "a tela de fechar diz o número que ela guarda, e não fala de descer", JSON.stringify([r.body.numero, r.body.numeracao]));
  r = await I("geral", "POST", "juntar", F.C.id, { recebeId: casa, em: hoje, senha: SENHA });
  ok(r.status === 201 && r.body.aplicada === true && (await linha(F.C.id)).Ativa === 0, "fecha a do meio, hoje", JSON.stringify(r.body));
  r = await I("geral", "POST", "juntar", F.E.id, { recebeId: casa, em: amanha, senha: SENHA });
  ok(r.status === 201 && r.body.aplicada === false, "e a última fica marcada para amanhã", JSON.stringify(r.body));
  const rot0 = [await require(path.join(L.API, "shared/estruturaMudancasDb")).aplicarMudancas(pool, amanha), await require(path.join(L.API, "shared/estruturaMudancasDb")).aplicarMudancas(pool, amanha)];
  ok(rot0[0].fechadas === 1 && rot0[0].falhas === 0 && rot0[1].fechadas === 0 && (await linha(F.E.id)).Ativa === 0, "a rotina das 7h fecha a marcada", JSON.stringify(rot0));
  ok(await listaF() === antesDeFechar, "ninguém desceu, nem as fechadas nem as outras, na coluna e no nome", JSON.stringify([antesDeFechar, await listaF()]));
  await novaSessao("geral");   // o fechamento pela rotina derruba todas as sessões
  const nv = await nova("Depois do Fechamento");
  ok(nv.numero === F.E.numero + 1, "a congregação nova não usa o número da que fechou, nem quando ela era a última", JSON.stringify([nv.numero, F.E.numero]));
  // a que fechou antes desta regra e já fez as outras descerem: não guarda número nem desce de novo
  await q("UPDATE EstruturaMudancas SET RenumeradaEm = SYSUTCDATETIME() WHERE CongregacaoId = @c", { c: F.E.id });
  r = await I("geral", "GET", "excluir", F.A.id);
  ok(!r.body.numeracao.some((x) => x.id === F.E.id) && r.body.numeracao.some((x) => x.id === F.C.id), "o que já desceu na regra antiga não desce outra vez", JSON.stringify(r.body.numeracao));
  await q("UPDATE EstruturaMudancas SET RenumeradaEm = NULL WHERE CongregacaoId = @c", { c: F.E.id });
  // excluir a A: descem as abertas E as fechadas de cima
  const periodosC = async () => JSON.stringify(await q("SELECT Numero, Desde, Ate FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @c ORDER BY Desde", { c: F.C.id }));
  const perC = await periodosC();
  r = await I("geral", "GET", "excluir", F.A.id);
  ok(JSON.stringify(r.body.numeracao.map((x) => [x.id, x.de, x.para, x.fechada])) === JSON.stringify(["B", "C", "D", "E"].map((k) => [F[k].id, F[k].numero, F[k].numero - 1, k === "C" || k === "E"]).concat([[nv.id, nv.numero, nv.numero - 1, false]])),
    "a tela de excluir mostra as que descem, com as fechadas marcadas", JSON.stringify(r.body.numeracao));
  await novaSessao("geral");
  r = await I("geral", "POST", "excluir", F.A.id, { senha: SENHA });
  const dep = {};
  for (const k of ["B", "C", "D", "E"]) dep[k] = await linha(F[k].id);
  ok(r.status === 200 && r.body.desceram === 5 && dep.B.Numero === F.B.numero - 1 && dep.C.Numero === F.C.numero - 1 && dep.D.Numero === null && dep.E.Numero === F.E.numero - 1
    && ["B", "C", "D"].every((k) => dep[k].Nome === `${F[k].numero - 1} - Fila ${k} ${T}`) && dep.C.Ativa === 0 && dep.C.FechadaEm !== null && await semBuraco(),
    "excluir uma de baixo: a fechada desce junto, na coluna e no nome, sem buraco nem repetido", JSON.stringify([r.body, dep]));
  ok(await periodosC() === perC, "a história do número da fechada continua a de quando ela estava aberta", await periodosC());
  // a fechada e vazia também se exclui, e as de cima descem
  r = await I("geral", "POST", "excluir", F.C.id, { senha: SENHA });
  const xc = await linha(F.C.id);
  ok(r.status === 200 && r.body.desceram === 3 && xc.Em === hoje && xc.FechadaEm === null && (await linha(F.B.id)).Numero === F.B.numero - 1 && await semBuraco(), "excluir a própria fechada, vazia: as de cima descem", JSON.stringify([r.body, xc]));
  for (const x of [nv, F.E, F.D, F.B]) ok((await I("geral", "POST", "excluir", x.id, { senha: SENHA })).status === 200, "sai também (para o roteiro continuar)");
  ok(await semBuraco(), "no fim, sem buraco", JSON.stringify(await abertas()));

  console.log("== a inativa antiga, que nunca passou pela tela de fechar ==");
  // como na produção: a coluna vazia e o número só no nome, Ativa = 0, sem data de fechamento
  const V = {};
  for (const k of ["X", "Y", "Z"]) V[k] = await nova(`Antiga ${k}`);
  for (const k of ["X", "Y"]) await q("UPDATE Congregacoes SET Ativa = 0, Numero = NULL, Nome = @i WHERE CongregacaoId = @c; UPDATE FinCentrosCusto SET Nome = @i WHERE CongregacaoId = @c", { i: `${V[k].numero} - Antiga ${k} ${T}`, c: V[k].id });
  const noCartao = async () => (await I("geral", "GET", "areas")).body.fechadas;
  let cartao = await noCartao();
  ok(["X", "Y"].every((k) => cartao.some((x) => x.id === V[k].id && x.numero === V[k].numero && x.fechadaEm === null)) && !cartao.some((x) => x.id === V.Z.id || x.id === F.C.id),
    "as inativas aparecem entre as fechadas, com o número do nome; a aberta e a excluída não", JSON.stringify(cartao));
  await novaSessao("local");   // o fechamento pela rotina derrubou a dela
  ok((await I("local", "GET", "areas")).status === 403, "a lista é só da Geral");
  await pess(997390, `Pessoa da Antiga ${T}`, V.Y.id);
  r = await I("geral", "GET", "excluir", V.Y.id);
  const comGente = await I("geral", "POST", "excluir", V.Y.id, { senha: SENHA });
  ok(r.status === 200 && r.body.congregacao.fechada === true && r.body.tem.map((x) => x.texto).join() === "1 pessoa no cadastro" && comGente.status === 409 && /1 pessoa no cadastro/.test(comGente.body.mensagem)
    && (await noCartao()).some((x) => x.id === V.Y.id), "a inativa com gente: a tela diz o motivo, e a exclusão recusa", JSON.stringify([r.body, comGente.body]));
  r = await I("geral", "POST", "excluir", V.X.id, { senha: SENHA });
  const vy = await linha(V.Y.id), vz = await linha(V.Z.id);
  ok(r.status === 200 && r.body.desceram === 2 && vy.Numero === null && vy.Nome === `${V.Y.numero - 1} - Antiga Y ${T}` && vy.Ativa === 0 && vz.Numero === V.Z.numero - 1, "a inativa vazia sai, e as de cima descem (a inativa e a aberta)", JSON.stringify([r.body, vy, vz]));
  cartao = await noCartao();
  ok(!cartao.some((x) => x.id === V.X.id) && cartao.some((x) => x.id === V.Y.id && x.numero === V.Y.numero - 1), "e sai do cartão das fechadas", JSON.stringify(cartao));
  await q("UPDATE MembroReferencia SET CongregacaoId = @c WHERE MembroId = 997390", { c: casa });
  for (const x of [V.Y, V.Z]) ok((await I("geral", "POST", "excluir", x.id, { senha: SENHA })).status === 200, "sem a pessoa, sai também (para o roteiro continuar)");
  ok(await semBuraco(), "no fim, sem buraco", JSON.stringify(await abertas()));
  const g2 = [await linha(G.b.id), await linha(G.d.id)];
  ok(g2[0].Nome === `${G.b.numero - 1} - Gêmea ${T}` && g2[1].Nome === `${G.d.numero - 2} - Gêmea ${T}` && g2[1].Numero === g2[0].Numero + 1, "as duas de mesmo nome em fila: cada uma com o seu número", JSON.stringify(g2));
  ok((await linha(G.e.id)).Nome === `Só Coluna ${T}` && (await linha(G.e.id)).Numero === G.e.numero - 2 && (await linha(G.g.id)).Numero === null
    && (await linha(G.g.id)).Nome === `${G.g.numero - 3} - Só Nome ${T}`, "a que só tem a coluna desce nela; a que só tem o nome desce nele", JSON.stringify([await linha(G.e.id), await linha(G.g.id)]));
  const h = await linha(G.h.id);
  ok(await escalar("SELECT Nome FROM FinCentrosCusto WHERE CongregacaoId = @c", { c: G.h.id }) === h.Nome
    && await escalar("SELECT Nome FROM OrgaosLocais WHERE Nivel = 1 AND ReferenciaId = @c", { c: G.h.id }) === `Junta de Articulação Institucional — ${h.Nome}`, "o centro de custo e o órgão dela acompanham o nome");
  ok(await escalar("SELECT COUNT(*) FROM OrgaosLocais WHERE Sigla = N'E333' AND Nome = @n", { n: `Outro órgão — ${nomeH}` }) === 2, "o órgão de uma área e o de outra congregação, com o mesmo texto no nome, não mudam");
  const ph = await q("SELECT Numero, CONVERT(char(10), Desde, 23) AS Desde, Ate FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @c", { c: G.h.id });
  ok(ph.length === 1 && ph[0].Numero === h.Numero && ph[0].Desde === hoje && ph[0].Ate === null, "aberta hoje mesmo: o período do número muda no lugar", JSON.stringify(ph));
  // o período de quem já existia: o de antes acaba ontem e o novo começa hoje
  await q("UPDATE EstruturaNumeroPeriodos SET Desde = '2020-01-01' WHERE CongregacaoId = @c", { c: G.i.id });
  const ni = (await linha(G.i.id)).Numero;
  // o nome que a de baixo vai pegar está numa que já saiu: a que saiu cede
  await q("INSERT INTO Congregacoes (Nome, Ativa, ExcluidaEm, ExcluidaPor) VALUES (@n, 0, @h, @g)", { n: `${ni - 1} - Sinai ${T}`, h: hoje, g: M.geral });
  await excluirVendo("h", "a quarta, com o nome novo já numa excluída");
  const pi = await q("SELECT Numero, CONVERT(char(10), Desde, 23) AS Desde, CONVERT(char(10), Ate, 23) AS Ate FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @c ORDER BY Desde", { c: G.i.id });
  const ontem = new Date(Date.parse(hoje + "T12:00:00Z") - 86400000).toISOString().slice(0, 10);
  ok(pi.length === 2 && pi[0].Numero === ni && pi[0].Ate === ontem && pi[1].Numero === ni - 1 && pi[1].Desde === hoje && pi[1].Ate === null, "o número de cada época: o de antes até ontem, o novo desde hoje", JSON.stringify(pi));
  ok((await linha(G.i.id)).Nome === `${ni - 1} - Sinai ${T}` && await escalar("SELECT COUNT(*) FROM Congregacoes WHERE Ativa = 0 AND Nome LIKE @n", { n: `${ni - 1} - Sinai ${T} (desativada, código %` }) === 1, "o nome é da aberta; a que saiu cede");
  r = await I("geral", "POST", "trazer", G.h.id, { senha: SENHA });
  const hv = await linha(G.h.id);
  ok(r.status === 200 && r.body.numero === hv.Numero && hv.Nome === `${hv.Numero} - Moriá ${T}` && r.body.congregacao === hv.Nome && hv.Numero === Math.max(...(await abertas()).map((x) => x.coluna ?? x.noNome ?? 0))
    && await semBuraco() && await escalar("SELECT Nome FROM FinCentrosCusto WHERE CongregacaoId = @c AND Ativo = 1", { c: G.h.id }) === hv.Nome, "trazer uma de volta: no fim da lista, na coluna, no nome e no centro de custo", JSON.stringify([r.body, hv]));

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
  // a exclusão desta corrida foi escrita à mão, sem descer a numeração: desfeita à mão também
  await q(`UPDATE Congregacoes SET Ativa = 1, ExcluidaEm = NULL, ExcluidaPor = NULL WHERE CongregacaoId = @c; UPDATE VinculoCongregacaoArea SET DataFim = NULL WHERE CongregacaoId = @c;
    UPDATE EstruturaNumeroPeriodos SET Ate = NULL WHERE CongregacaoId = @c AND Desde = (SELECT MAX(Desde) FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @c)`, { c: depoisDela.id });
  res = await disparar([{ acao: "trazer", id: String(vazia.id), corpo: { senha: SENHA } },
    { acao: "nova", corpo: { nome: `Corrida ${T}`, areaId: area, abertaEm: hoje, senha: SENHA } }]);
  ok(res.map((x) => x.status).sort().join() === "200,201", "a volta e a congregação nova juntas: as duas valem", JSON.stringify(res));
  ok(await escalar("SELECT COUNT(*) FROM (SELECT Numero FROM Congregacoes WHERE Ativa = 1 AND Numero IS NOT NULL GROUP BY Numero HAVING COUNT(*) > 1) x") === 0, "nenhum número repetido entre as abertas");

  // duas exclusões ao mesmo tempo, de congregações diferentes: uma espera a outra, e as duas descem as de baixo
  ok(await semBuraco(), "antes da corrida: sem buraco", JSON.stringify(await abertas()));
  res = await disparar([{ acao: "excluir", id: String(G.b.id), corpo: { senha: SENHA } }, { acao: "excluir", id: String(G.e.id), corpo: { senha: SENHA } }]);
  ok(res.map((x) => x.status).join() === "200,200" && await semBuraco(), "duas pessoas excluindo ao mesmo tempo: as duas valem, sem buraco nem repetido", JSON.stringify([res, await abertas()]));
  res = await disparar([{ acao: "trazer", id: String(G.b.id), corpo: { senha: SENHA } }, { acao: "excluir", id: String(G.g.id), corpo: { senha: SENHA } }]);
  ok(res.map((x) => x.status).join() === "200,200" && await semBuraco(), "uma volta e outra sai ao mesmo tempo: também", JSON.stringify([res, await abertas()]));
  ok(new RegExp(`^\\d+ - Gêmea ${T}$`).test((await linha(G.b.id)).Nome), "a que tinha cedido o nome volta com ele, no número novo", (await linha(G.b.id)).Nome);

  console.log("== a planilha escrita antes das exclusões ==");
  await novaSessao("geral");
  await q("DELETE FROM ImportacoesMembrosLinhas; DELETE FROM ImportacoesMembros");
  let pv = await chamarRota("ImportacaoMembros/index.js", { metodo: "POST", token: TOKENS.geral(), binding: { acao: "previa" }, corpo: { texto: planilha.join("\r\n") } });
  const lp = new Map((await q("SELECT MatriculaArquivo AS M, Problemas, CongregacaoId FROM ImportacoesMembrosLinhas")).map((x) => [String(x.M), x]));
  const estado = new Map((await q("SELECT CongregacaoId, Nome, CAST(Ativa AS INT) AS Ativa FROM Congregacoes")).map((x) => [x.CongregacaoId, x]));
  // b (Gêmea) tem outra aberta de mesmo nome: fica de fora; as excluídas: de fora com o motivo; as outras: na congregação do nome
  for (const { k, mat } of naPlanilha) {
    const l = lp.get(String(mat)), e = estado.get(G[k].id);
    const certo = k === "b" ? l.Problemas === "CONGREGACAO_AMBIGUA" : e.Ativa ? l.CongregacaoId === G[k].id && !l.Problemas : l.Problemas === "CONGREGACAO_EXCLUIDA" && l.CongregacaoId === null;
    ok(certo, `a planilha antiga, ${k}: ${e.Nome} ${k === "b" ? "(há duas com esse nome: fica de fora)" : e.Ativa ? "recebe a pessoa dela" : "(excluída) não passa a pessoa para quem herdou o número"}`, JSON.stringify([l, e, planilha]));
  }
  ok(lp.get("997370").Problemas === "CONGREGACAO_SO_NUMERO" && lp.get("997370").CongregacaoId === null, "só o número: de fora, com o motivo", JSON.stringify(lp.get("997370")));
  ok(lp.get("997371").CongregacaoId === G.h.id, "só o nome: a congregação certa");
  const codigos = (pv.body.resumo.avisosGerais || []).map((x) => x.codigo);
  ok(["CONGREGACAO_SO_NUMERO", "CONGREGACAO_OUTRO_NUMERO", "CONGREGACAO_EXCLUIDA"].every((x) => codigos.includes(x)), "e a prévia avisa os três casos", JSON.stringify(pv.body.resumo.avisosGerais));

  console.log("== a importação ==");
  await novaSessao("geral");
  await q("DELETE FROM ImportacoesMembrosLinhas; DELETE FROM ImportacoesMembros");
  const deQuem = depoisDela.id;
  const deOutro = async (acao) => (await I("geral", acao === "ver" ? "GET" : "POST", "excluir", deQuem, acao === "ver" ? undefined : { senha: SENHA }));
  ok((await I("geral", "POST", "excluir", vazia.id, { senha: SENHA })).status === 200, "a Vazia excluída de novo");
  const R = (acao, corpo) => chamarRota("ImportacaoMembros/index.js", { metodo: "POST", token: TOKENS.geral(), binding: { acao }, corpo });
  const texto = ["MATRÍCULA;NOME;IGREJA", `997351;Ana Planilha;IEADESPA - Vazia ${T}`, `997352;Beto Planilha;IEADESPA - Depois Dela ${T}`, `997353;Caio Planilha;IEADESPA - Casa ${T}`].join("\r\n");
  r = await R("previa", { texto });
  const linhas = await q("SELECT Linha, Acao, Problemas, CongregacaoId FROM ImportacoesMembrosLinhas ORDER BY Linha");
  ok(r.status === 200 && linhas[0].Problemas === "CONGREGACAO_EXCLUIDA" && linhas[0].CongregacaoId === null && linhas[1].Acao === "NOVA", "a prévia: quem está na excluída fica de fora, com o motivo", JSON.stringify([r.body.mensagem, linhas]));
  ok((r.body.resumo.avisosGerais || []).some((x) => x.codigo === "CONGREGACAO_EXCLUIDA" && /1 pessoa está numa congregação que foi excluída/.test(x.texto)), "e o aviso claro no alto", JSON.stringify(r.body.resumo.avisosGerais));
  const imp = r.body.importacaoId;
  r = await deOutro("ver");
  const rx = await deOutro("excluir");
  ok(r.body.tem.map((x) => x.texto).join() === "1 pessoa na planilha que espera a importação" && rx.status === 409 && /na planilha/.test(rx.body.mensagem) && (await linha(deQuem)).Ativa === 1,
    "a congregação com gente na planilha que espera a importação não está vazia: recusa", JSON.stringify([r.body.tem, rx.body]));
  // por cinto de segurança: excluída por fora depois da prévia (à mão no banco), ninguém entra nela
  await q("UPDATE Congregacoes SET Ativa = 0, ExcluidaEm = @h, ExcluidaPor = @g WHERE CongregacaoId = @c", { h: hoje, g: M.geral, c: deQuem });
  const conf = await R("confirmar", { importacaoId: imp });
  ok(conf.status === 200, "a confirmação", JSON.stringify(conf.body));
  const lote = await R("lote", { importacaoId: imp });
  ok(lote.status === 200 && lote.body.importadas === 1, "o lote: entra só quem está na aberta", JSON.stringify(lote.body));
  ok(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE CongregacaoId IN (@a, @b)", { a: vazia.id, b: deQuem }) === 0
    && (await um("SELECT Estado, Problemas FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i AND Linha = 3", { i: imp })).Problemas === "CONGREGACAO_EXCLUIDA",
  "ninguém foi criado em congregação excluída; a linha fica de fora com o motivo");

  await q("UPDATE Congregacoes SET Ativa = 1, ExcluidaEm = NULL, ExcluidaPor = NULL WHERE CongregacaoId = @c", { c: deQuem });

  console.log("== a importação e a exclusão ao mesmo tempo ==");
  await novaSessao("geral");
  process.env.SID_E2E333 = S.geral;
  await q("DELETE FROM ImportacoesMembrosLinhas; DELETE FROM ImportacoesMembros");
  // 120 pessoas, uma em cada congregação aberta, em rodízio: o lote trava uma congregação de cada vez
  const lugares = [G.d, G.i, G.h, cheia, depoisDela].filter(Boolean).map((x) => x.id);
  const vivas = (await q("SELECT CongregacaoId, Nome FROM Congregacoes WHERE Ativa = 1")).filter((x) => lugares.includes(x.CongregacaoId));
  const letra = (i) => String.fromCharCode(65 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26));
  const grande = ["MATRÍCULA;NOME;IGREJA", ...Array.from({ length: 120 }, (_, i) => `${998000 + i};Lote ${letra(i)} Planilha;IEADESPA - ${vivas[i % vivas.length].Nome}`)].join("\r\n");
  r = await R("previa", { texto: grande });
  const imp2 = r.body.importacaoId;
  const novas = r.body.resumo.novas;
  ok(r.status === 200 && novas >= 80, "a prévia de 120 pessoas", JSON.stringify([novas, vivas]));
  const alvo = (await nova("Alvo da Corrida")).id;
  // a exclusão primeiro (segura a trava por 5 s): o começo da importação espera, e as duas valem
  res = await disparar([{ sqlSolto: `BEGIN TRAN; EXEC sp_getapplock @Resource = N'importacao-membros', @LockMode = 'Exclusive', @LockOwner = 'Transaction'; WAITFOR DELAY '00:00:04'; COMMIT` },
    { rota: "ImportacaoMembros/index.js", binding: { acao: "confirmar" }, corpo: { importacaoId: imp2 }, depois: 1200 }]);
  ok(res[1].status === 200, "o começo da importação espera a exclusão que está no meio e depois vale", JSON.stringify(res));
  // com a importação em andamento (entre dois lotes): excluir, trazer e a rotina não mexem
  const antesDe = JSON.stringify(await abertas());
  r = await I("geral", "POST", "excluir", alvo, { senha: SENHA });
  ok(r.status === 409 && r.body.mensagem === "A importação da planilha está em andamento. Espere ela terminar.", "em andamento: excluir recusa, com a mensagem clara", JSON.stringify(r.body));
  r = await I("geral", "POST", "trazer", vazia.id, { senha: SENHA });
  ok(r.status === 409 && /em andamento/.test(r.body.mensagem) && JSON.stringify(await abertas()) === antesDe, "e trazer de volta também; nada mudou", JSON.stringify(r.body));
  await q(`UPDATE Congregacoes SET Ativa = 0, FechadaEm = @h, JuntadaAId = @y WHERE CongregacaoId = @c;
    INSERT INTO EstruturaMudancas (Tipo, CongregacaoId, RecebeId, Em, PorMembroId, AplicadaEm) VALUES (N'FECHAR', @c, @y, @h, @g, SYSUTCDATETIME())`, { h: hoje, y: casa, c: cheia.id, g: M.geral });
  const rotina = () => require(path.join(L.API, "shared/estruturaMudancasDb")).aplicarMudancas(pool, amanha);
  let rot = await rotina();
  ok(rot.falhas === 0 && JSON.stringify(await abertas()) === antesDe, "uma que fechou no meio da importação: a rotina das 7h não mexe na numeração", JSON.stringify(rot));
  // o lote de verdade rodando e três exclusões chegando no meio: nenhum impasse, nenhuma pessoa perdida
  // e, enquanto o lote está aberto, quem mexe no cadastro das congregações que ele enche não espera por ele
  let acabou = false;
  const espera = (async () => {
    let pior = 0, vezes = 0;
    while (!acabou) { const t0 = Date.now(); await q("UPDATE Congregacoes SET Nome = Nome WHERE CongregacaoId = @c", { c: vivas[vezes++ % vivas.length].CongregacaoId }); pior = Math.max(pior, Date.now() - t0); }
    return { pior, vezes };
  })();
  res = await disparar([{ rota: "ImportacaoMembros/index.js", binding: { acao: "lote" }, corpo: { importacaoId: imp2 } },
    ...[0, 60, 200].map((d) => ({ acao: "excluir", id: String(alvo), corpo: { senha: SENHA }, depois: d }))]);
  let importadas = res[0].body.importadas;
  acabou = true;
  const medido = await espera;
  console.log("  a maior espera de quem mexeu numa congregação durante o lote:", JSON.stringify(medido), "ms");
  ok(medido.vezes > 20 && medido.pior < 1500, "o lote não segura o cadastro das congregações", JSON.stringify(medido));
  ok(res[0].status === 200 && !res[0].body.fora && res.slice(1).every((x) => x.status === 200 || x.status === 409), "o lote e as exclusões juntos: o lote entra inteiro, as exclusões esperam ou recusam", JSON.stringify(res));
  for (let i = 0; i < 20; i++) { const l = await R("lote", { importacaoId: imp2 }); importadas += l.body.importadas || 0; if (l.body.concluida) break; }
  ok(importadas === novas && await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId BETWEEN 998000 AND 998119") === novas, "todas as pessoas entraram", JSON.stringify([importadas, novas]));
  rot = await rotina();
  ok(rot.falhas === 0 && await semBuraco(), "terminada a importação, também não", JSON.stringify([rot, await abertas()]));
  if ((await linha(alvo)).Ativa) { r = await I("geral", "POST", "excluir", alvo, { senha: SENHA }); ok(r.status === 200, "e a exclusão volta a valer", JSON.stringify(r.body)); }
  ok((await linha(alvo)).Ativa === 0 && await semBuraco(), "no fim, sem buraco nem repetido", JSON.stringify(await abertas()));

  L.fim("e2e-333-excluir-congregacao");
}

if (process.argv[2] === "filho") filho(); else principal().catch((e) => { console.error(e); process.exit(1); });
