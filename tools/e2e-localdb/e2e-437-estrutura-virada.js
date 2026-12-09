// e2e-437-estrutura-virada.js — a Estrutura (FASE 10, módulo 3): A VIRADA DO ANO DA GERAL (r33-posse "virada"), contra o SQL Server de verdade. Só dados de
// mentira (nomes inventados). Prova:
//  - quem pode: só a Geral (a área e o local: o mesmo 403, com o mandato que existe e o que não existe);
//  - a leitura: o dirigente e o pastor de área de agora "continua em AAAA" (a marca), a congregação sem dirigente com o "Pôr o novo ›" (01/01 do ano que
//    vem); a diretoria da congregação (o vice) não entra;
//  - a marca (EstruturaMandatos.NaoContinua, migração 435): "não continua · sai em 31/12", de volta, a trilha; o lixo e o mandato que não é da virada;
//  - "Mandar os N termos": o ano errado e a lista com quem não continua param antes de gravar (nada muda); o lote certo grava o mandato do ano que vem
//    (01/01 a 31/12, posto pela Geral) e o termo pendente de cada um, numa transação; depois a linha diz "termo mandado" e a marca não muda mais; mandar de
//    novo não duplica;
//  - "Pôr o novo ›" (POST estrutura/mandatos com 01/01 do ano que vem): a linha vira "o novo: ..."; quem sai continua no cargo até 31/12;
//  - dois "Mandar" ao mesmo tempo (dois processos, duas conexões): um vale (201), o outro 409; um mandato só.
// Roda sobre a base cenario-435: `BASE=cenario-435 bash rodar.sh roteiro e2e-437-estrutura-virada.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-da-virada-" + "x".repeat(34);
const L = require("./lib");
const { ok, q, escalar } = L;
const { chamarRota } = require("./lib-afm");
const { spawn } = require("child_process");

const VN = "Vila Nova E2E437", BV = "Bela Vista E2E437", MS = "Monte Sião E2E437", JD = "Jardim E2E437", AREA = "Área E2E437", OUTRA = "Área Outra E2E437";
const M = { abel: 997701, sergio: 997702, helio: 997703, davi: 997704, natan: 997705, samuel: 997706, ivan: 997707, lia: 997708 };
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 500)}`;
const TOKENS = {
  geral: () => L.GERAL(M.samuel, ["estrutura"]),
  area: () => L.LIDER(M.davi, ["estrutura"], [VN, BV, MS], "AREA"),
  local: () => L.LIDER(M.abel, ["estrutura"], [VN])
};
const R = (quem, metodo, acao, id, corpo) => chamarRota("Estrutura/index.js", { metodo, binding: { acao, ...(id !== undefined ? { id: String(id) } : {}) },
  token: TOKENS[quem](), ...(corpo !== undefined ? { corpo } : {}) });
const VIRADA = (quem = "geral") => R(quem, "GET", "virada");
const MARCAR = (id, continua, quem = "geral") => R(quem, "POST", "virada", id, { continua });
const MANDAR = (corpo, quem = "geral") => R(quem, "POST", "virada", undefined, corpo);
// a corrida de verdade: cada chamada num processo node próprio, com a sua conexão (como o e2e-435)
function disparar(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 700;
  return Promise.all(chamadas.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), L.path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1, erro: "sem resultado" }); });
  })));
}

async function principal() {
  await L.obterPool();
  const hoje = L.hojeBr();
  const deAno = Number(hoje.slice(0, 4));
  const ano = deAno + 1;

  // o cenário: a Área E2E437 (Vila Nova 7, Monte Sião 12 sem dirigente, Bela Vista 15) e outra área (Jardim 18)
  await q(`DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 997701 AND 997799);
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997701 AND 997799;
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997701 AND 997799;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E437%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E437%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (@a, 1), (@o, 1)`, { a: AREA, o: OUTRA });
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: AREA });
  const outra = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: OUTRA });
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 7), (@ms, 1, @a, 12), (@bv, 1, @a, 15), (@jd, 1, @o, 18)`,
    { vn: VN, ms: MS, bv: BV, jd: JD, a: area, o: outra });
  const cong = (n) => escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n });
  const vn = await cong(VN), ms = await cong(MS), bv = await cong(BV), jd = await cong(JD);
  for (const [id, nome, c, titulo] of [[M.abel, "Abel Nogueira E2E437", vn, "PASTOR"], [M.sergio, "Sérgio Alves E2E437", bv, "PRESBITERO"],
    [M.helio, "Hélio Martins E2E437", bv, "EVANGELISTA"], [M.davi, "Davi Teixeira E2E437", vn, "PASTOR"], [M.natan, "Natan Ribeiro E2E437", jd, "PASTOR"],
    [M.samuel, "Samuel Araújo E2E437", vn, "PASTOR"], [M.ivan, "Ivan Castro E2E437", vn, "PRESBITERO"], [M.lia, "Lia Moura E2E437", jd, "EVANGELISTA"]]) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial)
             VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'M', '1975-01-01', '2011-03-02', @t)`, { id, n: nome, c, t: titulo });
  }
  const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { dir: await cargo("CONGREGACAO", "Dirigente"), vice: await cargo("CONGREGACAO", "Vice-dirigente"), pastor: await cargo("AREA", "Pastor de área") };
  const posse = async (quem, cargoId, tipo, lugarId, membroId, inicio = hoje) => {
    const r = await R(quem, "POST", "mandatos", undefined, { cargoId, posicao: 1, lugar: { tipo, id: lugarId }, membroId, inicio });
    if (r.status !== 201) console.log("posse recusada", membroId, resumo(r));
    return r.body;
  };
  const abel = await posse("geral", K.dir, "CONGREGACAO", vn, M.abel);
  const sergio = await posse("geral", K.dir, "CONGREGACAO", bv, M.sergio);
  const lia = await posse("geral", K.dir, "CONGREGACAO", jd, M.lia);
  const davi = await posse("geral", K.pastor, "AREA", area, M.davi);
  const natan = await posse("geral", K.pastor, "AREA", outra, M.natan);
  const ivan = await posse("local", K.vice, "CONGREGACAO", vn, M.ivan);
  ok([abel, sergio, lia, davi, natan, ivan].every((x) => x && x.mandatoId), "o cenário (de mentira): três dirigentes, dois pastores de área e o vice de Vila Nova");

  const linhas = (v) => [...((v.body && v.body.areas) || []).flatMap((a) => a.linhas), ...(((v.body && v.body.pastores) || {}).linhas || [])];
  const linha = (v, lugarTipo, id) => linhas(v).find((l) => l.lugarTipo === lugarTipo && l.lugarId === id);
  const doAnoQueVem = (lugarTipo, lugarId, cargoId) => q(`SELECT MandatoId, MembroId, CONVERT(char(10), Inicio, 23) AS I, CONVERT(char(10), Fim, 23) AS F, PostoPor
    FROM EstruturaMandatos WHERE EscopoTipo = @t AND EscopoId = @l AND CargoId = @c AND Ano = @ano AND EncerradoEm IS NULL`, { t: lugarTipo, l: lugarId, c: cargoId, ano });

  console.log("== quem pode ==");
  const vArea = await VIRADA("area"), vLocal = await VIRADA("local");
  const mArea = await MARCAR(sergio.mandatoId, false, "area"), mLocal = await MARCAR(999999999, false, "local");
  const xArea = await MANDAR({ ano, mandatos: [abel.mandatoId] }, "area");
  ok([vArea, vLocal, mArea, mLocal, xArea].every((r) => r.status === 403 && r.body.mensagem === "A virada do ano, só a Secretaria Geral faz."),
    "a área e o local: o mesmo 403 (ler, marcar com o mandato que existe e o que não existe, mandar)", [vArea, mLocal, xArea].map(resumo).join(" | "));

  console.log("== a leitura ==");
  let v = await VIRADA();
  ok(v.status === 200 && v.body.ano === ano && v.body.deAno === deAno, "a Geral lê a virada para o ano que vem", resumo(v));
  const gArea = (v.body.areas || []).find((a) => a.id === area);
  ok(gArea && gArea.linhas.map((l) => l.titulo).join(",") === `7 · ${VN},12 · ${MS},15 · ${BV}` && gArea.continuam === 2 && gArea.total === 3,
    "a Área E2E437: as três congregações pelo número; 2 de 3 continuam (Monte Sião sem dirigente)", JSON.stringify(gArea));
  const lVN = linha(v, "CONGREGACAO", vn), lMS = linha(v, "CONGREGACAO", ms), lDavi = linha(v, "AREA", area);
  ok(lVN && lVN.estado === "A_MANDAR" && lVN.sub === `Pr. Abel Nogueira E2E437 · continua em ${ano}` && lVN.marcada && lVN.podeMarcar && lVN.mandatoId === abel.mandatoId,
    "Vila Nova: o Pr. Abel continua em AAAA, com a marca", JSON.stringify(lVN));
  ok(lMS && lMS.estado === "SEM_NINGUEM" && lMS.sub === "sem dirigente" && lMS.porONovo && lMS.porONovo.inicio === `${ano}-01-01` && lMS.porONovo.cargoId === K.dir,
    "Monte Sião sem dirigente: o Pôr o novo, a partir de 01/01 do ano que vem", JSON.stringify(lMS));
  ok(lDavi && lDavi.titulo === AREA && lDavi.sub === `Pr. Davi Teixeira E2E437 · continua em ${ano}`, "o pastor da Área E2E437 continua", JSON.stringify(lDavi));
  ok(!linhas(v).some((l) => l.mandatoId === ivan.mandatoId), "a diretoria da congregação (o vice) não entra na virada");

  console.log("== a marca ==");
  const m1 = await MARCAR(sergio.mandatoId, false);
  v = await VIRADA();
  const lBV = linha(v, "CONGREGACAO", bv);
  ok(m1.status === 200 && lBV.estado === "NAO_CONTINUA" && lBV.sub === "Pb. Sérgio Alves E2E437 não continua · sai em 31/12" && !lBV.marcada
    && lBV.porONovo && lBV.porONovo.lugarId === bv, "Bela Vista: o Pb. Sérgio não continua · sai em 31/12, com o Pôr o novo", `${resumo(m1)} | ${JSON.stringify(lBV)}`);
  const naoCont = await escalar("SELECT CAST(NaoContinua AS INT) FROM EstruturaMandatos WHERE MandatoId = @m", { m: sergio.mandatoId });
  const trilha = await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaMandatos' AND RegistroId = @m AND Acao = N'UPDATE' AND DadosDepois LIKE N'%naoContinua%'`,
    { m: sergio.mandatoId });
  ok(naoCont === 1 && trilha === 1, "a marca fica guardada (NaoContinua) e vai para a trilha", `${naoCont} ${trilha}`);
  await MARCAR(sergio.mandatoId, true);
  const volta = linha(await VIRADA(), "CONGREGACAO", bv);
  await MARCAR(sergio.mandatoId, false);
  ok(volta.estado === "A_MANDAR", "a marca volta (continua de novo) e sai de novo", JSON.stringify(volta));
  const lixo = [await R("geral", "POST", "virada", "abc", { continua: false }), await MARCAR(sergio.mandatoId, "não")];
  const naoE = [await MARCAR(ivan.mandatoId, false), await MARCAR(999999999, false)];
  ok(lixo.every((r) => r.status === 400) && naoE.every((r) => r.status === 404 && r.body.mensagem === "Cargo não encontrado."),
    "o lixo: 400; o vice (não é da virada) e o que não existe: o mesmo 404", [...lixo, ...naoE].map(resumo).join(" | "));

  console.log("== Mandar os termos ==");
  const errados = [await MANDAR({ ano: deAno, mandatos: [abel.mandatoId] }), await MANDAR({ ano, mandatos: [] }),
    await MANDAR({ ano, mandatos: [abel.mandatoId, abel.mandatoId] })];
  const comQuemSai = await MANDAR({ ano, mandatos: [abel.mandatoId, sergio.mandatoId] });
  const comVice = await MANDAR({ ano, mandatos: [abel.mandatoId, ivan.mandatoId] });
  const nadaAinda = (await doAnoQueVem("CONGREGACAO", vn, K.dir)).length;
  ok(errados.every((r) => r.status === 400) && comQuemSai.status === 409 && /A lista mudou/.test(comQuemSai.body.mensagem) && comVice.status === 409 && nadaAinda === 0,
    "o ano errado e a lista vazia ou repetida: 400; com quem não continua ou com o vice: 409, e nada é gravado", [...errados, comQuemSai, comVice].map(resumo).join(" | "));
  const lote = await MANDAR({ ano, mandatos: [abel.mandatoId, lia.mandatoId, davi.mandatoId] });
  ok(lote.status === 201 && lote.body.mandados === 3 && lote.body.dirigentes === 2 && lote.body.pastores === 1, "o lote: 3 termos (2 dirigentes e 1 pastor)", resumo(lote));
  const novoAbel = (await doAnoQueVem("CONGREGACAO", vn, K.dir))[0];
  const novoDavi = (await doAnoQueVem("AREA", area, K.pastor))[0];
  ok(novoAbel && novoAbel.MembroId === M.abel && novoAbel.I === `${ano}-01-01` && novoAbel.F === `${ano}-12-31` && novoAbel.PostoPor === M.samuel
    && novoDavi && novoDavi.MembroId === M.davi, "o mandato do ano que vem: a mesma pessoa, de 01/01 a 31/12, posto pela Geral", JSON.stringify([novoAbel, novoDavi]));
  const termos = await q(`SELECT t.Ano, CASE WHEN t.AceitoEm IS NULL THEN 0 ELSE 1 END AS Aceito FROM EstruturaTermos t WHERE t.MandatoId IN (@a, @d)`,
    { a: novoAbel.MandatoId, d: novoDavi.MandatoId });
  ok(termos.length === 2 && termos.every((t) => Number(t.Ano) === ano && t.Aceito === 0), "o termo de posse do ano que vem, pendente, de cada um", JSON.stringify(termos));
  const atualAbel = await escalar("SELECT CASE WHEN EncerradoEm IS NULL THEN 1 ELSE 0 END FROM EstruturaMandatos WHERE MandatoId = @m", { m: abel.mandatoId });
  ok(atualAbel === 1, "o mandato de agora do Abel continua aberto até 31/12");
  v = await VIRADA();
  const lVN2 = linha(v, "CONGREGACAO", vn);
  ok(lVN2.estado === "MANDADO" && lVN2.sub === `Pr. Abel Nogueira E2E437 · continua em ${ano} · termo mandado` && lVN2.marcada && !lVN2.podeMarcar,
    "Vila Nova depois do lote: continua, termo mandado, a marca não muda mais", JSON.stringify(lVN2));
  const marcarDepois = await MARCAR(abel.mandatoId, false);
  const deNovo = await MANDAR({ ano, mandatos: [abel.mandatoId] });
  ok(marcarDepois.status === 409 && deNovo.status === 409 && (await doAnoQueVem("CONGREGACAO", vn, K.dir)).length === 1,
    "depois do lote: tirar a marca é 409; mandar de novo é 409 e não duplica", `${resumo(marcarDepois)} | ${resumo(deNovo)}`);
  const trilhaLote = await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaMandatos' AND Acao = N'INSERT' AND DadosDepois LIKE @p`,
    { p: `%"virada":${ano}%${novoAbel.MandatoId}%` });
  ok(trilhaLote === 1, "o lote vai para a trilha, com de onde veio cada mandato", String(trilhaLote));

  console.log("== Pôr o novo ==");
  const helio = await posse("geral", K.dir, "CONGREGACAO", bv, M.helio, `${ano}-01-01`);
  v = await VIRADA();
  const lBV2 = linha(v, "CONGREGACAO", bv);
  ok(helio && helio.mandatoId && lBV2.estado === "NOVO_POSTO" && lBV2.sub === "Pb. Sérgio Alves E2E437 sai em 31/12 · o novo: Ev. Hélio Martins E2E437" && !lBV2.porONovo,
    "Bela Vista: o novo de AAAA posto (a partir de 01/01); a linha diz quem", JSON.stringify(lBV2));
  const sergioAinda = await escalar("SELECT CASE WHEN EncerradoEm IS NULL THEN 1 ELSE 0 END FROM EstruturaMandatos WHERE MandatoId = @m", { m: sergio.mandatoId });
  const marcarBV = await MARCAR(sergio.mandatoId, true);
  ok(sergioAinda === 1 && marcarBV.status === 409, "o Pb. Sérgio continua no cargo até 31/12; a marca dele não muda mais", resumo(marcarBV));

  console.log("== dois Mandar ao mesmo tempo ==");
  const mandar = { handler: "estrutura", acao: "virada", metodo: "POST", corpo: { ano, mandatos: [natan.mandatoId] },
    token: { tipo: "GERAL", membroId: M.samuel, permissoes: ["estrutura"] } };
  const [x1, x2] = await disparar([mandar, mandar]);
  const st = [x1.status, x2.status].sort();
  const deNatan = (await doAnoQueVem("AREA", outra, K.pastor)).length;
  ok(st[0] === 201 && st[1] === 409 && deNatan === 1, "dois Mandar ao mesmo tempo (dois processos, duas conexões): um vale (201), o outro 409; um mandato só",
    `${JSON.stringify(x1)} | ${JSON.stringify(x2)} | ${deNatan}`);
}

principal().then(() => L.fim("e2e-437 (a Estrutura: a virada do ano da Geral)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
