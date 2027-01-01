// e2e-412-estrutura-mudancas.js — a Estrutura (FASE 10, módulo 3), F10b: MUDAR UMA CONGREGAÇÃO DE ÁREA, FECHAR OU JUNTAR (r35-mudar, aprovada em
// 27/11/2026), contra o SQL Server de verdade (base cenario-413). Só dados de mentira.
// Prova:
//  - só a Geral, com a SENHA: a secretaria, a área e a Geral sem a permissão recebem 403, o MESMO para a congregação que existe e a que não existe; a
//    senha errada não grava nada (422); o lixo nunca dá 500; a congregação que não existe (ou já fechada), 404;
//  - mudar de área na data (marcada; marcar de novo vale por cima; desmarcar; a área que recebe vê a que está chegando) e na hora (a área muda, o passado
//    fica com a área antiga no vínculo, as sessões caem menos a de quem fez); a rotina das 7h aplica a marcada no dia;
//  - fechar e juntar na hora: todos os do rol passam, com o dízimo e o ponto de culto (quem saiu do rol fica); os cargos acabam (FECHAMENTO; o marcado
//    para depois, no dia em que começaria), o acesso pelo cargo acaba e a sessão de quem tinha cargo CAI (a de quem fez fica); o que estava pendente é
//    desfeito (a transferência, o pedido da agenda, o culto acrescentado) e o pedido de bairro passa para a que recebe; o nome do passado na trilha;
//  - fechar NÃO MEXE na numeração (decisão de 30/12/2026): a fechada guarda o número dela e nenhuma outra desce;
//  - as travas: a que recebe também marcada para fechar e a que fecha marcada para receber, 409; "os que chegaram" para quem alcança a que recebeu (a de
//    fora e a que não existe, o MESMO 404);
//  - a rotina das 7h fecha a marcada (a sessão de quem tinha cargo cai também);
//  - dois fechamentos cruzados ao mesmo tempo (A junta em B e B junta em A): um só passa;
//  - (a issue #197) depois de cada ato que vale (mudar e fechar hoje, a rotina, a rota da rotina) nenhuma transação fica aberta: o shim recusa, como o
//    driver, o 2º pedido em paralelo na mesma transação.
// `BASE=cenario-414 bash rodar.sh roteiro e2e-412-estrutura-mudancas.js` (desde a 414, a rotina também estende as ceias gerais).
process.env.AUTH_SECRET = "segredo-das-mudancas-da-estrutura-" + "x".repeat(24);
process.env.CRON_SECRET = "segredo-da-rotina-do-e2e-412m";
const crypto = require("crypto");
const L = require("./lib");
const { path } = L;

const FH = "Fecha Hoje E2E412M", RC = "Recebe E2E412M", FA = "Fecha Amanhã E2E412M", MU = "Muda Hoje E2E412M", MD = "Muda Depois E2E412M",
  DP = "Depois E2E412M", C1 = "Corrida Um E2E412M", C2 = "Corrida Dois E2E412M", FO = "Fora E2E412M";
const M = { joao: 997421, dario: 997422, fabio: 997423, carla: 997424, saiu: 997425, rita: 997426, natan: 997427, sueli: 997428, vera: 997429,
  paulo: 997430, pedro: 997431 };
const SENHA = "Joao-Senha-412M";
// a sessão de cada um (uma linha em SessoesAtivas); o processo da corrida recebe a da Geral pelo ambiente
const S = {};
const TOKENS = {
  geral: () => L.sessao(M.joao, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"],
    sid: S.joao || process.env.SID_GERAL_E2E412M }),
  dario: () => L.sessao(M.dario, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "CONGREGACAO", escopoCongregacoes: [FH], permissoes: ["estrutura"], sid: S.dario }),
  local: () => L.LIDER(M.rita, ["estrutura"], [RC]),
  area: () => L.LIDER(M.natan, ["estrutura"], [FH, RC, MU, MD, DP], "AREA"),
  fora: () => L.LIDER(M.vera, ["estrutura"], [FO]),
  semEstrutura: () => L.GERAL(M.paulo, ["pessoas"])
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
    const res = await chamarRota("EstruturaIgrejas/index.js", { metodo: "POST", binding: { acao: spec.acao, id: spec.id }, token: TOKENS[spec.quem](), corpo: spec.corpo });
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
  // a issue #197: o "Mudar de área" de hoje deixou a transação aberta na produção (dois pedidos em paralelo na mesma transação; o rollback recusado e
  // engolido). O shim recusa o pedido em paralelo como o driver; aqui, depois de cada ato que vale, nenhuma transação pode ter ficado aberta
  const semTransacaoAberta = async (rotulo) => ok(await escalar("SELECT @@TRANCOUNT") === 0, `${rotulo}: nenhuma transação ficou aberta`);
  const pool = await L.obterPool();
  if (process.env.E2E_RCSI !== "0") await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  const I = (quem, metodo, acao, id, corpo) => chamarRota("EstruturaIgrejas/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: quem ? TOKENS[quem]() : undefined, corpo });
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4));
  const dia = (n) => new Date(Date.parse(hoje + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const amanha = dia(1), ontem = dia(-1);
  const br = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const senhaDePe = () => require(path.join(L.API, "shared/senhaPessoa")).gravarSenha(pool, M.joao, SENHA);   // a senha errada conta tentativa
  const novaSessao = async (...quem) => {
    for (const k of quem) {
      S[k] = crypto.randomUUID();
      await q("INSERT INTO SessoesAtivas (SessaoId, MembroId) VALUES (@s, @m)", { s: S[k], m: M[k] });
    }
  };
  const caiu = async (k) => escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: S[k] });
  const rotuloLixo = (v) => JSON.stringify(v === undefined ? "undefined" : v).slice(0, 30);

  // ---------- o cenário: a Área M1 (cinco congregações), a M2 (quatro) e uma área desativada ----------
  await q(`INSERT INTO Areas (Nome, Ativa, Numero) VALUES (N'Área M1 E2E412M', 1, 931), (N'Área M2 E2E412M', 1, 932), (N'Área Fechada E2E412M', 0, 933)`);
  const area = {};
  for (const r of await q("SELECT AreaId, Nome FROM Areas WHERE Nome LIKE N'%E2E412M'")) area[r.Nome.replace(" E2E412M", "")] = r.AreaId;
  const M1 = area["Área M1"], M2 = area["Área M2"], M3 = area["Área Fechada"];
  const maior = Number(await escalar("SELECT ISNULL(MAX(Numero), 0) FROM Congregacoes WHERE Ativa = 1")) || 0;
  const LISTA = [[FH, M1], [RC, M1], [FA, M2], [MU, M1], [MD, M1], [DP, M1], [C1, M2], [C2, M2], [FO, M2]];
  const c = {}, n = {};
  for (const [i, [nome, a]] of LISTA.entries()) {
    n[nome] = maior + i + 1;
    await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug, Cidade, Estado) VALUES (@nome, 1, @a, @n, @slug, N'Parauapebas', N'PA')`,
      { nome, a, n: n[nome], slug: `e2e412m-${i + 1}` });
    c[nome] = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @nome", { nome });
    await q("INSERT INTO VinculoCongregacaoArea (CongregacaoId, AreaId, DataInicio) VALUES (@c, @a, @d)", { c: c[nome], a, d: `${ano - 1}-01-01` });
    await q("INSERT INTO EstruturaNumeroPeriodos (CongregacaoId, Numero, Desde) VALUES (@c, @n, '2020-01-01')", { c: c[nome], n: n[nome] });
  }
  const pessoa = (id, nome, cong, extra = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, ExtensaoId,
       CargoMinisterial, Sexo, DataNascimento, DataAdmissao) VALUES (@id, @n, @st, @sit, @c, @ext, @cm, N'M', '1980-01-01', '2010-01-01')`,
  { id, n: nome, c: cong, st: extra.status || "ATIVO", sit: extra.situacao || "EM_COMUNHAO", ext: extra.ext || null, cm: extra.cargo || null });
  await q(`INSERT INTO ExtensoesTenda (Nome, CongregacaoMaeId, Ativa, Bairro, Cidade, UF, DiaSemana, Hora) VALUES
           (N'Ponto do Fecha Hoje E2E412M', @fh, 1, N'Altamira E2E412M', N'Parauapebas', N'PA', 4, '19:30')`, { fh: c[FH] });
  const ponto = await escalar("SELECT ExtensaoId FROM ExtensoesTenda WHERE Nome = N'Ponto do Fecha Hoje E2E412M'");
  await pessoa(M.joao, "João Silva E2E412M", c[FO]);
  await pessoa(M.dario, "Dario Dirigente E2E412M", c[FH], { cargo: "PRESBITERO" });
  await pessoa(M.fabio, "Fábio do Ponto E2E412M", c[FH], { ext: ponto });
  await pessoa(M.carla, "Carla Congregada E2E412M", c[FH], { situacao: "CONGREGADO" });
  await pessoa(M.saiu, "Saulo Desligado E2E412M", c[FH], { status: "DESLIGADO" });
  await pessoa(M.sueli, "Sueli Secretária E2E412M", c[FH]);
  await pessoa(M.rita, "Rita do Recebe E2E412M", c[RC]);
  await pessoa(M.natan, "Natan da Área E2E412M", c[RC], { cargo: "PASTOR" });
  await pessoa(M.vera, "Vera de Fora E2E412M", c[FO]);
  await pessoa(M.paulo, "Paulo Sem Estrutura E2E412M", c[FO]);
  await pessoa(M.pedro, "Pedro Dirigente E2E412M", c[FA]);
  // os cargos: o dirigente de hoje (com o termo aceito, então o cargo dá acesso) e, se couber no ano, a secretária que começa daqui a 3 dias
  const cargo = (nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = @n", { n: nome });
  const DIR = await cargo("Dirigente"), SEC = await cargo("Secretário");
  const mand = (cargoId, cong, membro, ini) => q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim)
    VALUES (@c, 1, N'CONGREGACAO', @e, @m, @ini, @fim)`, { c: cargoId, e: cong, m: membro, ini, fim: `${ano}-12-31` });
  await mand(DIR, c[FH], M.dario, `${ano}-01-01`);
  await mand(DIR, c[FA], M.pedro, `${ano}-01-01`);
  const futuro = dia(3).slice(0, 4) === hoje.slice(0, 4) ? dia(3) : null;
  if (futuro) await mand(SEC, c[FH], M.sueli, futuro);
  const mandatoDe = (m) => escalar("SELECT TOP 1 MandatoId FROM EstruturaMandatos WHERE MembroId = @m ORDER BY MandatoId", { m });
  for (const [m, cod] of [[M.dario, "E2E412M0001"], [M.pedro, "E2E412M0002"]]) {
    await q(`INSERT INTO EstruturaTermos (MandatoId, Ano, Codigo, AceitoEm, AceitoComo, Texto, Resumo)
      VALUES (@m, @ano, @cod, SYSUTCDATETIME(), N'PESSOA', N'Termo de posse de mentira E2E412M', REPLICATE('a', 64))`, { m: await mandatoDe(m), ano, cod });
  }
  const papel = await escalar("SELECT TOP 1 PapelId FROM Papeis ORDER BY PapelId");
  await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, N'CONGREGACAO', @e)", { m: M.dario, p: papel, e: c[FH] });
  // o dízimo e o que estava pendente da que fecha
  await q("INSERT INTO Dizimistas (CongregacaoId, Nome, MembroId, Ativo) VALUES (@c, N'Fábio do Ponto E2E412M', @m, 1)", { c: c[FH], m: M.fabio });
  await q(`INSERT INTO TransferenciasCongregacao (MembroId, CongregacaoOrigemId, CongregacaoDestinoId, Regra, PedidoComo, PedidoPor)
    VALUES (@m, @fh, @fo, N'ENTRE_AREAS', N'GERAL', @por)`, { m: M.sueli, fh: c[FH], fo: c[FO], por: M.joao });
  await L.aplicarMigracao(228);   // os avisos dos pedidos (#235)
  await q(`INSERT INTO EstruturaAgendaPedidos (CongregacaoId, CultoChave, CultoTexto, OQue, Motivo, PedidoPor)
    VALUES (@fh, NEWID(), N'Culto de quinta E2E412M', N'NAO_FAZER', N'Reforma do templo E2E412M', @m)`, { fh: c[FH], m: M.dario });
  await q(`INSERT INTO Bairros (Nome, Cidade, UF) VALUES (N'Bairro do Pedido E2E412M', N'Parauapebas', N'PA');
    INSERT INTO EstruturaEnderecoPedidos (CongregacaoId, Endereco, BairroId, Bairro, Motivo, PedidoPor)
    SELECT @fh, N'Rua Nova, 1 E2E412M', BairroId, Nome, N'Mudamos E2E412M', @m FROM Bairros WHERE Nome = N'Bairro do Pedido E2E412M'`, { fh: c[FH], m: M.dario });
  // o aviso dos dois pedidos no sino de alguém da Geral (#235): some quando a congregação fecha
  await q(`INSERT INTO Notificacoes (RegraChave, DestinatarioMembroId, Titulo, Mensagem, Categoria, ReferenciaTabela, ReferenciaId)
    SELECT N'ESTRUTURA_PEDIDO_NOVO', @m, N'Pedido E2E412M', N'x', N'ESTRUTURA', t.Tabela, t.PedidoId FROM (SELECT N'EstruturaAgendaPedidos' AS Tabela, PedidoId, CongregacaoId FROM EstruturaAgendaPedidos
      UNION ALL SELECT N'EstruturaEnderecoPedidos', PedidoId, CongregacaoId FROM EstruturaEnderecoPedidos) t WHERE t.CongregacaoId = @fh`, { fh: c[FH], m: M.joao });
  await q(`INSERT INTO EstruturaCultosAcrescentados (CongregacaoId, DiaSemana, Hora, Nome, Repete, CriadoPor) VALUES (@fh, 3, '19:30', N'Oração E2E412M', N'SEMANA', @m)`,
    { fh: c[FH], m: M.dario });
  await q("INSERT INTO EstruturaBairroPedidos (Nome, CongregacaoId, PedidoPor) VALUES (N'Bairro Novo E2E412M', @fh, @m)", { fh: c[FH], m: M.dario });
  await senhaDePe();
  await novaSessao("joao", "dario", "rita", "natan", "pedro");
  const tabelas = ["EstruturaMudancas", "Congregacoes", "VinculoCongregacaoArea", "MembroReferencia", "EstruturaMandatos", "Dizimistas", "SessoesAtivas"];
  const retrato = async () => (await Promise.all(tabelas.map((t) => um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)))).map((x) => JSON.stringify(x)).join("|");

  // ---------- a migração ----------
  console.log("== a migração 412 (a F10b) ==");
  ok(await escalar(`SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaMudancas') AND name = N'RenumeradaEm'`) === 1,
    "EstruturaMudancas.RenumeradaEm (a numeração desce uma vez só)");
  ok(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name IN (N'IX_EstruturaMudancas_Recebe', N'IX_EstruturaMudancas_Area', N'IX_EstruturaMudancas_AreaDe',
      N'IX_EstruturaNumeroPeriodos_Cong', N'IX_Congregacoes_JuntadaA', N'IX_EstruturaMembrosJuntados_Membro')`) === 6,
  "os índices (quem recebe, a área que chega e a que sai, o número de cada época, a fechada que se juntou, os membros que chegaram)");

  // ---------- quem pode ----------
  console.log("== quem pode (só a Geral) ==");
  let antes = await retrato();
  for (const quem of ["local", "area", "fora", "semEstrutura"]) {
    for (const [metodo, acao, corpo] of [["GET", "mudar"], ["GET", "juntar"], ["POST", "mudar", { areaId: M2, desde: hoje, senha: SENHA }],
      ["POST", "juntar", { recebeId: c[RC], em: hoje, senha: SENHA }], ["POST", "desmarcar", {}]]) {
      const existe = await I(quem, metodo, acao, c[FH], corpo), naoExiste = await I(quem, metodo, acao, 99999999, corpo);
      ok(existe.status === 403 && JSON.stringify(existe.body) === JSON.stringify(naoExiste.body), `${quem}: ${metodo} ${acao}, 403 (o MESMO para a que não existe)`,
        JSON.stringify([existe.status, naoExiste.status]));
    }
  }
  ok((await I(null, "GET", "juntar", c[FH])).status === 401 && (await I(null, "POST", "mudar", c[FH], {})).status === 401, "sem sessão: 401");
  ok((await I("geral", "GET", "juntar", "abc")).status === 400, "o id malformado: 400");
  ok(await retrato() === antes, "nada disso mexeu em nada");

  // ---------- o formulário de fechar ----------
  console.log("== o formulário de fechar ou juntar ==");
  let r = await I("geral", "GET", "juntar", c[FH]);
  const f = r.body;
  ok(r.status === 200 && f.fatos && f.fatos.membros === 3 && f.fatos.congregados === 1 && f.fatos.pessoas === 4 && f.fatos.cargos === 1 && f.fatos.semDirigente === false,
    "os fatos: 3 membros, 1 congregado (quem saiu do rol não conta), 1 cargo de hoje, com dirigente", JSON.stringify(f.fatos));
  ok(f.fatos.pontos.length === 1 && f.fatos.pontos[0].id === ponto, "o ponto de culto que passa junto");
  ok(!f.recebem.some((x) => x.id === c[FH]) && f.recebem.some((x) => x.id === c[RC]), "as que podem receber: todas as abertas, menos ela");
  ok(f.numero === n[FH] && f.numeracao === undefined, "o número, que continua dela; ninguém desce", JSON.stringify([f.numero, f.numeracao]));
  ok(f.marcada === null && f.vaiReceber === null, "nada marcado");
  const foraJ = await I("geral", "GET", "juntar", 99999999);
  ok(foraJ.status === 404, "a que não existe: 404");

  // ---------- mudar de área: as validações ----------
  console.log("== mudar de área: o que não passa ==");
  const mudar = { areaId: M2, desde: amanha, motivo: "Mais perto da sede da M2", senha: SENHA };
  antes = await retrato();
  for (const [nome, corpo, st, msg] of [["sem a área", { ...mudar, areaId: null }, 400, /Escolha a área/], ["a mesma área", { ...mudar, areaId: M1 }, 400, /já está na/],
    ["a área desativada", { ...mudar, areaId: M3 }, 400, /área da lista/], ["a área que não existe", { ...mudar, areaId: 99999999 }, 400, /área da lista/],
    ["a data de ontem", { ...mudar, desde: ontem }, 400, /passado/], ["mais de um ano", { ...mudar, desde: dia(400) }, 400, /um ano/],
    ["o motivo comprido", { ...mudar, motivo: "x".repeat(501) }, 400, /500 letras/], ["a senha errada", { ...mudar, senha: "outra-senha" }, 422, /./]]) {
    r = await I("geral", "POST", "mudar", c[MU], corpo);
    ok(r.status === st && msg.test(r.body.mensagem || ""), `${nome}: ${st}`, JSON.stringify(r.body));
  }
  await senhaDePe();
  ok((await I("geral", "POST", "mudar", 99999999, mudar)).status === 404, "a congregação que não existe: 404");
  ok(await retrato() === antes, "nada gravado");
  for (const campo of ["areaId", "desde", "motivo", "senha"]) {
    for (const lixo of L.LIXO) {
      r = await I("geral", "POST", "mudar", c[MU], { ...mudar, [campo]: lixo });
      const vale = campo === "motivo" ? [201, 400] : campo === "senha" ? [422, 429] : [400];
      ok(vale.includes(r.status), `lixo em ${campo}: ${vale.join(" ou ")}, nunca 500 (${rotuloLixo(lixo)})`, r.status);
    }
    if (campo === "senha") await senhaDePe();
  }
  await I("geral", "POST", "desmarcar", c[MU], {});
  ok(await escalar("SELECT COUNT(*) FROM EstruturaMudancas WHERE CongregacaoId = @c AND AplicadaEm IS NULL", { c: c[MU] }) === 0, "o motivo de lixo que era texto marcou; desmarcado");
  ok(await escalar("SELECT COUNT(*) FROM SessoesAtivas WHERE SessaoId IN (@a, @b) AND Encerrada = 1", { a: S.dario, b: S.rita }) === 0, "marcar não derruba sessão");

  // ---------- mudar de área na data ----------
  console.log("== mudar de área na data (marcar, marcar de novo, desmarcar) ==");
  r = await I("geral", "POST", "mudar", c[MD], mudar);
  ok(r.status === 201 && r.body.aplicada === false && r.body.desde === amanha, "marcada para amanhã", JSON.stringify(r.body));
  let mu = await um("SELECT Tipo, AreaDeId, AreaId, CONVERT(char(10), Em, 23) AS Em, Motivo, PorMembroId FROM EstruturaMudancas WHERE CongregacaoId = @c AND AplicadaEm IS NULL", { c: c[MD] });
  ok(mu.Tipo === "AREA" && mu.AreaDeId === M1 && mu.AreaId === M2 && mu.Em === amanha && mu.Motivo === mudar.motivo && mu.PorMembroId === M.joao, "a mudança marcada, com o motivo e quem marcou", JSON.stringify(mu));
  ok(await escalar("SELECT AreaId FROM Congregacoes WHERE CongregacaoId = @c", { c: c[MD] }) === M1, "até lá, continua na M1");
  r = await I("geral", "GET", "mudar", c[MD]);
  ok(r.status === 200 && r.body.marcada && r.body.marcada.tipo === "AREA" && r.body.marcada.em === amanha && r.body.marcada.area.id === M2 && !r.body.areas.some((a) => a.id === M1),
    "o formulário mostra a marcada; a lista não tem a área de hoje", JSON.stringify(r.body.marcada));
  r = await I("geral", "GET", "area", M2);
  const chegando = (r.body.chegando || []).find((x) => x.id === c[MD]);
  ok(r.status === 200 && chegando && chegando.em === amanha && chegando.de === "Área M1 E2E412M", "a área que recebe vê a que está chegando", JSON.stringify(r.body.chegando));
  r = await I("geral", "POST", "mudar", c[MD], { ...mudar, desde: dia(2) });
  ok(r.status === 201 && await escalar("SELECT COUNT(*) FROM EstruturaMudancas WHERE CongregacaoId = @c AND AplicadaEm IS NULL", { c: c[MD] }) === 1
    && await escalar("SELECT CONVERT(char(10), Em, 23) FROM EstruturaMudancas WHERE CongregacaoId = @c AND AplicadaEm IS NULL", { c: c[MD] }) === dia(2),
  "marcar de novo vale por cima (uma só marcada)");
  ok(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'Congregacoes' AND RegistroId = @c AND Acao = N'MUDANCA_DE_AREA_MARCADA'
    AND JSON_VALUE(DadosDepois, '$.substituiu.em') = @em`, { c: c[MD], em: amanha }) === 1, "a de antes fica na trilha");
  r = await I("geral", "POST", "desmarcar", c[MD], {});
  ok(r.status === 200 && r.body.tipo === "AREA" && r.body.em === dia(2), "desmarcada", JSON.stringify(r.body));
  r = await I("geral", "POST", "desmarcar", c[MD], {});
  ok(r.status === 409 && /Não há mudança marcada/.test(r.body.mensagem), "desmarcar de novo: 409");
  ok((await I("geral", "POST", "mudar", c[MD], { ...mudar, desde: dia(2) })).status === 201, "marcada de novo, para depois de amanhã (a rotina vai aplicar)");

  // ---------- mudar de área na hora ----------
  console.log("== mudar de área na hora ==");
  r = await I("geral", "POST", "mudar", c[MU], { ...mudar, desde: hoje });
  ok(r.status === 201 && r.body.aplicada === true, "a mudança de hoje vale na hora", JSON.stringify(r.body));
  await semTransacaoAberta("mudar de área hoje");
  ok(await escalar("SELECT AreaId FROM Congregacoes WHERE CongregacaoId = @c", { c: c[MU] }) === M2, "a congregação está na M2");
  const vinc = await q("SELECT AreaId, CONVERT(char(10), DataInicio, 23) AS Ini, CONVERT(char(10), DataFim, 23) AS Fim FROM VinculoCongregacaoArea WHERE CongregacaoId = @c ORDER BY DataInicio", { c: c[MU] });
  ok(vinc.length === 2 && vinc[0].AreaId === M1 && vinc[0].Fim === ontem && vinc[1].AreaId === M2 && vinc[1].Ini === hoje && vinc[1].Fim === null,
    "o passado fica com a M1 (até ontem); a M2 desde hoje", JSON.stringify(vinc));
  ok(await escalar("SELECT COUNT(*) FROM EstruturaMudancas WHERE CongregacaoId = @c AND AplicadaEm IS NOT NULL AND JSON_VALUE(Resultado, '$.aplicada') = 'true'", { c: c[MU] }) === 1,
    "a mudança fica como aplicada");
  ok(await caiu("natan") === 1 && await caiu("rita") === 1 && await caiu("joao") === 0, "as sessões caem (o escopo vai pelo nome), menos a de quem fez");
  await novaSessao("dario", "rita", "natan", "vera", "pedro");
  // #336: o alcance de cada um no banco (o pastor da área da que fecha, a secretária da que recebe, a de outra congregação e, por um tempo, o acesso do dirigente)
  for (const [m, tipo, lugar] of [[M.natan, "AREA", M1], [M.rita, "CONGREGACAO", c[RC]], [M.vera, "CONGREGACAO", c[FO]]])
    await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, @t, @e)", { m, p: papel, t: tipo, e: lugar });

  // ---------- fechar: as validações ----------
  console.log("== fechar ou juntar: o que não passa ==");
  const juntar = { recebeId: c[RC], em: amanha, senha: SENHA };
  antes = await retrato();
  for (const [nome, corpo, st, msg] of [["sem quem recebe", { ...juntar, recebeId: null }, 400, /Escolha a congregação que recebe/],
    ["ela mesma", { ...juntar, recebeId: c[FH] }, 400, /si mesma/], ["a que não existe", { ...juntar, recebeId: 99999999 }, 400, /da lista/],
    ["a data de ontem", { ...juntar, em: ontem }, 400, /passado/], ["mais de um ano", { ...juntar, em: dia(400) }, 400, /um ano/],
    ["a senha errada", { ...juntar, senha: "outra-senha" }, 422, /./]]) {
    r = await I("geral", "POST", "juntar", c[FH], corpo);
    ok(r.status === st && msg.test(r.body.mensagem || ""), `${nome}: ${st}`, JSON.stringify(r.body));
  }
  await senhaDePe();
  ok((await I("geral", "POST", "juntar", 99999999, juntar)).status === 404, "a congregação que não existe: 404");
  for (const campo of ["recebeId", "em", "senha"]) {
    for (const lixo of L.LIXO) {
      r = await I("geral", "POST", "juntar", c[FH], { ...juntar, [campo]: lixo });
      const vale = campo === "senha" ? [422, 429] : [400];
      ok(vale.includes(r.status), `lixo em ${campo}: ${vale.join(" ou ")}, nunca 500 (${rotuloLixo(lixo)})`, r.status);
    }
    if (campo === "senha") await senhaDePe();
  }
  ok(await retrato() === antes, "nada gravado");

  // ---------- fechar na data, e as travas ----------
  console.log("== fechar na data; as travas ==");
  r = await I("geral", "POST", "juntar", c[FA], juntar);
  ok(r.status === 201 && r.body.aplicada === false && r.body.em === amanha, "Fecha Amanhã marcada para se juntar à Recebe amanhã", JSON.stringify(r.body));
  ok(await escalar("SELECT CAST(Ativa AS INT) FROM Congregacoes WHERE CongregacaoId = @c", { c: c[FA] }) === 1, "até lá, continua aberta");
  r = await I("geral", "POST", "juntar", c[RC], { ...juntar, recebeId: c[FA] });
  ok(r.status === 409 && /também está marcada para fechar em/.test(r.body.mensagem), "juntar a uma que também vai fechar: 409", JSON.stringify(r.body));
  r = await I("geral", "POST", "juntar", c[RC], { ...juntar, recebeId: c[DP] });
  ok(r.status === 409 && new RegExp(`vai receber ${FA} em ${br(amanha)}`).test(r.body.mensagem), "fechar a que vai receber outra: 409", JSON.stringify(r.body));
  r = await I("geral", "GET", "juntar", c[RC]);
  ok(r.body.vaiReceber && r.body.vaiReceber.nome === FA && r.body.vaiReceber.em === amanha && r.body.recebem.find((x) => x.id === c[FA]).fecha === amanha,
    "o formulário avisa o que já está marcado", JSON.stringify(r.body.vaiReceber));
  r = await I("geral", "GET", "juntar", c[FA]);
  ok(r.body.marcada && r.body.marcada.tipo === "FECHAR" && r.body.marcada.recebe.id === c[RC], "e mostra a marcada de quem fecha");

  // ---------- fechar na hora ----------
  console.log("== fechar e juntar na hora ==");
  ok((await I("dario", "GET", "ponto", c[FH])).status === 200, "antes: o dirigente entra com a sessão dele");
  const acesso = require(path.join(L.API, "shared/acessoPeloCargo"));
  ok((await acesso.lerAcessoDoCargo(pool, M.dario, hoje)).concessoes.length === 1, "antes: o cargo dá acesso a ele");
  // #336: com a importação da planilha em andamento, fechar hoje espera; marcar para outro dia continua
  await q("INSERT INTO ImportacoesMembros (Situacao, HashArquivo, CriadaPor, ConfirmadaEm, ConfirmadaPor) VALUES (N'IMPORTANDO', REPLICATE('e', 64), @m, SYSUTCDATETIME(), @m)", { m: M.joao });
  const antesDaImportacao = await retrato();
  r = await I("geral", "POST", "juntar", c[FH], { ...juntar, em: hoje });
  ok(r.status === 409 && /importação da planilha está em andamento/.test(r.body.mensagem) && await retrato() === antesDaImportacao, "com a importação em andamento: 409, e nada muda", JSON.stringify(r.body));
  const rotina = require(path.join(L.API, "shared/estruturaMudancasDb")).aplicarMudancas;
  const parada = await rotina(pool, amanha);
  ok(parada.esperam === 1 && parada.fechadas === 0 && parada.falhas === 0 && await retrato() === antesDaImportacao, "a rotina também espera: a marcada continua marcada, sem falha", JSON.stringify(parada));
  await q("DELETE FROM ImportacoesMembros WHERE HashArquivo = REPLICATE('e', 64)");
  r = await I("geral", "POST", "juntar", c[FH], { ...juntar, em: hoje });
  const cargosEsperados = futuro ? 2 : 1;
  ok(r.status === 201 && r.body.aplicada === true && r.body.pessoas === 4 && r.body.membros === 3 && r.body.pontos === 1 && r.body.cargos === cargosEsperados,
    "fechada na hora: 4 pessoas (3 membros), 1 ponto, os cargos", JSON.stringify(r.body));
  await semTransacaoAberta("fechar e juntar hoje");
  const fh = await um("SELECT CAST(Ativa AS INT) AS Ativa, CONVERT(char(10), FechadaEm, 23) AS Fechada, JuntadaAId, Numero, Nome FROM Congregacoes WHERE CongregacaoId = @c", { c: c[FH] });
  ok(fh.Ativa === 0 && fh.Fechada === hoje && fh.JuntadaAId === c[RC] && fh.Numero === n[FH] && fh.Nome === FH, "fechada hoje, juntada à Recebe; o nome e o número ficam", JSON.stringify(fh));
  const onde = async (m) => escalar("SELECT CongregacaoId FROM MembroReferencia WHERE MembroId = @m", { m });
  ok(await onde(M.dario) === c[RC] && await onde(M.fabio) === c[RC] && await onde(M.carla) === c[RC] && await onde(M.sueli) === c[RC], "todos do rol passaram");
  ok(await onde(M.saiu) === c[FH], "quem saiu do rol fica onde estava");
  ok(await escalar("SELECT ExtensaoId FROM MembroReferencia WHERE MembroId = @m", { m: M.fabio }) === ponto, "a ficha inteira (a ligação com o ponto de culto fica)");
  ok(await escalar("SELECT CongregacaoId FROM Dizimistas WHERE MembroId = @m", { m: M.fabio }) === c[RC], "o dízimo passou junto");
  ok(await escalar("SELECT CongregacaoMaeId FROM ExtensoesTenda WHERE ExtensaoId = @e", { e: ponto }) === c[RC], "o ponto de culto passou");
  ok(await escalar("SELECT COUNT(*) FROM EstruturaMembrosJuntados j JOIN EstruturaMudancas mu ON mu.MudancaId = j.MudancaId WHERE mu.CongregacaoId = @c", { c: c[FH] }) === 4,
    "os 4 que chegaram ficam guardados (para \"os que chegaram\")");
  const md = await um(`SELECT CONVERT(char(10), EncerradoEm, 23) AS Em, Motivo, EncerradoPor FROM EstruturaMandatos WHERE MembroId = @m AND EscopoId = @c`, { m: M.dario, c: c[FH] });
  ok(md.Em === hoje && md.Motivo === "FECHAMENTO" && md.EncerradoPor === M.joao, "o cargo do dirigente acabou hoje (FECHAMENTO)", JSON.stringify(md));
  if (futuro) {
    const ms = await um(`SELECT CONVERT(char(10), EncerradoEm, 23) AS Em, Motivo FROM EstruturaMandatos WHERE MembroId = @m`, { m: M.sueli });
    ok(ms.Em === futuro && ms.Motivo === "FECHAMENTO", "o cargo marcado para depois acaba no dia em que começaria", JSON.stringify(ms));
  }
  ok(await escalar("SELECT CONVERT(char(10), AtivoAte, 23) FROM Lideranca WHERE MembroId = @m AND EscopoTipo = N'CONGREGACAO'", { m: M.dario }) === ontem, "o acesso antigo pela congregação acaba");
  ok((await acesso.lerAcessoDoCargo(pool, M.dario, hoje)).concessoes.length === 0, "o cargo não dá mais acesso a ele");
  ok(await caiu("dario") === 1, "a sessão de quem tinha cargo na que fechou CAI");
  ok((await I("dario", "GET", "ponto", c[RC])).status === 401, "e a sessão dele não entra mais");
  ok(await caiu("natan") === 1, "a do pastor da área dela também cai (o escopo vai pelo nome das congregações)");
  ok(await caiu("rita") === 0 && await caiu("vera") === 0 && await caiu("pedro") === 0 && await caiu("joao") === 0,
    "quem não a alcança continua trabalhando (#336): a da que recebe, as de outras congregações e a de quem fechou");
  const tr = await um("SELECT Situacao, CanceladoPor FROM TransferenciasCongregacao WHERE MembroId = @m", { m: M.sueli });
  ok(tr.Situacao === "CANCELADA" && tr.CanceladoPor === M.joao, "a transferência pendente foi desfeita", JSON.stringify(tr));
  const ag = await um("SELECT Estado, MotivoRecusa FROM EstruturaAgendaPedidos WHERE CongregacaoId = @c", { c: c[FH] });
  ok(ag.Estado === "RECUSADO" && /fechou/.test(ag.MotivoRecusa), "o pedido da agenda foi recusado, com o porquê", JSON.stringify(ag));
  const en = await um("SELECT Estado, MotivoRecusa FROM EstruturaEnderecoPedidos WHERE CongregacaoId = @c", { c: c[FH] });
  ok(en.Estado === "RECUSADO" && /fechou/.test(en.MotivoRecusa), "o pedido do endereço também (#222)", JSON.stringify(en));
  const avisoDoFim = (m) => q("SELECT Titulo, Mensagem FROM Notificacoes WHERE RegraChave = N'ENDERECO_PEDIDO_RESPONDIDO' AND DestinatarioMembroId = @m", { m });
  let av = await avisoDoFim(M.dario);
  ok(av.length === 1 && /recusado/.test(av[0].Titulo) && /fechou/.test(av[0].Mensagem), "e quem pediu é avisado, com o porquê", JSON.stringify(av));
  av = await q("SELECT Titulo, Mensagem FROM Notificacoes WHERE RegraChave = N'CULTO_PEDIDO_RESPONDIDO' AND DestinatarioMembroId = @m", { m: M.dario });
  ok(av.length === 1 && /recusado/.test(av[0].Titulo) && /Culto de quinta E2E412M/.test(av[0].Mensagem) && /fechou/.test(av[0].Mensagem), "quem pediu a mudança do culto também (#235)", JSON.stringify(av));
  ok(await escalar("SELECT COUNT(*) FROM Notificacoes WHERE RegraChave = N'ESTRUTURA_PEDIDO_NOVO' AND DestinatarioMembroId = @m", { m: M.joao }) === 2
    && await escalar("SELECT COUNT(*) FROM Notificacoes WHERE RegraChave = N'ESTRUTURA_PEDIDO_NOVO' AND DestinatarioMembroId = @m AND Arquivada = 0", { m: M.joao }) === 0, "e os avisos dos dois pedidos saem do sino da Geral (#235)");
  ok(await escalar("SELECT CAST(Ativo AS INT) FROM EstruturaCultosAcrescentados WHERE CongregacaoId = @c", { c: c[FH] }) === 0, "o culto acrescentado saiu");
  ok(await escalar("SELECT CongregacaoId FROM EstruturaBairroPedidos WHERE Nome = N'Bairro Novo E2E412M'") === c[RC], "o pedido de bairro passou para a que recebe");
  ok(await escalar("SELECT CONVERT(char(10), DataFim, 23) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c", { c: c[FH] }) === hoje, "a área dela acaba no dia");
  ok(await escalar("SELECT CONVERT(char(10), Ate, 23) FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @c", { c: c[FH] }) === hoje, "o número dela vale até o dia");
  ok(await escalar("SELECT Numero FROM Congregacoes WHERE CongregacaoId = @c", { c: c[RC] }) === n[RC], "a numeração das outras não muda");
  ok(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'Congregacoes' AND RegistroId = @c AND Acao = N'CONGREGACAO_FECHADA'
    AND JSON_VALUE(DadosDepois, '$.nomeDoPassado') = @nome`, { c: c[FH], nome: `${FH} (nº ${n[FH]}, fechada em ${br(hoje)})` }) === 1,
  "a trilha guarda o nome do passado: \"Fecha Hoje (nº …, fechada em …)\"");
  ok((await I("geral", "GET", "juntar", c[FH])).status === 404 && (await I("geral", "POST", "mudar", c[FH], { ...mudar, desde: hoje })).status === 404,
    "a fechada não fecha nem muda de novo: 404");
  const site = (await chamarRota("CongregacoesPublico/index.js", { metodo: "GET", binding: {} })).body;
  ok(Array.isArray(site) && !site.some((x) => x.slug === "e2e412m-1") && site.some((x) => x.slug === "e2e412m-2"), "o site não mostra mais a fechada");

  // ---------- os que chegaram ----------
  console.log("== os que chegaram (a que recebeu) ==");
  r = await I("local", "GET", "chegaram", c[RC]);
  const ch = r.body.chegada;
  ok(r.status === 200 && ch && ch.de.id === c[FH] && ch.em === hoje && ch.membros === 3 && ch.pontos === 1 && ch.pessoas.length === 4,
    "a secretaria da que recebeu vê quem chegou, de onde e quantos", JSON.stringify(ch && { de: ch.de, membros: ch.membros, pessoas: ch.pessoas.length }));
  ok(ch.pessoas.find((x) => x.membroId === M.carla).congregado === true && ch.pessoas.some((x) => x.membroId === M.dario), "com quem é congregado marcado");
  ok((await I("area", "GET", "chegaram", c[RC])).status === 200, "a área dela também vê");
  const foraC = await I("fora", "GET", "chegaram", c[RC]), naoC = await I("fora", "GET", "chegaram", 99999999);
  ok(foraC.status === 404 && JSON.stringify(foraC.body) === JSON.stringify(naoC.body), "a de fora: o MESMO 404 da que não existe");
  r = await I("geral", "GET", "chegaram", c[FO]);
  ok(r.status === 200 && r.body.chegada === null, "quem não recebeu ninguém: nada");

  // ---------- a rotina: amanhã e depois ----------
  console.log("== a rotina das 7h (amanhã e depois de amanhã) ==");
  const { aplicarMudancas } = require(path.join(L.API, "shared/estruturaMudancasDb"));
  const numero = async (nome) => escalar("SELECT Numero FROM Congregacoes WHERE CongregacaoId = @c", { c: c[nome] });
  await q(`INSERT INTO EstruturaEnderecoPedidos (CongregacaoId, Endereco, BairroId, Bairro, Motivo, PedidoPor)
    SELECT @fa, N'Rua Nova, 2 E2E412M', BairroId, Nome, N'Mudamos E2E412M', @m FROM Bairros WHERE Nome = N'Bairro do Pedido E2E412M'`, { fa: c[FA], m: M.pedro });
  let resumo = await aplicarMudancas(pool, hoje);
  ok(resumo.areas === 0 && resumo.fechadas === 0 && resumo.falhas === 0, "a rotina de hoje: nada (o de amanhã espera)", JSON.stringify(resumo));
  resumo = await aplicarMudancas(pool, amanha);
  ok(resumo.areas === 0 && resumo.fechadas === 1 && resumo.naoAplicadas === 0 && resumo.falhas === 0,
    "a rotina de amanhã: o fechamento marcado (a mudança de área é depois de amanhã)", JSON.stringify(resumo));
  await semTransacaoAberta("a rotina fecha a marcada");
  ok(await numero(RC) === n[RC] && await numero(DP) === n[DP] && await numero(FO) === n[FO] && await numero(FH) === n[FH], "no dia seguinte ao fechamento, ninguém desceu, e a fechada guarda o número dela");
  const per = await q("SELECT Numero, CONVERT(char(10), Desde, 23) AS Desde, CONVERT(char(10), Ate, 23) AS Ate FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @c ORDER BY Desde", { c: c[RC] });
  ok(per.length === 1 && per[0].Numero === n[RC] && per[0].Ate === null,
    "o número de cada época: um só, sem mudança", JSON.stringify(per));
  const fa = await um("SELECT CAST(Ativa AS INT) AS Ativa, CONVERT(char(10), FechadaEm, 23) AS Fechada, Numero FROM Congregacoes WHERE CongregacaoId = @c", { c: c[FA] });
  ok(fa.Ativa === 0 && fa.Fechada === amanha && fa.Numero === n[FA], "a Fecha Amanhã (marcada antes) fechou no dia, com o número dela", JSON.stringify(fa));
  ok(await onde(M.pedro) === c[RC], "os membros dela passaram");
  av = await avisoDoFim(M.pedro);
  ok(av.length === 1 && /recusado/.test(av[0].Titulo) && /fechou/.test(av[0].Mensagem), "pela rotina também: quem pediu o endereço é avisado", JSON.stringify(av));
  // o mandato é de um ano só: rodando em 31/12, no dia seguinte o dele já acabou sozinho, sem motivo, e o fechamento não mexe nele
  const motivo = await escalar("SELECT Motivo FROM EstruturaMandatos WHERE MembroId = @m", { m: M.pedro });
  ok((motivo ?? null) === (amanha.slice(0, 4) === hoje.slice(0, 4) ? "FECHAMENTO" : null) && await caiu("pedro") === 1,
    "pela rotina também: o cargo acaba e a sessão de quem o tinha cai");
  ok(await caiu("joao") === 0 && await caiu("rita") === 0, "e a de quem não alcançava a que fechou continua (#336)");
  ok(await escalar("SELECT AreaId FROM Congregacoes WHERE CongregacaoId = @c", { c: c[MD] }) === M1, "a Muda Depois ainda está na M1");
  ok(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'Congregacoes' AND RegistroId = @c AND Acao = N'CONGREGACAO_FECHADA'
    AND JSON_VALUE(DadosDepois, '$.nomeDoPassado') = @nome`, { c: c[FA], nome: `${FA} (nº ${n[FA]}, fechada em ${br(amanha)})` }) === 1, "com o nome do passado (o número dela)");
  resumo = await aplicarMudancas(pool, dia(2));
  ok(resumo.areas === 1 && resumo.fechadas === 0 && resumo.falhas === 0, "depois de amanhã: a mudança de área",
    JSON.stringify(resumo));
  await semTransacaoAberta("a rotina muda a marcada de área");
  ok(await escalar("SELECT AreaId FROM Congregacoes WHERE CongregacaoId = @c", { c: c[MD] }) === M2, "a Muda Depois está na M2");
  ok(await numero(MU) === n[MU] && await numero(FO) === n[FO] && await numero(RC) === n[RC] && await numero(FA) === n[FA], "depois dos dois fechamentos, os números continuam os mesmos");
  resumo = await aplicarMudancas(pool, dia(2));
  ok(resumo.areas === 0 && resumo.fechadas === 0, "de novo: nada", JSON.stringify(resumo));
  ok(await escalar("SELECT COUNT(*) FROM (SELECT Numero FROM Congregacoes WHERE Ativa = 1 AND Numero IS NOT NULL GROUP BY Numero HAVING COUNT(*) > 1) x") === 0,
    "nenhum número repetido entre as abertas");
  r = await chamarRota("EstruturaRotina/index.js", { metodo: "POST", headers: { "x-cron-secret": process.env.CRON_SECRET } });
  ok(r.status === 200 && r.body.mudancas && r.body.mudancas.falhas === 0, "a rota da rotina com o segredo também aplica as mudanças (aqui, nada mais)", JSON.stringify(r.body));
  await semTransacaoAberta("a rota da rotina");

  // ---------- a corrida ----------
  console.log("== dois fechamentos cruzados ao mesmo tempo ==");
  await novaSessao("joao");
  process.env.SID_GERAL_E2E412M = S.joao;
  const res = await disparar([{ quem: "geral", acao: "juntar", id: String(c[C1]), corpo: { recebeId: c[C2], em: amanha, senha: SENHA } },
    { quem: "geral", acao: "juntar", id: String(c[C2]), corpo: { recebeId: c[C1], em: amanha, senha: SENHA } }]);
  const st = res.map((x) => x.status).sort();
  ok(st.join(",") === "201,409", "um marca; o outro recebe 409 (a que recebe também vai fechar)", JSON.stringify(res));
  ok(await escalar("SELECT COUNT(*) FROM EstruturaMudancas WHERE CongregacaoId IN (@a, @b) AND AplicadaEm IS NULL", { a: c[C1], b: c[C2] }) === 1, "uma só marcada");

  L.fim("e2e-412-estrutura-mudancas (mudar de área, fechar e juntar)");
}

if (process.argv[2] === "filho") filho(); else principal().catch((e) => { console.error(e); process.exit(1); });
