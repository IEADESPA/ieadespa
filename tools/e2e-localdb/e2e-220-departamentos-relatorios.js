// e2e-220-departamentos-relatorios.js — issue #194 (r39, aprovada em 18/12/2026): OS RELATÓRIOS DOS DEPARTAMENTOS E DAS SECRETARIAS A PARTIR DE 2027, a parte
// de dentro (migrações 220 a 222 e as rotas DepRelatorios e DepComprovantes), contra o SQL Server de verdade. Base: cenario-200. Banco próprio:
//   E2E_INSTANCIA=psc8 E2E_BANCO=ieadespa_deptos194 E2E_CS='Server=(localdb)\psc8;Database=ieadespa_deptos194;Integrated Security=true;Connect Timeout=30' \
//   BASE=cenario-200 bash rodar.sh roteiro e2e-220-departamentos-relatorios.js
// Cobre:
// - 2026 IGUAL: o caminho antigo inteiro antes e depois das migrações (o mesmo formulário, as mesmas respostas) e nenhum dado de 2026 mexido (a soma de
//   verificação das 6 tabelas antigas, coluna a coluna, antes, depois de aplicar 3 vezes e depois da volta);
// - as migrações 220 a 222: 3 vezes, a volta de cada uma (VOLTA-NNN) num banco sem relatório de 2027, e a volta que se recusa quando já há dado;
// - o mês de 2027 inteiro: guardar, o comprovante, enviar, confirmar, corrigir, devolver, aceitar, o lote; quem preenche quando o limite passa; a EBD;
// - o dinheiro: a conta, o que não bate (o aviso, completar, corrigir), o lançamento no centro de custo, o estorno;
// - as regras (campo, rateio, prazos), o painel, a fila, o consolidado e o mês a mês;
// - as corridas e a bateria de segurança (cada nível, outra congregação, outro departamento, lixo, o 404 igual).
// O dia é o do relogio.js. Dados de mentira.
const RELOGIO = require("./relogio");
RELOGIO.fixar("2026-12-10T15:00:00Z");
const L = require("./lib");
const { q, um, escalar, ok, fim, chamar, GET, POST, API, path, LIXO, sessao, aplicarMigracao } = L;
const fs = require("fs");
const { spawn } = require("child_process");

const st = require(path.join(API, "shared/storage.js"));
const guardadas = [], apagadas = [];
st.salvarComprovanteCentro = async (buffer, tipo) => { const nome = `ccm-${Date.now()}-e2e${guardadas.length}`; guardadas.push({ nome, tipo }); return nome; };
st.excluirDocumento = async (nome) => { apagadas.push(nome); return true; };
st.urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas=teste`;

const ANTIGA = require(path.join(API, "GestaoRelatoriosDepartamentais/index.js"));
const H = require(path.join(API, "DepRelatorios/index.js"));
const HC = require(path.join(API, "DepComprovantes/index.js"));
const CENTROS = require(path.join(API, "FinCentrosCusto/index.js"));

const PNG = { tipo: "image/png", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", nome: "pix.png" };
const IPE = "Ipê E2E194", JATOBA = "Jatobá E2E194", CEDRO = "Cedro E2E194";
const M = { localUma: 7922001, dirigente: 7922002, area: 7922003, geralUma: 7922004, secretaria: 7922005, tesoureira: 7922006, pastorArea: 7922007, superEbd: 7922008 };
const dia = (d) => RELOGIO.fixar(`${d}T15:00:00Z`);

const TABELAS_ANTIGAS = {
  RelatoriosDepartamentais: "RelatorioDepartamentalId, CongregacaoId, DepartamentoId, MesReferencia, AnoReferencia, SchemaRelatorioId, Status, Atrasado, EventosLocal, EventosArea, EventosGeral, IntegracaoConversao, IntegracaoReconciliacao, IntegracaoDeOutraIgreja, CriadoPor, DataEnvio, CriadoEm, AtualizadoEm, ValorManualParaGeral, ValorParaGeral, ValorParaLocal",
  ValoresCampoRelatorioDepartamental: "*", ContribuintesMensalidadeDepartamental: "*", AprovacoesRelatorioDepartamental: "*",
  SchemasRelatorioDepartamental: "*", CamposFormularioDepartamental: "*",
};
/** a soma de verificação do que existia em 2026 (as versões de formulário e os relatórios de antes), coluna a coluna */
async function retrato2026() {
  const partes = [];
  for (const [t, cols] of Object.entries(TABELAS_ANTIGAS)) {
    const onde = t === "RelatoriosDepartamentais" ? "WHERE AnoReferencia < 2027" : t === "SchemasRelatorioDepartamental" ? "WHERE DataVigenciaFim IS NULL"
      : t === "CamposFormularioDepartamental" ? "WHERE SchemaRelatorioId IN (SELECT SchemaRelatorioId FROM SchemasRelatorioDepartamental WHERE DataVigenciaFim IS NULL)"
        : "WHERE RelatorioDepartamentalId IN (SELECT RelatorioDepartamentalId FROM RelatoriosDepartamentais WHERE AnoReferencia < 2027)";
    partes.push(`${t}:${JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(BINARY_CHECKSUM(${cols})) c FROM ${t} ${onde}`))}`);
  }
  return partes.join("|");
}
/** o esquema (tabelas, colunas, índices, regras) que as três migrações podem mexer */
const esquema = async () => JSON.stringify(await q(`SELECT o.name AS o, c.name AS c FROM sys.columns c JOIN sys.objects o ON o.object_id = c.object_id
  WHERE o.type = 'U' AND (o.name LIKE 'Dep%' OR o.name LIKE '%RelatorioDepartamental' OR o.name LIKE 'RelatoriosDep%' OR o.name = 'FinCentrosCusto')
  UNION ALL SELECT o.name, i.name FROM sys.indexes i JOIN sys.objects o ON o.object_id = i.object_id WHERE i.name IS NOT NULL AND o.type = 'U'
    AND (o.name LIKE 'Dep%' OR o.name LIKE '%RelatorioDepartamental' OR o.name LIKE 'RelatoriosDep%' OR o.name = 'FinCentrosCusto')
  UNION ALL SELECT N'regra', Chave FROM NotificacaoRegras ORDER BY 1, 2`));
async function voltar(numero) {
  const pasta = path.join(API, "..", "sql", "migrations"), nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`));
  await q(new RegExp(`/\\* VOLTA-${numero}([\\s\\S]*?)VOLTA-${numero} \\*/`).exec(fs.readFileSync(path.join(pasta, nome), "utf8"))[1]);
}
const recusa = async (texto) => { try { await (typeof texto === "string" ? q(texto) : texto()); return null; } catch (e) { return String(e.message); } };

const TOK = {};
const spec = {};   // a mesma sessão, para o worker das corridas
function pessoa(nome, membroId, extra) {
  spec[nome] = { tipo: "SESSAO", membroId, extra: { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, permissoes: ["relatorios_departamentais"], ...extra } };
  TOK[nome] = sessao(membroId, spec[nome].extra);
}
async function disparar(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 600;
  return Promise.all(chamadas.map((c) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify({ ...c, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
}
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const estado = (r) => ({ s: r.status, m: r.body && r.body.mensagem, sit: r.body && r.body.relatorio && r.body.relatorio.situacao });

(async () => {
  // ---- o cenário ----
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218]) await aplicarMigracao(n);
  const novo = async (t, p) => Number((await um(`${t}; SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`, p)).id);
  const A1 = await novo("INSERT INTO Areas (Nome) VALUES (N'Área Alfa E2E194')"), A2 = await novo("INSERT INTO Areas (Nome) VALUES (N'Área Beta E2E194')");
  const c1 = await novo("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a)", { n: IPE, a: A1 }), c2 = await novo("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a)", { n: JATOBA, a: A1 });
  const c3 = await novo("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a)", { n: CEDRO, a: A2 });
  const dep = async (s) => Number(await escalar("SELECT DepartamentoId FROM Departamentos WHERE Sigla = @s", { s }));
  const UMA = await dep("UMADESPA"), UCA = await dep("UCADESPA"), EBD = await dep("EBD"), FAM = await dep("FAMILIA"), ACAO = await dep("ACAO_DA_FE");
  ok([UMA, UCA, EBD, FAM, ACAO].every((x) => x > 0), "os departamentos do catálogo");
  const NOMES = { localUma: "Lia Local", dirigente: "Davi Dirigente", area: "Ari da Área", geralUma: "Gil Geral", secretaria: "Sara Secretária", tesoureira: "Tina Tesoureira", pastorArea: "Pedro Pastor", superEbd: "Edna da EBD" };
  for (const [k, id] of Object.entries(M)) await q("INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro) VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO')", { id, n: `${NOMES[k]} E2E194` });
  // 3 jovens em comunhão e 1 congregado no Ipê: o número do cadastro
  for (let i = 0; i < 4; i++) await q("INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, DepartamentoId, Status, SituacaoMembro) VALUES (@id, @n, @c, @d, N'ATIVO', @s)",
    { id: 7922100 + i, n: `Jovem ${i} E2E194`, c: c1, d: UMA, s: i < 3 ? "EM_COMUNHAO" : "CONGREGADO" });
  const cargo = async (nome, nivel, permissoes) => novo("INSERT INTO Papeis (Nome, Nivel, Permissoes) VALUES (@n, @v, @p)", { n: nome, v: nivel, p: permissoes });
  const REL = "reunioes,relatorios_departamentais";
  const pLocal = await cargo("Líder local E2E194", "CONGREGACAO", REL), pDir = await cargo("Dirigente E2E194", "CONGREGACAO", REL), pGeral = await cargo("Líder geral E2E194", "DEPARTAMENTO", REL),
    pSec = await cargo("Secretária E2E194", "GLOBAL", REL);
  const posse = (m, p, tipo, id, d) => q(`INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, DepartamentoId) VALUES (${m}, ${p}, ${tipo ? `N'${tipo}'` : "NULL"}, ${id || "NULL"}, ${d || "NULL"})`);
  await posse(M.localUma, pLocal, "CONGREGACAO", c1, UMA);
  await posse(M.dirigente, pDir, "CONGREGACAO", c1);
  await posse(M.geralUma, pGeral, "DEPARTAMENTO", UMA, UMA);
  await posse(M.secretaria, pSec, "GLOBAL");

  // quem se avisa: os quatro daqui e a Secretaria Geral que a base já tem
  const AVISAR = [M.localUma, M.dirigente, M.geralUma, M.secretaria, ...(await q("SELECT DISTINCT l.MembroId AS Id FROM Lideranca l JOIN Papeis p ON p.PapelId = l.PapelId WHERE p.Nome = N'Secretário Geral' AND l.AtivoAte IS NULL")).map((x) => x.Id)];

  const CARREGAR = () => {
    pessoa("local", M.localUma, { nivel: "CONGREGACAO", escopoCongregacoes: [IPE], departamentoId: UMA });
    pessoa("dirigente", M.dirigente, { nivel: "CONGREGACAO", escopoCongregacoes: [IPE] });
    pessoa("dirigente2", M.dirigente, { nivel: "CONGREGACAO", escopoCongregacoes: [JATOBA] });
    pessoa("dirigente3", M.dirigente, { nivel: "CONGREGACAO", escopoCongregacoes: [CEDRO] });
    pessoa("area", M.area, { nivel: "AREA", escopoCongregacoes: [IPE, JATOBA], departamentoId: UMA });
    pessoa("areaB", M.area, { nivel: "AREA", escopoCongregacoes: [CEDRO], departamentoId: UMA });
    pessoa("pastor", M.pastorArea, { nivel: "AREA", escopoCongregacoes: [IPE, JATOBA] });
    pessoa("geral", M.geralUma, { nivel: "DEPARTAMENTO", escopoCongregacoes: "TODAS", departamentoId: UMA });
    pessoa("geralUca", M.geralUma, { nivel: "DEPARTAMENTO", escopoCongregacoes: "TODAS", departamentoId: UCA });
    pessoa("secretaria", M.secretaria, { nivel: "GLOBAL", escopoCongregacoes: "TODAS" });
    pessoa("tesoureira", M.tesoureira, { nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] });
    pessoa("tesoureiraLocal", M.tesoureira, { nivel: "CONGREGACAO", escopoCongregacoes: [IPE], permissoes: ["financeiro"] });
    pessoa("semPermissao", M.dirigente, { nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] });
  };
  CARREGAR();

  // ---- 2026, antes ----
  console.log("== 2026 pelo caminho antigo, antes das migrações ==");
  /** o mês inteiro de 2026 numa congregação: abre, preenche, envia, aprova; devolve os detalhes de cada passo sem os ids e as horas */
  async function mesDe2026(cong, mes, tokenLocal) {
    const passos = [];
    const p = async (metodo, id, acao, token, corpo) => { const r = await chamar(ANTIGA, { metodo, id, acao, token, corpo }); passos.push(r); return r; };
    const uma = await p("POST", undefined, undefined, tokenLocal, { congregacaoId: cong, departamentoId: UMA, mesReferencia: mes, anoReferencia: 2026 });
    const id = uma.body.relatorioDepartamentalId;
    await p("PUT", id, undefined, tokenLocal, { valores: { casasVisitadas: 7, jovensEvangelizados: 5, oracoesNormais: 4, mensalidades: 120.5, ofertas: 80, campanhas: 30, outros: 9.99 }, eventos: { local: 2, area: 1, geral: 1 },
      integracao: { conversao: 1, reconciliacao: 2, deOutraIgreja: 3 }, contribuintes: [{ nome: "Fulano de Mentira", valor: 60.25 }, { nome: "Beltrana de Mentira", valor: 60.25 }] });
    await p("POST", id, "enviar", tokenLocal, {});
    await p("PUT", id, undefined, tokenLocal, { valores: { ofertas: 1 } });
    await p("POST", id, "aprovar-area", TOK.area, { comentario: "certo" });
    await p("POST", id, "corrigir", TOK.geral, { valores: { ofertas: 90 }, comentario: "a oferta" });
    await p("POST", id, "aprovar-geral", TOK.geral, {});
    const ebd = await p("POST", undefined, undefined, tokenLocal === TOK.local ? TOK.dirigente : tokenLocal, { congregacaoId: cong, departamentoId: EBD, mesReferencia: mes, anoReferencia: 2026 });
    await p("PUT", ebd.body.relatorioDepartamentalId, undefined, TOK.secretaria, { valores: { ofertas: 55, alunosMatriculados: 40 }, valoresSemanais: { alunosPresentes: { 1: 30, 2: 28 }, alunosAusentes: { 1: 10, 2: 12 } } });
    await p("GET", ebd.body.relatorioDepartamentalId, undefined, TOK.secretaria);
    return { ids: [id, ebd.body.relatorioDepartamentalId], passos };
  }
  const SEM = /"(relatorioDepartamentalId|criadoEm|dataEnvio|contribuinteId|congregacaoId|congregacaoNome|mesReferencia|atrasado|nomeMembro)":("[^"]*"|[^,}\]]*)/g;
  const limpo = (passos) => JSON.stringify(passos.map((r) => [r.status, r.body])).replace(SEM, "");
  const antes = await mesDe2026(c1, 10, TOK.local);
  ok(antes.passos[0].status === 201 && antes.passos[2].body.status === "ENVIADO" && antes.passos[6].body.status === "APROVADO_GERAL" && antes.passos[9].body.valores.alunosPresentes === 58,
    "o mês de 2026 inteiro pelo caminho antigo", antes.passos.map((r) => [r.status, r.body && (r.body.status || r.body.mensagem)]));
  const detalhes = async () => { const l = []; for (const id of antes.ids) l.push(JSON.stringify((await chamar(ANTIGA, { id, token: TOK.secretaria })).body)); return l.join("\n"); };
  const schemas = async () => { const l = []; for (const d of [UMA, UCA, EBD, FAM, ACAO]) l.push(JSON.stringify((await chamar(ANTIGA, { token: TOK.secretaria, query: { schema: 1, departamentoId: d } })).body)); return l.join("\n"); };
  const r0 = await retrato2026(), d0 = await detalhes(), s0 = await schemas(), e0 = await esquema();

  // ---- as migrações ----
  console.log("== as migrações 220 a 222: três vezes, a volta e de novo ==");
  for (let i = 0; i < 3; i++) for (const n of [220, 221, 222]) await aplicarMigracao(n);
  const oito = Number(await escalar("SELECT COUNT(*) FROM SchemasRelatorioDepartamental WHERE DataVigenciaFim IS NULL"));
  ok(await retrato2026() === r0, "nenhum dado de 2026 mexido pelas migrações");
  ok(await detalhes() === d0 && await schemas() === s0, "o relatório e o formulário de 2026 respondem igual");
  const versoes = await q("SELECT DepartamentoId, CONVERT(CHAR(10), DataVigenciaInicio, 23) AS D FROM SchemasRelatorioDepartamental WHERE DataVigenciaFim = '99991231'");
  ok(versoes.length === oito && new Set(versoes.map((v) => v.DepartamentoId)).size === oito && versoes.every((v) => v.D === "2027-01-01"), "uma versão de 2027 por departamento, mesmo aplicando 3 vezes", versoes);
  const campos = async (d) => q(`SELECT c.NomeCampo, c.Rotulo, c.Comportamento, c.PermiteSemanal FROM CamposFormularioDepartamental c JOIN SchemasRelatorioDepartamental s ON s.SchemaRelatorioId = c.SchemaRelatorioId
    WHERE s.DepartamentoId = @d AND s.DataVigenciaFim = '99991231' ORDER BY c.Ordem`, { d });
  const nomesUma = (await campos(UMA)).map((c) => c.NomeCampo), camposEbd = await campos(EBD), camposAcao = (await campos(ACAO)).map((c) => c.NomeCampo);
  ok(nomesUma.indexOf("contribuintes") === nomesUma.indexOf("mensalidades") - 1, "os contribuintes logo antes das mensalidades", nomesUma);
  ok(!!camposEbd.find((c) => c.NomeCampo === "alunosMatriculados").PermiteSemanal && !camposEbd.some((c) => c.NomeCampo === "contribuintes") && !camposAcao.includes("contribuintes"),
    "a EBD com os matriculados de cada domingo; sem mensalidade, sem contribuintes");
  const prazos = await q("SELECT DiaLocal, DiaArea, DiaGeral, DiaSecretaria FROM DepPrazos");
  ok(prazos.length === 1 && [prazos[0].DiaLocal, prazos[0].DiaArea, prazos[0].DiaGeral, prazos[0].DiaSecretaria].join() === "10,15,20,25", "os quatro limites: 10, 15, 20 e 25, uma vez só", prazos);
  for (const n of [222, 221, 220]) await voltar(n);
  ok(await esquema() === e0, "a volta da 222, da 221 e da 220 deixa o banco como era", (await esquema()).length - e0.length);
  ok(await retrato2026() === r0 && await detalhes() === d0 && await schemas() === s0, "e os dados de 2026 também");
  for (const n of [220, 221, 222]) await aplicarMigracao(n);
  const semIndice = await q(`SELECT OBJECT_NAME(fk.parent_object_id) AS T, c.name AS C FROM sys.foreign_key_columns fk JOIN sys.columns c ON c.object_id = fk.parent_object_id AND c.column_id = fk.parent_column_id
    WHERE (OBJECT_NAME(fk.parent_object_id) LIKE 'Dep%' OR (OBJECT_NAME(fk.parent_object_id) = 'RelatoriosDepartamentais' AND c.name = 'RegraId')) AND OBJECT_NAME(fk.parent_object_id) <> 'Departamentos' AND c.name NOT IN ('CriadoPor', 'EnviadoPor', 'ConferidoPor')
      AND NOT EXISTS (SELECT 1 FROM sys.index_columns i WHERE i.object_id = fk.parent_object_id AND i.column_id = fk.parent_column_id AND i.key_ordinal = 1)`);
  ok(!semIndice.length, "toda ligação nova tem índice", semIndice);
  for (const [rotulo, t] of Object.entries({ "o rateio sem o número": `INSERT INTO DepRegrasRateio (DepartamentoId, ValeDesde, Mensalidade, Tipo, CriadoPor) VALUES (${UMA}, '20270101', 10, 'PERCENTUAL', ${M.secretaria})`,
    "o rateio de 2026": `INSERT INTO DepRegrasRateio (DepartamentoId, ValeDesde, Mensalidade, Tipo, CriadoPor) VALUES (${UMA}, '20261201', 10, 'TUDO_NO_LOCAL', ${M.secretaria})`,
    "o prazo fora da ordem": "INSERT INTO DepPrazos (ValeDesde, DiaLocal, DiaArea, DiaGeral, DiaSecretaria) VALUES ('20270201', 10, 9, 20, 25)" })) {
    ok(/CHECK/i.test(await recusa(t) || ""), `o banco recusa ${rotulo}`);
  }

  console.log("== 2026 pelo caminho antigo, depois das migrações ==");
  const depois = await mesDe2026(c2, 10, TOK.dirigente2);
  // o Jatobá não tem jovem no cadastro: a única diferença entre as duas congregações é a contagem do cadastro
  const semCadastro = (t) => t.replace(/"(membrosEmComunhao|membrosSemComunhao|congregados)":\d+/g, "");
  ok(semCadastro(limpo(depois.passos)) === semCadastro(limpo(antes.passos)), "o mês de 2026 inteiro responde igual, passo a passo, depois das migrações",
    depois.passos.map((r) => [r.status, r.body && (r.body.status || r.body.mensagem)]));
  const abrir2027 = await chamar(ANTIGA, { metodo: "POST", token: TOK.secretaria, corpo: { congregacaoId: c1, departamentoId: UMA, mesReferencia: 1, anoReferencia: 2027 } });
  ok(abrir2027.status === 409 && !Number(await escalar("SELECT COUNT(*) FROM RelatoriosDepartamentais WHERE AnoReferencia = 2027")), "a rota antiga não abre 2027", estado(abrir2027));
  const RETRATO = await retrato2026();
  ok((await GET(H, "relatorio", TOK.secretaria, { departamento: UMA, congregacao: c1, mes: "2026-10" })).status === 404, "a rota nova não mostra 2026");

  // ---- janeiro ----
  console.log("== janeiro de 2027: guardar, a conta e o envio ==");
  dia("2027-01-20"); CARREGAR();
  const chave = (d, c, mes) => ({ departamento: d, congregacao: c, mes });
  const ver = (t, d, c, mes) => GET(H, "relatorio", t, chave(d, c, mes));
  const fazer = (t, acao, d, c, mes, mais = {}) => POST(H, acao, t, { ...chave(d, c, mes), ...mais });
  const rateio = (t, corpo) => POST(H, "rateio", t, corpo);
  const J = "2027-01", F = "2027-02";
  let r = await ver(TOK.local, UMA, c1, J);
  ok(r.status === 200 && r.body.situacao === "RASCUNHO" && r.body.vezDe === "LOCAL" && r.body.acoes.join() === "GUARDAR" && r.body.campos.find((c) => c.nome === "membrosEmComunhao").valor === 3
    && r.body.campos.find((c) => c.nome === "congregados").valor === 1, "o rascunho que ninguém começou: os números do cadastro, e só guardar (o mês não acabou)", r.body);
  ok(!Number(await escalar("SELECT COUNT(*) FROM RelatoriosDepartamentais WHERE AnoReferencia = 2027")), "só ver não cria nada");
  const NUM = { casasVisitadas: 12, jovensEvangelizados: 9, oracoesNormais: 8, contribuintes: 20, ofertas: "100,00", campanhas: "50,00", eventosLocal: 3, eventosArea: 1, integracaoConversao: 2 };
  r = await fazer(TOK.local, "guardar", UMA, c1, J, { valores: NUM });
  ok(r.status === 200 && r.body.relatorio.dinheiro.semRegra === true && r.body.relatorio.dinheiro.geral === null, "guardou; sem o rateio cadastrado, não há divisão", estado(r));
  for (const t of ["local", "area", "geral", "pastor"]) ok((await rateio(TOK[t], { departamento: UMA, tipo: "TUDO_NO_LOCAL" })).status === 403, `${t} não cadastra o rateio`);
  r = await rateio(TOK.secretaria, { departamento: UMA, mensalidade: "10,00", tipo: "PERCENTUAL", percentual: "25" });
  ok(r.status === 200 && r.body.valeDesde === J, "a Secretaria Geral cadastra a mensalidade e o rateio", r.body);
  const itemDo = async (t, d, c, mes) => (await GET(H, "painel", t, { mes, itens: 1 })).body.itens.find((i) => i.departamento === d && i.congregacao === c);
  r = await itemDo(TOK.dirigente, UMA, c1, J);
  ok(r.comecou && JSON.stringify(r.rascunho) === JSON.stringify({ domingos: null, semAcoes: false, semFoto: true }) && r.podeLembrar === false, "o painel diz o que falta no rascunho: a foto; e em janeiro ainda não se lembra ninguém", r);
  ok((await itemDo(TOK.dirigente, UCA, c1, J)).rascunho === null, "o que ninguém começou não tem rascunho");
  r = await rateio(TOK.secretaria, { departamento: UCA, mensalidade: "5,00", tipo: "POR_CONTRIBUINTE", valorPorContribuinte: "2,00" });
  ok(r.status === 200, "o rateio por contribuinte", r.body);
  r = await rateio(TOK.secretaria, { departamento: EBD, tipo: "TUDO_NO_LOCAL" });
  ok(r.status === 200, "tudo no local, sem mensalidade", r.body);
  r = await ver(TOK.local, UMA, c1, J);
  const din = r.body.dinheiro;
  ok(din.mensalidades === 20000 && din.total === 35000 && din.geral === 8750 && din.local === 26250, "20 × 10,00 + 100,00 + 50,00 = 350,00; 25% = 87,50 da Geral; 262,50 do local", din);
  ok(r.body.eventosEIntegracao.find((e) => e.nome === "eventosLocal").valor === 3 && !r.body.campos.some((c) => /culto/i.test(c.rotulo) && c.nome !== "ofertas"), "os eventos guardados; cultos não é campo");
  ok((await fazer(TOK.local, "enviar", UMA, c1, J)).status === 409, "não se envia antes de o mês acabar");
  r = await fazer(TOK.local, "guardar", UMA, c1, J, { valores: { mensalidades: "500,00" } });
  ok(r.status === 422, "ninguém digita a mensalidade somada", estado(r));
  r = await fazer(TOK.local, "guardar", UMA, c1, J, { valores: { membrosEmComunhao: 99 } });
  ok(r.status === 422, "nem o número do cadastro", estado(r));

  dia("2027-02-03"); CARREGAR();
  r = await fazer(TOK.local, "enviar", UMA, c1, J);
  ok(r.status === 422 && /comprovante/.test(r.body.mensagem), "sem a foto da parte da Geral, não envia", estado(r));
  const anexar = (t, d, c, mes, destino, mais = {}) => fazer(t, "comprovante", d, c, mes, { destino, comprovante: PNG, ...mais });
  r = await anexar(TOK.local, UMA, c1, J, "LOCAL");
  ok(r.status === 422 && !guardadas.length, "o do local só depois de marcar a conta da igreja; nenhuma foto subiu", estado(r));
  r = await anexar(TOK.local, UMA, c1, J, "GERAL");
  ok(r.status === 200 && guardadas.length === 1, "a foto da parte da Geral", estado(r));
  await fazer(TOK.local, "guardar", UMA, c1, J, { naContaDaIgreja: true });
  r = await fazer(TOK.local, "enviar", UMA, c1, J);
  ok(r.status === 422 && /local/.test(r.body.mensagem), "na conta da igreja, falta a foto do que ficou no local", estado(r));
  await anexar(TOK.local, UMA, c1, J, "LOCAL");
  r = await anexar(TOK.local, UMA, c1, J, "LOCAL");
  ok(r.status === 200 && r.body.relatorio.dinheiro.comprovantes.filter((k) => k.destino === "LOCAL").length === 1, "a foto trocada antes do envio fica no lugar da outra", estado(r));
  ok((await GET(HC, "", TOK.tesoureira, { mes: J })).body.fila.length === 0, "o rascunho não aparece na Tesouraria Geral");
  r = await fazer(TOK.local, "enviar", UMA, c1, J);
  ok(r.status === 200 && r.body.relatorio.situacao === "NA_AREA" && r.body.relatorio.acoes.length === 0, "enviado: está na área, e o local não edita mais", estado(r));
  ok((await fazer(TOK.local, "guardar", UMA, c1, J, { valores: { casasVisitadas: 1 } })).status === 409, "quem enviou não guarda mais");
  await q("UPDATE MembroReferencia SET SituacaoMembro = N'CONGREGADO' WHERE MembroId = 7922100");
  ok((await ver(TOK.local, UMA, c1, J)).body.campos.find((c) => c.nome === "membrosEmComunhao").valor === 3, "o cadastro que muda depois não mexe no mês enviado");
  await q("UPDATE MembroReferencia SET SituacaoMembro = N'EM_COMUNHAO' WHERE MembroId = 7922100");

  // ---- a Tesouraria Geral ----
  console.log("== a Tesouraria Geral: não bate, completa, confere, estorna ==");
  const saldos = async () => Object.fromEntries((await q(`SELECT cc.Codigo, SUM(m.Valor) AS S FROM FinCentrosCusto cc JOIN FinMovimentosCentro m ON m.CentroCustoId = cc.CentroCustoId
    WHERE cc.DepartamentoId IS NOT NULL GROUP BY cc.Codigo`)).map((x) => [x.Codigo, Math.round(Number(x.S) * 100)]));
  const s1 = await saldos();
  const daFila = async (mes = J) => (await GET(HC, "", TOK.tesoureira, { mes })).body;
  let f = await daFila();
  ok(f.fila.length === 2 && f.numeros.esperam === 2 && f.fila.find((p) => p.destino === "GERAL").comprovantes[0].esperado === 8750, "a fila: as duas partes e quanto se espera em cada foto", f);
  const aGeral = f.fila.find((p) => p.destino === "GERAL"), oLocal = f.fila.find((p) => p.destino === "LOCAL");
  ok(aGeral.conta === "25% de R$ 350,00" && oLocal.conta === "R$ 350,00 − R$ 87,50 da Geral" && aGeral.enviado.nivel === "LOCAL" && aGeral.enviado.por && aGeral.enviado.em && aGeral.limiteDoLocal === "2027-02-10",
    "a fila diz a conta de cada parte, quem enviou e até quando o local mexe", [aGeral, oLocal]);
  const kLocal = f.fila.find((p) => p.destino === "LOCAL").comprovantes[0].id, kGeral = f.fila.find((p) => p.destino === "GERAL").comprovantes[0].id;
  ok((await GET(HC, "foto", TOK.tesoureira, { id: kLocal })).status === 200, "a foto abre");
  ok((await POST(HC, "nao-bate", TOK.tesoureira, { id: kLocal, valorVisto: "262,50", motivo: "x" })).status === 422, "o valor que bate não se marca como errado");
  ok((await POST(HC, "nao-bate", TOK.tesoureira, { id: kLocal, valorVisto: "200,00" })).status === 422, "o que não bate pede o motivo");
  r = await POST(HC, "nao-bate", TOK.tesoureira, { id: kLocal, valorVisto: "200,00", motivo: "O Pix é de 200,00." });
  ok(r.status === 200 && r.body.avisados === AVISAR.length, "não bate: nada entra, e quem tem o cargo é avisado (o local, o dirigente, o geral e a Secretaria Geral)", r.body);
  const avisos = (await q("SELECT DestinatarioMembroId AS M, Mensagem FROM Notificacoes WHERE RegraChave = N'DEP_COMPROVANTE_NAO_BATE'"));
  ok(avisos.map((a) => a.M).sort().join() === AVISAR.sort().join() && /200,00/.test(avisos[0].Mensagem) && /262,50/.test(avisos[0].Mensagem), "os avisos, com os dois valores; o Presidente não recebe", avisos);
  ok(JSON.stringify(await saldos()) === JSON.stringify(s1), "nenhum centavo entrou");
  r = await ver(TOK.local, UMA, c1, J);
  ok(r.body.dinheiro.partes.LOCAL === "NAO_BATE" && r.body.acoes.join() === "CORRIGIR_DINHEIRO", "o local só mexe no dinheiro", r.body.acoes);
  ok((await fazer(TOK.local, "corrigir", UMA, c1, J, { motivo: "x", valores: { casasVisitadas: 1 } })).status === 422, "e em nenhum outro número");
  r = await anexar(TOK.local, UMA, c1, J, "LOCAL", { completa: true });
  ok(r.status === 200 && r.body.relatorio.dinheiro.partes.LOCAL === "PENDENTE", "mandou a foto do que faltava", estado(r));
  f = await daFila();
  const doLocal = f.fila.find((p) => p.destino === "LOCAL").comprovantes;
  ok(doLocal.map((k) => k.esperado).sort((a, b) => a - b).join() === "6250,20000", "200,00 da primeira e 62,50 da segunda", doLocal);
  r = await POST(HC, "conferir", TOK.tesoureira, { id: doLocal[0].id });
  ok(r.status === 200, "conferiu a parte do local", r.body);
  r = await POST(HC, "conferir", TOK.tesoureira, { id: kGeral });
  ok(r.status === 200, "conferiu a parte da Geral", r.body);
  const s2 = await saldos(), G = `DEP_${UMA}`, LO = `DEP_${UMA}_C_${c1}`;
  ok(s2[G] - (s1[G] || 0) === 8750 && s2[LO] === 26250, "87,50 no centro geral dos jovens e 262,50 no dos jovens do Ipê, que nasceu agora", { s1, s2 });
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId WHERE cc.Codigo = N'${LO}' AND m.Tipo = 'ENTRADA'`)) === 2, "uma entrada por foto");
  ok((await POST(HC, "conferir", TOK.tesoureira, { id: kGeral })).status === 409, "o conferido não se confere de novo");
  f = await daFila();
  ok(!f.fila.length && f.numeros.lancados === 3 && f.numeros.nosGerais === 8750 && f.numeros.nosLocais === 26250, "a fila vazia e o mês somado", f.numeros);
  ok(f.lancados.length === 2 && f.lancados.every((p) => p.conta && p.comprovantes.every((k) => k.conferidoPor && k.conferidoEm)), "o lançado diz a conta, quem conferiu e quando", f.lancados);
  const paineis = await GET(CENTROS, "departamentos", TOK.tesoureira, {});
  ok(paineis.status === 200, "o painel dos centros de custo continua abrindo", paineis.status);
  const semFator = sessao(M.tesoureira, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] });
  ok((await POST(HC, "estornar", semFator, { id: kGeral, motivo: "x" })).status === 428, "o estorno pede a confirmação recente");
  ok((await POST(HC, "estornar", TOK.tesoureira, { id: kGeral })).status === 422, "e o motivo");
  r = await POST(HC, "estornar", TOK.tesoureira, { id: kGeral, motivo: "Conferi a foto errada." });
  ok(r.status === 200 && (await saldos())[G] === (s1[G] || 0) && (await daFila()).numeros.esperam === 1, "estornado: o saldo volta e o comprovante volta à fila", r.body);
  ok((await fazer(TOK.area, "confirmar", UMA, c1, J)).status === 200, "a área confirma");
  r = await fazer(TOK.geral, "corrigir", UMA, c1, J, { motivo: "Contei de novo.", valores: { casasVisitadas: 10 } });
  ok(r.status === 200 && r.body.relatorio.situacao === "NA_SECRETARIA", "a Geral corrige, com o motivo, e segue", estado(r));
  const passo = r.body.relatorio.trilha.find((t) => t.acao === "CORRIGIU");
  ok(passo && passo.comentario === "Contei de novo." && passo.correcoes.length === 1 && passo.correcoes[0].antes === 12 && passo.correcoes[0].depois === 10, "o número antigo fica guardado", passo);
  ok((await fazer(TOK.geral, "corrigir", UMA, c1, J, { valores: { casasVisitadas: 9 } })).status === 422, "correção sem o motivo, não");
  ok((await fazer(TOK.secretaria, "aceitar", UMA, c1, J)).status === 409, "o aceite espera a Tesouraria Geral");
  ok((await POST(HC, "conferir", TOK.tesoureira, { id: kGeral })).status === 200 && (await saldos())[G] === s2[G], "conferido de novo");
  r = await fazer(TOK.geral, "corrigir", UMA, c1, J, { motivo: "Outra oferta.", valores: { ofertas: "200,00" } });
  ok(r.status === 409 && /estorno/.test(r.body.mensagem), "o dinheiro já lançado não se corrige sem o estorno", estado(r));
  ok((await fazer(TOK.secretaria, "devolver", UMA, c1, J)).status === 422, "devolver pede o motivo");
  r = await fazer(TOK.secretaria, "devolver", UMA, c1, J, { motivo: "Confira os evangelizados." });
  ok(r.status === 200 && r.body.relatorio.situacao === "DEVOLVIDO" && r.body.relatorio.devolvidoAte === "2027-02-06", "devolvido à Geral com 3 dias", estado(r));
  ok((await fazer(TOK.area, "corrigir", UMA, c1, J, { motivo: "x", valores: { casasVisitadas: 3 } })).status === 409, "a área não mexe no devolvido");
  r = await fazer(TOK.geral, "confirmar", UMA, c1, J);
  ok(r.status === 200 && r.body.relatorio.situacao === "NA_SECRETARIA", "a Geral confirma de novo", estado(r));
  r = await fazer(TOK.secretaria, "aceitar", UMA, c1, J);
  ok(r.status === 200 && r.body.relatorio.situacao === "ACEITO" && !r.body.relatorio.acoes.length, "aceito", estado(r));
  for (const [t, a] of [["secretaria", "corrigir"], ["secretaria", "devolver"], ["geral", "corrigir"], ["local", "guardar"], ["area", "confirmar"]]) {
    ok((await fazer(TOK[t], a, UMA, c1, J, { motivo: "x", valores: { casasVisitadas: 1 } })).status === 409, `aceito, ninguém muda (${t}, ${a})`);
  }

  // ---- os limites ----
  console.log("== quem não manda no prazo: o próximo preenche; a chancela que passa ==");
  await fazer(TOK.dirigente2, "guardar", UMA, c2, J, { valores: { casasVisitadas: 4 } });
  r = await fazer(TOK.dirigente2, "enviar", UMA, c2, J);
  ok(r.status === 200 && r.body.relatorio.situacao === "NA_AREA", "sem dinheiro, vai sem foto (o dirigente pelo líder que falta)", estado(r));
  ok((await fazer(TOK.areaB, "guardar", UMA, c3, J, { valores: { casasVisitadas: 6 } })).status === 409, "até o dia 10, a vez é do local: a área não preenche");
  dia("2027-02-11"); CARREGAR();
  ok((await fazer(TOK.dirigente3, "guardar", UMA, c3, J, { valores: { casasVisitadas: 6 } })).status === 409, "passou do dia 10: o local não manda mais");
  r = await fazer(TOK.areaB, "guardar", UMA, c3, J, { valores: { casasVisitadas: 6 } });
  ok(r.status === 200, "a área preenche", estado(r));
  r = await fazer(TOK.areaB, "enviar", UMA, c3, J);
  ok(r.status === 200 && r.body.relatorio.situacao === "NA_GERAL" && r.body.relatorio.preenchidoPor === "AREA", "e vai direto à Geral do departamento", estado(r));
  dia("2027-02-16"); CARREGAR();
  r = await ver(TOK.area, UMA, c2, J);
  ok(r.body.situacao === "NA_GERAL" && !r.body.acoes.length, "a área passou do dia 15: o relatório seguiu sozinho", r.body.acoes);
  r = await fazer(TOK.geral, "confirmar", UMA, c2, J);
  ok(r.status === 200 && r.body.relatorio.situacao === "NA_SECRETARIA", "a Geral confirma o que a área não viu", estado(r));
  pessoa("geralFam", M.geralUma, { nivel: "DEPARTAMENTO", escopoCongregacoes: "TODAS", departamentoId: FAM });
  await rateio(TOK.secretaria, { departamento: FAM, tipo: "TUDO_NO_LOCAL" });
  await fazer(TOK.geralFam, "guardar", FAM, c1, J, { valores: { familiasCrentes: 30 } });
  r = await fazer(TOK.geralFam, "enviar", FAM, c1, J);
  ok(r.status === 200 && r.body.relatorio.situacao === "NA_SECRETARIA" && r.body.relatorio.preenchidoPor === "GERAL", "do 16 ao 20, a Geral preenche o que ninguém mandou", estado(r));
  dia("2027-02-21"); CARREGAR();
  ok((await ver(TOK.geral, UMA, c3, J)).body.situacao === "NA_SECRETARIA", "a Geral passou do dia 20: seguiu sozinho");
  await fazer(TOK.secretaria, "guardar", FAM, c2, J, { valores: { familiasCrentes: 11 } });
  r = await fazer(TOK.secretaria, "enviar", FAM, c2, J);
  ok(r.status === 200 && r.body.relatorio.preenchidoPor === "SECRETARIA" && r.body.relatorio.acoes.includes("ACEITAR"), "depois do 20, a Secretaria Geral preenche e aceita", estado(r));
  r = await fazer(TOK.secretaria, "corrigir", FAM, c2, J, { motivo: "Eram 12.", valores: { familiasCrentes: 12 } });
  ok(r.status === 200 && r.body.relatorio.situacao === "ACEITO", "a Secretaria Geral corrige e trava", estado(r));
  r = await GET(H, "fila", TOK.secretaria, { mes: J });
  ok(r.status === 200 && r.body.itens.length === 3 && r.body.semNadaParaOlhar === 3 && r.body.aceitos === 2, "a fila da Secretaria Geral: 3 prontos, 2 aceitos", { itens: r.body.itens.length, sem: r.body.semNadaParaOlhar, a: r.body.aceitos });
  r = await POST(H, "aceitar-lote", TOK.secretaria, { mes: J, area: A2 });
  ok(r.status === 200 && r.body.aceitos === 1, "o lote só da área escolhida", r.body);
  r = await POST(H, "aceitar-lote", TOK.secretaria, { mes: J });
  ok(r.status === 200 && r.body.aceitos === 2, "e o resto do mês", r.body);
  ok((await POST(H, "aceitar-lote", TOK.secretaria, { mes: J })).status === 409, "nada mais para aceitar");
  ok((await POST(H, "aceitar-lote", TOK.geral, { mes: J })).status === 409, "a Geral do departamento não aceita nada em lote");

  // ---- fevereiro: a EBD, a foto que não bate corrigida no dinheiro, o rateio por contribuinte ----
  console.log("== fevereiro: a EBD, o que vem do mês anterior e o dinheiro corrigido ==");
  const cheio = (m, p) => ({ alunosMatriculados: m, alunosPresentes: p, visitantes: 2, biblias: 5, revistas: 6 });
  r = await fazer(TOK.dirigente, "guardar", EBD, c1, F, { domingos: { 1: cheio(40, 30), 2: cheio(42, 35) } });
  ok(r.status === 200, "dois domingos", estado(r));
  ok((await fazer(TOK.dirigente, "guardar", EBD, c1, F, { domingos: { 4: cheio(1, 1) } })).status === 422, "o domingo que não chegou, não");
  ok((await fazer(TOK.dirigente, "guardar", EBD, c1, F, { domingos: { 3: cheio(10, 11) } })).status === 422, "presentes passam dos matriculados: não");
  dia("2027-03-02"); CARREGAR();
  await fazer(TOK.dirigente, "guardar", EBD, c1, F, { domingos: { 3: { naoTeve: true } }, valores: { ofertas: "70,00" } });
  r = await fazer(TOK.dirigente, "enviar", EBD, c1, F);
  ok(r.status === 422 && /28\/02/.test(r.body.mensagem), "falta o domingo 28/02", estado(r));
  await fazer(TOK.dirigente, "guardar", EBD, c1, F, { domingos: { 4: cheio(45, 40) } });
  r = await fazer(TOK.dirigente, "enviar", EBD, c1, F);
  const v = Object.fromEntries((r.body.relatorio ? r.body.relatorio.campos : []).map((c) => [c.nome, c.valor]));
  ok(r.status === 200 && v.alunosMatriculados === 45 && v.alunosPresentes === 105 && v.alunosAusentes === 22 && v.ebdsRealizadas === 3 && r.body.relatorio.dinheiro.geral === 0, "o mês da EBD: os matriculados do último domingo, os outros somados, 3 aulas", { e: estado(r), v });
  r = await ver(TOK.local, UMA, c1, F);
  ok(r.body.campos.find((c) => c.nome === "oracoesNormais").valor === 8 && r.body.campos.find((c) => c.nome === "contribuintes").valor === 20 && r.body.campos.find((c) => c.nome === "casasVisitadas").valor === 0,
    "o que se repete vem do mês anterior; o que se anota começa vazio");
  await fazer(TOK.local, "guardar", UMA, c1, F, { valores: { casasVisitadas: 90, contribuintes: 10, ofertas: "60,00" } });
  await anexar(TOK.local, UMA, c1, F, "GERAL");
  r = await fazer(TOK.local, "enviar", UMA, c1, F);
  ok(r.status === 200 && r.body.relatorio.dinheiro.geral === 4000, "10 × 10,00 + 60,00 = 160,00; 40,00 da Geral", r.body.relatorio && r.body.relatorio.dinheiro);
  const kF = (await daFila(F)).fila[0].comprovantes[0].id;
  await POST(HC, "nao-bate", TOK.tesoureira, { id: kF, valorVisto: "50,00", motivo: "Veio 50,00." });
  r = await fazer(TOK.local, "corrigir", UMA, c1, F, { motivo: "A oferta foi 100,00.", valores: { ofertas: "100,00" } });
  ok(r.status === 200 && r.body.relatorio.dinheiro.geral === 5000 && r.body.relatorio.dinheiro.partes.GERAL === "PENDENTE" && r.body.relatorio.situacao === "NA_AREA", "corrigiu a oferta: 200,00, 50,00 da Geral; a foto volta à fila", estado(r));
  r = await POST(HC, "nao-bate", TOK.tesoureira, { id: kF, valorVisto: "49,00", motivo: "Olhei de novo: 49,00." });
  ok(r.status === 200 && r.body.avisados === AVISAR.length, "a mesma foto que volta a não bater avisa de novo", r.body);
  r = await anexar(TOK.local, UMA, c1, F, "GERAL");
  ok(r.status === 200, "trocou a foto", estado(r));
  r = await daFila(F);
  ok((await POST(HC, "conferir", TOK.tesoureira, { id: r.fila[0].comprovantes.find((k) => k.situacao === "PENDENTE").id })).status === 200, "e agora bate");
  ok((await GET(HC, "foto", TOK.tesoureira, { id: kF })).status === 404, "a foto trocada não se abre mais");
  r = await fazer(TOK.area, "corrigir", UMA, c1, F, { motivo: "Eram 7.", valores: { jovensEvangelizados: 7 } });
  ok(r.status === 200 && r.body.relatorio.situacao === "NA_GERAL", "a área corrige, com o motivo, e segue", estado(r));
  await fazer(TOK.geral, "confirmar", UMA, c1, F);
  r = await GET(H, "fila", TOK.secretaria, { mes: F, departamento: UMA });
  ok(r.body.itens[0] && r.body.itens[0].mudancasDaArea === 1, "a fila diz quantos números a área mudou", r.body.itens[0]);
  const pontos = r.body.itens[0] ? r.body.itens[0].pontos.map((p) => `${p.tipo}:${p.campo || ""}`) : [];
  ok(pontos.includes("CORRIGIDO:") && pontos.includes("FORA_DO_COMUM:casasVisitadas") && !pontos.some((p) => /COMPROVANTE/.test(p)), "os pontos para olhar: o que o local corrigiu e as 90 casas (eram 10)", pontos);
  ok((await POST(H, "aceitar-lote", TOK.secretaria, { mes: F, departamento: UMA })).status === 409, "o que tem ponto para olhar não vai no lote");
  r = await fazer(TOK.secretaria, "aceitar", UMA, c1, F);
  ok(r.status === 200, "um por um, vai", estado(r));

  // ---- os números ----
  console.log("== o painel, o consolidado e o mês a mês ==");
  r = await GET(H, "painel", TOK.area, { mes: F, itens: 1 });
  ok(r.status === 200 && r.body.numeros.de === 2 && r.body.itens.every((i) => [c1, c2].includes(i.congregacao) && i.departamento === UMA) && r.body.itens.find((i) => i.congregacao === c1).lider === "Lia Local E2E194"
    && r.body.numeros.semLider === 1, "o painel da área: as 2 congregações dela, só o departamento dela, e o cargo vago", r.body.numeros);
  ok(r.body.papel === "AREA", "o painel diz o papel de quem vê: a área", r.body.papel);
  ok(r.body.pessoas === 4, "o painel de um departamento conta as pessoas do cadastro", r.body.pessoas);
  r = await GET(H, "painel", TOK.dirigente, { mes: F, itens: 1 });
  ok(r.body.papel === "LOCAL", "o dirigente é do local", r.body.papel);
  ok(r.body.numeros.de === oito && r.body.itens.every((i) => i.congregacao === c1), "o dirigente vê os 8 da congregação dele", r.body.numeros);
  r = await GET(H, "painel", TOK.secretaria, { mes: F });
  ok(r.status === 200 && r.body.numeros.de === r.body.departamentos.length * r.body.congregacoes.length && r.body.porDepartamento.length === oito && !r.body.itens, "o painel da Geral, com a soma por departamento e por área", r.body.numeros);
  ok(r.body.pessoas === null && r.body.departamentos.every((d) => !/_|Minist/.test(d.sigla)) && ["Ação da Fé", "Família"].every((s) => r.body.porDepartamento.some((d) => d.nome === s)), "nenhum código do catálogo vai à tela", r.body.departamentos.map((d) => d.sigla));
  // ---- o "Lembrar" ----
  const diaDeAntes = new Date().toISOString().slice(0, 10);
  dia("2027-04-02"); CARREGAR();
  const Mar = "2027-03", avisosDe = async () => Number(await escalar("SELECT COUNT(*) FROM Notificacoes WHERE RegraChave = N'DEP_LEMBRAR_RELATORIO'"));
  ok((await itemDo(TOK.dirigente, UMA, c1, Mar)).podeLembrar === true && (await itemDo(TOK.local, UMA, c1, Mar)).podeLembrar === false && (await itemDo(TOK.area, UMA, c2, Mar)).podeLembrar === false && (await itemDo(TOK.pastor, UMA, c1, Mar)).podeLembrar === false,
    "lembra quem não é o próprio líder, quando há líder; o pastor da área só vê");
  r = await fazer(TOK.dirigente, "lembrar", UMA, c1, Mar);
  ok(r.status === 200 && /Lia Local/.test(r.body.mensagem) && await avisosDe() === 1, "o lembrete vai ao líder local", r.body);
  r = await fazer(TOK.geral, "lembrar", UMA, c1, Mar);
  ok(r.status === 200 && /já recebeu/.test(r.body.mensagem) && await avisosDe() === 1, "um por dia, de quem quer que seja", r.body);
  ok((await fazer(TOK.local, "lembrar", UMA, c1, Mar)).status === 409 && (await fazer(TOK.pastor, "lembrar", UMA, c1, Mar)).status === 409 && (await fazer(TOK.area, "lembrar", UMA, c2, Mar)).status === 409 && (await fazer(TOK.secretaria, "lembrar", UMA, c1, F)).status === 409,
    "não se lembra a si mesmo, nem o pastor lembra, nem sem líder, nem depois de enviado");
  const fora = [await fazer(TOK.geralUca, "lembrar", UMA, c1, Mar), await fazer(TOK.areaB, "lembrar", UMA, c1, Mar), await fazer(TOK.secretaria, "lembrar", 999999, c1, Mar)];
  ok(fora.every((x) => x.status === 404 && igual(x, fora[2])) && (await fazer(TOK.semPermissao, "lembrar", UMA, c1, Mar)).status === 403, "de fora, o mesmo 404 do que não existe", fora.map((x) => x.status));
  dia("2027-04-11"); CARREGAR();
  ok((await fazer(TOK.dirigente, "lembrar", UMA, c1, Mar)).status === 409, "passou o prazo do local: não se lembra mais");
  dia(diaDeAntes); CARREGAR();
  const consolidado = await GET(H, "consolidado", TOK.secretaria, { mes: F });
  ok(consolidado.status === 200 && consolidado.body.mesAnterior === J, "o consolidado da Geral", consolidado.body.mensagem);
  const doIpe = (await GET(H, "consolidado", TOK.geral, { mes: J, congregacao: c1 })).body;
  ok(doIpe.nivel === "congregacao" && doIpe.agora.cultos === 3 && doIpe.agora.idasArea === 1, "cultos são os eventos da congregação (3); o da área conta à parte (1)", doIpe.agora);
  r = await ver(TOK.local, UMA, c1, J);
  ok(r.body.dinheiro.mensalidade === 1000 && r.body.dinheiro.rateio.tipo === "PERCENTUAL" && r.body.dinheiro.rateio.percentual === 2500, "a regra do dinheiro vai com o relatório, para a tela fazer a conta", r.body.dinheiro);
  console.log("   consolidado (jovens, Ipê, janeiro):", JSON.stringify(doIpe).slice(0, 1500));
  const meses = (await GET(H, "meses", TOK.geral, { ate: F })).body;
  ok(meses.meses.length === 2 && meses.meses[0].mes === J && meses.meses[1].mes === F, "o mês a mês começa em janeiro de 2027", meses.meses.map((m) => m.mes));
  console.log("   mês a mês (jovens):", JSON.stringify(meses.meses).slice(0, 900));

  // ---- as regras ----
  console.log("== as regras pela tela da Secretaria Geral ==");
  const campo = (corpo) => POST(H, "campo", TOK.secretaria, { departamento: UMA, ...corpo });
  const deQueMes = async () => { const x = (await GET(H, "regras", TOK.secretaria, {})).body, d = x.departamentos.find((y) => y.id === UMA); return [d.camposDe, d.rateioDe, x.prazosDe]; };
  ok((await deQueMes()).join() === "2027-03,2027-03,2027-03", "a tela diz antes de que mês vale o que se mudar", await deQueMes());
  r = await campo({ rotulo: "Vigílias", grupo: "ACOES", vem: "ANOTA", tipo: "NUMERO" });
  ok(r.status === 200 && r.body.valeDesde === "2027-03", "o campo novo vale do mês de agora", r.body);
  ok((await campo({ rotulo: "vigílias", grupo: "ACOES", vem: "ANOTA", tipo: "NUMERO" })).status === 409, "o mesmo nome, não");
  r = await ver(TOK.local, UMA, c1, "2027-03");
  ok(r.body.campos.some((c) => c.rotulo === "Vigílias") && !(await ver(TOK.local, UMA, c1, F)).body.campos.some((c) => c.rotulo === "Vigílias"), "março tem o campo; fevereiro não muda");
  const vig = r.body.campos.find((c) => c.rotulo === "Vigílias").nome;
  await fazer(TOK.local, "guardar", UMA, c1, "2027-03", { valores: { [vig]: 2 } });
  ok((await deQueMes())[0] === "2027-04", "com março começado, o campo vale de abril", await deQueMes());
  r = await campo({ campo: vig, rotulo: "Vigílias e jejuns", vem: "MES_ANTERIOR" });
  ok(r.status === 200 && r.body.valeDesde === "2027-04", "março já começou: a mudança vale de abril", r.body);
  ok((await ver(TOK.local, UMA, c1, "2027-03")).body.campos.some((c) => c.rotulo === "Vigílias"), "o que começou fica como está");
  r = await campo({ campo: "casasVisitadas", retirar: true });
  ok(r.status === 200 && r.body.valeDesde === "2027-04", "retirar um campo", r.body);
  ok((await campo({ campo: "membrosEmComunhao", retirar: true })).status === 422 && (await campo({ campo: "mensalidades", rotulo: "x", vem: "ANOTA" })).status === 422 && (await campo({ campo: "naoExiste", retirar: true })).status === 404,
    "o do cadastro e o da conta não se mudam; o que não existe, 404");
  r = await rateio(TOK.secretaria, { departamento: UMA, mensalidade: "12,00", tipo: "PERCENTUAL", percentual: "30" });
  ok(r.status === 200 && r.body.valeDesde === "2027-03", "o rateio usado fica; o novo vale de março", r.body);
  ok((await ver(TOK.local, UMA, c1, F)).body.dinheiro.regra === "25% do total" && (await ver(TOK.local, UMA, c1, "2027-03")).body.dinheiro.regra === "30% do total", "fevereiro com 25%, março com 30%");
  r = await rateio(TOK.secretaria, { departamento: UMA, mensalidade: "12,00", tipo: "PERCENTUAL", percentual: "33,33" });
  ok(r.status === 200 && Number(await escalar(`SELECT COUNT(*) FROM DepRegrasRateio WHERE DepartamentoId = ${UMA}`)) === 2, "o que ninguém usou se corrige no lugar", r.body);
  r = await POST(H, "prazos", TOK.secretaria, { local: 8, area: 12, geral: 18, secretaria: 22 });
  ok(r.status === 200 && (await ver(TOK.local, UMA, c1, "2027-03")).body.limites.local === "2027-04-08" && (await ver(TOK.local, UMA, c1, F)).body.limites.local === "2027-03-10", "os prazos novos valem de março; fevereiro não muda", r.body);
  await POST(H, "prazos", TOK.secretaria, { local: 10, area: 15, geral: 20, secretaria: 25 });
  r = await GET(H, "regras", TOK.local, {});
  ok(r.status === 200 && r.body.editar === false && r.body.departamentos.length === 1 && r.body.departamentos[0].id === UMA && r.body.departamentos[0].rateios.length === 2, "o local vê só as regras do departamento dele, sem editar");
  ok(Number(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'DepRegras'")) >= 8, "cada mudança de regra no registro de auditoria");

  // ---- as corridas ----
  console.log("== as corridas ==");
  const corre = (quem, handler, acao, corpo) => ({ handler, acao, token: { ...spec[quem], extra: { ...spec[quem].extra, fator: { via: "CHAVE", em: Date.now() } } }, corpo });
  let c = await disparar([corre("dirigente2", "depRelatorios", "guardar", { ...chave(UMA, c2, F), valores: { casasVisitadas: 5 } }), corre("dirigente2", "depRelatorios", "guardar", { ...chave(UMA, c2, F), valores: { jovensEvangelizados: 6 } })]);
  r = (await ver(TOK.dirigente2, UMA, c2, F)).body;
  ok(c.every((x) => x.status === 200) && r.campos.find((x) => x.nome === "casasVisitadas").valor === 5 && r.campos.find((x) => x.nome === "jovensEvangelizados").valor === 6
    && Number(await escalar(`SELECT COUNT(*) FROM RelatoriosDepartamentais WHERE CongregacaoId = ${c2} AND DepartamentoId = ${UMA} AND AnoReferencia = 2027 AND MesReferencia = 2`)) === 1, "dois guardam o primeiro número juntos: um relatório só, os dois números", c);
  await fazer(TOK.dirigente2, "guardar", UMA, c2, F, { valores: { ofertas: "80,00" } });
  await anexar(TOK.dirigente2, UMA, c2, F, "GERAL");
  c = await disparar([corre("dirigente2", "depRelatorios", "enviar", chave(UMA, c2, F)), corre("dirigente2", "depRelatorios", "enviar", chave(UMA, c2, F))]);
  ok(c.map((x) => x.status).sort().join() === "200,409", "dois envios juntos: um só", c);
  const kC = (await daFila(F)).fila.find((p) => p.congregacao.id === c2).comprovantes[0].id, sAntes = (await saldos())[G];
  c = await disparar([corre("tesoureira", "depComprovantes", "conferir", { id: kC }), corre("tesoureira", "depComprovantes", "conferir", { id: kC })]);
  ok(c.map((x) => x.status).sort().join() === "200,409" && (await saldos())[G] - sAntes === 2000, "duas conferências juntas: 20,00 uma vez só", { c, s: (await saldos())[G] - sAntes });
  c = await disparar([corre("tesoureira", "depComprovantes", "estornar", { id: kC, motivo: "a" }), corre("tesoureira", "depComprovantes", "estornar", { id: kC, motivo: "b" })]);
  ok(c.filter((x) => x.status === 200).length === 1 && c.every((x) => [200, 404, 409].includes(x.status)) && (await saldos())[G] === sAntes, "dois estornos juntos: um só", c);
  c = await disparar([corre("tesoureira", "depComprovantes", "conferir", { id: kC }), corre("tesoureira", "depComprovantes", "nao-bate", { id: kC, valorVisto: "1,00", motivo: "x" })]);
  const sit = await escalar(`SELECT Situacao FROM DepComprovantes WHERE ComprovanteId = ${kC}`), entrou = (await saldos())[G] - sAntes;
  ok(c.map((x) => x.status).sort().join() === "200,409" && ((sit === "CONFERIDO" && entrou === 2000) || (sit === "NAO_BATE" && entrou === 0)), "conferir e não bate juntos: um vale", { c, sit, entrou });
  c = await disparar([corre("area", "depRelatorios", "confirmar", chave(UMA, c2, F)), corre("area", "depRelatorios", "corrigir", { ...chave(UMA, c2, F), motivo: "x", valores: { casasVisitadas: 7 } })]);
  // a área ainda pode corrigir o que confirmou, até o limite dela: as duas ordens são possíveis, mas nunca se perde um passo
  ok(c.every((x) => [200, 409].includes(x.status)) && c.some((x) => x.status === 200) && (await ver(TOK.area, UMA, c2, F)).body.situacao === "NA_GERAL", "confirmar e corrigir juntos", c);
  await fazer(TOK.dirigente3, "guardar", UMA, c3, F, { valores: { casasVisitadas: 6 } }); await fazer(TOK.dirigente3, "enviar", UMA, c3, F);
  await fazer(TOK.areaB, "confirmar", UMA, c3, F); await fazer(TOK.geral, "confirmar", UMA, c3, F);
  c = await disparar([corre("secretaria", "depRelatorios", "aceitar-lote", { mes: F, area: A2 }), corre("secretaria", "depRelatorios", "corrigir", { ...chave(UMA, c3, F), motivo: "x", valores: { casasVisitadas: 7 } })]);
  ok(c.map((x) => x.status).sort().join() === "200,409" && (await ver(TOK.geral, UMA, c3, F)).body.situacao === "ACEITO" && Number(await escalar(`SELECT COUNT(*) FROM AprovacoesRelatorioDepartamental p JOIN RelatoriosDepartamentais x
    ON x.RelatorioDepartamentalId = p.RelatorioDepartamentalId WHERE x.CongregacaoId = ${c3} AND x.AnoReferencia = 2027 AND x.MesReferencia = 2 AND p.Acao = N'ACEITOU'`)) === 1, "o lote e a correção juntos: um aceite só", c);
  c = await disparar([1, 2].map((n) => corre("secretaria", "depRelatorios", "campo", { departamento: UCA, rotulo: `Corrida ${n}`, grupo: "ACOES", vem: "ANOTA", tipo: "NUMERO" })));
  ok(c.every((x) => x.status === 200) && (await campos(UCA)).filter((x) => /^Corrida/.test(x.Rotulo)).length >= 2, "dois campos novos juntos: os dois entram", c);

  // ---- a segurança ----
  console.log("== a segurança ==");
  const TUDO = ["RelatoriosDepartamentais", "ValoresCampoRelatorioDepartamental", "AprovacoesRelatorioDepartamental", "DepComprovantes", "DepCorrecoes", "DepRegrasRateio", "DepPrazos", "FinMovimentosCentro", "FinCentrosCusto",
    "SchemasRelatorioDepartamental", "CamposFormularioDepartamental", "Notificacoes"];
  const retrato = async () => JSON.stringify(await q(TUDO.map((t) => `SELECT '${t}' AS t, COUNT(*) AS n, CHECKSUM_AGG(CHECKSUM(*)) AS c FROM ${t}`).join(" UNION ALL ")));
  const fotos = guardadas.length, zero = await retrato();
  const nada = await ver(TOK.local, UMA, 99999, F);
  ok(nada.status === 404, "a congregação que não existe: 404", nada);
  const FORA = [["local", UMA, c2], ["local", UCA, c1], ["dirigente", UMA, c2], ["area", UMA, c3], ["area", UCA, c1], ["pastor", UMA, c3], ["geral", UCA, c1], ["geralUca", UMA, c1], ["secretaria", 99999, c1]];
  for (const [t, d, cg] of FORA) {
    ok(igual(await ver(TOK[t], d, cg, F), nada), `${t}: o relatório que não é dele é igual ao que não existe`);
    for (const a of ["guardar", "enviar", "confirmar", "corrigir", "devolver", "aceitar"]) {
      const x = await fazer(TOK[t], a, d, cg, F, { motivo: "x", valores: { casasVisitadas: 1 } });
      if (!igual(x, nada)) ok(false, `${t}/${a} fora do alcance`, estado(x));
    }
    if (!igual(await anexar(TOK[t], d, cg, F, "GERAL"), nada)) ok(false, `${t}/comprovante fora do alcance`);
  }
  ok(await retrato() === zero && guardadas.length === fotos, "nada gravado e nenhuma foto guardada por quem está fora");
  const kIpe = Number(await escalar(`SELECT TOP 1 k.ComprovanteId FROM DepComprovantes k JOIN RelatoriosDepartamentais x ON x.RelatorioDepartamentalId = k.RelatorioDepartamentalId WHERE x.CongregacaoId = ${c1} AND k.Situacao = 'CONFERIDO'`));
  ok((await GET(H, "foto", TOK.local, { id: kIpe })).status === 200 && igual(await GET(H, "foto", TOK.dirigente2, { id: kIpe }), await GET(H, "foto", TOK.dirigente2, { id: 999999 })) && (await GET(H, "foto", TOK.dirigente2, { id: kIpe })).status === 404,
    "a foto: só quem alcança; para os outros, igual à que não existe");
  for (const [d, cg] of [[UMA, c1], [UCA, c2]]) for (const a of ["guardar", "enviar", "confirmar", "corrigir", "aceitar", "devolver"]) {
    const x = await fazer(TOK.pastor, a, d, cg, "2027-03", { motivo: "x", valores: { casasVisitadas: 1 } });
    if (x.status !== 409) ok(false, `o pastor de área só vê (${a})`, estado(x));
  }
  ok((await ver(TOK.pastor, UMA, c1, F)).status === 200, "o pastor de área vê as congregações dele");
  for (const t of ["semPermissao", "tesoureira"]) ok((await ver(TOK[t], UMA, c1, F)).status === 403, `${t}: 403 na porta`);
  ok((await ver(undefined, UMA, c1, F)).status === 401, "sem sessão, 401");
  pessoa("extensao", M.localUma, { nivel: "CONGREGACAO", escopoCongregacoes: [IPE], escopoExtensaoNome: "Extensão E2E", departamentoId: UMA });
  ok((await ver(TOK.extensao, UMA, c1, F)).status === 403, "o cargo de uma extensão não tem relatório");
  for (const t of ["local", "geral", "secretaria", "tesoureiraLocal", "semPermissao"]) {
    ok((await GET(HC, "", TOK[t], { mes: F })).status === 403 && (await POST(HC, "conferir", TOK[t], { id: kC })).status === 403 && igual(await POST(HC, "conferir", TOK[t], { id: kC }), await POST(HC, "conferir", TOK[t], { id: 999999 })),
      `${t}: a conferência é só da Tesouraria Geral, e o 403 é igual`);
  }
  ok((await POST(HC, "conferir", TOK.tesoureira, { id: 999999 })).status === 404 && (await POST(HC, "estornar", TOK.tesoureira, { id: 999999, motivo: "x" })).status === 404 && (await POST(HC, "nao-bate", TOK.tesoureira, { id: 999999, valorVisto: "1,00", motivo: "x" })).status === 404, "o comprovante que não existe: 404");

  console.log("== o lixo em cada campo ==");
  const LIXOS = [...LIXO, "1 OR 1=1", "2027-02'; DROP TABLE DepComprovantes;--", { $gt: 0 }, [[1]]];
  const ruins = [], mexeu = [];
  let n = 0;
  async function lixo(rotulo, h, metodo, acao, token, base, nomes) {
    for (const k of nomes) for (const l of LIXOS) {
      const corpo = { ...base }; if (l === undefined) delete corpo[k]; else corpo[k] = l;
      const a = await retrato();
      const x = metodo === "GET" ? await GET(h, acao, token, corpo) : await POST(h, acao, token, corpo);
      n++;
      if (![200, 401, 403, 404, 409, 422].includes(x.status) || /SELECT |INSERT |mssql|node_modules|undefined|NaN/.test(JSON.stringify(x.body))) ruins.push(`${rotulo}.${k}=${JSON.stringify(l)}`.slice(0, 80) + ` → ${x.status} ${JSON.stringify(x.body).slice(0, 160)}`);
      if (x.status >= 400 && await retrato() !== a) mexeu.push(`${rotulo}.${k}=${JSON.stringify(l)}`.slice(0, 80));
    }
  }
  const M3 = chave(UMA, c1, "2027-03");
  await lixo("ver", H, "GET", "relatorio", TOK.local, chave(UMA, c1, F), ["departamento", "congregacao", "mes"]);
  for (const a of ["painel", "fila", "consolidado"]) await lixo(a, H, "GET", a, TOK.secretaria, { mes: F, area: A1, departamento: UMA, congregacao: c1 }, ["mes", "area", "departamento", "congregacao"]);
  await lixo("meses", H, "GET", "meses", TOK.secretaria, { ate: F, congregacao: c1 }, ["ate", "congregacao"]);
  await lixo("foto", H, "GET", "foto", TOK.local, { id: kIpe }, ["id"]);
  await lixo("guardar", H, "POST", "guardar", TOK.local, { ...M3, valores: {} }, ["departamento", "congregacao", "mes", "valores", "domingos", "naContaDaIgreja"]);
  for (const k of ["ofertas", "contribuintes", "eventosLocal"]) for (const l of LIXOS) { const x = await fazer(TOK.local, "guardar", UMA, c1, "2027-03", { valores: { [k]: l } }); n++; if (![200, 422].includes(x.status)) ruins.push(`valores.${k}=${JSON.stringify(l)}`.slice(0, 80) + ` → ${x.status}`); }
  for (const l of LIXOS) { const x = await fazer(TOK.dirigente, "guardar", EBD, c1, "2027-03", { domingos: { 1: l } }); n++; if (![200, 422].includes(x.status)) ruins.push(`domingos=${JSON.stringify(l)}`.slice(0, 80) + ` → ${x.status}`); }
  await lixo("comprovante", H, "POST", "comprovante", TOK.local, { ...M3, destino: "GERAL", comprovante: { ...PNG, base64: "x" } }, ["destino", "comprovante", "completa"]);
  await lixo("campo", H, "POST", "campo", TOK.secretaria, { departamento: UCA, rotulo: "Lixo", grupo: "nenhum", vem: "ANOTA", tipo: "NUMERO" }, ["departamento", "campo", "rotulo", "vem", "tipo"]);
  await lixo("rateio", H, "POST", "rateio", TOK.secretaria, { departamento: UCA, tipo: "PERCENTUAL", percentual: "0", mensalidade: "5,00" }, ["departamento", "tipo", "percentual", "mensalidade"]);
  await lixo("prazos", H, "POST", "prazos", TOK.secretaria, { local: 10, area: 9, geral: 20, secretaria: 25 }, ["local", "area", "geral", "secretaria"]);
  await lixo("lote", H, "POST", "aceitar-lote", TOK.secretaria, { mes: "2027-03", departamento: UMA }, ["mes", "departamento", "area"]);
  await lixo("tesouraria", HC, "GET", "", TOK.tesoureira, { mes: F }, ["mes"]);
  for (const a of ["conferir", "nao-bate", "estornar"]) await lixo(a, HC, "POST", a, TOK.tesoureira, { id: 999999, valorVisto: "1,00", motivo: "x" }, ["id", "valorVisto", "motivo"]);
  ok(!ruins.length, `${n} chamadas com lixo: nenhum erro do servidor nem vazamento`, ruins.slice(0, 6));
  ok(!mexeu.length, "a chamada recusada não grava nada", mexeu.slice(0, 6));
  for (const a of ["constructor", "__proto__", "nada", "relatorio"]) ok((await POST(H, a, TOK.secretaria, M3)).status === 404 && (await GET(H, a === "relatorio" ? "guardar" : a, TOK.secretaria, M3)).status === 404, `a ação que não existe (${a}): 404`);
  ok(guardadas.length - apagadas.length === Number(await escalar("SELECT COUNT(*) FROM DepComprovantes WHERE ArquivoNome LIKE N'ccm-%-e2e%'")), "nenhuma foto guardada sem dono", { guardadas: guardadas.length, apagadas: apagadas.length });

  // ---- no fim ----
  ok(await retrato2026() === RETRATO, "nenhum relatório de 2026 mudou em tudo isto");
  for (const x of [222, 221, 220]) ok(/parou sem mexer/.test(await recusa(() => voltar(x)) || ""), `com dado de 2027, a volta da ${x} para sem mexer em nada`);
  fim("e2e-220 (relatórios dos departamentos)");
})().catch((e) => { console.error("ERRO:", e); ok(false, `o roteiro parou: ${e.message}`); fim("e2e-220 (relatórios dos departamentos)"); process.exitCode = 1; });
