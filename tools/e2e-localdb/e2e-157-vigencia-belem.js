// e2e-157-vigencia-belem.js — o fim do acesso (Lideranca.AtivoAte) no dia de Belém (issue #157), contra o SQL Server de verdade. Base:
// cenario-prod-membros (`BASE=cenario-prod-membros bash rodar.sh roteiro e2e-157-vigencia-belem.js`); sem migração. O roteiro anda pelo relógio
// (relogio.js: o Node e o banco no mesmo instante) no último dia de um acesso que vale até 31/12/2027, só com dados de mentira. Cobre:
//   1. às 21h00 e às 23h59 de 31/12 (já 01/01 em UTC), o acesso ainda vale em todo lugar, como no login: o dirigente aparece no site
//      (CongregacoesPublico) e na Estrutura (GestaoCongregacoes), entra e lê as congregações, vê o próprio papel em "Delegações" (antes, com o
//      GETDATE(), o papel sumia o último dia inteiro) e quem recebeu a delegação até 31/12 ainda a vê;
//   2. às 23h59 a delegação até 31/12 ainda se cria; à 00h00 de 01/01 já não ("já passou");
//   3. à 00h00 de 01/01 o acesso acabou em todo lugar ao mesmo tempo: o site e a Estrutura sem o dirigente, o login sem a permissão, o papel fora de
//      "Delegações", a delegação recebida fora;
//   4. o prazo em meses dado às 21h de 31/12 conta do dia de Belém: 1 mês vai a 31/01/2028 (no dia UTC seria 01/02) e, renovado, 2 meses vão a 29/02/2028;
//   5. os avisos da segurança da congregação (criseSegurancaDb.detectar, a função de verdade): quem recebeu a delegação até 31/12 ainda é avisado às
//      21h00 e às 23h59 e já não à 00h00, como no login (o portão de 11/12/2026, I-1: a janela da delegação ficara no dia UTC).
process.env.AUTH_SECRET = "segredo-do-roteiro-vigencia-belem-157-" + "x".repeat(24);
const RELOGIO = require("./relogio");   // antes do lib.js: o relógio do Node e o do banco andam juntos
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path, API, auth } = L;
const { chamarRota } = require("./lib-afm");
const sessaoLideranca = require(path.join(API, "shared/sessaoLideranca.js"));
const { hojeBrasilia } = require(path.join(API, "shared/dataBrasilia.js"));

const BASE_ID = 3157000;
const ID = { geral: BASE_ID + 1, dirigente: BASE_ID + 2, auxiliar: BASE_ID + 3, novo: BASE_ID + 4, seguranca: BASE_ID + 5, guarda: BASE_ID + 6 };
const ULTIMO_DIA = "2027-12-31";
const MEIO_DIA = "2027-12-31T15:00:00Z";      // 12h00 de 31/12 em Belém
const AS_21H = "2028-01-01T00:00:00Z";        // 21h00 de 31/12 em Belém (01/01 em UTC)
const AS_23H59 = "2028-01-01T02:59:00Z";      // 23h59 de 31/12 em Belém
const A_MEIA_NOITE = "2028-01-01T03:00:00Z";  // 00h00 de 01/01 em Belém
const resumo = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 180)}`;

async function entrar(membroId) {
  const pool = await obterPool();
  const linhas = await sessaoLideranca.buscarLiderancas(pool, membroId);
  if (linhas.length !== 1) throw new Error(`esperava 1 cargo para ${membroId}, achei ${linhas.length}`);
  const r = await sessaoLideranca.concluirLogin(pool, { headers: { "user-agent": "roteiro-e2e-157" } }, linhas[0], { fator: { via: "SENHA", em: Date.now() } });
  return auth.reassinarSessao({ ...auth.getSessao(r.token), termosPendentes: [] });
}

async function principal() {
  RELOGIO.fixar(MEIO_DIA);
  await obterPool();
  ok(hojeBrasilia() === ULTIMO_DIA, "o roteiro começa ao meio-dia de 31/12/2027 em Belém", hojeBrasilia());

  console.log("== o cenário: a congregação, o dirigente até 31/12/2027, o auxiliar, a delegação até 31/12 ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Vigência E2E157'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (N'Congregação Vigência E2E157', @a, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area }))[0].id;
  const pessoa = (id, nome) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
    VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1979-04-21', '2004-08-15', 'M')`, { id, n: nome, c: cong });
  await pessoa(ID.geral, "Geral Que Concede E2E157");
  await pessoa(ID.dirigente, "Dirigente Até O Fim Do Ano E2E157");
  await pessoa(ID.auxiliar, "Auxiliar Que Recebe E2E157");
  await pessoa(ID.novo, "Obreiro Do Prazo Em Meses E2E157");
  await pessoa(ID.seguranca, "Responsável Pela Segurança E2E157");
  await pessoa(ID.guarda, "Guarda Que Recebe E2E157");
  const geral = () => L.GERAL(ID.geral, ["permissoes", "pessoas", "catalogos"]);

  const NOME_AUXILIAR = "Auxiliar de Vigência E2E157";
  const criou = await chamarRota("GestaoCatalogos/index.js", { metodo: "POST", token: geral(), binding: { catalogo: "papeis" }, corpo: { nome: NOME_AUXILIAR, nivel: "CONGREGACAO", permissoes: ["reunioes"] } });
  const papelAuxiliar = await escalar("SELECT PapelId FROM Papeis WHERE Nome = @n", { n: NOME_AUXILIAR });
  ok(!!papelAuxiliar, "o papel do auxiliar (só \"reunioes\", sem \"pessoas\") criado pela rota da tela", resumo(criou));
  const papelDirigente = await escalar("SELECT PapelId FROM Papeis WHERE Nome = N'Dirigente de Congregação'");
  const liderancaDirigente = (await q(`INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, AtivoAte) OUTPUT INSERTED.LiderancaId
    VALUES (@m, @p, 'CONGREGACAO', @c, '2027-12-31')`, { m: ID.dirigente, p: papelDirigente, c: cong }))[0].LiderancaId;
  await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, 'CONGREGACAO', @c)", { m: ID.auxiliar, p: papelAuxiliar, c: cong });
  const deMeioDia = await chamarRota("GestaoDelegacoes/index.js", { metodo: "POST", token: await entrar(ID.dirigente),
    corpo: { liderancaId: liderancaDirigente, delegadoMembroId: ID.auxiliar, dataInicio: ULTIMO_DIA, dataFim: ULTIMO_DIA, motivo: "Viagem de mentira E2E157" } });
  ok(deMeioDia.status === 201, "ao meio-dia de 31/12 o dirigente delega o papel até 31/12", resumo(deMeioDia));

  const dirigenteNoSite = async () => {
    const r = await chamarRota("CongregacoesPublico/index.js", { metodo: "GET" });
    const c = (Array.isArray(r.body) ? r.body : []).find((x) => Number(x.congregacaoId) === cong);
    return r.status === 200 && c ? c.dirigenteAtual : "(a congregação não veio)";
  };
  const dirigenteNaEstrutura = async () => {
    const r = await chamarRota("GestaoCongregacoes/index.js", { metodo: "GET", token: geral() });
    const c = (Array.isArray(r.body) ? r.body : []).find((x) => Number(x.congregacaoId) === cong);
    return r.status === 200 && c ? c.dirigenteAtual : "(a congregação não veio)";
  };
  const meusPapeis = async (token) => {
    const r = await chamarRota("GestaoDelegacoes/index.js", { metodo: "GET", token });
    return r.status === 200 ? r.body.meusPapeis.map((p) => Number(p.liderancaId)) : `status ${r.status}`;
  };
  const recebidas = async () => {
    const r = await chamarRota("GestaoDelegacoes/index.js", { metodo: "GET", token: await entrar(ID.auxiliar) });
    return r.status === 200 ? r.body.recebidas.length : -1;
  };
  const NOME_DIRIGENTE = "Dirigente Até O Fim Do Ano E2E157";

  for (const [hora, iso] of [["21h00", AS_21H], ["23h59", AS_23H59]]) {
    console.log(`== 1. às ${hora} de 31/12 (já 01/01 em UTC): o acesso ainda vale em todo lugar ==`);
    RELOGIO.fixar(iso);
    ok(hojeBrasilia() === ULTIMO_DIA, `às ${hora} o dia de Belém ainda é 31/12`, hojeBrasilia());
    ok((await dirigenteNoSite()) === NOME_DIRIGENTE, `às ${hora}: o site mostra o dirigente da congregação`);
    ok((await dirigenteNaEstrutura()) === NOME_DIRIGENTE, `às ${hora}: a Estrutura mostra o dirigente da congregação`);
    const tk = await entrar(ID.dirigente);
    const lista = await chamarRota("GestaoCongregacoes/index.js", { metodo: "GET", token: tk });
    ok(lista.status === 200, `às ${hora}: o dirigente entra e lê as congregações (o login e as consultas no mesmo dia)`, resumo(lista));
    const papeis = await meusPapeis(tk);
    ok(Array.isArray(papeis) && papeis.includes(liderancaDirigente), `às ${hora}: o papel dele aparece em "Delegações" (meus papéis)`, papeis);
    ok((await recebidas()) === 1, `às ${hora}: o auxiliar ainda vê a delegação recebida até 31/12`);
  }

  console.log("== 2. a delegação até 31/12: às 23h59 ainda se cria; à 00h00 de 01/01 já não ==");
  RELOGIO.fixar(AS_23H59);
  const de2359 = await chamarRota("GestaoDelegacoes/index.js", { metodo: "POST", token: await entrar(ID.dirigente),
    corpo: { liderancaId: liderancaDirigente, delegadoMembroId: ID.auxiliar, dataInicio: ULTIMO_DIA, dataFim: ULTIMO_DIA } });
  ok(de2359.status === 201, "às 23h59 de 31/12 a delegação até 31/12 se cria", resumo(de2359));
  RELOGIO.fixar(A_MEIA_NOITE);
  const antesDaMeiaNoite = await escalar("SELECT COUNT(*) FROM DelegacoesAcesso WHERE DeleganteMembroId = @m", { m: ID.dirigente });
  const de0000 = await chamarRota("GestaoDelegacoes/index.js", { metodo: "POST", token: await entrar(ID.dirigente),
    corpo: { liderancaId: liderancaDirigente, delegadoMembroId: ID.auxiliar, dataInicio: ULTIMO_DIA, dataFim: ULTIMO_DIA } });
  ok(de0000.body && de0000.body.sucesso === false && /já passou/.test(de0000.body.mensagem || "")
    && (await escalar("SELECT COUNT(*) FROM DelegacoesAcesso WHERE DeleganteMembroId = @m", { m: ID.dirigente })) === antesDaMeiaNoite,
    "à 00h00 de 01/01 a delegação até 31/12 é recusada (já passou), sem gravar", resumo(de0000));

  console.log("== 3. à 00h00 de 01/01: o acesso acabou em todo lugar ao mesmo tempo ==");
  ok(hojeBrasilia() === "2028-01-01", "à 00h00 o dia de Belém é 01/01/2028", hojeBrasilia());
  ok((await dirigenteNoSite()) === null, "à 00h00: o site já não mostra o dirigente");
  ok((await dirigenteNaEstrutura()) === null, "à 00h00: a Estrutura já não mostra o dirigente");
  const tk0 = await entrar(ID.dirigente);
  const lista0 = await chamarRota("GestaoCongregacoes/index.js", { metodo: "GET", token: tk0 });
  ok(lista0.status === 403, "à 00h00: o login já não dá a permissão \"pessoas\" ao dirigente", resumo(lista0));
  const papeis0 = await meusPapeis(tk0);
  ok(Array.isArray(papeis0) && !papeis0.includes(liderancaDirigente), "à 00h00: o papel vencido sai de \"Delegações\" (meus papéis)", papeis0);
  ok((await recebidas()) === 0, "à 00h00: o auxiliar já não vê a delegação recebida");

  console.log("== 4. o prazo em meses dado às 21h de 31/12 conta do dia de Belém ==");
  RELOGIO.fixar(AS_21H);
  const ate = () => escalar("SELECT CONVERT(char(10), AtivoAte, 23) FROM Lideranca WHERE MembroId = @m", { m: ID.novo });
  const umMes = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: geral(), corpo: { membroId: ID.novo, papelId: papelAuxiliar, escopoTipo: "CONGREGACAO", escopoId: cong, duracaoMeses: 1 } });
  const ate1 = await ate();
  ok(umMes.body && umMes.body.sucesso === true && ate1 === "2028-01-31", "o acesso novo de 1 mês, dado às 21h de 31/12, vale até 31/01/2028 (não 01/02)", `${resumo(umMes)} ${ate1}`);
  RELOGIO.fixar(AS_21H);
  const doisMeses = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: geral(), corpo: { membroId: ID.novo, papelId: papelAuxiliar, escopoTipo: "CONGREGACAO", escopoId: cong, duracaoMeses: 2 } });
  const ate2 = await ate();
  ok(doisMeses.body && doisMeses.body.sucesso === true && ate2 === "2028-02-29", "a renovação por 2 meses, às 21h de 31/12, vai a 29/02/2028 (não 01/03)", `${resumo(doisMeses)} ${ate2}`);

  console.log("== 5. os avisos da segurança: a delegação vale até o fim do dia de Belém, como no login ==");
  RELOGIO.fixar(MEIO_DIA);
  const crise = require(path.join(API, "shared/criseSegurancaDb.js"));
  const NOME_SEGURANCA = "Segurança da Congregação E2E157";
  const criouSeg = await chamarRota("GestaoCatalogos/index.js", { metodo: "POST", token: geral(), binding: { catalogo: "papeis" }, corpo: { nome: NOME_SEGURANCA, nivel: "CONGREGACAO", permissoes: ["seguranca_congregacao"] } });
  const papelSeg = await escalar("SELECT PapelId FROM Papeis WHERE Nome = @n", { n: NOME_SEGURANCA });
  ok(!!papelSeg, "o papel da segurança da congregação criado pela rota da tela", resumo(criouSeg));
  const lidSeg = (await q(`INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) OUTPUT INSERTED.LiderancaId
    VALUES (@m, @p, 'CONGREGACAO', @c)`, { m: ID.seguranca, p: papelSeg, c: cong }))[0].LiderancaId;
  const delSeg = await chamarRota("GestaoDelegacoes/index.js", { metodo: "POST", token: await entrar(ID.seguranca),
    corpo: { liderancaId: lidSeg, delegadoMembroId: ID.guarda, dataInicio: ULTIMO_DIA, dataFim: ULTIMO_DIA, motivo: "Férias de mentira E2E157" } });
  ok(delSeg.status === 201, "ao meio-dia de 31/12 quem cuida da segurança delega o papel até 31/12", resumo(delSeg));
  // a congregação do roteiro não tem plano de emergência: o aviso "SEGURANCA_PLANO_REVISAO" vai a quem cuida da segurança dela
  const avisados = async () => (await crise.detectar(await obterPool(), "SEGURANCA_PLANO_REVISAO")).flatMap((a) => a.destinatarios.map((d) => Number(d.membroId)));
  for (const [hora, iso, vale] of [["12h00 de 31/12", MEIO_DIA, true], ["21h00 de 31/12", AS_21H, true], ["23h59 de 31/12", AS_23H59, true], ["00h00 de 01/01", A_MEIA_NOITE, false]]) {
    RELOGIO.fixar(iso);
    const lista = await avisados();
    ok(lista.includes(ID.seguranca), `${hora}: quem cuida da segurança recebe o aviso da congregação sem plano`);
    ok(lista.includes(ID.guarda) === vale, `${hora}: quem recebeu a delegação até 31/12 ${vale ? "ainda recebe" : "já não recebe"} o aviso (como no login)`);
  }
}

principal().then(() => fim("e2e-157 (o fim do acesso no dia de Belém)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); try { L.shimEncerrar(); } catch { } process.exitCode = 1; });
