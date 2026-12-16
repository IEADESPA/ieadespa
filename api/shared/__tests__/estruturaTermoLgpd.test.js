// O TERMO DE POSSE E A LGPD (o portão da Estrutura de 15/12/2026, I-5). O termo aceito guarda o texto que a pessoa assinou (EstruturaTermos.Texto) e o
// resumo SHA-256 dele. O portão achou: (a) o texto guardado levava o CPF INTEIRO (uma cópia que a exclusão e a minimização não alcançam). Agora o texto se
// guarda com o CPF mascarado ("***.982.247-**", o mesmo desenho das telas), e quem tem direito ao CPF inteiro (a própria pessoa, o Presidente e o
// Secretário Geral: cpfNoTermo) continua vendo inteiro, montado na hora a partir do cadastro. O banco é simulado pelo TEXTO da consulta.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) { const v = typeof valor === "function" ? valor(inputs) : valor; return { recordset: v, recordsets: [v, v], rowsAffected: [v.length] }; }
    return { recordset: [], recordsets: [[], []], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return novaRequisicao(); } }
  return { getPool: async () => ({ request: () => novaRequisicao() }),
    sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../credencialPessoa", () => ({ confirmarCredencial: jest.fn(async () => ({ ok: true, via: "SENHA" })), respostaDaRecusa: () => ({ status: 422 }) }));
jest.mock("../acessoPeloCargo", () => ({ lerAcessoDoAceite: jest.fn(async () => null) }));

const crypto = require("crypto");
const { getPool } = require("../db");
const termoDb = require("../estruturaTermoDb");
const regras = require("../estruturaTermo");

const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
beforeEach(() => { mockRegras = []; mockConsultas = []; });

const HOJE = "2027-01-05";
const CPF = "52998224725";                       // um CPF de teste conhecido (não é de ninguém)
const INTEIRO = "529.982.247-25";
const MASCARADO = "***.982.247-**";
const ENDERECO = "Rua Onze, 52, bairro Vila Nova, Parauapebas-PA";
// a linha do SELECT_TERMO: o termo 7 da Débora (membro 50), 1ª tesoureira de Vila Nova, posta pelo dirigente (membro 40)
const linhaDoTermo = (extra) => ({ TermoId: 7, Ano: 2027, Protocolo: "2027/0007", Codigo: "D4M8K27QX", CriadoEm: new Date("2027-01-04T12:00:00Z"),
  AceitoEm: null, AceitoComo: null, AceitoAparelho: null, AtendidoOnde: null, Texto: null, Resumo: null,
  PresidenteEm: null, PresidenteAparelho: null, SecretarioEm: null, SecretarioAparelho: null,
  MandatoId: 77, PessoaId: 50, Posicao: 1, EscopoTipo: "CONGREGACAO", EscopoId: 2, Inicio: new Date("2027-01-05T00:00:00Z"), Fim: new Date("2027-12-31T00:00:00Z"),
  EncerradoEm: null, PostoPor: 40, PostoEm: new Date("2027-01-04T12:00:00Z"),
  CargoNome: "Tesoureiro", CargoNivel: "CONGREGACAO", Posicoes: 2, TermoModelo: "TESOUREIRO", ModeloNome: "Tesoureiro", ModeloCriadoEm: "2026-12-01",
  PessoaNome: "Débora Lima", PessoaTitulo: null, PostoPorNome: "Abel Dirigente", PostoPorTitulo: null,
  PresidenteNome: null, PresidenteTitulo: null, SecretarioNome: null, SecretarioTitulo: null, AtendidoPorNome: null, AtendidoPorTitulo: null,
  CongId: 2, CongNome: "Vila Nova", CongNumero: 7, AreaId: 3, AreaNome: "Área 2", ...extra });
function bancoDoTermo(extra) {
  quando(/FROM EstruturaTermos t\s+JOIN EstruturaMandatos em/, [linhaDoTermo(extra)]);
  quando(/SELECT m\.Cpf, m\.Endereco FROM MembroReferencia m/, [{ Cpf: CPF, Endereco: ENDERECO }]);
  quando(/FROM EstruturaTermoModelos WHERE Chave = @c/, [{ Chave: "TESOUREIRO", Nome: "Tesoureiro", Texto: "cuidar das entradas e das saídas da congregação.", Regimento: null }]);
  quando(/UPDATE EstruturaTermos SET AceitoEm/, [{ AceitoEm: new Date("2027-01-05T21:20:00Z") }]);
}
const gravado = () => mockConsultas.find((c) => /UPDATE EstruturaTermos SET AceitoEm/.test(c.sql));
// o texto guardado como o aceite de agora guarda (o CPF mascarado)
const textoGuardado = (cpf) => {
  const x = { modelo: { chave: "TESOUREIRO", texto: "cuidar das entradas e das saídas da congregação." }, nome: "Débora Lima", cpf, endereco: ENDERECO,
    cargo: { nome: "Tesoureiro", nivel: "CONGREGACAO", posicoes: 2 }, posicao: 1, lugar: { tipo: "CONGREGACAO", id: 2, nome: "Vila Nova" },
    inicio: "2027-01-05", fim: "2027-12-31", data: HOJE };
  return regras.textoDoTermo(x);
};

describe("I-5(a): o texto guardado no aceite leva o CPF mascarado", () => {
  test("o aceite guarda o CPF mascarado, nunca o inteiro; o resumo é o SHA-256 do texto guardado", async () => {
    bancoDoTermo();
    const r = await termoDb.aceitarMeu(await getPool(), 50, 7, "Debora-Senha", "celular Android", HOJE);
    expect(r.erro).toBeUndefined();
    const { txt, res } = gravado().inputs;
    expect(txt).toContain(`CPF nº ${MASCARADO}`);
    expect(txt).not.toContain(INTEIRO);
    expect(txt).not.toContain(CPF);
    expect(res).toBe(crypto.createHash("sha256").update(txt, "utf8").digest("hex").toUpperCase());
  });

  test("a pessoa abre o termo dela já aceito: o CPF inteiro, montado do cadastro (o aprovado r34: \"o texto inteiro, com o CPF dela\")", async () => {
    bancoDoTermo({ AceitoEm: new Date("2027-01-05T21:20:00Z"), Texto: textoGuardado(MASCARADO) });
    const r = await termoDb.meuTermo(await getPool(), 50, 7, HOJE);
    expect(r.termo.parte1[0][1]).toContain(`CPF nº ${INTEIRO}`);
    expect(r.termo.parte1[0][1]).toContain(ENDERECO);
  });

  test("quem a pôs no cargo baixa o PDF: o CPF continua mascarado", async () => {
    bancoDoTermo({ AceitoEm: new Date("2027-01-05T21:20:00Z"), Texto: textoGuardado(MASCARADO) });
    const r = await termoDb.dadosDoPdf(await getPool(), { membroId: 40 }, 7, HOJE);
    expect(r.termo.parte1[0][1]).toContain(`CPF nº ${MASCARADO}`);
    expect(JSON.stringify(r.termo)).not.toContain(INTEIRO);
  });

  test("o termo aceito antes (o texto com o CPF inteiro, na homologação): quem a pôs no cargo continua vendo mascarado", async () => {
    bancoDoTermo({ AceitoEm: new Date("2027-01-05T21:20:00Z"), Texto: textoGuardado(CPF) });
    const r = await termoDb.dadosDoPdf(await getPool(), { membroId: 40 }, 7, HOJE);
    expect(r.termo.parte1[0][1]).toContain(`CPF nº ${MASCARADO}`);
    expect(JSON.stringify(r.termo)).not.toContain(INTEIRO);
  });
});
