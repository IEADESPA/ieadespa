// shared/abandono.js (#78, fatia 4; r29-abandono e r31-abandono) — a regra pura: onde está cada caso, o prazo da pessoa, quem confere e o registro da reunião.
const R = require("../abandono");
const HOJE = "2026-12-23";
const linha = (x) => ({ ProcedimentoId: 5, MembroId: 40, Nome: "Neide Costa", Status: "NOTIFICADO", StatusMembro: "ATIVO", SituacaoMembro: "SEM_COMUNHAO", DataAfastamento: "2026-04-02",
  DataNotificacao: "2026-12-01", AbertoEm: "2026-12-01", DataEdital: null, PrazoDias: 15, AbertoPor: 50, PedidoPor: "Sandra Reis", PedidoOnde: "secretaria de Cidade Jardim", ...x });
const caso = (x) => R.montarCaso(linha(x), HOJE);

describe("onde está o caso", () => {
  test("os 15 dias: o último dia ainda é da pessoa; no seguinte, a Geral confere", () => {
    expect(caso({ DataNotificacao: "2026-12-08", AbertoEm: "2026-12-08" })).toMatchObject({ onde: "PRAZO", prazoAte: HOJE });
    expect(caso({ DataNotificacao: "2026-12-07", AbertoEm: "2026-12-07" })).toMatchObject({ onde: "GERAL", prazoAte: "2026-12-22" });
  });
  test("o prazo conta do último marco (o edital publicado depois do aviso)", () => {
    expect(caso({ DataEdital: "2026-12-10" })).toMatchObject({ onde: "PRAZO", prazoAte: "2026-12-25" });
  });
  test("a Câmara, o aprovado com o recurso de 30 dias, e os que terminaram sem perda", () => {
    expect(caso({ Status: "CONFERIDO" }).onde).toBe("CAMARA");
    expect(caso({ Status: "HOMOLOGADO", DataHomologacao: "2026-12-02", AtaNumero: "47" })).toMatchObject({ onde: "APROVADO", reuniao: "2026-12-02", ata: "47", recursoAte: "2027-01-01" });
    for (const s of ["DEVOLVIDO", "NAO_APROVADO", "ARQUIVADO"]) expect(caso({ Status: s }).onde).toBe(s);
    // o recurso conta da ciência da pessoa (Estatuto, art. 11, § 3º, IV), não do dia da reunião
    expect(caso({ Status: "HOMOLOGADO", DataHomologacao: "2026-11-18", CienciaEm: "2026-12-23", AtaNumero: "47" })).toMatchObject({ reuniao: "2026-11-18", cienciaEm: "2026-12-23", recursoAte: "2027-01-22" });
    expect(caso({ Status: "NAO_APROVADO", EncerradoEm: "2026-12-02", AtaNumero: "47" })).toMatchObject({ reuniao: "2026-12-02", recursoAte: null });
  });
  test("os dias sem comunhão contam até hoje, ou até o fim do caso", () => {
    expect(caso().diasSemComunhao).toBe(265);
    expect(caso({ Status: "HOMOLOGADO", DataHomologacao: "2026-12-02" }).diasSemComunhao).toBe(244);
    expect(caso({ DataAfastamento: null }).diasSemComunhao).toBeNull();
  });
  test("os cargos da saída lidos do JSON; texto estragado não derruba", () => {
    expect(caso({ CargosNaSaida: "[\"Recepção\"]" }).cargos).toEqual(["Recepção"]);
    expect(caso({ CargosNaSaida: "{" }).cargos).toEqual([]);
  });
});

describe("a conferência da Geral", () => {
  test("quem pediu não confere; antes do fim do prazo ninguém confere; quem voltou à comunhão não vai à Câmara", () => {
    const vencido = { DataNotificacao: "2026-12-01", AbertoEm: "2026-12-01" };
    expect(R.recusaDaConferencia(caso(vencido), 60)).toBeNull();
    expect(R.recusaDaConferencia(caso(vencido), 50)).toMatch(/Quem pediu não confere/);
    expect(R.recusaDaConferencia(caso(vencido), 40)).toMatch(/o próprio caso/);
    expect(R.recusaDaConferencia(caso({ DataNotificacao: "2026-12-20", AbertoEm: "2026-12-20" }), 60)).toMatch(/até 04\/01\/2027/);
    expect(R.recusaDaConferencia(caso({ ...vencido, SituacaoMembro: "EM_COMUNHAO" }), 60)).toMatch(/voltou à comunhão/);
    expect(R.recusaDaConferencia(caso({ ...vencido, Tipo: "DIGITAL", SituacaoMembro: "EM_COMUNHAO" }), 60)).toBeNull();
    expect(R.recusaDaConferencia(caso({ ...vencido, Status: "CONFERIDO" }), 60)).toMatch(/já mudou/);
    expect(R.recusaDaConferencia(caso({ ...vencido, StatusMembro: "DESLIGADO" }), 60)).toMatch(/já saiu do rol/);
  });
});

describe("o registro da reunião", () => {
  const corpo = (x) => ({ data: "2026-12-22", ata: "47", casos: [{ id: 1, resultado: "APROVADO" }, { id: 2, resultado: "OUTRA" }], ...x });
  test("a data, a ata e o resultado de cada caso", () => {
    expect(R.validarReuniao(corpo(), HOJE)).toEqual({ ok: true, data: "2026-12-22", ata: "47", casos: [{ id: 1, resultado: "APROVADO" }] });
    expect(R.validarReuniao(corpo({ ata: " 47/2026 " }), HOJE).ata).toBe("47/2026");
  });
  test("recusa a data futura ou que não existe, a ata em branco ou com lixo, e a lista estragada", () => {
    for (const x of [{ data: "2026-12-24" }, { data: "2026-02-31" }, { data: null }, { ata: "" }, { ata: "  " }, { ata: 47 }, { ata: "<b>47</b>" }, { ata: "1".repeat(21) },
      { casos: [] }, { casos: "x" }, { casos: [{ id: 1, resultado: "OUTRA" }] }, { casos: [{ id: 1, resultado: "SIM" }] }, { casos: [{ id: "1 OR 1", resultado: "APROVADO" }] },
      { casos: [{ id: 1, resultado: "APROVADO" }, { id: 1, resultado: "NAO_APROVADO" }] }, { casos: [null] }]) {
      expect([x, R.validarReuniao(corpo(x), HOJE).ok]).toEqual([x, false]);
    }
    expect(R.validarReuniao(null, HOJE).ok).toBe(false);
  });
  test("a reunião não vem antes da conferência, e só decide quem está esperando a Câmara", () => {
    const c = caso({ Status: "CONFERIDO", ConferidoEm: "2026-12-18" });
    expect(R.recusaDoResultado(c, { resultado: "APROVADO" }, "2026-12-18")).toBeNull();
    expect(R.recusaDoResultado(c, { resultado: "APROVADO" }, "2026-12-17")).toMatch(/18\/12\/2026/);
    expect(R.recusaDoResultado(c, { resultado: "NAO_APROVADO" }, HOJE, 40)).toMatch(/o próprio caso/);
    expect(R.recusaDoResultado(caso({ Status: "ARQUIVADO" }), { resultado: "APROVADO" }, HOJE)).toMatch(/Neide Costa/);
    const voltou = caso({ Status: "CONFERIDO", ConferidoEm: "2026-12-18", SituacaoMembro: "EM_COMUNHAO" });
    expect(R.recusaDoResultado(voltou, { resultado: "APROVADO" }, HOJE)).toMatch(/voltou à comunhão/);
    expect(R.recusaDoResultado(voltou, { resultado: "NAO_APROVADO" }, HOJE)).toBeNull();
  });
});
