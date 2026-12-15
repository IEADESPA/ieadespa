// A conferência da permissão do juntar fichas (#110): a leitura que diz, sem mudar nada no banco, se o usuário conectado tem o ALTER que o juntar
// (DISABLE TRIGGER) e o desfazer (SET IDENTITY_INSERT) pedem. A saída vai para o registro público do GitHub: só números e o veredito.
const { CONSULTA, veredito, linhasDoRelatorio, motivoDaFalha } = require("../permissaoJuntar");

describe("permissaoJuntar: o veredito", () => {
  test("ALTER no esquema e nenhuma tabela sem ALTER: pode juntar e desfazer", () => {
    expect(veredito({ alterNoEsquema: 1, tabelasSemAlter: 0, tabelas: 300 })).toEqual({ ok: true, codigo: "PERMISSAO_OK" });
  });

  test("sem o ALTER no esquema: falta", () => {
    expect(veredito({ alterNoEsquema: 0, tabelasSemAlter: 300, tabelas: 300 })).toEqual({ ok: false, codigo: "FALTA_ALTER_NO_ESQUEMA" });
  });

  test("ALTER no esquema, mas uma tabela negada: falta (a negação numa tabela só derruba a junção que passa por ela)", () => {
    expect(veredito({ alterNoEsquema: 1, tabelasSemAlter: 1, tabelas: 300 })).toEqual({ ok: false, codigo: "FALTA_ALTER_EM_TABELA" });
  });

  test("sem resposta, sem tabela ou com valor estranho: nunca diz que está tudo bem", () => {
    expect(veredito(null).ok).toBe(false);
    expect(veredito(undefined).ok).toBe(false);
    expect(veredito({}).ok).toBe(false);
    expect(veredito({ alterNoEsquema: 1, tabelasSemAlter: 0, tabelas: 0 }).ok).toBe(false);
    expect(veredito({ alterNoEsquema: "1", tabelasSemAlter: "0", tabelas: 300 }).ok).toBe(false);
    expect(veredito({ alterNoEsquema: null, tabelasSemAlter: 0, tabelas: 300 }).ok).toBe(false);
    expect(veredito({ alterNoEsquema: 1, tabelasSemAlter: null, tabelas: 300 }).ok).toBe(false);
    // cada número conferido sozinho: a contagem das tabelas como texto também não vale
    expect(veredito({ alterNoEsquema: 1, tabelasSemAlter: 0, tabelas: "300" }).ok).toBe(false);
  });
});

describe("permissaoJuntar: a consulta só lê", () => {
  // tira os textos entre aspas ('ALTER' é o nome da permissão perguntada, não um comando)
  const semTextos = CONSULTA.replace(/N?'[^']*'/g, "''");

  test("começa com SELECT e não tem comando que mude o banco nem a sessão", () => {
    expect(semTextos.trim()).toMatch(/^SELECT\b/i);
    for (const proibida of ["INSERT", "UPDATE", "DELETE", "MERGE", "ALTER", "DROP", "CREATE", "GRANT", "DENY", "REVOKE", "EXEC", "EXECUTE", "TRUNCATE", "DISABLE",
      "ENABLE", "SET", "INTO", "DECLARE", "BACKUP", "RESTORE", "DBCC", "KILL", "SHUTDOWN", "OPENROWSET", "OPENQUERY", "WAITFOR"]) {
      expect(semTextos).not.toMatch(new RegExp(`\\b${proibida}\\b`, "i"));
    }
    expect(semTextos).not.toMatch(/;/);
  });

  test("não pede o nome do usuário nem do banco (o registro das Actions é público)", () => {
    expect(CONSULTA).not.toMatch(/USER_NAME|SUSER|ORIGINAL_LOGIN|CURRENT_USER|SYSTEM_USER|SESSION_USER|DB_NAME|@@SERVERNAME/i);
  });

  test("pergunta as duas coisas que o juntar e o desfazer pedem: o ALTER no esquema e em cada tabela", () => {
    expect(CONSULTA).toMatch(/HAS_PERMS_BY_NAME\(N'dbo', N'SCHEMA', N'ALTER'\)/);
    expect(CONSULTA).toMatch(/HAS_PERMS_BY_NAME\(QUOTENAME\(.*\), N'OBJECT', N'ALTER'\) = 0/);
  });
});

describe("permissaoJuntar: o que se imprime", () => {
  test("só os números e o veredito, nada mais da linha", () => {
    const linhas = linhasDoRelatorio({ alterNoEsquema: 1, tabelasSemAlter: 0, tabelas: 312, tabelasComGatilho: 55, tabelasComNumeroAutomatico: 280,
      usuario: "usuario-secreto", servidor: "srv-secreto" }, "homologacao");
    const texto = linhas.join("\n");
    expect(texto).toContain("ambiente: homologacao");
    expect(texto).toContain("alter_no_esquema: 1");
    expect(texto).toContain("tabelas_sem_alter: 0");
    expect(texto).toContain("tabelas: 312");
    expect(texto).toContain("tabelas_com_gatilho: 55");
    expect(texto).toContain("tabelas_com_numero_automatico: 280");
    expect(linhas[linhas.length - 1]).toBe("PERMISSAO OK");
    expect(texto).not.toMatch(/secreto/);
  });

  test("a falta termina com a linha que o fluxo procura", () => {
    const linhas = linhasDoRelatorio({ alterNoEsquema: 1, tabelasSemAlter: 2, tabelas: 312, tabelasComGatilho: 55, tabelasComNumeroAutomatico: 280 }, "producao");
    expect(linhas[linhas.length - 1]).toBe("FALTA O ALTER (FALTA_ALTER_EM_TABELA)");
  });

  test("o que não é número inteiro sai como '?'", () => {
    const texto = linhasDoRelatorio({ alterNoEsquema: "1", tabelasSemAlter: 0, tabelas: 2.5, tabelasComGatilho: "x" }, "localdb").join("\n");
    expect(texto).toContain("alter_no_esquema: ?");
    expect(texto).toContain("tabelas: ?");
    expect(texto).toContain("tabelas_com_gatilho: ?");
    expect(texto).toContain("tabelas_com_numero_automatico: ?");
  });

  test("o ambiente só sai se for um dos dois conhecidos", () => {
    expect(linhasDoRelatorio({ alterNoEsquema: 1, tabelasSemAlter: 0, tabelas: 1 }, "Server=x;Password=y").join("\n")).toContain("ambiente: ?");
  });

  test("a falha de conexão diz só o código, nunca a mensagem (ela traz o servidor e o IP)", () => {
    const e = Object.assign(new Error("Cannot open server 'srv-secreto' requested by the login. Client with IP address '1.2.3.4' is not allowed"), { code: "ELOGIN", number: 40615 });
    expect(motivoDaFalha(e)).toBe("ELOGIN 40615 (o firewall do banco recusou o IP do runner: dispare de novo)");
    expect(motivoDaFalha(Object.assign(new Error("x 'srv-secreto'"), { number: 40613 }))).toBe("40613 (o banco estava pausado e não acordou a tempo: dispare de novo)");
    expect(motivoDaFalha(new Error("Login failed for user 'usuario-secreto'"))).toBe("sem código");
    expect(motivoDaFalha(Object.assign(new Error("y"), { code: "ETIMEOUT" }))).toBe("ETIMEOUT");
    // o mssql embrulha o erro do tedious: o número do SQL vem no originalError
    const embrulhado = Object.assign(new Error("Login failed 'srv-secreto'"), { code: "ELOGIN", originalError: Object.assign(new Error("ip 1.2.3.4"), { number: 40615 }) });
    expect(motivoDaFalha(embrulhado)).toBe("ELOGIN 40615 (o firewall do banco recusou o IP do runner: dispare de novo)");
  });
});

// Portão de 10/12/2026 (M-2): a tarefa manual escolhe o segredo do banco SEM atalho. Com "producao && segredoProd || segredoHomolog", o segredo da produção
// vazio (apagado ou renomeado um dia) caía no da homologação, e o relatório dizia "producao" com o veredito do outro banco. Agora, um passo por banco: o
// segredo vazio chega vazio ao script, que para ("Defina SQL_CONNECTION_STRING") e a tarefa falha.
describe("a tarefa do GitHub escolhe o segredo do banco sem cair no outro", () => {
  const fluxo = require("fs").readFileSync(require("path").join(__dirname, "../../../.github/workflows/sistema-permissao-juntar.yml"), "utf8");
  const passos = fluxo.split(/\n(?=      - )/).filter((p) => /conferir-permissao-juntar\.js/.test(p));
  test("nenhum segredo cai no outro (sem o atalho && ||)", () => {
    expect(fluxo).not.toMatch(/secrets\.[A-Z_]+\s*\|\|/);
    expect(fluxo).not.toMatch(/&&\s*secrets\./);
  });
  test.each([["producao", "AZURE_SQL_CONNECTION_STRING"], ["homologacao", "AZURE_SQL_CONNECTION_STRING_HOMOLOG"]])(
    "%s: um passo só, que roda só para ele, com o segredo dele e o nome dele no relatório", (ambiente, segredo) => {
      const dele = passos.filter((p) => new RegExp(`if: inputs\\.ambiente == '${ambiente}'`).test(p));
      expect(dele).toHaveLength(1);
      expect(dele[0]).toMatch(new RegExp(`SQL_CONNECTION_STRING: \\$\\{\\{ secrets\\.${segredo} \\}\\}\\s*$`, "m"));
      expect(dele[0]).toMatch(new RegExp(`AMBIENTE: ${ambiente}\\s*$`, "m"));
    });
  test("todo passo que confere roda para um banco só", () => {
    expect(passos).toHaveLength(2);
    for (const p of passos) expect(p).toMatch(/if: inputs\.ambiente == '(producao|homologacao)'/);
  });
});
