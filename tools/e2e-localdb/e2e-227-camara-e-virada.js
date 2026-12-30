// e2e-227-camara-e-virada.js — as correções do portão da #227: a Câmara, a Comissão de Finanças, a lista das cadeiras e o "Meus órgãos" leem a Estrutura; o nome
// do ano que vem não esbarra na cadeira que acaba antes; e a reunião vale pela composição do dia dela. Pelas rotas de verdade e contra o SQL Server de verdade.
// Base: a mesma do e2e-227-reunioes-pelos-cargos (`BASE=cenario-242 bash rodar.sh roteiro e2e-227-camara-e-virada.js`); sem migração. Só dados de mentira. O
// relógio (relogio.js) anda de 30/12/2026 a 05/01/2028.
process.env.AUTH_SECRET = "segredo-do-roteiro-da-camara-227-" + "x".repeat(28);
const RELOGIO = require("./relogio"); RELOGIO.fixar("2026-12-30T15:00:00Z");   // antes do lib.js: o relógio do Node e o do banco andam juntos
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path, API } = L;
const { chamarRota } = require("./lib-afm");
const A = (f) => require(path.join(API, f));

const NOMES = ["adm", "velhoP", "velhoCF", "novoP", "novoT", "cf2", "supl", "ceiT1", "ceiT2", "ceiS", "comum"];
const M = Object.fromEntries(NOMES.map((k, i) => [k, 3228001 + i]));
const quais = (ids) => ids.map(Number).map((id) => NOMES.find((k) => M[k] === id)).filter(Boolean).sort().join();
const res = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 300)}`;
const SENHA = "senha-e2e228";
const ADM = () => L.GERAL(M.adm, ["estrutura", "permissoes", "pessoas", "reunioes", "cli", "assembleia"]);

async function principal() {
  const pool = await obterPool();
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Câmara E2E227'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (N'Congregação Câmara E2E227', @a, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { a: area }))[0].id;
  for (const k of NOMES) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo)
      VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1975-03-10', '2020-08-15', 'M')`, { id: M[k], n: `Pessoa ${k} E2E228`, c: cong });
  }
  await q(`UPDATE EstruturaMandatos SET EncerradoEm = Inicio, Motivo = N'SAIDA_DO_ROL' WHERE EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL;
    UPDATE Assentos SET DataFim = '2020-01-01' WHERE DataFim IS NULL; UPDATE Sessoes SET Status = 'ENCERRADA' WHERE Status = 'ABERTA'`);
  const orgao = async (sigla) => ({ orgaoId: await escalar("SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = @s", { s: sigla }), sigla });
  const DIR = await orgao("DIRETORIA_EXECUTIVA"), CF = await orgao("CONSELHO_FISCAL"), CEI = await orgao("CEI"), CLI = await orgao("CLI");

  const emOrgaos = async (o, cadeira, k, dataInicio, duracaoMeses) => {
    const r = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: ADM(), corpo: { membroId: M[k], orgaoId: o.orgaoId, tipoAssento: "FUNCAO", cargoOuFuncao: cadeira, dataInicio, duracaoMeses } });
    ok(r.status === 201, `Órgãos: ${k}, ${cadeira}`, res(r));
  };
  const por = async (cargo, k, inicio) => {
    const cargoId = await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'GERAL' AND Nome = @c AND Ativo = 1", { c: cargo });
    return chamarRota("Estrutura/index.js", { metodo: "POST", token: ADM(), binding: { acao: "mandatos" }, corpo: { cargoId, posicao: 1, lugar: { tipo: "GLOBAL", id: null }, membroId: M[k], inicio } });
  };
  const naEstrutura = async (cargo, k) => { const r = await por(cargo, k, "2027-01-01"); ok(r.status === 201, `Estrutura: ${k}, ${cargo}, a partir de 01/01/2027`, res(r)); };
  const abrir = async (o, tipoSessao) => {
    const r = await chamarRota("AbrirReuniao/index.js", { metodo: "POST", token: ADM(), corpo: { orgaoId: o.orgaoId, descricao: "Reunião E2E228", senhaAcesso: `${SENHA}-${o.sigla}`, tipoSessao } });
    ok(r.status === 201, `${o.sigla}: a reunião abre`, res(r));
    return r.body.sessaoId;
  };
  const vem = async (o, k) => (await chamarRota("RegistrarPresenca/index.js", { metodo: "POST", corpo: { matricula: M[k], senha: `${SENHA}-${o.sigla}` }, headers: { "x-forwarded-for": "10.2.2.8" } })).body;
  const frequencia = async (s) => (await chamarRota("ListarFrequencia/index.js", { token: ADM(), binding: { sessaoId: String(s) } })).body;
  const quorum = async (s) => { const { quorum: x } = await frequencia(s); return `${x.totalPresentes} de ${x.totalAtivos}`; };
  const faltas = async (s) => quais((await q("SELECT MembroId FROM Presencas WHERE SessaoId = @s AND Presente = 0", { s })).map((x) => x.MembroId));
  const encerrar = async (s) => {
    const r = await chamarRota("EncerrarReuniao/index.js", { metodo: "POST", token: ADM(), binding: { sessaoId: String(s) }, corpo: {} });
    ok(r.body && r.body.sucesso === true, "a reunião encerra", res(r));
    return faltas(s);
  };
  const corrigir = (s, k, presente) => chamarRota("AtualizarPresencaManual/index.js", { metodo: "POST", token: ADM(), binding: { sessaoId: String(s) }, corpo: { membroId: M[k], presente } });
  const ata = async (s) => {
    const r = await chamarRota("MinutaAta/index.js", { token: ADM(), binding: { sessaoId: String(s) } });
    return r.status === 200 ? (await require(path.join(API, "node_modules/jszip")).loadAsync(r.body)).file("word/document.xml").async("string") : `status ${r.status}`;
  };
  const cadeiras = async (o) => (await chamarRota("GestaoAssentos/index.js", { token: ADM(), query: { orgaoId: String(o.orgaoId) } })).body
    .map((a) => `${quais([a.membroId])}:${a.cargoOuFuncao}:${a.situacaoEfetiva}:${a.pelaEstrutura ? "E" : "O"}`).sort().join(" ");
  const presidente = async (k) => A("shared/diretoria.js").ehPresidenteAtual(pool, L.sql, M[k]);

  console.log("== 1. pôr a diretoria de 2027 com a de 2026 ainda aberta em Órgãos ==");
  await emOrgaos(DIR, "PRESIDENTE", "velhoP", "2025-12-31", 12);      // até 31/12/2026
  await emOrgaos(CF, "TITULAR_1", "velhoCF", "2025-12-31", 12);
  for (const [k, c] of [["ceiT1", "TITULAR_1"], ["ceiT2", "TITULAR_2"], ["ceiS", "SUPLENTE_1"]]) await emOrgaos(CEI, c, k, "2026-01-01");
  const cedo = await por("Presidente", "novoP", "2026-12-30");
  ok(cedo.status === 409 && /ainda está com/.test(JSON.stringify(cedo.body)), "começando hoje, a cadeira de 2026 ainda impede", res(cedo));
  await naEstrutura("Presidente", "novoP");
  await naEstrutura("Tesoureiro Geral", "novoT");
  await naEstrutura("1º Titular do Conselho Fiscal", "velhoP");        // sai da Diretoria em 31/12 e entra no Conselho em 01/01
  await naEstrutura("2º Titular do Conselho Fiscal", "cf2");
  await naEstrutura("1º Suplente do Conselho Fiscal", "supl");
  const lista = await cadeiras(DIR);
  ok(lista === "novoP:PRESIDENTE:A_COMECAR:E novoT:TESOUREIRO_1:A_COMECAR:E velhoP:PRESIDENTE:ATIVA:O", "a lista das cadeiras mostra os dois anos", lista);
  ok((await presidente("velhoP")) && !(await presidente("novoP")), "em 30/12, o Presidente é o de 2026");

  console.log("== 2. a reunião que passa da meia-noite de 31/12 ==");
  RELOGIO.fixar("2027-01-01T01:00:00Z");                               // 22h em Belém
  const dir = await abrir(DIR), cf = await abrir(CF);
  const dia = await escalar("SELECT CONVERT(char(10), DataSessao, 23) FROM Sessoes WHERE SessaoId = @s", { s: dir });
  ok(dia === "2026-12-31", "às 22h, a reunião é do dia 31/12", dia);
  RELOGIO.fixar("2027-01-01T03:10:00Z");                               // 00h10
  const [doAno, doOutro] = [await vem(DIR, "velhoP"), await vem(DIR, "novoP")];
  ok(doAno.sucesso === true, "à 00h10, o Presidente de 2026 ainda registra a presença", JSON.stringify(doAno));
  ok(doOutro.sucesso === false, "e o de 2027 não está na lista", JSON.stringify(doOutro));
  ok((await quorum(dir)) === "1 de 1", "o quórum é o do dia 31/12", await quorum(dir));
  const [fDir, fCf] = [await encerrar(dir), await encerrar(cf)];
  ok(fDir === "" && fCf === "velhoCF", "as faltas são de quem era do órgão em 31/12", `${fDir} | ${fCf}`);
  ok((await presidente("novoP")) && !(await presidente("velhoP")), "em 01/01, o Presidente é só o de 2027, com a cadeira antiga ainda aberta em Órgãos");

  console.log("== 3. a Câmara, a Comissão de Finanças e o Meus órgãos ==");
  RELOGIO.fixar("2027-01-04T22:30:00Z");
  const camara = (await chamarRota("ComposicaoCLI/index.js", { token: ADM() })).body;
  ok(quais(camara.map((m) => m.membroId)) === "ceiT1,ceiT2,cf2,novoP,novoT,velhoP", "a Câmara tem os titulares dos três órgãos, dos dois lugares, sem os suplentes", quais(camara.map((m) => m.membroId)));
  const doP = camara.find((m) => Number(m.membroId) === M.novoP) || {};
  ok(doP.viaFuncao === true && doP.cargoOuFuncao === "PRESIDENTE" && !!doP.orgaoOrigemNome, "e diz por qual órgão a pessoa entra", JSON.stringify(doP));
  const caminhos = await A("shared/afmDb.js").caminhosNaCLI(pool, M.novoP);
  ok(JSON.stringify(caminhos) === JSON.stringify([{ via: "ASSENTO", orgaoSigla: "DIRETORIA_EXECUTIVA", cargo: "PRESIDENTE" }]), "o caminho do Presidente na Câmara", JSON.stringify(caminhos));
  const { CFO } = (await chamarRota("GestaoComissoes/index.js", { token: ADM() })).body;
  ok(quais(CFO.map((m) => m.membroId)) === "cf2,novoT,velhoP", "a Comissão de Finanças: os titulares do Conselho e o tesoureiro", quais(CFO.map((m) => m.membroId)));
  const cli = await abrir(CLI, "EXTRAORDINARIA");
  const [veioP, veioS] = [await vem(CLI, "novoP"), await vem(CLI, "supl")];
  ok(veioP.sucesso === true && veioS.sucesso === false, "na reunião da Câmara, o Presidente registra a presença; o suplente do Conselho, não", `${JSON.stringify(veioP)} ${JSON.stringify(veioS)}`);
  const fCli = await encerrar(cli);
  ok(fCli === "ceiT1,ceiT2,cf2,novoT,velhoP", "e a falta é dos outros titulares", fCli);
  const meus = (await chamarRota("MinhaFrequencia/index.js", { token: L.GERAL(M.novoP, []), binding: { matricula: String(M.novoP) } })).body.assentos || [];
  ok(meus.length === 1 && meus[0].orgaoSigla === "DIRETORIA_EXECUTIVA" && meus[0].aComecar === false, "o Meu Painel mostra a Diretoria em Meus órgãos", JSON.stringify(meus));

  console.log("== 4. o suplente que veio e não digitou a senha ==");
  const cf4 = await abrir(CF);
  await vem(CF, "velhoP");
  ok((await encerrar(cf4)) === "cf2", "a falta é só do titular que não veio", await faltas(cf4));
  ok(quais((await frequencia(cf4)).suplentes.map((s) => s.membroId)) === "supl", "a frequência mostra o suplente à parte");
  const lancou = await corrigir(cf4, "supl", true);
  ok(lancou.body.sucesso === true && (await quorum(cf4)) === "2 de 2", "a Secretaria lança a presença dele: 2 de 2", `${res(lancou)} ${await quorum(cf4)}`);
  const tirou = await corrigir(cf4, "supl", false);
  ok(tirou.body.sucesso === true && (await quorum(cf4)) === "1 de 2" && (await faltas(cf4)) === "cf2", "tirar a presença não vira falta", `${await quorum(cf4)} ${await faltas(cf4)}`);
  await corrigir(cf4, "supl", true);
  const estranho = await corrigir(cf4, "comum", true);
  ok(estranho.body.sucesso === false, "quem não é do órgão não entra por ali", res(estranho));

  console.log("== 5. o suplente do Conselho de Ética ==");
  const cei = await abrir(CEI);
  await vem(CEI, "ceiT1"); await vem(CEI, "ceiS");
  ok((await quorum(cei)) === "2 de 2" && (await encerrar(cei)) === "ceiT2", "no lugar do titular que faltou, ele conta, e a falta é do titular", `${await quorum(cei)} ${await faltas(cei)}`);
  const cei2 = await abrir(CEI);
  await vem(CEI, "ceiT1"); await vem(CEI, "ceiT2");
  ok((await encerrar(cei2)) === "", "com os titulares presentes, o suplente não leva falta", await faltas(cei2));

  console.log("== 6. a reunião antiga, relida um ano depois ==");
  RELOGIO.fixar("2028-01-05T13:00:00Z");
  const [r1, r2, r3] = [await quorum(dir), await quorum(cf4), await quorum(cei)];
  ok(r1 === "1 de 1" && r2 === "2 de 2" && r3 === "2 de 2", "com os mandatos vencidos, os números são os da reunião", `${r1} | ${r2} | ${r3}`);
  const texto = await ata(cf4);
  ok(texto.includes("2 de 2 do universo do órgão compareceram.") && !texto.includes("O suplente só conta"), "a minuta da ata também, sem falar de nome a mais", texto.slice(0, 60));
}

principal().catch((e) => { console.log("ERRO:", e && e.stack); ok(false, "o roteiro parou no meio", e && e.message); })
  .then(() => fim("e2e-227 (a Câmara, as cadeiras e a virada do ano)"))
  .catch((e) => { console.log("ERRO:", e && e.stack); process.exitCode = 1; });
