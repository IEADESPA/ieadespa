// COMPLETAR A FICHA NA HORA DE PÔR NO CARGO (#325): a regra da TELA (front/src/estrutura/completarNoCargo.ts), que diz na hora por que a pessoa não pode ter o
// cargo com o que está escrito (a situação, os 90 dias) e, quando a posse é recusada depois, que a ficha ficou completa. O servidor confere tudo de novo.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");
const { tempoDeMembro } = require("../estrutura");

const FRONT = path.join(__dirname, "..", "..", "..", "front", "src");
const semTipos = (arq) => stripTypeScriptTypes(fs.readFileSync(path.join(FRONT, arq), "utf8").replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" }).replace(/^export (function|const) /gm, "$1 ");
const { impedimento, fichaCompletaSemCargo } = vm.runInNewContext(`${semTipos("comum/formato.ts")}\n${semTipos("estrutura/completarNoCargo.ts")}\n;({ impedimento, fichaCompletaSemCargo })`);
const HOJE = "2026-12-30";
const form = (extra) => ({ situacao: "EM_COMUNHAO", formaAdmissao: "BATISMO", dataAdmissao: "2010-03-12", ...extra });

describe("o impedimento, na hora", () => {
  test("em comunhão e com os 90 dias: nenhum; sem a data ainda: nenhum (quem cobra o campo é o completar)", () => {
    expect(impedimento(form(), HOJE)).toBe("");
    expect(impedimento(form({ dataAdmissao: "" }), HOJE)).toBe("");
  });
  test.each(["CONGREGADO", "SEM_COMUNHAO"])("%s não tem cargo", (situacao) => {
    expect(impedimento(form({ situacao }), HOJE)).toBe("Só quem está em comunhão pode ter cargo.");
  });
  test("menos de 90 dias: diz a partir de quando, no mesmo dia que o servidor", () => {
    for (const dataAdmissao of ["2026-10-01", "2026-10-02", "2026-12-30", "2026-11-30"]) {
      const t = tempoDeMembro(dataAdmissao, HOJE);
      const br = (d) => d.split("-").reverse().join("/");
      expect(impedimento(form({ dataAdmissao }), HOJE)).toBe(t.pode ? "" : `Com essa data de entrada, ainda não pode ter cargo: são 90 dias de membro. Pode a partir de ${br(t.podeAPartirDe)}.`);
    }
    expect(tempoDeMembro("2026-10-01", HOJE).pode).toBe(true);
    expect(tempoDeMembro("2026-10-02", HOJE).pode).toBe(false);
  });
});

test("a posse recusada depois de completar: diz que a ficha ficou completa e por que não entrou no cargo", () => {
  expect(fichaCompletaSemCargo("Este cargo já foi preenchido.")).toBe("A ficha ficou completa, mas a pessoa não entrou no cargo. Este cargo já foi preenchido.");
});
