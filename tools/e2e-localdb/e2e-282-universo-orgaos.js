// e2e-282-universo-orgaos.js — a reunião do órgão central conta só quem é do órgão, na data da reunião (#282), pelas rotas de verdade e contra o SQL Server de
// verdade. Base: cenario-prod-membros (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-282-universo-orgaos.js`); sem migração. O relógio (relogio.js) anda
// pela virada de 31/12/2027 para 01/01/2028, só com dados de mentira. Cobre:
//   1. a cadeira posta em 31/12 para começar em 01/01: fora da CLI e do órgão às 12h, 21h e 23h59; dentro à 00h00; a que acaba em 31/12, o contrário;
//   2. a reunião do Conselho Fiscal aberta em 31/12 e encerrada em 01/01, com os mandatos já vencidos: encerra, sem falta para ninguém;
//   3. em janeiro, sem ninguém valendo: não abre, diz onde pôr os nomes e não grava reunião; com os nomes postos, abre, e as faltas são só dos conselheiros;
//   4. a CLI, o Colégio de Dirigentes e a Assembleia continuam como estão.
process.env.AUTH_SECRET = "segredo-do-roteiro-universo-282-" + "x".repeat(28);
const RELOGIO = require("./relogio");   // antes do lib.js: o relógio do Node e o do banco andam juntos
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path, API } = L;
const { chamarRota } = require("./lib-afm");
const universo = require(path.join(API, "shared/universo.js"));

const B = 3282000;
const ID = { geral: B + 1, acaba: B + 2, continua: B + 3, comecaNoCei: B + 4, comecaNaCli: B + 5, comum: B + 6, titular1: B + 7, titular2: B + 8, novo1: B + 9, novo2: B + 10 };
const MEIO_DIA = "2027-12-31T15:00:00Z", AS_21H = "2028-01-01T00:00:00Z", AS_23H59 = "2028-01-01T02:59:00Z", A_MEIA_NOITE = "2028-01-01T03:00:00Z", DIA_2 = "2028-01-02T13:00:00Z";
const resumo = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 260)}`;
const SENHA = "senha-e2e282";

async function principal() {
  RELOGIO.fixar(MEIO_DIA);
  const pool = await obterPool();
  console.log("== o cenário ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Universo E2E282'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (N'Congregação Universo E2E282', @a, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area }))[0].id;
  for (const [apelido, id] of Object.entries(ID)) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
      VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1975-03-10', '2020-08-15', 'M')`, { id, n: `Pessoa ${apelido} E2E282`, c: cong });
  }
  const geral = () => L.GERAL(ID.geral, ["pessoas", "reunioes", "cli", "assembleia"]);
  const orgao = (s) => escalar("SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = @s", { s });
  const cli = await orgao("CLI"), cei = await orgao("CEI"), conselho = await orgao("CONSELHO_FISCAL"), colegio = await orgao("COLEGIO_DIRIGENTES"), assembleia = await orgao("ASSEMBLEIA_GERAL");
  ok(cli && cei && conselho && colegio && assembleia, "a base tem os órgãos centrais", { cli, cei, conselho, colegio, assembleia });
  await q("UPDATE Assentos SET DataFim = '2027-01-01', MotivoEncerramento = N'roteiro 282' WHERE DataFim IS NULL AND OrgaoId IN (@a, @b)", { a: cei, b: conselho });
  await q("UPDATE Sessoes SET Status = 'ENCERRADA' WHERE Status = 'ABERTA'");
  const cadeira = async (membroId, orgaoId, cargoOuFuncao, dataInicio, duracaoMeses, frase) => {
    const r = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: geral(), corpo: { membroId, orgaoId, tipoAssento: "FUNCAO", cargoOuFuncao, dataInicio, duracaoMeses } });
    ok(r.status === 201, frase, resumo(r));
  };
  const abrir = (corpo) => chamarRota("AbrirReuniao/index.js", { metodo: "POST", token: geral(), corpo: { descricao: "Reunião E2E282", senhaAcesso: SENHA, ...corpo } });
  const encerrar = (sessaoId) => chamarRota("EncerrarReuniao/index.js", { metodo: "POST", token: geral(), binding: { sessaoId: String(sessaoId) }, corpo: {} });
  const presenca = (matricula) => chamarRota("RegistrarPresenca/index.js", { metodo: "POST", corpo: { matricula, senha: SENHA }, headers: { "x-forwarded-for": "10.2.8.2" } });
  const faltas = async (s) => (await q("SELECT MembroId FROM Presencas WHERE SessaoId = @s AND Presente = 0 ORDER BY MembroId", { s })).map((x) => Number(x.MembroId));
  await cadeira(ID.acaba, cei, "TITULAR_1", "2026-12-31", 12, "a cadeira do CEI que acaba em 31/12/2027");
  await cadeira(ID.continua, cei, "TITULAR_2", "2026-12-31", 24, "a cadeira do CEI que continua em 2028");
  await cadeira(ID.comecaNoCei, cei, "TITULAR_3", "2028-01-01", 12, "a cadeira do CEI posta em 31/12 para começar em 01/01/2028");
  await cadeira(ID.comecaNaCli, cli, "Membro", "2028-01-01", 12, "a cadeira da CLI posta em 31/12 para começar em 01/01/2028");
  await cadeira(ID.titular1, conselho, "TITULAR_1", "2026-12-31", 12, "o 1º titular do Conselho Fiscal, até 31/12/2027");
  await cadeira(ID.titular2, conselho, "TITULAR_2", "2026-12-31", 12, "o 2º titular do Conselho Fiscal, até 31/12/2027");

  console.log("== 1. a virada: a CLI e o universo do CEI ==");
  const ids = (lista) => lista.map((m) => Number(m.membroId)).sort();
  const meus = (lista) => ids(lista).filter((m) => m > B && m < B + 100);
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b.slice().sort());
  for (const [hora, iso, virou] of [["12h00 de 31/12", MEIO_DIA, false], ["21h00 de 31/12", AS_21H, false], ["23h59 de 31/12", AS_23H59, false], ["00h00 de 01/01", A_MEIA_NOITE, true]]) {
    RELOGIO.fixar(iso);
    const noCei = ids(await universo.universoDoOrgao(pool, { orgaoId: cei, sigla: "CEI" }));
    ok(igual(noCei, virou ? [ID.continua, ID.comecaNoCei] : [ID.acaba, ID.continua]), `${hora}: no CEI, quem ${virou ? "continua e quem começou" : "acaba hoje e quem continua"}`, noCei.length > 10 ? noCei.length : noCei);
    const naCli = meus(await universo.composicaoCLI(pool, cli));
    ok(igual(naCli, virou ? [ID.continua, ID.comecaNoCei, ID.comecaNaCli] : [ID.acaba, ID.continua, ID.titular1, ID.titular2]), `${hora}: na CLI, ${virou ? "quem começou já entra" : "quem começa em 01/01 ainda não entra"}`, naCli);
  }

  console.log("== 2. a reunião do Conselho Fiscal que passou da virada aberta ==");
  RELOGIO.fixar(AS_21H);
  const daVirada = await abrir({ orgaoId: conselho });
  ok(daVirada.status === 201, "31/12, 21h: a reunião abre, com os dois titulares valendo", resumo(daVirada));
  const p1 = await presenca(ID.titular1);
  ok(p1.body && p1.body.sucesso === true, "o 1º titular registra a presença", resumo(p1));
  RELOGIO.fixar("2028-01-01T13:00:00Z");
  const fechada = await encerrar(daVirada.body.sessaoId);
  ok(fechada.status === 200 && fechada.body.sucesso === true && /Presentes: 1\nFaltas geradas: 1\n/.test(fechada.body.mensagem), "01/01, 10h: encerra pelos nomes do dia da reunião (#227): o presente e a falta do titular que não veio", resumo(fechada));
  ok(igual(await faltas(daVirada.body.sessaoId), [ID.titular2]) && (await escalar("SELECT Status FROM Sessoes WHERE SessaoId = @s", { s: daVirada.body.sessaoId })) === "ENCERRADA", "no banco: encerrada, com a falta só do 2º titular");
  const freq = await chamarRota("ListarFrequencia/index.js", { token: geral(), binding: { sessaoId: String(daVirada.body.sessaoId) } });
  ok(freq.status === 200 && freq.body.quorum && freq.body.quorum.totalAtivos === 2 && freq.body.quorum.percentualPresenca === 50 && freq.body.frequencia.length === 2, "a frequência abre, com 1 de 2", resumo(freq));
  const ata = await chamarRota("MinutaAta/index.js", { token: geral(), binding: { sessaoId: String(daVirada.body.sessaoId) } });
  ok(ata.status === 200 && Buffer.isBuffer(ata.body), "a minuta da ata sai", ata.status);

  console.log("== 3. janeiro sem ninguém valendo, e depois com os nomes postos ==");
  const reunioes = () => escalar("SELECT COUNT(*) FROM Sessoes");
  const antes = await reunioes();
  const recusada = await abrir({ orgaoId: conselho });
  ok(recusada.body.sucesso === false && /nenhum titular do órgão Conselho Fiscal está no cargo hoje\. Veja no Painel da Estrutura/.test(recusada.body.mensagem), "não abre, e a mensagem diz onde pôr os nomes", resumo(recusada));
  ok((await reunioes()) === antes, "nenhuma reunião foi gravada");
  if (recusada.body.sessaoId) await q("UPDATE Sessoes SET Status = 'ENCERRADA' WHERE SessaoId = @s", { s: recusada.body.sessaoId });
  for (const [id, a] of [[ID.titular1, "TITULAR_1"], [ID.titular2, "TITULAR_2"]]) {
    const [velha] = await q("SELECT AssentoId FROM Assentos WHERE MembroId = @m AND CargoOuFuncao = @a AND DataFim IS NULL", { m: id, a });
    const r = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: geral(), binding: { id: String(velha.AssentoId), acao: "encerrar" }, corpo: { motivoEncerramento: "Fim do mandato E2E282" } });
    ok(r.body.sucesso === true, `a cadeira vencida de ${a} é encerrada, para pôr o novo`, resumo(r));
  }
  await cadeira(ID.novo1, conselho, "TITULAR_1", "2028-01-02", 24, "o novo 1º titular, posto em 01/01 para começar em 02/01");
  ok((await abrir({ orgaoId: conselho })).body.sucesso === false, "em 01/01, com a cadeira que só começa amanhã, ainda não abre");
  RELOGIO.fixar(DIA_2);
  await cadeira(ID.novo2, conselho, "TITULAR_2", undefined, 24, "o novo 2º titular, a partir de hoje");
  const nova = await abrir({ orgaoId: conselho });
  ok(nova.status === 201, "em 02/01, com os dois valendo, abre", resumo(nova));
  ok((await presenca(ID.novo1)).body.sucesso === true, "o novo titular registra a presença");
  ok((await presenca(ID.comum)).body.sucesso === false, "a presença conta só quem é do órgão");
  const fimNova = await encerrar(nova.body.sessaoId);
  ok(igual(await faltas(nova.body.sessaoId), [ID.novo2]), "ao encerrar, a falta é só do outro titular", resumo(fimNova));

  console.log("== 4. a CLI, o Colégio e a Assembleia: como estão ==");
  const abreEFecha = async (nome, corpo) => {
    const r = await abrir(corpo);
    ok(r.status === 201, `${nome}: abre`, resumo(r));
    if (r.body.sessaoId) ok((await encerrar(r.body.sessaoId)).body.sucesso === true, `${nome}: encerra`);
  };
  await abreEFecha("a CLI", { orgaoId: cli, tipoSessao: "EXTRAORDINARIA" });
  await q("UPDATE Lideranca SET AtivoAte = '2027-12-31' WHERE AtivoAte IS NULL OR AtivoAte > '2027-12-31'");
  ok((await universo.universoDoOrgao(pool, { orgaoId: colegio, sigla: "COLEGIO_DIRIGENTES" })).length === 0, "o Colégio de Dirigentes, sem nenhum dirigente na conta");
  await abreEFecha("o Colégio de Dirigentes", { orgaoId: colegio });
  const daAssembleia = await universo.universoDoOrgao(pool, { orgaoId: assembleia, sigla: "ASSEMBLEIA_GERAL" });
  ok(daAssembleia.some((m) => Number(m.membroId) === ID.comum), "a Assembleia conta quem tem direito a voto, com ou sem cadeira", daAssembleia.length);
}

principal().then(() => fim("e2e-282 (a reunião do órgão central conta só quem é do órgão)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
