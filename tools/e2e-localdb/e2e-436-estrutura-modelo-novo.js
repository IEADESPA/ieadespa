// e2e-436-estrutura-modelo-novo.js — a Estrutura (FASE 10, módulo 3), F4 com a rodada 37: o "+ MODELO NOVO" do termo de posse (r37-modelo), contra o
// SQL Server de verdade. Só dados de mentira (nomes e cargos inventados). Prova:
//  - o que a tela pede (GET termos-posse/modelos): os cargos que usam "Outras funções com acesso" se escolhem (com os termos aceitos no ano), os que já
//    têm modelo vêm travados, o acesso sem cargo e os cargos da Geral (sem termo) ficam de fora; o começo da cláusula do serviço; "Outras" por último;
//  - quem pode: só a Geral (o dirigente e a área: 403); o lixo é 400 antes do banco; o cargo que já tem modelo, o de fora da lista e o que não existe,
//    409; o nome repetido (também com outra caixa), 409; a injeção fica texto;
//  - dois "Salvar o modelo" ao mesmo tempo com o mesmo cargo (dois processos, duas conexões): um vale (201), o outro 409;
//  - o criado: a chave tirada do nome, quando e quem criou, a auditoria, os cargos passam a usá-lo; na lista, "novo hoje", 0 termos (o termo aceito
//    antes fica no "Outras funções", com o texto de antes);
//  - o termo novo do cargo sai com o texto novo, com os campos preenchidos com a pessoa; o termo já aceito continua com o texto aceito;
//  - "Ver como fica no PDF" antes de salvar (o rascunho) e depois (o modelo salvo).
// Roda sobre a base cenario-434: `BASE=cenario-434 bash rodar.sh roteiro e2e-436-estrutura-modelo-novo.js`.
// Os modelos que ele cria ficam na base: na mesma corrida, ele vem DEPOIS do e2e-402 (que conta os 7 modelos da 402).
process.env.AUTH_SECRET = "segredo-do-roteiro-do-modelo-novo-" + "x".repeat(28);
const L = require("./lib");
const { ok, q, escalar } = L;
const { chamarRota } = require("./lib-afm");
const { spawn } = require("child_process");

const VN = "Vila Nova E2E436", AREA = "Área E2E436";
const M = { abel: 997601, lucas: 997602, rute: 997603, samuel: 997604, davi: 997605 };
const SENHA = (k) => `Senha de mentira da pessoa ${k} E2E436`;
const C = { lider: "Líder da EBD E2E436", vice: "Vice-líder da EBD E2E436", sec: "Secretário da EBD E2E436", jovens: "Líder dos jovens E2E436" };
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.49.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`, "user-agent": "Roteiro E2E436" });
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 600)}`;
const TOKENS = {
  abel: () => L.LIDER(M.abel, ["estrutura"], [VN]),
  area: () => L.LIDER(M.davi, ["estrutura"], [VN], "AREA"),
  geral: () => L.GERAL(M.samuel, ["estrutura"])
};
const T = (quem, metodo, acao, id, corpo) => chamarRota("EstruturaTermos/index.js", { metodo, binding: { acao, ...(id !== undefined ? { id: String(id) } : {}) },
  token: typeof quem === "string" ? TOKENS[quem]() : quem, ...(corpo !== undefined ? { corpo } : {}) });
const POR = (quem, corpo) => chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: TOKENS[quem](), corpo });
const entrar = (matricula, senha) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha }, headers: ip() });
// a corrida de verdade: cada chamada num processo node próprio, com a sua conexão (como o e2e-21 e o e2e-435); todos chamam no mesmo instante
function disparar(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 700;
  return Promise.all(chamadas.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), L.path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1, erro: "sem resultado" }); });
  })));
}

async function principal() {
  const pool = await L.obterPool();
  const senhas = require(L.path.join(L.API, "shared/senhaPessoa"));
  const regras = require(L.path.join(L.API, "shared/estruturaTermo"));
  const hoje = L.hojeBr();
  const ano = Number(hoje.slice(0, 4));

  // o cenário: a Área E2E436 com Vila Nova (7); quatro cargos inventados que usam "Outras funções com acesso" (como os da EBD vão usar)
  await q(`DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 997601 AND 997699);
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997601 AND 997699;
           DELETE FROM AcessoTentativas WHERE MembroId BETWEEN 997601 AND 997699; DELETE FROM SenhasPessoa WHERE MembroId BETWEEN 997601 AND 997699;
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997601 AND 997699;
           UPDATE EstruturaCargos SET TermoModelo = N'OUTRAS' WHERE Nome LIKE N'%E2E436%';
           DELETE FROM EstruturaTermoModelos WHERE CriadoEm IS NOT NULL;
           DELETE FROM EstruturaCargos WHERE Nome LIKE N'%E2E436%';
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E436%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E436%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (@a, 1)`, { a: AREA });
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: AREA });
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 7)`, { vn: VN, a: area });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: VN });
  for (const [id, nome, sexo, titulo] of [[M.abel, "Abel Nogueira E2E436", "M", "PASTOR"], [M.lucas, "Lucas Ferreira E2E436", "M", null],
    [M.rute, "Rute Alves E2E436", "F", null], [M.samuel, "Samuel Araújo E2E436", "M", "PASTOR"], [M.davi, "Davi Teixeira E2E436", "M", "PASTOR"]]) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial)
             VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1980-01-01', '2012-03-02', @t)`, { id, n: nome, c: vn, s: sexo, t: titulo });
  }
  await q(`INSERT INTO EstruturaCargos (Nome, Nivel, Posicoes, Ordem, Cobrado, Ativo, TermoModelo)
           VALUES (@l, N'CONGREGACAO', 1, 500, 0, 1, N'OUTRAS'), (@v, N'CONGREGACAO', 1, 510, 0, 1, N'OUTRAS'), (@s, N'CONGREGACAO', 1, 520, 0, 1, N'OUTRAS'),
                  (@j, N'CONGREGACAO', 1, 530, 0, 1, N'OUTRAS')`,
  { l: C.lider, v: C.vice, s: C.sec, j: C.jovens });
  const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { dir: await cargo("CONGREGACAO", "Dirigente"), tes: await cargo("CONGREGACAO", "Tesoureiro"), lider: await cargo("CONGREGACAO", C.lider),
    vice: await cargo("CONGREGACAO", C.vice), sec: await cargo("CONGREGACAO", C.sec), jovens: await cargo("CONGREGACAO", C.jovens), outras: await cargo("CONGREGACAO", "Outras funções com acesso"),
    presidente: await cargo("GERAL", "Presidente") };
  const posse = async (quem, cargoId, membroId) => {
    const r = await POR(quem, { cargoId, posicao: 1, lugar: { tipo: "CONGREGACAO", id: vn }, membroId, inicio: hoje });
    if (r.status !== 201) console.log("posse recusada", membroId, resumo(r));
    return r.body;
  };
  const sessao = async (k) => { await senhas.gravarSenha(pool, M[k], SENHA(k)); return (await entrar(M[k], SENHA(k))).body.token; };
  await posse("geral", K.dir, M.abel);
  const rute = await posse("abel", K.vice, M.rute);
  const tokRute = await sessao("rute");
  const aceite = await chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(rute.termoId) }, token: tokRute,
    corpo: { frase: true, senha: SENHA("rute") }, headers: ip() });
  ok(rute.termoId && aceite.status === 200, "o cenário: a Rute, vice-líder da EBD (um cargo que usa \"Outras funções com acesso\"), aceita o termo", resumo(aceite));

  console.log("== o que a tela do modelo novo pede ==");
  const g1 = await T("geral", "GET", "modelos");
  const cargos = (g1.body.novo && g1.body.novo.cargos) || [];
  const achar = (id) => cargos.find((c) => c.id === id);
  ok(g1.status === 200 && achar(K.lider) && achar(K.lider).modelo === null && achar(K.vice).aceitos === 1 && achar(K.sec).modelo === null,
    "os cargos que usam \"Outras funções com acesso\" se escolhem (a vice-líder com 1 termo aceito no ano)", resumo({ status: g1.status, body: cargos }));
  ok(achar(K.tes) && achar(K.tes).modelo === "Tesoureiro" && achar(K.dir).modelo === "Dirigente", "o tesoureiro e o dirigente vêm com o modelo deles (travados)");
  ok(!achar(K.outras) && !achar(K.presidente), "o acesso sem cargo (\"Outras funções com acesso\") e os cargos da Geral (sem termo) ficam de fora");
  const livres = cargos.filter((c) => c.modelo === null).length;
  ok(cargos.slice(0, livres).every((c) => c.modelo === null), "os que se escolhem vêm primeiro");
  ok(g1.body.novo.prefixo === `O OUTORGADO assume, de [data da posse] a 31 de dezembro de ${ano}, a função de [cargo] da Congregação [congregação], para `,
    "o começo da cláusula do serviço, igual em todos", g1.body.novo.prefixo);
  ok(g1.body.lista.at(-1).chave === "OUTRAS", "\"Outras funções com acesso\" por último na lista");
  const outrasAntes = g1.body.lista.find((m) => m.chave === "OUTRAS").termos;

  console.log("== quem pode, o lixo e as recusas ==");
  const corpo = { nome: "Líder da EBD E2E436", cargoIds: [K.lider, K.vice],
    texto: "dirigir a Escola Bíblica Dominical da [congregação] como [cargo], desde [data da posse], e prestar contas a quem o pôs na função." };
  for (const quem of ["abel", "area"]) {
    const a = await T(quem, "GET", "modelos"), b = await T(quem, "POST", "modelos", undefined, corpo);
    ok(a.status === 403 && b.status === 403 && a.body.mensagem === b.body.mensagem, `${quem === "abel" ? "o dirigente" : "a área"}: 403 para ver e para criar (a mesma resposta)`);
  }
  for (const [lixo, nome] of [[{ ...corpo, cargoIds: ["1; DROP TABLE EstruturaCargos"] }, "o id lixo"], [{ ...corpo, cargoIds: [] }, "sem cargo"],
    [{ ...corpo, nome: "<script>x</script>" }, "o nome com <"], [{ ...corpo, texto: "dirigir a EBD com o [nome] da pessoa e mais coisas." }, "o campo que não existe"],
    [{ ...corpo, texto: "curto" }, "o texto curto"], ["lixo", "o corpo lixo"]]) {
    const r = await T("geral", "POST", "modelos", undefined, lixo);
    ok(r.status === 400, `o pedido lixo é 400 (${nome})`, resumo(r));
  }
  const recusa = async (corpoX, msg, nome) => { const r = await T("geral", "POST", "modelos", undefined, corpoX); ok(r.status === 409 && r.body.mensagem === msg, nome, resumo(r)); };
  await recusa({ ...corpo, cargoIds: [K.lider, K.tes] }, "O cargo Tesoureiro já tem modelo: cada cargo tem um modelo só.", "o cargo que já tem modelo: 409");
  await recusa({ ...corpo, cargoIds: [K.outras] }, "Escolha só os cargos da lista.", "o acesso sem cargo: 409");
  await recusa({ ...corpo, cargoIds: [K.presidente] }, "Escolha só os cargos da lista.", "o cargo da Geral (sem termo): 409");
  await recusa({ ...corpo, cargoIds: [999999] }, "Escolha só os cargos da lista.", "o cargo que não existe: 409");
  await recusa({ ...corpo, nome: "Tesoureiro" }, "Já existe um modelo com esse nome.", "o nome repetido: 409");
  await recusa({ ...corpo, nome: "tesoureiro" }, "Já existe um modelo com esse nome.", "o nome repetido com outra caixa: 409");
  await recusa({ ...corpo, nome: "x'); DROP TABLE EstruturaTermoModelos; --", cargoIds: [K.tes] }, "O cargo Tesoureiro já tem modelo: cada cargo tem um modelo só.",
    "a injeção no nome fica texto");
  const nada = await escalar("SELECT COUNT(*) FROM EstruturaTermoModelos WHERE CriadoEm IS NOT NULL");
  const naoMudou = await escalar("SELECT COUNT(*) FROM EstruturaCargos WHERE Nome LIKE N'%E2E436%' AND TermoModelo = N'OUTRAS'");
  ok(nada === 0 && naoMudou === 4, "nada foi criado nem mudado pelas recusas", `${nada} ${naoMudou}`);

  console.log("== dois \"Salvar o modelo\" ao mesmo tempo com o mesmo cargo ==");
  const salvar = (nome) => ({ handler: "termos", acao: "modelos", metodo: "POST", token: { tipo: "GERAL", membroId: M.samuel, permissoes: ["estrutura"] },
    corpo: { nome, cargoIds: [K.sec], texto: "cuidar da secretaria da Escola Bíblica Dominical e da chamada das classes." } });
  const [x1, x2] = await disparar([salvar("Secretaria da EBD um E2E"), salvar("Secretaria da EBD dois E2E")]);
  const st = [x1.status, x2.status].sort();
  const criados = await escalar("SELECT COUNT(*) FROM EstruturaTermoModelos WHERE Nome LIKE N'Secretaria da EBD%E2E'");
  const doSec = await escalar("SELECT TermoModelo FROM EstruturaCargos WHERE CargoId = @c", { c: K.sec });
  ok(st[0] === 201 && st[1] === 409 && criados === 1 && doSec !== "OUTRAS", "um vale (201), o outro 409; um modelo só, e o cargo com ele",
    `${JSON.stringify(x1)} | ${JSON.stringify(x2)} | ${criados} ${doSec}`);

  console.log("== o modelo novo ==");
  const c1 = await T("geral", "POST", "modelos", undefined, corpo);
  ok(c1.status === 201 && /^[A-Z_]{3,20}$/.test(c1.body.chave) && c1.body.chave.startsWith("LIDER_DA_EBD") && c1.body.nome === corpo.nome
    && c1.body.quemUsa === "líder da EBD E2E436 e vice-líder da EBD E2E436" && c1.body.aceitos === 1 && c1.body.cargos.join("|") === `${C.lider}|${C.vice}`,
  "criado (201): a chave tirada do nome, quem usa, os cargos e o 1 termo já aceito desses cargos", resumo(c1));
  const chave = c1.body.chave;
  const linha = (await q(`SELECT Nome, Texto, Regimento, CriadoPor, CASE WHEN CriadoEm IS NULL THEN 0 ELSE 1 END AS TemData FROM EstruturaTermoModelos WHERE Chave = @c`, { c: chave }))[0];
  ok(linha && linha.Texto === corpo.texto && !linha.Regimento && linha.CriadoPor === M.samuel && linha.TemData === 1, "no banco: o texto, quem criou e quando", JSON.stringify(linha));
  const usam = (await q("SELECT CargoId FROM EstruturaCargos WHERE TermoModelo = @c ORDER BY CargoId", { c: chave })).map((x) => x.CargoId);
  ok(usam.join(",") === [K.lider, K.vice].sort((a, b) => a - b).join(","), "os dois cargos passam a usar o modelo", usam.join(","));
  const aud = await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaTermoModelos' AND Acao = N'INSERT' AND UsuarioId = @u AND DadosDepois LIKE @c`,
    { u: M.samuel, c: `%${chave}%` });
  ok(aud === 1, "a auditoria do modelo novo (quem, o texto e os cargos)");
  await recusa({ ...corpo, cargoIds: [K.jovens] }, "Já existe um modelo com esse nome.", "o mesmo nome de novo (com um cargo livre): 409");
  ok(await escalar("SELECT TermoModelo FROM EstruturaCargos WHERE CargoId = @c", { c: K.jovens }) === "OUTRAS", "o cargo da recusa continua com \"Outras funções\"");
  await recusa({ ...corpo, nome: "Outro nome da EBD" }, `O cargo ${C.lider} já tem modelo: cada cargo tem um modelo só.`, "os cargos agora já têm modelo: 409");

  console.log("== a lista depois de salvar ==");
  const g2 = await T("geral", "GET", "modelos");
  const novo = g2.body.lista.find((m) => m.chave === chave);
  ok(novo && novo.novoHoje === true && novo.termos === 0 && novo.quemUsa === c1.body.quemUsa, "na lista: \"novo hoje\", 0 termos (o aceito antes fica no de antes)", JSON.stringify(novo));
  ok(g2.body.lista.find((m) => m.chave === "OUTRAS").termos === outrasAntes && g2.body.lista.at(-1).chave === "OUTRAS"
    && g2.body.lista.filter((m) => m.novoHoje).length === 2 && !g2.body.lista.find((m) => m.chave === "TESOUREIRO").novoHoje,
  "\"Outras funções\" continua com o termo da Rute e por último; só os dois criados hoje são \"novo hoje\"");
  const servicoEx = novo.exemplo.find(([tit]) => tit === "DO SERVIÇO:")[1];
  ok(servicoEx.endsWith(`para ${corpo.texto}`) && servicoEx.includes("a função de [cargo] da Congregação [congregação]"),
    "o exemplo do modelo novo: os campos entre colchetes (a tela pinta de amarelo)", servicoEx);
  const travados = g2.body.novo.cargos.filter((c) => c.id === K.lider || c.id === K.vice);
  ok(travados.length === 2 && travados.every((c) => c.modelo === corpo.nome), "no modelo novo, os dois cargos vêm travados com o nome do modelo");

  console.log("== o termo novo sai com o texto novo; o aceito fica como foi aceito ==");
  const lucas = await posse("abel", K.lider, M.lucas);
  const tokLucas = await sessao("lucas");
  const meu = await chamarRota("EstruturaTermos/index.js", { metodo: "GET", binding: { acao: "meu", id: String(lucas.termoId) }, token: tokLucas });
  const servicoLucas = ((meu.body.termo && meu.body.termo.parte1) || []).find(([tit]) => tit === "DO SERVIÇO:");
  ok(meu.status === 200 && servicoLucas && servicoLucas[1].endsWith(`para dirigir a Escola Bíblica Dominical da ${VN} como ${C.lider}, desde ${regras.dataPorExtenso(hoje)}, e prestar contas a quem o pôs na função.`),
    "o Lucas, líder da EBD, recebe o termo com o texto novo e os campos preenchidos com ele", resumo(meu));
  ok(meu.body.termo.modeloDaParte1 === `o modelo “${corpo.nome}”, de hoje`, "o termo do Lucas diz de que modelo vem a parte 1 (r37-modelo: \"de hoje\")", meu.body.termo.modeloDaParte1);
  const daRute = await chamarRota("EstruturaTermos/index.js", { metodo: "GET", binding: { acao: "meu", id: String(rute.termoId) }, token: tokRute });
  const servicoRute = ((daRute.body.termo && daRute.body.termo.parte1) || []).find(([tit]) => tit === "DO SERVIÇO:");
  ok(daRute.status === 200 && servicoRute && servicoRute[1].includes("exercer a função indicada na Congregação"), "o termo da Rute, já aceito, continua com o texto que ela aceitou",
    servicoRute && servicoRute[1]);
  ok(daRute.body.termo.modeloDaParte1 === null, "o termo aceito não diz o modelo (o texto aceito pode ser de outro)", String(daRute.body.termo.modeloDaParte1));

  console.log("== ver como fica no PDF ==");
  const pdfR = await T("geral", "POST", "modelos", "exemplo", { texto: corpo.texto });
  ok(pdfR.status === 200 && pdfR.headers && pdfR.headers["Content-Type"] === "application/pdf" && /exemplo-termo-modelo-novo\.pdf/.test(pdfR.headers["Content-Disposition"])
    && Buffer.isBuffer(pdfR.body) && pdfR.body.slice(0, 5).toString() === "%PDF-", "o rascunho em PDF, antes de salvar (o exemplo marcado)", `${pdfR.status} ${pdfR.headers && pdfR.headers["Content-Disposition"]}`);
  const pdfL = await T("abel", "POST", "modelos", "exemplo", { texto: corpo.texto });
  ok(pdfL.status === 403, "o dirigente não baixa o rascunho: 403");
  const pdfS = await T("geral", "GET", "modelos", chave);
  ok(pdfS.status === 200 && pdfS.headers["Content-Type"] === "application/pdf", "o modelo salvo em PDF (o exemplo)");
  const ainda = await escalar("SELECT COUNT(*) FROM EstruturaTermoModelos WHERE CriadoEm IS NOT NULL");
  ok(ainda === 2, "o PDF do rascunho não guardou nada", String(ainda));
}

principal().then(() => L.fim("e2e-436 (a Estrutura: o modelo novo do termo)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
