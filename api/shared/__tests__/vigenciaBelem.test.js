// O fim do acesso (Lideranca.AtivoAte) no dia de Belém (issue #157, o portão da #147/#148 de 10/12/2026). O acesso vale até o último dia, inclusive
// (shared/sessaoLideranca.js: suspenso quando AtivoAte < hoje, com o hoje de Belém). As consultas antigas comparavam o AtivoAte com o dia do relógio do
// banco (UTC): das 21h à meia-noite do último dia, os avisos, as listas de líderes e as delegações já tratavam o acesso como vencido, 3 horas antes do
// login. Agora todas perguntam o dia por uma função só, a de shared/dataBrasilia.js (a mesma do login): hojeBrasilia() no Node e HOJE_BRASILIA_SQL, o
// mesmo cálculo (a hora UTC menos 3 horas), dentro da consulta. A prova no banco de verdade, com o relógio às 21h, às 23h59 e à 00h00, está no roteiro
// tools/e2e-localdb/e2e-157-vigencia-belem.js.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => ({
  getPool: async () => ({ request: () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; } }),
  sql: new Proxy({}, { get: () => () => undefined })
}));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));

const fs = require("fs");
const path = require("path");
const auth = require("../auth");
const dataBrasilia = require("../dataBrasilia");
const { criarPoolFalso, sqlFalso } = require("./testUtils");
const { criarDelegacao } = require("../delegacoes");
const hDelegacoes = require("../../GestaoDelegacoes/index.js");

const API = path.join(__dirname, "..", "..");
const RELOGIO_DO_BANCO = "(SYSUTCDATETIME|GETDATE|GETUTCDATE|SYSDATETIME|SYSDATETIMEOFFSET|CURRENT_TIMESTAMP)";

function arquivosDaApi(dir = API, lista = []) {
  for (const nome of fs.readdirSync(dir)) {
    if (nome === "node_modules" || nome === "__tests__" || nome.startsWith(".")) continue;
    const caminho = path.join(dir, nome);
    if (fs.statSync(caminho).isDirectory()) arquivosDaApi(caminho, lista);
    else if (nome.endsWith(".js")) lista.push(caminho);
  }
  return lista;
}
const relativo = (c) => path.relative(API, c).split(path.sep).join("/");

// A comparação de uma coluna de vigência com o relógio do banco, como o SQL a lê: o outro lado da comparação inteiro, mesmo quebrado em várias
// linhas, nos dois sentidos ("l.AtivoAte >= CAST(...)", "CAST(...) <= l.AtivoAte", "CAST(...) BETWEEN g.DataInicio AND g.DataFim") e na conta
// ("AtivoAte = DATEADD(month, @m, CAST(...))"). O relógio noutra condição da mesma linha não conta. Devolve as linhas das colunas achadas.
// (O portão de 11/12/2026, M-3: a guarda antiga só via a coluna e o relógio na mesma linha.)
const RELOGIO_NA_CONTA = new RegExp(`\\b${RELOGIO_DO_BANCO}\\s*\\(`, "i");
const PALAVRA_DIREITA = /^\s+(AND|OR|THEN|ELSE|END|WHEN|WHERE|ORDER|GROUP|FROM|JOIN)\b/i;
const PALAVRA_ESQUERDA = /\b(AND|OR|WHEN|WHERE|ON|SET|SELECT|THEN|ELSE|NOT)\s$/i;
const PARA = new Set([",", "`", ";", "\"", "{", "}"]);
function ladoDireito(texto, i) {
  let prof = 0, j = i;
  for (; j < texto.length; j++) {
    const c = texto[j];
    if (c === "(") prof++;
    else if (c === ")") { if (prof === 0) break; prof--; }
    else if (prof === 0 && (PARA.has(c) || PALAVRA_DIREITA.test(texto.slice(j, j + 40)))) break;
  }
  return { fim: j, texto: texto.slice(i, j) };
}
function ladoEsquerdo(texto, k) {
  let prof = 0, j = k - 1;
  for (; j >= 0; j--) {
    const c = texto[j];
    if (c === ")") prof++;
    else if (c === "(") { if (prof === 0) break; prof--; }
    else if (prof === 0 && (PARA.has(c) || PALAVRA_ESQUERDA.test(texto.slice(Math.max(0, j - 7), j + 1)))) break;
  }
  return texto.slice(j + 1, k);
}
function comparacoesComRelogio(texto, colunas) {
  const achadas = new Set();
  const coluna = new RegExp(`(?:\\b\\w+\\.)?\\b(?:${colunas.join("|")})\\b`, "g");
  for (let m; (m = coluna.exec(texto));) {
    const ini = m.index, fim = ini + m[0].length;
    const linha = texto.slice(0, ini).split("\n").length;
    const depois = /^\s*(>=|<=|<>|!=|=|<|>|NOT\s+BETWEEN\b|BETWEEN\b)/i.exec(texto.slice(fim, fim + 20));
    if (depois) {
      const d1 = ladoDireito(texto, fim + depois[0].length);
      let lado = d1.texto;
      if (/BETWEEN/i.test(depois[1])) { const e = /^\s+AND\b/i.exec(texto.slice(d1.fim, d1.fim + 40)); if (e) lado += ladoDireito(texto, d1.fim + e[0].length).texto; }
      if (RELOGIO_NA_CONTA.test(lado)) achadas.add(linha);
    }
    const antes = /(>=|<=|<>|!=|=|<|>|\bBETWEEN)\s*$/i.exec(texto.slice(Math.max(0, ini - 20), ini));
    if (antes && RELOGIO_NA_CONTA.test(ladoEsquerdo(texto, ini - antes[0].length))) achadas.add(linha);
  }
  return [...achadas];
}

// 31/12/2027 é o último dia dos acessos da gestão (a decisão da #148). 21h00 e 23h59 de Belém já são 01/01/2028 em UTC; 00h00 de 01/01 em Belém é 03h00 UTC.
const AS_21H = "2028-01-01T00:00:00Z";
const AS_23H59 = "2028-01-01T02:59:00Z";
const A_MEIA_NOITE = "2028-01-01T03:00:00Z";
const ULTIMO_DIA = "2027-12-31";

function relogio(iso) { jest.useFakeTimers({ now: new Date(iso), doNotFake: ["nextTick", "setImmediate"] }); }
afterEach(() => { jest.useRealTimers(); mockRegras = []; mockConsultas = []; });

describe("a função só: o dia de Belém no Node e na consulta", () => {
  test("HOJE_BRASILIA_SQL é o mesmo cálculo de hojeBrasilia (a hora UTC menos 3 horas), e acessoVigente diz 'até o dia, inclusive'", () => {
    expect(dataBrasilia.HOJE_BRASILIA_SQL).toBe("CAST(DATEADD(HOUR, -3, SYSUTCDATETIME()) AS DATE)");
    expect(dataBrasilia.acessoVigente("l")).toBe(`(l.AtivoAte IS NULL OR l.AtivoAte >= ${dataBrasilia.HOJE_BRASILIA_SQL})`);
    expect(dataBrasilia.acessoVigente()).toBe(`(AtivoAte IS NULL OR AtivoAte >= ${dataBrasilia.HOJE_BRASILIA_SQL})`);
    expect(dataBrasilia.hojeBrasilia(new Date(AS_21H))).toBe(ULTIMO_DIA);
    expect(dataBrasilia.hojeBrasilia(new Date(AS_23H59))).toBe(ULTIMO_DIA);
    expect(dataBrasilia.hojeBrasilia(new Date(A_MEIA_NOITE))).toBe("2028-01-01");
  });
});

describe("a guarda enxerga a comparação como o SQL a lê", () => {
  const achar = (sqlTexto, colunas) => comparacoesComRelogio(sqlTexto, colunas);
  test.each([
    ["numa linha", "WHERE l.MembroId = @m AND (l.AtivoAte IS NULL OR l.AtivoAte >= CAST(SYSUTCDATETIME() AS DATE))", [1], ["AtivoAte"]],
    ["quebrada em duas linhas", "WHERE MembroId = @m AND (AtivoAte IS NULL OR AtivoAte >=\n        CAST(SYSUTCDATETIME() AS DATE))", [1], ["AtivoAte"]],
    ["com o relógio do lado esquerdo", "AND CAST(GETDATE() AS DATE)\n  <= l.AtivoAte", [2], ["AtivoAte"]],
    ["com o GETDATE() de antes", "WHERE l.MembroId = @id AND (l.AtivoAte IS NULL OR l.AtivoAte >= GETDATE())", [1], ["AtivoAte"]],
    ["na conta do prazo", "UPDATE Lideranca SET AtivoAte = DATEADD(month, @duracaoMeses,\n  CAST(SYSUTCDATETIME() AS DATE)) WHERE MembroId = @id", [1], ["AtivoAte"]],
    ["a janela da delegação", "AND g.Status = 'ATIVA' AND CAST(SYSUTCDATETIME() AS DATE) BETWEEN g.DataInicio AND g.DataFim", [1], ["DataInicio", "DataFim"]],
    ["o prazo da recertificação", "WHERE Status = 'PENDENTE' AND Prazo <\n CAST(SYSUTCDATETIME() AS DATE)", [1], ["Prazo"]]
  ])("acha a comparação com o relógio do banco %s", (_n, sqlTexto, linhas, colunas) => {
    expect(achar(sqlTexto, colunas)).toEqual(linhas);
  });
  test.each([
    ["a função única", "WHERE l.MembroId = @id AND ${acessoVigente(\"l\")}"],
    ["o dia de Belém na consulta", "AND (l.AtivoAte IS NULL OR l.AtivoAte >=\n ${HOJE_BRASILIA_SQL})"],
    ["o parâmetro do dia", "AND (l.AtivoAte IS NULL OR l.AtivoAte >= @hoje) AND d.CriadoEm < SYSUTCDATETIME()"],
    ["a coluna lida ao lado de um carimbo", "SELECT CONVERT(varchar(10), l.AtivoAte, 120) AS ativoAte, SYSUTCDATETIME() AS agora FROM Lideranca l"],
    ["o encerramento por parâmetro", "UPDATE Lideranca SET AtivoAte = DATEADD(DAY, -1, @h), AlteradoEm = SYSUTCDATETIME() WHERE MembroId = @id"]
  ])("não acusa %s", (_n, sqlTexto) => {
    expect(achar(sqlTexto, ["AtivoAte"])).toEqual([]);
  });
});

describe("nenhuma consulta compara nem calcula o AtivoAte com o dia do relógio do banco (UTC)", () => {
  const arquivos = arquivosDaApi();
  test("a varredura enxerga a API inteira (as rotas e o shared)", () => {
    expect(arquivos.length).toBeGreaterThan(150);
    expect(arquivos.map(relativo)).toEqual(expect.arrayContaining(["shared/escopo.js", "GestaoDelegacoes/index.js", "GestaoLideranca/index.js"]));
  });
  test("nenhuma consulta compara o AtivoAte com o relógio do banco, nem quebrada em linhas", () => {
    const achados = [];
    for (const c of arquivos) for (const l of comparacoesComRelogio(fs.readFileSync(c, "utf8"), ["AtivoAte"])) achados.push(`${relativo(c)}:${l}`);
    expect(achados).toEqual([]);
  });
  // a vigência das delegações (DelegacoesAcesso: DataInicio e DataFim) e das recertificações de permissão (RecertificacoesAcesso: Prazo) também é a
  // do login, no dia de Belém (o portão de 11/12/2026: I-1, a crise, e M-2, a GestaoCompliance), em todo arquivo que lê essas tabelas
  test.each([["DelegacoesAcesso", ["DataInicio", "DataFim"]], ["RecertificacoesAcesso", ["Prazo"]]])("nos arquivos que leem %s, a vigência não usa o relógio do banco", (tabela, colunas) => {
    const leem = arquivos.filter((c) => fs.readFileSync(c, "utf8").includes(tabela));
    expect(leem.length).toBeGreaterThan(1);
    const achados = [];
    for (const c of leem) for (const l of comparacoesComRelogio(fs.readFileSync(c, "utf8"), colunas)) achados.push(`${relativo(c)}:${l}`);
    expect(achados).toEqual([]);
  });
  test("o prazo em meses do acesso (GestaoLideranca) conta do dia de Belém", () => {
    const texto = fs.readFileSync(path.join(API, "GestaoLideranca", "index.js"), "utf8");
    expect(texto).not.toMatch(new RegExp(`DATEADD\\(month, @duracaoMeses, CAST\\(${RELOGIO_DO_BANCO}\\(\\)`));
    expect(texto.match(/DATEADD\(month, @duracaoMeses, \$\{HOJE_BRASILIA_SQL\}\)/g)).toHaveLength(2);
  });
  test("as delegações perguntam o dia ao hojeBrasilia, não ao relógio do servidor em UTC", () => {
    for (const c of ["GestaoDelegacoes/index.js", "shared/delegacoes.js"]) {
      expect(fs.readFileSync(path.join(API, c), "utf8")).not.toMatch(/new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/);
    }
  });
});

describe("as delegações no último dia, das 21h à meia-noite de Belém", () => {
  const sessao = () => auth.reassinarSessao({ membroId: 5, nome: "Pessoa Teste", termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() },
    nivel: "CONGREGACAO", permissoes: [], escopoCongregacoes: ["Central"], sid: "aaaaaaaa-0000-0000-0000-000000000157" });
  async function abrirDelegacoes() {
    const context = { bindingData: {}, log: Object.assign(() => {}, { error() {}, info() {}, warn() {}, verbose() {} }) };
    await hDelegacoes(context, { method: "GET", query: {}, body: {}, headers: { "x-auth-token": sessao() } });
    return context.res;
  }

  test.each([["21h00", AS_21H], ["23h59", AS_23H59]])("às %s de 31/12: as recebidas e os meus papéis usam o 31/12 de Belém", async (_h, iso) => {
    relogio(iso);
    const r = await abrirDelegacoes();
    expect(r.status).toBe(200);
    const recebidas = mockConsultas.find((c) => /FROM DelegacoesAcesso d[\s\S]*d\.DelegadoMembroId = @membroId/.test(c.sql));
    expect(recebidas.inputs.hoje).toBe(ULTIMO_DIA);
    const meusPapeis = mockConsultas.find((c) => /SELECT l\.LiderancaId AS liderancaId, p\.Nome AS papelNome/.test(c.sql));
    expect(meusPapeis.sql).toContain(dataBrasilia.acessoVigente("l"));
  });

  test("a delegação até 31/12 ainda se cria às 23h59 de 31/12 e já não se cria à 00h00 de 01/01", async () => {
    relogio(AS_23H59);
    const { pool } = criarPoolFalso([[{ MembroId: 5, PapelNivel: "CONGREGACAO" }], [{ DelegacaoId: 157 }]]);
    expect(await criarDelegacao(pool, sqlFalso, { liderancaId: 1, deleganteMembroId: 5, delegadoMembroId: 6, dataInicio: ULTIMO_DIA, dataFim: ULTIMO_DIA }))
      .toEqual({ sucesso: true, delegacaoId: 157 });
    relogio(A_MEIA_NOITE);
    const { pool: p2, chamadas } = criarPoolFalso([]);
    const r = await criarDelegacao(p2, sqlFalso, { liderancaId: 1, deleganteMembroId: 5, delegadoMembroId: 6, dataInicio: ULTIMO_DIA, dataFim: ULTIMO_DIA });
    expect(r.sucesso).toBe(false);
    expect(r.mensagem).toMatch(/já passou/);
    expect(chamadas).toHaveLength(0);
  });
});
