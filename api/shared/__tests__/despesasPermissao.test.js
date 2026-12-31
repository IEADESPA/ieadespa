// A permissão própria "Despesas" (issue #137; a resposta de 18/12/2026): quem cadastra a despesa da congregação tem a permissão "despesas", que a
// Geral liga em cada cargo pela tela "Perfis de acesso" (ver × editar: "despesas_ver" só vê). Ninguém ganha o lançar de dízimos junto: o
// "despesas" não abre o Financeiro. Aqui: (1) a migração 507 (as duas caixinhas, a CHECK do perfil que cresce uma vez só e as marcas de partida
// dessa vez, que a Geral muda depois sem a reexecução desfazer); (2) o "só ver" no auth; (3) o módulo do perfil que vira a chave de acesso.
// A prova no SQL Server de verdade: o e2e-137 (tools/e2e-localdb).
const fs = require("fs");
const path = require("path");
const auth = require("../auth");
const a = require("../acessoPeloCargo");

const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
const NOME = fs.readdirSync(PASTA).find((n) => n.startsWith("507_"));
const TEXTO = NOME ? fs.readFileSync(path.join(PASTA, NOME), "utf8") : "";
const VOLTA = (TEXTO.match(/\/\* VOLTA-507([\s\S]*?)VOLTA-507 \*\//) || [])[1] || "";
const semVolta = TEXTO.replace(/\/\* VOLTA-507[\s\S]*?VOLTA-507 \*\//, "");
const semComentarios = (t) => t.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");
const norm = (t) => t.replace(/\s+/g, " ").trim();
const CODIGO = norm(semComentarios(semVolta));

describe("migração 507: a permissão própria das despesas (#137)", () => {
  test("existe, na faixa das permissões (a 500), logo depois da 506", () => {
    expect(NOME).toBe("507_permissao_despesas.sql");
  });

  test("as duas caixinhas de Catálogos › Papéis, cada uma só se não existe", () => {
    expect(CODIGO).toContain("IF NOT EXISTS (SELECT 1 FROM dbo.Funcionalidades WHERE Chave = N'despesas') INSERT INTO dbo.Funcionalidades (Chave, Nome) VALUES (N'despesas', N'");
    expect(CODIGO).toContain("IF NOT EXISTS (SELECT 1 FROM dbo.Funcionalidades WHERE Chave = N'despesas_ver') INSERT INTO dbo.Funcionalidades (Chave, Nome) VALUES (N'despesas_ver', N'");
  });

  test("o perfil do cargo aceita as despesas: a CHECK cresce só quando ainda não tem o 'despesas_ver', numa transação", () => {
    expect(CODIGO).toMatch(/IF OBJECT_ID\(N'dbo\.EstruturaPerfis', N'U'\) IS NOT NULL AND NOT EXISTS \(SELECT 1 FROM sys\.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID\(N'dbo\.EstruturaPerfis'\) AND definition LIKE N'%despesas_ver%'\) BEGIN/);
    expect(CODIGO).toContain("SET XACT_ABORT ON;");
    expect(CODIGO).toContain("BEGIN TRANSACTION;");
    expect(CODIGO).toContain("ALTER TABLE dbo.EstruturaPerfis ADD CONSTRAINT CK_EstruturaPerfis_Modulo CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura', N'despesas', N'despesas_ver'));");
    expect(CODIGO).toContain("COMMIT TRANSACTION;");
    // o nome mais longo cabe na coluna (NVARCHAR(12), migração 430)
    expect("despesas_ver".length).toBeLessThanOrEqual(12);
  });

  test("as marcas de partida entram só nessa vez (a resposta dele: o dirigente, a secretaria e a tesouraria da congregação, e a tesouraria da área)", () => {
    const bloco = CODIGO.slice(CODIGO.indexOf("BEGIN TRANSACTION;"), CODIGO.indexOf("COMMIT TRANSACTION;"));
    expect(bloco).toContain("INSERT INTO dbo.EstruturaPerfis (CargoId, Modulo)");
    for (const [nivel, nome] of [["CONGREGACAO", "Dirigente"], ["CONGREGACAO", "Secretário"], ["CONGREGACAO", "Tesoureiro"], ["AREA", "Tesoureiro da área"]]) {
      expect(bloco).toContain(`(N'${nivel}', N'${nome}')`);
    }
    // nenhum cargo da Geral (a Geral aceita e paga pelo Financeiro) nem o pastor de área
    expect(bloco).not.toMatch(/N'GERAL'|Pastor de área|Vice-dirigente|Secretário da área/);
  });

  test("nada apaga nem regrava o que a tela edita: sem DELETE, UPDATE nem DROP TABLE fora da volta", () => {
    expect(CODIGO).not.toMatch(/\bDELETE\b|\bUPDATE\b|DROP TABLE/);
  });

  test("a volta: tira as linhas das despesas dos perfis, devolve a CHECK dos três e apaga as duas caixinhas (de quem não as usa)", () => {
    expect(VOLTA).toContain("DELETE FROM dbo.EstruturaPerfis WHERE Modulo IN (N'despesas', N'despesas_ver');");
    expect(VOLTA).toContain("CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura'))");
    expect(VOLTA).toContain("DELETE FROM dbo.Funcionalidades WHERE Chave IN (N'despesas', N'despesas_ver');");
  });
});

describe("o 'só ver' das despesas no auth", () => {
  const ctx = () => ({});
  const pedido = (method, permissoes) => ({ method, headers: { "x-auth-token": auth.reassinarSessao({ membroId: 81301, sid: `dv-${method}-${permissoes.join("-")}`,
    nome: "Pessoa de Teste", via: "SENHA", nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes }) } });

  test("quem tem 'despesas_ver' passa como 'despesas' num GET, e não num POST", () => {
    expect(auth.exigirPermissao(pedido("GET", ["despesas_ver"]), ctx(), "despesas")).not.toBeNull();
    expect(auth.exigirPermissao(pedido("POST", ["despesas_ver"]), ctx(), "despesas")).toBeNull();
  });
  test("o 'despesas' não abre o Financeiro (nem o lançar de dízimos), num GET nem num POST", () => {
    expect(auth.exigirPermissao(pedido("GET", ["despesas"]), ctx(), "financeiro")).toBeNull();
    expect(auth.exigirPermissao(pedido("POST", ["despesas"]), ctx(), "financeiro")).toBeNull();
  });
  test("o 'financeiro_ver' não abre as despesas", () => {
    expect(auth.exigirPermissao(pedido("GET", ["financeiro_ver"]), ctx(), "despesas")).toBeNull();
  });
});

describe("o módulo das despesas no perfil do cargo vira a chave de acesso", () => {
  test("despesas → despesas; despesas_ver → despesas_ver; na ordem fixa, depois dos três", () => {
    expect(a.permissoesDosModulos(["despesas", "membros", "estrutura"])).toEqual(["pessoas", "estrutura", "despesas"]);
    expect(a.permissoesDosModulos(["despesas_ver", "financeiro"])).toEqual(["financeiro", "despesas_ver"]);
  });
  test("os dois juntos (a tela não deixa): fica o 'despesas', que já vê", () => {
    expect(a.permissoesDosModulos(["despesas_ver", "despesas"])).toEqual(["despesas"]);
  });
  test("o pastor de área: as despesas não mudam (só o cadastro vira 'só ver')", () => {
    expect(a.permissoesDosModulos(["membros", "despesas"], true)).toEqual(["pessoas_ver", "despesas"]);
  });
});
