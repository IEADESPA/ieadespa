// shared/nivelDoCargo.js por conta própria: só a concessão que tem "pessoas" conta para alcançar o cargo, mesmo quando quem chama passa a sessão inteira (e não a
// visão da permissão). Os casos de rota (local, área, geral, 428, mais de um cargo) estão em pessoasGravacao.test.js e no e2e-152 (seção 3).
const nivelDoCargo = require("../nivelDoCargo");
const { sqlFalso } = require("./testUtils");

// O banco por TEXTO: o cargo de área 3 da pessoa e as congregações da área 3.
const pool = {
  request: () => {
    const r = {
      input: () => r,
      query: async (texto) => {
        if (/FROM Lideranca l/.test(texto)) return { recordset: [{ EscopoTipo: "AREA", EscopoId: 3 }] };
        if (/FROM Congregacoes WHERE AreaId = @id/.test(texto)) return { recordset: [{ Nome: "Central" }, { Nome: "Vila Nova" }] };
        return { recordset: [] };
      }
    };
    return r;
  }
};
const sessao = (concessoes) => ({ membroId: 9, concessoes });
const local = { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], permissoes: ["pessoas"] };

test("a concessão de área SEM 'pessoas' não alcança o cargo de área (a de 'pessoas' é só local)", async () => {
  const usuario = sessao([local, { nivel: "AREA", escopoCongregacoes: ["Central", "Vila Nova"], permissoes: ["financeiro"] }]);
  expect(await nivelDoCargo.alcancaOsCargos(pool, sqlFalso, usuario, 50, "2026-11-25")).toBe(false);
});

test("a concessão de área COM 'pessoas' alcança", async () => {
  const usuario = sessao([local, { nivel: "AREA", escopoCongregacoes: ["Central", "Vila Nova"], permissoes: ["pessoas"] }]);
  expect(await nivelDoCargo.alcancaOsCargos(pool, sqlFalso, usuario, 50, "2026-11-25")).toBe(true);
});

// FASE 10, a Estrutura, F5 (04/12/2026): o cargo da Estrutura também dá acesso. A régua do nível de cima (a provisória, o e-mail e o celular, a junção) e a
// da saída do rol contam os mandatos da Estrutura não encerrados e não vencidos (o do ano que vem também), junto com as linhas de Lideranca, NA MESMA
// consulta (os testes de rota que simulam o banco pelo texto continuam valendo). Sem a tabela (o banco antes da 400), só a Lideranca. O comportamento contra
// o banco de verdade: e2e-430 (a secretaria do mesmo nível não gera a provisória do tesoureiro da congregação; a da área, sim).
describe("F5: os cargos da Estrutura contam na régua", () => {
  const capturar = () => {
    const consultas = [];
    const p = { request: () => { const ins = {}; const r = { input: (n, _t, v) => { ins[n] = v; return r; }, query: async (q) => { consultas.push({ q, ins: { ...ins } }); return { recordset: [] }; } }; return r; } };
    return { p, consultas };
  };
  test("cargosVigentes: a Lideranca e os mandatos da Estrutura que não acabaram, numa consulta só", async () => {
    const { p, consultas } = capturar();
    await nivelDoCargo.cargosVigentes(p, sqlFalso, 50, "2027-03-10");
    expect(consultas).toHaveLength(1);
    expect(consultas[0].q).toMatch(/SELECT l\.EscopoTipo, l\.EscopoId[\s\S]*?FROM Lideranca l/);
    expect(consultas[0].q).toMatch(/IF OBJECT_ID\(N'dbo\.EstruturaMandatos', N'U'\) IS NOT NULL/);
    expect(consultas[0].q).toMatch(/FROM EstruturaMandatos em[\s\S]*em\.MembroId = @id[\s\S]*em\.EncerradoEm IS NULL[\s\S]*em\.Fim >= @hoje/);
    expect(consultas[0].ins).toMatchObject({ id: 50, hoje: "2027-03-10" });
  });
  test("todosOsCargos (a régua do nível de cima): idem, com o nível do cargo (o da Geral vale GLOBAL)", async () => {
    const { p, consultas } = capturar();
    await nivelDoCargo.todosOsCargos(p, sqlFalso, 50, "2027-03-10");
    expect(consultas).toHaveLength(1);
    expect(consultas[0].q).toMatch(/FROM Lideranca l/);
    expect(consultas[0].q).toMatch(/FROM EstruturaMandatos em[\s\S]*em\.EncerradoEm IS NULL[\s\S]*em\.Fim >= @vigenteEm/);
    expect(consultas[0].q).not.toMatch(/@hoje/);   // a Lideranca vai sem data (a suspensa também conta)
    expect(consultas[0].ins).toMatchObject({ id: 50, vigenteEm: "2027-03-10" });
    expect(consultas[0].q).toMatch(/WHEN N'GERAL' THEN N'GLOBAL'/);
  });
  test("o cargo da Estrutura vira a mesma forma do da Lideranca: { tipo, id, papelNivel }", async () => {
    const p = { request: () => { const r = { input: () => r, query: async () => ({ recordset: [{ EscopoTipo: "CONGREGACAO", EscopoId: 7, PapelNivel: "CONGREGACAO" },
      { EscopoTipo: "GLOBAL", EscopoId: null, PapelNivel: "GLOBAL" }] }) }; return r; } };
    expect(await nivelDoCargo.todosOsCargos(p, sqlFalso, 50, "2027-03-10")).toEqual([{ tipo: "CONGREGACAO", id: 7, papelNivel: "CONGREGACAO" },
      { tipo: "GLOBAL", id: null, papelNivel: "GLOBAL" }]);
  });
  test("a saída do rol de quem só tem o cargo da Estrutura (sem Lideranca) segue a régua do nível do cargo", async () => {
    // a situação da trava (Lideranca) diz "sem cargo", mas o mandato de pastor de área conta: a secretaria local não tira do rol
    const banco = { request: () => { const r = { input: () => r, query: async (q) => {
      if (/WITH Administram/.test(q)) return { recordset: [{ TemCargoVigente: 0, AlvoAdministra: 0, Outros: 3 }] };
      if (/FROM EstruturaMandatos em/.test(q) && !/FROM Lideranca l/.test(q)) return { recordset: [{ EscopoTipo: "AREA", EscopoId: 3 }] };
      if (/FROM Congregacoes WHERE AreaId = @id/.test(q)) return { recordset: [{ Nome: "Central" }, { Nome: "Vila Nova" }] };
      return { recordset: [] };
    } }; return r; } };
    const context = {};
    const ok = await nivelDoCargo.conferirSaidaDeLideranca(banco, sqlFalso, { headers: {} }, context, sessao([local]), 50);
    expect(ok).toBe(false);
    expect(context.res.status).toBe(403);
    // a secretaria da área alcança: passa da régua e cai na confirmação recente (aqui, sem token nenhum, 401; nunca o 403 da régua)
    const ctx2 = {};
    const area = { nivel: "AREA", escopoCongregacoes: ["Central", "Vila Nova"], permissoes: ["pessoas"] };
    expect(await nivelDoCargo.conferirSaidaDeLideranca(banco, sqlFalso, { headers: {} }, ctx2, sessao([area]), 50)).toBe(false);
    expect(ctx2.res.status).toBe(401);
    expect(ctx2.res.body.mensagem).not.toMatch(/nível/);
  });
  test("sem cargo nenhum (nem Lideranca nem Estrutura): segue", async () => {
    const banco = { request: () => { const r = { input: () => r, query: async (q) => (/WITH Administram/.test(q)
      ? { recordset: [{ TemCargoVigente: 0, AlvoAdministra: 0, Outros: 3 }] } : { recordset: [] }) }; return r; } };
    expect(await nivelDoCargo.conferirSaidaDeLideranca(banco, sqlFalso, { headers: {} }, {}, sessao([local]), 50)).toBe(true);
  });
});

// O celular de quem tem cargo: a troca é comparada pela régua do celular que se grava (dadosUnicos.chaveTelefone: o número nacional, sem o +55 e sem o
// 0). Antes, só os algarismos: o mesmo celular com o "+55" ou o "0" na frente contava como troca e pedia a secretaria do nível de cima (09/12/2026).
describe("mesmoTelefone: o mesmo celular escrito de outro jeito não é troca", () => {
  test.each([
    ["91988887777", "+55 (91) 98888-7777"],
    ["91988887777", "55 91 98888-7777"],
    ["91988887777", "091 98888-7777"],
    ["91988887777", "0055 91 98888-7777"],
    ["(91) 98888-7777", "+55 91 98888-7777"],
    ["91988887777", "91 98888-7777"],
    [null, ""],
    [null, undefined]
  ])("%s e %s são o mesmo", (a, b) => {
    expect(nivelDoCargo.mesmoTelefone(a, b)).toBe(true);
    expect(nivelDoCargo.mesmoTelefone(b, a)).toBe(true);
  });
  test.each([
    ["91988887777", "91988887776"],
    ["91988887777", "+55 (91) 98888-7776"],
    ["91988887777", "11988887777"],
    ["91988887777", null],
    ["91988887777", ""],
    [null, "91988887777"]
  ])("%s e %s são diferentes (troca)", (a, b) => {
    expect(nivelDoCargo.mesmoTelefone(a, b)).toBe(false);
  });
});
