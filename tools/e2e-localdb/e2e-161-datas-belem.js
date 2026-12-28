// e2e-161-datas-belem.js — o dia de Belém nos pontos da #161, contra o SQL Server de verdade. Base: cenario-prod-membros
// (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-161-datas-belem.js`); sem migração. O roteiro anda pelo relógio (relogio.js: o Node e o banco
// no mesmo instante) na noite de 31/12/2027, só com dados de mentira. Cobre:
//   1. o menor da crise (criseSegurancaDb.liderancaAtiva, quem recebe o aviso da crise): quem faz 18 anos em 01/01/2028 ainda é menor às 21h00 e às
//      23h59 de 31/12 (já 01/01 em UTC) e não recebe o aviso; à 00h00 de 01/01 já recebe. Quem é adulto recebe sempre;
//   2. o mandato (GestaoAssentos, pelas rotas da tela): a cadeira criada às 21h de 31/12 sem data começa em 31/12 e, com 12 meses, termina em
//      31/12/2028 (no dia UTC seria 01/01/2028 e 01/01/2029); o mandato que termina em 31/12 ainda vale às 23h59 e vence à 00h00; a cadeira
//      encerrada às 23h59 de 31/12 fecha em 31/12.
//   3. a conta de Belém dentro do SQL (diaBrasiliaSql);
//   4. quem lê a cadeira (comissoes.js e afmDb.js): o mandato que termina em 31/12 conta até as 23h59 de Belém e sai à 00h00;
//   5. o mesmo na composição da CLI e no universo do órgão (universo.js, a #167): quem entra na reunião e no quórum.
process.env.AUTH_SECRET = "segredo-do-roteiro-datas-belem-161-" + "x".repeat(24);
const RELOGIO = require("./relogio");   // antes do lib.js: o relógio do Node e o do banco andam juntos
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path, API } = L;
const { chamarRota } = require("./lib-afm");
const { hojeBrasilia } = require(path.join(API, "shared/dataBrasilia.js"));

const BASE_ID = 3161000;
const ID = { geral: BASE_ID + 1, adulto: BASE_ID + 2, quaseAdulto: BASE_ID + 3, obreiro: BASE_ID + 4, conselheiro: BASE_ID + 5 };
const MEIO_DIA = "2027-12-31T15:00:00Z";      // 12h00 de 31/12 em Belém
const AS_21H = "2028-01-01T00:00:00Z";        // 21h00 de 31/12 em Belém (01/01 em UTC)
const AS_23H59 = "2028-01-01T02:59:00Z";      // 23h59 de 31/12 em Belém
const A_MEIA_NOITE = "2028-01-01T03:00:00Z";  // 00h00 de 01/01 em Belém
const resumo = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 180)}`;

async function principal() {
  RELOGIO.fixar(MEIO_DIA);
  await obterPool();
  ok(hojeBrasilia() === "2027-12-31", "o roteiro começa ao meio-dia de 31/12/2027 em Belém", hojeBrasilia());

  console.log("== o cenário: a congregação, um líder adulto, um líder que faz 18 anos em 01/01/2028 e dois obreiros para as cadeiras ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Datas E2E161'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (N'Congregação Datas E2E161', @a, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area }))[0].id;
  const pessoa = (id, nome, nascimento) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
    VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', @d, '2020-08-15', 'M')`, { id, n: nome, c: cong, d: nascimento });
  await pessoa(ID.geral, "Geral Das Cadeiras E2E161", "1975-03-10");
  await pessoa(ID.adulto, "Líder Adulto E2E161", "1980-06-21");
  await pessoa(ID.quaseAdulto, "Líder Que Faz Dezoito E2E161", "2010-01-01");
  await pessoa(ID.obreiro, "Obreiro Da Cadeira Nova E2E161", "1979-04-21");
  await pessoa(ID.conselheiro, "Conselheiro Do Mandato E2E161", "1971-09-02");
  const papel = await escalar("SELECT TOP 1 PapelId FROM Papeis WHERE Nivel = 'CONGREGACAO' ORDER BY PapelId");
  ok(!!papel, "há um papel de congregação na base para a liderança do roteiro", papel);
  for (const m of [ID.adulto, ID.quaseAdulto]) {
    await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, 'CONGREGACAO', @c)", { m, p: papel, c: cong });
  }

  console.log("== 1. o menor da crise: quem faz 18 anos à 00h00 de 01/01 ainda é menor às 21h00 e às 23h59 de 31/12 ==");
  const crise = require(path.join(API, "shared/criseSegurancaDb.js"));
  const avisados = async () => (await crise.liderancaAtiva(await obterPool())).map((p) => Number(p.MembroId));
  for (const [hora, iso, adulto] of [["12h00 de 31/12", MEIO_DIA, false], ["21h00 de 31/12", AS_21H, false], ["23h59 de 31/12", AS_23H59, false], ["00h00 de 01/01", A_MEIA_NOITE, true]]) {
    RELOGIO.fixar(iso);
    const lista = await avisados();
    ok(lista.includes(ID.adulto), `${hora}: o líder adulto recebe o aviso da crise`);
    ok(lista.includes(ID.quaseAdulto) === adulto, `${hora}: quem faz 18 anos em 01/01 ${adulto ? "já recebe" : "ainda não recebe"} o aviso (${adulto ? "fez 18" : "ainda é menor"} no dia de Belém)`);
  }

  console.log("== 2. o mandato: o início, o fim e o vencimento no dia de Belém ==");
  const geral = () => L.GERAL(ID.geral, ["pessoas"]);
  const cli = await escalar("SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = N'CLI'");
  ok(!!cli, "a base tem o órgão CLI", cli);
  const datas = (membroId) => q(`SELECT AssentoId, CONVERT(char(10), DataInicio, 23) AS Inicio, CONVERT(char(10), DataTerminoPrevisao, 23) AS Termino,
    CONVERT(char(10), DataFim, 23) AS Fim FROM Assentos WHERE MembroId = @m`, { m: membroId });

  RELOGIO.fixar(AS_21H);
  const nova = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: geral(), corpo: { membroId: ID.obreiro, orgaoId: cli, tipoAssento: "FUNCAO", cargoOuFuncao: "Membro", duracaoMeses: 12 } });
  const [cadeiraNova] = await datas(ID.obreiro);
  ok(nova.status === 201 && cadeiraNova && cadeiraNova.Inicio === "2027-12-31" && cadeiraNova.Termino === "2028-12-31",
    "a cadeira criada às 21h de 31/12, sem data, começa em 31/12/2027 e, com 12 meses, termina em 31/12/2028", `${resumo(nova)} ${JSON.stringify(cadeiraNova)}`);

  const antiga = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: geral(), corpo: { membroId: ID.conselheiro, orgaoId: cli, tipoAssento: "FUNCAO", cargoOuFuncao: "Membro", dataInicio: "2026-12-31", duracaoMeses: 12 } });
  const [cadeiraAntiga] = await datas(ID.conselheiro);
  ok(antiga.status === 201 && cadeiraAntiga && cadeiraAntiga.Termino === "2027-12-31", "o mandato de 12 meses começado em 31/12/2026 termina em 31/12/2027", `${resumo(antiga)} ${JSON.stringify(cadeiraAntiga)}`);
  const situacao = async () => {
    const r = await chamarRota("GestaoAssentos/index.js", { metodo: "GET", token: geral(), query: { membroId: ID.conselheiro } });
    return ((r.body || [])[0] || {}).situacaoEfetiva;
  };
  for (const [hora, iso, esperado] of [["21h00 de 31/12", AS_21H, "ATIVA"], ["23h59 de 31/12", AS_23H59, "ATIVA"], ["00h00 de 01/01", A_MEIA_NOITE, "MANDATO_VENCIDO"]]) {
    RELOGIO.fixar(iso);
    const s = await situacao();
    ok(s === esperado, `${hora}: o mandato que termina em 31/12 ${esperado === "ATIVA" ? "ainda vale" : "venceu"}`, s);
  }

  RELOGIO.fixar(AS_23H59);
  const encerrou = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: geral(), binding: { id: String(cadeiraNova.AssentoId), acao: "encerrar" }, corpo: { motivoEncerramento: "Fim de mentira E2E161" } });
  const [fechada] = await datas(ID.obreiro);
  ok(encerrou.body && encerrou.body.sucesso === true && fechada.Fim === "2027-12-31", "a cadeira encerrada às 23h59 de 31/12 fecha em 31/12/2027 (não 01/01)", `${resumo(encerrou)} ${JSON.stringify(fechada)}`);

  console.log("== 3. a conta de Belém dentro do SQL (diaBrasiliaSql): o carimbo gravado em UTC às 21h00, às 23h59 e à 00h00 ==");
  const { diaBrasiliaSql } = require(path.join(API, "shared/dataBrasilia.js"));
  for (const [hora, iso, dia] of [["21h00 de 31/12", AS_21H, "2027-12-31"], ["23h59 de 31/12", AS_23H59, "2027-12-31"], ["00h00 de 01/01", A_MEIA_NOITE, "2028-01-01"]]) {
    const [r] = await q(`SELECT ${diaBrasiliaSql("x.Em")} AS Texto, CASE WHEN CAST(${diaBrasiliaSql("x.Em")} AS DATE) = CAST(@d AS DATE) THEN 1 ELSE 0 END AS Igual
      FROM (SELECT CAST(@em AS DATETIME2) AS Em) x`, { em: iso.replace("Z", ""), d: dia });
    ok(r && r.Texto === dia && Number(r.Igual) === 1, `${hora}: o dia de Belém do carimbo é ${dia}, como texto (a linha do tempo) e como data (o seminário)`, JSON.stringify(r));
  }

  console.log("== 4. quem lê a cadeira (a Comissão de Ética e os caminhos na CLI): o mandato que termina em 31/12 conta até as 23h59 e sai à 00h00 ==");
  // o M-1 do portão de 15/12: comissoes.js e afmDb.js contavam o fim do mandato no dia UTC (às 21h de 31/12 já "venceu"), e a tela das cadeiras, no
  // dia de Belém
  const comissoes = require(path.join(API, "shared/comissoes.js"));
  const afm = require(path.join(API, "shared/afmDb.js"));
  const cei = await escalar("SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = N'CEI'");
  ok(!!cei, "a base tem o órgão CEI", cei);
  RELOGIO.fixar(AS_21H);
  const naCei = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: geral(), corpo: { membroId: ID.conselheiro, orgaoId: cei, tipoAssento: "FUNCAO", cargoOuFuncao: "TITULAR_1", dataInicio: "2026-12-31", duracaoMeses: 12 } });
  ok(naCei.status === 201, "o conselheiro ganha também uma cadeira no CEI, de 31/12/2026 a 31/12/2027", resumo(naCei));
  const pool = await obterPool();
  for (const [hora, iso, conta] of [["21h00 de 31/12", AS_21H, true], ["23h59 de 31/12", AS_23H59, true], ["00h00 de 01/01", A_MEIA_NOITE, false]]) {
    RELOGIO.fixar(iso);
    const cep = (await comissoes.composicaoCEP(pool)).map((x) => Number(x.membroId));
    ok(cep.includes(ID.conselheiro) === conta, `${hora}: na Comissão de Ética (comissoes.js) o mandato do CEI ${conta ? "ainda conta" : "já não conta"}`, cep.length);
    const caminhos = (await afm.caminhosNaCLI(pool, ID.conselheiro)).filter((c) => c.via === "ASSENTO").map((c) => c.orgaoSigla).sort();
    const esperado = conta ? ["CEI", "CLI"] : [];
    ok(JSON.stringify(caminhos) === JSON.stringify(esperado), `${hora}: nos caminhos da CLI (afmDb.js) as cadeiras ${conta ? "ainda contam" : "já não contam"}`, caminhos);
  }

  console.log("== 5. a composição da CLI e o universo do órgão (universo.js): o mandato que termina em 31/12 conta até as 23h59 e sai à 00h00 ==");
  // o M-4 da reconferência da #161: os dois liam a cadeira no dia UTC. O líder adulto ganha uma cadeira no CEI que continua em 2028: sem nenhuma
  // cadeira valendo, o universo do órgão seria a igreja inteira, e a prova não diria nada
  const universo = require(path.join(API, "shared/universo.js"));
  RELOGIO.fixar(AS_21H);
  const fica = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: geral(), corpo: { membroId: ID.adulto, orgaoId: cei, tipoAssento: "FUNCAO", cargoOuFuncao: "TITULAR_2", dataInicio: "2026-12-31", duracaoMeses: 24 } });
  ok(fica.status === 201, "o líder adulto ganha uma cadeira no CEI até 31/12/2028", resumo(fica));
  for (const [hora, iso, conta] of [["12h00 de 31/12", MEIO_DIA, true], ["21h00 de 31/12", AS_21H, true], ["23h59 de 31/12", AS_23H59, true], ["00h00 de 01/01", A_MEIA_NOITE, false]]) {
    RELOGIO.fixar(iso);
    const naCli = (await universo.composicaoCLI(pool, cli)).map((m) => Number(m.membroId));
    ok(naCli.includes(ID.conselheiro) === conta, `${hora}: na composição da CLI o mandato ${conta ? "ainda conta" : "já não conta"}`, naCli.length);
    ok(naCli.includes(ID.adulto), `${hora}: quem tem a cadeira até 2028 continua na CLI`);
    const doCei = (await universo.universoDoOrgao(pool, { orgaoId: cei, sigla: "CEI" })).map((m) => Number(m.membroId)).filter((m) => m > BASE_ID && m < BASE_ID + 100).sort();
    ok(JSON.stringify(doCei) === JSON.stringify(conta ? [ID.adulto, ID.conselheiro] : [ID.adulto]), `${hora}: no universo do CEI ${conta ? "os dois" : "só quem continua"}`, doCei);
  }
}

principal().then(() => fim("e2e-161 (o dia de Belém no menor da crise e no mandato)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
