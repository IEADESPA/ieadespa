// A fila de cadastros (#281): a tela e a resposta à pessoa dizem o que o sistema faz (nenhum e-mail sai para quem entra sozinho), o mínimo da faixa é o do
// servidor, e quem entrou sozinho fica à vista por 7 dias, com o dia virando à meia-noite de Belém.
const fs = require("fs");
const path = require("path");
const regras = require("../preCadastro");
const pdb = require("../preCadastroDb");

const RAIZ = path.join(__dirname, "..", "..", "..");
const ler = (...p) => fs.readFileSync(path.join(RAIZ, ...p), "utf8");
const tela = ler("front", "src", "membros", "telas", "Fila.svelte");
const visivel = tela.slice(tela.indexOf("</script>"), tela.indexOf("<style>"));
const faixa = /<div class="regra">([\s\S]*?)<\/div>/.exec(visivel)[1].replace(/<[^>]+>/g, "");

describe("o que se diz de quem entra sozinho", () => {
  test("a faixa não promete e-mail: diz que o sistema não avisa e que a secretaria passa a matrícula", () => {
    expect(faixa).not.toMatch(/recebe[^.]*e-mail/i);
    expect(faixa).toContain("O sistema não avisa a pessoa");
    expect(faixa).toContain("a secretaria passa a matrícula");
    expect(faixa).toContain("Primeiro acesso");
    expect(faixa).toContain("O Cadastro rápido sempre vai para a fila.");   // o porquê, em cadastroRapidoTela.test.js: faltam sempre dois campos
    expect(ler("app", "index.html")).toContain(">Primeiro acesso</a>");   // o nome do link da entrada
  });
  test("o mínimo da faixa é o que o servidor exige, na conta e nos nomes", () => {
    const daTela = /o mínimo \(([^)]+)\)/.exec(faixa)[1].split(/, | e /);
    const doServidor = regras.pendenciasDeCampo({}).map((c) => regras.PENDENCIAS[c].rotulo);
    expect(daTela).toHaveLength(doServidor.length);
    for (const campo of daTela) expect(doServidor.filter((r) => r.includes(campo))).toHaveLength(1);
    expect(faixa).toContain("18 anos ou mais");
    const menor = { nome: "Ana Teste", cpf: "52998224725", email: "ana@exemplo.invalid", dataNascimento: "2015-01-01", sexo: "F", estadoCivil: "SOLTEIRO", congregacaoId: 7 };
    expect(regras.pendenciasSemBanco(menor, { hojeISO: "2026-12-28" })).toEqual(["MENOR_DE_IDADE"]);
  });
  test("quem vem pelo site espera o aceite (#100): a faixa, o título da coluna e o cartão dizem isso, como o servidor faz", () => {
    expect(faixa).toContain("Quem vem pelo site espera a secretaria aceitar.");
    expect(visivel).toContain("Você confere e aceita");
    expect(tela).not.toContain("Falta dado: você completa");
    expect(tela).toContain('"confira os dados e aceite"');
    expect(regras.lerPendencias("VEIO_DO_SITE")).toEqual(["VEIO_DO_SITE"]);
  });
  test("os dados para conferir já vêm na linha da fila, com o CPF mascarado, e só esses", () => {
    const linha = pdb.mapear({ PreCadastroId: 1, Origem: "SITE", CongregacaoNome: "Vila Nova", Nome: "Ana Teste", CpfMascarado: "***.456.789-**", Cpf: "52998224725", Email: "ana@example.org", Telefone: "91988881234",
      DataNascimento: "1988-04-12", Sexo: "F", EstadoCivil: "SOLTEIRO", Situacao: "PENDENTE", Pendencias: "VEIO_DO_SITE", OrigemHash: "0123456789abcdef" }, null);
    expect(linha).toMatchObject({ cpfMascarado: "***.456.789-**", email: "ana@example.org", telefone: "91988881234", dataNascimento: "1988-04-12", sexo: "F", estadoCivil: "SOLTEIRO", podeResolver: false });
    expect(JSON.stringify(linha)).not.toMatch(/52998224725|0123456789abcdef/);
  });
  test("a resposta a quem completou pelo link: sem e-mail prometido, e uma só para todos (não revela quem já é da Igreja)", () => {
    const fonte = ler("api", "shared", "preCadastroPessoa.js");
    const respostas = [...fonte.matchAll(/sucesso: true, mensagem: (?:"([^"]+)"|([\w.]+))/g)].map((m) => m[1] || m[2]);
    expect(respostas).toEqual(["regras.MSG.COMPLETOU"]);
    expect(regras.MSG.COMPLETOU).not.toMatch(/e-mail/i);
    expect(regras.MSG.COMPLETOU).toMatch(/secretaria da sua congregação.*matrícula/);
    expect(regras.MSG.COMPLETOU).not.toMatch(/já (é|tem|existe)/i);
  });
});

describe("quem entrou sozinho nos últimos 7 dias", () => {
  test("a janela começa à meia-noite de Belém, 6 dias antes de hoje: às 21h ainda é hoje", () => {
    const esperada = { hoje: new Date("2026-12-28T03:00:00Z"), desde: new Date("2026-12-22T03:00:00Z") };
    expect(regras.janelaDosSozinhos(new Date("2026-12-28T03:00:00Z"))).toEqual(esperada);
    expect(regras.janelaDosSozinhos(new Date("2026-12-29T00:30:00Z"))).toEqual(esperada);   // 21h30 do dia 28 em Belém
    expect(regras.janelaDosSozinhos(new Date("2026-12-29T03:00:00Z")).hoje).toEqual(new Date("2026-12-29T03:00:00Z"));
  });

  function banco() {
    const visto = { entradas: {}, texto: "" };
    const pedido = { input(n, t, v) { visto.entradas[n] = v; return pedido; }, async query(t) { visto.texto = t; return { recordsets: [[{ total: 60, hoje: 2 }], []] }; } };
    return { visto, pool: { request: () => pedido } };
  }
  const GERAL = { nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] };
  test("a caixa \"descartados\": os 7 dias, os mais novos primeiro, com quem descartou e o motivo; o nome de quem decidiu só vem nela", async () => {
    const { visto, pool } = banco();
    expect(await pdb.listar(pool, GERAL, { caixa: "descartados", porPagina: 50 })).not.toHaveProperty("hoje");
    expect(visto.texto.match(/p\.Situacao IN \(N'DESCARTADO'\) AND p\.DecididoEm >= @desde/g)).toHaveLength(2);
    expect(visto.texto).toContain("ORDER BY p.DecididoEm DESC, p.PreCadastroId DESC");
    expect(visto.entradas.desde).toEqual(regras.janelaDosSozinhos().desde);
    const linha = { PreCadastroId: 1, Origem: "SITE", Nome: "Ana Teste", MotivoDescarte: "Cadastro falso", DecididoPorNome: "Rute Teste" };
    expect(pdb.mapear({ ...linha, Situacao: "DESCARTADO" }, GERAL)).toMatchObject({ motivoDescarte: "Cadastro falso", descartadoPor: "Rute Teste", podeResolver: false });
    expect(pdb.mapear({ ...linha, Situacao: "ACEITO" }, GERAL)).not.toHaveProperty("descartadoPor");
  });
  test("o descartado menor de 18 anos, ou sem a data de nascimento, vem do servidor sem o celular e sem o e-mail; o adulto e quem está na fila, com eles", () => {
    const { hojeBrasilia } = require("../dataBrasilia");
    const [a, resto] = [Number(hojeBrasilia().slice(0, 4)), hojeBrasilia().slice(4)];
    const linha = (DataNascimento, Situacao) => pdb.mapear({ PreCadastroId: 1, Origem: "SITE", Nome: "Ana Teste", Email: "ana@example.org", Telefone: "91988881234", DataNascimento, Situacao }, GERAL);
    const contato = (l) => [l.email, l.telefone];
    expect(contato(linha(`${a - 10}-01-01`, "DESCARTADO"))).toEqual([null, null]);
    if (resto !== "-02-29") expect(contato(linha(`${a - 18}${resto}`, "DESCARTADO"))).toEqual(["ana@example.org", "91988881234"]);   // faz 18 hoje
    expect(contato(linha(null, "DESCARTADO"))).toEqual([null, null]);   // sem saber a idade, o sistema não supõe que é adulto
    expect(contato(linha(null, "PENDENTE"))).toEqual(["ana@example.org", "91988881234"]);
    expect(contato(linha(`${a - 10}-01-01`, "PENDENTE"))).toEqual(["ana@example.org", "91988881234"]);   // na fila, a secretaria fala com o responsável
  });
  test("a tela mostra os descartados só para ler: nenhum botão de reabrir, e a lista só é pedida quando a pessoa abre", () => {
    expect(tela).toContain('caixa: "descartados"');
    expect(visivel).toContain("Descartados em 7 dias");
    expect(visivel).not.toMatch(/reabrir|restaurar|desfazer/i);
  });
  test("o aviso do aceite, com a matrícula, é anunciado pelo leitor de tela", () => {
    expect(ler("app", "index.html")).toContain('<div id="toastContainer" role="status" aria-live="polite" aria-atomic="false"></div>');
  });
  test("a caixa \"sozinhos\": o aceite automático e quem veio pelo site e a secretaria aceitou, desde o começo da janela, os mais novos primeiro, com a conta de hoje do banco", async () => {
    const { visto, pool } = banco();
    const r = await pdb.listar(pool, GERAL, { caixa: "sozinhos", porPagina: 50 });
    expect(r).toMatchObject({ total: 60, hoje: 2, porPagina: 50 });
    expect(visto.texto.match(/\(p\.DecididoComo = N'AUTOMATICO' OR p\.Origem = N'SITE'\) AND p\.DecididoEm >= @desde/g)).toHaveLength(2);   // na conta e na lista
    expect(visto.texto).toContain("ORDER BY p.DecididoEm DESC, p.PreCadastroId DESC");
    expect(visto.entradas.desde).toEqual(regras.janelaDosSozinhos().desde);
    expect(visto.entradas.hoje).toEqual(regras.janelaDosSozinhos().hoje);
  });
  test("a fila com mais de 50 (o I-2 do portão da #281): o servidor lê até 1.000 do começo, numa leitura só; a tela cresce de 50 em 50, até o mesmo teto", async () => {
    const lidos = async (caixa, porPagina) => { const { visto, pool } = banco(); await pdb.listar(pool, GERAL, { caixa, porPagina }); return visto.entradas.trazer; };
    expect([await lidos("fila", 100), await lidos("fila", 999999), await lidos("sozinhos", 100)]).toEqual([100, 1000, 100]);
    expect([await lidos("aceitos", 999999), await lidos("descartados", 999999), await lidos("fila", undefined)]).toEqual([50, 1000, 30]);
    expect(tela).toMatch(/const PASSO = 50, TETO = 1000;/);
    expect(tela).toContain('caixa: "fila", porPagina: limite');
  });
  test("a contagem da tela é a do servidor, a mesma do menu", () => {
    expect(tela).toContain("filaTotal = contadores.fila = f.dados.total;");
    expect(tela.match(/numero\(fila\.length\)/g)).toHaveLength(1);   // só no "Mostrando 50 de 210"
    expect(visivel).toContain("Mostrando ${numero(fila.length)} de ${numero(filaTotal)}: primeiro os que repetem outro cadastro, depois os mais antigos.");
  });
  test("as outras caixas não mudam", async () => {
    const { visto, pool } = banco();
    expect(await pdb.listar(pool, GERAL, { caixa: "aceitos" })).not.toHaveProperty("hoje");
    expect(visto.texto).not.toMatch(/DecididoComo =|Origem =|@desde|@hoje/);
    expect(visto.texto).toContain("p.CriadoEm, p.PreCadastroId OFFSET");
  });
  test("a tela pede essa caixa, não calcula o dia por conta própria e diz o período em cada número", () => {
    expect(tela).toContain('caixa: "sozinhos"');
    expect(tela).not.toMatch(/toISOString|caixa: "aceitos"/);
    expect(visivel).toContain("Entraram sozinhos ou pelo site em 7 dias");
    expect(visivel).toContain("Ninguém nos últimos 7 dias.");
    expect(visivel).not.toMatch(/Entraram sozinhos hoje|Ninguém ainda hoje|mais hoje/);
  });
  test("a importação do sistema pago não passa pela fila: só preCadastroDb grava pré-cadastro, e a importação nem o cita", () => {
    const shared = path.join(RAIZ, "api", "shared");
    const rotas = fs.readdirSync(path.join(RAIZ, "api")).map((d) => path.join(RAIZ, "api", d, "index.js")).filter((f) => fs.existsSync(f));
    const arquivos = [...fs.readdirSync(shared).filter((f) => f.endsWith(".js")).map((f) => path.join(shared, f)), ...rotas];
    const base = (f) => path.relative(path.join(RAIZ, "api"), f).replace(/\\/g, "/");
    expect(arquivos.filter((f) => /INSERT INTO PreCadastros/.test(fs.readFileSync(f, "utf8"))).map(base)).toEqual(["shared/preCadastroDb.js"]);
    const daImportacao = arquivos.filter((f) => /importa/i.test(base(f)));
    expect(daImportacao.length).toBeGreaterThan(2);
    expect(daImportacao.filter((f) => /PreCadastros|preCadastroDb/.test(fs.readFileSync(f, "utf8"))).map(base)).toEqual([]);
  });
});
