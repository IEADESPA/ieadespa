// e2e-401-estrutura-posse.js — a Estrutura (FASE 10, módulo 3), fatia 3: PÔR NO CARGO (r32-posse, "Preencher o cargo" e "Pôr o dirigente") contra o SQL
// Server de verdade, com a migração 401. Só dados de mentira. Prova:
//  - o esquema da 401: o motivo VENCIDO aceito pelo CHECK (e os da 400 continuam);
//  - quem põe: a diretoria da congregação, o dirigente; o dirigente, o pastor de área ou a Geral; a diretoria da área, o pastor de área; o pastor de área
//    e os cargos da Geral, a Geral; e a Geral põe qualquer cargo, em qualquer congregação e área (22/12/2026, a #216); a recusa diz quem põe;
//  - a busca de "Quem": só do alcance (a diretoria da congregação, da própria congregação), só em comunhão e no rol, pelo nome ou pela matrícula, o "%"
//    e o "_" digitados valem como letra, no máximo 15;
//  - o "Dar a posse": 201 com o mandato e a auditoria; o cargo já preenchido (409); a mesma pessoa em dois cargos do mesmo lugar (409; em níveis
//    diferentes pode); quem não está em comunhão (409); quem saiu do rol ou está fora do alcance (404, igual ao que não existe); o mandato vencido antes
//    fechado com VENCIDO; o lugar fora do escopo igual ao que não existe (404); lixo (400); sem "estrutura" (403); o método errado (405);
//  - o cargo só acaba por causa: a vacância (shared/vacancia.js) fecha os mandatos na saída do rol, na disciplina e na licença de candidatura;
//  - as CORRIDAS (processos separados, cada um com a sua conexão): quatro "Dar a posse" no mesmo cargo vago (um só fica) e a mesma pessoa em dois cargos
//    do mesmo lugar ao mesmo tempo (um só fica), sem erro 500.
// Roda sobre a base cenario-401 (cenario-400 + a 401 duas vezes) ou a cenario-402 (com o termo de posse): `BASE=cenario-402 bash rodar.sh roteiro e2e-401-estrutura-posse.js`.
// Liga o READ_COMMITTED_SNAPSHOT antes, como o Azure SQL (`E2E_RCSI=0` para rodar sem): sem ele, a leitura comum já espera a gravação do outro e a corrida
// da mesma pessoa em dois cargos passa mesmo sem as travas (conferido em 02/12/2026: sem o UPDLOCK/HOLDLOCK e com o RCSI, as duas posses ficaram).
process.env.AUTH_SECRET = "segredo-das-corridas-da-estrutura-" + "x".repeat(24);
const { spawn } = require("child_process");
const L = require("./lib");
const { path } = L;

const VN = "Vila Nova E2E401", MS = "Monte Sião E2E401", BE = "Betel E2E401";
const TOKENS = {
  local: () => L.LIDER(995090, ["estrutura"], [VN]),
  pastor: () => L.LIDER(995091, ["estrutura"], [VN, MS], "AREA"),
  geral: () => L.GERAL(995092, ["estrutura"]),
  geralQueDaAcesso: () => L.GERAL(995092, ["estrutura", "permissoes"]),
  semEstrutura: () => L.GERAL(995093, ["pessoas"])
};
const M = { abel: 995001, marcos: 995002, rui: 995003, ze: 995004, saiu: 995005, lia: 995006, beto: 995007, tito: 995008, lucas: 995009, sara: 995010,
  nair: 995011, vera: 995012, davi: 995013, noemi: 995014 };

// o processo filho: espera o instante T0 e faz UM "Dar a posse"
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  try {
    const res = await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: TOKENS[spec.quem](), corpo: spec.corpo });
    const b = res.body || {};
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: true, status: res.status, sucesso: b.sucesso, mensagem: b.mensagem }) + "\n");
  } catch (e) {
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: false, erro: e && e.message }) + "\n");
  }
  L.shimEncerrar();
}

async function disparar(specs) {
  const t0 = Date.now() + 7000 + specs.length * 800;
  return Promise.all(specs.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { ok: false, erro: "sem resultado" }); });
  })));
}
const semErro = (rs) => rs.every((x) => x.ok && x.status && x.status < 500);
const ganhos = (rs) => rs.filter((x) => x.status === 201).length;

async function principal() {
  const { ok, fim, q, escalar } = L;
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  if (process.env.E2E_RCSI !== "0") {
    await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
    ok((await escalar("SELECT CAST(is_read_committed_snapshot_on AS INT) FROM sys.databases WHERE name = DB_NAME()")) === 1, "READ_COMMITTED_SNAPSHOT ligado (como o Azure SQL)");
  }
  const GET = (quem, acao, query) => chamarRota("Estrutura/index.js", { binding: { acao }, token: TOKENS[quem](), query });
  const POR = (quem, corpo) => chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: TOKENS[quem](), corpo });

  console.log("== o esquema da 401 ==");
  const regra = await escalar("SELECT definition FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo'");
  ok(/VENCIDO/.test(regra) && /SAIDA_DO_ROL/.test(regra) && /DISCIPLINA/.test(regra), "o motivo VENCIDO entrou e os da 400 continuam", regra);
  ok((await escalar("SELECT COUNT(*) FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo'")) === 1, "uma regra só (a 401 rodou duas vezes)");

  // o cenário: a Área E2E401 com Vila Nova (7) e Monte Sião (12); a Área B E2E401 com Betel (3)
  // desde a F4 (a 402), pôr no cargo cria o termo de posse: o termo sai antes do mandato (a chave estrangeira)
  await q(`IF OBJECT_ID(N'dbo.EstruturaTermos', N'U') IS NOT NULL DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 995001 AND 995099 OR EscopoTipo = N'GLOBAL');
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 995001 AND 995099 OR EscopoTipo = N'GLOBAL';
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 995001 AND 995099;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E401%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E401%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (N'Área E2E401', 1), (N'Área B E2E401', 1)`);
  const areaA = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E401'");
  const areaB = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área B E2E401'");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 7), (@ms, 1, @a, 12), (@be, 1, @b, 3)`, { vn: VN, ms: MS, be: BE, a: areaA, b: areaB });
  const c = {};
  for (const r of await q("SELECT CongregacaoId, Nome FROM Congregacoes WHERE Nome LIKE N'%E2E401'")) c[r.Nome] = r.CongregacaoId;
  const vn = c[VN], ms = c[MS], be = c[BE];
  const pessoa = (id, nome, cong, sit = "EM_COMUNHAO", status = "ATIVO", cargo = null) =>
    q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, CargoMinisterial)
       VALUES (@id, @n, @st, @sit, @c, N'M', '1980-01-01', @cm)`, { id, n: nome, st: status, sit, c: cong, cm: cargo });
  await pessoa(M.abel, "Abel Nogueira E2E401", vn, "EM_COMUNHAO", "ATIVO", "PASTOR");
  await pessoa(M.marcos, "Marcos Prado E2E401", vn);
  await pessoa(M.rui, "Rui Sales E2E401", vn);
  await pessoa(M.ze, "Zé Congregado E2E401", vn, "CONGREGADO");
  await pessoa(M.saiu, "Saulo Saiu E2E401", vn, "EM_COMUNHAO", "DESLIGADO");
  await pessoa(M.lia, "Lia Moura E2E401", ms);
  await pessoa(M.noemi, "Noemi Sá E2E401", ms);
  await pessoa(M.beto, "Beto Araújo E2E401", be, "EM_COMUNHAO", "ATIVO", "PRESBITERO");
  await pessoa(M.tito, "Tito Ramos E2E401", vn);
  await pessoa(M.lucas, "Lucas Pinto E2E401", vn);
  await pessoa(M.sara, "Sara Leal E2E401", vn);
  await pessoa(M.nair, "Nair Couto E2E401", vn);
  await pessoa(M.vera, "Vera Dias E2E401", vn);
  await pessoa(M.davi, "Davi Teixeira E2E401", vn, "EM_COMUNHAO", "ATIVO", "PASTOR");
  const cargo = async (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = {
    dir: await cargo("CONGREGACAO", "Dirigente"), vice: await cargo("CONGREGACAO", "Vice-dirigente"), sec: await cargo("CONGREGACAO", "Secretário"),
    tes: await cargo("CONGREGACAO", "Tesoureiro"), pastor: await cargo("AREA", "Pastor de área"), secArea: await cargo("AREA", "Secretário da área"),
    pres: await cargo("GERAL", "Presidente")
  };
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4));
  const ontem = new Date(Date.parse(hoje + "T12:00:00Z") - 86400000).toISOString().slice(0, 10);
  await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) VALUES (@c, 1, N'CONGREGACAO', @vn, @m, @ini, @fim)`,
    { c: K.dir, vn, m: M.abel, ini: `${ano}-01-05`, fim: `${ano}-12-31` });
  // o 2º secretário de Vila Nova: o mandato do Rui com data marcada, que venceu ontem (o cargo ficou vago sozinho)
  const vencido = ontem.slice(0, 4) === String(ano);
  if (vencido) {
    await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) VALUES (@c, 2, N'CONGREGACAO', @vn, @m, @ini, @fim)`,
      { c: K.sec, vn, m: M.rui, ini: `${ano}-01-05`, fim: ontem });
  }
  const pedido = (cargoId, posicao, tipo, id, membroId, extra = {}) => ({ cargoId, posicao, lugar: { tipo, id }, membroId, inicio: hoje, ...extra });

  console.log("== o Preencher da ficha: só para quem põe ==");
  const linha = (f, rotulo) => f.body.diretoria.linhas.find((l) => l.rotulo === rotulo);
  const ficha = (quem, acao, id) => chamarRota("Estrutura/index.js", { binding: { acao, id: String(id) }, token: TOKENS[quem]() });
  let f = await ficha("local", "congregacoes", vn);
  ok(linha(f, "Vice-dirigente").podePreencher === true && linha(f, "1º tesoureiro").podePreencher === true && linha(f, "Dirigente").podePreencher === undefined,
    "a local: o Preencher na diretoria vaga; o dirigente ocupado não tem", f.body.diretoria.linhas);
  f = await ficha("pastor", "congregacoes", ms);
  ok(linha(f, "Dirigente").podePreencher === true && linha(f, "Vice-dirigente").podePreencher === true,
    "o pastor, em Monte Sião sem dirigente: o dirigente e também a diretoria (a pergunta 14)", f.body.diretoria.linhas);
  f = await ficha("pastor", "areas", areaA);
  ok(linha(f, "Secretário da área").podePreencher === true && linha(f, "Pastor de área").podePreencher === false, "o pastor, na área: a diretoria da área sim, o pastor de área não", f.body.diretoria.linhas);
  f = await ficha("geral", "areas", areaA);
  ok(linha(f, "Pastor de área").podePreencher === true && linha(f, "Secretário da área").podePreencher === true, "a Geral, na área: o pastor de área e a diretoria da área (#216)");
  f = await ficha("geral", "congregacoes", vn);
  ok(linha(f, "Vice-dirigente").podePreencher === true, "a Geral, em Vila Nova com dirigente: a diretoria da congregação (#216)");

  console.log("== a busca de quem toma posse ==");
  const alvoTes = { cargoId: K.tes, lugarTipo: "CONGREGACAO", lugarId: vn };
  let r = await GET("local", "candidatos", { ...alvoTes, busca: "E2E401" });
  const nomes = (x) => (x.body.lista || []).map((p) => p.nome);
  ok(r.status === 200 && nomes(r).length === 9 && !nomes(r).some((n) => /Zé|Saulo|Lia|Beto/.test(n)),
    "a diretoria da congregação: só da própria congregação, só em comunhão e no rol (nem o congregado, nem quem saiu)", nomes(r));
  ok(nomes(r).includes("Pr. Abel Nogueira E2E401") && r.body.lista[0].matricula && r.body.lista[0].congregacao === VN, "com o título, a matrícula e a congregação", r.body.lista[0]);
  ok(r.body.lista.find((p) => p.membroId === M.abel).funcao === "pastor" && r.body.lista.find((p) => p.membroId === M.rui).funcao === "em comunhão", "a função ao lado da matrícula");
  r = await GET("local", "candidatos", { ...alvoTes, busca: String(M.rui) });
  ok(r.status === 200 && r.body.lista.length === 1 && r.body.lista[0].membroId === M.rui, "pela matrícula", r.body.lista);
  for (const b of ["%%", "__", "[a]", "a"]) {
    r = await GET("local", "candidatos", { ...alvoTes, busca: b });
    ok(r.status === 200 && r.body.lista.length === 0, `"${b}": nada (o curinga digitado vale como letra; uma letra só não busca)`, r.body.lista && r.body.lista.length);
  }
  r = await GET("pastor", "candidatos", { cargoId: K.dir, lugarTipo: "CONGREGACAO", lugarId: ms, busca: "E2E401" });
  ok(r.status === 200 && nomes(r).includes("Lia Moura E2E401") && nomes(r).includes("Rui Sales E2E401") && !nomes(r).some((n) => /Beto/.test(n)),
    "o dirigente, pelo pastor: da área dele inteira (não de outra área)", nomes(r));
  r = await GET("geralQueDaAcesso", "candidatos", { cargoId: K.pres, lugarTipo: "GLOBAL", busca: "E2E401" });
  ok(r.status === 200 && nomes(r).some((n) => /Beto/.test(n)) && nomes(r).length === 12, "o cargo da Geral, pela Geral: de todas as congregações (12: a Noemi, de Monte Sião, entrou com a pergunta 14)", nomes(r));
  ok((await GET("local", "candidatos", { cargoId: K.dir, lugarTipo: "CONGREGACAO", lugarId: vn, busca: "E2E401" })).status === 403, "a local não busca para o dirigente: 403");
  const foraB = await GET("local", "candidatos", { ...alvoTes, lugarId: be, busca: "E2E401" });
  const naoExisteB = await GET("local", "candidatos", { ...alvoTes, lugarId: 999999, busca: "E2E401" });
  ok(foraB.status === 404 && JSON.stringify(foraB.body) === JSON.stringify(naoExisteB.body), "a congregação de fora e a que não existe: a MESMA resposta");
  ok((await GET("local", "candidatos", { cargoId: K.secArea, lugarTipo: "CONGREGACAO", lugarId: vn, busca: "E2E401" })).status === 400, "o cargo de outro nível: 400");
  for (const lixo of [{ cargoId: "x", lugarTipo: "CONGREGACAO", lugarId: vn }, { cargoId: K.tes, lugarTipo: "BAIRRO", lugarId: vn }, { cargoId: K.tes, lugarTipo: "CONGREGACAO", lugarId: "1 OR 1=1" }]) {
    ok((await GET("geral", "candidatos", { ...lixo, busca: "E2E401" })).status === 400, "lixo na busca: 400", lixo);
  }
  ok((await GET("semEstrutura", "candidatos", { ...alvoTes, busca: "E2E401" })).status === 403, "sem 'estrutura': 403");

  console.log("== os 90 dias de membro (r35-perfis, a recusa) ==");
  const diasAtras = (n) => new Date(Date.parse(hoje + "T12:00:00Z") - n * 86400000).toISOString().slice(0, 10);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao) VALUES
    (995020, N'Ana Clara Nova E2E401', N'ATIVO', N'EM_COMUNHAO', @vn, N'F', '1990-01-01', @d78), (995021, N'Caio Noventa E2E401', N'ATIVO', N'EM_COMUNHAO', @vn, N'M', '1990-01-01', @d90)`,
    { vn, d78: diasAtras(78), d90: diasAtras(90) });
  r = await GET("local", "candidatos", { ...alvoTes, busca: "Nova E2E401" });
  const ana = r.body.lista.find((p) => p.membroId === 995020);
  ok(ana && ana.diasDeMembro === 78 && ana.podeAPartirDe === diasAtras(-12) && ana.membroDesde === diasAtras(78), "a busca mostra quem ainda não tem os 90 dias, com a data em que poderá", ana);
  r = await GET("local", "candidatos", { ...alvoTes, busca: "Caio Noventa" });
  ok(r.body.lista[0] && r.body.lista[0].podeAPartirDe === null && r.body.lista[0].diasDeMembro === 90, "no 90º dia, pode", r.body.lista[0]);
  r = await POR("local", pedido(K.vice, 1, "CONGREGACAO", vn, 995020));
  const br = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  ok(r.status === 409 && r.body.mensagem === `Ainda não pode. A Ana é membro desde ${br(diasAtras(78))} (78 dias). O cargo pede 90 dias de membro (desde a admissão): ela pode ser posta a partir de ${br(diasAtras(-12))}.`,
    "pôr quem tem 78 dias: 409, com a data em que poderá", r.body);
  ok((await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId = 995020")) === 0, "nada gravado");

  console.log("== o Dar a posse ==");
  r = await POR("local", pedido(K.tes, 1, "CONGREGACAO", vn, M.marcos));
  ok(r.status === 201 && r.body.rotulo === "1º tesoureiro" && r.body.lugar === VN && r.body.nome === "Marcos Prado E2E401" && r.body.fim === `${ano}-12-31`,
    "a local põe o 1º tesoureiro: 201, até 31/12", r.body);
  const novo = (await q("SELECT * FROM EstruturaMandatos WHERE MandatoId = @id", { id: r.body.mandatoId }))[0];
  ok(novo && novo.PostoPor === 995090 && novo.MembroId === M.marcos && novo.EncerradoEm === null, "o mandato no banco, com quem pôs", novo && { PostoPor: novo.PostoPor });
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaMandatos' AND RegistroId = @id AND Acao = N'INSERT'", { id: r.body.mandatoId })) === 1, "a auditoria");
  f = await ficha("local", "congregacoes", vn);
  ok(linha(f, "1º tesoureiro").nome === "Marcos Prado E2E401" && linha(f, "1º tesoureiro").podePreencher === undefined, "a ficha já mostra o novo tesoureiro (vale no cadastro), sem o Preencher");
  r = await POR("local", pedido(K.tes, 1, "CONGREGACAO", vn, M.rui));
  ok(r.status === 409 && /já foi preenchido/.test(r.body.mensagem), "o cargo já preenchido: 409", r.body);
  r = await POR("local", pedido(K.tes, 2, "CONGREGACAO", vn, M.marcos));
  ok(r.status === 409 && /já é 1º tesoureiro aqui/.test(r.body.mensagem), "a mesma pessoa em dois cargos do mesmo lugar: 409", r.body);
  r = await POR("local", pedido(K.tes, 2, "CONGREGACAO", vn, M.ze));
  ok(r.status === 409 && /comunhão/.test(r.body.mensagem), "quem não está em comunhão: 409", r.body);
  const saiu = await POR("local", pedido(K.tes, 2, "CONGREGACAO", vn, M.saiu));
  const deFora = await POR("local", pedido(K.tes, 2, "CONGREGACAO", vn, M.lia));
  const ninguem = await POR("local", pedido(K.tes, 2, "CONGREGACAO", vn, 995099));
  ok(saiu.status === 404 && deFora.status === 404 && JSON.stringify(saiu.body) === JSON.stringify(ninguem.body) && JSON.stringify(deFora.body) === JSON.stringify(ninguem.body),
    "quem saiu do rol e quem é de outra congregação: o MESMO 404 de quem não existe");
  r = await POR("local", pedido(K.dir, 1, "CONGREGACAO", vn, M.rui));
  // a frase diz a regra da r36 (o I-1 do portão de 15/12/2026, 88e0fef8): quem tem a Estrutura na área da congregação ou na Geral
  ok(r.status === 403 && /quem tem a Estrutura na área da congregação ou na Geral/.test(r.body.mensagem), "a local não põe o dirigente: 403, dizendo quem põe", r.body);
  const fora = await POR("local", pedido(K.tes, 2, "CONGREGACAO", be, M.beto));
  const naoExiste = await POR("local", pedido(K.tes, 2, "CONGREGACAO", 999999, M.beto));
  ok(fora.status === 404 && JSON.stringify(fora.body) === JSON.stringify(naoExiste.body), "a congregação de fora e a que não existe: a MESMA resposta");
  // a Geral põe qualquer cargo, em qualquer lugar (#216): devolve o vago depois, para as contas de baixo
  const devolver = async (id) => { await q(`IF OBJECT_ID(N'dbo.EstruturaTermos', N'U') IS NOT NULL DELETE FROM EstruturaTermos WHERE MandatoId = @id; DELETE FROM EstruturaMandatos WHERE MandatoId = @id`, { id }); };
  r = await GET("geral", "candidatos", { cargoId: K.vice, lugarTipo: "CONGREGACAO", lugarId: vn, busca: "E2E401" });
  ok(r.status === 200 && nomes(r).includes("Rui Sales E2E401") && !nomes(r).some((n) => /Lia|Beto/.test(n)), "a busca da Geral para o vice de Vila Nova: gente de Vila Nova", nomes(r));
  r = await POR("geral", pedido(K.vice, 1, "CONGREGACAO", vn, M.rui));
  ok(r.status === 201 && r.body.lugar === VN && (await escalar("SELECT PostoPor FROM EstruturaMandatos WHERE MandatoId = @id", { id: r.body.mandatoId })) !== 995090,
    "a Geral põe o vice de Vila Nova, com o dirigente no cargo: 201, posto por ela", r.body);
  await devolver(r.body.mandatoId);
  r = await POR("geral", pedido(K.vice, 1, "CONGREGACAO", be, M.beto));
  ok(r.status === 201 && r.body.lugar === BE, "e o de Betel, de outra área: 201", r.body);
  await devolver(r.body.mandatoId);
  r = await POR("geral", pedido(K.secArea, 1, "AREA", areaB, M.rui));
  ok(r.status === 201 && r.body.rotulo === "Secretário da área", "a Geral põe a diretoria da Área B, sem pastor de área: 201", r.body);
  await devolver(r.body.mandatoId);
  r = await POR("geral", pedido(K.vice, 1, "CONGREGACAO", vn, 995020));
  ok(r.status === 409 && /90 dias/.test(r.body.mensagem), "os 90 dias valem também para a Geral: 409", r.body);
  r = await POR("geral", pedido(K.vice, 1, "CONGREGACAO", vn, M.ze));
  ok(r.status === 409 && /comunhão/.test(r.body.mensagem), "a comunhão também: 409", r.body);

  console.log("== a congregação sem dirigente: o pastor de área põe a diretoria (a pergunta 14, decisão dele de 09/12/2026) ==");
  r = await GET("pastor", "candidatos", { cargoId: K.sec, lugarTipo: "CONGREGACAO", lugarId: ms, busca: "E2E401" });
  ok(r.status === 200 && nomes(r).includes("Noemi Sá E2E401") && nomes(r).includes("Lia Moura E2E401") && !nomes(r).some((n) => /Marcos|Rui|Beto/.test(n)),
    "a busca do pastor para o secretário de Monte Sião: só gente de Monte Sião", nomes(r));
  r = await POR("pastor", pedido(K.sec, 2, "CONGREGACAO", ms, M.noemi));
  ok(r.status === 201 && r.body.rotulo === "2º secretário" && r.body.lugar === MS, "sem dirigente, o pastor põe o 2º secretário de Monte Sião", r.body);
  r = await POR("pastor", pedido(K.vice, 1, "CONGREGACAO", vn, M.rui));
  ok(r.status === 403 && r.body.mensagem === "A diretoria da congregação, quem põe é quem tem a Estrutura nela ou na Geral; sem dirigente, também quem a tem na área.",
    "com dirigente (Vila Nova), o pastor não põe a diretoria: 403, dizendo quem põe", r.body);
  r = await POR("geral", pedido(K.sec, 1, "CONGREGACAO", ms, M.lia));
  ok(r.status === 201 && r.body.lugar === MS, "sem dirigente, a Geral também põe a diretoria de Monte Sião: 201 (#216)", r.body);
  await devolver(r.body.mandatoId);
  f = await ficha("pastor", "congregacoes", vn);
  ok(linha(f, "Vice-dirigente").podePreencher === false, "o pastor, em Vila Nova (com dirigente): o vice não", f.body.diretoria.linhas);

  r = await POR("pastor", pedido(K.dir, 1, "CONGREGACAO", ms, M.lia));
  ok(r.status === 201 && r.body.rotulo === "Dirigente" && r.body.lugar === MS, "o pastor põe o dirigente de Monte Sião", r.body);
  ok((await POR("pastor", pedido(K.dir, 1, "CONGREGACAO", be, M.beto))).status === 404, "o pastor não põe o dirigente de outra área (404)");
  r = await POR("pastor", pedido(K.sec, 1, "CONGREGACAO", ms, M.noemi));
  ok(r.status === 403, "com o dirigente posto, o pastor já não põe a diretoria de Monte Sião: 403", r.body);
  r = await POR("pastor", pedido(K.pastor, 1, "AREA", areaA, M.davi));
  ok(r.status === 403 && /Geral/.test(r.body.mensagem), "o pastor não põe o pastor de área: 403", r.body);
  r = await POR("pastor", pedido(K.secArea, 1, "AREA", areaA, M.marcos));
  ok(r.status === 201, "o pastor põe o secretário da área, e o Marcos já é tesoureiro local: em níveis diferentes pode", r.body);
  ok((await POR("pastor", pedido(K.secArea, 1, "AREA", areaB, M.beto))).status === 404, "a área de fora: 404");
  r = await POR("geral", pedido(K.pastor, 1, "AREA", areaB, M.beto));
  ok(r.status === 201 && r.body.nome === "Pb. Beto Araújo E2E401", "a Geral põe o pastor da outra área", r.body);
  r = await POR("geral", pedido(K.pres, 1, "GLOBAL", null, M.davi));
  ok(r.status === 403 && /Permissões/.test(r.body.mensagem), "a Geral sem as Permissões não põe o Presidente (o cargo dá o acesso, #242): 403", r.body);
  r = await POR("geralQueDaAcesso", pedido(K.pres, 1, "GLOBAL", null, M.davi));
  ok(r.status === 201 && r.body.lugar === "a Geral", "a Geral põe o Presidente (sem lugar)", r.body);
  ok((await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE EscopoTipo = N'GLOBAL' AND EscopoId IS NULL AND MembroId = @m", { m: M.davi })) === 1, "o mandato da Geral sem lugar");
  ok((await POR("geral", pedido(K.pres, 1, "GLOBAL", 5, M.davi))).status === 400, "o cargo da Geral com lugar: 400");
  ok((await POR("pastor", pedido(K.pres, 1, "GLOBAL", null, M.davi))).status === 403, "o pastor não põe o Presidente: 403");

  if (vencido) {
    r = await POR("local", pedido(K.sec, 2, "CONGREGACAO", vn, M.tito));
    ok(r.status === 201, "o 2º secretário que venceu ontem: o cargo vago recebe outro", r.body);
    const velho = (await q("SELECT CONVERT(CHAR(10), EncerradoEm, 23) AS Enc, Motivo, EncerradoPor FROM EstruturaMandatos WHERE MembroId = @m AND CargoId = @c", { m: M.rui, c: K.sec }))[0];
    ok(velho && velho.Enc === hoje && velho.Motivo === "VENCIDO" && velho.EncerradoPor === 995090, "o mandato vencido foi fechado com VENCIDO no dia seguinte ao fim", velho);
  } else console.log("  (hoje é 1º de janeiro: o caso do vencido fica para outro dia)");

  console.log("== as datas e o lixo ==");
  ok((await POR("local", pedido(K.vice, 1, "CONGREGACAO", vn, M.rui, { inicio: ontem }))).status === 400, "começar ontem: 400");
  ok((await POR("local", pedido(K.vice, 1, "CONGREGACAO", vn, M.rui, { fim: `${ano + 1}-01-01` }))).status === 400, "terminar depois da virada: 400");
  for (const lixo of [null, "x", [], { cargoId: "1; DROP TABLE Areas" }, pedido(K.vice, 7, "CONGREGACAO", vn, M.rui), pedido(K.vice, 1, "CONGREGACAO", "<b>", M.rui),
    pedido(K.vice, 1, "CONGREGACAO", vn, "1 OR 1=1"), pedido(K.vice, 1, "CONGREGACAO", vn, M.rui, { inicio: "02/12/2026" })]) {
    ok((await POR("local", lixo)).status === 400, "lixo no pedido: 400", JSON.stringify(lixo).slice(0, 60));
  }
  ok((await POR("local", pedido(K.tes, 2, "CONGREGACAO", vn, M.rui))).status !== 500 && (await escalar("SELECT COUNT(*) FROM Areas WHERE Nome LIKE N'%E2E401%'")) === 2, "nada apagado pelo lixo");
  // devolve o 2º tesoureiro ao vago, para a corrida
  await q(`IF OBJECT_ID(N'dbo.EstruturaTermos', N'U') IS NOT NULL DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE CargoId = @c AND Posicao = 2 AND EscopoId = @vn);
           DELETE FROM EstruturaMandatos WHERE CargoId = @c AND Posicao = 2 AND EscopoId = @vn`, { c: K.tes, vn });
  ok((await POR("semEstrutura", pedido(K.vice, 1, "CONGREGACAO", vn, M.rui))).status === 403, "sem 'estrutura': 403");
  ok((await chamarRota("Estrutura/index.js", { binding: { acao: "mandatos" }, token: TOKENS.local() })).status === 405, "GET em mandatos: 405");
  ok((await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "candidatos" }, token: TOKENS.local(), corpo: {} })).status === 405, "POST em candidatos: 405");
  ok((await chamarRota("Estrutura/index.js", { metodo: "DELETE", binding: { acao: "mandatos" }, token: TOKENS.local(), corpo: {} })).status === 405, "DELETE: 405");

  console.log("== quem é de outra congregação: a recusa diz o que fazer, só a quem já vê a pessoa (22/12/2026) ==");
  const transfira = "Lia Moura E2E401 é membro de Monte Sião E2E401. Para este cargo, transfira primeiro para Vila Nova E2E401.";
  const buscaLia = (quem, cargoId = K.vice, lugarId = vn) => GET(quem, "candidatos", { cargoId, lugarTipo: "CONGREGACAO", lugarId, busca: "Lia Moura" });
  r = await buscaLia("geral");
  ok(r.status === 200 && r.body.lista.length === 0 && r.body.deFora.length === 1 && r.body.deFora[0] === transfira, "a busca da Geral: ninguém da congregação, e onde ela é membro", r.body);
  r = await buscaLia("local");
  ok(r.status === 200 && r.body.lista.length === 0 && !("deFora" in r.body), "a do local (não vê Monte Sião): a mensagem de sempre, sem dizer onde", r.body);
  r = await GET("geral", "candidatos", { cargoId: K.vice, lugarTipo: "CONGREGACAO", lugarId: vn, busca: "Zé Congregado" });
  ok(r.body.lista.length === 0 && !("deFora" in r.body), "o congregado da própria congregação não vira \"transfira\"", r.body);
  r = await GET("geral", "candidatos", { cargoId: K.vice, lugarTipo: "CONGREGACAO", lugarId: vn, busca: "Rui" });
  ok(r.body.lista.length === 1 && !("deFora" in r.body), "com gente da congregação na lista, nada de fora", r.body);
  r = await POR("geral", pedido(K.vice, 1, "CONGREGACAO", vn, M.lia));
  ok(r.status === 409 && r.body.mensagem === transfira, "o \"Dar a posse\" da Geral: 409 com a mesma frase", r.body);
  await q("UPDATE MembroReferencia SET SituacaoMembro = N'CONGREGADO' WHERE MembroId = @m", { m: M.lia });
  r = await POR("geral", pedido(K.vice, 1, "CONGREGACAO", vn, M.lia));
  ok(r.status === 404, "congregado de outra congregação: 404, como antes (transferir não bastaria)", r.body);
  await q("UPDATE MembroReferencia SET SituacaoMembro = N'EM_COMUNHAO' WHERE MembroId = @m", { m: M.lia });

  // o que o portão do PR #219 provou por fora (o M-3): o papel global de UMA congregação e a área sem congregação, pelas rotas de verdade
  console.log("== o papel global de uma congregação só não é a Geral ==");
  const mandatos = () => escalar("SELECT COUNT(*) FROM EstruturaMandatos");
  const nAntes = await mandatos();
  const concede = (nivel, escopo, permissoes = ["estrutura"]) => ({ origem: "PROPRIA", nivel, escopoCongregacoes: escopo, permissoes });
  const com = (id, extra) => L.sessao(id, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, ...extra });
  const DE_UMA = {
    "o global de Vila Nova": com(995080, { nivel: "GLOBAL", escopoCongregacoes: [VN], permissoes: ["estrutura"] }),
    "o global de Vila Nova, também líder geral de departamento": com(995081, { concessoes: [concede("GLOBAL", [VN]), concede("DEPARTAMENTO", "TODAS")] }),
    "a Geral sem a Estrutura, que a tem só em Monte Sião": com(995082, { concessoes: [concede("GLOBAL", "TODAS", ["pessoas"]), concede("CONGREGACAO", [MS])] })
  };
  const porCom = (token, corpo) => chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token, corpo });
  await q("INSERT INTO Areas (Nome, Ativa) VALUES (N'Área Vazia E2E401', 1)");
  const areaVazia = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área Vazia E2E401'");
  for (const [nome, token] of Object.entries(DE_UMA)) {
    const casos = [["a diretoria de Vila Nova", pedido(K.vice, 1, "CONGREGACAO", vn, M.rui)], ["a diretoria de Betel", pedido(K.vice, 1, "CONGREGACAO", be, M.beto)],
      ["o dirigente de Betel", pedido(K.dir, 1, "CONGREGACAO", be, M.beto)], ["a diretoria da Área B", pedido(K.secArea, 1, "AREA", areaB, M.rui)],
      ["a diretoria da área vazia", pedido(K.secArea, 1, "AREA", areaVazia, M.rui)], ["um cargo da Geral", pedido(K.pres, 1, "GLOBAL", null, M.rui)]];
    const deram = [];
    for (const [o, corpo] of casos) deram.push([o, (await porCom(token, corpo)).status]);
    ok(deram.every((x) => [403, 404].includes(x[1])), `${nome}: recusado em tudo (a congregação, o dirigente, a área, a área vazia e a Geral)`, deram);
  }
  r = await chamarRota("Estrutura/index.js", { binding: { acao: "candidatos" }, token: DE_UMA["o global de Vila Nova"], query: { cargoId: K.vice, lugarTipo: "CONGREGACAO", lugarId: vn, busca: "E2E401" } });
  ok(r.status === 403 && !r.body.lista && !r.body.deFora, "a busca de \"Quem\" também recusa, sem nomes", r.body);
  ok((await mandatos()) === nAntes, "nenhuma dessas tentativas gravou");

  console.log("== a área sem congregação ==");
  f = await ficha("geral", "areas", areaVazia);
  ok(f.status === 200 && linha(f, "Secretário da área").podePreencher === true && linha(f, "Pastor de área").podePreencher === true, "a Geral vê a área vazia, com o Preencher");
  ok((await ficha("pastor", "areas", areaVazia)).status === 404 && (await POR("pastor", pedido(K.secArea, 1, "AREA", areaVazia, M.rui))).status === 404,
    "o pastor de outra área não a vê nem põe nela: 404");
  r = await GET("geral", "candidatos", { cargoId: K.secArea, lugarTipo: "AREA", lugarId: areaVazia, busca: "Rui Sales" });
  ok(r.status === 200 && nomes(r).includes("Rui Sales E2E401"), "a busca da Geral acha entre os membros da igreja", nomes(r));
  r = await POR("geral", pedido(K.secArea, 1, "AREA", areaVazia, M.rui));
  ok(r.status === 201 && r.body.lugar === "Área Vazia E2E401" && (await mandatos()) === nAntes + 1, "e põe o secretário da área: 201", r.body);
  await devolver(r.body.mandatoId);

  console.log("== as corridas ==");
  let rs = await disparar([M.rui, M.lucas, M.sara, M.nair].map((m) => ({ quem: "local", corpo: pedido(K.tes, 2, "CONGREGACAO", vn, m) })));
  ok(semErro(rs) && ganhos(rs) === 1 && rs.filter((x) => x.status === 409).length === 3, "quatro posses no mesmo cargo vago: uma fica, três recebem 409 (nenhum 500)", rs);
  ok((await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE CargoId = @c AND Posicao = 2 AND EscopoId = @vn AND EncerradoEm IS NULL", { c: K.tes, vn })) === 1, "um só no banco");
  rs = await disparar([{ quem: "local", corpo: pedido(K.vice, 1, "CONGREGACAO", vn, M.vera) }, { quem: "local", corpo: pedido(K.sec, 1, "CONGREGACAO", vn, M.vera) }]);
  ok(semErro(rs) && ganhos(rs) === 1, "a mesma pessoa em dois cargos do mesmo lugar ao mesmo tempo: um fica (nenhum 500)", rs);
  ok((await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId = @m AND EncerradoEm IS NULL", { m: M.vera })) === 1, "a Vera num cargo só");
  rs = await disparar([{ quem: "pastor", corpo: pedido(K.dir, 1, "CONGREGACAO", vn, M.rui) }, { quem: "geral", corpo: pedido(K.dir, 1, "CONGREGACAO", vn, M.nair) },
    { quem: "local", corpo: pedido(K.vice, 1, "CONGREGACAO", vn, M.lucas) }, { quem: "local", corpo: pedido(K.sec, 1, "CONGREGACAO", vn, M.sara) }]);
  ok(semErro(rs), "o dirigente (já preenchido) pelo pastor e pela Geral junto com a diretoria: nenhum 500", rs);
  ok(rs[0].status === 409 && rs[1].status === 409, "o dirigente de Vila Nova continua o Abel", rs.slice(0, 2));

  console.log("== o cargo só acaba por causa: a saída do rol, a disciplina, a candidatura (a vacância) ==");
  const vacancia = require(path.join(L.API, "shared", "vacancia.js"));
  const pool = await L.obterPool();
  await vacancia.encerrarVinculos(pool, L.sql, M.marcos, "DESLIGAMENTO");
  const doMarcos = await q("SELECT CONVERT(CHAR(10), EncerradoEm, 23) AS Enc, Motivo FROM EstruturaMandatos WHERE MembroId = @m", { m: M.marcos });
  ok(doMarcos.length === 2 && doMarcos.every((x) => x.Enc === hoje && x.Motivo === "SAIDA_DO_ROL"), "a saída do rol fecha os dois cargos do Marcos (o local e o da área) hoje", doMarcos);
  f = await ficha("local", "congregacoes", vn);
  const t1 = linha(f, "1º tesoureiro");
  ok(t1.vago && t1.vagoDesde === hoje && t1.quemSaiu === "Marcos" && t1.podePreencher === true, "a ficha: o 1º tesoureiro vago desde hoje, o Marcos saiu, com o Preencher", t1);
  await vacancia.encerrarVinculos(pool, L.sql, M.lia, "LICENCA_CANDIDATURA");
  ok((await escalar("SELECT Motivo FROM EstruturaMandatos WHERE MembroId = @m", { m: M.lia })) === "CANDIDATURA", "a licença de candidatura fecha o dirigente de Monte Sião (CANDIDATURA)");
  await vacancia.encerrarVinculos(pool, L.sql, M.beto, "DISCIPLINA");
  ok((await escalar("SELECT Motivo FROM EstruturaMandatos WHERE MembroId = @m", { m: M.beto })) === "DISCIPLINA", "a disciplina fecha o pastor da Área B (DISCIPLINA)");
  const antes = await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE EncerradoEm IS NOT NULL");
  await vacancia.encerrarVinculos(pool, L.sql, M.marcos, "DESLIGAMENTO");
  ok((await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE EncerradoEm IS NOT NULL")) === antes, "de novo: nada muda (o que já foi fechado não muda de data nem de motivo)");
}

if (process.argv[2] === "filho") filho();
else principal().then(() => L.fim("e2e-401 (a Estrutura: pôr no cargo)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
