// e2e-284-cargo-ao-mudar.js — o cargo de quem muda de congregação junto com o ponto de culto (#284), contra o SQL Server de verdade e pelas rotas de verdade.
// Dados de mentira ("... E2E284", matrículas 996300 a 996399). O dia é 07/02/2027. Prova:
//   1. o ponto de culto que vira congregação: o formulário diz quem deixa o cargo; ao cadastrar, o cargo de hoje e o que ainda vai começar terminam na mãe, com
//      data e trilha; o cargo da área, o da Geral e o do dirigente continuam, e o de quem não vai com o ponto também; se a gravação falha, nada muda;
//   2. a emancipação da Extensão: a ficha do pedido diz a quem decide, e só a ele, e a aprovação termina o cargo;
//   3. a transferência: o cargo antigo de nível congregação (Lideranca) termina com ela, e a pessoa entra de novo sem ele;
//   4. a data de entrada no cadastro, a ficha do membro sem a data, e o cargo dele.
// `BASE=cenario-242 bash rodar.sh roteiro e2e-284-cargo-ao-mudar.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-do-cargo-0284-" + "x".repeat(30);
const RELOGIO = require("./relogio"); RELOGIO.fixar("2027-02-07T15:00:00Z");
const crypto = require("crypto");
const L = require("./lib");
const { ok, q, escalar, path, API } = L;
const { chamarRota } = require("./lib-afm");
const { ORIGEM } = require("./lib-chave");
const A = (f) => require(path.join(API, f));
require.cache[require.resolve(path.join(API, "shared/notificacaoEmail.js"))] = { id: "x", loaded: true, exports: { enviarEmailNotificacao: async () => true, enviarEmailComunicado: async () => ({ ok: false }) } };

const HOJE = "2027-02-07", SENHA = "Senha-Do-Roteiro-284";
const NOMES = ["adm", "sec", "sec1", "tes2", "pastor", "dgeral", "dirig", "fica", "tenda", "antigo", "antigo2", "antigo3", "comum", "semdata", "volta"];
const M = Object.fromEntries(NOMES.map((k, i) => [k, 996300 + i]));
const VN = "Vila Nova E2E284", MS = "Monte Sião E2E284";
const cong = {}, ponto = {};
let area, ip = 0;
const SID = crypto.randomUUID();
const H = () => ({ "x-forwarded-for": `177.28.84.${ip++ & 255}`, "user-agent": "Roteiro E2E284", origin: ORIGEM });
const rota = (f, { acao, id, token, metodo = "GET", corpo, query, ligado = {} }) => chamarRota(`${f}/index.js`, { metodo, token, corpo, query, headers: H(),
  binding: { ...ligado, ...(acao ? { acao } : {}), ...(id !== undefined ? { id: String(id) } : {}) } });
const res = (r) => `${r && r.status} ${JSON.stringify((r && r.body && (r.body.mensagem || r.body)) || null).slice(0, 400)}`;
const ADM = () => L.sessao(M.adm, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura", "permissoes", "pessoas", "expansao"], sid: SID });
const SEC = () => L.LIDER(M.sec, ["pessoas", "estrutura", "expansao"], [VN]);
const cargoId = (nome, nivel) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c AND Ativo = 1", { c: nome, n: nivel });
const por = async (nome, nivel, id, k, { inicio = HOJE, posicao = 1 } = {}) => rota("Estrutura", { acao: "mandatos", token: ADM(), metodo: "POST",
  corpo: { cargoId: await cargoId(nome, nivel), posicao, lugar: { tipo: nivel === "GERAL" ? "GLOBAL" : nivel, id }, membroId: M[k], inicio } });
const mandato = async (k) => (await q("SELECT CONVERT(char(10), EncerradoEm, 23) AS Fim, EncerradoPor, Motivo, MandatoId FROM EstruturaMandatos WHERE MembroId = @m ORDER BY MandatoId", { m: M[k] }))[0] || {};
const congDe = (k) => escalar("SELECT CongregacaoId FROM MembroReferencia WHERE MembroId = @m", { m: M[k] });
const trilhas = (tabela, id) => escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = @t AND RegistroId = CAST(@i AS NVARCHAR(40)) AND DadosDepois LIKE N'%porque%'", { t: tabela, i: id });

async function pontoDeCulto() {
  console.log("== 1. o ponto de culto que vira congregação ==");
  const postos = [await por("Secretário", "CONGREGACAO", cong.VN, "sec1", { posicao: 2 }), await por("Tesoureiro", "CONGREGACAO", cong.VN, "tes2", { posicao: 2, inicio: "2027-03-01" }),
    await por("Vice-dirigente", "CONGREGACAO", cong.VN, "fica"), await por("Dirigente", "CONGREGACAO", cong.VN, "dirig"), await por("Pastor de Área", "AREA", area, "pastor"),
    await por("Tesoureiro Geral", "GERAL", null, "dgeral")];
  ok(postos.every((r) => r.status === 201), "de partida: 4 cargos na mãe (um de março), um da área e um da Geral", postos.map(res));
  const f = await rota("EstruturaIgrejas", { acao: "nova", token: ADM() });
  const p = (f.body.pontos || []).find((x) => x.id === ponto.Altamira);
  ok(p && JSON.stringify((p.deixam || []).map((x) => x.cargo).sort()) === JSON.stringify(["2º secretário (2027)", "2º tesoureiro (2027)"]) && p.deixam.every((x) => /E2E284/.test(x.nome)),
    "o formulário diz quem deixa o cargo: os dois da diretoria, sem o dirigente, o da área, o da Geral e o que não vai", p || res(f));
  ok(p && JSON.stringify(p.dirigentes) === JSON.stringify(["Pessoa dirig E2E284"]), "e diz, à parte, quem continua dirigente da mãe", p && p.dirigentes);
  ok((f.body.pontos.find((x) => x.id === ponto.Tenda) || {}).deixam?.length === 1, "o outro ponto de culto tem a lista dele");
  const corpo = { nome: "Altamira Nova E2E284", areaId: area, abertaEm: HOJE, pontoId: ponto.Altamira, senha: SENHA };
  const ruim = await rota("EstruturaIgrejas", { acao: "nova", token: ADM(), metodo: "POST", corpo: { ...corpo, nome: MS } });
  ok(ruim.status === 409 && !(await mandato("sec1")).Fim, "a recusa (o nome já existe) não termina cargo nenhum", res(ruim));
  const r = await rota("EstruturaIgrejas", { acao: "nova", token: ADM(), metodo: "POST", corpo });
  ok(r.status === 201 && r.body.membrosDoPonto === 5 && JSON.stringify(r.body.deixaram.map((x) => `${x.nome}, ${x.cargo}`)) === JSON.stringify(["Pessoa sec1 E2E284, 2º secretário (2027)", "Pessoa tes2 E2E284, 2º tesoureiro (2027)"]),
    "cadastrada: 5 pessoas passaram e 2 cargos terminaram, com os nomes na resposta", res(r));
  const s = await mandato("sec1"), t = await mandato("tes2");
  ok(s.Fim === HOJE && t.Fim === "2027-03-01" && [s, t].every((x) => x.Motivo === "TIRADO" && x.EncerradoPor === M.adm) && await congDe("sec1") === r.body.congregacaoId,
    "o de hoje termina hoje; o de março, no dia em que começaria", [s, t]);
  ok(await trilhas("EstruturaMandatos", s.MandatoId) === 1 && await trilhas("EstruturaMandatos", t.MandatoId) === 1, "cada um com a trilha e o porquê");
  const continuam = [];
  for (const k of ["fica", "dirig", "pastor", "dgeral"]) if ((await mandato(k)).Fim) continuam.push(k);
  ok(!continuam.length, "continuam: o da área, o da Geral, o dirigente e quem ficou na mãe", continuam);
  const vaga = await por("Secretário", "CONGREGACAO", cong.VN, "comum", { posicao: 2 });
  const nova = await por("Secretário", "CONGREGACAO", r.body.congregacaoId, "sec1");
  ok(vaga.status === 201 && nova.status === 201, "no mesmo dia, outra pessoa entra no cargo da mãe, e quem foi pode ter cargo na nova", [res(vaga), res(nova)]);
}

async function emancipacao() {
  console.log("== 2. a emancipação ==");
  const sessao = await escalar("INSERT INTO Sessoes (OrgaoId, Descricao, DataSessao, TipoSessao, Status) OUTPUT INSERTED.SessaoId SELECT OrgaoId, N'CLI E2E284', @d, N'EXTRAORDINARIA', N'ENCERRADA' FROM Orgaos WHERE Sigla = N'CLI'", { d: HOJE });
  const pedido = await rota("GestaoExpansao", { acao: "pedido", token: SEC(), metodo: "POST", corpo: { tipo: "EMANCIPACAO", extensaoId: ponto.Tenda, nome: "Betel E2E284", justificativa: "Tem rol próprio e sustenta o aluguel." } });
  ok(pedido.status === 201, "o pedido de emancipação", res(pedido));
  const pedidoId = pedido.body.pedidoId;
  const ficha = await rota("GestaoExpansao", { acao: "pedido", token: ADM(), query: { pedidoId: String(pedidoId) } });
  const doPedido = await rota("GestaoExpansao", { acao: "pedido", token: SEC(), query: { pedidoId: String(pedidoId) } });
  const lista = ficha.body.pedido && ficha.body.pedido.naMae && ficha.body.pedido.naMae.deixam;
  ok(lista && lista.length === 1 && lista[0].cargo === "1º tesoureiro (2027)" && doPedido.status === 200 && doPedido.body.pedido.naMae === undefined,
    "quem decide vê quem deixa o cargo; quem pediu, não", [lista, res(doPedido)]);
  const d = await rota("GestaoExpansao", { acao: "decidir", token: ADM(), metodo: "POST", corpo: { pedidoId, sessaoId: sessao, resultado: "APROVADO", urgencia: true } });
  const m = await mandato("tenda");
  ok(d.status === 200 && d.body.membrosTransferidos === 1 && /Deixou o cargo em Vila Nova E2E284: Pessoa tenda E2E284, 1º tesoureiro \(2027\)\./.test(d.body.mensagem) && m.Fim === HOJE && m.Motivo === "TIRADO" && await trilhas("EstruturaMandatos", m.MandatoId) === 1, "aprovada: o cargo na mãe termina no dia, com a trilha", [res(d), m]);
}

async function cargoAntigo() {
  console.log("== 3. o cargo antigo de nível congregação e a transferência ==");
  const papel = await escalar("SELECT TOP 1 PapelId FROM Papeis WHERE Nome = N'Dirigente de Congregação'");
  for (const k of ["antigo", "antigo2"]) await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, 'CONGREGACAO', @e)", { m: M[k], p: papel, e: cong.VN });
  const aberto = (k) => escalar("SELECT COUNT(*) FROM Lideranca WHERE MembroId = @m AND (AtivoAte IS NULL OR AtivoAte >= @h)", { m: M[k], h: HOJE });
  const sid = crypto.randomUUID();
  await q("INSERT INTO SessoesAtivas (SessaoId, MembroId) VALUES (@s, @m)", { s: sid, m: M.antigo });
  const r = await rota("GestaoTransferencias", { token: SEC(), metodo: "POST", corpo: { membroId: M.antigo, congregacaoDestinoId: cong.MS, motivo: "Mudou de bairro." } });
  ok(r.status === 200 && r.body.sucesso && /O acesso que tinha em Vila Nova E2E284 acabou/.test(r.body.mensagem) && await aberto("antigo") === 0, "transferida: o cargo antigo acaba junto, e a resposta diz", res(r));
  ok(await escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: sid }) === 1, "a sessão aberta da pessoa cai");
  const p = await rota("MinhaTransferencia", { token: L.PIN(M.antigo2), metodo: "POST", ligado: { matricula: String(M.antigo2) }, corpo: { congregacaoDestinoId: cong.MS } });
  ok(p.status === 200 && p.body.sucesso && /O acesso que você tinha em Vila Nova E2E284 acabou/.test(p.body.mensagem) && await aberto("antigo2") === 0, "a própria pessoa: o mesmo", res(p));
  const doPonto = await escalar("SELECT ExtensaoId FROM ExtensoesTenda WHERE Nome = N'Porto E2E284'");
  await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@m, @p, 'EXTENSAO', @e)", { m: M.antigo3, p: papel, e: doPonto });
  const e = await rota("GestaoTransferencias", { token: ADM(), metodo: "POST", corpo: { membroId: M.antigo3, congregacaoDestinoId: cong.MS } });
  ok(e.body.sucesso && /acabou/.test(e.body.mensagem) && await aberto("antigo3") === 0, "o cargo antigo de um ponto de culto da origem: também acaba", res(e));
  const c = await rota("GestaoTransferencias", { token: ADM(), metodo: "POST", corpo: { membroId: M.pastor, congregacaoDestinoId: cong.MS } });
  ok(c.body.sucesso && !/acabou/.test(c.body.mensagem) && !(await mandato("pastor")).Fim, "o pastor de área, transferido pela Geral: o cargo continua", res(c));
}

async function dataDeEntrada() {
  console.log("== 4. a data de entrada ==");
  await L.importacaoConcluida();
  const nova = (token, extra) => rota("GestaoPessoas", { token, metodo: "POST", corpo: { gerarMatricula: true, dataNascimento: "1985-05-05", sexo: "F", congregacaoId: cong.VN, status: "ATIVO", ...extra } });
  const sem = await nova(SEC(), { nome: "Marta Um E2E284", situacaoMembro: "EM_COMUNHAO" });
  const com = await nova(SEC(), { nome: "Marta Dois E2E284", situacaoMembro: "EM_COMUNHAO", formaAdmissao: "BATISMO", dataAdmissao: "2026-05-10" });
  const cong1 = await nova(SEC(), { nome: "Marta Tres E2E284", situacaoMembro: "CONGREGADO" });
  const geral = await nova(ADM(), { nome: "Marta Quatro E2E284", situacaoMembro: "EM_COMUNHAO" });
  ok(sem.status === 400 && sem.body.mensagem === "Informe a data de entrada." && com.body.sucesso && cong1.body.sucesso && geral.body.sucesso,
    "a pessoa nova: o membro com a data, o congregado sem ela, e a Geral pode deixar para depois", [res(sem), res(com), res(cong1), res(geral)]);
  const corpo = { membroId: M.semdata, nome: "Pessoa semdata E2E284", congregacaoId: cong.VN, status: "ATIVO", situacaoMembro: "EM_COMUNHAO", dataNascimento: "1980-01-01", sexo: "M", telefone: "91988880284" };
  const edita = await rota("GestaoPessoas", { token: SEC(), metodo: "POST", corpo });
  const cargo = await por("Tesoureiro", "CONGREGACAO", cong.VN, "semdata", { posicao: 2 });
  // quem volta ao rol em comunhão: a mesma regra; quem já tinha a data fica com ela
  const congregada = cong1.body.membro.membroId;
  const base = { nome: "Marta Tres E2E284", congregacaoId: cong.VN, dataNascimento: "1985-05-05", sexo: "F", status: "ATIVO" };
  const desliga = async (id) => rota("GestaoPessoas", { token: SEC(), metodo: "DELETE", ligado: { membroId: String(id) } });
  const inativa = await rota("GestaoPessoas", { token: SEC(), metodo: "POST", corpo: { ...base, membroId: congregada, status: "INATIVO", situacaoMembro: "CONGREGADO" } });
  const d1 = await desliga(congregada), d2 = await desliga(M.volta);
  const volta = (id, extra) => rota("GestaoPessoas", { token: SEC(), metodo: "POST", corpo: { ...base, membroId: id, situacaoMembro: "EM_COMUNHAO", ...extra } });
  const semData = await volta(congregada), comData = await volta(congregada, { dataAdmissao: "2027-02-01" });
  const daVolta = { nome: "Pessoa volta E2E284", dataNascimento: "1980-01-01", sexo: "M" };
  const apagando = await volta(M.volta, daVolta), mantendo = await volta(M.volta, { ...daVolta, dataAdmissao: "2020-01-01" });
  const guardada = await escalar("SELECT CONVERT(char(10), DataAdmissao, 23) FROM MembroReferencia WHERE MembroId = @m AND Status = N'ATIVO'", { m: M.volta });
  ok(inativa.body.sucesso && d1.body.sucesso && d2.body.sucesso, "o congregado fica inativo; as duas saídas do rol", [res(inativa), res(d1), res(d2)]);
  ok(semData.status === 400 && semData.body.mensagem === "Informe a data de entrada." && comData.body.sucesso, "quem volta em comunhão: com a data", [res(semData), res(comData)]);
  ok(apagando.status === 403 && mantendo.body.sucesso && guardada === "2020-01-01", "quem foi membro com data e volta: a data fica", [res(apagando), res(mantendo), guardada]);
  ok(edita.body.sucesso && cargo.status === 201, "o membro que já está sem a data: a ficha se edita, e ele recebe o cargo", [res(edita), res(cargo)]);
}

async function principal() {
  await q("INSERT INTO Areas (Nome, Ativa) VALUES (N'Área 1 E2E284', 1)");
  area = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área 1 E2E284'");
  for (const [chave, nome, num] of [["VN", VN, 7381], ["MS", MS, 7382]]) {
    await q("INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@n, 1, @a, @num)", { n: nome, a: area, num });
    cong[chave] = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: nome });
  }
  for (const n of ["Altamira", "Tenda", "Porto"]) {
    await q("INSERT INTO ExtensoesTenda (Nome, CongregacaoMaeId, Ativa, AbertaEm) VALUES (@n, @m, 1, '2025-01-01')", { n: `${n} E2E284`, m: cong.VN });
    ponto[n] = await escalar("SELECT ExtensaoId FROM ExtensoesTenda WHERE Nome = @n", { n: `${n} E2E284` });
  }
  const NO_PONTO = { sec1: "Altamira", tes2: "Altamira", pastor: "Altamira", dgeral: "Altamira", dirig: "Altamira", tenda: "Tenda" };
  for (const k of NOMES) await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, ExtensaoId, Sexo, DataNascimento, DataAdmissao)
      VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @e, N'M', '1980-01-01', @d)`, { id: M[k], n: `Pessoa ${k} E2E284`, c: cong.VN, e: ponto[NO_PONTO[k]] || null, d: k === "semdata" ? null : "2020-01-01" });
  await A("shared/senhaPessoa.js").gravarSenha(await L.obterPool(), M.adm, SENHA);
  await q("UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > @h THEN Inicio ELSE @h END, Motivo = N'SAIDA_DO_ROL' WHERE EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL", { h: HOJE });
  const t = await por("Tesoureiro", "CONGREGACAO", cong.VN, "tenda");
  ok(t.status === 201, "de partida: o 1º tesoureiro é do outro ponto de culto", res(t));
  for (const parte of [pontoDeCulto, emancipacao, cargoAntigo, dataDeEntrada]) {
    try { await parte(); } catch (e) { ok(false, `a parte "${parte.name}" quebrou`, String(e && e.stack).slice(0, 600)); }
  }
}
principal().then(() => L.fim("e2e-284 (o cargo de quem muda com o ponto de culto)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
