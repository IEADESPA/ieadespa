// e2e-200j-financeiro-juntar-fichas.js — JUNTAR FICHAS REPETIDAS com as linhas do FINANCEIRO, contra o SQL Server de verdade (o G2 do portão de
// 10/12/2026: a 2ª mescla do Financeiro com o Membros). O juntar acha as colunas da pessoa pelas chaves estrangeiras do próprio banco
// (shared/juntarFichasDb.js, lerMapa): as tabelas Fin* entram sozinhas (20 colunas em 13 tabelas, em 10/12/2026). Este roteiro prova que entram de verdade e que nada se perde: a pessoa da ficha
// repetida é a tesoureira de Vila Nova e também dizimista, e a ficha que sai (a mais nova) recebeu o bloco, lançou a folha (e é a dizimista dela),
// mandou o repasse e informou um Pix. Depois de juntar, tudo aponta para a ficha que fica; desfazer devolve tudo à que saiu.
// Base: cenario-200 (todas as migrações do Financeiro). O relógio é fixo (relogio.js, a issue #152): o roteiro anda em 15/03/2027, na produção (o
// mês anterior é fevereiro). Com o relógio de verdade, em janeiro de 2027 o anterior seria dezembro de 2026, que a virada recusa.
//   BASE=cenario-200 bash rodar.sh roteiro e2e-200j-financeiro-juntar-fichas.js
// Dados de mentira.
const RELOGIO = require("./relogio");
RELOGIO.fixar(RELOGIO.DEPOIS_DA_VIRADA);
const L = require("./lib");
const { q, escalar, ok, fim, GET, POST, GERAL, LIDER, PIN, API, path, hojeBr, obterPool } = L;
const { chamarRota } = require("./lib-afm");

const R = require(path.join(API, "shared/finLancamentos.js"));
const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));
const HR = require(path.join(API, "FinRepasses/index.js"));
const HM = require(path.join(API, "MeuDizimoDigital/index.js"));

const VILA_NOVA = 2;
const TESOUREIRO_GERAL = 1002;
const FICA = 7920001, SAI = 7920002;   // a mesma pessoa em duas fichas: fica a mais antiga
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const secretaria = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const tesoureiraSai = LIDER(SAI, ["financeiro"], ["Vila Nova E2E"]);
const hoje = hojeBr(), anterior = R.mesAnterior(R.mesDe(hoje));
const diaAnt = (d) => `${anterior.slice(0, 8)}${d}`;
const linha = (folha, tipo, forma, valor, membroId) => ({ folha, referente: "ESTE_MES", tipo, forma, valor, ...(membroId ? { pessoa: { membroId } } : {}) });

const F = (acao, { metodo = "GET", corpo, query } = {}) => chamarRota("FichasRepetidas/index.js", { metodo, token: secretaria, binding: { acao }, corpo: corpo || {}, query: query || {} });
async function informarPix(membroId, valor, pixEm) {
  const ctx = { bindingData: { matricula: String(membroId) }, log: { error() { }, info() { }, warn() { }, verbose() { } } };
  await HM(ctx, { method: "POST", query: {}, body: { valor, pixEm }, headers: { "x-auth-token": PIN(membroId) } });
  return ctx.res || { status: 0, body: null };
}
const existe = async (id) => Number(await escalar(`SELECT COUNT(*) FROM MembroReferencia WHERE MembroId = ${id}`)) === 1;

(async () => {
  console.log(`== hoje (Belém): ${hoje} ==`);
  await obterPool();
  await L.importacaoConcluida();
  // o I3 do portão da #159: o código de hoje lê as tabelas da 207 à 218 (a planilha da Geral olha o mês reaberto); o deploy roda todas as migrações
  // antes do código, então o roteiro também
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236, 237]) await L.aplicarMigracao(n);   // a 219: o caixa (único e das congregações) lê as despesas pagas (#137); a 235: a fixa sai antes de dividir (#217)

  console.log("== as colunas do Financeiro que apontam para a pessoa (as chaves estrangeiras) ==");
  const colunas = await q(`SELECT OBJECT_NAME(fk.parent_object_id) AS t, c.name AS c FROM sys.foreign_keys fk
    JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
    JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
    WHERE fk.referenced_object_id = OBJECT_ID(N'dbo.MembroReferencia') AND OBJECT_NAME(fk.parent_object_id) LIKE N'Fin%' ORDER BY 1, 2`);
  ok(colunas.length >= 20 && new Set(colunas.map((x) => x.t)).size >= 13, `${colunas.length} colunas em ${new Set(colunas.map((x) => x.t)).size} tabelas Fin* com chave para a pessoa`, colunas);
  async function retrato(id) {
    const r = {};
    for (const { t, c } of colunas) { const n = Number(await escalar(`SELECT COUNT(*) FROM dbo.${t} WHERE ${c} = ${id}`)); if (n) r[`${t}.${c}`] = n; }
    return r;
  }

  console.log("== a mesma pessoa em duas fichas (a de 2015 fica; a de 2026 sai) ==");
  const ficha = (id, nome, criado) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, FormaAdmissao, Sexo, EstadoCivil, CriadoEm)
    VALUES (${id}, N'${nome}', ${VILA_NOVA}, N'ATIVO', N'EM_COMUNHAO', '1985-06-20', '2010-04-12', N'BATISMO', N'F', N'CASADO', '${criado}')`);
  await ficha(FICA, "Marta Teste Juntar", "2015-01-10");
  await ficha(SAI, "MARTA TESTE JUNTAR", "2026-03-01");
  await L.naLiderancaDe(SAI, VILA_NOVA);   // a tesoureira de Vila Nova, na ficha que sai

  console.log("== na ficha que sai: o bloco, o lançamento, o repasse e o Pix ==");
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 70.001 a 80.000", r.body);
  ok((await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: diaAnt("01") })).status === 200, "chegaram os blocos");
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: SAI }, data: diaAnt("02") })).status === 200,
    "o 1.401 entregue à tesoureira (a ficha que sai)");
  r = await POST(HL, "salvar", tesoureiraSai, { congregacaoId: VILA_NOVA, dia: diaAnt("05"), linhas: [linha(70051, "DIZIMO", "ESPECIE", "100,00", SAI), linha(70052, "OFERTA_CULTO", "ESPECIE", "30,00")] });
  ok(r.status === 200, "ela lança o próprio dízimo e uma oferta", r.body);
  r = await POST(HR, "mandar", tesoureiraSai, { vaiLevar: "130,00", ultimo: true });
  ok(r.status === 200, "ela manda o último repasse do mês anterior", r.body);
  const idRepasse = Number(await escalar(`SELECT RepasseId FROM FinRepasses WHERE CongregacaoId = ${VILA_NOVA}`));
  ok((await POST(HR, "aceitar", geral, { id: idRepasse, entregue: "130,00" })).status === 200, "a Geral aceita");
  r = await informarPix(SAI, "45,00", `${hoje}T08:30`);
  ok(r.status === 201, "ela informa um Pix na página dela", r.body);
  const antesSai = await retrato(SAI), antesFica = await retrato(FICA);
  ok(Object.keys(antesSai).length >= 6 && Object.keys(antesFica).length === 0, "a ficha que sai está em várias tabelas Fin*; a que fica, em nenhuma", antesSai);

  console.log("== juntar ==");
  const c = await F("comparar", { query: { a: FICA, b: SAI } });
  ok(c.status === 200 && c.body.podeJuntar === true && c.body.fica && c.body.fica.matricula === FICA, "a prévia: pode juntar, fica a mais antiga", c.body && (c.body.bloqueios || c.body.mensagem));
  r = await F("juntar", { metodo: "POST", corpo: { a: FICA, b: SAI, escolhas: {}, versao: c.body.versao } });
  ok(r.status === 200 && r.body.sucesso && r.body.fica === FICA && r.body.sai === SAI, "juntou", r.body);
  const juncaoId = r.body && r.body.juncaoId;
  ok(!(await existe(SAI)), "a ficha que saiu não existe mais");
  const depoisSai = await retrato(SAI), depoisFica = await retrato(FICA);
  ok(Object.keys(depoisSai).length === 0 && JSON.stringify(depoisFica) === JSON.stringify(antesSai),
    "cada linha do Financeiro andou para a ficha que fica, nenhuma se perdeu nem ficou para trás", { antesSai, depoisFica, depoisSai });
  r = await GET(HL, "", geral, { congregacaoId: VILA_NOVA, mes: anterior.slice(0, 7) });
  const l1 = r.body && r.body.linhas && r.body.linhas.find((x) => x.folha === 70051);
  ok(r.status === 200 && l1 && l1.membroId === FICA && l1.membro === "Marta Teste Juntar", "a planilha do mês: o dízimo agora é da ficha que fica, com o nome dela", l1);

  console.log("== desfazer ==");
  r = await F("desfazer", { metodo: "POST", corpo: { juncaoId, motivo: "teste do desfazer com o Financeiro" } });
  ok(r.status === 200 && r.body.sucesso, "desfeito", r.body);
  ok(await existe(SAI), "a ficha que saiu voltou");
  ok(JSON.stringify(await retrato(SAI)) === JSON.stringify(antesSai) && Object.keys(await retrato(FICA)).length === 0,
    "cada linha do Financeiro voltou para a ficha que saiu", { sai: await retrato(SAI), fica: await retrato(FICA) });

  fim("e2e-200j (juntar fichas com as linhas do Financeiro)");
})().catch((e) => { console.error(e); process.exit(1); });
