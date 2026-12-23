// A página pública do QR da carta de mudança (ConferirCarta, FASE 10, Membros, missão B, fatia 2, #78; r31-qr). Prova: o QR verdadeiro mostra os dados da
// carta nos 30 dias; depois deles (ou apagada), só que é verdadeira, sem nada da pessoa; o selo errado e o conteúdo mexido não conferem e não dizem nada; o
// código à mão mostra só o que está no papel; o que não existe e o lixo respondem igual; e adivinhar código para no limite por origem e no de todos.
let mockLinhas = [], mockConsultas = [], mockHoje = "2026-12-02";
jest.mock("../db", () => {
  const novoRequest = () => {
    const inputs = {};
    const r = { input: (n, _t, v) => { inputs[n] = v; return r; },
      query: async (texto) => {
        mockConsultas.push({ texto, inputs: { ...inputs } });
        return { recordset: mockLinhas.filter((l) => (inputs.protocolo !== undefined ? l.Protocolo === inputs.protocolo : l.CodigoCurto === inputs.codigo)) };
      } };
    return r;
  };
  return { getPool: async () => ({ request: novoRequest }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../dataBrasilia", () => ({ ...jest.requireActual("../dataBrasilia"), hojeBrasilia: () => mockHoje }));

const saida = require("../saidaMembro");
const SAL = "0123456789abcdef0123456789abcdef";
const CONTEUDO = {
  v: 1, documento: "CARTA_MUDANCA", protocolo: "CARTA-2026-0318", codigo: "K7P-4M2", emitidaEm: "2026-11-25",
  pessoa: { nome: "Carlos Moreira", matricula: 2317, sexo: "M", menor: false }, tratamento: "o irmão",
  situacao: { codigo: "COMUNHAO", membro: true, texto: "em Comunhão" }, congregacao: "Vila Nova", area: "Área 2", destino: "Marabá - PA",
  historico: {
    chegada: { data: "2009-03-12", forma: "BATISMO", congregacao: "Vila Nova" }, batismoAguas: { data: "2009-03-12", local: "Rio Parauapebas" },
    batismoEspirito: { data: "2010-09-20", aproximada: false },
    consagracoes: [{ nome: "Auxiliar", data: "2014-04-16" }, { nome: "Diácono", data: "2017-12-10" }],
    cargos: [{ nome: "Secretário da Mocidade", grau: 1, inicio: "2012-02-01", fim: "2015-12-31", ativo: false },
      { nome: "Tesoureiro de Vila Nova", grau: 5, inicio: "2021-01-10", fim: "2026-11-25", ativo: true }],
    estadoCivil: "CASADO", saida: { dia: "2026-11-25" }
  },
  curto: { funcao: { nome: "Diácono", data: "2017-12-10" }, cargos: [{ nome: "Tesoureiro de Vila Nova", grau: 5, inicio: "2021-01-10", fim: "2026-11-25", ativo: true }] },
  junto: null, pedido: { como: "PROPRIO" }, assinaturas: { pastor: { nome: "Pr. Abel Nogueira", rotulo: "pastor" }, secretaria: { nome: "Débora Lima", rotulo: "secretária" } }
};
const linha = (extra = {}) => ({ Protocolo: "CARTA-2026-0318", CodigoCurto: "K7P4M2", Sal: SAL, ImpressaoDigital: saida.impressaoDigital(CONTEUDO, SAL),
  Conteudo: JSON.stringify(CONTEUDO), DiaSaida: "2026-11-25", VoltouEm: null, Congregacao: "Vila Nova", Area: "Área 2", ...extra });
const SELO = saida.seloDoQr(saida.impressaoDigital(CONTEUDO, SAL));

let h, ip = 0;
async function chamar(query, origem) {
  const context = { bindingData: {}, log: { error() {}, info() {}, warn() {} } };
  await h(context, { method: "GET", query, headers: { "x-forwarded-for": `${origem || `200.1.${Math.floor(ip / 250)}.${(ip++ % 250) + 1}`}, 10.0.0.1` } });
  return context.res;
}
const doQr = (extra = {}, origem) => chamar({ p: "CARTA-2026-0318", s: SELO, ...extra }, origem);
const fato = (r, nome) => (r.body.dados.find((d) => d.rotulo === nome) || {});
const historia = (r, nome) => (r.body.historico.find((d) => d.rotulo === nome) || {});

beforeEach(() => {
  jest.resetModules();
  h = require("../../ConferirCarta/index.js");
  mockLinhas = [linha()]; mockConsultas = []; mockHoje = "2026-12-02";
});

describe("o QR verdadeiro, nos 30 dias", () => {
  test("mostra os dados da carta e o histórico, como na r31", async () => {
    const r = await doQr();
    expect(r.status).toBe(200);
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(r.body).toMatchObject({ sucesso: true, situacao: "VERDADEIRA", protocolo: "CARTA-2026-0318", emitidaEm: "25/11/2026", ate: "25/12/2026" });
    expect(r.body.dados.map((d) => [d.rotulo, d.valor])).toEqual([["Documento", "Carta de mudança"], ["Protocolo", "CARTA-2026-0318"],
      ["Emitida em", "25/11/2026, a pedido do próprio membro"], ["Nome", "Carlos Moreira"], ["Matrícula", "2.317"], ["Saiu de", "Congregação Vila Nova · Área 2"],
      ["Vai para", "Marabá - PA"], ["Situação", "Comunhão"]]);
    expect(fato(r, "Emitida em").celular).toBe("25/11/2026");
    expect(fato(r, "Matrícula").celular).toBeNull();
    expect(historia(r, "Chegada")).toMatchObject({ linhas: ["12/03/2009, por batismo"], celular: ["12/03/2009"] });
    expect(historia(r, "Batismos")).toMatchObject({ linhas: ["nas águas em 12/03/2009", "no Espírito Santo em 20/09/2010"], celular: ["águas em 2009 · Espírito Santo em 2010"] });
    expect(historia(r, "Consagrações")).toMatchObject({ linhas: ["auxiliar em 16/04/2014", "diácono em 10/12/2017"], celular: ["auxiliar em 2014 · diácono em 2017"] });
    expect(historia(r, "Cargos").linhas).toEqual(["secretário da Mocidade, de 2012 a 2015", "tesoureiro de Vila Nova, de 2021 a 2026"]);
  });
  test("não leva o que não é da página: o estado civil, os nomes de quem assina, o código, o sal nem a impressão", async () => {
    const t = JSON.stringify((await doQr()).body);
    for (const x of ["CASADO", "Casado", "Abel", "Débora", "K7P", SAL, SELO, "Rio Parauapebas"]) expect(t).not.toContain(x);
  });
  test("o último dia ainda mostra; o seguinte, não", async () => {
    mockHoje = "2026-12-25";
    expect((await doQr()).body.situacao).toBe("VERDADEIRA");
    mockHoje = "2026-12-26";
    expect((await doQr()).body.situacao).toBe("APAGADA");
  });
  test("a disciplina: a observação com o tempo; o arrolamento: a frase; quem saiu sem nada na ficha: um traço", async () => {
    const com = (muda) => { const c = { ...CONTEUDO, ...muda }; const i = saida.impressaoDigital(c, SAL); mockLinhas = [linha({ Conteudo: JSON.stringify(c), ImpressaoDigital: i })]; return doQr({ s: saida.seloDoQr(i) }); };
    expect(fato(await com({ situacao: { codigo: "OBSERVACAO", membro: true, texto: "em Observação" } }), "Situação").valor).toBe("Observação");
    expect(fato(await com({ situacao: { codigo: "ARROLAMENTO", membro: null, texto: null, frase: saida.FRASE_ARROLAMENTO } }), "Situação").valor).toBe(saida.FRASE_ARROLAMENTO);
    const vazio = await com({ historico: { chegada: null, batismoAguas: null, batismoEspirito: null, consagracoes: [], cargos: [], estadoCivil: null, saida: { dia: "2026-11-25" } } });
    expect(vazio.body.historico.every((x) => x.linhas.join() === "—" && x.celular.join() === "—")).toBe(true);
  });
});

describe("depois do prazo ou do apagamento", () => {
  const semDados = (r, apagados) => {
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ sucesso: true, situacao: "APAGADA", apagados, dados: [
      { rotulo: "Documento", valor: "Carta de mudança", celular: "Carta de mudança" }, { rotulo: "Protocolo", valor: "CARTA-2026-0318", celular: "CARTA-2026-0318" },
      { rotulo: "Emitida em", valor: "25/11/2026", celular: "25/11/2026" }, { rotulo: "Por", valor: "secretaria de Vila Nova · Área 2", celular: "secretaria de Vila Nova · Área 2" }] });
  };
  test("vencida e ainda não apagada: nada da pessoa, mesmo com o conteúdo no banco", async () => { mockHoje = "2027-03-01"; semDados(await doQr(), false); });
  test("apagada: a impressão guardada ainda confere", async () => { mockLinhas = [linha({ Conteudo: null })]; mockHoje = "2027-03-01"; semDados(await doQr(), true); });
  test("quem voltou para a igreja: a carta não mostra mais os dados", async () => { mockLinhas = [linha({ VoltouEm: "2026-12-01" })]; semDados(await doQr(), false); });
});

describe("a carta que não confere", () => {
  test("o selo de outra carta: não confere, e não diz nada da pessoa", async () => {
    const r = await doQr({ s: "f".repeat(32) });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ sucesso: true, situacao: "NAO_CONFERE", protocolo: "CARTA-2026-0318" });
  });
  test("o conteúdo mexido no banco não confere, pelo QR nem pelo código", async () => {
    mockLinhas = [linha({ Conteudo: JSON.stringify({ ...CONTEUDO, destino: "Belém - PA" }) })];
    expect((await doQr()).body).toEqual({ sucesso: true, situacao: "NAO_CONFERE", protocolo: "CARTA-2026-0318" });
    expect((await chamar({ c: "K7P-4M2" })).body.situacao).toBe("NAO_CONFERE");
  });
});

describe("o que não existe e o lixo", () => {
  test("respondem igual, e o lixo nem chega ao banco", async () => {
    const naoExiste = await chamar({ p: "CARTA-2026-9999", s: SELO });
    expect(naoExiste.status).toBe(404);
    mockConsultas = [];
    for (const q of [{}, { p: "CARTA-2026-0318" }, { p: "x' OR 1=1", s: SELO }, { p: "CARTA-2026-0318", s: "curto" }, { c: "K7P" }, { c: "K7P-4MO" }, { c: ["K7P4M2", "x"] },
      { p: ["CARTA-2026-0318"], s: SELO }]) {
      const r = await chamar(q);
      expect([r.status, r.body]).toEqual([404, naoExiste.body]);
    }
    expect(mockConsultas).toHaveLength(0);
  });
});

describe("o código digitado à mão", () => {
  test("com traço, sem traço ou minúsculo: a mesma carta, só com o que o papel traz", async () => {
    for (const c of ["K7P-4M2", "k7p4m2", " K7P 4M2 "]) {
      const r = await chamar({ c });
      expect(r.body.situacao).toBe("VERDADEIRA");
      expect(fato(r, "Nome").valor).toBe("Carlos Moreira");
      expect(historia(r, "Consagrações").linhas).toEqual(["diácono em 10/12/2017"]);
      expect(historia(r, "Cargos").linhas).toEqual(["tesoureiro de Vila Nova, de 2021 a 2026"]);
    }
  });
  test("10 erros da mesma origem param a origem no código (até o certo), e as outras seguem", async () => {
    for (let i = 0; i < 10; i++) expect((await chamar({ c: "AAAAAA" }, "201.1.1.1")).status).toBe(404);
    const r = await chamar({ c: "K7P-4M2" }, "201.1.1.1");
    expect(r.status).toBe(429);
    expect(Number(r.headers["Retry-After"])).toBeGreaterThan(0);
    expect((await doQr({}, "201.1.1.1")).status).toBe(200);
    expect((await chamar({ c: "K7P-4M2" }, "201.1.1.2")).status).toBe(200);
  });
  test("quem acerta não gasta a conta de erros", async () => {
    for (let i = 0; i < 15; i++) expect((await chamar({ c: "K7P-4M2" }, "201.1.1.3")).status).toBe(200);
  });
  test("muitos erros espalhados por origens diferentes param o código para todos, mas o QR segue", async () => {
    let i = 0, r;
    do { r = await chamar({ c: "AAAAAA" }, `198.51.${100 + Math.floor(i / 200)}.${(i % 200) + 1}`); i++; } while (r.status === 404 && i < 400);
    expect(r.status).toBe(429);
    expect(i).toBeGreaterThan(200);
    expect((await chamar({ c: "K7P-4M2" })).status).toBe(429);
    expect((await doQr()).status).toBe(200);
  });
});

test("30 leituras por minuto por origem, como a carteirinha", async () => {
  for (let i = 0; i < 30; i++) expect((await doQr({}, "201.2.2.2")).status).toBe(200);
  expect((await doQr({}, "201.2.2.2")).status).toBe(429);
});
test("o erro do banco vira 500 sem detalhe", async () => {
  mockLinhas = null;
  const r = await doQr();
  expect(r.status).toBe(500);
  expect(r.body).toEqual({ sucesso: false, mensagem: "Não foi possível conferir agora. Tente de novo." });
});
