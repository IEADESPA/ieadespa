// e2e-244-departamentos-idade.js — issue #244 (28/12/2026): OS DEPARTAMENTOS PELA IDADE E QUEM LIDERA CADA UM (migração 233), pelas rotas de verdade contra o
// SQL Server de verdade. Base: cenario-prod. Banco próprio:
//   E2E_INSTANCIA=psc7 E2E_BANCO=ieadespa_deptos244 E2E_CS='Server=(localdb)\psc7;Database=ieadespa_deptos244;Integrated Security=true;Connect Timeout=30' \
//   BASE=cenario-prod bash rodar.sh roteiro e2e-244-departamentos-idade.js
// Cobre:
// - a 233 duas vezes, antes e depois da 530, a volta e de novo; o que a tela mudou não volta; a volta se recusa com departamento criado;
// - a rotina das 7h: 12 e 31 anos, 29/02, o dia de Belém (22h de lá já é o dia seguinte no servidor), quem casa, viúvo, divorciado, sem data, sem sexo, quem está
//   numa secretaria, quem a secretaria pôs adiante, quem saiu do rol; rodada de novo, ninguém muda; cada mudança na trilha; mais de um lote;
// - a sugestão do cadastro, a mesma conta; a lista; criar outro (a prévia diz quantos, e é o que acontece), as recusas, a corrida (quatro processos), excluir;
// - o nome pelo Catálogos: não repete e leva junto os cargos do criado e o centro de custo; o "Excluir" da lista é o que o servidor faria;
// - quem lidera: o que cada nível vê e pode pôr, a congregação sem dirigente, trocar, e o mesmo 404 para o que não existe e o que está fora.
// O dia é o do relogio.js. Dados de mentira.
process.env.AUTH_SECRET = "segredo-do-roteiro-das-idades-" + "x".repeat(24);
process.env.CRON_SECRET = "segredo-da-rotina-de-mentira";
const RELOGIO = require("./relogio");
RELOGIO.fixar("2027-03-01T01:00:00Z");   // 28/02/2027, 22h em Belém
const L = require("./lib");
const { ok, q, escalar, um, path, API, aplicarMigracao } = L;
const fs = require("fs");
const { execFile } = require("child_process");
const { chamarRota } = require("./lib-afm");

const ENGANO = { porQue: "Criado por engano, de mentira." };
const IPE = "Ipê E2E244", JATOBA = "Jatobá E2E244", CEDRO = "Cedro E2E244";
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 300)}`;
const DEPS = (token, metodo, acao, { query, corpo, id } = {}) => chamarRota("DepartamentosIgreja/index.js", { metodo, token, query, corpo, binding: { ...(acao ? { acao } : {}), ...(id ? { id: String(id) } : {}) } });
const ESTRUTURA = (token, metodo, acao, { query, corpo, id } = {}) => chamarRota("Estrutura/index.js", { metodo, token, query, corpo, binding: { acao, ...(id ? { id: String(id) } : {}) } });
const rotina = async () => (await chamarRota("EstruturaRotina/index.js", { metodo: "POST", headers: { "x-cron-secret": process.env.CRON_SECRET } })).body.departamentos;
const recusa = async (fn) => { try { await fn(); return ""; } catch (e) { return String(e.message); } };
/** os pedidos no mesmo instante, cada um num processo com a conexão dele: o corpo do "Criar"; com o id, o nome novo nos Catálogos; `excluir`; ou `rotina` (o dia) */
const corrida = (por, corpos) => {
  const t0 = Date.now() + 3500, rota = (corpo) => (corpo.rotina ? { funcao: { modulo: "departamentoDaIdade", nome: "passarPelaIdade", args: [corpo.rotina] } }
    : corpo.excluir ? { handler: "departamentosIgreja", acao: "excluir", id: corpo.excluir } : corpo.id ? { handler: "catalogos", catalogo: "departamentos" } : { handler: "departamentosIgreja", acao: "criar" });
  return Promise.all(corpos.map((corpo) => new Promise((resolve) => execFile(process.execPath, ["-r", "./shim-mssql.js", "worker.js", JSON.stringify({ ...rota(corpo), t0, token: { tipo: "GERAL", membroId: por, permissoes: ["pessoas"] }, corpo })],
    { cwd: __dirname, env: process.env, maxBuffer: 1e7 }, (e, saida) => {
      const linha = String(saida).split("\n").find((x) => x.startsWith("@@RESULTADO@@"));
      resolve(linha ? JSON.parse(linha.slice(13)) : { status: 0, erro: String((e && e.message) || saida).slice(0, 300) });
    }))));
};
async function voltar() {
  const pasta = path.join(API, "..", "sql", "migrations");
  await q(/\/\* VOLTA-233([\s\S]*?)VOLTA-233 \*\//.exec(fs.readFileSync(path.join(pasta, "233_departamentos_pela_idade.sql"), "utf8"))[1]);
}
const retratoDosDeps = async () => JSON.stringify([await q("SELECT * FROM Departamentos ORDER BY DepartamentoId"), await q("SELECT CentroCustoId, Codigo, Nome FROM FinCentrosCusto ORDER BY CentroCustoId"),
  await q("SELECT name FROM sys.check_constraints WHERE parent_object_id = OBJECT_ID(N'dbo.Departamentos') ORDER BY name")]);

async function principal() {
  await L.obterPool();
  console.log("== a 233: antes e depois da 530, duas vezes, a volta e de novo ==");
  const antes = await retratoDosDeps();
  ok((await rotina()).passaram === 0, "num banco sem a 233, a rotina não falha e ninguém passa");
  await aplicarMigracao(233);
  const uma = await retratoDosDeps();
  await aplicarMigracao(233);
  ok(await retratoDosDeps() === uma && uma !== antes, "duas vezes deixa o banco igual à primeira");
  await voltar();
  ok(await retratoDosDeps() === antes, "a volta deixa os departamentos como eram, com o nome antigo da Família");
  for (let i = 0; i < 2; i++) for (const n of [220, 221, 222, 225, 226, 227, 228, 229, 233, 507, 530]) await aplicarMigracao(n);
  const idades = await q("SELECT Sigla, IdadeDe, IdadeAte, Sexo FROM Departamentos WHERE IdadeDe IS NOT NULL ORDER BY Numero");
  ok(JSON.stringify(idades.map((x) => [x.Sigla, x.IdadeDe, x.IdadeAte ?? null, x.Sexo ?? null])) === JSON.stringify([["UCADESPA", 0, 11, null], ["UMADESPA", 12, 30, null], ["USADESPA", 31, null, "F"], ["UHADESPA", 31, null, "M"]]), "as idades da resposta dele", idades);
  ok(await escalar("SELECT Nome FROM Departamentos WHERE Sigla = N'FAMILIA'") === "Secretaria da Família" && !Number(await escalar("SELECT COUNT(*) FROM FinCentrosCusto WHERE Nome = N'Ministério de Família'")), "a Família com o nome aprovado, também no centro de custo");
  await q("UPDATE Departamentos SET IdadeAte = 29, Nome = N'Nome da tela' WHERE Sigla = N'UMADESPA'");
  await aplicarMigracao(233);
  ok(JSON.stringify(await um("SELECT IdadeAte, Nome FROM Departamentos WHERE Sigla = N'UMADESPA'")) === JSON.stringify({ IdadeAte: 29, Nome: "Nome da tela" }), "o que mudou depois não volta numa reexecução");
  await q("UPDATE Departamentos SET IdadeAte = 30, Nome = N'União de Mocidade' WHERE Sigla = N'UMADESPA'");

  // ---- o cenário: a Área Alfa (Ipê e Jatobá) e a Beta (Cedro). As pessoas da base saem do rol, para as contas serem só as daqui ----
  await q("UPDATE MembroReferencia SET Status = N'DESLIGADO'");
  const novo = async (t, p) => Number((await um(`${t}; SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`, p)).id);
  const alfa = await novo("INSERT INTO Areas (Nome, Ativa) VALUES (N'Área Alfa E2E244', 1)"), beta = await novo("INSERT INTO Areas (Nome, Ativa) VALUES (N'Área Beta E2E244', 1)");
  const cong = (n, a, num) => novo("INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@n, 1, @a, @num)", { n, a, num });
  const ipe = await cong(IPE, alfa, 71), jatoba = await cong(JATOBA, alfa, 72), cedro = await cong(CEDRO, beta, 73);
  const dep = Object.fromEntries((await q("SELECT DepartamentoId, Sigla FROM Departamentos")).map((x) => [x.Sigla, Number(x.DepartamentoId)]));
  const { UCADESPA: UCA, UMADESPA: UMA, USADESPA: USA, UHADESPA: UHA, EBD } = dep;
  let seq = 997000;
  const pessoa = async (nome, { nasc = null, sexo = "M", civil = null, em = null, c = ipe, status = "ATIVO", cargo = null } = {}) => {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, EstadoCivil, DataNascimento, DataAdmissao, DepartamentoId, CargoMinisterial)
      VALUES (@id, @n, @st, N'EM_COMUNHAO', @c, @s, @e, @nasc, '2015-01-01', @d, @cm)`, { id: ++seq, n: `${nome} E2E244`, st: status, c, s: sexo, e: civil, nasc, d: em, cm: cargo });
    return seq;
  };
  const onde = async (id) => (await escalar("SELECT DepartamentoId FROM MembroReferencia WHERE MembroId = @id", { id })) ?? null;

  console.log("== a rotina das 7h (28/02/2027 em Belém; no servidor já é 01/03) ==");
  // [nome, a ficha, o departamento depois da rotina de 28/02]
  const casos = [
    ["Faz 12 amanhã", { nasc: "2015-03-01" }, UCA], ["Fez 12 hoje", { nasc: "2015-02-28", em: UCA }, UMA], ["Nasceu em 29/02, faz 31 em 01/03", { nasc: "1996-02-29", em: UMA }, UMA],
    ["Homem de 31", { nasc: "1996-02-28", em: UMA }, UHA], ["Mulher de 31", { nasc: "1996-01-10", sexo: "F", em: UMA }, USA], ["Solteira de 30", { nasc: "1996-06-10", sexo: "F", civil: "SOLTEIRO" }, UMA],
    ["Casada de 22", { nasc: "2005-01-01", sexo: "F", civil: "CASADO", em: UMA }, USA], ["Casou com 30", { nasc: "1996-08-01", civil: "CASADO", em: UMA }, UHA], ["Casada sem departamento", { nasc: "2004-01-01", sexo: "F", civil: "CASADO" }, USA],
    ["Viúva de 25", { nasc: "2002-01-01", sexo: "F", civil: "VIUVO", em: UMA }, USA], ["Divorciado de 28", { nasc: "1999-01-01", civil: "DIVORCIADO", em: UMA }, UHA], ["União estável de 20", { nasc: "2007-01-01", sexo: "F", civil: "UNIAO_ESTAVEL", em: UMA }, USA],
    ["Sem o estado civil", { nasc: "2002-01-01" }, UMA], ["Criança com o estado civil errado", { nasc: "2018-01-01", civil: "CASADO" }, UCA],
    ["Sem a data, na Mocidade", { em: UMA }, UMA], ["Sem a data nem departamento", {}, null], ["Sem o sexo, 40 anos", { nasc: "1987-01-01", sexo: null, em: UMA }, UMA], ["Sem o sexo, casado de 25", { nasc: "2002-01-01", sexo: null, civil: "CASADO", em: UMA }, UMA], ["Sem o sexo, 20 anos", { nasc: "2007-01-01", sexo: null }, UMA],
    ["Solteiro de 20 nos Homens, pela secretaria", { nasc: "2007-01-01", em: UHA }, UHA], ["Menina de 11 na Mocidade, pela secretaria", { nasc: "2015-06-01", sexo: "F", em: UMA }, UMA],
    ["Homem de 40 na EBD", { nasc: "1987-01-01", em: EBD }, EBD], ["Mulher de 40 nos Homens", { nasc: "1987-01-01", sexo: "F", em: UHA }, USA],
    ["Desligado de 40", { nasc: "1987-01-01", em: UMA, status: "DESLIGADO" }, UMA], ["Falecido de 40", { nasc: "1987-01-01", em: UMA, status: "FALECIDO" }, UMA]
  ];
  const fichas = [];
  for (const [nome, ficha, fica] of casos) fichas.push({ nome, ficha, fica, id: await pessoa(nome, ficha) });
  const mudam = fichas.filter((f) => f.fica !== (f.ficha.em ?? null));
  const r1 = await rotina();
  ok(r1.passaram === mudam.length && r1.falhas === 0, `passam ${mudam.length}, nem um a mais`, r1);
  for (const f of fichas) { const agora = await onde(f.id); ok(agora === f.fica, `${f.nome}: ${Object.keys(dep).find((k) => dep[k] === f.fica) || "sem departamento"}`, agora); }
  ok((await rotina()).passaram === 0, "de novo no mesmo dia, ninguém muda");
  const trilha = await q("SELECT RegistroId, UsuarioId, DadosAntes, DadosDepois FROM AuditLog WHERE Tabela = N'MembroReferencia' AND Acao = N'Passou de departamento pela idade'");
  const casada = fichas.find((f) => f.nome === "Casada de 22"), daCasada = trilha.find((x) => Number(x.RegistroId) === casada.id);
  ok(trilha.length === mudam.length && daCasada && JSON.parse(daCasada.DadosAntes).departamentoId === UMA && JSON.parse(daCasada.DadosDepois).departamentoId === USA, "cada mudança na trilha, com o de antes e o de depois", trilha.length);
  RELOGIO.fixar("2027-03-01T12:00:00Z");
  const r2 = await rotina();
  ok(r2.passaram === 2 && await onde(fichas[0].id) === UMA && await onde(fichas[2].id) === UHA, "em 01/03: quem fez 12 vai para a Mocidade, e quem nasceu em 29/02 fez 31 e vai para os Homens", r2);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento) SELECT TOP 1203 980000 + ROW_NUMBER() OVER (ORDER BY (SELECT 1)), CONCAT(N'Lote E2E244 ', ROW_NUMBER() OVER (ORDER BY (SELECT 1))),
    N'ATIVO', N'EM_COMUNHAO', @c, N'F', '1980-01-01' FROM sys.all_columns a CROSS JOIN sys.all_columns b`, { c: cedro });
  ok((await rotina()).passaram === 1203 && Number(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId BETWEEN 980001 AND 981203 AND DepartamentoId = @d", { d: USA })) === 1203, "1.203 de uma vez (a primeira rotina depois da importação): em três lotes, todas");
  await q("DELETE FROM MembroReferencia WHERE MembroId BETWEEN 980001 AND 981203");

  console.log("== a sugestão do cadastro: a mesma conta ==");
  const SECRETARIA = L.LIDER(997900, ["pessoas"], [IPE]);
  const sugere = (query, token = SECRETARIA) => chamarRota("ConferenciaCadastro/index.js", { token, query, binding: { acao: "departamento" } });
  const s = async (nascimento, sexo, estadoCivil) => { const r = await sugere({ nascimento, sexo, estadoCivil }); return r.body.departamento ? [r.body.departamento.departamentoId, r.body.departamento.idade] : null; };
  const pares = [[await s("2015-03-01", "F", ""), [UMA, 12]], [await s("2005-01-01", "F", "CASADO"), [USA, 22]], [await s("2005-01-01", "M", "SOLTEIRO"), [UMA, 22]], [await s("1980-01-01", "", ""), null], [await s("2020-01-01", "", ""), [UCA, 7]], [await s("2005-01-01", "M", "LIXO"), [UMA, 22]]];
  ok(pares.every(([a, b]) => JSON.stringify(a) === JSON.stringify(b)), "12 anos, casada de 22 (com a idade de verdade), solteiro, sem o sexo, criança", pares);
  const semAcesso = [await sugere({ nascimento: "2005-01-01" }, null), await sugere({ nascimento: "2005-01-01" }, L.LIDER(997901, ["financeiro"], [IPE]))];
  ok(semAcesso[0].status === 401 && semAcesso[1].status === 403, "sem entrar, 401; sem a permissão das pessoas, 403");
  for (const n of [undefined, "", "2027-02-30", "2027-03-02", "1899-12-31", "' OR 1=1 --"]) ok((await sugere({ nascimento: n })).status === 400, `a data ${JSON.stringify(n)}: 400`);

  console.log("== a lista e o criar outro ==");
  const secG = await pessoa("Samuel Geral", { nasc: "1970-01-01", em: UHA, cargo: "PASTOR" });
  const GERAL = L.GERAL(secG, ["pessoas", "estrutura", "permissoes"]);
  const lista = async () => (await DEPS(GERAL, "GET")).body.departamentos;
  const doNome = async (n) => (await lista()).find((d) => d.nome === n);
  let l = await lista();
  ok(JSON.stringify(l.map((d) => [d.nome, d.sigla, d.quem])) === JSON.stringify([["União de Crianças", "UCADESPA", "até 11 anos"], ["União de Mocidade", "UMADESPA", "de 12 a 30 anos"], ["União de Senhoras", "USADESPA", "mulheres, de 31 anos em diante"],
    ["União de Homens", "UHADESPA", "homens, de 31 anos em diante"], ["Missões", "SEMIADESPA", "os missionários e os campos"], ["Ação Social", "Ação da Fé", "cestas, visitas e doações"], ["Escola Bíblica Dominical", "EBD", "as classes e as revistas"], ["Secretaria da Família", "Família", "noivos, casais, pais e filhos"]]),
    "os 8, com os nomes e os textos aprovados", l.map((d) => [d.nome, d.sigla, d.quem]));
  ok(l.every((d) => !d.podeExcluir && d.lider === null) && l[6].cargo === "Superintendente geral" && l[1].cargo === "Líder geral", "nenhum dos 8 se exclui; na EBD, superintendente");
  await q("INSERT INTO MembrosMinisterios (MembroId, DepartamentoId) VALUES (@a, @d), (@b, @d)", { a: fichas[3].id, b: fichas[4].id, d: dep.SEMIADESPA });
  await q("INSERT INTO MembrosMinisterios (MembroId, DepartamentoId, EncerradoEm) VALUES (@a, @d, SYSUTCDATETIME())", { a: fichas[5].id, d: dep.SEMIADESPA });
  const contados = Number(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Status = N'ATIVO' AND DepartamentoId = @d", { d: UMA }));
  l = await lista();
  ok(l[1].pessoas === contados && l[4].pessoas === 2, "as pessoas: o departamento da ficha; na secretaria, quem serve nela hoje", [l[1].pessoas, contados, l[4].pessoas]);

  // de 12 a 17: a de 14 e o de 16 saem da Mocidade; a de 11 que a secretaria pôs na Mocidade fica
  const quatorze = await pessoa("Moça de 14", { nasc: "2013-01-01", sexo: "F", em: UMA }), dezesseis = await pessoa("Moço de 16", { nasc: "2011-01-01", em: UMA }), casado17 = await pessoa("Casado de 17", { nasc: "2010-01-01", civil: "CASADO", em: UHA });
  const naMocidade = await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Status = N'ATIVO' AND DepartamentoId = @d", { d: UMA });
  const ADOL = { tipo: "DEPARTAMENTO", nome: "União de Adolescentes", de: "12", ate: "17", paraQuem: "TODOS", porQue: "Os adolescentes somem no meio dos jovens." };
  const previa = (x) => DEPS(GERAL, "GET", "previa", { query: { de: "12", ate: "17", paraQuem: "TODOS", ...x } });
  const p = (await previa()).body, choque = (p.choques || [])[0] || {};
  ok(p.choques.length === 1 && choque.curto === "Mocidade" && choque.faixa === "de 12 a 17 anos" && choque.fica === "de 18 a 30 anos" && choque.saem === p.total && p.semDepartamento === 0, "a prévia: de quem sai, quantos e com que idade a Mocidade fica", p);
  ok(/Mocidade.*dois pedaços/.test((await previa({ de: "15", ate: "20" })).body.recusa || "") && /Crianças/.test((await previa({ de: "0", ate: "11" })).body.recusa || ""), "partir a Mocidade em dois ou engolir as Crianças: a prévia já diz que não dá");
  const soElas = (await previa({ ate: "20", paraQuem: "MULHERES" })).body.recusa || "";
  ok(/Mocidade é de 12 a 30 anos, para homens e mulheres, e ficaria com idades diferentes/.test(soElas) && !/pedaços/.test(soElas), "só mulheres dentro da Mocidade: a recusa diz o motivo certo", soElas);
  const quantosDeps = () => escalar("SELECT COUNT(*) FROM Departamentos");
  const n0 = await quantosDeps();
  const ruins = [[{ nome: "Departamento de casais" }, 400], [{ porQue: "" }, 400], [{ de: "15", ate: "20" }, 409], [{ nome: "uniao de mocidade" }, 409], [{ nome: "EBD" }, 409], [{ ate: "20", paraQuem: "HOMENS" }, 409], [{ tipo: "SECRETARIA_ADJUNTA" }, 400], [{ nome: { a: 1 } }, 400]];
  for (const [x, status] of ruins) { const r = await DEPS(GERAL, "POST", "criar", { corpo: { ...ADOL, ...x } }); ok(r.status === status && !!r.body.mensagem, `não cria: ${JSON.stringify(x)}`, resumo(r)); }
  ok(await quantosDeps() === n0, "nada ficou gravado pela metade");
  for (const [t, st] of [[null, 401], [SECRETARIA, 403], [L.LIDER(997902, ["pessoas", "estrutura"], [IPE, JATOBA], "AREA"), 403], [L.GERAL(997903, ["financeiro"]), 403]])
    for (const [m, a] of [["GET", ""], ["GET", "previa"], ["POST", "criar"], ["POST", "excluir"]]) { const r = await DEPS(t, m, a, { corpo: ADOL, id: a === "excluir" ? UMA : undefined }); ok(r.status === st, `${m} ${a || "lista"}: ${st}`, resumo(r)); }
  let r = await DEPS(GERAL, "POST", "criar", { corpo: ADOL });
  let adol = r.body.id;
  ok(r.status === 201 && r.body.passaram === p.total && p.total >= 2, "criado: passam exatamente os que a prévia disse", [resumo(r), p.total]);
  ok(await onde(quatorze) === adol && await onde(dezesseis) === adol && await onde(casado17) === UHA && await onde(fichas.find((f) => f.nome.startsWith("Menina de 11")).id) === UMA
    && Number(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Status = N'ATIVO' AND DepartamentoId = @d", { d: UMA })) === naMocidade - p.total, "os de 12 a 17 mudam; o casado fica nos Homens, e a de 11 que a secretaria adiantou, na Mocidade");
  ok((await doNome("União de Mocidade")).quem === "de 18 a 30 anos" && (await doNome("União de Adolescentes")).quem === "de 12 a 17 anos", "a lista: a Mocidade fica de 18 a 30");
  ok((await rotina()).passaram === 0, "a rotina do dia seguinte não desfaz");
  await q("UPDATE MembroReferencia SET DataNascimento = '2009-03-01' WHERE MembroId = @id", { id: dezesseis });
  ok((await rotina()).passaram === 1 && await onde(dezesseis) === UMA, "fez 18: volta à Mocidade");
  const cargosDele = await q("SELECT Nome, Nivel, Cobrado, TermoModelo FROM EstruturaCargos WHERE DepartamentoId = @d ORDER BY CargoId", { d: adol });
  ok(cargosDele.map((c) => c.Nome).sort().join("|") === "Líder de área de União de Adolescentes|Líder geral de União de Adolescentes|Líder local de União de Adolescentes"
    && (await um("SELECT Codigo, Tipo FROM FinCentrosCusto WHERE DepartamentoId = @d", { d: adol })).Codigo === `DEP_${adol}`, "com os três cargos de quem lidera e o centro de custo", cargosDele);
  const ficou = await um("SELECT PorQue, CriadoPor, CriadoEm FROM Departamentos WHERE DepartamentoId = @d", { d: adol });
  ok(ficou.PorQue === ADOL.porQue && Number(ficou.CriadoPor) === secG && !!ficou.CriadoEm && Number(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'Departamentos' AND RegistroId = @d AND Acao LIKE N'Criou%'", { d: adol })) === 1, "o porquê, quem criou e quando, também na trilha", ficou);
  // o Excluir (30/12/2026): as pessoas não seguram; voltam ao departamento da idade de hoje
  const fotoDasPessoas = () => q("SELECT MembroId AS id, DepartamentoId AS d, Status AS s FROM MembroReferencia WHERE MembroId >= 997000 ORDER BY MembroId");
  const depois = Object.fromEntries((await fotoDasPessoas()).map((x) => [x.id, x.d]));
  // três que a idade não explica: sem a data, com a trilha de antes; sem a data e sem a trilha; e quem já saiu do rol
  const quinze = await pessoa("Quinze que saiu do rol", { nasc: "2011-06-01", em: adol, status: "DESLIGADO" }), semTrilha = await pessoa("Sem data e sem trilha", { em: adol });
  const comTrilha = await pessoa("Com data, que depois sumiu", { nasc: "2012-06-01", em: UMA });
  ok((await rotina()).passaram === 1 && await onde(comTrilha) === adol, "a rotina põe no criado quem tem a idade dele");
  await q("UPDATE MembroReferencia SET DataNascimento = NULL WHERE MembroId = @id", { id: comTrilha });
  ok((await doNome("União de Adolescentes")).podeExcluir === true, "com gente e sem história, a lista mostra o Excluir");
  const pv = await DEPS(GERAL, "GET", "previa-excluir", { id: adol }), nele = Number(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE DepartamentoId = @d", { d: adol }));
  ok(pv.status === 200 && pv.body.total === nele && pv.body.semDepartamento === 1 && pv.body.destinos.reduce((s, x) => s + x.pessoas, 0) === nele - 1
    && JSON.stringify(pv.body.voltam) === JSON.stringify([{ nome: "União de Mocidade", curto: "Mocidade", fica: "de 12 a 30 anos" }]), "a prévia: para onde vai cada um, 1 sem departamento, e a Mocidade volta a ser de 12 a 30", resumo(pv));
  ok((await doNome("União de Mocidade")).quem === "de 18 a 30 anos" && Number(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE DepartamentoId = @d", { d: adol })) === nele, "a prévia não muda nada");
  for (const porQue of [undefined, "engano", "x".repeat(501)]) ok((await DEPS(GERAL, "POST", "excluir", { id: adol, corpo: { porQue } })).status === 400, "sem o porquê (ou curto, ou comprido), 400");
  for (const t of [L.LIDER(997901, ["pessoas", "estrutura"], [IPE]), SECRETARIA]) ok((await DEPS(t, "GET", "previa-excluir", { id: adol })).status === 403 && (await DEPS(t, "POST", "excluir", { id: adol, corpo: ENGANO })).status === 403, "só a Secretaria Geral: 403");
  // com um líder posto, nem a prévia nem o Excluir: e ninguém sai do lugar
  const kAdol = Number(await escalar("SELECT CargoId FROM EstruturaCargos WHERE DepartamentoId = @d AND Nivel = N'CONGREGACAO'", { d: adol }));
  await q("INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) VALUES (@k, 1, N'CONGREGACAO', @c, @m, '2027-01-01', '2027-12-31')", { k: kAdol, c: ipe, m: quatorze });
  const antesDoLider = JSON.stringify(await fotoDasPessoas()), rl = await DEPS(GERAL, "POST", "excluir", { id: adol, corpo: ENGANO });
  ok(rl.status === 409 && /já tem líder/.test(rl.body.mensagem) && JSON.stringify(await fotoDasPessoas()) === antesDoLider && (await doNome("União de Mocidade")).quem === "de 18 a 30 anos", "com líder posto: 409, e tudo fica como estava", resumo(rl));
  await q("DELETE FROM EstruturaMandatos WHERE CargoId = @k", { k: kAdol });
  r = await DEPS(GERAL, "POST", "excluir", { id: adol, corpo: ENGANO });
  ok(r.status === 200 && r.body.voltaram === nele && !(await doNome("União de Adolescentes")) && (await doNome("União de Mocidade")).quem === "de 12 a 30 anos", "excluído: todos saem dele, e a Mocidade volta a ser de 12 a 30", resumo(r));
  ok(await onde(quatorze) === UMA && await onde(quinze) === UMA && await onde(comTrilha) === UMA && !(await onde(semTrilha)), "o de 14, o que saiu do rol e o sem data (pela trilha) na Mocidade; o sem data e sem trilha, sem departamento",
    [await onde(quatorze), await onde(quinze), await onde(comTrilha), await onde(semTrilha)]);
  ok((await fotoDasPessoas()).every((x) => [quinze, semTrilha, comTrilha].includes(Number(x.id)) || (depois[x.id] === adol ? x.d !== adol : x.d === depois[x.id])), "quem não era dele não se mexe");
  ok(Number(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'MembroReferencia' AND Acao LIKE N'Voltou ao departamento%'")) === nele && /engano/.test(await escalar("SELECT DadosDepois FROM AuditLog WHERE Tabela = N'Departamentos' AND RegistroId = @d AND Acao LIKE N'Excluiu%'", { d: adol })), "cada um na trilha, e o porquê também");
  ok((await rotina()).passaram === 0, "e a rotina do dia seguinte não mexe em ninguém");
  await q("DELETE FROM MembroReferencia WHERE MembroId IN (@a, @b, @c)", { a: quinze, b: semTrilha, c: comTrilha });
  // o Excluir no mesmo instante da rotina das 7h e de outro Excluir: ninguém fica para trás nem é passado para um departamento que sumiu
  for (let i = 1; i <= 3; i++) {
    const c = await DEPS(GERAL, "POST", "criar", { corpo: ADOL }), antesDaCorrida = await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE DepartamentoId = @d", { d: c.body.id });
    const res = await corrida(secG, [{ excluir: c.body.id, ...ENGANO }, { excluir: c.body.id, ...ENGANO }, { rotina: "2027-02-28" }, { rotina: "2027-02-28" }]);
    ok(c.status === 201 && Number(antesDaCorrida) > 0 && res.slice(0, 2).map((x) => x.status).sort().join() === "200,404" && res.slice(2).every((x) => x.status === 200)
      && !Number(await escalar("SELECT COUNT(*) FROM Departamentos WHERE DepartamentoId = @d", { d: c.body.id })) && await onde(quatorze) === UMA && (await rotina()).passaram === 0,
    `a corrida do excluir (${i}): um exclui, o outro não acha mais, a rotina termina, e todos no lugar`, res);
  }
  // de novo, para o resto do roteiro (que o usa com os líderes)
  r = await DEPS(GERAL, "POST", "criar", { corpo: ADOL });
  adol = r.body.id;
  ok(r.status === 201, "criar de novo com o mesmo nome, depois de excluído", resumo(r));
  ok((await DEPS(GERAL, "POST", "excluir", { id: UMA, corpo: ENGANO })).status === 409 && (await DEPS(GERAL, "POST", "excluir", { id: 999999, corpo: ENGANO })).status === 404 && (await DEPS(GERAL, "GET", "previa-excluir", { id: UMA })).status === 409, "um dos 8 não se exclui (409); o que não existe, 404");
  ok(/50233|criado pela tela/.test(await recusa(voltar)), "a volta da 233 se recusa quando já há departamento criado");
  r = await DEPS(GERAL, "POST", "criar", { corpo: { tipo: "SECRETARIA_ADJUNTA", nome: "Capelania", servico: "visitas ao hospital", porQue: "Já visitamos o hospital toda semana." } });
  const capelania = r.body.id;
  ok(r.status === 201 && r.body.passaram === 0 && (await doNome("Capelania")).quem === "visitas ao hospital" && (await doNome("Capelania")).podeExcluir, "a secretaria: diz o serviço, não muda ninguém de departamento, e vazia pode ser excluída", resumo(r));
  // mudar o nome (Catálogos): os cargos do criado levam o nome; o resto do catálogo, não
  const catalogo = (corpo, metodo = "POST", id) => chamarRota("GestaoCatalogos/index.js", { metodo, token: GERAL, corpo, binding: { catalogo: "departamentos", ...(id ? { id: String(id) } : {}) } });
  const centro = (d) => escalar("SELECT Nome FROM FinCentrosCusto WHERE DepartamentoId = @d AND CongregacaoId IS NULL AND AreaId IS NULL", { d });
  await catalogo({ id: capelania, nome: "Capelania Hospitalar" }); await catalogo({ id: EBD, nome: "Escola Dominical" });
  ok(await centro(capelania) === "Capelania Hospitalar" && await centro(EBD) === "Escola Dominical", "e para o centro de custo geral, do criado e dos 8", [await centro(capelania), await centro(EBD)]);
  ok(Number(await escalar("SELECT COUNT(*) FROM EstruturaCargos WHERE DepartamentoId = @d AND Nome LIKE N'%de Capelania Hospitalar'", { d: capelania })) === 3 && await escalar("SELECT Nome FROM EstruturaCargos WHERE DepartamentoId = @d AND Nivel = N'GERAL'", { d: EBD }) === "Superintendente geral da EBD",
    "o nome novo vai para os cargos do criado; os dos 8 ficam (o acesso do líder geral é pelo nome do cargo)");
  await catalogo({ id: EBD, nome: "Escola Bíblica Dominical" });
  ok(await centro(EBD) === "Escola Bíblica Dominical", "de volta ao nome de antes, o centro também");
  for (const nome of ["União de Mocidade", " uniao DE mocidade ", "ebd", "União de Adolescentes"]) { const y = await catalogo({ id: capelania, nome }); ok(y.status === 409 && /Já existe/.test(y.body.mensagem) && !!(await doNome("Capelania Hospitalar")), `o nome de outro (${nome}): 409 e nada muda`, resumo(y)); }
  ok((await catalogo({ id: capelania, nome: "Capelania hospitalar" })).status === 200 && (await catalogo({ id: capelania, nome: "Capelania Hospitalar" })).status === 200, "o próprio nome, com outra maiúscula, passa");
  // o "Excluir" da lista é o que o servidor faria: cada uso que a contagem de pessoas não vê
  const podeExcluir = async () => (await doNome("Capelania Hospitalar")).podeExcluir;
  for (const [uso, por, tirar] of [
    ["quem já serviu nela", "INSERT INTO MembrosMinisterios (MembroId, DepartamentoId, EncerradoEm) VALUES (@m, @d, SYSUTCDATETIME())", "DELETE FROM MembrosMinisterios WHERE MembroId = @m AND DepartamentoId = @d"],
    ["dinheiro no centro de custo", "INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, CriadoPor) SELECT CentroCustoId, 'ABERTURA', 10, '2027-02-28', @m FROM FinCentrosCusto WHERE DepartamentoId = @d", "DELETE m FROM FinMovimentosCentro m JOIN FinCentrosCusto f ON f.CentroCustoId = m.CentroCustoId WHERE f.DepartamentoId = @d AND @m = @m"]]) {
    await q(por, { d: capelania, m: secG });
    const mostra = await podeExcluir(), y = await DEPS(GERAL, "POST", "excluir", { id: capelania, corpo: ENGANO });
    ok(y.status === 409 && mostra === false && (await doNome("Capelania Hospitalar")).pessoas === 0, `com ${uso}: a lista não mostra Excluir, e o servidor recusa`, [mostra, resumo(y)]);
    await q(tirar, { d: capelania, m: secG });
    ok(await podeExcluir() === true, "tirado o uso, volta a mostrar");
  }
  await q("UPDATE MembroReferencia SET DepartamentoId = @d WHERE MembroId = @m", { d: UHA, m: secG });
  ok((await catalogo({ nome: "Outro", sigla: "OUTRO" })).status === 409 && (await catalogo(undefined, "DELETE", capelania)).status === 409 && (await catalogo({ id: capelania, tipo: "DEPARTAMENTO" })).status === 409, "pelo catálogo antigo não se cria, não se exclui e não se muda o tipo (409)");
  r = await DEPS(GERAL, "POST", "excluir", { id: capelania, corpo: ENGANO });
  ok(r.status === 200 && !Number(await escalar("SELECT (SELECT COUNT(*) FROM EstruturaCargos WHERE DepartamentoId = @d) + (SELECT COUNT(*) FROM FinCentrosCusto WHERE DepartamentoId = @d) + (SELECT COUNT(*) FROM Departamentos WHERE DepartamentoId = @d)", { d: capelania })), "excluída, com os cargos e o centro de custo", resumo(r));

  console.log("== a corrida do criar: quatro processos no mesmo instante ==");
  // de 118 em diante não há ninguém: o que vencer se exclui depois
  const CEM = { ...ADOL, nome: "Centenários E2E244", de: "118", ate: "120" };
  for (const [caso, corpos] of [["o mesmo nome", [1, 2, 3, 4].map(() => CEM)], ["a mesma faixa com nomes diferentes", [1, 2, 3, 4].map((i) => ({ ...CEM, nome: `Centenários ${i} E2E244` }))]]) {
    const nAntes = await quantosDeps(), res = await corrida(secG, corpos);
    const nasceram = await q(`SELECT d.DepartamentoId AS id, (SELECT COUNT(*) FROM EstruturaCargos c WHERE c.DepartamentoId = d.DepartamentoId) AS cargos, (SELECT COUNT(*) FROM FinCentrosCusto f WHERE f.DepartamentoId = d.DepartamentoId) AS centros
      FROM Departamentos d WHERE d.Nome LIKE N'Centenários%'`);
    ok(res.map((x) => x.status).sort().join() === "201,409,409,409" && await quantosDeps() === nAntes + 1 && nasceram.length === 1 && Number(nasceram[0].cargos) === 3 && Number(nasceram[0].centros) === 1,
      `${caso}: um criado, com 3 cargos e 1 centro de custo, e três recusados (409)`, [res, nasceram]);
    for (const x of nasceram) ok((await DEPS(GERAL, "POST", "excluir", { id: x.id, corpo: ENGANO })).status === 200, "e ele se exclui");
  }
  // o mesmo nome no mesmo instante: dois departamentos mudando de nome, e um mudando enquanto outro nasce com ele
  const SEC = { tipo: "SECRETARIA_ADJUNTA", servico: "de mentira", porQue: "Para a prova da corrida dos nomes." };
  const par = [];
  for (const nome of ["Zeladoria E2E244", "Recepção E2E244"]) par.push((await DEPS(GERAL, "POST", "criar", { corpo: { ...SEC, nome } })).body.id);
  const nomes = async (d) => { const x = await um(`SELECT d.Nome AS dep, f.Nome AS centro, (SELECT COUNT(*) FROM EstruturaCargos c WHERE c.DepartamentoId = d.DepartamentoId AND c.Nome LIKE N'% de ' + d.Nome) AS cargos
    FROM Departamentos d JOIN FinCentrosCusto f ON f.DepartamentoId = d.DepartamentoId WHERE d.DepartamentoId = @d`, { d }); return [x.dep, x.centro, Number(x.cargos)]; };
  for (let i = 1; i <= 3; i++) {
    const nome = `Mesmo Nome ${i} E2E244`, antesDela = await Promise.all(par.map(nomes)), res = await corrida(secG, par.map((id) => ({ id, nome }))), depois = await Promise.all(par.map(nomes));
    const venceu = res.findIndex((x) => x.status === 200), perdeu = 1 - venceu;
    ok(res.map((x) => x.status).sort().join() === "200,409" && depois[venceu].join() === [nome, nome, 3].join() && depois[perdeu].join() === antesDela[perdeu].join(),
      `dois mudando para o mesmo nome (${i}): um muda inteiro (nome, centro e cargos), e o recusado fica como estava`, [res, depois]);
  }
  for (let i = 1; i <= 2; i++) {
    const nome = `Nome Disputado ${i} E2E244`, res = await corrida(secG, [{ id: par[0], nome }, { ...SEC, nome }]);
    const deles = await q("SELECT DepartamentoId AS id FROM Departamentos WHERE Nome = @nome", { nome });
    ok(deles.length === 1 && res.filter((x) => x.status === 409).length === 1, `mudar o nome e criar com o mesmo nome (${i}): só um fica com ele`, res);
    for (const x of deles) if (Number(x.id) !== par[0]) await DEPS(GERAL, "POST", "excluir", { id: x.id, corpo: ENGANO });
  }
  for (const id of par) ok((await DEPS(GERAL, "POST", "excluir", { id, corpo: ENGANO })).status === 200, "a secretaria da prova se exclui");

  console.log("== quem lidera, em cada nível ==");
  const hoje = L.hojeBr();
  const cargo = async (d, nivel) => Number(await escalar("SELECT CargoId FROM EstruturaCargos WHERE DepartamentoId = @d AND Nivel = @n", { d, n: nivel }));
  const dirigente = Number(await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Dirigente'"));
  const davi = await pessoa("Davi Dirigente", { nasc: "1975-01-01", em: UHA, cargo: "PASTOR" }), pastor = await pessoa("Pedro Pastor", { nasc: "1972-01-01", em: UHA, c: jatoba, cargo: "PASTOR" });
  const lia = await pessoa("Lia Líder", { nasc: "1999-01-01", sexo: "F", em: UMA }), ari = await pessoa("Ari da Área", { nasc: "1999-01-01", em: UMA, c: jatoba }), gil = await pessoa("Gil Geral", { nasc: "1980-01-01", em: UHA, c: cedro });
  await q("INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) VALUES (@k, 1, N'CONGREGACAO', @c, @m, @h, '2027-12-31')", { k: dirigente, c: ipe, m: davi, h: hoje });
  const LOCAL = L.LIDER(davi, ["estrutura"], [IPE]), AREA = L.LIDER(pastor, ["estrutura"], [IPE, JATOBA], "AREA"), SO_ESTRUTURA = L.GERAL(secG, ["estrutura"]);
  const ver = async (token, query) => ESTRUTURA(token, "GET", "departamentos", { query });
  const por = (token, cargoId, tipo, id, membroId, inicio = hoje) => ESTRUTURA(token, "POST", "mandatos", { corpo: { cargoId, posicao: 1, lugar: { tipo, id }, membroId, inicio } });
  r = await ver(LOCAL);
  ok(r.status === 200 && r.body.nivel === "local" && r.body.lugar.nome === IPE && r.body.linhas.length === 9 && r.body.linhas.every((x) => x.acao === "POR" && !x.lider) && r.body.linhas.find((x) => x.curto === "EBD").cargo === "Superintendente local", "o dirigente: todos os da congregação dele, e pode pôr em cada um", resumo(r));
  ok(r.body.linhas.find((x) => x.id === UMA).pessoas === Number(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Status = N'ATIVO' AND DepartamentoId = @d AND CongregacaoId = @c", { d: UMA, c: ipe })), "com as pessoas da congregação");
  r = await por(LOCAL, await cargo(UMA, "CONGREGACAO"), "CONGREGACAO", ipe, lia);
  ok(r.status === 201, "o dirigente põe a líder local", resumo(r));
  let x = (await ver(LOCAL)).body.linhas.find((d) => d.id === UMA);
  ok(x.acao === "TROCAR" && x.lider.nome.startsWith("Lia Líder") && x.lider.inicio === hoje && x.lider.fim === "2027-12-31" && x.lider.comecou, "a Lia aparece, com Trocar", x);
  ok((await ver(L.LIDER(lia, ["estrutura"], [IPE]))).body.linhas.find((d) => d.id === UMA).acao === null, "a própria Lia não se troca");
  r = await ver(AREA);
  const linha = (nome) => r.body.linhas.find((c) => c.nome === nome);
  ok(r.body.nivel === "area" && r.body.departamento.nome === "União de Mocidade" && r.body.departamento.gente === "Jovens" && r.body.lider.acao === "POR" && r.body.linhas.length === 2, "o pastor de área: abre na Mocidade, e põe o líder de área", resumo(r));
  ok(linha(IPE).acao === null && linha(JATOBA).acao === "POR", "o local do Ipê quem troca é o dirigente; o do Jatobá, sem dirigente, o pastor põe", r.body.linhas);
  ok((await por(AREA, await cargo(EBD, "CONGREGACAO"), "CONGREGACAO", ipe, lia)).status === 403 && (await por(LOCAL, await cargo(UMA, "AREA"), "AREA", alfa, ari)).status >= 403, "e o servidor recusa o que a tela não mostra");
  ok((await por(AREA, await cargo(UMA, "AREA"), "AREA", alfa, ari)).status === 201, "o pastor põe o líder de área");
  r = await ver(SO_ESTRUTURA);
  const daAlfa = r.body.linhas.find((a) => a.id === alfa), daBeta = r.body.linhas.find((a) => a.id === beta);
  ok(r.body.nivel === "geral" && r.body.lider.acao === null && daAlfa.lider.nome.startsWith("Ari") && daAlfa.comLider === 1 && daAlfa.congregacoes === 2 && daBeta.lider === null && daBeta.acao === "POR" && r.body.comLider === 1, "a Geral: os líderes de área, as congregações com líder local; sem as Permissões, não põe o geral", resumo(r));
  r = await ver(GERAL, { departamento: UHA });
  ok(r.body.departamento.nome === "União de Homens" && r.body.lider.acao === "POR", "a Geral com as Permissões põe o líder geral", resumo(r));
  ok((await por(GERAL, await cargo(UHA, "GERAL"), "GLOBAL", undefined, gil)).status === 201 && (await doNome("União de Homens")).lider.startsWith("Gil Geral"), "posto, aparece na lista das Configurações");
  r = await ver(GERAL, { departamento: adol, area: beta });
  ok(r.body.nivel === "area" && r.body.linhas[0].nome === CEDRO && r.body.linhas[0].acao === "POR", "a Geral abre a área e põe em qualquer congregação, também no departamento criado", resumo(r));
  r = await por(GERAL, await cargo(adol, "GERAL"), "GLOBAL", undefined, await pessoa("Nina Nova", { nasc: "1985-01-01", sexo: "F", em: USA }));
  ok(r.status === 201 && (await doNome("União de Adolescentes")).lider.startsWith("Nina"), "o líder geral do criado", resumo(r));
  const m = (await ver(LOCAL)).body.linhas.find((d) => d.id === UMA).lider.mandatoId;
  r = await ESTRUTURA(LOCAL, "POST", "tirar", { id: m, corpo: { motivo: "Mudou de cidade, de mentira." } });
  ok(r.status === 200 && (await ver(LOCAL)).body.linhas.find((d) => d.id === UMA).acao === "POR", "trocar: tirado do cargo, a linha volta a Pôr", resumo(r));

  console.log("== fora do alcance e lixo ==");
  const nada = [await ver(LOCAL, { congregacao: cedro }), await ver(LOCAL, { congregacao: 999999 }), await ver(LOCAL, { area: alfa }), await ver(AREA, { area: beta }), await ver(AREA, { area: 999999 }), await ver(GERAL, { departamento: 999999 })];
  ok(nada.every((y) => y.status === 404 && JSON.stringify(y.body) === JSON.stringify(nada[0].body)), "outra congregação, outra área e o que não existe: o mesmo 404", nada.map(resumo));
  for (const ruim of ["abc", "-1", "1;DROP", "0", "99999999999"]) ok((await ver(GERAL, { departamento: ruim })).status === 400 && (await ver(GERAL, { area: ruim })).status === 400, `o id ${ruim}: 400`);
  ok((await ver(null)).status === 401 && (await ver(SECRETARIA)).status === 403, "sem entrar, 401; sem a Estrutura, 403");
  for (const lixo of L.LIXO) for (const campo of ["tipo", "nome", "de", "ate", "paraQuem", "porQue"]) {
    const antesDoLixo = await quantosDeps(), y = await DEPS(GERAL, "POST", "criar", { corpo: { ...ADOL, nome: "Lixo de mentira", de: "60", ate: "120", [campo]: lixo } });
    if (![400, 409].includes(y.status) && !(y.status === 201 && ["nome", "ate", "porQue", "paraQuem", "de"].includes(campo))) ok(false, `lixo em ${campo}: ${JSON.stringify(lixo)}`, resumo(y));
    if (y.status !== 201 && await quantosDeps() !== antesDoLixo) ok(false, `o lixo em ${campo} gravou`, resumo(y));
    if (y.status === 201) await DEPS(GERAL, "POST", "excluir", { id: y.body.id, corpo: ENGANO });
  }
  ok(true, "lixo em cada campo do criar: nenhum 500");
}

principal().then(() => L.fim("e2e-244 (os departamentos pela idade)")).catch((e) => { ok(false, "o roteiro parou no meio", e && e.stack); L.fim("e2e-244 (os departamentos pela idade)"); });
