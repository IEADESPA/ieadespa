// e2e-079-lancamento.js — o ENSAIO DO LANÇAMENTO (#79, marco de 28/12/2026): a sequência inteira, do dia 28/12/2026 a 05/01/2027, num banco só, na ordem
// do docs/processos/POP-lancamento-2027.md, pelas rotas de verdade e com o relógio de cada dia (relogio.js). As peças já têm o roteiro delas (96, 102, 500,
// 401, 402, 430, 204, 207, 209...); aqui se prova que uma encaixa na outra. Dados de mentira: a massa realista do ensaio da importação
// (tools/ensaio-importacao/gerar-massa.js, 300 pessoas) e "... E2E079".
//   28/12  as duas contas de hoje entram com a chave do aparelho; o cadastro novo ainda trancado; o lote da gráfica e a chegada
//   30/12  a importação; achar a pessoa, completar a ficha, pôr no cargo com começo em 01/01, a primeira senha e o termo de posse
//   31/12  os saldos de abertura; nada de 2026 entra no Financeiro; às 23h30 ninguém tem o acesso do cargo ainda
//   01/01  à 0h10 o cargo já vale; cada perfil entra e faz a primeira tarefa
//   02 a 05/01  o voto dos saldos, os lançamentos do 1º domingo e o 1º repasse com o recibo
// AS TRAVAS CONHECIDAS (`trava`): o passo que não dá certo com a main e já tem issue não derruba o roteiro; sai na lista do fim com o número dela, e o roteiro
// segue pelo caminho provisório (as telas Permissões e Órgãos Centrais). Quando o conserto entra, a linha vira "resolvida". Na prova final, com tudo na main,
// E2E79_FINAL=1 faz de cada trava uma falha.
// Base cenario-prod (`bash rodar.sh preparar-prod`); as migrações mais novas que ela o roteiro aplica:
//   BASE=cenario-prod bash rodar.sh roteiro e2e-079-lancamento.js
process.env.AUTH_SECRET = "segredo-do-ensaio-do-lancamento-" + "x".repeat(30);
process.env.CRON_SECRET = "segredo-da-rotina-do-ensaio";
const RELOGIO = require("./relogio"); RELOGIO.fixar("2026-12-28T13:00:00Z");
const fs = require("fs");
const L = require("./lib");
const { ok, fim, q, um, escalar, path, API } = L;
const { chamarRota } = require("./lib-afm");
const { novaChave, ORIGEM } = require("./lib-chave");
const { gerarMassa } = require("../ensaio-importacao/gerar-massa");
const A = (f) => require(path.join(API, f));
const semEmail = { enviarEmailNotificacao: async () => true, enviarEmailComunicado: async () => ({ ok: false }) };
require.cache[require.resolve(path.join(API, "shared/notificacaoEmail.js"))] = { id: "x", loaded: true, exports: semEmail };
const armazem = A("shared/storage.js");
let guardados = 0;
armazem.salvarComprovanteAbertura = async () => `abr-${Date.now()}-e2e079-${guardados++}`;
armazem.excluirDocumento = async () => true;
armazem.urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas=teste`;

const FINAL = process.env.E2E79_FINAL === "1";
const travas = [];
function trava(issue, cond, descricao, detalhe) {
  travas.push({ issue, resolvida: !!cond, descricao, detalhe });
  if (FINAL || cond) ok(cond, `[${issue}] ${descricao}`, detalhe);
  return !!cond;
}
const DIA = (titulo, iso) => { RELOGIO.fixar(iso); console.log(`\n######## ${titulo} (hoje, em Belém: ${L.hojeBr()})`); };
const res = (r) => `${r && r.status} ${JSON.stringify((r && r.body && (r.body.mensagem || r.body)) || null).slice(0, 300)}`;

let ip = 0;
const H = (extra = {}) => ({ "x-forwarded-for": `177.79.${(ip >> 8) & 255}.${ip++ & 255}`, "user-agent": "Ensaio 079", origin: ORIGEM, ...extra });
const rota = (f, acao, token, metodo = "GET", corpo, query = {}, id) => chamarRota(`${f}/index.js`, { metodo, token, corpo, query, headers: H(),
  binding: { acao, ...(id !== undefined ? { id: String(id) } : {}) } });

// ---------- a entrada, pela porta de verdade ----------
const SENHA = (id) => `Mangueira no quintal ${id}`;
const CHAVES = {}, COOKIE = {};
async function aEtapaDaChave(id, r) {
  if (!r.body || !r.body.segundoFator) return r;
  const cadastrar = r.body.segundoFator === "cadastrar";
  if (cadastrar) CHAVES[id] = novaChave();
  return chamarRota("SegundoFator/index.js", { metodo: "POST", binding: { acao: cadastrar ? "cadastro" : "chave" }, headers: H(),
    corpo: { bilhete: r.body.bilhete, resposta: cadastrar ? CHAVES[id].cadastrar(r.body.opcoes) : CHAVES[id].usar(r.body.opcoes) } });
}
async function assinarPendentes(token) {
  for (const tipo of (token && L.auth.getSessao(token).termosPendentes) || []) token = (await chamarRota("GestaoTermos/index.js", { metodo: "POST", binding: { tipo }, token, headers: H() })).body.token;
  return token;
}
async function entrar(id, { lembrar = false } = {}) {
  let r = await chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula: id, senha: SENHA(id), lembrar }, headers: H() });
  const pediuChave = !!(r.body && r.body.segundoFator);
  r = await aEtapaDaChave(id, r);
  if (lembrar && r.headers && r.headers["Set-Cookie"]) COOKIE[id] = String(r.headers["Set-Cookie"]).split(";")[0];
  return { r, pediuChave, token: await assinarPendentes(r.body && r.body.token) };
}
const criarSenha = (id, bilhete, lembrar = false) => chamarRota("AuthCriarSenha/index.js", { metodo: "POST", corpo: { bilhete, senha: SENHA(id), lembrar }, headers: H() });
// a primeira senha entregue pela secretaria: a provisória gerada na ficha, a entrada com ela e a senha própria
async function primeiroAcesso(tokenDaSecretaria, id, { lembrar = false } = {}) {
  const g = await rota("GestaoPinMembro", undefined, tokenDaSecretaria, "POST", { membroId: id });
  if (g.status !== 200 || !g.body.senhaProvisoria) return { passo: "gerar a provisória", r: g };
  const e = await chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula: id, senha: g.body.senhaProvisoria }, headers: H() });
  if (!e.body || e.body.criarSenha !== "PROVISORIA") return { passo: "entrar com a provisória", r: e };
  const c = await criarSenha(id, e.body.bilhete, lembrar);
  if (lembrar && c.headers && c.headers["Set-Cookie"]) COOKIE[id] = String(c.headers["Set-Cookie"]).split(";")[0];
  const f = await aEtapaDaChave(id, c);
  return { passo: "criar a senha", r: f, token: await assinarPendentes(f.body && f.body.token) };
}
const permissoes = (token) => { const s = token && L.auth.getSessao(token); return s ? [...new Set([...(s.permissoes || []), ...(s.concessoes || []).flatMap((c) => c.permissoes || [])])].sort() : []; };
const deCargo = (token) => (((token && L.auth.getSessao(token)) || {}).concessoes || []).filter((c) => c.origem === "CARGO");

const papelDaGeral = (nome) => escalar("SELECT PapelId FROM Papeis WHERE Nome = @n AND Nivel = N'GLOBAL'", { n: nome });
const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c AND Ativo = 1", { n: nivel, c: nome });
const PDF = { tipo: "application/pdf", base64: Buffer.from("%PDF-1.4\n% comprovante de mentira\n%%EOF").toString("base64"), nome: "fechamento-2026.pdf" };
const PRES = 1, EXP = 2;   // como na produção: as matrículas 1 e 2 são as duas contas da fase de teste (aqui, com nome inventado)
const V1 = "2027-01-01";

// o deploy roda todas as migrações antes do código: aqui, as que a base cenario-prod (17/12) ainda não tem
async function migracoesNovas() {
  const pasta = path.join(API, "..", "sql", "migrations");
  const nova = (n) => [192, 218].includes(n) || (n >= 219 && n < 300) || n >= 507;
  const numeros = [...new Set(fs.readdirSync(pasta).filter((f) => /^\d{3}_.*\.sql$/.test(f)).map((f) => Number(f.slice(0, 3))).filter(nova))].sort((a, b) => a - b);
  for (const n of numeros) await L.aplicarMigracao(n);
  return numeros;
}

async function principal() {
  const pool = await L.obterPool();
  const senhas = A("shared/senhaPessoa");
  console.log(`== a base: as migrações ${(await migracoesNovas()).join(", ")} por cima ==`);

  // ---------- como a produção está antes do dia 30: as congregações e duas contas, sem mais ninguém com acesso ----------
  await q(`UPDATE Lideranca SET AtivoAte = '2020-01-01'; UPDATE Assentos SET DataFim = '2020-01-01' WHERE DataFim IS NULL;
    DELETE FROM EstruturaTermos; DELETE FROM EstruturaMandatos`);
  const areas = [];
  for (const n of ["Área Um E2E079", "Área Dois E2E079"]) areas.push((await q("INSERT INTO Areas (Nome, Ativa) VALUES (@n, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n }))[0].id);
  const congs = [];
  for (let i = 1; i <= 6; i++) {
    const nome = `Congregação Lançamento ${i} E2E079`;
    congs.push({ nome, area: areas[i <= 3 ? 0 : 1], id: (await q("INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@n, 1, @a, @k); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id",
      { n: nome, a: areas[i <= 3 ? 0 : 1], k: 7900 + i }))[0].id });
  }
  await L.aplicarMigracao(200);   // o deploy repassa todas as migrações: é a 200 que dá o centro de custo às congregações que já existem
  for (const [id, nome] of [[PRES, "Presidente de Mentira E2E079"], [EXP, "Expediente de Mentira E2E079"]]) {
    await q(`IF EXISTS (SELECT 1 FROM MembroReferencia WHERE MembroId = @id)
        UPDATE MembroReferencia SET Nome = @n, CongregacaoId = @c, Status = N'ATIVO', SituacaoMembro = N'EM_COMUNHAO', DataAdmissao = '2005-01-01', Email = NULL, Telefone = NULL WHERE MembroId = @id
      ELSE INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, Sexo, DataNascimento, DataAdmissao) VALUES (@id, @n, @c, N'ATIVO', N'EM_COMUNHAO', N'M', '1970-01-01', '2005-01-01')`,
    { id, n: nome, c: congs[0].id });
    await q("DELETE FROM Lideranca WHERE MembroId = @id; DELETE FROM ChavesAcesso WHERE MembroId = @id; DELETE FROM TermosAssinados WHERE MembroId = @id", { id });
    await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo) VALUES (@id, @p, N'GLOBAL')", { id, p: await papelDaGeral(id === PRES ? "Presidente" : "Secretário Geral") });
    await senhas.gravarSenha(pool, id, SENHA(id));
  }
  // o papel do Secretário Geral com o Financeiro (o provisório de 11/12, feito pela tela)
  await q("UPDATE Papeis SET Permissoes = CONCAT(Permissoes, N',financeiro') WHERE Nome = N'Secretário Geral' AND CONCAT(N',', Permissoes, N',') NOT LIKE N'%,financeiro,%'");

  DIA("28/12, segunda: antes da importação", "2026-12-28T13:00:00Z");
  let pres = await entrar(PRES), exp = await entrar(EXP), r;
  ok(pres.token && exp.token && pres.pediuChave && exp.pediuChave, "as duas contas de hoje entram com a senha e a chave do aparelho", [res(pres.r), res(exp.r)]);
  for (const [quem, e] of [["Presidente", pres], ["Secretário Geral", exp]]) {
    const falta = ["pessoas", "estrutura", "permissoes", "financeiro"].filter((p) => !permissoes(e.token).includes(p));
    ok(falta.length === 0, `o papel ${quem} tem Membros, Estrutura, Permissões e Financeiro`, `falta: ${falta.join(", ")}`);
  }
  r = await rota("GestaoPessoas", undefined, exp.token, "POST", { nome: "Pessoa Antes da Hora E2E079", congregacaoId: congs[0].id, gerarMatricula: true, status: "ATIVO" });
  ok(!(r.body && r.body.sucesso), "antes da importação, o cadastro novo está trancado", res(r));
  r = await rota("FinBlocos", "lote", exp.token, "POST", { serie: 2027, primeiraFolha: 870001, totalFolhas: 1000 });
  ok(r.status === 201, "o lote da gráfica entra ainda em dezembro", res(r));
  r = await rota("FinBlocos", "chegada", exp.token, "POST", { loteId: r.body.loteId, ateFolha: 871000 });
  ok(r.status === 200, "a chegada dos blocos também", res(r));

  r = await rota("EstruturaIgrejas", "nova", exp.token, "POST", { nome: "Congregação Aberta na Virada E2E079", areaId: areas[0], abertaEm: "2026-12-28", senha: SENHA(EXP) });
  ok(r.status === 200 || r.status === 201, "a congregação que falta se abre pela Estrutura", res(r));
  r = await rota("Estrutura", "painel", pres.token);
  ok(r.status === 401, "abrir congregação encerra a sessão de todo mundo, menos a de quem abriu: por isso é antes do dia 30", res(r));

  DIA("30/12, quarta: a importação", "2026-12-30T12:00:00Z");
  pres = await entrar(PRES); exp = await entrar(EXP);
  const { texto, plantio } = gerarMassa({ linhas: 300, semente: 20261230, congregacoes: congs.map((c) => c.nome), realista: true });
  for (const f of plantio.fichasNoBanco) await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, Cpf, Email, Telefone)
    VALUES (@id, @n, @c, N'ATIVO', N'EM_COMUNHAO', @d, @cpf, @em, @tel)`, { id: f.membroId, n: f.nome, c: congs[0].id, d: f.dataNascimento || "1970-01-01", cpf: f.cpf || null, em: f.email || null, tel: f.telefone || null });
  const I = (acao, corpo) => rota("ImportacaoMembros", acao, pres.token, "POST", corpo);
  r = await I("previa", { nomeArquivo: "ensaio-079.csv", texto });
  ok(r.status === 200 && r.body.resumo.total === 300 && r.body.resumo.problemas === plantio.gabarito.problemas, "a prévia bate com o gabarito (300 linhas, as de fora)", r.body.resumo || res(r));
  const importacaoId = r.body.importacaoId;
  r = await I("confirmar", { importacaoId });
  ok(r.status === 200, "confirmada", res(r));
  let resultado = null;
  for (let n = 0; n < 50 && !resultado; n++) { r = await I("lote", { importacaoId }); if (r.status !== 200) break; if (r.body.concluida) resultado = r.body.resultado; }
  ok(resultado && resultado.importadas === plantio.gabarito.entram, `a importação terminou: ${plantio.gabarito.entram} entraram`, resultado || res(r));
  r = await I("previa", { nomeArquivo: "de-novo.csv", texto });
  ok(!(r.body && r.body.sucesso), "a importação é uma vez só: a segunda prévia é recusada", res(r));

  // quem recebe cargo: gente da planilha, adulta; as fichas, pela rota da tela Pessoas (a busca), como a secretaria acha
  const vieram = await q(`SELECT m.MembroId AS id, m.Nome AS nome, m.CongregacaoId AS cong, m.Email AS email, CONVERT(char(10), m.DataNascimento, 23) AS nasc
    FROM ImportacoesMembrosLinhas l JOIN MembroReferencia m ON m.MembroId = l.MatriculaFinal WHERE l.ImportacaoId = @i AND l.Estado = N'IMPORTADA' ORDER BY m.MembroId`, { i: importacaoId });
  const usados = new Set();
  const pegar = (cong, filtro = () => true) => { const p = vieram.find((x) => x.cong === cong && x.nasc && x.nasc < "2000-01-01" && !usados.has(x.id) && filtro(x)); if (p) usados.add(p.id); return p; };
  const quatro = [congs[0], congs[1], congs[3], congs[4]];
  for (const c of quatro) { c.dir = pegar(c.id, (x) => !!x.email); c.sec = pegar(c.id, (x) => !x.email); c.tes = pegar(c.id); c.membro = pegar(c.id, (x) => !x.email); c.incompleto = pegar(c.id, (x) => !x.email); }
  const pastor = pegar(congs[2].id), tg = pegar(congs[2].id), cf = [pegar(congs[5].id), pegar(congs[5].id), pegar(congs[5].id)], novato = pegar(congs[1].id);
  const comCargo = [...quatro.flatMap((c) => [c.dir, c.sec, c.tes]), pastor, tg, ...cf];
  ok(comCargo.every(Boolean) && quatro.every((c) => c.membro && c.incompleto) && !!novato, "a massa tem gente bastante para os cargos do ensaio");

  r = await rota("GestaoPessoas", undefined, exp.token, "GET", undefined, { pagina: 1, busca: quatro[0].dir.nome });
  ok(r.status === 200 && JSON.stringify(r.body).includes(`"membroId":${quatro[0].dir.id}`), "a Geral acha a pessoa pelo nome", res(r));
  const cargos = { dir: await cargo("CONGREGACAO", "Dirigente"), sec: await cargo("CONGREGACAO", "Secretário"), tes: await cargo("CONGREGACAO", "Tesoureiro"), pastor: await cargo("AREA", "Pastor de área"),
    pres: await cargo("GERAL", "Presidente"), sg: await cargo("GERAL", "Secretário Geral"), tg: await cargo("GERAL", "Tesoureiro Geral") };
  const por = (token, cargoId, tipo, lugarId, membroId, inicio = V1, posicao = 1) => rota("Estrutura", "mandatos", token, "POST", { cargoId, posicao, lugar: { tipo, id: lugarId }, membroId, inicio });
  const completar = (token, id, corpo = {}) => rota("Arrolamento", "completar", token, "POST", { matricula: id, situacao: "EM_COMUNHAO", formaAdmissao: "BATISMO", dataAdmissao: "2010-05-16", ...corpo });

  r = await por(exp.token, cargos.dir, "CONGREGACAO", quatro[0].id, quatro[0].dir.id);
  ok(r.status === 409, "a ordem importa: com a ficha a completar, a pessoa ainda não recebe cargo", res(r));
  const naoFoi = [];
  for (const p of [...comCargo, ...quatro.map((c) => c.membro)]) { r = await completar(exp.token, p.id); if (r.status !== 200 || !r.body.sucesso) naoFoi.push(`${p.id}: ${res(r)}`); }
  ok(naoFoi.length === 0, `a Geral completa a ficha das ${comCargo.length + 4} pessoas que vão usar primeiro`, naoFoi);
  await completar(exp.token, novato.id, { dataAdmissao: "2026-11-22" });
  r = await por(exp.token, cargos.tes, "CONGREGACAO", quatro[1].id, novato.id);
  ok(r.status === 409 && /90 dias/.test(r.body.mensagem), "quem é membro há menos de 90 dias não recebe cargo, e a tela diz a partir de quando", res(r));
  r = await por(exp.token, cargos.tes, "CONGREGACAO", quatro[0].id, quatro[1].tes.id);
  ok(r.status === 409 && /transfira/.test(r.body.mensagem), "quem é de outra congregação: a tela manda transferir primeiro", res(r));

  for (const c of quatro) for (const k of ["dir", "sec", "tes"]) { r = await por(exp.token, cargos[k], "CONGREGACAO", c.id, c[k].id); c[k].termo = r.body.termoId; if (r.status !== 201) naoFoi.push(`${c.nome} ${k}: ${res(r)}`); else if (r.body.fim !== "2027-12-31") naoFoi.push(`fim ${r.body.fim}`); }
  r = await por(pres.token, cargos.pastor, "AREA", areas[0], pastor.id); pastor.termo = r.body.termoId;
  ok(naoFoi.length === 0 && r.status === 201, "a Geral põe dirigente, secretário e tesoureiro de 4 congregações e o pastor de área, de 01/01 a 31/12/2027", [...naoFoi, res(r)]);
  r = await por(exp.token, cargos.dir, "CONGREGACAO", congs[1].id === quatro[1].id ? congs[2].id : congs[1].id, novato.id);
  ok(r.status === 409, "nenhum cargo escapa pela ordem errada (o novato, noutra congregação)", res(r));
  r = await por(exp.token, cargos.sg, "GLOBAL", null, EXP);
  ok(r.status === 403, "ninguém põe a si mesmo: um põe o outro", res(r));
  const r1 = await por(exp.token, cargos.pres, "GLOBAL", null, PRES), r2 = await por(pres.token, cargos.sg, "GLOBAL", null, EXP);
  ok(r1.status === 201 && r2.status === 201, "o Presidente e o Secretário Geral, um pelo outro, na Estrutura (é o que deixa os dois assinarem os termos)", [res(r1), res(r2)]);

  // #251: quem deixa "Começa em" no dia 30 perde o cargo na virada. A regra do vencimento fica; o conserto é a tela já vir com 01/01.
  const reserva = pegar(congs[5].id);
  await completar(exp.token, reserva.id);
  r = await por(exp.token, cargos.dir, "CONGREGACAO", congs[5].id, reserva.id, "2026-12-30");
  ok(r.status === 201 && r.body.fim === "2026-12-31", "o cargo posto \"a partir de hoje\" em 30/12 acaba em 31/12/2026", res(r));
  reserva.termo = r.body.termoId;
  // a cópia só com api, sql e tools não tem a tela: o roteiro segue e avisa (na prova final, a falta conta como falha)
  const TELA = path.join(API, "../front/src/estrutura/telas/PreencherCargo.svelte"), temTela = fs.existsSync(TELA);
  if (!temTela && !FINAL) console.log("  (a #251 não foi conferida: esta cópia não tem a pasta front/src)");
  else trava("#251", temTela && fs.existsSync(path.join(API, "../front/src/estrutura/comeco.ts")) && /comeco/.test(fs.readFileSync(TELA, "utf8")), "a tela \"Preencher o cargo\" já vem com 01/01 de 20 a 31/12",
    temTela ? "hoje vem com a data do dia: o cargo posto assim some à meia-noite de 31/12" : "esta cópia não tem a pasta front/src: a tela não foi conferida");

  // ---------- a Tesouraria Geral e o Conselho Fiscal: pela Estrutura (#242); sem ela, por Permissões e Órgãos Centrais ----------
  const cargoTitular = await escalar("SELECT TOP 1 CargoId FROM EstruturaCargos WHERE Nivel = N'GERAL' AND Ativo = 1 AND Nome LIKE N'%Conselho Fiscal%' AND Nome LIKE N'%itular%' ORDER BY Ordem");
  const nomesDaGeral = (await q("SELECT Nome FROM EstruturaCargos WHERE Nivel = N'GERAL' AND Ativo = 1 ORDER BY Ordem")).map((x) => x.Nome);
  const peloNovo = trava("#242", !!cargoTitular, "o Conselho Fiscal pode ser posto na Estrutura", `os cargos da Geral de hoje: ${nomesDaGeral.join(", ")}`);
  r = await por(pres.token, cargos.tg, "GLOBAL", null, tg.id);
  ok(r.status === 201, "o Tesoureiro Geral é posto na Estrutura", res(r));
  if (peloNovo) {
    const titulares = await q("SELECT CargoId AS id FROM EstruturaCargos WHERE Nivel = N'GERAL' AND Ativo = 1 AND Nome LIKE N'%Conselho Fiscal%' AND Nome LIKE N'%itular%' ORDER BY Ordem");
    const saiu = [];
    for (let i = 0; i < 3; i++) saiu.push(await por(pres.token, titulares[i].id, "GLOBAL", null, cf[i].id));
    ok(saiu.every((x) => x.status === 201), "os 3 titulares do Conselho Fiscal, pela Estrutura", saiu.map(res));
  }

  // ---------- a primeira senha e o termo de posse ----------
  const semSenha = [];
  for (const p of [...quatro.flatMap((c) => [c.sec, c.tes]), pastor, tg, ...cf, reserva]) {
    const x = await primeiroAcesso(exp.token, p.id, { lembrar: p === quatro[0].tes });
    p.token = x.token; if (!x.token) semSenha.push(`${p.id}, ${x.passo}: ${res(x.r)}`);
  }
  ok(semSenha.length === 0, "a Geral gera a senha provisória de quem já tem cargo marcado; cada um entra e cria a sua, sem e-mail nenhum", semSenha);
  // quem tem e-mail na ficha também pode sozinho, pelo "Primeiro acesso" (o código do e-mail, de mentira: só o hash fica no banco)
  const { hashCodigo } = A("shared/codigoAcesso.js");
  for (const c of quatro) {
    await chamarRota("SolicitarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: c.dir.id }, headers: H() });
    await q("UPDATE CodigosAcessoMembro SET CodigoHash = @h WHERE MembroId = @id", { h: hashCodigo("246810"), id: c.dir.id });
    r = await chamarRota("ConfirmarCodigoAcessoMembro/index.js", { metodo: "POST", corpo: { matricula: c.dir.id, codigo: "246810" }, headers: H() });
    r = r.body && r.body.bilhete ? await criarSenha(c.dir.id, r.body.bilhete) : r;
    c.dir.token = r.body && r.body.token; if (!c.dir.token) semSenha.push(`${c.dir.id}: ${res(r)}`);
  }
  ok(semSenha.length === 0, "os dirigentes com e-mail na ficha entram sozinhos pelo \"Primeiro acesso\"", semSenha);
  const termo = (p, token = p.token) => rota("EstruturaTermos", "meu", token, "POST", { frase: true, senha: SENHA(p.id) }, {}, p.termo);
  const aceites = [];
  for (const c of quatro) for (const k of ["dir", "sec"]) aceites.push(await termo(c[k]));
  aceites.push(await termo(pastor));
  ok(aceites.every((x) => x.status === 200 && x.body.acesso && x.body.acesso.vale === false && x.body.acesso.aPartirDe === V1), "o termo se aceita em dezembro, e a tela diz que o acesso vale a partir de 01/01/2027",
    aceites.filter((x) => x.status !== 200 || !x.body.acesso).map(res));
  r = await rota("EstruturaTermos", "lista", exp.token);
  trava("#256", JSON.stringify(r.body).includes(`"termoId":${quatro[0].tes.termo}`), "em dezembro, \"Termos de posse\" e \"Aceite no balcão\" mostram os termos de 2027",
    `as telas pedem só o ano de hoje (${r.body.ano}): no balcão, o termo de 2027 só aparece a partir de 01/01`);
  r = await rota("EstruturaTermos", "assinar", pres.token);
  ok(r.status === 404, "\"Termos para assinar\" só abre para o Presidente a partir de 01/01, quando o mandato dele começa", res(r));
  const balcao = [];
  for (const c of quatro) balcao.push(await rota("EstruturaTermos", "balcao", exp.token, "POST", { frase: true, senha: SENHA(c.tes.id) }, {}, c.tes.termo));
  ok(balcao.every((x) => x.status === 200), "o servidor aceita o aceite no balcão, com a senha da pessoa", balcao.map(res));
  r = await termo(reserva);
  ok(r.status === 200 && r.body.acesso && r.body.acesso.vale === true, "o cargo que começou em 30/12 já vale em dezembro", res(r));
  r = await rota("Estrutura", "congregacoes", exp.token, "GET", undefined, {}, quatro[0].id);
  ok(r.status === 200, "a ficha da congregação abre com a diretoria de janeiro já posta", res(r));
  r = await rota("Estrutura", "diretoria-do-ano", exp.token, "GET", undefined, {}, quatro[0].id);
  trava("#255", r.status === 200 && JSON.stringify(r.body).includes(`"nome":"${quatro[0].dir.nome}`), "em dezembro, a diretoria da congregação mostra quem já foi posto para 01/01",
    `a tela diz "${((r.body.linhas || [])[0] || {}).titulo}" (ano ${r.body.ano}), como se nada tivesse sido salvo`);
  r = await por(exp.token, cargos.dir, "CONGREGACAO", quatro[0].id, quatro[0].membro.id);
  ok(r.status === 409 && /já foi preenchido/.test(r.body.mensagem), "quem tenta pôr outro por cima é avisado de que o cargo já foi preenchido", res(r));
  r = await rota("Estrutura", "virada", exp.token);
  ok(r.status === 200 && JSON.stringify(r.body).includes(quatro[0].dir.nome) && JSON.stringify(r.body).includes(pastor.nome), "a tela da virada já mostra os dirigentes e o pastor de área de 2027", res(r));
  r = await rota("EstruturaTermos", "guardados", exp.token, "GET", undefined, { ano: 2027 });
  ok(r.status === 200 && r.body.total >= 15 || JSON.stringify(r.body).includes(quatro[0].tes.nome), "\"Termos guardados\" mostra os termos de 2027 (é onde conferir em dezembro)", res(r));

  // os blocos: a Geral entrega a quem vai lançar (o bloco 1 de cada congregação)
  let folha = 870001;
  r = await rota("FinBlocos", "entregar", exp.token, "POST", { primeiraFolha: folha, congregacaoId: quatro[0].id, pessoa: { nome: quatro[0].tes.nome } });
  ok(r.status === 200, "em dezembro, o bloco se entrega com o nome escrito (a lista só traz quem já está no cargo)", res(r));
  quatro[0].folha = folha;
  for (const c of quatro.slice(1)) { folha += 50; c.folha = folha; r = await rota("FinBlocos", "entregar", exp.token, "POST", { primeiraFolha: folha, congregacaoId: c.id, pessoa: { nome: c.tes.nome } }); if (r.status !== 200) naoFoi.push(res(r)); }
  ok(naoFoi.length === 0, "os blocos das outras 3 congregações entregues", naoFoi);

  DIA("31/12, quinta: os saldos de abertura e a virada", "2026-12-31T13:00:00Z");
  exp = await entrar(EXP); pres = await entrar(PRES);
  const centroDa = (id) => escalar("SELECT CentroCustoId FROM FinCentrosCusto WHERE Tipo = N'CONGREGACAO' AND CongregacaoId = @id", { id });
  r = await rota("FinCentrosCusto", "", exp.token);
  ok(r.status === 200, "a tela Saldos de abertura abre", res(r));
  const centros = [await escalar("SELECT CentroCustoId FROM FinCentrosCusto WHERE Codigo = N'GERAL_TESOURO'"), await centroDa(quatro[0].id), await centroDa(quatro[1].id)];
  ok(centros.every(Boolean), "a congregação nova já tem o centro de custo dela", centros);
  trava("#257", await escalar("SELECT COUNT(*) FROM FinCentrosCusto f JOIN Congregacoes c ON c.CongregacaoId = f.CongregacaoId WHERE c.Nome = N'Congregação Aberta na Virada E2E079'") === 1,
    "a congregação aberta agora já pode receber o saldo de abertura", "o centro de custo só nasce no deploy seguinte: até lá, \"Escolha o centro de custo.\"");
  // na base pode haver o saldo de um roteiro de antes: os três centros começam limpos
  await q(`DELETE FROM FinSaldosAberturaVotos WHERE SaldoAberturaId IN (SELECT SaldoAberturaId FROM FinSaldosAbertura WHERE CentroCustoId = ${centros[0]}); DELETE FROM FinSaldosAbertura WHERE CentroCustoId = ${centros[0]}`);
  const lancados = [];
  for (const [centro, valor, sinal] of [[centros[0], "12.500,00", "POSITIVO"], [centros[1], "2.450,00", "POSITIVO"], [centros[2], "300,00", "NEGATIVO"]]) lancados.push(await rota("FinCentrosCusto", "lancar", exp.token, "POST", { centro, valor, sinal, comprovante: PDF }));
  ok(lancados.every((x) => x.status === 200 || x.status === 201), "os saldos de 31/12 se lançam no próprio dia 31, com o comprovante", lancados.map(res));
  const saldos = (await q(`SELECT SaldoAberturaId AS id FROM FinSaldosAbertura WHERE CentroCustoId IN (${centros.join(",")}) ORDER BY SaldoAberturaId`)).map((x) => x.id);
  r = await rota("FinLancamentos", "salvar", exp.token, "POST", { congregacaoId: quatro[0].id, dia: "2026-12-31", linhas: [{ folha: 870001, referente: "ESTE_MES", tipo: "OFERTA_CULTO", forma: "ESPECIE", valor: "10,00" }] });
  ok(r.status === 422 && /saldo de abertura/.test(r.body.mensagem), "o culto de 31/12 não entra no sistema novo: está no saldo de abertura", res(r));

  if (!peloNovo) {   // o caminho de hoje para a Tesouraria Geral e o Conselho (o estudo da #227)
    r = await rota("GestaoCatalogos", undefined, pres.token, "GET");
    await q("IF NOT EXISTS (SELECT 1 FROM Papeis WHERE Nome = N'Conselho Fiscal') INSERT INTO Papeis (Nome, Nivel, Permissoes) VALUES (N'Conselho Fiscal', N'GLOBAL', N'conselho_fiscal')");
    const conceder = (m, papelId) => rota("GestaoLideranca", undefined, pres.token, "POST", { membroId: m, papelId, escopoTipo: "GLOBAL" });
    const feitos = [await conceder(tg.id, await papelDaGeral("Tesoureiro"))];
    for (const p of cf) feitos.push(await conceder(p.id, await papelDaGeral("Conselho Fiscal")));
    const orgao = await escalar("SELECT OrgaoId FROM Orgaos WHERE Sigla = N'CONSELHO_FISCAL'");
    for (let i = 0; i < 3; i++) feitos.push(await rota("GestaoAssentos", undefined, pres.token, "POST", { membroId: cf[i].id, orgaoId: orgao, tipoAssento: "FUNCAO", cargoOuFuncao: `TITULAR_${i + 1}`, duracaoMeses: 12 }));
    ok(feitos.every((x) => x.body && x.body.sucesso), "o caminho de hoje: o acesso em Permissões e a cadeira em Órgãos Centrais, 7 registros", feitos.map(res));
  }

  RELOGIO.fixar("2027-01-01T02:30:00Z");   // 23h30 de 31/12 em Belém
  const [t0] = [quatro[0]];
  const vespera = await entrar(t0.dir.id);
  ok(L.hojeBr() === "2026-12-31" && vespera.token && deCargo(vespera.token).length === 0, "às 23h30 de 31/12 o dirigente entra só como membro", permissoes(vespera.token));

  DIA("01/01, sexta: o primeiro dia, à 0h10", "2027-01-01T03:10:00Z");
  r = await rota("Estrutura", "painel", vespera.token);
  ok(r.status === 403, "a sessão aberta antes da meia-noite não ganha o cargo sozinha: é sair e entrar de novo", res(r));
  const entradas = [];
  for (const c of quatro) for (const [k, espera] of [["dir", ["estrutura", "pessoas"]], ["sec", ["pessoas"]], ["tes", ["financeiro"]]]) {
    const e = await entrar(c[k].id); c[k].token = e.token;
    if (!e.token || !espera.every((p) => permissoes(e.token).includes(p))) entradas.push(`${c.nome} ${k}: ${res(e.r)} ${permissoes(e.token).join(",")}`);
  }
  ok(entradas.length === 0, "dirigente, secretário e tesoureiro das 4 congregações entram, cada um com os módulos do cargo", entradas);
  r = await chamarRota("AuthRenovar/index.js", { metodo: "POST", corpo: {}, headers: H({ cookie: COOKIE[t0.tes.id] || "" }) });
  ok(r.status === 200 && permissoes(r.body.token).includes("financeiro"), "o aparelho lembrado em dezembro já abre com o acesso do cargo", res(r));
  const er = await entrar(reserva.id);
  ok(er.token && deCargo(er.token).length === 0, "o cargo posto em 30/12 \"a partir de hoje\" acabou: a pessoa entra só como membro", permissoes(er.token));
  r = await por((await entrar(EXP)).token, cargos.dir, "CONGREGACAO", congs[5].id, reserva.id, V1);
  ok(r.status === 201, "e tem conserto no dia: pôr de novo, com o termo novo", res(r));

  DIA("01/01, sexta, de manhã", "2027-01-01T12:00:00Z");
  r = await chamarRota("EstruturaRotina/index.js", { metodo: "POST", headers: { "x-cron-secret": process.env.CRON_SECRET } });
  ok(r.status === 200 && r.body.sucesso, "a rotina das 7h da Estrutura passa na virada", res(r));
  pres = await entrar(PRES); exp = await entrar(EXP);
  ok(pres.token && permissoes(pres.token).includes("permissoes") && exp.token, "as duas contas da Geral continuam entrando", [res(pres.r), res(exp.r)]);
  const etg = await entrar(tg.id), ecf = [];
  for (const p of cf) ecf.push(await entrar(p.id));
  ok(etg.pediuChave && permissoes(etg.token).includes("financeiro"), "o Tesoureiro Geral entra com a chave e vê o Financeiro", [res(etg.r), permissoes(etg.token)]);
  ok(ecf.every((e) => e.pediuChave && permissoes(e.token).includes("conselho_fiscal")), "os 3 do Conselho Fiscal entram com a chave", ecf.map((e) => res(e.r)));
  const epa = await entrar(pastor.id);
  ok(epa.token && permissoes(epa.token).includes("pessoas_ver") && !permissoes(epa.token).includes("pessoas"), "o pastor de área entra e só vê o cadastro", permissoes(epa.token));

  r = await rota("FinBlocos", "entregar", exp.token, "POST", { primeiraFolha: 870201, congregacaoId: t0.id, pessoa: { membroId: t0.tes.id } });
  trava("#238", r.status === 200, "com o cargo valendo, o bloco se entrega ao tesoureiro escolhido na lista", res(r));

  console.log("== a secretaria da congregação ==");
  for (const k of ["dir", "sec"]) t0[k].token = (await entrar(t0[k].id)).token;
  const achar = async (token, texto) => rota("GestaoPessoas", undefined, token, "GET", undefined, { pagina: 1, busca: texto });
  r = await achar(t0.sec.token, t0.membro.nome);
  ok(r.status === 200 && JSON.stringify(r.body).includes(`"membroId":${t0.membro.id}`), "acha a pessoa da congregação dela", res(r));
  r = await achar(t0.sec.token, quatro[2].membro.nome);
  ok(r.status === 200 && !JSON.stringify(r.body).includes(`"membroId":${quatro[2].membro.id}`), "e não vê a de outra congregação", res(r));
  r = await rota("Arrolamento", "", t0.sec.token);
  ok(r.status === 200, "vê quantas fichas faltam completar", res(r));
  r = await rota("GestaoPinMembro", undefined, t0.sec.token, "POST", { membroId: t0.dir.id });
  ok(r.status === 403, "a senha do dirigente não é com ela: é com o nível de cima", res(r));
  for (const p of [t0.membro, t0.incompleto]) { const x = await primeiroAcesso(t0.sec.token, p.id); p.token = x.token; ok(!!x.token, `dá a primeira senha ao membro sem e-mail (${p === t0.membro ? "ficha completa" : "ficha a completar"})`, `${x.passo}: ${res(x.r)}`); }
  r = await rota("GestaoPessoas", undefined, t0.sec.token, "POST", { nome: "Visitante Decidido E2E079", congregacaoId: t0.id, gerarMatricula: true, status: "ATIVO", situacaoMembro: "CONGREGADO", sexo: "M", dataNascimento: "1995-04-03" });
  ok(r.body && r.body.sucesso === true, "cadastra gente nova: as matrículas se abriram com a importação", res(r));

  console.log("== o membro ==");
  r = await chamarRota("MeusDadosLGPD/index.js", { token: t0.membro.token, binding: { matricula: String(t0.membro.id), membroId: String(t0.membro.id), id: String(t0.membro.id) }, headers: H() });
  ok(r.status === 200, "o membro vê a própria ficha", res(r));
  r = await rota("Carteirinhas", "minha", t0.membro.token);
  ok(r.status === 200 && r.body.sucesso !== false, "e a carteirinha digital, com a ficha completa", res(r));
  r = await rota("Carteirinhas", "minha", t0.incompleto.token);
  ok(r.status === 200 && r.body.carteirinha && r.body.carteirinha.situacao === "EM_ATUALIZACAO", "com a ficha a completar, a carteirinha abre com \"Ficha em atualização pela secretaria\"", res(r));
  r = await rota("Arrolamento", "completar", t0.sec.token, "POST", { matricula: t0.incompleto.id, situacao: "EM_COMUNHAO", formaAdmissao: "BATISMO", dataAdmissao: "2015-08-02" });
  r = await rota("Carteirinhas", "minha", t0.incompleto.token);
  ok(r.status === 200 && r.body.carteirinha && r.body.carteirinha.situacao === "EM_COMUNHAO", "a secretaria completa a ficha e a carteirinha passa a \"Em comunhão\" na hora", res(r));

  console.log("== o dirigente e o pastor de área ==");
  r = await rota("Estrutura", "painel", t0.dir.token);
  ok(r.status === 200 && JSON.stringify(r.body).includes(t0.nome), "o dirigente abre o painel da congregação dele", res(r));
  const sec2 = pegar(t0.id); await rota("Arrolamento", "completar", t0.sec.token, "POST", { matricula: sec2.id, situacao: "EM_COMUNHAO", formaAdmissao: "BATISMO", dataAdmissao: "2012-03-04" });
  r = await por(t0.dir.token, cargos.sec, "CONGREGACAO", t0.id, sec2.id, V1, 2);
  ok(r.status === 201, "e já põe o 2º secretário dele", res(r));
  r = await rota("Estrutura", "painel", epa.token);
  ok(r.status === 200 && JSON.stringify(r.body).includes(t0.nome), "o pastor de área vê as congregações da área", res(r));
  const lista = (await rota("GestaoCongregacoes", undefined, exp.token)).body;
  trava("#238", Array.isArray(lista) && !!(lista.find((c) => c.congregacaoId === t0.id) || {}).dirigenteAtual, "o dirigente aparece na lista de congregações e no site", "a lista e o site mostram a congregação sem dirigente");

  console.log("== o Presidente e o Secretário Geral assinam os termos ==");
  const prontos = async (token) => { const x = await rota("EstruturaTermos", "assinar", token); return (x.body.lista || x.body.termos || []).map((t) => t.termoId).filter(Boolean); };
  const todos = (await q("SELECT TermoId AS id FROM EstruturaTermos WHERE AceitoEm IS NOT NULL AND Ano = 2027")).map((t) => t.id);
  for (const [quem, e, id] of [["Presidente", pres, PRES], ["Secretário Geral", exp, EXP]]) {
    r = await rota("EstruturaTermos", "assinar", e.token, "POST", { termoIds: todos, frase: true, senha: SENHA(id) });
    ok(r.status === 200 && r.body.assinados > 0, `${quem}: assina de uma vez os termos aceitos (${(await prontos(e.token)).length} na lista)`, res(r));
  }

  DIA("02/01, sábado: o Conselho Fiscal confere os saldos", "2027-01-02T13:00:00Z");
  for (const p of cf) p.token = (await entrar(p.id)).token;
  const votos = [];
  for (const id of saldos) for (const p of cf.slice(0, 2)) votos.push(await rota("FinCentrosCusto", "votar", p.token, "POST", { id, voto: "CONFIRMA" }));
  ok(votos.every((x) => x.status === 200) && await escalar(`SELECT COUNT(*) FROM FinSaldosAbertura WHERE Situacao = N'VALE' AND SaldoAberturaId IN (${saldos.join(",")})`) === saldos.length, "com 2 dos 3 votos, cada saldo vale", votos.map(res));

  DIA("03/01, domingo: o primeiro culto", "2027-01-03T23:00:00Z");
  t0.tes.token = (await entrar(t0.tes.id)).token;
  r = await rota("FinBlocos", "", t0.tes.token);
  ok(r.status === 200 && JSON.stringify(r.body).includes(String(t0.folha)), "a tesoureira vê o bloco que recebeu", res(r));
  r = await chamarRota("MeuDizimoDigital/index.js", { metodo: "POST", token: (t0.membro.token = (await entrar(t0.membro.id)).token), binding: { matricula: String(t0.membro.id) }, corpo: { valor: "150,00", pixEm: "2027-01-03T10:15" }, headers: H() });
  ok(r.status === 201, "o membro informa o dízimo por Pix", res(r));
  const linhas = [{ folha: t0.folha, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor: "200,00", pessoa: { membroId: t0.incompleto.id } }, { folha: t0.folha + 1, referente: "ESTE_MES", tipo: "OFERTA_CULTO", forma: "ESPECIE", valor: "85,50" }];
  const lancar = () => rota("FinLancamentos", "salvar", t0.tes.token, "POST", { congregacaoId: t0.id, dia: "2027-01-03", linhas });
  r = await lancar();
  ok(r.status === 422 && r.body.paraLigar === 1, "com um Pix para ligar, a planilha avisa antes de salvar", res(r));
  r = await rota("FinDizimoDigital", "ligar", t0.tes.token, "POST", { id: await escalar("SELECT MAX(DizimoDigitalId) FROM FinDizimosDigitais"), folha: t0.folha });
  ok(r.status === 200, "liga o Pix à próxima folha em branco", res(r));
  linhas.forEach((l) => { l.folha += 1; });
  linhas.unshift({ folha: t0.folha, referente: "ESTE_MES" });   // a folha reservada: o nome e o valor vêm do Pix; a tela só manda o "Referente a"
  r = await lancar();
  ok(r.status === 200, "e lança as folhas do culto", res(r));

  DIA("04/01, segunda: o primeiro repasse", "2027-01-04T18:00:00Z");
  t0.tes.token = (await entrar(t0.tes.id)).token;
  r = await rota("FinRepasses", "mandar", t0.tes.token, "POST", { vaiLevar: "285,50", ultimo: false });
  ok(r.status === 200 || r.status === 201, "a tesoureira manda o repasse para a Geral conferir", res(r));
  const repasse = await escalar("SELECT MAX(RepasseId) FROM FinRepasses WHERE CongregacaoId = @c", { c: t0.id });
  const tokTg = (await entrar(tg.id)).token;
  r = await rota("FinRepasses", "aceitar", tokTg, "POST", { id: repasse, entregue: "285,50" });
  ok(r.status === 200, "o Tesoureiro Geral conta a espécie, aceita e dá o recibo", res(r));
  r = await rota("FinRepasses", "recibo", t0.tes.token, "GET", undefined, { id: repasse });
  ok(r.status === 200, "a congregação vê o recibo", res(r));

  DIA("05/01, terça: o saldo e a conferência do Conselho", "2027-01-05T13:00:00Z");
  t0.tes.token = (await entrar(t0.tes.id)).token;
  r = await rota("FinSaldoCongregacoes", "", t0.tes.token);
  // 2.450,00 do saldo de abertura + 435,50 do repasse − 60% dele (261,30) = 2.624,20
  ok(r.status === 200 && JSON.stringify(r.body).includes("262420"), "o saldo da congregação na Geral: a abertura, mais o repasse, menos a parte da Geral (2.624,20)", JSON.stringify(r.body).slice(0, 700));
  cf[0].token = (await entrar(cf[0].id)).token;
  r = await rota("FinFechamento", "", cf[0].token, "GET", undefined, { mes: "2027-01" });
  ok(r.status === 200, "o Conselho Fiscal abre a conferência de janeiro", res(r));
  r = await chamarRota("MeuDizimoDigital/index.js", { token: (await entrar(t0.membro.id)).token, binding: { matricula: String(t0.membro.id) }, headers: H() });
  ok(r.status === 200 && JSON.stringify(r.body).includes("15000"), "o membro acompanha o dízimo por Pix dele", res(r));

  console.log("== o Wi-Fi da igreja no dia da entrada em massa ==");
  const mesmaRede = { "x-forwarded-for": "177.99.9.9", "user-agent": "Ensaio 079", origin: ORIGEM };
  for (let i = 0; i < 30; i++) await chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula: quatro[1 + (i % 3)].membro.id + (i % 3 ? 0 : 500000 + i), senha: `errada ${i}` }, headers: mesmaRede });
  r = await chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula: t0.membro.id, senha: SENHA(t0.membro.id) }, headers: mesmaRede });
  ok(r.status === 429, "depois de 30 senhas erradas na mesma internet, ela espera 15 minutos, até para quem acerta (é a proteção; o POP diz o que fazer)", res(r));

  console.log("\n######## AS TRAVAS CONHECIDAS");
  for (const t of travas) console.log(`  ${t.resolvida ? "resolvida" : "TRAVA    "} ${t.issue}: ${t.descricao}${t.resolvida ? "" : ` — ${t.detalhe}`}`);
  fim("e2e-079-lancamento");
}

principal().catch((e) => { ok(false, "o roteiro parou no meio", e && e.stack); fim("e2e-079-lancamento"); });
