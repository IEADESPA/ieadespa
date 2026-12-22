// "Minhas cartas" (MinhasCartas, FASE 10, Membros, missão B, fatia 1; r31-pronto e r31-carta): quem saiu baixa as cartas nos 30 dias — a própria e as dos
// filhos que saíram junto. A carta é desenhada SÓ do conteúdo guardado na saída (a vacância já apagou os cargos). A carta de outra pessoa, a vencida e a que
// não existe dão a mesma resposta (404 igual), e o lixo no número também.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novoRequest = () => {
    const inputs = {};
    const r = {
      input: (n, _t, v) => { inputs[n] = v; return r; },
      query: async (texto) => {
        mockConsultas.push({ texto, inputs: { ...inputs } });
        for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] };
        return { recordset: [], rowsAffected: [0] };
      }
    };
    return r;
  };
  return { getPool: async () => ({ request: novoRequest }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../dataBrasilia", () => ({ ...jest.requireActual("../dataBrasilia"), hojeBrasilia: () => "2026-12-02" }));

const auth = require("../auth");
const sessaoRestrita = require("../sessaoRestrita");
const h = require("../../MinhasCartas/index.js");

const CARLOS = 2317, LUCAS = 30640;
const sessao = (membroId = CARLOS, extra = {}) => auth.reassinarSessao({ membroId, via: "PIN", permissoes: [], escopoCongregacoes: [], termosPendentes: [],
  restrita: "CARTAS", ...extra });
async function chamar({ id, query = { matricula: String(CARLOS) }, token = sessao(), metodo = "GET" } = {}) {
  const context = { bindingData: id !== undefined ? { id } : {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  await h(context, { method: metodo, query, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
const conteudo = (pessoa, extra = {}) => JSON.stringify({
  v: 1, documento: "CARTA_MUDANCA", protocolo: extra.protocolo, codigo: extra.codigo, emitidaEm: "2026-11-25", pessoa, tratamento: pessoa.menor ? "o menor" : "o irmão",
  situacao: extra.situacao, congregacao: "Vila Nova", area: "Área 2", destino: "Marabá - PA",
  historico: { chegada: null, batismoAguas: null, batismoEspirito: null, estadoCivil: null, saida: { dia: "2026-11-25" } }, curto: { funcao: null, cargos: [] },
  junto: extra.junto || null, pedido: extra.pedido || { como: "PROPRIO" },
  assinaturas: { pastor: { nome: "Pr. Abel Nogueira", rotulo: "pastor da congregação" }, secretaria: { nome: "Débora Lima", rotulo: "secretária" } }
});
const LINHAS = [
  { SaidaId: 11, MembroId: CARLOS, DiaSaida: "2026-11-25", Protocolo: "CARTA-2026-0318", AvisoPorEmail: true, Email: "carlos.moreira@exemplo.org",
    ImpressaoDigital: "a".repeat(64), Conteudo: conteudo({ nome: "Carlos Moreira", matricula: CARLOS, sexo: "M", menor: false },
      { protocolo: "CARTA-2026-0318", codigo: "K7P-4M2", situacao: { codigo: "COMUNHAO", membro: true, texto: "em Comunhão" },
        junto: { filhos: [{ nome: "Lucas Moreira", matricula: LUCAS, sexo: "M" }] } }) },
  { SaidaId: 12, MembroId: LUCAS, DiaSaida: "2026-11-25", Protocolo: "CARTA-2026-0320", AvisoPorEmail: true, Email: null,
    ImpressaoDigital: "b".repeat(64), Conteudo: conteudo({ nome: "Lucas Moreira", matricula: LUCAS, sexo: "M", menor: true },
      { protocolo: "CARTA-2026-0320", codigo: "K7P-4M4", situacao: { codigo: "PAZ", membro: false, texto: "em Paz" },
        junto: { com: { nome: "Carlos Moreira", matricula: CARLOS, sexo: "M" } }, pedido: { como: "RESPONSAVEL", por: "Carlos Moreira" } }) }
];
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);

beforeEach(() => {
  mockRegras = [];
  mockConsultas = [];
  quando(/FROM SaidasDoRol/, LINHAS);
});

describe("a lista (GET)", () => {
  test("sem sessão: 401; a matrícula de outra pessoa: 403 — sem ler as cartas", async () => {
    expect((await chamar({ token: null })).status).toBe(401);
    expect((await chamar({ query: { matricula: String(LUCAS) } })).status).toBe(403);
    expect(mockConsultas.filter((c) => /SaidasDoRol/.test(c.texto))).toHaveLength(0);
  });
  test("a própria e a do filho que saiu junto: o papel, a situação curta, o protocolo, o código e o nome do arquivo", async () => {
    const r = await chamar();
    expect(r.status).toBe(200);
    expect(r.body.sucesso).toBe(true);
    expect(r.body.cartas).toEqual([
      { saidaId: 11, nome: "Carlos Moreira", papel: "a sua", situacao: "membro em comunhão", protocolo: "CARTA-2026-0318", codigo: "K7P-4M2",
        emitidaEm: "2026-11-25", arquivo: "carta-carlos-moreira.pdf" },
      { saidaId: 12, nome: "Lucas Moreira", papel: "o filho", situacao: "congregado", protocolo: "CARTA-2026-0320", codigo: "K7P-4M4",
        emitidaEm: "2026-11-25", arquivo: "carta-lucas-moreira.pdf" }
    ]);
  });
  test("o resto da tela: o dia da saída, o último dia, a congregação, só a cidade de destino e o e-mail mascarado (só se o e-mail saiu)", async () => {
    const r = await chamar();
    expect(r.body).toMatchObject({ dia: "2026-11-25", ultimoDia: "2026-12-25", congregacao: "Vila Nova", cidade: "Marabá", emailMascarado: "c••••••@exemplo.org" });
    mockRegras = [];
    quando(/FROM SaidasDoRol/, LINHAS.map((l) => ({ ...l, AvisoPorEmail: false })));
    expect((await chamar()).body.emailMascarado).toBeNull();
  });
  test("a consulta: a pessoa da sessão, o dia de Brasília, só as cartas vivas (sem volta, com conteúdo, nos 30 dias)", async () => {
    await chamar();
    const c = mockConsultas.find((x) => /FROM SaidasDoRol/.test(x.texto));
    expect(c.inputs).toMatchObject({ id: CARLOS, hoje: "2026-12-02" });
    expect(c.texto).toMatch(/VoltouEm IS NULL/);
    expect(c.texto).toMatch(/ConteudoApagadoEm IS NULL/);
    expect(c.texto).toMatch(/DATEADD\(DAY, -30, @hoje\)/);
    expect(c.texto).toMatch(/JuntoComSaidaId/);
  });
  test("sem carta viva: a lista vazia, sem erro", async () => {
    mockRegras = [];
    const r = await chamar();
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, cartas: [] });
  });
  test("a sessão restrita às cartas abre esta rota (e só as da lista curta)", () => {
    expect(sessaoRestrita.pastaPermitida("CARTAS", "MinhasCartas")).toBe(true);
  });
});

describe("uma carta (GET {id})", () => {
  test("os textos da carta para a tela, tirados do conteúdo guardado, com o QR do selo", async () => {
    const r = await chamar({ id: "12" });
    expect(r.status).toBe(200);
    expect(r.body.sucesso).toBe(true);
    expect(r.body.arquivo).toBe("carta-lucas-moreira.pdf");
    expect(r.body.textos.titulo).toBe("CARTA DE MUDANÇA");
    expect(r.body.textos.acompanham).toBe("Acompanha o pai, Carlos Moreira (nº 2.317), que pediu esta carta.");
    expect(r.body.textos.qr.url).toMatch(/carta\.html\?p=CARTA-2026-0320&s=b{16}/);
    // o QR para a tela desenhar (o caminho dos traços, sem HTML): só M, h, v, z e números
    expect(r.body.qr.lado).toBeGreaterThan(20);
    expect(r.body.qr.caminho).toMatch(/^(M\d+ \d+h\d+v1h-\d+z)+$/);
  });
  test("o PDF (?formato=pdf): o arquivo com o nome da pessoa, sem cache", async () => {
    const r = await chamar({ id: "11", query: { matricula: String(CARLOS), formato: "pdf" } });
    expect(r.status).toBe(200);
    expect(r.isRaw).toBe(true);
    expect(r.headers["Content-Type"]).toBe("application/pdf");
    expect(r.headers["Content-Disposition"]).toBe('attachment; filename="carta-carlos-moreira.pdf"');
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(Buffer.from(r.body).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });
  test("a carta de outra pessoa, a que não existe e o lixo no número: a mesma resposta (404), sem desenhar nada", async () => {
    const respostas = await Promise.all(["999", "0", "-1", "abc", "1e3", "11.5", " 11", "99999999999"].map((id) => chamar({ id })));
    for (const r of respostas) expect([r.status, r.body]).toEqual([404, { sucesso: false, mensagem: "Carta não encontrada." }]);
  });
  test("o método errado: 405", async () => {
    expect((await chamar({ metodo: "POST" })).status).toBe(405);
  });
});
