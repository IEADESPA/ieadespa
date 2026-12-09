// O LOGIN NOVO (issue #120, 03/12/2026), a parte de depois da senha: a 2ª etapa da Geral (SegundoFator), a confirmação reforçada (ChavesAcesso e
// auth.exigirFatorRecente) e a troca da senha (TrocarSenha). Decisões do responsável (03/12/2026):
//  - na Geral, a digital (a chave do aparelho, vD.4) SÓ ao entrar com a senha e nos atos de dinheiro grande; quem ainda não tem a chave a cadastra ali,
//    uma vez, com a senha (fica na auditoria); nada de código por e-mail;
//  - nos outros cargos, a confirmação reforçada é a senha digitada de novo;
//  - a senha é uma só para tudo, e quem está na sessão troca a sua (membro ou liderança), com a senha atual conferida nas mesmas tentativas do login.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-a-segunda-etapa-0123456789";

let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  return { getPool: async () => ({ request: () => novaRequisicao() }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));

const auth = require("../auth");
const senhas = require("../senhaPessoa");
const segundoFator = require("../segundoFator");
const { registrarAuditoria } = require("../auditoria");
const { enviarEmailNotificacao } = require("../notificacaoEmail");
const hSegunda = require("../../SegundoFator/index.js");
const hChaves = require("../../ChavesAcesso/index.js");
const hTrocar = require("../../TrocarSenha/index.js");

let contadorIp = 1;
const novoIp = () => `177.50.${Math.floor(contadorIp / 250)}.${(contadorIp++ % 250) + 1}`;
async function chamar(handler, { acao = "", metodo = "POST", corpo = {}, token, origem = "http://localhost:4280" } = {}) {
  const context = { bindingData: { acao }, log: Object.assign(() => {}, { error() {}, info() {}, warn() {}, verbose() {} }) };
  await handler(context, { method: metodo, query: {}, body: corpo, headers: { "x-forwarded-for": `${novoIp()}:5000, 40.70.146.136:6000`, origin: origem,
    "user-agent": "Mozilla/5.0 (Linux; Android 14) Mobile", ...(token ? { "x-auth-token": token } : {}) } });
  return context.res;
}
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
const setCookie = (res) => (res && res.headers ? res.headers["Set-Cookie"] : undefined);

const SENHA = "Vila Nova 2026!";
const SID = "11111111-2222-3333-4444-555555555555";
const OUTRO_SID = "11111111-2222-3333-4444-666666666666";
const livre = { EstavaBloqueado: false, Falhas: 1, BloqueadaAgora: false };
const daGeral = (extra = {}) => [{ membroId: 20, papelId: 9, escopoTipo: "GLOBAL", escopoId: null, departamentoId: null, ativoAte: null, papelNome: "Tesoureiro Geral",
  papelNivel: "GLOBAL", permissoesStr: "financeiro", nome: "Ana Souza", ativo: 1, ...extra }];
const chave = [{ chaveId: 1, credencialId: "Y3JlZA", chavePublica: "cGs", contador: 0, transportes: "internal", apelido: "celular", dispositivoInfo: null, criadoEm: null, ultimoUsoEm: null }];
const bilheteDaGeral = (extra = {}) => segundoFator.emitirBilhete({ membroId: 20, papelId: 9, escopoTipo: "GLOBAL", escopoId: null, lembrar: false, cadastrar: false, ...extra });

function geralNoBanco({ chaves = [] } = {}) {
  quando(/FROM Lideranca l\s/, daGeral());
  quando(/FROM dbo\.ChavesAcesso WHERE MembroId = @m AND Ativa = 1/, chaves);
  quando(/SELECT Nome, Email FROM dbo\.MembroReferencia/, [{ Nome: "Ana Souza", Email: "ana@exemplo.org" }]);
  quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
  quando(/INSERT INTO SessoesAtivas/, [{ SessaoId: SID }]);
  quando(/UPDATE SessoesAtivas SET AparelhoHash/, [{ n: 1 }]);
}

let espias = [];
const espiar = (obj, nome, impl) => { const e = jest.spyOn(obj, nome).mockImplementation(impl); espias.push(e); return e; };
beforeEach(() => { mockRegras = []; mockConsultas = []; registrarAuditoria.mockClear(); enviarEmailNotificacao.mockClear(); auth._reiniciarRevogacoes(); });
afterEach(() => { espias.forEach((e) => e.mockRestore()); espias = []; });

// =====================================================================================================================================================
describe("SegundoFator — a 2ª etapa da Geral, sem e-mail", () => {
  test.each(["codigo/enviar", "codigo"])("%s: o código por e-mail acabou — 410, sem e-mail e sem tocar o banco", async (acao) => {
    const r = await chamar(hSegunda, { acao, corpo: { bilhete: bilheteDaGeral(), codigo: "123456" } });
    expect(r.status).toBe(410);
    expect(r.body).toMatchObject({ sucesso: false, aposentada: true });
    expect(r.body.token).toBeUndefined();
    expect(enviarEmailNotificacao).not.toHaveBeenCalled();
    expect(mockConsultas).toHaveLength(0);
  });

  test("bilhete que não vale (lixo, o de criar a senha, sem bilhete): 401, sem sessão", async () => {
    geralNoBanco({ chaves: chave });
    const deCriarSenha = segundoFator.emitirBilhete({ membroId: 20, estado: "-", motivo: "PIN" }, "senha");
    for (const bilhete of ["F.lixo.lixo", deCriarSenha, undefined]) {
      const r = await chamar(hSegunda, { acao: "chave", corpo: { bilhete, resposta: { id: "Y3JlZA" } } });
      expect(r.status).toBe(401);
    }
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });

  test("a chave certa: a tentativa reservada antes, a sessão com a confirmação CHAVE; com 'lembrar', o cookie do aparelho", async () => {
    geralNoBanco({ chaves: chave });
    const conferir = espiar(segundoFator, "conferirUso", async () => {
      expect(rodou(/UPDATE t SET\s+Falhas = CASE/)[0].inputs).toMatchObject({ m: 20, c: "FATOR" });   // reservada ANTES de conferir
      return { sucesso: true, chaveId: 1 };
    });
    const r = await chamar(hSegunda, { acao: "chave", corpo: { bilhete: bilheteDaGeral({ lembrar: true }), resposta: { id: "Y3JlZA" } } });
    expect(conferir).toHaveBeenCalledTimes(1);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, matricula: 20 });
    const s = auth.getSessao(r.body.token);
    expect(s).toMatchObject({ membroId: 20, via: "SENHA", sid: SID });
    expect(s.fator.via).toBe("CHAVE");
    expect(segundoFator.fatorRecente(s)).toBe(true);
    expect(setCookie(r)).toMatch(/^ieadespa_aparelho=11111111-2222-3333-4444-555555555555\..+HttpOnly/);
    expect(rodou(/UPDATE SessoesAtivas SET AparelhoHash/)[0].inputs.chave).toBe(true);     // o aparelho passou pela chave
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(rodou(/SET Falhas = 0, BloqueadoAte = NULL/).map((c) => c.inputs.c)).toEqual(["FATOR"]);
  });

  test("a chave certa sem 'lembrar': a sessão, sem cookie", async () => {
    geralNoBanco({ chaves: chave });
    espiar(segundoFator, "conferirUso", async () => ({ sucesso: true, chaveId: 1 }));
    const r = await chamar(hSegunda, { acao: "chave", corpo: { bilhete: bilheteDaGeral(), resposta: { id: "Y3JlZA" } } });
    expect(r.body.sucesso).toBe(true);
    expect(setCookie(r)).toBeUndefined();
  });

  test("a chave recusada: a mensagem, sem sessão, e a tentativa fica contada", async () => {
    geralNoBanco({ chaves: chave });
    espiar(segundoFator, "conferirUso", async () => ({ erro: "O aparelho não confirmou." }));
    const r = await chamar(hSegunda, { acao: "chave", corpo: { bilhete: bilheteDaGeral(), resposta: { id: "Y3JlZA" } } });
    expect(r.body).toEqual({ sucesso: false, mensagem: "O aparelho não confirmou." });
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
    expect(rodou(/SET Falhas = 0, BloqueadoAte = NULL/)).toHaveLength(0);
  });

  test("bloqueada por tentativas: nem confere a chave", async () => {
    geralNoBanco({ chaves: chave });
    mockRegras = mockRegras.filter(([p]) => !/UPDATE t SET/.test(String(p)));
    quando(/UPDATE t SET\s+Falhas = CASE/, [{ EstavaBloqueado: true, Falhas: 10, BloqueadaAgora: false }]);
    const conferir = espiar(segundoFator, "conferirUso", async () => ({ sucesso: true }));
    const r = await chamar(hSegunda, { acao: "chave", corpo: { bilhete: bilheteDaGeral(), resposta: { id: "Y3JlZA" } } });
    expect(r.body.sucesso).toBe(false);
    expect(conferir).not.toHaveBeenCalled();
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });

  describe("a 1ª chave, na entrada (só quem ainda não tem nenhuma, e só com o bilhete de cadastro)", () => {
    test("cadastro/opcoes: o desafio de cadastro deste aparelho", async () => {
      geralNoBanco();
      const r = await chamar(hSegunda, { acao: "cadastro/opcoes", corpo: { bilhete: bilheteDaGeral({ cadastrar: true }) } });
      expect(r.status).toBe(200);
      expect(r.body.sucesso).toBe(true);
      expect(r.body.opcoes && r.body.opcoes.challenge).toBeTruthy();
      expect(rodou(/INSERT INTO dbo\.DesafiosWebAuthn/)[0].inputs).toMatchObject({ m: 20, t: "REGISTRO" });
    });
    test("quem já tem chave, ou o bilhete que não é de cadastro: 409, nada de desafio de cadastro (entra com a chave que tem)", async () => {
      geralNoBanco({ chaves: chave });
      const jaTem = await chamar(hSegunda, { acao: "cadastro/opcoes", corpo: { bilhete: bilheteDaGeral({ cadastrar: true }) } });
      mockRegras = []; mockConsultas = [];
      geralNoBanco();
      const naoE = await chamar(hSegunda, { acao: "cadastro/opcoes", corpo: { bilhete: bilheteDaGeral({ cadastrar: false }) } });
      for (const r of [jaTem, naoE]) {
        expect(r.status).toBe(409);
        expect(r.body.sucesso).toBe(false);
        expect(r.body.opcoes).toBeUndefined();
      }
      expect(rodou(/INSERT INTO dbo\.DesafiosWebAuthn/)).toHaveLength(0);
    });
    test("cadastro: grava a chave, fica na auditoria e entra com a confirmação CHAVE (e o cookie, se pedido)", async () => {
      geralNoBanco();
      const concluir = espiar(segundoFator, "concluirCadastro", async (_pool, _req, dados) => {
        expect(rodou(/UPDATE t SET\s+Falhas = CASE/)[0].inputs).toMatchObject({ m: 20, c: "FATOR" });
        expect(dados).toMatchObject({ membroId: 20, apelido: "Celular da Ana", dispositivoInfo: expect.stringMatching(/Android/) });
        return { sucesso: true };
      });
      const r = await chamar(hSegunda, { acao: "cadastro", corpo: { bilhete: bilheteDaGeral({ cadastrar: true, lembrar: true }), resposta: { id: "nova" }, apelido: "Celular da Ana" } });
      expect(concluir).toHaveBeenCalledTimes(1);
      expect(r.body.sucesso).toBe(true);
      expect(auth.getSessao(r.body.token).fator.via).toBe("CHAVE");
      expect(setCookie(r)).toMatch(/^ieadespa_aparelho=/);
      expect(registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ tabela: "ChavesAcesso", registroId: 20, acao: "CHAVE_ACESSO_CADASTRADA_NA_ENTRADA", usuarioId: 20 }));
      expect(JSON.stringify(registrarAuditoria.mock.calls)).not.toMatch(/Vila Nova|nova"/);
    });
    test("cadastro de quem já tem chave (outra aba, outro aparelho): 409, nada gravado nem aberto", async () => {
      geralNoBanco({ chaves: chave });
      const concluir = espiar(segundoFator, "concluirCadastro", async () => ({ sucesso: true }));
      const r = await chamar(hSegunda, { acao: "cadastro", corpo: { bilhete: bilheteDaGeral({ cadastrar: true }), resposta: { id: "nova" } } });
      expect(r.status).toBe(409);
      expect(concluir).not.toHaveBeenCalled();
      expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
    });
    test("o aparelho não confirma o cadastro: a mensagem, sem sessão e sem auditoria", async () => {
      geralNoBanco();
      espiar(segundoFator, "concluirCadastro", async () => ({ erro: "O aparelho não confirmou o cadastro." }));
      const r = await chamar(hSegunda, { acao: "cadastro", corpo: { bilhete: bilheteDaGeral({ cadastrar: true }), resposta: { id: "nova" } } });
      expect(r.body).toEqual({ sucesso: false, mensagem: "O aparelho não confirmou o cadastro." });
      expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });
  });

  test("ação que não existe: 404", async () => {
    geralNoBanco();
    expect((await chamar(hSegunda, { acao: "qualquer", corpo: { bilhete: bilheteDaGeral() } })).status).toBe(404);
  });
});

// =====================================================================================================================================================
describe("a confirmação reforçada: na Geral a chave; nos outros cargos, a senha de novo; sem e-mail", () => {
  const sessaoLocal = (extra = {}) => auth.reassinarSessao({ membroId: 30, nome: "Carlos", termosPendentes: [], via: "SENHA", sid: SID, fator: { via: "NENHUM", em: Date.now() },
    concessoes: [{ origem: "PROPRIA", permissoes: ["pessoas"], nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], escopoExtensaoNome: null, departamentoId: null }], ...extra });
  const sessaoGeral = (extra = {}) => sessaoLocal({ membroId: 20, concessoes: [{ origem: "PROPRIA", permissoes: ["financeiro"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", escopoExtensaoNome: null, departamentoId: null }], ...extra });
  const senhaDe30 = () => {
    quando(/FROM SenhasPessoa/, [{ SenhaHash: senhas.hashSenha(SENHA, 30), Provisoria: false, ProvisoriaExpiraEm: null }]);
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
  };

  test("auth.exigirFatorRecente: 428 diz como confirmar (CHAVE na Geral, SENHA nos outros), sem falar em e-mail", () => {
    for (const [token, com] of [[sessaoGeral(), "CHAVE"], [sessaoLocal(), "SENHA"]]) {
      const ctx = {};
      expect(auth.exigirFatorRecente({ headers: { "x-auth-token": token } }, ctx)).toBe(false);
      expect(ctx.res.status).toBe(428);
      expect(ctx.res.body).toMatchObject({ sucesso: false, precisaFator: true, confirmarCom: com });
      expect(ctx.res.body.mensagem).not.toMatch(/e-mail|código/i);
    }
  });
  test("a senha digitada há menos de 10 minutos vale como confirmação recente", () => {
    const ctx = {};
    expect(auth.exigirFatorRecente({ headers: { "x-auth-token": sessaoLocal({ fator: { via: "SENHA", em: Date.now() - 60000 } }) } }, ctx)).toBe(true);
  });

  test("confirmar/senha (cargo que não é da Geral): a senha certa renova a confirmação na MESMA sessão; a tentativa conta como a do login", async () => {
    senhaDe30();
    const r = await chamar(hChaves, { acao: "confirmar/senha", corpo: { senha: SENHA }, token: sessaoLocal() });
    expect(r.status).toBe(200);
    const s = auth.getSessao(r.body.token);
    expect(s).toMatchObject({ membroId: 30, sid: SID });
    expect(s.fator.via).toBe("SENHA");
    expect(segundoFator.fatorRecente(s)).toBe(true);
    expect(rodou(/UPDATE t SET\s+Falhas = CASE/)[0].inputs).toMatchObject({ m: 30, c: "SENHA", lim: senhas.LIMITE_FALHAS });
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });
  test("confirmar/senha errada, ou bloqueada: 403, sem token novo", async () => {
    senhaDe30();
    const errada = await chamar(hChaves, { acao: "confirmar/senha", corpo: { senha: "outra senha 1234" }, token: sessaoLocal() });
    mockRegras = [];
    quando(/FROM SenhasPessoa/, [{ SenhaHash: senhas.hashSenha(SENHA, 30), Provisoria: false, ProvisoriaExpiraEm: null }]);
    quando(/UPDATE t SET\s+Falhas = CASE/, [{ EstavaBloqueado: true, Falhas: 5, BloqueadaAgora: false }]);
    const bloqueada = await chamar(hChaves, { acao: "confirmar/senha", corpo: { senha: SENHA }, token: sessaoLocal() });
    for (const r of [errada, bloqueada]) {
      expect(r.status).toBe(403);
      expect(r.body.sucesso).toBe(false);
      expect(r.body.token).toBeUndefined();
    }
  });
  test("confirmar/senha na Geral: recusada (a Geral confirma com a chave), sem conferir senha nenhuma", async () => {
    senhaDe30();
    const r = await chamar(hChaves, { acao: "confirmar/senha", corpo: { senha: SENHA }, token: sessaoGeral() });
    expect(r.status).toBe(403);
    expect(r.body.mensagem).toMatch(/digital|chave/i);
    expect(rodou(/FROM SenhasPessoa|UPDATE t SET/)).toHaveLength(0);
  });
  test("confirmar/senha sem a senha, ou com lixo: 400", async () => {
    for (const corpo of [{}, { senha: 123 }, { senha: "" }, { senha: "x".repeat(201) }]) {
      expect((await chamar(hChaves, { acao: "confirmar/senha", corpo, token: sessaoLocal() })).status).toBe(400);
    }
    expect(mockConsultas).toHaveLength(0);
  });
  test.each(["confirmar/codigo/enviar", "confirmar/codigo"])("%s: o código por e-mail acabou — 410, sem e-mail", async (acao) => {
    const r = await chamar(hChaves, { acao, corpo: { codigo: "123456" }, token: sessaoGeral() });
    expect(r.status).toBe(410);
    expect(r.body.token).toBeUndefined();
    expect(enviarEmailNotificacao).not.toHaveBeenCalled();
  });
  test("cadastrar, remover e tirar as chaves de alguém pedem a confirmação recente (na Geral, só a chave vale): 428 antes de tocar o banco", async () => {
    const admin = { concessoes: [{ origem: "PROPRIA", permissoes: ["permissoes", "financeiro"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", escopoExtensaoNome: null, departamentoId: null }], nivel: "GLOBAL" };
    const casos = [
      [sessaoGeral(admin), "CHAVE"],                                                              // o aparelho lembrado (fator NENHUM)
      [sessaoGeral({ ...admin, fator: { via: "SENHA", em: Date.now() - 1000 } }), "CHAVE"],       // na Geral, a senha não vale como confirmação
      [sessaoGeral({ ...admin, fator: { via: "CHAVE", em: Date.now() - 11 * 60000 } }), "CHAVE"], // a chave de 11 minutos atrás já venceu
      [sessaoLocal(), "SENHA"]
    ];
    for (const [token, com] of casos) {
      for (const [acao, corpo] of [["registrar/opcoes", {}], ["registrar", { resposta: {}, apelido: "x" }], ["remover", { chaveId: 1 }], ["admin/remover", { membroId: 21, motivo: "perdeu" }]]) {
        if (acao === "admin/remover" && com === "SENHA") continue;                 // (só o nível geral chega a esta ação)
        mockConsultas = [];
        const r = await chamar(hChaves, { acao, corpo, token });
        expect([acao, com, r.status, r.body.confirmarCom]).toEqual([acao, com, 428, com]);
        expect(mockConsultas).toHaveLength(0);
      }
    }
    // confirmada pela chave agora: o cadastro segue
    espiar(segundoFator, "opcoesDeCadastro", async () => ({ opcoes: { challenge: "abc" } }));
    const ok = await chamar(hChaves, { acao: "registrar/opcoes", token: sessaoGeral({ fator: { via: "CHAVE", em: Date.now() - 1000 } }) });
    expect(ok.status).toBe(200);
    expect(ok.body.opcoes).toEqual({ challenge: "abc" });
  });

  // O aparelho perdido (a reconferência do portão, 03/12/2026): tirar a chave também encerra os aparelhos lembrados (e as sessões abertas) da pessoa —
  // sem isso, o celular perdido continuava abrindo o sistema pelo aparelho lembrado. Quem tira a própria chave segue na sessão de agora.
  test("tirar a chave encerra as sessões e os aparelhos lembrados da pessoa (a própria: menos a sessão de agora)", async () => {
    const admin = { concessoes: [{ origem: "PROPRIA", permissoes: ["permissoes", "financeiro"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", escopoExtensaoNome: null, departamentoId: null }],
      nivel: "GLOBAL", fator: { via: "CHAVE", em: Date.now() - 1000 } };
    quando(/UPDATE dbo\.ChavesAcesso SET Ativa = 0/, []);
    quando(/UPDATE SessoesAtivas SET Encerrada = 1/, [{ SessaoId: OUTRO_SID }]);
    const r = await chamar(hChaves, { acao: "admin/remover", corpo: { membroId: 21, motivo: "perdeu o celular" }, token: sessaoGeral(admin) });
    expect(r.status).toBe(200);
    const derrubou = rodou(/UPDATE SessoesAtivas SET Encerrada = 1/);
    expect(derrubou).toHaveLength(1);
    expect(derrubou[0].inputs).toMatchObject({ membroId: 21 });
    expect(derrubou[0].inputs.exceto == null).toBe(true);
    expect(derrubou[0].sql).toMatch(/LembrarAte > SYSUTCDATETIME\(\)/);                      // até o aparelho lembrado de dias atrás
    expect(r.body.mensagem).toMatch(/aparelhos lembrados/);
    // o aparelho perdido guarda a senha no navegador (o login novo): a resposta lembra de gerar também a senha provisória (a 2ª reconferência, D1)
    expect(r.body.mensagem).toMatch(/aparelho foi perdido, gere também a senha provisória/);

    mockConsultas = [];
    quando(/UPDATE dbo\.ChavesAcesso SET Ativa = 0, RemovidaEm = SYSUTCDATETIME\(\), RemovidaPor = @por WHERE ChaveId/, []);
    const propria = await chamar(hChaves, { acao: "remover", corpo: { chaveId: 1 }, token: sessaoGeral({ fator: { via: "CHAVE", em: Date.now() - 1000 } }) });
    const derrubouPropria = rodou(/UPDATE SessoesAtivas SET Encerrada = 1/);
    expect(propria.status).toBe(200);
    expect(derrubouPropria).toHaveLength(1);
    expect(derrubouPropria[0].inputs).toMatchObject({ membroId: 20, exceto: SID });          // a sessão de agora continua
  });

  test("a lista das chaves (gestão da Geral) não depende mais da senha do cargo: os cargos da Geral e quem tem chave", async () => {
    quando(/FROM Lideranca l JOIN Papeis p/, [{ membroId: 20, nome: "Ana Souza", papel: "Tesoureiro Geral", chaves: 1, ultimoUsoEm: null }]);
    const token = sessaoGeral({ concessoes: [{ origem: "PROPRIA", permissoes: ["permissoes"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", escopoExtensaoNome: null, departamentoId: null }], nivel: "GLOBAL" });
    const r = await chamar(hChaves, { acao: "admin", metodo: "GET", token });
    expect(r.status).toBe(200);
    expect(r.body.lideres).toHaveLength(1);
    const consulta = rodou(/FROM Lideranca l JOIN Papeis p/)[0].sql;
    expect(consulta).not.toMatch(/SenhaHash/);
    expect(consulta).toMatch(/p\.Nivel = 'GLOBAL'/);
  });
});

// =====================================================================================================================================================
describe("TrocarSenha — a senha própria, de quem está na sessão (membro ou liderança)", () => {
  const sessaoDoMembro = (extra = {}) => auth.reassinarSessao({ membroId: 40, nome: "Bia", tipo: "Membro", nivel: null, permissoes: [], escopoCongregacoes: [], termosPendentes: [],
    via: "MEMBRO", sid: SID, ...extra });
  const NOVA = "Rio Guamá 2027 sol";
  const comSenha = (s = SENHA) => {
    quando(/FROM SenhasPessoa/, [{ SenhaHash: senhas.hashSenha(s, 40), Provisoria: false, ProvisoriaExpiraEm: null }]);
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    quando(/SELECT DataNascimento FROM MembroReferencia/, [{ DataNascimento: new Date("1988-04-12T00:00:00Z") }]);
    quando(/UPDATE SessoesAtivas SET Encerrada = 1[\s\S]*OUTPUT INSERTED\.SessaoId[\s\S]*WHERE MembroId = @membroId/, [{ SessaoId: OUTRO_SID }]);
  };

  test("sem sessão: 401, nada lido", async () => {
    expect((await chamar(hTrocar, { corpo: { senhaAtual: SENHA, novaSenha: NOVA } })).status).toBe(401);
    expect(mockConsultas).toHaveLength(0);
  });
  test("o membro troca a sua: a atual conferida (tentativa do login), a nova gravada (só o hash), as OUTRAS sessões caem e a atual fica", async () => {
    comSenha();
    const r = await chamar(hTrocar, { corpo: { senhaAtual: SENHA, novaSenha: NOVA }, token: sessaoDoMembro() });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, outrasSessoesEncerradas: 1 });
    expect(rodou(/UPDATE t SET\s+Falhas = CASE/)[0].inputs).toMatchObject({ m: 40, c: "SENHA" });
    const gravou = rodou(/SenhasPessoa WITH \(UPDLOCK/);
    expect(gravou).toHaveLength(1);
    expect(senhas.verificarSenha(NOVA, 40, gravou[0].inputs.h)).toBe(true);
    expect(gravou[0].inputs.prov).toBe(false);
    expect(rodou(/WHERE MembroId = @membroId/)[0].inputs).toMatchObject({ membroId: 40, exceto: SID });
    expect(auth.getSessao(sessaoDoMembro({ sid: OUTRO_SID }))).toBeNull();
    expect(auth.getSessao(sessaoDoMembro())).not.toBeNull();
    expect(registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ tabela: "SenhasPessoa", registroId: 40, acao: "SENHA_TROCADA_PELA_PESSOA", usuarioId: 40 }));
    expect(JSON.stringify(registrarAuditoria.mock.calls)).not.toMatch(/Vila Nova|Guamá|s1:/);
  });
  test("a liderança troca a mesma senha (uma senha para tudo)", async () => {
    comSenha();
    const token = sessaoDoMembro({ via: "SENHA", fator: { via: "SENHA", em: Date.now() }, concessoes: [{ origem: "PROPRIA", permissoes: ["pessoas"], nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], escopoExtensaoNome: null, departamentoId: null }] });
    const r = await chamar(hTrocar, { corpo: { senhaAtual: SENHA, novaSenha: NOVA }, token });
    expect(r.body.sucesso).toBe(true);
    expect(rodou(/UPDATE Lideranca/)).toHaveLength(0);
  });
  test("a atual errada, ou bloqueada: 403, nada gravado, nenhuma sessão derrubada", async () => {
    comSenha();
    const errada = await chamar(hTrocar, { corpo: { senhaAtual: "outra senha 1234", novaSenha: NOVA }, token: sessaoDoMembro() });
    mockRegras = [];
    quando(/FROM SenhasPessoa/, [{ SenhaHash: senhas.hashSenha(SENHA, 40), Provisoria: false, ProvisoriaExpiraEm: null }]);
    quando(/SELECT DataNascimento FROM MembroReferencia/, [{ DataNascimento: null }]);
    quando(/UPDATE t SET\s+Falhas = CASE/, [{ EstavaBloqueado: true, Falhas: 5, BloqueadaAgora: false }]);
    const bloqueada = await chamar(hTrocar, { corpo: { senhaAtual: SENHA, novaSenha: NOVA }, token: sessaoDoMembro() });
    for (const r of [errada, bloqueada]) {
      expect(r.status).toBe(403);
      expect(r.body.sucesso).toBe(false);
    }
    expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(0);
    expect(rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)).toHaveLength(0);
  });
  test("a nova fraca, com a data de nascimento ou igual à atual: 400 com o motivo, sem gastar tentativa e sem gravar", async () => {
    for (const [nova, motivo] of [["12345678", /fácil/], ["minha senha 12041988", /nascimento/], [SENHA, /diferente/], ["curta", /8 caracteres/]]) {
      mockRegras = []; mockConsultas = [];
      comSenha();
      const r = await chamar(hTrocar, { corpo: { senhaAtual: SENHA, novaSenha: nova }, token: sessaoDoMembro() });
      expect(r.status).toBe(400);
      expect(r.body.mensagem).toMatch(motivo);
      expect(rodou(/UPDATE t SET|SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(0);
    }
  });
  test("a sessão de antes do login novo, de quem ainda não tem a senha própria: 403, entrar de novo para criá-la", async () => {
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    quando(/SELECT DataNascimento FROM MembroReferencia/, [{ DataNascimento: null }]);
    const r = await chamar(hTrocar, { corpo: { senhaAtual: "7392", novaSenha: NOVA }, token: sessaoDoMembro({ via: "PIN" }) });
    expect(r.status).toBe(403);
    expect(r.body.mensagem).toMatch(/Entre de novo/);
    expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(0);
  });
  test("lixo na entrada: 400, sem tocar o banco", async () => {
    for (const corpo of [{}, { senhaAtual: SENHA }, { novaSenha: NOVA }, { senhaAtual: 1, novaSenha: NOVA }, { senhaAtual: SENHA, novaSenha: ["x"] }, { senhaAtual: "x".repeat(201), novaSenha: NOVA }]) {
      expect((await chamar(hTrocar, { corpo, token: sessaoDoMembro() })).status).toBe(400);
    }
    expect(mockConsultas).toHaveLength(0);
  });
});
