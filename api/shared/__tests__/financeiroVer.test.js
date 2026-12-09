// "financeiro_ver" (issue #142, decisão do Presidente de 09/12/2026): o Presidente e o Secretário Geral só VEEM o Financeiro; quem lança, fecha e paga é a
// Tesouraria Geral. A permissão de ver vale como "financeiro" só num pedido de LEITURA (GET ou HEAD), decidido num lugar só (shared/auth.js: a marca de
// leitura posta pelo exigirLogin e herdada pelas visões). Gravar (POST, PUT, PATCH, DELETE) com ela dá 403, como quem não tem permissão nenhuma.
const auth = require("../auth");

let n = 0;
const sessao = (permissoes, extra = {}) => auth.reassinarSessao({ membroId: 9142, sid: `fin-ver-${++n}`, nome: "Presidente de Teste", via: "SENHA",
  nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes, ...extra });
const pedido = (method, token) => ({ method, headers: { "x-auth-token": token } });

describe("financeiro_ver: ver o Financeiro sem lançar, fechar nem pagar (#142)", () => {
  test("GET numa rota que pede \"financeiro\" passa com financeiro_ver", () => {
    const ctx = {};
    const v = auth.exigirPermissao(pedido("GET", sessao(["financeiro_ver"])), ctx, "financeiro");
    expect(v).not.toBeNull();
    expect(ctx.res).toBeUndefined();
  });

  test.each(["POST", "PUT", "PATCH", "DELETE"])("%s numa rota que pede \"financeiro\" dá 403 com financeiro_ver", (metodo) => {
    const ctx = {};
    const v = auth.exigirPermissao(pedido(metodo, sessao(["financeiro_ver"])), ctx, "financeiro");
    expect(v).toBeNull();
    expect(ctx.res.status).toBe(403);
  });

  test("HEAD e o método em letra minúscula também são leitura; método ausente não é", () => {
    expect(auth.exigirPermissao(pedido("HEAD", sessao(["financeiro_ver"])), {}, "financeiro")).not.toBeNull();
    expect(auth.exigirPermissao(pedido("get", sessao(["financeiro_ver"])), {}, "financeiro")).not.toBeNull();
    const ctx = {};
    expect(auth.exigirPermissao(pedido(undefined, sessao(["financeiro_ver"])), ctx, "financeiro")).toBeNull();
    expect(ctx.res.status).toBe(403);
  });

  test("exigirAlgumaPermissao com \"financeiro\" na lista: a leitura passa, a gravação não", () => {
    expect(auth.exigirAlgumaPermissao(pedido("GET", sessao(["financeiro_ver"])), {}, ["financeiro", "conselho_fiscal"])).not.toBeNull();
    const ctx = {};
    expect(auth.exigirAlgumaPermissao(pedido("POST", sessao(["financeiro_ver"])), ctx, ["financeiro", "conselho_fiscal"])).toBeNull();
    expect(ctx.res.status).toBe(403);
  });

  test("dentro da rota, a visão do GET responde \"tem financeiro\"; a do POST não", () => {
    const naLeitura = auth.exigirLogin(pedido("GET", sessao(["financeiro_ver", "pessoas"])), {});
    expect(auth.temPermissao(naLeitura, "financeiro")).toBe(true);
    expect(auth.visaoDaPermissao(naLeitura, "financeiro")).not.toBeNull();
    const naGravacao = auth.exigirLogin(pedido("POST", sessao(["financeiro_ver", "pessoas"])), {});
    expect(auth.temPermissao(naGravacao, "financeiro")).toBe(false);
    expect(auth.visaoDaPermissao(naGravacao, "financeiro")).toBeNull();
  });

  test("a marca de leitura passa de visão em visão (a visão de outra permissão e a estreitada)", () => {
    const usuario = auth.exigirLogin(pedido("GET", sessao(["financeiro_ver", "pessoas"])), {});
    const dePessoas = auth.visaoDaPermissao(usuario, "pessoas");
    expect(auth.temPermissao(dePessoas, "financeiro")).toBe(true);
    const estreitada = auth.restringirVisao(usuario, (c) => c.nivel === "GLOBAL");
    expect(auth.temPermissao(estreitada, "financeiro")).toBe(true);
  });

  test("a marca não aparece no JSON da sessão (não é dado da pessoa)", () => {
    const usuario = auth.exigirLogin(pedido("GET", sessao(["financeiro_ver"])), {});
    expect(Object.keys(usuario)).not.toContain("_leitura");
    expect(JSON.stringify(usuario)).not.toContain("leitura");
  });

  test("financeiro_ver não abre nenhuma outra permissão além das do Financeiro, nem na leitura", () => {
    for (const outra of ["pessoas", "conselho_fiscal", "disciplina", "financeiro_ver_x"]) {
      const ctx = {};
      expect(auth.exigirPermissao(pedido("GET", sessao(["financeiro_ver"])), ctx, outra)).toBeNull();
      expect(ctx.res.status).toBe(403);
    }
  });

  test("a tesouraria dos departamentos (\"tesouraria_departamental\") também é Financeiro: ver sim, lançar e pagar não", () => {
    expect(auth.exigirPermissao(pedido("GET", sessao(["financeiro_ver"])), {}, "tesouraria_departamental")).not.toBeNull();
    for (const metodo of ["POST", "PUT"]) {
      const ctx = {};
      expect(auth.exigirPermissao(pedido(metodo, sessao(["financeiro_ver"])), ctx, "tesouraria_departamental")).toBeNull();
      expect(ctx.res.status).toBe(403);
    }
    const naLeitura = auth.exigirLogin(pedido("GET", sessao(["financeiro_ver"])), {});
    expect(auth.temPermissao(naLeitura, "tesouraria_departamental")).toBe(true);
  });

  test("quem tem \"financeiro\" de verdade continua lançando (POST passa)", () => {
    expect(auth.exigirPermissao(pedido("POST", sessao(["financeiro"])), {}, "financeiro")).not.toBeNull();
    expect(auth.exigirPermissao(pedido("GET", sessao(["financeiro"])), {}, "financeiro")).not.toBeNull();
  });

  test("sem nenhuma das duas, nem a leitura passa", () => {
    const ctx = {};
    expect(auth.exigirPermissao(pedido("GET", sessao(["pessoas"])), ctx, "financeiro")).toBeNull();
    expect(ctx.res.status).toBe(403);
  });

  test("o escopo da leitura é o da concessão que tem financeiro_ver (não o de outro papel)", () => {
    const token = auth.reassinarSessao({ membroId: 9143, sid: "fin-ver-escopo", via: "SENHA", nivel: "CONGREGACAO", escopoCongregacoes: ["Alfa"], permissoes: [],
      concessoes: [
        { origem: "PROPRIA", nivel: "CONGREGACAO", escopoCongregacoes: ["Alfa"], permissoes: ["financeiro_ver"] },
        { origem: "PROPRIA", nivel: "CONGREGACAO", escopoCongregacoes: ["Beta"], permissoes: ["pessoas"] }
      ] });
    const v = auth.exigirPermissao(pedido("GET", token), {}, "financeiro");
    expect(v.escopoCongregacoes).toEqual(["Alfa"]);
  });
});
