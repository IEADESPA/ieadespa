// e2e-2812-cargo-e-transferencia.js — o cargo e a transferência, a data de entrada e o juntar fichas (28/12/2026), contra o SQL Server de verdade e pelas rotas
// de verdade. Dados de mentira ("... E2E2812", matrículas 996100 a 996199). O dia é 30/12/2026. Prova:
//   1. quem tem cargo que é só da congregação (hoje ou de 01/01) não se transfere: pela Geral, pela congregação, pela própria pessoa, e no aceite de um pedido
//      de antes do cargo; a recusa diz o cargo e o que fazer; tirado do cargo, transfere no mesmo dia;
//   2. quem tem cargo da área ou da Geral só a Secretaria Geral transfere, e o cargo e o acesso continuam; o dirigente e o acesso sem cargo não seguram;
//   3. a posse e a transferência no mesmo instante (processos separados): nunca as duas;
//   4. a data de entrada: a vazia se preenche e não impede o cargo; a que já está, fora da Geral, não se apaga nem se troca, em nenhum caminho (#198);
//   5. o membro que veio da planilha sem a data: completado, a Geral o põe no cargo no mesmo dia;
//   6. juntar fichas: a situação sugerida é a da ficha já completada, a pendência acaba junto e o desfazer a reabre; o cargo acompanha a congregação.
// Base cenario-prod passada pelo executor deste ramo: `BASE=cenario-242 bash rodar.sh roteiro e2e-2812-cargo-e-transferencia.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-do-cargo-2812-" + "x".repeat(30);
const RELOGIO = require("./relogio"); RELOGIO.fixar("2026-12-30T15:00:00Z");
const { execFile } = require("child_process");
const L = require("./lib");
const { ok, q, escalar, path, API } = L;
const { chamarRota } = require("./lib-afm");
const { ORIGEM } = require("./lib-chave");
const A = (f) => require(path.join(API, f));
require.cache[require.resolve(path.join(API, "shared/notificacaoEmail.js"))] = { id: "x", loaded: true, exports: { enviarEmailNotificacao: async () => true, enviarEmailComunicado: async () => ({ ok: false }) } };

const NOMES = ["adm", "secvn", "secms", "secbp", "vice", "jan", "tes", "livre", "pastor", "dgeral", "dirig", "corrida", "semdata", "comdata", "planilha", "sug", "f1", "f2", "f3", "f4", "f5", "f6"];
const M = Object.fromEntries(NOMES.map((k, i) => [k, 996100 + i]));
const VN = "Vila Nova E2E2812", MS = "Monte Sião E2E2812", BP = "Bairro da Paz E2E2812", MOTIVO = "Muda de congregação neste mês.";
const cong = {};
let area, ip = 0;
const H = () => ({ "x-forwarded-for": `177.28.12.${ip++ & 255}`, "user-agent": "Roteiro E2E2812", origin: ORIGEM });
const rota = (f, { acao, id, token, metodo = "GET", corpo, query, ligado = {} }) => chamarRota(`${f}/index.js`, { metodo, token, corpo, query, headers: H(),
  binding: { ...ligado, ...(acao ? { acao } : {}), ...(id !== undefined ? { id: String(id) } : {}) } });
const res = (r) => `${r && r.status} ${JSON.stringify((r && r.body && (r.body.mensagem || r.body)) || null).slice(0, 300)}`;
const ADM = () => L.GERAL(M.adm, ["estrutura", "permissoes", "pessoas"]);
const SEC = (k, nome) => L.LIDER(M[k], ["pessoas", "estrutura"], [nome]);
const pool = () => L.obterPool();
const cargoId = (nome, nivel) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c AND Ativo = 1", { c: nome, n: nivel });
const por = async (nome, nivel, id, k, { token = ADM(), inicio = L.hojeBr(), posicao = 1 } = {}) => rota("Estrutura", { acao: "mandatos", token, metodo: "POST",
  corpo: { cargoId: await cargoId(nome, nivel), posicao, lugar: { tipo: nivel === "GERAL" ? "GLOBAL" : nivel, id }, membroId: M[k], inicio } });
const tirar = (id) => rota("Estrutura", { acao: "tirar", id, token: ADM(), metodo: "POST", corpo: { motivo: MOTIVO } });
const pedir = (token, k, destino) => rota("GestaoTransferencias", { token, metodo: "POST", corpo: { membroId: M[k], congregacaoDestinoId: destino, motivo: MOTIVO } });
const decidir = (token, id, acao, motivo) => rota("GestaoTransferencias", { token, id, acao, metodo: "POST", corpo: { motivo } });
const minha = (k, destino) => rota("MinhaTransferencia", { token: L.PIN(M[k]), metodo: "POST", ligado: { matricula: String(M[k]) }, corpo: { congregacaoDestinoId: destino, motivo: MOTIVO } });
const congDe = (k) => escalar("SELECT CongregacaoId FROM MembroReferencia WHERE MembroId = @m", { m: M[k] });
const dataDe = (k) => escalar("SELECT CONVERT(char(10), DataAdmissao, 23) FROM MembroReferencia WHERE MembroId = @m", { m: M[k] });
const abertos = (k) => escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId = @m AND EncerradoEm IS NULL", { m: M[k] });
const pedidos = (k) => escalar("SELECT COUNT(*) FROM TransferenciasCongregacao WHERE MembroId = @m", { m: M[k] });
const permissoesDe = async (k) => (await A("shared/acessoPeloCargo.js").lerAcessoDoCargo(await pool(), M[k], L.hojeBr())).concessoes.flatMap((c) => c.permissoes);

async function soDaCongregacao() {
  console.log("== 1. o cargo que é só da congregação ==");
  const v = await por("Vice-dirigente", "CONGREGACAO", cong.VN, "vice", { token: SEC("secvn", VN) });
  const j = await por("Secretário", "CONGREGACAO", cong.VN, "jan", { inicio: "2027-01-01" });
  ok(v.status === 201 && j.status === 201, "de partida: o vice de hoje e o secretário de 01/01", [res(v), res(j)]);
  const lista = [];
  for (const [k, rotulo] of [["vice", "Vice-dirigente (2026)"], ["jan", "1º secretário (2027)"]]) {
    for (const [quem, r] of [["a Geral", await pedir(ADM(), k, cong.MS)], ["a congregação, na mesma área", await pedir(SEC("secvn", VN), k, cong.MS)],
      ["a congregação, para outra área", await pedir(SEC("secvn", VN), k, cong.BP)], ["a própria pessoa", await minha(k, cong.MS)]]) {
      const bom = r.status === 409 && r.body.sucesso === false && r.body.mensagem.includes(rotulo) && /do cargo primeiro/.test(r.body.mensagem);
      if (!bom) lista.push([k, quem, res(r)]);
    }
    if (await congDe(k) !== cong.VN || await pedidos(k) !== 0) lista.push([k, "mudou"]);
  }
  ok(!lista.length, "as 8 tentativas (Geral, congregação, outra área e a própria pessoa): 409, com o cargo e o que fazer, e nada é gravado", lista);
  // o pedido de antes do cargo
  const p = await pedir(SEC("secvn", VN), "tes", cong.BP);
  const t = await por("Tesoureiro", "CONGREGACAO", cong.VN, "tes", { inicio: "2027-01-01" });
  const id = p.body.transferenciaId;
  const aceites = [await decidir(SEC("secbp", BP), id, "aceitar"), await decidir(ADM(), id, "aceitar")];
  ok(p.body.situacao === "PENDENTE" && t.status === 201 && aceites.every((r) => r.status === 409 && /1º tesoureiro \(2027\)/.test(r.body.mensagem)) && await congDe("tes") === cong.VN,
    "o pedido é de antes do cargo: nem o destino nem a Geral aceitam, com o cargo na recusa", [res(p), res(t), ...aceites.map(res)]);
  const saiu = await tirar(t.body.mandatoId), depois = await decidir(SEC("secbp", BP), id, "aceitar");
  ok(saiu.status === 200 && depois.status === 200 && depois.body.sucesso && await congDe("tes") === cong.BP, "tirado do cargo, o mesmo pedido é aceito no mesmo dia", [res(saiu), res(depois)]);
  const sv = await tirar(v.body.mandatoId), pv = await minha("vice", cong.MS);
  ok(sv.status === 200 && pv.body.sucesso && await congDe("vice") === cong.MS, "o vice sai do cargo e a própria pessoa se transfere na mesma área, na hora", [res(sv), res(pv)]);
  // recusar um pedido de quem ganhou cargo
  const p2 = await pedir(SEC("secvn", VN), "livre", cong.BP), t2 = await por("Tesoureiro", "CONGREGACAO", cong.VN, "livre", { inicio: "2027-01-01" });
  const rec = await decidir(SEC("secbp", BP), p2.body.transferenciaId, "recusar", "A pessoa ficou no cargo.");
  ok(t2.status === 201 && rec.status === 200 && rec.body.sucesso, "recusar o pedido de quem ganhou cargo continua podendo", [res(p2), res(rec)]);
  await tirar(t2.body.mandatoId);
  const semCargo = await pedir(ADM(), "livre", cong.MS);
  ok(semCargo.body.sucesso && await congDe("livre") === cong.MS, "sem cargo, a transferência é a de sempre", res(semCargo));
}

async function deCima() {
  console.log("== 2. o cargo da área ou da Geral, o dirigente e o acesso sem cargo ==");
  const pa = await por("Pastor de área", "AREA", area, "pastor"), tg = await por("Tesoureiro Geral", "GERAL", null, "dgeral");
  const di = await por("Dirigente", "CONGREGACAO", cong.VN, "dirig");
  ok([pa, tg, di].every((r) => r.status === 201), "de partida: o pastor de área, o Tesoureiro Geral e o dirigente", [res(pa), res(tg), res(di)]);
  const erros = [];
  for (const k of ["pastor", "dgeral"]) {
    for (const r of [await pedir(SEC("secvn", VN), k, cong.MS), await pedir(SEC("secvn", VN), k, cong.BP), await minha(k, cong.MS)]) {
      if (!(r.status === 403 && r.body.sucesso === false && /Secretaria Geral/.test(r.body.mensagem))) erros.push([k, res(r)]);
    }
    if (await congDe(k) !== cong.VN || await pedidos(k) !== 0) erros.push([k, "mudou"]);
  }
  ok(!erros.length, "o pastor de área e o Tesoureiro Geral: a congregação e a própria pessoa recebem 403, e nada é gravado", erros);
  const antes = (await permissoesDe("dgeral")).sort().join();
  const [gp, gd] = [await pedir(ADM(), "pastor", cong.BP), await pedir(ADM(), "dgeral", cong.MS)];
  ok(gp.body.sucesso && gd.body.sucesso && await congDe("pastor") === cong.BP && await congDe("dgeral") === cong.MS && await abertos("pastor") === 1 && await abertos("dgeral") === 1
    && antes.length > 0 && (await permissoesDe("dgeral")).sort().join() === antes, "a Geral transfere os dois na hora; o cargo e o acesso continuam", [res(gp), res(gd), antes.slice(0, 80)]);
  const d = await pedir(SEC("secvn", VN), "dirig", cong.MS);
  ok(d.body.sucesso && await abertos("dirig") === 1, "o dirigente pode ser de outra congregação da área (a regra de antes): transfere, e o cargo continua", res(d));
}

const processo = (spec) => new Promise((resolve) => execFile(process.execPath, ["-r", "./shim-mssql.js", "worker.js", JSON.stringify(spec)], { cwd: __dirname, env: process.env, maxBuffer: 1e7 }, (e, saida) => {
  const linha = String(saida).split("\n").find((l) => l.startsWith("@@RESULTADO@@"));
  resolve(linha ? JSON.parse(linha.slice(13)) : { status: 0, erro: String((e && e.message) || saida).slice(0, 300) });
}));
async function juntos() {
  console.log("== 3. a posse e a transferência no mesmo instante ==");
  const token = { tipo: "GERAL", membroId: M.adm, permissoes: ["estrutura", "permissoes", "pessoas"] };
  const placar = [];
  for (let i = 0; i < 6; i++) {
    await q("UPDATE MembroReferencia SET CongregacaoId = @c WHERE MembroId = @m", { c: cong.VN, m: M.corrida });
    const t0 = Date.now() + 9000;
    const [posse, transf] = await Promise.all([
      processo({ handler: "estrutura", acao: "mandatos", token, t0, corpo: { cargoId: await cargoId("Tesoureiro", "CONGREGACAO"), posicao: 2, lugar: { tipo: "CONGREGACAO", id: cong.VN }, membroId: M.corrida, inicio: L.hojeBr() } }),
      processo({ handler: "transferencias", token, t0: t0 + [0, 40, 80, 120, 160, 400][i], corpo: { membroId: M.corrida, congregacaoDestinoId: cong.MS, motivo: MOTIVO } })]);
    const [ficou, cargos] = [await congDe("corrida"), await abertos("corrida")];
    const coerente = (posse.status === 201 && transf.status === 409 && ficou === cong.VN && cargos === 1) || ([404, 409].includes(posse.status) && transf.status === 200 && ficou === cong.MS && cargos === 0);
    placar.push(`${posse.status}/${transf.status} ${coerente}`);
    if (cargos) await q("UPDATE EstruturaMandatos SET EncerradoEm = '2026-12-30', Motivo = N'TIRADO' WHERE MembroId = @m AND EncerradoEm IS NULL", { m: M.corrida });
  }
  ok(placar.every((x) => x.endsWith("true")) && new Set(placar).size > 1, "em 6 corridas, ora vale a posse, ora a transferência, nunca as duas", placar);
  console.log("   ", placar.join(" | "));
}

const campo = (token, k, valor) => rota("EdicaoFicha", { token, metodo: "POST", ligado: { membroId: String(M[k]) }, acao: "campo", corpo: { campo: "dataAdmissao", valor } });
async function daEntrada() {
  console.log("== 4. a data de entrada ==");
  const s = await por("Secretário", "CONGREGACAO", cong.VN, "semdata", { posicao: 2, inicio: "2027-01-01" });
  ok(s.status === 201 && await dataDe("semdata") === null, "quem está em comunhão e sem a data de entrada é posto no cargo pela Geral", res(s));
  const novo = await por("Secretário", "CONGREGACAO", cong.VN, "comdata", { token: SEC("secvn", VN) });
  ok(novo.status === 409 && /32 dias|29 dias/.test(novo.body.mensagem) , "quem entrou há menos de 90 dias não é posto (a regra de sempre)", res(novo));
  const vn = () => SEC("secvn", VN);
  const [apaga, antes] = [await campo(vn(), "comdata", null), await campo(vn(), "comdata", "2015-01-10")];
  const maisTarde = [await campo(vn(), "comdata", "2026-12-15"), await campo(L.LIDER(M.pastor, ["pessoas"], [VN, MS]), "comdata", "2026-12-15")];
  ok(maisTarde.every((r) => r.status === 403 && /só a Secretaria Geral/.test(r.body.mensagem)) && await dataDe("comdata") === "2026-12-01", "nem por uma mais tarde, a congregação e a área: 403, e a data fica (#198)", maisTarde.map(res));
  ok([apaga, antes].every((r) => r.status === 403 && /só a Secretaria Geral/.test(r.body.mensagem)) && await dataDe("comdata") === "2026-12-01", "campo a campo, a congregação não apaga nem adianta: 403, e a data fica", [res(apaga), res(antes)]);
  // a ficha inteira (POST /api/pessoas)
  const inteira = (token, extra) => rota("GestaoPessoas", { token, metodo: "POST", corpo: { membroId: M.comdata, nome: "Pessoa comdata E2E2812", congregacaoId: cong.VN, status: "ATIVO", situacaoMembro: "EM_COMUNHAO",
    dataNascimento: "1980-01-01", sexo: "M", ...extra } });
  const cheias = [await inteira(vn(), {}), await inteira(vn(), { dataAdmissao: null }), await inteira(vn(), { dataAdmissao: "2015-01-10" }), await inteira(vn(), { dataAdmissao: "2026-12-15" })];
  ok(cheias.every((r) => r.status === 403 && /só a Secretaria Geral/.test(r.body.mensagem)) && await dataDe("comdata") === "2026-12-01", "a ficha inteira, sem a data, com ela vazia, anterior ou mais tarde: 403, e a data fica", cheias.map(res));
  const igual = await inteira(vn(), { dataAdmissao: "2026-12-01" });
  ok(igual.body.sucesso === true && await dataDe("comdata") === "2026-12-01", "a ficha inteira com a mesma data grava como sempre", res(igual));
  const nova = await por("Secretário", "CONGREGACAO", cong.VN, "comdata", { token: vn() });
  ok(nova.status === 409, "e a congregação continua sem poder pô-la no cargo", res(nova));
  // a sugestão da própria pessoa
  const sg = await rota("SolicitarEdicaoPessoa", { token: L.PIN(M.sug), metodo: "POST", ligado: { matricula: String(M.sug) }, corpo: { campos: { dataAdmissao: "2015-01-10" } } });
  const [linha] = await q("SELECT TOP 1 c.CampoId, c.SolicitacaoId FROM SolicitacoesEdicaoCampos c JOIN SolicitacoesEdicaoPessoa s ON s.SolicitacaoId = c.SolicitacaoId WHERE s.MembroId = @m ORDER BY c.CampoId DESC", { m: M.sug });
  if (linha) {
    const db = A("shared/edicaoFichaDb.js"), v = (t) => A("shared/auth.js").visaoDaPermissao(A("shared/auth.js").getSessao(t), "pessoas");
    const aplicar = async (t) => db.decidirCampo(await pool(), { visao: v(t), solicitacaoId: linha.SolicitacaoId, campoId: linha.CampoId, decisao: "APROVADO", hoje: L.hojeBr() });
    const [caixa] = (await db.listarSugestoes(await pool(), v(vn()))).filter((x) => Number(x.membroId) === M.sug);
    const local = await aplicar(vn()), ficou = await dataDe("sug"), geral = await aplicar(ADM());
    ok(caixa && caixa.campos[0].podeAplicar === false && local.status === 403 && ficou === "2026-12-01" && geral.sucesso && await dataDe("sug") === "2015-01-10",
      "a sugestão da própria pessoa com uma data anterior: a congregação não aplica (e a caixa diz por quê); a Geral aplica", [caixa && caixa.campos[0], local, ficou, geral]);
  } else ok(false, "a sugestão não foi gravada", res(sg));
  const [depois, preenche, daGeral] = [await campo(ADM(), "comdata", "2026-12-15"), await campo(vn(), "semdata", "2010-05-02"), await campo(ADM(), "comdata", "2015-01-10")];
  ok([depois, preenche, daGeral].every((r) => r.body.sucesso === true) && await dataDe("semdata") === "2010-05-02" && await dataDe("comdata") === "2015-01-10",
    "a vazia, a congregação preenche; a Geral põe uma mais tarde e uma anterior", [res(depois), res(preenche), res(daGeral)]);
}

async function daPlanilha() {
  console.log("== 5. o membro que veio da planilha sem a data de entrada ==");
  const cedo = await por("Tesoureiro", "CONGREGACAO", cong.VN, "planilha", { inicio: "2027-01-01" });
  ok(cedo.status === 409 && /Falta completar a ficha/.test(cedo.body.mensagem), "antes de completar, não entra no cargo, e o aviso diz o que falta (#325)", res(cedo));
  const completar = (token) => rota("Arrolamento", { token, acao: "completar", metodo: "POST", corpo: { matricula: M.planilha, situacao: "EM_COMUNHAO", formaAdmissao: "BATISMO", dataAdmissao: "2012-03-04" } });
  // #198: a que já veio com uma data, a congregação não troca ao completar
  await q("UPDATE MembroReferencia SET DataAdmissao = '2011-01-01' WHERE MembroId = @m", { m: M.planilha });
  const troca = await completar(SEC("secvn", VN));
  ok(troca.status === 403 && /só a Secretaria Geral/.test(troca.body.mensagem) && await dataDe("planilha") === "2011-01-01", "completar com outra data no lugar da que já veio: a congregação não troca (403), e a data fica (#198)", res(troca));
  await q("UPDATE MembroReferencia SET DataAdmissao = NULL WHERE MembroId = @m", { m: M.planilha });
  const c = await completar(ADM());
  const p = await por("Tesoureiro", "CONGREGACAO", cong.VN, "planilha", { inicio: "2027-01-01" });
  ok(c.body.sucesso && p.status === 201 && await dataDe("planilha") === "2012-03-04", "completado, a Geral o põe no cargo no mesmo dia", [res(c), res(p)]);
}

const F = (token, acao, { metodo = "GET", corpo, query } = {}) => rota("FichasRepetidas", { token, acao, metodo, corpo, query });
async function fichas() {
  console.log("== 6. juntar fichas ==");
  const situacao = (k) => escalar("SELECT SituacaoMembro FROM MembroReferencia WHERE MembroId = @m", { m: M[k] });
  const pend = (k) => escalar("SELECT COUNT(*) FROM FichasPendencias WHERE MembroId = @m AND Tipo = N'ARROLAMENTO' AND Situacao = N'ABERTA'", { m: M[k] });
  const sugeridas = (c) => Object.fromEntries(c.body.campos.map((x) => [x.campo, x.sugerido]));
  const vn = () => SEC("secvn", VN);
  const c = await F(vn(), "comparar", { query: { a: M.f1, b: M.f2 } });
  const sit = (c.body.campos || []).find((x) => x.campo === "situacaoMembro");
  ok(c.status === 200 && Number(c.body.fica.matricula) === M.f1 && sit && sit.sugerido === "SAI" && sit.pode === true, "a que fica espera completar, a que sai já foi: a situação sugerida é a da completada", [res(c), sit]);
  const j = await F(vn(), "juntar", { metodo: "POST", corpo: { a: M.f1, b: M.f2, escolhas: sugeridas(c), versao: c.body.versao } });
  ok(j.status === 200 && await situacao("f1") === "EM_COMUNHAO" && await pend("f1") === 0, "a congregação junta com o sugerido: a ficha fica completada, sem pendência de arrolamento", res(j));
  const dz = await F(ADM(), "desfazer", { metodo: "POST", corpo: { juncaoId: j.body.juncaoId, motivo: "Eram duas pessoas." } });
  ok(dz.body.sucesso === true && await situacao("f1") === "ARROLAMENTO" && await pend("f1") === 1 && await situacao("f2") === "EM_COMUNHAO", "o desfazer devolve as duas como estavam, com a pendência aberta", res(dz));
  const g = await F(ADM(), "comparar", { query: { a: M.f3, b: M.f4 } });
  const jg = await F(ADM(), "juntar", { metodo: "POST", corpo: { a: M.f3, b: M.f4, escolhas: { ...sugeridas(g), situacaoMembro: "FICA" }, versao: g.body.versao } });
  ok(sugeridas(g).situacaoMembro === "SAI" && jg.status === 200 && await situacao("f3") === "ARROLAMENTO" && await pend("f3") === 1, "quem junta escolhe outra coisa, se quiser: fica como estava", res(jg));
  // o cargo da ficha que sai é de outra congregação
  const po = await por("Secretário", "CONGREGACAO", cong.MS, "f6");
  const cc = await F(ADM(), "comparar", { query: { a: M.f5, b: M.f6 } });
  const juntar = (lado) => F(ADM(), "juntar", { metodo: "POST", corpo: { a: M.f5, b: M.f6, escolhas: { ...sugeridas(cc), congregacao: lado }, versao: cc.body.versao } });
  const nao = await juntar("FICA"), sim = await juntar("SAI");
  ok(po.status === 201 && sugeridas(cc).congregacao === "SAI" && nao.status === 422 && nao.body.mensagem.includes(MS) && sim.status === 200 && await congDe("f5") === cong.MS && await abertos("f5") === 1,
    "o cargo da ficha que sai é de Monte Sião: Monte Sião vem sugerida, e junta com o cargo; em Vila Nova é recusado", [res(po), res(nao), res(sim)]);
}

async function principal() {
  for (const [i, n] of [1, 2].entries()) await q("INSERT INTO Areas (Nome, Ativa) VALUES (@n, 1)", { n: `Área ${n} E2E2812`, i });
  area = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área 1 E2E2812'");
  const outra = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área 2 E2E2812'");
  for (const [chave, nome, a, num] of [["VN", VN, area, 7281], ["MS", MS, area, 7282], ["BP", BP, outra, 7283]]) {
    await q("INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@n, 1, @a, @num)", { n: nome, a, num });
    cong[chave] = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: nome });
  }
  const DATA = { semdata: null, planilha: null, comdata: "2026-12-01", sug: "2026-12-01", f1: null, f3: null };
  const ONDE = { secms: "MS", secbp: "BP", f6: "MS" };
  const NOME = { f1: "Ivo Exemplo E2E2812", f2: "Ivo Exemplo E2E2812", f3: "Lia Exemplo E2E2812", f4: "Lia Exemplo E2E2812", f5: "Rui Exemplo E2E2812", f6: "Rui Exemplo E2E2812" };
  for (const k of NOMES) {
    const arrola = ["planilha", "f1", "f3"].includes(k);
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
      VALUES (@id, @n, N'ATIVO', @s, @c, N'M', '1980-01-01', @d)`, { id: M[k], n: NOME[k] || `Pessoa ${k} E2E2812`, c: cong[ONDE[k] || "VN"], s: arrola ? "ARROLAMENTO" : "EM_COMUNHAO", d: k in DATA ? DATA[k] : "2020-01-01" });
    if (arrola) await q("INSERT INTO FichasPendencias (Tipo, MembroId, Situacao, Detalhe) VALUES (N'ARROLAMENTO', @m, N'ABERTA', N'Veio da planilha (roteiro).')", { m: M[k] });
  }
  await q("UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > '2026-12-30' THEN Inicio ELSE '2026-12-30' END, Motivo = N'SAIDA_DO_ROL' WHERE EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL");
  for (const parte of [soDaCongregacao, deCima, juntos, daEntrada, daPlanilha, fichas]) {
    try { await parte(); } catch (e) { ok(false, `a parte "${parte.name}" quebrou`, String(e && e.stack).slice(0, 600)); }
  }
}
principal().then(() => L.fim("e2e-2812 (cargo e transferência)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
