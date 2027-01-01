// As pendências do "Quero me cadastrar" (revisão de 20/11/2026, corrigidas em 21/11/2026), na gravação (shared/preCadastroDb.js), com o banco simulado:
//  (b) a contagem dos limites e a gravação andam na MESMA transação, DEPOIS da trava do formulário (uma rajada não passa do limite);
//  (c) o mesmo envio (EnvioId) repetido devolve o pré-cadastro que já existe, sem contar nem gravar de novo (e o índice único é a última trava);
//  (a) o processamento e a gravação do site têm PRAZO (o fim do tempo fixo da resposta menos a folga): o que não couber é desfeito (banco lento,
//      decisão do responsável de 22/11/2026: "a secretaria aceita depois").
// Contra o SQL Server de verdade (rajadas em vários processos, o reenvio, os tempos medidos): tools/e2e-localdb/e2e-95-sobras-membros.js, parte 5.
let mockLog = [];
let mockResponder = () => [];
let mockFalhar = null;
let mockDemora = () => 0;
jest.mock("../db", () => {
  // limite: o requestTimeout do pedido (o prazo do "Quero me cadastrar"); mockDemora(texto) atrasa a resposta do banco simulado (o banco lento)
  const novaRequisicao = (tx, overrides) => {
    const inputs = {};
    const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
      mockLog.push({ tx: tx ? tx.id : null, sql: texto, inputs: { ...inputs }, limite: overrides && overrides.requestTimeout });
      const atraso = mockDemora(texto);
      if (atraso) await new Promise((ok) => setTimeout(ok, atraso));
      if (mockFalhar && mockFalhar(texto)) throw mockFalhar.erro();
      return { recordset: mockResponder(texto, inputs) };
    } };
    return r;
  };
  let seq = 0;
  class Transaction { constructor() { this.id = ++seq; } async begin() { mockLog.push({ tx: this.id, sql: "BEGIN" }); } async commit() { mockLog.push({ tx: this.id, sql: "COMMIT" }); } async rollback() { mockLog.push({ tx: this.id, sql: "ROLLBACK" }); } }
  class Request { constructor(tx, overrides) { return novaRequisicao(tx, overrides); } }
  const sql = new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : (typeof prop === "string" && /^[A-Z]/.test(prop) ? () => undefined : undefined)) });
  return { getPool: async () => ({ request: (o) => novaRequisicao(null, o) }), sql };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), registrarAuditoriaEmLoteNaTransacao: jest.fn(async () => {}), sha256: () => "" }));

const pdb = require("../preCadastroDb");
const regras = require("../preCadastro");
const pool = { request: (o) => new (require("../db").sql.Request)(null, o) };

const ENVIO = "0123456789abcdef0123456789abcdef";
const dados = { nome: "Maria Nova Teste", cpf: "52998224725", email: "maria@example.org", telefone: null, dataNascimento: "1990-05-10", sexo: "F", estadoCivil: "SOLTEIRO", congregacaoId: 2 };
const opcoes = (extra = {}) => ({ envioId: ENVIO, consentimento: regras.CONSENTIMENTO, origemHash: "abcdef0123456789", porConexaoHora: 3, porConexaoDia: 400, totalHora: 200, tetoDia: 1500, ...extra });
// o banco simulado: a trava concedida; o envio não existe; a contagem; a gravação devolve o id 501
const banco = ({ envio = null, total = 0, daOrigem = 0, doDia = 0, daOrigemNoDia = 0, trava = 0, ativa = true } = {}) => (texto) => {
  if (/sp_getapplock/.test(texto)) return [{ rc: trava }];
  if (/WHERE EnvioId = @e/.test(texto)) return envio ? [envio] : [];
  if (/AS total/.test(texto)) return [{ total, daOrigem, doDia, daOrigemNoDia }];
  if (/FROM Congregacoes WITH \(UPDLOCK, ROWLOCK\)/.test(texto)) return [{ CongregacaoId: 2, Nome: "Vila Nova Teste", AreaId: 1, Ativa: ativa }];
  if (/INSERT INTO PreCadastros/.test(texto)) return [{ PreCadastroId: 501 }];
  return [];
};
const passos = () => mockLog.map((l) => (l.sql === "BEGIN" || l.sql === "COMMIT" || l.sql === "ROLLBACK" ? l.sql
  : /sp_getapplock/.test(l.sql) ? "TRAVA" : /WHERE EnvioId = @e/.test(l.sql) ? "ENVIO?" : /AS total/.test(l.sql) ? "CONTA" : /FROM Congregacoes WITH/.test(l.sql) ? "CONGREGAÇÃO" : /INSERT INTO PreCadastros/.test(l.sql) ? "GRAVA" : "OUTRO"));

beforeEach(() => { mockLog = []; mockResponder = banco(); mockFalhar = null; mockDemora = () => 0; });

test("#336: a congregação que fechou no meio: nada se grava", async () => {
  mockResponder = banco({ ativa: false });
  expect(await pdb.inserirDoSite(pool, dados, opcoes())).toEqual({ congregacaoInvalida: true });
  expect(passos()).not.toContain("GRAVA");
});

describe("(b) a contagem e a gravação na mesma transação, depois da trava do formulário", () => {
  test("a ordem: trava → o envio já existe? → conta → a congregação, travada → grava → confirma, tudo na MESMA transação", async () => {
    const r = await pdb.inserirDoSite(pool, dados, opcoes());
    expect(r).toEqual({ id: 501, repetido: false, avaliado: false, doDia: 1 });
    expect(passos()).toEqual(["BEGIN", "TRAVA", "ENVIO?", "CONTA", "CONGREGAÇÃO", "GRAVA", "COMMIT"]);
    expect(new Set(mockLog.map((l) => l.tx)).size).toBe(1);
    const trava = mockLog.find((l) => /sp_getapplock/.test(l.sql));
    expect(trava.inputs.r).toBe("precad-site:limites");
    expect(trava.sql).toMatch(/@LockMode = 'Exclusive', @LockOwner = 'Transaction'/);
    // a trava é só do formulário do site: nada de travar a tabela inteira
    expect(mockLog.map((l) => l.sql).join("\n")).not.toMatch(/TABLOCK|TABLOCKX|SERIALIZABLE/i);
    const grava = mockLog.find((l) => /INSERT INTO PreCadastros/.test(l.sql));
    expect(grava.inputs).toMatchObject({ e: ENVIO, h: "abcdef0123456789", cv: "2026-11", cb: "CONSENTIMENTO", cpf: "52998224725" });
    expect(grava.sql).toMatch(/VALUES \(N'SITE'/);
  });
  test("passou do limite (da conexão ou do total): nada é gravado", async () => {
    mockResponder = banco({ total: 10, daOrigem: 3 });
    expect(await pdb.inserirDoSite(pool, dados, opcoes())).toEqual({ limite: true });
    mockResponder = banco({ total: 200, daOrigem: 0 });
    expect(await pdb.inserirDoSite(pool, dados, opcoes())).toEqual({ limite: true });
    expect(passos().filter((p) => p === "GRAVA")).toHaveLength(0);
    // sem a conexão, só o total conta
    mockResponder = banco({ total: 10, daOrigem: 9 });
    expect((await pdb.inserirDoSite(pool, dados, opcoes({ origemHash: null }))).id).toBe(501);
  });
  test("o teto do dia (#338): o 1.500º entra, o seguinte não; o dia começa à meia-noite de Belém", async () => {
    mockResponder = banco({ doDia: 1499 });
    expect(await pdb.inserirDoSite(pool, dados, opcoes())).toMatchObject({ id: 501, doDia: 1500 });
    expect(mockLog.find((l) => /AS total/.test(l.sql)).inputs.dia).toEqual(regras.janelaDosSozinhos().hoje);
    mockLog = []; mockResponder = banco({ doDia: 1500 });
    expect(await pdb.inserirDoSite(pool, dados, opcoes())).toEqual({ limite: true, doDia: true });
    expect(passos()).not.toContain("GRAVA");
    mockLog = []; mockResponder = banco({ doDia: 1500, envio: { PreCadastroId: 77, Situacao: "PENDENTE", Pendencias: "VEIO_DO_SITE" } });
    expect(await pdb.inserirDoSite(pool, dados, opcoes())).toEqual({ id: 77, repetido: true, avaliado: true });   // quem reenvia o que já chegou recebe o "recebemos"
  });
  test("o limite do dia por conexão (#338): só ela espera, e é conferido antes do total do dia; sem a conexão, só o total conta", async () => {
    mockResponder = banco({ doDia: 399, daOrigemNoDia: 399 });
    expect(await pdb.inserirDoSite(pool, dados, opcoes())).toMatchObject({ id: 501 });
    for (const doDia of [400, 1500]) {
      mockLog = []; mockResponder = banco({ doDia, daOrigemNoDia: 400 });
      expect(await pdb.inserirDoSite(pool, dados, opcoes())).toEqual({ limite: true, daConexaoNoDia: true });
      expect(passos()).not.toContain("GRAVA");
    }
    mockResponder = banco({ doDia: 400, daOrigemNoDia: 400 });
    expect(await pdb.inserirDoSite(pool, dados, opcoes({ origemHash: null }))).toMatchObject({ id: 501 });
  });
  test("o descartado como cadastro falso sai só da conta do total do dia (#338)", async () => {
    await pdb.inserirDoSite(pool, dados, opcoes());
    const conta = mockLog.find((l) => /AS total/.test(l.sql));
    expect(conta.inputs.falso).toBe(regras.MOTIVO_FALSO);
    // o "É cadastro falso" da Fila escreve o mesmo motivo
    const fila = require("fs").readFileSync(require("path").join(__dirname, "../../../front/src/membros/telas/Fila.svelte"), "utf8");
    expect(/const FALSO = "([^"]+)"/.exec(fila)[1]).toBe(regras.MOTIVO_FALSO);
    const coluna = (nome) => new RegExp("COUNT\\(CASE WHEN ((?:(?!COUNT).)*?) THEN 1 END\\) AS " + nome + "\\b").exec(conta.sql.replace(/\s+/g, " "))[1];
    expect(coluna("doDia")).toBe("CriadoEm >= @dia AND NOT (Situacao = N'DESCARTADO' AND ISNULL(MotivoDescarte, N'') = @falso)");
    expect(coluna("daOrigemNoDia")).toBe("CriadoEm >= @dia AND OrigemHash = @h");
    for (const c of ["total", "daOrigem"]) expect(coluna(c)).not.toMatch(/DESCARTADO/);
  });
  test("a marca \"conferir com atenção\" (#338) é gravada, e vai à fila", async () => {
    for (const conferirAtencao of [true, false]) {
      mockLog = [];
      await pdb.inserirDoSite(pool, dados, opcoes({ conferirAtencao }));
      const grava = mockLog.find((l) => /INSERT INTO PreCadastros/.test(l.sql));
      expect(grava.inputs.at).toBe(conferirAtencao);
      expect(grava.sql).toMatch(/EnvioId, ConferirAtencao\)[\s\S]*@e, @at\)/);
      expect(pdb.mapear({ PreCadastroId: 1, Origem: "SITE", Situacao: "PENDENTE", ConferirAtencao: conferirAtencao }, null).conferirAtencao).toBe(conferirAtencao);
    }
  });
  test("a trava não veio a tempo: erro (a rota responde 500 e nada foi gravado)", async () => {
    mockResponder = banco({ trava: -1 });
    await expect(pdb.inserirDoSite(pool, dados, opcoes())).rejects.toThrow(/trava/);
    expect(passos()).toEqual(["BEGIN", "TRAVA", "ROLLBACK"]);
  });
});

describe("(c) o mesmo envio repetido não grava de novo", () => {
  test("o envio já gravado e avaliado: devolve o mesmo pré-cadastro, sem contar nem gravar", async () => {
    mockResponder = banco({ envio: { PreCadastroId: 77, Situacao: "ACEITO", Pendencias: null }, total: 999, daOrigem: 999 });
    expect(await pdb.inserirDoSite(pool, dados, opcoes())).toEqual({ id: 77, repetido: true, avaliado: true });
    expect(passos()).toEqual(["BEGIN", "TRAVA", "ENVIO?", "COMMIT"]);
  });
  test("o envio já gravado mas SEM avaliar (PENDENTE sem pendência): avisa, para o reenvio avaliar", async () => {
    mockResponder = banco({ envio: { PreCadastroId: 78, Situacao: "PENDENTE", Pendencias: null } });
    expect(await pdb.inserirDoSite(pool, dados, opcoes())).toEqual({ id: 78, repetido: true, avaliado: false });
    mockResponder = banco({ envio: { PreCadastroId: 79, Situacao: "PENDENTE", Pendencias: "MENOR_DE_IDADE" } });
    expect(await pdb.inserirDoSite(pool, dados, opcoes())).toEqual({ id: 79, repetido: true, avaliado: true });
  });
  test("o índice único recusou (o mesmo envio no mesmo instante): é o mesmo envio, devolve o que ficou gravado", async () => {
    let gravou = false;
    mockResponder = (texto) => {
      if (/sp_getapplock/.test(texto)) return [{ rc: 0 }];
      if (/WHERE EnvioId = @e/.test(texto)) return gravou ? [{ PreCadastroId: 90, Situacao: "ACEITO", Pendencias: null }] : [];
      if (/AS total/.test(texto)) return [{ total: 0, daOrigem: 0, doDia: 0 }];
      if (/FROM Congregacoes WITH/.test(texto)) return [{ CongregacaoId: 2, Nome: "Vila Nova Teste", AreaId: 1, Ativa: true }];
      return [];
    };
    mockFalhar = Object.assign((t) => /INSERT INTO PreCadastros/.test(t) && (gravou = true), {
      erro: () => Object.assign(new Error("Cannot insert duplicate key row in object 'dbo.PreCadastros' with unique index 'UX_PreCadastros_Envio'."), { number: 2601 }) });
    expect(await pdb.inserirDoSite(pool, dados, opcoes())).toEqual({ id: 90, repetido: true, avaliado: true });
    expect(passos()).toContain("ROLLBACK");
  });
  test("outro índice único (não o do envio) não é engolido", async () => {
    mockFalhar = Object.assign((t) => /INSERT INTO PreCadastros/.test(t), { erro: () => Object.assign(new Error("unique index 'UX_Outro'"), { number: 2601 }) });
    await expect(pdb.inserirDoSite(pool, dados, opcoes())).rejects.toThrow(/UX_Outro/);
  });
  test("identificador fora do formato: nem começa", async () => {
    for (const e of [undefined, "", "ABC", "0123456789ABCDEF0123456789ABCDEF", "0123456789abcdef0123456789abcde", `${ENVIO}0`, "'; DROP TABLE PreCadastros; --".padEnd(32, "x")]) {
      await expect(pdb.inserirDoSite(pool, dados, opcoes({ envioId: e }))).rejects.toThrow(/envioId/);
    }
    expect(mockLog).toHaveLength(0);
  });
});

describe("descartar vários de uma vez (#338)", () => {
  const GERAL = { membroId: 7, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] };
  const LOCAL = { membroId: 5, nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["pessoas"] };
  const linha = (id, extra = {}) => ({ PreCadastroId: id, Origem: "SITE", Situacao: "PENDENTE", VersaoTexto: "10", CongregacaoNome: "Vila Nova", ...extra });
  const pedido = (ids, extra = {}) => ({ itens: ids.map((id) => ({ id, versao: "10" })), por: 7, motivo: "Cadastro falso", ...extra });
  const { registrarAuditoriaEmLoteNaTransacao: trilha } = require("../auditoria");
  const noBanco = (...linhas) => { mockLog = []; trilha.mockClear(); mockResponder = (t) => (/SELECT p\.PreCadastroId/.test(t) ? linhas : []); };
  const descartados = () => mockLog.filter((l) => /^UPDATE PreCadastros/.test(l.sql)).map((l) => JSON.parse(l.inputs.ids)).flat();
  test("numa transação só, com uma linha na trilha para cada um", async () => {
    noBanco(linha(1), linha(2, { Situacao: "CORRECAO" }));
    expect(await pdb.descartarVarios(pool, GERAL, pedido([1, 2]))).toEqual({ sucesso: true, descartados: 2, ficaram: 0 });
    expect(mockLog.map((l) => l.sql).filter((s) => /^(BEGIN|COMMIT|ROLLBACK)$/.test(s))).toEqual(["BEGIN", "COMMIT"]);
    expect(mockLog.find((l) => /^UPDATE/.test(l.sql)).inputs).toMatchObject({ por: 7, como: "GERAL", m: "Cadastro falso" });
    expect(trilha.mock.calls[0].slice(1)).toEqual(["PreCadastros", [1, 2].map((registroId) => ({ registroId, acao: "Descartou pré-cadastro", usuarioId: 7, dadosDepois: { motivo: "Cadastro falso", juntoCom: 2 } }))]);
  });
  test("só os do site, abertos, na versão que a pessoa viu e que ela pode resolver; os outros ficam, e a resposta conta", async () => {
    noBanco(linha(1), linha(2, { Origem: "LIDER" }), linha(3, { Situacao: "ACEITO" }), linha(4, { VersaoTexto: "11" }), linha(5, { CongregacaoNome: "Jardim Real" }));
    expect(await pdb.descartarVarios(pool, LOCAL, pedido([1, 2, 3, 4, 5, 6]))).toEqual({ sucesso: true, descartados: 1, ficaram: 5 });
    expect(descartados()).toEqual([1]);
    expect(mockLog.find((l) => /^UPDATE/.test(l.sql)).inputs.como).toBe("LOCAL");
  });
  test("nenhum serve: nada gravado; o de outra congregação e o que não existe têm a mesma resposta", async () => {
    noBanco(linha(5, { CongregacaoNome: "Jardim Real" }));
    const fora = await pdb.descartarVarios(pool, LOCAL, pedido([5]));
    noBanco();
    expect(await pdb.descartarVarios(pool, LOCAL, pedido([999]))).toEqual(fora);
    expect(fora).toEqual({ sucesso: false, conflito: true, mensagem: regras.MSG.MUDOU });
    expect(mockLog.some((l) => /^UPDATE|^COMMIT/.test(l.sql))).toBe(false);
  });
  test("a área acompanha, mas não descarta", async () => {
    noBanco(linha(1));
    expect(await pdb.descartarVarios(pool, { ...LOCAL, nivel: "AREA" }, pedido([1]))).toEqual({ sucesso: false, proibido: true, mensagem: regras.MSG.QUEM_RESOLVE });
  });
  test("pedido estranho, mais de 200 ou sem motivo: recusado sem tocar no banco", async () => {
    noBanco(linha(1));
    const it = (id, versao = "10") => [{ id, versao }];
    for (const itens of [undefined, null, [], {}, "1", [1], [null], it("1"), it(0), it(-1), it(1.5), it(2147483648), it(1, 10), it(1, ""), it(1, "1;x"), Array.from({ length: 201 }, (_, i) => it(i + 1)[0])]) {
      expect(await pdb.descartarVarios(pool, GERAL, { itens, por: 7, motivo: "x" })).toEqual({ sucesso: false, mensagem: regras.MSG.VARIOS_INVALIDO });
    }
    for (const motivo of [undefined, "", "  ", 5]) expect((await pdb.descartarVarios(pool, GERAL, pedido([1], { motivo }))).mensagem).toBe(regras.MSG.MOTIVO_DESCARTE);
    expect(mockLog).toHaveLength(0);
  });
});

describe("o aviso no sino perto do limite do dia (#338)", () => {
  const { avisarPertoDoLimite } = require("../avisoCadastrosDoSite");
  const notificacoes = require("../notificacoes");
  const log = { error: jest.fn() };
  let quem, criar;
  beforeEach(() => {
    log.error.mockClear();
    quem = jest.spyOn(notificacoes, "resolverDestinatariosPorPermissao").mockResolvedValue([{ membroId: 7 }, { membroId: 8 }]);
    criar = jest.spyOn(notificacoes, "criarNotificacao").mockResolvedValue({ criada: true });
  });
  afterEach(() => { quem.mockRestore(); criar.mockRestore(); });
  const avisar = (doDia, hojeISO) => avisarPertoDoLimite(pool, { doDia, teto: 1500, hojeISO, log });
  test("a partir de 80% (1.200), uma vez por dia para cada pessoa da Secretaria Geral", async () => {
    for (const n of [undefined, 1, 1199]) await avisar(n, "2027-01-05");
    expect(criar).not.toHaveBeenCalled();
    await avisar(1200, "2027-01-05"); await avisar(1201, "2027-01-05");
    expect(criar.mock.calls.map((c) => c[1].destinatarioMembroId)).toEqual([7, 8]);
    expect(quem).toHaveBeenCalledWith(pool, { permissao: "pessoas", nivel: "GLOBAL", soEscopoGeral: true });
    expect(criar.mock.calls[0][1]).toMatchObject({ regraChave: "CADASTROS_DO_SITE_NO_LIMITE", referenciaTabela: "PreCadastrosDoDia", referenciaId: 20270105 });
    expect(criar.mock.calls[0][1].mensagem).toMatch(/1\.200 cadastros.*sem contar os descartados como falsos.*1\.500 por dia/);
    await avisar(1300, "2027-01-06");
    expect(criar).toHaveBeenCalledTimes(4);
  });
  test("o aviso que falha não derruba o cadastro, fica no log, e o próximo tenta de novo", async () => {
    criar.mockRejectedValueOnce(new Error("banco"));
    await avisar(1200, "2027-01-07");
    expect(log.error).toHaveBeenCalledTimes(1);
    await avisar(1201, "2027-01-07");
    expect(criar).toHaveBeenCalledTimes(3);
  });
});

describe("quem vem pelo site fica na fila até a secretaria aceitar (28/12/2026)", () => {
  const linha = (extra = {}) => ({ PreCadastroId: 501, Origem: "SITE", Nome: "Maria Nova Teste", Cpf: "52998224725", Email: "maria@example.org", Telefone: null, DataNascimento: "1990-05-10",
    Sexo: "F", EstadoCivil: "SOLTEIRO", CongregacaoId: 2, Situacao: "PENDENTE", Pendencias: null, VersaoTexto: "1", ...extra });
  const semRepetido = (l) => (texto) => {
    if (/SELECT Cpf, CongregacaoId FROM PreCadastros/.test(texto)) return [{ Cpf: l.Cpf, CongregacaoId: 2 }];
    if (/sp_getapplock/.test(texto)) return [{ rc: 0 }];
    if (/SELECT p\.\*/.test(texto)) return [l];
    if (/INSERT INTO MembroReferencia/.test(texto)) throw new Error("ficha nova");   // chegou a criar a ficha
    return [];
  };
  const criouFicha = async (l, opcoesDe) => {
    mockLog = []; mockResponder = semRepetido(linha(l));
    const matriculas = require("../matriculaNova");
    const espia = jest.spyOn(matriculas, "matriculasLiberadas").mockResolvedValue(true), numero = jest.spyOn(matriculas, "proximaMatricula").mockResolvedValue(700001);
    try { return await pdb.processar(pool, 501, opcoesDe); } catch (e) { if (e.message === "ficha nova") return "ficha nova"; throw e; } finally { espia.mockRestore(); numero.mockRestore(); }
  };
  test("completo e sem repetição, pelo site: PENDENTE com 'Veio pelo site', sem ficha", async () => {
    expect(await criouFicha({})).toEqual({ sucesso: true, situacao: "PENDENTE", pendencias: ["VEIO_DO_SITE"] });
    expect(mockLog.find((l) => /UPDATE PreCadastros SET Situacao = @s/.test(l.sql)).inputs).toMatchObject({ s: "PENDENTE", p: "VEIO_DO_SITE" });
  });
  test("a pessoa que completou pelo e-mail também espera a secretaria", async () => {
    expect((await criouFicha({ Pendencias: "FALTA_CPF" })).pendencias).toEqual(["VEIO_DO_SITE"]);
  });
  test("a secretaria local ou a Geral aceita: a ficha nasce", async () => {
    for (const como of ["LOCAL", "GERAL"]) expect(await criouFicha({ Pendencias: "VEIO_DO_SITE" }, { porQuem: 9002, como })).toBe("ficha nova");
  });
  test("as outras entradas continuam como estão: o líder e a secretaria, completo, entra sozinho", async () => {
    for (const Origem of ["LIDER", "SECRETARIA"]) expect(await criouFicha({ Origem })).toBe("ficha nova");
  });
  test("com outra pendência, é ela que aparece (o menor de idade)", async () => {
    expect((await criouFicha({ DataNascimento: "2015-05-10" })).pendencias).toEqual(["MENOR_DE_IDADE"]);
  });
  test("a fila mostra o que fazer", () => {
    expect(regras.pendenciasComRotulo(regras.lerPendencias("VEIO_DO_SITE"))).toEqual([{ codigo: "VEIO_DO_SITE", rotulo: "Veio pelo site: confira os dados e aceite", quem: "a secretaria local" }]);
  });
});

describe("(a) o processamento do site com PRAZO (banco lento, decisão de 22/11/2026: o que não couber é desfeito e fica na fila)", () => {
  const processado = (texto) => {
    if (/SELECT Cpf, CongregacaoId FROM PreCadastros/.test(texto)) return [{ Cpf: "52998224725", CongregacaoId: 2 }];
    if (/sp_getapplock/.test(texto)) return [{ rc: 0 }];
    if (/SELECT p\.\*/.test(texto)) return [{ Cpf: "52998224725", Situacao: "ACEITO", MembroIdResultado: 700001, VersaoTexto: "1" }];
    return [];
  };
  const { PrazoEsgotado } = pdb;
  test("o prazo vira o tempo de espera da trava (menos a margem; nunca mais que 12 s) e o limite de CADA pedido ao banco", async () => {
    mockResponder = processado;
    const t0 = Date.now();
    await pdb.processar(pool, 501, { ate: t0 + 1200 });
    const trava = mockLog.find((l) => /sp_getapplock/.test(l.sql));
    expect(trava.inputs.r).toBe("precad-cpf:52998224725");
    expect(trava.inputs.ms).toBeLessThanOrEqual(1150);
    expect(trava.inputs.ms).toBeGreaterThan(1000);
    const pedidos = mockLog.filter((l) => !["BEGIN", "COMMIT", "ROLLBACK"].includes(l.sql));
    expect(pedidos.length).toBeGreaterThanOrEqual(3);
    for (const p of pedidos) { expect(p.limite).toBeGreaterThan(0); expect(p.limite).toBeLessThanOrEqual(1200); }
    // sem prazo (a secretaria, o líder): a trava espera até 12 s, abaixo dos 15 s do limite padrão do driver, que o pedido mantém (portão de 10/12, I-1)
    mockLog = [];
    await pdb.processar(pool, 501);
    expect(mockLog.find((l) => /sp_getapplock/.test(l.sql)).inputs.ms).toBe(12000);
    expect(mockLog.every((l) => l.limite === undefined)).toBe(true);
  });
  test("o prazo que já passou: nem começa (nada no banco) e sai PrazoEsgotado", async () => {
    mockResponder = processado;
    await expect(pdb.processar(pool, 501, { ate: Date.now() - 1 })).rejects.toBeInstanceOf(PrazoEsgotado);
    expect(mockLog).toHaveLength(0);
  });
  test("sem a trava do CPF dentro do prazo: desfaz tudo e sai PrazoEsgotado (o pré-cadastro fica na fila sem avaliar)", async () => {
    mockResponder = (texto) => (/sp_getapplock/.test(texto) ? [{ rc: -1 }] : processado(texto));
    const e = await pdb.processar(pool, 501, { ate: Date.now() + 300 }).catch((x) => x);
    expect(pdb.ehPrazoEsgotado(e)).toBe(true);
    expect(passos().slice(-1)).toEqual(["ROLLBACK"]);
    expect(passos()).not.toContain("COMMIT");
    // sem prazo, a trava que não vem continua um erro comum
    mockLog = [];
    await expect(pdb.processar(pool, 501)).rejects.toThrow(/trava do pré-cadastro não obtida a tempo/);
  });
  test("o pedido cortado pelo driver no fim do prazo (ETIMEOUT): desfaz e sai PrazoEsgotado, com a causa guardada", async () => {
    mockResponder = processado;
    mockFalhar = Object.assign((t) => /SELECT p\.\*/.test(t), { erro: () => Object.assign(new Error("Timeout: Request failed to complete in 900ms"), { code: "ETIMEOUT" }) });
    const e = await pdb.processar(pool, 501, { ate: Date.now() + 900 }).catch((x) => x);
    expect(e).toBeInstanceOf(PrazoEsgotado);
    expect(e.causa.code).toBe("ETIMEOUT");
    expect(passos().slice(-1)).toEqual(["ROLLBACK"]);
    expect(passos()).not.toContain("COMMIT");
    // sem prazo, o ETIMEOUT é o erro do driver mesmo (não vira "não coube")
    mockLog = [];
    const e2 = await pdb.processar(pool, 501).catch((x) => x);
    expect(pdb.ehPrazoEsgotado(e2)).toBe(false);
    expect(e2.code).toBe("ETIMEOUT");
  });
  test("o trabalho que termina FORA do prazo (banco lento sem corte): NÃO confirma — desfaz e sai PrazoEsgotado", async () => {
    mockResponder = processado;
    mockDemora = (t) => (/SELECT p\.\*/.test(t) ? 250 : 0);
    const e = await pdb.processar(pool, 501, { ate: Date.now() + 150 }).catch((x) => x);
    expect(pdb.ehPrazoEsgotado(e)).toBe(true);
    expect(passos()).not.toContain("COMMIT");
    expect(passos().slice(-1)).toEqual(["ROLLBACK"]);
  });
  test("o pedido seguinte, depois de o prazo passar, nem sai (o resto do aceite não roda)", async () => {
    mockResponder = processado;
    mockDemora = (t) => (/sp_getapplock/.test(t) ? 200 : 0);
    const e = await pdb.processar(pool, 501, { ate: Date.now() + 120 }).catch((x) => x);
    expect(pdb.ehPrazoEsgotado(e)).toBe(true);
    expect(mockLog.some((l) => /SELECT p\.\*/.test(l.sql))).toBe(false);
    expect(passos().slice(-1)).toEqual(["ROLLBACK"]);
  });
});

describe("a GRAVAÇÃO do site com PRAZO (banco lento): o que não couber é desfeito, nada gravado", () => {
  const { PrazoEsgotado } = pdb;
  test("dentro do prazo: grava, e cada pedido leva o que sobra do prazo como limite; a trava espera no máximo o prazo", async () => {
    const t0 = Date.now();
    const r = await pdb.inserirDoSite(pool, dados, opcoes({ ate: t0 + 2000 }));
    expect(r).toEqual({ id: 501, repetido: false, avaliado: false, doDia: 1 });
    expect(passos()).toEqual(["BEGIN", "TRAVA", "ENVIO?", "CONTA", "CONGREGAÇÃO", "GRAVA", "COMMIT"]);
    for (const l of mockLog.filter((x) => x.inputs)) { expect(l.limite).toBeGreaterThan(0); expect(l.limite).toBeLessThanOrEqual(2000); }
    expect(mockLog.find((l) => /sp_getapplock/.test(l.sql)).inputs.ms).toBeLessThanOrEqual(1950);
  });
  test("o prazo que já passou: nada no banco, PrazoEsgotado", async () => {
    await expect(pdb.inserirDoSite(pool, dados, opcoes({ ate: Date.now() - 5 }))).rejects.toBeInstanceOf(PrazoEsgotado);
    expect(mockLog).toHaveLength(0);
  });
  test("a gravação cortada pelo driver (ETIMEOUT) ou terminada fora do prazo: desfeita (sem COMMIT), PrazoEsgotado", async () => {
    mockFalhar = Object.assign((t) => /INSERT INTO PreCadastros/.test(t), { erro: () => Object.assign(new Error("Timeout: Request failed"), { code: "ETIMEOUT" }) });
    await expect(pdb.inserirDoSite(pool, dados, opcoes({ ate: Date.now() + 500 }))).rejects.toBeInstanceOf(PrazoEsgotado);
    expect(passos()).toEqual(["BEGIN", "TRAVA", "ENVIO?", "CONTA", "CONGREGAÇÃO", "GRAVA", "ROLLBACK"]);
    mockLog = []; mockFalhar = null;
    mockDemora = (t) => (/INSERT INTO PreCadastros/.test(t) ? 200 : 0);
    await expect(pdb.inserirDoSite(pool, dados, opcoes({ ate: Date.now() + 120 }))).rejects.toBeInstanceOf(PrazoEsgotado);
    expect(passos()).toEqual(["BEGIN", "TRAVA", "ENVIO?", "CONTA", "CONGREGAÇÃO", "GRAVA", "ROLLBACK"]);
  });
  test("a trava do formulário que não vem dentro do prazo: PrazoEsgotado; sem prazo, o erro comum de antes", async () => {
    mockResponder = banco({ trava: -1 });
    await expect(pdb.inserirDoSite(pool, dados, opcoes({ ate: Date.now() + 400 }))).rejects.toBeInstanceOf(PrazoEsgotado);
    mockLog = [];
    const e = await pdb.inserirDoSite(pool, dados, opcoes()).catch((x) => x);
    expect(pdb.ehPrazoEsgotado(e)).toBe(false);
    expect(e.message).toMatch(/trava/);
  });
});

// #154 (portão de 10/12/2026): o "aceitar" da fila (a secretaria, sem prazo) quando a trava não vem. Era um erro 500; o certo é o 409 "tente de novo",
// como o "Cadastrar", com a transação desfeita e nada gravado. O "lançar" continua como sempre (o pré-cadastro fica PENDENTE na fila).
describe("(d) o aceitar da fila sem a trava: 409 \"tente de novo\", nada gravado (#154)", () => {
  const auth = require("../auth");
  const hFila = require("../../PreCadastros/index.js");
  const linha = { PreCadastroId: 77, Origem: "SECRETARIA", CriadoPor: null, CongregacaoId: 2, CongregacaoNome: "Vila Nova", Nome: "Maria Nova Teste",
    CpfMascarado: "***.982.247-**", Email: "maria@example.org", Telefone: null, DataNascimento: "1990-05-10", Sexo: "F", EstadoCivil: "SOLTEIRO",
    Situacao: "PENDENTE", Pendencias: null, MembroIdResultado: null, MembroIdRepetido: null, PreCadastroRepetidoId: null, ResponsavelConfirmado: false,
    RepeticaoConferida: false, CriadoEm: new Date(), Versao: "1" };
  const naFila = (trava) => (texto) => {
    if (/WHERE p\.PreCadastroId = @id/.test(texto)) return [linha];
    if (/SELECT Cpf, CongregacaoId FROM PreCadastros/.test(texto)) return [{ Cpf: "52998224725", CongregacaoId: 2 }];
    if (/sp_getapplock/.test(texto)) return [{ rc: trava }];
    return [];
  };
  const corte = () => Object.assign(new Error("Timeout: Request failed to complete in 15000ms"), { code: "ETIMEOUT" });
  let logDeErro = [];
  async function aceitar() {
    const token = auth.reassinarSessao({ membroId: 7, via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", permissoes: ["pessoas"],
      escopoCongregacoes: "TODAS", termosPendentes: [] });
    logDeErro = [];
    const c = { bindingData: { id: "77", acao: "aceitar" }, log: Object.assign(() => {}, { error: (...a) => logDeErro.push(a.join(" ")), info() {}, warn() {}, verbose() {} }) };
    await hFila(c, { method: "POST", query: {}, body: {}, headers: { "x-auth-token": token, "x-forwarded-for": "177.40.1.2:5000" } });
    return c.res;
  }
  const gravacoes = () => mockLog.filter((l) => /\b(INSERT|UPDATE|DELETE|MERGE)\b/i.test(l.sql) && !/sp_getapplock/.test(l.sql));
  const nadaGravado = () => {
    expect(gravacoes()).toHaveLength(0);
    expect(mockLog.filter((l) => l.sql === "COMMIT")).toHaveLength(0);
    expect(mockLog.filter((l) => l.sql === "ROLLBACK")).toHaveLength(1);
  };
  test("a trava do CPF não vem dentro da espera: 409 com 'tente de novo', a transação desfeita", async () => {
    mockResponder = naFila(-1);
    const r = await aceitar();
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ sucesso: false, mensagem: regras.MSG.OCUPADA });
    expect(regras.MSG.OCUPADA).toMatch(/Tente de novo/);
    nadaGravado();
  });
  test("o pedido da trava cortado pelo driver (ETIMEOUT): o mesmo 409, a transação desfeita", async () => {
    mockResponder = naFila(0);
    mockFalhar = Object.assign((t) => /sp_getapplock/.test(t), { erro: corte });
    const r = await aceitar();
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ sucesso: false, mensagem: regras.MSG.OCUPADA });
    nadaGravado();
  });
  // I-1 do portão de 10/12/2026: o corte de OUTRA consulta (aqui, a leitura do CPF, antes da trava) não é "outro cadastro gravando": continua erro, no log
  test("o corte de outra consulta do aceitar (não a da trava) continua erro, registrado no log", async () => {
    mockResponder = naFila(0);
    mockFalhar = Object.assign((t) => /SELECT Cpf, CongregacaoId FROM PreCadastros/.test(t), { erro: corte });
    await expect(aceitar()).rejects.toThrow(/Timeout/);
    expect(logDeErro.some((l) => /PreCadastros/.test(l) && /Timeout/.test(l))).toBe(true);
    expect(gravacoes()).toHaveLength(0);
  });
  test("outro erro do banco continua sendo erro (não vira 'tente de novo')", async () => {
    mockResponder = naFila(0);
    mockFalhar = Object.assign((t) => /sp_getapplock/.test(t), { erro: () => Object.assign(new Error("a conexão caiu"), { code: "ESOCKET" }) });
    await expect(aceitar()).rejects.toThrow("a conexão caiu");
  });
  test("a trava que não vem é reconhecida pelo tipo (a do prazo do site continua PrazoEsgotado)", async () => {
    mockResponder = naFila(-1);
    const e = await pdb.processar(pool, 77).catch((x) => x);
    expect(pdb.ehTravaQueNaoVeio(e)).toBe(true);
    expect(pdb.ehPrazoEsgotado(e)).toBe(false);
    // o corte de um pedido qualquer NÃO é a trava (I-1 do portão de 10/12/2026): só o pedido da trava cortado vira TravaNaoVeio
    expect(pdb.ehTravaQueNaoVeio(corte())).toBe(false);
    mockFalhar = Object.assign((t) => /sp_getapplock/.test(t), { erro: corte });
    const cortada = await pdb.processar(pool, 77).catch((x) => x);
    expect(pdb.ehTravaQueNaoVeio(cortada)).toBe(true);
    expect(pdb.ehTravaQueNaoVeio(new Error("outra coisa"))).toBe(false);
    const doSite = await pdb.processar(pool, 77, { ate: Date.now() + 1000 }).catch((x) => x);
    expect(pdb.ehPrazoEsgotado(doSite)).toBe(true);
  });
});

// #156 (10/12/2026): o completar grava os campos numa transação própria e só depois aceita (o processar, com a trava). Se a trava não vem, os
// campos JÁ ficaram gravados: a resposta é 409 com "os dados foram guardados; tente de novo", nunca 500 nem "nada foi aceito" sozinho.
describe("(e) o completar da fila sem a trava: 409, os dados guardados e o aceite para tentar de novo (#156)", () => {
  const auth = require("../auth");
  const hFila = require("../../PreCadastros/index.js");
  const linha = { PreCadastroId: 78, Origem: "SECRETARIA", CriadoPor: null, CongregacaoId: 2, CongregacaoNome: "Vila Nova", Nome: "Joana Exemplo Teste",
    Cpf: "52998224725", Email: "joana@example.org", Telefone: null, DataNascimento: null, Sexo: "F", EstadoCivil: "SOLTEIRO",
    Situacao: "PENDENTE", Pendencias: null, MembroIdResultado: null, MembroIdRepetido: null, PreCadastroRepetidoId: null, ResponsavelConfirmado: false,
    RepeticaoConferida: false, CriadoEm: new Date(), Versao: "1", VersaoTexto: "1" };
  const naFila = (trava) => (texto) => {
    if (/FROM PreCadastros WITH \(UPDLOCK, HOLDLOCK\) WHERE PreCadastroId = @id/.test(texto)) return [linha];
    if (/WHERE p\.PreCadastroId = @id/.test(texto)) return [linha];
    if (/SELECT Cpf, CongregacaoId FROM PreCadastros/.test(texto)) return [{ Cpf: linha.Cpf, CongregacaoId: 2 }];
    if (/sp_getapplock/.test(texto)) return [{ rc: trava }];
    return [];
  };
  const corte = () => Object.assign(new Error("Timeout: Request failed to complete in 15000ms"), { code: "ETIMEOUT" });
  let logDeErro = [];
  async function completar() {
    const token = auth.reassinarSessao({ membroId: 7, via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", permissoes: ["pessoas"],
      escopoCongregacoes: "TODAS", termosPendentes: [] });
    logDeErro = [];
    const c = { bindingData: { id: "78", acao: "completar" }, log: Object.assign(() => {}, { error: (...a) => logDeErro.push(a.join(" ")), info() {}, warn() {}, verbose() {} }) };
    await hFila(c, { method: "POST", query: {}, body: { campos: { dataNascimento: "1991-03-15" }, versao: "1" },
      headers: { "x-auth-token": token, "x-forwarded-for": "177.40.1.2:5000" } });
    return c.res;
  }
  const camposGuardados = () => {
    expect(mockLog.filter((l) => /^\s*UPDATE PreCadastros SET CongregacaoId/.test(l.sql))).toHaveLength(1);
    expect(mockLog.filter((l) => l.sql === "COMMIT")).toHaveLength(1);     // a 1ª transação (os campos) confirmou
    expect(mockLog.filter((l) => l.sql === "ROLLBACK")).toHaveLength(1);   // a do aceite foi desfeita
  };
  test("a trava não vem dentro da espera: 409 com 'os dados foram guardados; tente de novo', sem 500", async () => {
    mockResponder = naFila(-1);
    const r = await completar();
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ sucesso: false, mensagem: regras.MSG.GUARDADO_OCUPADA });
    expect(regras.MSG.GUARDADO_OCUPADA).toMatch(/dados foram guardados/);
    expect(regras.MSG.GUARDADO_OCUPADA).toMatch(/[Tt]ente de novo/);
    camposGuardados();
  });
  test("o pedido da trava cortado pelo driver (ETIMEOUT): o mesmo 409", async () => {
    mockResponder = naFila(0);
    mockFalhar = Object.assign((t) => /sp_getapplock/.test(t), { erro: corte });
    const r = await completar();
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ sucesso: false, mensagem: regras.MSG.GUARDADO_OCUPADA });
    camposGuardados();
  });
  test("outro erro do banco no aceite continua erro, registrado no log (não vira 'tente de novo')", async () => {
    mockResponder = naFila(0);
    mockFalhar = Object.assign((t) => /SELECT Cpf, CongregacaoId FROM PreCadastros/.test(t), { erro: corte });
    await expect(completar()).rejects.toThrow(/Timeout/);
    expect(logDeErro.some((l) => /PreCadastros/.test(l) && /completar/.test(l) && /Timeout/.test(l))).toBe(true);
  });
});
