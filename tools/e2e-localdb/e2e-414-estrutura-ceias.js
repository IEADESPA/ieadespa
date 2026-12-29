// e2e-414-estrutura-ceias.js — a Estrutura (FASE 10, módulo 3), r36-agenda com a observação dele (08/12/2026): A REGRA DAS CEIAS GERAIS, contra o SQL
// Server de verdade, com a migração 414. Só dados de mentira.
// Prova:
//  - o esquema da 414 (duas vezes): a tabela da regra, uma só valendo, as colunas novas da ceia geral, o CHECK da regra e do mês; o CHECK do sábado saiu;
//  - sem regra gravada, a tela recebe o padrão aprovado (4 por ano, desde fevereiro, no sábado antes do último domingo, às 19h, na Sede) e a rotina não gera nada;
//  - só a Geral grava a regra (o local, a área e a Geral sem a Estrutura: 403; sem sessão: 401);
//  - gravar o padrão gera as datas até o fim do ano que vem (sábados antes do último domingo, que fica sem a ceia local); a rotina não duplica;
//  - mudar uma data (MovidaEm) e tirar outra não mexem nas seguintes, e a rotina não as recria;
//  - trocar a regra recalcula SÓ as futuras: as que a antiga gerou e ninguém mudou saem (guardadas, TrocadaPelaRegra), entram as da nova; a passada, a
//    mudada e a marcada à mão ficam; o mês da data tirada fica sem ceia geral; na 1ª sexta, a ceia local do último domingo continua (domingo null), e a
//    congregação vê essa ceia geral também (ceiaAvulsa);
//  - a rotina, no ano seguinte, estende as datas até o fim do outro ano (e não duplica);
//  - lixo (400, nunca 500); o texto com cara de SQL é guardado como texto;
//  - as CORRIDAS: duas trocas de regra ao mesmo tempo, a troca contra a rotina, e as duas primeiras regras nascendo juntas: uma regra só valendo, nenhum mês
//    com duas ceias gerais, as datas futuras da regra que vale.
// Roda sobre a base cenario-414 (cenario-413 + a 414 duas vezes): `BASE=cenario-414 bash rodar.sh roteiro e2e-414-estrutura-ceias.js`.
process.env.AUTH_SECRET = "segredo-das-ceias-da-estrutura-" + "x".repeat(24);
process.env.CRON_SECRET = "segredo-da-rotina-do-e2e-414";
const { spawn } = require("child_process");
const L = require("./lib");
const { path } = L;
const A = require(path.join(L.API, "shared/estruturaAgenda"));

const VN = "Vila Nova E2E414", MS = "Monte Sião E2E414";
const M = { joao: 997101, debora: 997102, davi: 997103, beto: 997104 };
const TOKENS = {
  local: () => L.LIDER(M.debora, ["estrutura"], [VN]),
  pastor: () => L.LIDER(M.davi, ["estrutura"], [VN, MS], "AREA"),
  geral: () => L.GERAL(M.joao, ["estrutura"]),
  semEstrutura: () => L.GERAL(M.beto, ["pessoas"])
};
const PADRAO = { porAno: 4, mesInicial: 2, diaSemana: 6, posicao: "ANTES_ULTIMO", hora: "19:00", onde: "Na Sede" };
const TODO_MES = { porAno: 12, mesInicial: 1, diaSemana: 5, posicao: "PRIMEIRO", hora: "19:30", onde: "No templo da Sede" };

// as contas feitas aqui, sem a regra do servidor (para a prova não depender do código que ela confere)
const dois = (n) => String(n).padStart(2, "0");
const diaSem = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const somar = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const mesDe = (iso) => `${iso.slice(0, 7)}-01`;
function primeiraSexta(ano, mes) { let d = `${ano}-${dois(mes)}-01`; while (diaSem(d) !== 5) d = somar(d, 1); return d; }
function ultimoDomingo(ano, mes) { let d = new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10); while (diaSem(d) !== 0) d = somar(d, -1); return d; }
function mesesAte(de, ate) {
  const lista = [];
  let ano = Number(de.slice(0, 4)), mes = Number(de.slice(5, 7));
  while (ano * 12 + mes <= Number(ate.slice(0, 4)) * 12 + Number(ate.slice(5, 7))) { lista.push([ano, mes]); mes++; if (mes > 12) { mes = 1; ano++; } }
  return lista;
}

// o processo filho: espera o instante T0 e faz UMA chamada (a agenda ou a rotina)
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  try {
    const res = spec.rotina
      ? await chamarRota("EstruturaRotina/index.js", { metodo: "POST", headers: { "x-cron-secret": process.env.CRON_SECRET } })
      : await chamarRota("EstruturaAgenda/index.js", { metodo: "POST", binding: { acao: "regra-ceias" }, token: TOKENS.geral(), corpo: spec.corpo });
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
  const { ok, q, escalar } = L;
  const { chamarRota } = require("./lib-afm");
  const pool = await L.obterPool();
  if (process.env.E2E_RCSI !== "0") {
    await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
    ok((await escalar("SELECT CAST(is_read_committed_snapshot_on AS INT) FROM sys.databases WHERE name = DB_NAME()")) === 1, "READ_COMMITTED_SNAPSHOT ligado (como o Azure SQL)");
  }
  const G = (quem, metodo, acao, corpo) => chamarRota("EstruturaAgenda/index.js",
    { metodo, binding: { acao }, token: quem ? TOKENS[quem]() : undefined, corpo });
  const rotina = () => chamarRota("EstruturaRotina/index.js", { metodo: "POST", headers: { "x-cron-secret": process.env.CRON_SECRET } });
  const hoje = L.hojeBr();
  const ano = Number(hoje.slice(0, 4));
  const fim = `${ano + 1}-12-31`;
  const ativas = async () => (await q(`SELECT CeiaId, CONVERT(char(10), Sabado, 23) AS Dia, RegraId, CONVERT(char(10), Mes, 23) AS Mes, MovidaEm, TrocadaPelaRegra,
    CONVERT(varchar(5), Hora, 108) AS Hora, Onde FROM EstruturaCeiasGerais WHERE Ativa = 1 ORDER BY Sabado`));
  const mesesRepetidos = () => escalar(`SELECT COUNT(*) FROM (SELECT YEAR(Sabado) a, MONTH(Sabado) m FROM EstruturaCeiasGerais WHERE Ativa = 1 GROUP BY YEAR(Sabado), MONTH(Sabado)
    HAVING COUNT(*) > 1) x`);

  console.log("== o esquema da 414 ==");
  ok((await escalar("SELECT COUNT(*) FROM sys.tables WHERE name = N'EstruturaCeiaRegras'")) === 1, "a tabela da regra existe (a 414 rodou duas vezes)");
  ok((await escalar(`SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaCeiasGerais') AND name IN (N'RegraId', N'Mes', N'MovidaEm', N'TrocadaPelaRegra')`)) === 4,
    "a ceia geral sabe de que regra e de que mês é, se foi mudada e se a troca de regra a tirou");
  ok((await escalar("SELECT COUNT(*) FROM sys.indexes WHERE name IN (N'UX_EstruturaCeiaRegras_Atual', N'IX_EstruturaCeiasGerais_Regra')")) === 2, "os índices: uma regra valendo; a busca das datas");
  ok((await escalar("SELECT COUNT(*) FROM sys.check_constraints WHERE name = N'CK_EstruturaCeiasGerais_Sabado'")) === 0, "o CHECK do sábado saiu (qualquer dia da semana)");
  ok((await escalar("SELECT COUNT(*) FROM sys.foreign_keys WHERE name IN (N'FK_EstruturaCeiasGerais_Regra', N'FK_EstruturaCeiasGerais_TrocadaPor')")) === 2, "as chaves para a regra");

  // o cenário (as tabelas das ceias limpas: este roteiro é dono delas)
  await q(`DELETE FROM EstruturaCeiasGerais; DELETE FROM EstruturaCeiaRegras;
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997101 AND 997199; DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997101 AND 997199;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E414%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E414%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (N'Área E2E414', 1)`);
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E414'");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug) VALUES (@vn, 1, @a, 71, N'vila-nova-e2e414'), (@ms, 1, @a, 72, N'monte-siao-e2e414')`,
    { vn: VN, ms: MS, a: area });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: VN });
  const pessoa = (id, nome, sexo = "M") => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
       VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1980-01-01', '2020-01-01')`, { id, n: nome, c: vn, s: sexo });
  await pessoa(M.joao, "João Silva E2E414");
  await pessoa(M.debora, "Débora Lima E2E414", "F");
  await pessoa(M.davi, "Davi Teixeira E2E414");
  await pessoa(M.beto, "Beto Alves E2E414");

  console.log("== as travas do banco ==");
  let erro = null;
  try { await q(`INSERT INTO EstruturaCeiaRegras (PorAno, MesInicial, DiaSemana, Posicao, Hora, Onde, ValeDesde) VALUES (4, 2, 6, N'ULTIMO', '19:00', N'x', @h), (4, 2, 6, N'ULTIMO', '19:00', N'y', @h)`, { h: hoje }); } catch (e) { erro = e; }
  ok(erro && (await escalar("SELECT COUNT(*) FROM EstruturaCeiaRegras")) === 0, "duas regras valendo: o banco recusa");
  for (const [rotulo, valores] of [["5 por ano", "(5, 2, 6, N'ULTIMO')"], ["o mês 13", "(4, 13, 6, N'ULTIMO')"], ["o dia 7", "(4, 2, 7, N'ULTIMO')"], ["a posição QUINTO", "(4, 2, 6, N'QUINTO')"]]) {
    erro = null;
    try { await q(`INSERT INTO EstruturaCeiaRegras (PorAno, MesInicial, DiaSemana, Posicao, Hora, Onde, ValeDesde) VALUES ${valores.slice(0, -1)}, '19:00', N'x', @h)`, { h: hoje }); } catch (e) { erro = e; }
    ok(!!erro, `a regra com ${rotulo}: o banco recusa`);
  }
  erro = null;
  try { await q(`INSERT INTO EstruturaCeiasGerais (Sabado, Hora, Onde, Mes) VALUES ('2027-02-27', '19:00', N'Na Sede', '2027-02-01')`); } catch (e) { erro = e; }
  ok(!!erro, "o mês sem a regra: o banco recusa (CHECK da regra)");

  console.log("== sem regra gravada: o padrão aprovado ==");
  let r = await G("geral", "GET", "padrao");
  ok(r.status === 200 && r.body.regra && r.body.regra.salva === false && r.body.regra.porAno === 4 && r.body.regra.posicao === "ANTES_ULTIMO"
    && r.body.regra.texto === "4 por ano, a cada 3 meses, desde fevereiro · no sábado antes do último domingo · às 19h, na Sede", "a tela recebe o padrão, ainda não gravado",
  JSON.stringify(r.body.regra));
  r = await rotina();
  ok(r.status === 200 && r.body.ceias && r.body.ceias.geradas === 0 && r.body.ceias.falhas === 0, "a rotina sem regra: nada", JSON.stringify(r.body));
  ok((await chamarRota("EstruturaRotina/index.js", { metodo: "POST" })).status === 401, "a rotina sem o segredo: 401");

  console.log("== quem pode ==");
  for (const quem of ["local", "pastor", "semEstrutura"]) {
    r = await G(quem, "POST", "regra-ceias", PADRAO);
    ok(r.status === 403, `${quem}: não grava a regra (403)`, r.status);
  }
  r = await G(null, "POST", "regra-ceias", PADRAO);
  ok(r.status === 401, "sem sessão: 401", r.status);
  ok((await escalar("SELECT COUNT(*) FROM EstruturaCeiaRegras")) === 0 && (await escalar("SELECT COUNT(*) FROM EstruturaCeiasGerais")) === 0, "nada gravado por quem não pode");

  console.log("== a Geral grava o padrão: as datas até o fim do ano que vem ==");
  // as datas esperadas, contadas aqui: os meses 2, 5, 8 e 11, o sábado antes do último domingo, depois de hoje e até o fim do ano que vem
  const esperadas = mesesAte(hoje, fim).filter(([, m]) => [2, 5, 8, 11].includes(m)).map(([a, m]) => somar(ultimoDomingo(a, m), -1)).filter((d) => d > hoje);
  r = await G("geral", "POST", "regra-ceias", PADRAO);
  ok(r.status === 201 && r.body.entraram === esperadas.length && r.body.sairam === 0 && r.body.regra.salva === true, "gravada: as datas entram", JSON.stringify(r.body));
  const regra1 = r.body.regra.regraId;
  let lista = await ativas();
  ok(JSON.stringify(lista.map((c) => c.Dia)) === JSON.stringify(esperadas), "os sábados antes do último domingo", `${lista.map((c) => c.Dia)} × ${esperadas}`);
  ok(lista.every((c) => c.RegraId === regra1 && c.Mes === mesDe(c.Dia) && c.Hora === "19:00" && c.Onde === "Na Sede" && !c.MovidaEm), "cada uma com a regra, o mês, a hora e o lugar");
  r = await G("geral", "GET", "ceias");
  ok(r.status === 200 && r.body.ceias.length === esperadas.length && r.body.ceias.every((c) => c.daRegra && !c.movida && c.domingo === somar(c.sabado, 1)),
    "a lista: da regra, e o domingo seguinte fica sem a ceia local", JSON.stringify(r.body.ceias.slice(0, 2)));
  r = await G("geral", "GET", "padrao");
  ok(r.body.regra.salva === true && r.body.regra.regraId === regra1 && r.body.regra.valeDesde === hoje, "a regra que vale volta na agenda padrão", JSON.stringify(r.body.regra));
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaCeiaRegras' AND RegistroId = @id AND Acao = N'INSERT'", { id: regra1 })) === 1, "a trilha da regra");
  r = await rotina();
  ok(r.status === 200 && r.body.ceias.geradas === 0 && (await ativas()).length === esperadas.length, "a rotina depois: não duplica", JSON.stringify(r.body.ceias));

  console.log("== mudar uma data e tirar outra, sem quebrar as seguintes ==");
  ok(esperadas.length >= 4, "há datas para mudar e tirar", esperadas.length);
  const [d1, d2, d3] = esperadas;
  const id1 = lista[0].CeiaId, id2 = lista[1].CeiaId;
  r = await G("geral", "POST", "ceias", { ceiaId: id1, sabado: somar(d1, -1), hora: "19:00", onde: "Na Sede" });
  ok(r.status === 200 && r.body.domingo === somar(d1, 1), "a primeira vai para a sexta antes: o último domingo continua sem a ceia local", JSON.stringify(r.body));
  r = await G("geral", "POST", "desmarcar-ceia", { ceiaId: id2 });
  ok(r.status === 200, "a segunda sai");
  lista = await ativas();
  ok(lista.length === esperadas.length - 1 && lista[0].Dia === somar(d1, -1) && !!lista[0].MovidaEm && lista[1].Dia === d3, "as seguintes continuam como estavam",
    JSON.stringify(lista.slice(0, 2).map((c) => c.Dia)));
  r = await G("geral", "GET", "ceias");
  ok(r.body.ceias[0].movida === true && r.body.ceias[0].daRegra === true, "a lista diz que a primeira foi mudada");
  r = await rotina();
  ok(r.body.ceias.geradas === 0 && (await ativas()).length === esperadas.length - 1, "a rotina não traz de volta a mudada nem a tirada", JSON.stringify(r.body.ceias));

  console.log("== trocar a regra recalcula só as futuras ==");
  // uma que já passou (da regra antiga) e uma marcada à mão, num mês sem data da regra
  const passada = somar(hoje, -30);
  await q(`INSERT INTO EstruturaCeiasGerais (Sabado, Hora, Onde, RegraId, Mes) VALUES (@d, '19:00', N'Na Sede', @r, @m)`, { d: passada, r: regra1, m: mesDe(passada) });
  const aMao = `${mesDe(somar(d3, 31)).slice(0, 7)}-15`;
  r = await G("geral", "POST", "ceias", { sabado: aMao, hora: "18:00", onde: "Na Congregação Vila Nova" });
  ok(r.status === 201, "a Geral marca uma à mão", JSON.stringify(r.body));
  const idMao = r.body.ceiaId;
  const doAntigo = (await ativas()).filter((c) => c.RegraId === regra1 && !c.MovidaEm && c.Dia > hoje).length;
  // a regra nova: todo mês, na 1ª sexta. Fica sem data nova: o mês da mudada (e o dela no ciclo), o da tirada e o da marcada à mão
  const pulados = new Set([mesDe(somar(d1, -1)), mesDe(d1), mesDe(d2), mesDe(aMao)]);
  const novas = mesesAte(hoje, fim).filter(([a, m]) => !pulados.has(`${a}-${dois(m)}-01`)).map(([a, m]) => primeiraSexta(a, m)).filter((d) => d > hoje);
  r = await G("geral", "POST", "regra-ceias", TODO_MES);
  ok(r.status === 201 && r.body.sairam === doAntigo && r.body.entraram === novas.length, "trocada: saem as futuras da antiga, entram as da nova", JSON.stringify(r.body));
  const regra2 = r.body.regra.regraId;
  ok(r.body.regra.texto === "todo mês · na 1ª sexta-feira · às 19h30, no templo da Sede", "a frase da regra nova", r.body.regra.texto);
  lista = await ativas();
  const daNova = lista.filter((c) => c.RegraId === regra2);
  ok(JSON.stringify(daNova.map((c) => c.Dia)) === JSON.stringify(novas), "as datas da nova: a 1ª sexta de cada mês, menos os meses que já têm a deles",
    `${daNova.map((c) => c.Dia)} × ${novas}`);
  ok(daNova.every((c) => c.Hora === "19:30" && c.Onde === "No templo da Sede"), "com a hora e o lugar da regra nova");
  ok(lista.some((c) => c.CeiaId === id1 && c.RegraId === regra1 && c.Dia === somar(d1, -1)), "a mudada fica");
  ok(lista.some((c) => c.Dia === passada && c.RegraId === regra1), "a que já passou fica");
  ok(lista.some((c) => c.CeiaId === idMao && c.RegraId === null), "a marcada à mão fica");
  ok(!lista.some((c) => c.Dia.slice(0, 7) === d2.slice(0, 7)), "o mês da tirada continua sem ceia geral");
  ok((await escalar(`SELECT COUNT(*) FROM EstruturaCeiasGerais WHERE RegraId = @r AND Ativa = 0 AND TrocadaPelaRegra = @n`, { r: regra1, n: regra2 })) === doAntigo,
    "as que saíram ficam guardadas, desmarcadas pela troca");
  ok((await escalar("SELECT CAST(Ativa AS INT) FROM EstruturaCeiasGerais WHERE CeiaId = @id", { id: id2 })) === 0
    && (await escalar("SELECT COUNT(*) FROM EstruturaCeiasGerais WHERE CeiaId = @id AND TrocadaPelaRegra IS NULL", { id: id2 })) === 1, "a tirada continua tirada por você, não pela troca");
  ok((await escalar("SELECT COUNT(*) FROM EstruturaCeiaRegras")) === 2 && (await escalar("SELECT RegraId FROM EstruturaCeiaRegras WHERE Atual = 1")) === regra2,
    "a regra antiga fica guardada; vale a nova");
  ok((await mesesRepetidos()) === 0, "nenhum mês com duas ceias gerais");
  r = await G("geral", "GET", "ceias");
  const sexta = r.body.ceias.find((c) => c.sabado === novas[0]);
  ok(sexta && sexta.domingo === null && sexta.daRegra, "na 1ª sexta, a ceia local do último domingo continua (domingo null)", JSON.stringify(sexta));
  r = await chamarRota("EstruturaAgenda/index.js", { metodo: "GET", binding: { acao: "congregacao", id: String(vn) }, token: TOKENS.local() });
  ok(r.status === 200 && r.body.ceiaAvulsa && r.body.ceiaAvulsa.sabado === novas[0] && r.body.ceiaAvulsa.domingo === null,
    "a congregação vê a próxima ceia geral, mesmo a que não tira a ceia local", JSON.stringify(r.body.ceiaAvulsa));
  r = await rotina();
  ok(r.body.ceias.geradas === 0, "a rotina com a regra nova: nada a mais", JSON.stringify(r.body.ceias));

  console.log("== no ano seguinte, a rotina estende até o fim do outro ano ==");
  const { garantirCeias } = require(path.join(L.API, "shared/estruturaCeiaRegraDb"));
  const anoQueVem = `${ano + 1}-01-02`;
  let g = await garantirCeias(pool, anoQueVem);
  ok(g.geradas === 12, "as 12 primeiras sextas do outro ano entram", JSON.stringify(g));
  ok((await escalar(`SELECT COUNT(*) FROM EstruturaCeiasGerais WHERE Ativa = 1 AND RegraId = @r AND YEAR(Sabado) = @a`, { r: regra2, a: ano + 2 })) === 12, "no banco, as 12");
  g = await garantirCeias(pool, anoQueVem);
  ok(g.geradas === 0, "de novo: nada (não duplica)", JSON.stringify(g));
  await q(`DELETE FROM EstruturaCeiasGerais WHERE YEAR(Sabado) = @a`, { a: ano + 2 });

  console.log("== lixo (400, nunca 500) ==");
  const antes = await escalar("SELECT COUNT(*) FROM EstruturaCeiaRegras");
  let quinhentos = 0, aceitos = 0;
  const LIXOS = [null, "", "x", 0, -1, 1.5, 13, 99, [], {}, "<script>", "'; DROP TABLE Congregacoes; --", "9".repeat(40), { a: 1 }, true, "2027-02-30", "25:61", "4"];
  for (const v of LIXOS) {
    const corpos = [v, { porAno: v, mesInicial: v, diaSemana: v, posicao: v, hora: v, onde: v }];
    for (const campo of ["porAno", "mesInicial", "diaSemana", "posicao", "hora"]) if (!(campo === "diaSemana" && v === 0)) corpos.push({ ...TODO_MES, [campo]: v }); // 0 = domingo vale
    for (const corpo of corpos) {
      const x = await G("geral", "POST", "regra-ceias", corpo);
      if (x.status >= 500) { quinhentos++; console.log("  500:", JSON.stringify(corpo)); }
      if (x.status !== 400) { aceitos++; console.log("  não recusou:", x.status, JSON.stringify(corpo)); }
    }
    const y = await G("geral", "POST", "ceias", { sabado: v, hora: "19:00", onde: "Na Sede" });
    if (y.status >= 500) { quinhentos++; console.log("  500 (ceias):", JSON.stringify(v)); }
  }
  const BIDI = String.fromCharCode(0x202e);
  for (const onde of ["", "   ", "x".repeat(81), `Na Sede${BIDI}`, `Na${String.fromCharCode(0)}Sede`, 7, null, ["Na Sede"]]) {
    const x = await G("geral", "POST", "regra-ceias", { ...TODO_MES, onde });
    if (x.status !== 400) { aceitos++; console.log("  onde aceito:", x.status, JSON.stringify(onde)); }
  }
  ok(quinhentos === 0, "nenhum lixo vira 500", quinhentos);
  ok(aceitos === 0, "toda regra torta é recusada (400)", aceitos);
  ok((await escalar("SELECT COUNT(*) FROM EstruturaCeiaRegras")) === antes, "nenhuma regra torta gravada");
  r = await G("geral", "POST", "regra-ceias", { ...TODO_MES, onde: "'; DROP TABLE Congregacoes; --" });
  ok(r.status === 201 && (await escalar("SELECT Onde FROM EstruturaCeiaRegras WHERE Atual = 1")) === "'; DROP TABLE Congregacoes; --"
    && (await escalar("SELECT COUNT(*) FROM Congregacoes WHERE Nome LIKE N'%E2E414'")) === 2, "o lugar com cara de SQL é guardado como texto; nada apagado");

  console.log("== as corridas ==");
  const conferirFim = async (rotulo) => {
    const atual = await escalar("SELECT RegraId FROM EstruturaCeiaRegras WHERE Atual = 1");
    ok((await escalar("SELECT COUNT(*) FROM EstruturaCeiaRegras WHERE Atual = 1")) === 1, `${rotulo}: uma regra só valendo`);
    ok((await mesesRepetidos()) === 0, `${rotulo}: nenhum mês com duas ceias gerais`);
    ok((await escalar(`SELECT COUNT(*) FROM EstruturaCeiasGerais WHERE Ativa = 1 AND RegraId IS NOT NULL AND MovidaEm IS NULL AND Sabado > @h AND RegraId <> @r`,
      { h: hoje, r: atual })) === 0, `${rotulo}: as datas futuras são todas da regra que vale`);
  };
  let rs = await disparar([{ corpo: PADRAO }, { corpo: TODO_MES }]);
  ok(rs.every((x) => x.ok && x.status === 201), "duas trocas ao mesmo tempo: as duas passam, uma depois da outra", JSON.stringify(rs.map((x) => x.status || x.erro)));
  await conferirFim("duas trocas");
  rs = await disparar([{ corpo: PADRAO }, { rotina: true }]);
  ok(rs.every((x) => x.ok && x.status < 500), "a troca contra a rotina: sem erro 500", JSON.stringify(rs.map((x) => x.status || x.erro)));
  await conferirFim("a troca contra a rotina");
  await q("DELETE FROM EstruturaCeiasGerais; DELETE FROM EstruturaCeiaRegras");
  rs = await disparar([{ corpo: PADRAO }, { corpo: TODO_MES }]);
  ok(rs.every((x) => x.ok && [201, 409].includes(x.status)) && rs.some((x) => x.status === 201), "as duas primeiras regras juntas: uma passa; a outra passa depois ou recebe 409",
    JSON.stringify(rs.map((x) => x.status || x.erro)));
  await conferirFim("as duas primeiras");
}

if (process.argv[2] === "filho") filho();
else principal().then(() => L.fim("e2e-414 (a Estrutura: a regra das ceias gerais)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
