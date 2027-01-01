// e2e-277-reabrir-congregacao.js — REABRIR uma congregação fechada (#277, decisões dele de 30/12/2026), contra o SQL Server de verdade. Só dados de mentira.
// Prova: só a Geral, com a senha (a área, a secretaria e a Geral sem a permissão, 403, o MESMO para a que existe e a que não existe); a aberta, a excluída e a
// que não existe, o MESMO 404; o lixo nunca dá 500 nem mexe no banco. A fechada pela tela volta com o MESMO nome e número, em outra área e outro endereço, SEM
// ninguém de antes (os membros, o dízimo e os cargos ficam onde estavam); o CEP, o telefone e o mapa antigos saem; o passado continua (a área e o número de
// cada época, os que chegaram na que recebeu); as sessões caem, menos a de quem reabriu. Com o ponto de culto, os membros dele passam. No mesmo endereço, nada
// do lugar sai. O acesso aberto que a inativa de antes guardou não volta. O número que outra usa: 409. Duas vezes ao mesmo tempo: uma só. Fecha e reabre de novo.
// `BASE=<cenario> bash rodar.sh roteiro e2e-277-reabrir-congregacao.js`.
process.env.AUTH_SECRET = "segredo-do-reabrir-da-estrutura-" + "x".repeat(24);
const crypto = require("crypto");
const { spawn } = require("child_process");
const L = require("./lib");
const { path } = L;

const AC = "Águas de Teste E2E277", RC = "Recebe E2E277", VE = "19 - Velha Inativa E2E277", EX = "Excluída E2E277", NU = "Número Tomado E2E277", CO = "Corrida E2E277", OU = "Outra E2E277";
const M = { joao: 997701, dario: 997702, bia: 997703, saiu: 997704, rita: 997705, natan: 997706, ponto: 997707, paulo: 997708, velho: 997709 };
const SENHA = "Joao-Senha-277";
const S = {};
const TOKENS = {
  geral: () => L.sessao(M.joao, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"],
    sid: S.joao || process.env.SID_GERAL_E2E277 }),
  local: () => L.LIDER(M.rita, ["estrutura"], [RC]),
  area: () => L.LIDER(M.natan, ["estrutura"], [AC, RC], "AREA"),
  semEstrutura: () => L.GERAL(M.paulo, ["pessoas"])
};

async function filho() {
  const spec = JSON.parse(process.argv[3]);
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  let res;
  try { res = await chamarRota("EstruturaIgrejas/index.js", { metodo: "POST", binding: { acao: spec.acao, id: spec.id }, token: TOKENS.geral(), corpo: spec.corpo }); }
  catch (e) { res = { status: 0, body: String(e && e.message) }; }
  process.stdout.write("@@RESULTADO@@" + JSON.stringify({ status: res.status, body: res.body }) + "\n");
  L.shimEncerrar();
}
async function disparar(specs) {
  const t0 = Date.now() + 7000 + specs.length * 800;
  return Promise.all(specs.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: 0, body: "sem resultado" }); });
  })));
}

async function principal() {
  const { ok, q, escalar, um } = L;
  const { chamarRota } = require("./lib-afm");
  const pool = await L.obterPool();
  if (process.env.E2E_RCSI !== "0") await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  const I = (quem, metodo, acao, id, corpo) => chamarRota("EstruturaIgrejas/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: quem ? TOKENS[quem]() : undefined, corpo });
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4));
  const dia = (n) => new Date(Date.parse(hoje + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const ontem = dia(-1);
  const senhaDePe = () => require(path.join(L.API, "shared/senhaPessoa")).gravarSenha(pool, M.joao, SENHA);
  const novaSessao = async (...quem) => { for (const k of quem) { S[k] = crypto.randomUUID(); await q("INSERT INTO SessoesAtivas (SessaoId, MembroId) VALUES (@s, @m)", { s: S[k], m: M[k] }); } };
  const caiu = (k) => escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: S[k] });
  const semTransacaoAberta = async (rotulo) => ok(await escalar("SELECT @@TRANCOUNT") === 0, `${rotulo}: nenhuma transação ficou aberta`);

  // ---------- o cenário ----------
  await q(`INSERT INTO Areas (Nome, Ativa, Numero) VALUES (N'Área R1 E2E277', 1, 971), (N'Área R2 E2E277', 1, 972), (N'Área Fechada E2E277', 0, 973)`);
  const area = async (n) => escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: `${n} E2E277` });
  const R1 = await area("Área R1"), R2 = await area("Área R2"), R3 = await area("Área Fechada");
  await q(`INSERT INTO Bairros (Nome, Cidade, UF, Lat, Lng) VALUES (N'Bairro Velho E2E277', N'Parauapebas', N'PA', -6.1, -49.9), (N'Bairro Novo E2E277', N'Parauapebas', N'PA', -6.2, -49.8)`);
  const bairro = async (n) => escalar("SELECT BairroId FROM Bairros WHERE Nome = @n", { n: `${n} E2E277` });
  const BV = await bairro("Bairro Velho"), BN = await bairro("Bairro Novo");
  const maior = Number(await escalar("SELECT ISNULL(MAX(Numero), 0) FROM Congregacoes")) || 0;
  const c = {}, n = {};
  for (const [i, nome] of [AC, RC, CO, OU].entries()) {
    n[nome] = maior + i + 1;
    await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug, Endereco, Bairro, BairroId, Cidade, Estado, Cep, Telefone, MapsUrl, NotaEndereco, Lat, Lng, AbertaEm, DadosConferidosEm)
      VALUES (@nome, 1, @a, @n, @slug, N'Rua Antiga, 10', N'Bairro Velho E2E277', @b, N'Parauapebas', N'PA', N'68515-000', N'(94) 99999-0000', N'https://maps.example/x', N'Ao lado da praça',
      -6.11, -49.91, '2015-05-05', SYSUTCDATETIME())`, { nome, a: R1, n: n[nome], slug: `e2e277-${i + 1}`, b: BV });
    c[nome] = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @nome", { nome });
    await q("INSERT INTO VinculoCongregacaoArea (CongregacaoId, AreaId, DataInicio) VALUES (@c, @a, '2015-05-05')", { c: c[nome], a: R1 });
    await q("INSERT INTO EstruturaNumeroPeriodos (CongregacaoId, Numero, Desde) VALUES (@c, @n, '2015-05-05')", { c: c[nome], n: n[nome] });
  }
  // a inativa de antes da tela de fechar (sem FechadaEm, com o número só no nome, sem slug e com um acesso esquecido aberto), a excluída e a do número tomado
  const numeroDaVelha = 19;
  await q("UPDATE Congregacoes SET Numero = 8019 WHERE Numero = 19");   // o 19 fica livre no cenário
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@v, 0, @a3, NULL), (@nu, 0, @a, @n)`, { v: VE, nu: NU, a: R1, a3: R3, n: 9001 });
  await q("INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, ExcluidaEm, ExcluidaPor) VALUES (@x, 0, @a, 9002, @h, @p)", { x: EX, a: R1, h: hoje, p: M.joao });
  for (const nome of [VE, NU, EX]) c[nome] = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @nome", { nome });
  await q("UPDATE Congregacoes SET Numero = 9001 WHERE CongregacaoId = @c", { c: c[OU] });
  const pessoa = (id, nome, cong, extra = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, ExtensaoId, Sexo, DataNascimento, DataAdmissao)
    VALUES (@id, @n, @st, N'EM_COMUNHAO', @c, @ext, N'M', '1980-01-01', '2010-01-01')`, { id, n: `${nome} E2E277`, c: cong, st: extra.status || "ATIVO", ext: extra.ext || null });
  await q(`INSERT INTO ExtensoesTenda (Nome, CongregacaoMaeId, Ativa, Bairro, BairroId, Cidade, UF, DiaSemana, Hora, Endereco, Lat, Lng) VALUES
    (N'Ponto E2E277', @rc, 1, N'Bairro Novo E2E277', @b, N'Parauapebas', N'PA', 4, '19:30', N'Casa do irmão, 5', -6.21, -49.81)`, { rc: c[RC], b: BN });
  const ponto = await escalar("SELECT ExtensaoId FROM ExtensoesTenda WHERE Nome = N'Ponto E2E277'");
  await pessoa(M.joao, "João", c[RC]); await pessoa(M.dario, "Dario", c[AC]); await pessoa(M.bia, "Bia", c[AC]); await pessoa(M.saiu, "Saulo", c[AC], { status: "DESLIGADO" });
  await pessoa(M.rita, "Rita", c[RC]); await pessoa(M.natan, "Natan", c[RC]); await pessoa(M.ponto, "Pedro do Ponto", c[RC], { ext: ponto }); await pessoa(M.paulo, "Paulo", c[RC]);
  await pessoa(M.velho, "Valdo", c[RC]);
  const DIR = await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Dirigente'");
  const papel = await escalar("SELECT TOP 1 PapelId FROM Papeis ORDER BY PapelId");
  for (const [m, cong] of [[M.dario, c[AC]], [M.velho, c[VE]]]) {
    await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) VALUES (@d, 1, N'CONGREGACAO', @e, @m, @i, @f)`,
      { d: DIR, e: cong, m, i: `${ano}-01-01`, f: `${ano}-12-31` });
    await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, N'CONGREGACAO', @e)", { m, p: papel, e: cong });
  }
  await q("INSERT INTO Dizimistas (CongregacaoId, Nome, MembroId, Ativo) VALUES (@c, N'Bia E2E277', @m, 1), (@r, N'Pedro do Ponto E2E277', @mp, 1)", { c: c[AC], m: M.bia, r: c[RC], mp: M.ponto });
  await senhaDePe();
  await novaSessao("joao", "rita", "natan");

  // ---------- fecha pela tela (hoje) ----------
  let r = await I("geral", "POST", "juntar", c[AC], { recebeId: c[RC], em: hoje, senha: SENHA });
  ok(r.status === 201 && r.body.aplicada === true, "a congregação fecha hoje, pela tela", JSON.stringify(r.body));
  await novaSessao("rita", "natan");
  const tabelas = ["Congregacoes", "VinculoCongregacaoArea", "EstruturaNumeroPeriodos", "MembroReferencia", "EstruturaMandatos", "Lideranca", "Dizimistas", "ExtensoesTenda", "SessoesAtivas", "FinCentrosCusto"];
  const retrato = async () => { const v = []; for (const t of tabelas) v.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(BINARY_CHECKSUM(*)) c FROM ${t}`))); return v.join("|"); };
  const pedido = { areaId: R2, em: hoje, endereco: "Rua das Palmeiras, 45", bairroId: BN, pontoId: null, motivo: "O ponto de culto cresceu", senha: SENHA };

  console.log("== quem pode ==");
  let antes = await retrato();
  for (const quem of ["local", "area", "semEstrutura"]) {
    for (const [metodo, corpo] of [["GET"], ["POST", pedido]]) {
      const existe = await I(quem, metodo, "reabrir", c[AC], corpo), nao = await I(quem, metodo, "reabrir", 99999999, corpo);
      ok(existe.status === 403 && JSON.stringify(existe.body) === JSON.stringify(nao.body), `${quem}: ${metodo}, 403 (o MESMO para a que não existe)`, existe.status);
    }
  }
  ok((await I(null, "GET", "reabrir", c[AC])).status === 401 && (await I(null, "POST", "reabrir", c[AC], pedido)).status === 401, "sem sessão: 401");
  const nao = await I("geral", "GET", "reabrir", 99999999), naoP = await I("geral", "POST", "reabrir", 99999999, pedido);
  for (const nome of [RC, EX]) {
    const g = await I("geral", "GET", "reabrir", c[nome]), p = await I("geral", "POST", "reabrir", c[nome], pedido);
    ok(g.status === 404 && p.status === 404 && JSON.stringify(g.body) === JSON.stringify(nao.body) && JSON.stringify(p.body) === JSON.stringify(naoP.body), `${nome}: 404, igual à que não existe`);
  }
  ok((await I("geral", "GET", "reabrir", "1;DROP TABLE x")).status === 400, "o id malformado: 400");

  console.log("== o formulário ==");
  r = await I("geral", "GET", "reabrir", c[AC]);
  ok(r.status === 200 && r.body.congregacao.numero === n[AC] && r.body.congregacao.nome === AC && r.body.congregacao.fechadaEm === hoje, "o nome, o número e o dia em que fechou", JSON.stringify(r.body.congregacao));
  ok(r.body.antes.areaId === R1 && r.body.antes.endereco === "Rua Antiga, 10" && r.body.antes.bairroId === BV, "o lugar de antes vem preenchido", JSON.stringify(r.body.antes));
  ok(r.body.areas.some((a) => a.id === R2) && !r.body.areas.some((a) => a.id === R3) && r.body.pontos.some((p) => p.id === ponto), "as áreas abertas e os pontos de culto");
  ok(!JSON.stringify(r.body).includes("Casa do irmão"), "o endereço da casa do ponto de culto não vai");
  const fv = await I("geral", "GET", "reabrir", c[VE]);
  ok(fv.status === 200 && fv.body.congregacao.numero === numeroDaVelha && fv.body.congregacao.fechadaEm === null && fv.body.antes.areaId === null, "a inativa de antes: o número do nome, sem data; a área desativada não vem", JSON.stringify(fv.body.congregacao));

  console.log("== o que não passa ==");
  for (const [nome, corpo, st, msg] of [["sem a área", { areaId: null }, 400, /Escolha a área/], ["a área desativada", { areaId: R3 }, 400, /área da lista/], ["a data antes de fechar", { em: ontem }, 400, /fechou/],
    ["amanhã", { em: dia(1) }, 400, /até hoje/], ["sem o endereço", { endereco: " " }, 400, /endereço/], ["sem o bairro", { bairroId: null }, 400, /bairro/], ["o bairro que não existe", { bairroId: 99999999 }, 400, /bairro/],
    ["sem o motivo", { motivo: "" }, 400, /motivo/], ["o motivo comprido", { motivo: "x".repeat(301) }, 400, /300/], ["o ponto que não existe", { pontoId: 99999999 }, 409, /ponto de culto/], ["a senha errada", { senha: "outra" }, 422, /./]]) {
    r = await I("geral", "POST", "reabrir", c[AC], { ...pedido, ...corpo });
    ok(r.status === st && msg.test(r.body.mensagem || ""), `${nome}: ${st}`, JSON.stringify(r.body));
  }
  await senhaDePe();
  r = await I("geral", "POST", "reabrir", c[NU], pedido);
  ok(r.status === 409 && /9001 já é de outra/.test(r.body.mensagem), "o número que outra congregação usa: 409", JSON.stringify(r.body));
  for (const campo of ["areaId", "em", "endereco", "bairroId", "pontoId", "motivo", "senha"]) {
    for (const lixo of L.LIXO) {
      // os outros campos certos e a senha errada: o texto de lixo que é um motivo ou um endereço de verdade para na senha, sem gravar
      r = await I("geral", "POST", "reabrir", c[AC], { ...pedido, senha: "errada-de-proposito", [campo]: lixo });
      ok([400, 409, 422, 429].includes(r.status), `lixo em ${campo}: nunca 500 (${JSON.stringify(lixo === undefined ? "undefined" : lixo).slice(0, 24)})`, r.status);
    }
    await senhaDePe();
  }
  ok(await retrato() === antes, "nada disso mexeu no banco");

  console.log("== reabre em outra área e outro endereço ==");
  const membrosDaRc = await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE CongregacaoId = @c", { c: c[RC] });
  r = await I("geral", "POST", "reabrir", c[AC], pedido);
  ok(r.status === 200 && r.body.nome === AC && r.body.numero === n[AC] && r.body.area === "Área R2 E2E277" && r.body.membrosDoPonto === 0, "reabriu, com o mesmo nome e número", JSON.stringify(r.body));
  await semTransacaoAberta("reabrir");
  let g = await um("SELECT Nome, Numero, CAST(Ativa AS INT) AS Ativa, FechadaEm, JuntadaAId, AreaId, Endereco, Bairro, BairroId, Cep, Telefone, MapsUrl, NotaEndereco, Lat, Lng, Slug, CONVERT(char(10), AbertaEm, 23) AS AbertaEm, DadosConferidosEm FROM Congregacoes WHERE CongregacaoId = @c", { c: c[AC] });
  ok(g.Ativa === 1 && g.FechadaEm === null && g.JuntadaAId === null && g.Nome === AC && g.Numero === n[AC] && g.AreaId === R2 && g.Slug === "e2e277-1" && g.AbertaEm === "2015-05-05", "a mesma linha, aberta: o nome, o número, a página do site e a abertura de sempre", JSON.stringify(g));
  ok(g.Endereco === "Rua das Palmeiras, 45" && g.BairroId === BN && g.Bairro === "Bairro Novo E2E277" && Number(g.Lat) === -6.2 && Number(g.Lng) === -49.8, "no endereço novo, no meio do bairro", JSON.stringify(g));
  ok(g.Cep === null && g.Telefone === null && g.MapsUrl === null && g.NotaEndereco === null && g.DadosConferidosEm === null, "o CEP, o telefone e o mapa de antes saíram; os dados voltam a pedir conferência");
  ok(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE CongregacaoId = @c AND Status = N'ATIVO'", { c: c[AC] }) === 0 && await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE CongregacaoId = @c", { c: c[RC] }) === membrosDaRc,
    "volta sem ninguém: os membros continuam na que recebeu");
  ok(await escalar("SELECT CongregacaoId FROM Dizimistas WHERE MembroId = @m", { m: M.bia }) === c[RC], "o dízimo também");
  ok(await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE EscopoTipo = N'CONGREGACAO' AND EscopoId = @c AND EncerradoEm IS NULL", { c: c[AC] }) === 0
    && await escalar("SELECT COUNT(*) FROM Lideranca WHERE EscopoTipo = 'CONGREGACAO' AND EscopoId = @c AND (AtivoAte IS NULL OR AtivoAte >= @h)", { c: c[AC], h: hoje }) === 0, "os cargos vagos, sem acesso de ninguém");
  const vinc = await q("SELECT AreaId, CONVERT(char(10), DataInicio, 23) AS Ini, CONVERT(char(10), DataFim, 23) AS Fim FROM VinculoCongregacaoArea WHERE CongregacaoId = @c ORDER BY VinculoId", { c: c[AC] });
  ok(vinc.length === 2 && vinc[0].AreaId === R1 && vinc[0].Fim === hoje && vinc[1].AreaId === R2 && vinc[1].Ini === hoje && vinc[1].Fim === null, "o passado fica com a área antiga; a nova, desde hoje", JSON.stringify(vinc));
  const per = await q("SELECT Numero, CONVERT(char(10), Ate, 23) AS Ate FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @c ORDER BY PeriodoId", { c: c[AC] });
  ok(per.length === 2 && per.every((p) => p.Numero === n[AC]) && per[0].Ate === hoje && per[1].Ate === null, "o mesmo número nas duas épocas", JSON.stringify(per));
  ok(await escalar("SELECT COUNT(*) FROM FinCentrosCusto WHERE Tipo = 'CONGREGACAO' AND CongregacaoId = @c", { c: c[AC] }) === 1, "o centro de custo dela, um só");
  ok(await escalar("SELECT COUNT(*) FROM OrgaosLocais WHERE Nivel = 1 AND ReferenciaId = @c AND Sigla = N'JAI'", { c: c[AC] }) === 1, "a JAI");
  const tr = await um("SELECT UsuarioId, DadosAntes, DadosDepois FROM AuditLog WHERE Tabela = N'Congregacoes' AND RegistroId = @c AND Acao = N'CONGREGACAO_REABERTA'", { c: c[AC] });
  ok(tr && tr.UsuarioId === M.joao && JSON.parse(tr.DadosAntes).fechadaEm === hoje && JSON.parse(tr.DadosAntes).juntadaAId === c[RC] && JSON.parse(tr.DadosAntes).telefone === "(94) 99999-0000"
    && JSON.parse(tr.DadosDepois).motivo === pedido.motivo && !/Joao-Senha/.test(tr.DadosAntes + tr.DadosDepois), "na trilha: quem, o motivo e como estava, sem a senha", JSON.stringify(tr));
  ok(await caiu("natan") === 1 && await caiu("rita") === 1 && await caiu("joao") === 0, "as sessões caem, menos a de quem reabriu");
  r = await I("geral", "GET", "areas");
  const todas = r.body.areas.flatMap((a) => a.congregacoes.map((x) => ({ ...x, area: a.id })));
  ok(todas.some((x) => x.id === c[AC] && x.area === R2 && x.numero === n[AC]) && !r.body.fechadas.some((x) => x.id === c[AC]), "em Áreas e números: na área nova, fora das fechadas");
  r = await I("local", "GET", "chegaram", c[RC]);
  ok(r.status === 200 && r.body.chegada && r.body.chegada.de.id === c[AC] && r.body.chegada.pessoas.length === 2, "os que chegaram continuam na tela da que recebeu", JSON.stringify(r.body).slice(0, 300));
  r = await I("geral", "POST", "reabrir", c[AC], pedido);
  ok(r.status === 404 && JSON.stringify(r.body) === JSON.stringify(naoP.body), "reabrir de novo: 404");

  console.log("== fecha e reabre de novo, no mesmo endereço, vindo de um ponto de culto ==");
  await q("UPDATE Congregacoes SET Cep = N'68515-111', Telefone = N'(94) 98888-0000' WHERE CongregacaoId = @c", { c: c[AC] });
  r = await I("geral", "POST", "juntar", c[AC], { recebeId: c[RC], em: hoje, senha: SENHA });
  ok(r.status === 201 && r.body.aplicada === true, "fecha de novo", JSON.stringify(r.body));
  r = await I("geral", "POST", "reabrir", c[AC], { ...pedido, pontoId: ponto });
  ok(r.status === 200 && r.body.numero === n[AC] && r.body.membrosDoPonto === 1, "reabre com o ponto de culto: 1 membro", JSON.stringify(r.body));
  g = await um("SELECT Cep, Telefone FROM Congregacoes WHERE CongregacaoId = @c", { c: c[AC] });
  ok(g.Cep === "68515-111" && g.Telefone === "(94) 98888-0000", "no mesmo endereço, o CEP e o telefone ficam", JSON.stringify(g));
  const pt = await um("SELECT CAST(Ativa AS INT) AS Ativa, CongregacaoEmancipadaId AS Virou FROM ExtensoesTenda WHERE ExtensaoId = @p", { p: ponto });
  ok(pt.Ativa === 0 && pt.Virou === c[AC] && await escalar("SELECT CongregacaoId FROM MembroReferencia WHERE MembroId = @m", { m: M.ponto }) === c[AC]
    && await escalar("SELECT CongregacaoId FROM Dizimistas WHERE MembroId = @m", { m: M.ponto }) === c[AC], "o ponto saiu da lista da mãe; o membro dele e o dízimo passaram", JSON.stringify(pt));
  ok(await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c AND DataFim IS NULL", { c: c[AC] }) === 1, "um só vínculo de área aberto");

  console.log("== a inativa de antes da tela de fechar ==");
  r = await I("geral", "POST", "reabrir", c[VE], { ...pedido, em: dia(-10) });
  ok(r.status === 200 && r.body.numero === numeroDaVelha, "volta com o número que estava no nome", JSON.stringify(r.body));
  g = await um("SELECT Nome, Numero, Slug FROM Congregacoes WHERE CongregacaoId = @c", { c: c[VE] });
  ok(g.Nome === VE && g.Numero === numeroDaVelha && g.Slug === "velha-inativa-e2e277", "com o mesmo nome e a página do site", JSON.stringify(g));
  ok(await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE EscopoTipo = N'CONGREGACAO' AND EscopoId = @c AND EncerradoEm IS NULL", { c: c[VE] }) === 0
    && await escalar("SELECT COUNT(*) FROM Lideranca WHERE EscopoTipo = 'CONGREGACAO' AND EscopoId = @c AND (AtivoAte IS NULL OR AtivoAte >= @h)", { c: c[VE], h: hoje }) === 0, "o acesso esquecido aberto não volta com ela");

  console.log("== duas vezes ao mesmo tempo, e com uma congregação nova ==");
  r = await I("geral", "POST", "juntar", c[CO], { recebeId: c[RC], em: hoje, senha: SENHA });
  ok(r.status === 201, "a da corrida fechou");
  process.env.SID_GERAL_E2E277 = S.joao;
  const res = await disparar([{ acao: "reabrir", id: String(c[CO]), corpo: pedido }, { acao: "reabrir", id: String(c[CO]), corpo: pedido },
    { acao: "nova", corpo: { nome: "Nova da Corrida E2E277", areaId: R2, abertaEm: hoje, senha: SENHA } }]);
  ok([res[0].status, res[1].status].sort().join() === "200,404" && res[2].status === 201, "uma reabre, a outra recebe 404, e a nova entra", JSON.stringify(res.map((x) => [x.status, x.body && x.body.numero])));
  ok(await escalar("SELECT COUNT(*) FROM (SELECT Numero FROM Congregacoes WHERE Ativa = 1 AND Numero IS NOT NULL GROUP BY Numero HAVING COUNT(*) > 1) x") === 0, "nenhum número repetido entre as abertas");
  ok(await escalar("SELECT COUNT(*) FROM EstruturaNumeroPeriodos WHERE CongregacaoId = @c AND Ate IS NULL", { c: c[CO] }) === 1, "um período de número aberto");
  ok(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Acao = N'CONGREGACAO_REABERTA' AND RegistroId = @c", { c: c[CO] }) === 1, "uma só linha na trilha");

  L.fim("e2e-277-reabrir-congregacao");
}

if (process.argv[2] === "filho") filho(); else principal().catch((e) => { console.error(e); process.exit(1); });
