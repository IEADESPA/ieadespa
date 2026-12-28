// FASE 10, módulo 3 (Estrutura), fatia 7 — o PAINEL DA ESTRUTURA (r32-painel, aprovado sem mudança; o texto da virada mudou na r33): o que está
// desatualizado em cada nível (o cargo vago, o cargo vencendo, o dado velho e o termo de posse pendente), o "Precisa de você" com o "Preencher ›" /
// "Pôr ›" só para quem põe aquele cargo, a virada do ano, a lista da área e a das áreas. As regras puras (shared/estruturaPainel.js); a consulta e a
// rota ficam no e2e-402 (tools/e2e-localdb) e no estruturaRota.test.js.
const { montarPainel, faltamAteAVirada } = require("../estruturaPainel");

const CARGOS = {
  CONGREGACAO: [
    { cargoId: 1, nome: "Dirigente", posicoes: 1, ordem: 10, cobrado: true },
    { cargoId: 2, nome: "Vice-dirigente", posicoes: 1, ordem: 20, cobrado: true },
    { cargoId: 3, nome: "Secretário", posicoes: 2, ordem: 30, cobrado: true },
    { cargoId: 4, nome: "Tesoureiro", posicoes: 2, ordem: 40, cobrado: true }
  ],
  AREA: [
    { cargoId: 11, nome: "Pastor de área", posicoes: 1, ordem: 10, cobrado: true },
    { cargoId: 12, nome: "Secretário da área", posicoes: 1, ordem: 20, cobrado: true },
    { cargoId: 13, nome: "Tesoureiro da área", posicoes: 1, ordem: 30, cobrado: true }
  ],
  GERAL: [
    { cargoId: 21, nome: "Presidente", posicoes: 1, ordem: 10, cobrado: true },
    { cargoId: 22, nome: "Secretário Geral", posicoes: 1, ordem: 20, cobrado: true },
    { cargoId: 23, nome: "Tesoureiro Geral", posicoes: 1, ordem: 30, cobrado: true }
  ]
};
const HOJE = "2026-12-02";
let seq = 0;
const m = (escopoTipo, escopoId, cargoId, posicao, nome, extra = {}) => ({ mandatoId: ++seq, escopoTipo, escopoId, cargoId, posicao, membroId: 1000 + seq, nome,
  cargoMinisterial: null, inicio: "2026-01-05", fim: "2026-12-31", encerradoEm: null, motivo: null, ...extra });

// Vila Nova (nº 7) como no desenho: a diretoria de 2026, o 1º tesoureiro vago desde 25/11 (o Carlos saiu), os cultos conferidos em 14/05
const VN = { id: 2, nome: "Vila Nova", numero: 7, areaId: 5, areaNome: "Área 2", conferidoEm: "2026-05-14" };
const mandatosVN = () => [
  m("CONGREGACAO", 2, 1, 1, "Abel Nogueira", { cargoMinisterial: "PASTOR" }),
  m("CONGREGACAO", 2, 2, 1, "Ivan Castro", { cargoMinisterial: "PRESBITERO" }),
  m("CONGREGACAO", 2, 3, 1, "Débora Lima"),
  m("CONGREGACAO", 2, 3, 2, "Paulo Mendes"),
  m("CONGREGACAO", 2, 4, 1, "Carlos Souza", { encerradoEm: "2026-11-25", motivo: "SAIDA_DO_ROL" }),
  m("CONGREGACAO", 2, 4, 2, "Sueli Rocha")
];
const LOCAL_VN = [{ nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] }];

describe("o painel do dirigente (local)", () => {
  const p = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: mandatosVN(), congregacoes: [VN], areas: [] });

  test("o título e os números: 1 cargo vago, 5 vencem em 31/12, 0 termos pendentes, 1 dado para conferir", () => {
    expect(p.nivel).toBe("local");
    expect(p.onde).toBe("em Vila Nova");
    expect(p.numeros).toEqual({ vagos: 1, semDirigente: 0, termos: 0, paraConferir: 1, vencem: 5, renovados: null, comGente: { feitos: 5, total: 6 } });
  });

  test("Precisa de você: o cargo vago, a virada do ano (dezembro) e os cultos para conferir, nesta ordem", () => {
    expect(p.precisa.map((x) => x.titulo)).toEqual(["1º tesoureiro vago", "A virada do ano", "Cultos e pontos de culto"]);
    const [vago, virada, conferir] = p.precisa;
    // F6e (r36-vago): o cargo que acabou por causa diz isso, sem a causa ("o cargo do Carlos Souza acabou"); o que venceu continua "o Carlos saiu"
    expect(vago).toMatchObject({ icone: "maleta", tom: "verm", sub: "desde 25/11 · o cargo do Carlos Souza acabou", meu: true });
    // F6e (r36-vago): o 1º vago com a 2ª no cargo se resolve com o "Resolver ›" (a 2ª passa a 1ª; depois, o novo 2º): shared/__tests__/estruturaVago.test.js
    expect(vago.acao).toEqual({ rotulo: "Resolver", tela: "resolver", chave: "vago:C:2:4:1" });
    // a r33: "A diretoria de 2027 · Montar" virou "A virada do ano: em janeiro, você cadastra a diretoria de 2027" (sem o Montar)
    expect(virada).toMatchObject({ icone: "calendario", tom: "ouro", sub: "em janeiro, você cadastra a diretoria de 2027", acao: null, meu: true,
      etiqueta: { texto: "faltam 29 dias", tom: "ouro" } });
    expect(conferir.acao).toEqual({ rotulo: "Conferir", tela: "cultos", congregacaoId: 2 });
    expect(conferir).toMatchObject({ icone: "relogio", tom: "ouro", sub: "conferidos em 14/05 · passou dos 6 meses", meu: true,
      acao: { rotulo: "Conferir", tela: "cultos", congregacaoId: 2 } });
  });

  test("a virada do ano (o cartão da direita): quem vence em 31/12 e o que perde, sem falar em \"quem continua\" (r33)", () => {
    expect(p.virada.ano).toBe(2027);
    expect(p.virada.faltam).toBe("faltam 29 dias");
    expect(p.virada.vencem).toEqual([
      { nome: "Pr. Abel Nogueira", sub: "Dirigente · se não estiver em 2027, perde o cargo de dirigente" },
      { nome: "Pb. Ivan Castro", sub: "Vice-dirigente · se não estiver em 2027, perde o cargo de vice-dirigente" },
      { nome: "Débora Lima", sub: "1º secretário · se não estiver em 2027, perde a secretaria de Vila Nova" },
      { nome: "Paulo Mendes", sub: "2º secretário · se não estiver em 2027, perde a secretaria de Vila Nova" },
      { nome: "Sueli Rocha", sub: "2º tesoureiro · se não estiver em 2027, perde a tesouraria de Vila Nova" }
    ]);
    expect(p.virada.nota).toBe("O dirigente, a Geral renova em dezembro. A diretoria de 2027, você cadastra em janeiro, um cargo por vez.");
    expect(p.congregacoes).toBeNull();
    expect(p.areas).toBeNull();
  });

  test("fora de dezembro: a virada sai do Precisa de você, mas o cartão continua (com os dias que faltam)", () => {
    const q = montarPainel({ nivel: "local", hoje: "2026-11-20", concessoes: LOCAL_VN, cargos: CARGOS, mandatos: mandatosVN(), congregacoes: [VN], areas: [] });
    expect(q.precisa.map((x) => x.titulo)).toEqual(["1º tesoureiro vago", "Cultos e pontos de culto"]);
    expect(q.virada.faltam).toBe("faltam 41 dias");
  });

  test("o dirigente renovado para o ano que vem (a mesma pessoa no mesmo cargo): a linha diz isso", () => {
    const base = mandatosVN();
    const ms = base.concat([m("CONGREGACAO", 2, 1, 1, "Abel Nogueira", { membroId: base[0].membroId, cargoMinisterial: "PASTOR", inicio: "2027-01-01", fim: "2027-12-31" })]);
    const q = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: ms, congregacoes: [VN], areas: [] });
    expect(q.virada.vencem[0]).toEqual({ nome: "Pr. Abel Nogueira", sub: "Dirigente · renovado para 2027" });
    expect(q.numeros.vagos).toBe(1);   // o mandato do ano que vem não preenche o vago de hoje
  });

  test("o dirigente vago, o local não põe: aparece só em \"Tudo do meu nível\" (meu = false), sem o botão, dizendo quem põe", () => {
    const ms = mandatosVN().filter((x) => x.cargoId !== 1).concat([m("CONGREGACAO", 2, 1, 1, "Abel Nogueira", { encerradoEm: "2026-11-02", motivo: "CANDIDATURA" })]);
    const q = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: ms, congregacoes: [VN], areas: [] });
    const d = q.precisa.find((x) => x.titulo === "Dirigente vago");
    expect(d).toMatchObject({ icone: "igreja", tom: "verm", sub: "desde 02/11 · o pastor de área ou a Geral põe", meu: false, acao: null });
    expect(q.numeros).toMatchObject({ vagos: 2, semDirigente: 1 });
  });

  test("os cultos nunca conferidos e os conferidos há menos de 6 meses", () => {
    const nunca = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: mandatosVN(), congregacoes: [{ ...VN, conferidoEm: null }], areas: [] });
    expect(nunca.precisa.find((x) => x.icone === "relogio").sub).toBe("ainda não conferidos");
    const emDia = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: mandatosVN(), congregacoes: [{ ...VN, conferidoEm: "2026-08-01" }], areas: [] });
    expect(emDia.precisa.some((x) => x.icone === "relogio")).toBe(false);
    expect(emDia.numeros.paraConferir).toBe(0);
  });

  test("o vago de antes deste ano mostra o ano; o que nunca teve ninguém diz isso", () => {
    const ms = mandatosVN().filter((x) => !(x.cargoId === 4 && x.posicao === 1))
      .concat([m("CONGREGACAO", 2, 4, 1, "Carlos Souza", { inicio: "2025-01-05", fim: "2025-12-31", encerradoEm: "2025-11-25", motivo: "SAIDA_DO_ROL" })]);
    const q = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: ms, congregacoes: [VN], areas: [] });
    expect(q.precisa[0].sub).toBe("desde 25/11/2025 · o cargo do Carlos Souza acabou");
    const sem = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: mandatosVN().filter((x) => x.cargoId !== 2), congregacoes: [VN], areas: [] });
    expect(sem.precisa.find((x) => x.titulo === "Vice-dirigente vago").sub).toBe("ninguém no cargo ainda");
  });

  test("a pessoa de duas congregações: \"nas suas 2 congregações\" e o nome da congregação em cada aviso", () => {
    const outra = { id: 3, nome: "Betel", numero: 27, areaId: 5, areaNome: "Área 2", conferidoEm: "2026-10-01" };
    const conc = [{ nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova", "Betel"] }];
    const q = montarPainel({ nivel: "local", hoje: HOJE, concessoes: conc, cargos: CARGOS, mandatos: mandatosVN(), congregacoes: [VN, outra], areas: [] });
    expect(q.onde).toBe("nas suas 2 congregações");
    expect(q.precisa.find((x) => x.titulo === "1º tesoureiro vago").sub).toBe("Vila Nova · desde 25/11 · o cargo do Carlos Souza acabou");
    expect(q.precisa.find((x) => x.titulo === "Dirigente vago").sub).toBe("Betel · o pastor de área ou a Geral põe");
  });
});

// a Área 2: Vila Nova (1 vago, cultos há 6 meses), Monte Sião (sem dirigente desde 02/11 e o 2º secretário vago), Betel (os 2 tesoureiros vagos desde
// 03/11), Nova Esperança (cultos há 8 meses), Bela Vista (em dia); a diretoria da área com o tesoureiro vago desde 16/11 (a Sílvia saiu)
const MS = { id: 4, nome: "Monte Sião", numero: 12, areaId: 5, areaNome: "Área 2", conferidoEm: "2026-09-10" };
const BT = { id: 6, nome: "Betel", numero: 27, areaId: 5, areaNome: "Área 2", conferidoEm: "2026-09-01" };
const NE = { id: 7, nome: "Nova Esperança", numero: 21, areaId: 5, areaNome: "Área 2", conferidoEm: "2026-03-20" };
const BV = { id: 8, nome: "Bela Vista", numero: 15, areaId: 5, areaNome: "Área 2", conferidoEm: "2026-08-20" };
const cheia = (id, menos = []) => [[1, 1], [2, 1], [3, 1], [3, 2], [4, 1], [4, 2]].filter(([c, p]) => !menos.some(([x, y]) => x === c && y === p))
  .map(([c, p]) => m("CONGREGACAO", id, c, p, `Pessoa ${id}-${c}-${p}`));
const mandatosArea = () => [
  ...mandatosVN(),
  ...cheia(4, [[1, 1], [3, 2]]), m("CONGREGACAO", 4, 1, 1, "Jairo Matos", { encerradoEm: "2026-11-02", motivo: "CANDIDATURA" }),
  ...cheia(6, [[4, 1], [4, 2]]), m("CONGREGACAO", 6, 4, 1, "Rita Paz", { encerradoEm: "2026-11-03", motivo: "TROCA" }), m("CONGREGACAO", 6, 4, 2, "Lia Paz", { encerradoEm: "2026-11-03", motivo: "TROCA" }),
  ...cheia(7), ...cheia(8),
  m("AREA", 5, 11, 1, "Davi Teixeira", { cargoMinisterial: "PASTOR" }), m("AREA", 5, 12, 1, "Elias Prado"),
  m("AREA", 5, 13, 1, "Sílvia Moraes", { encerradoEm: "2026-11-16", motivo: "TROCA" })
];
const AREA2 = [{ nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião", "Betel", "Nova Esperança", "Bela Vista"] }];

describe("o painel do pastor de área", () => {
  const p = montarPainel({ nivel: "area", hoje: HOJE, concessoes: AREA2, cargos: CARGOS, mandatos: mandatosArea(), congregacoes: [VN, MS, BT, NE, BV], areas: [{ id: 5, nome: "Área 2" }] });

  test("os números: os vagos das congregações e da diretoria da área, 1 sem dirigente, 0 termos, 2 para conferir", () => {
    expect(p.onde).toBe("na Área 2");
    expect(p.numeros).toMatchObject({ vagos: 1 + 2 + 2 + 1, semDirigente: 1, termos: 0, paraConferir: 2, renovados: null });
  });

  test("Precisa de você: o dirigente que falta (você ou a Geral), a diretoria da área e a virada da área", () => {
    expect(p.precisa.map((x) => x.titulo)).toEqual(["Dirigente de Monte Sião", "Tesoureiro da Área 2", "A virada do ano"]);
    expect(p.precisa[0]).toMatchObject({ icone: "igreja", tom: "verm", sub: "desde 02/11 · você ou a Geral", meu: true });
    expect(p.precisa[0].acao).toEqual({ rotulo: "Pôr", tela: "preencher",
      alvo: { cargoId: 1, posicao: 1, lugarTipo: "CONGREGACAO", lugarId: 4, rotulo: "Dirigente", lugarNome: "Monte Sião", vagoDesde: "2026-11-02" } });
    expect(p.precisa[1]).toMatchObject({ icone: "maleta", tom: "verm", sub: "vago desde 16/11", meu: true });
    expect(p.precisa[1].acao.alvo).toEqual({ cargoId: 13, posicao: 1, lugarTipo: "AREA", lugarId: 5, rotulo: "Tesoureiro da área", lugarNome: "Área 2", vagoDesde: "2026-11-16" });
    expect(p.precisa[2]).toMatchObject({ sub: "em janeiro, você cadastra a diretoria da área de 2027", etiqueta: { texto: "faltam 29 dias", tom: "ouro" }, acao: null });
  });

  test("as congregações: quem precisa de atenção primeiro (sem dirigente, mais vagos, cultos mais velhos), e as em dia no fim", () => {
    expect(p.congregacoes.map((c) => [c.numero, c.nome, c.texto, c.etiqueta.texto, c.etiqueta.tom, c.emDia])).toEqual([
      [12, "Monte Sião", "sem dirigente · 1 vago", "sem dirigente", "verm", false],
      [27, "Betel", "os 2 tesoureiros vagos desde 03/11", "2 vagos", "ouro", false],
      [7, "Vila Nova", "1º tesoureiro vago · cultos há 6 meses", "1 vago", "ouro", false],
      [21, "Nova Esperança", "cultos há 8 meses", "conferir", "ouro", false],
      [15, "Bela Vista", "em dia", "em dia", "verde", true]
    ]);
    expect(p.congregacoes[1].curto).toBe("os 2 tesoureiros vagos desde 03/11");
    expect(p.congregacoes[2].curto).toBe("1º tesoureiro vago");
    expect(p.virada).toBeNull();
  });

  test("o pastor de área vago: a Geral põe (só em \"Tudo do meu nível\", sem o botão)", () => {
    const ms = mandatosArea().filter((x) => !(x.escopoTipo === "AREA" && x.cargoId === 11));
    const q = montarPainel({ nivel: "area", hoje: HOJE, concessoes: AREA2, cargos: CARGOS, mandatos: ms, congregacoes: [VN, MS, BT, NE, BV], areas: [{ id: 5, nome: "Área 2" }] });
    expect(q.precisa.find((x) => x.titulo === "Pastor da Área 2")).toMatchObject({ sub: "ninguém no cargo ainda · a Geral põe", meu: false, acao: null });
  });
});

describe("o painel da Geral", () => {
  const BS = { id: 9, nome: "Boa Sorte", numero: 44, areaId: 8, areaNome: "Área 7", conferidoEm: "2026-11-01" };
  const GERAL = [{ nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura", "permissoes"] }];
  const ms = () => [...mandatosArea(), ...cheia(9, [[1, 1]]), m("CONGREGACAO", 9, 1, 1, "Zé Lima", { encerradoEm: "2026-10-20", motivo: "TROCA" }),
    m("AREA", 8, 12, 1, "Ari Melo"), m("AREA", 8, 13, 1, "Ivo Melo"),
    m("GLOBAL", null, 21, 1, "Samuel Araújo", { cargoMinisterial: "PASTOR" }), m("GLOBAL", null, 22, 1, "João da Silva")];
  const args = (extra = {}) => ({ nivel: "geral", hoje: HOJE, concessoes: GERAL, cargos: CARGOS, mandatos: ms(), congregacoes: [VN, MS, BT, NE, BV, BS],
    areas: [{ id: 5, nome: "Área 2" }, { id: 8, nome: "Área 7" }], ...extra });
  const p = montarPainel(args());

  test("os números da igreja toda e, em dezembro, os dirigentes e os pastores renovados para 2027 (r33)", () => {
    expect(p.onde).toBe("na igreja toda");
    expect(p.numeros).toEqual({ vagos: 6 + 1 + 1 + 1, semDirigente: 2, termos: 0, paraConferir: 2, vencem: expect.any(Number), renovados: { feitos: 0, total: 6 + 2 }, comGente: null });
  });

  test("Precisa de você: as congregações sem dirigente (pela ordem do número), a área sem pastor, o cargo da Geral vago e a diretoria geral de 2027", () => {
    expect(p.precisa.map((x) => [x.titulo, x.sub, x.acao && x.acao.rotulo])).toEqual([
      ["Monte Sião sem dirigente", "Área 2 · desde 02/11", "Pôr"],
      ["Boa Sorte sem dirigente", "Área 7 · desde 20/10", "Pôr"],
      ["Área 7 sem pastor de área", "ninguém no cargo ainda", "Pôr"],
      ["Tesoureiro Geral vago", "ninguém no cargo ainda", "Preencher"],
      ["A diretoria geral de 2027", "os cargos da Geral vencem em 31/12", "Montar"]
    ]);
    // r32 com a r33: o "Montar ›" abre a virada do executivo (os dirigentes e os pastores de área que continuam)
    expect(p.precisa[4].acao).toEqual({ rotulo: "Montar", tela: "virada" });
    expect(p.precisa[3].acao.alvo).toEqual({ cargoId: 23, posicao: 1, lugarTipo: "GLOBAL", lugarId: null, rotulo: "Tesoureiro Geral", lugarNome: "a Geral", vagoDesde: null });
    expect(p.precisa.every((x) => x.meu)).toBe(true);
  });

  test("a Geral põe qualquer cargo (#216), mas a lista dela continua curta: nenhuma diretoria vaga de congregação nem de área entra em Precisa de você", () => {
    expect(p.numeros.vagos).toBeGreaterThan(p.numeros.semDirigente + 2);       // há diretorias vagas na conta
    expect(p.precisa.map((x) => x.titulo).join(" | ")).not.toMatch(/Vice|1º|2º|da área vago/);
    expect(p.precisa).toHaveLength(5);
  });

  test("as áreas: vagos, sem dirigente, termos, para conferir e a de 2027 (os dirigentes e o pastor renovados)", () => {
    expect(p.areas).toEqual([
      { id: 5, nome: "Área 2", vagos: 6, semDirigente: 1, termos: 0, paraConferir: 2, renovados: { feitos: 0, total: 6 } },
      { id: 8, nome: "Área 7", vagos: 2, semDirigente: 1, termos: 0, paraConferir: 0, renovados: { feitos: 0, total: 2 } }
    ]);
  });

  test("o dirigente renovado conta na área e no total; fora de dezembro e sem renovado, nada de 2027", () => {
    const ren = montarPainel(args({ mandatos: ms().concat([m("CONGREGACAO", 2, 1, 1, "Abel Nogueira", { inicio: "2027-01-01", fim: "2027-12-31" })]) }));
    expect(ren.numeros.renovados).toEqual({ feitos: 1, total: 8 });
    expect(ren.areas[0].renovados).toEqual({ feitos: 1, total: 6 });
    const nov = montarPainel(args({ hoje: "2026-11-20" }));
    expect(nov.numeros.renovados).toBeNull();
    expect(nov.areas[0].renovados).toBeNull();
    expect(nov.precisa.map((x) => x.titulo)).not.toContain("A diretoria geral de 2027");
  });

  test("a congregação sem área vira a linha \"Sem área\" no fim", () => {
    const solta = { id: 10, nome: "Ponte Alta", numero: 50, areaId: null, areaNome: null, conferidoEm: "2026-11-01" };
    const q = montarPainel(args({ congregacoes: [VN, MS, BT, NE, BV, BS, solta], mandatos: ms().concat(cheia(10)) }));
    expect(q.areas.at(-1)).toMatchObject({ id: null, nome: "Sem área", vagos: 0, semDirigente: 0 });
  });
});

describe("os dias até a virada", () => {
  test("faltam, falta 1 dia, vence hoje", () => {
    expect(faltamAteAVirada("2026-12-02")).toBe("faltam 29 dias");
    expect(faltamAteAVirada("2026-12-30")).toBe("falta 1 dia");
    expect(faltamAteAVirada("2026-12-31")).toBe("vence hoje");
  });
});

// F4, o termo de posse no painel (r33: "o painel cobra o termo até o aceite"; r34: o termo pendente conta até a PESSOA aceitar, e o que falta do
// Presidente e do Secretário Geral aparece no painel dos dois, como "termos para assinar"). O mandato chega com `termoPendente` (a consulta).
describe("o termo de posse pendente no painel (F4)", () => {
  const pend = (lista, pred) => lista.map((x) => (pred(x) ? { ...x, termoPendente: true } : x));
  test("o local conta os termos ainda sem o aceite da pessoa, só dos mandatos que valem (o encerrado não conta)", () => {
    const ms = pend(mandatosVN(), (x) => x.nome === "Débora Lima" || x.nome === "Carlos Souza");
    const p = montarPainel({ nivel: "local", hoje: HOJE, concessoes: LOCAL_VN, cargos: CARGOS, mandatos: ms, congregacoes: [VN], areas: [] });
    expect(p.numeros.termos).toBe(1);
  });

  test("a área: a congregação só com o termo pendente vem antes das em dia, com a etiqueta \"termo\"; a diretoria da área conta no número", () => {
    const ms = pend(mandatosArea(), (x) => (x.escopoTipo === "CONGREGACAO" && x.escopoId === 8 && x.cargoId === 3 && x.posicao === 1)
      || (x.escopoTipo === "AREA" && x.cargoId === 12));
    const p = montarPainel({ nivel: "area", hoje: HOJE, concessoes: AREA2, cargos: CARGOS, mandatos: ms, congregacoes: [VN, MS, BT, NE, BV], areas: [{ id: 5, nome: "Área 2" }] });
    expect(p.numeros.termos).toBe(2);
    expect(p.congregacoes.at(-1)).toMatchObject({ numero: 15, nome: "Bela Vista", texto: "o 1º secretário ainda não aceitou o termo", curto: "o 1º secretário ainda não aceitou o termo",
      etiqueta: { texto: "termo", tom: "ouro" }, emDia: false });
  });

  test("dois termos pendentes na mesma congregação: \"2 termos sem o aceite\"; com vago, a etiqueta continua a do vago", () => {
    const ms = pend(mandatosArea(), (x) => x.escopoTipo === "CONGREGACAO" && [7, 2].includes(x.escopoId) && x.cargoId === 3);
    const p = montarPainel({ nivel: "area", hoje: HOJE, concessoes: AREA2, cargos: CARGOS, mandatos: ms, congregacoes: [VN, MS, BT, NE, BV], areas: [{ id: 5, nome: "Área 2" }] });
    expect(p.congregacoes.find((c) => c.nome === "Nova Esperança")).toMatchObject({ texto: "cultos há 8 meses · 2 termos sem o aceite", etiqueta: { texto: "conferir" } });
    expect(p.congregacoes.find((c) => c.nome === "Vila Nova")).toMatchObject({ texto: "1º tesoureiro vago · cultos há 6 meses · 2 termos sem o aceite", etiqueta: { texto: "1 vago" } });
    expect(p.numeros.termos).toBe(4);
  });

  test("a Geral: os termos de cada área na tabela das áreas e no total", () => {
    const GERAL = [{ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }];
    const ms = pend(mandatosArea(), (x) => x.escopoTipo === "CONGREGACAO" && x.escopoId === 8);
    const p = montarPainel({ nivel: "geral", hoje: HOJE, concessoes: GERAL, cargos: CARGOS, mandatos: ms, congregacoes: [VN, MS, BT, NE, BV], areas: [{ id: 5, nome: "Área 2" }] });
    expect(p.numeros.termos).toBe(6);
    expect(p.areas[0]).toMatchObject({ nome: "Área 2", termos: 6 });
  });

  test("o Presidente e o Secretário Geral: \"N termos para assinar\" em primeiro, com as áreas e o Assinar; sem nenhum pronto, nada", () => {
    const GERAL = [{ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }];
    const base = { nivel: "geral", hoje: HOJE, concessoes: GERAL, cargos: CARGOS, mandatos: mandatosArea(), congregacoes: [VN, MS, BT, NE, BV], areas: [{ id: 5, nome: "Área 2" }] };
    const p = montarPainel({ ...base, paraAssinar: { total: 3, areas: ["Área 4", "Área 6"] } });
    expect(p.precisa[0]).toEqual({ chave: "assinar", icone: "doc", tom: "ouro", titulo: "3 termos para assinar", sub: "já aceitos pela pessoa · Área 4 e Área 6", meu: true,
      acao: { rotulo: "Assinar", tela: "assinar" }, etiqueta: null });
    expect(montarPainel({ ...base, paraAssinar: { total: 1, areas: ["Área 1", "Área 2", "Área 3", "Área 5"] } }).precisa[0])
      .toMatchObject({ titulo: "1 termo para assinar", sub: "já aceitos pela pessoa · Área 1, Área 2 e mais 2" });
    expect(montarPainel({ ...base, paraAssinar: { total: 0, areas: [] } }).precisa.map((x) => x.chave)).not.toContain("assinar");
    expect(montarPainel(base).precisa.map((x) => x.chave)).not.toContain("assinar");
  });
});
