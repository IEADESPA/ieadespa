// A ENTRADA NOVA (login novo, issue #120, 03/12/2026): auth/entrar, auth/criar-senha, auth/renovar e o sair com o aparelho lembrado.
// O banco é simulado pelo TEXTO da consulta (cada teste diz o que responder). O que importa aqui:
//  - uma porta só para o membro e a liderança, pela matrícula e a senha própria; a mesma resposta para quem não existe, quem errou e quem está bloqueado;
//  - o membro sem cargo recebe a sessão de membro (sem permissão, via MEMBRO); quem tem cargo, a da liderança (via SENHA); na Geral, a chave do aparelho
//    (ou o cadastro dela, na 1ª vez), nunca código por e-mail;
//  - o PIN antigo, a provisória e a senha velha fraca só abrem "crie a sua senha" (um bilhete de 5 minutos, que morre quando a senha é criada);
//  - "Lembrar este aparelho" põe o cookie; renovar devolve a MESMA sessão (o mesmo sid) relendo a pessoa; o sair esquece o aparelho.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-a-entrada-nova-0123456789";
process.env.ENTRAR_FALHA_MIN_MS = "0";   // a espera da recusa (#213) tem o teste dela: entradaTempo.test.js

let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [0] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  return { getPool: async () => ({ request: () => novaRequisicao() }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));

const crypto = require("crypto");
const auth = require("../auth");
const pin = require("../pinMembro");
const senhas = require("../senhaPessoa");
const segundoFator = require("../segundoFator");
const { registrarAuditoria } = require("../auditoria");
const { enviarEmailNotificacao } = require("../notificacaoEmail");
const hEntrar = require("../../AuthEntrar/index.js");
const hCriar = require("../../AuthCriarSenha/index.js");
const hRenovar = require("../../AuthRenovar/index.js");
const hSair = require("../../LogoutSecretaria/index.js");

let contadorIp = 1;
const novoIp = () => `177.30.${Math.floor(contadorIp / 250)}.${(contadorIp++ % 250) + 1}`;
async function chamar(handler, { corpo = {}, token, cookie, origem = "http://localhost:4280" } = {}) {
  const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  await handler(context, { method: "POST", query: {}, body: corpo, headers: { "x-forwarded-for": `${novoIp()}:5000, 40.70.146.136:6000`, origin: origem,
    "user-agent": "Mozilla/5.0 (Linux; Android 14) Mobile", ...(token ? { "x-auth-token": token } : {}), ...(cookie ? { cookie } : {}) } });
  return context.res;
}
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
const setCookie = (res) => (res && res.headers ? res.headers["Set-Cookie"] : undefined);
const sha = (s) => crypto.createHash("sha256").update(s).digest();

const SENHA = "Vila Nova 2026!";
const SID = "11111111-2222-3333-4444-555555555555";
const livre = { EstavaBloqueado: false, Falhas: 1, BloqueadaAgora: false };
const membroAtivo = (extra = {}) => [{ MembroId: 20, Nome: "Ana Souza", DataNascimento: "1990-05-10", ...extra }];
const senhaPropria = (s = SENHA, id = 20) => [{ SenhaHash: senhas.hashSenha(s, id), Provisoria: false, ProvisoriaExpiraEm: null }];
const cargo = (extra = {}) => [{ membroId: 20, papelId: 3, escopoTipo: "CONGREGACAO", escopoId: 7, senhaHash: null, departamentoId: null, ativoAte: null,
  papelNome: "Dirigente", papelNivel: "CONGREGACAO", permissoesStr: "pessoas", nome: "Ana Souza", ativo: 1, ...extra }];
const daGeral = (extra = {}) => cargo({ papelId: 9, escopoTipo: "GLOBAL", escopoId: null, papelNome: "Tesoureiro Geral", papelNivel: "GLOBAL", permissoesStr: "financeiro", ...extra });
// o Conselho Fiscal da área (um cargo fora da Geral com a permissão conselho_fiscal)
const conselheiro = (extra = {}) => cargo({ papelId: 31, escopoTipo: "AREA", escopoId: 2, papelNome: "Conselheiro fiscal da área", papelNivel: "AREA",
  permissoesStr: "conselho_fiscal", ...extra });
const chave = [{ chaveId: 1, credencialId: "Y3JlZA", chavePublica: "cGs", contador: 0, transportes: "internal", apelido: "celular", dispositivoInfo: null, criadoEm: null, ultimoUsoEm: null }];

function basicoDaEntrada({ registro = senhaPropria(), membro = membroAtivo(), cargos = [] } = {}) {
  quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membro);
  quando(/FROM SenhasPessoa/, registro);
  quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
  quando(/FROM Lideranca l\s/, cargos);
  quando(/INSERT INTO SessoesAtivas/, [{ SessaoId: SID }]);
  quando(/UPDATE SessoesAtivas SET AparelhoHash/, [{ n: 1 }]);
}

beforeEach(() => { mockRegras = []; mockConsultas = []; registrarAuditoria.mockClear(); enviarEmailNotificacao.mockClear(); auth._reiniciarRevogacoes(); });

describe("auth/entrar", () => {
  test("lixo na entrada: 400, sem tocar o banco", async () => {
    for (const corpo of [{}, { matricula: "abc", senha: SENHA }, { matricula: 20 }, { matricula: 20, senha: 12345678 }, { matricula: 20, senha: "x".repeat(201) },
      { matricula: "20; DROP TABLE Membros", senha: SENHA }]) {
      const r = await chamar(hEntrar, { corpo });
      expect([corpo, r.status]).toEqual([corpo, 400]);
    }
    const r = await chamar(hEntrar, { corpo: [20, SENHA] });
    expect(r.status).toBe(400);
    expect(mockConsultas).toHaveLength(0);
  });

  test("o membro sem cargo: sessão de MEMBRO, sem permissão; com 'lembrar', o cookie só do servidor", async () => {
    basicoDaEntrada();
    const r = await chamar(hEntrar, { corpo: { matricula: "20", senha: SENHA, lembrar: true } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, nome: "Ana Souza", matricula: 20, nivel: null, permissoes: [] });
    const s = auth.getSessao(r.body.token);
    expect(s).toMatchObject({ membroId: 20, via: "MEMBRO", permissoes: [], nivel: null, sid: SID });
    expect(auth.ehSessaoDeLideranca(s)).toBe(false);
    expect(setCookie(r)).toMatch(/^ieadespa_aparelho=11111111-2222-3333-4444-555555555555\.[A-Za-z0-9_-]{43}; Path=\/api\/auth; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict$/);
    expect(JSON.stringify(r.body)).not.toMatch(/SenhaHash|s1:/);
  });

  test("sem 'lembrar': sem cookie", async () => {
    basicoDaEntrada();
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body.sucesso).toBe(true);
    expect(setCookie(r)).toBeUndefined();
    expect(rodou(/UPDATE SessoesAtivas SET AparelhoHash/)).toHaveLength(0);
  });

  test("senha errada, matrícula que não existe, pessoa bloqueada: a MESMA resposta, sem sessão", async () => {
    const respostas = [];
    basicoDaEntrada();
    respostas.push(await chamar(hEntrar, { corpo: { matricula: 20, senha: "outra senha qualquer" } }));
    mockRegras = [];
    basicoDaEntrada({ membro: [] });
    respostas.push(await chamar(hEntrar, { corpo: { matricula: 99999, senha: SENHA } }));
    mockRegras = [];
    quando(/UPDATE t SET\s+Falhas = CASE/, [{ EstavaBloqueado: true, Falhas: 5, BloqueadaAgora: true }]);
    basicoDaEntrada();
    respostas.push(await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } }));
    for (const r of respostas) {
      expect(r.status).toBe(200);
      expect(r.body).toEqual({ sucesso: false, mensagem: respostas[0].body.mensagem });
      expect(setCookie(r)).toBeUndefined();
    }
    expect(respostas[0].body.mensagem).toMatch(/Matrícula ou senha incorreta/);
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });

  test("o cargo (não da Geral): a sessão da liderança, via SENHA, e a senha vale como confirmação recente", async () => {
    basicoDaEntrada({ cargos: cargo() });
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toMatchObject({ sucesso: true, tipo: "Dirigente", nivel: "CONGREGACAO", matricula: 20 });
    const s = auth.getSessao(r.body.token);
    expect(s.via).toBe("SENHA");
    expect(s.fator.via).toBe("SENHA");
    expect(enviarEmailNotificacao).not.toHaveBeenCalled();
  });

  test("cargo suspenso (medida cautelar com o acesso suspenso): não entra", async () => {
    basicoDaEntrada({ cargos: cargo({ ativoAte: "2020-01-01" }) });
    quando(/FROM MedidasCautelares WHERE MembroId = @m AND SuspenderAcessoSistema = 1/, [{ Tem: 1 }]);
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toEqual({ sucesso: false, mensagem: "Acesso suspenso — procure a Secretaria Geral." });
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
    expect(rodou(/FROM MedidasCautelares/)[0].inputs).toEqual({ m: 20, fim: "2020-01-01" });
  });

  // #207 (18/12/2026): a senha é uma, para sempre; ganhar, perder ou trocar de cargo nunca derruba a entrada (a regra dele de 08/12). Só a medida cautelar
  // com o acesso suspenso (Art. 45 §1º, I) barra. O irmão João foi dirigente até 30/06/2025 e hoje é só membro: entra na área do membro.
  describe("#207: o cargo que acabou não derruba a entrada", () => {
    const corpoSemToken = (r) => { const { token, ...resto } = r.body; return resto; };

    test("o mandato acabou, sem medida: a sessão de MEMBRO, sem permissão — a MESMA resposta de quem nunca teve cargo", async () => {
      basicoDaEntrada({ cargos: cargo({ ativoAte: "2025-06-30" }) });
      const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ sucesso: true, nome: "Ana Souza", matricula: 20, nivel: null, permissoes: [] });
      const s = auth.getSessao(r.body.token);
      expect(s).toMatchObject({ membroId: 20, via: "MEMBRO", permissoes: [], nivel: null });
      expect(auth.ehSessaoDeLideranca(s)).toBe(false);
      // a resposta não conta que a pessoa já teve cargo: igual, campo a campo (fora o token), à de quem nunca teve
      mockRegras = []; auth._reiniciarRevogacoes();
      basicoDaEntrada();
      const nunca = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
      expect(corpoSemToken(r)).toEqual(corpoSemToken(nunca));
      expect(r.status).toBe(nunca.status);
    });

    test("o cargo da Geral que acabou: entra como membro, sem a etapa da chave do aparelho", async () => {
      basicoDaEntrada({ cargos: daGeral({ ativoAte: "2025-06-30" }) });
      quando(/FROM dbo\.ChavesAcesso WHERE MembroId = @m AND Ativa = 1/, chave);
      const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
      expect(r.body).toMatchObject({ sucesso: true, nivel: null, permissoes: [] });
      expect(r.body.segundoFator).toBeUndefined();
      expect(r.body.bilhete).toBeUndefined();
      expect(auth.getSessao(r.body.token)).toMatchObject({ via: "MEMBRO", permissoes: [] });
    });

    test("um cargo que vale e outro que acabou: entra com o que vale", async () => {
      basicoDaEntrada({ cargos: [...cargo({ ativoAte: "2025-06-30" }), ...cargo({ papelId: 4, escopoTipo: "AREA", escopoId: 2, papelNome: "Secretário da área",
        papelNivel: "AREA", permissoesStr: "reunioes" })] });
      const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
      expect(r.body).toMatchObject({ sucesso: true, tipo: "Secretário da área", nivel: "AREA" });
      expect(auth.getSessao(r.body.token).via).toBe("SENHA");
    });

    test("com a medida, mas a Geral já repôs um cargo que vale: entra com ele (a medida não tem 'levantar')", async () => {
      basicoDaEntrada({ cargos: cargo() });
      quando(/FROM MedidasCautelares WHERE MembroId = @m AND SuspenderAcessoSistema = 1/, [{ Tem: 1 }]);
      const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
      expect(r.body).toMatchObject({ sucesso: true, tipo: "Dirigente" });
    });

    // #212: a medida de 10/03/2026 encerrou os cargos na véspera (AtivoAte = 09/03). O cargo que alcançou o dia da medida foi reposto depois dela.
    const medidaDe1003 = (i) => (i.fim >= "2026-03-10" ? [] : [{ Tem: 1 }]);
    test("a Geral repôs o cargo depois da medida e o prazo dele venceu: entra como membro (a medida acabou na reposição)", async () => {
      basicoDaEntrada({ cargos: cargo({ ativoAte: "2026-09-30" }) });
      quando(/FROM MedidasCautelares WHERE MembroId = @m AND SuspenderAcessoSistema = 1 AND DataAplicacao > @fim/, medidaDe1003);
      quando(/FROM MedidasCautelares/, [{ Tem: 1 }]);
      const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
      expect(r.body).toMatchObject({ sucesso: true, nivel: null, permissoes: [] });
      expect(auth.getSessao(r.body.token)).toMatchObject({ via: "MEMBRO", permissoes: [] });
    });

    test("com mais de um cargo, vale o fim mais tarde; ninguém repôs (todos acabaram até a véspera da medida): barrado", async () => {
      quando(/FROM MedidasCautelares WHERE MembroId = @m AND SuspenderAcessoSistema = 1/, medidaDe1003);
      basicoDaEntrada({ cargos: [...cargo({ ativoAte: "2026-03-09" }), ...cargo({ papelId: 4, ativoAte: "2025-06-30" })] });
      const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
      expect(r.body).toEqual({ sucesso: false, mensagem: "Acesso suspenso — procure a Secretaria Geral." });
      expect(rodou(/FROM MedidasCautelares/)[0].inputs).toEqual({ m: 20, fim: "2026-03-09" });
      expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
    });

    test("a medida só barra depois da senha certa: a senha errada recebe a resposta de sempre, sem contar da medida", async () => {
      basicoDaEntrada({ cargos: cargo({ ativoAte: "2020-01-01" }) });
      quando(/FROM MedidasCautelares WHERE MembroId = @m AND SuspenderAcessoSistema = 1/, [{ Tem: 1 }]);
      const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: "outra senha qualquer" } });
      expect(r.body.mensagem).toMatch(/Matrícula ou senha incorreta/);
      expect(rodou(/FROM MedidasCautelares/)).toHaveLength(0);
    });
  });

  test("a Geral com chave: a senha certa pede a chave do aparelho (bilhete), sem sessão e sem e-mail", async () => {
    basicoDaEntrada({ cargos: daGeral() });
    quando(/FROM dbo\.ChavesAcesso WHERE MembroId = @m AND Ativa = 1/, chave);
    quando(/SELECT Nome, Email FROM dbo\.MembroReferencia/, [{ Nome: "Ana Souza", Email: "ana@exemplo.org" }]);
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA, lembrar: true } });
    expect(r.body).toMatchObject({ sucesso: true, segundoFator: "chave", nome: "Ana Souza" });
    expect(r.body.token).toBeUndefined();
    expect(r.body.opcoes && r.body.opcoes.challenge).toBeTruthy();
    expect(segundoFator.lerBilhete(r.body.bilhete)).toMatchObject({ membroId: 20, papelId: 9, lembrar: true, cadastrar: false });
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
    expect(enviarEmailNotificacao).not.toHaveBeenCalled();
    expect(JSON.stringify(r.body)).not.toMatch(/email|ana@/i);
  });

  test("a Geral sem chave: a 1ª chave se cadastra ali (bilhete de cadastro), sem sessão", async () => {
    basicoDaEntrada({ cargos: daGeral() });
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toMatchObject({ sucesso: true, segundoFator: "cadastrar" });
    expect(r.body.opcoes && r.body.opcoes.challenge).toBeTruthy();
    expect(segundoFator.lerBilhete(r.body.bilhete)).toMatchObject({ membroId: 20, cadastrar: true });
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });

  // Decisão do Presidente (04/12/2026): quem tem a permissão do Conselho Fiscal entra com a senha e a chave do aparelho, como a Geral, seja qual for o nível
  // do cargo (o Conselho Fiscal vê os livros e as fotos das notas).
  test("o Conselho Fiscal fora da Geral (a permissão no cargo): a senha certa pede a chave do aparelho, sem sessão", async () => {
    basicoDaEntrada({ cargos: conselheiro() });
    quando(/FROM dbo\.ChavesAcesso WHERE MembroId = @m AND Ativa = 1/, chave);
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toMatchObject({ sucesso: true, segundoFator: "chave" });
    expect(r.body.token).toBeUndefined();
    expect(segundoFator.lerBilhete(r.body.bilhete)).toMatchObject({ membroId: 20, papelId: 31, escopoTipo: "AREA", escopoId: 2 });
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });

  test("o Conselho Fiscal sem chave ainda: a 1ª se cadastra ali, como na Geral", async () => {
    basicoDaEntrada({ cargos: conselheiro() });
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toMatchObject({ sucesso: true, segundoFator: "cadastrar" });
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });

  test("a permissão do Conselho Fiscal recebida por delegação também pede a chave; a delegação de outra permissão, não", async () => {
    basicoDaEntrada({ cargos: cargo() });
    quando(/FROM DelegacoesAcesso d/, [{ DelegacaoId: 5, LiderancaId: 40, DataFimTexto: "2099-12-31", EscopoTipo: "AREA", EscopoId: 2, papelNivel: "AREA",
      papelNome: "Conselheiro fiscal da área", permissoesStr: "conselho_fiscal", deleganteNome: "Rui Andrade" }]);
    quando(/FROM dbo\.ChavesAcesso WHERE MembroId = @m AND Ativa = 1/, chave);
    let r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toMatchObject({ sucesso: true, segundoFator: "chave" });
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
    mockRegras = []; mockConsultas = [];
    basicoDaEntrada({ cargos: cargo() });
    quando(/FROM DelegacoesAcesso d/, [{ DelegacaoId: 6, LiderancaId: 41, DataFimTexto: "2099-12-31", EscopoTipo: "CONGREGACAO", EscopoId: 7, papelNivel: "CONGREGACAO",
      papelNome: "Secretário", permissoesStr: "pessoas", deleganteNome: "Rui Andrade" }]);
    r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toMatchObject({ sucesso: true, tipo: "Dirigente" });
    expect(auth.getSessao(r.body.token).fator.via).toBe("SENHA");
  });

  test("a confirmação reforçada do Conselho Fiscal é a chave do aparelho, como na Geral; o cargo comum confirma com a senha", () => {
    const sessao = (permissoes, nivel = "AREA") => ({ membroId: 20, concessoes: [{ origem: "PROPRIA", nivel, permissoes, escopoCongregacoes: ["Vila Nova"] }] });
    expect(auth.confirmarCom(sessao(["conselho_fiscal"]))).toBe("CHAVE");
    expect(auth.confirmarCom(sessao(["pessoas"]))).toBe("SENHA");
    expect(auth.confirmarCom(sessao(["financeiro"], "GLOBAL"))).toBe("CHAVE");
  });

  test("o PIN antigo: só abre 'crie a sua senha' (bilhete de 5 minutos), sem sessão", async () => {
    basicoDaEntrada({ registro: [] });
    quando(/FROM MembroPins/, [{ PinHash: pin.hashPin("7392", 20), Provisorio: false, ProvisorioExpiraEm: null }]);
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: "7392" } });
    expect(r.body).toMatchObject({ sucesso: true, criarSenha: "PIN" });
    expect(r.body.token).toBeUndefined();
    expect(typeof r.body.bilhete).toBe("string");
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });

  test("a senha velha do cargo, boa: vira a senha própria e entra (as 2 pessoas de hoje)", async () => {
    basicoDaEntrada({ registro: [], cargos: cargo() });
    quando(/SELECT SenhaHash FROM Lideranca WHERE MembroId = @m/, [{ SenhaHash: auth.hashSenha(SENHA) }]);
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    expect(r.body).toMatchObject({ sucesso: true, tipo: "Dirigente" });
    expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(1);
    expect(registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ acao: "SENHA_PROPRIA_DA_SENHA_DO_CARGO", registroId: 20 }));
  });
});

describe("auth/criar-senha", () => {
  const bilheteDe = async (corpoEntrada) => {
    basicoDaEntrada({ registro: [] });
    quando(/FROM MembroPins/, [{ PinHash: pin.hashPin("7392", 20), Provisorio: false, ProvisorioExpiraEm: null }]);
    const r = await chamar(hEntrar, { corpo: corpoEntrada || { matricula: 20, senha: "7392" } });
    mockRegras = []; mockConsultas = [];
    return r.body.bilhete;
  };

  test("bilhete que não vale (lixo, o do 2º fator, adulterado): 401, nada gravado", async () => {
    const bilhete = await bilheteDe();
    const doFator = segundoFator.emitirBilhete({ membroId: 20, papelId: 9, escopoTipo: "GLOBAL", escopoId: null });
    for (const b of [undefined, "lixo", doFator, bilhete.slice(0, -2) + "xx"]) {
      basicoDaEntrada({ registro: [] });
      const r = await chamar(hCriar, { corpo: { bilhete: b, senha: SENHA } });
      expect([b, r.status]).toEqual([b, 401]);
    }
    expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(0);
  });

  test("senha fraca: 400 com o motivo, nada gravado", async () => {
    const bilhete = await bilheteDe();
    basicoDaEntrada({ registro: [] });
    const r = await chamar(hCriar, { corpo: { bilhete, senha: "12345678" } });
    expect(r.status).toBe(400);
    expect(r.body.mensagem).toMatch(/fácil de adivinhar/);
    expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(0);
  });

  test("senha boa: grava, derruba as outras sessões, entra e lembra o aparelho; o MESMO bilhete não serve de novo", async () => {
    const bilhete = await bilheteDe();
    basicoDaEntrada({ registro: [] });
    const r = await chamar(hCriar, { corpo: { bilhete, senha: SENHA, lembrar: true } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, matricula: 20 });
    expect(auth.getSessao(r.body.token)).toMatchObject({ membroId: 20, via: "MEMBRO" });
    expect(setCookie(r)).toMatch(/^ieadespa_aparelho=/);
    const g = rodou(/SenhasPessoa WITH \(UPDLOCK/);
    expect(g).toHaveLength(1);
    expect(senhas.verificarSenha(SENHA, 20, g[0].inputs.h)).toBe(true);
    expect(rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)).toHaveLength(1);
    expect(registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ acao: "SENHA_CRIADA", registroId: 20 }));
    expect(JSON.stringify(registrarAuditoria.mock.calls)).not.toContain(SENHA);

    // a senha já existe: o bilhete (preso ao estado de antes) morreu
    mockRegras = []; mockConsultas = [];
    basicoDaEntrada({ registro: senhaPropria() });
    const de_novo = await chamar(hCriar, { corpo: { bilhete, senha: "Outra frase boa 1" } });
    expect(de_novo.status).toBe(401);
    expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(0);
  });

  const PROV = "K7P3-XM9Q";
  const HASH_PROV = senhas.hashSenha(senhas.formaDaProvisoria(PROV), 20);      // um só: o bilhete está preso ao hash de quando nasceu
  const registroProvisorio = () => [{ SenhaHash: HASH_PROV, Provisoria: true, ProvisoriaExpiraEm: new Date(Date.now() + 86400000) }];
  const bilheteDaProvisoria = async () => {
    basicoDaEntrada({ registro: registroProvisorio() });
    const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: PROV } });
    mockRegras = []; mockConsultas = [];
    expect(r.body).toMatchObject({ criarSenha: "PROVISORIA" });
    return r.body.bilhete;
  };

  test("a provisória não serve como a senha nova (digitada de qualquer jeito): 400, nada gravado", async () => {
    const bilhete = await bilheteDaProvisoria();
    for (const s of [PROV, PROV.toLowerCase(), PROV.replace("-", ""), ` ${PROV} `]) {
      basicoDaEntrada({ registro: registroProvisorio() });
      const r = await chamar(hCriar, { corpo: { bilhete, senha: s } });
      expect([s, r.status, r.body.mensagem]).toEqual([s, 400, expect.stringMatching(/provisória/)]);
    }
    expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(0);
  });

  test("o bilhete do PIN não vale para quem recebeu um cargo antes de criar a senha: 401, nada gravado", async () => {
    const bilhete = await bilheteDe();
    basicoDaEntrada({ registro: [], cargos: cargo() });
    quando(/FROM Lideranca WHERE MembroId = @m/, [{ SenhaHash: null }]);
    const r = await chamar(hCriar, { corpo: { bilhete, senha: SENHA } });
    expect(r.status).toBe(401);
    expect(r.body.token).toBeUndefined();
    expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(0);
  });

  test("na Geral, depois de criar a senha vem a chave do aparelho (sem sessão ainda)", async () => {
    const bilhete = await bilheteDaProvisoria();
    basicoDaEntrada({ registro: registroProvisorio(), cargos: daGeral() });
    const r = await chamar(hCriar, { corpo: { bilhete, senha: SENHA } });
    expect(r.body).toMatchObject({ sucesso: true, segundoFator: "cadastrar" });
    expect(r.body.token).toBeUndefined();
    expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(1);
  });
});

describe("auth/renovar e o sair", () => {
  const seg = "A".repeat(43);
  const cookie = `ieadespa_aparelho=${SID}.${seg}`;
  const linhaSessao = (extra = {}) => [{ MembroId: 20, Encerrada: false, AparelhoHash: sha(seg), AparelhoAnteriorHash: null, AparelhoAnteriorAte: null,
    LembrarAte: new Date(Date.now() + 86400000), ...extra }];

  test("sem cookie: 401, nada aberto", async () => {
    const r = await chamar(hRenovar, {});
    expect(r.status).toBe(401);
    expect(mockConsultas).toHaveLength(0);
  });

  test("o cookie certo: a MESMA sessão (o mesmo sid), a pessoa relida, sem confirmação recente, e o cookie trocado", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linhaSessao({ LembradoComChave: true }));
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membroAtivo());
    quando(/FROM Lideranca l\s/, daGeral());
    const r = await chamar(hRenovar, { cookie });
    expect(r.status).toBe(200);
    const s = auth.getSessao(r.body.token);
    expect(s).toMatchObject({ membroId: 20, sid: SID, via: "SENHA" });
    expect(s.fator.via).toBe("NENHUM");                 // a Geral: a digital volta nos atos de dinheiro grande, não ao abrir
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
    expect(setCookie(r)).toMatch(/^ieadespa_aparelho=11111111-2222-3333-4444-555555555555\./);
    expect(setCookie(r)).not.toContain(seg);
  });

  test("o cargo de hoje é da Geral e o aparelho foi lembrado sem a chave (era membro, ou de outro cargo): 401, encerrado; entra pela senha e a chave", async () => {
    for (const marca of [false, null, undefined]) {
      mockRegras = []; mockConsultas = []; auth._reiniciarRevogacoes();
      quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linhaSessao({ LembradoComChave: marca }));
      quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
      quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membroAtivo());
      quando(/FROM Lideranca l\s/, daGeral());
      quando(/SELECT MembroId FROM SessoesAtivas WHERE SessaoId = @id/, [{ MembroId: 20 }]);
      const r = await chamar(hRenovar, { cookie });
      expect([marca, r.status]).toEqual([marca, 401]);
      expect(r.body.token).toBeUndefined();
      expect(setCookie(r)).toMatch(/Max-Age=0/);
      expect(rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)).toHaveLength(1);
    }
    // o Conselho Fiscal fora da Geral (04/12/2026): também não renova o aparelho lembrado sem a chave
    mockRegras = []; mockConsultas = []; auth._reiniciarRevogacoes();
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linhaSessao({ LembradoComChave: false }));
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membroAtivo());
    quando(/FROM Lideranca l\s/, conselheiro());
    quando(/SELECT MembroId FROM SessoesAtivas WHERE SessaoId = @id/, [{ MembroId: 20 }]);
    const rc = await chamar(hRenovar, { cookie });
    expect(rc.status).toBe(401);
    expect(rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)).toHaveLength(1);
    // o cargo que não é da Geral renova sem a marca
    mockRegras = []; mockConsultas = []; auth._reiniciarRevogacoes();
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linhaSessao());
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membroAtivo());
    quando(/FROM Lideranca l\s/, cargo());
    expect((await chamar(hRenovar, { cookie })).status).toBe(200);
  });

  // #207: o aparelho lembrado segue a mesma regra da senha
  test("o cargo acabou depois que o aparelho foi lembrado (sem medida): renova como MEMBRO, a MESMA sessão", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linhaSessao({ LembradoComChave: true }));
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membroAtivo());
    quando(/FROM Lideranca l\s/, daGeral({ ativoAte: "2025-06-30" }));
    const r = await chamar(hRenovar, { cookie });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, nivel: null, permissoes: [] });
    expect(auth.getSessao(r.body.token)).toMatchObject({ membroId: 20, sid: SID, via: "MEMBRO", permissoes: [] });
    expect(rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)).toHaveLength(0);
  });

  test("a medida cautelar com o acesso suspenso: 401 'Acesso suspenso', a sessão encerrada e o cookie apagado", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linhaSessao({ LembradoComChave: true }));
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membroAtivo());
    quando(/FROM Lideranca l\s/, cargo({ ativoAte: "2020-01-01" }));
    quando(/FROM MedidasCautelares WHERE MembroId = @m AND SuspenderAcessoSistema = 1/, [{ Tem: 1 }]);
    quando(/SELECT MembroId FROM SessoesAtivas WHERE SessaoId = @id/, [{ MembroId: 20 }]);
    const r = await chamar(hRenovar, { cookie });
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ sucesso: false, mensagem: "Acesso suspenso — procure a Secretaria Geral." });
    expect(setCookie(r)).toMatch(/Max-Age=0/);
    expect(rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)).toHaveLength(1);
  });

  test("a pessoa saiu do rol: 401, a sessão encerrada e o cookie apagado", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linhaSessao());
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, []);
    quando(/SELECT MembroId FROM SessoesAtivas WHERE SessaoId = @id/, [{ MembroId: 20 }]);
    const r = await chamar(hRenovar, { cookie });
    expect(r.status).toBe(401);
    expect(setCookie(r)).toMatch(/Max-Age=0/);
    expect(rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)).toHaveLength(1);
  });

  test("o cookie copiado (o segredo anterior depois do minuto): 401, apagado e na auditoria", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linhaSessao({ AparelhoHash: sha("B".repeat(43)), AparelhoAnteriorHash: sha(seg), AparelhoAnteriorAte: new Date(Date.now() - 1000) }));
    const r = await chamar(hRenovar, { cookie });
    expect(r.status).toBe(401);
    expect(setCookie(r)).toMatch(/Max-Age=0/);
    expect(registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ acao: "APARELHO_LEMBRADO_COPIADO", registroId: 20, dadosDepois: { sessao: SID, segredo: "ANTERIOR", leitura: "cookie copiado" } }));
  });
  test("o cookie copiado e renovado duas vezes por quem copiou: o dono volta com o segredo velho — 401, encerrado e na auditoria", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linhaSessao({ AparelhoHash: sha("K".repeat(43)), AparelhoAnteriorHash: sha("J".repeat(43)), AparelhoAnteriorAte: new Date(Date.now() + 30000) }));
    const r = await chamar(hRenovar, { cookie });
    expect(r.status).toBe(401);
    expect(setCookie(r)).toMatch(/Max-Age=0/);
    expect(rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)).toHaveLength(1);
    expect(registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ acao: "APARELHO_LEMBRADO_COPIADO", registroId: 20, dadosDepois: expect.objectContaining({ sessao: SID, segredo: "DESCONHECIDO", leitura: expect.stringMatching(/inventado/) }) }));
  });

  test("o cookie só vale num pedido da própria tela: outra origem (o site público, outro endereço) ou sem origem — 403, nada tocado", async () => {
    for (const origem of ["https://www.ieadespa.org.br", "https://outro.exemplo.com", ""]) {
      mockConsultas = [];
      const r = await chamar(hRenovar, { cookie, origem });
      expect([origem, r.status]).toEqual([origem, 403]);
      expect(setCookie(r)).toBeUndefined();
      expect(mockConsultas).toHaveLength(0);
    }
  });
  test("sair vindo de outra origem: o cookie do aparelho não é usado nem apagado (a sessão do token, que outro site não tem, segue a regra de sempre)", async () => {
    const r = await chamar(hSair, { cookie, origem: "https://www.ieadespa.org.br" });
    expect(r.status).toBe(200);
    expect(setCookie(r)).toBeUndefined();
    expect(rodou(/UPDATE SessoesAtivas/)).toHaveLength(0);
  });

  test("sair: encerra a sessão do token e esquece o aparelho (só com o segredo certo) e apaga o cookie", async () => {
    const token = auth.reassinarSessao({ membroId: 20, permissoes: [], escopoCongregacoes: [], termosPendentes: [], sid: SID });
    const r = await chamar(hSair, { token, cookie });
    expect(r.status).toBe(200);
    expect(setCookie(r)).toMatch(/^ieadespa_aparelho=; .*Max-Age=0/);
    const esquecer = rodou(/UPDATE SessoesAtivas SET Encerrada = 1, EncerradaEm = SYSUTCDATETIME\(\) WHERE SessaoId = @sid AND AparelhoHash = @h/);
    expect(esquecer).toHaveLength(1);
    expect(Buffer.compare(esquecer[0].inputs.h, sha(seg))).toBe(0);
  });
});
