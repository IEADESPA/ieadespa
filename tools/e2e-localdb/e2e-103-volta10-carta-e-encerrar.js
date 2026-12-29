// e2e-103-volta10-carta-e-encerrar.js — a volta 10 do Membros (os 3 importantes e os menores baratos do portão v9), contra o SQL Server de verdade. Só dados
// de mentira.
//  1. (#241, 22/12/2026) A Carta de Recomendação sem empecilho: quem está em ARROLAMENTO entra de verdade no aplicativo (o login novo, #120: a porta única
//     AuthEntrar, onde o PIN antigo só abre "crie a sua senha", e o AuthCriarSenha, que abre a sessão de membro) e tira a carta na hora, com "cadastro em
//     atualização", sem a data. Uma por dia: de novo no mesmo dia é a mesma carta, com o mesmo protocolo (seis pedidos juntos também), mesmo que a
//     situação mude: o papel diz a do momento em que é baixado, e a carta não a guarda. O destino e a observação do pedido são ignorados. Em comunhão, sem comunhão, congregado e não batizado também. A disciplina não muda
//     a ficha: a em curso sai como "Observação" (o processo aberto, a suspensão, a Disciplina Rigorosa e o recurso); a advertência, a suspensão terminada, a
//     decisão que o CEI recusou e a exclusão de antes da readmissão, não. Só a própria pessoa tira a sua. Quem não é mais do rol (a exclusão que já vale, a
//     ficha fora de ATIVO) não a tem, com a frase neutra; a exclusão à espera do CEI e a com recurso ainda não valem. O papel é da própria pessoa e de quem tem a
//     permissão "disciplina" no escopo; a secretaria vê na lista que a carta foi tirada e o dia. A lista tem limite, contado dentro do escopo. A Mudança da ficha a completar segue sem PDF.
//  2. Encerrar a cadeira e a vaga de comissão pede o motivo NO SERVIDOR: vazio, só espaços ou sem o campo -> 400 e nada muda (a cadeira continua aberta, nada
//     na trilha); com o motivo, ele vai sem os espaços das pontas para a cadeira/vaga e para a trilha.
//  3. (menor 8) A Minha linha do tempo de quem está em arrolamento não traz o "membro desde" nem a entrada no rol com a data do sistema pago.
// Roda sobre a base cenario-500-190 (o login novo e os dados que não repetem: `BASE=cenario-500-190 bash rodar.sh roteiro e2e-103-volta10-carta-e-encerrar.js`).
process.env.AUTH_SECRET = "segredo-do-e2e-103-" + "x".repeat(24);
const { spawn } = require("child_process");
const L = require("./lib");
const { ok, fim, q, um, escalar, obterPool } = L;
const H = (nome) => require(L.path.join(L.API, `${nome}/index.js`));

async function rota(h, ligado, metodo, token, corpo, query = {}, headers = {}) {
  const ctx = { bindingData: ligado || {}, log: { error() { }, info() { }, warn() { }, verbose() { } } };
  const hs = { ...headers }; if (token) hs["x-auth-token"] = token;
  const qs = {}; for (const [k, v] of Object.entries(query)) qs[k] = v == null ? v : String(v);
  try { await h(ctx, { method: metodo, query: qs, body: corpo, headers: hs }); } catch (e) { return { status: 500, body: { estourou: String(e && e.message).slice(0, 200) } }; }
  return ctx.res || { status: 0, body: null };
}

// um processo por pedido, cada um com a sua conexão, todos no mesmo instante (worker.js)
async function disparar(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 600;      // folga para os processos subirem a ponte e conectarem
  return Promise.all(chamadas.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), L.path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1, erro: "sem resultado" }); });
  })));
}

async function principal() {
  const pool = await obterPool();
  await L.aplicarMigracao(229); await L.aplicarMigracao(229);   // a base é de antes dela; duas vezes, como em dois deploys
  const [c1, c2] = await q("SELECT TOP 2 CongregacaoId, Nome FROM Congregacoes ORDER BY CongregacaoId");
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, DataAdmissao, DataBatismo, CongregacaoId, Funcao) VALUES
    (991031, N'Ana Arrolamento E2E103', N'ATIVO', N'ARROLAMENTO', '2012-05-05', NULL, @c, N'Porteira E2E103'),
    (991032, N'Carla Em Comunhão E2E103', N'ATIVO', N'EM_COMUNHAO', '2020-05-10', '2020-05-10', @c, NULL),
    (991033, N'Davi Congregado E2E103', N'ATIVO', N'CONGREGADO', NULL, NULL, @c, NULL),
    (991034, N'Elias Sem Comunhão E2E103', N'ATIVO', N'SEM_COMUNHAO', '2018-01-07', '2018-01-07', @c, NULL),
    (991035, N'Fabio Novo Convertido E2E103', N'ATIVO', N'NOVO_CONVERTIDO', NULL, NULL, @c, NULL),
    (991036, N'Gilda Moura E2E103', N'ATIVO', N'EM_COMUNHAO', '2015-03-01', '2015-03-01', @c, NULL)`, { c: c1.CongregacaoId });
  const pinMembro = require(L.path.join(L.API, "shared/pinMembro"));
  const hEntrar = H("AuthEntrar"), hCriarSenha = H("AuthCriarSenha"), hCarta = H("SolicitarCarta"), hPdf = H("CartaPdf"), hLista = H("GestaoCartas");

  // o texto do papel: o que o CartaPdf escreve no PDF de verdade
  const PDFDocument = require(require.resolve("pdfkit", { paths: [L.API] }));
  async function papel(cartaId, matricula, token) {
    const escrever = PDFDocument.prototype.text, textos = [];
    PDFDocument.prototype.text = function (t, ...resto) { textos.push(String(t)); return escrever.call(this, t, ...resto); };
    try { const r = await rota(hPdf, { id: String(cartaId) }, "GET", token, undefined, { matricula }); return { r, texto: textos.join("\n") }; } finally { PDFDocument.prototype.text = escrever; }
  }
  const pedir = (token, matricula) => rota(hCarta, {}, "POST", token, { matricula, tipo: "RECOMENDACAO", destino: "Destino livre E2E103", motivoSaida: "Observação livre E2E103" });
  const FRASE = "A Carta de Recomendação não sai pelo sistema neste momento. Procure a secretaria da sua congregação.";
  const situacaoNaLista = async (token, matricula) => { const r = await rota(hCarta, {}, "GET", token, undefined, { matricula }); return r.body && r.body[0]; };

  console.log("== 1. quem está em arrolamento entra e tira a carta na hora ==");
  await pinMembro.gravarPin(pool, 991031, "4827");
  // o login novo (#120): o PIN antigo, na porta única, só abre "crie a sua senha"; criada a senha (de mentira), a sessão de membro abre
  const passagem = await rota(hEntrar, {}, "POST", null, { matricula: 991031, senha: "4827" }, {}, L.IP_PUBLICO);
  ok(passagem.body && passagem.body.sucesso === true && passagem.body.criarSenha === "PIN" && typeof passagem.body.bilhete === "string" && !passagem.body.token,
    "o arrolado entra pela porta única: o PIN antigo abre \"crie a sua senha\"", passagem.body && (passagem.body.mensagem || passagem.body.criarSenha));
  const entrar = await rota(hCriarSenha, {}, "POST", null, { bilhete: passagem.body && passagem.body.bilhete, senha: "Ipe-Amarelo-da-Praca-42" }, {}, L.IP_PUBLICO);
  ok(entrar.body && entrar.body.sucesso === true && !!entrar.body.token && L.auth.getSessao(entrar.body.token).via === "MEMBRO",
    "e, com a senha criada, entra de verdade (a sessão de membro)", entrar.body && entrar.body.mensagem);
  const tk = entrar.body && entrar.body.token;
  const r1 = await pedir(tk, 991031);
  ok(r1.status === 201 && r1.body.sucesso === true, "a ficha a completar: a Recomendação sai na hora (201)", r1.body);
  const gravada = await um(`SELECT Tipo, Status, Destino, MotivoSaida, SolicitadoPor, EmitidoPor, DATEDIFF(day, DataEmissao, DataValidade) AS dias, CONVERT(varchar(10), DataEmissao, 120) AS emissao,
    CONVERT(varchar(10), DATEADD(HOUR, -3, SYSUTCDATETIME()), 120) AS hoje FROM CartasTransito WHERE CartaId = @id`, { id: r1.body && r1.body.cartaId });
  ok(gravada && gravada.Tipo === "RECOMENDACAO" && gravada.Status === "EMITIDA" && Number(gravada.SolicitadoPor) === 991031 && gravada.dias === 30 && gravada.emissao === gravada.hoje,
    "fica registrada: emitida, pela própria pessoa, no dia de Brasília, por 30 dias", gravada);
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'CartasTransito' AND RegistroId = @r AND UsuarioId = 991031", { r: String((r1.body && r1.body.cartaId) || 0) })) === 1, "e fica na trilha");
  const p1 = await papel(r1.body && r1.body.cartaId, 991031, tk);
  ok(p1.r.status === 200 && p1.texto.includes("Situação nesta Igreja: cadastro em atualização.") && p1.texto.includes("(matrícula nº 991031)"), "o PDF sai, com \"cadastro em atualização\"", [p1.r.status, p1.texto]);
  ok(!/Membro|Congregado|Comunhão|Nesta Igreja desde|2012|05\/05/.test(p1.texto), "sem \"Membro\", \"Comunhão\" nem a data do sistema pago", p1.texto);
  ok(p1.texto.includes("Vale sem assinatura") && !/Pastor Congregacional|Secretário Local/.test(p1.texto), "não espera a assinatura de ninguém", p1.texto);
  ok(gravada && gravada.Destino === null && gravada.MotivoSaida === null && !/livre E2E103/.test(p1.texto),
    "o destino e a observação do pedido não ficam na carta nem no papel", gravada);
  const ultimoProtocolo = () => escalar("SELECT UltimoNumero FROM Protocolos WHERE Tipo = N'CARTA' AND Ano = YEAR(SYSDATETIME())");
  const [protocolo, contador] = [await escalar("SELECT Protocolo FROM CartasTransito WHERE CartaId = @id", { id: r1.body.cartaId }), await ultimoProtocolo()];
  const deNovo = [await pedir(tk, 991031), await pedir(tk, 991031)];
  ok(deNovo.every((r) => r.status === 200 && r.body.sucesso === true && r.body.cartaId === r1.body.cartaId)
    && (await escalar("SELECT COUNT(*) FROM CartasTransito WHERE MembroId = 991031")) === 1, "de novo no mesmo dia: a mesma carta", deNovo.map((r) => [r.status, r.body]));
  const p2 = await papel(r1.body.cartaId, 991031, tk);
  ok(protocolo && p2.texto.includes(protocolo) && (await ultimoProtocolo()) === contador, "baixar de novo: o mesmo protocolo, sem gastar outro", [protocolo, contador]);
  const naTela = await situacaoNaLista(tk, 991031);
  ok(naTela && naTela.situacaoCarta === null && naTela.recusa === null && !("sobDisciplina" in naTela) && !("excluido" in naTela) && !("statusNoRol" in naTela), "a tela recebe a ficha a completar sem situação (null)", naTela);
  // o papel é da própria pessoa e de quem tem "disciplina" no escopo; a secretaria recebe a mesma resposta da carta que não existe
  const secretaria = L.LIDER(991032, ["pessoas"], [c1.Nome]), comDisciplina = L.LIDER(991032, ["pessoas", "disciplina"], [c1.Nome]);
  const daSecretaria = await papel(r1.body.cartaId, 991031, secretaria), inexistente = await papel(99999999, 991031, secretaria);
  ok(daSecretaria.r.status === 404 && JSON.stringify(daSecretaria.r) === JSON.stringify(inexistente.r) && daSecretaria.texto === "", "a secretaria sem \"disciplina\": a mesma resposta da carta que não existe", [daSecretaria.r, inexistente.r]);
  ok((await papel(r1.body.cartaId, 991031, comDisciplina)).r.status === 200, "quem tem \"disciplina\" no escopo da pessoa baixa a carta");
  ok((await papel(r1.body.cartaId, 991031, L.LIDER(991032, ["disciplina"], [c2.Nome]))).r.status === 403, "\"disciplina\" em outra congregação: 403");
  const naLista = async (token) => (await rota(hLista, {}, "GET", token)).body;
  const linha1 = (await naLista(secretaria)).find((x) => x.cartaId === r1.body.cartaId);
  ok(linha1 && linha1.papel === false && linha1.dataPedido === gravada.hoje && !("situacaoMembro" in linha1) && !("situacaoCarta" in linha1) && !("declaracaoCiencia" in linha1),
    "na lista, a secretaria vê que a carta foi tirada e o dia, sem a situação nem o papel", linha1);
  ok((await naLista(comDisciplina)).find((x) => x.cartaId === r1.body.cartaId)?.papel === true, "e quem tem \"disciplina\" vê que pode baixar");
  // só a própria pessoa tira a sua
  const total = await escalar("SELECT COUNT(*) FROM CartasTransito WHERE MembroId BETWEEN 991031 AND 991036");
  const deOutro = [await pedir(L.PIN(991032), 991031), await pedir(secretaria, 991031), await pedir(null, 991031)].map((r) => r.status);
  ok(JSON.stringify(deOutro) === "[403,403,401]" && (await papel(r1.body.cartaId, 991031, L.PIN(991032))).r.status === 403
    && (await escalar("SELECT COUNT(*) FROM CartasTransito WHERE MembroId BETWEEN 991031 AND 991036")) === total, "outra pessoa, a secretaria e quem não entrou não tiram a carta dela (403, 403, 401), e nada se grava", deOutro);
  // a lista tem limite, contado dentro do escopo: 205 cartas mais novas de outra congregação não escondem as desta
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId) VALUES (991037, N'Hugo De Outra E2E103', N'ATIVO', N'EM_COMUNHAO', @c)`, { c: c2.CongregacaoId });
  await q(`INSERT INTO CartasTransito (MembroId, Tipo, Status, DataEmissao) SELECT TOP 205 991037, N'RECOMENDACAO', N'EMITIDA', '2026-01-05' FROM sys.all_objects`);
  const [daGeral, daLocal] = [await naLista(L.GERAL(991032, ["pessoas"])), await naLista(secretaria)];
  ok(daGeral.length === 200 && daLocal.some((x) => x.cartaId === r1.body.cartaId) && !daLocal.some((x) => x.membroId === 991037), "a lista: no máximo 200, e o escopo conta antes do limite", [daGeral.length, daLocal.length]);
  await q("DELETE FROM CartasTransito WHERE MembroId = 991037");
  // a Mudança não muda aqui (#78): a da ficha a completar segue sem documento
  const mudanca = await escalar(`INSERT INTO CartasTransito (MembroId, Tipo, SolicitadoPor, EmitidoPor, Status, DataConfirmacao, DataEmissao)
    OUTPUT INSERTED.CartaId VALUES (991031, N'MUDANCA', 991031, 991031, N'EMITIDA', SYSUTCDATETIME(), CAST(SYSUTCDATETIME() AS DATE))`);
  const pMud = await papel(mudanca, 991031, tk);
  ok(pMud.r.status === 422 && (await escalar("SELECT Protocolo FROM CartasTransito WHERE CartaId = @id", { id: mudanca })) === null, "a carta de Mudança da ficha a completar: 422, sem gastar protocolo", pMud.r.status);

  console.log("== 1. as outras situações ==");
  const tkCarla = L.PIN(991032);
  const juntos = await disparar(Array.from({ length: 6 }, () => ({ handler: "minhasCartas", token: { tipo: "PIN", membroId: 991032 }, corpo: { matricula: 991032, tipo: "RECOMENDACAO" } })));
  ok(juntos.map((r) => r.status).sort().join() === "200,200,200,200,200,201" && (await escalar("SELECT COUNT(*) FROM CartasTransito WHERE MembroId = 991032")) === 1
    && (await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'CartasTransito' AND UsuarioId = 991032")) === 1, "seis pedidos juntos, cada um com a sua conexão: uma carta só, uma linha na trilha", juntos);
  for (const [id, caixa, rotulo] of [[991032, "(X) Membro", "Comunhão"], [991033, "(X) Congregado", "Paz"], [991034, "(X) Membro", "Observação"], [991035, "(X) Congregado", "Paz"]]) {
    const t = L.PIN(id), r = await pedir(t, id), p = await papel(r.body && r.body.cartaId, id, t);
    ok(r.status === (id === 991032 ? 200 : 201) && p.r.status === 200 && p.texto.includes(caixa) && p.texto.includes(`por se achar em: ${rotulo}.`), `${id}: sai na hora e diz ${caixa}, "${rotulo}"`, [r.status, p.texto]);
  }

  console.log("== 1. a disciplina não muda a ficha: a carta lê o processo ==");
  const tkGilda = L.PIN(991036);
  const pena = Object.fromEntries((await q("SELECT Codigo, PenalidadeId FROM TiposPenalidade")).map((x) => [x.Codigo, x.PenalidadeId]));
  const cei = await um("SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CEI'");
  const HOJE = "CAST(SYSUTCDATETIME() AS DATE)";
  const PROCESSOS = [
    ["o processo aberto", { Status: "'EM_ANDAMENTO'" }, "Observação"],
    ["o afastamento cautelar", { Status: "'AFASTAMENTO_CAUTELAR'" }, "Observação"],
    ["a suspensão no prazo", { Status: "'JULGADO'", Resultado: "'SANCAO'", PenalidadeId: pena.SUSPENSAO_TEMPORARIA || "NULL", DataTerminoPrevisao: `DATEADD(day, 30, ${HOJE})` }, "Observação"],
    ["a Disciplina Rigorosa", { Status: "'JULGADO'", Resultado: "'SANCAO'", PenalidadeId: pena.DISCIPLINA_RIGOROSA }, "Observação"],
    ["a advertência", { Status: "'JULGADO'", Resultado: "'SANCAO'", PenalidadeId: pena.ADVERTENCIA }, "Comunhão"],
    ["a suspensão terminada", { Status: "'JULGADO'", Resultado: "'SANCAO'", PenalidadeId: pena.SUSPENSAO_TEMPORARIA || "NULL", DataTerminoPrevisao: `DATEADD(day, -5, ${HOJE})` }, "Comunhão"],
    ["o processo arquivado", { Status: "'JULGADO'", Resultado: "'ARQUIVADO'" }, "Comunhão"],
    ["a decisão que o CEI recusou", { Status: "'JULGADO'", Resultado: "'SANCAO'", CEIRecusouEm: "SYSUTCDATETIME()" }, "Comunhão"],
    ["a exclusão de antes da readmissão", { Status: "'JULGADO'", Resultado: "'EXCLUSAO'", DataConclusao: "'2010-01-01'" }, "Comunhão"],
    ["a exclusão votada pelo TER, à espera do CEI", { Status: "'JULGADO'", Resultado: "'EXCLUSAO'", DataConclusao: HOJE, HomologadoPeloCEI: 0 }, "Observação"],
    ["a exclusão com recurso (o processo novo aberto)", { Status: "'EM_ANDAMENTO'" }, "Observação", { Status: "'EM_RECURSO'", Resultado: "'EXCLUSAO'", DataConclusao: HOJE }]
  ];
  let cartaDoDia = null;   // uma por dia, seja qual for a situação
  const gravarProcesso = (campos) => q(`INSERT INTO ProcessosDisciplinares (MembroId, OrgaoResponsavelId, Motivo, DataAbertura, Sigiloso, ${Object.keys(campos).join(", ")}) VALUES (991036, @o, N'Motivo sigiloso E2E103', ${HOJE}, 1, ${Object.values(campos).join(", ")})`, { o: cei.OrgaoId });
  for (const [nome, campos, rotulo, anterior] of PROCESSOS) {
    if (anterior) await gravarProcesso(anterior);
    await gravarProcesso(campos);
    const nova = !cartaDoDia;
    const r = await pedir(tkGilda, 991036), p = await papel(r.body && r.body.cartaId, 991036, tkGilda), l = await situacaoNaLista(tkGilda, 991036);
    if (nova) cartaDoDia = r.body && r.body.cartaId;
    ok(r.status === (nova ? 201 : 200) && r.body.cartaId === cartaDoDia && p.r.status === 200 && p.texto.includes(`por se achar em: ${rotulo}.`) && l.situacaoCarta?.rotulo === rotulo && l.situacaoMembro === "EM_COMUNHAO",
      `${nome}: a carta sai na hora e diz "${rotulo}" (no PDF e na tela)`, [r.body, p.r.status, l && l.situacaoCarta]);
    ok(!/Motivo sigiloso|disciplina|processo|sancao|suspens/i.test(p.texto) && !/Motivo sigiloso|sobDisciplina|processo/i.test(JSON.stringify(l)), `${nome}: nem o papel nem a tela dizem o motivo`, p.texto);
    await q("DELETE FROM ProcessosDisciplinares WHERE MembroId = 991036");
  }

  const daGilda = (await naLista(secretaria)).filter((x) => x.membroId === 991036);
  const historico = await rota(H("HistoricoMembro"), { membroId: "991036" }, "GET", secretaria);
  const noHistorico = JSON.stringify(historico.body || "").match(/RECOMENDACAO|Recomendação/g) || [];
  const naTrilha = await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'CartasTransito' AND UsuarioId = 991036");
  ok(daGilda.length === 1 && daGilda[0].cartaId === cartaDoDia && historico.status === 200 && noHistorico.length === 1 && naTrilha === 1,
    "a situação mudou várias vezes no dia: uma carta só na lista da secretaria, no histórico da ficha e na trilha", [daGilda, historico.status, noHistorico, naTrilha]);
  ok((await escalar("SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.CartasTransito') AND name LIKE N'%Situacao%'")) === 0
    && (await escalar("SELECT COUNT(*) FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.CartasTransito') AND name = N'IX_CartasTransito_MembroId'")) === 1, "a 229, aplicada duas vezes: um índice, e a carta não guarda a situação");
  console.log("== 1. quem não é mais do rol ==");
  const cartas = () => escalar("SELECT COUNT(*) FROM CartasTransito WHERE MembroId = 991036");
  async function semCarta(nome) {
    const antes = await cartas(), contador = await ultimoProtocolo(), semProtocolo = await escalar("SELECT TOP 1 CartaId FROM CartasTransito WHERE MembroId = 991036 ORDER BY CartaId DESC");
    await q("UPDATE CartasTransito SET Protocolo = NULL WHERE CartaId = @id", { id: semProtocolo });
    const r = await pedir(tkGilda, 991036), p = await papel(semProtocolo, 991036, tkGilda), l = await situacaoNaLista(tkGilda, 991036);
    ok(r.status === 422 && r.body.mensagem === FRASE && p.r.status === 422 && p.r.body.mensagem === FRASE && p.texto === "" && l.recusa === FRASE && l.situacaoCarta === null
      && (await cartas()) === antes && (await ultimoProtocolo()) === contador, `${nome}: a frase neutra no pedido, no PDF e na tela; nada se grava`, [r.body, p.r.status, l]);
  }
  for (const [nome, homologado] of [["a exclusão homologada pelo CEI", 1], ["a exclusão que não passa pelo CEI", "NULL"]]) {
    await gravarProcesso({ Status: "'JULGADO'", Resultado: "'EXCLUSAO'", DataConclusao: HOJE, HomologadoPeloCEI: homologado });
    await semCarta(nome);
    await q("DELETE FROM ProcessosDisciplinares WHERE MembroId = 991036");
  }
  for (const status of ["DESLIGADO", "FALECIDO", "LICENCA_CANDIDATURA"]) {
    await q("UPDATE MembroReferencia SET Status = @s WHERE MembroId = 991036", { s: status });
    await semCarta(`a ficha ${status}`);
  }
  await q("UPDATE MembroReferencia SET Status = N'ATIVO' WHERE MembroId = 991036");
  // a Recomendação de antes desta versão, com o destino e a observação gravados: o papel não os traz
  await q("UPDATE CartasTransito SET Destino = N'Destino livre E2E103', MotivoSaida = N'Observação livre E2E103' WHERE CartaId = @id", { id: cartaDoDia });
  const antiga = await papel(cartaDoDia, 991036, tkGilda);
  ok(antiga.r.status === 200 && !/livre E2E103|OBS:/.test(antiga.texto), "a carta já emitida sai sem o destino e sem a observação", antiga.texto);

  console.log("== 2. encerrar pede o motivo no servidor ==");
  const geral = L.GERAL(991032, ["pessoas", "financeiro"]);
  const orgao = await um("SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'");
  const assento = await escalar(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) OUTPUT INSERTED.AssentoId
    VALUES (@o, 991033, 'FUNCAO', N'Conselheiro E2E103', '2025-01-01')`, { o: orgao.OrgaoId });
  const vaga = await escalar(`INSERT INTO ComissaoMembros (Sigla, MembroId, DataInicio) OUTPUT INSERTED.ComissaoMembroId VALUES (N'CCJ', 991033, '2025-01-01')`);
  const hAssentos = H("GestaoAssentos"), hComissoes = H("GestaoComissoes");
  const trilhaAntes = await escalar("SELECT COUNT(*) FROM AuditLog WHERE (Tabela = N'Assentos' AND RegistroId = @a) OR (Tabela = N'ComissaoMembros' AND RegistroId = @v)", { a: String(assento), v: String(vaga) });
  for (const corpo of [{}, { motivoEncerramento: "" }, { motivoEncerramento: "    " }, { motivoEncerramento: null }, { motivoEncerramento: 12 }, { motivoEncerramento: "x".repeat(201) }]) {
    const rA = await rota(hAssentos, { id: String(assento), acao: "encerrar" }, "POST", geral, corpo);
    const rC = await rota(hComissoes, { sigla: "ccj", id: String(vaga), acao: "encerrar" }, "POST", geral, corpo);
    ok(rA.status === 400 && rC.status === 400 && /Informe o motivo do encerramento/.test(`${rA.body && rA.body.mensagem}|${rC.body && rC.body.mensagem}`),
      `encerrar com ${JSON.stringify(corpo).slice(0, 40)}: 400 na cadeira e na vaga`, [rA.status, rC.status]);
  }
  ok((await escalar("SELECT COUNT(*) FROM Assentos WHERE AssentoId = @a AND DataFim IS NULL", { a: assento })) === 1
    && (await escalar("SELECT COUNT(*) FROM ComissaoMembros WHERE ComissaoMembroId = @v AND DataFim IS NULL", { v: vaga })) === 1, "recusado: a cadeira e a vaga continuam abertas");
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE (Tabela = N'Assentos' AND RegistroId = @a) OR (Tabela = N'ComissaoMembros' AND RegistroId = @v)", { a: String(assento), v: String(vaga) })) === trilhaAntes,
    "recusado: nada na trilha");
  const local = L.LIDER(991032, ["pessoas"], [c1.Nome]);
  const rLocal = await rota(hAssentos, { id: String(assento), acao: "encerrar" }, "POST", local, { motivoEncerramento: "Fim do mandato" });
  ok(rLocal.status === 403, "a liderança local continua sem encerrar (403), mesmo com o motivo", rLocal.status);
  const okA = await rota(hAssentos, { id: String(assento), acao: "encerrar" }, "POST", geral, { motivoEncerramento: "  Ainda não é membro (congregado) E2E103  " });
  const okC = await rota(hComissoes, { sigla: "ccj", id: String(vaga), acao: "encerrar" }, "POST", geral, { motivoEncerramento: " Ainda não é membro (congregado) E2E103 " });
  ok(okA.body && okA.body.sucesso === true && okC.body && okC.body.sucesso === true, "com o motivo: a Geral encerra a cadeira e a vaga", [okA.body, okC.body]);
  const gravA = await escalar("SELECT MotivoEncerramento FROM Assentos WHERE AssentoId = @a", { a: assento });
  const gravC = await escalar("SELECT MotivoEncerramento FROM ComissaoMembros WHERE ComissaoMembroId = @v", { v: vaga });
  ok(gravA === "Ainda não é membro (congregado) E2E103" && gravC === "Ainda não é membro (congregado) E2E103", "o motivo vai sem os espaços das pontas para a cadeira e para a vaga", [gravA, gravC]);
  const trilhaA = await escalar("SELECT TOP 1 DadosDepois FROM AuditLog WHERE Tabela = N'Assentos' AND RegistroId = @a ORDER BY AuditId DESC", { a: String(assento) });
  ok(/"motivoEncerramento":"Ainda não é membro \(congregado\) E2E103"/.test(trilhaA || ""), "o motivo fica na trilha da cadeira", trilhaA);

  console.log("== 3. a Minha linha do tempo de quem está em arrolamento ==");
  const linha = await rota(H("MinhaLinhaDoTempo"), { matricula: "991031" }, "GET", tk);
  ok(linha.body && linha.body.sucesso === true && linha.body.dataAdmissao === null && !(linha.body.eventos || []).some((e) => e.tipo === "ADMISSAO" || e.tipo === "READMISSAO"),
    "sem o 'membro desde' e sem a entrada no rol com a data do sistema pago", linha.body && { dataAdmissao: linha.body.dataAdmissao, eventos: (linha.body.eventos || []).map((e) => e.tipo) });
  const linhaCarla = await rota(H("MinhaLinhaDoTempo"), { matricula: "991032" }, "GET", tkCarla);
  ok(linhaCarla.body && linhaCarla.body.dataAdmissao === "2020-05-10", "controle: em comunhão, o 'membro desde' continua", linhaCarla.body && linhaCarla.body.dataAdmissao);

  await q(`DELETE FROM CartasTransito WHERE MembroId BETWEEN 991031 AND 991036; DELETE FROM Assentos WHERE MembroId BETWEEN 991031 AND 991033;
    DELETE FROM ComissaoMembros WHERE MembroId BETWEEN 991031 AND 991033`);
  fim("e2e-103");
}
principal().catch((e) => { console.error("ESTOUROU:", e); process.exitCode = 1; }).finally(() => { L.shimEncerrar(); });
