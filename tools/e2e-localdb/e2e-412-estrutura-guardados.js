// e2e-412-estrutura-guardados.js — a Estrutura (FASE 10, módulo 3), F10c: OS TERMOS GUARDADOS (r35-guardados, aprovada em 27/11/2026), contra o SQL
// Server de verdade (base cenario-413). Só dados de mentira.
// Prova:
//  - só a secretaria (a permissão "estrutura"): sem sessão 401; o PIN e a Geral sem a permissão, 403; só GET; o lixo é 400 e nunca 500;
//  - a Geral vê todos os anos (os números, os anos, o filtro pelo ano, pela situação e pelo nome sem acento, em páginas de 50) e baixa o PDF de todos
//    (o Presidente); a Geral sem o cargo de Presidente ou Secretário Geral baixa só o de quem ela pôs no cargo;
//  - a situação de cada termo: valendo, esperando o aceite, encerrado no fim do ano, encerrado: outro foi posto, igreja fechada, não aceito por ele, e
//    "encerrado antes do fim" (a disciplina NUNCA aparece); o lugar com o número daquela época;
//  - a congregação (o dirigente): os termos dela por ano, os de um ano, "guardados até" (5 anos depois do fim), o PDF só de quem ele pôs no cargo e o
//    "Baixar PDF" de um termo encerrado funciona de verdade; a de fora e a que não existe, o MESMO 404;
//  - a área: os termos das congregações dela por congregação e por ano, com a que fechou ("fechada em") e o passado com a área antiga (a que mudou de área
//    leva os termos novos, os antigos ficam); abre a congregação fechada da área, nunca a de outra área (o MESMO 404);
//  - nada disso mexe em nada; nada de CPF, endereço nem texto do termo na resposta.
// `BASE=cenario-413 bash rodar.sh roteiro e2e-412-estrutura-guardados.js`.
process.env.AUTH_SECRET = "segredo-dos-termos-guardados-da-estrutura-" + "x".repeat(20);
const L = require("./lib");
const { path } = L;

const VN = "Vila Nova E2E412G", BV = "Bela Vista E2E412G", MS = "Monte Sião E2E412G", CJ = "Cidade Jardim E2E412G", FO = "Fora E2E412G";
const M = { joao: 997441, rita: 997442, natan: 997443, vera: 997444, paulo0: 997445, debora: 997446, marcos: 997447, paulo: 997448, lia: 997449, ana: 997450,
  caio: 997451, sem: 997452, pres: 997453 };
const TOKENS = {
  geral: () => L.GERAL(M.joao, ["estrutura"]),
  local: () => L.LIDER(M.rita, ["estrutura"], [VN]),
  area: () => L.LIDER(M.natan, ["estrutura"], [VN, BV], "AREA"),
  fora: () => L.LIDER(M.vera, ["estrutura"], [FO]),
  semEstrutura: () => L.GERAL(M.paulo0, ["pessoas"]),
  pin: () => L.PIN(M.debora)
};

async function principal() {
  const { ok, q, escalar, um } = L;
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const T = (quem, query = {}, metodo = "GET", acao = "guardados", id) => chamarRota("EstruturaTermos/index.js",
    { metodo, binding: { acao, id }, token: quem ? (TOKENS[quem] ? TOKENS[quem]() : quem) : undefined, query });
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4)), ant = ano - 1;
  const regras = require(path.join(L.API, "shared/estruturaTermo"));

  // a Geral antes do cenário (o banco já tem termos de outros roteiros): as contas a seguir são a diferença
  const PRES = await escalar(`SELECT TOP 1 em.MembroId FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
    WHERE ec.Nivel = N'GERAL' AND ec.Nome = N'Presidente' AND em.EncerradoEm IS NULL AND em.Inicio <= @h AND em.Fim >= @h
      AND EXISTS (SELECT 1 FROM EstruturaAcessosConfirmados ac WHERE ac.MandatoId = em.MandatoId)`, { h: hoje });
  const base = (await T("geral")).body;

  // ---------- o cenário ----------
  // a Área G1 (Vila Nova, Bela Vista e Monte Sião, que fechou em fevereiro do ano passado e se juntou a Vila Nova) e a G2 (Fora e Cidade Jardim, que veio
  // da G1 no começo deste ano e mudou de número junto)
  await q(`INSERT INTO Areas (Nome, Ativa, Numero) VALUES (N'Área G1 E2E412G', 1, 941), (N'Área G2 E2E412G', 1, 942)`);
  const G1 = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área G1 E2E412G'"), G2 = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área G2 E2E412G'");
  const maior = Number(await escalar("SELECT ISNULL(MAX(Numero), 0) FROM Congregacoes")) || 0;
  const c = {}, n = {};
  for (const [i, [nome, a]] of [[VN, G1], [BV, G1], [MS, G1], [CJ, G2], [FO, G2]].entries()) {
    n[nome] = maior + i + 1;
    await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug, Cidade, Estado) VALUES (@nome, 1, @a, @n, @slug, N'Parauapebas', N'PA')`,
      { nome, a, n: n[nome], slug: `e2e412g-${i + 1}` });
    c[nome] = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @nome", { nome });
  }
  for (const nome of [VN, BV, MS, FO]) {
    await q("INSERT INTO VinculoCongregacaoArea (CongregacaoId, AreaId, DataInicio) VALUES (@c, @a, '2020-01-01')", { c: c[nome], a: nome === FO ? G2 : G1 });
    await q("INSERT INTO EstruturaNumeroPeriodos (CongregacaoId, Numero, Desde, Ate) VALUES (@c, @n, '2020-01-01', @ate)", { c: c[nome], n: n[nome], ate: nome === MS ? `${ant}-02-28` : null });
  }
  // a Cidade Jardim: na G1 com o número antigo até o fim do ano passado; na G2 com o número de hoje desde 1º de janeiro
  const nAntigoCJ = maior + 60;
  await q(`INSERT INTO VinculoCongregacaoArea (CongregacaoId, AreaId, DataInicio, DataFim) VALUES (@c, @g1, '2020-01-01', @fim), (@c, @g2, @ini, NULL)`,
    { c: c[CJ], g1: G1, g2: G2, fim: `${ant}-12-31`, ini: `${ano}-01-01` });
  await q(`INSERT INTO EstruturaNumeroPeriodos (CongregacaoId, Numero, Desde, Ate) VALUES (@c, @velho, '2020-01-01', @ini), (@c, @n, @ini, NULL)`,
    { c: c[CJ], velho: nAntigoCJ, n: n[CJ], ini: `${ano}-01-01` });
  await q("UPDATE Congregacoes SET Ativa = 0, FechadaEm = @d, JuntadaAId = @vn WHERE CongregacaoId = @ms", { d: `${ant}-02-28`, vn: c[VN], ms: c[MS] });

  const pessoa = (id, nome, cong, sexo, cargo = null) => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, CargoMinisterial, Sexo,
       DataNascimento, DataAdmissao, Cpf, Endereco) VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @cm, @s, '1980-01-01', '2010-01-01', NULL, N'Rua de Mentira E2E412G, 1')`,
  { id, n: nome, c: cong, s: sexo, cm: cargo });
  await pessoa(M.joao, "João Geral E2E412G", c[FO], "M");
  await pessoa(M.rita, "Rita Dirigente E2E412G", c[VN], "F");
  await pessoa(M.natan, "Natan da Área E2E412G", c[VN], "M", "PASTOR");
  await pessoa(M.vera, "Vera de Fora E2E412G", c[FO], "F");
  await pessoa(M.paulo0, "Pablo Sem Estrutura E2E412G", c[FO], "M");
  await pessoa(M.debora, "Débora Lima E2E412G", c[VN], "F");
  await pessoa(M.marcos, "Marcos Vieira E2E412G", c[VN], "M");
  await pessoa(M.paulo, "Paulo Mendes E2E412G", c[VN], "M");
  await pessoa(M.lia, "Lia Moura E2E412G", c[VN], "F");
  await pessoa(M.ana, "Ana Paula Reis E2E412G", c[CJ], "F");
  await pessoa(M.caio, "Caio Dirigente E2E412G", c[CJ], "M", "PRESBITERO");
  await pessoa(M.sem, "Sem Termo E2E412G", c[VN], "M");
  await pessoa(M.pres, "Pedro Presidente E2E412G", c[FO], "M", "PASTOR");
  const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @nv AND Nome = @n", { nv: nivel, n: nome });
  const DIR = await cargo("CONGREGACAO", "Dirigente"), SEC = await cargo("CONGREGACAO", "Secretário"), TES = await cargo("CONGREGACAO", "Tesoureiro");
  const PA = await cargo("AREA", "Pastor de área");
  let cod = 0;
  const termo = async ({ cargoId, pos = 1, tipo = "CONGREGACAO", lugar, membro, ini, fim, encerradoEm = null, motivo = null, por, aceito = true }) => {
    await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, PostoPor, EncerradoEm, Motivo)
      VALUES (@c, @p, @t, @e, @m, @ini, @fim, @por, @enc, @mot)`, { c: cargoId, p: pos, t: tipo, e: lugar, m: membro, ini, fim, por, enc: encerradoEm, mot: motivo });
    const mandato = await escalar("SELECT MAX(MandatoId) FROM EstruturaMandatos WHERE MembroId = @m", { m: membro });
    const texto = `Termo de posse de mentira E2E412G ${mandato}`;
    cod += 1;
    await q(`INSERT INTO EstruturaTermos (MandatoId, Ano, Codigo, AceitoEm, AceitoComo, Texto, Resumo)
      VALUES (@m, @ano, @cod, ${aceito ? "SYSUTCDATETIME(), N'PESSOA', @texto, @resumo" : "NULL, NULL, NULL, NULL"})`,
    { m: mandato, ano: Number(ini.slice(0, 4)), cod: `E2E412G${String(cod).padStart(4, "0")}`, texto, resumo: regras.resumo(texto) });
    return escalar("SELECT TermoId FROM EstruturaTermos WHERE MandatoId = @m", { m: mandato });
  };
  const fimDe = (a) => `${a}-12-31`;
  const tr = {};
  // este ano: Vila Nova (a Rita, dirigente, e a Débora, secretária, valendo), a área (o Natan, esperando o aceite), Fora (a Vera) e Cidade Jardim (o Caio,
  // já na G2)
  tr.rita = await termo({ cargoId: DIR, lugar: c[VN], membro: M.rita, ini: `${ano}-01-01`, fim: fimDe(ano), por: M.joao });
  tr.debora = await termo({ cargoId: SEC, lugar: c[VN], membro: M.debora, ini: `${ano}-01-01`, fim: fimDe(ano), por: M.joao });
  tr.natan = await termo({ cargoId: PA, tipo: "AREA", lugar: G1, membro: M.natan, ini: `${ano}-01-01`, fim: fimDe(ano), por: M.joao, aceito: false });
  tr.vera = await termo({ cargoId: DIR, lugar: c[FO], membro: M.vera, ini: `${ano}-01-01`, fim: fimDe(ano), por: M.joao });
  tr.caio = await termo({ cargoId: DIR, lugar: c[CJ], membro: M.caio, ini: `${ano}-01-01`, fim: fimDe(ano), por: M.joao });
  // o ano passado: a Débora no fim do ano; o Marcos trocado (posto pela Rita); o Paulo não aceitou; a Lia, de Monte Sião, que fechou (posta pelo Natan);
  // a Ana, de Cidade Jardim quando era da G1, encerrada pela disciplina
  tr.deboraAnt = await termo({ cargoId: SEC, lugar: c[VN], membro: M.debora, ini: `${ant}-01-01`, fim: fimDe(ant), por: M.joao });
  tr.marcos = await termo({ cargoId: TES, lugar: c[VN], membro: M.marcos, ini: `${ant}-01-01`, fim: fimDe(ant), encerradoEm: `${ant}-04-30`, motivo: "TROCA", por: M.rita });
  tr.paulo = await termo({ cargoId: SEC, pos: 2, lugar: c[VN], membro: M.paulo, ini: `${ant}-01-01`, fim: fimDe(ant), encerradoEm: `${ant}-02-10`, motivo: "TROCA",
    por: M.joao, aceito: false });
  tr.lia = await termo({ cargoId: SEC, lugar: c[MS], membro: M.lia, ini: `${ant}-01-01`, fim: fimDe(ant), encerradoEm: `${ant}-02-28`, motivo: "FECHAMENTO", por: M.natan });
  tr.ana = await termo({ cargoId: DIR, lugar: c[CJ], membro: M.ana, ini: `${ant}-01-01`, fim: fimDe(ant), encerradoEm: `${ant}-06-01`, motivo: "DISCIPLINA", por: M.joao });
  // o Presidente confirmado (para o PDF de todos): o do banco, ou o Pedro (o João é a Geral sem o cargo)
  let pres = PRES;
  if (!pres) {
    const P = await cargo("GERAL", "Presidente");
    await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, PostoPor) VALUES (@c, 1, N'GLOBAL', NULL, @m, @ini, @fim, @m)`,
      { c: P, m: M.pres, ini: `${ano}-01-01`, fim: fimDe(ano) });
    await q("INSERT INTO EstruturaAcessosConfirmados (MandatoId, ConfirmadoPor) SELECT MandatoId, @por FROM EstruturaMandatos WHERE EscopoTipo = N'GLOBAL' AND MembroId = @m", { m: M.pres, por: M.joao });
    pres = M.pres;
  }
  const presidente = () => L.GERAL(pres, ["estrutura"]);
  const tabelas = ["EstruturaTermos", "EstruturaMandatos", "Congregacoes", "AuditLog"];
  const retrato = async () => (await Promise.all(tabelas.map((t) => um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)))).map((x) => JSON.stringify(x)).join("|");
  const nosso = (lista) => lista.filter((x) => /E2E412G/.test(x.pessoa));
  const semSegredo = (body) => !/DISCIPLINA|disciplina|Rua de Mentira|"cpf"|"endereco"|Termo de posse de mentira/.test(JSON.stringify(body));

  // ---------- quem pode ----------
  console.log("== quem pode (só a secretaria) ==");
  let antes = await retrato();
  ok((await T(null)).status === 401, "sem sessão: 401");
  for (const quem of ["pin", "semEstrutura"]) {
    const r = await T(quem), r2 = await T(quem, { congregacaoId: c[VN] }), r3 = await T(quem, { congregacaoId: 99999999 });
    ok(r.status === 403 && r2.status === 403 && JSON.stringify(r2.body) === JSON.stringify(r3.body), `${quem}: 403, o MESMO para a congregação que existe e a que não existe`,
      JSON.stringify([r.status, r2.status, r3.status]));
  }
  ok((await T("geral", {}, "POST")).status === 405, "só GET: o POST é 405");
  for (const [k, v] of [["ano", "abc"], ["ano", "1999"], ["situacao", "TODOS"], ["situacao", "valendo"], ["pagina", "0"], ["pagina", "-1"], ["congregacaoId", "1;DROP TABLE Congregacoes"],
    ["congregacaoId", "0x10"], ["q", "x".repeat(81)], ["q", "a\u0000b"], ["q", "a\u202Eb"]]) {
    const r = await T("geral", { [k]: v });
    ok(r.status === 400 && r.body.mensagem === "Pedido inválido.", `o lixo em ${k} (${JSON.stringify(v).slice(0, 24)}): 400`, JSON.stringify([r.status, r.body]));
  }
  for (const v of L.LIXO) {
    for (const k of ["ano", "situacao", "pagina", "congregacaoId", "q"]) {
      const r = await T("geral", { [k]: v });
      ok([200, 400, 404].includes(r.status), `o lixo nunca dá 500 (${k} = ${JSON.stringify(v === undefined ? "undefined" : v).slice(0, 20)})`, String(r.status));
    }
  }
  const inj = await T("geral", { q: "' OR 1=1 --" });
  ok(inj.status === 200 && inj.body.total === 0, "a injeção no nome é só um nome que não existe", JSON.stringify([inj.status, inj.body.total]));

  // ---------- a Geral ----------
  console.log("== a Geral: todos os anos, os números e os filtros ==");
  let r = await T(presidente());
  ok(r.status === 200 && r.body.vista === "geral" && r.body.nivel === "geral" && r.body.guardaAnos === 5, "a Geral: a vista de todos", JSON.stringify([r.status, r.body.vista]));
  ok(r.body.numeros.doAno - base.numeros.doAno === 5, `os termos de ${ano}: mais 5`, JSON.stringify([r.body.numeros, base.numeros]));
  ok(r.body.numeros.encerradosAnoPassado - base.numeros.encerradosAnoPassado === 4, `os de ${ant}, encerrados: mais 4 (o que não foi aceito conta à parte)`);
  ok(r.body.numeros.naoAceitosAnoPassado - base.numeros.naoAceitosAnoPassado === 1, `os não aceitos em ${ant}: mais 1`);
  ok(r.body.todos - base.todos === 10 && r.body.anos.includes(ano) && r.body.anos.includes(ant), "os 10 termos e os dois anos nos filtros");
  ok(r.body.lista.length <= 50 && r.body.porPagina === 50, "em páginas de 50");
  ok(semSegredo(r.body), "sem a disciplina, sem CPF, sem endereço, sem o texto");
  r = await T(presidente(), { q: "E2E412G" });
  const L1 = r.body.lista;
  ok(r.body.total === 10 && L1.length === 10, "o nome: os 10 do cenário", String(r.body.total));
  const de = (id) => L1.find((x) => x.termoId === id) || {};
  ok(de(tr.debora).etiqueta === "valendo" && de(tr.debora).situacao.tom === "verde" && de(tr.debora).onde === `${VN} (${n[VN]})` && de(tr.debora).rotulo === "1º secretário",
    "a Débora deste ano: valendo, em Vila Nova com o número", JSON.stringify(de(tr.debora)));
  ok(de(tr.natan).etiqueta === "esperando o aceite" && de(tr.natan).onde === "Área G1 E2E412G" && de(tr.natan).rotulo === "pastor de área" && de(tr.natan).pdf === false,
    "o Natan: esperando o aceite, na Área G1 (o PDF só depois do aceite)", JSON.stringify(de(tr.natan)));
  ok(de(tr.deboraAnt).etiqueta === `encerrado no fim do ano · 31/12`, "a Débora do ano passado: encerrado no fim do ano · 31/12", de(tr.deboraAnt).etiqueta);
  ok(de(tr.marcos).etiqueta === "encerrado: outro foi posto · 30/04", "o Marcos: encerrado: outro foi posto · 30/04", de(tr.marcos).etiqueta);
  ok(de(tr.paulo).etiqueta === "não aceito por ele · 10/02" && de(tr.paulo).situacao.tom === "verm" && de(tr.paulo).pdf === false, "o Paulo: não aceito por ele, em vermelho, sem PDF");
  ok(de(tr.lia).etiqueta === "encerrado: igreja fechada · 28/02" && de(tr.lia).onde === `${MS} (${n[MS]})`, "a Lia: igreja fechada, em Monte Sião com o número dela");
  ok(de(tr.ana).etiqueta === "encerrado antes do fim · 01/06" && de(tr.ana).onde === `${CJ} (${nAntigoCJ})`,
    "a Ana: \"encerrado antes do fim\" (a disciplina não aparece), em Cidade Jardim com o número daquela época", JSON.stringify(de(tr.ana)));
  ok(L1.filter((x) => x.pdf).length === 8 && L1.every((x) => x.qr), "o Presidente baixa o PDF dos 8 aceitos e abre todos");
  r = await T(presidente(), { q: "  paulo MENDES ", ano: String(ant), situacao: "NAO_ACEITOS" });
  ok(r.body.total === 1 && r.body.lista[0].termoId === tr.paulo, "o ano, a situação e o nome sem acento e sem maiúscula, juntos", JSON.stringify(r.body.lista));
  r = await T(presidente(), { q: "debora lima e2e412g" });
  ok(r.body.total === 2 && r.body.lista[0].ano === ano, "\"debora\" acha a Débora, o ano mais novo primeiro");
  r = await T(presidente(), { q: "E2E412G", situacao: "VALENDO" });
  ok(nosso(r.body.lista).length === 4, "os valendo: 4 (o que espera o aceite fica de fora)", String(nosso(r.body.lista).length));
  r = await T(presidente(), { q: "E2E412G", situacao: "ENCERRADOS", ano: String(ant) });
  ok(r.body.total === 4, `os encerrados de ${ant}: 4`, String(r.body.total));
  r = await T(presidente(), { q: "E2E412G", pagina: "2" });
  ok(r.body.pagina === 2 && r.body.lista.length === 0 && r.body.total === 10, "a página 2 de 10: vazia, com o total");
  r = await T("geral", { q: "E2E412G" });
  ok(r.body.lista.filter((x) => x.pdf).map((x) => x.termoId).sort().join() === [tr.rita, tr.debora, tr.vera, tr.caio, tr.deboraAnt, tr.ana].sort().join(),
    "a Geral sem o cargo de Presidente: o PDF só de quem ela pôs no cargo (e aceito)", JSON.stringify(r.body.lista.filter((x) => x.pdf).map((x) => x.pessoa)));

  // ---------- a congregação ----------
  console.log("== a congregação: os termos dela por ano ==");
  r = await T("local");
  ok(r.status === 200 && r.body.vista === "congregacao" && r.body.nivel === "local" && r.body.lugar.id === c[VN] && r.body.lugar.fechadaEm === null, "o dirigente: Vila Nova",
    JSON.stringify([r.status, r.body.vista, r.body.lugar]));
  ok(JSON.stringify(r.body.porAno.map((x) => [x.ano, x.total])) === JSON.stringify([[ano, 2], [ant, 3]]), "por ano: 2 deste ano, 3 do ano passado", JSON.stringify(r.body.porAno));
  ok(r.body.porAno[0].resumo === "2 valendo" && r.body.porAno[1].resumo === "1 no fim do ano · 1 trocado · 1 não aceito", "o resumo de cada ano", JSON.stringify(r.body.porAno));
  ok(r.body.ano === ano && r.body.encerrado === false && r.body.guardadoAte === null && r.body.lista.map((x) => x.termoId).join() === [tr.rita, tr.debora].join(),
    "abre no ano mais novo: o dirigente primeiro, a secretária depois (a ordem dos cargos)");
  r = await T("local", { ano: String(ant) });
  ok(r.body.ano === ant && r.body.encerrado === true && r.body.guardadoAte === ant + 5, `o ano passado: encerrado, guardado até ${ant + 5}`, JSON.stringify([r.body.ano, r.body.guardadoAte]));
  const pdfDe = (lista) => Object.fromEntries(lista.map((x) => [x.termoId, [x.pdf, x.qr]]));
  const pv = pdfDe(r.body.lista);
  ok(JSON.stringify(pv[tr.marcos]) === "[true,true]" && JSON.stringify(pv[tr.deboraAnt]) === "[false,true]" && JSON.stringify(pv[tr.paulo]) === "[false,true]",
    "o PDF só do Marcos (que a Rita pôs no cargo); a Débora e o Paulo, só o QR", JSON.stringify(pv));
  ok(semSegredo(r.body), "a congregação: sem segredo");
  const pdf = await T("local", {}, "GET", "pdf", String(tr.marcos));
  ok(pdf.status === 200 && pdf.headers["Content-Type"] === "application/pdf", "o \"Baixar PDF\" do termo encerrado funciona", String(pdf.status));
  ok((await T("local", {}, "GET", "pdf", String(tr.deboraAnt))).status === 404, "o PDF da Débora (posta pela Geral): 404");
  ok((await T("local", {}, "GET", "termo", String(tr.paulo))).status === 200, "o \"Só o QR\": a tela do termo abre (o que não foi aceito também)");
  for (const id of [c[MS], c[FO], c[CJ], 99999999]) {
    const x = await T("local", { congregacaoId: id }), y = await T("local", { congregacaoId: 99999998 });
    ok(x.status === 404 && JSON.stringify(x.body) === JSON.stringify(y.body), `o dirigente pede outra congregação (${id}): o MESMO 404 da que não existe`, String(x.status));
  }
  r = await T("fora");
  ok(r.body.lugar.id === c[FO] && r.body.porAno.length === 1 && r.body.lista.length === 1 && r.body.lista[0].termoId === tr.vera && r.body.lista[0].pdf === true,
    "a dirigente de Fora: só o termo dela, com o PDF (é o dela)", JSON.stringify(r.body.lista));
  ok((await T("fora", { congregacaoId: c[VN] })).status === 404, "e Vila Nova, para ela: 404");

  // ---------- a área ----------
  console.log("== a área: por congregação e por ano ==");
  r = await T("area");
  ok(r.status === 200 && r.body.vista === "area" && r.body.nivel === "area" && r.body.nome === "Área G1 E2E412G", "o pastor da área: a Área G1", JSON.stringify([r.status, r.body.vista, r.body.nome]));
  ok(JSON.stringify(r.body.numeros) === JSON.stringify({ doAno: 3, doAnoPassado: 5, meus: 1 }),
    "3 deste ano (Rita, Débora, a da área), 5 do ano passado (com Monte Sião e a Cidade Jardim de quando era da G1), 1 que ele pôs no cargo", JSON.stringify(r.body.numeros));
  const linhaDe = (id) => r.body.congregacoes.find((x) => x.id === id);
  ok(linhaDe(c[VN]) && linhaDe(c[VN]).porAno[ano] === 2 && linhaDe(c[VN]).porAno[ant] === 3 && linhaDe(c[VN]).obs === "em dia", "Vila Nova: 3 e 2, em dia",
    JSON.stringify(linhaDe(c[VN])));
  ok(linhaDe(c[BV]) && linhaDe(c[BV]).porAno[ano] === 0 && linhaDe(c[BV]).obs === `sem termos de ${ano}`, "Bela Vista: nenhum termo", JSON.stringify(linhaDe(c[BV])));
  ok(linhaDe(c[MS]) && linhaDe(c[MS]).porAno[ant] === 1 && linhaDe(c[MS]).obs === `fechada em 28/02/${ant}`, "Monte Sião, fechada, continua: \"fechada em\"", JSON.stringify(linhaDe(c[MS])));
  ok(linhaDe(c[CJ]) && linhaDe(c[CJ]).porAno[ant] === 1 && linhaDe(c[CJ]).porAno[ano] === 0 && linhaDe(c[CJ]).obs === "hoje na Área G2 E2E412G",
    "Cidade Jardim: o termo antigo fica com a G1; o novo é da G2", JSON.stringify(linhaDe(c[CJ])));
  ok(!linhaDe(c[FO]) && r.body.diretorias.length === 1 && r.body.diretorias[0].porAno[ano] === 1 && r.body.diretorias[0].obs === "1 esperando o aceite",
    "Fora não aparece; a diretoria da área, com o termo esperando o aceite", JSON.stringify(r.body.diretorias));
  ok(semSegredo(r.body), "a área: sem segredo");
  r = await T("area", { congregacaoId: c[MS] });
  ok(r.status === 200 && r.body.lugar.fechadaEm === `${ant}-02-28` && r.body.lista.length === 1 && r.body.lista[0].termoId === tr.lia && r.body.lista[0].pdf === true
    && r.body.lista[0].qr === false, "abre Monte Sião, fechada: a Lia, com o PDF (ele a pôs no cargo); a tela do termo, não (fora do alcance de hoje)", JSON.stringify(r.body.lista));
  r = await T("area", { congregacaoId: c[CJ] });
  ok(r.status === 200 && r.body.lista.map((x) => x.termoId).join() === String(tr.ana) && r.body.porAno.length === 1, "abre Cidade Jardim: só o termo de quando era da G1",
    JSON.stringify(r.body.porAno));
  r = await T("area", { congregacaoId: c[VN], ano: String(ant) });
  ok(r.status === 200 && r.body.ano === ant && r.body.lista.length === 3, "abre Vila Nova no ano passado: os 3");
  const fora = await T("area", { congregacaoId: c[FO] }), nada = await T("area", { congregacaoId: 99999999 });
  ok(fora.status === 404 && JSON.stringify(fora.body) === JSON.stringify(nada.body), "Fora (outra área): o MESMO 404 da que não existe");
  const depois = await retrato();
  ok(depois.split("|").slice(0, 3).join("|") === antes.split("|").slice(0, 3).join("|"), "olhar os termos guardados não mexeu em termo, mandato nem congregação");

  L.fim();
}

principal().catch((e) => { console.error(e); process.exit(1); });
