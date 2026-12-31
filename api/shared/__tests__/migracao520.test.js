// a migração 520 (#352): a revisão dos acessos avulsos passa a 1 ano e nenhum acesso sai pelo relógio. Contra o banco de verdade: tools/e2e-localdb/e2e-352-revisao-de-acesso.js.
const fs = require("fs");
const path = require("path");

const API = path.join(__dirname, "..", "..");

test("nenhum código do servidor marca a recertificação como EXPIRADA pelo prazo: só a decisão de uma pessoa, uma linha por vez", () => {
  const arquivos = [];
  const andar = (pasta) => {
    for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === "__tests__") continue;
      const caminho = path.join(pasta, e.name);
      if (e.isDirectory()) andar(caminho);
      else if (e.name.endsWith(".js")) arquivos.push(caminho);
    }
  };
  andar(API);
  expect(arquivos.length).toBeGreaterThan(300);
  const grava = arquivos.flatMap((a) => (fs.readFileSync(a, "utf8").match(/UPDATE (dbo\.)?RecertificacoesAcesso[^`]*/g) || []).map((u) => `${path.relative(API, a).replace(/\\/g, "/")}: ${u}`));
  expect(grava).toHaveLength(1);
  expect(grava[0]).toMatch(/^GestaoCompliance\/index\.js: .*RecertificadoPor = @por.*WHERE RecertificacaoId = @id/);
});

describe("migração 520", () => {
  const texto = fs.readFileSync(path.join(API, "..", "sql", "migrations", "520_revisao_de_acesso_um_ano.sql"), "utf8");
  const codigo = texto.replace(/\/\* VOLTA-520[\s\S]*?VOLTA-520 \*\//, "").split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");
  test("mexe uma vez só: tudo dentro da conferência da regra do aviso, numa transação", () => {
    expect(codigo).toMatch(/IF NOT EXISTS \(SELECT 1 FROM dbo\.NotificacaoRegras WHERE Chave = N'REVISAO_DE_ACESSO'\)\s+BEGIN\s+BEGIN TRANSACTION;[\s\S]*COMMIT TRANSACTION;\s+END/);
    expect(codigo).toMatch(/SET XACT_ABORT ON/);
  });
  test("o prazo conta da abertura da revisão (um dia fixo), nunca do dia do deploy, e nunca encurta", () => {
    expect(codigo).toMatch(/SET Prazo = DATEADD\(YEAR, 1, CAST\(DATEADD\(HOUR, -3, CriadoEm\) AS DATE\)\)/);
    expect(codigo).toMatch(/AND Prazo < DATEADD\(YEAR, 1, CAST\(DATEADD\(HOUR, -3, CriadoEm\) AS DATE\)\)/);
  });
  test("a data de fim de verdade (cargo, delegação) não entra", () => {
    expect(codigo).not.toMatch(/AtivoAte|DelegacoesAcesso|DataFim/);
  });
  test("traz o bloco de volta", () => {
    expect(texto).toMatch(/\/\* VOLTA-520[\s\S]*VOLTA-520 \*\//);
  });
});
