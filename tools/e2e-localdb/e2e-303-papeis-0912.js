// e2e-303-papeis-0912.js — os papéis de acesso às decisões do Presidente de 09/12/2026 (issue #142, ramo acesso-papeis-0912) contra o SQL Server de verdade.
// Base: cenario-189 (`BASE=cenario-189 bash rodar.sh roteiro e2e-303-papeis-0912.js`); o roteiro aplica as migrações 300 a 302 (as da main que a base não
// tem, duas vezes cada, como dois deploys) e depois a 303. As sessões saem do LOGIN de verdade (shared/sessaoLideranca.js: buscarLiderancas e concluirLogin),
// com o cargo gravado em Lideranca: a permissão vem do papel no banco, não do roteiro. Cobre:
//   1. a migração 303 duas vezes sem erro: nenhum papel abaixo da Geral com "disciplina" (os da 041 e os criados à mão, com espaço e repetida); a Geral
//      mantém; "disciplina_extra" não é "disciplina"; cada permissão tirada guardada com as permissões de antes; nada apagado;
//   2. o Secretário Geral: "financeiro" e "tesouraria_departamental" trocados por "financeiro_ver"; a 096 (que dava a segunda a cada deploy) não a
//      devolve depois da 303; o Presidente e a Tesouraria Geral continuam com "financeiro" (a decisão refeita em 09/12/2026); nenhum papel novo;
//   3. a Geral devolve a disciplina a um órgão na tela e a 303 aplicada de novo (o deploy seguinte) não a tira outra vez;
//   4. o Secretário Geral VÊ o Financeiro (GET 200) e recebe 403 ao lançar, fechar e pagar, o mesmo 403 de quem não tem permissão; o Presidente e a
//      Tesouraria Geral passam da permissão (não é a rota fechada para todos);
//   5. o membro da JAI perde a lista dos processos disciplinares; a Geral continua vendo;
//   6. o dirigente da congregação cadastra pessoa na congregação dele; fora dela, não; o membro da JAI não cadastra (a secretária tem o acesso pelo
//      cargo, na Estrutura: nenhum papel novo).
process.env.AUTH_SECRET = "segredo-do-roteiro-dos-papeis-0912-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path, API, auth } = L;
const { chamarRota } = require("./lib-afm");
const fs = require("fs");
const sessaoLideranca = require(path.join(API, "shared/sessaoLideranca.js"));

const BASE_ID = 3030000;
const ID = { presidente: BASE_ID + 1, secGeral: BASE_ID + 2, tesoureiro: BASE_ID + 3, dirigente: BASE_ID + 4, jai: BASE_ID + 6, comum: BASE_ID + 7 };
const PASTA_MIG = path.join(API, "..", "sql", "migrations");
const lotesDaMigracao = (n) => fs.readFileSync(path.join(PASTA_MIG, fs.readdirSync(PASTA_MIG).find((x) => x.startsWith(`${n}_`))), "utf8")
  .split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean);
const aplicar = async (n) => { for (const lote of lotesDaMigracao(n)) await q(lote); };
const lista = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);
const permissoesDe = async (nome) => lista(await escalar("SELECT Permissoes FROM Papeis WHERE Nome = @n", { n: nome }));
const papelId = (nome) => escalar("SELECT PapelId FROM Papeis WHERE Nome = @n", { n: nome });

// a sessão sai do login de verdade: a linha de Lideranca relida do banco e a sessão montada pelo concluirLogin (os termos de compromisso, que o login cobra
// antes de qualquer rota, já assinados: não são assunto deste roteiro)
async function entrar(membroId) {
  const pool = await obterPool();
  const linhas = await sessaoLideranca.buscarLiderancas(pool, membroId);
  if (linhas.length !== 1) throw new Error(`esperava 1 cargo para ${membroId}, achei ${linhas.length}`);
  const r = await sessaoLideranca.concluirLogin(pool, { headers: { "user-agent": "roteiro-e2e-303" } }, linhas[0], { fator: { via: "CHAVE", em: Date.now() } });
  return auth.reassinarSessao({ ...auth.getSessao(r.token), termosPendentes: [] });
}

async function principal() {
  await obterPool();
  await L.importacaoConcluida();   // a trava das matrículas: o roteiro cadastra gente (item 6)

  console.log("== as migrações da main que a base não tem (300 a 302), duas vezes cada ==");
  for (const n of [300, 301, 302]) for (let vez = 0; vez < 2; vez++) await aplicar(n);
  ok((await escalar("SELECT COUNT(*) FROM NotificacaoRegras WHERE Chave = N'ACESSO_ULTIMO_ADMIN_SAINDO'")) === 1, "a base fica igual à da main (a 302 aplicada)");

  // A #205 (18/12/2026): as bases de hoje já nascem com a 303 (o "preparar" roda o executor do deploy com todas as migrações), e ela só age uma vez (quando a
  // funcionalidade "financeiro_ver" não existe). Para o roteiro provar a mudança, a base volta a antes dela pelo plano de volta que a própria 303 escreve: cada
  // papel volta às permissões de antes (dbo.PapeisPermissoesRetiradas; a 1ª linha guardada de cada papel), as guardadas e a "financeiro_ver" saem. Nenhuma
  // migração depois da 303 mexe nas permissões dos papéis. Numa base de antes da 303 (sem a tabela), não há o que desfazer.
  console.log("== a base volta a antes da 303 (o plano de volta dela) ==");
  await q(`IF OBJECT_ID(N'dbo.PapeisPermissoesRetiradas', N'U') IS NOT NULL
    BEGIN
      SET XACT_ABORT ON;
      BEGIN TRAN;
      UPDATE p SET Permissoes = r.PermissoesAntes
      FROM dbo.Papeis p
      JOIN (SELECT PapelId, MIN(RetiradaId) AS Primeira FROM dbo.PapeisPermissoesRetiradas GROUP BY PapelId) x ON x.PapelId = p.PapelId
      JOIN dbo.PapeisPermissoesRetiradas r ON r.RetiradaId = x.Primeira;
      DELETE FROM dbo.PapeisPermissoesRetiradas;
      DELETE FROM dbo.Funcionalidades WHERE Chave = N'financeiro_ver';
      COMMIT;
    END`);
  ok((await escalar("SELECT COUNT(*) FROM Funcionalidades WHERE Chave = N'financeiro_ver'")) === 0
    && (await escalar("SELECT COUNT(*) FROM Papeis WHERE (',' + REPLACE(ISNULL(Permissoes, ''), ' ', '') + ',') LIKE '%,financeiro[_]ver,%'")) === 0,
  "a base sem a 303: nenhuma \"financeiro_ver\", nem na funcionalidade nem num papel");

  console.log("== o cenário: uma congregação, outra ao lado e os papéis criados à mão ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Papéis E2E303'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (N'Congregação Papéis E2E303', @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area }))[0].id;
  const outra = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (N'Outra Congregação E2E303', @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area }))[0].id;
  for (const [chave, id] of Object.entries(ID)) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
      VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1979-08-21', '2008-02-10', 'F')`, { id, n: `Pessoa ${chave} E2E303`, c: cong });
  }
  // os papéis criados à mão abaixo da Geral (a tela Catálogos › Papéis deixa): com espaço, só a disciplina, repetida e um nome parecido
  await q(`INSERT INTO Papeis (Nome, Nivel, Permissoes) VALUES
    (N'Comissão Espaços E2E303', 'AREA', N'reunioes, disciplina , pessoas'),
    (N'Só Disciplina E2E303', 'REGIAO', N'disciplina'),
    (N'Repetida E2E303', 'DISTRITO', N'disciplina,disciplina,reunioes'),
    (N'Parecida E2E303', 'AREA', N'disciplina_extra,reunioes'),
    (N'Geral Com Disciplina E2E303', 'GLOBAL', N'reunioes,disciplina')`);
  const antes = {
    papeis: await escalar("SELECT COUNT(*) FROM Papeis"),
    funcDisciplina: await escalar("SELECT COUNT(*) FROM Funcionalidades WHERE Chave = N'disciplina'"),
    presidente: await permissoesDe("Presidente"), secGeral: await permissoesDe("Secretário Geral"), tesoureiro: await permissoesDe("Tesoureiro"),
    jai: await permissoesDe("Membro da JAI"), jea: await permissoesDe("Membro da JEA")
  };
  ok(antes.presidente.includes("financeiro") && antes.secGeral.includes("financeiro") && antes.presidente.includes("tesouraria_departamental")
    && antes.secGeral.includes("tesouraria_departamental") && antes.jai.includes("disciplina") && antes.jea.includes("disciplina"),
  "antes da 303: o Presidente e o Secretário Geral com \"financeiro\" e \"tesouraria_departamental\", a JAI e a JEA com \"disciplina\" (o roteiro prova a mudança)", antes);
  // os cargos (EscopoTipo do papel): a Geral para os três do nível geral, a congregação para os outros
  const cargo = async (membroId, nomePapel, escopoTipo, escopoId) => q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, SenhaHash) VALUES (@m, @p, @t, @e, @h)",
    { m: membroId, p: await papelId(nomePapel), t: escopoTipo, e: escopoId, h: auth.hashSenha("Senha-Do-Roteiro-303#2026") });
  await cargo(ID.presidente, "Presidente", "GLOBAL", null);
  await cargo(ID.secGeral, "Secretário Geral", "GLOBAL", null);
  await cargo(ID.tesoureiro, "Tesoureiro", "GLOBAL", null);
  await cargo(ID.dirigente, "Dirigente de Congregação", "CONGREGACAO", cong);
  await cargo(ID.jai, "Membro da JAI", "CONGREGACAO", cong);
  const jaiAntes = await entrar(ID.jai);
  const listaJaiAntes = await chamarRota("ListarProcessosDisciplinares/index.js", { metodo: "GET", token: jaiAntes });
  console.log(`  (antes da 303, o membro da JAI na lista dos processos disciplinares: ${listaJaiAntes.status})`);

  const liderancaAntes303 = await escalar("SELECT COUNT(*) FROM Lideranca");

  console.log("== 1 e 2. a migração 303, duas vezes (dois deploys) ==");
  let erro = null;
  try { await aplicar(303); await aplicar(303); } catch (e) { erro = e.message; }
  ok(erro === null, "a 303 roda duas vezes sem erro", erro);
  const abaixoComDisciplina = await q(`SELECT Nome, Permissoes FROM Papeis WHERE ISNULL(Nivel, '') <> 'GLOBAL'
    AND (',' + REPLACE(ISNULL(Permissoes, ''), ' ', '') + ',') LIKE '%,disciplina,%'`);
  ok(abaixoComDisciplina.length === 0, "nenhum papel abaixo da Geral tem \"disciplina\"", abaixoComDisciplina);
  ok(JSON.stringify(await permissoesDe("Membro da JAI")) === JSON.stringify(antes.jai.filter((p) => p !== "disciplina")), "a JAI fica só sem a disciplina", await permissoesDe("Membro da JAI"));
  for (const orgao of ["Membro da JEA", "Membro do TER", "Membro do CDE"]) {
    const existe = await escalar("SELECT COUNT(*) FROM Papeis WHERE Nome = @n", { n: orgao });
    if (existe) ok(!(await permissoesDe(orgao)).includes("disciplina"), `${orgao}: sem a disciplina`);
  }
  ok(await escalar("SELECT Permissoes FROM Papeis WHERE Nome = N'Comissão Espaços E2E303'") === "reunioes,pessoas", "com espaço na lista: sai só a disciplina");
  ok(await escalar("SELECT Permissoes FROM Papeis WHERE Nome = N'Só Disciplina E2E303'") === "", "só com a disciplina: a lista fica vazia (o papel fica)");
  ok(await escalar("SELECT Permissoes FROM Papeis WHERE Nome = N'Repetida E2E303'") === "reunioes", "a disciplina repetida sai toda");
  ok(await escalar("SELECT Permissoes FROM Papeis WHERE Nome = N'Parecida E2E303'") === "disciplina_extra,reunioes", "\"disciplina_extra\" não é \"disciplina\": fica como estava");
  ok(await escalar("SELECT Permissoes FROM Papeis WHERE Nome = N'Geral Com Disciplina E2E303'") === "reunioes,disciplina", "o papel da Geral mantém a disciplina");
  const presidente = await permissoesDe("Presidente"), secGeral = await permissoesDe("Secretário Geral");
  const DO_DINHEIRO = ["financeiro", "tesouraria_departamental"];
  ok(JSON.stringify(presidente) === JSON.stringify(antes.presidente) && !presidente.includes("financeiro_ver"),
    "o Presidente fica como estava (continua agindo no Financeiro)", presidente);
  ok(!secGeral.some((p) => DO_DINHEIRO.includes(p)) && secGeral.filter((p) => p === "financeiro_ver").length === 1 && secGeral.includes("disciplina")
    && JSON.stringify(secGeral.filter((p) => p !== "financeiro_ver")) === JSON.stringify(antes.secGeral.filter((p) => !DO_DINHEIRO.includes(p))),
  "o Secretário Geral: \"financeiro_ver\" no lugar das duas, uma vez só, e o resto igual (a disciplina continua: é da Geral)", secGeral);
  // a 096 roda a cada deploy ANTES da 303 (a ordem dos arquivos): depois da 303 ela não devolve a tesouraria dos departamentos aos dois
  for (let vez = 0; vez < 2; vez++) await aplicar("096");
  ok(!(await permissoesDe("Secretário Geral")).includes("tesouraria_departamental") && JSON.stringify(await permissoesDe("Presidente")) === JSON.stringify(antes.presidente),
    "a 096 de novo (dois deploys depois da 303) não devolve a \"tesouraria_departamental\" ao Secretário Geral (o Presidente segue igual)");
  ok(JSON.stringify(await permissoesDe("Tesoureiro")) === JSON.stringify(antes.tesoureiro) && antes.tesoureiro.includes("financeiro"), "a Tesouraria Geral continua com \"financeiro\"");
  ok((await escalar("SELECT COUNT(*) FROM Funcionalidades WHERE Chave = N'financeiro_ver'")) === 1, "a funcionalidade \"financeiro_ver\" uma vez só (a tela de Permissões a mostra)");
  ok((await escalar("SELECT COUNT(*) FROM Papeis WHERE Nome = N'Secretaria da Congregação'")) === 0, "nenhum papel novo (o acesso de quem cadastra vem do cargo)");
  const guardadas = await q("SELECT PapelId, PapelNome, Permissao, PermissoesAntes, Motivo FROM PapeisPermissoesRetiradas");
  const guardouDisciplina = guardadas.filter((g) => g.Permissao === "disciplina");
  ok(guardouDisciplina.some((g) => g.PapelNome === "Membro da JAI" && lista(g.PermissoesAntes).join(",") === antes.jai.join(","))
    && guardouDisciplina.some((g) => g.PapelNome === "Comissão Espaços E2E303" && g.PermissoesAntes === "reunioes, disciplina , pessoas")
    && !guardouDisciplina.some((g) => g.PapelNome === "Parecida E2E303" || g.PapelNome === "Geral Com Disciplina E2E303"),
  "cada disciplina tirada fica guardada com o nome do papel e as permissões de antes (para devolver pelo Regimento)", guardouDisciplina);
  ok(guardadas.filter((g) => g.Permissao === "financeiro").map((g) => g.PapelNome).sort().join("|") === "Secretário Geral"
    && guardadas.filter((g) => g.Permissao === "financeiro").every((g) => lista(g.PermissoesAntes).includes("financeiro") && /Tesouraria Geral/.test(g.Motivo)),
  "o \"financeiro\" tirado do Secretário Geral também fica guardado (só o dele)");
  ok(guardadas.filter((g) => g.Permissao === "tesouraria_departamental").map((g) => g.PapelNome).sort().join("|") === "Secretário Geral",
    "e a \"tesouraria_departamental\" também", guardadas.filter((g) => g.Permissao === "tesouraria_departamental"));
  ok(new Set(guardadas.map((g) => `${g.PapelId}|${g.Permissao}`)).size === guardadas.length, "a segunda aplicação não guardou nada de novo (nenhuma linha repetida)");
  ok((await escalar("SELECT COUNT(*) FROM Papeis")) === antes.papeis && (await escalar("SELECT COUNT(*) FROM Lideranca")) === liderancaAntes303
    && (await escalar("SELECT COUNT(*) FROM Funcionalidades WHERE Chave = N'disciplina'")) === antes.funcDisciplina,
  "nada apagado nem criado: os papéis, os cargos e a funcionalidade \"disciplina\"");

  console.log("== 3. a Geral devolve a disciplina na tela; o deploy seguinte não a tira de novo ==");
  await q("UPDATE Papeis SET Permissoes = N'reunioes,disciplina' WHERE Nome = N'Membro da JAI'");
  const secGeralDa303 = await escalar("SELECT Permissoes FROM Papeis WHERE Nome = N'Secretário Geral'");
  await q("UPDATE Papeis SET Permissoes = Permissoes + N',financeiro' WHERE Nome = N'Secretário Geral'");
  const linhasGuardadas = await escalar("SELECT COUNT(*) FROM PapeisPermissoesRetiradas");
  erro = null;
  try { await aplicar(303); } catch (e) { erro = e.message; }
  ok(erro === null && (await permissoesDe("Membro da JAI")).includes("disciplina") && (await permissoesDe("Secretário Geral")).includes("financeiro")
    && (await escalar("SELECT COUNT(*) FROM PapeisPermissoesRetiradas")) === linhasGuardadas,
  "a 303 de novo (3ª vez) não mexe no que a Geral mudou depois (README 2.4)", erro);
  await q("UPDATE Papeis SET Permissoes = N'reunioes' WHERE Nome = N'Membro da JAI'");
  await q("UPDATE Papeis SET Permissoes = @p WHERE Nome = N'Secretário Geral'", { p: secGeralDa303 });
  ok(!(await permissoesDe("Secretário Geral")).includes("financeiro") && (await permissoesDe("Secretário Geral")).includes("financeiro_ver"), "(o roteiro volta os dois papéis ao estado da 303)");

  console.log("== 4. o Secretário Geral vê o Financeiro, sem lançar, fechar nem pagar; o Presidente continua agindo ==");
  const [tPres, tSec, tTes] = [await entrar(ID.presidente), await entrar(ID.secGeral), await entrar(ID.tesoureiro)];
  await cargo(ID.comum, "Parecida E2E303", "AREA", area);
  const tSemFinanceiro = await entrar(ID.comum);
  for (const [quem, token] of [["o Secretário Geral", tSec]]) {
    const fech = await chamarRota("ListarFechamentosTesouraria/index.js", { metodo: "GET", token });
    ok(fech.status === 200 && fech.body && fech.body.sucesso !== false, `${quem}: vê os fechamentos da tesouraria (GET 200)`, `${fech.status} ${JSON.stringify(fech.body).slice(0, 160)}`);
    const saidas = await chamarRota("GestaoSaidas/index.js", { metodo: "GET", token });
    ok(saidas.status === 200 && saidas.body && saidas.body.sucesso !== false, `${quem}: vê as saídas (GET 200)`, `${saidas.status} ${JSON.stringify(saidas.body).slice(0, 160)}`);
    const gravar = [
      ["lançar uma saída", "GestaoSaidas/index.js", "POST", {}, { descricao: "Saída de teste E2E303", valor: 10 }],
      ["lançar na tesouraria", "GestaoLancamentosTesouraria/index.js", "POST", {}, { valor: 10 }],
      ["fechar o mês", "FecharMesTesouraria/index.js", "POST", {}, { mes: 11, ano: 2026 }],
      ["pagar o repasse", "RegistrarRepasseTesouraria/index.js", "POST", { fechamentoId: "1" }, {}],
      ["mudar uma saída", "GestaoSaidas/index.js", "PUT", { id: "1" }, { valor: 1 }]
    ];
    for (const [rotulo, rota, metodo, binding, corpo] of gravar) {
      const r = await chamarRota(rota, { metodo, token, binding, corpo });
      const semPermissao = await chamarRota(rota, { metodo, token: tSemFinanceiro, binding, corpo });
      ok(r.status === 403 && JSON.stringify(r.body) === JSON.stringify(semPermissao.body), `${quem}: ${rotulo} dá 403, o mesmo de quem não tem permissão`,
        `${r.status} ${JSON.stringify(r.body).slice(0, 160)} × ${semPermissao.status} ${JSON.stringify(semPermissao.body).slice(0, 120)}`);
    }
  }
  for (const [quem, token] of [["a Tesouraria Geral", tTes], ["o Presidente", tPres]]) {
    for (const [rotulo, rota, metodo, binding] of [["lançar uma saída", "GestaoSaidas/index.js", "POST", {}], ["fechar o mês", "FecharMesTesouraria/index.js", "POST", {}],
      ["pagar o repasse", "RegistrarRepasseTesouraria/index.js", "POST", { fechamentoId: "1" }]]) {
      const r = await chamarRota(rota, { metodo, token, binding, corpo: {} });
      ok(r.status !== 403 && r.status !== 401, `${quem} passa da permissão ao ${rotulo} (a rota não está fechada para todos)`, `${r.status} ${JSON.stringify(r.body).slice(0, 160)}`);
    }
  }
  const sessaoPres = auth.getSessao(tSec);
  ok(!JSON.stringify(sessaoPres).includes("_leitura"), "a marca de leitura nunca vai para o token");

  console.log("== 5. a disciplina só na Geral ==");
  const jai = await entrar(ID.jai);
  const listaJai = await chamarRota("ListarProcessosDisciplinares/index.js", { metodo: "GET", token: jai });
  ok(listaJai.status === 403, "o membro da JAI (novo login) não abre a lista dos processos disciplinares", `${listaJai.status} (antes da 303: ${listaJaiAntes.status})`);
  const listaGeral = await chamarRota("ListarProcessosDisciplinares/index.js", { metodo: "GET", token: tSec });
  ok(listaGeral.status === 200, "o Secretário Geral continua abrindo a lista", `${listaGeral.status} ${JSON.stringify(listaGeral.body).slice(0, 160)}`);

  console.log("== 6. o dirigente da congregação cadastra pessoas ==");
  const tDir = await entrar(ID.dirigente);
  let n = 0;
  const cadastrar = (token, congregacaoId) => chamarRota("GestaoPessoas/index.js", { metodo: "POST", token,
    corpo: { nome: `Pessoa Nova ${++n} E2E303`, congregacaoId, gerarMatricula: true, status: "ATIVO", dataAdmissao: "2020-01-01" } });
  for (const [quem, token] of [["o dirigente", tDir]]) {
    const r = await cadastrar(token, cong);
    ok((r.status === 200 || r.status === 201) && r.body && r.body.sucesso !== false, `${quem} da congregação cadastra uma pessoa nela`, `${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
    const fora = await cadastrar(token, outra);
    ok(fora.status === 403 || (fora.body && fora.body.sucesso === false), `${quem}: na outra congregação, não`, `${fora.status} ${JSON.stringify(fora.body).slice(0, 160)}`);
  }
  ok((await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Nome LIKE N'Pessoa Nova % E2E303' AND CongregacaoId = @c", { c: cong })) === 1
    && (await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Nome LIKE N'Pessoa Nova % E2E303' AND CongregacaoId = @c", { c: outra })) === 0,
  "no banco: a ficha nova na congregação dele, nenhuma na outra");
  const jaiCadastra = await cadastrar(jai, cong);
  ok(jaiCadastra.status === 403, "o membro da JAI não cadastra", `${jaiCadastra.status}`);
}

principal().then(() => fim("e2e-303 (os papéis de acesso de 09/12/2026, #142)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
