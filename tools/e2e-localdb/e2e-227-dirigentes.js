// e2e-227-dirigentes.js — a decisão do responsável de 30/12/2026 (#227): o dirigente posto pela Estrutura entra na Câmara só depois de aceitar o termo de posse;
// o obreiro, que já está nela, conta com ou sem o termo, uma vez só; o Colégio de Dirigentes segue a mesma regra. Pelas rotas de verdade (a posse, o aceite com
// a senha, a reunião) e contra o SQL Server de verdade. Base: `BASE=cenario-242 bash rodar.sh roteiro e2e-227-dirigentes.js`; sem migração. Só dados de
// mentira. O relógio (relogio.js) anda de 30/12/2026 a 06/01/2027. O cadastro antigo (Permissões) fica aberto: quem saiu, quem a Estrutura pôs de novo no mesmo
// cargo, com e sem o termo, e quem só está lá.
process.env.AUTH_SECRET = "segredo-do-roteiro-dos-dirigentes-" + "x".repeat(26);
const RELOGIO = require("./relogio"); RELOGIO.fixar("2026-12-30T15:00:00Z");   // antes do lib.js: o relógio do Node e o do banco andam juntos
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path, API } = L;
const { chamarRota } = require("./lib-afm");
const A = (f) => require(path.join(API, f));

const NOMES = ["adm", "sem", "com", "presb", "presbCom", "vice", "area", "areaSem", "velho", "areaVelho", "soAntigo"];
const M = Object.fromEntries(NOMES.map((k, i) => [k, 3229001 + i]));
const quais = (linhas) => linhas.map((m) => Number(m.membroId)).map((id) => NOMES.find((k) => M[k] === id) || id).sort().join();
const res = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 300)}`;
const SENHA = "Senha do roteiro dos dirigentes 227";
const ADM = () => L.GERAL(M.adm, ["estrutura", "permissoes", "pessoas", "reunioes", "cli"]);

async function principal() {
  const pool = await obterPool();
  const area = {}, cong = {};
  for (const k of ["area", "areaSem"]) area[k] = (await q("INSERT INTO Areas (Nome) VALUES (@n); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: `Área ${k} E2E229` }))[0].id;
  for (const k of ["sem", "com", "presb", "presbCom", "soAntigo"]) cong[k] = (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (@n, @a, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: `Congregação ${k} E2E229`, a: area.area }))[0].id;
  for (const k of NOMES) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo, CargoMinisterial)
      VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1975-03-10', '2020-08-15', 'M', @cm)`, { id: M[k], n: `Pessoa ${k} E2E229`, c: cong[k] || cong.com, cm: k.startsWith("presb") ? "PRESBITERO" : null });
    await A("shared/senhaPessoa").gravarSenha(pool, M[k], SENHA);
  }
  // o cadastro antigo de 2026, ainda aberto: o dirigente e o pastor que a Estrutura troca, os dois que ela põe de novo e o da congregação que ela ainda não tem
  for (const [k, papel, tipo, id] of [["velho", "Dirigente de Congregação", "CONGREGACAO", cong.presbCom], ["sem", "Dirigente de Congregação", "CONGREGACAO", cong.sem], ["com", "Dirigente de Congregação", "CONGREGACAO", cong.com],
    ["areaVelho", "Pastor de Área", "AREA", area.area], ["soAntigo", "Dirigente de Congregação", "CONGREGACAO", cong.soAntigo]]) {
    await q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, CriadoEm) SELECT @m, PapelId, @t, @e, '2026-01-10T12:00:00' FROM Papeis WHERE Nome = @p", { m: M[k], p: papel, t: tipo, e: id });
  }
  // a base já traz gente na Câmara: aqui contam só as pessoas do roteiro
  await q(`UPDATE Sessoes SET Status = 'ENCERRADA' WHERE Status = 'ABERTA'; UPDATE Lideranca SET AtivoAte = '2020-01-01' WHERE MembroId NOT BETWEEN @de AND @ate; UPDATE Assentos SET DataFim = '2020-01-01' WHERE DataFim IS NULL;
    UPDATE MembroReferencia SET CargoMinisterial = NULL WHERE MembroId NOT BETWEEN @de AND @ate`, { de: M.adm, ate: M.soAntigo });
  const orgao = async (sigla) => ({ orgaoId: await escalar("SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = @s", { s: sigla }), sigla });
  const CLI = await orgao("CLI"), COL = await orgao("COLEGIO_DIRIGENTES");

  const termo = {};
  const por = async (nivel, cargo, k, id) => {
    const cargoId = await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c AND Ativo = 1", { n: nivel, c: cargo });
    const r = await chamarRota("Estrutura/index.js", { metodo: "POST", token: ADM(), binding: { acao: "mandatos" }, corpo: { cargoId, posicao: 1, lugar: { tipo: nivel, id }, membroId: M[k], inicio: "2027-01-01" } });
    ok(r.status === 201, `Estrutura: ${k}, ${cargo}, a partir de 01/01/2027`, res(r));
    termo[k] = r.body.termoId;
  };
  const aceitar = async (k) => {
    const r = await chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(termo[k]) }, token: L.PIN(M[k]), corpo: { frase: true, senha: SENHA } });
    ok(r.status === 200, `${k} aceita o termo com a senha`, res(r));
  };
  const camara = async () => (await chamarRota("ComposicaoCLI/index.js", { token: ADM() })).body;
  const colegio = async () => quais(await A("shared/universo").universoDoOrgao(pool, COL));
  const abrir = async (o, tipoSessao) => {
    const r = await chamarRota("AbrirReuniao/index.js", { metodo: "POST", token: ADM(), corpo: { orgaoId: o.orgaoId, descricao: "Reunião E2E229", senhaAcesso: "senha-e2e229", tipoSessao } });
    ok(r.status === 201, `${o.sigla}: a reunião abre`, res(r));
    return r.body.sessaoId;
  };
  const vem = async (k) => (await chamarRota("RegistrarPresenca/index.js", { metodo: "POST", corpo: { matricula: M[k], senha: "senha-e2e229" }, headers: { "x-forwarded-for": "10.2.2.9" } })).body;
  const quorum = async (s) => { const { quorum: x } = (await chamarRota("ListarFrequencia/index.js", { token: ADM(), binding: { sessaoId: String(s) } })).body; return `${x.totalPresentes} de ${x.totalAtivos}`; };
  const encerrar = async (s) => {
    const r = await chamarRota("EncerrarReuniao/index.js", { metodo: "POST", token: ADM(), binding: { sessaoId: String(s) }, corpo: {} });
    ok(r.body && r.body.sucesso === true, "a reunião encerra", res(r));
    return quais(await q("SELECT MembroId AS membroId FROM Presencas WHERE SessaoId = @s AND Presente = 0", { s }));
  };

  console.log("== 1. postos em 30/12 para começar em 01/01; só alguns aceitam o termo ==");
  for (const k of ["sem", "com", "presb", "presbCom"]) await por("CONGREGACAO", "Dirigente", k, cong[k]);
  await por("CONGREGACAO", "Vice-dirigente", "vice", cong.com);
  await por("AREA", "Pastor de área", "area", area.area);
  await por("AREA", "Pastor de área", "areaSem", area.areaSem);
  for (const k of ["com", "presbCom", "vice", "area"]) await aceitar(k);
  RELOGIO.fixar("2027-01-01T02:59:00Z");                               // 23h59 de 31/12 em Belém
  ok(quais(await camara()) === "com,presb,presbCom,sem,soAntigo,velho" && (await colegio()) === "areaVelho,com,sem,soAntigo,velho", "até 23h59 de 31/12, os presbíteros e os de 2026, que só estão em Permissões", `${quais(await camara())} | ${await colegio()}`);

  console.log("== 2. a partir de 01/01 ==");
  RELOGIO.fixar("2027-01-01T03:10:00Z");
  const lista = await camara();
  ok(quais(lista) === "com,presb,presbCom,soAntigo", "a Câmara: o dirigente com o termo, os dois presbíteros, cada um uma vez, e o da congregação que a Estrutura ainda não tem; quem saiu, o sem o termo e o vice, não", quais(lista));
  ok(lista.filter((m) => m.viaOrdenacao).length === 2, "os presbíteros continuam entrando pela ordenação");
  const doCom = lista.find((m) => Number(m.membroId) === M.com) || {};
  ok(doCom.cargoOuFuncao === "Dirigente de Congregação" && doCom.congregacao === "Congregação com E2E229", "a lista diz o cargo e a congregação", JSON.stringify(doCom));
  ok((await colegio()) === "area,com,presbCom,soAntigo", "o Colégio: os dirigentes e o pastor de área com o termo; o dirigente e o pastor de antes, não", await colegio());
  const caminhos = async (k) => JSON.stringify((await A("shared/afmDb").caminhosNaCLI(pool, M[k])).map((c) => c.via));
  ok((await caminhos("com")) === '["LIDERANCA"]' && (await caminhos("sem")) === "[]" && (await caminhos("presbCom")) === '["ORDENACAO","LIDERANCA"]', "por onde cada um entra", `${await caminhos("com")} ${await caminhos("sem")} ${await caminhos("presbCom")}`);
  ok((await caminhos("velho")) === "[]" && (await caminhos("soAntigo")) === '["LIDERANCA"]', "quem saiu não entra por lugar nenhum; quem só está em Permissões, pela linha antiga", `${await caminhos("velho")} ${await caminhos("soAntigo")}`);

  console.log("== 3. a reunião de 04/01, e o termo aceito no dia seguinte com ela ainda aberta ==");
  RELOGIO.fixar("2027-01-04T22:30:00Z");
  const s1 = await abrir(CLI, "EXTRAORDINARIA");
  ok((await vem("com")).sucesso === true && (await vem("sem")).sucesso === false, "o dirigente com o termo registra a presença; o sem, não");
  RELOGIO.fixar("2027-01-05T13:00:00Z");
  await aceitar("sem");
  ok((await vem("sem")).sucesso === false && (await quorum(s1)) === "1 de 4", "o aceite de 05/01 não muda a reunião de 04/01", await quorum(s1));
  const f1 = await encerrar(s1);
  ok(f1 === "presb,presbCom,soAntigo", "e a falta é só de quem era da Câmara naquele dia", f1);

  console.log("== 4. a reunião de 05/01, relida depois de um dirigente sair ==");
  const s2 = await abrir(CLI, "EXTRAORDINARIA");
  ok((await vem("sem")).sucesso === true && (await quorum(s2)) === "1 de 5", "com o termo aceito, ele já conta: 1 de 5", await quorum(s2));
  RELOGIO.fixar("2027-01-06T13:00:00Z");
  await q("UPDATE EstruturaMandatos SET EncerradoEm = '2027-01-06', Motivo = N'TROCA' WHERE MembroId = @m AND EncerradoEm IS NULL", { m: M.com });
  ok(quais(await camara()) === "presb,presbCom,sem,soAntigo" && (await quorum(s2)) === "1 de 5", "quem saiu em 06/01 deixa a Câmara, mesmo com a linha antiga, e a reunião do dia 05 continua 1 de 5", `${quais(await camara())} | ${await quorum(s2)}`);
  const f2 = await encerrar(s2);
  ok(f2 === "com,presb,presbCom,soAntigo" && (await quorum(s2)) === "1 de 5", "encerrada, os números são os do dia dela", `${f2} | ${await quorum(s2)}`);
  const s3 = await abrir(COL);
  ok((await quorum(s3)) === "0 de 4" && (await encerrar(s3)) === "area,presbCom,sem,soAntigo", "a reunião do Colégio conta os quatro do dia", await quorum(s3));
}

principal().catch((e) => { console.log("ERRO:", e && e.stack); ok(false, "o roteiro parou no meio", e && e.message); })
  .then(() => fim("e2e-227 (o dirigente e o termo de posse)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); process.exitCode = 1; });
