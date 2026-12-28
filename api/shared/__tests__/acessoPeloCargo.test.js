// FASE 10, módulo 3 (Estrutura), F5 — O ACESSO PELO CARGO (r35-perfis; as decisões dele de 25/11 e 03/12): o cargo vigente, com o termo de posse aceito
// e 90 dias de membro (desde a admissão), dá UMA concessão por mandato, no nível do cargo, com os módulos do perfil do cargo (r36: membros, financeiro,
// estrutura). Várias por pessoa, sem uma alargar a outra; o cargo da Geral fica pela Lideranca (não tem termo).
const a = require("../acessoPeloCargo");

const HOJE = "2027-03-10";
// uma linha da consulta: um mandato × um módulo do perfil do cargo
const linha = (x = {}) => ({ MandatoId: 1, EscopoTipo: "CONGREGACAO", EscopoId: 7, Inicio: "2027-01-01", Fim: "2027-12-31", Posicao: 1, Cargo: "Secretário",
  Posicoes: 2, Nivel: "CONGREGACAO", Ordem: 30, DataAdmissao: "2019-05-03", Lugar: "Vila Nova", AceitoEm: "2027-01-05T18:20:00", Modulo: "membros", ...x });

describe("os módulos do perfil viram as chaves de acesso de hoje", () => {
  test("membros → pessoas, financeiro → financeiro, estrutura → estrutura; na ordem fixa, sem repetir", () => {
    expect(a.permissoesDosModulos(["estrutura", "membros"])).toEqual(["pessoas", "estrutura"]);
    expect(a.permissoesDosModulos(["financeiro", "financeiro"])).toEqual(["financeiro"]);
    expect(a.permissoesDosModulos([])).toEqual([]);
  });
  test("módulo desconhecido não vira chave nenhuma (falha fechada)", () => {
    expect(a.permissoesDosModulos(["permissoes", "assembleia", "membros"])).toEqual(["pessoas"]);
  });
});

describe("o mandato que vale hoje", () => {
  test("junta as linhas do mesmo mandato (um módulo por linha)", () => {
    const m = a.mandatosQueValem([linha(), linha({ Modulo: "estrutura" }), linha({ MandatoId: 2, Cargo: "Tesoureiro", Posicao: 2, Modulo: "financeiro" })], HOJE);
    expect(m).toHaveLength(2);
    expect(m[0]).toMatchObject({ mandatoId: 1, escopoTipo: "CONGREGACAO", escopoId: 7, fim: "2027-12-31", rotulo: "1º secretário", lugar: "Vila Nova",
      permissoes: ["pessoas", "estrutura"] });
    expect(m[1]).toMatchObject({ mandatoId: 2, rotulo: "2º tesoureiro", permissoes: ["financeiro"] });
  });
  test("sem o termo aceito, não vale", () => {
    expect(a.mandatosQueValem([linha({ AceitoEm: null })], HOJE)).toEqual([]);
  });
  test("antes do início, depois do fim ou encerrado, não vale", () => {
    expect(a.mandatosQueValem([linha({ Inicio: "2027-03-11" })], HOJE)).toEqual([]);
    expect(a.mandatosQueValem([linha({ Inicio: "2026-01-01", Fim: "2026-12-31" })], HOJE)).toEqual([]);
    expect(a.mandatosQueValem([linha({ EncerradoEm: "2027-02-01" })], HOJE)).toEqual([]);
    expect(a.mandatosQueValem([linha({ Inicio: HOJE, Fim: HOJE })], HOJE)).toHaveLength(1);
  });
  test("menos de 90 dias de membro (desde a admissão), não vale; sem a data de admissão, não trava (como na posse)", () => {
    expect(a.mandatosQueValem([linha({ DataAdmissao: "2027-01-01" })], HOJE)).toEqual([]);
    expect(a.mandatosQueValem([linha({ DataAdmissao: "2026-12-10" })], HOJE)).toHaveLength(1);    // 90 dias certos
    expect(a.mandatosQueValem([linha({ DataAdmissao: null })], HOJE)).toHaveLength(1);
  });
  test("o cargo da Geral não dá acesso por aqui (segue pela Lideranca); o perfil sem módulo, também não", () => {
    expect(a.mandatosQueValem([linha({ EscopoTipo: "GLOBAL", EscopoId: null, Nivel: "GERAL", Cargo: "Tesoureiro Geral", Posicoes: 1 })], HOJE)).toEqual([]);
    expect(a.mandatosQueValem([linha({ Modulo: null })], HOJE)).toEqual([]);
    expect(a.mandatosQueValem([linha({ Modulo: "permissoes" })], HOJE)).toEqual([]);
  });
  test("o lugar da área e o rótulo de cargo de uma posição só", () => {
    const [m] = a.mandatosQueValem([linha({ EscopoTipo: "AREA", EscopoId: 2, Nivel: "AREA", Cargo: "Pastor de área", Posicoes: 1, Lugar: "Área 2" })], HOJE);
    expect(m).toMatchObject({ escopoTipo: "AREA", rotulo: "Pastor de área", lugar: "Área 2" });
  });
});

describe("a concessão de cada mandato", () => {
  test("origem CARGO, até o fim do mandato, o nível do lugar e o escopo dele, sem extensão nem departamento", () => {
    const [m] = a.mandatosQueValem([linha(), linha({ Modulo: "estrutura" })], HOJE);
    expect(a.concessaoDoMandato(m, ["Vila Nova"])).toEqual({ origem: "CARGO", mandatoId: 1, ate: "2027-12-31", permissoes: ["pessoas", "estrutura"],
      nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], escopoExtensaoNome: null, departamentoId: null });
  });
  test("o escopo vazio fica vazio (o lugar que não resolve não vira a igreja toda)", () => {
    const [m] = a.mandatosQueValem([linha()], HOJE);
    expect(a.concessaoDoMandato(m, []).escopoCongregacoes).toEqual([]);
    expect(a.concessaoDoMandato(m, "TODAS").escopoCongregacoes).toEqual([]);
  });
});

describe("o nome do cargo na sessão (o 'tipo'): o de maior alcance primeiro", () => {
  test("a área vem antes da congregação; na mesma, a ordem do cargo", () => {
    const ms = a.mandatosQueValem([linha({ MandatoId: 3, Cargo: "Tesoureiro", Ordem: 40, Modulo: "financeiro" }),
      linha({ MandatoId: 4, EscopoTipo: "AREA", EscopoId: 2, Nivel: "AREA", Cargo: "Secretário da área", Posicoes: 1, Ordem: 20, Lugar: "Área 2" })], HOJE);
    expect(a.tipoDaSessao(ms)).toBe("Secretário da área · Área 2");
    expect(a.nivelMaior(ms)).toBe("AREA");
  });
});

describe("o acesso que o aceite liga (a resposta do aceite: 'o seu acesso de … já vale')", () => {
  test("vale hoje", () => {
    expect(a.acessoDoAceite([linha(), linha({ Modulo: "estrutura" })], HOJE)).toEqual({ vale: true, rotulo: "1º secretário", aPartirDe: null });
  });
  test("o mandato do ano que vem (a virada): vale a partir do início", () => {
    expect(a.acessoDoAceite([linha({ Inicio: "2028-01-01", Fim: "2028-12-31" })], HOJE)).toEqual({ vale: false, rotulo: "1º secretário", aPartirDe: "2028-01-01" });
  });
  test("sem os 90 dias: vale a partir do dia em que completa", () => {
    expect(a.acessoDoAceite([linha({ DataAdmissao: "2027-01-01" })], HOJE)).toEqual({ vale: false, rotulo: "1º secretário", aPartirDe: "2027-04-01" });
  });
  test("o cargo da Geral, o perfil vazio ou nada lido: nenhum acesso pelo cargo", () => {
    expect(a.acessoDoAceite([linha({ EscopoTipo: "GLOBAL", EscopoId: null, Nivel: "GERAL", Cargo: "Presidente", Posicoes: 1 })], HOJE)).toBeNull();
    expect(a.acessoDoAceite([linha({ Modulo: null })], HOJE)).toBeNull();
    expect(a.acessoDoAceite([], HOJE)).toBeNull();
  });
});

describe("a leitura no banco", () => {
  function poolCom(linhas, escopos = {}) {
    const consultas = [];
    return {
      consultas,
      request() {
        const p = {};
        return {
          input(n, _t, v) { p[n] = v; return this; },
          async query(q) {
            consultas.push({ q, p: { ...p } });
            if (/FROM EstruturaMandatos/.test(q)) return { recordset: linhas };
            if (/FROM Congregacoes WHERE CongregacaoId = @id/.test(q)) return { recordset: (escopos[`C${p.id}`] || []).map((Nome) => ({ Nome })) };
            if (/FROM Congregacoes WHERE AreaId = @id/.test(q)) return { recordset: (escopos[`A${p.id}`] || []).map((Nome) => ({ Nome })) };
            return { recordset: [] };
          }
        };
      }
    };
  }
  test("as concessões da pessoa, uma por mandato, com o escopo de cada lugar", async () => {
    const pool = poolCom([linha(), linha({ Modulo: "estrutura" }), linha({ MandatoId: 9, EscopoTipo: "AREA", EscopoId: 2, Nivel: "AREA", Cargo: "Tesoureiro da área",
      Posicoes: 1, Lugar: "Área 2", Modulo: "financeiro" })], { C7: ["Vila Nova"], A2: ["Vila Nova", "Monte Sião"] });
    const r = await a.lerAcessoDoCargo(pool, 50, HOJE);
    expect(r.concessoes).toEqual([
      { origem: "CARGO", mandatoId: 1, ate: "2027-12-31", permissoes: ["pessoas", "estrutura"], nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], escopoExtensaoNome: null, departamentoId: null },
      { origem: "CARGO", mandatoId: 9, ate: "2027-12-31", permissoes: ["financeiro"], nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"], escopoExtensaoNome: null, departamentoId: null }
    ]);
    expect(r.tipo).toBe("Tesoureiro da área · Área 2");
    expect(r.nivel).toBe("AREA");
    const c = pool.consultas.find((x) => /FROM EstruturaMandatos/.test(x.q));
    expect(c.p).toMatchObject({ m: 50, hoje: HOJE });
    // a consulta só roda com as tabelas da Estrutura no banco (a 430) e a coluna do acesso sem cargo (a 432): sem elas, ninguém ganha acesso pelo cargo.
    // Vai por sp_executesql (compilada só quando roda), com as aspas do texto dobradas e os parâmetros repassados.
    expect(c.q).toMatch(/OBJECT_ID\(N'dbo\.EstruturaPerfis', N'U'\) IS NOT NULL/);
    expect(c.q).toMatch(/COL_LENGTH\(N'dbo\.EstruturaMandatos', N'PerfilCargoId'\) IS NOT NULL/);
    expect(c.q).toMatch(/EXEC sp_executesql N'SELECT/);
    // (F6e) o termo aceito é o do mandato ou, para quem subiu de 2º a 1º, o do mandato de onde subiu (a coluna da 433; sem ela, ninguém ganha pelo cargo)
    expect(c.q).toMatch(/COL_LENGTH\(N'dbo\.EstruturaMandatos', N'SubiuDeMandatoId'\) IS NOT NULL/);
    expect(c.q).toMatch(/\(SELECT MAX\(t\.AceitoEm\) FROM EstruturaTermos t WHERE t\.MandatoId = em\.MandatoId OR \(em\.SubiuDeMandatoId IS NOT NULL AND t\.MandatoId = em\.SubiuDeMandatoId\)\) IS NOT NULL/);
    expect(c.q).toMatch(/Status = ''ATIVO''/);
    expect(c.q).toMatch(/N'@m INT, @hoje DATE', @m = @m, @hoje = @hoje$/);
  });
  test("sem cargo que vale: nada (e sem consultar escopo)", async () => {
    const pool = poolCom([linha({ AceitoEm: null })]);
    expect(await a.lerAcessoDoCargo(pool, 50, HOJE)).toEqual({ concessoes: [], tipo: null, nivel: null });
    expect(pool.consultas).toHaveLength(2);   // a da congregação e da área, e a da Geral (#242); nenhuma de escopo
    expect(pool.consultas.some((c) => /FROM (Congregacoes|Areas) WHERE/.test(c.q))).toBe(false);
  });
  test("o banco sem a 430 (a consulta não devolve recordset): nada", async () => {
    const pool = { request() { return { input() { return this; }, async query() { return {}; } }; } };
    expect(await a.lerAcessoDoCargo(pool, 50, HOJE)).toEqual({ concessoes: [], tipo: null, nivel: null });
  });
  test("matrícula inválida não vai ao banco", async () => {
    const pool = poolCom([linha()]);
    expect(await a.lerAcessoDoCargo(pool, "1 OR 1=1", HOJE)).toEqual({ concessoes: [], tipo: null, nivel: null });
    expect(pool.consultas).toHaveLength(0);
  });
});

// o portão da Estrutura (I-3, decisão dele de 15/12/2026, a mesma do #147 de 10/12): o pastor de área só VÊ o cadastro. O módulo "membros" do perfil dele
// vira "pessoas_ver" (ver sem editar), pelo cargo e pelo acesso sem cargo com o perfil de pastor de área; os outros cargos seguem com "pessoas".
describe("o pastor de área, pelo cargo, só vê o cadastro (o R6 do portão)", () => {
  const pastor = (x = {}) => linha({ EscopoTipo: "AREA", EscopoId: 2, Nivel: "AREA", Cargo: "Pastor de área", Posicoes: 1, Lugar: "Área 2", ...x });
  test("membros e estrutura do perfil do pastor de área: pessoas_ver e estrutura (nunca pessoas)", () => {
    const [m] = a.mandatosQueValem([pastor(), pastor({ Modulo: "estrutura" })], HOJE);
    expect(m.permissoes).toEqual(["pessoas_ver", "estrutura"]);
    expect(a.concessaoDoMandato(m, ["Vila Nova", "Monte Sião"]).permissoes).toEqual(["pessoas_ver", "estrutura"]);
  });
  test("o acesso sem cargo com o perfil de pastor de área: também só vê", () => {
    const [m] = a.mandatosQueValem([pastor({ Cargo: "Outras funções com acesso", Perfil: "Pastor de área" })], HOJE);
    expect(m.permissoes).toEqual(["pessoas_ver"]);
  });
  test("o secretário da área e o dirigente da congregação continuam com pessoas", () => {
    const [s] = a.mandatosQueValem([pastor({ Cargo: "Secretário", Posicoes: 2 })], HOJE);
    const [d] = a.mandatosQueValem([linha({ Cargo: "Dirigente", Posicoes: 1 })], HOJE);
    expect([s.permissoes, d.permissoes]).toEqual([["pessoas"], ["pessoas"]]);
  });
});
