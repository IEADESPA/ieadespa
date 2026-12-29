// Carteirinhas (#119, 22/12/2026): quem não tem foto pode ser impresso, e a conferência antes de imprimir avisa. O servidor diz `semFoto` na lista para
// imprimir e na ficha, sem mandar o endereço da foto. A tela (o aviso por carteirinha e a contagem do lote): tools/front-membros/prova-celular.js.
jest.mock("../educacaoContinuadaDb", () => ({ situacoes: async () => new Map() }));
let mockLinhas = [];
jest.mock("../db", () => {
  const pedido = () => { const r = { input: () => r, query: async () => ({ recordset: mockLinhas, recordsets: [[], []] }) }; return r; };
  class Request { constructor() { return pedido(); } }
  return { sql: new Proxy({ Request }, { get: (a, p) => (p in a ? a[p] : () => undefined) }), getPool: async () => ({ request: pedido }) };
});
const db = require("../carteirinhaDb");
const { getPool } = require("../db");

const linha = (MembroId, FotoUrl) => ({ MembroId, Nome: `Pessoa ${MembroId}`, Status: "ATIVO", SituacaoMembro: "EM_COMUNHAO", FotoUrl, CongregacaoId: 7, Congregacao: "Vila Nova",
  Tipo: "MEMBRO", Pendencias: null, DataAdmissao: "2015-04-12" });

test("a lista para imprimir diz quem está sem foto, sem o endereço da foto, e todos continuam podendo sair", async () => {
  mockLinhas = [linha(1, "membros/1.jpg"), linha(2, null), linha(3, "")];
  const itens = await db.filaParaImprimir(await getPool(), { congregacaoId: 7, podeObreiro: false });
  expect(itens.map((x) => [x.membroId, x.semFoto, x.bloqueada])).toEqual([[1, false, false], [2, true, false], [3, true, false]]);
  expect(JSON.stringify(itens)).not.toMatch(/membros\/1\.jpg/);
});

test("a ficha também diz, e a impressão continua liberada", async () => {
  mockLinhas = [linha(2, null)];
  expect(await db.situacaoDaFicha(await getPool(), 2, { podeObreiro: false })).toMatchObject({ semFoto: true, podeImprimir: true, porQueNao: null });
  mockLinhas = [linha(1, "membros/1.jpg")];
  expect(await db.situacaoDaFicha(await getPool(), 1, { podeObreiro: false })).toMatchObject({ semFoto: false, podeImprimir: true });
});
