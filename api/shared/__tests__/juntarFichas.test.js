// FASE 10, v10.1b passo 6 (18/11/2026) — as regras puras de JUNTAR FICHAS REPETIDAS (shared/juntarFichas.js) e o texto do alerta da assembleia. O comportamento
// contra o SQL Server de verdade (a transação, as ~420 colunas, os conflitos, desfazer, as corridas) está em tools/e2e-localdb/e2e-93-juntar-fichas.js.
const crypto = require("crypto");
const R = require("../juntarFichas");
const { textoDoAlerta, versaoDaDupla, paraGuardar } = require("../juntarFichasDb");

describe("quem fica: a ficha mais antiga", () => {
  test("sem número reaproveitado: o número menor (\"juntando a 15 e a 500, fica a 15\")", () => {
    const a = { membroId: 500, criadoEm: "2010-01-01" }, b = { membroId: 15, criadoEm: "2026-01-01" };
    expect(R.quemFica(a, b).fica.membroId).toBe(15);
    expect(R.quemFica(b, a).fica.membroId).toBe(15);
  });
  test("com um número reaproveitado (dado a uma pessoa nova): a que entrou primeiro no sistema", () => {
    const velha = { membroId: 700, criadoEm: "2020-01-01" }, reaproveitada = { membroId: 500, criadoEm: "2027-01-01", reaproveitada: true };
    expect(R.quemFica(velha, reaproveitada).fica.membroId).toBe(700);
    expect(R.quemFica(reaproveitada, velha).sai.membroId).toBe(500);
  });
  test("empate na data: o número menor", () => {
    expect(R.quemFica({ membroId: 9, criadoEm: "2020-01-01", reaproveitada: true }, { membroId: 8, criadoEm: "2020-01-01" }).fica.membroId).toBe(8);
  });
});

describe("os campos comparados", () => {
  test("iguais ignoram espaços em excesso; datas viram AAAA-MM-DD; o endereço anda inteiro (a linha e as 8 partes)", () => {
    expect(R.iguais("nome", { Nome: "Ana  Maria " }, { Nome: "Ana Maria" })).toBe(true);
    expect(R.iguais("nome", { Nome: "Ana Maria" }, { Nome: "ANA MARIA" })).toBe(false);
    expect(R.iguais("dataNascimento", { DataNascimento: new Date("1990-03-14T00:00:00Z") }, { DataNascimento: "1990-03-14" })).toBe(true);
    expect(R.CAMPOS.endereco.colunas).toEqual(expect.arrayContaining(["Endereco", "EnderecoBairroId", "EnderecoCep"]));
    expect(R.iguais("endereco", { Endereco: "Rua A", EnderecoCep: "66000-000" }, { Endereco: "Rua A", EnderecoCep: "66000-001" })).toBe(false);
    expect(R.CAMPOS.congregacao.colunas).toEqual(["CongregacaoId", "ExtensaoId"]);
  });
  test("todas as colunas lidas são da ficha (sem repetição)", () => {
    expect(new Set(R.COLUNAS_FICHA).size).toBe(R.COLUNAS_FICHA.length);
    expect(R.COLUNAS_FICHA).not.toContain("MembroId");
  });
});

describe("quem escolhe o quê (as travas da edição campo a campo)", () => {
  const ctx = (extra) => ({ papel: "SECRETARIA", ehProprio: false, valorFica: null, emProcessoDeCargo: false, temExclusao: false, ...extra });
  test("o nome: só a Geral", () => {
    expect(R.podeEscolher("nome", ctx({ valorFica: "Ana" })).pode).toBe(false);
    expect(R.podeEscolher("nome", ctx({ papel: "GERAL", valorFica: "Ana" })).pode).toBe(true);
  });
  test("o CPF: vazio na que fica, a secretaria preenche; preenchido, só a Geral", () => {
    expect(R.podeEscolher("cpf", ctx({ valorFica: null })).pode).toBe(true);
    expect(R.podeEscolher("cpf", ctx({ valorFica: "12345678909" })).pode).toBe(false);
    expect(R.podeEscolher("cpf", ctx({ papel: "GERAL", valorFica: "12345678909" })).pode).toBe(true);
  });
  test("os atos da Igreja (situação, cargo, dízimo, saída): só a Geral", () => {
    for (const c of ["situacaoMembro", "status", "cargo", "dizimistaFiel", "saida"]) {
      expect(R.podeEscolher(c, ctx()).pode).toBe(false);
      expect(R.podeEscolher(c, ctx({ papel: "GERAL" })).pode).toBe(true);
    }
  });
  test("a situação, quando a ficha que fica ainda espera completar e a outra já foi completada (28/12/2026): sugere a completada, e quem junta escolhe", () => {
    const fica = { SituacaoMembro: "ARROLAMENTO", Status: "ATIVO" };
    const sugere = (sai, f = fica) => R.situacaoDaCompletada(f, sai);
    expect(sugere({ SituacaoMembro: "EM_COMUNHAO", Status: "ATIVO" })).toBe(true);
    expect(sugere({ SituacaoMembro: "CONGREGADO", Status: "ATIVO" })).toBe(true);
    expect(sugere({ SituacaoMembro: "ARROLAMENTO", Status: "ATIVO" })).toBe(false);
    expect(sugere({ SituacaoMembro: null, Status: "ATIVO" })).toBe(false);
    expect(sugere({ SituacaoMembro: "SEM_COMUNHAO", Status: "DESLIGADO" })).toBe(false);
    expect(sugere({ SituacaoMembro: "EM_COMUNHAO", Status: "ATIVO" }, { SituacaoMembro: "SEM_COMUNHAO", Status: "ATIVO" })).toBe(false);
    expect(R.podeEscolher("situacaoMembro", ctx({ situacaoDaCompletada: true }))).toEqual({ pode: true, motivo: null });
    expect(R.podeEscolher("situacaoMembro", ctx({ situacaoDaCompletada: true, ehProprio: true })).pode).toBe(false);
    expect(R.podeEscolher("status", ctx({ situacaoDaCompletada: true })).pode).toBe(false);
  });
  test("contato, endereço, foto e congregação: a secretaria escolhe", () => {
    for (const c of ["telefone", "email", "endereco", "fotoUrl", "congregacao", "nomeMae"]) expect(R.podeEscolher(c, ctx()).pode).toBe(true);
  });
  test("a data de admissão, ao juntar (a decisão do responsável de 17/12/2026; a mesma resposta com ou sem exclusão julgada, o portão do #141)", () => {
    // só uma das fichas tem a data: ela vai sozinha para a ficha que fica, e a secretaria junta normalmente
    const sozinha = { pode: false, automatico: true, motivo: "Membro desde (admissão): só uma das fichas tem a data, e ela vai para a ficha que fica." };
    expect(R.podeEscolher("dataAdmissao", ctx({ valorFica: null, valorSai: "2016-05-13" }))).toEqual(sozinha);
    expect(R.podeEscolher("dataAdmissao", ctx({ valorFica: "2016-05-13", valorSai: null }))).toEqual(sozinha);
    expect(R.podeEscolher("dataAdmissao", ctx({ valorFica: null, valorSai: "2016-05-13", temExclusao: true }))).toEqual(sozinha);
    // as duas com datas diferentes: só a Secretaria Geral escolhe (e junta)
    const daGeral = { pode: false, soDaGeral: true, motivo: "Membro desde (admissão): as duas fichas têm datas diferentes; só a Secretaria Geral escolhe." };
    expect(R.podeEscolher("dataAdmissao", ctx({ valorFica: "2015-04-12", valorSai: "2016-05-13" }))).toEqual(daGeral);
    expect(R.podeEscolher("dataAdmissao", ctx({ valorFica: "2015-04-12", valorSai: "2016-05-13", temExclusao: true }))).toEqual(daGeral);
    expect(R.admissaoSoDaGeral({ campo: "dataAdmissao", ...daGeral })).toBe(true);
    expect(R.admissaoSoDaGeral({ campo: "dataAdmissao", ...sozinha })).toBe(false);
    // a própria ficha (a reconferência 2, R2-2): o campo travado por isso não manda a dupla à Geral, com uma data só ou com as duas, na Geral ou fora dela
    for (const papel of ["SECRETARIA", "GERAL"]) {
      for (const [valorFica, valorSai] of [[null, "2016-05-13"], ["2015-04-12", "2016-05-13"]]) {
        const proprio = R.podeEscolher("dataAdmissao", ctx({ papel, ehProprio: true, valorFica, valorSai }));
        expect(proprio.pode).toBe(false);
        expect(R.admissaoSoDaGeral({ campo: "dataAdmissao", ...proprio })).toBe(false);
      }
    }
    expect(R.admissaoSoDaGeral({ campo: "dataAdmissao", pode: false })).toBe(false);
    expect(R.admissaoSoDaGeral({ campo: "telefone", pode: false })).toBe(false);
    // a Geral escolhe sempre
    expect(R.podeEscolher("dataAdmissao", ctx({ papel: "GERAL", valorFica: "2015-04-12", valorSai: "2016-05-13", temExclusao: true })).pode).toBe(true);
    expect(R.podeEscolher("dataAdmissao", ctx({ papel: "GERAL", valorFica: null, valorSai: "2016-05-13" }))).toEqual({ pode: true, motivo: null });
  });
  test("processo de cargo: o que conta para a escada, só a Geral", () => {
    expect(R.podeEscolher("dataNascimento", ctx({ emProcessoDeCargo: true })).pode).toBe(false);
    expect(R.podeEscolher("dataNascimento", ctx({ papel: "GERAL", emProcessoDeCargo: true })).pode).toBe(true);
  });
  test("a própria ficha: nada", () => {
    expect(R.podeEscolher("telefone", ctx({ ehProprio: true, papel: "GERAL" })).pode).toBe(false);
  });
  test("campo que não existe", () => {
    expect(R.podeEscolher("__proto__", ctx()).pode).toBe(false);
    expect(R.podeEscolher("constructor", ctx()).pode).toBe(false);
  });
});

describe("o que a tela mostra", () => {
  const linha = { Cpf: "12345678909", Email: "ana.souza@exemplo.org", Telefone: "(91) 98888-7777", DataSaida: new Date("2026-03-01T00:00:00Z"), MotivoSaida: "EXCLUSAO",
    CongregacaoId: 2, ExtensaoId: null, DizimistaFiel: true, FotoUrl: "https://x/foto.jpg", CargoMinisterial: "PRESBITERO" };
  test("o CPF, o e-mail e o celular mascarados", () => {
    expect(R.valorParaTela("cpf", linha)).toBe("***.456.789-**");
    expect(R.valorParaTela("email", linha)).not.toContain("ana.souza");
    expect(R.valorParaTela("telefone", linha)).toMatch(/7777$/);
    expect(R.valorParaTela("telefone", linha)).not.toContain("98888");
  });
  test("o motivo disciplinar da saída só com \"disciplina\"", () => {
    expect(R.valorParaTela("saida", linha)).toBe("2026-03-01 · motivo reservado");
    expect(R.valorParaTela("saida", linha, { podeDisciplina: true })).toBe("2026-03-01 · EXCLUSAO");
    expect(R.valorParaTela("saida", { ...linha, MotivoSaida: "CARTA_MUDANCA" })).toBe("2026-03-01 · CARTA_MUDANCA");
  });
  test("nomes no lugar dos números; a foto não vira link", () => {
    const nomes = { congregacoes: new Map([[2, "Vila Nova"]]), cargos: new Map([["PRESBITERO", "Presbítero"]]) };
    expect(R.valorParaTela("congregacao", linha, { nomes })).toBe("Vila Nova");
    expect(R.valorParaTela("cargo", linha, { nomes })).toBe("Presbítero");
    expect(R.valorParaTela("fotoUrl", linha)).toBe("tem foto");
    expect(R.valorParaTela("dizimistaFiel", linha)).toBe("sim");
  });
});

describe("as escolhas que vêm da tela", () => {
  test("FICA/SAI ou a matrícula de uma das duas", () => {
    const r = R.lerEscolhas({ telefone: "SAI", email: 15, nome: "500" }, { fica: 15, sai: 500 });
    expect(r.ok).toBe(true);
    expect({ ...r.escolhas }).toEqual({ telefone: "SAI", email: "FICA", nome: "SAI" });
  });
  test("lixo é recusado", () => {
    for (const e of [[], "SAI", 1, { telefone: "talvez" }, { inexistente: "SAI" }, { telefone: 999 }, JSON.parse('{"__proto__": "SAI"}'), { constructor: "SAI" }]) {
      expect(R.lerEscolhas(e, { fica: 15, sai: 500 }).ok).toBe(false);
    }
    expect(R.lerEscolhas(undefined, { fica: 15, sai: 500 }).ok).toBe(true);
  });
});

describe("as outras tabelas", () => {
  test("a política do conflito: descartar o que é acesso e aviso, arquivar o mesmo fato, bloquear o resto", () => {
    expect(R.politicaDoConflito("MembroPins")).toBe("DESCARTAR");
    expect(R.politicaDoConflito("Presencas")).toBe("ARQUIVAR");
    expect(R.politicaDoConflito("Lideranca")).toBe("BLOQUEAR");
    expect(R.politicaDoConflito("TabelaNova")).toBe("BLOQUEAR");
  });
  test("a senha da pessoa e o PIN (login novo) são presos à matrícula: os da ficha que sai são APAGADOS, nunca passam para a que fica (nem travam a junção)", () => {
    expect(R.politicaDoConflito("SenhasPessoa")).toBe("DESCARTAR");
    expect([...R.APAGAR_DA_QUE_SAI].sort()).toEqual(["AcessosPorEmail", "ApagamentoDoRol", "MembroPins", "SenhasPessoa"]);   // a fila do apagamento se refaz sozinha na ficha que fica
    expect(R.rotuloDaTabela("SenhasPessoa")).toBe("senha de acesso");
  });
  test("a prévia: só os nomes conhecidos; o resto (disciplina, proteção, cuidado pastoral) em \"outros registros\"", () => {
    const p = R.previaParaTela([{ t: "Presencas", n: 3 }, { t: "ProcessosDisciplinares", n: 1 }, { t: "NotasPastorais", n: 2 }, { t: "IncidenteEnvolvidos", n: 1 }, { t: "Dizimistas", n: 1 }]);
    expect(p).toEqual([{ rotulo: "presenças em reuniões", n: 3 }, { rotulo: "cadastro de dizimista", n: 1 }, { rotulo: "outros registros", n: 4 }]);
    expect(JSON.stringify(p)).not.toMatch(/Disciplin|Pastora|Incidente/);
  });
  test("o bloqueio diz o que encerrar; tabela sem texto próprio ganha a mensagem geral", () => {
    expect(R.motivoDoBloqueio("Lideranca")).toMatch(/liderança/);
    expect(R.motivoDoBloqueio("Qualquer")).toMatch(/Secretaria Geral/);
  });
});

// #107 (04/12/2026): a "versão" da comparação (o que impede juntar fichas que mudaram enquanto alguém conferia) leva a chave do servidor.
describe("a versão da comparação", () => {
  const ficha = (extra = {}) => {
    const l = { MembroId: 15 };
    for (const c of R.COLUNAS_FICHA) l[c] = null;
    return Object.assign(l, { Nome: "Ana de Mentira", Cpf: "52998224725", Email: "ana@exemplo.org", Telefone: "91988887777" }, extra);
  };
  test("a mesma dupla dá a mesma versão; qualquer mudança numa das fichas (o CPF também) dá outra", () => {
    const f = ficha(), s = ficha({ MembroId: 500, Nome: "ANA DE MENTIRA", Cpf: null });
    const v = versaoDaDupla(f, s);
    expect(v).toMatch(/^[0-9a-f]{20}$/);
    expect(versaoDaDupla(ficha(), ficha({ MembroId: 500, Nome: "ANA DE MENTIRA", Cpf: null }))).toBe(v);
    expect(versaoDaDupla(ficha({ Cpf: "11144477735" }), s)).not.toBe(v);
    expect(versaoDaDupla(f, ficha({ MembroId: 500, Nome: "ANA DE MENTIRA", Cpf: null, Telefone: "91900000000" }))).not.toBe(v);
    expect(versaoDaDupla(s, f)).not.toBe(v);
  });
  test("a versão depende da chave do servidor (a mesma conta sem ela dá outro valor)", () => {
    const f = ficha(), s = ficha({ MembroId: 500, Cpf: null });
    const dados = [f.MembroId, s.MembroId, ...[f, s].map((l) => R.COLUNAS_FICHA.map((c) => R.textoDaColuna(l[c])))];
    const semSegredo = crypto.createHash("sha256").update(JSON.stringify(dados)).digest("hex").slice(0, 20);
    expect(versaoDaDupla(f, s)).not.toBe(semSegredo);
  });
});

// #108 (04/12/2026): o que a junção guarda para desfazer segue a regra de guarda do cadastro — o CPF não fica guardado em texto (só quando a junção o troca,
// para poder desfazer, e sai com o resto em 30 dias, ao desfazer e na exclusão LGPD).
describe("o que a junção guarda da ficha que fica", () => {
  const linha = (cpf) => { const l = {}; for (const c of R.COLUNAS_FICHA) l[c] = null; return Object.assign(l, { Nome: "Ana de Mentira", Cpf: cpf, Email: "ana@exemplo.org" }); };
  test("o retrato de depois nunca leva o CPF: só uma marca que confere se ele mudou", () => {
    const g = paraGuardar(linha("52998224725"), { cpfMudou: true, retrato: "DEPOIS" });
    expect(JSON.stringify(g)).not.toMatch(/52998224725/);
    expect(g.Cpf).toBeUndefined();
    expect(g.CpfMarca).toMatch(/^[0-9a-f]{64}$/);
    expect(paraGuardar(linha("52998224725"), { retrato: "DEPOIS" }).CpfMarca).toBe(g.CpfMarca);
    expect(paraGuardar(linha("11144477735"), { retrato: "DEPOIS" }).CpfMarca).not.toBe(g.CpfMarca);
    expect(paraGuardar(linha(null), { retrato: "DEPOIS" }).CpfMarca).toBe(null);
    expect(g.Email).toBe("ana@exemplo.org");
  });
  test("o retrato de antes leva o CPF só quando a junção o troca (para desfazer); senão, nada dele", () => {
    const fica = paraGuardar(linha("52998224725"), { cpfMudou: false, retrato: "ANTES" });
    expect(JSON.stringify(fica)).not.toMatch(/52998224725/);
    expect(Object.prototype.hasOwnProperty.call(fica, "Cpf")).toBe(false);
    expect(paraGuardar(linha("52998224725"), { cpfMudou: true, retrato: "ANTES" }).Cpf).toBe("52998224725");
    expect(paraGuardar(linha(null), { cpfMudou: true, retrato: "ANTES" }).Cpf).toBe(null);
  });
});

// #109 (04/12/2026): a ficha mostrava a palavra crua da pendência ("NUMERO", "REPETIDA", "ARROLAMENTO"); agora vem o texto para a tela.
describe("o texto da pendência na ficha", () => {
  test("o número a conferir leva o detalhe que a importação escreveu", () => {
    expect(R.textoDaPendencia({ tipo: "NUMERO", detalhe: "Veio com a matrícula 0 do sistema pago: confira o número." }))
      .toBe("Número a conferir. Veio com a matrícula 0 do sistema pago: confira o número.");
    expect(R.textoDaPendencia({ tipo: "NUMERO", detalhe: null })).toBe("Número a conferir. Confira o número em Fichas repetidas → Números a conferir.");
  });
  test("a ficha repetida diz com quem (só a do escopo de quem vê) e o que fazer", () => {
    const t = R.textoDaPendencia({ tipo: "REPETIDA", detalhe: null, outra: { matricula: 930100, nome: "Ana de Mentira" } });
    expect(t).toMatch(/^Ficha repetida com a 930100 \(Ana de Mentira\)\./);
    expect(t).toMatch(/junte as fichas ou diga que não são a mesma pessoa/);
    const fora = R.textoDaPendencia({ tipo: "REPETIDA", detalhe: null, outra: { foraDoEscopo: true } });
    expect(fora).toMatch(/^Ficha repetida com uma ficha de fora do seu escopo\./);
    expect(fora).not.toMatch(/\d{4}/);
  });
  test("o arrolamento e a pendência desconhecida nunca mostram a palavra crua", () => {
    expect(R.textoDaPendencia({ tipo: "ARROLAMENTO", detalhe: "Importada do sistema pago: complete a situação." })).toBe("Arrolamento a completar. Importada do sistema pago: complete a situação.");
    for (const tipo of ["NUMERO", "REPETIDA", "ARROLAMENTO", "OUTRA", "", null]) {
      const t = R.textoDaPendencia({ tipo, detalhe: null });
      expect(t).not.toMatch(/NUMERO|REPETIDA|ARROLAMENTO|OUTRA|null|undefined/);
      expect(t.length).toBeGreaterThan(10);
    }
  });
});

describe("o alerta da assembleia geral", () => {
  test("sem pendência: não pede confirmação", () => {
    expect(textoDoAlerta({ repetidas: 0, numero: 0, arrolamento: 0, possiveis: 0 })).toEqual({ precisaConfirmar: false, mensagem: null });
  });
  test("com ficha repetida, possível repetida ou número a acertar: pede confirmação e diz quantas", () => {
    const a = textoDoAlerta({ repetidas: 2, numero: 1, arrolamento: 0, possiveis: 3 });
    expect(a.precisaConfirmar).toBe(true);
    expect(a.mensagem).toMatch(/2 fichas marcadas como repetidas/);
    expect(a.mensagem).toMatch(/3 duplas/);
    expect(a.mensagem).toMatch(/1 ficha com o número a acertar/);
  });
  test("só o arrolamento a completar: avisa sem pedir confirmação (essas pessoas já não votam)", () => {
    const a = textoDoAlerta({ repetidas: 0, numero: 0, arrolamento: 5, possiveis: 0 });
    expect(a.precisaConfirmar).toBe(false);
    expect(a.mensagem).toMatch(/5 pessoas ainda esperam o arrolamento/);
  });
});

// #110 (portão de 10/12/2026, M-1): sem a permissão de ALTER, o banco recusa desligar a proteção do histórico (DISABLE TRIGGER) ou devolver a linha com o
// número de antes (SET IDENTITY_INSERT) com o erro 1088. O juntar e o desfazer respondem com a mensagem clara e desfazem a transação (nada pela metade). O
// banco simulado recusa o primeiro pedido da transação; contra o SQL Server de verdade, com o ALTER negado: tools/e2e-localdb/e2e-110-permissao-juntar.js.
describe("sem a permissão de ALTER (o erro 1088): a mensagem clara e a transação desfeita", () => {
  const erro1088 = () => Object.assign(new Error("Cannot find the object \"dbo.MembrosMinisterios\" because it does not exist or you do not have permissions."), { number: 1088 });
  const GERAL = { membroId: 7, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] };
  let db, transacoes;
  beforeEach(() => {
    jest.resetModules();
    transacoes = [];
    jest.doMock("../db", () => {
      class Transaction { constructor() { this.commits = 0; this.rollbacks = 0; transacoes.push(this); } async begin() {} async commit() { this.commits++; } async rollback() { this.rollbacks++; } }
      class Request { input() { return this; } async query() { throw erro1088(); } }
      const sql = new Proxy({ Transaction, Request, MAX: -1 }, { get: (a, p) => (p in a ? a[p] : (typeof p === "string" && /^[A-Z]/.test(p) ? () => undefined : undefined)) });
      return { sql, getPool: async () => ({ request: () => new Request() }) };
    });
    jest.spyOn(console, "error").mockImplementation(() => {});   // a purga dos vencidos, antes do juntar, também esbarra no banco simulado e só avisa
    db = require("../juntarFichasDb");
  });
  afterEach(() => { jest.dontMock("../db"); jest.resetModules(); jest.restoreAllMocks(); });

  test("o desfazer: 500 com a mensagem do SET IDENTITY_INSERT (devolver os registros), sem o nome da tabela, e a transação desfeita", async () => {
    const r = await db.desfazer({}, GERAL, { juncaoId: 31, motivo: "ensaio do desfazer sem ALTER" });
    expect(r).toEqual({ sucesso: false, status: 500, mensagem: expect.stringContaining("SET IDENTITY_INSERT") });
    expect(r.mensagem).toMatch(/Nada foi alterado; avise o suporte\./);
    expect(r.mensagem).not.toMatch(/MembrosMinisterios|dbo\.|permissions/);
    expect(transacoes).toHaveLength(1);
    expect(transacoes[0].commits).toBe(0);
    expect(transacoes[0].rollbacks).toBe(1);
  });
  test("o juntar: 500 com a mensagem da proteção do histórico, sem o nome da tabela, e a transação desfeita", async () => {
    const r = await db.juntar({}, GERAL, { a: 15, b: 500, escolhas: {}, versao: "x" });
    expect(r).toEqual({ sucesso: false, status: 500, mensagem: "O banco não deixou desligar a proteção do histórico para mover os registros. Nada foi alterado; avise o suporte." });
    const daJuncao = transacoes.filter((t) => t.rollbacks || t.commits);
    expect(daJuncao.every((t) => t.commits === 0)).toBe(true);
    expect(daJuncao.length).toBeGreaterThanOrEqual(1);
  });
});

describe("a congregação sugerida acompanha o cargo que é só dela (28/12/2026)", () => {
  const { congregacaoDoCargoDaQueSai: sugere } = require("../juntarFichas");
  const cargo = (congregacaoId) => ({ congregacaoId, congregacaoNome: "Vila Nova", rotulo: "1º tesoureiro (2027)" });
  const fica = { CongregacaoId: 1 }, sai = { CongregacaoId: 2 };
  test("o cargo só na ficha que sai: a sugerida é a dela", () => expect(sugere(fica, sai, [], [cargo(2)])).toBe(true));
  test("sem cargo, com cargo na que fica ou nas duas: a da que fica continua sugerida", () => {
    expect(sugere(fica, sai, [], [])).toBe(false);
    expect(sugere(fica, sai, [cargo(1)], [])).toBe(false);
    expect(sugere(fica, sai, [cargo(1)], [cargo(2)])).toBe(false);
  });
  test("o cargo que não é da congregação da ficha não muda a sugestão", () => expect(sugere(fica, sai, [], [cargo(3)])).toBe(false));
});
