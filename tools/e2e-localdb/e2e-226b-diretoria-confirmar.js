// e2e-226b-diretoria-confirmar.js — a issue #242, a segunda parte: o papel de cada cargo da Geral, a confirmação do cargo que já estava no banco e quem conta como
// ocupante da cadeira, contra o SQL Server de verdade e pelas rotas de verdade. Dados de mentira ("... E2E226B", matrículas 997600 a 997699). Prova:
//   1. a migração 226 com cada um dos 6 papéis já existindo noutro nível, ou renomeado: roda duas vezes, não mexe no papel que existe, e o cargo tem o seu;
//   2. o mandato que já estava no banco: sem acesso, sem cadeira, a entrada de membro e sem sino até a confirmação; quem confirma, quem não confirma, e o depois;
//      e o que não se confirma: as permissões em concessões separadas, o vencido, o encerrado, o de congregação, e duas confirmações no mesmo instante;
//   3. a cadeira só conta quem teria o acesso: ativo no rol e com 90 dias de membro;
//   4. a posse na Estrutura e a cadeira em Órgãos no mesmo instante (processos separados): a mesma pessoa nunca fica nas duas;
//   5. os termos de posse: o Presidente e o Secretário Geral assinam e abrem os de todos só com o cargo confirmado, nas quatro rotas;
//   6. os cargos vagos: quem já tem o próximo escolhido não conta em "para resolver".
// Base cenario-prod passada pelo executor deste ramo: `BASE=cenario-242 bash rodar.sh roteiro e2e-226b-diretoria-confirmar.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-da-diretoria-226b-" + "x".repeat(30);
const RELOGIO = require("./relogio"); RELOGIO.fixar("2027-02-03T15:00:00Z");
const { execFile } = require("child_process");
const L = require("./lib");
const { ok, q, escalar, path, API } = L;
const { chamarRota } = require("./lib-afm");
const { ORIGEM } = require("./lib-chave");
const A = (f) => require(path.join(API, f));
require.cache[require.resolve(path.join(API, "shared/notificacaoEmail.js"))] = { id: "x", loaded: true, exports: { enviarEmailNotificacao: async () => true, enviarEmailComunicado: async () => ({ ok: false }) } };
const { CARGOS_DA_GERAL, PAPEIS_DOS_CARGOS } = A("shared/cargosDaGeral.js");

const NOMES = ["adm", "adm2", "pres", "tes", "cons", "vice", "novato", "inativo", "outro", "depois", "c1", "c2", "c3", "c4", "irmaoDoTes", "sec", "titular", "adm3", "vencido", "encerrado"];
const M = Object.fromEntries(NOMES.map((k, i) => [k, 997600 + i]));
const SENHA = "Senha do roteiro duzentos e 26 b";
let ip = 0;
const H = () => ({ "x-forwarded-for": `177.53.0.${ip++ & 255}`, "user-agent": "Roteiro E2E226B", origin: ORIGEM });
const rota = (f, acao, token, metodo = "GET", corpo, query = {}, id) => chamarRota(`${f}/index.js`, { metodo, token, corpo, query, headers: H(), binding: { acao, ...(id !== undefined ? { id: String(id) } : {}) } });
const res = (r) => `${r && r.status} ${JSON.stringify((r && r.body && (r.body.mensagem || r.body)) || null).slice(0, 260)}`;
const ADM = () => L.GERAL(M.adm, ["estrutura", "permissoes", "pessoas", "catalogos"]);
const SO_ESTRUTURA = () => L.GERAL(M.adm2, ["estrutura", "pessoas"]);
const cargo = (nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'GERAL' AND Nome = @c AND Ativo = 1", { c: nome });
const por = async (nome, k, inicio = L.hojeBr()) => rota("Estrutura", "mandatos", ADM(), "POST", { cargoId: await cargo(nome), posicao: 1, lugar: { tipo: "GLOBAL", id: null }, membroId: M[k], inicio });
// o mandato que já estava no banco: gravado direto, sem passar pela rota de agora
const antigo = async (nome, k, inicio = "2027-01-01", fim = "2027-12-31") => escalar(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, PostoPor) OUTPUT INSERTED.MandatoId
  VALUES (@c, 1, N'GLOBAL', NULL, @m, @i, @f, NULL)`, { c: await cargo(nome), m: M[k], i: inicio, f: fim });
const confirmar = (id, token = ADM()) => rota("Estrutura", "confirmar", token, "POST", {}, {}, id);
const pool = () => L.obterPool();
const permissoesDe = async (k) => (await A("shared/acessoPeloCargo.js").lerAcessoDoCargo(await pool(), M[k], L.hojeBr())).concessoes.flatMap((c) => c.permissoes).sort();
const ehPresidente = async (k) => A("shared/diretoria.js").ehPresidenteAtual(await pool(), L.sql, M[k]);
const conselho = async () => { const p = await pool(); return (await A("shared/finAberturaDb.js").conselheiros(() => p.request())).map((x) => Number(x.id)); };
const avisados = async (permissao) => (await A("shared/notificacoes.js").resolverDestinatariosPorPermissao(await pool(), { permissao, nivel: "GLOBAL", soEscopoGeral: true })).map((d) => NOMES.find((k) => M[k] === Number(d.membroId))).filter(Boolean);
// a que a senha certa dá entrada: "cargo" (com o acesso dele) ou "membro"
const entrada = async (k) => { const b = (await chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula: M[k], senha: SENHA }, headers: H() })).body; if (!b.token) return b.mensagem || "nada";
  return (L.auth.getSessao(b.token).concessoes || []).some((c) => c.origem === "CARGO") ? "cargo" : "membro"; };
const encerrarTudo = () => q("UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > '2027-02-03' THEN Inicio ELSE '2027-02-03' END, Motivo = N'SAIDA_DO_ROL' WHERE EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL; UPDATE Assentos SET DataFim = '2027-02-02' WHERE DataFim IS NULL");
const org = (s) => escalar("SELECT OrgaoId FROM Orgaos WHERE Sigla = @s", { s });
const avisosDoPainel = async (token) => ((await rota("Estrutura", "painel", token)).body.precisa || []).filter((a) => /^confirmar:/.test(a.chave || ""));

function processo(spec) {
  return new Promise((resolve) => execFile(process.execPath, ["-r", "./shim-mssql.js", "worker.js", JSON.stringify(spec)], { cwd: __dirname, env: process.env, maxBuffer: 1e7 }, (e, saida) => {
    const linha = String(saida).split("\n").find((l) => l.startsWith("@@RESULTADO@@"));
    resolve(linha ? JSON.parse(linha.slice(13)) : { status: 0, erro: String((e && e.message) || saida).slice(0, 300) });
  }));
}

async function papeis() {
  console.log("== 1. o papel do cargo que já existe noutro nível, ou com outro nome ==");
  const daGeral = (papel) => q("SELECT PapelId, Nome, Nivel, Permissoes FROM Papeis WHERE Nome IN (@p, @g)", { p: papel, g: `${papel} (Geral)` });
  for (const papel of PAPEIS_DOS_CARGOS) {
    const [de] = await q("SELECT PapelId, Permissoes FROM Papeis WHERE Nome = @p", { p: papel });
    await q("UPDATE Papeis SET Nivel = N'AREA' WHERE PapelId = @id", { id: de.PapelId });
    let erro = null;
    try { await L.aplicarMigracao(226); await L.aplicarMigracao(226); } catch (e) { erro = `${e.number} ${String(e.message).slice(0, 160)}`; }
    const agora = await daGeral(papel);
    const velho = agora.find((x) => Number(x.PapelId) === Number(de.PapelId)), novo = agora.filter((x) => x.Nivel === "GLOBAL");
    ok(!erro && velho && velho.Nivel === "AREA" && velho.Permissoes === de.Permissoes && novo.length === 1 && novo[0].Nome === `${papel} (Geral)` && novo[0].Permissoes === de.Permissoes,
      `"${papel}" noutro nível: a 226 roda duas vezes, o que existe fica como está e o da Geral nasce uma vez, com as mesmas permissões`, erro || agora);
  }
  // com os 6 noutro nível, o acesso pelo cargo sai do papel "(Geral)"
  const r = await por("Tesoureiro Geral", "tes");
  const p = await permissoesDe("tes");
  ok(r.status === 201 && p.length > 0, "com os papéis noutro nível, o Tesoureiro Geral posto pela tela tem o acesso", `${res(r)} ${p}`);
  await q("DELETE FROM Papeis WHERE Nome LIKE N'% (Geral)'");
  for (const papel of PAPEIS_DOS_CARGOS) await q("UPDATE Papeis SET Nivel = N'GLOBAL' WHERE Nome = @p", { p: papel });
  await encerrarTudo();
  // o papel com outro nome: enquanto falta, a posse é recusada com a frase; a 226 seguinte põe de volta os três que ela cria
  await q("UPDATE Papeis SET Nome = N'Conselheiros E2E226B' WHERE Nome = N'Conselho Fiscal'");
  const semPapel = await por("1º Titular do Conselho Fiscal", "cons");
  ok(semPapel.status === 409 && /não está em Permissões/.test((semPapel.body || {}).mensagem || ""), "sem o papel, a posse é recusada e diz por quê (nunca a cadeira sem o acesso, calada)", res(semPapel));
  await encerrarTudo();
  await L.aplicarMigracao(226).catch(() => null);
  const comPapel = await por("1º Titular do Conselho Fiscal", "cons");
  ok(comPapel.status === 201 && (await permissoesDe("cons")).includes("conselho_fiscal"), "depois da migração seguinte o papel volta a existir, e a posse passa", res(comPapel));
  await encerrarTudo();
  // os três que já existiam (as permissões são as que a Geral deu) a 226 não inventa: sem o de mesmo nome para copiar, o papel não nasce vazio e a posse segue recusada
  for (const [papel, doCargo, k] of [["Presidente", "Presidente", "pres"], ["Secretário Geral", "Secretário Geral", "sec"], ["Tesoureiro", "Tesoureiro Geral", "tes"]]) {
    await q("UPDATE Papeis SET Nome = N'Com outro nome E2E226B' WHERE Nome = @p", { p: papel });
    await L.aplicarMigracao(226); await L.aplicarMigracao(226);
    const nasceu = await daGeral(papel), r = await por(doCargo, k);
    ok(!nasceu.length && r.status === 409 && /não está em Permissões/.test((r.body || {}).mensagem || ""), `"${papel}" com outro nome: a 226 não cria o papel sem permissões, e a posse é recusada`, [nasceu, res(r)]);
    await encerrarTudo();
    await q("DELETE FROM Papeis WHERE Nome = @g; UPDATE Papeis SET Nome = @p WHERE Nome = N'Com outro nome E2E226B'", { p: papel, g: `${papel} (Geral)` });
  }
}

async function confirmacao() {
  console.log("== 2. o mandato que já estava no banco ==");
  const idP = await antigo("Presidente", "pres"), idT = await antigo("Tesoureiro Geral", "tes"), idC = await antigo("1º Titular do Conselho Fiscal", "cons");
  const idV = await antigo("1º Vice-Presidente", "vice"), idD = await antigo("Secretário Geral", "depois", "2027-06-01");
  const estado = async () => ({ pres: (await permissoesDe("pres")).length, tes: (await permissoesDe("tes")).length, cons: (await permissoesDe("cons")).length, presidente: await ehPresidente("pres"), conselho: (await conselho()).includes(M.cons),
    sino: (await avisados("conselho_fiscal")).includes("cons"), entrada: await entrada("pres") });
  const antes = await estado();
  ok(JSON.stringify(antes) === JSON.stringify({ pres: 0, tes: 0, cons: 0, presidente: false, conselho: false, sino: false, entrada: "membro" }), "sem a confirmação: nenhum acesso, nenhuma cadeira, nenhum aviso no sino, e a entrada é a de membro", antes);
  const sucessao = await A("shared/diretoria.js").calcularSucessaoPresidencial(await pool(), L.sql, await org("DIRETORIA_EXECUTIVA"), await org("CONSELHO_CONSULTIVO_TECNICO"));
  ok(!sucessao.interino || Number(sucessao.interino.membroId) !== M.vice, "o vice sem a confirmação não assume no lugar do Presidente", sucessao.interino);
  await L.aplicarMigracao(226).catch(() => null);
  ok((await permissoesDe("pres")).length === 0, "a migração de novo não confirma ninguém");
  const [paraMim, paraOutro] = [await avisosDoPainel(ADM()), await avisosDoPainel(SO_ESTRUTURA())];
  ok(paraMim.length === 5 && paraMim.every((a) => a.acao && a.acao.tela === "confirmar") && paraOutro.length === 5 && paraOutro.every((a) => !a.acao), "o painel mostra os 5: com o Confirmar para quem dá os acessos, e só o aviso para quem tem a Estrutura", [paraMim, paraOutro]);
  const ocupado = await por("Presidente", "outro");
  ok(ocupado.status === 409, "o cargo que espera a confirmação continua ocupado: ninguém é posto por cima", res(ocupado));

  const negados = [];
  for (const [rotulo, t, status] of [["só a Estrutura", SO_ESTRUTURA(), 403], ["só as Permissões", L.GERAL(M.adm2, ["permissoes"]), 403], ["o membro", L.PIN(M.outro), 403], ["a própria pessoa", L.GERAL(M.pres, ["estrutura", "permissoes"]), 403],
    ["sem a confirmação recente", L.sessao(M.adm, { via: "SENHA", fator: null, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura", "permissoes"] }), 428]]) {
    const r = await confirmar(idP, t); if (r.status !== status) negados.push([rotulo, res(r)]);
  }
  const iguais = [res(await confirmar(idP, SO_ESTRUTURA())), res(await confirmar(99999999, SO_ESTRUTURA()))];
  ok(!negados.length && iguais[0] === iguais[1], "quem não dá os acessos, a própria pessoa e a sessão sem a confirmação recente: recusados, iguais para o que existe e o que não existe", [negados, iguais]);
  const lixo = [];
  for (const id of ["0", "-1", "abc", "1;DROP TABLE Papeis", "9999999999999", "1.5"]) lixo.push((await confirmar(id)).status);
  ok(lixo.every((s) => s >= 400 && s < 500) && (await confirmar(99999999)).status === 404, "o lixo no endereço: 4xx, nunca 500", lixo);
  ok((await permissoesDe("pres")).length === 0, "nenhuma recusa confirmou nada");

  const rP = await confirmar(idP), rT = await confirmar(idT), rC = await confirmar(idC), rD = await confirmar(idD);
  const depois = await estado();
  ok([rP, rT, rC, rD].every((r) => r.status === 200) && depois.pres > 0 && depois.tes > 0 && depois.cons > 0 && depois.presidente && depois.conselho && depois.sino && depois.entrada === "cargo", "confirmados: o acesso, a cadeira, o sino e a entrada já com o cargo", [[rP, rT, rC, rD].map(res), depois]);
  ok((await permissoesDe("depois")).length === 0, "o que começa em junho, confirmado, ainda não dá acesso");
  const deNovo = await confirmar(idP);
  ok(deNovo.status === 409, "confirmar de novo: 409", res(deNovo));
  const trilha = await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaAcessosConfirmados' AND UsuarioId = @a", { a: M.adm }).catch((e) => e.message);
  ok(trilha === 4, "a trilha guarda quem confirmou, um registro por cargo", trilha);
  ok((await avisosDoPainel(ADM())).length === 1, "o aviso sai do painel; fica só o do vice");
  const posto = await por("2º Tesoureiro Geral", "outro");
  ok(posto.status === 201 && (await permissoesDe("outro")).length > 0 && (await avisosDoPainel(ADM())).length === 1, "quem é posto pela tela já nasce confirmado", res(posto));
  // as regras da cadeira valem na confirmação: o vice que está no Conselho em Órgãos
  await q("INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (@o, @m, N'FUNCAO', N'TITULAR_2', '2027-01-01')", { o: await org("CONSELHO_FISCAL"), m: M.vice });
  const acumula = await confirmar(idV);
  ok(acumula.status === 409 && /acumula/.test(acumula.body.mensagem), "quem está no Conselho Fiscal em Órgãos não é confirmado na Diretoria", res(acumula));
  await encerrarTudo();
}

async function naoSeConfirma() {
  console.log("== 2b. o que não se confirma, e duas confirmações no mesmo instante ==");
  const idP = await antigo("Presidente", "pres"), idT = await antigo("Tesoureiro Geral", "tes"), idC = await antigo("1º Titular do Conselho Fiscal", "cons");
  // "estrutura" e "permissoes" têm de vir na MESMA concessão da Geral
  const concessao = (permissoes, nivel) => ({ permissoes, nivel, escopoCongregacoes: nivel === "GLOBAL" ? "TODAS" : ["Vila Nova E2E226B"], escopoExtensaoNome: null, departamentoId: null });
  const com = (...concessoes) => L.sessao(M.adm3, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, concessoes });
  const separadas = [await confirmar(idP, com(concessao(["estrutura"], "GLOBAL"), concessao(["permissoes"], "AREA"))), await confirmar(idP, com(concessao(["estrutura"], "AREA"), concessao(["permissoes"], "GLOBAL"))),
    await confirmar(idP, com(concessao(["estrutura", "permissoes"], "AREA")))];
  ok(separadas.every((r) => r.status === 403), "a Estrutura e as Permissões em concessões separadas, ou as duas só na área: 403", separadas.map(res));
  const idV = await antigo("2º Tesoureiro Geral", "vencido", "2026-01-01", "2026-12-31"), idE = await antigo("3º Secretário Geral", "encerrado");
  await q("UPDATE EstruturaMandatos SET EncerradoEm = '2027-02-01', Motivo = N'SAIDA_DO_ROL' WHERE MandatoId = @id", { id: idE });
  const idL = await escalar(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) OUTPUT INSERTED.MandatoId
    SELECT c.CargoId, 1, N'CONGREGACAO', g.CongregacaoId, @m, '2027-01-01', '2027-12-31' FROM EstruturaCargos c CROSS JOIN Congregacoes g WHERE c.Nivel = N'CONGREGACAO' AND c.Nome = N'Tesoureiro' AND g.Nome = N'Vila Nova E2E226B'`, { m: M.outro });
  const rs = [await confirmar(idV), await confirmar(idE), await confirmar(idL)];
  const linhas = await escalar("SELECT COUNT(*) FROM EstruturaAcessosConfirmados WHERE MandatoId IN (@p, @v, @e, @l)", { p: idP, v: idV, e: idE, l: idL });
  ok(rs.every((r) => r.status === 404) && linhas === 0, "o mandato vencido, o encerrado e o de congregação: 404, e nenhum fica confirmado", [rs.map(res), linhas]);
  await q("UPDATE EstruturaMandatos SET EncerradoEm = '2027-02-03', Motivo = N'SAIDA_DO_ROL' WHERE MandatoId = @id", { id: idL });
  // duas pessoas da Geral confirmam o MESMO cargo, em processos separados
  const placar = [];
  for (const id of [idP, idT, idC]) {
    const t0 = Date.now() + 9000, uma = (quem) => processo({ handler: "estrutura", acao: "confirmar", id: String(id), metodo: "POST", t0, corpo: {}, token: { tipo: "GERAL", membroId: M[quem], permissoes: ["estrutura", "permissoes", "pessoas"] } });
    const status = (await Promise.all([uma("adm"), uma("adm3")])).map((r) => r.status).sort().join();
    placar.push([status, await escalar("SELECT COUNT(*) FROM EstruturaAcessosConfirmados WHERE MandatoId = @id", { id }), await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaAcessosConfirmados' AND RegistroId = @id", { id })].join(" "));
  }
  ok(placar.every((x) => x === "200,409 1 1"), "em 3 corridas de duas confirmações: uma passa, a outra recebe 409, uma linha e um registro na trilha", placar);
  await encerrarTudo();
}

async function cadeira() {
  console.log("== 3. a cadeira só conta quem teria o acesso ==");
  await por("Presidente", "pres"); await por("1º Titular do Conselho Fiscal", "cons");
  const olha = async () => [await ehPresidente("pres"), (await conselho()).includes(M.cons)];
  const mudar = (campo) => q(`UPDATE MembroReferencia SET ${campo} WHERE MembroId IN (@a, @b)`, { a: M.pres, b: M.cons });
  ok((await olha()).join() === "true,true", "de partida: o Presidente e o conselheiro", await olha());
  await mudar("Status = N'INATIVO'"); const inativo = await olha(); await mudar("Status = N'ATIVO'");
  ok(inativo.join() === "false,false", "o inativo no rol não assina como Presidente nem vota", inativo);
  await mudar("DataAdmissao = '2027-01-24'"); const novo = await olha(); await mudar("DataAdmissao = '2020-01-01'");
  ok(novo.join() === "false,false", "com 10 dias de membro também não", novo);
  ok((await olha()).join() === "true,true", "de volta ao rol e com o tempo, a cadeira volta");
  await encerrarTudo();
}

async function juntas() {
  console.log("== 4. a posse e a cadeira em Órgãos no mesmo instante ==");
  const CF = await org("CONSELHO_FISCAL"), pres = await cargo("Presidente");
  const placar = [];
  for (const k of ["c1", "c2", "c3", "c4"]) {
    const t0 = Date.now() + 9000, token = { tipo: "GERAL", membroId: M.adm, permissoes: ["estrutura", "permissoes", "pessoas"] };
    const [a, b] = await Promise.all([
      processo({ handler: "estrutura", acao: "mandatos", metodo: "POST", token, t0, corpo: { cargoId: pres, posicao: 1, lugar: { tipo: "GLOBAL", id: null }, membroId: M[k], inicio: L.hojeBr() } }),
      processo({ handler: "assentos", metodo: "POST", token, t0, corpo: { membroId: M[k], orgaoId: CF, tipoAssento: "FUNCAO", cargoOuFuncao: "TITULAR_3" } })]);
    const nas = [await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId = @m AND EncerradoEm IS NULL", { m: M[k] }), await escalar("SELECT COUNT(*) FROM Assentos WHERE MembroId = @m AND DataFim IS NULL", { m: M[k] })];
    placar.push({ k, posse: res(a), cadeira: res(b), nas });
    await encerrarTudo();
  }
  ok(placar.every((x) => x.nas[0] + x.nas[1] === 1), "em 4 corridas, a pessoa fica em uma só das duas", placar);
}

async function termos() {
  console.log("== 5. quem assina os termos de posse ==");
  const CPF = "52998224725", CPF_NA_TELA = /529\.982\.247-25/;
  await q("UPDATE MembroReferencia SET Cpf = @c, Endereco = N'Rua de Mentira E2E226B, 10' WHERE MembroId = @m", { c: CPF, m: M.titular });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Vila Nova E2E226B'");
  const secretario = await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Secretário' AND Ativo = 1");
  const membro = (k) => L.sessao(M[k], { via: "SENHA", fator: { via: "SENHA", em: Date.now() } });
  const posse = await rota("Estrutura", "mandatos", ADM(), "POST", { cargoId: secretario, posicao: 1, lugar: { tipo: "CONGREGACAO", id: vn }, membroId: M.titular, inicio: L.hojeBr() });
  const termo = posse.body.termoId;
  const aceite = await rota("EstruturaTermos", "meu", membro("titular"), "POST", { frase: true, senha: SENHA }, {}, termo);
  ok(posse.status === 201 && aceite.status === 200, "de partida: um secretário de congregação com o termo aceito", [res(posse), res(aceite)]);
  // as quatro rotas, com a sessão de membro (nenhuma delas pede permissão: vale quem a pessoa é)
  const quatro = async (k) => {
    const lista = await rota("EstruturaTermos", "assinar", membro(k)), aberto = await rota("EstruturaTermos", "termo", membro(k), "GET", undefined, {}, termo), pdf = await rota("EstruturaTermos", "pdf", membro(k), "GET", undefined, {}, termo);
    const assinar = await rota("EstruturaTermos", "assinar", membro(k), "POST", { termoIds: [termo], frase: true, senha: SENHA });
    const inicio = await rota("Estrutura", "inicio", L.GERAL(M[k], ["estrutura"]));
    return { status: [lista.status, aberto.status, pdf.status, assinar.status].join(), cpf: CPF_NA_TELA.test(JSON.stringify(aberto.body || null)), menu: inicio.body.assinante || null };
  };
  const assinado = async () => { const [x] = await q("SELECT PresidenteId, SecretarioId FROM EstruturaTermos WHERE TermoId = @t", { t: termo }); return [Number(x.PresidenteId) || 0, Number(x.SecretarioId) || 0].join(); };
  const NADA = JSON.stringify({ status: "404,404,404,404", cpf: false, menu: null });
  ok(JSON.stringify(await quatro("outro")) === NADA, "o membro sem cargo: 404 nas quatro", await quatro("outro"));
  const idP = await antigo("Presidente", "pres"), idS = await antigo("Secretário Geral", "sec");
  for (const [nome, k] of [["o Presidente", "pres"], ["o Secretário Geral", "sec"]]) {
    const r = await quatro(k);
    ok(JSON.stringify(r) === NADA, `${nome} que já estava no banco, sem a confirmação: 404 na lista, no termo, no PDF e na assinatura, e sem o item no menu`, r);
  }
  ok((await assinado()) === "0,0", "e nenhum termo ficou assinado", await assinado());
  const conf = [await confirmar(idP), await confirmar(idS)];
  for (const [nome, k, papel] of [["o Presidente", "pres", "PRESIDENTE"], ["o Secretário Geral", "sec", "SECRETARIO"]]) {
    const r = await quatro(k);
    ok(conf.every((x) => x.status === 200) && r.status === "200,200,200,200" && r.cpf && r.menu === papel, `${nome} confirmado: lista, abre, baixa o PDF e assina`, [conf.map(res), r]);
  }
  ok((await assinado()) === `${M.pres},${M.sec}`, "as duas assinaturas ficaram no termo", await assinado());
  // o que mudou no rol vale na hora, como no acesso e na cadeira
  await q("UPDATE MembroReferencia SET Status = N'INATIVO' WHERE MembroId = @m", { m: M.pres });
  const inativo = await quatro("pres");
  await q("UPDATE MembroReferencia SET Status = N'ATIVO' WHERE MembroId = @m", { m: M.pres });
  ok(JSON.stringify(inativo) === NADA, "o Presidente inativo no rol também não abre os termos", inativo);
  await encerrarTudo();
  await q("UPDATE EstruturaMandatos SET EncerradoEm = '2027-02-03', Motivo = N'SAIDA_DO_ROL' WHERE MembroId = @m AND EncerradoEm IS NULL", { m: M.titular });
}

async function vagos() {
  console.log("== 6. os cargos vagos com o próximo já escolhido ==");
  RELOGIO.fixar("2026-12-30T15:00:00Z");
  const antes = (await rota("Estrutura", "vagos", ADM())).body;
  const r = await por("Presidente", "pres", "2027-01-01");
  const depois = (await rota("Estrutura", "vagos", ADM())).body;
  const linha = (depois.linhas || []).find((l) => l.cargo === "Presidente");
  ok(r.status === 201 && linha && /começa em 01\/01\/2027/.test(linha.depois || "") && !/põe outro/.test(linha.oQueFaltaGeral || ""), "a linha do cargo diz quem começa e não pede outro", [res(r), linha]);
  ok(depois.numeros.vagos === antes.numeros.vagos && depois.numeros.daGeral === antes.numeros.daGeral - 1, "sai do \"para resolver\" da Geral, e continua entre os vagos de hoje", [antes.numeros, depois.numeros]);
}

async function principal() {
  const senhas = A("shared/senhaPessoa.js");
  await q("INSERT INTO Congregacoes (Nome, Ativa, Numero) VALUES (N'Vila Nova E2E226B', 1, 7227)");
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Vila Nova E2E226B'");
  for (const k of NOMES) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
      VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'M', '1980-01-01', '2020-01-01')`, { id: M[k], n: `Pessoa ${k} E2E226B`, c: vn });
  }
  for (const k of ["pres", "sec", "titular", "outro"]) await senhas.gravarSenha(await pool(), M[k], SENHA);
  await q("UPDATE Lideranca SET AtivoAte = '2020-01-01'");
  await encerrarTudo();
  ok(CARGOS_DA_GERAL.length === 16 && PAPEIS_DOS_CARGOS.length === 6, "16 cargos, 6 papéis");
  for (const parte of [papeis, confirmacao, naoSeConfirma, cadeira, juntas, termos, vagos]) {
    // uma parte que quebra não esconde as outras: conta como falha e segue
    try { await parte(); } catch (e) { ok(false, `a parte "${parte.name}" quebrou`, String(e && e.stack).slice(0, 500)); await encerrarTudo(); }
  }
}
principal().then(() => L.fim("e2e-226b (o papel, a confirmação e a cadeira dos cargos da Geral)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
