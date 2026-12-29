// Financeiro (revisão de 23/11/2026, I3): a regra 3 do banco (api/CLAUDE.md, "Banco (SQL Server)") nas migrações do Financeiro (faixa 200+).
// Toda chave estrangeira das tabelas Fin* tem um índice que começa por ela (a chave primária, um UNIQUE ou um CREATE INDEX), menos a de
// "quem registrou" (CriadoPor, RegistradoPor, DesfeitaPor; no dízimo digital da 206, quem ligou e quem excluiu: LigadoPor, ExcluidoPor; no
// repasse da 207, quem mandou e quem aceitou: MandadoPor, AceitoPor; no caixa da 208, quem anotou que a espécie virou Pix: AnotadoPor; no saldo de
// abertura da 209, quem lançou: LancadoPor; no rateio da 213, quem fez e quem estornou: FeitoPor, EstornadoPor; no fechamento do mês da 215, quem
// respondeu ao problema, quem pediu a correção ou a reabertura e quem registrou o Ministério: Por, PedidaPor, MinisterioPor),
// que a regra dispensa. Sem o índice, a junção e o "apagar o pai" varrem a tabela.
// A prova no banco de verdade é o e2e-200 (sys.index_columns depois de a 200 e a 201 rodarem duas vezes).
const fs = require("fs");
const path = require("path");

const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
// nas despesas da 219 (#137): quem anexou a nota, quem decidiu (a Geral), o Presidente, quem pagou, quem desligou o tipo e quem mudou o valor do
// Presidente: NotaPor, DecididoPor, PresidentePor, PagoPor, DesligadoPor, MudadoPor
const QUEM_REGISTROU = new Set(["CriadoPor", "RegistradoPor", "DesfeitaPor", "LigadoPor", "ExcluidoPor", "MandadoPor", "AceitoPor", "AnotadoPor", "LancadoPor", "FeitoPor", "EstornadoPor", "Por", "PedidaPor", "MinisterioPor",
  "NotaPor", "DecididoPor", "PresidentePor", "PagoPor", "DesligadoPor", "MudadoPor"]);

function lerMigracoesDoFinanceiro() {
  return fs.readdirSync(PASTA).filter((n) => /^2\d\d_.*\.sql$/.test(n)).sort().map((n) => ({ nome: n, texto: fs.readFileSync(path.join(PASTA, n), "utf8") }));
}

// as tabelas Fin* com as chaves estrangeiras e as colunas que já começam um índice (a chave primária e os UNIQUE da própria tabela)
function tabelasEChaves(migracoes) {
  const tabelas = new Map();
  for (const { texto } of migracoes) {
    for (const m of texto.matchAll(/CREATE TABLE dbo\.(Fin\w+)\s*\(([\s\S]*?)\n\s*\);/g)) {
      const [, tabela, corpo] = m;
      const chaves = [...corpo.matchAll(/^\s*(\w+)\s+INT\b[^\n]*\bREFERENCES\b/gm)].map((x) => x[1]);
      const comeca = new Set();
      const pk = corpo.match(/^\s*(\w+)\s+INT IDENTITY PRIMARY KEY/m);
      if (pk) comeca.add(pk[1]);
      for (const u of corpo.matchAll(/CONSTRAINT\s+\w+\s+UNIQUE\s*\(\s*(\w+)/g)) comeca.add(u[1]);
      // a chave primária composta (CONSTRAINT PK_... PRIMARY KEY (Coluna, ...)): a primeira coluna começa o índice dela
      for (const u of corpo.matchAll(/CONSTRAINT\s+\w+\s+PRIMARY KEY\s*\(\s*(\w+)/g)) comeca.add(u[1]);
      tabelas.set(tabela, { chaves, comeca });
    }
  }
  // a coluna nova de uma migração seguinte (ALTER TABLE dbo.FinX ADD Coluna INT ... REFERENCES ...)
  for (const { texto } of migracoes) {
    for (const m of texto.matchAll(/ALTER TABLE dbo\.(Fin\w+)\s+ADD\s+(\w+)\s+INT\b[^\n]*\bREFERENCES\b/g)) {
      const t = tabelas.get(m[1]);
      if (t && !t.chaves.includes(m[2])) t.chaves.push(m[2]);
    }
    // a chave estrangeira composta (ALTER TABLE dbo.FinX WITH CHECK ADD CONSTRAINT FK_... FOREIGN KEY (Coluna, ...)): conta a primeira coluna
    for (const m of texto.matchAll(/ALTER TABLE dbo\.(Fin\w+)\s+WITH CHECK ADD CONSTRAINT\s+\w+\s+FOREIGN KEY\s*\(\s*(\w+)/g)) {
      const t = tabelas.get(m[1]);
      if (t && !t.chaves.includes(m[2])) t.chaves.push(m[2]);
    }
  }
  return tabelas;
}

// os índices criados em qualquer migração do Financeiro: tabela → as colunas que começam um índice
function indicesCriados(migracoes) {
  const porTabela = new Map();
  for (const { texto } of migracoes) {
    for (const m of texto.matchAll(/CREATE\s+(?:UNIQUE\s+)?(?:NONCLUSTERED\s+)?INDEX\s+\w+\s+ON\s+dbo\.(\w+)\s*\(\s*(\w+)/gi)) {
      if (!porTabela.has(m[1])) porTabela.set(m[1], new Set());
      porTabela.get(m[1]).add(m[2]);
    }
  }
  return porTabela;
}

describe("as migrações do Financeiro: índice em toda chave estrangeira (regra 3 do banco)", () => {
  const migracoes = lerMigracoesDoFinanceiro();
  const tabelas = tabelasEChaves(migracoes);
  const indices = indicesCriados(migracoes);

  test("a leitura das migrações acha as tabelas e as chaves (o teste não passa por não achar nada)", () => {
    expect(migracoes.length).toBeGreaterThan(0);
    expect(tabelas.get("FinBlocos").chaves).toEqual(expect.arrayContaining(["LoteId", "CongregacaoId"]));
    expect(tabelas.get("FinLivroBlocos").chaves).toEqual(expect.arrayContaining(["LoteId", "BlocoId", "CongregacaoId", "PessoaMembroId", "RegistradoPor"]));
    // a regra de 24/11 (a devolução parcial): cada folha guarda a entrega que a usou, e a entrada guarda a entrega que ela fecha
    expect(tabelas.get("FinFolhas").chaves).toContain("SaidaId");
    expect(tabelas.get("FinLivroBlocos").chaves).toContain("SaidaId");
  });

  test("toda chave estrangeira das tabelas Fin* começa um índice (menos a de quem registrou)", () => {
    const faltam = [];
    for (const [tabela, { chaves, comeca }] of tabelas) {
      const criados = indices.get(tabela) || new Set();
      for (const coluna of chaves) {
        if (QUEM_REGISTROU.has(coluna) || comeca.has(coluna) || criados.has(coluna)) continue;
        faltam.push(`${tabela}.${coluna}`);
      }
    }
    expect(faltam).toEqual([]);
  });

  test("todo índice e toda tabela nova nascem só se não existirem (a migração roda a cada deploy)", () => {
    for (const { nome, texto } of migracoes) {
      const criacoes = [...texto.matchAll(/CREATE\s+(?:UNIQUE\s+)?(?:NONCLUSTERED\s+)?INDEX\s+(\w+)/gi)].map((x) => x[1]);
      for (const indice of criacoes) expect(`${nome}: ${texto.includes(`name = N'${indice}'`) ? "com" : "SEM"} IF NOT EXISTS para ${indice}`).toBe(`${nome}: com IF NOT EXISTS para ${indice}`);
      const tabelasNovas = [...texto.matchAll(/CREATE TABLE dbo\.(\w+)/g)].map((x) => x[1]);
      for (const t of tabelasNovas) expect(texto.includes(`OBJECT_ID(N'dbo.${t}', N'U') IS NULL`)).toBe(true);
      const restricoes = [...texto.matchAll(/ADD CONSTRAINT\s+(\w+)/g)].map((x) => x[1]);
      for (const r of restricoes) expect(`${nome}: ${texto.includes(`name = N'${r}'`) ? "com" : "SEM"} IF NOT EXISTS para ${r}`).toBe(`${nome}: com IF NOT EXISTS para ${r}`);
    }
  });
});

// Revisão de 24/11/2026 (m2): o banco confere a quem a SaidaId aponta (uma SAÍDA do mesmo bloco) e a faixa contra o bloco. As chaves são
// declarativas (nada de gatilho: as gravações usam INSERT ... OUTPUT INSERTED sem INTO, que o SQL Server recusa em tabela com gatilho). O que
// cada uma recusa de verdade está no e2e-200 (INSERT direto, com o nome da restrição na recusa).
describe("a 202: a SaidaId e a faixa conferidas no banco (revisão m2)", () => {
  const migracoes = lerMigracoesDoFinanceiro();
  const a202 = (migracoes.find((m) => m.nome.startsWith("202_")) || { texto: "" }).texto;
  const sem = (t) => t.replace(/\s+/g, " ");

  test("a migração 202 existe e nenhuma migração do Financeiro cria gatilho", () => {
    expect(a202).not.toBe("");
    for (const { nome, texto } of migracoes) expect(`${nome}: ${/CREATE\s+TRIGGER/i.test(texto) ? "com" : "sem"} gatilho`).toBe(`${nome}: sem gatilho`);
  });

  test("a SaidaId da entrada, da folha e da exceção desfeita aponta para uma SAÍDA do mesmo bloco", () => {
    expect(sem(a202)).toContain("CREATE UNIQUE INDEX UX_FinLivroBlocos_SaidaDoBloco ON dbo.FinLivroBlocos (RegistroId, BlocoId, Tipo);");
    for (const tabela of ["FinLivroBlocos", "FinFolhas", "FinFolhasDesfeitas"]) {
      expect(sem(a202)).toContain(`ALTER TABLE dbo.${tabela} ADD SaidaTipo AS CAST(N'SAIDA' AS NVARCHAR(10)) PERSISTED;`);
      expect(sem(a202)).toContain(`ALTER TABLE dbo.${tabela} WITH CHECK ADD CONSTRAINT FK_${tabela}_SaidaDoBloco FOREIGN KEY (SaidaId, BlocoId, SaidaTipo) REFERENCES dbo.FinLivroBlocos (RegistroId, BlocoId, Tipo);`);
    }
  });

  test("a faixa da saída e da entrada parcial fica dentro do bloco e vai até a última folha dele", () => {
    expect(sem(a202)).toContain("CREATE UNIQUE INDEX UX_FinBlocos_Faixa ON dbo.FinBlocos (BlocoId, PrimeiraFolha, UltimaFolha);");
    expect(sem(a202)).toContain("ALTER TABLE dbo.FinLivroBlocos WITH CHECK ADD CONSTRAINT FK_FinLivroBlocos_FaixaDoBloco FOREIGN KEY (BlocoId, BlocoPrimeiraFolha, UltimaFolha) REFERENCES dbo.FinBlocos (BlocoId, PrimeiraFolha, UltimaFolha);");
    expect(sem(a202)).toContain("CHECK ((PrimeiraFolha IS NULL AND BlocoPrimeiraFolha IS NULL) OR (PrimeiraFolha IS NOT NULL AND BlocoPrimeiraFolha IS NOT NULL AND PrimeiraFolha >= BlocoPrimeiraFolha))");
    // o acerto das linhas de antes vem ANTES das restrições (WITH CHECK confere todas as linhas)
    const acerto = a202.indexOf("SET l.BlocoPrimeiraFolha = b.PrimeiraFolha");
    expect(acerto).toBeGreaterThan(0);
    expect(acerto).toBeLessThan(a202.indexOf("ADD CONSTRAINT FK_FinLivroBlocos_FaixaDoBloco"));
    expect(acerto).toBeLessThan(a202.indexOf("ADD CONSTRAINT CK_FinLivroBlocos_FaixaNoBloco"));
  });
});
