// shared/voltaRol.js (FASE 10, Membros, missão B, r29-volta e r31-volta) — a volta ao rol de quem saiu: quem o sistema reconhece, com que situação a pessoa volta e
// o que a tela mostra. A transação é provada contra o SQL Server de verdade em tools/e2e-localdb/e2e-113-volta-e-apagamento.js.
jest.mock("../db", () => ({ getPool: async () => ({}), sql: new Proxy({}, { get: () => () => undefined }) }));
const volta = require("../voltaRol");

const base = { Situacao: "CORRECAO", MembroIdRepetido: 2317, RepetidoStatus: "DESLIGADO", Pendencias: "NOME_REPETIDO", DataNascimento: "1978-04-02", RepetidoNascimento: "1978-04-02" };

describe("quem o sistema reconhece na fila", () => {
  test("a ficha fora do rol com o mesmo nome e o mesmo nascimento, ou com o mesmo CPF", () => {
    expect(volta.reconhece(base)).toBe(true);
    expect(volta.reconhece({ ...base, Pendencias: "CPF_REPETIDO", RepetidoNascimento: null })).toBe(true);
  });
  test("depois de 1 ano só o nome ficou: o mesmo nome basta para perguntar; sem o apagamento, a ficha sem nascimento não", () => {
    const apagada = { ...base, RepetidoNascimento: null, RepetidoApagado: 1 };
    expect(volta.reconhece(apagada)).toBe(true);
    expect(volta.reconhece({ ...apagada, RepetidoApagado: 0 })).toBe(false);
    expect(volta.reconhece({ ...apagada, Pendencias: "EMAIL_REPETIDO" })).toBe(false);
    expect(volta.reconhece({ ...apagada, RepetidoStatus: "FALECIDO" })).toBe(false);
  });
  test("não reconhece o homônimo, o e-mail da família, quem está no rol, quem faleceu e o já resolvido", () => {
    expect(volta.reconhece({ ...base, RepetidoNascimento: "1999-01-01" })).toBe(false);
    expect(volta.reconhece({ ...base, RepetidoNascimento: null, DataNascimento: null })).toBe(false);
    expect(volta.reconhece({ ...base, Pendencias: "EMAIL_REPETIDO" })).toBe(false);
    expect(volta.reconhece({ ...base, RepetidoStatus: "ATIVO" })).toBe(false);
    expect(volta.reconhece({ ...base, RepetidoStatus: "FALECIDO" })).toBe(false);
    expect(volta.reconhece({ ...base, Situacao: "ACEITO" })).toBe(false);
    expect(volta.reconhece({ ...base, MembroIdRepetido: null })).toBe(false);
  });
});

describe("a situação de quem volta", () => {
  test("com o batismo na ficha, em comunhão; sem ele, congregado; depois de 1 ano, a completar", () => {
    expect(volta.situacaoDaVolta({ dataBatismo: "1994-08-10", etapa: 0 })).toBe("EM_COMUNHAO");
    expect(volta.situacaoDaVolta({ dataBatismo: null, etapa: 1 })).toBe("CONGREGADO");
    // depois de 1 ano o batismo também saiu: a secretaria completa a ficha
    expect(volta.situacaoDaVolta({ dataBatismo: null, etapa: 2 })).toBe("ARROLAMENTO");
  });
});

describe("o que a tela mostra", () => {
  const pre = { preCadastroId: 9, versao: "77", origem: "SITE", congregacao: "Vila Nova", criadoEm: "2026-12-05T12:00:00Z", telefone: "91988880000", email: null, sexo: "M", estadoCivil: null };
  const ficha = { membroId: 2317, nome: "Carlos Moreira", sexo: "M", nascimento: "1978-04-02", dataSaida: "2026-11-25", motivoSaida: "CARTA_MUDANCA", dataBatismo: "1994-08-10" };
  test("dentro dos 30 dias: a ficha inteira, os cargos que não voltam e os filhos", () => {
    const v = volta.montarVolta({ pre, ficha, saida: { saidaId: 1, dia: "2026-11-25", etapa: 0 }, cargos: ["Tesoureiro (Vila Nova)"], filhos: [{ membroId: 30641, nome: "Beatriz Moreira", sexo: "F", nascimento: "2014-02-01" }], hoje: "2026-12-05" });
    expect(v).toMatchObject({ dias: 10, etapa: 0, inteira: true, como: "com carta", entrada: "2026-12-05", situacao: "EM_COMUNHAO", cargos: ["Tesoureiro (Vila Nova)"], vieram: ["Telefone"] });
    expect(v.pessoa).toEqual({ membroId: 2317, nome: "Carlos Moreira", sexo: "M", idade: 48, saiuEm: "2026-11-25" });
    expect(v.filhos).toEqual([{ membroId: 30641, nome: "Beatriz Moreira", sexo: "F", idade: 12, situacao: "congregada" }]);
  });
  test("depois de 1 ano: só o nome e a matrícula; o nascimento e o CPF vêm do cadastro de agora", () => {
    const v = volta.montarVolta({ pre: { ...pre, nascimento: "1978-04-02", temCpf: true }, ficha: { membroId: 2317, nome: "Carlos Moreira", sexo: null, nascimento: null, dataSaida: null, motivoSaida: null, dataBatismo: null },
      saida: { saidaId: null, dia: null, etapa: 2 }, cargos: [], filhos: [], hoje: "2026-12-05" });
    expect(v).toMatchObject({ etapa: 2, inteira: false, cargos: [], filhos: [], situacao: "ARROLAMENTO", dias: null, como: null, vieram: ["Nascimento", "CPF", "Telefone"] });
    expect(v.pessoa).toEqual({ membroId: 2317, nome: "Carlos Moreira", sexo: null, idade: null, saiuEm: null });
  });
  test("a saída antiga, sem a carta nova: diz só que saiu; o abandono diz por abandono", () => {
    expect(volta.montarVolta({ pre, ficha: { ...ficha, motivoSaida: "DESLIGAMENTO" }, saida: null, cargos: [], filhos: [], hoje: "2026-12-05" })).toMatchObject({ como: null, etapa: 0, inteira: true });
    expect(volta.montarVolta({ pre, ficha: { ...ficha, motivoSaida: "ABANDONO_MATERIAL" }, saida: null, cargos: [], filhos: [], hoje: "2026-12-05" })).toMatchObject({ como: "por abandono" });
  });
});

describe("a volta fecha a saída aberta", () => {
  test("a carta e o abandono aprovado, numa ida só, com o dia nunca antes da saída", async () => {
    const pedidos = [];
    const executor = { request: () => { const p = { valores: {}, input(k, _t, v) { this.valores[k] = v; return this; }, async query(t) { pedidos.push({ t, v: this.valores }); return { recordset: [] }; } }; return p; } };
    await volta.fecharSaidas(executor, 2317, "2026-12-05");
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].v).toEqual({ m: 2317, dia: "2026-12-05" });
    expect(pedidos[0].t).toMatch(/UPDATE SaidasDoRol SET VoltouEm[\s\S]*VoltouEm IS NULL/);
    expect(pedidos[0].t).toMatch(/UPDATE ProcedimentosAbandono SET VoltouEm[\s\S]*HOMOLOGADO/);
    expect(pedidos[0].t).toMatch(/DELETE FROM ApagamentoDoRol WHERE MembroId = @m/);   // sai da fila do apagamento
  });
});
