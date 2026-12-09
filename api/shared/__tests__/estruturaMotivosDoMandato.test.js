// FASE 10, a Estrutura — os motivos do fim do mandato (CK_EstruturaMandatos_Motivo) na ORDEM DOS NÚMEROS, como o deploy roda as migrações. Achado na
// junção dos dois ramos da Estrutura (09/12/2026): a 412 (ramo f8) põe o FECHAMENTO; a 432 e a 433 (ramo svelte) refazem a regra com uma lista fixa que
// não tinha o FECHAMENTO. Na ordem dos números, a regra perdia o FECHAMENTO (fechar ou juntar uma congregação daria erro no banco) e, com um mandato
// já encerrado por FECHAMENTO, a 432 nem conseguiria recriar a regra. Este teste lê as migrações da Estrutura (400 a 499) na ordem e confere que cada
// motivo que uma pôs continua na regra que as seguintes refazem.
const fs = require("fs");
const path = require("path");
const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
const DA_ESTRUTURA = fs.readdirSync(PASTA).filter((n) => /^4\d\d_.*\.sql$/.test(n)).sort();
const semComentarios = (t) => t.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");

// os motivos que cada migração escreve na regra: a lista fixa ("Motivo IN (N'A', N'B')") e o acréscimo ("OR [Motivo]=N''X''")
function motivosDaRegra(texto) {
  const t = semComentarios(texto);
  if (!/CK_EstruturaMandatos_Motivo/.test(t)) return null;
  const lista = [...t.matchAll(/CK_EstruturaMandatos_Motivo\s+CHECK\s*\(\s*Motivo\s+IN\s*\(([^)]*)\)/g)].pop();
  const acrescimos = [...t.matchAll(/\[Motivo\]\s*=\s*N''([A-Z_]+)''/g)].map((m) => m[1]);
  const fixos = lista ? [...lista[1].matchAll(/N'([A-Z_]+)'/g)].map((m) => m[1]) : null;
  return { fixos, acrescimos };
}

describe("os motivos do fim do mandato não se perdem na ordem das migrações", () => {
  test("há migrações da Estrutura que mexem na regra (o teste lê alguma coisa)", () => {
    const comRegra = DA_ESTRUTURA.filter((n) => motivosDaRegra(fs.readFileSync(path.join(PASTA, n), "utf8")));
    expect(comRegra.length).toBeGreaterThanOrEqual(4);
  });
  test("a lista fixa de cada migração tem todos os motivos que as anteriores puseram", () => {
    const vistos = new Set();
    const faltas = [];
    for (const nome of DA_ESTRUTURA) {
      const r = motivosDaRegra(fs.readFileSync(path.join(PASTA, nome), "utf8"));
      if (!r) continue;
      if (r.fixos) {
        for (const m of vistos) if (!r.fixos.includes(m)) faltas.push(`${nome} perde ${m}`);
        r.fixos.forEach((m) => vistos.add(m));
      }
      r.acrescimos.forEach((m) => vistos.add(m));
    }
    expect(faltas).toEqual([]);
    expect([...vistos]).toEqual(expect.arrayContaining(["VENCIDO", "FECHAMENTO", "TIRADO", "SUBIU", "CARTA_MUDANCA"]));
  });
});

// O mesmo achado no índice do mandato aberto (UX_EstruturaMandatos_Aberto): a 412 pôs o Inicio na chave (a troca do pastor de área com data: o de hoje
// segue até a véspera e o novo começa no dia, dois mandatos abertos no mesmo ano); a 432 o refazia sem o Inicio (só com o filtro do acesso sem cargo).
// O índice que fica, o da ÚLTIMA migração que o cria, tem de ter as duas coisas, e quem o apaga tem de olhar as duas.
describe("o índice do mandato aberto, na ordem das migrações", () => {
  const criacoes = DA_ESTRUTURA.flatMap((nome) => [...semComentarios(fs.readFileSync(path.join(PASTA, nome), "utf8"))
    .matchAll(/CREATE UNIQUE INDEX UX_EstruturaMandatos_Aberto ON dbo\.EstruturaMandatos \(([^)]*)\) WHERE ([^;\n]*)/g)].map((m) => ({ nome, chave: m[1], filtro: m[2] })));
  test("a última criação conta o início e deixa de fora o acesso sem cargo", () => {
    expect(criacoes.length).toBeGreaterThanOrEqual(2);
    const ultima = criacoes[criacoes.length - 1];
    expect(ultima.chave.split(",").map((c) => c.trim())).toEqual(["CargoId", "Posicao", "EscopoTipo", "EscopoId", "Ano", "Inicio"]);
    expect(ultima.filtro).toMatch(/EncerradoEm IS NULL AND PerfilCargoId IS NULL/);
  });
  test("a migração da última criação apaga o índice velho que não tem o início", () => {
    const ultima = criacoes[criacoes.length - 1];
    const texto = semComentarios(fs.readFileSync(path.join(PASTA, ultima.nome), "utf8"));
    const apaga = texto.split(/\nGO\b/).find((b) => /DROP INDEX UX_EstruturaMandatos_Aberto/.test(b)) || "";
    expect(apaga).toMatch(/PerfilCargoId/);
    expect(apaga).toMatch(/N'Inicio'/);
  });
});
