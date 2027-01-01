// shared/apagamentoSaida.js (FASE 10, Membros, missão B, r29-guardado) — o apagamento de quem saiu do rol: o que conta o prazo, o que para tudo (voltou, mudou, recurso)
// e o que acontece quando um passo falha. O efeito em cada tabela é provado contra o SQL Server de verdade em tools/e2e-localdb/e2e-113-volta-e-apagamento.js.
jest.mock("../db", () => ({ getPool: async () => ({}), sql: new Proxy({}, { get: () => () => undefined }) }));
const mockExecutar = { fn: null };
const mockEstado = { desistiu: 0 };
jest.mock("../transacaoCurta", () => ({ emTransacao: async (_pool, fazer) => {
  const rq = () => { const p = { v: {}, input(k, _t, v) { this.v[k] = v; return this; }, query(t) { return mockExecutar.fn(t, this.v); } }; return p; };
  return fazer({ rq, executor: { request: rq }, transacao: "T", desistir: async () => { mockEstado.desistiu++; } });
} }));
jest.mock("../financeiroSeguro", () => ({ obterTrava: jest.fn(async () => true) }));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => {}), registrarAuditoriaNaTransacao: jest.fn(async () => {}) }));
jest.mock("../comunicacaoDb", () => ({ exclusaoLgpd: jest.fn(async () => ({})) }));
jest.mock("../estruturaTermoDb", () => ({ exclusaoLgpd: jest.fn(async () => ({})) }));
jest.mock("../juntarFichasDb", () => ({ apagarArquivosDaPessoa: jest.fn(async () => {}) }));
jest.mock("../checkinInfantilDb", () => ({ travarSaude: jest.fn(async () => true) }));
jest.mock("../cuidadoPastoralDb", () => ({ exclusaoLgpd: jest.fn(async () => ({ itensSoltos: [{ eventoId: 1 }] })), avisarItensSoltos: jest.fn(async () => {}) }));
jest.mock("../identidadeVisualDb", () => ({ exclusaoLgpd: jest.fn(async () => ({ arquivos: ["arte-1"] })) }));
jest.mock("../criseSegurancaDb", () => ({ exclusaoLgpd: jest.fn(async () => ({})) }));
jest.mock("../notificacoes", () => ({ resolverDestinatariosPorPermissao: jest.fn(async () => [{ membroId: 60 }]), criarNotificacao: jest.fn(async () => ({ criada: true, notificacaoId: 1 })) }));
jest.mock("../storage", () => ({ excluirFoto: jest.fn(async () => true), excluirDocumento: jest.fn(async () => true) }));

const apagamento = require("../apagamentoSaida");
const { obterTrava } = require("../financeiroSeguro");
const { registrarAuditoria, registrarAuditoriaNaTransacao } = require("../auditoria");
const storage = require("../storage");
const { resolverDestinatariosPorPermissao, criarNotificacao } = require("../notificacoes");

let consultas;
/** o banco de mentira: a fila da rodada, a ficha e a saída */
function banco({ fila = [], status = "DESLIGADO", saida = { Etapa: 0, Dia: "2026-11-20" }, cartas = 0, anexos = [], quebrarEm = null, ligado = true, contagem = {}, guarda = [], certidoes = [], deOntem = [], trilha = [] } = {}) {
  consultas = [];
  let id = 100;
  const pendentes = deOntem.map((a) => ({ ArquivoId: ++id, Matricula: 2317, FotoNova: 0, ...a }));   // ApagamentoArquivos
  const responder = async (t, v) => {
    consultas.push({ t, v });
    if (quebrarEm && quebrarEm.test(t) && !(quebrarEm.so && quebrarEm.so !== v.m)) throw new Error("banco fora");
    if (/FROM PoliticasRetencao/.test(t)) return { recordset: ligado ? [{ Ativo: true }] : [] };
    if (/AS Cartas/.test(t)) return { recordset: [contagem] };
    if (/ConteudoApagadoEm = SYSUTCDATETIME/.test(t)) return { recordset: [{ n: cartas }] };
    if (/INSERT INTO ApagamentoArquivos/.test(t)) { for (const Arquivo of JSON.parse(v.arquivos)) pendentes.push({ ArquivoId: ++id, Matricula: v.m, Arquivo, FotoNova: 0 }); return { recordset: [] }; }
    if (/DELETE FROM ApagamentoArquivos/.test(t)) { pendentes.splice(pendentes.findIndex((a) => a.ArquivoId === v.id), 1); return { recordset: [] }; }
    if (/FROM ApagamentoArquivos/.test(t)) return { recordset: [...pendentes] };
    if (/SELECT a.AuditId FROM AuditLog/.test(t)) return { recordset: trilha.map((AuditId) => ({ AuditId })) };
    if (/AS NaGuarda/.test(t)) return { recordset: guarda };
    if (/UNION ALL/.test(t)) return { recordset: mockEstado.semFila ? [] : fila };
    if (/OUTPUT DELETED.Url FROM AnexosGenericos/.test(t) && /Falecimentos/.test(t)) return { recordset: certidoes };
    if (/SELECT Status FROM MembroReferencia/.test(t)) return { recordset: status ? [{ Status: status }] : [] };
    if (/AS Etapa, CONVERT/.test(t)) return { recordset: saida ? [saida] : [] };
    if (/OUTPUT DELETED.AnexoNome/.test(t)) return { recordset: anexos };
    return { recordset: [] };
  };
  mockExecutar.fn = responder;
  return { request: () => { const p = { v: {}, input(k, _t, v) { this.v[k] = v; return this; }, query(t) { return responder(t, this.v); } }; return p; } };
}
const correu = (rx) => consultas.some((c) => rx.test(c.t));
const UM = [{ Origem: "CARTA", Id: 7, MembroId: 2317 }];
beforeEach(() => { jest.clearAllMocks(); jest.spyOn(console, "error").mockImplementation(() => {}); obterTrava.mockResolvedValue(true); storage.excluirDocumento.mockResolvedValue(true); mockEstado.desistiu = 0; mockEstado.semFila = false; });

describe("quando apaga", () => {
  test("no 30º dia ainda não; no 31º, a primeira leva, sem tocar no resto da ficha", async () => {
    const pool = banco();
    expect(await apagamento.apagarPessoa(pool, { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-20" })).toBeNull();
    expect(correu(/DELETE|UPDATE MembroReferencia/)).toBe(false);
    const r = await apagamento.apagarPessoa(pool, { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" });
    expect(r).toMatchObject({ etapa: 1 });
    expect(correu(/DELETE FROM VinculosFamiliares/)).toBe(true);
    expect(correu(/UPDATE MembroReferencia SET Telefone = NULL/)).toBe(true);
    expect(correu(/DELETE FROM MarcosMembro|DataBatismo = NULL/)).toBe(false);
    expect(registrarAuditoriaNaTransacao).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(registrarAuditoriaNaTransacao.mock.calls[0])).not.toMatch(/Telefone|Nome"/);
  });
  test("a rotina parada por mais de um ano: as duas levas juntas; com a primeira já feita, só a segunda", async () => {
    let pool = banco({ saida: { Etapa: 0, Dia: "2025-12-20" } });
    expect(await apagamento.apagarPessoa(pool, { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" })).toMatchObject({ etapa: 2 });
    expect(correu(/DELETE FROM VinculosFamiliares/) && correu(/DELETE FROM MarcosMembro/)).toBe(true);
    pool = banco({ saida: { Etapa: 1, Dia: "2025-12-20" } });
    expect(await apagamento.apagarPessoa(pool, { origem: "ABANDONO", id: 7, membroId: 2317, hoje: "2026-12-21" })).toMatchObject({ etapa: 2 });
    expect(correu(/DELETE FROM VinculosFamiliares/)).toBe(false);
  });
  test("o histórico de cargos sai antes da consagração, que ele aponta", async () => {
    await apagamento.apagarPessoa(banco(), { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" });
    const onde = (rx) => consultas.findIndex((c) => rx.test(c.t));
    expect(onde(/DELETE FROM CargosMinisteriaisHistorico/)).toBeGreaterThan(-1);
    expect(onde(/DELETE FROM CargosMinisteriaisHistorico/)).toBeLessThan(onde(/DELETE FROM Consagracoes/));
  });
  test("com 1 ano, só o nome, a matrícula e a condição de fora do rol ficam na ficha; o registro da saída, os cargos e os livros saem", async () => {
    await apagamento.apagarPessoa(banco({ saida: { Etapa: 0, Dia: "2025-12-20" } }), { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" });
    const ficha = consultas.filter((c) => /UPDATE MembroReferencia/.test(c.t)).map((c) => c.t).join("\n");
    for (const c of ["Cpf", "DataNascimento", "DataAdmissao", "DataBatismo", "DataSaida", "MotivoSaida", "CongregacaoId", "Telefone", "NomeMae", "FotoUrl", "PontoLat", "CriadoEm"]) expect(ficha).toMatch(new RegExp(`\\b${c} = NULL`));
    expect(ficha).not.toMatch(/\b(Nome|Status) = /);
    for (const t of ["SaidasDoRol", "ProcedimentosAbandono", "Falecimentos", "CandidatosBatismo", "Casamentos", "Lideranca", "Assentos", "ImportacoesMembrosLinhas", "PreCadastros"]) expect(correu(new RegExp(`DELETE (\\w+ )?FROM ${t}\\b`))).toBe(true);
    // a contabilidade e o que tem guarda própria não saem agora
    expect(correu(/(DELETE FROM|UPDATE) (Dizimistas|FinLancamentos|FinDizimosDigitais|ProcessosDisciplinares|TermosAssinados|ConsentimentosLGPD|VoluntariadoAdesoes)/)).toBe(false);
    // a marca: quem já foi apagado nunca mais entra, e a data da saída não sobra nela
    const marca = consultas.find((c) => /ApagadoEm = @hoje/.test(c.t));
    expect(marca.t).toMatch(/ContaDe = NULL/);
    expect(marca.v).toMatchObject({ m: 2317, hoje: "2026-12-21" });
  });
  test("a certidão, a arte e os documentos saem do armazenamento depois; o cuidado que ficou sem responsável é avisado", async () => {
    const r = await apagamento.rotinaDiaria(banco({ fila: UM, saida: { Etapa: 1, Dia: "2025-12-20" }, certidoes: [{ Url: "certidao-1" }] }), { hoje: "2026-12-21" });
    expect(r).toMatchObject({ etapa2: 1, falhas: [] });
    expect(storage.excluirDocumento.mock.calls.map((x) => x[0]).sort()).toEqual(["arte-1", "certidao-1"]);
    expect(require("../cuidadoPastoralDb").avisarItensSoltos).toHaveBeenCalledTimes(1);
  });
  test("quem faleceu ou saiu pela ficha antiga (o registro): nada com 30 dias; com 1 ano, tudo de uma vez", async () => {
    const r = { origem: "REGISTRO", id: 2317, membroId: 2317 };
    expect(await apagamento.apagarPessoa(banco({ status: "FALECIDO" }), { ...r, hoje: "2026-12-21" })).toBeNull();
    expect(correu(/^\s*(DELETE|UPDATE)/m)).toBe(false);
    expect(await apagamento.apagarPessoa(banco({ status: "FALECIDO", saida: { Etapa: 0, Dia: "2025-12-20" } }), { ...r, hoje: "2026-12-21" })).toMatchObject({ etapa: 2 });
    expect(correu(/DELETE FROM VinculosFamiliares/) && correu(/DataNascimento = NULL/)).toBe(true);
  });
});

describe("o que para tudo", () => {
  const params = { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" };
  test.each([
    ["voltou no mesmo instante (a ficha já não está desligada)", { status: "ATIVO" }],
    ["a saída se fechou (voltou) ou o recurso ficou sem resposta", { saida: null }],
    ["a ficha não existe mais", { status: null }],
    ["outra rodada já fez", { saida: { Etapa: 1, Dia: "2026-11-20" } }]
  ])("%s: nada é apagado e a transação se desfaz", async (_nome, estado) => {
    expect(await apagamento.apagarPessoa(banco(estado), params)).toBeNull();
    expect(correu(/^\s*(DELETE|UPDATE)/m)).toBe(false);
    expect(mockEstado.desistiu).toBe(1);
  });
  test("a trava da escada não veio: fica para amanhã, sem ler a ficha", async () => {
    obterTrava.mockResolvedValue(false);
    expect(await apagamento.apagarPessoa(banco(), params)).toBeNull();
    expect(consultas).toHaveLength(0);
  });
  test("o abandono só com a decisão valendo: homologado e sem recurso em aberto", async () => {
    await apagamento.apagarPessoa(banco(), { ...params, origem: "ABANDONO" });
    const t = consultas.find((c) => /FROM ProcedimentosAbandono/.test(c.t)).t;
    expect(t).toMatch(/x\.Status = N'HOMOLOGADO' AND \(x\.RecursoInterposto = 0 OR x\.ResultadoRecurso = N'MANTIDO'\)/);
  });
  test("o abandono conta da ciência da pessoa, nunca da reunião; sem a ciência (o homologado antes desta regra), nunca entra", async () => {
    await apagamento.apagarPessoa(banco(), { ...params, origem: "ABANDONO" });
    await apagamento.rotinaDiaria(banco(), { hoje: "2026-12-21" });
    for (const c of consultas.filter((x) => /FROM ProcedimentosAbandono x/.test(x.t))) {
      expect(c.t).toMatch(/x\.CienciaEm IS NOT NULL/);
      expect(c.t).not.toMatch(/DataHomologacao/);
    }
    expect(consultas.filter((x) => /FROM ProcedimentosAbandono x/.test(x.t)).length).toBeGreaterThan(0);
  });
  test("com duas saídas abertas, vale a mais nova", async () => {
    await apagamento.apagarPessoa(banco(), params);
    const t = consultas.find((c) => /AS Etapa, CONVERT/.test(c.t)).t;
    expect(t).toMatch(/NOT EXISTS \(SELECT 1 FROM SaidasDoRol n WHERE n\.MembroId = x\.MembroId AND n\.VoltouEm IS NULL AND n\.DiaSaida > x\.DiaSaida\)/);
    expect(t).toMatch(/NOT EXISTS \(SELECT 1 FROM ProcedimentosAbandono n WHERE .*n\.CienciaEm > x\.DiaSaida\)/);
  });
});

describe("a guarda do que a lei manda guardar", () => {
  const doGuarda = (x) => banco({ guarda: [{ MembroId: 2317, NaGuarda: 1, Recibos: 0, Provas: 0, ...x }] });
  test("a fila: só quem já foi apagado; o recibo no 6º ano depois do último, e o processo no 5º depois do apagamento", async () => {
    await apagamento.rotinaDiaria(banco(), { hoje: "2033-01-01" });
    const t = consultas.find((c) => /AS NaGuarda/.test(c.t)).t;
    expect(t).toMatch(/ApagadoEm IS NOT NULL/);
    expect(t).toMatch(/YEAR\(@hoje\) - 6/);
    expect(t).toMatch(/YEAR\(a\.ApagadoEm\) <= YEAR\(@hoje\) - 5/);
  });
  test("vencidos os recibos, sai o nome e fica o valor; o processo continua até o prazo dele", async () => {
    expect(await apagamento.rotinaDiaria(doGuarda({ Recibos: 1 }), { hoje: "2033-01-01" })).toMatchObject({ guardas: 1, falhas: [] });
    const t = consultas.find((c) => /UPDATE FinLancamentos /.test(c.t)).t;
    expect(t).toMatch(/NomeDigitado = CASE WHEN Tipo = 'DIZIMO' THEN N'\(nome apagado\)' END/);
    expect(t).not.toMatch(/Valor|DELETE FROM FinLancamentos/);
    expect(correu(/DELETE FROM ProcessosDisciplinares/)).toBe(false);
  });
  test("vencido o processo, ele sai, com as ligações soltas; os recibos no prazo ficam", async () => {
    await apagamento.rotinaDiaria(doGuarda({ Provas: 1 }), { hoje: "2033-01-01" });
    expect(correu(/DELETE FROM ProcessosDisciplinares WHERE MembroId = @m/)).toBe(true);
    expect(correu(/UPDATE FinLancamentos/)).toBe(false);
  });
  test("a guarda que falhou: a Geral é avisada, e a rotina segue", async () => {
    const pool = banco({ guarda: [{ MembroId: 2317, NaGuarda: 1, Recibos: 1, Provas: 0 }], quebrarEm: /UPDATE FinLancamentos/ });
    expect(await apagamento.rotinaDiaria(pool, { hoje: "2033-01-01" })).toMatchObject({ guardas: 0, naoApagadas: 1, falhas: [] });
  });
});

describe("a rotina diária", () => {
  test("primeiro vê quem saiu sem carta nem abandono: a conta é de hoje; quem voltou sai da fila", async () => {
    await apagamento.rotinaDiaria(banco(), { hoje: "2026-12-21" });
    const t = consultas.find((c) => /INSERT INTO ApagamentoDoRol \(MembroId, ContaDe\)/.test(c.t));
    expect(t.t).toMatch(/DELETE a FROM ApagamentoDoRol a JOIN MembroReferencia m ON m\.MembroId = a\.MembroId AND m\.Status NOT IN \(N'DESLIGADO', N'FALECIDO'\)/);
    expect(t.t).toMatch(/NOT EXISTS \(SELECT 1 FROM SaidasDoRol s WHERE s\.MembroId = m\.MembroId AND s\.VoltouEm IS NULL\)/);
    expect(t.v).toEqual({ hoje: "2026-12-21" });
    expect(consultas.indexOf(t)).toBeLessThan(consultas.findIndex((c) => /UNION ALL/.test(c.t)));
  });
  test("desligada na tela: só conta quem entraria, sem apagar nada", async () => {
    const pool = banco({ ligado: false, fila: UM, contagem: { Cartas: 4, Etapa1: 3, Etapa2: 1 } });
    expect(await apagamento.rotinaDiaria(pool, { hoje: "2027-02-21" })).toEqual({ ligado: false, entrariam: { cartas: 4, etapa1: 3, etapa2: 1 }, falhas: [] });
    expect(correu(/^\s*(DELETE|UPDATE|INSERT)/m)).toBe(false);
    expect(storage.excluirFoto).not.toHaveBeenCalled();
    expect(consultas.find((c) => /FROM PoliticasRetencao/.test(c.t)).t).toMatch(/Ativo = 1/);
  });
  test("não deu para ler se está ligada: não apaga e diz que falhou", async () => {
    expect(await apagamento.rotinaDiaria(banco({ fila: UM, quebrarEm: /PoliticasRetencao/ }), { hoje: "2026-12-21" })).toEqual({ ligado: false, falhas: ["ligado"] });
    expect(correu(/^\s*(DELETE|UPDATE|INSERT)/m)).toBe(false);
  });
  test("a carta de todos vence; a fila vem do banco com o limite; a foto e os anexos saem depois", async () => {
    const pool = banco({ fila: UM, cartas: 3, saida: { Etapa: 0, Dia: "2025-12-20" }, anexos: [{ AnexoNome: "sug-1" }, { AnexoNome: null }] });
    expect(await apagamento.rotinaDiaria(pool, { hoje: "2026-12-21" })).toEqual({ ligado: true, cartas: 3, etapa1: 0, etapa2: 1, guardas: 0, adiadas: 0, naoApagadas: 0, falhas: [] });
    expect(consultas.find((c) => /UNION ALL/.test(c.t)).t).toMatch(/TOP \(200\)/);
    expect(storage.excluirFoto).toHaveBeenCalledWith(2317);
    expect(storage.excluirDocumento.mock.calls).toEqual([["sug-1"], ["arte-1"]]);
  });
  test("uma pessoa que falha não para as outras nem derruba a rotina: é contada, e a Geral recebe o aviso", async () => {
    const rx = /DELETE FROM VinculosFamiliares/; rx.so = 1;
    const pool = banco({ fila: [{ Origem: "CARTA", Id: 5, MembroId: 1 }, ...UM], quebrarEm: rx });
    const r = await apagamento.rotinaDiaria(pool, { hoje: "2026-12-21" });
    expect(r).toMatchObject({ etapa1: 1, naoApagadas: 1, falhas: [] });
    expect(criarNotificacao).toHaveBeenCalledTimes(1);
    expect(criarNotificacao.mock.calls[0][1]).toMatchObject({ regraChave: "SAIDA_NAO_APAGADA", destinatarioMembroId: 60, referenciaTabela: "MembroReferencia", referenciaId: 1 });
    expect(registrarAuditoria.mock.calls[0][0]).toMatchObject({ tabela: "MembroReferencia", registroId: 1 });
  });
  test("a mesma falha no dia seguinte: o aviso que já existe não se repete na trilha; sem ninguém para avisar, a rotina falha", async () => {
    const rx = /DELETE FROM VinculosFamiliares/;
    criarNotificacao.mockResolvedValueOnce({ criada: false, notificacaoId: 1 });
    expect(await apagamento.rotinaDiaria(banco({ fila: UM, quebrarEm: rx }), { hoje: "2026-12-21" })).toMatchObject({ naoApagadas: 1, falhas: [] });
    expect(registrarAuditoria).not.toHaveBeenCalled();
    resolverDestinatariosPorPermissao.mockResolvedValueOnce([]);
    expect(await apagamento.rotinaDiaria(banco({ fila: UM, quebrarEm: rx }), { hoje: "2026-12-21" })).toMatchObject({ naoApagadas: 1, falhas: ["aviso"] });
  });
  test("a leitura das cartas ou da fila falhou: diz qual, sem derrubar a rotina", async () => {
    expect(await apagamento.rotinaDiaria(banco({ quebrarEm: /ConteudoApagadoEm|UNION ALL/ }), { hoje: "2026-12-21" })).toMatchObject({ falhas: ["cartas", "fila", "guarda"] });
  });
  test("o arquivo que o armazenamento não apagou é pedido de novo no dia seguinte, e a Geral fica sabendo", async () => {
    storage.excluirDocumento.mockResolvedValueOnce(false);
    const pool = banco({ fila: UM, anexos: [{ AnexoNome: "https://conta/documentos/sug-1" }] });
    expect(await apagamento.rotinaDiaria(pool, { hoje: "2026-12-21" })).toMatchObject({ naoApagadas: 1, falhas: [] });
    expect(criarNotificacao).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ regraChave: "SAIDA_NAO_APAGADA", referenciaId: 2317 }));
    expect(registrarAuditoria.mock.calls[0][0]).toMatchObject({ registroId: 2317, dadosDepois: { arquivos: ["sug-1"] } });
    storage.excluirDocumento.mockClear();
    mockEstado.semFila = true;
    expect(await apagamento.rotinaDiaria(pool, { hoje: "2026-12-22" })).toMatchObject({ naoApagadas: 0 });
    expect(storage.excluirDocumento).toHaveBeenCalledWith("https://conta/documentos/sug-1");
    storage.excluirDocumento.mockClear();
    await apagamento.rotinaDiaria(pool, { hoje: "2026-12-23" });
    expect(storage.excluirDocumento).not.toHaveBeenCalled();
  });
  test("o processo caiu depois do banco: o que ficou é pedido na rodada seguinte; a foto nova de quem voltou não se apaga", async () => {
    const pool = banco({ fila: UM, anexos: [{ AnexoNome: "sug-1" }] });
    await apagamento.apagarPessoa(pool, { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" });   // e o processo cai aqui
    expect(storage.excluirDocumento).not.toHaveBeenCalled();
    mockEstado.semFila = true;
    await apagamento.rotinaDiaria(pool, { hoje: "2026-12-22" });
    expect(storage.excluirDocumento).toHaveBeenCalledWith("sug-1");
    await apagamento.rotinaDiaria(banco({ deOntem: [{ Arquivo: "foto", FotoNova: 1 }] }), { hoje: "2026-12-22" });
    expect(storage.excluirFoto).not.toHaveBeenCalled();
    expect(correu(/DELETE FROM ApagamentoArquivos/)).toBe(true);
    await apagamento.rotinaDiaria(banco({ deOntem: [{ Arquivo: "foto" }] }), { hoje: "2026-12-22" });
    expect(storage.excluirFoto).toHaveBeenCalledWith(2317);
  });
  test("com 1 ano, os valores saem das linhas da trilha da pessoa, antes de o ato entrar nela; com 30 dias, não", async () => {
    await apagamento.apagarPessoa(banco({ trilha: [41, 42] }), { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" });
    expect(correu(/UPDATE a SET DadosAntes = NULL/)).toBe(false);
    registrarAuditoriaNaTransacao.mockImplementationOnce(async () => { expect(correu(/UPDATE a SET DadosAntes = NULL/)).toBe(true); });
    await apagamento.apagarPessoa(banco({ trilha: [41, 42], saida: { Etapa: 1, Dia: "2025-12-20" } }), { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" });
    const c = consultas.find((x) => /UPDATE a SET DadosAntes = NULL/.test(x.t));
    expect(JSON.parse(c.v.ids)).toEqual([41, 42]);
    expect(c.t).not.toMatch(/HashRegistro/);
  });
  test("a foto que não saiu também vai para a trilha", async () => {
    storage.excluirFoto.mockResolvedValueOnce(false);
    const r = await apagamento.rotinaDiaria(banco({ fila: UM, saida: { Etapa: 1, Dia: "2025-12-20" } }), { hoje: "2026-12-21" });
    expect(r).toMatchObject({ etapa2: 1, naoApagadas: 1, falhas: [] });
    expect(registrarAuditoria.mock.calls[0][0].dadosDepois).toEqual({ arquivos: ["membro-2317"] });
  });
  test("a saída que ficou aberta em quem está no rol (a volta do código antigo) se fecha antes da conta", async () => {
    await apagamento.rotinaDiaria(banco(), { hoje: "2026-12-21" });
    const c = consultas.find((x) => /INSERT INTO ApagamentoDoRol \(MembroId, ContaDe\)/.test(x.t));
    expect(c.t).toMatch(/UPDATE s SET VoltouEm = @hoje FROM SaidasDoRol s[^;]*NOT IN \(N'DESLIGADO', N'FALECIDO'\)[^;]*s\.DiaSaida < @hoje;/);
    expect(c.t).toMatch(/UPDATE p SET VoltouEm = @hoje FROM ProcedimentosAbandono p/);
  });
  test("acabou o tempo do dia: o resto fica para amanhã", async () => {
    expect(await apagamento.rotinaDiaria(banco({ fila: UM }), { hoje: "2026-12-21", orcamentoMs: -1 })).toMatchObject({ etapa1: 0, adiadas: 1 });
  });
});

test("nenhuma tabela aparece em duas decisões", () => {
  const todas = Object.values(apagamento.TABELAS).flat();
  expect(todas.filter((t, i) => todas.indexOf(t) !== i)).toEqual([]);
});
