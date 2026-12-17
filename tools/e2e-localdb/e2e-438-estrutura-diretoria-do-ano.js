// e2e-438-estrutura-diretoria-do-ano.js — a Estrutura (FASE 10, módulo 3): A DIRETORIA DE JANEIRO (r33-posse "janeiro"), contra o SQL Server de verdade.
// Só dados de mentira (nomes inventados). O roteiro monta, no ano de hoje, o começo do ano do desenho: a diretoria do ano passado venceu em 31/12; o
// dirigente foi renovado pela Geral (o mandato deste ano desde 01/01, o termo aceito em dezembro); a secretária e o tesoureiro foram postos hoje (ela
// esperando o aceite, ele já aceitou); o vice, o 2º secretário e o 2º tesoureiro estão vagos desde 01/01. Prova:
//  - quem abre: o local da congregação e a Geral; a congregação de fora e a que não existe dão o mesmo 404; a área, só quem a alcança inteira;
//  - a lista: a ordem, os textos de cada linha ("renovado pela Geral · aceito em 18/12", "posta hoje · esperando o aceite dela", "posto hoje · aceitou às
//    ...", "vago desde 01/01"), o "valendo" e o "termo pendente", os vagos, o "Você continua" só para o dirigente renovado, o exemplo do tesoureiro;
//  - o "Preencher ›" é o mesmo da ficha (quem pode pôr aquele cargo); pôr o vice pela rota de sempre faz a linha virar "posto hoje · esperando o aceite";
//  - a diretoria da área (?tipo=area): o pastor renovado e o secretário da área vago;
//  - o lixo (o id, o tipo) para antes do banco.
// Roda sobre a base cenario-435: `BASE=cenario-435 bash rodar.sh roteiro e2e-438-estrutura-diretoria-do-ano.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-da-diretoria-do-ano-" + "x".repeat(26);
const L = require("./lib");
const { ok, q, escalar } = L;
const { chamarRota } = require("./lib-afm");
const regrasDoTermo = require("../../api/shared/estruturaTermo");

const VN = "Vila Nova E2E438", MS = "Monte Sião E2E438", AREA = "Área E2E438";
const M = { abel: 997801, debora: 997802, marcos: 997803, ivan: 997804, paulo: 997805, sueli: 997806, davi: 997807, elias: 997808, otavio: 997809, lia: 997810, samuel: 997811 };
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 600)}`;
const TOKENS = {
  geral: () => L.GERAL(M.samuel, ["estrutura"]),
  dirigente: () => L.LIDER(M.abel, ["estrutura"], [VN]),
  secretaria: () => L.LIDER(M.debora, ["estrutura"], [VN]),
  deFora: () => L.LIDER(M.lia, ["estrutura"], [MS]),
  pastor: () => L.LIDER(M.davi, ["estrutura"], [VN, MS], "AREA"),
  semEstrutura: () => L.LIDER(M.abel, ["financeiro"], [VN])
};
const ANO_DO = (quem, id, query) => chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "diretoria-do-ano", ...(id !== undefined ? { id: String(id) } : {}) },
  token: TOKENS[quem](), ...(query ? { query } : {}) });

async function principal() {
  await L.obterPool();
  const hoje = L.hojeBr();
  const ano = Number(hoje.slice(0, 4));
  const antes = ano - 1;

  // o cenário: a Área E2E438 com Vila Nova (7) e Monte Sião (12)
  await q(`DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 997801 AND 997899);
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997801 AND 997899;
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997801 AND 997899;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E438%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E438%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (@a, 1)`, { a: AREA });
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: AREA });
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 7), (@ms, 1, @a, 12)`, { vn: VN, ms: MS, a: area });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: VN });
  const ms = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: MS });
  for (const [id, nome, c, sexo, titulo] of [[M.abel, "Abel Nogueira E2E438", vn, "M", "PASTOR"], [M.debora, "Débora Lima E2E438", vn, "F", null],
    [M.marcos, "Marcos Vieira E2E438", vn, "M", null], [M.ivan, "Ivan Castro E2E438", vn, "M", "PRESBITERO"], [M.paulo, "Paulo Mendes E2E438", vn, "M", null],
    [M.sueli, "Sueli Rocha E2E438", vn, "F", null], [M.davi, "Davi Teixeira E2E438", vn, "M", "PASTOR"], [M.elias, "Elias Prado E2E438", ms, "M", null],
    [M.otavio, "Otávio Lima E2E438", vn, "M", "DIACONO"], [M.lia, "Lia Moura E2E438", ms, "F", "EVANGELISTA"], [M.samuel, "Samuel Araújo E2E438", vn, "M", "PASTOR"]]) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial)
             VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1975-01-01', '2011-03-02', @t)`, { id, n: nome, c, s: sexo, t: titulo });
  }
  const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { dir: await cargo("CONGREGACAO", "Dirigente"), vice: await cargo("CONGREGACAO", "Vice-dirigente"), sec: await cargo("CONGREGACAO", "Secretário"),
    tes: await cargo("CONGREGACAO", "Tesoureiro"), pastor: await cargo("AREA", "Pastor de área"), secArea: await cargo("AREA", "Secretário da área") };
  const mandato = async (cargoId, pos, tipo, lugar, membroId, ini, fim, postoEm = null) => escalar(`
    INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, PostoEm) OUTPUT INSERTED.MandatoId
    VALUES (@c, @p, @t, @l, @m, @ini, @fim, COALESCE(@posto, SYSUTCDATETIME()))`, { c: cargoId, p: pos, t: tipo, l: lugar, m: membroId, ini, fim, posto: postoEm });
  let cod = 0;
  const termo = async (mandatoId, aceitoEm) => {
    cod += 1;
    const texto = `Termo de posse de mentira E2E438 ${mandatoId}`;
    await q(`INSERT INTO EstruturaTermos (MandatoId, Ano, Codigo, AceitoEm, AceitoComo, Texto, Resumo)
      VALUES (@m, @ano, @cod, ${aceitoEm && aceitoEm !== "agora" ? "CAST(@aceito AS DATETIME2(0)), N'PESSOA', @texto, @resumo" : "NULL, NULL, NULL, NULL"})`,
    { m: mandatoId, ano, cod: `E2E438${String(cod).padStart(5, "0")}`, aceito: aceitoEm === "agora" ? null : aceitoEm, texto, resumo: regrasDoTermo.resumo(texto) });
    if (aceitoEm === "agora") await q("UPDATE EstruturaTermos SET AceitoEm = SYSUTCDATETIME(), AceitoComo = N'PESSOA', Texto = @texto, Resumo = @resumo WHERE MandatoId = @m",
      { m: mandatoId, texto, resumo: regrasDoTermo.resumo(texto) });
  };
  // o ano passado (venceu em 31/12)
  const ini0 = `${antes}-01-01`, fim0 = `${antes}-12-31`;
  for (const [c, p, t, l, m] of [[K.dir, 1, "CONGREGACAO", vn, M.abel], [K.vice, 1, "CONGREGACAO", vn, M.ivan], [K.sec, 1, "CONGREGACAO", vn, M.debora],
    [K.sec, 2, "CONGREGACAO", vn, M.paulo], [K.tes, 1, "CONGREGACAO", vn, M.marcos], [K.tes, 2, "CONGREGACAO", vn, M.sueli],
    [K.pastor, 1, "AREA", area, M.davi], [K.secArea, 1, "AREA", area, M.elias]]) await mandato(c, p, t, l, m, ini0, fim0, `${antes}-01-02T12:00:00`);
  // este ano: o dirigente e o pastor renovados pela Geral (desde 01/01, postos em dezembro; o termo do dirigente aceito em 18/12 às 11h, horário de Brasília)
  const abel = await mandato(K.dir, 1, "CONGREGACAO", vn, M.abel, `${ano}-01-01`, `${ano}-12-31`, `${antes}-12-10T15:00:00`);
  await termo(abel, `${antes}-12-18T14:00:00`);
  const davi = await mandato(K.pastor, 1, "AREA", area, M.davi, `${ano}-01-01`, `${ano}-12-31`, `${antes}-12-10T15:00:00`);
  await termo(davi, null);
  // postos hoje: a Débora (esperando o aceite) e o Marcos (já aceitou)
  const debora = await mandato(K.sec, 1, "CONGREGACAO", vn, M.debora, hoje, `${ano}-12-31`);
  await termo(debora, null);
  const marcos = await mandato(K.tes, 1, "CONGREGACAO", vn, M.marcos, hoje, `${ano}-12-31`);
  await termo(marcos, "agora");
  // Monte Sião: a Lia, dirigente posta hoje (não renovada)
  await mandato(K.dir, 1, "CONGREGACAO", ms, M.lia, hoje, `${ano}-12-31`);
  const horaDoAceite = await escalar(`SELECT CONCAT(DATEPART(HOUR, DATEADD(HOUR, -3, AceitoEm)), N'h', RIGHT(N'0' + CONVERT(NVARCHAR(2), DATEPART(MINUTE, AceitoEm)), 2))
    FROM EstruturaTermos WHERE MandatoId = @m`, { m: marcos });
  ok(!!abel && !!davi && !!debora && !!marcos, "o cenário (de mentira): a diretoria do ano passado vencida, o dirigente e o pastor renovados, dois postos hoje");

  console.log("== quem abre ==");
  const semPerm = await ANO_DO("semEstrutura", vn);
  const daSec = await ANO_DO("secretaria", vn);
  const daGeral = await ANO_DO("geral", vn);
  const deFora = await ANO_DO("dirigente", ms);
  const naoExiste = await ANO_DO("dirigente", 999999999);
  ok(semPerm.status === 403, "sem a Estrutura: 403", resumo(semPerm));
  ok(daSec.status === 200 && daGeral.status === 200, "o local da congregação e a Geral abrem a diretoria do ano", `${resumo(daSec)} | ${daGeral.status}`);
  ok(deFora.status === 404 && naoExiste.status === 404 && JSON.stringify(deFora.body) === JSON.stringify(naoExiste.body)
    && deFora.body.mensagem === "Congregação não encontrada.", "a congregação de fora e a que não existe: o mesmo 404", `${resumo(deFora)} | ${resumo(naoExiste)}`);
  const areaDoLocal = await ANO_DO("dirigente", area, { tipo: "area" });
  ok(areaDoLocal.status === 404 && areaDoLocal.body.mensagem === "Área não encontrada.", "o local não abre a diretoria da área (não a alcança inteira): 404", resumo(areaDoLocal));

  console.log("== a lista, como no desenho ==");
  const r = await ANO_DO("dirigente", vn);
  const d = r.body || {};
  const L1 = (rotulo) => (d.linhas || []).find((l) => l.rotulo === rotulo) || {};
  ok(r.status === 200 && d.ano === ano && d.deAno === antes && d.hoje === hoje && d.lugar && d.lugar.id === vn && d.lugar.nome === VN && d.lugar.tipo === "CONGREGACAO",
    "o ano, o ano que passou, o hoje e o lugar", resumo(r));
  ok((d.linhas || []).map((l) => l.rotulo).join(",") === "Dirigente,Vice-dirigente,1º secretário,2º secretário,1º tesoureiro,2º tesoureiro",
    "a ordem da lista fixa (o 1º e o 2º do mesmo cargo)", JSON.stringify((d.linhas || []).map((l) => l.rotulo)));
  ok(L1("Dirigente").estado === "VALENDO" && L1("Dirigente").titulo === "Dirigente · Pr. Abel Nogueira E2E438" && L1("Dirigente").sub === "renovado pela Geral · aceito em 18/12",
    "o dirigente: 'renovado pela Geral · aceito em 18/12', valendo", JSON.stringify(L1("Dirigente")));
  ok(L1("1º secretário").estado === "TERMO" && L1("1º secretário").sub === "posta hoje · esperando o aceite dela",
    "a secretária posta hoje: 'esperando o aceite dela', termo pendente", JSON.stringify(L1("1º secretário")));
  ok(L1("1º tesoureiro").estado === "VALENDO" && L1("1º tesoureiro").sub === `posto hoje · aceitou às ${horaDoAceite}`,
    "o tesoureiro posto hoje e que aceitou: a hora do aceite em Brasília", `${JSON.stringify(L1("1º tesoureiro"))} (esperado ${horaDoAceite})`);
  ok(["Vice-dirigente", "2º secretário", "2º tesoureiro"].every((x) => L1(x).estado === "VAGO" && L1(x).titulo === `${x}: vago` && L1(x).sub === "vago desde 01/01"),
    "os três vagos desde 01/01 (o mandato do ano passado venceu)", JSON.stringify(["Vice-dirigente", "2º secretário", "2º tesoureiro"].map(L1)));
  ok(d.vagos === 3 && d.total === 6 && d.tesoureiroVago === "2º tesoureiro", "3 de 6 vagos; o exemplo do aviso é o 2º tesoureiro", JSON.stringify({ v: d.vagos, t: d.total, x: d.tesoureiroVago }));
  ok(d.voceRenovado === true && daSec.body.voceRenovado === false && daGeral.body.voceRenovado === false,
    "'Você continua, porque a Geral renovou' só para o dirigente renovado (a secretária e a Geral, não)");
  const deMs = await ANO_DO("deFora", ms);
  ok(deMs.status === 200 && deMs.body.linhas[0].sub === "posta hoje" && deMs.body.linhas[0].estado === "VALENDO" && deMs.body.voceRenovado === false,
    "a dirigente posta hoje, sem termo e sem o ano passado: 'posta hoje', valendo, sem o 'renovado'", resumo(deMs));

  console.log("== o Preencher, o mesmo da ficha ==");
  const ficha = await chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "congregacoes", id: String(vn) }, token: TOKENS.dirigente() });
  const daFicha = new Map(((ficha.body && ficha.body.diretoria && ficha.body.diretoria.linhas) || []).filter((l) => l.vago).map((l) => [`${l.cargoId}-${l.posicao}`, !!l.podePreencher]));
  const vagosAqui = (d.linhas || []).filter((l) => l.estado === "VAGO");
  ok(vagosAqui.length === 3 && vagosAqui.every((l) => l.podePreencher === true && daFicha.get(l.chave) === true),
    "o dirigente preenche os três vagos, como na ficha", JSON.stringify(vagosAqui.map((l) => [l.chave, l.podePreencher, daFicha.get(l.chave)])));
  const vice = vagosAqui.find((l) => l.rotulo === "Vice-dirigente");
  const posta = await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: TOKENS.dirigente(),
    corpo: { cargoId: vice.cargoId, posicao: vice.posicao, lugar: { tipo: "CONGREGACAO", id: vn }, membroId: M.otavio, inicio: hoje } });
  const depois = await ANO_DO("dirigente", vn);
  const viceDepois = ((depois.body && depois.body.linhas) || []).find((l) => l.rotulo === "Vice-dirigente") || {};
  ok(posta.status === 201 && viceDepois.estado === "TERMO" && viceDepois.titulo === "Vice-dirigente · Dc. Otávio Lima E2E438"
    && viceDepois.sub === "posto hoje · esperando o aceite dele" && depois.body.vagos === 2,
  "pôr o vice pela rota de sempre: a linha vira 'posto hoje · esperando o aceite dele' e sobram 2 vagos", `${resumo(posta)} | ${JSON.stringify(viceDepois)}`);

  console.log("== a diretoria da área ==");
  const a = await ANO_DO("pastor", area, { tipo: "area" });
  const pastor = ((a.body && a.body.linhas) || []).find((l) => l.rotulo === "Pastor de área") || {};
  const secArea = ((a.body && a.body.linhas) || []).find((l) => l.rotulo === "Secretário da área") || {};
  ok(a.status === 200 && a.body.lugar.tipo === "AREA" && a.body.lugar.nome === AREA && pastor.sub === "renovado pela Geral · esperando o aceite dele" && pastor.estado === "TERMO"
    && secArea.estado === "VAGO" && secArea.sub === "vago desde 01/01" && secArea.podePreencher === true && a.body.voceRenovado === true,
  "o pastor de área: renovado (esperando o aceite), o secretário da área vago com o Preencher", resumo(a));

  console.log("== o lixo para antes do banco ==");
  const lixos = [];
  for (const id of ["abc", "0", "-1", "7' OR 1=1", "99999999999"]) lixos.push((await ANO_DO("dirigente", id)).status);
  for (const tipo of ["geral", "AREA ", "<b>"]) lixos.push((await ANO_DO("dirigente", vn, { tipo })).status);
  ok(lixos.every((s) => s === 400), "o id e o tipo com lixo: 400", JSON.stringify(lixos));
}

principal().then(() => L.fim("e2e-438 (a Estrutura: a diretoria de janeiro)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
