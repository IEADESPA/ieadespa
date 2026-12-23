// e2e-413-estrutura-endereco.js — a Estrutura (FASE 10, módulo 3): O ENDEREÇO E O SITE DA CONGREGAÇÃO E MUDAR OU ENCERRAR UM PONTO DE CULTO
// (r37-endereco, aprovada em 08/12/2026), contra o SQL Server de verdade (base cenario-413). Só dados de mentira.
// Prova:
//  - a 413: as colunas, os índices e o bairro escrito que já bate com um da lista (sem maiúscula e sem acento) nascendo escolhido;
//  - o endereço: o bairro da lista de Parauapebas (a cidade e o estado vêm dele; o de outra cidade, o desativado e o que não existe não passam); a
//    de fora recebe o MESMO 404 da que não existe; lixo, 400 sem gravar; o site e a ficha mostram o novo;
//  - #222 (22/12/2026): SÓ A GERAL grava. A secretaria e a área gravando direto: 403 e nada muda; elas mandam o PEDIDO (a 225), com o porquê; nada muda na
//    ficha nem no site até a Geral aceitar; ela vê o de hoje e o sugerido; aceitar grava com a trilha, recusar pede o motivo, e quem pediu é avisado; um
//    pedido por vez; dois pedidos e duas respostas ao mesmo tempo: um só vale;
//  - NÃO há alfinete da igreja: o link do Google Maps só pela Geral. A congregação e a área mandando o link: 403 e NADA gravado (nem o endereço que veio
//    junto). A Geral: o lugar (latitude e longitude) sai do link, no servidor ("!3d…!4d…" vale mais que "@…"); o link curto, o de outro site e o vazio
//    não passam; o site mostra o link e o lugar;
//  - "Quem mudou o endereço" (só a Geral vê): quem, quando e o que mudou;
//  - o ponto de culto: mudar a casa guarda a de antes (só a última; fora da trilha); "Encerrar este ponto" na data (marcar, desmarcar, a rotina das 7h
//    encerra no dia, pela rota com o segredo) e na hora: sai da lista, os membros continuam na congregação, o encarregado sai, o acesso pelo ponto
//    acaba e a sessão dessa pessoa CAI (a de quem encerrou fica); as duas casas apagadas; a data de ontem, o ponto de outra congregação e o já
//    encerrado não passam; dois "Encerrar" ao mesmo tempo: um só encerra.
// `BASE=cenario-414 bash rodar.sh roteiro e2e-413-estrutura-endereco.js` (desde a 414, a rotina também estende as ceias gerais).
process.env.AUTH_SECRET = "segredo-do-endereco-da-estrutura-" + "x".repeat(24);
process.env.CRON_SECRET = "segredo-da-rotina-do-e2e-413";
const crypto = require("crypto");
const fs = require("fs");
const L = require("./lib");
const { path } = L;

const VN = "Vila Nova E2E413", MS = "Monte Sião E2E413", OUT = "Outra Área E2E413", ESC = "Escrita E2E413";
const M = { joao: 997401, debora: 997402, davi: 997403, beto: 997404, otavio: 997405, edson: 997406, jair: 997407, lia: 997408 };
const SID_DEBORA = crypto.randomUUID(), SID_JAIR = crypto.randomUUID();
const TOKENS = {
  local: () => L.sessao(M.debora, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "CONGREGACAO", escopoCongregacoes: [VN], permissoes: ["estrutura"], sid: SID_DEBORA }),
  area: () => L.LIDER(M.davi, ["estrutura"], [VN, MS], "AREA"),
  areaB: () => L.LIDER(M.lia, ["estrutura"], [OUT], "AREA"),
  geral: () => L.GERAL(M.joao, ["estrutura"]),
  semEstrutura: () => L.GERAL(M.beto, ["pessoas"])
};

// a corrida de verdade: cada pedido num processo próprio, soltos no mesmo instante (o jeito do e2e-412)
const { spawn } = require("child_process");
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  try {
    const res = await chamarRota(spec.rota || "EstruturaIgrejas/index.js", { metodo: "POST", binding: { acao: spec.acao, id: spec.id }, token: TOKENS[spec.quem](), corpo: spec.corpo });
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: true, status: res.status, body: res.body }) + "\n");
  } catch (e) {
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: false, erro: e && e.message }) + "\n");
  }
  L.shimEncerrar();
}
async function disparar(specs) {
  const t0 = Date.now() + 7000 + specs.length * 800;
  return Promise.all(specs.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { ok: false, erro: "sem resultado" }); });
  })));
}

async function principal() {
  const { ok, q, escalar, um } = L;
  const { chamarRota } = require("./lib-afm");
  const pool = await L.obterPool();
  if (process.env.E2E_RCSI !== "0") await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  const G = (quem, metodo, acao, id, corpo) => chamarRota("EstruturaAgenda/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: quem ? TOKENS[quem]() : undefined, corpo });
  const I = (quem, metodo, acao, id, corpo) => chamarRota("EstruturaIgrejas/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: quem ? TOKENS[quem]() : undefined, corpo });
  const SITE = async (slug) => (await chamarRota("CongregacoesPublico/index.js", { metodo: "GET", binding: {} })).body.find((x) => x.slug === slug);
  const hoje = L.hojeBr();
  const dia = (n) => new Date(Date.parse(hoje + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const amanha = dia(1), ontem = dia(-1);
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  // ---------- o cenário ----------
  await q(`INSERT INTO Areas (Nome, Ativa, Numero) VALUES (N'Área A E2E413', 1, 911), (N'Área B E2E413', 1, 912)`);
  const areaA = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área A E2E413'");
  const areaB = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área B E2E413'");
  await q(`INSERT INTO Bairros (Nome, Cidade, UF, Lat, Lng, Ativo) VALUES (N'Vila Nova E2E413', N'Parauapebas', N'PA', -6.070000, -49.900000, 1),
           (N'Altamira E2E413', N'Parauapebas', N'PA', -6.080000, -49.910000, 1), (N'Bairro Fechado E2E413', N'Parauapebas', N'PA', NULL, NULL, 0),
           (N'Escrita Marabá E2E413', N'Marabá', N'PA', NULL, NULL, 1)`);
  const b = {};
  for (const r of await q("SELECT BairroId, Nome FROM Bairros WHERE Nome LIKE N'%E2E413'")) b[r.Nome] = r.BairroId;
  const BVN = b["Vila Nova E2E413"], BAL = b["Altamira E2E413"], BFE = b["Bairro Fechado E2E413"], BMA = b["Escrita Marabá E2E413"];
  const maior = Number(await escalar("SELECT ISNULL(MAX(Numero), 0) FROM Congregacoes WHERE Ativa = 1")) || 0;
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug, Bairro, Cidade, Estado) VALUES
           (@vn, 1, @a, @n1, N'vila-nova-e2e413', N'  vila nova e2e413 ', N'Parauapebas', N'PA'), (@ms, 1, @a, @n2, N'monte-siao-e2e413', N'Bairro Que Não Existe E2E413', N'Parauapebas', N'PA'),
           (@out, 1, @b, @n3, N'outra-e2e413', NULL, N'Parauapebas', N'PA'), (@esc, 1, @b, @n4, N'escrita-e2e413', N'Escrita Marabá E2E413', N'Parauapebas', N'PA')`,
  { vn: VN, ms: MS, out: OUT, esc: ESC, a: areaA, b: areaB, n1: maior + 1, n2: maior + 2, n3: maior + 3, n4: maior + 4 });
  const c = {};
  for (const r of await q("SELECT CongregacaoId, Nome FROM Congregacoes WHERE Nome LIKE N'%E2E413'")) c[r.Nome] = r.CongregacaoId;
  const vn = c[VN], ms = c[MS];
  const pessoa = (id, nome, cong, extra = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, ExtensaoId, CargoMinisterial,
       Sexo, DataNascimento, DataAdmissao) VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @ext, @cm, N'M', '1980-01-01', '2010-01-01')`,
  { id, n: nome, c: cong, ext: extra.ext || null, cm: extra.cargo || null });
  await pessoa(M.joao, "João Silva E2E413", c[OUT]);
  await pessoa(M.debora, "Débora Lima E2E413", vn);
  await pessoa(M.davi, "Davi Teixeira E2E413", ms, { cargo: "PASTOR" });
  await pessoa(M.beto, "Beto Sem Estrutura E2E413", c[OUT]);
  await pessoa(M.otavio, "Otávio Lima E2E413", vn, { cargo: "DIACONO" });
  await pessoa(M.lia, "Lia Moura E2E413", c[OUT]);
  await pessoa(M.jair, "Jair do Ponto E2E413", vn);

  // ---------- a migração ----------
  console.log("== a migração 225 (duas vezes) ==");
  for (let i = 0; i < 2; i++) await L.aplicarMigracao(225);
  await L.aplicarMigracao(228);   // os avisos dos pedidos (#235)
  ok(await escalar("SELECT COUNT(*) FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.EstruturaEnderecoPedidos') AND name IN (N'UX_EstruturaEnderecoPedidos_Aberto', N'IX_EstruturaEnderecoPedidos_Congregacao')") === 2
    && await escalar("SELECT COUNT(*) FROM NotificacaoRegras WHERE Chave = N'ENDERECO_PEDIDO_RESPONDIDO'") === 1, "a tabela, os dois índices e uma regra de aviso só");
  ok(await escalar(`SELECT COUNT(*) FROM sys.foreign_keys fk JOIN sys.foreign_key_columns fc ON fc.constraint_object_id = fk.object_id
    WHERE fk.parent_object_id = OBJECT_ID(N'dbo.EstruturaEnderecoPedidos') AND fk.referenced_object_id = OBJECT_ID(N'dbo.MembroReferencia')
      AND COL_NAME(fc.parent_object_id, fc.parent_column_id) IN (N'PedidoPor', N'RespondidoPor')`) === 2, "quem pediu e quem respondeu têm a chave estrangeira por onde o juntar fichas os alcança");
  console.log("== a migração 413 ==");
  ok(await escalar(`SELECT COUNT(*) FROM sys.columns WHERE (object_id = OBJECT_ID(N'dbo.Congregacoes') AND name = N'BairroId')
    OR (object_id = OBJECT_ID(N'dbo.ExtensoesTenda') AND name IN (N'EnderecoAntes', N'EnderecoMudouEm', N'EncerraEm', N'EncerradoPor'))`) === 5, "as colunas novas");
  ok(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name IN (N'IX_Congregacoes_Bairro', N'IX_ExtensoesTenda_Encerra', N'IX_ExtensoesTenda_Bairro', N'IX_AuditLog_Congregacao')`) === 4,
    "os índices (o bairro da congregação, os pontos que param, o bairro do ponto, a trilha da congregação)");
  // o preenchimento da 413 de novo, com as congregações do cenário (a migração já rodou duas vezes na base: aqui só o bloco do bairro escrito)
  const lotes = fs.readFileSync(path.join(L.API, "..", "sql", "migrations", "413_estrutura_endereco_e_ponto.sql"), "utf8").split(/^\s*GO\s*$/m);
  const preencher = lotes.find((x) => /UPDATE c SET BairroId/.test(x));
  ok(!!preencher, "o bloco do bairro escrito está na 413");
  await q(preencher);
  const bairroDe = async (id) => um("SELECT BairroId, Bairro FROM Congregacoes WHERE CongregacaoId = @id", { id });
  ok((await bairroDe(vn)).BairroId === BVN, "\"  vila nova e2e413 \" (sem maiúscula e com espaço) já nasce com o bairro da lista");
  ok((await bairroDe(ms)).BairroId === null && (await bairroDe(c[ESC])).BairroId === null, "o que não está na lista e o nome de um bairro de outra cidade: sem bairro (a congregação escolhe)");

  // ---------- o formulário do endereço ----------
  console.log("== o formulário do endereço ==");
  ok((await G(null, "GET", "endereco", vn)).status === 401, "sem sessão: 401");
  ok((await G("semEstrutura", "GET", "endereco", vn)).status === 403, "sem a permissão: 403");
  let r = await G("local", "GET", "endereco", vn);
  ok(r.status === 200 && r.body.bairroId === BVN && r.body.podeMudarLink === false && r.body.mapsUrl === null && !("quemMudou" in r.body),
    "a secretaria: o bairro da lista, sem poder mudar o link e sem \"quem mudou\"", JSON.stringify(r.body));
  ok(r.headers && r.headers["Cache-Control"] === "no-store", "sem cache");
  const foraG = await G("local", "GET", "endereco", ms), naoG = await G("local", "GET", "endereco", 99999999);
  ok(foraG.status === 404 && JSON.stringify(foraG.body) === JSON.stringify(naoG.body), "a de fora do alcance: o MESMO 404 da que não existe");
  r = await G("geral", "GET", "endereco", vn);
  ok(r.status === 200 && r.body.podeMudarLink === true && Array.isArray(r.body.quemMudou) && r.body.quemMudou.length === 0, "a Geral: pode mudar o link; \"quem mudou\" vazio", JSON.stringify(r.body));

  // ---------- o endereço ----------
  console.log("== o endereço (o bairro da lista) ==");
  const corpo = { endereco: "Rua Sete, 410", bairroId: BAL, cidade: "Marabá", estado: "pa", cep: "68515000", telefone: "94991000707" };
  const COLUNAS = "SELECT Endereco, Bairro, BairroId, Cidade, Estado, Cep, Telefone, MapsUrl, Lat, Lng FROM Congregacoes WHERE CongregacaoId = @id";
  const comoEsta = async (id) => JSON.stringify(await um(COLUNAS, { id }));
  const eraAssim = await comoEsta(vn);
  const siteAntes = JSON.stringify(await SITE("vila-nova-e2e413"));
  for (const quem of ["local", "area"]) {
    r = await G(quem, "POST", "endereco", vn, corpo);
    ok(r.status === 403 && /Só a Secretaria Geral muda/.test(r.body.mensagem) && await comoEsta(vn) === eraAssim, `${quem} gravando direto: 403, e nada muda`, JSON.stringify(r.body));
  }
  const PORQUE = "Mudamos de casa E2E413";
  const padraoAntes = (await G("geral", "GET", "padrao")).body.pedidos;
  ok((await G("local", "POST", "pedir-endereco", vn, corpo)).status === 400, "o pedido sem o porquê: 400");
  r = await G("local", "POST", "pedir-endereco", vn, { ...corpo, motivo: PORQUE, mapsUrl: "https://www.google.com/maps/@-6.1,-49.1,17z" });
  const pedido1 = r.body.pedidoId;
  ok(r.status === 201 && pedido1 > 0, "a secretaria manda o pedido", JSON.stringify(r.body));
  ok(await comoEsta(vn) === eraAssim && siteAntes.includes("vila-nova-e2e413") && JSON.stringify(await SITE("vila-nova-e2e413")) === siteAntes, "nada muda na ficha nem no site enquanto a Geral não responde (nem o link que veio junto)", await comoEsta(vn));
  for (const quem of ["local", "area"]) ok((await G(quem, "POST", "pedir-endereco", vn, { ...corpo, endereco: "Rua Dez, 1", motivo: PORQUE })).status === 409, `${quem} pedindo de novo: 409 (um por vez)`);
  r = await G("area", "GET", "endereco", vn);
  ok(r.body.pedido && r.body.pedido.endereco === "Rua Sete, 410" && r.body.pedido.motivo === PORQUE && r.body.pedido.pedidoPor === "Débora Lima E2E413" && r.body.recusa === null,
    "a congregação e a área veem o pedido que espera", JSON.stringify(r.body.pedido));
  r = await G("geral", "GET", "pedidos");
  let pe = (r.body.enderecos || []).find((x) => x.id === pedido1);
  ok(pe && pe.congregacao.id === vn && pe.area === "Área A E2E413" && pe.sugerido.endereco === "Rua Sete, 410" && pe.sugerido.bairro === "Altamira E2E413" && pe.sugerido.telefone === "(94) 99100-0707"
    && pe.hoje.endereco === null && pe.motivo === PORQUE, "a Geral vê o de hoje e o sugerido, com o porquê", JSON.stringify(pe));
  ok((await G("geral", "GET", "padrao")).body.pedidos === padraoAntes + 1, "e o número de pedidos da agenda padrão conta este");
  for (const quem of ["local", "area"]) {
    ok((await G(quem, "POST", "responder-endereco", pedido1, { aceitar: true })).status === 403 && (await G(quem, "GET", "pedidos")).status === 403, `${quem} não responde nem vê a lista da Geral: 403`);
  }
  ok(await comoEsta(vn) === eraAssim, "e nada mudou");
  const AVISOS = "SELECT Titulo, Mensagem FROM Notificacoes WHERE RegraChave = N'ENDERECO_PEDIDO_RESPONDIDO' AND DestinatarioMembroId = @m AND ReferenciaId = @p";
  ok((await G("geral", "POST", "responder-endereco", pedido1, { aceitar: false })).status === 400, "recusar sem o motivo: 400");
  r = await G("geral", "POST", "responder-endereco", pedido1, { aceitar: false, motivo: "Confira o número E2E413" });
  ok(r.status === 200 && r.body.estado === "RECUSADO" && await comoEsta(vn) === eraAssim, "a Geral recusa com o motivo: nada muda", JSON.stringify(r.body));
  let avisos = await q(AVISOS, { m: M.debora, p: pedido1 });
  ok(avisos.length === 1 && /recusado/.test(avisos[0].Titulo) && /Confira o número E2E413/.test(avisos[0].Mensagem), "quem pediu é avisado, com o motivo", JSON.stringify(avisos));
  r = await G("local", "GET", "endereco", vn);
  ok(r.body.pedido === null && r.body.recusa && r.body.recusa.motivo === "Confira o número E2E413", "e vê o motivo na ficha", JSON.stringify(r.body.recusa));
  ok((await G("geral", "POST", "responder-endereco", pedido1, { aceitar: true })).status === 409 && (await G("geral", "POST", "responder-endereco", 99999999, { aceitar: true })).status === 404,
    "o já respondido: 409; o que não existe: 404");
  const pedido2 = (await G("local", "POST", "pedir-endereco", vn, { ...corpo, motivo: PORQUE })).body.pedidoId;
  r = await G("geral", "POST", "responder-endereco", pedido2, { aceitar: true });
  ok(r.status === 200 && r.body.estado === "ACEITO", "pede de novo, e a Geral aceita", JSON.stringify(r.body));
  avisos = await q(AVISOS, { m: M.debora, p: pedido2 });
  ok(avisos.length === 1 && /mudou/.test(avisos[0].Titulo), "quem pediu é avisado", JSON.stringify(avisos));
  r = await G("local", "GET", "endereco", vn);
  ok(r.body.pedido === null && r.body.recusa === null && r.body.endereco === "Rua Sete, 410", "a ficha abre com o novo, sem pedido nem recusa", JSON.stringify(r.body));
  ok((await G("local", "POST", "pedir-endereco", vn, { ...corpo, motivo: PORQUE })).status === 400, "pedir o que já está na ficha: 400 (nada mudou)");
  ok(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaEnderecoPedidos' AND RegistroId IN (@a, @b)", { a: pedido1, b: pedido2 }) === 4
    && await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'Congregacoes' AND RegistroId = @id AND JSON_VALUE(DadosDepois, '$.pedidoId') = @p", { id: vn, p: String(pedido2) }) === 1, "com a trilha dos dois pedidos e da mudança");
  let linha = await um("SELECT Endereco, Bairro, BairroId, Cidade, Estado, Cep, Telefone, MapsUrl, Lat, Lng FROM Congregacoes WHERE CongregacaoId = @id", { id: vn });
  ok(linha.Endereco === "Rua Sete, 410" && linha.BairroId === BAL && linha.Bairro === "Altamira E2E413" && linha.Cidade === "Parauapebas" && linha.Telefone === "(94) 99100-0707",
    "gravado", JSON.stringify(linha));
  ok((await SITE("vila-nova-e2e413")).bairro === "Altamira E2E413", "o site mostra o bairro da lista");
  r = await chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "congregacoes", id: String(vn) }, token: TOKENS.local() });
  ok(r.body.congregacao && r.body.congregacao.endereco === "Rua Sete, 410" && r.body.congregacao.bairro === "Altamira E2E413", "a ficha também");
  const retrato = async () => JSON.stringify([await um("SELECT Endereco, Bairro, BairroId, Cidade, Estado, Cep, Telefone, MapsUrl, Lat, Lng FROM Congregacoes WHERE CongregacaoId = @id", { id: vn }),
    await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'Congregacoes'")]);
  let antes = await retrato();
  for (const [nome, bairroId] of [["de outra cidade", BMA], ["desativado", BFE], ["que não existe", 99999999]]) {
    r = await G("geral", "POST", "endereco", vn, { ...corpo, bairroId });
    ok(r.status === 400 && /bairro da lista/.test(r.body.mensagem), `o bairro ${nome}: 400`, JSON.stringify(r.body));
    r = await G("local", "POST", "pedir-endereco", vn, { ...corpo, bairroId, motivo: PORQUE });
    ok(r.status === 400 && /bairro da lista/.test(r.body.mensagem), `e no pedido: 400`, JSON.stringify(r.body));
  }
  for (const lixo of L.LIXO) {
    for (const campo of ["endereco", "bairroId", "cep", "telefone", "motivo"]) {
      r = await G("local", "POST", "pedir-endereco", vn, { ...corpo, motivo: PORQUE, [campo]: lixo });
      ok(r.status === 400 || r.status === 201, `lixo no pedido (${campo}): nunca 500 (${JSON.stringify(lixo === undefined ? "undefined" : lixo).slice(0, 30)})`, r.status);
      if (r.status === 201) await q("DELETE FROM EstruturaEnderecoPedidos WHERE PedidoId = @p", { p: r.body.pedidoId });
    }
    r = await G("geral", "POST", "endereco", vn, { ...corpo, bairroId: lixo });
    ok(r.status === 400, `lixo no bairro: 400 (${JSON.stringify(lixo === undefined ? "undefined" : lixo).slice(0, 30)})`, r.status);
    r = await G("geral", "POST", "endereco", vn, { ...corpo, endereco: lixo });
    ok(r.status === 400 || (r.status === 200 && typeof lixo === "string"), `lixo no endereço: nunca 500 (${JSON.stringify(lixo === undefined ? "undefined" : lixo).slice(0, 30)})`, r.status);
    if (r.status === 200) await G("geral", "POST", "endereco", vn, corpo);
  }
  const comPorque = { ...corpo, motivo: PORQUE };
  const foraP = await G("local", "POST", "pedir-endereco", ms, comPorque), naoP = await G("local", "POST", "pedir-endereco", 99999999, comPorque);
  ok(foraP.status === 404 && JSON.stringify(foraP.body) === JSON.stringify(naoP.body), "pedir pela de fora: o MESMO 404 da que não existe");
  ok((await escalar("SELECT COUNT(*) FROM Congregacoes WHERE CongregacaoId = @id AND Endereco IS NULL", { id: ms })) === 1, "e nada em Monte Sião");
  ok((await G("semEstrutura", "POST", "endereco", vn, corpo)).status === 403 && (await G("semEstrutura", "POST", "pedir-endereco", vn, comPorque)).status === 403, "sem a permissão: 403");

  console.log("== ao mesmo tempo: dois pedidos; o aceitar e o recusar ==");
  const ROTA = "EstruturaAgenda/index.js", palmeiras = { endereco: "Rua das Palmeiras, 88", bairroId: BVN, motivo: PORQUE };
  let par = await disparar([0, 1].map((i) => ({ rota: ROTA, quem: "area", acao: "pedir-endereco", id: String(ms), corpo: { ...palmeiras, telefone: `9499100070${i}` } })));
  ok(par.map((x) => x.status).sort().join(",") === "201,409", "o pastor da área pede por Monte Sião duas vezes: um pedido só", JSON.stringify(par));
  const pedidoMs = par.find((x) => x.status === 201).body.pedidoId;
  par = await disparar([{ rota: ROTA, quem: "geral", acao: "responder-endereco", id: String(pedidoMs), corpo: { aceitar: true } },
    { rota: ROTA, quem: "geral", acao: "responder-endereco", id: String(pedidoMs), corpo: { aceitar: false, motivo: "Não E2E413" } }]);
  ok(par.map((x) => x.status).sort().join(",") === "200,409", "aceitar e recusar juntos: uma resposta só", JSON.stringify(par));
  const ganhou = par.find((x) => x.status === 200).body.estado;
  ok((await escalar("SELECT COUNT(*) FROM Congregacoes WHERE CongregacaoId = @id AND Endereco = N'Rua das Palmeiras, 88'", { id: ms })) === (ganhou === "ACEITO" ? 1 : 0), `e a ficha segue a que valeu (${ganhou})`);
  // o bairro que saiu da lista entre o pedido e a resposta: não grava pela metade
  const pBairro = (await G("local", "POST", "pedir-endereco", vn, { ...comPorque, endereco: "Rua Nove, 9", bairroId: BVN })).body.pedidoId;
  await q("UPDATE Bairros SET Ativo = 0 WHERE BairroId = @b", { b: BVN });
  r = await G("geral", "POST", "responder-endereco", pBairro, { aceitar: true });
  ok(r.status === 409 && /bairro/.test(r.body.mensagem) && await escalar("SELECT Estado FROM EstruturaEnderecoPedidos WHERE PedidoId = @p", { p: pBairro }) === "PENDENTE", "o bairro do pedido saiu da lista: 409, e o pedido continua esperando", JSON.stringify(r.body));
  await q("UPDATE Bairros SET Ativo = 1 WHERE BairroId = @b", { b: BVN });
  await q("DELETE FROM EstruturaEnderecoPedidos WHERE PedidoId = @p", { p: pBairro });

  // ---------- o pedido vale só para o que quem pediu mudou (o portão de 22/12) ----------
  {
    console.log("== a Geral muda a ficha com o pedido esperando ==");
    const base = { endereco: "Rua do Monte, 2", bairroId: BVN, cep: "", telefone: "(94) 99100-0801" };
    const fichaMs = () => um("SELECT Endereco, BairroId, Cep, Telefone FROM Congregacoes WHERE CongregacaoId = @id", { id: ms });
    const estadoDe = (p) => um("SELECT Estado, RespondidoPor, CASE WHEN RespondidoEm IS NULL THEN 0 ELSE 1 END AS TemData FROM EstruturaEnderecoPedidos WHERE PedidoId = @p", { p });
    const direto = (x) => G("geral", "POST", "endereco", ms, { ...base, ...x });
    const pedeMs = async (x) => (await G("area", "POST", "pedir-endereco", ms, { ...base, ...x, motivo: PORQUE })).body.pedidoId;
    const naLista = async (p) => ((await G("geral", "GET", "pedidos")).body.enderecos || []).find((x) => x.id === p);
    ok((await direto({})).status === 200, "o ponto de partida de Monte Sião");
    // só o telefone: o endereço e o CEP que a Geral corrigiu ficam
    let p = await pedeMs({ telefone: "(94) 99100-0802" });
    ok((await direto({ endereco: "Avenida Corrigida pela Geral, 500", cep: "68515-500" })).status === 200, "pedido só do telefone; a Geral corrige o endereço e o CEP direto");
    let l = await naLista(p);
    ok(l && l.sugerido.endereco === "Avenida Corrigida pela Geral, 500" && l.sugerido.cep === "68515-500" && l.sugerido.telefone === "(94) 99100-0802" && l.hoje.telefone === "(94) 99100-0801",
      "na lista, o pedido só difere de hoje no telefone", JSON.stringify(l));
    r = await G("area", "GET", "endereco", ms);
    ok(r.body.pedido && r.body.pedido.endereco === "Avenida Corrigida pela Geral, 500" && r.body.pedido.telefone === "(94) 99100-0802", "e na ficha de quem pediu também", JSON.stringify(r.body.pedido));
    r = await G("geral", "POST", "responder-endereco", p, { aceitar: true });
    let f = await fichaMs();
    ok(r.status === 200 && f.Endereco === "Avenida Corrigida pela Geral, 500" && f.Cep === "68515-500" && f.Telefone === "(94) 99100-0802", "aceito: só o telefone muda", JSON.stringify([r.body, f]));
    // o campo pedido mudou depois: o aceite não grava calado
    await direto({});
    p = await pedeMs({ endereco: "Rua Pedida, 9" });
    await direto({ endereco: "Rua Corrigida, 99" });
    r = await G("geral", "POST", "responder-endereco", p, { aceitar: true });
    ok(r.status === 409 && /a ficha mudou depois deste pedido: o endereço/i.test(r.body.mensagem) && (await fichaMs()).Endereco === "Rua Corrigida, 99" && (await estadoDe(p)).Estado === "PENDENTE",
      "o endereço pedido mudou depois: 409, nada gravado, o pedido continua esperando", JSON.stringify(r.body));
    ok((await escalar("SELECT COUNT(*) FROM Notificacoes WHERE RegraChave = N'ENDERECO_PEDIDO_RESPONDIDO' AND ReferenciaId = @p", { p })) === 0, "e quem pediu não é avisado de nada");
    l = await naLista(p);
    ok(l && l.hoje.endereco === "Rua Corrigida, 99" && l.sugerido.endereco === "Rua Pedida, 9", "a lista mostra o de hoje, já mudado, e o pedido", JSON.stringify(l));
    const visto = l ? l.hoje : { ...base, bairro: null };
    await direto({ endereco: "Rua Corrigida de Novo, 100" });
    r = await G("geral", "POST", "responder-endereco", p, { aceitar: true, visto });
    ok(r.status === 409 && (await fichaMs()).Endereco === "Rua Corrigida de Novo, 100", "conferiu, mas a ficha mudou outra vez: 409", JSON.stringify(r.body));
    for (const lixo of L.LIXO) {
      for (const v of [lixo, { ...visto, endereco: lixo }, { ...visto, bairroId: lixo }]) {
        r = await G("geral", "POST", "responder-endereco", p, { aceitar: true, visto: v });
        ok([400, 409].includes(r.status), `lixo no que a Geral viu: nunca 500 nem aceite (${JSON.stringify(lixo === undefined ? "undefined" : lixo).slice(0, 30)})`, r.status);
      }
    }
    r = await G("geral", "POST", "responder-endereco", p, { aceitar: true, visto: ((await naLista(p)) || {}).hoje });
    ok(r.status === 200 && (await fichaMs()).Endereco === "Rua Pedida, 9", "conferido o de hoje, a Geral decide de novo e o pedido vale", JSON.stringify(r.body));
    // a mudança direta que já fez o que foi pedido
    await direto({});
    p = await pedeMs({ endereco: "Rua Atendida, 7", telefone: "(94) 99100-0803" });
    await direto({ endereco: "Rua Atendida, 7" });
    ok((await estadoDe(p)).Estado === "PENDENTE", "a Geral faz só uma parte do pedido: ele continua esperando");
    await direto({ endereco: "Rua Atendida, 7", cep: "68515-700", telefone: "94991000803" });
    let e = await estadoDe(p);
    ok(e.Estado === "ACEITO" && e.RespondidoPor === M.joao && e.TemData === 1, "a ficha ficou igual ao pedido: ele se encerra como atendido", JSON.stringify(e));
    avisos = await q(AVISOS, { m: M.davi, p });
    ok(avisos.length === 1 && /mudou/.test(avisos[0].Titulo), "e quem pediu é avisado uma vez", JSON.stringify(avisos));
    ok(!(await naLista(p)) && (await G("area", "GET", "endereco", ms)).body.pedido === null, "sai da lista da Geral e da ficha");
    ok(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaEnderecoPedidos' AND RegistroId = @p AND JSON_VALUE(DadosDepois, '$.estado') = N'ACEITO'", { p }) === 1, "com a trilha");
    // quem pede com a ficha antiga na tela
    const deHoje = async () => { const x = (await G("area", "GET", "endereco", ms)).body; return { endereco: x.endereco, bairroId: x.bairroId, bairro: x.bairro, cep: x.cep, telefone: x.telefone }; };
    const antiga = await deHoje();
    await direto({ endereco: "Rua Nova da Geral, 1" });
    r = await G("area", "POST", "pedir-endereco", ms, { ...base, endereco: antiga.endereco, telefone: "94991000809", motivo: PORQUE, visto: antiga });
    ok(r.status === 409 && /mudou enquanto/.test(r.body.mensagem), "a ficha mudou enquanto a área escrevia: 409, para o endereço velho não virar pedido", JSON.stringify(r.body));
    r = await G("area", "POST", "pedir-endereco", ms, { ...base, endereco: "Rua Nova da Geral, 1", telefone: "94991000809", motivo: PORQUE, visto: await deHoje() });
    ok(r.status === 201, "com a ficha de agora na tela, o pedido vai", JSON.stringify(r.body));
    // o fechamento trava a congregação e depois os pedidos; o aceite segue a mesma ordem (antes, o erro 1205)
    console.log("== o aceite e o fechamento ao mesmo tempo ==");
    await q("DELETE FROM EstruturaEnderecoPedidos WHERE CongregacaoId = @id AND Estado = N'PENDENTE'", { id: ms });
    p = await pedeMs({ endereco: "Rua da Corrida, 5" });
    const fechamento = q(`BEGIN TRAN;
      DECLARE @n INT = (SELECT COUNT(*) FROM Congregacoes WITH (UPDLOCK, ROWLOCK) WHERE CongregacaoId = @c);
      WAITFOR DELAY '00:00:12';
      UPDATE EstruturaEnderecoPedidos SET Estado = N'RECUSADO', MotivoRecusa = N'fechou E2E413', RespondidoEm = SYSUTCDATETIME() WHERE CongregacaoId = @c AND Estado = N'PENDENTE';
      COMMIT;`, { c: ms }).then(() => "ok", (x) => String(x && x.message));
    par = await disparar([{ rota: ROTA, quem: "geral", acao: "responder-endereco", id: String(p), corpo: { aceitar: true } }]);
    const comoFoi = await fechamento;
    ok(comoFoi === "ok" && par[0].status === 409, "o fechamento vale e o aceite recebe 409 (já respondido), sem impasse", JSON.stringify([comoFoi, par]));
  }

  // ---------- o link do Google Maps: só a Geral ----------
  console.log("== o link do Google Maps (só a Geral; sem alfinete) ==");
  const LINK = "https://www.google.com/maps/place/Igreja+E2E413/@-6.0675,-49.9034,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d-6.067812!4d-49.903456";
  antes = await retrato();
  for (const quem of ["local", "area"]) {
    for (const mapsUrl of [LINK, "", null]) {
      r = await G(quem, "POST", "endereco", vn, { ...corpo, endereco: "Rua Trocada, 1", mapsUrl });
      ok(r.status === 403 && /Secretaria Geral/.test(r.body.mensagem), `${quem} mandando o link (${String(mapsUrl).slice(0, 20)}): 403`, JSON.stringify(r.body));
    }
  }
  ok(await retrato() === antes, "e NADA gravado (nem o endereço que veio junto, nem a trilha)");
  for (const [nome, mapsUrl] of [["o curto", "https://maps.app.goo.gl/AbCdEf123"], ["de outro site", "https://evil.example.com/maps/@-6.0675,-49.9034,17z"],
    ["o vazio", ""], ["sem o lugar", "https://www.google.com/maps/place/Igreja"], ["http", "http://www.google.com/maps/@-6.0675,-49.9034,17z"], ["lixo", ["x"]]]) {
    r = await G("geral", "POST", "endereco", vn, { ...corpo, mapsUrl });
    ok(r.status === 400, `a Geral com o link ${nome}: 400`, JSON.stringify(r.body));
  }
  ok(await retrato() === antes, "o link ruim não gravou nada");
  r = await G("geral", "POST", "endereco", vn, { ...corpo, mapsUrl: LINK });
  linha = await um("SELECT MapsUrl, Lat, Lng FROM Congregacoes WHERE CongregacaoId = @id", { id: vn });
  ok(r.status === 200 && linha.MapsUrl === LINK && Number(linha.Lat) === -6.067812 && Number(linha.Lng) === -49.903456,
    "a Geral põe o link: o lugar sai do link, no servidor (o pino \"!3d…!4d…\" vale mais que o centro \"@…\")", JSON.stringify(linha));
  const site = await SITE("vila-nova-e2e413");
  ok(site.mapsUrl === LINK && Number(site.lat) === -6.067812 && Number(site.lng) === -49.903456, "o site mostra o link e o lugar (a congregação mais perto)", JSON.stringify(site).slice(0, 200));
  r = await G("local", "GET", "endereco", vn);
  ok(r.body.mapsUrl === LINK && r.body.temLugar === true && r.body.podeMudarLink === false, "a secretaria vê o link (e só vê)");
  r = await G("local", "POST", "pedir-endereco", vn, { ...comPorque, telefone: "(94) 3346-1020" });
  r = await G("geral", "POST", "responder-endereco", r.body.pedidoId, { aceitar: true });
  ok(r.status === 200 && (await escalar("SELECT MapsUrl FROM Congregacoes WHERE CongregacaoId = @id", { id: vn })) === LINK, "a secretaria pede outro telefone e a Geral aceita: o link da Geral fica");

  // ---------- quem mudou ----------
  console.log("== quem mudou o endereço (só a Geral) ==");
  r = await G("geral", "GET", "endereco", vn);
  const qm = r.body.quemMudou || [];
  ok(qm.length >= 3 && qm[0].quem === "Secretaria Geral" && qm[0].oQue === "o telefone, de (94) 99100-0707 para (94) 3346-1020" && qm[0].quando === hoje,
    "a última: a Secretaria Geral (quem aceitou), o telefone de quê para quê, hoje", JSON.stringify(qm[0]));
  ok(qm[1].quem === "Secretaria Geral" && qm[1].oQue === "o link do mapa", "antes: a Secretaria Geral, o link do mapa", JSON.stringify(qm[1]));
  ok(qm.length === 6, "as 6 últimas (o lixo que era texto válido gravou várias)", qm.length);
  const primeira = await um(`SELECT TOP 1 DadosAntes, DadosDepois FROM AuditLog WHERE Tabela = N'Congregacoes' AND RegistroId = @id
    AND JSON_VALUE(DadosDepois, '$.ato') = N'ENDERECO_E_CONTATO' ORDER BY AuditId`, { id: vn });
  ok(require(path.join(L.API, "shared/estruturaAgenda")).oQueMudouNoEndereco(JSON.parse(primeira.DadosAntes), JSON.parse(primeira.DadosDepois))
    .startsWith("o endereço: Rua Sete, 410; o bairro, de vila nova e2e413 para Altamira E2E413"), "a primeira, na trilha: o endereço e o bairro", primeira.DadosDepois);
  ok(!("quemMudou" in (await G("area", "GET", "endereco", vn)).body), "a área não vê \"quem mudou\"");

  // ---------- o ponto de culto: a casa de antes ----------
  console.log("== mudar o ponto de culto (a casa de antes) ==");
  const CASA1 = "Rua das Flores, 9 · casa da irmã Lúcia E2E413", CASA2 = "Rua do Cedro, 25 · casa do irmão Jair E2E413";
  await q(`INSERT INTO ExtensoesTenda (Nome, CongregacaoMaeId, Ativa, BairroId, Bairro, Cidade, UF, DiaSemana, Hora, ResponsavelMembroId, Endereco, AbertaEm) VALUES
           (N'Altamira E2E413', @vn, 1, @bal, N'Altamira E2E413', N'Parauapebas', N'PA', 4, '19:30', @ot, @casa, '2019-03-10'),
           (N'Cidade Jardim E2E413', @vn, 1, @bvn, N'Vila Nova E2E413', N'Parauapebas', N'PA', 6, '19:00', @ot, N'Rua Um, 1 E2E413', '2021-05-02'),
           (N'Rotina E2E413', @vn, 1, @bvn, N'Vila Nova E2E413', N'Parauapebas', N'PA', 2, '19:00', @ot, NULL, NULL),
           (N'Corrida E2E413', @vn, 1, @bvn, N'Vila Nova E2E413', N'Parauapebas', N'PA', 3, '19:00', @ot, NULL, NULL),
           (N'Ponto de MS E2E413', @ms, 1, @bvn, N'Vila Nova E2E413', N'Parauapebas', N'PA', 3, '19:30', NULL, NULL, NULL)`,
  { vn, ms, bal: BAL, bvn: BVN, ot: M.otavio, casa: CASA1 });
  const pt = {};
  for (const x of await q("SELECT ExtensaoId, Nome FROM ExtensoesTenda WHERE Nome LIKE N'%E2E413'")) pt[x.Nome.replace(" E2E413", "")] = x.ExtensaoId;
  await pessoa(M.edson, "Edson do Ponto E2E413", vn, { ext: pt.Altamira });
  await q("INSERT INTO ExtensaoEncarregados (ExtensaoId, MembroId, Desde) VALUES (@e, @m, '2020-01-01')", { e: pt.Altamira, m: M.jair });
  const papel = await escalar("SELECT TOP 1 PapelId FROM Papeis ORDER BY PapelId");
  await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, N'EXTENSAO', @e)", { m: M.jair, p: papel, e: pt.Altamira });
  await q("INSERT INTO SessoesAtivas (SessaoId, MembroId) VALUES (@s, @m), (@s2, @m2)", { s: SID_JAIR, m: M.jair, s2: SID_DEBORA, m2: M.debora });
  r = await I("local", "GET", "ponto", vn);
  let alt = (r.body.pontos || []).find((x) => x.id === pt.Altamira);
  ok(r.status === 200 && alt && alt.desdeAno === 2019 && alt.antes === null && alt.encerraEm === null, "o ponto: ligado desde 2019, sem casa de antes, sem fim marcado", JSON.stringify(alt));
  const mudar = (endereco) => I("local", "POST", "ponto", vn, { pontoId: pt.Altamira, bairroId: BAL, dia: 4, hora: "19:30", responsavelMembroId: M.otavio, endereco });
  r = await mudar(CASA2);
  let p = await um("SELECT Endereco, EnderecoAntes, CONVERT(char(10), EnderecoMudouEm, 23) AS Em FROM ExtensoesTenda WHERE ExtensaoId = @id", { id: pt.Altamira });
  ok(r.status === 200 && p.Endereco === CASA2 && p.EnderecoAntes === CASA1 && p.Em === hoje, "mudou de casa: a de antes fica, com o dia", JSON.stringify(p));
  r = await mudar("  rua do cedro, 25 ·  casa do irmão jair e2e413 ");
  p = await um("SELECT EnderecoAntes FROM ExtensoesTenda WHERE ExtensaoId = @id", { id: pt.Altamira });
  ok(r.status === 200 && p.EnderecoAntes === CASA1, "a mesma casa (espaço e maiúscula): a de antes não troca", JSON.stringify(p));
  r = await I("local", "GET", "ponto", vn);
  alt = r.body.pontos.find((x) => x.id === pt.Altamira);
  ok(alt.antes === `Antes: ${CASA1}. Mudou de casa em ${MESES[Number(hoje.slice(5, 7)) - 1]}.`, "o texto: \"Antes: … Mudou de casa em <mês>.\"", alt.antes);
  ok(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'ExtensoesTenda' AND RegistroId = @id AND (DadosDepois LIKE N'%Cedro%' OR DadosDepois LIKE N'%Lúcia%'
    OR DadosAntes LIKE N'%Cedro%' OR DadosAntes LIKE N'%Lúcia%')`, { id: pt.Altamira }) === 0, "a casa (dado pessoal) não vai para a trilha");

  // ---------- encerrar na data, desmarcar, a rotina ----------
  console.log("== encerrar o ponto na data (e desmarcar) ==");
  const enc = (quem, id, corpo) => I(quem, "POST", "ponto-encerrar", id, corpo);
  r = await enc("local", vn, { pontoId: pt["Cidade Jardim"], desde: amanha });
  ok(r.status === 200 && r.body.encerrado === false && r.body.encerraEm === amanha, "marcado para amanhã", JSON.stringify(r.body));
  ok(await escalar("SELECT CAST(Ativa AS INT) FROM ExtensoesTenda WHERE ExtensaoId = @id", { id: pt["Cidade Jardim"] }) === 1, "até lá, o ponto continua");
  ok((await I("local", "GET", "ponto", vn)).body.pontos.find((x) => x.id === pt["Cidade Jardim"]).encerraEm === amanha, "a tela mostra o dia marcado");
  r = await enc("local", vn, { pontoId: pt["Cidade Jardim"], desde: null });
  ok(r.status === 200 && await escalar("SELECT COUNT(*) FROM ExtensoesTenda WHERE ExtensaoId = @id AND EncerraEm IS NULL", { id: pt["Cidade Jardim"] }) === 1, "desmarcado");
  ok((await enc("area", vn, { pontoId: pt["Cidade Jardim"], desde: amanha })).status === 200, "a área marca de novo");
  const { aplicarPontosEncerrados } = require(path.join(L.API, "shared/estruturaIgrejasDb"));
  let resumo = await aplicarPontosEncerrados(pool, hoje);
  ok(resumo.encerrados === 0 && await escalar("SELECT CAST(Ativa AS INT) FROM ExtensoesTenda WHERE ExtensaoId = @id", { id: pt["Cidade Jardim"] }) === 1, "a rotina de hoje não encerra o de amanhã");
  resumo = await aplicarPontosEncerrados(pool, amanha);
  p = await um("SELECT CAST(Ativa AS INT) AS Ativa, Endereco, CONVERT(char(10), EncerraEm, 23) AS Em FROM ExtensoesTenda WHERE ExtensaoId = @id", { id: pt["Cidade Jardim"] });
  ok(resumo.encerrados === 1 && resumo.falhas === 0 && p.Ativa === 0 && p.Endereco === null && p.Em === amanha, "a rotina de amanhã encerra no dia (e apaga a casa)", JSON.stringify([resumo, p]));
  ok((await aplicarPontosEncerrados(pool, amanha)).encerrados === 0, "de novo: nada (já encerrado)");
  await q("UPDATE ExtensoesTenda SET EncerraEm = @h WHERE ExtensaoId = @id", { h: hoje, id: pt.Rotina });
  ok((await chamarRota("EstruturaRotina/index.js", { metodo: "POST" })).status === 401, "a rotina sem o segredo: 401");
  r = await chamarRota("EstruturaRotina/index.js", { metodo: "POST", headers: { "x-cron-secret": process.env.CRON_SECRET } });
  ok(r.status === 200 && r.body.pontos.encerrados === 1 && await escalar("SELECT CAST(Ativa AS INT) FROM ExtensoesTenda WHERE ExtensaoId = @id", { id: pt.Rotina }) === 0,
    "pela rota com o segredo: encerra o marcado para hoje", JSON.stringify(r.body));

  // ---------- encerrar na hora ----------
  console.log("== encerrar o ponto na hora ==");
  antes = JSON.stringify(await q("SELECT ExtensaoId, CAST(Ativa AS INT) AS A, EncerraEm FROM ExtensoesTenda WHERE Nome LIKE N'%E2E413' ORDER BY ExtensaoId"));
  ok((await enc("local", vn, { pontoId: pt.Altamira, desde: ontem })).status === 400, "a data de ontem: 400");
  ok((await enc("local", vn, { pontoId: pt.Altamira, desde: dia(400) })).status === 400, "mais de um ano à frente: 400");
  for (const lixo of L.LIXO) {
    r = await enc("local", vn, { pontoId: lixo, desde: hoje });
    ok(r.status === 400, `lixo no ponto: 400 (${JSON.stringify(lixo === undefined ? "undefined" : lixo).slice(0, 30)})`, r.status);
    r = await enc("local", vn, { pontoId: pt.Altamira, desde: lixo });
    ok(r.status === 400 || (lixo === null && r.status === 200), `lixo na data: nunca 500 (${JSON.stringify(lixo === undefined ? "undefined" : lixo).slice(0, 30)})`, r.status);
  }
  const outraCong = await enc("local", vn, { pontoId: pt["Ponto de MS"], desde: hoje }), naoExiste = await enc("local", vn, { pontoId: 99999999, desde: hoje });
  ok(outraCong.status === 404 && JSON.stringify(outraCong.body) === JSON.stringify(naoExiste.body), "o ponto de outra congregação pela rota desta: o MESMO 404 do que não existe");
  const foraE = await enc("local", ms, { pontoId: pt["Ponto de MS"], desde: hoje }), naoE = await enc("local", 99999999, { pontoId: pt["Ponto de MS"], desde: hoje });
  ok(foraE.status === 404 && JSON.stringify(foraE.body) === JSON.stringify(naoE.body), "a congregação de fora: o MESMO 404 da que não existe");
  ok((await enc("areaB", vn, { pontoId: pt.Altamira, desde: hoje })).status === 404, "a área de outra área: 404");
  ok((await enc("semEstrutura", vn, { pontoId: pt.Altamira, desde: hoje })).status === 403, "sem a permissão: 403");
  ok((await enc("local", vn, { pontoId: pt["Cidade Jardim"], desde: hoje })).status === 404, "o já encerrado: 404");
  ok(JSON.stringify(await q("SELECT ExtensaoId, CAST(Ativa AS INT) AS A, EncerraEm FROM ExtensoesTenda WHERE Nome LIKE N'%E2E413' ORDER BY ExtensaoId")) === antes, "nada disso mexeu nos pontos");
  r = await enc("local", vn, { pontoId: pt.Altamira, desde: hoje });
  ok(r.status === 200 && r.body.encerrado === true, "a secretaria encerra na hora", JSON.stringify(r.body));
  p = await um("SELECT CAST(Ativa AS INT) AS Ativa, Endereco, EnderecoAntes, EnderecoMudouEm, EncerradoPor FROM ExtensoesTenda WHERE ExtensaoId = @id", { id: pt.Altamira });
  ok(p.Ativa === 0 && p.Endereco === null && p.EnderecoAntes === null && p.EnderecoMudouEm === null && p.EncerradoPor === M.debora, "fora da lista, sem as duas casas, com quem encerrou", JSON.stringify(p));
  const ed = await um("SELECT ExtensaoId, CongregacaoId FROM MembroReferencia WHERE MembroId = @m", { m: M.edson });
  ok(ed.ExtensaoId === null && ed.CongregacaoId === vn, "o membro do ponto continua na congregação, sem o ponto", JSON.stringify(ed));
  const encarregado = await um("SELECT CONVERT(char(10), Ate, 23) AS Ate, MotivoSaida FROM ExtensaoEncarregados WHERE ExtensaoId = @e", { e: pt.Altamira });
  ok(encarregado.Ate === ontem && /encerrado/.test(encarregado.MotivoSaida), "o encarregado sai no dia anterior", JSON.stringify(encarregado));
  ok(await escalar("SELECT CONVERT(char(10), AtivoAte, 23) FROM Lideranca WHERE MembroId = @m AND EscopoTipo = N'EXTENSAO'", { m: M.jair }) === ontem, "o acesso pelo ponto acaba no dia anterior");
  ok(await escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: SID_JAIR }) === 1, "a sessão de quem tinha o acesso do ponto CAI");
  ok(await escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: SID_DEBORA }) === 0, "a de quem encerrou fica");
  ok(!(await I("local", "GET", "ponto", vn)).body.pontos.some((x) => x.id === pt.Altamira), "sai da lista dos pontos");
  r = await chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "congregacoes", id: String(vn) }, token: TOKENS.local() });
  ok(!r.body.pontos.some((x) => x.id === pt.Altamira), "e da ficha");
  ok(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'ExtensoesTenda' AND RegistroId = @id AND Acao = N'PONTO_ENCERRADO' AND JSON_VALUE(DadosDepois, '$.membrosSoltos') = '1'",
    { id: pt.Altamira }) === 1, "com a trilha (quantos membros ficaram sem o ponto)");

  // ---------- a corrida ----------
  console.log("== dois \"Encerrar\" ao mesmo tempo ==");
  const res = await disparar([{ quem: "local", acao: "ponto-encerrar", id: String(vn), corpo: { pontoId: pt.Corrida, desde: hoje } },
    { quem: "area", acao: "ponto-encerrar", id: String(vn), corpo: { pontoId: pt.Corrida, desde: hoje } }]);
  const st = res.map((x) => x.status).sort();
  ok(st.join(",") === "200,404", "um encerra; o outro recebe 404 (já não está na lista)", JSON.stringify(res));
  ok(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'ExtensoesTenda' AND RegistroId = @id AND Acao = N'PONTO_ENCERRADO'", { id: pt.Corrida }) === 1, "uma trilha só");

  L.fim("e2e-413 (o endereço, o site e o ponto de culto)");
}

if (process.argv[2] === "filho") filho(); else principal().catch((e) => { console.error(e); process.exit(1); });
