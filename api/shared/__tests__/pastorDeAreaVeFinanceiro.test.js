// O pastor de área VÊ o Financeiro das congregações da área dele, sem lançar (#330, decisão do responsável de 30/12/2026). Aqui: (1) a migração 510 (o
// módulo novo do perfil, "financas_ver", e as marcas do Pastor de área, uma vez só); (2) o módulo que vira a chave "financeiro_ver"; (3) a chave num
// pedido de leitura e num que grava; (4) as leituras que não têm congregação no pedido. A prova no banco e no navegador: o e2e-330 (tools/e2e-localdb).
const mockBanco = { pool: null };
jest.mock("../db", () => ({ ...jest.requireActual("../db"), getPool: async () => mockBanco.pool }));
jest.mock("../storage", () => ({ ...jest.requireActual("../storage"), urlDocumentoComSas: (u) => `sas:${u}` }));
const fs = require("fs");
const path = require("path");
const auth = require("../auth");
const a = require("../acessoPeloCargo");
const regras = require("../estrutura");

const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
const NOME = fs.readdirSync(PASTA).find((n) => n.startsWith("510_"));
const TEXTO = NOME ? fs.readFileSync(path.join(PASTA, NOME), "utf8") : "";
const VOLTA = (TEXTO.match(/\/\* VOLTA-510([\s\S]*?)VOLTA-510 \*\//) || [])[1] || "";
const CODIGO = TEXTO.replace(/\/\* VOLTA-510[\s\S]*?VOLTA-510 \*\//, "").split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n").replace(/\s+/g, " ").trim();

describe("migração 510: o Pastor de área vê o Financeiro da área", () => {
  test("existe, na faixa das permissões, e o nome do módulo cabe na coluna (NVARCHAR(12), a 430)", () => {
    expect(NOME).toBe("510_pastor_de_area_ve_o_financeiro.sql");
    expect("financas_ver".length).toBeLessThanOrEqual(12);
  });
  test("a CHECK cresce só quando ainda não tem o 'financas_ver', numa transação, e as marcas entram só nessa vez", () => {
    expect(CODIGO).toMatch(/AND NOT EXISTS \(SELECT 1 FROM sys\.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID\(N'dbo\.EstruturaPerfis'\) AND definition LIKE N'%financas_ver%'\) BEGIN/);
    const bloco = CODIGO.slice(CODIGO.indexOf("BEGIN TRANSACTION;"), CODIGO.indexOf("COMMIT TRANSACTION;"));
    expect(bloco).toContain("CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura', N'despesas', N'despesas_ver', N'financas_ver'))");
    expect(bloco).toContain("c.Nivel = N'AREA' AND c.Nome = N'Pastor de área'");
    expect(CODIGO.replace(bloco, "")).not.toContain("INSERT");
  });
  test("o que a Geral já marcou no cargo fica: nada se apaga, e quem já tem o módulo (inteiro ou só ver) não ganha outro", () => {
    expect(CODIGO).not.toMatch(/\bDELETE\b|\bUPDATE\b|DROP TABLE/);
    expect(CODIGO).toContain("p.Modulo IN (N'financeiro', N'financas_ver')");
    expect(CODIGO).toContain("p.Modulo IN (N'despesas', N'despesas_ver')");
  });
  test("nenhum outro cargo muda (o dirigente e a secretária seguem só com as Saídas)", () => {
    expect(CODIGO).not.toMatch(/Dirigente|Secretário|Tesoureiro|GERAL|CONGREGACAO/);
  });
  test("a volta tira o módulo novo e devolve a CHECK da 507", () => {
    expect(VOLTA).toContain("DELETE FROM dbo.EstruturaPerfis WHERE Modulo = N'financas_ver'");
    expect(VOLTA).toContain("CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura', N'despesas', N'despesas_ver'))");
  });
});

describe("o módulo 'financas_ver' do perfil", () => {
  test("vira 'financeiro_ver'; com o Financeiro inteiro junto (a tela não deixa), fica o inteiro", () => {
    expect(a.permissoesDosModulos(["financas_ver", "membros", "estrutura", "despesas_ver"], true)).toEqual(["pessoas_ver", "estrutura", "financeiro_ver", "despesas_ver"]);
    expect(a.permissoesDosModulos(["financas_ver", "financeiro"])).toEqual(["financeiro"]);
  });
  test("nas telas do cargo (o meu acesso, quem saiu) é o Financeiro", () => {
    expect(regras.moduloDaTela("financas_ver")).toBe("financeiro");
    expect(regras.moduloDaTela("membros")).toBe("membros");
    const v = require("../estruturaVariosCargos");
    const f = v.fontesDasLinhas([{ MembroId: 1, MandatoId: 9, EscopoTipo: "AREA", EscopoId: 4, Area: "Área 4", Cargo: "Pastor de área", Posicoes: 1, Posicao: 1, Ordem: 10, Modulo: "financas_ver" }]);
    expect(f.get(1)[0].modulos).toEqual(["financeiro"]);
    const { aviso } = require("../estruturaVago").cargoQueAcabou({ cargo: "Pastor de área", posicoes: 1, posicao: 1, escopoTipo: "AREA", lugar: "Área 4", encerradoEm: "2027-01-05",
      motivo: "DISCIPLINA", modulos: ["financas_ver"] }, "2027-01-06");
    expect(aviso.texto).toContain("O Financeiro da Área 4 saiu do seu menu.");
  });
});

// ---------- as rotas, com o banco de mentira ----------
const AREA1 = ["Vila Nova", "Liberdade"];
const PASTOR = { membroId: 81330, nome: "Pastor de Teste", via: "SENHA", nivel: "AREA", escopoCongregacoes: AREA1, permissoes: ["pessoas_ver", "estrutura", "financeiro_ver", "despesas_ver"] };
const TES_LOCAL = { ...PASTOR, membroId: 81331, nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["financeiro"] };
const GERAL = { ...PASTOR, membroId: 81332, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro_ver"] };
let sid = 0;
const pedido = (pessoa, method, extra = {}) => ({ method, query: {}, body: {}, headers: { "x-auth-token": auth.reassinarSessao({ ...pessoa, sid: `a330-${++sid}` }) }, ...extra });

describe("as leituras da tesouraria no alcance de quem pede (#330)", () => {
  let consultas, respostas;
  const pool = { request: () => { const p = { valores: {}, input: (n, _t, v) => { p.valores[n] = v === undefined ? _t : v; return p; },
    query: async (q) => { consultas.push(q); const r = respostas.find(([re]) => re.test(q)); return { recordset: r ? (typeof r[1] === "function" ? r[1](p.valores) : r[1]) : [] }; } }; return p; } };
  async function chamar(nome, req, dados = {}) {
    const ctx = { bindingData: dados, log: Object.assign(() => {}, { error: () => {}, warn: () => {} }) };
    await require(`../../${nome}`)(ctx, req);
    return ctx.res;
  }
  beforeEach(() => { consultas = []; respostas = []; mockBanco.pool = pool; });

  const CONGS = [/SELECT Nome FROM Congregacoes WHERE CongregacaoId = @id/, (v) => ({ 1: [{ Nome: "Vila Nova" }], 7: [{ Nome: "Fora da Área" }] })[v.id] || []];
  test.each([["o pastor de área", PASTOR], ["o tesoureiro da congregação", TES_LOCAL]])("a conciliação por congregação: %s lê a dele; a de fora e a que não existe têm a mesma recusa, sem ler nada", async (_n, quem) => {
    respostas = [CONGS, [/FROM ConciliacoesTesouraria/, [{ conciliacaoId: 5, valorTotal: 10, comprovanteUrl: "x" }]]];
    const q = (id) => pedido(quem, "GET", { query: { congregacaoId: String(id), mesReferencia: "2026-12" } });
    expect((await chamar("ConciliarPixTesouraria", q(1))).body).toHaveLength(1);
    consultas = [];
    const fora = await chamar("ConciliarPixTesouraria", q(7)), nada = await chamar("ConciliarPixTesouraria", q(99)), lixo = await chamar("ConciliarPixTesouraria", q("1e1"));
    expect(fora.status).toBe(403);
    expect(nada).toEqual(fora);
    expect(lixo).toEqual(fora);
    expect(consultas.some((c) => /ConciliacoesTesouraria/.test(c))).toBe(false);
  });

  const RECEITAS = [/FROM ReceitasAcessorias/, [{ Valor: 100, bemDescricao: "Salão da área", congregacaoNome: "Vila Nova", SaidaId: null }, { Valor: 900, bemDescricao: "Salão de fora", congregacaoNome: "Fora da Área", SaidaId: 3 },
    { Valor: 50, bemDescricao: "Sede", congregacaoNome: null, SaidaId: null }]];
  test("o relatório de origem e destino soma só as congregações de quem pede; a Geral vê todas", async () => {
    respostas = [RECEITAS];
    const ver = async (quem) => (await chamar("GestaoReceitasAcessorias", pedido(quem, "GET"), { recurso: "relatorio-origem-destino" })).body.map((g) => g.origemDestino);
    expect(await ver(PASTOR)).toEqual(["Salão da área"]);
    expect(await ver(GERAL)).toEqual(["Salão da área", "Salão de fora", "Sede"]);
  });

  test("a tesouraria dos departamentos: o só ver do Financeiro vale na Geral; o da área não abre departamento nenhum", async () => {
    respostas = [[/AS chave FROM RelatoriosDepartamentais/, [{ chave: null }]]];
    const pede = (quem, acao) => chamar("GestaoTesourariaDepartamental", pedido(quem, "GET", { query: { departamentoId: "3", mes: "12", ano: "2026" } }), { acao });
    for (const acao of [undefined, "perfil", "despesas"]) {
      consultas = [];
      expect((await pede(PASTOR, acao)).status).toBe(403);
      expect(consultas).toEqual([]);
      expect((await pede(GERAL, acao)).status).toBe(200);
    }
    // o líder do departamento continua no dele, e só nele, mesmo sendo também o pastor de área
    const lider = { ...PASTOR, concessoes: [{ origem: "PROPRIA", permissoes: ["tesouraria_departamental"], nivel: "DEPARTAMENTO", escopoCongregacoes: "TODAS", escopoExtensaoNome: null, departamentoId: 3 },
      { origem: "CARGO", permissoes: PASTOR.permissoes, nivel: "AREA", escopoCongregacoes: AREA1, escopoExtensaoNome: null, departamentoId: null }] };
    expect((await pede(lider, "despesas")).status).toBe(200);
    const outro = await chamar("GestaoTesourariaDepartamental", pedido(lider, "GET", { query: { departamentoId: "4", mes: "12", ano: "2026" } }), { acao: "despesas" });
    expect(outro.status).toBe(403);
  });
});
