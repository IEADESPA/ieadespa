// Migração 303 — os papéis de acesso às decisões do Presidente de 09/12/2026 (issue #142). A migração roda a CADA deploy, sobre a produção, e os papéis são
// editáveis na tela (Catálogos › Papéis, só a Geral): por isso a regra é testada no TEXTO (como em licencaUnicaMigracao.test.js) e a prova contra o SQL Server
// está no e2e-303 (tools/e2e-localdb). O que se confere aqui:
//  (1) tudo num lote só, UMA vez (quando a funcionalidade "financeiro_ver" ainda não existe), numa transação: nos deploys seguintes nada se repete, e o que a
//      Geral mudar depois na tela fica (README 2.4);
//  (2) a disciplina sai de todo papel abaixo da Geral (Nivel diferente de GLOBAL), e cada linha tirada fica guardada para poder devolver (o Regimento, 2027);
//  (3) o Secretário Geral troca "financeiro" e "tesouraria_departamental" por "financeiro_ver" (só ver), também guardado; o Presidente continua
//      agindo no Financeiro ("em tese ele pode mexer, a depender da situação": a decisão dele, refeita em 09/12/2026);
//  (4) nenhum papel novo: quem cadastra na congregação tem o acesso pelo CARGO (a Estrutura, os perfis por cargo).
//  (5) nada se apaga: nem papel, nem liderança, nem a funcionalidade "disciplina".
const fs = require("fs");
const path = require("path");

const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
const nome = fs.readdirSync(PASTA).find((n) => n.startsWith("303_"));
const texto = nome ? fs.readFileSync(path.join(PASTA, nome), "utf8") : "";
const semComentarios = (t) => t.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");
const norm = (t) => t.replace(/\s+/g, " ").trim();
const codigo = norm(semComentarios(texto));
const lotes = semComentarios(texto).split(/^\s*GO\s*$/gim).map((l) => norm(l)).filter(Boolean);

describe("migração 303: os papéis de acesso de 09/12/2026 (#142)", () => {
  test("existe, com o nome que diz o que faz", () => {
    expect(nome).toBe("303_papeis_decisoes_0912.sql");
  });

  test("a tabela das permissões tiradas: nasce se não existir, guarda o id E o nome do papel, e não prende o papel (a Geral ainda exclui o papel sem uso em Catálogos)", () => {
    expect(codigo).toContain("IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'dbo.PapeisPermissoesRetiradas') AND type = N'U')");
    expect(codigo).toMatch(/CREATE TABLE dbo\.PapeisPermissoesRetiradas \(.*PapelId INT NOT NULL, PapelNome NVARCHAR\(100\) NOT NULL, Permissao NVARCHAR\(50\) NOT NULL, PermissoesAntes NVARCHAR\(2000\) NULL/);
    expect(codigo).not.toMatch(/REFERENCES dbo\.Papeis/);
    expect(codigo).toContain("CREATE INDEX IX_PapeisPermissoesRetiradas_Papel ON dbo.PapeisPermissoesRetiradas (PapelId)");
  });

  test("as mudanças dos papéis: num lote só, dentro de \"financeiro_ver ainda não existe\", numa transação, e a funcionalidade nova entra por último", () => {
    const lote = lotes.filter((l) => l.includes("BEGIN TRAN"));
    expect(lote).toHaveLength(1);
    const l = lote[0];
    const guarda = l.indexOf("IF NOT EXISTS (SELECT 1 FROM dbo.Funcionalidades WHERE Chave = N'financeiro_ver')");
    const tran = l.indexOf("BEGIN TRAN");
    const funcionalidade = l.indexOf("INSERT INTO dbo.Funcionalidades (Chave, Nome) VALUES (N'financeiro_ver'");
    const commit = l.indexOf("COMMIT");
    expect(guarda).toBeGreaterThanOrEqual(0);
    expect(tran).toBeGreaterThan(guarda);
    expect(funcionalidade).toBeGreaterThan(tran);
    expect(commit).toBeGreaterThan(funcionalidade);
    for (const passo of ["N'disciplina'", "N'financeiro'", "FROM dbo.Papeis p"]) expect(l.indexOf(passo)).toBeGreaterThan(tran);
    expect(lotes.filter((x) => /UPDATE \w+ SET Permissoes/.test(x))).toEqual([l]);
    expect(codigo).toContain("SET XACT_ABORT ON");
  });

  test("a disciplina sai de todo papel abaixo da Geral, guardada (com as permissões de antes) antes de sair", () => {
    const l = lotes.find((x) => x.includes("BEGIN TRAN"));
    const guardar = l.indexOf("INSERT INTO dbo.PapeisPermissoesRetiradas (PapelId, PapelNome, Permissao, PermissoesAntes, Motivo) SELECT PapelId, Nome, N'disciplina', Permissoes,");
    const tirar = l.indexOf("', ',disciplina,', ','), ',disciplina,', ',')");
    expect(guardar).toBeGreaterThanOrEqual(0);
    expect(l).toMatch(/N'disciplina'.*WHERE ISNULL\(Nivel, ''\) <> 'GLOBAL' AND \(',' \+ REPLACE\(ISNULL\(Permissoes, ''\), ' ', ''\) \+ ','\) LIKE '%,disciplina,%'/);
    expect(tirar).toBeGreaterThan(guardar);
  });

  test("o Secretário Geral: \"financeiro\" e \"tesouraria_departamental\" saem (guardados) e entra \"financeiro_ver\"; o Presidente fica como está", () => {
    const l = lotes.find((x) => x.includes("BEGIN TRAN"));
    const guardar = l.indexOf("SELECT PapelId, Nome, N'financeiro', Permissoes,");
    const tirar = l.indexOf("', ',financeiro,', ','), ',financeiro,', ',')");
    expect(guardar).toBeGreaterThanOrEqual(0);
    expect(l).toMatch(/SELECT PapelId, Nome, N'financeiro', .* FROM dbo\.Papeis WHERE Nome = N'Secretário Geral' AND/);
    expect(l).not.toContain("N'Presidente'");
    expect(tirar).toBeGreaterThan(guardar);
    expect(l.indexOf("'financeiro_ver,'")).toBeGreaterThan(tirar);
    // a tesouraria dos departamentos também lança e paga (Financeiro › Saídas): sai junto, guardada antes
    const guardarDep = l.indexOf("SELECT PapelId, Nome, N'tesouraria_departamental', Permissoes,");
    const tirarDep = l.indexOf("',tesouraria_departamental,', ','), ',tesouraria_departamental,', ',')");
    expect(guardarDep).toBeGreaterThanOrEqual(0);
    expect(l).toMatch(/SELECT PapelId, Nome, N'tesouraria_departamental', .* FROM dbo\.Papeis WHERE Nome = N'Secretário Geral' AND .* LIKE '%,tesouraria\[_\]departamental,%'/);
    expect(l).toMatch(/UPDATE p SET Permissoes = .* WHERE p\.Nome = N'Secretário Geral' AND/);
    expect(tirarDep).toBeGreaterThan(guardarDep);
  });

  test("a 096 (que dava a tesouraria dos departamentos aos dois a cada deploy) para depois da 303", () => {
    const m096 = fs.readdirSync(PASTA).find((n) => n.startsWith("096_"));
    const t096 = norm(semComentarios(fs.readFileSync(path.join(PASTA, m096), "utf8")));
    const guarda = t096.indexOf("IF NOT EXISTS (SELECT 1 FROM dbo.Funcionalidades WHERE Chave = N'financeiro_ver')");
    expect(guarda).toBeGreaterThanOrEqual(0);
    expect(t096.indexOf("UPDATE dbo.Papeis")).toBeGreaterThan(guarda);
  });

  test("nenhum papel novo (o acesso de quem cadastra na congregação vem do cargo)", () => {
    expect(codigo).not.toMatch(/INSERT INTO dbo\.Papeis\b/);
    expect(codigo).not.toContain("Secretaria da Congregação");
  });

  test("nada se apaga: nenhum DELETE, DROP ou TRUNCATE", () => {
    expect(codigo).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b/i);
  });
});
