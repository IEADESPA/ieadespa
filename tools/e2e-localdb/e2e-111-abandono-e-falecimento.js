// e2e-111-abandono-e-falecimento.js — as saídas do rol sem carta (FASE 10, Membros, missão B, fatias 4 e 5, #78; rodadas 29 e 31), contra o SQL Server de
// verdade e pela rota. Só dados de mentira. O abandono: a congregação pede, a pessoa tem 15 dias, a Geral confere (quem pediu não confere) e a Câmara de
// liderança decide; a reunião é tudo ou nada. O falecimento: a data, quem informou, a viuvez e a ficha guardada. Em cada parte: o alcance (a pessoa ou o caso de
// fora responde igual ao que não existe), quem só vê, e os pedidos ao mesmo tempo, cada um no seu processo (worker.js).
// Roda sobre a cenario-prod com a 521 (`BASE=cenario-prod-521 bash rodar.sh roteiro e2e-111-abandono-e-falecimento.js`).
const L = require("./lib");
const { ok, fim, q, escalar, um, pelaEntrada } = L;

const DEBORA = 991111, PEDRO = 991112, RITA = 991113, LINO = 991114, IVO = 991115, JOSE = 991116, ZELIA = 991117, FILHO = 991118, NETO = 991119, DE_FORA = 991120, GERAL1 = 991121, GERAL2 = 991122, SARA = 991123, CIDA = 991124,
  TOMAS = 991125, VERA = 991126, PAI = 991127, MAE = 991128, BIA = 991129, ATRASO = 991130;
const TODOS = [DEBORA, PEDRO, RITA, LINO, IVO, JOSE, ZELIA, FILHO, NETO, DE_FORA, GERAL1, GERAL2, SARA, CIDA, TOMAS, VERA, PAI, MAE, BIA, ATRASO], lista = TODOS.join(", ");
const NOME = (n) => `${n} E2E111`;

async function limpar() {
  await q(`DELETE FROM ApagamentoDoRol WHERE MembroId IN (${lista});
           DELETE FROM SaidasDoRol WHERE MembroId IN (${lista});
           DELETE FROM Falecimentos WHERE MembroId IN (${lista});
           DELETE FROM ProcedimentosAbandono WHERE MembroId IN (${lista});
           DELETE FROM Notificacoes WHERE DestinatarioMembroId IN (${lista});
           DELETE FROM CartasTransito WHERE MembroId IN (${lista});
           DELETE FROM VinculosFamiliares WHERE MembroId IN (${lista}) OR MembroParenteId IN (${lista});
           DELETE FROM Lideranca WHERE MembroId IN (${lista});
           DELETE FROM CargosMinisteriaisHistorico WHERE MembroId IN (${lista});
           DELETE FROM MembroReferencia WHERE MembroId IN (${lista})`);
}
const dias = (hoje, n) => new Date(Date.parse(`${hoje}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const ficha = (id) => um(`SELECT Status, SituacaoMembro, EstadoCivil, CONVERT(char(10), DataSaida, 23) AS DataSaida, MotivoSaida FROM MembroReferencia WHERE MembroId = ${id}`);
const caso = (id) => um(`SELECT TOP 1 ProcedimentoId AS id, Status, MotivoEncerramento AS Motivo, EncerradoPor, ConferidoPor, HomologadoPor, AtaNumero AS Ata, MotivoDevolucao, PedidoOnde, RespostaMembro AS Resposta, CargosNaSaida AS Cargos,
    CONVERT(char(10), DataHomologacao, 23) AS Reuniao FROM ProcedimentosAbandono WHERE MembroId = ${id} ORDER BY ProcedimentoId DESC`);
// cada pedido num processo e numa conexão, todos na mesma hora
function juntos(specs) {
  const t0 = Date.now() + 5000;
  return Promise.all(specs.map((spec) => new Promise((resolve) => {
    const p = require("child_process").spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), L.path.join(__dirname, "worker.js"), JSON.stringify({ t0, ...spec })], { env: process.env });
    let texto = ""; p.stdout.on("data", (d) => { texto += d; });
    p.on("exit", () => { const m = texto.split("\n").find((x) => x.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
}
const sim = (r) => !!(r.body && r.body.sucesso === true);

async function principal() {
  const hoje = L.hojeBr();
  await limpar();
  const [c, outra] = await q("SELECT TOP 2 CongregacaoId AS id, Nome AS nome FROM Congregacoes WHERE Ativa = 1 ORDER BY CongregacaoId");
  const gente = [[DEBORA, "Débora Secretária", "F", "EM_COMUNHAO"], [PEDRO, "Pedro Ausente", "M", "SEM_COMUNHAO", 120], [RITA, "Rita Volta", "F", "SEM_COMUNHAO", 100], [LINO, "Lino Ausente", "M", "SEM_COMUNHAO", 200],
    [IVO, "Ivo Recente", "M", "SEM_COMUNHAO", 89], [JOSE, "José Falecido", "M", "EM_COMUNHAO"], [ZELIA, "Zélia Esposa", "F", "EM_COMUNHAO"], [FILHO, "Fábio Filho", "M", "EM_COMUNHAO"], [NETO, "Nilo Neto", "M", "CONGREGADO"],
    [DE_FORA, "Pessoa De Fora", "M", "SEM_COMUNHAO", 150], [GERAL1, "Gilda Geral", "F", "EM_COMUNHAO"], [GERAL2, "Gil Geral", "M", "EM_COMUNHAO"], [SARA, "Sara Corrida", "F", "EM_COMUNHAO"], [CIDA, "Cida Ausente", "F", "SEM_COMUNHAO", 95]];
  for (const [id, nome, sexo, situacao, desde] of gente) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, DataBatismo, EstadoCivil, DataAfastamento, CargoMinisterial)
             VALUES (@id, @nome, N'ATIVO', @situacao, @c, @sexo, '1945-05-05', '1979-01-07', '1979-01-07', @civil, @desde, @cargo)`,
    { id, nome: NOME(nome), situacao, sexo, c: id === DE_FORA ? outra.id : c.id, civil: id === JOSE || id === ZELIA ? "CASADO" : null, desde: desde ? dias(hoje, -desde) : null, cargo: id === JOSE ? "PRESBITERO" : null });
  }
  const tipo = (codigo) => escalar(`SELECT TipoVinculoId FROM TiposVinculoFamiliar WHERE Codigo = N'${codigo}'`);
  await q(`INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId) VALUES (${ZELIA}, ${JOSE}, @cj), (${JOSE}, ${FILHO}, @pf), (${FILHO}, ${NETO}, @pf)`, { cj: await tipo("CONJUGE"), pf: await tipo("PAI_FILHO") });
  const papel = await escalar("SELECT TOP 1 PapelId FROM Papeis WHERE Nome = N'Tesoureiro Local'");
  await q(`INSERT INTO Lideranca (MembroId, Tipo, Escopo, PapelId, EscopoTipo, EscopoId, AtivoAte) VALUES (${PEDRO}, N'Tesoureiro', N'congregação', @p, N'CONGREGACAO', @c, NULL), (${JOSE}, N'Tesoureiro', N'congregação', @p, N'CONGREGACAO', @c, NULL);
           INSERT INTO CargosMinisteriaisHistorico (MembroId, Cargo, Desde, Ate, Origem) VALUES (${JOSE}, N'PRESBITERO', '1998-03-01', NULL, N'CADASTRO');
           INSERT INTO CartasTransito (MembroId, Tipo, Destino, SolicitadoPor, Status) VALUES (${JOSE}, N'MUDANCA', N'Igreja antiga', ${JOSE}, N'SOLICITADA')`, { p: papel, c: c.id });

  const fator = { via: "CHAVE", em: Date.now() };
  const daDebora = { nome: NOME("Débora Secretária"), via: "SENHA", fator, nivel: "CONGREGACAO", escopoCongregacoes: [c.nome], permissoes: ["pessoas", "estrutura"] };
  const daGeral = (nome, permissoes = ["pessoas", "disciplina", "estrutura"]) => ({ nome, via: "SENHA", fator, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes });
  const local = L.sessao(DEBORA, daDebora), soVe = L.LIDER(DEBORA, ["pessoas_ver"], [c.nome]), alheia = L.LIDER(DEBORA, ["pessoas"], [outra.nome]);
  const geral1 = L.sessao(GERAL1, daGeral("Gilda")), semDisciplina = L.sessao(GERAL2, daGeral("Gil", ["pessoas"]));
  const ab = (token, acao, id) => pelaEntrada("Abandono", { token, acao, id });
  const abPost = (token, acao, corpo) => pelaEntrada("Abandono", { token, acao, metodo: "POST", corpo });
  const abertos = (id) => escalar(`SELECT COUNT(*) FROM ProcedimentosAbandono WHERE MembroId = ${id}`);

  console.log("== a migração 521 ==");
  ok(!!(await escalar("SELECT OBJECT_ID(N'dbo.Falecimentos', N'U')")) && (await escalar("SELECT COUNT(*) FROM NotificacaoRegras WHERE Chave LIKE N'ABANDONO[_]%' OR Chave = N'SAIDA_NAO_APAGADA'")) === 5, "a tabela do falecimento e as cinco regras de aviso, uma vez cada");
  const barrou = await q(`INSERT INTO ProcedimentosAbandono (MembroId, Tipo, Status, DataNotificacao, AbertoPor, MotivoEncerramento)
    VALUES (${PEDRO}, N'MATERIAL', N'ARQUIVADO', @h, ${DEBORA}, N'XPTO')`, { h: hoje }).then(() => false, () => true);
  ok(barrou && (await abertos(PEDRO)) === 0, "o banco não aceita um motivo que não existe");

  console.log("== o pedido da congregação ==");
  const painel = await ab(local);
  const noRadar = (r, id) => r.body.radar.find((x) => x.membroId === id);
  ok(painel.status === 200 && noRadar(painel, PEDRO) && noRadar(painel, PEDRO).dias === 120 && !noRadar(painel, IVO) && !noRadar(painel, DE_FORA) && !noRadar(painel, JOSE), "o radar: só quem passou de 90 dias, da congregação dela", painel.body);
  const previa = await ab(local, "previa", PEDRO);
  ok(sim(previa) && previa.body.prazoAte === dias(hoje, 15) && previa.body.cargos.some((x) => /Tesoureiro/.test(x)) && previa.body.pedidoPor.onde === `secretaria de ${c.nome}`, "a prévia: o prazo, o que fica vago e quem pede", previa.body);
  const deFora = await abPost(local, "pedir", { membroId: DE_FORA }), ninguem = await abPost(local, "pedir", { membroId: 2147483000 });
  ok(deFora.body.sucesso === false && JSON.stringify(deFora.body) === JSON.stringify(ninguem.body) && (await abertos(DE_FORA)) === 0, "a pessoa de outra congregação: a mesma resposta da que não existe", [deFora.body, ninguem.body]);
  ok((await abPost(soVe, "pedir", { membroId: PEDRO })).status === 403 && (await pelaEntrada("Abandono", { acao: "pedir", metodo: "POST", corpo: { membroId: PEDRO } })).status === 401, "quem só vê: 403; sem sessão: 401");
  ok((await abPost(geral1, "pedir", { membroId: PEDRO })).body.sucesso === false && (await abertos(PEDRO)) === 0, "a Geral não pede: quem pede é a secretaria da congregação");
  ok((await abPost(local, "pedir", { membroId: IVO })).body.sucesso === false && (await abertos(IVO)) === 0, "com 89 dias ainda não se pede");
  const spec = (acao, token, corpo, handler = "abandono") => ({ handler, acao, token, corpo });
  const tDebora = { tipo: "SESSAO", membroId: DEBORA, dados: daDebora }, tGeral = (id, nome) => ({ tipo: "SESSAO", membroId: id, dados: daGeral(nome) });
  const quatro = await juntos([1, 2, 3, 4].map(() => spec("pedir", tDebora, { membroId: PEDRO })));
  ok(quatro.filter(sim).length === 1 && quatro.every((r) => r.status === 200 || r.status === 201) && (await abertos(PEDRO)) === 1, "quatro pedidos ao mesmo tempo: um caso só", quatro);
  const doPedro = await caso(PEDRO);
  ok(doPedro.Status === "NOTIFICADO" && doPedro.PedidoOnde === `secretaria de ${c.nome}` && (await ficha(PEDRO)).Status === "ATIVO", "a pessoa continua no rol, e fica escrito de onde se pediu", doPedro);
  ok((await escalar(`SELECT COUNT(*) FROM Notificacoes WHERE DestinatarioMembroId = ${PEDRO}`)) === 1, "o aviso no sino da pessoa");
  for (const id of [RITA, LINO, CIDA]) ok((await abPost(local, "pedir", { membroId: id })).status === 201, `o pedido de ${id}`);

  console.log("== a resposta da pessoa ==");
  const rita = L.PIN(RITA);
  const aviso = await pelaEntrada("MeuAvisoAbandono", { token: rita, query: { matricula: RITA } });
  ok(sim(aviso) && aviso.body.aviso && aviso.body.aviso.prazoAte === dias(hoje, 15) && aviso.body.aviso.congregacao === c.nome, "a pessoa vê o aviso, com o prazo", aviso.body);
  const alheio = await pelaEntrada("MeuAvisoAbandono", { token: rita, query: { matricula: PEDRO } });
  ok(alheio.status === 401 || alheio.status === 403, "ninguém vê o aviso de outra pessoa", alheio.status);
  const volta = await pelaEntrada("MeuAvisoAbandono", { token: rita, acao: "responder", metodo: "POST", corpo: { matricula: RITA, resposta: "VOLTAR" } });
  const daRita = await caso(RITA);
  ok(sim(volta) && daRita.Status === "ARQUIVADO" && daRita.Motivo === "VOLTOU" && daRita.EncerradoPor === null && daRita.Resposta === "VOLTAR", "“quero voltar” arquiva o pedido", [volta.body, daRita]);
  ok((await escalar(`SELECT COUNT(*) FROM Notificacoes WHERE DestinatarioMembroId = ${DEBORA} AND ReferenciaId = @id`, { id: daRita.id })) === 1, "quem pediu fica sabendo");
  const quisVoltar = noRadar(await ab(local), RITA);
  ok(quisVoltar && quisVoltar.quisVoltarEm === hoje, "o radar diz que ela quis voltar", quisVoltar);
  ok((await pelaEntrada("MeuAvisoAbandono", { token: rita, acao: "responder", metodo: "POST", corpo: { matricula: RITA, resposta: "PASTOR" } })).body.sucesso === false, "a segunda resposta: o aviso já não está aberto");

  console.log("== a conferência da Geral ==");
  const cPedro = doPedro.id, cLino = (await caso(LINO)).id, cCida = (await caso(CIDA)).id;
  ok((await abPost(geral1, "conferir", { id: cPedro })).body.sucesso === false && (await caso(PEDRO)).Status === "NOTIFICADO", "antes dos 15 dias a Geral não confere");
  // os 15 dias passaram: o pedido foi há 16
  await q(`UPDATE ProcedimentosAbandono SET DataNotificacao = @d, CriadoEm = DATEADD(DAY, -16, CriadoEm) WHERE MembroId IN (${PEDRO}, ${LINO}, ${CIDA})`, { d: dias(hoje, -16) });
  ok((await abPost(semDisciplina, "conferir", { id: cPedro })).status === 403 && (await abPost(local, "conferir", { id: cPedro })).status === 403, "sem a permissão, ou fora da Geral: 403");
  ok((await abPost(L.sessao(DEBORA, daGeral("Débora")), "conferir", { id: cPedro })).body.sucesso === false && (await caso(PEDRO)).Status === "NOTIFICADO", "quem pediu não confere");
  ok((await abPost(L.sessao(PEDRO, daGeral("Pedro")), "conferir", { id: cPedro })).body.sucesso === false, "ninguém decide o próprio caso");
  ok(sim(await abPost(geral1, "conferir", { id: cPedro })) && sim(await abPost(geral1, "conferir", { id: cLino })) && (await caso(PEDRO)).ConferidoPor === GERAL1, "a Geral confere: aguardando a Câmara");
  const semMotivo = await abPost(geral1, "devolver", { id: cCida, motivo: " " });
  ok(semMotivo.body.sucesso === false && sim(await abPost(geral1, "devolver", { id: cCida, motivo: "Falta conversar com a família." })) && (await caso(CIDA)).Status === "DEVOLVIDO" && (await caso(CIDA)).MotivoDevolucao === "Falta conversar com a família.",
    "devolver pede o motivo, e a congregação o vê");
  const casoDeFora = await ab(alheia, "caso", cPedro), semCaso = await ab(alheia, "caso", 2147483000);
  ok(casoDeFora.status === 404 && JSON.stringify(casoDeFora.body) === JSON.stringify(semCaso.body) && (await ab(local, "caso", cPedro)).status === 200, "o caso de outra congregação: o mesmo 404 do que não existe");

  console.log("== a reunião da Câmara ==");
  const reuniao = (casos, extra = {}) => ({ data: hoje, ata: "47/2026", casos, ...extra });
  const nadaMudou = async () => (await caso(PEDRO)).Status === "CONFERIDO" && (await caso(LINO)).Status === "CONFERIDO" && (await ficha(PEDRO)).Status === "ATIVO";
  const APROVA = [{ id: cPedro, resultado: "APROVADO" }, { id: cLino, resultado: "NAO_APROVADO" }];
  for (const [corpo, porque] of [[reuniao(APROVA, { data: dias(hoje, 1) }), "a data depois de hoje"], [reuniao(APROVA, { data: dias(hoje, -1) }), "a reunião antes da conferência"], [reuniao(APROVA, { ata: "' OR 1=1" }), "o lixo na ata"],
    [reuniao([...APROVA, { id: 2147483000, resultado: "APROVADO" }]), "um caso que não existe no meio"], [reuniao([...APROVA, { id: cCida, resultado: "APROVADO" }]), "um caso devolvido no meio"]]) {
    ok((await abPost(geral1, "reuniao", corpo)).body.sucesso === false && (await nadaMudou()), `${porque}: nada é registrado`);
  }
  const duas = await juntos([[GERAL1, "Gilda"], [GERAL2, "Gil"]].map(([id, nome]) => spec("reuniao", tGeral(id, nome), reuniao(APROVA))));
  const p = await caso(PEDRO), l = await caso(LINO), fp = await ficha(PEDRO);
  ok(duas.filter(sim).length === 1, "duas pessoas registram a mesma reunião: vale uma", duas);
  ok(p.Status === "HOMOLOGADO" && p.Reuniao === hoje && p.Ata === "47/2026" && /Tesoureiro/.test(p.Cargos) && l.Status === "NAO_APROVADO" && (await ficha(LINO)).Status === "ATIVO", "o aprovado e o não aprovado", [p, l]);
  ok(fp.Status === "DESLIGADO" && fp.DataSaida === hoje && fp.MotivoSaida === "ABANDONO_MATERIAL" && (await escalar(`SELECT COUNT(*) FROM Lideranca WHERE MembroId = ${PEDRO} AND (AtivoAte IS NULL OR AtivoAte > @h)`, { h: hoje })) === 0, "fora do rol, e o cargo vago na hora", fp);
  ok((await escalar(`SELECT COUNT(*) FROM SaidasDoRol WHERE MembroId = ${PEDRO}`)) === 0, "sem carta");
  // a pessoa é avisada da aprovação, e o prazo dela conta desse dia
  ok((await escalar(`SELECT CONVERT(char(10), CienciaEm, 23) FROM ProcedimentosAbandono WHERE ProcedimentoId = ${cPedro}`)) === hoje && (await escalar(`SELECT CienciaEm FROM ProcedimentosAbandono WHERE ProcedimentoId = ${cLino}`)) === null, "a ciência é de hoje, só do aprovado");
  ok((await escalar(`SELECT COUNT(*) FROM Notificacoes WHERE DestinatarioMembroId = ${PEDRO} AND RegraChave = N'ABANDONO_APROVADO'`)) === 1 && (await escalar(`SELECT COUNT(*) FROM Notificacoes WHERE DestinatarioMembroId = ${LINO} AND RegraChave = N'ABANDONO_APROVADO'`)) === 0, "o aviso da aprovação no sino, uma vez, só do aprovado");
  const visto = await ab(geral1, "caso", cPedro);
  ok(visto.body.caso.recursoAte === dias(hoje, 30) && visto.body.caso.cienciaEm === hoje, "o recurso: 30 dias depois da ciência", visto.body.caso);
  // antes da rotina simulada em 31 dias, logo abaixo: ela apaga também os cargos guardados do Pedro
  const vagosDoMes = (await pelaEntrada("SaidasDoRol", { token: local, query: { mes: hoje.slice(0, 7) } })).body.vagos;
  ok(vagosDoMes.some((v) => v.de === NOME("Pedro Ausente") && /Tesoureiro/.test(v.cargo)), "“Ficaram vagos”: o cargo de quem saiu por abandono", vagosDoMes);
  // a reunião registrada com meses de atraso: nada é apagado no mesmo dia
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAfastamento, Telefone) VALUES (${ATRASO}, @n, N'ATIVO', N'SEM_COMUNHAO', @c, N'M', '1970-01-01', @af, N'(91) 98000-1112');
           INSERT INTO ProcedimentosAbandono (MembroId, Tipo, Status, DataNotificacao, PrazoDias, AbertoPor, ConferidoPor, ConferidoEm) VALUES (${ATRASO}, N'MATERIAL', N'CONFERIDO', @d, 15, ${DEBORA}, ${GERAL2}, @cf)`,
  { n: NOME("Aldo Atraso"), c: c.id, af: dias(hoje, -400), d: dias(hoje, -120), cf: dias(hoje, -100) });
  const pool = await L.obterPool();
  const cAtraso = (await caso(ATRASO)).id;
  const tarde = await abPost(geral1, "reuniao", { data: dias(hoje, -90), ata: "12/2026", casos: [{ id: cAtraso, resultado: "APROVADO" }] });
  const { rotinaDiaria, LIGADO } = require(L.path.join(L.API, "shared/apagamentoSaida.js"));
  await q("UPDATE PoliticasRetencao SET Ativo = 1 WHERE Categoria = @l", { l: LIGADO });
  const noDia = await rotinaDiaria(pool, { hoje });
  const telefoneDoAtraso = () => escalar(`SELECT Telefone FROM MembroReferencia WHERE MembroId = ${ATRASO}`);
  ok(sim(tarde) && (await ficha(ATRASO)).Status === "DESLIGADO" && JSON.stringify(tarde.body.semAviso) === JSON.stringify([NOME("Aldo Atraso")]) && noDia.ligado && (await telefoneDoAtraso()) !== null, "a reunião de 90 dias atrás, registrada hoje: o prazo começa hoje", [tarde.body, noDia]);
  const em30 = await rotinaDiaria(pool, { hoje: dias(hoje, 30) }), aindaTem = await telefoneDoAtraso(), em31 = await rotinaDiaria(pool, { hoje: dias(hoje, 31) });
  ok(aindaTem !== null && (await telefoneDoAtraso()) === null, "e a 1ª leva só vem depois dos 30 dias da ciência", [em30, em31]);
  await q("UPDATE PoliticasRetencao SET Ativo = 0 WHERE Categoria = @l", { l: LIGADO });

  console.log("== o falecimento ==");
  const rol = (token, acao, id, resto = {}) => pelaEntrada("SaidasDoRol", { token, acao, id, ...resto });
  const falecer = (token, corpo) => rol(token, "falecimento", undefined, { metodo: "POST", corpo });
  const dia = dias(hoje, -3), dados = { membroId: JOSE, data: dia, informadoPor: "Zélia, a esposa", viuvez: true };
  await q(`INSERT INTO ProcedimentosAbandono (MembroId, Tipo, Status, DataNotificacao, PrazoDias, AbertoPor) VALUES (${JOSE}, N'MATERIAL', N'NOTIFICADO', @h, 15, ${DEBORA})`, { h: hoje });
  const pf = await rol(local, "previa-falecimento", JOSE);
  ok(sim(pf) && pf.body.conjuge && pf.body.conjuge.membroId === ZELIA && pf.body.cargos.some((x) => /Tesoureiro/.test(x)), "a prévia: os cargos e a pergunta da viuvez", pf.body);
  const fora1 = await falecer(alheia, dados), fora2 = await falecer(alheia, { ...dados, membroId: 2147483000 });
  ok(fora1.body.sucesso === false && JSON.stringify(fora1.body) === JSON.stringify(fora2.body) && (await falecer(soVe, dados)).status === 403, "de fora: igual ao que não existe; quem só vê: 403", [fora1.body, fora2.body]);
  for (const [ruim, porque] of [[{ data: dias(hoje, 1) }, "a data depois de hoje"], [{ data: "1940-01-01" }, "antes de nascer"], [{ informadoPor: "  " }, "sem quem informou"], [{ data: "2026-02-31" }, "o dia que não existe"]]) {
    ok((await falecer(local, { ...dados, ...ruim })).body.sucesso === false && (await ficha(JOSE)).Status === "ATIVO", `${porque}: nada é registrado`);
  }
  ok((await falecer(local, { ...dados, membroId: DEBORA })).body.sucesso === false && (await ficha(DEBORA)).Status === "ATIVO", "ninguém registra o próprio falecimento");
  const tres = await juntos([1, 2, 3].map(() => spec("falecimento", tDebora, dados, "saidasDoRol")));
  const f = await ficha(JOSE), linha = await um(`SELECT COUNT(*) OVER () AS N, FalecimentoId, InformadoPor, RegistradoPor, CONVERT(char(10), DataFalecimento, 23) AS Dia, CargosNaSaida FROM Falecimentos WHERE MembroId = ${JOSE}`);
  ok(tres.filter(sim).length === 1 && linha.N === 1 && linha.InformadoPor === "Zélia, a esposa" && linha.RegistradoPor === DEBORA && linha.Dia === dia && /Tesoureiro/.test(linha.CargosNaSaida), "três registros ao mesmo tempo: um só, com quem informou", [tres, linha]);
  ok(f.Status === "FALECIDO" && f.DataSaida === dia && f.MotivoSaida === "FALECIMENTO", "a ficha: falecido, no dia do falecimento", f);
  ok((await ficha(ZELIA)).EstadoCivil === "VIUVO" && (await ficha(ZELIA)).Status === "ATIVO", "a esposa passa a viúva e continua no rol");
  const doJose = await caso(JOSE);
  ok(doJose.Status === "ARQUIVADO" && doJose.Motivo === "FALECEU" && (await escalar(`SELECT Status FROM CartasTransito WHERE MembroId = ${JOSE}`)) === "CANCELADA"
    && (await escalar(`SELECT COUNT(*) FROM Lideranca WHERE MembroId = ${JOSE} AND (AtivoAte IS NULL OR AtivoAte > @h)`, { h: hoje })) === 0, "o abandono aberto, a carta antiga e o cargo se encerram", doJose);
  ok((await escalar(`SELECT COUNT(*) FROM Notificacoes WHERE DestinatarioMembroId IN (${ZELIA}, ${FILHO}, ${JOSE})`)) === 0, "a família não recebe mensagem automática");
  const guardada = await rol(local, "falecido", JOSE);
  ok(sim(guardada) && guardada.body.pessoa.faleceuEm === dia && guardada.body.falecimentoId === linha.FalecimentoId && guardada.body.temCertidao === false && guardada.body.linha.at(-1).texto === "Falecimento"
    && guardada.body.fatos.some(([r, v]) => r === "Família" && v === "a Zélia (viúva), 1 filho, 1 neto") && guardada.body.fatos.some(([r, v]) => r === "Informou" && v.startsWith("Zélia, a esposa")), "a ficha guardada", guardada.body);
  const g1 = await rol(alheia, "falecido", JOSE), g2 = await rol(alheia, "falecido", 2147483000), g3 = await rol(local, "falecido", ZELIA);
  ok(g1.body.sucesso === false && JSON.stringify(g1) === JSON.stringify(g2) && g3.body.sucesso === false && !g3.body.pessoa, "a ficha guardada de fora: a mesma resposta da que não existe; e quem está vivo não tem", [g1, g3.body]);

  // a carta e o falecimento da mesma pessoa, juntos: só um vale
  const dois = await juntos([spec("falecimento", tDebora, { ...dados, membroId: SARA, viuvez: false }, "saidasDoRol"), spec("pedir", tDebora, { membroId: SARA, destino: "Belém - PA", filhos: [] }, "saidasDoRol")]);
  const daSara = await ficha(SARA), cartas = await escalar(`SELECT COUNT(*) FROM SaidasDoRol WHERE MembroId = ${SARA}`), obitos = await escalar(`SELECT COUNT(*) FROM Falecimentos WHERE MembroId = ${SARA}`);
  ok(dois.filter(sim).length === 1 && cartas + obitos === 1 && daSara.Status === (obitos ? "FALECIDO" : "DESLIGADO"), "a carta e o falecimento ao mesmo tempo: vale um só", [dois, daSara, cartas, obitos]);

  console.log("== as corridas da saída ==");
  for (const [id, nome, sexo, nasc] of [[TOMAS, "Tomás Corrida", "M", "1980-01-01"], [VERA, "Vera Corrida", "F", "1980-01-01"], [PAI, "Paulo Pai", "M", "1980-01-01"], [MAE, "Marta Mãe", "F", "1982-01-01"],
    [BIA, "Bia Filha", "F", dias(hoje, -3000)]]) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, DataBatismo) VALUES (@id, @nome, N'ATIVO', @s, @c, @sexo, @nasc, '2015-01-04', @b)`,
      { id, nome: NOME(nome), s: id === BIA ? "CONGREGADO" : "EM_COMUNHAO", c: c.id, sexo, nasc, b: id === BIA ? null : "2015-01-04" });
  }
  await q(`INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId) VALUES (${PAI}, ${BIA}, @pf), (${MAE}, ${BIA}, @pf)`, { pf: await tipo("PAI_FILHO") });
  const sozinho = (membroId, filhos = []) => ({ funcao: { modulo: "saidaRol", nome: "sairDoRol", args: [{ membroId, filhos, destino: null, dia: hoje }] } });
  const saiuSozinho = (r) => !!(r.resultado && r.resultado.ok), cartasDe = (id) => escalar(`SELECT COUNT(*) FROM SaidasDoRol WHERE MembroId = ${id}`);
  const balcao = await juntos([sozinho(TOMAS), spec("pedir", tDebora, { membroId: TOMAS, destino: "Belém - PA", filhos: [] }, "saidasDoRol")]);
  ok(Number(saiuSozinho(balcao[0])) + Number(sim(balcao[1])) === 1 && (await cartasDe(TOMAS)) === 1 && (await ficha(TOMAS)).Status === "DESLIGADO", "a própria pessoa e a secretaria ao mesmo tempo: uma saída só", balcao);

  await q(`UPDATE MembroReferencia SET SituacaoMembro = N'SEM_COMUNHAO', DataAfastamento = @d WHERE MembroId = ${VERA};
           INSERT INTO ProcedimentosAbandono (MembroId, Tipo, Status, DataNotificacao, PrazoDias, AbertoPor, ConferidoPor, ConferidoEm) VALUES (${VERA}, N'MATERIAL', N'CONFERIDO', @n, 15, ${DEBORA}, ${GERAL2}, @h)`,
  { d: dias(hoje, -200), n: dias(hoje, -20), h: hoje });
  const cVera = (await caso(VERA)).id;
  const comCamara = await juntos([sozinho(VERA), spec("reuniao", tGeral(GERAL1, "Gilda"), reuniao([{ id: cVera, resultado: "APROVADO" }]))]);
  const v = await caso(VERA), fv = await ficha(VERA), pelaCarta = saiuSozinho(comCamara[0]);
  ok(Number(pelaCarta) + Number(sim(comCamara[1])) === 1 && fv.Status === "DESLIGADO" && (await cartasDe(VERA)) === (pelaCarta ? 1 : 0) && v.Status === (pelaCarta ? "ARQUIVADO" : "HOMOLOGADO")
    && fv.MotivoSaida === (pelaCarta ? "CARTA_MUDANCA" : "ABANDONO_MATERIAL"), "a carta e a reunião da Câmara ao mesmo tempo: vale uma, e o caso conta a mesma história da ficha", [comCamara, v, fv]);

  const casal = await juntos([sozinho(PAI, [BIA]), sozinho(MAE, [BIA])]);
  const [foi, ficou] = saiuSozinho(casal[0]) ? [PAI, MAE] : [MAE, PAI], recusado = casal.find((r) => !saiuSozinho(r));
  ok(casal.filter(saiuSozinho).length === 1 && recusado.resultado && recusado.resultado.motivo === "FILHO" && (await cartasDe(BIA)) === 1 && (await cartasDe(foi)) === 1 && (await cartasDe(ficou)) === 0
    && (await ficha(ficou)).Status === "ATIVO", "o pai e a mãe com a mesma filha: um sai com ela, e o pedido do outro não grava nada", casal);

  console.log("== as Saídas e os cargos vagos ==");
  const naLista = (r, id) => (r.body.itens || []).find((i) => i.membroId === id);
  const mes = await rol(local, undefined, undefined, { query: { mes: dia.slice(0, 7) } });
  ok(naLista(mes, JOSE) && naLista(mes, JOSE).como === "FALECIMENTO" && naLista(mes, JOSE).cartaId === null, "a lista do mês tem quem faleceu, sem carta", naLista(mes, JOSE));
  const ev = await pelaEntrada("Estrutura", { token: local, acao: "vagos" }), evGeral = await pelaEntrada("Estrutura", { token: geral1, acao: "vagos" });
  ok(ev.status === 200 && ev.body.lugares.length === 1 && ev.body.lugares[0].nome === c.nome && evGeral.body.lugares.length > 1 && ev.body.linhas.every((x) => !("quemSaiu" in x)), "os cargos vagos: a congregação só vê a dela, sem quem saiu", ev.body.lugares);

  await limpar();
  fim("e2e-111 o abandono e o falecimento");
}
principal().catch((e) => { console.error(e); process.exit(1); });
