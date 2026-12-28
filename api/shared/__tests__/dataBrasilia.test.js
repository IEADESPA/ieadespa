// O dia e a hora de Belém (Brasília, UTC−3, sem horário de verão desde 2019) num lugar só: api/shared/dataBrasilia.js (#161). As Functions rodam em
// UTC: das 21h à meia-noite de Belém o servidor já está no dia seguinte. Aqui, o relógio às 21h e às 23h59 de Belém, e a guarda de que nenhum arquivo
// da api refaz a conta por conta própria.
const fs = require("fs");
const path = require("path");
const belem = require("../dataBrasilia");

const AS_21H = new Date("2026-10-05T00:00:00Z");       // 04/10/2026, 21h00 em Belém
const AS_23H59 = new Date("2026-10-05T02:59:00Z");     // 04/10/2026, 23h59 em Belém
const MEIA_NOITE = new Date("2026-10-05T03:00:00Z");   // 05/10/2026, 0h00 em Belém

describe("o dia e a hora de Belém de um instante", () => {
  test("às 21h e às 23h59 ainda é o mesmo dia de Belém; à meia-noite vira", () => {
    expect(belem.diaBrasilia(AS_21H)).toBe("2026-10-04");
    expect(belem.diaBrasilia(AS_23H59)).toBe("2026-10-04");
    expect(belem.diaBrasilia(MEIA_NOITE)).toBe("2026-10-05");
    expect(belem.minutoBrasilia(AS_21H)).toBe("2026-10-04T21:00");
    expect(belem.minutoBrasilia(AS_23H59)).toBe("2026-10-04T23:59");
  });
  test("o instante vem como Date, milissegundos ou o texto do banco; vazio e lixo dão null; o dia sem hora já é o dia", () => {
    expect(belem.diaBrasilia(AS_23H59.getTime())).toBe("2026-10-04");
    expect(belem.diaBrasilia("2026-10-05T02:59:00.000Z")).toBe("2026-10-04");
    expect(belem.diaBrasilia("2026-10-05")).toBe("2026-10-05");
    for (const v of [null, undefined, "", "lixo"]) {
      expect(belem.diaBrasilia(v)).toBeNull();
      expect(belem.minutoBrasilia(v)).toBeNull();
    }
  });
  test("o hoje sem argumento é o do relógio: às 21h e às 23h59 ainda é o dia de Belém", () => {
    jest.useFakeTimers({ now: AS_21H });
    try {
      expect(belem.hojeBrasilia()).toBe("2026-10-04");
      jest.setSystemTime(AS_23H59);
      expect(belem.hojeBrasilia()).toBe("2026-10-04");
      expect(belem.minutoBrasilia(new Date())).toBe("2026-10-04T23:59");
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("a data e a hora de Belém que a tela manda viram o instante", () => {
  test("21h e 23h59 de Belém são 0h e 2h59 em UTC do dia seguinte", () => {
    expect(belem.instanteDeBrasilia("2026-10-04T21:00").toISOString()).toBe("2026-10-05T00:00:00.000Z");
    expect(belem.instanteDeBrasilia("2026-10-04T23:59").toISOString()).toBe("2026-10-05T02:59:00.000Z");
  });
  test("fora do formato, ou dia e hora que não existem: null", () => {
    for (const v of ["2026-02-30T10:00", "2026-10-04T24:00", "2026-10-04T10:60", "2026-10-04 10:00", "2026-10-04T10:00:00", "", null, 5]) {
      expect(belem.instanteDeBrasilia(v)).toBeNull();
    }
  });
});

describe("no SQL", () => {
  test("o dia de Belém de uma coluna gravada em UTC, como texto AAAA-MM-DD", () => {
    expect(belem.diaBrasiliaSql("c.CriadoEm")).toBe("CONVERT(varchar(10), DATEADD(HOUR, -3, c.CriadoEm), 120)");
  });
  test("o relógio de Belém de uma coluna gravada em UTC (para o ano, a idade), e o hoje de Belém", () => {
    expect(belem.relogioBrasiliaSql("rt.DecididaEm")).toBe("DATEADD(HOUR, -3, rt.DecididaEm)");
    expect(belem.HOJE_BRASILIA_SQL).toBe("CAST(DATEADD(HOUR, -3, SYSUTCDATETIME()) AS DATE)");
  });
});

// #167: as horas do Financeiro nas viradas (o fim do ano e o fim do mês). O que se gravou às 21h e às 23h59 é do dia que está acabando em Belém
describe("o Financeiro nas viradas do dia: 21h, 23h59 e meia-noite", () => {
  const abertura = require("../finAbertura"), caixa = require("../finCaixa"), blocos = require("../finBlocos");
  test.each([["2026-12-31", "2027-01-01"], ["2027-01-31", "2027-02-01"], ["2027-02-28", "2027-03-01"], ["2028-02-29", "2028-03-01"]])("de %s para %s", (dia, seguinte) => {
    for (const [instante, d, h] of [[`${seguinte}T00:00:00Z`, dia, "21h00"], [`${seguinte}T02:59:59Z`, dia, "23h59"], [`${seguinte}T03:00:00Z`, seguinte, "00h00"]]) {
      expect(abertura.diaEHora(new Date(instante))).toEqual({ dia: d, hora: h });
      expect(caixa.horaBrasilia(new Date(instante))).toBe(h);
      expect(blocos.horaBrasilia(new Date(instante))).toBe(`${d}T${h.replace("h", ":")}`);
      // o livro do caixa: o instante está no intervalo do dia dele, e só nele
      const doDia = (x) => { const { de, ate } = caixa.diaEmUtc(x), i = Date.parse(instante); return Date.parse(de) <= i && i < Date.parse(ate); };
      expect([doDia(dia), doDia(seguinte)]).toEqual([d === dia, d === seguinte]);
    }
  });
});

// A guarda da #161: a conta de Belém (o −3 h, o "-03:00") só no dataBrasilia.js. Desde a #167 (28/12/2026), também no Financeiro (shared/fin*.js).
describe("nenhuma cópia da conta de Belém fora do dataBrasilia", () => {
  const API = path.join(__dirname, "..", "..");
  // sem diferenciar maiúscula de minúscula: o SQL aceita DATEADD(hour, -3, …) e ele passava pela guarda (o I-1 do portão de 15/12)
  const COPIA = /3 \* 3600|3 \* 60 \* 60|DATEADD\(HOUR, *-3\b|-03:00/i;
  const FICA = (rel) => rel === "shared/dataBrasilia.js";
  function arquivos(dir, rel = "") {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      if (e.name === "node_modules" || e.name === "__tests__") return [];
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) return arquivos(path.join(dir, e.name), r);
      return e.name.endsWith(".js") ? [r] : [];
    });
  }
  const ondeAcha = (rx, quais) => arquivos(API).filter(quais).flatMap((rel) =>
    fs.readFileSync(path.join(API, rel), "utf8").split("\n").map((linha, i) => (rx.test(linha) ? `${rel}:${i + 1}` : null)).filter(Boolean));
  test("nenhum arquivo da api refaz a conta", () => {
    expect(ondeAcha(COPIA, (rel) => !FICA(rel))).toEqual([]);
  });
  test("o Financeiro também não escreve à mão a meia-noite de Belém em UTC (T03:00:00) nem corta o dia em UTC", () => {
    const FINANCEIRO = (rel) => /^(shared\/fin[A-Z]|Fin[A-Z])/.test(rel);
    expect(arquivos(API).filter(FINANCEIRO).length).toBeGreaterThan(30);
    expect(ondeAcha(/T03:00:00|CAST\((SYSUTCDATETIME|GETUTCDATE|GETDATE)\(\) AS DATE\)|new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/i, FINANCEIRO)).toEqual([]);
  });
  test("o MENOR_SQL da crise e o mandato da GestaoAssentos não contam o dia em UTC", () => {
    const UTC = /CAST\(SYSUTCDATETIME\(\) AS DATE\)|new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/;
    for (const rel of ["shared/criseSegurancaDb.js", "GestaoAssentos/index.js"]) {
      expect(fs.readFileSync(path.join(API, rel), "utf8")).not.toMatch(UTC);
    }
  });
  test("quem lê a cadeira (as comissões, a AFM, a composição da CLI e o universo do órgão) conta o fim do mandato no dia de Belém, como a tela das cadeiras", () => {
    const UTC = /CAST\(SYSUTCDATETIME\(\) AS DATE\)/i;
    for (const rel of ["shared/comissoes.js", "shared/afmDb.js", "shared/universo.js"]) {
      const linhas = fs.readFileSync(path.join(API, rel), "utf8").split("\n").filter((l) => /DataTerminoPrevisao >=/.test(l));
      expect(linhas.length).toBeGreaterThan(0);
      for (const l of linhas) expect(l).not.toMatch(UTC);
    }
  });
});
