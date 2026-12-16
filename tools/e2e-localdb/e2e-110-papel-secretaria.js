// e2e-110-papel-secretaria.js — a secretária da congregação até a Estrutura entrar (decisão do responsável de 09/12/2026: "a Geral dá um papel à secretária",
// pela tela Catálogos › Papéis). Só CONFERE o que já existe, contra o SQL Server de verdade; nada novo construído. Base: cenario-500-190
// (`BASE=cenario-500-190 bash rodar.sh roteiro e2e-110-papel-secretaria.js`); monta o próprio cenário. Só dados de mentira. Para DOIS papéis com nomes
// quaisquer (o resultado não pode depender do nome), cada um criado pela rota da tela (GestaoCatalogos, "papeis") só com "pessoas", no nível da congregação,
// e dado à secretária pela rota da tela de Liderança (GestaoLideranca) preso a UMA congregação; a sessão sai do LOGIN de verdade (sessaoLideranca):
//   1. a sessão traz só "pessoas", no nível da congregação, com a congregação dela;
//   2. ela lista e edita os membros da congregação dela e cadastra gente nova nela;
//   3. não vê, não edita e não cadastra na outra congregação (403, nada muda);
//   4. não abre o Financeiro (a tesouraria antiga: saídas e fechamentos, 403);
//   5. os dois papéis dão exatamente o mesmo resultado (o nome do papel não decide nada disso).
process.env.AUTH_SECRET = "segredo-do-roteiro-papel-secretaria-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path, API, auth } = L;
const { chamarRota } = require("./lib-afm");
const sessaoLideranca = require(path.join(API, "shared/sessaoLideranca.js"));

const BASE_ID = 3110000;
const ID = { geral: BASE_ID + 1, sec1: BASE_ID + 2, sec2: BASE_ID + 3, membroA: BASE_ID + 4, membroB: BASE_ID + 5 };
const resumo = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 180)}`;

async function entrar(membroId) {
  const pool = await obterPool();
  const linhas = await sessaoLideranca.buscarLiderancas(pool, membroId);
  if (linhas.length !== 1) throw new Error(`esperava 1 cargo para ${membroId}, achei ${linhas.length}`);
  const r = await sessaoLideranca.concluirLogin(pool, { headers: { "user-agent": "roteiro-e2e-110" } }, linhas[0], { fator: { via: "SENHA", em: Date.now() } });
  return auth.reassinarSessao({ ...auth.getSessao(r.token), termosPendentes: [] });
}

async function principal() {
  await obterPool();
  await L.importacaoConcluida();   // a trava das matrículas: a secretária cadastra gente nova
  console.log("== o cenário: duas congregações, um membro em cada e duas secretárias ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Papel Secretária E2E110'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const NOME_A = "Congregação Papel Secretária E2E110", NOME_B = "Outra Congregação Papel Secretária E2E110";
  const congA = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: NOME_A, a: area }))[0].id;
  const congB = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: NOME_B, a: area }))[0].id;
  const pessoa = (id, nome, cong) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
    VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1979-11-02', '2005-04-17', 'F')`, { id, n: nome, c: cong });
  await pessoa(ID.geral, "Geral Que Concede E2E110", congA);
  await pessoa(ID.sec1, "Marta Secretária E2E110", congA);
  await pessoa(ID.sec2, "Priscila Secretária E2E110", congA);
  await pessoa(ID.membroA, "Ester Membro Daqui E2E110", congA);
  await pessoa(ID.membroB, "Rute Membro De Fora E2E110", congB);
  const geral = L.GERAL(ID.geral, ["permissoes", "pessoas"]);

  const resultados = [];
  for (const [n, nomePapel, secId] of [[1, "Auxiliar de Secretaria E2E110", ID.sec1], [2, "Equipe do Cadastro do Bairro E2E110", ID.sec2]]) {
    console.log(`== papel ${n}: "${nomePapel}" ==`);
    const criou = await chamarRota("GestaoCatalogos/index.js", { metodo: "POST", token: geral, binding: { catalogo: "papeis" }, corpo: { nome: nomePapel, nivel: "CONGREGACAO", permissoes: ["pessoas"] } });
    const papelId = await escalar("SELECT PapelId FROM Papeis WHERE Nome = @n", { n: nomePapel });
    ok([200, 201].includes(criou.status) && criou.body && criou.body.sucesso !== false && !!papelId
      && (await escalar("SELECT Permissoes FROM Papeis WHERE PapelId = @p", { p: papelId })) === "pessoas", `a Geral cria o papel na tela Catálogos › Papéis, só com "pessoas"`, resumo(criou));
    const deu = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: geral, corpo: { membroId: secId, papelId, escopoTipo: "CONGREGACAO", escopoId: congA } });
    ok(deu.status === 200 && deu.body && deu.body.sucesso !== false, "a Geral dá o papel à secretária, preso à congregação dela", resumo(deu));
    const tk = await entrar(secId);
    const s = auth.getSessao(tk);
    const r = {};
    r.sessao = JSON.stringify(s.permissoes) === JSON.stringify(["pessoas"]) && s.nivel === "CONGREGACAO"
      && JSON.stringify(s.escopoCongregacoes) === JSON.stringify([NOME_A]);
    ok(r.sessao, "o login traz só \"pessoas\", no nível da congregação, com a congregação dela", { permissoes: s.permissoes, nivel: s.nivel, escopo: s.escopoCongregacoes });

    const lista = await chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: tk });
    const ids = (Array.isArray(lista.body) ? lista.body : (lista.body && lista.body.itens) || []).map((m) => Number(m.membroId));
    r.lista = lista.status === 200 && ids.includes(ID.membroA) && !ids.includes(ID.membroB);
    ok(r.lista, "a lista traz o membro da congregação dela e não o da outra", `${lista.status} ${ids.length} fichas`);

    const ficha = (id, cong, extra = {}) => ({ membroId: id, nome: id === ID.membroA ? "Ester Membro Daqui E2E110" : "Rute Membro De Fora E2E110", congregacaoId: cong,
      status: "ATIVO", dataNascimento: "1979-11-02", dataAdmissao: "2005-04-17", sexo: "F", ...extra });
    const editaA = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tk, corpo: ficha(ID.membroA, congA, { endereco: `Rua das Acácias, ${100 + n}` }) });
    r.editaA = editaA.status === 200 && editaA.body && editaA.body.sucesso === true
      && (await escalar("SELECT Endereco FROM MembroReferencia WHERE MembroId = @id", { id: ID.membroA })) === `Rua das Acácias, ${100 + n}`;
    ok(r.editaA, "edita o membro da congregação dela", resumo(editaA));

    const nomeNovo = `Tabita Cadastro Novo ${n} E2E110`;
    const novo = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tk, corpo: { gerarMatricula: true, nome: nomeNovo, congregacaoId: congA, status: "ATIVO",
      dataNascimento: "2001-01-15", dataAdmissao: "2020-02-20", sexo: "F" } });
    r.cadastra = novo.status === 200 && novo.body && novo.body.sucesso === true
      && (await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Nome = @n AND CongregacaoId = @c", { n: nomeNovo, c: congA })) === 1;
    ok(r.cadastra, "cadastra gente nova na congregação dela", resumo(novo));

    const antesB = await escalar("SELECT ISNULL(Endereco, '-') FROM MembroReferencia WHERE MembroId = @id", { id: ID.membroB });
    const editaB = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tk, corpo: ficha(ID.membroB, congB, { endereco: "Rua Trocada, 1" }) });
    const puxaB = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tk, corpo: ficha(ID.membroB, congA, { endereco: "Rua Trocada, 2" }) });
    r.naoEditaB = editaB.status === 403 && puxaB.status === 403 && (await escalar("SELECT ISNULL(Endereco, '-') FROM MembroReferencia WHERE MembroId = @id", { id: ID.membroB })) === antesB
      && (await escalar("SELECT CongregacaoId FROM MembroReferencia WHERE MembroId = @id", { id: ID.membroB })) === congB;
    ok(r.naoEditaB, "não edita o membro da outra congregação, nem o puxa para a dela (403, nada muda)", `${resumo(editaB)} | ${resumo(puxaB)}`);
    const nomeFora = `Ana Fora ${n} E2E110`;
    const novoB = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tk, corpo: { gerarMatricula: true, nome: nomeFora, congregacaoId: congB, status: "ATIVO",
      dataNascimento: "2002-03-10", dataAdmissao: "2021-05-05", sexo: "F" } });
    r.naoCadastraB = novoB.status === 403 && (await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Nome = @n", { n: nomeFora })) === 0;
    ok(r.naoCadastraB, "não cadastra na outra congregação (403, nada gravado)", resumo(novoB));
    const cpfB = await chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: tk, query: { ver: "cpf", membroId: String(ID.membroB) } });
    r.naoVeB = cpfB.status === 403 || cpfB.status === 404 || (cpfB.body && cpfB.body.sucesso === false);
    ok(r.naoVeB, "não abre o dado da ficha da outra congregação", resumo(cpfB));

    const saidas = await chamarRota("GestaoSaidas/index.js", { metodo: "GET", token: tk });
    const fech = await chamarRota("ListarFechamentosTesouraria/index.js", { metodo: "GET", token: tk });
    r.semFinanceiro = saidas.status === 403 && fech.status === 403 && !s.permissoes.some((p) => /^financeiro|tesouraria|conselho_fiscal/.test(p));
    ok(r.semFinanceiro, "não abre o Financeiro (saídas e fechamentos da tesouraria: 403)", `${resumo(saidas)} | ${resumo(fech)}`);
    resultados.push(r);
  }

  console.log("== os dois papéis, nomes diferentes, o mesmo resultado ==");
  ok(JSON.stringify(resultados[0]) === JSON.stringify(resultados[1]), "o nome do papel não decide nada: os dois dão o mesmo resultado em cada conferência", resultados);
}

principal().then(() => fim("e2e-110 (a secretária da congregação por um papel dado pela Geral)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
