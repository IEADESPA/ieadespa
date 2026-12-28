// e2e-265-dois-cargos.js — issue #265 (23/12/2026): quem é o tesoureiro da congregação e também tem um cargo na área lança, liga o Pix e manda o repasse pela
// congregação dele, e só por ela, contra o SQL Server de verdade (a regra, com tudo simulado, está no jest: finDoisCargos.test.js). E o reforço da
// confirmação ao mudar permissões e cadeiras: sem a confirmação recente, o papel e a cadeira pedem para confirmar e nada muda no banco.
// O relógio é fixo em 15/03/2027 (relogio.js), na produção. Base cenario-prod:
//   BASE=cenario-prod bash rodar.sh roteiro e2e-265-dois-cargos.js
const RELOGIO = require("./relogio");
RELOGIO.fixar(RELOGIO.DEPOIS_DA_VIRADA);
const L = require("./lib");
const { chamarRota } = require("./lib-afm");
const { q, um, escalar, ok, fim, GET, POST, GERAL, sessao, API, path, hojeBr } = L;
const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));
const HR = require(path.join(API, "FinRepasses/index.js"));
const HD = require(path.join(API, "FinDizimoDigital/index.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA = 1003, CENTRAL = 1, VILA_NOVA = 2, NAO_EXISTE = 999999;
const ANA = 7902651, BRUNO = 7902652;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const DA_CONGREGACAO = { origem: "CARGO", mandatoId: 1, permissoes: ["financeiro"], nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova E2E"] };
const DA_AREA = { origem: "CARGO", mandatoId: 2, permissoes: ["financeiro"], nivel: "AREA", escopoCongregacoes: ["Central E2E", "Vila Nova E2E"] };
const comCargos = (...concessoes) => sessao(TESOUREIRA, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, concessoes });
const dois = comCargos(DA_CONGREGACAO, DA_AREA), soArea = comCargos(DA_AREA);

const anterior = R.mesAnterior(R.mesDe(hojeBr()));
const dia = (d) => `${anterior.slice(0, 8)}${d}`;
const linha = (folha, membroId) => ({ folha, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor: "100,00", pessoa: { membroId } });
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
async function retrato(...tabelas) {
  const partes = [];
  for (const t of tabelas) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
const doDinheiro = () => retrato("FinLancamentos", "FinRepasses", "FinDizimosDigitais");

(async () => {
  // a base não tem a 218 nem as das despesas (#137); no deploy, as migrações vêm todas antes do código
  for (const n of [218, 219, 235]) await L.aplicarMigracao(n);
  console.log("== o cenário: um bloco em cada congregação e um Pix em cada uma ==");
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 260001, totalFolhas: 1000 });
  ok(r.status === 201, "o lote 260.001 a 261.000", r.body);
  ok((await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 261000, data: dia("01") })).status === 200, "chegaram os blocos");
  await L.naLiderancaDe(TESOUREIRA, VILA_NOVA);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 260001, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA }, data: dia("02") });
  ok(r.status === 200, "um bloco em Vila Nova", r.body);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 260051, congregacaoId: CENTRAL, pessoa: { nome: "Rute Teste" }, data: dia("02") });
  ok(r.status === 200, "um bloco na Central", r.body);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${ANA}, N'Ana Teste Dois Cargos', ${VILA_NOVA}, 'ATIVO'), (${BRUNO}, N'Bruno Teste Dois Cargos', ${CENTRAL}, 'ATIVO')`);
  const pix = {};
  for (const [quem, cong] of [[ANA, VILA_NOVA], [BRUNO, CENTRAL]]) {
    await q(`INSERT INTO FinDizimosDigitais (MembroId, CongregacaoId, Valor, PixEm) VALUES (${quem}, ${cong}, 40, '${dia("06")}T08:00:00')`);
    pix[cong] = Number(await escalar(`SELECT DizimoDigitalId FROM FinDizimosDigitais WHERE MembroId = ${quem}`));
  }

  console.log("== ver: as duas; agir: só a dela ==");
  for (const [nome, H, campo] of [["Lançamentos", HL, "podeLancar"], ["Repasses", HR, "podeMandar"], ["Dízimos por Pix", HD, "podeLigar"]]) {
    const vn = await GET(H, "", dois, { congregacaoId: VILA_NOVA }), ce = await GET(H, "", dois, { congregacaoId: CENTRAL });
    ok(vn.status === 200 && vn.body[campo] === true, `${nome}: em Vila Nova, pode`, vn.body && vn.body[campo]);
    ok(ce.status === 200 && ce.body[campo] === false, `${nome}: na Central, só acompanha`, ce.body && ce.body[campo]);
    ok((await GET(H, "", soArea, { congregacaoId: VILA_NOVA })).body[campo] === false, `${nome}: quem só tem o cargo da área acompanha Vila Nova também`);
  }

  console.log("== o Pix: liga o de Vila Nova; o da Central, não ==");
  let antes = await doDinheiro();
  let fora = await POST(HD, "ligar", dois, { id: pix[CENTRAL], folha: 260051 }), nada = await POST(HD, "ligar", dois, { id: NAO_EXISTE, folha: 260051 });
  ok(fora.status === 404 && igual(fora, nada), "ligar o Pix da Central: o mesmo 404 do que não existe", [fora, nada]);
  fora = await POST(HD, "excluir", dois, { id: pix[CENTRAL], motivo: "teste de fora" });
  ok(fora.status === 404, "excluir o Pix da Central: 404", fora);
  ok((await POST(HD, "ligar", soArea, { id: pix[VILA_NOVA], folha: 260001 })).status === 403, "quem só tem o cargo da área não liga: 403");
  ok((await doDinheiro()) === antes, "nada gravado");
  r = await POST(HD, "ligar", dois, { id: pix[VILA_NOVA], folha: 260001 });
  ok(r.status === 200, "ligar o Pix de Vila Nova: 200", r.body);

  console.log("== lançar ==");
  antes = await doDinheiro();
  const salvar = (token, congregacaoId, linhas) => POST(HL, "salvar", token, { congregacaoId, dia: dia("07"), linhas });
  fora = await salvar(dois, CENTRAL, [linha(260051, BRUNO)]); nada = await salvar(dois, NAO_EXISTE, [linha(260051, BRUNO)]);
  ok(fora.status === 404 && igual(fora, nada), "lançar pela Central: o mesmo 404 do que não existe", [fora, nada]);
  ok((await salvar(soArea, VILA_NOVA, [linha(260002, ANA)])).status === 403, "quem só tem o cargo da área não lança: 403");
  ok((await doDinheiro()) === antes, "nada gravado");
  r = await salvar(dois, VILA_NOVA, [{ folha: 260001, referente: "ESTE_MES" }, linha(260002, ANA)]);
  ok(r.status === 200, "lançar por Vila Nova: 200", r.body);
  const gravadas = await q(`SELECT Folha, CongregacaoId, RegistradoPor FROM FinLancamentos WHERE Folha BETWEEN 260001 AND 260100 ORDER BY Folha`);
  ok(gravadas.length === 2 && gravadas.every((x) => x.CongregacaoId === VILA_NOVA && x.RegistradoPor === TESOUREIRA), "gravadas as 2 folhas, em Vila Nova, por ela", gravadas);

  console.log("== o repasse ==");
  antes = await doDinheiro();
  const mandar = (token, congregacaoId) => POST(HR, "mandar", token, { congregacaoId, vaiLevar: "50,00", ultimo: false });
  fora = await mandar(dois, CENTRAL); nada = await mandar(dois, NAO_EXISTE);
  ok(fora.status === 404 && igual(fora, nada), "mandar o da Central: o mesmo 404 do que não existe", [fora, nada]);
  ok((await mandar(soArea, VILA_NOVA)).status === 403, "quem só tem o cargo da área não manda: 403");
  ok((await doDinheiro()) === antes, "nada gravado");
  r = await mandar(dois, VILA_NOVA);
  ok(r.status === 200 && Number(await escalar(`SELECT CongregacaoId FROM FinRepasses WHERE RepasseId = ${Number(r.body.id) || 0}`)) === VILA_NOVA, "mandar o de Vila Nova: 200, gravado nela", r.body);

  console.log("== a confirmação ao mudar permissões e cadeiras ==");
  const daGeral = (fator) => sessao(TESOUREIRO_GERAL, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas", "permissoes"], ...(fator ? { fator } : {}) });
  const agora = { via: "CHAVE", em: Date.now() }, velha = { via: "CHAVE", em: Date.now() - 11 * 60 * 1000 };
  const papel = (token, corpo) => chamarRota("GestaoCatalogos/index.js", { metodo: "POST", token, binding: { catalogo: "papeis" }, corpo });
  const novo = { nome: "Papel Teste 265", nivel: "CONGREGACAO", permissoes: ["reunioes"] };
  antes = await retrato("Papeis", "Assentos");
  for (const [como, fator] of [["sem confirmação", null], ["com a de 11 minutos", velha]]) {
    r = await papel(daGeral(fator), novo);
    ok(r.status === 428 && r.body.precisaFator === true, `criar um papel ${como}: 428`, r);
    r = await chamarRota("GestaoAssentos/index.js", { metodo: "POST", token: daGeral(fator), binding: {}, corpo: { membroId: ANA, orgaoId: Number(await escalar("SELECT TOP 1 OrgaoId FROM Orgaos")), tipoAssento: "FUNCAO", cargoOuFuncao: "Membro" } });
    ok(r.status === 428 && r.body.precisaFator === true, `criar uma cadeira ${como}: 428`, r);
  }
  ok((await retrato("Papeis", "Assentos")) === antes, "nada mudou nos papéis nem nas cadeiras");
  r = await papel(daGeral(agora), novo);
  ok([200, 201].includes(r.status) && Number(await escalar("SELECT COUNT(*) FROM Papeis WHERE Nome = N'Papel Teste 265'")) === 1, "com a confirmação de agora, o papel é criado", r);
  fim("Os dois cargos no Financeiro (#265)");
})().catch((e) => { console.error("ERRO NO ROTEIRO:", e); process.exit(2); });
