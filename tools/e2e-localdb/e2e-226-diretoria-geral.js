// e2e-226-diretoria-geral.js — a issue #242: a diretoria da Geral e o Conselho Fiscal postos SÓ pela Estrutura, já com o acesso e a cadeira, contra o SQL Server
// de verdade e pelas rotas de verdade (a entrada com a senha e a chave do aparelho: lib-chave.js). Dados de mentira ("... E2E226", matrículas 997500 a 997599).
// O relógio anda como o lançamento: 30/12/2026, a virada, 01/01/2027 e 03/02/2027 (relogio.js). Prova:
//   1. a migração 226 de novo não muda nada; os 16 cargos, um lugar em cada; os papéis de partida;
//   2. só quem tem "permissoes" na Geral põe: quem só tem a Estrutura recebe 403 pela rota, em cada um dos 16 cargos, e nada nasce; ninguém se põe; só membro;
//   3. 30 e 31/12: o cargo que começa em 01/01 ainda não dá acesso nem cadeira; o que começa em 30/12 acaba em 31/12; o que a pessoa já consegue fazer antes
//      (#251: aceitar o termo de posse, sim; cadastrar a chave do aparelho, só com um cargo da Geral valendo) e o cargo da Geral posto nos dois anos;
//   4. 01/01: a entrada pede a chave do aparelho e o termo de confidencialidade; o aparelho lembrado de antes não passa;
//   5. o quadro do dia 1º do estudo da #227, com todos os cargos postos só pela Estrutura: o Financeiro, Membros e a Estrutura;
//   6. ninguém acumula a Diretoria e o Conselho Fiscal, nem parente até o 2º grau, na Estrutura e em Órgãos;
//   7. duas posses no mesmo instante (processos separados): o mesmo cargo, a mesma pessoa em dois cargos e dois parentes;
//   8. o fim: a saída acaba com o acesso e a cadeira; o que foi dado à parte em Permissões e em Órgãos fica; o mandato que vence em 31/12;
//      e, do começo ao fim, o sino: o aviso da Geral chega a quem tem a permissão pelo cargo, uma vez só, e para quando o cargo acaba;
//   9. a trava do último administrador conta quem administra pelo cargo; nenhuma outra rota da Estrutura mexe num mandato da Geral.
// Base cenario-prod passada pelo executor deste ramo: `BASE=cenario-242 bash rodar.sh roteiro e2e-226-diretoria-geral.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-da-diretoria-226-" + "x".repeat(30);
const RELOGIO = require("./relogio"); RELOGIO.fixar("2026-12-30T15:00:00Z");
const { execFile } = require("child_process");
const L = require("./lib");
const { ok, q, escalar, path, API } = L;
const { chamarRota } = require("./lib-afm");
const { novaChave, ORIGEM } = require("./lib-chave");
const A = (f) => require(path.join(API, f));
require.cache[require.resolve(path.join(API, "shared/notificacaoEmail.js"))] = { id: "x", loaded: true, exports: { enviarEmailNotificacao: async () => true, enviarEmailComunicado: async () => ({ ok: false }) } };
const { CARGOS_DA_GERAL } = A("shared/cargosDaGeral.js");

const SENHA = "Senha do roteiro duzentos e 26";
const VN = "Vila Nova E2E226", AREA = "Área E2E226";
const NOMES = ["adm", "pres", "vice", "sg", "tg", "cf1", "cf2", "cf3", "supl", "pastor", "dir", "tes", "sec", "fulano", "irmaoDoTg", "outroA", "outroB", "outroC", "outroD", "parente1", "parente2", "sofia", "cedo", "doisAnos", "sgAntes"];
const M = Object.fromEntries(NOMES.map((k, i) => [k, 997500 + i]));
const quem = (k) => `Pessoa ${k} E2E226`;
let ip = 0;
const H = (extra = {}) => ({ "x-forwarded-for": `177.52.${(ip >> 8) & 255}.${ip++ & 255}`, "user-agent": "Roteiro E2E226", origin: ORIGEM, ...extra });
const rota = (f, acao, token, metodo = "GET", corpo, query = {}, id) => chamarRota(`${f}/index.js`, { metodo, token, corpo, query, headers: H(),
  binding: { acao, ...(id !== undefined ? { id: String(id) } : {}) } });
const res = (r) => `${r && r.status} ${JSON.stringify((r && r.body && (r.body.mensagem || r.body)) || null).slice(0, 260)}`;
const DIA = (iso) => RELOGIO.fixar(iso);

// a entrada de verdade: a senha; na Geral e no Conselho, a chave do aparelho (cadastrada na 1ª vez); o termo de confidencialidade, na 1ª vez
const CHAVES = {};
const pelaSenha = (k, extra = {}) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula: M[k], senha: SENHA, ...extra }, headers: H() });
async function entrar(k) {
  const e = await pelaSenha(k);
  if (!e.body.segundoFator) return { ...e.body, comChave: false };
  const cadastrar = e.body.segundoFator === "cadastrar";
  if (cadastrar) CHAVES[k] = novaChave();
  const r = await chamarRota("SegundoFator/index.js", { metodo: "POST", binding: { acao: cadastrar ? "cadastro" : "chave" }, headers: H(),
    corpo: { bilhete: e.body.bilhete, resposta: cadastrar ? CHAVES[k].cadastrar(e.body.opcoes) : CHAVES[k].usar(e.body.opcoes) } });
  return { ...r.body, comChave: true, etapa: e.body.segundoFator };
}
async function entrarEAssinar(k) {
  const e = await entrar(k);
  let token = e.token;
  for (const tipo of (token && L.auth.getSessao(token).termosPendentes) || []) token = (await chamarRota("GestaoTermos/index.js", { metodo: "POST", binding: { tipo }, token, headers: H() })).body.token;
  return { ...e, token };
}
const pelosCargos = (token) => ((L.auth.getSessao(token) || {}).concessoes || []).filter((c) => c.origem === "CARGO");

const papel = (nome) => escalar("SELECT PapelId FROM Papeis WHERE Nome = @n AND Nivel = N'GLOBAL'", { n: nome });
const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c AND Ativo = 1", { n: nivel, c: nome });
const mandatosDaGeral = () => escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE EscopoTipo = N'GLOBAL'");
const ADM = () => L.GERAL(M.adm, ["estrutura", "permissoes", "pessoas", "catalogos"]);
const SO_ESTRUTURA = () => L.GERAL(M.adm, ["estrutura", "pessoas"]);
const por = async (token, nivel, nome, k, { tipo = "GLOBAL", id = null, inicio = L.hojeBr() } = {}) => rota("Estrutura", "mandatos", token, "POST",
  { cargoId: await cargo(nivel, nome), posicao: 1, lugar: { tipo, id }, membroId: M[k], inicio });
const porNaGeral = (nome, k, extra) => por(ADM(), "GERAL", nome, k, extra);
const conselho = async () => { const pool = await L.obterPool(); return (await A("shared/finAberturaDb.js").conselheiros(() => pool.request())).map((x) => Number(x.id)); };
// quem recebe no sino o aviso da Geral de cada permissão (shared/notificacoes.js), só as pessoas do roteiro, com as repetidas
const avisados = async (permissao) => (await A("shared/notificacoes.js").resolverDestinatariosPorPermissao(await L.obterPool(), { permissao, nivel: "GLOBAL", soEscopoGeral: true }))
  .map((d) => NOMES.find((k) => M[k] === Number(d.membroId))).filter(Boolean).sort().join();
const ehPresidente = async (k) => A("shared/diretoria.js").ehPresidenteAtual(await L.obterPool(), L.sql, M[k]);

function processo(spec) {
  return new Promise((resolve) => execFile(process.execPath, ["-r", "./shim-mssql.js", "worker.js", JSON.stringify(spec)], { cwd: __dirname, env: process.env, maxBuffer: 1e7 }, (e, saida) => {
    const linha = String(saida).split("\n").find((l) => l.startsWith("@@RESULTADO@@"));
    resolve(linha ? JSON.parse(linha.slice(13)) : { status: 0, erro: String((e && e.message) || saida).slice(0, 300) });
  }));
}
async function juntas(pedidos) {   // [[nome do cargo, quem]]: as posses no mesmo instante, cada uma num processo com a conexão dela
  const specs = [];
  for (const [nome, k] of pedidos) specs.push({ handler: "estrutura", acao: "mandatos", metodo: "POST", token: { tipo: "GERAL", membroId: M.adm, permissoes: ["estrutura", "permissoes"] },
    corpo: { cargoId: await cargo("GERAL", nome), posicao: 1, lugar: { tipo: "GLOBAL", id: null }, membroId: M[k], inicio: L.hojeBr() } });
  const t0 = Date.now() + 9000;
  return Promise.all(specs.map((s) => processo({ ...s, t0 })));
}
const encerrar = (membroId) => q("UPDATE EstruturaMandatos SET EncerradoEm = SYSUTCDATETIME(), Motivo = N'SAIDA_DO_ROL' WHERE MembroId = @m AND EncerradoEm IS NULL AND EscopoTipo = N'GLOBAL'", { m: membroId });

async function principal() {
  const pool = await L.obterPool();
  const senhas = A("shared/senhaPessoa.js");

  console.log("== 1. a migração 226, de novo ==");
  const retratoDaLista = async () => JSON.stringify([await q("SELECT Nome, Posicoes, Ordem, Ativo FROM EstruturaCargos ORDER BY CargoId"), await q("SELECT Nome, Nivel, Permissoes FROM Papeis ORDER BY PapelId")]);
  const antes = await retratoDaLista();
  await L.aplicarMigracao(226); await L.aplicarMigracao(226);
  ok((await retratoDaLista()) === antes, "a 226 roda de novo, duas vezes, e nada muda");
  const lista = await q("SELECT Nome, Posicoes FROM EstruturaCargos WHERE Nivel = N'GERAL' AND Ativo = 1 ORDER BY Ordem");
  ok(lista.map((x) => x.Nome).join("|") === CARGOS_DA_GERAL.map((c) => c.cargo).join("|") && lista.every((x) => Number(x.Posicoes) === 1), "os 16 cargos da Geral, na ordem, um lugar em cada", lista);
  // o que veio depois da base: as despesas (o fechamento e o caixa as leem, #137 e #217) e os departamentos (#194), na ordem do deploy
  for (const n of [219, 220, 221, 222, 235, 236, 507, 508]) await L.aplicarMigracao(n);
  const p = Object.fromEntries((await q("SELECT Nome, Permissoes FROM Papeis WHERE Nivel = N'GLOBAL' AND Nome IN (N'Vice-Presidente', N'Conselho Fiscal', N'Suplente do Conselho Fiscal')")).map((x) => [x.Nome, x.Permissoes]));
  ok(p["Conselho Fiscal"] === "conselho_fiscal" && !p["Vice-Presidente"] && !p["Suplente do Conselho Fiscal"], "os papéis novos: o titular vota; o vice e o suplente começam só com a cadeira", p);

  console.log("== o cenário ==");
  await q("INSERT INTO Areas (Nome, Ativa) VALUES (@a, 1)", { a: AREA });
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = @a", { a: AREA });
  await q("INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@n, 1, @a, 7226)", { n: VN, a: area });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: VN });
  for (const k of NOMES) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
      VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'M', '1980-01-01', '2020-01-01')`, { id: M[k], n: quem(k), c: vn });
    await senhas.gravarSenha(pool, M[k], SENHA);
  }
  const parentes = (a, b) => q("INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId) SELECT @a, @b, TipoVinculoId FROM TiposVinculoFamiliar WHERE Codigo = 'IRMAO'", { a: M[a], b: M[b] });
  await parentes("tg", "irmaoDoTg"); await parentes("parente1", "parente2");
  // só contam os cargos do roteiro: os da base acabam antes dele
  await q(`UPDATE EstruturaMandatos SET EncerradoEm = Inicio, Motivo = N'SAIDA_DO_ROL' WHERE EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL;
    UPDATE Lideranca SET AtivoAte = '2020-01-01'; UPDATE Assentos SET DataFim = '2020-01-01' WHERE DataFim IS NULL`);
  const nLid = await escalar("SELECT COUNT(*) FROM Lideranca"), nAss = await escalar("SELECT COUNT(*) FROM Assentos"), nMan = await mandatosDaGeral();

  console.log("== 2. quem põe ==");
  const negados = [];
  for (const c of CARGOS_DA_GERAL) {
    for (const [rotulo, token] of [["só a Estrutura, na Geral", SO_ESTRUTURA()], ["as Permissões numa congregação", L.LIDER(M.adm, ["estrutura", "permissoes"], [VN])], ["as Permissões da área", L.LIDER(M.adm, ["estrutura", "permissoes"], [VN], "AREA")],
      ["só as Permissões, na Geral", L.GERAL(M.adm, ["permissoes"])], ["o membro", L.PIN(M.adm)]]) {
      const r = await por(token, "GERAL", c.cargo, "outroA");
      negados.push([c.cargo, rotulo, r.status]);
    }
  }
  ok(negados.length === 80 && negados.every((x) => x[2] === 403) && (await mandatosDaGeral()) === nMan, "sem as Permissões da Geral, 403 pela rota nos 16 cargos (80 tentativas), e nenhum mandato nasce", negados.filter((x) => x[2] !== 403));
  const m403 = await por(SO_ESTRUTURA(), "GERAL", "Presidente", "outroA");
  ok(/Estrutura e as Permissões/.test(m403.body.mensagem), "a recusa diz por quê", res(m403));
  // as duas permissões em concessões separadas (a Estrutura na Geral, as Permissões só na área) não se somam
  const separadas = L.sessao(M.adm, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura", "permissoes"], concessoes: [
    { origem: "PROPRIA", ate: null, permissoes: ["estrutura"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", escopoExtensaoNome: null, departamentoId: null },
    { origem: "DELEGADA", ate: "2027-12-31", permissoes: ["permissoes"], nivel: "AREA", escopoCongregacoes: [VN], escopoExtensaoNome: null, departamentoId: null }] });
  const sep = await por(separadas, "GERAL", "Presidente", "outroA");
  ok(sep.status === 403, "a Estrutura da Geral com as Permissões só da área: 403", res(sep));
  const eu = await por(L.GERAL(M.outroA, ["estrutura", "permissoes"]), "GERAL", "Presidente", "outroA");
  ok(eu.status === 403 && (await mandatosDaGeral()) === nMan, "ninguém se põe no cargo", res(eu));
  const naoMembro = await rota("Estrutura", "mandatos", ADM(), "POST", { cargoId: await cargo("GERAL", "Presidente"), posicao: 1, lugar: { tipo: "GLOBAL", id: null }, membroId: 997599, inicio: L.hojeBr() });
  await q("UPDATE MembroReferencia SET Status = N'INATIVO' WHERE MembroId = @m", { m: M.fulano });
  const inativo = await porNaGeral("Presidente", "fulano");
  await q("UPDATE MembroReferencia SET Status = N'ATIVO' WHERE MembroId = @m", { m: M.fulano });
  ok(naoMembro.status >= 400 && naoMembro.status < 500 && inativo.status === 409 && (await mandatosDaGeral()) === nMan, "só quem é membro: a matrícula que não existe e o inativo são recusados", `${res(naoMembro)} | ${res(inativo)}`);
  const pos2 = await rota("Estrutura", "mandatos", ADM(), "POST", { cargoId: await cargo("GERAL", "Presidente"), posicao: 2, lugar: { tipo: "GLOBAL", id: null }, membroId: M.outroA, inicio: L.hojeBr() });
  ok(pos2.status === 400, "não há 2º Presidente: 400", res(pos2));

  console.log("== 3. os dias 30 e 31/12/2026 ==");
  const lembrado = await pelaSenha("pres", { lembrar: true });
  const cookie = String((lembrado.headers || {})["Set-Cookie"] || "").split(";")[0];
  ok(!!lembrado.body.token && !!cookie, "antes do cargo, ele entra como membro e o aparelho fica lembrado", res(lembrado));
  const postoAntes = await porNaGeral("Presidente", "pres", { inicio: "2027-01-01" });
  ok(postoAntes.status === 201 && postoAntes.body.fim === "2027-12-31" && !postoAntes.body.termoId, "em 30/12, o Presidente com \"Começa em 01/01/2027\": posto, até 31/12/2027", res(postoAntes));
  ok((await ehPresidente("pres")) === false && !(await entrar("pres")).comChave, "até lá, nem a cadeira nem o acesso: ele entra como membro");
  ok((await avisados("estrutura")) === "", "e os avisos da Geral ainda não vão para ele", await avisados("estrutura"));
  const curto = await porNaGeral("3º Suplente do Conselho Fiscal", "outroD");
  ok(curto.status === 201 && curto.body.fim === "2026-12-31", "o que começa em 30/12 acaba em 31/12/2026", res(curto));
  const curto2 = await porNaGeral("3º Titular do Conselho Fiscal", "fulano");
  ok(curto2.status === 201 && (await conselho()).join() === String(M.fulano), "o titular posto em 30/12 vota até 31/12", await conselho());
  // #251: posto em 30/12 com 01/01, no cargo da congregação: o termo já se aceita, com a senha; o acesso só no dia
  const cedo = await por(ADM(), "CONGREGACAO", "Tesoureiro", "cedo", { tipo: "CONGREGACAO", id: vn, inicio: "2027-01-01" });
  const eCedo = await entrar("cedo");
  const aceite = await chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(cedo.body.termoId) }, token: eCedo.token, corpo: { frase: true, senha: SENHA }, headers: H() });
  ok(cedo.status === 201 && cedo.body.fim === "2027-12-31" && !!eCedo.token && aceite.status === 200, "o tesoureiro posto em 30/12 para 01/01 entra com a senha dele e já aceita o termo de posse", `${res(cedo)} | ${res(aceite)}`);
  ok(!pelosCargos((await entrar("cedo")).token).length, "aceito o termo, o acesso ainda espera o dia 1º");
  const chaveAntes = await rota("ChavesAcesso", "registrar/opcoes", (await entrar("pres")).token, "POST", {});
  ok(chaveAntes.status === 403, "o Presidente que começa em 01/01 ainda não cadastra a chave: até lá ele entra como membro", res(chaveAntes));
  // quem precisa agir já em dezembro: o mesmo cargo nos dois anos, um pedido para cada
  const doAnoQueVem = await porNaGeral("2º Secretário Geral", "doisAnos", { inicio: "2027-01-01" });
  const deDezembro = await porNaGeral("2º Secretário Geral", "doisAnos");
  ok(doAnoQueVem.status === 201 && deDezembro.status === 201 && deDezembro.body.fim === "2026-12-31", "o mesmo cargo da Geral, posto para 01/01 e também para hoje, na mesma pessoa", `${res(doAnoQueVem)} | ${res(deDezembro)}`);
  const emDezembro = await entrarEAssinar("doisAnos");
  ok(emDezembro.etapa === "cadastrar" && (await rota("Estrutura", "painel", emDezembro.token)).status === 200, "em 30/12 ele cadastra a chave, assina a confidencialidade e o painel abre", emDezembro.etapa);
  // #255: em dezembro, as telas da diretoria já dizem quem começa em 01/01, sem dar o cargo antes da hora
  const COMECA = /começa em 01\/01\/2027$/;
  const telas = async () => {
    const [ficha, acessos, ano, vagos, painel] = [await rota("Estrutura", "congregacoes", ADM(), "GET", undefined, {}, vn), await rota("Estrutura", "acessos", ADM(), "GET", undefined, { congregacao: vn }),
      await rota("Estrutura", "diretoria-do-ano", ADM(), "GET", undefined, {}, vn), await rota("Estrutura", "vagos", ADM()), await rota("Estrutura", "painel", ADM())];
    const doTes = (l) => l.cargoId === cedoCargo && l.posicao === 1;
    return { ficha: ficha.body.diretoria.linhas.find(doTes), acessos: acessos.body.linhas.find(doTes), ano: ano.body.linhas.find(doTes),
      pres: vagos.body.linhas.find((l) => l.lugarTipo === "GLOBAL" && l.cargo === "Presidente"), painel: painel.body.precisa.find((a) => a.titulo === "Presidente vago") };
  };
  const cedoCargo = await cargo("CONGREGACAO", "Tesoureiro");
  const naVespera = async (dia) => {
    const t = await telas();
    ok(t.ficha.vago && t.acessos.situacao === "vago" && t.ano.estado === "VAGO" && [t.ficha, t.acessos, t.ano].every((l) => l.proximo && COMECA.test(l.proximo.texto) && l.proximo.inicio === "2027-01-01"),
      `em ${dia}, a ficha, os acessos e a diretoria do ano da congregação dizem quem começa em 01/01, com o cargo ainda vago`, t);
    ok(t.pres && COMECA.test(t.pres.depois) && t.pres.acao.alvo.jaPosto === true && t.painel && COMECA.test(t.painel.depois), `em ${dia}, os cargos vagos e o painel dizem quem começa como Presidente`, { pres: t.pres, painel: t.painel });
  };
  await naVespera("30/12");
  const quemEsta = (await rota("Estrutura", "vagos", ADM())).body.linhas.filter((l) => l.lugarTipo === "GLOBAL").map((l) => l.cargo);
  ok(!quemEsta.includes("2º Secretário Geral") && !quemEsta.includes("3º Titular do Conselho Fiscal"), "quem ocupa o cargo até 31/12 continua no cargo", quemEsta);
  const deNovo = await porNaGeral("Presidente", "outroB", { inicio: "2027-01-01" });
  ok(deNovo.status === 409 && /já foi preenchido/.test(deNovo.body.mensagem), "pôr outro por cima: o cargo já foi preenchido", res(deNovo));
  // #256: os termos de 2027 já criados aparecem em dezembro na lista (a mesma do "Aceite no balcão") e para quem assina, cada um só no seu alcance
  const termoCedo = Number(cedo.body.termoId);
  const listaDeTermos = async (token) => (await rota("EstruturaTermos", "lista", token)).body.lista || [];
  const deOutra = L.LIDER(M.outroB, ["estrutura"], ["Outra E2E226"]);
  const termosNaVespera = async (dia) => {
    const l = await listaDeTermos(ADM());
    ok(l.some((x) => x.termoId === termoCedo && x.ano === 2027), `em ${dia}, "Termos de posse" e "Aceite no balcão" trazem o termo de 2027, com o ano`, l.map((x) => [x.termoId, x.ano]).slice(0, 8));
    ok(!(await listaDeTermos(deOutra)).some((x) => x.termoId === termoCedo), `em ${dia}, quem é de outra congregação não vê o termo`);
  };
  await termosNaVespera("30/12");
  const sgAntes = await porNaGeral("Secretário Geral", "sgAntes");
  const eSgAntes = await entrarEAssinar("sgAntes");
  const lote = await rota("EstruturaTermos", "assinar", eSgAntes.token);
  const noLote = ((lote.body || {}).lista || []).find((x) => x.termoId === termoCedo);
  ok(sgAntes.status === 201 && sgAntes.body.fim === "2026-12-31" && lote.status === 200 && !!noLote && noLote.pronto === true,
    "em 30/12, quem assina até 31/12 vê em \"Termos para assinar\" o termo de 2027 já aceito", `${res(sgAntes)} | ${lote.status} ${JSON.stringify((lote.body || {}).numeros)}`);
  const painelSg = await rota("Estrutura", "painel", eSgAntes.token);
  ok(((painelSg.body || {}).precisa || []).some((a) => a.chave === "assinar"), "e o painel dele avisa do termo para assinar", res(painelSg).slice(0, 300));
  DIA("2027-01-01T02:50:00Z");   // 31/12, 23h50 em Belém
  await termosNaVespera("31/12");
  await naVespera("31/12");
  ok((await ehPresidente("pres")) === false && (await conselho()).join() === String(M.fulano), "às 23h50 de 31/12: o Presidente novo ainda não; o titular de dezembro ainda sim");
  DIA("2027-01-01T03:10:00Z");   // 01/01, 0h10
  ok((await ehPresidente("pres")) === true && (await conselho()).length === 0, "à 0h10 de 01/01: o Presidente já é; o titular de dezembro já não");
  const virou = await telas();
  ok(!virou.ficha.vago && virou.ficha.membroId === M.cedo && virou.acessos.situacao === "ok" && virou.ano.estado === "VALENDO" && !virou.pres && !virou.painel
    && [virou.ficha, virou.acessos, virou.ano].every((l) => !l.proximo), "à 0h10 de 01/01, as telas mostram os dois no cargo, sem o aviso de quem começa", virou);
  const emJaneiro = await listaDeTermos(ADM());
  ok(emJaneiro.some((x) => x.termoId === termoCedo) && emJaneiro.every((x) => x.ano === 2027), "em 01/01, a lista é a de 2027, com o mesmo termo", emJaneiro.map((x) => x.ano).slice(0, 8));
  const cedoNoDia = await entrar("cedo");
  ok(!cedoNoDia.comChave && pelosCargos(cedoNoDia.token).some((c) => c.ate === "2027-12-31"), "à 0h10 de 01/01 o tesoureiro que já tinha aceitado entra com o acesso, sem mais nada para fazer", pelosCargos(cedoNoDia.token));
  const seguiu = await entrar("doisAnos");
  ok(seguiu.etapa === "chave" && !((L.auth.getSessao(seguiu.token) || {}).termosPendentes || []).length && (await rota("Estrutura", "painel", seguiu.token)).status === 200,
    "e quem foi posto nos dois anos segue com a mesma chave, sem parar", seguiu.etapa);
  await q("UPDATE EstruturaMandatos SET EncerradoEm = Inicio, Motivo = N'SAIDA_DO_ROL' WHERE MembroId IN (@a, @b) AND EncerradoEm IS NULL", { a: M.cedo, b: M.doisAnos });

  console.log("== 4. a entrada em 01/01/2027 ==");
  const renovado = await chamarRota("AuthRenovar/index.js", { metodo: "POST", corpo: {}, headers: H({ cookie }) });
  ok(renovado.status === 401 && !renovado.body.token, "o aparelho lembrado de quando era só membro não abre o cargo da Geral: pede a senha e a chave", res(renovado));
  DIA("2027-01-01T12:00:00Z");
  const so = await pelaSenha("pres");
  ok(so.body.segundoFator === "cadastrar" && !so.body.token, "a senha certa abre só a etapa da chave do aparelho", res(so));
  const ePres = await entrar("pres");
  const sPres = L.auth.getSessao(ePres.token) || {};
  ok(ePres.comChave && ePres.nivel === "GLOBAL" && ePres.tipo === "Presidente" && (sPres.termosPendentes || []).join() === "CONFIDENCIALIDADE", "com a chave, a sessão é a do Presidente, com o termo de confidencialidade por assinar", { ...ePres, token: !!ePres.token });
  const semTermo = await rota("Estrutura", "painel", ePres.token);
  ok(semTermo.status === 403 && /termo/i.test(semTermo.body.mensagem), "sem assinar o termo, nada abre", res(semTermo));
  const tok = { pres: (await entrarEAssinar("pres")).token };
  ok((await rota("Estrutura", "painel", tok.pres)).status === 200, "assinado o termo, o painel abre");
  const emOrdem = (l) => l.map((x) => x.trim()).filter(Boolean).sort().join();
  const permissoesDoPapel = emOrdem(String(await escalar("SELECT Permissoes FROM Papeis WHERE PapelId = @p", { p: await papel("Presidente") })).split(","));
  ok(pelosCargos(tok.pres).length === 1 && emOrdem(pelosCargos(tok.pres)[0].permissoes) === permissoesDoPapel && pelosCargos(tok.pres)[0].ate === "2027-12-31",
    "o acesso é o do papel Presidente, até 31/12/2027", pelosCargos(tok.pres));

  console.log("== 5. o quadro do dia 1º, só pela Estrutura ==");
  for (const [nome, k] of [["1º Vice-Presidente", "vice"], ["Secretário Geral", "sg"], ["Tesoureiro Geral", "tg"], ["1º Titular do Conselho Fiscal", "cf1"], ["2º Titular do Conselho Fiscal", "cf2"],
    ["3º Titular do Conselho Fiscal", "cf3"], ["1º Suplente do Conselho Fiscal", "supl"]]) {
    const r = await porNaGeral(nome, k);
    ok(r.status === 201, `a Geral põe: ${nome}`, res(r));
  }
  for (const [nivel, nome, k, tipo, id] of [["AREA", "Pastor de área", "pastor", "AREA", area], ["CONGREGACAO", "Dirigente", "dir", "CONGREGACAO", vn], ["CONGREGACAO", "Tesoureiro", "tes", "CONGREGACAO", vn], ["CONGREGACAO", "Secretário", "sec", "CONGREGACAO", vn]]) {
    const r = await por(ADM(), nivel, nome, k, { tipo, id });
    const e = await entrar(k);
    const ac = await chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(r.body.termoId) }, token: e.token, corpo: { frase: true, senha: SENHA }, headers: H() });
    ok(r.status === 201 && !e.comChave && ac.status === 200, `a Geral põe e a pessoa aceita o termo de posse: ${nome}`, `${res(r)} | ${res(ac)}`);
  }
  ok((await escalar("SELECT COUNT(*) FROM Lideranca")) === nLid && (await escalar("SELECT COUNT(*) FROM Assentos")) === nAss, "nada foi copiado para Permissões nem para as cadeiras");
  DIA("2027-02-03T15:00:00Z");
  const entradas = {};
  for (const k of ["pres", "vice", "sg", "tg", "cf1", "cf2", "cf3", "supl", "pastor", "dir", "tes", "sec"]) { entradas[k] = await entrarEAssinar(k); tok[k] = entradas[k].token; }
  ok(["pres", "sg", "tg", "cf1", "cf2", "cf3"].every((k) => entradas[k].comChave && tok[k]) && ["vice", "supl", "pastor", "dir", "tes", "sec"].every((k) => !entradas[k].comChave && tok[k]),
    "a Geral e o Conselho entram com a chave; o vice e o suplente (só a cadeira) e os locais, só com a senha", Object.entries(entradas).map(([k, e]) => `${k}:${e.comChave}:${!!e.token}`));

  ok((await avisados("estrutura")) === "pres,sg", "o aviso da Geral que pede a Estrutura chega ao Presidente e ao Secretário Geral, só pelo cargo; ao vice e aos locais, não", await avisados("estrutura"));
  const doFinanceiro = await avisados("financeiro");
  ok(doFinanceiro.split(",").includes("tg") && !/cf|supl|vice|tes/.test(doFinanceiro), "o do Financeiro chega ao Tesoureiro Geral, e não ao Conselho nem ao tesoureiro da congregação", doFinanceiro);

  const centro = await escalar("SELECT CentroCustoId FROM FinCentrosCusto WHERE Codigo = N'GERAL_TESOURO'");
  await q(`DELETE FROM FinSaldosAberturaVotos; DELETE FROM FinSaldosAbertura WHERE CentroCustoId = ${centro};
    INSERT INTO FinSaldosAbertura (CentroCustoId, Valor, Situacao, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo, LancadoPor) VALUES (${centro}, 100, N'CONSELHO', N'abr-1-x', N'application/pdf', N'x.pdf', ${M.adm})`);
  const saldo = Number(await escalar(`SELECT SaldoAberturaId FROM FinSaldosAbertura WHERE CentroCustoId = ${centro}`));
  const quadro = [];
  const linha = async (texto, esperado, r) => { const x = await r; const st = x && typeof x === "object" ? x.status : x; quadro.push(`${texto}: ${st}`); ok(st === esperado, texto, x && typeof x === "object" ? res(x) : String(x)); };
  await linha("o Presidente abre os repasses", 200, rota("FinRepasses", "", tok.pres));
  await linha("o Tesoureiro Geral abre os repasses", 200, rota("FinRepasses", "", tok.tg));
  await linha("o Tesoureiro Geral chega ao aceite do repasse (número que não existe)", 404, rota("FinRepasses", "aceitar", tok.tg, "POST", { id: 999999 }));
  await linha("o Secretário Geral só vê o Financeiro: abre os repasses", 200, rota("FinRepasses", "", tok.sg));
  await linha("o Secretário Geral não aceita repasse", 403, rota("FinRepasses", "aceitar", tok.sg, "POST", { id: 999999 }));
  await linha("o tesoureiro local abre os lançamentos", 200, rota("FinLancamentos", "", tok.tes, "GET", undefined, { mes: "2027-02" }));
  ok((await conselho()).sort().join() === [M.cf1, M.cf2, M.cf3].join(), "os titulares que votam são os três da Estrutura (o suplente não)", await conselho());
  await linha("o suplente não vota o saldo de abertura", 403, rota("FinCentrosCusto", "votar", tok.supl, "POST", { id: saldo, voto: "CONFIRMA" }));
  await linha("o Presidente não vota o saldo de abertura", 403, rota("FinCentrosCusto", "votar", tok.pres, "POST", { id: saldo, voto: "CONFIRMA" }));
  await linha("o 1º titular vota o saldo de abertura", 200, rota("FinCentrosCusto", "votar", tok.cf1, "POST", { id: saldo, voto: "CONFIRMA" }));
  await linha("o 2º titular vota o saldo de abertura", 200, rota("FinCentrosCusto", "votar", tok.cf2, "POST", { id: saldo, voto: "CONFIRMA" }));
  await linha("com 2 votos, o saldo vale", "VALE", escalar(`SELECT Situacao FROM FinSaldosAbertura WHERE SaldoAberturaId = ${saldo}`));
  await linha("o titular vota o fechamento de janeiro", 201, rota("FinFechamento", "votar", tok.cf3, "POST", { mes: "2027-01", voto: "FECHAR" }));
  await linha("o Financeiro reconhece o Presidente", true, ehPresidente("pres"));
  await linha("e o vice não é o Presidente", false, ehPresidente("vice"));
  await linha("o aviso de mexida no acesso da Geral chega ao Presidente", M.pres, A("shared/criseSegurancaDb.js").presidenteAtual(pool).then((x) => Number((x && x.membroId) || x)));
  await linha("o Presidente abre a lista de pessoas", 200, rota("GestaoPessoas", undefined, tok.pres));
  await linha("o Secretário Geral abre a lista de pessoas", 200, rota("GestaoPessoas", undefined, tok.sg));
  await linha("o dirigente abre a lista de pessoas", 200, rota("GestaoPessoas", undefined, tok.dir));
  await linha("o vice, sem o papel ligado, não abre a lista de pessoas", 403, rota("GestaoPessoas", undefined, tok.vice));
  await linha("o Presidente abre o painel da Estrutura", 200, rota("Estrutura", "painel", tok.pres));
  await linha("o dirigente abre o painel da Estrutura", 200, rota("Estrutura", "painel", tok.dir));
  const termos = (await q("SELECT t.TermoId FROM EstruturaTermos t JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId WHERE t.AceitoEm IS NOT NULL AND em.EncerradoEm IS NULL AND em.MembroId BETWEEN 997500 AND 997599")).map((x) => x.TermoId);
  const a1 = await rota("EstruturaTermos", "assinar", tok.pres, "POST", { termoIds: termos, frase: true, senha: SENHA });
  const a2 = await rota("EstruturaTermos", "assinar", tok.sg, "POST", { termoIds: termos, frase: true, senha: SENHA });
  ok(termos.length === 4 && a1.body.assinados === 4 && a2.body.assinados === 4, "o Presidente e o Secretário Geral assinam os 4 termos de posse", `${res(a1)} | ${res(a2)}`);
  console.log("   " + quadro.join("\n   "));

  console.log("== 6. ninguém acumula, nem parente ==");
  const nAntes6 = await mandatosDaGeral();
  const ac1 = await porNaGeral("2º Suplente do Conselho Fiscal", "vice");
  const ac2 = await porNaGeral("2º Vice-Presidente", "cf1");
  ok(ac1.status === 409 && ac2.status === 409, "da Diretoria para o Conselho e do Conselho para a Diretoria: 409", `${res(ac1)} | ${res(ac2)}`);
  const pa1 = await porNaGeral("2º Suplente do Conselho Fiscal", "irmaoDoTg");
  ok(pa1.status === 409 && /parent/i.test(pa1.body.mensagem) && (await mandatosDaGeral()) === nAntes6, "o irmão do Tesoureiro Geral não entra no Conselho Fiscal: 409", res(pa1));
  const org = (s) => escalar("SELECT OrgaoId FROM Orgaos WHERE Sigla = @s", { s });
  const cadeira = async (k, o, c) => rota("GestaoAssentos", undefined, ADM(), "POST", { membroId: M[k], orgaoId: await org(o), tipoAssento: "FUNCAO", cargoOuFuncao: c, duracaoMeses: 10 });
  const orgaos = [await cadeira("vice", "CONSELHO_FISCAL", "SUPLENTE_2"), await cadeira("cf1", "DIRETORIA_EXECUTIVA", "SECRETARIO_2"), await cadeira("irmaoDoTg", "CONSELHO_FISCAL", "SUPLENTE_2"), await cadeira("outroA", "DIRETORIA_EXECUTIVA", "PRESIDENTE")];
  ok(orgaos.every((r) => !(r.body && r.body.sucesso)) && (await escalar("SELECT COUNT(*) FROM Assentos")) === nAss, "em Órgãos, o mandato da Estrutura também conta: o acúmulo, o parente e a cadeira já ocupada são recusados", orgaos.map(res));

  console.log("== 7. duas posses no mesmo instante ==");
  const um201 = (r) => r.filter((x) => x.status === 201).length === 1 && r.filter((x) => x.status === 409).length === 1;
  const r1 = await juntas([["2º Vice-Presidente", "outroA"], ["2º Vice-Presidente", "outroB"]]);
  ok(um201(r1), "o mesmo cargo para duas pessoas: uma fica, a outra recebe 409", r1);
  const r2 = await juntas([["2º Secretário Geral", "outroC"], ["2º Suplente do Conselho Fiscal", "outroC"]]);
  ok(um201(r2) && (await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId = @m AND EncerradoEm IS NULL", { m: M.outroC })) === 1, "a mesma pessoa na Diretoria e no Conselho: só uma fica", r2);
  await encerrar(M.outroC);
  const r3 = await juntas([["3º Vice-Presidente", "parente1"], ["2º Suplente do Conselho Fiscal", "parente2"]]);
  ok(um201(r3), "dois irmãos, um em cada órgão: só um fica", r3);

  console.log("== 8. o fim do cargo ==");
  // a sofia tem o que lhe foi dado à parte em Permissões, e um cargo da Geral na Estrutura; o outroD, uma cadeira dada em Órgãos
  const daParte = await rota("GestaoLideranca", undefined, ADM(), "POST", { membroId: M.sofia, papelId: await papel("Tesoureiro"), escopoTipo: "GLOBAL", escopoId: null });
  const posseSofia = await porNaGeral("3º Secretário Geral", "sofia");
  const origens = (e) => ((L.auth.getSessao(e.token) || {}).concessoes || []).map((c) => c.origem).join();
  const eSofia = await entrarEAssinar("sofia");
  const doPermissoes = () => q("SELECT PapelId, AtivoAte FROM Lideranca WHERE MembroId = @m", { m: M.sofia }).then(JSON.stringify);
  const lidAntes = await doPermissoes();
  ok(daParte.status < 300 && posseSofia.status === 201 && origens(eSofia) === "PROPRIA,CARGO", "o cargo da Estrutura soma ao que foi dado em Permissões, cada um no seu", `${res(daParte)} | ${res(posseSofia)} | ${origens(eSofia)}`);
  const comSofia = (await avisados("financeiro_ver")) + "|" + (await avisados("financeiro"));
  ok(comSofia.split(/[,|]/).filter((k) => k === "sofia").length >= 1 && comSofia.split("|").every((l) => l.split(",").filter((k) => k === "sofia").length <= 1), "a sofia, com Permissões e cargo, recebe cada aviso uma vez só", comSofia);
  const dada = await cadeira("outroD", "CONSELHO_FISCAL", "SUPLENTE_3");
  ok(dada.status < 300 && dada.body.sucesso !== false, "a cadeira dada à parte em Órgãos (o mandato de dezembro dele já venceu)", res(dada));
  // as causas que acabam com o cargo são as de sempre: a medida cautelar com o acesso suspenso (pela rota) e a saída do cargo (shared/vacancia.js)
  const sessaoDoCf1 = tok.cf1;
  const medida = await rota("GestaoMedidasCautelares", undefined, ADM(), "POST", { membroId: M.cf1, motivo: "Motivo de mentira do roteiro 226", suspenderAcessoSistema: true });
  ok(medida.status < 300 && medida.body.sucesso === true, "a medida cautelar no 1º titular", res(medida));
  const caiu = await escalar("SELECT COUNT(*) FROM SessoesAtivas WHERE MembroId = @m AND Encerrada = 0", { m: M.cf1 });
  ok(!!sessaoDoCf1 && caiu === 0, "as sessões dele caem", caiu);
  await A("shared/vacancia.js").encerrarVinculos(pool, L.sql, M.pres, "DISCIPLINA");
  await encerrar(M.sofia);
  ok((await ehPresidente("pres")) === false && !(await conselho()).includes(M.cf1), "quem saiu do cargo perde a cadeira na hora", await conselho());
  ok((await avisados("estrutura")) === "sg", "e deixa de receber os avisos da Geral", await avisados("estrutura"));
  const depois = await pelaSenha("pres");
  ok(!depois.body.segundoFator && !!depois.body.token && !pelosCargos(depois.body.token).length, "e entra sem o acesso da Geral", res({ status: depois.status, body: { ...depois.body, token: !!depois.body.token } }));
  const vSofia = await entrarEAssinar("sofia");
  ok(origens(vSofia) === "PROPRIA" && (await doPermissoes()) === lidAntes && (await escalar("SELECT COUNT(*) FROM Assentos WHERE MembroId = @m AND DataFim IS NULL AND DataTerminoPrevisao >= '2027-02-04'", { m: M.outroD })) === 1,
    "o que foi dado em Permissões e em Órgãos continua igual", origens(vSofia));
  DIA("2027-12-31T15:00:00Z");
  ok((await conselho()).length === 2, "em 31/12/2027 os titulares ainda votam", await conselho());
  DIA("2028-01-01T15:00:00Z");
  const jaSem = await pelaSenha("tg");
  ok((await conselho()).length === 0 && !jaSem.body.segundoFator && !pelosCargos(jaSem.body.token).length, "em 01/01/2028 o mandato venceu: a cadeira e o acesso acabam sozinhos", res(jaSem));
  ok((await avisados("estrutura")) === "" && (await avisados("financeiro")) === "sofia", "e os avisos também: só fica a sofia, pelo que tem em Permissões", `${await avisados("estrutura")} | ${await avisados("financeiro")}`);
  DIA("2027-02-04T15:00:00Z");

  console.log("== 9. a trava do último administrador e as outras rotas ==");
  const trava = A("shared/travaPermissoes.js");
  await encerrar(M.outroB);
  const comAPermissao = await q("SELECT Nome FROM Papeis WHERE Nivel = N'GLOBAL' AND CONCAT(N',', REPLACE(Permissoes, N' ', N''), N',') LIKE N'%,permissoes,%'");
  console.log("   os papéis da Geral que dão os acessos: " + comAPermissao.map((x) => x.Nome).join(", "));
  await encerrar(M.sg);
  const novoPres = await porNaGeral("Presidente", "outroB");
  const s1 = await trava.situacaoDoCargo(pool, L.sql, M.outroB, L.hojeBr());
  ok(novoPres.status === 201 && s1.alvoAdministra === true && s1.outros === 0 && trava.ficariaSemAdministrador(s1), "o Presidente posto pela Estrutura é o único que administra os acessos: a saída dele é barrada", `${res(novoPres)} ${JSON.stringify(s1)}`);
  const barrada = await rota("GestaoMedidasCautelares", undefined, ADM(), "POST", { membroId: M.outroB, motivo: "Motivo de mentira do roteiro 226", suspenderAcessoSistema: true });
  ok(!(barrada.body && barrada.body.sucesso) && /é a única com a permissão/.test((barrada.body || {}).mensagem || ""), "pela rota: a medida que tiraria o último administrador é recusada", res(barrada));
  const idPres = await escalar("SELECT MandatoId FROM EstruturaMandatos WHERE MembroId = @m AND EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL", { m: M.outroB });
  const retrato = () => q("SELECT MandatoId, CargoId, MembroId, Inicio, Fim, EncerradoEm FROM EstruturaMandatos WHERE EscopoTipo = N'GLOBAL' ORDER BY MandatoId").then(JSON.stringify);
  const antes9 = await retrato();
  const fora = [];
  for (const [acao, corpo] of [["subir", {}], ["encerrar", {}], ["trocar", { membroId: M.outroA }], ["virada", { mandatoIds: [idPres] }], ["renovar", { mandatoIds: [idPres] }], ["sem-cargo", { mandatoId: idPres }], ["mandatos", { mandatoId: idPres }]])
    for (const metodo of ["POST", "PUT", "DELETE", "PATCH"]) for (const [rotulo, token] of [["só a Estrutura", SO_ESTRUTURA()], ["tudo", ADM()]]) fora.push([acao, metodo, rotulo, (await rota("Estrutura", acao, token, metodo, corpo, {}, idPres)).status]);
  ok((await retrato()) === antes9 && fora.every((x) => x[3] >= 400 && x[3] < 500), "nenhuma outra ação da Estrutura muda um mandato da Geral, nem dá erro 500", fora.filter((x) => x[3] < 400 || x[3] >= 500));
  const perfil = await rota("Estrutura", "perfis", ADM(), "POST", { modulos: ["membros", "financeiro", "estrutura"] }, {}, await cargo("GERAL", "1º Suplente do Conselho Fiscal"));
  ok(perfil.status === 409 && /Permissões/.test(perfil.body.mensagem), "o perfil de um cargo da Geral não muda pela Estrutura: 409, e diz onde", res(perfil));
}
principal().then(() => L.fim("e2e-226 (a diretoria da Geral e o Conselho Fiscal pela Estrutura)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
