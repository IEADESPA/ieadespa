// shared/saidaRolDb.js (#78, 23/12/2026) — os cargos da Estrutura (EstruturaMandatos) na fotografia da carta, nos cargos que ficam vagos e em quem assina. Antes
// só a Lideranca era lida: o dirigente e o tesoureiro cadastrados na Estrutura não apareciam na carta, nem o dirigente assinava.
const sql = new Proxy({}, { get: () => () => undefined });
const { lerFontesDaCarta, juntarCargos, lerAssinaturasDaCarta } = require("../saidaRolDb");
const GERAL = 3;   // ordemDoCargo("GLOBAL") só precisa ser maior que o da congregação; o valor exato não importa aqui
const DIA = "2026-12-23";

function executor(recordsets) {
  const pedidos = [];
  const r = { input: () => r, query: async (t) => { pedidos.push(t); return { recordsets }; } };
  return { request: () => r, pedidos };
}
const MEMBRO = { MembroId: 7, Nome: "Carlos Moreira", Sexo: "M", Status: "ATIVO", SituacaoMembro: "EM_COMUNHAO", CongregacaoId: 1, Congregacao: "Vila Nova", Area: "Área 2" };
const mandato = (x) => ({ Cargo: "Tesoureiro", Posicoes: 2, Posicao: 1, EscopoTipo: "CONGREGACAO", Escopo: "Vila Nova", Inicio: "2026-01-01", Fim: "2026-12-31", EncerradoEm: null, ...x });
const fontes = async (mandatos, lideranca = []) => {
  const rs = Array.from({ length: 12 }, () => []);
  rs[0] = [MEMBRO]; rs[4] = lideranca; rs[11] = mandatos;
  return (await lerFontesDaCarta(executor(rs), sql, 7, DIA)).cargos;
};

describe("os cargos da Estrutura na carta", () => {
  test("o mandato de hoje entra como cargo ativo, com o 1º ou 2º e o lugar", async () => {
    expect(await fontes([mandato()])).toEqual([expect.objectContaining({ nome: "1º tesoureiro (Vila Nova)", inicio: "2026-01-01", fim: null, ativo: true })]);
    expect(await fontes([mandato({ Cargo: "Presidente", Posicoes: 1, EscopoTipo: "GLOBAL", Escopo: null })])).toEqual([expect.objectContaining({ nome: "Presidente", ativo: true })]);
  });
  test("o encerrado e o vencido entram como cargo que já teve, com o fim", async () => {
    expect(await fontes([mandato({ EncerradoEm: "2026-06-10" })])).toEqual([expect.objectContaining({ fim: "2026-06-10", ativo: false })]);
    expect(await fontes([mandato({ Inicio: "2025-01-01", Fim: "2025-12-31" })])).toEqual([expect.objectContaining({ fim: "2025-12-31", ativo: false })]);
  });
  test("o mesmo cargo ano após ano é uma linha só", async () => {
    const c = await fontes([mandato(), mandato({ Inicio: "2025-01-01", Fim: "2025-12-31" }), mandato({ Inicio: "2023-01-01", Fim: "2023-12-31" })]);
    expect(c.map((x) => [x.inicio, x.fim, x.ativo])).toEqual([["2023-01-01", "2023-12-31", false], ["2025-01-01", null, true]]);
  });
  test("o dirigente nos dois cadastros (o acesso antigo e a Estrutura) aparece uma vez, com o começo mais antigo", async () => {
    const c = await fontes([mandato({ Cargo: "Dirigente", Posicoes: 1 })],
      [{ Nome: "Dirigente de Congregação", EscopoTipo: "CONGREGACAO", Escopo: "Vila Nova", Inicio: "2022-03-01", AtivoAte: null }]);
    expect(c).toEqual([expect.objectContaining({ nome: "Dirigente (Vila Nova)", inicio: "2022-03-01", ativo: true })]);
  });
  test("o mesmo cargo em outra congregação não se junta", () => {
    const x = (nome) => ({ nome, grau: GERAL, inicio: "2026-01-01", fim: null, ativo: true });
    expect(juntarCargos([x("Dirigente de Congregação (Monte Sião)")], [x("Dirigente (Vila Nova)")])).toHaveLength(2);
  });
  test("o posto por engano, o acesso sem cargo e o do ano que vem ficam fora na consulta", async () => {
    const ex = executor([[MEMBRO]]);
    await lerFontesDaCarta(ex, sql, 7, DIA);
    const texto = ex.pedidos[0].slice(ex.pedidos[0].indexOf("FROM EstruturaMandatos"));
    expect(texto).toMatch(/PerfilCargoId IS NULL/);
    expect(texto).toMatch(/Motivo, N''\) <> N'ERRO'/);
    expect(texto).toMatch(/em\.Inicio <= @dia/);
  });
  test("o tirado antes de começar (encerrado no próprio dia do começo) fica fora na consulta: a pessoa nunca exerceu o cargo", async () => {
    const ex = executor([[MEMBRO]]);
    await lerFontesDaCarta(ex, sql, 7, DIA);
    const texto = ex.pedidos[0].slice(ex.pedidos[0].indexOf("FROM EstruturaMandatos"));
    expect(texto).toMatch(/\(em\.EncerradoEm IS NULL OR em\.EncerradoEm > em\.Inicio\)/);
  });
});

describe("quem assina a carta", () => {
  test("o dirigente e o secretário da Estrutura vêm antes dos do acesso antigo", async () => {
    const ex = executor([[{ Nome: "Abel Nogueira", Sexo: "M", CargoMinisterial: "PASTOR" }], [{ Nome: "Débora Lima", Sexo: "F" }]]);
    const a = await lerAssinaturasDaCarta(ex, sql, { congregacaoId: 1, membroId: 7, dia: DIA });
    expect(a.pastor).toEqual({ nome: "Abel Nogueira", sexo: "M", cargoMinisterial: "PASTOR" });
    expect(a.secretaria).toEqual({ nome: "Débora Lima", sexo: "F" });
    expect(ex.pedidos[0]).toMatch(/EstruturaMandatos[\s\S]*N'Dirigente'[\s\S]*UNION ALL[\s\S]*Dirigente de Congregação/);
    expect(ex.pedidos[0]).toMatch(/N'Secretário'/);
  });
});
