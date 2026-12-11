// e2e-506-pessoas-ver.js — o "só ver" do cadastro (#147) e o prazo com data exata (#148), decisões do responsável de 10/12/2026, contra o SQL Server de
// verdade. Base: cenario-prod-membros (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-506-pessoas-ver.js`); o roteiro aplica a migração 506 duas
// vezes (dois deploys) e monta o próprio cenário, só com dados de mentira. Os papéis são criados e dados pelas rotas da tela (Catálogos › Papéis e
// Permissões), e a sessão sai do LOGIN de verdade (shared/sessaoLideranca.js). Cobre:
//   1. a 506 duas vezes sem erro: a caixinha "pessoas_ver" uma vez só no catálogo que a tela lê; nenhum papel mudou;
//   2. o papel de nível Área só com "pessoas_ver", dado com o prazo até 31/12/2027 (a data gravada como veio);
//   3. o Pastor de Área de teste VÊ: a lista (as duas congregações da área, não a de fora), a ficha (CPF mascarado), o painel, as transferências;
//   4. não muda nada: editar, excluir e pedir transferência dão 403 e o banco fica igual; o CPF inteiro, 403; a ficha de fora e a que não existe, a
//      mesma resposta;
//   5. a Geral liga o editar na tela (marca "pessoas" no papel): depois do login de novo, ele edita, sem código novo;
//   6. a Geral que só vê: o CPF inteiro, o certificado de apresentação, a importação e o PDF e o QR da credencial de outra pessoa, 403; a Geral que
//      cuida vê o CPF (controle); as rotas só de POST respondem 405 ao HEAD e ao GET, sem senha nova nem registro (o B-1 e o I-1 do portão de 10/12);
//   7. o prazo: a data no passado e o lixo recusados sem gravar; o lote com a data grava a mesma data em todos; o lote com a data passada não grava
//      ninguém; a data de hoje ainda vale no login e a de ontem não.
process.env.AUTH_SECRET = "segredo-do-roteiro-pessoas-ver-506-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path, API, auth } = L;
const { chamarRota } = require("./lib-afm");
const fs = require("fs");
const sessaoLideranca = require(path.join(API, "shared/sessaoLideranca.js"));
const { hojeBrasilia } = require(path.join(API, "shared/dataBrasilia.js"));

const BASE_ID = 3506000;
const ID = { geral: BASE_ID + 1, pastor: BASE_ID + 2, membroA1: BASE_ID + 3, membroA2: BASE_ID + 4, membroB: BASE_ID + 5, geralSoVe: BASE_ID + 6,
  lote1: BASE_ID + 7, lote2: BASE_ID + 8, naoExiste: BASE_ID + 99 };
const PASTA_MIG = path.join(API, "..", "sql", "migrations");
const lotesDaMigracao = (n) => fs.readFileSync(path.join(PASTA_MIG, fs.readdirSync(PASTA_MIG).find((x) => x.startsWith(`${n}_`))), "utf8")
  .split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean);
const aplicar = async (n) => { for (const lote of lotesDaMigracao(n)) await q(lote); };
const resumo = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 180)}`;
const diaMais = (n) => { const d = new Date(`${hojeBrasilia()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// um CPF válido inventado (os dígitos de conferência calculados), para não colidir com o cenário da base
function cpfInventado(semente) {
  const base = String(100000000 + (semente % 800000000)).slice(0, 9).split("").map(Number);
  const dv = (nums) => { const s = nums.reduce((t, n, i) => t + n * (nums.length + 1 - i), 0); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(base), d2 = dv([...base, d1]);
  return [...base, d1, d2].join("");
}

async function entrar(membroId) {
  const pool = await obterPool();
  const linhas = await sessaoLideranca.buscarLiderancas(pool, membroId);
  if (linhas.length !== 1) throw new Error(`esperava 1 cargo para ${membroId}, achei ${linhas.length}`);
  const r = await sessaoLideranca.concluirLogin(pool, { headers: { "user-agent": "roteiro-e2e-506" } }, linhas[0], { fator: { via: "SENHA", em: Date.now() } });
  return auth.reassinarSessao({ ...auth.getSessao(r.token), termosPendentes: [] });
}
const idsDaLista = (r) => (Array.isArray(r.body) ? r.body : (r.body && r.body.itens) || []).map((m) => Number(m.membroId));

async function principal() {
  await obterPool();
  await L.importacaoConcluida();

  console.log("== 1. a migração 506, duas vezes (dois deploys) ==");
  const papeisAntes = await q("SELECT PapelId, Nome, Nivel, Permissoes FROM Papeis ORDER BY PapelId");
  let erro = null;
  try { await aplicar(506); await aplicar(506); } catch (e) { erro = e.message; }
  ok(erro === null, "a 506 roda duas vezes sem erro", erro);
  ok((await escalar("SELECT COUNT(*) FROM Funcionalidades WHERE Chave = N'pessoas_ver'")) === 1, "a funcionalidade \"pessoas_ver\" uma vez só");
  ok(JSON.stringify(await q("SELECT PapelId, Nome, Nivel, Permissoes FROM Papeis ORDER BY PapelId")) === JSON.stringify(papeisAntes),
    "nenhum papel mudou (a Geral escolhe na tela; README 2.4)");

  console.log("== o cenário: a área com duas congregações, outra área, as pessoas ==");
  const areaA = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Só Ver E2E506'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const areaB = (await q("INSERT INTO Areas (Nome) VALUES (N'Outra Área E2E506'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = async (nome, area) => (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: nome, a: area }))[0].id;
  const congA1 = await cong("Congregação Um Só Ver E2E506", areaA), congA2 = await cong("Congregação Dois Só Ver E2E506", areaA);
  const congB = await cong("Congregação De Fora E2E506", areaB);
  const pessoa = (id, nome, c, cpf = null) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo, Cpf)
    VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1981-06-12', '2006-03-05', 'M', @cpf)`, { id, n: nome, c, cpf });
  const CPF_A1 = cpfInventado(Date.now());
  await pessoa(ID.geral, "Geral Que Concede E2E506", congA1);
  await pessoa(ID.pastor, "Pastor Da Área E2E506", congA1);
  await pessoa(ID.membroA1, "Abel Membro Um E2E506", congA1, CPF_A1);
  await pessoa(ID.membroA2, "Lia Membro Dois E2E506", congA2);
  await pessoa(ID.membroB, "Caleb Membro De Fora E2E506", congB);
  await pessoa(ID.geralSoVe, "Geral Que Só Vê E2E506", congB);
  await pessoa(ID.lote1, "Joel Do Lote E2E506", congA2);
  await pessoa(ID.lote2, "Ana Do Lote E2E506", congA2);
  const geral = L.GERAL(ID.geral, ["permissoes", "pessoas", "catalogos"]);

  const funcs = await chamarRota("GestaoCatalogos/index.js", { metodo: "GET", token: geral, binding: { catalogo: "funcionalidades" } });
  const chaves = (Array.isArray(funcs.body) ? funcs.body : []).map((f) => f.chave);
  ok(funcs.status === 200 && chaves.includes("pessoas_ver") && chaves.includes("pessoas"), "a caixinha \"pessoas_ver\" aparece na lista que a tela de Papéis lê", resumo(funcs));

  console.log("== 2. a Geral cria o papel de Área só com pessoas_ver e o dá até 31/12/2027 ==");
  const NOME_PAPEL = "Pastor de Área Só Ver E2E506";
  const criou = await chamarRota("GestaoCatalogos/index.js", { metodo: "POST", token: geral, binding: { catalogo: "papeis" }, corpo: { nome: NOME_PAPEL, nivel: "AREA", permissoes: ["pessoas_ver"] } });
  const papelId = await escalar("SELECT PapelId FROM Papeis WHERE Nome = @n", { n: NOME_PAPEL });
  ok(criou.body && criou.body.sucesso !== false && !!papelId && (await escalar("SELECT Permissoes FROM Papeis WHERE PapelId = @p", { p: papelId })) === "pessoas_ver",
    "o papel criado pela rota da tela, nível Área, só com \"pessoas_ver\"", resumo(criou));
  const deu = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: geral, corpo: { membroId: ID.pastor, papelId, escopoTipo: "AREA", escopoId: areaA, ativoAte: "2027-12-31" } });
  ok(deu.body && deu.body.sucesso === true, "a Geral dá o papel ao pastor, na área, com \"vale até 31/12/2027\"", resumo(deu));
  ok((await escalar("SELECT CONVERT(char(10), AtivoAte, 23) FROM Lideranca WHERE MembroId = @m", { m: ID.pastor })) === "2027-12-31", "o prazo gravado é o dia escolhido (31/12/2027)");

  console.log("== 3. o pastor vê ==");
  let tk = await entrar(ID.pastor);
  const s = auth.getSessao(tk);
  ok(JSON.stringify(s.permissoes) === JSON.stringify(["pessoas_ver"]) && s.nivel === "AREA" && s.escopoCongregacoes.length === 2,
    "o login traz só \"pessoas_ver\", no nível da área, com as duas congregações", { permissoes: s.permissoes, nivel: s.nivel, escopo: s.escopoCongregacoes });
  const lista = await chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: tk });
  const ids = idsDaLista(lista);
  ok(lista.status === 200 && ids.includes(ID.membroA1) && ids.includes(ID.membroA2) && !ids.includes(ID.membroB), "a lista: as duas congregações da área, não a de fora", `${lista.status} ${ids.length} fichas`);
  // a ficha como a tela pede (front/src/membros/telas/Ficha.svelte): a lista com a matrícula, os campos e a linha do tempo
  const fichaDe = (token, id) => chamarRota("GestaoPessoas/index.js", { metodo: "GET", token, query: { pagina: "1", porPagina: "1", matricula: String(id) } });
  const fichaA1 = await fichaDe(tk, ID.membroA1);
  const itensA1 = (fichaA1.body && fichaA1.body.itens) || [];
  ok(fichaA1.status === 200 && itensA1.length === 1 && Number(itensA1[0].membroId) === ID.membroA1 && !JSON.stringify(fichaA1.body).includes(CPF_A1)
    && /\*/.test(String(itensA1[0].cpfMascarado || "")), "a ficha da área abre, com o CPF mascarado", resumo(fichaA1));
  const campos = await chamarRota("EdicaoFicha/index.js", { metodo: "GET", token: tk, binding: { membroId: String(ID.membroA1), acao: "campos" } });
  ok(campos.status === 200 && !JSON.stringify(campos.body).includes(CPF_A1), "os campos da ficha abrem (leitura), sem o CPF inteiro", resumo(campos));
  const linha = await chamarRota("LinhaDoTempoMembro/index.js", { metodo: "GET", token: tk, binding: { membroId: String(ID.membroA1) }, query: { porPagina: "200" } });
  ok(linha.status === 200, "a linha do tempo da pessoa abre", resumo(linha));
  const gravaCampo = await chamarRota("EdicaoFicha/index.js", { metodo: "POST", token: tk, binding: { membroId: String(ID.membroA1), acao: "campo" }, corpo: { campo: "endereco", valor: "Rua Do Campo, 3" } });
  ok(gravaCampo.status === 403, "mudar um campo da ficha: 403", resumo(gravaCampo));
  const painel = await chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: tk, query: { resumo: "1" } });
  ok(painel.status === 200 && painel.body && painel.body.resumo, "o painel do Membros abre", resumo(painel));
  const transf = await chamarRota("GestaoTransferencias/index.js", { metodo: "GET", token: tk, query: { caixa: "chegando" } });
  ok(transf.status === 200 && transf.body && transf.body.sucesso === true, "as transferências abrem", resumo(transf));

  console.log("== 4. o pastor não muda nada ==");
  const retratoA1 = JSON.stringify(await q("SELECT * FROM MembroReferencia WHERE MembroId = @m", { m: ID.membroA1 }));
  const transfAntes = await escalar("SELECT COUNT(*) FROM TransferenciasCongregacao");
  const corpoFicha = { membroId: ID.membroA1, nome: "Abel Membro Um E2E506", congregacaoId: congA1, status: "ATIVO", dataNascimento: "1981-06-12", dataAdmissao: "2006-03-05",
    sexo: "M", endereco: "Rua Mudada Pelo Pastor, 1" };
  const edita = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tk, corpo: corpoFicha });
  ok(edita.status === 403, "editar a ficha: 403", resumo(edita));
  const novo = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tk, corpo: { gerarMatricula: true, nome: "Pessoa Nova Do Pastor E2E506", congregacaoId: congA1, status: "ATIVO" } });
  ok(novo.status === 403, "cadastrar gente nova: 403", resumo(novo));
  const exclui = await chamarRota("GestaoPessoas/index.js", { metodo: "DELETE", token: tk, binding: { membroId: String(ID.membroA1) } });
  ok(exclui.status === 403, "excluir: 403", resumo(exclui));
  const pede = await chamarRota("GestaoTransferencias/index.js", { metodo: "POST", token: tk, corpo: { membroId: ID.membroA1, congregacaoDestinoId: congA2 } });
  ok(pede.status === 403, "pedir transferência: 403", resumo(pede));
  const cpf = await chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: tk, binding: { membroId: String(ID.membroA1) }, query: { ver: "cpf" } });
  ok(cpf.status === 403 && !JSON.stringify(cpf.body).includes(CPF_A1), "o CPF inteiro: 403", resumo(cpf));
  ok(JSON.stringify(await q("SELECT * FROM MembroReferencia WHERE MembroId = @m", { m: ID.membroA1 })) === retratoA1
    && (await escalar("SELECT COUNT(*) FROM TransferenciasCongregacao")) === transfAntes
    && (await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Nome = N'Pessoa Nova Do Pastor E2E506'")) === 0, "o banco ficou igual (a ficha, as transferências, ninguém novo)");
  const fora = await fichaDe(tk, ID.membroB);
  const inexistente = await fichaDe(tk, ID.naoExiste);
  const camposFora = await chamarRota("EdicaoFicha/index.js", { metodo: "GET", token: tk, binding: { membroId: String(ID.membroB), acao: "campos" } });
  const camposNada = await chamarRota("EdicaoFicha/index.js", { metodo: "GET", token: tk, binding: { membroId: String(ID.naoExiste), acao: "campos" } });
  ok(!JSON.stringify(fora.body).includes("Caleb") && JSON.stringify(fora.body) === JSON.stringify(inexistente.body)
    && camposFora.body && camposFora.body.sucesso === false && camposFora.status === camposNada.status && JSON.stringify(camposFora.body) === JSON.stringify(camposNada.body),
    "a ficha (e os campos) de fora da área e a que não existe: a mesma resposta (não revela quem existe)", `${resumo(fora)} × ${resumo(inexistente)} | ${resumo(camposFora)} × ${resumo(camposNada)}`);
  for (const lixo of ["1 OR 1=1", "'; DROP TABLE MembroReferencia;--", "-5", "9".repeat(30)]) {
    const r = await chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: tk, query: { pagina: "1", porPagina: "1", matricula: lixo } });
    ok([200, 400, 403, 404].includes(r.status) && !JSON.stringify(r.body || "").includes("Caleb"), `lixo na matrícula (${lixo.slice(0, 16)}): sem erro 500 e sem a ficha de fora`, resumo(r));
  }

  console.log("== 5. a Geral liga o editar na tela; o pastor edita, sem código novo ==");
  const liga = await chamarRota("GestaoCatalogos/index.js", { metodo: "POST", token: geral, binding: { catalogo: "papeis" }, corpo: { id: papelId, nome: NOME_PAPEL, nivel: "AREA", permissoes: ["pessoas"] } });
  ok(liga.body && liga.body.sucesso !== false && (await escalar("SELECT Permissoes FROM Papeis WHERE PapelId = @p", { p: papelId })) === "pessoas", "a Geral marca \"Pessoas\" no papel", resumo(liga));
  tk = await entrar(ID.pastor);
  const editaAgora = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tk, corpo: corpoFicha });
  ok(editaAgora.status === 200 && editaAgora.body && editaAgora.body.sucesso === true
    && (await escalar("SELECT Endereco FROM MembroReferencia WHERE MembroId = @m", { m: ID.membroA1 })) === "Rua Mudada Pelo Pastor, 1",
  "depois do login de novo, o pastor edita a ficha da área", resumo(editaAgora));
  await chamarRota("GestaoCatalogos/index.js", { metodo: "POST", token: geral, binding: { catalogo: "papeis" }, corpo: { id: papelId, nome: NOME_PAPEL, nivel: "AREA", permissoes: ["pessoas_ver"] } });

  console.log("== 6. a Geral que só vê ==");
  const NOME_GERAL = "Geral Só Ver E2E506";
  await chamarRota("GestaoCatalogos/index.js", { metodo: "POST", token: geral, binding: { catalogo: "papeis" }, corpo: { nome: NOME_GERAL, nivel: "GLOBAL", permissoes: ["pessoas_ver"] } });
  const papelGeral = await escalar("SELECT PapelId FROM Papeis WHERE Nome = @n", { n: NOME_GERAL });
  const deuGeral = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: geral, corpo: { membroId: ID.geralSoVe, papelId: papelGeral, escopoTipo: "GLOBAL" } });
  ok(deuGeral.body && deuGeral.body.sucesso === true, "a Geral dá o papel Global só de ver", resumo(deuGeral));
  const tGeralSoVe = await entrar(ID.geralSoVe);
  const listaGeral = await chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: tGeralSoVe });
  ok(listaGeral.status === 200 && idsDaLista(listaGeral).includes(ID.membroB), "a Geral que só vê: a lista da igreja toda", `${listaGeral.status}`);
  const cpfGeral = await chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: tGeralSoVe, binding: { membroId: String(ID.membroA1) }, query: { ver: "cpf" } });
  ok(cpfGeral.status === 403 && !JSON.stringify(cpfGeral.body).includes(CPF_A1), "a Geral que só vê: o CPF inteiro, 403", resumo(cpfGeral));
  const cpfCuida = await chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: geral, binding: { membroId: String(ID.membroA1) }, query: { ver: "cpf" } });
  ok(cpfCuida.status === 200 && String(cpfCuida.body && cpfCuida.body.cpf).replace(/\D/g, "") === CPF_A1, "a Geral que cuida do cadastro vê o CPF (controle: a rota funciona)", resumo(cpfCuida));
  const cert = await chamarRota("ApresentacaoCriancaPdf/index.js", { metodo: "GET", token: tGeralSoVe, binding: { id: "1" } });
  ok(cert.status === 403, "a Geral que só vê: o certificado de apresentação (grava o protocolo), 403", resumo(cert));
  const imp = await chamarRota("ImportacaoMembros/index.js", { metodo: "GET", token: tGeralSoVe, binding: { acao: "" } });
  ok(imp.status === 403, "a Geral que só vê: a importação do sistema pago, 403", resumo(imp));
  const edGeral = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tGeralSoVe, corpo: { ...corpoFicha, endereco: "Rua Da Geral Que Só Vê, 2" } });
  ok(edGeral.status === 403, "a Geral que só vê: editar, 403", resumo(edGeral));
  // B-1 do portão de 10/12/2026: o PDF para imprimir e o QR da credencial de OUTRA pessoa são da Secretaria Geral que cuida (Art. 76 §2º)
  for (const acao of ["pdf", "qr"]) {
    const deOutro = await chamarRota("GestaoCredenciais/index.js", { metodo: "GET", token: tGeralSoVe, binding: { acao }, query: { membroId: String(ID.membroA1) } });
    const cuida = await chamarRota("GestaoCredenciais/index.js", { metodo: "GET", token: geral, binding: { acao }, query: { membroId: String(ID.membroA1) } });
    ok(deOutro.status === 403 && cuida.status !== 403, `a Geral que só vê: o ${acao.toUpperCase()} da credencial de outra pessoa, 403 (a Geral que cuida passa: ${cuida.status})`, resumo(deOutro));
  }
  // I-1 do portão: as rotas só de POST recusam o GET e o HEAD no próprio handler (405), sem gravar (o HEAD de quem só vê gerava a senha provisória)
  const senhasAntes = JSON.stringify(await q("SELECT COUNT(*) AS n FROM SenhasPessoa WHERE MembroId = @m", { m: ID.membroA1 }));
  const auditAntes = await escalar("SELECT COUNT(*) FROM AuditLog");
  const naoPost = [];
  for (const metodo of ["HEAD", "GET"]) {
    for (const [rota, binding] of [["GestaoPinMembro/index.js", {}], ["UploadFotoMembro/index.js", { membroId: String(ID.membroA1) }], ["ExportarPessoas/index.js", {}]]) {
      const r = await chamarRota(rota, { metodo, token: tGeralSoVe, binding, corpo: { membroId: ID.membroA1 } });
      naoPost.push(`${metodo} ${rota.split("/")[0]} ${r.status}`);
    }
  }
  ok(naoPost.every((t) => t.endsWith(" 405")) && JSON.stringify(await q("SELECT COUNT(*) AS n FROM SenhasPessoa WHERE MembroId = @m", { m: ID.membroA1 })) === senhasAntes
    && (await escalar("SELECT COUNT(*) FROM AuditLog")) === auditAntes, "as rotas só de POST: o HEAD e o GET de quem só vê dão 405, sem senha nova nem registro", naoPost);

  console.log("== 7. o prazo por data ==");
  const linhaAntes = JSON.stringify(await q("SELECT PapelId, EscopoTipo, EscopoId, CONVERT(char(10), AtivoAte, 23) AS ate FROM Lideranca WHERE MembroId = @m", { m: ID.pastor }));
  const passado = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: geral, corpo: { membroId: ID.pastor, papelId, escopoTipo: "AREA", escopoId: areaA, ativoAte: diaMais(-1) } });
  ok(passado.body && passado.body.sucesso === false && /já passou: escolha hoje ou um dia depois\.$/.test(passado.body.mensagem), "a data no passado: recusada com a mensagem clara", resumo(passado));
  for (const lixo of ["2027-02-30", "31/12/2027", "'; DROP TABLE Lideranca;--", 20271231, { a: 1 }, ["2027-12-31"], "2207-12-31"]) {
    const r = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: geral, corpo: { membroId: ID.pastor, papelId, escopoTipo: "AREA", escopoId: areaA, ativoAte: lixo } });
    ok(r.status === 200 && r.body && r.body.sucesso === false, `lixo no prazo (${JSON.stringify(lixo).slice(0, 18)}): recusado sem erro 500`, resumo(r));
  }
  const juntos = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: geral, corpo: { membroId: ID.pastor, papelId, escopoTipo: "AREA", escopoId: areaA, ativoAte: "2027-12-31", duracaoMeses: 12 } });
  ok(juntos.body && juntos.body.sucesso === false, "os meses e a data juntos: recusados", resumo(juntos));
  ok(JSON.stringify(await q("SELECT PapelId, EscopoTipo, EscopoId, CONVERT(char(10), AtivoAte, 23) AS ate FROM Lideranca WHERE MembroId = @m", { m: ID.pastor })) === linhaAntes,
    "nenhuma recusa mexeu no acesso dele");
  const meses = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: geral, corpo: { membroId: ID.lote1, papelId, escopoTipo: "AREA", escopoId: areaA, duracaoMeses: "12" } });
  ok(meses.body && meses.body.sucesso === true && (await escalar("SELECT CASE WHEN AtivoAte = DATEADD(month, 12, CAST(@h AS DATE)) THEN 1 ELSE 0 END FROM Lideranca WHERE MembroId = @m", { m: ID.lote1, h: hojeBrasilia() })) === 1,
    "os meses continuam (12 meses contados do dia de Belém, #157)", resumo(meses));
  const lotePassado = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: geral, binding: { membroId: "lote" }, corpo: { membroIds: [ID.lote1, ID.lote2], papelId, escopoTipo: "AREA", escopoId: areaA, ativoAte: diaMais(-3) } });
  ok(lotePassado.body && lotePassado.body.sucesso === false && (await escalar("SELECT COUNT(*) FROM Lideranca WHERE MembroId = @m", { m: ID.lote2 })) === 0,
    "o lote com a data passada: recusado inteiro, ninguém gravado", resumo(lotePassado));
  const lote = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: geral, binding: { membroId: "lote" }, corpo: { membroIds: [ID.lote1, ID.lote2], papelId, escopoTipo: "AREA", escopoId: areaA, ativoAte: "2027-12-31" } });
  const datasLote = (await q("SELECT CONVERT(char(10), AtivoAte, 23) AS ate FROM Lideranca WHERE MembroId IN (@a, @b) ORDER BY MembroId", { a: ID.lote1, b: ID.lote2 })).map((x) => x.ate);
  ok(lote.body && lote.body.sucesso === true && JSON.stringify(datasLote) === JSON.stringify(["2027-12-31", "2027-12-31"]), "o lote com a data: os dois até 31/12/2027", `${resumo(lote)} ${datasLote}`);
  await q("UPDATE Lideranca SET AtivoAte = @d WHERE MembroId = @m", { d: hojeBrasilia(), m: ID.pastor });
  const hoje = await chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: await entrar(ID.pastor) });
  ok(hoje.status === 200, "o acesso que vence hoje ainda vale hoje (até o dia, inclusive)", resumo(hoje));
  await q("UPDATE Lideranca SET AtivoAte = @d WHERE MembroId = @m", { d: diaMais(-1), m: ID.pastor });
  const ontem = await chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: await entrar(ID.pastor) });
  ok(ontem.status === 403, "o acesso que venceu ontem não vale mais", resumo(ontem));
}

principal().then(() => fim("e2e-506 (o só ver do cadastro, #147, e o prazo com data exata, #148)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
