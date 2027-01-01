// e2e-352-revisao-de-acesso.js — a revisão dos acessos avulsos (#352, 31/12/2026; migração 520) contra o SQL Server de verdade, base cenario-509. Cobre:
//   1. a 518 e a 520 juntas, três vezes: a periodicidade, o prazo de 1 ano a contar da última revisão, a vencida pelo relógio, a que uma pessoa expirou; no
//      deploy seguinte nada anda nem encurta, nem com a periodicidade mudada pela rota;
//   2. o prazo vencido não tira o acesso: abrir a lista, entrar, os avisos e a delegação;
//   3. a data de fim de verdade (cargo e delegação) continua tirando;
//   4. o aviso no sino: dos 10 meses em diante, à própria pessoa, um por mês, só a quem tem acesso avulso em vigor; confirmada, para;
//   5. a volta da 520.
process.env.AUTH_SECRET = "segredo-do-roteiro-352-" + "x".repeat(24);
const fs = require("fs");
const L = require("./lib");
const { ok, fim, q, um, escalar, obterPool, path, API } = L;
const { hojeBrasilia } = require(path.join(API, "shared/dataBrasilia.js"));
const sessaoLideranca = require(path.join(API, "shared/sessaoLideranca.js"));
const delegacoes = require(path.join(API, "shared/delegacoes.js"));
const notificacoes = require(path.join(API, "shared/notificacoes.js"));
const { avaliarRegras } = require(path.join(API, "shared/notificacaoMotor.js"));
const { chamarRota } = require("./lib-afm");
const chamar = (recurso, metodo, token, corpo) => chamarRota("GestaoCompliance/index.js", { binding: { recurso }, metodo, token, corpo });

const B = 3520000;
const ID = { ana: B + 1, bento: B + 2, fimOntem: B + 3, inativo: B + 4, semAvulso: B + 5, delegado: B + 6, dirigente: B + 7 };
const TODAS = ["auditoria", "estrutura", "financeiro", "pessoas"];
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function principal() {
  const pool = await obterPool();
  const hoje = hojeBrasilia();
  const dia = async (expr) => escalar(`SELECT CONVERT(varchar(10), ${expr}, 120)`, { h: hoje });
  const daquiA1Ano = await dia("DATEADD(YEAR, 1, CAST(@h AS DATE))"), ontem = await dia("DATEADD(DAY, -1, CAST(@h AS DATE))");

  console.log("== o cenário ==");
  const area = await escalar("INSERT INTO Areas (Nome) VALUES (N'Área E2E352'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id");
  const cong = await escalar("INSERT INTO Congregacoes (Nome, AreaId) VALUES (N'Sede E2E352', @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area });
  for (const [k, id] of Object.entries(ID)) await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
    VALUES (@id, @n, @c, @s, 'EM_COMUNHAO', '1984-03-12', '2010-05-02', 'M')`, { id, n: `Pessoa ${k} E2E352`, c: cong, s: k === "inativo" ? "INATIVO" : "ATIVO" });
  const papel = await escalar("INSERT INTO Papeis (Nome, Nivel, Permissoes) VALUES (N'Geral E2E352', 'GLOBAL', N'pessoas,estrutura,financeiro,auditoria'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id");
  const LID = {};
  for (const k of ["ana", "bento", "fimOntem", "inativo"]) LID[k] = await escalar(`INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, AtivoAte) VALUES (@m, @p, 'GLOBAL', @ate);
    SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`, { m: ID[k], p: papel, ate: k === "fimOntem" ? ontem : null });
  const papelLocal = await escalar("INSERT INTO Papeis (Nome, Nivel, Permissoes) VALUES (N'Local E2E352', 'CONGREGACAO', N'pessoas'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id");
  LID.dirigente = await escalar(`INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, 'CONGREGACAO', @c); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`, { m: ID.dirigente, p: papelLocal, c: cong });
  const revisao = (m, permissao, status, prazo, criado, por = null) => q(`INSERT INTO RecertificacoesAcesso (MembroId, PapelId, Permissao, Status, Prazo, CriadoEm, RecertificadoPor)
    VALUES (@m, @p, @x, @s, @prazo, @criado, @por)`, { m, p: papel, x: permissao, s: status, prazo, criado, por });
  await q("DELETE FROM Notificacoes WHERE RegraChave = N'REVISAO_DE_ACESSO'; DELETE FROM NotificacaoRegras WHERE Chave = N'REVISAO_DE_ACESSO'; UPDATE ParametrosCompliance SET PeriodicidadeRecertificacaoMeses = 3");
  await revisao(ID.ana, "pessoas", "PENDENTE", "2026-12-20", "2026-09-20T15:00:00");
  await revisao(ID.ana, "financeiro", "PENDENTE", "2027-03-09", "2026-12-10T01:30:00");       // 22h30 de 09/12 em Belém
  await revisao(ID.ana, "estrutura", "EXPIRADA", "2026-12-29", "2026-09-29T15:00:00");         // venceu pelo relógio: a 518 renova
  await revisao(ID.dirigente, "pessoas", "PENDENTE", "2026-12-20", "2026-09-20T15:00:00");
  await revisao(ID.bento, "pessoas", "EXPIRADA", "2027-01-05", "2026-10-05T15:00:00");         // venceu pelo relógio depois do corte da 518: a 520 renova
  await revisao(ID.bento, "estrutura", "EXPIRADA", "2026-12-20", "2026-09-20T15:00:00", ID.ana); // uma pessoa expirou: fica
  await revisao(ID.bento, "financeiro", "PENDENTE", "2028-06-01", "2026-12-01T15:00:00");      // já passa de 1 ano: não encurta

  console.log("== 1. a 518 e a 520 a cada deploy ==");
  const linhas = () => q(`SELECT RecertificacaoId AS id, MembroId AS m, Permissao AS x, Status AS s, CONVERT(varchar(10), Prazo, 120) AS prazo FROM RecertificacoesAcesso ORDER BY RecertificacaoId`);
  const ultima = async (m, x) => um(`SELECT TOP 1 Status AS s, CONVERT(varchar(10), Prazo, 120) AS prazo FROM RecertificacoesAcesso WHERE MembroId = @m AND Permissao = @x ORDER BY RecertificacaoId DESC`, { m, x });
  const deploy = async () => { await L.aplicarMigracao(518); await L.aplicarMigracao(520); };
  const meses = () => escalar("SELECT PeriodicidadeRecertificacaoMeses AS n FROM ParametrosCompliance WHERE ParametroId = 1");
  await deploy();
  ok((await meses()) === 12, "a periodicidade passa a 12 meses", await meses());
  for (const [quem, x, s, prazo, texto] of [
    ["ana", "pessoas", "PENDENTE", "2027-09-20", "a pendente vencida: 1 ano da abertura da revisão"],
    ["ana", "financeiro", "PENDENTE", "2027-12-09", "a aberta às 22h30 conta do dia de Belém"],
    ["ana", "estrutura", "PENDENTE", daquiA1Ano, "a que venceu pelo relógio, renovada pela 518, fica com 1 ano"],
    ["bento", "pessoas", "PENDENTE", daquiA1Ano, "a que venceu pelo relógio depois do corte da 518 também é renovada"],
    ["bento", "estrutura", "EXPIRADA", "2026-12-20", "a que uma pessoa expirou continua expirada"],
    ["bento", "financeiro", "PENDENTE", "2028-06-01", "o prazo maior não encurta"]
  ]) { const u = await ultima(ID[quem], x); ok(u.s === s && u.prazo === prazo, texto, u); }
  const depoisDaPrimeira = await linhas();
  await deploy(); await deploy();
  ok(igual(await linhas(), depoisDaPrimeira), "mais dois deploys: nenhuma linha nova e nenhum prazo andou nem encurtou");
  const bento = L.GERAL(ID.bento, ["auditoria"]);
  const mudou = await chamar("parametros", "PUT", bento, { periodicidadeRecertificacaoMeses: 6 });
  ok(mudou.status === 200, "a rota muda a periodicidade", mudou);
  await deploy();
  ok((await meses()) === 6 && igual(await linhas(), depoisDaPrimeira), "o deploy seguinte respeita a periodicidade mudada e não mexe nos prazos", await meses());
  await q("UPDATE ParametrosCompliance SET PeriodicidadeRecertificacaoMeses = 12");

  console.log("== 2. o prazo vencido não tira o acesso ==");
  await q("UPDATE RecertificacoesAcesso SET Prazo = '2026-01-01' WHERE MembroId IN (@m, @d)", { m: ID.ana, d: ID.dirigente });
  const abrir = () => chamar("recertificacoes", "GET", bento);
  const daAna = (r) => r.body.filter((x) => x.membroId === ID.ana && x.status !== "CONFIRMADA");
  const lista = await abrir();   // uma vez só: no código de antes, a segunda abria uma revisão nova e escondia a perda
  ok(lista.status === 200 && daAna(lista).filter((x) => x.status === "PENDENTE" && x.prazo === "2026-01-01").length === 3, "abrir a lista deixa as vencidas pendentes", daAna(lista));
  const entrar = async (m) => {
    const [cargo] = await sessaoLideranca.buscarLiderancas(pool, m);
    return (await sessaoLideranca.concluirLogin(pool, { headers: { "user-agent": "roteiro-e2e" } }, cargo, {})).permissoes.slice().sort();
  };
  ok(igual(await entrar(ID.ana), TODAS), "e a entrada traz todos os módulos", await entrar(ID.ana));
  const nova = await ultima(ID.ana, "auditoria");
  ok(nova && nova.s === "PENDENTE" && nova.prazo === daquiA1Ano, "a revisão aberta pela tela vence em 1 ano de calendário", nova);
  const avisados = (await notificacoes.resolverDestinatariosPorPermissao(pool, { permissao: "pessoas" })).map((d) => d.membroId);
  ok(avisados.includes(ID.ana), "ela continua recebendo os avisos do módulo");
  await q(`INSERT INTO DelegacoesAcesso (LiderancaId, DeleganteMembroId, DelegadoMembroId, DataInicio, DataFim) VALUES (@l, @de, @para, '2026-01-01', @fim)`, { l: LID.dirigente, de: ID.dirigente, para: ID.delegado, fim: hoje });
  const recebidas = async () => (await delegacoes.concessoesDelegadas(pool, L.sql, ID.delegado, hoje)).concessoes.flatMap((c) => c.permissoes).sort();
  ok(igual(await recebidas(), ["pessoas"]), "e quem recebeu por delegação um cargo local com a revisão vencida também", await recebidas());

  console.log("== 3. a data de fim de verdade continua valendo ==");
  await q("UPDATE DelegacoesAcesso SET DataFim = @o WHERE DelegadoMembroId = @m", { o: ontem, m: ID.delegado });
  ok((await recebidas()).length === 0, "a delegação que acabou ontem não dá nada");
  const [acabou] = await sessaoLideranca.buscarLiderancas(pool, ID.fimOntem);
  const [vale] = await sessaoLideranca.buscarLiderancas(pool, ID.ana);
  ok(sessaoLideranca.suspensa(acabou, hoje) === true && sessaoLideranca.suspensa(vale, hoje) === false, "o acesso com data para acabar acaba no dia; o sem data segue");

  console.log("== 4. o aviso no sino ==");
  await abrir();
  const semLideranca = await escalar("SELECT COUNT(*) AS n FROM RecertificacoesAcesso r WHERE r.MembroId = @m", { m: ID.semAvulso });
  ok(semLideranca === 0, "quem não tem acesso avulso não ganha revisão");
  const avisos = async () => (await q(`SELECT DestinatarioMembroId AS m, Mensagem AS texto, ReferenciaId AS ref FROM Notificacoes WHERE RegraChave = N'REVISAO_DE_ACESSO' AND DestinatarioMembroId > @b ORDER BY NotificacaoId`, { b: B }));
  const rodada = () => avaliarRegras(pool, { chaves: ["REVISAO_DE_ACESSO"] });
  const prazoDeTodos = (expr) => q(`UPDATE RecertificacoesAcesso SET Prazo = ${expr} WHERE MembroId > @b AND Status = 'PENDENTE'`, { h: hoje, b: B });
  await prazoDeTodos("DATEADD(DAY, 1, DATEADD(MONTH, 2, CAST(@h AS DATE)))");
  await rodada();
  ok((await avisos()).length === 0, "a 2 meses e 1 dia do prazo, ainda não avisa", await avisos());
  await prazoDeTodos("DATEADD(MONTH, 2, CAST(@h AS DATE))");
  const r1 = await rodada(); await rodada();
  let a = await avisos();
  ok(r1.falhas.length === 0 && igual(a.map((x) => x.m).sort(), [ID.ana, ID.bento, ID.dirigente]), "a 2 meses, um aviso só a cada pessoa com acesso avulso em vigor (o cargo que acabou, o inativo e quem não tem avulso, não)", a);
  ok(/4 permissões/.test(a.find((x) => x.m === ID.ana).texto) && a[0].ref === Number(hoje.slice(0, 7).replace("-", "")), "com quantas permissões são", a[0]);
  await q("UPDATE Notificacoes SET ReferenciaId = ReferenciaId - 1 WHERE RegraChave = N'REVISAO_DE_ACESSO'");
  await rodada();
  ok((await avisos()).length === 6, "no mês seguinte, avisa de novo");
  for (const x of daAna(await abrir()).filter((y) => y.status === "PENDENTE")) {
    const r = await chamar("recertificacoes", "PUT", bento, { recertificacaoId: x.recertificacaoId, acao: "CONFIRMAR" });
    ok(r.status === 200, `outra pessoa confirma "${x.permissao}"`, r);
  }
  await q("DELETE FROM Notificacoes WHERE RegraChave = N'REVISAO_DE_ACESSO'");
  await abrir(); await rodada();
  a = await avisos();
  ok(igual(a.map((x) => x.m).sort(), [ID.bento, ID.dirigente]), "confirmada, ela não é mais avisada", a);
  ok((await ultima(ID.ana, "pessoas")).prazo === daquiA1Ano, "e a revisão nova vence em 1 ano");

  console.log("== 5. a volta da 520 ==");
  const pasta = path.join(API, "..", "sql", "migrations");
  const volta = /\/\* VOLTA-520[^\n]*\n(?:(?!SET XACT_ABORT)[^\n]*\n)*([\s\S]*?)VOLTA-520 \*\//.exec(fs.readFileSync(path.join(pasta, "520_revisao_de_acesso_um_ano.sql"), "utf8").replace(/\r\n/g, "\n"))[1];
  const antesDaVolta = await linhas();
  await q(volta);
  ok((await meses()) === 3 && (await escalar("SELECT COUNT(*) AS n FROM NotificacaoRegras WHERE Chave = N'REVISAO_DE_ACESSO'")) === 0 && igual(await linhas(), antesDaVolta), "a volta tira a regra e a periodicidade e deixa os prazos");
  await deploy();
  ok((await meses()) === 12 && (await escalar("SELECT COUNT(*) AS n FROM NotificacaoRegras WHERE Chave = N'REVISAO_DE_ACESSO'")) === 1, "e a 520 entra de novo depois da volta");
  fim("e2e-352 (a revisão dos acessos avulsos)");
}

principal().catch((e) => { console.error("ERRO:", e); L.shimEncerrar(); process.exitCode = 1; });
