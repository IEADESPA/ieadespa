// e2e-112-saida-e-o-resto.js — a saída do rol e o que está em volta dela (#78, 23/12/2026), contra o SQL Server de verdade e pela rota. Só dados de mentira:
//  - quem pode tirar quem: o cargo acima, a confirmação recente e a última pessoa que administra os acessos (na carta pedida pela secretaria, no falecimento e na
//    reunião da Câmara); quem pede por si sai em qualquer situação;
//  - a transferência que esperava o destino: a saída a cancela, e ninguém a aceita depois;
//  - juntar duas fichas quando uma já saiu, e desfazer a junção.
// Roda sobre a cenario-prod com a 231 (`BASE=cenario-prod-231 bash rodar.sh roteiro e2e-112-saida-e-o-resto.js`), sozinho: encerra o acesso dos outros administradores.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-do-e2e-112-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, um, pelaEntrada } = L;

const LOCAL = 991201, GERAL1 = 991202, GERAL2 = 991203, DA_AREA = 991204, ADMIN = 991205, TITO = 991206, ULA = 991207, JUNTA_A = 991208, JUNTA_B = 991209, DUAS_A = 991210, DUAS_B = 991211, ABA = 991212, PROCESSO = 991213, LIMPO = 991214, QUIM_A = 991215, QUIM_B = 991216;
const NOME = (n) => `${n} E2E112`;
const dias = (hoje, n) => new Date(Date.parse(`${hoje}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const sim = (r) => !!(r.body && r.body.sucesso === true);
const ficha = (id) => um(`SELECT Status, SituacaoMembro, CongregacaoId, CargoMinisterial, MotivoSaida, CONVERT(char(10), DataSaida, 23) AS DataSaida FROM MembroReferencia WHERE MembroId = ${id}`);
const saidas = (id) => q(`SELECT SaidaId, PedidoComo, PedidoPorMembroId, VoltouEm FROM SaidasDoRol WHERE MembroId = ${id} ORDER BY SaidaId`);
function juntos(specs) {
  const t0 = Date.now() + 5000;
  return Promise.all(specs.map((spec) => new Promise((resolve) => {
    const p = require("child_process").spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), L.path.join(__dirname, "worker.js"), JSON.stringify({ t0, ...spec })], { env: process.env });
    let texto = ""; p.stdout.on("data", (d) => { texto += d; });
    p.on("exit", () => { const m = texto.split("\n").find((x) => x.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
}

async function principal() {
  const hoje = L.hojeBr();
  const pool = await L.obterPool();
  await L.importacaoConcluida();
  const { sairDoRol } = require(L.path.join(L.API, "shared/saidaRol.js"));
  const [c, outra] = await q("SELECT TOP 2 CongregacaoId AS id, Nome AS nome, AreaId AS area FROM Congregacoes WHERE Ativa = 1 AND AreaId IS NOT NULL ORDER BY CongregacaoId");
  const pessoa = (id, nome, extra = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, DataBatismo, DataAfastamento)
    VALUES (@id, @nome, N'ATIVO', @s, @c, N'M', @n, '2010-01-03', '2010-01-03', @af)`, { id, nome: NOME(nome), s: extra.situacao || "EM_COMUNHAO", c: extra.c || c.id, n: extra.nasc || "1975-07-07", af: extra.desde || null });
  for (const [id, nome, extra] of [[LOCAL, "Lara Local"], [GERAL1, "Gilda Geral"], [GERAL2, "Gil Geral"], [DA_AREA, "Dario Da Área"], [ADMIN, "Ana Administra"], [TITO, "Tito Transfere"], [ULA, "Ula Transfere"],
    [JUNTA_A, "Jonas Repetido"], [JUNTA_B, "Jonas Repetido"], [DUAS_A, "Davi Dobrado"], [DUAS_B, "Davi Dobrado"], [ABA, "Abel Abandono", { situacao: "SEM_COMUNHAO", desde: dias(hoje, -200) }], [PROCESSO, "Nilo Processo"], [LIMPO, "Nilo Limpo"], [QUIM_A, "Quim Dobrado"], [QUIM_B, "Quim Dobrado"]]) await pessoa(id, nome, extra);

  const fator = { via: "CHAVE", em: Date.now() };
  const dados = (nome, nivel, congs, permissoes, comFator = true) => ({ nome: NOME(nome), via: "SENHA", ...(comFator ? { fator } : {}), nivel, escopoCongregacoes: congs, permissoes });
  const local = L.sessao(LOCAL, dados("Lara", "CONGREGACAO", [c.nome], ["pessoas"])), semFator = L.sessao(LOCAL, dados("Lara", "CONGREGACAO", [c.nome], ["pessoas"], false));
  const geral = L.sessao(GERAL1, dados("Gilda", "GLOBAL", "TODAS", ["pessoas", "disciplina", "permissoes"]));
  const rol = (token, acao, id, resto = {}) => pelaEntrada("SaidasDoRol", { token, acao, id, ...resto });
  const pedir = (token, membroId) => rol(token, "pedir", undefined, { metodo: "POST", corpo: { membroId, destino: "Belém - PA", filhos: [] } });
  const falecer = (token, membroId) => rol(token, "falecimento", undefined, { metodo: "POST", corpo: { membroId, data: hoje, informadoPor: "a família", viuvez: false } });

  console.log("== quem pode tirar quem ==");
  const papelArea = await escalar("SELECT TOP 1 PapelId FROM Papeis WHERE Permissoes LIKE N'%pessoas%' AND Nome LIKE N'%rea%' ORDER BY PapelId");
  const papelAdmin = await escalar("SELECT TOP 1 PapelId FROM Papeis WHERE ',' + REPLACE(REPLACE(REPLACE(REPLACE(Permissoes, '[', ''), ']', ''), '\"', ''), ' ', '') + ',' LIKE N'%,permissoes,%' ORDER BY PapelId");
  ok(!!papelArea && !!papelAdmin, "os papéis do teste existem na base", [papelArea, papelAdmin]);
  await q(`INSERT INTO Lideranca (MembroId, Tipo, Escopo, PapelId, EscopoTipo, EscopoId) VALUES (${DA_AREA}, N'Secretário', N'área', @p, N'AREA', @a), (${ADMIN}, N'Administrador', N'geral', @g, N'GLOBAL', NULL)`, { p: papelArea, g: papelAdmin, a: c.area });
  const continua = async (id) => (await ficha(id)).Status === "ATIVO" && (await saidas(id)).length === 0;
  ok((await pedir(local, DA_AREA)).status === 403 && (await falecer(local, DA_AREA)).status === 403 && (await continua(DA_AREA)), "o cargo da área: a secretaria da congregação não tira pela carta nem pelo falecimento");
  ok((await pedir(semFator, DA_AREA)).status === 428 || (await pedir(semFator, DA_AREA)).status === 403, "sem a confirmação recente, quem tem cargo não sai pelo balcão");
  ok(sim(await pedir(geral, DA_AREA)) && (await ficha(DA_AREA)).Status === "DESLIGADO", "a Geral tira");
  // a última pessoa que administra os acessos
  await q(`UPDATE Lideranca SET AtivoAte = '2000-01-01' WHERE MembroId <> ${ADMIN};
           INSERT INTO SenhasPessoa (MembroId, SenhaHash) VALUES (${ADMIN}, N'hash de mentira')`);
  for (const [nome, fazer] of [["a carta pedida pela secretaria", pedir], ["o falecimento", falecer]]) {
    const r = await fazer(geral, ADMIN);
    ok(!sim(r) && (await continua(ADMIN)), `${nome} não tira a última pessoa que administra os acessos`, r.body);
  }
  await q(`UPDATE MembroReferencia SET SituacaoMembro = N'SEM_COMUNHAO', DataAfastamento = @d WHERE MembroId = ${ADMIN};
           INSERT INTO ProcedimentosAbandono (MembroId, Tipo, Status, DataNotificacao, PrazoDias, AbertoPor, ConferidoPor, ConferidoEm) VALUES
             (${ADMIN}, N'MATERIAL', N'CONFERIDO', @n, 15, ${LOCAL}, ${GERAL2}, @h), (${ABA}, N'MATERIAL', N'CONFERIDO', @n, 15, ${LOCAL}, ${GERAL2}, @h)`, { d: dias(hoje, -200), n: dias(hoje, -20), h: hoje });
  const casos = await q(`SELECT ProcedimentoId AS id FROM ProcedimentosAbandono WHERE MembroId IN (${ADMIN}, ${ABA})`);
  const camara = await pelaEntrada("Abandono", { token: geral, acao: "reuniao", metodo: "POST", corpo: { data: hoje, ata: "12/2026", casos: casos.map((x) => ({ id: x.id, resultado: "APROVADO" })) } });
  ok(!sim(camara) && (await ficha(ADMIN)).Status === "ATIVO" && (await ficha(ABA)).Status === "ATIVO" && (await escalar(`SELECT COUNT(*) FROM ProcedimentosAbandono WHERE MembroId IN (${ADMIN}, ${ABA}) AND Status = N'CONFERIDO'`)) === 2,
    "a Câmara também não, e a reunião inteira fica por registrar", camara.body);
  await q(`UPDATE MembroReferencia SET SituacaoMembro = N'EM_COMUNHAO', DataAfastamento = NULL WHERE MembroId = ${ADMIN}`);
  const propria = await sairDoRol(pool, { membroId: ADMIN, dia: hoje });
  ok(propria.ok && propria.ultimoAdministrador === true && (await ficha(ADMIN)).Status === "DESLIGADO", "ela mesma sai, em qualquer situação", propria);

  console.log("== o que a secretaria sem a disciplina vê antes de pedir ==");
  await q(`INSERT INTO ProcessosDisciplinares (MembroId, Status, DataAbertura) VALUES (${PROCESSO}, N'EM_ANDAMENTO', @h)`, { h: hoje }).catch((e) => ok(false, "o processo do teste", e.message));
  const [comProcesso, semProcesso] = [await rol(local, "previa", PROCESSO), await rol(local, "previa", LIMPO)];
  ok(sim(comProcesso) && JSON.stringify(comProcesso.body.situacao) === JSON.stringify(semProcesso.body.situacao), "a mesma situação, com e sem processo", [comProcesso.body, semProcesso.body.situacao]);

  console.log("== a transferência que esperava o destino ==");
  const transferir = (id) => q(`INSERT INTO TransferenciasCongregacao (MembroId, CongregacaoOrigemId, CongregacaoDestinoId, Regra, PedidoComo, PedidoPor, Situacao) OUTPUT INSERTED.TransferenciaId AS id
    VALUES (${id}, @o, @d, N'ENTRE_AREAS', N'ORIGEM', ${LOCAL}, N'PENDENTE')`, { o: c.id, d: outra.id }).then((r) => r[0].id);
  const regra = await escalar("SELECT definition FROM sys.check_constraints WHERE parent_object_id = OBJECT_ID(N'dbo.TransferenciasCongregacao') AND definition LIKE N'%Regra%'");
  const tTito = await transferir(TITO).catch((e) => { console.log("   a regra do banco:", regra, e.message); return null; });
  ok(!!tTito && (await sairDoRol(pool, { membroId: TITO, dia: hoje })).ok, "a pessoa com transferência pendente sai");
  const situacao = (id) => escalar(`SELECT Situacao FROM TransferenciasCongregacao WHERE TransferenciaId = ${id}`);
  ok((await situacao(tTito)) === "CANCELADA", "a transferência se cancela junto");
  await q(`UPDATE TransferenciasCongregacao SET Situacao = N'PENDENTE', CanceladoPor = NULL, CanceladoEm = NULL WHERE TransferenciaId = ${tTito}`);
  const aceitar = (id) => ({ funcao: { modulo: "transferenciasDb", nome: "decidir", args: [{ transferenciaId: id, aceitar: true, decididoComo: "GERAL", por: GERAL2, destinoEsperadoId: null }] } });
  const { decidir } = require(L.path.join(L.API, "shared/transferenciasDb.js"));
  const depois = await decidir(pool, aceitar(tTito).funcao.args[0]);
  ok(depois.sucesso === false && (await ficha(TITO)).CongregacaoId === c.id && (await ficha(TITO)).Status === "DESLIGADO", "ninguém aceita a transferência de quem já saiu", depois);
  const tUla = await transferir(ULA);
  const corrida = await juntos([{ funcao: { modulo: "saidaRol", nome: "sairDoRol", args: [{ membroId: ULA, filhos: [], destino: null, dia: hoje }] } }, aceitar(tUla)]);
  const fu = await ficha(ULA), aceita = !!(corrida[1].resultado && corrida[1].resultado.sucesso), st = await situacao(tUla);
  ok(corrida[0].resultado && corrida[0].resultado.ok && fu.Status === "DESLIGADO" && (aceita ? st !== "PENDENTE" && fu.CongregacaoId === outra.id : st === "CANCELADA" && fu.CongregacaoId === c.id),
    "a saída e o aceite ao mesmo tempo: a pessoa sai, e a transferência não fica pendente", [corrida, fu, st]);

  console.log("== juntar as fichas de quem já saiu ==");
  const F = (acao, { metodo = "GET", corpo, query } = {}) => pelaEntrada("FichasRepetidas", { metodo, token: geral, acao, corpo, query });
  const juntar = async (a, b) => { const cmp = await F("comparar", { query: { a, b } }); return F("juntar", { metodo: "POST", corpo: { a, b, escolhas: {}, versao: cmp.body && cmp.body.versao } }); };
  ok((await sairDoRol(pool, { membroId: JUNTA_B, dia: hoje })).ok, "a ficha repetida saiu pelo aplicativo");
  const j = await juntar(JUNTA_A, JUNTA_B);
  const daFica = await saidas(JUNTA_A);
  ok(sim(j) && daFica.length === 1 && daFica[0].PedidoPorMembroId === JUNTA_A, "a Geral junta: a saída passa inteira para a ficha que fica", [j.status, j.body, daFica]);
  ok(daFica.length === 1 && daFica[0].VoltouEm !== null && (await ficha(JUNTA_A)).Status === "ATIVO", "a ficha que fica está no rol: a saída que veio se fecha", daFica);
  if (sim(j)) {
    const d = await F("desfazer", { metodo: "POST", corpo: { juncaoId: j.body.juncaoId, motivo: "juntadas por engano no teste" } });
    const voltou = await saidas(JUNTA_B);
    ok(sim(d) && voltou.length === 1 && voltou[0].PedidoPorMembroId === JUNTA_B && voltou[0].VoltouEm === null && (await saidas(JUNTA_A)).length === 0, "desfazer devolve a saída à ficha que saiu", [d.body, voltou]);
  }
  for (const id of [DUAS_A, DUAS_B]) await sairDoRol(pool, { membroId: id, dia: hoje });
  const jd = await juntar(DUAS_A, DUAS_B);
  console.log("   as duas saíram:", jd.status, JSON.stringify(jd.body).slice(0, 400), JSON.stringify(await saidas(DUAS_A)), JSON.stringify(await saidas(DUAS_B)));

  // a ficha que fica já teve os dados apagados, e a repetida (desligada pelo caminho antigo) ainda os tem
  await sairDoRol(pool, { membroId: QUIM_A, dia: hoje });
  await q(`UPDATE SaidasDoRol SET DiaSaida = @d, EtapaApagamento = 1, Etapa1Em = SYSUTCDATETIME() WHERE MembroId = ${QUIM_A}; UPDATE MembroReferencia SET DataSaida = @d WHERE MembroId = ${QUIM_A};
           UPDATE MembroReferencia SET Status = N'DESLIGADO', MotivoSaida = N'DESLIGAMENTO', DataSaida = @d WHERE MembroId = ${QUIM_B};
           INSERT INTO EscalasIndisponibilidades (MembroId, DataInicio, DataFim) VALUES (${QUIM_B}, '2025-01-01', '2025-01-05')`, { d: dias(hoje, -60) });
  const etapaDoQuim = () => escalar(`SELECT EtapaApagamento FROM SaidasDoRol WHERE MembroId = ${QUIM_A}`), escalaDoQuim = async () => Number(await escalar(`SELECT COUNT(*) FROM EscalasIndisponibilidades WHERE MembroId = ${QUIM_A}`));
  const jq = await juntar(QUIM_A, QUIM_B);
  ok(sim(jq) && (await escalaDoQuim()) === 1 && Number(await etapaDoQuim()) === 0, "o que a repetida trouxe volta para a fila do apagamento", [jq.body, await escalaDoQuim(), await etapaDoQuim()]);
  if (sim(jq)) {
    const dq = await F("desfazer", { metodo: "POST", corpo: { juncaoId: jq.body.juncaoId, motivo: "juntadas por engano no teste" } });
    ok(sim(dq) && Number(await etapaDoQuim()) === 1 && (await escalaDoQuim()) === 0, "desfazer repõe o que já estava feito", [dq.body, await etapaDoQuim()]);
  }

  fim("e2e-112 a saída e o resto");
}
principal().catch((e) => { console.error(e); process.exit(1); });
