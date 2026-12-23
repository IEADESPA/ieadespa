// FASE 10, módulo 3 (Estrutura), fatia 3 — PÔR NO CARGO (r32-posse, "Preencher o cargo" e "Pôr o dirigente"): as regras puras de shared/estrutura.js.
//  - quem põe (as regras dele, 23/11): a diretoria da congregação, o dirigente (o nível local); o dirigente, o pastor de área; a diretoria da área, o pastor
//    de área; o pastor de área e os cargos da Geral, a Geral. A Geral põe qualquer cargo, em qualquer lugar (22/12/2026, a #216: "o Geral tem total
//    autonomia"). Concessão por concessão: um cargo não alarga o outro (r35);
//  - o pedido: o cargo, a posição, o lugar, a pessoa, "Começa em" (hoje ou depois) e "Termina em" (31/12 do mesmo ano, ou antes).
const e = require("../estrutura");

const GERAL = { nivel: "GLOBAL", escopoCongregacoes: "TODAS" };
const AREA2 = { nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"] };
const LOCAL_VN = { nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] };
const GLOBAL_DE_UMA = { nivel: "GLOBAL", escopoCongregacoes: ["Vila Nova"] };   // papel global com escopo de uma congregação: não é a Geral
const cong = (cargo, nome = "Vila Nova") => ({ nivelDoCargo: "CONGREGACAO", cargo, congregacoesDoLugar: [nome] });
const area = (cargo, nomes = ["Vila Nova", "Monte Sião"]) => ({ nivelDoCargo: "AREA", cargo, congregacoesDoLugar: nomes });
const geral = (cargo) => ({ nivelDoCargo: "GERAL", cargo, congregacoesDoLugar: [] });

describe("a pessoa que é de outra congregação (a recusa que diz o que fazer, 22/12/2026)", () => {
  test("quem já vê a pessoa: a Geral, a igreja toda; a área e o local, só as congregações deles", () => {
    expect(e.congregacoesQueVe([GERAL])).toEqual({ todas: true });
    expect(e.congregacoesQueVe([LOCAL_VN, GERAL])).toEqual({ todas: true });
    expect(e.congregacoesQueVe([LOCAL_VN])).toEqual({ nomes: ["Vila Nova"] });
    expect(e.congregacoesQueVe([LOCAL_VN, AREA2])).toEqual({ nomes: ["Vila Nova", "Monte Sião"] });
  });
  test("o papel global de uma congregação só e o líder geral de departamento não veem por aqui; sem concessão, ninguém", () => {
    expect(e.congregacoesQueVe([GLOBAL_DE_UMA])).toEqual({ nomes: [] });
    expect(e.congregacoesQueVe([{ nivel: "DEPARTAMENTO", escopoCongregacoes: "TODAS" }])).toEqual({ nomes: [] });
    expect(e.congregacoesQueVe([{ nivel: "CONGREGACAO", escopoCongregacoes: "TODAS" }])).toEqual({ nomes: [] });
    expect(e.congregacoesQueVe(null)).toEqual({ nomes: [] });
  });
  test("a frase", () => {
    expect(e.recusaDeOutraCongregacao("Lia Moura", "Monte Sião", "Vila Nova"))
      .toBe("Lia Moura é membro de Monte Sião. Para este cargo, transfira primeiro para Vila Nova.");
  });
});
describe("quem põe cada cargo", () => {
  test("a diretoria da congregação (vice, secretários, tesoureiros): o nível local daquela congregação e a Geral, e mais ninguém", () => {
    for (const c of ["Vice-dirigente", "Secretário", "Tesoureiro"]) {
      expect(e.podePor([LOCAL_VN], cong(c))).toBe(true);
      expect(e.podePor([LOCAL_VN], cong(c, "Monte Sião"))).toBe(false);
      expect(e.podePor([AREA2], cong(c))).toBe(false);
      expect(e.podePor([GERAL], cong(c))).toBe(true);                 // com o dirigente no cargo também (#216)
      expect(e.podePor([GERAL], cong(c, "Betel"))).toBe(true);        // em qualquer congregação
      expect(e.podePor([GLOBAL_DE_UMA], cong(c))).toBe(false);        // o papel global de uma congregação só não vira Geral
    }
  });
  test("sem dirigente (decisão dele, 09/12/2026, a pergunta 14): a diretoria da congregação, também o pastor de área dela; e a Geral (#216)", () => {
    const sem = (c, nome) => ({ ...cong(c, nome), semDirigente: true });
    for (const c of ["Vice-dirigente", "Secretário", "Tesoureiro"]) {
      expect(e.podePor([AREA2], sem(c))).toBe(true);
      expect(e.podePor([AREA2], sem(c, "Betel"))).toBe(false);
      expect(e.podePor([LOCAL_VN], sem(c))).toBe(true);
      expect(e.podePor([GERAL], sem(c))).toBe(true);
      expect(e.podePor([GLOBAL_DE_UMA], sem(c))).toBe(false);
      expect(e.podePor([AREA2], { ...cong(c), semDirigente: false })).toBe(false);
    }
    // a concessão que põe, para a busca de "Quem": a da área
    expect(e.concessoesQuePoem([LOCAL_VN, AREA2], sem("Secretário"))).toEqual([LOCAL_VN, AREA2]);
    // o nível local continua pondo os dele junto com a Geral (vale para os dois)
    expect(e.concessoesQuePoem([LOCAL_VN, GERAL], cong("Secretário"))).toEqual([GERAL, LOCAL_VN]);
  });
  test("o dirigente: o pastor de área (a congregação na área dele) ou a Geral; o nível local não põe o dirigente", () => {
    expect(e.podePor([AREA2], cong("Dirigente"))).toBe(true);
    expect(e.podePor([AREA2], cong("Dirigente", "Betel"))).toBe(false);
    expect(e.podePor([GERAL], cong("Dirigente", "Betel"))).toBe(true);
    expect(e.podePor([LOCAL_VN], cong("Dirigente"))).toBe(false);
    expect(e.podePor([GLOBAL_DE_UMA], cong("Dirigente"))).toBe(false);
  });
  test("a diretoria da área: o pastor de área que alcança TODAS as congregações dela, ou a Geral (#216); o pastor de área, só a Geral", () => {
    expect(e.podePor([GERAL], area("Secretário da área"))).toBe(true);
    expect(e.podePor([GERAL], area("Tesoureiro da área", ["Betel"]))).toBe(true);
    expect(e.podePor([GERAL], area("Secretário da área", []))).toBe(true);     // a área sem congregação: a Geral põe
    expect(e.podePor([GLOBAL_DE_UMA], area("Secretário da área", ["Vila Nova"]))).toBe(false);
    expect(e.podePor([AREA2], area("Secretário da área"))).toBe(true);
    expect(e.podePor([AREA2], area("Tesoureiro da área", ["Vila Nova", "Monte Sião", "Betel"]))).toBe(false);
    expect(e.podePor([LOCAL_VN], area("Secretário da área", ["Vila Nova"]))).toBe(false);
    expect(e.podePor([AREA2], area("Pastor de área"))).toBe(false);
    expect(e.podePor([GERAL], area("Pastor de área"))).toBe(true);
    expect(e.podePor([AREA2], area("Secretário da área", []))).toBe(false);   // área sem congregação: ninguém de área alcança
  });
  test("os cargos da Geral: só a Geral", () => {
    // #242: o cargo da Geral dá o acesso da Geral; a Estrutura sozinha não põe
    expect(e.podePor([{ ...GERAL, permissoes: ["estrutura", "permissoes"] }], geral("Presidente"))).toBe(true);
    expect(e.podePor([{ ...GERAL, permissoes: ["estrutura"] }], geral("Presidente"))).toBe(false);
    expect(e.podePor([GERAL], geral("1º Titular do Conselho Fiscal"))).toBe(false);
    expect(e.podePor([AREA2, LOCAL_VN], geral("Tesoureiro Geral"))).toBe(false);
    expect(e.podePor([GLOBAL_DE_UMA], geral("Secretário Geral"))).toBe(false);
  });
  test("várias concessões: cada uma no nível dela (o tesoureiro local que é pastor de área põe o dirigente pela área e o vice pelo local)", () => {
    const joao = [LOCAL_VN, AREA2];
    expect(e.podePor(joao, cong("Dirigente"))).toBe(true);
    expect(e.podePor(joao, cong("Vice-dirigente"))).toBe(true);
    expect(e.podePor(joao, cong("Vice-dirigente", "Monte Sião"))).toBe(false);   // a área não alarga o local
  });
  test("sem concessão, concessão estranha ou alvo estranho: não", () => {
    expect(e.podePor([], cong("Dirigente"))).toBe(false);
    expect(e.podePor(null, cong("Dirigente"))).toBe(false);
    expect(e.podePor([null, {}], cong("Dirigente"))).toBe(false);
    expect(e.podePor([GERAL], { nivelDoCargo: "OUTRO", cargo: "Dirigente", congregacoesDoLugar: [] })).toBe(false);
    expect(e.podePor([GERAL], null)).toBe(false);
  });
});

describe("o pedido de pôr no cargo", () => {
  const HOJE = "2026-12-02";
  const base = { cargoId: 4, posicao: 1, lugar: { tipo: "CONGREGACAO", id: 7 }, membroId: 1874, inicio: "2026-12-02" };
  test("o certo: Termina em vem 31/12 do ano do começo, se não vier", () => {
    expect(e.validarPosse(base, HOJE)).toEqual({ cargoId: 4, posicao: 1, lugarTipo: "CONGREGACAO", lugarId: 7, membroId: 1874, inicio: "2026-12-02", fim: "2026-12-31" });
    expect(e.validarPosse({ ...base, fim: "2026-12-20" }, HOJE).fim).toBe("2026-12-20");
    expect(e.validarPosse({ ...base, inicio: "2027-01-01" }, HOJE)).toMatchObject({ inicio: "2027-01-01", fim: "2027-12-31" });
  });
  test("a Geral não tem lugar; a congregação e a área têm", () => {
    expect(e.validarPosse({ ...base, lugar: { tipo: "GLOBAL", id: null } }, HOJE)).toMatchObject({ lugarTipo: "GLOBAL", lugarId: null });
    expect(e.validarPosse({ ...base, lugar: { tipo: "GLOBAL" } }, HOJE)).toMatchObject({ lugarTipo: "GLOBAL", lugarId: null });
    expect(e.validarPosse({ ...base, lugar: { tipo: "GLOBAL", id: 3 } }, HOJE).erro).toBeTruthy();
    expect(e.validarPosse({ ...base, lugar: { tipo: "AREA", id: null } }, HOJE).erro).toBeTruthy();
  });
  test("o começo não fica no passado nem depois do ano que vem; o fim não passa de 31/12 nem fica antes do começo", () => {
    expect(e.validarPosse({ ...base, inicio: "2026-12-01" }, HOJE).erro).toMatch(/Começa em/);
    expect(e.validarPosse({ ...base, inicio: "2028-01-01" }, HOJE).erro).toMatch(/Começa em/);
    expect(e.validarPosse({ ...base, fim: "2027-01-01" }, HOJE).erro).toMatch(/Termina em/);
    expect(e.validarPosse({ ...base, fim: "2026-12-01" }, HOJE).erro).toMatch(/Termina em/);
    expect(e.validarPosse({ ...base, inicio: "2026-02-30" }, HOJE).erro).toMatch(/Começa em/);
  });
  test("lixo em qualquer campo: a mensagem, nunca uma exceção", () => {
    const LIXO = [null, undefined, "", "abc", -1, 0, 1.5, 2 ** 40, [], {}, "1; DROP TABLE x", "<img src=x>", true];
    for (const campo of ["cargoId", "posicao", "membroId", "inicio", "fim", "lugar"]) {
      for (const v of LIXO) {
        if (campo === "fim" && (v === undefined || v === null || v === "")) continue;   // sem o fim (nem marcado): vale 31/12
        const r = e.validarPosse({ ...base, [campo]: v }, HOJE);
        expect(r && typeof r.erro).toBe("string");
      }
    }
    for (const v of [null, undefined, "x", [], 5]) expect(typeof e.validarPosse(v, HOJE).erro).toBe("string");
    expect(e.validarPosse({ ...base, posicao: 3 }, HOJE).erro).toBeTruthy();
    expect(e.validarPosse({ ...base, lugar: { tipo: "REGIAO", id: 2 } }, HOJE).erro).toBeTruthy();
  });
});

describe("a busca de quem toma posse (o cargo e o lugar vêm na pergunta, em texto)", () => {
  test("o certo, com os números em texto como chegam pela query", () => {
    expect(e.validarAlvo({ cargoId: "4", lugarTipo: "CONGREGACAO", lugarId: "7" })).toEqual({ cargoId: 4, lugarTipo: "CONGREGACAO", lugarId: 7 });
    expect(e.validarAlvo({ cargoId: "8", lugarTipo: "GLOBAL" })).toEqual({ cargoId: 8, lugarTipo: "GLOBAL", lugarId: null });
  });
  test("lixo: a mensagem", () => {
    for (const q of [null, {}, { cargoId: "x", lugarTipo: "CONGREGACAO", lugarId: "7" }, { cargoId: "4", lugarTipo: "BAIRRO", lugarId: "7" },
      { cargoId: "4", lugarTipo: "AREA" }, { cargoId: "4", lugarTipo: "GLOBAL", lugarId: "3" }, { cargoId: "4", lugarTipo: "CONGREGACAO", lugarId: "1e3" },
      { cargoId: "99999999999", lugarTipo: "CONGREGACAO", lugarId: "7" }]) {
      expect(typeof e.validarAlvo(q).erro).toBe("string");
    }
  });
});

describe("o \"Preencher ›\" da ficha: só nas linhas vagas, só para quem põe aquele cargo", () => {
  const cargos = [{ cargoId: 1, nome: "Dirigente" }, { cargoId: 4, nome: "Tesoureiro" }];
  const diretoria = { vagos: 2, linhas: [
    { cargoId: 1, posicao: 1, rotulo: "Dirigente", vago: true }, { cargoId: 4, posicao: 1, rotulo: "1º tesoureiro", vago: true },
    { cargoId: 4, posicao: 2, rotulo: "2º tesoureiro", vago: false, nome: "Sueli" }] };
  const marcar = (conc) => e.marcarQuemPreenche(diretoria, cargos, conc, "CONGREGACAO", ["Vila Nova"]).linhas.map((l) => l.podePreencher);
  test("o local: o tesoureiro sim, o dirigente não; a linha ocupada não tem o botão", () => {
    expect(marcar([LOCAL_VN])).toEqual([false, true, undefined]);
  });
  test("o pastor de área, com o dirigente vago: o dirigente e também a diretoria (a pergunta 14); a Geral: os dois (#216)", () => {
    expect(marcar([AREA2])).toEqual([true, true, undefined]);
    expect(marcar([GERAL])).toEqual([true, true, undefined]);
    expect(marcar([])).toEqual([false, false, undefined]);
  });
  test("o pastor de área, com o dirigente no cargo: a diretoria não", () => {
    const comDirigente = { vagos: 1, linhas: [{ cargoId: 1, posicao: 1, rotulo: "Dirigente", vago: false, nome: "Abel" }, diretoria.linhas[1], diretoria.linhas[2]] };
    const r = e.marcarQuemPreenche(comDirigente, cargos, [AREA2], "CONGREGACAO", ["Vila Nova"]).linhas.map((l) => l.podePreencher);
    expect(r).toEqual([undefined, false, undefined]);
    // a Geral, sim: não espera o dirigente (#216)
    expect(e.marcarQuemPreenche(comDirigente, cargos, [GERAL], "CONGREGACAO", ["Vila Nova"]).linhas.map((l) => l.podePreencher)).toEqual([undefined, true, undefined]);
  });
  test("não muda a diretoria de entrada (os vagos e as outras linhas continuam)", () => {
    const r = e.marcarQuemPreenche(diretoria, cargos, [LOCAL_VN], "CONGREGACAO", ["Vila Nova"]);
    expect(r.vagos).toBe(2);
    expect(diretoria.linhas[1].podePreencher).toBeUndefined();
  });
});

describe("a função de quem toma posse, ao lado da matrícula", () => {
  test("a função eclesiástica em minúscula; sem ela, \"em comunhão\"", () => {
    expect(e.funcaoDoCandidato("PRESBITERO")).toBe("presbítero");
    expect(e.funcaoDoCandidato("PASTOR")).toBe("pastor");
    expect(e.funcaoDoCandidato("DIACONO")).toBe("diácono");
    expect(e.funcaoDoCandidato("EVANGELISTA")).toBe("evangelista");
    expect(e.funcaoDoCandidato(null)).toBe("em comunhão");
    expect(e.funcaoDoCandidato("OUTRA")).toBe("em comunhão");
  });
});

describe("o tempo de membro para o cargo (r35-perfis, recusa: 90 dias de membro, contados da admissão)", () => {
  test("pode a partir do 90º dia depois da admissão", () => {
    expect(e.tempoDeMembro("2026-11-15", "2027-02-01")).toEqual({ pode: false, dias: 78, podeAPartirDe: "2027-02-13" });
    expect(e.tempoDeMembro("2026-11-15", "2027-02-12").pode).toBe(false);
    expect(e.tempoDeMembro("2026-11-15", "2027-02-13")).toEqual({ pode: true, dias: 90, podeAPartirDe: null });
    expect(e.tempoDeMembro("2019-05-03", "2027-02-01").pode).toBe(true);
  });
  test("sem a data de admissão no cadastro, não trava (para conferir: o cadastro importado pode vir sem ela)", () => {
    expect(e.tempoDeMembro(null, "2027-02-01")).toEqual({ pode: true, dias: null, podeAPartirDe: null });
    expect(e.tempoDeMembro("lixo", "2027-02-01").pode).toBe(true);
  });
  test("a admissão no futuro (cadastro errado): não pode, até 90 dias depois dela", () => {
    expect(e.tempoDeMembro("2027-03-01", "2027-02-01")).toMatchObject({ pode: false, podeAPartirDe: "2027-05-30" });
  });
});

describe("a recusa dos 90 dias, com o nome e a data em que poderá (a mesma frase na busca e no Dar a posse)", () => {
  test("ela e ele", () => {
    const t = e.tempoDeMembro("2026-11-15", "2027-02-01");
    expect(e.recusaDoTempo("Ana Clara Souza", "F", "2026-11-15", t)).toBe("Ainda não pode. A Ana é membro desde 15/11/2026 (78 dias). O cargo pede 90 dias de membro (desde a admissão): ela pode ser posta a partir de 13/02/2027.");
    expect(e.recusaDoTempo("Davi Moreira", "M", "2026-11-15", t)).toMatch(/^Ainda não pode\. O Davi é membro .* ele pode ser posto a partir de 13\/02\/2027\.$/);
  });
  test("quem pode: nada", () => {
    expect(e.recusaDoTempo("Ana", "F", null, e.tempoDeMembro(null, "2027-02-01"))).toBeNull();
  });
});
