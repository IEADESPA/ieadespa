// A rota das DESPESAS DA CONGREGAÇÃO (issue #137, a 2ª leva do Financeiro; desenho r38, aprovado em 18/12/2026): a porta, quem pode cada ato e o
// que vai ao banco. O banco é simulado (as consultas e os atos estão em finDespesasDb, provados no e2e do LocalDB): aqui se prova que
// - sem sessão é 401 e sem o Financeiro nem as Despesas é 403, mesmo numa ação que não existe (a rota não serve de sonda);
// - quem cadastra tem a permissão própria "despesas" (a resposta de 18/12: a Geral liga em cada cargo pela tela "Perfis de acesso"), sem o
//   Financeiro; o tesoureiro só com o Financeiro não entra; quem só VÊ as despesas ("despesas_ver") lê, mas não grava; os atos da Geral pedem o
//   Financeiro da Geral (o "só ver" dele lê a fila, não aceita);
// - a congregação e a área cadastram (a área em nome de uma congregação dela); a Geral aceita e paga, mas não cadastra; o Presidente autoriza
//   (com a confirmação reforçada) e só ele muda o valor que leva a despesa a ele;
// - fora do escopo e o que não existe têm o mesmo 404, sem nada ir ao banco; o lixo no id também;
// - o anexo quebrado é recusado antes de subir qualquer coisa (422);
// - a lista "Para o contador" não existe nesta rota: o que é do contador fica só com a Geral (a observação dele de 18/12).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({})), sql: {} }));
jest.mock("../storage", () => ({
  salvarNotaDespesa: jest.fn(), salvarComprovanteDespesa: jest.fn(), excluirDocumento: jest.fn(), urlDocumentoComSas: jest.fn()
}));
jest.mock("../diretoria", () => ({ ehPresidenteAtual: jest.fn(async (_p, _s, membroId) => Number(membroId) === 70001) }));
jest.mock("../escopoRotas", () => {
  const real = jest.requireActual("../escopoRotas");
  // a congregação 11 é Vila Nova (Área 2); a 12, Monte Sião (Área 2); a 31, Liberdade (Área 4)
  const NOMES = { 11: "Vila Nova", 12: "Monte Sião", 31: "Liberdade" };
  const auth = jest.requireActual("../auth");
  return { ...real, congregacaoNoEscopo: jest.fn(async (_pool, usuario, id) => {
    const nome = NOMES[auth.idDeRota(id)];
    return !!nome && auth.estaNoEscopo(usuario, nome);
  }) };
});
jest.mock("../finLancamentosDb", () => ({
  congregacoesDoEscopo: jest.fn(async (_pool, usuario) => [{ id: 11, nome: "Vila Nova", area: "Área 2" }, { id: 12, nome: "Monte Sião", area: "Área 2" },
    { id: 31, nome: "Liberdade", area: "Área 4" }].filter((c) => usuario.escopoCongregacoes === "TODAS" || usuario.escopoCongregacoes.includes(c.nome)))
}));
jest.mock("../finDespesasDb", () => {
  const ok = (extra = {}) => jest.fn(async () => ({ sucesso: true, ...extra }));
  return {
    painel: ok({ despesas: [] }), area: ok({ congregacoes: [] }), fila: ok({ aceitar: [], presidente: [], pagar: [], feitas: [] }), ver: ok({ despesa: {} }),
    arquivo: ok({ url: "https://x/y", tipo: "image/png" }),
    cadastrar: ok({ id: 501 }), conferir: ok({ id: 502 }), naoHouve: ok({ id: 503 }), anexarNota: ok(), tirarRepeticao: ok(),
    aceitar: ok({ situacao: "ACEITA" }), naoAceitar: ok(), autorizar: ok(), naoAutorizar: ok(), pagar: ok({ situacao: "PAGA" }),
    tipos: ok({ tipos: [] }), tipoNovo: ok({ id: 21 }), tipoDesligar: ok(), tipoLigar: ok(), limite: ok({ valor: null, mudancas: [] }), mudarLimite: ok()
  };
});
const auth = require("../auth");
const db = require("../finDespesasDb");
const rota = require("../../FinDespesas/index.js");

let n = 0;
const sessao = (permissoes, extra = {}) => auth.reassinarSessao({ membroId: 81234, sid: `desp-${++n}`, nome: "Pessoa de Teste", via: "SENHA",
  nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes, ...extra });
const LOCAL = () => sessao(["financeiro", "despesas"]);
// o dirigente: o cadastro, a Estrutura e as despesas, sem o Financeiro (não lança dízimo)
const DIRIGENTE = () => sessao(["pessoas", "estrutura", "despesas"]);
const AREA = () => sessao(["financeiro", "despesas"], { nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"] });
const REGIAO = () => sessao(["financeiro", "despesas"], { nivel: "REGIAO", escopoCongregacoes: ["Vila Nova", "Monte Sião", "Liberdade"] });
const GERAL = (extra = {}) => sessao(["financeiro"], { membroId: 60001, nivel: "GLOBAL", escopoCongregacoes: "TODAS", ...extra });
const FATOR = () => ({ fator: { via: "CHAVE", em: Date.now() } });
const PRESIDENTE = (comFator = true) => GERAL({ membroId: 70001, ...(comFator ? FATOR() : {}) });

const chamar = async (method, acao, token, { body, query } = {}) => {
  const ctx = { bindingData: { acao }, log: Object.assign(() => { }, { error() { }, warn() { }, info() { } }) };
  const headers = token ? { "x-auth-token": token } : {};
  await rota(ctx, { method, headers, query: query || {}, body });
  return ctx.res;
};
const PNG = { tipo: "image/png", nome: "boleto-luz.png",
  base64: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]).toString("base64") };
const LUZ = { tipoId: 1, detalhe: "conta de janeiro", valor: "180,00", dia: "2027-02-15", quemPaga: "GERAL", repete: true };
const nenhumAtoNoBanco = () => {
  for (const f of ["cadastrar", "conferir", "naoHouve", "anexarNota", "tirarRepeticao", "aceitar", "naoAceitar", "autorizar", "naoAutorizar", "pagar",
    "tipoNovo", "tipoDesligar", "tipoLigar", "mudarLimite"]) expect(db[f]).not.toHaveBeenCalled();
};

beforeEach(() => jest.clearAllMocks());

describe("a porta da rota das despesas (#137)", () => {
  test("sem sessão: 401, mesmo numa ação que não existe", async () => {
    expect((await chamar("GET", "", null)).status).toBe(401);
    expect((await chamar("POST", "nao-existe", null, { body: {} })).status).toBe(401);
  });
  test("sem o Financeiro nem as Despesas: 403 em tudo, mesmo numa ação que não existe, e nada vai ao banco", async () => {
    const t = sessao(["pessoas"]);
    for (const [m, a] of [["GET", ""], ["GET", "fila"], ["POST", "cadastrar"], ["POST", "pagar"], ["POST", "nao-existe"], ["GET", "nao-existe"]]) {
      expect((await chamar(m, a, t, { body: LUZ })).status).toBe(403);
    }
    nenhumAtoNoBanco();
  });
  test("com o Financeiro, a ação que não existe é 404", async () => {
    expect((await chamar("GET", "nao-existe", LOCAL())).status).toBe(404);
    expect((await chamar("POST", "nao-existe", LOCAL(), { body: {} })).status).toBe(404);
    expect((await chamar("DELETE", "", LOCAL())).status).toBe(404);
  });
  test("o tesoureiro da congregação só com o Financeiro (o perfil sem as Despesas): 403 em tudo, mesmo numa ação que não existe", async () => {
    const t = sessao(["financeiro"]);
    for (const [m, a] of [["GET", ""], ["GET", "area"], ["GET", "tipos"], ["GET", "ver"], ["POST", "cadastrar"], ["POST", "nao-existe"], ["GET", "nao-existe"]]) {
      expect([m, a, (await chamar(m, a, t, { body: LUZ, query: { id: "7" } })).status]).toEqual([m, a, 403]);
    }
    expect(db.painel).not.toHaveBeenCalled();
    expect(db.ver).not.toHaveBeenCalled();
    nenhumAtoNoBanco();
  });
  test("o dirigente só com as Despesas (sem o Financeiro) lê o painel e cadastra a luz", async () => {
    const g = await chamar("GET", "", DIRIGENTE());
    expect([g.status, g.body.cadastra]).toEqual([200, true]);
    const r = await chamar("POST", "cadastrar", DIRIGENTE(), { body: LUZ });
    expect(r.status).toBe(201);
    expect(db.cadastrar.mock.calls[0][1]).toMatchObject({ congregacaoId: 11, por: 81234, pelaArea: false });
  });
  test("quem só VÊ as despesas lê o painel (sem cadastrar), mas não grava (403, nada vai ao banco)", async () => {
    const t = sessao(["despesas_ver"]);
    const g = await chamar("GET", "", t);
    expect([g.status, g.body.cadastra]).toEqual([200, false]);
    expect(db.painel).toHaveBeenCalledTimes(1);
    for (const a of ["cadastrar", "conferir", "nao-houve", "anexar-nota", "tirar-repeticao"]) expect((await chamar("POST", a, t, { body: LUZ })).status).toBe(403);
    nenhumAtoNoBanco();
  });
});

// O I-1 do portão (22/12/2026): o Secretário Geral, que só VÊ o Financeiro na Geral (a 303), e que também tem as despesas de uma congregação (o dirigente,
// a secretaria local). A leitura e o ato saem da mesma regra: ele lê a Geral sem poder nenhum a mais nela, e cadastra na congregação dele.
describe("quem só vê o Financeiro na Geral e tem as despesas de uma congregação (o I-1 do portão)", () => {
  const PROPRIA = { origem: "PROPRIA", permissoes: ["financeiro_ver", "pessoas"], nivel: "GLOBAL", escopoCongregacoes: "TODAS" };
  const duplo = (chave = "despesas", nivel = "CONGREGACAO", escopo = ["Vila Nova"], propria = PROPRIA) => sessao([...propria.permissoes, chave], { membroId: 60005, nivel: "GLOBAL", escopoCongregacoes: "TODAS",
    concessoes: [propria, { origem: "CARGO", permissoes: [chave], nivel, escopoCongregacoes: escopo }] });
  test("a leitura diz que ele cadastra na congregação dele, e só nela", async () => {
    const f = await chamar("GET", "fila", duplo());
    expect([f.status, f.body.minhas]).toEqual([200, { pelaArea: false, congregacoes: [{ id: 11, nome: "Vila Nova" }] }]);
    const minha = await chamar("GET", "", duplo(), { query: { minhas: "1" } });
    expect([minha.status, minha.body.cadastra, db.painel.mock.calls[0][1].congregacaoId]).toEqual([200, true, 11]);
    expect((await chamar("GET", "", duplo(), { query: { congregacaoId: "11" } })).body.cadastra).toBe(true);
    // a visão da Geral continua: a outra congregação ele lê, sem o cadastrar
    const outra = await chamar("GET", "", duplo(), { query: { congregacaoId: "31" } });
    expect([outra.status, outra.body.cadastra]).toEqual([200, false]);
    // na visão da congregação, a de fora é o mesmo 404
    expect((await chamar("GET", "", duplo(), { query: { minhas: "1", congregacaoId: "31" } })).status).toBe(404);
  });
  test("o ato é o que a leitura disse: cadastra em Vila Nova (201), e na outra é o 404", async () => {
    expect((await chamar("POST", "cadastrar", duplo(), { body: LUZ })).status).toBe(201);
    expect(db.cadastrar.mock.calls[0][1]).toMatchObject({ congregacaoId: 11, por: 60005, pelaArea: false });
    expect((await chamar("POST", "cadastrar", duplo(), { body: { ...LUZ, congregacaoId: 31 } })).status).toBe(404);
    expect(db.cadastrar).toHaveBeenCalledTimes(1);
  });
  test("na Geral ele não ganha poder nenhum: aceitar, pagar, autorizar, os tipos e o valor são 403", async () => {
    for (const a of ["aceitar", "nao-aceitar", "pagar", "autorizar", "nao-autorizar", "tipo-novo", "tipo-desligar", "tipo-ligar", "limite"]) {
      expect([a, (await chamar("POST", a, duplo(), { body: { id: 7, jeito: "COMUM", motivo: "x", nome: "x", valor: "1,00", minhas: "1" }, query: { minhas: "1" } })).status]).toEqual([a, 403]);
    }
    nenhumAtoNoBanco();
  });
  test("pela área: a leitura traz só a área dele, com quem ele pode cadastrar", async () => {
    const t = duplo("despesas", "AREA", ["Vila Nova", "Monte Sião"]);
    expect((await chamar("GET", "fila", t)).body.minhas).toEqual({ pelaArea: true, congregacoes: [{ id: 11, nome: "Vila Nova" }, { id: 12, nome: "Monte Sião" }] });
    const a = await chamar("GET", "area", t, { query: { minhas: "1" } });
    expect([a.status, a.body.cadastraEm, db.area.mock.calls[0][1].map((c) => c.id)]).toEqual([200, [11, 12], [11, 12]]);
    expect((await chamar("GET", "area", t)).body.cadastraEm).toEqual([11, 12]);
    expect(db.area.mock.calls[1][1]).toHaveLength(3);
  });
  test("com as despesas só para ver, ou com o Financeiro de verdade na Geral: não cadastra, nem na leitura nem no ato", async () => {
    const soVe = duplo("despesas_ver"), geral = duplo("despesas", "CONGREGACAO", ["Vila Nova"], { ...PROPRIA, permissoes: ["financeiro"] });
    for (const t of [soVe, geral]) {
      expect((await chamar("GET", "fila", t)).body.minhas).toBeNull();
      expect((await chamar("GET", "", t, { query: { congregacaoId: "11" } })).body.cadastra).toBe(false);
      expect((await chamar("GET", "area", t)).body.cadastraEm).toEqual([]);
      expect((await chamar("POST", "cadastrar", t, { body: LUZ })).status).toBe(403);
    }
    nenhumAtoNoBanco();
  });
  test("quem vê a área e cadastra só na congregação dele: o cadastrar aparece só na dele", async () => {
    const t = sessao(["despesas_ver", "despesas"], { membroId: 60006, nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"], concessoes: [
      { origem: "PROPRIA", permissoes: ["despesas_ver"], nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"] },
      { origem: "CARGO", permissoes: ["despesas"], nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] }] });
    expect((await chamar("GET", "area", t)).body.cadastraEm).toEqual([11]);
    expect((await chamar("GET", "", t, { query: { congregacaoId: "12" } })).body.cadastra).toBe(false);
    expect((await chamar("POST", "cadastrar", t, { body: { ...LUZ, congregacaoId: 12 } })).status).toBe(404);
  });
});

describe("a congregação e a área cadastram; a Geral não", () => {
  test("a tesoureira de Vila Nova cadastra a luz (201): a congregação dela vem sozinha, com quem fez", async () => {
    const r = await chamar("POST", "cadastrar", LOCAL(), { body: LUZ });
    expect(r.status).toBe(201);
    expect(db.cadastrar).toHaveBeenCalledTimes(1);
    expect(db.cadastrar.mock.calls[0][1]).toMatchObject({ congregacaoId: 11, por: 81234, pelaArea: false, nota: null });
  });
  test("com a foto do boleto: a nota conferida vai ao banco com o nome do arquivo e o lugar da nota", async () => {
    const r = await chamar("POST", "cadastrar", LOCAL(), { body: { ...LUZ, nota: PNG } });
    expect(r.status).toBe(201);
    const a = db.cadastrar.mock.calls[0][1];
    expect(a.nota).toMatchObject({ tipo: "image/png" });
    expect(Buffer.isBuffer(a.nota.buffer)).toBe(true);
    expect(a.arquivo).toBe("boleto-luz.png");
    expect(typeof a.guardar).toBe("function");
    expect(typeof a.apagar).toBe("function");
  });
  test("o anexo quebrado é recusado antes de subir (422), e o que não é foto nem PDF também", async () => {
    for (const nota of [{ tipo: "text/plain", base64: "aGVsbG8=", nome: "x.txt" }, { tipo: "image/png", base64: "aGVsbG8=", nome: "x.png" }, "lixo", [1]]) {
      expect((await chamar("POST", "cadastrar", LOCAL(), { body: { ...LUZ, nota } })).status).toBe(422);
    }
    expect((await chamar("POST", "cadastrar", LOCAL(), { body: { ...LUZ, nota: { ...PNG, nome: "" } } })).status).toBe(422);
    nenhumAtoNoBanco();
  });
  test("a área cadastra em nome de uma congregação dela (marcada como pela área)", async () => {
    const r = await chamar("POST", "cadastrar", AREA(), { body: { ...LUZ, congregacaoId: 12 } });
    expect(r.status).toBe(201);
    expect(db.cadastrar.mock.calls[0][1]).toMatchObject({ congregacaoId: 12, pelaArea: true, por: 81234 });
  });
  test("a área sem dizer a congregação: 422 (ela tem várias), e nada vai ao banco", async () => {
    expect((await chamar("POST", "cadastrar", AREA(), { body: LUZ })).status).toBe(422);
    nenhumAtoNoBanco();
  });
  test("fora do escopo e a que não existe: o mesmo 404, e nada vai ao banco (nem o lixo no id)", async () => {
    const fora = await chamar("POST", "cadastrar", AREA(), { body: { ...LUZ, congregacaoId: 31 } });
    const naoExiste = await chamar("POST", "cadastrar", AREA(), { body: { ...LUZ, congregacaoId: 99999 } });
    expect(fora.status).toBe(404);
    expect(naoExiste.status).toBe(404);
    expect(fora.body).toEqual(naoExiste.body);
    for (const lixo of ["11;DROP TABLE FinDespesas", "11 OR 1=1", -11, 1.5, { id: 11 }]) {
      expect((await chamar("POST", "cadastrar", AREA(), { body: { ...LUZ, congregacaoId: lixo } })).status).toBe(404);
    }
    nenhumAtoNoBanco();
  });
  test("a Geral não cadastra (403): quem cadastra é a congregação ou a área", async () => {
    expect((await chamar("POST", "cadastrar", GERAL(), { body: { ...LUZ, congregacaoId: 11 } })).status).toBe(403);
    expect((await chamar("POST", "conferir", GERAL(), { body: { serieId: 5, valor: "104,90" } })).status).toBe(403);
    nenhumAtoNoBanco();
  });
  test("a região (acima da área, abaixo da Geral) acompanha, não cadastra", async () => {
    expect((await chamar("POST", "cadastrar", REGIAO(), { body: { ...LUZ, congregacaoId: 11 } })).status).toBe(403);
    expect((await chamar("GET", "area", REGIAO())).status).toBe(200);
    nenhumAtoNoBanco();
  });
  test("conferir, não houve, anexar a nota e tirar a repetição: a congregação faz, com quem fez; o id de lixo é 404", async () => {
    expect((await chamar("POST", "conferir", LOCAL(), { body: { serieId: 5, valor: "104,90", dia: "2027-02-15" } })).status).toBe(201);
    expect(db.conferir.mock.calls[0][2]).toMatchObject({ serieId: 5, por: 81234, pelaArea: false });
    expect((await chamar("POST", "nao-houve", LOCAL(), { body: { serieId: 5 } })).status).toBe(200);
    expect(db.naoHouve.mock.calls[0][2]).toEqual({ serieId: 5, por: 81234 });
    expect((await chamar("POST", "anexar-nota", LOCAL(), { body: { id: 7, nota: PNG } })).status).toBe(200);
    expect(db.anexarNota.mock.calls[0][2]).toMatchObject({ id: 7, por: 81234, arquivo: "boleto-luz.png" });
    expect((await chamar("POST", "tirar-repeticao", LOCAL(), { body: { id: 7 } })).status).toBe(200);
    expect(db.tirarRepeticao.mock.calls[0][2]).toEqual({ id: 7, por: 81234 });
    jest.clearAllMocks();
    for (const [a, corpo] of [["conferir", { serieId: "5;--", valor: "1" }], ["nao-houve", { serieId: "x" }], ["anexar-nota", { id: -1, nota: PNG }],
      ["tirar-repeticao", { id: "7 OR 1=1" }]]) expect((await chamar("POST", a, LOCAL(), { body: corpo })).status).toBe(404);
    expect((await chamar("POST", "anexar-nota", LOCAL(), { body: { id: 7 } })).status).toBe(422);
    nenhumAtoNoBanco();
  });
  test("o ato que não acha a despesa (ou fora do escopo) responde 404; o conflito, 409; a recusa, 422", async () => {
    db.tirarRepeticao.mockResolvedValueOnce({ sucesso: false, naoExiste: true });
    expect((await chamar("POST", "tirar-repeticao", LOCAL(), { body: { id: 7 } })).status).toBe(404);
    db.naoHouve.mockResolvedValueOnce({ sucesso: false, conflito: true, mensagem: "Não há." });
    expect((await chamar("POST", "nao-houve", LOCAL(), { body: { serieId: 5 } })).status).toBe(409);
    db.cadastrar.mockResolvedValueOnce({ sucesso: false, mensagem: "Escolha o tipo na lista." });
    const r = await chamar("POST", "cadastrar", LOCAL(), { body: LUZ });
    expect(r.status).toBe(422);
    expect(r.body.mensagem).toBe("Escolha o tipo na lista.");
  });
});

describe("as leituras: a congregação vê o que é dela; a fila é da Geral", () => {
  test("o painel da congregação: a de quem tem uma só vem sozinha; outra congregação é 404", async () => {
    expect((await chamar("GET", "", LOCAL())).status).toBe(200);
    expect(db.painel.mock.calls[0][1]).toMatchObject({ congregacaoId: 11 });
    expect((await chamar("GET", "", LOCAL(), { query: { congregacaoId: "31" } })).status).toBe(404);
    expect((await chamar("GET", "", LOCAL(), { query: { congregacaoId: "1;DROP" } })).status).toBe(404);
    expect(db.painel).toHaveBeenCalledTimes(1);
  });
  test("o mês pedido vai ao banco só quando é um mês de verdade (o lixo é 422)", async () => {
    expect((await chamar("GET", "", LOCAL(), { query: { mes: "2027-02-01" } })).status).toBe(200);
    expect(db.painel.mock.calls[0][1]).toMatchObject({ mes: "2027-02-01" });
    for (const mes of ["2027-02-15", "fevereiro", "2027-13-01"]) expect((await chamar("GET", "", LOCAL(), { query: { mes } })).status).toBe(422);
  });
  test("a área acompanha as congregações dela (só as do escopo vão ao banco)", async () => {
    expect((await chamar("GET", "area", AREA())).status).toBe(200);
    expect(db.area.mock.calls[0][1].map((c) => c.id)).toEqual([11, 12]);
  });
  test("a fila da Tesouraria Geral: só a Geral (a congregação e a área, 403)", async () => {
    expect((await chamar("GET", "fila", LOCAL())).status).toBe(403);
    expect((await chamar("GET", "fila", AREA())).status).toBe(403);
    expect(db.fila).not.toHaveBeenCalled();
    expect((await chamar("GET", "fila", GERAL())).status).toBe(200);
    // a fila sabe quem está vendo: a que a própria pessoa autorizou não oferece o pagar
    expect(db.fila.mock.calls[0][1]).toEqual({ por: 60001 });
  });
  test("a fila diz se quem vê é o Presidente (a tela dele: as despesas para autorizar); a Tesouraria Geral, não", async () => {
    expect((await chamar("GET", "fila", GERAL())).body.ehPresidente).toBe(false);
    expect((await chamar("GET", "fila", PRESIDENTE(false))).body.ehPresidente).toBe(true);
  });
  test("ver, a nota e o comprovante: pelo id, com quem pede (o escopo é conferido no banco); o lixo é 404", async () => {
    expect((await chamar("GET", "ver", LOCAL(), { query: { id: "7" } })).status).toBe(200);
    expect(db.ver.mock.calls[0].slice(2)).toEqual([7]);
    expect((await chamar("GET", "nota", LOCAL(), { query: { id: "7" } })).status).toBe(200);
    expect(db.arquivo.mock.calls[0].slice(2)).toEqual([7, "nota"]);
    expect((await chamar("GET", "comprovante", LOCAL(), { query: { id: "7" } })).status).toBe(200);
    expect(db.arquivo.mock.calls[1].slice(2)).toEqual([7, "comprovante"]);
    for (const a of ["ver", "nota", "comprovante"]) expect((await chamar("GET", a, LOCAL(), { query: { id: "7'--" } })).status).toBe(404);
    db.ver.mockResolvedValueOnce({ sucesso: false, naoExiste: true });
    expect((await chamar("GET", "ver", LOCAL(), { query: { id: "8" } })).status).toBe(404);
  });
  test("nenhuma lista do contador na rota das despesas (o do contador é só da Geral)", async () => {
    for (const a of ["contador", "falta", "para-o-contador"]) expect((await chamar("GET", a, LOCAL())).status).toBe(404);
  });
});

describe("a Tesouraria Geral aceita e paga; o Presidente autoriza", () => {
  test("aceitar e não aceitar: só a Geral (a congregação e a área, 403)", async () => {
    for (const t of [LOCAL(), AREA()]) {
      expect((await chamar("POST", "aceitar", t, { body: { id: 7, jeito: "COMUM" } })).status).toBe(403);
      expect((await chamar("POST", "nao-aceitar", t, { body: { id: 7, motivo: "x" } })).status).toBe(403);
    }
    nenhumAtoNoBanco();
    expect((await chamar("POST", "aceitar", GERAL(), { body: { id: 7, jeito: "COMUM" } })).status).toBe(200);
    expect(db.aceitar.mock.calls[0][1]).toMatchObject({ id: 7, por: 60001, dados: { id: 7, jeito: "COMUM" } });
    expect((await chamar("POST", "nao-aceitar", GERAL(), { body: { id: 7, motivo: "falta o orçamento" } })).status).toBe(200);
    expect(db.naoAceitar.mock.calls[0][1]).toMatchObject({ id: 7, por: 60001 });
  });
  test("pagar ou repor: só a Geral, com o comprovante opcional (conferido) e o lugar dele", async () => {
    expect((await chamar("POST", "pagar", LOCAL(), { body: { id: 7, de: "CONTA_GERAL" } })).status).toBe(403);
    expect((await chamar("POST", "pagar", AREA(), { body: { id: 7, de: "CONTA_GERAL" } })).status).toBe(403);
    nenhumAtoNoBanco();
    expect((await chamar("POST", "pagar", GERAL(), { body: { id: 7, de: "CONTA_GERAL" } })).status).toBe(200);
    expect(db.pagar.mock.calls[0][1]).toMatchObject({ id: 7, por: 60001, comprovante: null });
    expect((await chamar("POST", "pagar", GERAL(), { body: { id: 7, de: "CONTA_GERAL", comprovante: PNG } })).status).toBe(200);
    expect(db.pagar.mock.calls[1][1]).toMatchObject({ arquivo: "boleto-luz.png", comprovante: { tipo: "image/png" } });
    expect((await chamar("POST", "pagar", GERAL(), { body: { id: 7, de: "CONTA_GERAL", comprovante: { tipo: "image/gif", base64: "R0lG" } } })).status).toBe(422);
    expect(db.pagar).toHaveBeenCalledTimes(2);
    // #354: a nota que faltava vai junto do pagamento, conferida como as outras, e no lugar dela (não no do comprovante)
    expect(db.pagar.mock.calls[0][1]).toMatchObject({ nota: null, notaArquivo: null });
    expect((await chamar("POST", "pagar", GERAL(), { body: { id: 7, de: "CONTA_GERAL", nota: PNG } })).status).toBe(200);
    const comNota = db.pagar.mock.calls[2][1];
    expect(comNota).toMatchObject({ notaArquivo: "boleto-luz.png", nota: { tipo: "image/png" }, comprovante: null });
    expect(comNota.guardarNota).not.toBe(comNota.guardar);
    expect((await chamar("POST", "pagar", GERAL(), { body: { id: 7, de: "CONTA_GERAL", nota: { tipo: "image/gif", base64: "R0lG" } } })).status).toBe(422);
    expect(db.pagar).toHaveBeenCalledTimes(3);
  });
  test("quem só VÊ o Financeiro na Geral (o Secretário Geral) lê a fila, e não aceita, não recusa nem paga (403)", async () => {
    const t = GERAL({ permissoes: ["financeiro_ver"] });
    expect((await chamar("GET", "fila", t)).status).toBe(200);
    for (const [a, corpo] of [["aceitar", { id: 7, jeito: "COMUM" }], ["nao-aceitar", { id: 7, motivo: "sem nota" }], ["pagar", { id: 7, de: "CAIXA" }]]) {
      expect((await chamar("POST", a, t, { body: corpo })).status).toBe(403);
    }
    nenhumAtoNoBanco();
  });
  test("a caixinha das despesas num papel da Geral (sem o Financeiro) não faz os atos da Geral nem cadastra (403)", async () => {
    const t = GERAL({ permissoes: ["despesas"] });
    expect((await chamar("GET", "fila", t)).status).toBe(403);
    for (const [a, corpo] of [["aceitar", { id: 7, jeito: "COMUM" }], ["pagar", { id: 7, de: "CAIXA" }], ["cadastrar", { ...LUZ, congregacaoId: 11 }]]) {
      expect((await chamar("POST", a, t, { body: corpo })).status).toBe(403);
    }
    nenhumAtoNoBanco();
  });
  test("o id de lixo nos atos da Geral é 404, sem ir ao banco", async () => {
    for (const a of ["aceitar", "nao-aceitar", "pagar", "autorizar", "nao-autorizar"]) {
      expect((await chamar("POST", a, PRESIDENTE(), { body: { id: "7;DELETE", jeito: "COMUM", motivo: "x", de: "ESPECIE" } })).status).toBe(404);
    }
    nenhumAtoNoBanco();
  });
  test("autorizar: só o Presidente (a Tesouraria Geral, 403), e com a confirmação reforçada (sem ela, 428)", async () => {
    expect((await chamar("POST", "autorizar", GERAL(FATOR()), { body: { id: 7 } })).status).toBe(403);
    expect((await chamar("POST", "nao-autorizar", GERAL(FATOR()), { body: { id: 7, motivo: "não agora" } })).status).toBe(403);
    expect((await chamar("POST", "autorizar", LOCAL(), { body: { id: 7 } })).status).toBe(403);
    const sem = await chamar("POST", "autorizar", PRESIDENTE(false), { body: { id: 7 } });
    expect(sem.status).toBe(428);
    expect(sem.body.precisaFator).toBe(true);
    nenhumAtoNoBanco();
    expect((await chamar("POST", "autorizar", PRESIDENTE(), { body: { id: 7 } })).status).toBe(200);
    expect(db.autorizar.mock.calls[0][1]).toEqual({ id: 7, por: 70001 });
    expect((await chamar("POST", "nao-autorizar", PRESIDENTE(false), { body: { id: 7, motivo: "não agora" } })).status).toBe(200);
    expect(db.naoAutorizar.mock.calls[0][1]).toMatchObject({ id: 7, por: 70001 });
  });
});

describe("os tipos de despesa e o valor do Presidente", () => {
  test("a lista de tipos: quem tem as Despesas lê (a congregação escolhe dela), e a Geral", async () => {
    expect((await chamar("GET", "tipos", LOCAL())).status).toBe(200);
    expect((await chamar("GET", "tipos", DIRIGENTE())).status).toBe(200);
    expect((await chamar("GET", "tipos", sessao(["despesas_ver"]))).status).toBe(200);
    expect((await chamar("GET", "tipos", GERAL())).status).toBe(200);
  });
  test("tipo novo, desligar e ligar: só a Geral", async () => {
    for (const [a, corpo] of [["tipo-novo", { nome: "Dedetização" }], ["tipo-desligar", { id: 5, motivo: "não usamos mais" }], ["tipo-ligar", { id: 5 }]]) {
      expect((await chamar("POST", a, LOCAL(), { body: corpo })).status).toBe(403);
      expect((await chamar("POST", a, AREA(), { body: corpo })).status).toBe(403);
    }
    nenhumAtoNoBanco();
    expect((await chamar("POST", "tipo-novo", GERAL(), { body: { nome: "Dedetização", exemplo: "a visita do mês" } })).status).toBe(201);
    expect(db.tipoNovo.mock.calls[0][1]).toMatchObject({ por: 60001, dados: { nome: "Dedetização" } });
    expect((await chamar("POST", "tipo-desligar", GERAL(), { body: { id: 5, motivo: "não usamos mais" } })).status).toBe(200);
    expect(db.tipoDesligar.mock.calls[0][1]).toMatchObject({ id: 5, por: 60001 });
    expect((await chamar("POST", "tipo-ligar", GERAL(), { body: { id: 5 } })).status).toBe(200);
    expect((await chamar("POST", "tipo-ligar", GERAL(), { body: { id: "5 OR 1=1" } })).status).toBe(404);
  });
  test("o valor do Presidente: a Geral vê com as mudanças; a congregação, não (403)", async () => {
    expect((await chamar("GET", "limite", LOCAL())).status).toBe(403);
    expect((await chamar("GET", "limite", AREA())).status).toBe(403);
    expect((await chamar("GET", "limite", GERAL())).status).toBe(200);
  });
  test("o valor do Presidente diz se quem vê é o Presidente (a tela de Parâmetros: só ele muda; a Geral só vê)", async () => {
    expect((await chamar("GET", "limite", GERAL())).body.ehPresidente).toBe(false);
    expect((await chamar("GET", "limite", PRESIDENTE(false))).body.ehPresidente).toBe(true);
  });
  test("mudar o valor: só o Presidente, com a confirmação reforçada", async () => {
    expect((await chamar("POST", "limite", GERAL(FATOR()), { body: { valor: "2.000,00" } })).status).toBe(403);
    expect((await chamar("POST", "limite", PRESIDENTE(false), { body: { valor: "2.000,00" } })).status).toBe(428);
    nenhumAtoNoBanco();
    expect((await chamar("POST", "limite", PRESIDENTE(), { body: { valor: "2.000,00" } })).status).toBe(200);
    expect(db.mudarLimite.mock.calls[0][1]).toEqual({ dados: { valor: "2.000,00" }, por: 70001 });
  });
});
