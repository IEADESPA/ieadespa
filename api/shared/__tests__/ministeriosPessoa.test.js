// Onde a pessoa serve (shared/ministeriosPessoa.js): a data de quando começou a servir. Um dia que existe (AAAA-MM-DD), de 01/01/1900 em diante e não no
// futuro, conferido só pelo texto (sem depender do fuso do servidor), ANTES de qualquer consulta: o dia que não existe não pode virar outro dia na gravação,
// e a data fora do possível não pode chegar ao banco. Só dados de mentira.
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true) }));
const db = require("../ministeriosPessoa");

// um banco de mentira que guarda o que foi pedido: o ministério 12 existe, está ativo e é um ministério (não um departamento)
function poolDeMentira() {
  const consultas = [];
  const pool = { request: () => {
    const entradas = {};
    const r = { input: (nome, tipo, valor) => { entradas[nome] = valor; return r; },
      query: async (texto) => {
        consultas.push({ texto, entradas });
        if (/FROM Departamentos/.test(texto)) return { recordset: [{ Nome: "Louvor", Tipo: "MINISTERIO", Ativo: true }] };
        if (/INSERT INTO MembrosMinisterios/.test(texto)) return { recordset: [{ MembroMinisterioId: 1 }] };
        return { recordset: [] };
      } };
    return r;
  } };
  return { pool, consultas };
}

describe("a data de quando começou a servir", () => {
  test.each(["0000-01-01", "0001-01-01", "1800-01-01", "1899-12-31", "2025-02-30", "2025-13-45", "2025-00-10", "2999-01-01", "05/01/2020", 20200105])(
    "%p: recusa, sem consulta nenhuma", async (desde) => {
      const { pool, consultas } = poolDeMentira();
      const r = await db.registrar(pool, { membroId: 501, departamentoId: 12, desde, por: 7 });
      expect(r).toEqual({ sucesso: false, mensagem: "A data de quando começou a servir não confere." });
      expect(consultas).toHaveLength(0);
    });
  test.each(["2020-01-05", "1900-01-01", "", null, undefined])("%p: grava, com a data como veio", async (desde) => {
    const { pool, consultas } = poolDeMentira();
    const r = await db.registrar(pool, { membroId: 501, departamentoId: 12, desde, por: 7 });
    expect(r.sucesso).toBe(true);
    const insercao = consultas.find((k) => /INSERT INTO MembrosMinisterios/.test(k.texto));
    expect(insercao.entradas.desde).toBe(desde || null);
  });
});
