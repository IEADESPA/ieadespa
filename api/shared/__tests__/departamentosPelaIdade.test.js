// #244 — os departamentos pela idade: de que idade é cada um na tela (o mais novo tira a faixa dele dos outros), o que se pode criar, quem entra na rota e a
// migração 233. A conta das pessoas (quem casa, 29/02, sem data, sem sexo) é SQL: a prova está em tools/e2e-localdb/e2e-244-departamentos-idade.js.
const fs = require("fs");
const path = require("path");
const D = require("../departamentosIgreja");

const OS_4 = [{ id: 1, de: 0, ate: 11, sexo: null }, { id: 2, de: 12, ate: 30, sexo: null }, { id: 3, de: 31, ate: null, sexo: "F" }, { id: 4, de: 31, ate: null, sexo: "M" }];
const textos = (deps) => { const f = D.faixas(deps); return deps.map((d) => D.textoDaFaixa(f.get(d.id))); };
const com = (de, ate, sexo = null, id = 9) => [...OS_4, { id, de, ate, sexo }];

describe("de que idade é cada departamento", () => {
  test("os 4: até 11, de 12 a 30, e de 31 em diante as mulheres e os homens", () => {
    expect(textos(OS_4)).toEqual(["até 11 anos", "de 12 a 30 anos", "mulheres, de 31 anos em diante", "homens, de 31 anos em diante"]);
  });
  test("o criado tira a faixa dele do que já existe; o resto não muda", () => {
    expect(textos(com(12, 17))).toEqual(["até 11 anos", "de 18 a 30 anos", "mulheres, de 31 anos em diante", "homens, de 31 anos em diante", "de 12 a 17 anos"]);
    expect(textos(com(10, 13)).slice(0, 2)).toEqual(["até 9 anos", "de 14 a 30 anos"]);
    expect(textos(com(60, null)).slice(2)).toEqual(["mulheres, de 31 a 59 anos", "homens, de 31 a 59 anos", "de 60 anos em diante"]);
    expect(textos(com(60, null, "F")).slice(2)).toEqual(["mulheres, de 31 a 59 anos", "homens, de 31 anos em diante", "mulheres, de 60 anos em diante"]);
  });
  test("não sobra faixa: partido em dois, engolido inteiro, ou só de um dos sexos num que é dos dois", () => {
    expect(D.faixas(com(15, 20)).get(2)).toEqual({ sobra: false });
    expect(D.faixas(com(12, 30)).get(2)).toEqual({ sobra: false });
    expect(D.faixas(com(12, 17, "F")).get(2)).toEqual({ sobra: false });
  });
  test("quem não é por idade (a secretaria) não entra na conta", () => {
    expect(D.faixas([...OS_4, { id: 5, de: null, ate: null, sexo: null }]).has(5)).toBe(false);
    expect(D.textoDaFaixa(undefined)).toBe("");
  });
});

describe("o pedido de criar", () => {
  const PEDIDO = { tipo: "DEPARTAMENTO", nome: "União de Adolescentes", de: "12", ate: "17", paraQuem: "TODOS", porQue: "Os adolescentes somem no meio dos jovens." };
  const ler = (x) => D.lerNovo({ ...PEDIDO, ...x });
  test("o do desenho", () => {
    expect(ler()).toEqual({ tipo: "DEPARTAMENTO", nome: "União de Adolescentes", sigla: "UNIAO_DE_ADOLESCENTES", de: 12, ate: 17, sexo: null, servico: null, porQue: PEDIDO.porQue });
    expect(ler({ ate: "120", paraQuem: "MULHERES" })).toMatchObject({ ate: null, sexo: "F" });
  });
  test("a secretaria diz o serviço, e não a idade", () => {
    expect(ler({ tipo: "SECRETARIA_ADJUNTA", nome: "Capelania", servico: "visitas ao hospital" })).toMatchObject({ de: null, ate: null, sexo: null, servico: "visitas ao hospital" });
    expect(ler({ tipo: "SECRETARIA_ADJUNTA", nome: "Capelania", servico: " " }).erro).toMatch(/serviço/);
  });
  test("casais, coral, banda, louvor e coreografia são equipes, com ou sem acento", () => {
    for (const nome of ["Departamento de casais", "CASAL feliz", "Coral da Igreja", "Louvor", "Bandas", "Coreografias da Sede", "Jovens casados"]) expect(ler({ nome }).erro).toMatch(/Equipes/);
    for (const nome of ["Casa do Pão", "Terceira Idade", "Bandeirantes"]) expect(ler({ nome }).erro).toBeUndefined();
  });
  test("sem o porquê, sem a idade, invertida ou lixo: recusa com a frase", () => {
    expect(ler({ porQue: "porque" }).erro).toMatch(/por que criar/);
    expect(ler({ de: "" }).erro).toMatch(/a partir de que idade/);
    expect(ler({ ate: "" }).erro).toMatch(/até que idade/i);
    expect(ler({ de: "18", ate: "12" }).erro).toMatch(/maior/);
    for (const x of [{ de: "-1" }, { de: "1.5" }, { de: "121" }, { de: {} }, { ate: [17] }, { paraQuem: "constructor" }, { paraQuem: "__proto__" }, { tipo: "OUTRO" }, { nome: "x" }, { nome: "..." }, { nome: "a".repeat(61) }, { nome: 5 }]) expect(ler(x).erro).toBeTruthy();
    for (const x of [null, [], "x", 3]) expect(D.lerNovo(x).erro).toBeTruthy();
  });
});

describe("a recusa e o Excluir dizem a verdade", () => {
  const LINHAS = [[1, "UCADESPA", "União de Crianças", 0, 11], [2, "UMADESPA", "União de Mocidade", 12, 30], [3, "USADESPA", "União de Senhoras", 31, null, "F"], [4, "UHADESPA", "União de Homens", 31, null, "M"], [9, "CAPELANIA", "Capelania", null, null, null, "2026-12-28"]]
    .map(([DepartamentoId, Sigla, Nome, IdadeDe, IdadeAte, Sexo = null, CriadoEm = null]) => ({ DepartamentoId, Sigla, Nome, Tipo: IdadeDe === null ? "SECRETARIA_ADJUNTA" : "DEPARTAMENTO", IdadeDe, IdadeAte, Sexo, CriadoEm }));
  const banco = (usos = [], linhas = LINHAS) => ({ request: () => { const r = { input: () => r, query: async (t) => ({ recordset: /IdadeDe, IdadeAte, Sexo, Servico/.test(t) ? linhas : /sys\.foreign_keys/.test(t) ? usos : [] }) }; return r; } });
  const recusa = async (de, ate, sexo) => (await D.previa(() => banco().request(), { de, ate, sexo }, "2027-02-28")).recusa;
  test("só de um dos sexos num que é dos dois: a recusa fala dos homens e das mulheres, e não de dois pedaços", async () => {
    for (const [de, ate] of [[12, 20], [15, 20], [12, 30]]) for (const sexo of ["M", "F"]) {
      const frase = await recusa(de, ate, sexo);
      expect(frase).toMatch(/^Essa idade não dá: União de Mocidade é de 12 a 30 anos, para homens e mulheres, e ficaria com idades diferentes para eles e para elas\./);
      expect(frase).not.toMatch(/pedaços|sem ninguém/);
    }
  });
  test("para todos, partida ou engolida: a frase de sempre", async () => {
    expect(await recusa(15, 20, null)).toMatch(/União de Mocidade é de 12 a 30 anos e ficaria sem ninguém ou partida em dois pedaços/);
    expect(await recusa(12, 30, null)).toMatch(/sem ninguém/);
    expect(await recusa(40, 50, "F")).toMatch(/União de Senhoras é mulheres, de 31 anos em diante e ficaria sem ninguém ou partida/);
  });
  test("as pessoas da ficha não seguram o Excluir: a pergunta ao banco deixa a ficha de fora", async () => {
    const perguntas = [], b = banco();
    await D.listar({ request: () => { const r = b.request(), q = r.query; r.query = (t) => { perguntas.push(t); return q(t); }; return r; } }, "2027-02-28");
    expect(perguntas.find((t) => /sys\.foreign_keys/.test(t))).toMatch(/NOT IN \([^;]*dbo\.MembroReferencia/);
  });
  test("a prévia do excluir: para onde vai cada um, quem fica sem, e a faixa com que o outro volta", async () => {
    const criado = { DepartamentoId: 9, Sigla: "ADOL", Nome: "União de Adolescentes", Tipo: "DEPARTAMENTO", IdadeDe: 12, IdadeAte: 17, Sexo: null, CriadoEm: "2027-01-01" }, linhas = [...LINHAS.slice(0, 4), criado];
    const com9 = (usos = []) => ({ request: () => { const r = { input: () => r, query: async (t) => ({ recordset: /AS N FROM MembroReferencia m CROSS APPLY/.test(t) ? [{ DepartamentoId: 2, N: 261 }, { DepartamentoId: null, N: 3 }]
      : /UPDLOCK/.test(t) ? [criado] : /sys\.foreign_keys/.test(t) ? usos : /FROM Departamentos/.test(t) ? linhas : [] }) }; return r; } });
    expect((await D.previaDeExcluir(com9(), 9, "2027-02-28")).body).toEqual({ sucesso: true, nome: "União de Adolescentes", tipo: "DEPARTAMENTO", total: 264, semDepartamento: 3,
      destinos: [{ nome: "União de Mocidade", curto: "Mocidade", pessoas: 261 }], voltam: [{ nome: "União de Mocidade", curto: "Mocidade", fica: "de 12 a 30 anos" }] });
    expect(await D.previaDeExcluir(com9([{ DepartamentoId: 9 }]), 9, "2027-02-28")).toMatchObject({ status: 409, body: { mensagem: expect.stringMatching(/já tem líder, quem serve, relatório ou dinheiro/) } });
  });
  test("o Excluir só aparece quando nada no banco aponta para o criado, mesmo que a contagem dê zero", async () => {
    const da = async (usos) => (await D.listar(banco(usos), "2027-02-28")).find((d) => d.id === 9);
    expect(await da([])).toMatchObject({ pessoas: 0, podeExcluir: true });
    expect(await da([{ DepartamentoId: 9 }])).toMatchObject({ pessoas: 0, podeExcluir: false });
  });
});

describe("a rota e a migração", () => {
  const { chamar, tokenDe } = (() => {
    process.env.AUTH_SECRET = process.env.AUTH_SECRET || "s".repeat(40);
    const auth = require("../auth"), rota = require("../../DepartamentosIgreja/index.js");
    const conc = (nivel, escopo) => [{ papel: "x", nivel, permissoes: ["pessoas", "estrutura"], escopoCongregacoes: escopo }];
    return {
      tokenDe: (nivel, escopo) => auth.reassinarSessao({ membroId: 7, nome: "Teste", papel: "x", nivel, escopoCongregacoes: escopo, permissoes: ["pessoas", "estrutura"], concessoes: conc(nivel, escopo), termosPendentes: [], mfaEm: Date.now() }),
      chamar: async (token, method, acao, mais = {}) => { const c = { log: Object.assign(() => {}, { error() {}, warn() {} }), bindingData: { acao, ...mais.binding }, res: null }; await rota(c, { method, headers: token ? { "x-auth-token": token } : {}, query: mais.query || {}, body: mais.body }); return c.res; }
    };
  })();
  test("sem entrar, 401; a congregação e a área, 403, sem ir ao banco", async () => {
    for (const [m, a] of [["GET", undefined], ["GET", "previa"], ["GET", "previa-excluir"], ["POST", "criar"], ["POST", "excluir"]]) {
      expect((await chamar(null, m, a)).status).toBe(401);
      expect((await chamar(tokenDe("CONGREGACAO", ["Vila Nova"]), m, a)).status).toBe(403);
      expect((await chamar(tokenDe("AREA", ["Vila Nova", "Betel"]), m, a)).status).toBe(403);
    }
  });
  test("a Geral com lixo: 400 e 404 antes do banco", async () => {
    const t = tokenDe("GLOBAL", "TODAS");
    expect((await chamar(t, "GET", "previa", { query: { de: "12' OR 1=1", ate: "17" } })).status).toBe(400);
    expect((await chamar(t, "POST", "criar", { body: { tipo: "DEPARTAMENTO" } })).status).toBe(400);
    expect((await chamar(t, "POST", "excluir", { binding: { id: "8;DROP" } })).status).toBe(400);
    for (const porQue of [undefined, "engano", "x".repeat(501), {}, ["por engano mesmo"]]) expect((await chamar(t, "POST", "excluir", { binding: { id: "9" }, body: { porQue } })).status).toBe(400);
    expect((await chamar(t, "GET", "previa-excluir", { binding: { id: "9 OR 1=1" } })).status).toBe(400);
    expect((await chamar(t, "GET", "criar")).status).toBe(404);
  });
  test("a 233: as idades da resposta dele, uma vez só, com a volta escrita", () => {
    const sql = fs.readFileSync(path.join(__dirname, "..", "..", "..", "sql", "migrations", "233_departamentos_pela_idade.sql"), "utf8");
    for (const v of ["(N''UCADESPA'', 0, 11, NULL", "(N''UMADESPA'', 12, 30, NULL", "(N''USADESPA'', 31, NULL, N''F''", "(N''UHADESPA'', 31, NULL, N''M''"]) expect(sql).toContain(v);
    expect(sql).toMatch(/\/\* VOLTA-233[\s\S]+VOLTA-233 \*\//);
    expect(sql.split("VOLTA-233 */")[1].match(/\bUPDATE\b/g)).toHaveLength(3);
    expect(sql.split("VOLTA-233 */")[1]).toMatch(/^[\s=-]*SET XACT_ABORT ON;\s+IF COL_LENGTH/);
  });
  test("a regra da idade mora num lugar só: nenhuma tela faz a conta", () => {
    expect(fs.existsSync(path.join(__dirname, "..", "..", "..", "front", "src", "membros", "departamento.ts"))).toBe(false);
  });
});
