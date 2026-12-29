// e2e-227-reunioes-pelos-cargos.js — a reunião da Diretoria e do Conselho Fiscal conta quem está no cargo pela Estrutura e quem tem a cadeira em Órgãos (#227),
// pelas rotas de verdade e contra o SQL Server de verdade. Base: cenario-prod passada pelo executor deste ramo (`BASE=cenario-242 bash rodar.sh roteiro
// e2e-227-reunioes-pelos-cargos.js`); sem migração. Só dados de mentira. O relógio (relogio.js) anda de 30/12/2026 a 01/01/2028. Cobre:
//   1. os nomes postos em 30/12 para começar em 01/01: até as 23h59 de 31/12 não contam e a reunião não abre; à 00h00 contam;
//   2. só na Estrutura, só em Órgãos, nos dois (uma vez), o que espera a confirmação e o que começa em 01/02 (não contam);
//   3. o quórum, a presença, as faltas e a minuta da ata das duas reuniões de janeiro; o suplente do Conselho nos dois caminhos da regra;
//   4. a votação do Conselho no Financeiro: os três titulares, dos dois lugares, e nunca o suplente;
//   5. quem sai do cargo sai da reunião na hora; o cargo que começa em 01/02; e, em 01/01/2028, com os mandatos vencidos, a reunião não abre.
process.env.AUTH_SECRET = "segredo-do-roteiro-das-reunioes-227-" + "x".repeat(28);
const RELOGIO = require("./relogio"); RELOGIO.fixar("2026-12-30T15:00:00Z");   // antes do lib.js: o relógio do Node e o do banco andam juntos
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path, API } = L;
const { chamarRota } = require("./lib-afm");
const A = (f) => require(path.join(API, f));
const universo = A("shared/universo.js");

const NOMES = ["adm", "pres", "sg", "tg", "vice", "sgEspera", "cf1", "cf2", "cf3", "suplE", "suplO", "comum"];
const M = Object.fromEntries(NOMES.map((k, i) => [k, 3227001 + i]));
const quais = (ids) => ids.map(Number).map((id) => NOMES.find((k) => M[k] === id) || id).sort().join();
const res = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 300)}`;
const SENHA = "senha-e2e227";
const ADM = () => L.GERAL(M.adm, ["estrutura", "permissoes", "pessoas", "reunioes", "cli", "assembleia"]);

async function principal() {
  const pool = await obterPool();
  console.log("== o cenário, em 30/12/2026 ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Reunião E2E227'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (N'Congregação Reunião E2E227', @a, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area }))[0].id;
  for (const k of NOMES) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
      VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1975-03-10', '2020-08-15', 'M')`, { id: M[k], n: `Pessoa ${k} E2E227`, c: cong });
  }
  await q(`UPDATE EstruturaMandatos SET EncerradoEm = Inicio, Motivo = N'SAIDA_DO_ROL' WHERE EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL;
    UPDATE Assentos SET DataFim = '2020-01-01' WHERE DataFim IS NULL; UPDATE Sessoes SET Status = 'ENCERRADA' WHERE Status = 'ABERTA'`);
  const orgao = (s) => escalar("SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = @s", { s });
  const DIR = { orgaoId: await orgao("DIRETORIA_EXECUTIVA"), sigla: "DIRETORIA_EXECUTIVA" }, CF = { orgaoId: await orgao("CONSELHO_FISCAL"), sigla: "CONSELHO_FISCAL" };

  const naEstrutura = async (cargo, k, inicio = "2027-01-01") => {
    const cargoId = await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'GERAL' AND Nome = @c AND Ativo = 1", { c: cargo });
    const r = await chamarRota("Estrutura/index.js", { metodo: "POST", token: ADM(), binding: { acao: "mandatos" }, corpo: { cargoId, posicao: 1, lugar: { tipo: "GLOBAL", id: null }, membroId: M[k], inicio } });
    ok(r.status === 201, `Estrutura: ${k}, ${cargo}, a partir de ${inicio}`, res(r));
    return escalar("SELECT MAX(MandatoId) FROM EstruturaMandatos WHERE MembroId = @m", { m: M[k] });
  };
  const emOrgaos = async (o, cadeira, k) => {
    const r = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: ADM(), corpo: { membroId: M[k], orgaoId: o.orgaoId, tipoAssento: "FUNCAO", cargoOuFuncao: cadeira, dataInicio: "2027-01-01", duracaoMeses: 12 } });
    ok(r.status === 201, `Órgãos: ${k}, ${cadeira}, a partir de 2027-01-01`, res(r));
  };
  // as telas não deixam pôr a mesma pessoa no mesmo cargo nos dois lugares: o caso (dado de antes) entra direto no banco
  const tambemEmOrgaos = (o, cadeira, k) => q("INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio, DataTerminoPrevisao) VALUES (@o, @m, 'FUNCAO', @c, '2027-01-01', '2027-12-31')", { o: o.orgaoId, m: M[k], c: cadeira });
  const mandatoPres = await naEstrutura("Presidente", "pres");
  await emOrgaos(DIR, "SECRETARIO_1", "sg");
  await naEstrutura("Tesoureiro Geral", "tg"); await tambemEmOrgaos(DIR, "TESOUREIRO_1", "tg");
  await naEstrutura("1º Vice-Presidente", "vice", "2027-02-01");
  await q("DELETE FROM EstruturaAcessosConfirmados WHERE MandatoId = @i", { i: await naEstrutura("2º Secretário Geral", "sgEspera") });
  await naEstrutura("1º Titular do Conselho Fiscal", "cf1");
  await emOrgaos(CF, "TITULAR_2", "cf2");
  await naEstrutura("3º Titular do Conselho Fiscal", "cf3"); await tambemEmOrgaos(CF, "TITULAR_3", "cf3");
  await naEstrutura("1º Suplente do Conselho Fiscal", "suplE");
  await emOrgaos(CF, "SUPLENTE_2", "suplO");

  const esperados = async (o, opcoes) => quais((await universo.universoDoOrgao(pool, o, opcoes)).map((m) => m.membroId));
  const abrir = (o) => chamarRota("AbrirReuniao/index.js", { metodo: "POST", token: ADM(), corpo: { orgaoId: o.orgaoId, descricao: "Reunião E2E227", senhaAcesso: `${SENHA}-${o.sigla}` } });
  const vem = (o, k) => chamarRota("RegistrarPresenca/index.js", { metodo: "POST", corpo: { matricula: M[k], senha: `${SENHA}-${o.sigla}` }, headers: { "x-forwarded-for": "10.2.2.7" } });
  const quorum = async (s) => { const { quorum: x } = (await chamarRota("ListarFrequencia/index.js", { token: ADM(), binding: { sessaoId: String(s) } })).body; return `${x.totalPresentes} de ${x.totalAtivos}, ${x.percentualPresenca}%`; };
  const encerrar = async (s) => {
    const r = await chamarRota("EncerrarReuniao/index.js", { metodo: "POST", token: ADM(), binding: { sessaoId: String(s) }, corpo: {} });
    ok(r.body && r.body.sucesso === true, "a reunião encerra", res(r));
    return quais((await q("SELECT MembroId FROM Presencas WHERE SessaoId = @s AND Presente = 0", { s })).map((x) => x.MembroId));
  };
  const reunioes = () => escalar("SELECT COUNT(*) FROM Sessoes");

  console.log("== 1 e 2. a virada: quem conta em cada órgão ==");
  for (const [hora, iso, virou] of [["12h00 de 31/12", "2026-12-31T15:00:00Z", false], ["21h00 de 31/12", "2027-01-01T00:00:00Z", false], ["23h59 de 31/12", "2027-01-01T02:59:00Z", false], ["00h00 de 01/01", "2027-01-01T03:00:00Z", true]]) {
    RELOGIO.fixar(iso);
    const d = await esperados(DIR), c = await esperados(CF);
    ok(d === (virou ? "pres,sg,tg" : ""), `${hora}: a Diretoria ${virou ? "tem o Presidente (Estrutura), o secretário (Órgãos) e o tesoureiro (nos dois, uma vez)" : "ainda não tem ninguém"}`, d);
    ok(c === (virou ? "cf1,cf2,cf3" : ""), `${hora}: o Conselho ${virou ? "tem os três titulares, sem os suplentes" : "ainda não tem ninguém"}`, c);
    if (iso.includes("T02:59")) for (const [o, texto] of [[DIR, /ninguém do órgão .* está no cargo hoje\. Veja no Painel da Estrutura/], [CF, /nenhum titular do órgão Conselho Fiscal está no cargo hoje\. Veja no Painel da Estrutura/]]) {
      const antes = await reunioes(), r = await abrir(o);
      ok(r.body.sucesso === false && texto.test(r.body.mensagem) && (await reunioes()) === antes, `${hora}: ${o.sigla} não abre reunião, e a mensagem diz onde pôr os nomes`, res(r));
      if (r.body.sessaoId) await q("UPDATE Sessoes SET Status = 'ENCERRADA' WHERE SessaoId = @s", { s: r.body.sessaoId });
    }
  }

  console.log("== 3. as reuniões de 04/01/2027 ==");
  RELOGIO.fixar("2027-01-04T22:30:00Z");
  const dir = await abrir(DIR), cf = await abrir(CF);
  ok(dir.status === 201 && cf.status === 201, "as duas abrem ao mesmo tempo (ninguém está nas duas)", `${res(dir)} | ${res(cf)}`);
  for (const k of ["vice", "sgEspera", "comum", "cf1"]) { const r = await vem(DIR, k); ok(r.body.sucesso === false && /não está na lista/.test(r.body.mensagem), `Diretoria: ${k} não está na lista`, res(r)); }
  for (const k of ["pres", "tg"]) { const r = await vem(DIR, k); ok(r.body.sucesso === true, `Diretoria: ${k} registra a presença`, res(r)); }
  ok((await quorum(dir.body.sessaoId)) === "2 de 3, 67%", "Diretoria: o quórum é 2 de 3", await quorum(dir.body.sessaoId));
  const faltasDir = await encerrar(dir.body.sessaoId);
  ok(faltasDir === "sg", "Diretoria: a falta é só do secretário", faltasDir);

  for (const k of ["cf1", "suplE"]) { const r = await vem(CF, k); ok(r.body.sucesso === true, `Conselho: ${k} registra a presença`, res(r)); }
  ok((await quorum(cf.body.sessaoId)) === "2 de 3, 67%", "Conselho: um titular e o suplente no lugar de outro, 2 de 3", await quorum(cf.body.sessaoId));
  await vem(CF, "cf2"); await vem(CF, "cf3");
  ok((await quorum(cf.body.sessaoId)) === "3 de 3, 100%", "Conselho: chegaram os três titulares; o suplente não soma", await quorum(cf.body.sessaoId));
  const ata = await chamarRota("MinutaAta/index.js", { token: ADM(), binding: { sessaoId: String(cf.body.sessaoId) } });
  const texto = ata.status === 200 ? await (await require(path.join(API, "node_modules/jszip")).loadAsync(ata.body)).file("word/document.xml").async("string") : "";
  ok(texto.includes("3 de 3 do universo do órgão compareceram.") && texto.includes("O suplente só conta no lugar de um titular ausente"), "Conselho: a minuta da ata diz 3 de 3 e explica o nome a mais", ata.status);
  const faltasCf = await encerrar(cf.body.sessaoId);
  ok(faltasCf === "", "Conselho: ninguém leva falta, nem o suplente que não veio", faltasCf);

  const cf2 = await abrir(CF);
  await vem(CF, "cf1"); await vem(CF, "suplO");
  const faltas2 = await encerrar(cf2.body.sessaoId);
  ok(faltas2 === "cf2,cf3", "outra reunião: o suplente (de Órgãos) veio no lugar de um titular; a falta é dos dois titulares que não vieram", faltas2);

  console.log("== 3b. o outro caminho da regra: o suplente é esperado em toda reunião ==");
  if (universo.REGRAS) universo.REGRAS.suplenteDoConselhoSempreConta = true;
  const cf3 = await abrir(CF);
  for (const k of ["cf1", "cf2", "cf3"]) await vem(CF, k);
  ok((await quorum(cf3.body.sessaoId)) === "3 de 5, 60%", "virando a regra: 3 de 5", await quorum(cf3.body.sessaoId));
  const faltas3 = await encerrar(cf3.body.sessaoId);
  ok(faltas3 === "suplE,suplO", "virando a regra: os dois suplentes levam falta", faltas3);
  if (universo.REGRAS) universo.REGRAS.suplenteDoConselhoSempreConta = false;

  console.log("== 4. a votação do Conselho no Financeiro ==");
  const votam = quais((await A("shared/finAberturaDb.js").conselheiros(() => pool.request())).map((x) => x.id));
  ok(votam === "cf1,cf2,cf3", "votam os mesmos três titulares da reunião", votam);
  const centro = await escalar("SELECT CentroCustoId FROM FinCentrosCusto WHERE Codigo = N'GERAL_TESOURO'");
  await q(`DELETE FROM FinSaldosAberturaVotos; DELETE FROM FinSaldosAbertura WHERE CentroCustoId = ${centro};
    INSERT INTO FinSaldosAbertura (CentroCustoId, Valor, Situacao, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, LancadoPor) VALUES (${centro}, 100, N'CONSELHO', N'abr-1-x', N'application/pdf', N'x.pdf', ${M.adm})`);
  const saldo = Number(await escalar(`SELECT SaldoAberturaId FROM FinSaldosAbertura WHERE CentroCustoId = ${centro}`));
  const votar = (k) => chamarRota("FinCentrosCusto/index.js", { metodo: "POST", token: L.GERAL(M[k], ["conselho_fiscal"]), binding: { acao: "votar" }, corpo: { id: saldo, voto: "CONFIRMA" } });
  for (const [k, esperado] of [["suplE", 403], ["suplO", 403], ["pres", 403], ["cf1", 200], ["cf2", 200]]) { const r = await votar(k); ok(r.status === esperado, `voto de ${k}: ${esperado}`, res(r)); }
  ok((await escalar(`SELECT Situacao FROM FinSaldosAbertura WHERE SaldoAberturaId = ${saldo}`)) === "VALE", "com o voto do titular da Estrutura e o do titular de Órgãos, o saldo vale");

  console.log("== 5. quem sai, quem começa depois e o fim do mandato ==");
  const saida = await chamarRota("Estrutura/index.js", { metodo: "POST", token: ADM(), binding: { acao: "tirar", id: String(mandatoPres) }, corpo: { motivo: "Posto por engano, no roteiro" } });
  ok(saida.status === 200 && (await esperados(DIR)) === "sg,tg", "o Presidente tirado do cargo sai da reunião na hora", `${res(saida)} ${await esperados(DIR)}`);
  RELOGIO.fixar("2027-02-01T02:59:00Z");
  ok((await esperados(DIR)) === "sg,tg", "23h59 de 31/01: o vice, que começa em 01/02, ainda não conta", await esperados(DIR));
  RELOGIO.fixar("2027-02-01T03:00:00Z");
  ok((await esperados(DIR)) === "sg,tg,vice", "00h00 de 01/02: o vice já conta", await esperados(DIR));
  RELOGIO.fixar("2028-01-02T13:00:00Z");
  const vazia = await abrir(CF);
  ok((await esperados(DIR)) === "" && (await esperados(CF)) === "" && vazia.body.sucesso === false, "em 02/01/2028, com os mandatos vencidos nos dois lugares, ninguém conta e a reunião não abre", `${await esperados(DIR)} | ${await esperados(CF)} | ${res(vazia)}`);
}

principal().catch((e) => { console.log("ERRO:", e && e.stack); ok(false, "o roteiro parou no meio", e && e.message); })
  .then(() => fim("e2e-227 (a reunião com quem está no cargo pela Estrutura)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); process.exitCode = 1; });
