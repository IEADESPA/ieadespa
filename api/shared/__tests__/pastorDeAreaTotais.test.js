// O pastor de área vê SÓ OS TOTAIS do Financeiro de cada congregação da área dele (#330, decisão do responsável de 30/12/2026): quanto entrou e quanto saiu no mês. Aqui: (1) a migração 517; (2) o módulo do
// perfil que vira a permissão "financeiro_totais"; (3) a rota que só devolve somas; (4) cada rota de detalhe do Financeiro recusa quem só tem os totais, sem ir ao banco. No banco de verdade:
// tools/e2e-localdb/e2e-330-pastor-area-totais.js.
const mockBanco = { pool: null };
jest.mock("../db", () => ({ ...jest.requireActual("../db"), getPool: async () => mockBanco.pool }));
const fs = require("fs");
const path = require("path");
const auth = require("../auth");
const acesso = require("../acessoPeloCargo");
const regras = require("../estrutura");

const API = path.join(__dirname, "..", "..");
const PASTA = path.join(API, "..", "sql", "migrations");
const NOME = fs.readdirSync(PASTA).find((n) => n.startsWith("517_"));
const TEXTO = NOME ? fs.readFileSync(path.join(PASTA, NOME), "utf8") : "";
const VOLTA = (TEXTO.match(/\/\* VOLTA-517([\s\S]*?)VOLTA-517 \*\//) || [])[1] || "";
const CODIGO = TEXTO.replace(/\/\* VOLTA-517[\s\S]*?VOLTA-517 \*\//, "").split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n").replace(/\s+/g, " ").trim();

const PASTOR = { membroId: 81330, nome: "Pastor de Teste", via: "SENHA", nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Liberdade"], permissoes: ["pessoas_ver", "estrutura", "financeiro_totais"] };
let sid = 0, consultas, respostas;
const pedido = (quem, method = "GET", extra = {}) => ({ method, query: {}, body: {}, headers: { "x-auth-token": auth.reassinarSessao({ ...quem, sid: `a330-${++sid}` }) }, ...extra });
const pool = { request: () => { const p = { valores: {}, input: (n, t, v) => { p.valores[n] = v === undefined ? t : v; return p; },
  query: async (q) => { consultas.push({ q, valores: p.valores }); const r = respostas.find(([re]) => re.test(q)); return r ? r[1](p.valores) : { recordset: [], recordsets: [[], [], []] }; } }; return p; } };
async function chamar(rota, req, bindingData = {}) {
  const ctx = { bindingData, log: Object.assign(() => {}, { error: () => {}, warn: () => {} }) };
  await require(`../../${rota}`)(ctx, req);
  return ctx.res;
}
beforeEach(() => { consultas = []; respostas = []; mockBanco.pool = pool; });

describe("migração 517: o Pastor de área vê os totais do Financeiro da área", () => {
  test("existe, e o nome do módulo cabe na coluna (NVARCHAR(12), a 430)", () => {
    expect(NOME).toBe("517_pastor_de_area_totais_do_financeiro.sql");
    expect("fin_totais".length).toBeLessThanOrEqual(12);
  });
  test("a CHECK cresce e a marca entra uma vez só, na mesma transação", () => {
    expect(CODIGO).toMatch(/AND NOT EXISTS \(SELECT 1 FROM sys\.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID\(N'dbo\.EstruturaPerfis'\) AND definition LIKE N'%fin_totais%'\) BEGIN/);
    const bloco = CODIGO.slice(CODIGO.indexOf("BEGIN TRANSACTION;"), CODIGO.indexOf("COMMIT TRANSACTION;"));
    expect(bloco).toContain("CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura', N'despesas', N'despesas_ver', N'fin_totais'))");
    expect(bloco).toContain("c.Nivel = N'AREA' AND c.Nome = N'Pastor de área'");
    expect(CODIGO.replace(bloco, "")).not.toContain("INSERT");
  });
  test("o que a Geral já marcou fica, e nenhum outro cargo muda", () => {
    expect(CODIGO).not.toMatch(/\bDELETE\b|\bUPDATE\b|DROP TABLE|Dirigente|Secretário|Tesoureiro/);
    expect(CODIGO).toContain("p.Modulo IN (N'financeiro', N'fin_totais')");
  });
  test("a volta tira o módulo novo e devolve a CHECK da 507", () => {
    expect(VOLTA).toContain("DELETE FROM dbo.EstruturaPerfis WHERE Modulo = N'fin_totais'");
    expect(VOLTA).toContain("CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura', N'despesas', N'despesas_ver'))");
  });
});

describe("o módulo 'fin_totais' do perfil", () => {
  test("vira 'financeiro_totais'; com o Financeiro inteiro junto, fica o inteiro", () => {
    expect(acesso.permissoesDosModulos(["fin_totais", "membros", "estrutura"], true)).toEqual(["pessoas_ver", "estrutura", "financeiro_totais"]);
    expect(acesso.permissoesDosModulos(["fin_totais", "financeiro"])).toEqual(["financeiro"]);
  });
  test("nas telas do cargo (o meu acesso, quem saiu) é o Financeiro", () => {
    expect(regras.moduloDaTela("fin_totais")).toBe("financeiro");
    expect(regras.moduloDaTela("membros")).toBe("membros");
    const f = require("../estruturaVariosCargos").fontesDasLinhas([{ MembroId: 1, MandatoId: 9, EscopoTipo: "AREA", EscopoId: 4, Area: "Área 4", Cargo: "Pastor de área", Posicoes: 1, Posicao: 1, Ordem: 10, Modulo: "fin_totais" }]);
    expect(f.get(1)[0].modulos).toEqual(["financeiro"]);
    const { aviso } = require("../estruturaVago").cargoQueAcabou({ cargo: "Pastor de área", posicoes: 1, posicao: 1, escopoTipo: "AREA", lugar: "Área 4", encerradoEm: "2027-01-05",
      motivo: "DISCIPLINA", modulos: ["fin_totais"] }, "2027-01-06");
    expect(aviso.texto).toContain("O Financeiro da Área 4 saiu do seu menu.");
  });
  test("os totais não valem como o Financeiro, nem o Financeiro só para ver, nem as despesas, nem a tesouraria dos departamentos: em nenhum método", () => {
    for (const metodo of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]) for (const p of ["financeiro", "financeiro_ver", "despesas", "despesas_ver", "tesouraria_departamental", "conselho_fiscal"]) {
      const ctx = {};
      expect(auth.exigirPermissao(pedido(PASTOR, metodo), ctx, p)).toBeNull();
      expect(ctx.res.status).toBe(403);
    }
  });
});

describe("a rota dos totais (financeiro/totais-area)", () => {
  const CONGS = [/FROM Congregacoes c LEFT JOIN Areas a/, () => ({ recordset: [{ CongregacaoId: 2, Nome: "Vila Nova", Numero: 2, Area: "Área 2" }, { CongregacaoId: 31, Nome: "Liberdade", Numero: 31, Area: "Área 2" }] })];
  const IDS = [/^\s*SELECT CongregacaoId, Nome FROM Congregacoes\s*$/, () => ({ recordset: [{ CongregacaoId: 2, Nome: "Vila Nova" }, { CongregacaoId: 31, Nome: "Liberdade" }, { CongregacaoId: 7, Nome: "Outra Área" }] })];
  const SOMAS = [/FinLancamentos/, () => ({ recordsets: [[{ CongregacaoId: 2, Valor: 1500 }], [{ CongregacaoId: 2, Valor: 400.1 }, { CongregacaoId: 31, Valor: 0.2 }], [{ Desde: new Date("2027-01-01T00:00:00Z") }]] })];
  const MANDATOS = [/SELECT MandatoId, EscopoId FROM EstruturaMandatos/, () => ({ recordset: [{ MandatoId: 901, EscopoId: 4 }] })];
  const HISTORIA = (linhas) => [/VinculoCongregacaoArea/, () => ({ recordset: linhas })];
  beforeEach(() => { respostas = [IDS, CONGS, SOMAS]; });

  test("cada congregação da área com o que entrou e o que saiu, na ordem do número, e o total da área; nada mais na resposta", async () => {
    const r = await chamar("FinTotaisArea", pedido(PASTOR, "GET", { query: { mes: "2027-01" } }));
    expect(r.status).toBe(200);
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(Object.keys(r.body).sort()).toEqual(["area", "congregacoes", "desde", "hoje", "mes", "sucesso", "total"]);
    expect(r.body).toMatchObject({ sucesso: true, mes: "2027-01-01", desde: "2027-01-01", area: "Área 2", total: { entrou: 150000, saiu: 40030 } });
    expect(r.body.congregacoes).toEqual([{ nome: "Vila Nova", numero: 2, entrou: 150000, saiu: 40010 }, { nome: "Liberdade", numero: 31, entrou: 0, saiu: 20 }]);
    const somas = consultas.find((c) => /FinLancamentos/.test(c.q));
    expect(JSON.parse(somas.valores.ids)).toEqual([2, 31]);
    // a consulta só soma: nenhum nome, nenhum membro, nenhuma folha, nenhuma contagem nem divisão por tipo
    expect(somas.q).not.toMatch(/MembroId|NomeDigitado|Folha|COUNT|Tipo|Forma|Detalhe/);
  });
  test("congregações de duas áreas: sem o nome de uma área só", async () => {
    respostas = [IDS, [CONGS[0], () => ({ recordset: [{ CongregacaoId: 2, Nome: "Vila Nova", Numero: 2, Area: "Área 2" }, { CongregacaoId: 31, Nome: "Liberdade", Numero: 31, Area: "Área 4" }] })], SOMAS];
    expect((await chamar("FinTotaisArea", pedido(PASTOR))).body.area).toBeNull();
  });
  test("sem congregação no alcance: a lista vazia, sem somar nada", async () => {
    const r = await chamar("FinTotaisArea", pedido({ ...PASTOR, escopoCongregacoes: [] }));
    expect(r.body).toMatchObject({ sucesso: true, congregacoes: [], total: { entrou: 0, saiu: 0 } });
    expect(consultas.some((c) => /FinLancamentos/.test(c.q))).toBe(false);
  });
  test("o alcance é o do cargo que dá os totais, e não o de outro cargo da pessoa", async () => {
    const dois = { ...PASTOR, concessoes: [{ origem: "CARGO", permissoes: ["financeiro_totais"], nivel: "AREA", escopoCongregacoes: ["Vila Nova"], escopoExtensaoNome: null, departamentoId: null },
      { origem: "CARGO", permissoes: ["pessoas"], nivel: "CONGREGACAO", escopoCongregacoes: ["Outra Área"], escopoExtensaoNome: null, departamentoId: null }] };
    await chamar("FinTotaisArea", pedido(dois));
    expect(JSON.parse(consultas.find((c) => /FROM Congregacoes c LEFT JOIN Areas a/.test(c.q)).valores.escopoCongIds)).toEqual([2]);
  });
  test("o mês que não vale (lixo, futuro, injeção, lista): 422 sem ir ao banco", async () => {
    for (const mes of ["2026-13", "x", "2099-01", "2026-12' OR 1=1", ["2027-01"], "2026-12", "2026-01", "2019-12"]) {
      const r = await chamar("FinTotaisArea", pedido(PASTOR, "GET", { query: { mes } }));
      expect([mes, r.status]).toEqual([mes, 422]);
    }
    expect(consultas).toEqual([]);
  });
  test("antes de 01/01/2027, abre em janeiro (nada de 2026 entra no sistema)", async () => {
    jest.useFakeTimers({ now: new Date("2026-12-31T15:00:00Z"), doNotFake: ["nextTick", "setImmediate", "setTimeout", "setInterval"] });
    try {
      const r = await chamar("FinTotaisArea", pedido(PASTOR));
      expect(r.body).toMatchObject({ mes: "2027-01-01", desde: "2027-01-01", hoje: "2027-01-01" });
    } finally { jest.useRealTimers(); }
  });
  describe("o cargo de área vê pela história da área", () => {
    const DO_CARGO = { ...PASTOR, concessoes: [{ origem: "CARGO", mandatoId: 901, permissoes: ["financeiro_totais"], nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Liberdade"], escopoExtensaoNome: null, departamentoId: null },
      { origem: "CARGO", mandatoId: 902, permissoes: ["pessoas"], nivel: "AREA", escopoCongregacoes: ["Outra Área"], escopoExtensaoNome: null, departamentoId: null }] };
    const linha = (id, nome, numero, funcionava, daArea = 1) => ({ CongregacaoId: id, Nome: nome, Numero: numero, Area: daArea ? "Área 2" : "Área 4", DaArea: daArea, Funcionava: funcionava });
    const ABERTAS = [linha(2, "Vila Nova", 2, 1), linha(31, "Liberdade", 31, 1)];
    const comSomas = (entradas) => { SOMAS_DELA[1] = () => ({ recordsets: [entradas, [], [{ Desde: null }]] }); };
    const SOMAS_DELA = [/FinLancamentos/, null];
    const nomes = (r) => r.body.congregacoes.map((c) => c.nome);
    test("no mês em que ainda funcionava aparece, na ordem do número e no total, mesmo sem movimento", async () => {
      comSomas([{ CongregacaoId: 2, Valor: 1000 }, { CongregacaoId: 9, Valor: 200 }]);
      respostas = [MANDATOS, HISTORIA([...ABERTAS, linha(9, "Monte Sião", 12, 1), linha(10, "Betel", 40, 1)]), IDS, CONGS, SOMAS_DELA];
      const r = await chamar("FinTotaisArea", pedido(DO_CARGO, "GET", { query: { mes: "2027-01" } }));
      expect(nomes(r)).toEqual(["Vila Nova", "Monte Sião", "Liberdade", "Betel"]);
      expect(r.body.total).toEqual({ entrou: 120000, saiu: 0 });
      expect(Object.keys(r.body.congregacoes[1]).sort()).toEqual(["entrou", "nome", "numero", "saiu"]);
    });
    test("no mês depois do fechamento, só se ainda teve movimento nele (o total nunca perde dinheiro)", async () => {
      comSomas([{ CongregacaoId: 9, Valor: 50 }]);
      respostas = [MANDATOS, HISTORIA([...ABERTAS, linha(9, "Monte Sião", 12, 0), linha(10, "Betel", 40, 0)]), IDS, CONGS, SOMAS_DELA];
      const r = await chamar("FinTotaisArea", pedido(DO_CARGO, "GET", { query: { mes: "2027-01" } }));
      expect(nomes(r)).toEqual(["Vila Nova", "Monte Sião", "Liberdade"]);
    });
    test("a que neste mês era de outra área não aparece, nem com movimento; o primeiro mês da lista ainda conta com ela", async () => {
      comSomas([{ CongregacaoId: 2, Valor: 1000 }, { CongregacaoId: 9, Valor: 643.27 }]);
      respostas = [MANDATOS, HISTORIA([...ABERTAS, linha(9, "Monte Sião", 12, 1, 0)]), IDS, CONGS, SOMAS_DELA];
      const r = await chamar("FinTotaisArea", pedido(DO_CARGO, "GET", { query: { mes: "2027-01" } }));
      expect(nomes(r)).toEqual(["Vila Nova", "Liberdade"]);
      expect(r.body).toMatchObject({ area: "Área 2", total: { entrou: 100000, saiu: 0 } });
      expect(JSON.parse(consultas.find((x) => /FinLancamentos/.test(x.q)).valores.ids)).toEqual([2, 31, 9]);
    });
    test("só as da área do cargo que dá os totais, pelo período do mês, e não pelo alcance de hoje da sessão", async () => {
      respostas = [MANDATOS, HISTORIA(ABERTAS), IDS, CONGS, SOMAS];
      await chamar("FinTotaisArea", pedido(DO_CARGO, "GET", { query: { mes: "2027-01" } }));
      expect(JSON.parse(consultas.find((x) => MANDATOS[0].test(x.q)).valores.mandatos)).toEqual([901]);
      const c = consultas.find((x) => /VinculoCongregacaoArea/.test(x.q));
      expect(JSON.parse(c.valores.areas)).toEqual([4]);
      expect([c.valores.mes, c.valores.seg]).toEqual(["2027-01-01", "2027-02-01"]);
      expect(consultas.some((x) => CONGS[0].test(x.q))).toBe(false);
    });
    test("com outro cargo que também dá os totais, as abertas do alcance dele entram uma vez só", async () => {
      const dois = { ...DO_CARGO, concessoes: [DO_CARGO.concessoes[0], { ...DO_CARGO.concessoes[0], mandatoId: 903, nivel: "CONGREGACAO", escopoCongregacoes: ["Liberdade", "Outra Área"] }] };
      const doOutro = [CONGS[0], () => ({ recordset: [{ CongregacaoId: 31, Nome: "Liberdade", Numero: 31, Area: "Área 2" }, { CongregacaoId: 7, Nome: "Outra Área", Numero: 7, Area: "Área 4" }] })];
      respostas = [MANDATOS, HISTORIA(ABERTAS), IDS, doOutro, SOMAS];
      const r = await chamar("FinTotaisArea", pedido(dois, "GET", { query: { mes: "2027-01" } }));
      expect(nomes(r)).toEqual(["Vila Nova", "Outra Área", "Liberdade"]);
      expect(JSON.parse(consultas.find((x) => CONGS[0].test(x.q)).valores.escopoCongIds)).toEqual([31, 7]);
    });
  });
  test("quem não tem os totais não abre, nem com o Financeiro da congregação; sem sessão é 401; gravar não existe", async () => {
    for (const permissoes of [["pessoas_ver", "estrutura"], ["financeiro"], ["despesas"], []]) expect((await chamar("FinTotaisArea", pedido({ ...PASTOR, permissoes }))).status).toBe(403);
    expect((await chamar("FinTotaisArea", { method: "GET", headers: {}, query: {} })).status).toBe(401);
    expect(consultas).toEqual([]);
    const f = JSON.parse(fs.readFileSync(path.join(API, "FinTotaisArea", "function.json"), "utf8"));
    expect(f.scriptFile).toBe("../shared/entrada.js");
    expect(f.bindings[0]).toMatchObject({ methods: ["get"], route: "financeiro/totais-area" });
  });
});

// cada rota do Financeiro novo e as antigas de dinheiro, em cada método que ela tem, com as ações mais comuns
describe("as rotas de detalhe recusam quem só tem os totais, sem ir ao banco", () => {
  const ROTAS = fs.readdirSync(API).filter((d) => d !== "FinTotaisArea" && fs.existsSync(path.join(API, d, "function.json")) && (/^Fin[A-Z]/.test(d)
    || /exigir(?:Permissao|Geral)\(req, context, "(?:financeiro|tesouraria_departamental)"\)/.test(fs.readFileSync(path.join(API, d, "index.js"), "utf8"))));
  test("a lista das rotas não encolheu", () => { expect(ROTAS.filter((d) => /^Fin/.test(d)).length).toBeGreaterThanOrEqual(15); expect(ROTAS.length).toBeGreaterThan(40); });
  test.each(ROTAS)("%s", async (d) => {
    const fonte = fs.readFileSync(path.join(API, d, "index.js"), "utf8");
    const http = JSON.parse(fs.readFileSync(path.join(API, d, "function.json"), "utf8")).bindings.find((b) => b.type === "httpTrigger");
    const acoes = [undefined, ...new Set([...fonte.matchAll(/(?:acao|recurso)\s*===\s*"([a-z-]+)"/g), ...fonte.matchAll(/\["([a-z-]+)",\s*"(?:GET|POST)"\]/g)].map((m) => m[1]))];
    for (const metodo of http.methods.map((m) => m.toUpperCase())) for (const acao of acoes) {
      const r = await chamar(d, pedido(PASTOR, metodo, { query: { congregacaoId: "2", mes: "2026-12", id: "5" }, body: { congregacaoId: 2, id: 5 } }), { acao, recurso: acao, id: "5" });
      expect([metodo, acao, r && r.status]).toEqual([metodo, acao, 403]);
    }
    expect(consultas).toEqual([]);
  });
});
