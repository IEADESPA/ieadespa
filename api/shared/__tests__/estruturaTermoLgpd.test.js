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
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true),
  registrarAuditoriaEmLoteNaTransacao: jest.fn(async () => true), sha256: () => "" }));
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

// (b) o direito de acesso (LGPD art. 18, I e V; api/MeusDadosLGPD): os cargos da pessoa na Estrutura (os mandatos, de qualquer ano, também os encerrados) e
// o termo de cada um (o protocolo, o código do QR, o aceite, as assinaturas da Geral e o texto guardado). Fica de fora o que outra pessoa escreveu ou fez
// (o motivo do acesso sem cargo, quem deu a posse): o mesmo critério da v7.5 (sai a pedido, pelo Encarregado).
describe("I-5(b): os meus dados trazem os mandatos e os termos", () => {
  const linhaDoMandato = (extra) => ({ MandatoId: 77, Posicao: 1, EscopoTipo: "CONGREGACAO", Inicio: new Date("2027-01-05T00:00:00Z"), Fim: new Date("2027-12-31T00:00:00Z"),
    EncerradoEm: null, Motivo: null, PostoEm: new Date("2027-01-04T12:00:00Z"), CargoNome: "Tesoureiro", CargoNivel: "CONGREGACAO", Posicoes: 2,
    LugarNome: "Vila Nova", TermoId: 7, Protocolo: "TP-2027-00007", Codigo: "D4M8K27QX", AceitoEm: new Date("2027-01-05T21:20:00Z"), AceitoComo: "PESSOA",
    AceitoAparelho: "celular Android", AtendidoOnde: null, PresidenteEm: null, SecretarioEm: null, Texto: textoGuardado(MASCARADO), Resumo: "A".repeat(64), ...extra });
  test("um mandato com o termo aceito e um antigo encerrado sem termo; a consulta é pela pessoa e não quebra no banco sem a Estrutura", async () => {
    quando(/FROM EstruturaMandatos em/, [linhaDoMandato(), linhaDoMandato({ MandatoId: 12, Posicao: 2, Inicio: new Date("2026-02-01T00:00:00Z"), Fim: new Date("2026-12-31T00:00:00Z"),
      EncerradoEm: new Date("2026-06-30T00:00:00Z"), Motivo: "TROCA", CargoNome: "Secretário", TermoId: null, Protocolo: null, Codigo: null, AceitoEm: null, AceitoComo: null,
      AceitoAparelho: null, Texto: null, Resumo: null })]);
    const d = await termoDb.dadosDoTitular(await getPool(), 50);
    const c = mockConsultas.find((x) => /FROM EstruturaMandatos em/.test(x.sql));
    expect(c.inputs.m).toBe(50);
    expect(c.sql).toMatch(/OBJECT_ID\(N'dbo\.EstruturaTermos', N'U'\) IS NOT NULL/);
    expect(c.sql).not.toMatch(/MotivoDoAcesso|PostoPor/);
    expect(d.cargos).toHaveLength(2);
    expect(d.cargos[0]).toEqual({ cargo: "1º tesoureiro", lugar: "Vila Nova", inicio: "2027-01-05", fim: "2027-12-31", encerradoEm: null, motivoDoFim: null,
      postoEm: "2027-01-04T12:00:00.000Z",
      termo: { protocolo: "TP-2027-00007", codigo: "D4M8K27QX", aceitoEm: "2027-01-05T21:20:00.000Z", aceitoComo: "PESSOA", aparelho: "celular Android", atendidoOnde: null,
        presidenteAssinouEm: null, secretarioAssinouEm: null, texto: textoGuardado(MASCARADO), resumo: "A".repeat(64) } });
    expect(d.cargos[1]).toMatchObject({ cargo: "2º secretário", encerradoEm: "2026-06-30", motivoDoFim: "TROCA", termo: null });
  });
  test("quem nunca teve cargo: a lista vazia", async () => {
    expect(await termoDb.dadosDoTitular(await getPool(), 51)).toEqual({ cargos: [] });
  });
});

// (c) a exclusão LGPD (api/ExecutarExclusaoLGPD): o texto guardado dos termos da pessoa perde o CPF e o endereço, na mesma transação. A CHECK da 402 não deixa
// o termo aceito sem texto; o texto fica com as cláusulas que ela aceitou e a qualificação sem os dados, e o resumo passa a ser o do texto novo (o resumo do
// aceite continua na trilha encadeada: o ACEITO de AuditLog), para a página do QR não acusar "não confere" num termo que vale.
describe("I-5(c): o texto do termo sem o CPF e o endereço", () => {
  const ELIMINADO = "CPF nº eliminado a pedido do titular (LGPD), residente em endereço eliminado a pedido do titular (LGPD). FUNÇÃO: ";
  test.each([["mascarado", MASCARADO], ["inteiro (o de antes, na homologação)", CPF], ["sem CPF", null]])("o termo de serviço com o CPF %s", (_n, cpf) => {
    const antes = textoGuardado(cpf);
    const depois = regras.textoSemDadosPessoais(antes);
    expect(depois).toContain(`OUTORGADO: Débora Lima, ${ELIMINADO}1º Tesoureiro da Congregação Vila Nova.`);
    expect(depois).not.toMatch(/982|Rua Onze|não informado/);
    // o resto do texto não muda, e a tela continua lendo o texto em partes
    const [a, d] = [antes.split("\n"), depois.split("\n")];
    expect(d[2]).toMatch(/^QUALIFICAÇÃO: /);
    expect(d.filter((_, i) => i !== 2)).toEqual(a.filter((_, i) => i !== 2));
    expect(regras.partesDoTexto(depois)).not.toBeNull();
    expect(regras.textoSemDadosPessoais(depois)).toBe(depois);
  });
  test("o termo do dirigente (o Art. 117), com o endereço que tem ponto no fim", () => {
    const x = { modelo: { chave: "DIRIGENTE", texto: "" }, nome: "Abel Nogueira", cpf: MASCARADO, endereco: "Rua Doze, 3, Parauapebas-PA.",
      cargo: { nome: "Dirigente", nivel: "CONGREGACAO", posicoes: 1 }, posicao: 1, lugar: { tipo: "CONGREGACAO", id: 2, nome: "Vila Nova" }, inicio: "2027-01-05", fim: "2027-12-31", data: HOJE };
    const depois = regras.textoSemDadosPessoais(regras.textoDoTermo(x));
    expect(depois).toContain(`OUTORGADO (DIRIGENTE): Abel Nogueira, ${ELIMINADO}Dirigente Titular da Congregação Vila Nova.`);
    expect(depois).not.toMatch(/Rua Doze|982/);
    expect(regras.partesDoTexto(depois)).not.toBeNull();
  });
  // a suspeita da reconferência de 16/12: o endereço do cadastro com quebra de linha (a célula de duas linhas da planilha da importação)
  test.each([["\\n", "\n"], ["\\r\\n", "\r\n"]])("o endereço com quebra de linha (%s): o termo fica numa linha só, e a exclusão tira o endereço inteiro", (_n, quebra) => {
    const x = { modelo: { chave: "DIRIGENTE", texto: "" }, nome: "Abel Nogueira", cpf: MASCARADO, endereco: `Rua Doze, 3${quebra}bairro Centro, Parauapebas-PA`,
      cargo: { nome: "Dirigente", nivel: "CONGREGACAO", posicoes: 1 }, posicao: 1, lugar: { tipo: "CONGREGACAO", id: 2, nome: "Vila Nova" }, inicio: "2027-01-05", fim: "2027-12-31", data: HOJE };
    const texto = regras.textoDoTermo(x);
    expect(texto.split("\n")[2]).toContain("residente em Rua Doze, 3 bairro Centro, Parauapebas-PA. FUNÇÃO: ");
    expect(regras.partesDoTexto(texto)).not.toBeNull();
    // o texto já guardado com a quebra dentro do endereço (o de antes desta correção) também perde o endereço inteiro
    const guardado = texto.replace("Rua Doze, 3 bairro", `Rua Doze, 3${quebra}bairro`);
    const depois = regras.textoSemDadosPessoais(guardado);
    expect(depois).toContain(`OUTORGADO (DIRIGENTE): Abel Nogueira, ${ELIMINADO}Dirigente Titular da Congregação Vila Nova.`);
    expect(depois).not.toMatch(/Rua Doze|bairro Centro|982/);
    expect(regras.partesDoTexto(depois)).not.toBeNull();
  });
});

// (d) a guarda de 5 anos (r35-guardados: "Depois dos 5 anos, o termo se apaga, e fica só o registro de que existiu"). Um passo da rotina das 7h
// (api/EstruturaRotina): o termo do mandato que acabou antes do limite (shared/estruturaTermosGuardados.limiteDaGuarda) se apaga, com o texto, o CPF e o
// endereço; o mandato fica (o histórico dos cargos), e a trilha encadeada guarda que o termo existiu (o protocolo, o mandato e o ano; nada da pessoa).
describe("I-5(d): a eliminação aos 5 anos depois do fim do mandato", () => {
  const guardadosDb = require("../estruturaTermosGuardadosDb");
  const { registrarAuditoriaEmLoteNaTransacao } = require("../auditoria");
  test("apaga só o termo do mandato que acabou antes do limite, em lotes, e a trilha guarda o protocolo de cada um", async () => {
    quando(/DELETE TOP \(500\) t/, [{ TermoId: 7, Protocolo: "TP-2027-00007", MandatoId: 77, Ano: 2027 }, { TermoId: 9, Protocolo: "TP-2027-00009", MandatoId: 79, Ano: 2027 }]);
    const r = await guardadosDb.eliminarTermosVencidos(await getPool(), "2033-01-01");
    expect(r).toEqual({ apagados: 2, falhas: 0 });
    const c = mockConsultas.find((x) => /DELETE TOP \(500\) t/.test(x.sql));
    expect(c.inputs.limite).toBe("2028-01-01");
    expect(c.sql).toMatch(/FROM EstruturaTermos t\s+JOIN EstruturaMandatos em ON em\.MandatoId = t\.MandatoId\s+WHERE em\.Fim < @limite OR em\.EncerradoEm < @limite/);
    expect(c.sql).toMatch(/DELETE TOP \(500\) t OUTPUT/);
    expect(c.sql.match(/\bDELETE\b/g)).toHaveLength(1);
    const [, tabela, registros] = registrarAuditoriaEmLoteNaTransacao.mock.calls[0];
    expect(tabela).toBe("EstruturaTermos");
    expect(registros).toEqual([
      { registroId: 7, acao: "TERMO_APAGADO_GUARDA", usuarioId: null, dadosDepois: { protocolo: "TP-2027-00007", mandatoId: 77, ano: 2027, guardaAnos: 5 } },
      { registroId: 9, acao: "TERMO_APAGADO_GUARDA", usuarioId: null, dadosDepois: { protocolo: "TP-2027-00009", mandatoId: 79, ano: 2027, guardaAnos: 5 } }]);
  });
  test("nada vencido: nada na trilha", async () => {
    registrarAuditoriaEmLoteNaTransacao.mockClear();
    expect(await guardadosDb.eliminarTermosVencidos(await getPool(), "2032-12-31")).toEqual({ apagados: 0, falhas: 0 });
    expect(mockConsultas.find((x) => /DELETE TOP/.test(x.sql)).inputs.limite).toBe("2027-01-01");
    expect(registrarAuditoriaEmLoteNaTransacao).not.toHaveBeenCalled();
  });
});
