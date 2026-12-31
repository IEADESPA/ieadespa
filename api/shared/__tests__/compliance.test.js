// Testes da recertificação generalizada (vB.9) — achado real corrigido: o
// `EXISTS` antigo checava só MembroId (não Permissao), então alguém com 2
// permissões só ganhava recertificação pendente pra 1 delas.
const { criarPoolFalso, sqlFalso } = require("./testUtils");
const compliance = require("../compliance");
const { HOJE_BRASILIA_SQL } = require("../dataBrasilia");
const { DETECTORES } = require("../notificacaoDetectores");

describe("gerarRecertificacoesTodasPermissoes", () => {
  test("cria uma recertificação PENDENTE por permissão, não uma só por membro", async () => {
    const { pool, chamadas } = criarPoolFalso([
      [{ PeriodicidadeRecertificacaoMeses: 3 }], // parametrosCompliance
      [{ membroId: 1, papelId: 10, permissoesStr: "financeiro,pessoas" }], // alvos
      [], // existe? financeiro -> não
      [], // insert financeiro
      [], // existe? pessoas -> não
      []  // insert pessoas
    ]);
    const criados = await compliance.gerarRecertificacoesTodasPermissoes(pool, sqlFalso);
    expect(criados).toBe(2);
    expect(chamadas).toHaveLength(6);
  });

  test("não duplica quando já existe PENDENTE pra aquela permissão específica", async () => {
    const { pool, chamadas } = criarPoolFalso([
      [{ PeriodicidadeRecertificacaoMeses: 3 }],
      [{ membroId: 1, papelId: 10, permissoesStr: "financeiro,pessoas" }],
      [{ x: 1 }], // já existe PENDENTE pra financeiro
      [], // não existe pra pessoas
      []  // insert só de pessoas
    ]);
    const criados = await compliance.gerarRecertificacoesTodasPermissoes(pool, sqlFalso);
    expect(criados).toBe(1);
    expect(chamadas).toHaveLength(5);
  });

  // #161: o prazo conta do dia de Belém; #352: em meses de calendário (12 meses = 1 ano certo, não 360 dias).
  test("o prazo é a periodicidade em meses de calendário, a contar do dia de Belém", async () => {
    const { pool, chamadas } = criarPoolFalso([[{ PeriodicidadeRecertificacaoMeses: 12 }], [{ membroId: 1, papelId: 10, permissoesStr: "pessoas" }], [], []]);
    await compliance.gerarRecertificacoesTodasPermissoes(pool, sqlFalso);
    expect(chamadas[3].inputs.meses).toBe(12);
    expect(chamadas[3].sql).toContain(`DATEADD(MONTH, @meses, ${HOJE_BRASILIA_SQL})`);
  });

  test("sem o parâmetro gravado, a revisão é de 12 meses", async () => {
    const { pool, chamadas } = criarPoolFalso([[], [{ membroId: 1, papelId: 10, permissoesStr: "pessoas" }], [], []]);
    await compliance.gerarRecertificacoesTodasPermissoes(pool, sqlFalso);
    expect(chamadas[3].inputs.meses).toBe(12);
  });
});

// #352 (31/12/2026): o prazo da revisão só avisa. O aviso sai 2 meses antes (aos 10 dos 12 meses), um por mês e por pessoa, até alguém confirmar.
describe("detectarRevisaoDeAcesso", () => {
  const HOJE = "2027-11-02";
  test("um aviso por pessoa, à própria pessoa, com quantas permissões e o dia da revisão; a chave é o mês", async () => {
    const { pool, chamadas } = criarPoolFalso([[{ membroId: 7, email: "a@exemplo.test", quantas: 3, prazo: "2027-12-31" }]]);
    const fatos = await compliance.detectarRevisaoDeAcesso(pool, HOJE);
    expect(chamadas[0].inputs.hoje).toBe(HOJE);
    expect(fatos).toHaveLength(1);
    expect(fatos[0]).toMatchObject({ referenciaId: 202711, destinatarios: [{ membroId: 7, email: "a@exemplo.test" }] });
    expect(fatos[0].fatoGerador).toMatch(/3 permissões/);
    expect(fatos[0].fatoGerador).toMatch(/31\/12\/2027/);
    expect(fatos[0].fatoGerador).toMatch(/não tira o acesso/);
  });

  test("só a revisão pendente, a 2 meses do prazo, de quem está ativo e tem o acesso avulso em vigor com aquela permissão", async () => {
    const { pool, chamadas } = criarPoolFalso([[]]);
    expect(await compliance.detectarRevisaoDeAcesso(pool, HOJE)).toEqual([]);
    const texto = chamadas[0].sql;
    expect(texto).toMatch(/r\.Status = 'PENDENTE' AND r\.Prazo <= DATEADD\(MONTH, 2, @hoje\)/);
    expect(texto).toMatch(/m\.Status = 'ATIVO'/);
    expect(texto).toMatch(/FROM Lideranca l JOIN Papeis p/);
    expect(texto).toMatch(/l\.AtivoAte IS NULL OR l\.AtivoAte >= @hoje/);
  });

  test("a regra do aviso tem o detector na rodada diária", () => {
    expect(DETECTORES.REVISAO_DE_ACESSO.tabela).toBe("RecertificacoesAcesso");
  });
});

describe("permissoesComRecertificacaoExpirada", () => {
  test("devolve só as permissões cuja recertificação MAIS RECENTE está EXPIRADA", async () => {
    const { pool } = criarPoolFalso([[{ Permissao: "financeiro" }]]);
    const expiradas = await compliance.permissoesComRecertificacaoExpirada(pool, sqlFalso, 1);
    expect(expiradas).toEqual(["financeiro"]);
  });

  test("sem nenhuma expirada, devolve vazio", async () => {
    const { pool } = criarPoolFalso([[]]);
    const expiradas = await compliance.permissoesComRecertificacaoExpirada(pool, sqlFalso, 1);
    expect(expiradas).toEqual([]);
  });
});
