// e2e-303b-fin-so-ver.js — quem só VÊ o Financeiro novo (issue #142, decisões do Presidente de 09/12/2026; ramo fin-so-ver, a 1ª leva) contra o SQL Server
// de verdade. O e2e-303 prova a regra nas rotas antigas da tesouraria; este prova nas rotas do Financeiro novo (FinLancamentos, FinBlocos, FinCaixa,
// FinCentrosCusto, FinDizimoDigital, FinRepasses e FinSaldoCongregacoes).
// Base: cenario-200 (`bash rodar.sh preparar-200` e depois `BASE=cenario-200 bash rodar.sh roteiro e2e-303b-fin-so-ver.js`); o roteiro aplica a 303 duas
// vezes (como dois deploys). As sessões saem do LOGIN de verdade (shared/sessaoLideranca.js: buscarLiderancas e concluirLogin), com o cargo gravado em
// Lideranca: a permissão vem do papel no banco, não do roteiro. Só dados de mentira. Cobre:
//   1. a 303 duas vezes: o Secretário Geral com "financeiro_ver" e sem "financeiro"; o Presidente e o Tesoureiro com "financeiro";
//   2. o Secretário Geral VÊ cada tela do Financeiro novo (GET 200) e recebe o MESMO que a Tesouraria Geral (a leitura é a da Geral);
//   3. o Secretário Geral recebe 403 em cada gravação (lançar, corrigir, os blocos, o caixa, os saldos de abertura, os departamentos, o Pix e os
//      repasses), o mesmo 403 de quem não tem permissão, e nada é gravado;
//   4. o Presidente e a Tesouraria Geral passam da permissão nas mesmas gravações (a rota não está fechada para todos);
//   5. a marca de leitura nunca vai para o token.
process.env.AUTH_SECRET = "segredo-do-roteiro-fin-so-ver-0912-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path, API, auth } = L;
const { chamarRota } = require("./lib-afm");
const fs = require("fs");
const sessaoLideranca = require(path.join(API, "shared/sessaoLideranca.js"));

const BASE_ID = 3031000;
const ID = { presidente: BASE_ID + 1, secGeral: BASE_ID + 2, tesoureiro: BASE_ID + 3, semFinanceiro: BASE_ID + 4 };
const PASTA_MIG = path.join(API, "..", "sql", "migrations");
const lotesDaMigracao = (n) => fs.readFileSync(path.join(PASTA_MIG, fs.readdirSync(PASTA_MIG).find((x) => x.startsWith(`${n}_`))), "utf8")
  .split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean);
const aplicar = async (n) => { for (const lote of lotesDaMigracao(n)) await q(lote); };
const lista = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);
const permissoesDe = async (nome) => lista(await escalar("SELECT Permissoes FROM Papeis WHERE Nome = @n", { n: nome }));
const papelId = (nome) => escalar("SELECT PapelId FROM Papeis WHERE Nome = @n", { n: nome });
const curto = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 160)}`;
// a resposta sem o relógio do servidor ("agora", com os milissegundos de cada chamada): o resto tem de ser igual
const semHora = (corpo) => JSON.stringify(corpo, (k, v) => (k === "agora" ? undefined : v));

// a sessão sai do login de verdade (os termos de compromisso, que o login cobra antes de qualquer rota, já assinados: não são assunto deste roteiro)
async function entrar(membroId) {
  const pool = await obterPool();
  const linhas = await sessaoLideranca.buscarLiderancas(pool, membroId);
  if (linhas.length !== 1) throw new Error(`esperava 1 cargo para ${membroId}, achei ${linhas.length}`);
  const r = await sessaoLideranca.concluirLogin(pool, { headers: { "user-agent": "roteiro-e2e-303b" } }, linhas[0], { fator: { via: "CHAVE", em: Date.now() } });
  return auth.reassinarSessao({ ...auth.getSessao(r.token), termosPendentes: [] });
}

// o que o Financeiro grava: a contagem das tabelas Fin* (nada pode mudar depois das recusas)
async function retratoFin() {
  const tabelas = (await q("SELECT name FROM sys.tables WHERE name LIKE N'Fin%' ORDER BY name")).map((x) => x.name);
  const r = {};
  for (const t of tabelas) r[t] = await escalar(`SELECT COUNT(*) FROM [${t}]`);
  return r;
}

async function principal() {
  await obterPool();
  // o I3 do portão da #159: o código de hoje lê as tabelas da 207 à 218 (o saldo das congregações lê a FinMesesAcertos); o deploy roda todas as
  // migrações antes do código, então o roteiro também
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236, 237, 239]) await aplicar(n);   // a 219: o caixa (único e das congregações) lê as despesas pagas (#137); a 235: a fixa sai antes de dividir (#217)

  console.log("== 1. a 303 duas vezes e o cenário ==");
  for (let vez = 0; vez < 2; vez++) await aplicar(303);
  const [pres, sec, tes] = [await permissoesDe("Presidente"), await permissoesDe("Secretário Geral"), await permissoesDe("Tesoureiro")];
  ok(sec.includes("financeiro_ver") && !sec.includes("financeiro") && pres.includes("financeiro") && tes.includes("financeiro"),
    "a 303: o Secretário Geral só com financeiro_ver; o Presidente e o Tesoureiro com financeiro", { pres, sec, tes });
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Só Ver E2E303b'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (N'Congregação Só Ver E2E303b', @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area }))[0].id;
  for (const [chave, id] of Object.entries(ID)) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
      VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1981-03-14', '2009-05-03', 'M')`, { id, n: `Pessoa ${chave} E2E303b`, c: cong });
  }
  // um papel de área sem o Financeiro (quem não tem permissão): a régua do 403
  await q("INSERT INTO Papeis (Nome, Nivel, Permissoes) VALUES (N'Sem Financeiro E2E303b', 'AREA', N'reunioes')");
  const cargo = async (membroId, nomePapel, escopoTipo, escopoId) => q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, SenhaHash) VALUES (@m, @p, @t, @e, @h)",
    { m: membroId, p: await papelId(nomePapel), t: escopoTipo, e: escopoId, h: auth.hashSenha("Senha-Do-Roteiro-303b#2026") });
  await cargo(ID.presidente, "Presidente", "GLOBAL", null);
  await cargo(ID.secGeral, "Secretário Geral", "GLOBAL", null);
  await cargo(ID.tesoureiro, "Tesoureiro", "GLOBAL", null);
  await cargo(ID.semFinanceiro, "Sem Financeiro E2E303b", "AREA", area);
  const [tPres, tSec, tTes, tSem] = [await entrar(ID.presidente), await entrar(ID.secGeral), await entrar(ID.tesoureiro), await entrar(ID.semFinanceiro)];
  const permissoesDaSessao = (t) => auth.getSessao(t).permissoes || [];
  ok(permissoesDaSessao(tSec).includes("financeiro_ver") && !permissoesDaSessao(tSec).includes("financeiro"), "o login do Secretário Geral traz financeiro_ver, sem financeiro",
    permissoesDaSessao(tSec));

  console.log("== 2. o Secretário Geral vê cada tela do Financeiro novo, como a Tesouraria Geral ==");
  const leituras = [
    ["os lançamentos de uma congregação", "FinLancamentos/index.js", {}, { congregacaoId: cong }],
    ["as congregações do seletor", "FinLancamentos/index.js", { acao: "congregacoes" }, {}],
    ["os blocos de recibo", "FinBlocos/index.js", {}, {}],
    ["o livro de entrada e saída dos blocos", "FinBlocos/index.js", { acao: "livro" }, {}],
    ["o caixa único", "FinCaixa/index.js", {}, {}],
    ["os saldos de abertura", "FinCentrosCusto/index.js", {}, {}],
    ["os departamentos e as secretarias", "FinCentrosCusto/index.js", { acao: "departamentos" }, {}],
    ["os dízimos por Pix", "FinDizimoDigital/index.js", {}, { congregacaoId: cong }],
    ["os repasses de uma congregação", "FinRepasses/index.js", {}, { congregacaoId: cong }],
    ["o saldo de cada congregação", "FinSaldoCongregacoes/index.js", {}, {}]
  ];
  for (const [rotulo, rota, binding, query] of leituras) {
    const r = await chamarRota(rota, { metodo: "GET", token: tSec, binding, query });
    const daGeral = await chamarRota(rota, { metodo: "GET", token: tTes, binding, query });
    ok(r.status === 200 && r.body && r.body.sucesso !== false, `o Secretário Geral vê ${rotulo} (GET 200)`, curto(r));
    ok(daGeral.status === 200 && semHora(r.body) === semHora(daGeral.body), `${rotulo}: o mesmo que a Tesouraria Geral recebe`,
      `${curto(r)} × ${curto(daGeral)}`);
    const sem = await chamarRota(rota, { metodo: "GET", token: tSem, binding, query });
    ok(sem.status === 403, `${rotulo}: quem não tem o Financeiro continua sem ver (403)`, curto(sem));
  }

  console.log("== 3. o Secretário Geral não grava: o mesmo 403 de quem não tem permissão, e nada muda ==");
  const gravacoes = [
    ["lançar (salvar as linhas)", "FinLancamentos/index.js", "salvar", { congregacaoId: cong, mes: "2026-11", linhas: [] }],
    ["corrigir uma linha", "FinLancamentos/index.js", "corrigir", { id: 1 }],
    ["cadastrar o lote da gráfica", "FinBlocos/index.js", "lote", { primeira: 1, quantidade: 10 }],
    ["registrar uma folha", "FinBlocos/index.js", "folha", { folha: 1 }],
    ["desfazer uma folha", "FinBlocos/index.js", "desfazer-folha", { folha: 1 }],
    ["registrar a saída de blocos", "FinBlocos/index.js", "para-saida", {}],
    ["registrar a chegada de blocos", "FinBlocos/index.js", "chegada", {}],
    ["registrar a devolução de blocos", "FinBlocos/index.js", "devolver", {}],
    ["anotar que o caixa virou Pix", "FinCaixa/index.js", "virar", { data: "2026-11-30" }],
    ["lançar um saldo de abertura", "FinCentrosCusto/index.js", "lancar", { centro: 1, valor: 10 }],
    ["lançar uma entrada num departamento", "FinCentrosCusto/index.js", "entrada", { centro: 1, valor: 10 }],
    ["lançar uma saída num departamento", "FinCentrosCusto/index.js", "saida", { centro: 1, valor: 10 }],
    ["estornar no departamento", "FinCentrosCusto/index.js", "estornar", { id: 1 }],
    ["lançar o saldo anterior num centro do tesouro", "FinTesouro/index.js", "entrada", { centro: 1, valor: 10 }],
    ["lançar o saldo anterior no caixa da congregação", "FinSaldoCongregacoes/index.js", "entrada", { centro: 1, valor: 10 }],
    ["estornar no caixa da congregação", "FinSaldoCongregacoes/index.js", "estornar", { movimento: 1, motivo: "x" }],
    ["estornar um saldo de abertura", "FinCentrosCusto/index.js", "estornar-abertura", { id: 1, motivo: "x" }],
    ["ligar o Pix de uma folha", "FinDizimoDigital/index.js", "ligar", { folha: 1 }],
    ["desligar o Pix de uma folha", "FinDizimoDigital/index.js", "desligar", { folha: 1 }],
    ["excluir o Pix de uma folha", "FinDizimoDigital/index.js", "excluir", { folha: 1 }],
    ["mandar o repasse", "FinRepasses/index.js", "mandar", { congregacaoId: cong }],
    ["aceitar o repasse", "FinRepasses/index.js", "aceitar", { id: 1 }]
  ];
  const antes = await retratoFin();
  for (const [rotulo, rota, acao, corpo] of gravacoes) {
    const r = await chamarRota(rota, { metodo: "POST", token: tSec, binding: { acao }, corpo });
    const sem = await chamarRota(rota, { metodo: "POST", token: tSem, binding: { acao }, corpo });
    ok(r.status === 403 && JSON.stringify(r.body) === JSON.stringify(sem.body), `o Secretário Geral: ${rotulo} dá 403, o mesmo de quem não tem permissão`,
      `${curto(r)} × ${curto(sem)}`);
  }
  // a ação que não existe também: a porta vem antes (a rota não serve de sonda)
  const sonda = await chamarRota("FinLancamentos/index.js", { metodo: "POST", token: tSec, binding: { acao: "nao-existe" }, corpo: {} });
  const sondaSem = await chamarRota("FinLancamentos/index.js", { metodo: "POST", token: tSem, binding: { acao: "nao-existe" }, corpo: {} });
  ok(sonda.status === 403 && JSON.stringify(sonda.body) === JSON.stringify(sondaSem.body), "a ação que não existe: o mesmo 403", `${curto(sonda)} × ${curto(sondaSem)}`);
  const depois = await retratoFin();
  ok(JSON.stringify(depois) === JSON.stringify(antes), "nada gravado nas tabelas do Financeiro depois das recusas", { antes, depois });

  console.log("== 4. o Presidente e a Tesouraria Geral passam da permissão nas mesmas gravações ==");
  for (const [quem, token] of [["o Presidente", tPres], ["a Tesouraria Geral", tTes]]) {
    for (const [rotulo, rota, acao] of gravacoes) {
      const r = await chamarRota(rota, { metodo: "POST", token, binding: { acao }, corpo: {} });
      ok(r.status !== 403 && r.status !== 401, `${quem} passa da permissão ao ${rotulo}`, curto(r));
    }
  }

  console.log("== 5. a marca de leitura nunca vai para o token ==");
  ok(!JSON.stringify(auth.getSessao(tSec)).includes("_leitura"), "a sessão do Secretário Geral sem a marca de leitura");
}

principal().then(() => fim("e2e-303b (quem só vê o Financeiro novo, #142)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
