// O LINK DE CRIAR A SENHA quando a pessoa RECEBE um cargo (login novo, issue #120; decisão do Presidente de 04/12/2026). O banco é simulado pelo TEXTO da
// consulta (cada teste diz o que responder). O que importa aqui:
//  - o cargo que chega (o 1º cargo, o cargo que sobe de nível, o cargo que vem pela junção) apaga a senha, a provisória, o PIN, a senha velha do cargo, os
//    códigos do "Esqueci a senha" e os links pendentes, e derruba as sessões (os aparelhos lembrados juntos);
//  - em seguida vai um link para o e-mail da ficha: uso único, 24 horas, só o SHA-256 do segredo no banco, cai quando sai outro link ou quando o cargo sai;
//    sem e-mail, nada de link (a provisória da secretaria do nível de cima);
//  - o link abre "crie a sua senha" (o bilhete de 5 minutos), nunca a sessão; o link só é gasto quando a senha é criada, na mesma transação;
//  - na Geral, o aviso ao Presidente quando o cargo chega e o link sai.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-do-link-de-criar-a-senha-0123456789";

let mockRegras = [];
let mockConsultas = [];
let mockTransacoes = [];
jest.mock("../db", () => {
  // cada consulta guarda em que transação rodou (null = fora de transação); a transação guarda como terminou
  const novaRequisicao = (transacao) => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs }, transacao: transacao ? transacao.id : null });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) {
      const v = typeof valor === "function" ? valor(inputs) : valor;
      return v && v.linhasAfetadas !== undefined ? { recordset: v.recordset || [], rowsAffected: [v.linhasAfetadas] } : { recordset: v, rowsAffected: [0] };
    }
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  class Transaction { constructor() { this.id = mockTransacoes.length + 1; this.estado = "nova"; mockTransacoes.push(this); }
    async begin() { this.estado = "aberta"; } async commit() { this.estado = "confirmada"; } async rollback() { this.estado = "desfeita"; } }
  class Request { constructor(transacao) { return novaRequisicao(transacao); } }
  return { getPool: async () => ({ request: () => novaRequisicao(null) }),
    sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
const mockEmails = [];
let mockEmailSai = true;   // enviarEmailNotificacao devolve false (sem lançar) quando o serviço não manda
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async (e) => { mockEmails.push(e); return mockEmailSai; }) }));
const mockAvisos = [];
jest.mock("../avisoCargoDaGeral", () => ({ avisarAtoNaGeral: jest.fn(async (_pool, a) => { mockAvisos.push(a); return 1; }), agora: () => "04/12/2026 12:00" }));
jest.mock("../trilhas", () => ({ avaliarRequisitos: jest.fn(async () => ({ bloqueado: false })) }));
jest.mock("../canaisDb", () => ({ sincronizarSucessoes: jest.fn(async () => ({})) }));

const crypto = require("crypto");
const auth = require("../auth");
const senhas = require("../senhaPessoa");
const entrada = require("../entradaPessoa");
const links = require("../linkCriarSenha");
const cargoRecebido = require("../cargoRecebido");
const { registrarAuditoria } = require("../auditoria");
const hLink = require("../../AuthLinkSenha/index.js");
const hCriar = require("../../AuthCriarSenha/index.js");
const hLideranca = require("../../GestaoLideranca/index.js");

const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
const hex = (s) => crypto.createHash("sha256").update(s).digest("hex");
let contadorIp = 1;
const novoIp = () => `177.40.${Math.floor(contadorIp / 250)}.${(contadorIp++ % 250) + 1}`;
async function chamar(handler, { metodo = "POST", corpo = {}, token, ligado = {}, origem = "http://localhost:4280" } = {}) {
  const context = { bindingData: ligado, log: Object.assign(() => {}, { error() {}, info() {}, warn() {}, verbose() {} }) };
  await handler(context, { method: metodo, query: {}, body: corpo, headers: { "x-forwarded-for": `${novoIp()}:5000, 40.70.146.136:6000`, "user-agent": "Teste do link",
    ...(origem ? { origin: origem } : {}), ...(token ? { "x-auth-token": token } : {}) } });
  return context.res;
}
const SID = "bbbbbbbb-0000-0000-0000-000000000020";
const REVOGA = /UPDATE SessoesAtivas SET Encerrada = 1[\s\S]*OUTPUT INSERTED\.SessaoId[\s\S]*WHERE MembroId = @membroId/;
const ZERA = /DELETE FROM SenhasPessoa WHERE MembroId = @m/;
const geral = (extra = {}) => auth.reassinarSessao({ membroId: 5, nome: "Secretária Geral", termosPendentes: [], via: "SENHA", fator: { via: "CHAVE", em: Date.now() },
  nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["permissoes", "pessoas"], sid: "bbbbbbbb-0000-0000-0000-000000000005", ...extra });

beforeEach(() => {
  mockRegras = []; mockConsultas = []; mockTransacoes = []; mockEmails.length = 0; mockAvisos.length = 0; mockEmailSai = true;
  registrarAuditoria.mockClear(); auth._reiniciarRevogacoes(); delete process.env.APP_BASE_URL;
});

// =====================================================================================================================================================
describe("o segredo do link (shared/linkCriarSenha.js)", () => {
  test("o endereço do link: só os endereços do aplicativo; o resto (outro site do Azure, nenhum) cai no da produção", () => {
    const base = (origin) => links.baseDoLink({ headers: origin ? { origin } : {} });
    expect(base("https://app.ieadespa.org.br")).toBe("https://app.ieadespa.org.br");
    expect(base("https://white-grass-048208e0f-21.eastus2.6.azurestaticapps.net")).toBe("https://white-grass-048208e0f-21.eastus2.6.azurestaticapps.net");
    expect(base("http://localhost:4280")).toBe("http://localhost:4280");
    for (const fora of ["https://golpe.azurestaticapps.net", "https://app.ieadespa.org.br.golpe.exemplo", "https://white-grass-048208e0f-21.eastus2.6.azurestaticapps.net/x", "javascript:alert(1)", null]) {
      expect([fora, base(fora)]).toEqual([fora, "https://app.ieadespa.org.br"]);
    }
    process.env.APP_BASE_URL = "https://outro.exemplo/";
    expect(base(null)).toBe("https://outro.exemplo");
    expect(links.enderecoDoLink("https://app.ieadespa.org.br", "abc")).toBe("https://app.ieadespa.org.br/#criar-senha=abc");
  });

  test("criar: cancela os links pendentes da pessoa e grava só o SHA-256 (o segredo nunca vai ao banco), com 24 horas", async () => {
    quando(/INSERT INTO LinksCriarSenha/, [{ LinkId: 7 }]);
    const pool = { request: () => require("../db").sql.Request ? new (require("../db").sql.Request)(null) : null };
    const r = await links.criar(pool, 20, { motivo: "PRIMEIRO_CARGO", porMembroId: 5 });
    expect(r).toMatchObject({ linkId: 7 });
    expect(r.segredo).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const ins = rodou(/INSERT INTO LinksCriarSenha/);
    expect(ins).toHaveLength(1);
    expect(ins[0].sql).toMatch(/UPDATE LinksCriarSenha SET CanceladoEm = SYSUTCDATETIME\(\)\s+WHERE MembroId = @m AND UsadoEm IS NULL AND CanceladoEm IS NULL/);
    expect(ins[0].inputs).toMatchObject({ m: 20, h: hex(r.segredo), horas: 24, motivo: "PRIMEIRO_CARGO", por: 5 });
    expect(ins[0].sql).toMatch(/DATEADD\(HOUR, @horas, SYSUTCDATETIME\(\)\)/);
    expect(JSON.stringify(mockConsultas)).not.toContain(r.segredo);
    const outro = await links.criar(pool, 20, { motivo: "PRIMEIRO_CARGO", porMembroId: 5 });
    expect(outro.segredo).not.toBe(r.segredo);
  });

  test("ler: o formato errado nem chega ao banco; o certo procura pelo hash só o que vale (não usado, não cancelado, dentro do prazo)", async () => {
    const pool = { request: () => new (require("../db").sql.Request)(null) };
    for (const lixo of [null, undefined, 1, {}, [], "", "abc", "x".repeat(44), "x".repeat(42) + "=", "a".repeat(43) + " ", "<script>".padEnd(43, "a")]) {
      expect([lixo, await links.ler(pool, lixo)]).toEqual([lixo, null]);
    }
    expect(mockConsultas).toHaveLength(0);
    const segredo = "A".repeat(20) + "_-" + "b".repeat(21);
    quando(/FROM LinksCriarSenha/, [{ LinkId: 9, MembroId: 20 }]);
    expect(await links.ler(pool, segredo)).toEqual({ linkId: 9, membroId: 20 });
    const c = rodou(/FROM LinksCriarSenha/)[0];
    expect(c.inputs.h).toBe(hex(segredo));
    expect(c.sql).toMatch(/SegredoHash = @h AND UsadoEm IS NULL AND CanceladoEm IS NULL AND ExpiraEm > SYSUTCDATETIME\(\)/);
  });

  test("consumir: uma vez só (a condição está no próprio UPDATE); cancelar os pendentes da pessoa", async () => {
    const pool = { request: () => new (require("../db").sql.Request)(null) };
    expect(await links.consumir(pool, 9, 20)).toBe(false);
    quando(/UPDATE LinksCriarSenha SET UsadoEm/, [{ LinkId: 9 }]);
    expect(await links.consumir(pool, 9, 20)).toBe(true);
    const c = rodou(/UPDATE LinksCriarSenha SET UsadoEm/)[1];
    expect(c.inputs).toMatchObject({ id: 9, m: 20 });
    expect(c.sql).toMatch(/WHERE LinkId = @id AND MembroId = @m AND UsadoEm IS NULL AND CanceladoEm IS NULL AND ExpiraEm > SYSUTCDATETIME\(\)/);
    await links.cancelarPendentes(pool, 20);
    expect(rodou(/UPDATE LinksCriarSenha SET CanceladoEm = SYSUTCDATETIME\(\)\s+WHERE MembroId = @m AND UsadoEm IS NULL AND CanceladoEm IS NULL/)).toHaveLength(1);
  });
});

// =====================================================================================================================================================
describe("o cargo que chega (shared/cargoRecebido.js)", () => {
  const pool = () => ({ request: () => new (require("../db").sql.Request)(null) });

  test("zerar: a senha, a provisória, o PIN, a senha velha do cargo, os códigos do \"Esqueci\" e os links pendentes, numa consulta só; as sessões caem", async () => {
    quando(REVOGA, [{ SessaoId: SID }]);
    const n = await cargoRecebido.zerarAcessoDeAntes(pool(), 20);
    expect(n).toBe(1);
    const z = rodou(ZERA);
    expect(z).toHaveLength(1);
    for (const parte of [/SET XACT_ABORT ON/, /BEGIN TRAN/, /DELETE FROM SenhasPessoa WHERE MembroId = @m/, /DELETE FROM MembroPins WHERE MembroId = @m/,
      /UPDATE Lideranca SET SenhaHash = NULL WHERE MembroId = @m/, /UPDATE CodigosAcessoMembro SET Usado = 1 WHERE MembroId = @m AND Usado = 0/,
      /UPDATE LinksCriarSenha SET CanceladoEm = SYSUTCDATETIME\(\)\s+WHERE MembroId = @m AND UsadoEm IS NULL AND CanceladoEm IS NULL/, /COMMIT/]) expect(z[0].sql).toMatch(parte);
    expect(z[0].inputs.m).toBe(20);
    expect(rodou(REVOGA).map((c) => c.inputs.membroId)).toEqual([20]);
    expect(auth.sessaoRevogada(SID)).toBe(true);
  });

  test("com e-mail: o link vai para o e-mail da ficha (no endereço do aplicativo; o segredo só no e-mail); a trilha sem o e-mail nem o segredo", async () => {
    quando(/SELECT Nome, Email FROM MembroReferencia WHERE MembroId = @m/, [{ Nome: "Ana Souza", Email: "ana.souza@exemplo.org" }]);
    quando(/INSERT INTO LinksCriarSenha/, [{ LinkId: 7 }]);
    const r = await cargoRecebido.depoisDoCargo(pool(), { membroId: 20, origem: "PRIMEIRO_CARGO", por: { membroId: 5, nome: "Secretária Geral" },
      base: "https://app.ieadespa.org.br", cargoDaGeral: false, sessoesEncerradas: 2, log: { error() {} } });
    expect(r.situacao).toBe("ENVIADO");
    expect(mockEmails).toHaveLength(1);
    const e = mockEmails[0];
    expect(e.email).toBe("ana.souza@exemplo.org");
    expect(e.aguardarEntrega).toBe(false);
    const m = /https:\/\/app\.ieadespa\.org\.br\/#criar-senha=([A-Za-z0-9_-]{43})/.exec(e.mensagem);
    expect(m).not.toBeNull();
    expect(rodou(/INSERT INTO LinksCriarSenha/)[0].inputs.h).toBe(hex(m[1]));
    expect(e.mensagem).toMatch(/24 horas/);
    expect(e.mensagem).toContain("20");   // a matrícula, para entrar depois
    expect(e.html).toContain(`href="https://app.ieadespa.org.br/#criar-senha=${m[1]}"`);
    expect(r.mensagem).toMatch(/link/);
    expect(r.mensagem).not.toContain("ana.souza");
    const trilha = registrarAuditoria.mock.calls.map((c) => c[0]).find((a) => a.acao === "CARGO_RECEBIDO_ACESSO_NOVO");
    expect(trilha).toMatchObject({ tabela: "SenhasPessoa", registroId: 20, usuarioId: 5, dadosDepois: { origem: "PRIMEIRO_CARGO", link: "ENVIADO", sessoesEncerradas: 2 } });
    expect(JSON.stringify(registrarAuditoria.mock.calls)).not.toMatch(new RegExp(`ana\\.souza|${m[1]}`));
    expect(mockAvisos).toHaveLength(0);
  });

  test("sem e-mail: nada de link nem e-mail; a mensagem diz que a senha provisória é da secretaria do nível de cima", async () => {
    quando(/SELECT Nome, Email FROM MembroReferencia WHERE MembroId = @m/, [{ Nome: "Ana Souza", Email: null }]);
    const r = await cargoRecebido.depoisDoCargo(pool(), { membroId: 20, origem: "PRIMEIRO_CARGO", por: { membroId: 5 }, base: "https://app.ieadespa.org.br", log: { error() {} } });
    expect(r.situacao).toBe("SEM_EMAIL");
    expect(rodou(/INSERT INTO LinksCriarSenha/)).toHaveLength(0);
    expect(mockEmails).toHaveLength(0);
    expect(r.mensagem).toMatch(/não tem e-mail/);
    expect(r.mensagem).toMatch(/nível de cima/);
    expect(registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ acao: "CARGO_RECEBIDO_ACESSO_NOVO", dadosDepois: expect.objectContaining({ link: "SEM_EMAIL" }) }));
  });

  test("o e-mail que não sai: a mensagem diz o caminho (o \"Esqueci a senha\" ou a provisória do nível de cima); a trilha marca", async () => {
    mockEmailSai = false;
    quando(/SELECT Nome, Email FROM MembroReferencia WHERE MembroId = @m/, [{ Nome: "Ana Souza", Email: "ana.souza@exemplo.org" }]);
    quando(/INSERT INTO LinksCriarSenha/, [{ LinkId: 7 }]);
    const r = await cargoRecebido.depoisDoCargo(pool(), { membroId: 20, origem: "CARGO_SUBIU", por: { membroId: 5 }, base: "https://app.ieadespa.org.br", log: { error() {} } });
    expect(r.situacao).toBe("NAO_SAIU");
    expect(r.mensagem).toMatch(/Esqueci a senha/);
    expect(registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ dadosDepois: expect.objectContaining({ origem: "CARGO_SUBIU", link: "NAO_SAIU" }) }));
  });

  test("cargo da Geral: o aviso ao Presidente (nomes e matrículas, sem o e-mail), com a referência na trilha do ato; com avisar: false, nada", async () => {
    quando(/SELECT Nome, Email FROM MembroReferencia WHERE MembroId = @m/, [{ Nome: "Ana Souza", Email: "ana.souza@exemplo.org" }]);
    quando(/INSERT INTO LinksCriarSenha/, [{ LinkId: 7 }]);
    await cargoRecebido.depoisDoCargo(pool(), { membroId: 20, origem: "CARGO_SUBIU", por: { membroId: 5, nome: "Secretária Geral" }, base: "https://app.ieadespa.org.br",
      cargoDaGeral: true, log: { error() {} } });
    expect(mockAvisos).toHaveLength(1);
    expect(mockAvisos[0]).toMatchObject({ regraChave: "ACESSO_DE_CARGO_DA_GERAL", alvoMembroId: 20,
      trilha: { tabela: "SenhasPessoa", registroId: 20, acao: "CARGO_RECEBIDO_ACESSO_NOVO" } });
    expect(mockAvisos[0].mensagem).toMatch(/Ana Souza/);
    expect(mockAvisos[0].mensagem).toMatch(/link/);
    expect(mockAvisos[0].mensagem).not.toMatch(/ana\.souza|criar-senha=/);
    mockAvisos.length = 0;
    await cargoRecebido.depoisDoCargo(pool(), { membroId: 20, origem: "JUNCAO", por: { membroId: 5 }, base: "https://app.ieadespa.org.br", cargoDaGeral: true, avisar: false, log: { error() {} } });
    expect(mockAvisos).toHaveLength(0);
  });
});

// =====================================================================================================================================================
describe("auth/link-senha (o link do e-mail abre \"crie a sua senha\")", () => {
  const SEGREDO = "Q".repeat(10) + "w-_" + "9".repeat(30);
  const banco = ({ link = [{ LinkId: 9, MembroId: 20 }], membro = [{ MembroId: 20, Nome: "Ana Souza", DataNascimento: "1990-05-10" }], cargo = [{ n: 1 }] } = {}) => {
    quando(/FROM LinksCriarSenha/, link);
    quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membro);
    quando(/SELECT TOP 1 1 AS n FROM Lideranca WHERE MembroId = @m/, cargo);
  };

  test("lixo: a mesma recusa, sem tocar no banco (e nunca 500)", async () => {
    const respostas = [];
    for (const corpo of [{}, { link: null }, { link: 123 }, { link: [] }, { link: "abc" }, { link: "x".repeat(5000) }, { link: "' OR 1=1 --".padEnd(43, "a") }, [SEGREDO]]) {
      const r = await chamar(hLink, { corpo });
      respostas.push([r.status, r.body]);
    }
    expect(new Set(respostas.map((x) => JSON.stringify(x))).size).toBe(1);
    expect(respostas[0][0]).toBe(401);
    expect(mockConsultas).toHaveLength(0);
  });

  test("o link que vale abre \"crie a sua senha\" (o bilhete do link), nunca a sessão; não gasta o link", async () => {
    banco();
    const r = await chamar(hLink, { corpo: { link: SEGREDO } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, criarSenha: "LINK", nome: "Ana Souza", matricula: 20 });
    expect(r.body.token).toBeUndefined();
    const b = entrada.lerBilheteDeCriarSenha(r.body.bilhete);
    expect(b).toMatchObject({ membroId: 20, motivo: "LINK", linkId: 9, estado: "-" });
    expect(rodou(/FROM LinksCriarSenha/)[0].inputs.h).toBe(hex(SEGREDO));
    expect(rodou(/UPDATE LinksCriarSenha SET UsadoEm/)).toHaveLength(0);
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
    expect(r.headers["Cache-Control"]).toBe("no-store");
  });

  test("o link que não existe, o já usado, o vencido, o cancelado, o de quem perdeu o cargo e o de quem saiu do rol: a MESMA resposta", async () => {
    const respostas = [];
    for (const caso of [{ link: [] }, { membro: [] }, { cargo: [] }]) {
      mockRegras = []; banco(caso);
      const r = await chamar(hLink, { corpo: { link: SEGREDO } });
      respostas.push(JSON.stringify([r.status, r.body]));
    }
    expect(new Set(respostas).size).toBe(1);
    expect(JSON.parse(respostas[0])[0]).toBe(401);
    mockConsultas = [];
    const lixo = await chamar(hLink, { corpo: { link: "abc" } });
    expect(JSON.stringify([lixo.status, lixo.body])).toBe(respostas[0]);
  });

  test("F5: quem só tem o cargo da Estrutura (o mandato que não foi encerrado e não venceu) também tem cargo: o link abre", async () => {
    banco({ cargo: [] });
    quando(/FROM EstruturaMandatos WHERE MembroId = @m AND EncerradoEm IS NULL AND Fim >= @hoje/, [{ n: 1 }]);
    const r = await chamar(hLink, { corpo: { link: SEGREDO } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, criarSenha: "LINK", matricula: 20 });
    mockRegras = []; banco({ cargo: [] });
    expect((await chamar(hLink, { corpo: { link: SEGREDO } })).status).toBe(401);   // sem cargo nenhum: a mesma recusa
  });
});

// =====================================================================================================================================================
describe("auth/criar-senha com o bilhete do link", () => {
  const SENHA = "Castanheira no quintal 7";
  const bilheteDoLink = (extra = {}) => segundoFatorBilhete({ membroId: 20, estado: "-", motivo: "LINK", linkId: 9, ...extra });
  const segundoFatorBilhete = (d) => require("../segundoFator").emitirBilhete(d, "senha");
  const banco = ({ gasto = [{ LinkId: 9 }] } = {}) => {
    quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, [{ MembroId: 20, Nome: "Ana Souza", DataNascimento: "1990-05-10" }]);
    quando(/SELECT SenhaHash, Provisoria, ProvisoriaExpiraEm FROM SenhasPessoa/, []);
    quando(/SELECT TOP 1 1 AS n FROM Lideranca WHERE MembroId = @m/, [{ n: 1 }]);
    quando(/UPDATE LinksCriarSenha SET UsadoEm/, gasto);
    quando(/FROM Lideranca l\s/, [{ membroId: 20, papelId: 3, escopoTipo: "CONGREGACAO", escopoId: 7, senhaHash: null, departamentoId: null, ativoAte: null,
      papelNome: "Dirigente", papelNivel: "CONGREGACAO", permissoesStr: "reunioes", nome: "Ana Souza", ativo: 1 }]);
    quando(/INSERT INTO SessoesAtivas/, [{ SessaoId: SID }]);
  };

  test("cria a senha e gasta o link na MESMA transação; a sessão abre (com o cargo)", async () => {
    banco();
    const r = await chamar(hCriar, { corpo: { bilhete: bilheteDoLink(), senha: SENHA } });
    expect(r.status).toBe(200);
    expect(typeof r.body.token).toBe("string");
    const gasto = rodou(/UPDATE LinksCriarSenha SET UsadoEm/);
    const gravou = rodou(/UPDATE SenhasPessoa WITH \(UPDLOCK, SERIALIZABLE\)/);
    expect(gasto).toHaveLength(1);
    expect(gasto[0].inputs).toMatchObject({ id: 9, m: 20 });
    expect(gravou).toHaveLength(1);
    expect(gasto[0].transacao).not.toBeNull();
    expect(gravou[0].transacao).toBe(gasto[0].transacao);
    expect(mockConsultas.indexOf(gasto[0])).toBeLessThan(mockConsultas.indexOf(gravou[0]));
    expect(mockTransacoes[gasto[0].transacao - 1].estado).toBe("confirmada");
    expect(registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ acao: "SENHA_CRIADA", dadosDepois: { motivo: "LINK" } }));
  });

  test("o link já gasto (ou cancelado no meio): 401, nenhuma senha gravada, a transação desfeita", async () => {
    banco({ gasto: [] });
    const r = await chamar(hCriar, { corpo: { bilhete: bilheteDoLink(), senha: SENHA } });
    expect(r.status).toBe(401);
    expect(r.body.token).toBeUndefined();
    expect(rodou(/UPDATE SenhasPessoa WITH/)).toHaveLength(0);
    expect(mockTransacoes.every((t) => t.estado === "desfeita")).toBe(true);
  });

  test("o bilhete do link sem o id do link, ou de quem perdeu o cargo: 401", async () => {
    banco();
    expect((await chamar(hCriar, { corpo: { bilhete: bilheteDoLink({ linkId: undefined }), senha: SENHA } })).status).toBe(401);
    mockRegras = []; banco();
    mockRegras.unshift([/SELECT TOP 1 1 AS n FROM Lideranca WHERE MembroId = @m/, []]);
    expect((await chamar(hCriar, { corpo: { bilhete: bilheteDoLink(), senha: SENHA } })).status).toBe(401);
    expect(rodou(/UPDATE SenhasPessoa WITH/)).toHaveLength(0);
  });

  test("a senha fraca não gasta o link (a pessoa tenta de novo com o mesmo)", async () => {
    banco();
    const r = await chamar(hCriar, { corpo: { bilhete: bilheteDoLink(), senha: "12345678" } });
    expect(r.status).toBe(400);
    expect(rodou(/UPDATE LinksCriarSenha SET UsadoEm/)).toHaveLength(0);
  });

  test("criar a senha por qualquer caminho cancela os links pendentes da pessoa", async () => {
    banco();
    const b = segundoFatorBilhete({ membroId: 20, estado: "-", motivo: "ESQUECI" });
    const r = await chamar(hCriar, { corpo: { bilhete: b, senha: SENHA } });
    expect(r.status).toBe(200);
    const cancela = rodou(/UPDATE LinksCriarSenha SET CanceladoEm = SYSUTCDATETIME\(\)\s+WHERE MembroId = @m AND UsadoEm IS NULL AND CanceladoEm IS NULL/);
    expect(cancela).toHaveLength(1);
    expect(cancela[0].transacao).toBe(rodou(/UPDATE SenhasPessoa WITH/)[0].transacao);
  });
});

// =====================================================================================================================================================
describe("GestaoLideranca: o cargo que chega", () => {
  const NIVEL = { 1: "GLOBAL", 2: "CONGREGACAO", 3: "AREA" };
  function banco({ lideranca = [], email = "joana@exemplo.org" } = {}) {
    quando(/FROM MembroReferencia WHERE MembroId = @id/, (i) => (Number(i.id) === 20 ? [{ MembroId: 20, Nome: "Joana" }] : []));
    quando(/SELECT Nome, Email FROM MembroReferencia WHERE MembroId = @m/, [{ Nome: "Joana", Email: email }]);
    quando(/SELECT PapelId, Nivel FROM Papeis WHERE PapelId = @id/, (i) => (NIVEL[i.id] ? [{ PapelId: i.id, Nivel: NIVEL[i.id] }] : []));
    quando(/SELECT Nivel FROM Papeis WHERE PapelId = @id/, (i) => (NIVEL[i.id] ? [{ Nivel: NIVEL[i.id] }] : []));
    quando(/SELECT LiderancaId, PapelId, EscopoTipo, EscopoId FROM Lideranca WHERE MembroId = @id/, lideranca);
    quando(/SELECT 1 AS ok FROM (Congregacoes|Areas) WHERE/, [{ ok: 1 }]);
    quando(/INSERT INTO LinksCriarSenha/, [{ LinkId: 7 }]);
  }
  const conceder = (extra) => ({ membroId: 20, papelId: 2, escopoTipo: "CONGREGACAO", escopoId: 7, ...extra });
  const origemProd = "https://app.ieadespa.org.br";

  test("o 1º cargo: o acesso de antes cai e o link vai para o e-mail da ficha; a resposta diz isso sem o endereço", async () => {
    banco();
    const r = await chamar(hLideranca, { token: geral(), corpo: conceder(), origem: origemProd });
    expect(r.body.sucesso).toBe(true);
    expect(rodou(ZERA)).toHaveLength(1);
    expect(rodou(ZERA)[0].inputs.m).toBe(20);
    expect(mockEmails).toHaveLength(1);
    expect(mockEmails[0].mensagem).toMatch(/^[\s\S]*https:\/\/app\.ieadespa\.org\.br\/#criar-senha=[A-Za-z0-9_-]{43}/);
    expect(r.body.mensagem).toMatch(/link/);
    expect(r.body.mensagem).not.toContain("joana@");
    expect(r.body.cargoChegou).toBeUndefined();
    expect(rodou(/INSERT INTO LinksCriarSenha/)[0].inputs).toMatchObject({ m: 20, motivo: "PRIMEIRO_CARGO", por: 5 });
    expect(mockAvisos).toHaveLength(0);
    expect(registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ tabela: "Lideranca", acao: "Concedeu liderança",
      dadosDepois: expect.objectContaining({ acessoDeAntesEncerrado: true }) }));
  });

  test("o 1º cargo sem e-mail na ficha: zera, nada de link; a resposta diz que a provisória é do nível de cima", async () => {
    banco({ email: null });
    const r = await chamar(hLideranca, { token: geral(), corpo: conceder(), origem: origemProd });
    expect(r.body.sucesso).toBe(true);
    expect(rodou(ZERA)).toHaveLength(1);
    expect(mockEmails).toHaveLength(0);
    expect(r.body.mensagem).toMatch(/nível de cima/);
  });

  test("o cargo que sobe de nível (congregação → Geral): zera, manda o link e avisa o Presidente", async () => {
    banco({ lideranca: [{ LiderancaId: 9, PapelId: 2, EscopoTipo: "CONGREGACAO", EscopoId: 7 }] });
    const r = await chamar(hLideranca, { token: geral(), corpo: conceder({ papelId: 1, escopoTipo: "GLOBAL", escopoId: null }), origem: origemProd });
    expect(r.body.sucesso).toBe(true);
    expect(rodou(ZERA)).toHaveLength(1);
    expect(mockEmails).toHaveLength(1);
    expect(rodou(/INSERT INTO LinksCriarSenha/)[0].inputs.motivo).toBe("CARGO_SUBIU");
    expect(mockAvisos).toHaveLength(1);
    expect(mockAvisos[0]).toMatchObject({ regraChave: "ACESSO_DE_CARGO_DA_GERAL", alvoMembroId: 20 });
  });

  test("o cargo que sobe dentro do mesmo papel (congregação → área, o papel de área): zera", async () => {
    banco({ lideranca: [{ LiderancaId: 9, PapelId: 2, EscopoTipo: "CONGREGACAO", EscopoId: 7 }] });
    const r = await chamar(hLideranca, { token: geral(), corpo: conceder({ papelId: 3, escopoTipo: "AREA", escopoId: 4 }), origem: origemProd });
    expect(r.body.sucesso).toBe(true);
    expect(rodou(ZERA)).toHaveLength(1);
    expect(mockAvisos).toHaveLength(0);
  });

  test("o cargo que muda sem subir (outra congregação, ou desce da Geral) e o mandato renovado: não zera nem manda link", async () => {
    for (const [antes, depois] of [
      [{ PapelId: 2, EscopoTipo: "CONGREGACAO", EscopoId: 7 }, conceder({ escopoId: 8 })],
      [{ PapelId: 1, EscopoTipo: "GLOBAL", EscopoId: null }, conceder()],
      [{ PapelId: 2, EscopoTipo: "CONGREGACAO", EscopoId: 7 }, conceder({ duracaoMeses: 12 })]]) {
      mockRegras = []; mockConsultas = []; mockEmails.length = 0;
      banco({ lideranca: [{ LiderancaId: 9, ...antes }] });
      const r = await chamar(hLideranca, { token: geral(), corpo: depois, origem: origemProd });
      expect([JSON.stringify(depois), r.body.sucesso]).toEqual([JSON.stringify(depois), true]);
      expect(rodou(ZERA)).toHaveLength(0);
      expect(mockEmails).toHaveLength(0);
      expect(r.body.mensagem).not.toMatch(/link/);
    }
  });

  test("tirar o cargo cancela os links pendentes da pessoa", async () => {
    banco();
    quando(/DELETE FROM Lideranca/, { linhasAfetadas: 1 });
    quando(/SELECT COUNT\(\*\) AS total/, [{ total: 2 }]);
    const r = await chamar(hLideranca, { metodo: "DELETE", token: geral(), ligado: { membroId: "20" } });
    expect(r.body.sucesso).toBe(true);
    const c = rodou(/UPDATE LinksCriarSenha SET CanceladoEm = SYSUTCDATETIME\(\)\s+WHERE MembroId = @m AND UsadoEm IS NULL AND CanceladoEm IS NULL/);
    expect(c).toHaveLength(1);
    expect(c[0].inputs.m).toBe(20);
  });

  test("em lote: cada um que recebe o 1º cargo é zerado na hora; os links saem depois, um por pessoa, e cada resultado diz o seu", async () => {
    banco();
    mockRegras.unshift([/FROM MembroReferencia WHERE MembroId = @id/, (i) => ([20, 21].includes(Number(i.id)) ? [{ MembroId: Number(i.id), Nome: "P" + i.id }] : [])]);
    const r = await chamar(hLideranca, { token: geral(), corpo: { membroIds: [20, 21], papelId: 2, escopoTipo: "CONGREGACAO", escopoId: 7 }, ligado: { membroId: "lote" }, origem: origemProd });
    expect(r.body.sucesso).toBe(true);
    expect(rodou(ZERA).map((c) => c.inputs.m)).toEqual([20, 21]);
    expect(mockEmails).toHaveLength(2);
    const ultimoZerar = mockConsultas.lastIndexOf(rodou(ZERA)[1]);
    const primeiroLink = mockConsultas.indexOf(rodou(/INSERT INTO LinksCriarSenha/)[0]);
    expect(ultimoZerar).toBeLessThan(primeiroLink);
    expect(r.body.resultados.map((x) => /link/.test(x.mensagem))).toEqual([true, true]);
    expect(r.body.resultados.every((x) => x.cargoChegou === undefined)).toBe(true);
  });
});
