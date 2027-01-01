// e2e-400-estrutura-ficha.js — a Estrutura (FASE 10, módulo 3), fatia 1: a leitura do módulo novo (api/Estrutura) contra o SQL Server de verdade, com a
// migração 400. Só dados de mentira. Prova:
//  - o esquema da 400 (as colunas novas, a lista fixa dos cargos semeada uma vez só, o CHECK do mandato, o índice de um mandato aberto por cargo, posição,
//    lugar e ano, e o do ano seguinte cadastrado antes);
//  - a ficha da congregação: o número, a área, a diretoria com quem está (com o título), o vago com a data e quem saiu, o vencido em 31/12 que fica vago
//    sozinho, os pontos de culto pela ordem do dia, as pessoas do rol;
//  - a ficha da área: as congregações pelo número de abertura, o dirigente, os vagos e a situação; a diretoria da área;
//  - o início: o nível (local, área, Geral) e o texto de quem está vendo;
//  - o escopo: a local não abre outra congregação nem a área; o pastor não abre congregação de outra área; o 404 é o MESMO do que não existe;
//    quem não tem "estrutura" recebe 403; lixo no id: 400.
// Roda sobre a base cenario-400 (cenario-189 + 300, 301, 302 e a 400 duas vezes): `BASE=cenario-400 bash rodar.sh roteiro e2e-400-estrutura-ficha.js`.
const L = require("./lib");
const { ok, fim, q, escalar } = L;
const { chamarRota } = require("./lib-afm");

const M = { abel: 994001, debora: 994002, paulo: 994003, carlos: 994004, sueli: 994005, ivan: 994006, davi: 994007, otavio: 994008, crianca: 994009, cong: 994010, velho: 994011 };
const ESTR = (token, binding) => chamarRota("Estrutura/index.js", { token, binding });

async function principal() {
  console.log("== o esquema da 400 ==");
  // a base é de antes da 226 (a diretoria da Geral, #242): a rota de hoje lê a confirmação dos cargos da Geral
  await L.aplicarMigracao(226); await L.aplicarMigracao(226);
  // a #205: desde a 432 há também os dois "Outras funções com acesso" (o acesso sem cargo), fora da lista (Ativo = 0); a lista da 400 são os outros
  ok(await escalar("SELECT COUNT(*) FROM EstruturaCargos WHERE Nome <> N'Outras funções com acesso' AND Nome NOT LIKE N'% local da %' AND Nome NOT LIKE N'% de área da %' AND Nome NOT LIKE N'% geral da %'") === 23, "a lista fixa: 23 cargos (4 da congregação, 3 da área, 16 da Geral, com os da migração 226), semeada uma vez só (a 400 rodou duas vezes)");
  ok(await escalar("SELECT Posicoes FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Tesoureiro'") === 2, "o tesoureiro tem o 1º e o 2º");
  for (const col of ["Numero", "AbertaEm", "Telefone", "DadosConferidosEm", "DadosConferidosPor"]) {
    ok(await escalar(`SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Congregacoes') AND name = N'${col}'`) === 1, `Congregacoes.${col} existe`);
  }

  // o cenário: a Área E2E400 com 3 congregações (números 7, 9 e 12; a 12 sem dirigente), a Área B com 1
  await q(`DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 994001 AND 994099;
           DELETE FROM ExtensoesTenda WHERE Nome LIKE N'%E2E400%';
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 994001 AND 994099;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E400%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E400%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (N'Área E2E400', 1), (N'Área B E2E400', 1)`);
  const areaA = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E400'");
  const areaB = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área B E2E400'");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, AbertaEm, Telefone, DadosConferidosEm, Endereco, Bairro, Cidade, Estado, Cep, Slug) VALUES
    (N'Vila Nova E2E400', 1, @a, 7, '1998-03-14', N'(94) 99100-0707', '2026-05-14', N'Rua Sete, 410', N'Vila Nova', N'Parauapebas', N'PA', N'68515-000', N'vila-nova-e2e400'),
    (N'Cidade Jardim E2E400', 1, @a, 9, NULL, NULL, '2026-10-01', NULL, NULL, NULL, NULL, NULL, NULL),
    (N'Monte Sião E2E400', 1, @a, 12, NULL, NULL, '2026-10-01', NULL, NULL, NULL, NULL, NULL, NULL),
    (N'Recanto E2E400', 1, @b, 3, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)`, { a: areaA, b: areaB });
  const c = {};
  for (const r of await q("SELECT CongregacaoId, Nome FROM Congregacoes WHERE Nome LIKE N'%E2E400'")) c[r.Nome.replace(" E2E400", "")] = r.CongregacaoId;
  const vn = c["Vila Nova"], cj = c["Cidade Jardim"], ms = c["Monte Sião"], rec = c["Recanto"];
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, CargoMinisterial) VALUES
    (${M.abel}, N'Abel Nogueira E2E400', N'ATIVO', N'EM_COMUNHAO', @vn, N'M', '1970-01-01', N'PASTOR'),
    (${M.debora}, N'Débora Lima E2E400', N'ATIVO', N'EM_COMUNHAO', @vn, N'F', '1985-01-01', NULL),
    (${M.paulo}, N'Paulo Mendes E2E400', N'ATIVO', N'EM_COMUNHAO', @vn, N'M', '1980-01-01', NULL),
    (${M.carlos}, N'Carlos Dias E2E400', N'ATIVO', N'EM_COMUNHAO', @vn, N'M', '1975-01-01', NULL),
    (${M.sueli}, N'Sueli Rocha E2E400', N'ATIVO', N'EM_COMUNHAO', @vn, N'F', '1979-01-01', NULL),
    (${M.ivan}, N'Ivan Castro E2E400', N'ATIVO', N'EM_COMUNHAO', @cj, N'M', '1972-01-01', N'PRESBITERO'),
    (${M.davi}, N'Davi Teixeira E2E400', N'ATIVO', N'EM_COMUNHAO', @vn, N'M', '1965-01-01', N'PASTOR'),
    (${M.otavio}, N'Otávio Lima E2E400', N'ATIVO', N'EM_COMUNHAO', @vn, N'M', '1990-01-01', N'DIACONO'),
    (${M.crianca}, N'Criança E2E400', N'ATIVO', N'CONGREGADO', @vn, N'F', '2020-01-01', NULL),
    (${M.cong}, N'Congregado E2E400', N'ATIVO', N'CONGREGADO', @vn, N'M', '1999-01-01', NULL),
    (${M.velho}, N'Saiu E2E400', N'DESLIGADO', N'EM_COMUNHAO', @vn, N'M', '1950-01-01', NULL)`, { vn, cj });
  const cargo = async (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const dir = await cargo("CONGREGACAO", "Dirigente"), sec = await cargo("CONGREGACAO", "Secretário"), tes = await cargo("CONGREGACAO", "Tesoureiro");
  const pastor = await cargo("AREA", "Pastor de área");
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4));
  const mand = (cargoId, pos, tipo, id, membro, ini, fimD, enc, mot) => q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, EncerradoEm, Motivo)
    VALUES (@c, @p, @t, @i, @m, @ini, @fim, @enc, @mot)`, { c: cargoId, p: pos, t: tipo, i: id, m: membro, ini, fim: fimD, enc: enc || null, mot: mot || null });
  // a #230: a diretoria do ano começa em 1º de janeiro e o Carlos sai em 20/01, ou hoje, se 20/01 ainda não chegou (com 05/01 e 20/01 fixos, na primeira
  // semana do ano ninguém tinha tomado posse, e até 20/01 a saída estava no futuro)
  const jan = `${ano}-01-01`, dez = `${ano}-12-31`;
  const saida = hoje < `${ano}-01-20` ? hoje : `${ano}-01-20`;
  await mand(dir, 1, "CONGREGACAO", vn, M.abel, jan, dez);
  await mand(sec, 1, "CONGREGACAO", vn, M.debora, jan, dez);
  await mand(sec, 2, "CONGREGACAO", vn, M.paulo, jan, dez);
  await mand(tes, 1, "CONGREGACAO", vn, M.carlos, jan, dez, saida, "SAIDA_DO_ROL");
  await mand(tes, 2, "CONGREGACAO", vn, M.sueli, jan, dez);
  await mand(dir, 1, "CONGREGACAO", cj, M.ivan, jan, dez);
  await mand(dir, 1, "CONGREGACAO", ms, M.ivan, `${ano - 1}-01-05`, `${ano - 1}-12-31`);   // o de Monte Sião venceu em 31/12 do ano passado
  await mand(pastor, 1, "AREA", areaA, M.davi, jan, dez);
  await q(`INSERT INTO ExtensoesTenda (Nome, CongregacaoMaeId, Ativa, Bairro, DiaSemana, Hora, Endereco, ResponsavelMembroId) VALUES
    (N'Nova Carajás E2E400', @vn, 1, N'Nova Carajás', 6, '19:00', N'na casa do irmão Edson', NULL),
    (N'Altamira E2E400', @vn, 1, N'Altamira', 4, '19:30', N'na casa da irmã Lúcia', ${M.otavio})`, { vn });

  console.log("== o banco segura o mandato ==");
  let recusou = false;
  // a #205: desde a 412 (a troca do pastor de área com data, 08/12/2026) o índice conta também o início: dois abertos no mesmo ano com inícios diferentes o
  // banco aceita, e a sobreposição a posse barra (estruturaDb.porNoCargo, o e2e-412); com o mesmo início, o índice recusa
  try { await mand(dir, 1, "CONGREGACAO", vn, M.davi, jan, dez); } catch { recusou = true; }
  ok(recusou, "dois mandatos abertos no mesmo cargo, posição, lugar, ano e início: o índice único recusa");
  let recusouAno = false;
  try { await mand(dir, 1, "CONGREGACAO", cj, M.davi, `${ano}-03-01`, `${ano + 1}-01-10`); } catch { recusouAno = true; }
  ok(recusouAno, "o mandato que passa da virada do ano: o CHECK recusa");
  let recusouGeral = false;
  try { await mand(await cargo("GERAL", "Presidente"), 1, "GLOBAL", 5, M.davi, jan, dez); } catch { recusouGeral = true; }
  ok(recusouGeral, "o mandato da Geral com lugar: o CHECK recusa (a Geral não tem EscopoId)");
  await mand(dir, 1, "CONGREGACAO", vn, M.abel, `${ano + 1}-01-01`, `${ano + 1}-12-31`);
  ok(true, "o do ano seguinte pode ser cadastrado antes (o mesmo cargo, outro ano)");

  const geral = L.GERAL(994090, ["estrutura"]);
  const local = L.LIDER(994091, ["estrutura"], ["Vila Nova E2E400"]);
  const pastorTok = L.LIDER(994092, ["estrutura"], ["Vila Nova E2E400", "Cidade Jardim E2E400", "Monte Sião E2E400"], "AREA");
  const semEstrutura = L.GERAL(994093, ["pessoas"]);

  console.log("== a ficha da congregação ==");
  const f = await ESTR(local, { acao: "congregacoes", id: String(vn) });
  ok(f.status === 200, "a local abre a ficha dela", f.body && f.body.mensagem);
  const b = f.body;
  ok(b.congregacao.numero === 7 && b.congregacao.area && b.congregacao.area.nome === "Área E2E400" && b.congregacao.abertaEm === "1998-03-14", "o número, a área e a abertura", b.congregacao);
  ok(b.congregacao.telefone === "(94) 99100-0707" && b.congregacao.site === "ieadespa.org.br/congregacao/vila-nova-e2e400" && b.congregacao.conferidoEm === "2026-05-14", "o contato, o site e a conferência");
  const rot = b.diretoria.linhas.map((l) => l.rotulo);
  ok(JSON.stringify(rot) === JSON.stringify(["Dirigente", "Vice-dirigente", "1º secretário", "2º secretário", "1º tesoureiro", "2º tesoureiro"]), "a diretoria na ordem da lista fixa", rot);
  ok(b.diretoria.linhas[0].nome === "Pr. Abel Nogueira E2E400" && b.diretoria.linhas[0].ate === dez, "o dirigente com o título e o fim do mandato", b.diretoria.linhas[0]);
  const tes1 = b.diretoria.linhas[4];
  ok(tes1.vago && tes1.vagoDesde === saida && tes1.quemSaiu === "Carlos", "o 1º tesoureiro vago desde o dia em que o Carlos saiu", tes1);
  ok(b.diretoria.linhas[1].vago && b.diretoria.linhas[1].vagoDesde === null, "o vice que nunca teve ninguém: vago sem data");
  ok(b.diretoria.vagos === 2, "2 vagos (o vice e o 1º tesoureiro)", b.diretoria.vagos);
  ok(b.pontos.length === 2 && b.pontos[0].nome === "Altamira E2E400" && b.pontos[0].hora === "19:30" && b.pontos[0].diaSemana === 4
    && b.pontos[0].responsavel === "Dc. Otávio Lima E2E400" && b.pontos[1].diaSemana === 6, "os pontos de culto pela ordem do dia, com o responsável", b.pontos);
  ok(b.pessoas.membros === 7 && b.pessoas.congregados === 2 && b.pessoas.criancas === 1 && b.pessoas.emComunhao === 7, "as pessoas do rol (quem saiu fica de fora)", b.pessoas);

  console.log("== a ficha da área ==");
  const a = await ESTR(pastorTok, { acao: "areas", id: String(areaA) });
  ok(a.status === 200, "o pastor abre a ficha da área", a.body && a.body.mensagem);
  ok(JSON.stringify(a.body.congregacoes.map((x) => x.numero)) === "[7,9,12]", "as congregações pelo número de abertura");
  const [vnA, cjA, msA] = a.body.congregacoes;
  ok(vnA.dirigente === "Pr. Abel Nogueira E2E400" && vnA.vagos === 2 && /^(conferido|sem conferir) há \d+ meses$/.test(vnA.situacao.texto) && vnA.situacao.tom === "ouro",
    "Vila Nova: o dirigente, 2 vagos e a conferência dos dados vencida (6 meses ou mais) antes do vago", vnA);
  ok(msA.dirigente === null && msA.situacao.texto === `sem dirigente desde 01/01` && msA.situacao.tom === "verm", "Monte Sião: o dirigente venceu em 31/12 e ficou vago sozinho", msA);
  ok(cjA.dirigente === "Pb. Ivan Castro E2E400", "Cidade Jardim: o dirigente com o título", cjA);
  ok(a.body.diretoria.linhas[0].nome === "Pr. Davi Teixeira E2E400" && a.body.diretoria.vagos === 2, "a diretoria da área: o pastor e 2 vagos (secretário e tesoureiro)", a.body.diretoria);
  ok(a.body.pontos.total === 2 && a.body.pontos.congregacoes === 1, "os pontos de culto da área", a.body.pontos);

  console.log("== o início ==");
  const iL = await ESTR(local, { acao: "inicio" });
  ok(iL.status === 200 && iL.body.nivel === "local" && iL.body.escopo === "Congregação Vila Nova E2E400 · nº 7", "a local: o nível e o texto", iL.body);
  const iA = await ESTR(pastorTok, { acao: "inicio" });
  ok(iA.body.nivel === "area" && iA.body.escopo === "Área E2E400 · 3 congregações" && iA.body.areas.length === 1, "o pastor: a área inteira", iA.body);
  const iG = await ESTR(geral, { acao: "inicio" });
  ok(iG.body.nivel === "geral" && /^Secretaria Geral · \d+ congregações$/.test(iG.body.escopo), "a Geral", iG.body.escopo);

  console.log("== o escopo ==");
  const fora = await ESTR(local, { acao: "congregacoes", id: String(cj) });
  const naoExiste = await ESTR(local, { acao: "congregacoes", id: "999999" });
  ok(fora.status === 404 && naoExiste.status === 404 && JSON.stringify(fora.body) === JSON.stringify(naoExiste.body), "fora do escopo e não existe: a MESMA resposta");
  ok((await ESTR(local, { acao: "areas", id: String(areaA) })).status === 404, "a local não abre a ficha da área");
  ok((await ESTR(pastorTok, { acao: "congregacoes", id: String(rec) })).status === 404, "o pastor não abre congregação de outra área");
  ok((await ESTR(pastorTok, { acao: "areas", id: String(areaB) })).status === 404, "nem a outra área");
  ok((await ESTR(semEstrutura, { acao: "congregacoes", id: String(vn) })).status === 403, "sem 'estrutura': 403");
  for (const lixo of ["abc", "0", "-5", "1 OR 1=1", "1;DROP TABLE Areas", "<b>", "9".repeat(20)]) {
    ok((await ESTR(geral, { acao: "congregacoes", id: lixo })).status === 400, `lixo no id (${lixo.slice(0, 12)}): 400`);
  }
  ok(await escalar("SELECT COUNT(*) FROM Areas WHERE Nome LIKE N'%E2E400%'") === 2, "nada foi apagado pelo lixo");
}

principal().then(() => fim("e2e-400 (a Estrutura: a leitura)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
