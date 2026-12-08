// e2e-412-estrutura-areas.js — a Estrutura (FASE 10, módulo 3), fatia F10: A ÁREA NOVA E TROCAR O PASTOR DE ÁREA (r36-area), contra o SQL Server de
// verdade (base cenario-412). Só dados de mentira.
// Prova:
//  - a área nova (só a Geral, com a SENHA): o número seguinte, a JEA e a JUC, as congregações marcadas passam hoje (o passado fica com a área antiga; a
//    aberta hoje não fica com dois vínculos), o pastor recebe o mandato e o termo de posse; o nome repetido, a congregação com mudança marcada, a que não
//    existe, o pastor fora da comunhão ou com menos de 90 dias de membro e a senha errada não gravam nada; as sessões caem, menos a de quem criou; duas
//    ao mesmo tempo não repetem o número; o lixo nunca dá 500;
//  - trocar o pastor (só a Geral, com a SENHA, com data): o pastor de hoje segue até a véspera (o mandato não é encerrado antes da hora — o defeito da posse
//    com data no futuro), o novo recebe o termo a partir do dia; as sessões de quem tinha o cargo caem NA HORA; a troca marcada aparece na ficha da
//    congregação (r36AreaLocal) para quem a alcança, e a de fora e a que não existe recebem o MESMO 404; a troca que vale hoje encerra o de hoje (o motivo
//    TROCA) e cancela a marcada; a posse que não passa desfaz a troca (o pastor de hoje volta ao fim de antes); a mesma pessoa, 409.
// `BASE=cenario-412 bash rodar.sh roteiro e2e-412-estrutura-areas.js`.
process.env.AUTH_SECRET = "segredo-das-areas-da-estrutura-" + "x".repeat(24);
const crypto = require("crypto");
const L = require("./lib");
const { path } = L;

const A1 = "Monte Horebe E2E412A", A2 = "Betel E2E412A", A3 = "Siloé E2E412A", A4 = "Hebrom E2E412A", A5 = "Aberta Hoje E2E412A";
const M = { joao: 997321, natan: 997322, elton: 997323, otavio: 997324, ivo: 997325, novato: 997326, congregado: 997327, gilson: 997328 };
// os sids passam aos processos das corridas pelo ambiente: o filho tem de assinar a MESMA sessão de quem cria (a dele fica de pé)
const SIDS = process.env.SIDS_E2E412A ? JSON.parse(process.env.SIDS_E2E412A) : [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
process.env.SIDS_E2E412A = JSON.stringify(SIDS);
const [SID_GERAL, SID_NATAN, SID_GILSON] = SIDS;
const SENHA = "Joao-Senha-412A";
const TOKENS = {
  geral: () => L.sessao(M.joao, { via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], sid: SID_GERAL }),
  local: () => L.LIDER(M.gilson, ["estrutura"], [A1]),
  area: () => L.LIDER(M.natan, ["estrutura"], [A1, A2, A3], "AREA")
};

// as corridas de verdade: cada pedido num processo próprio, todos soltos no mesmo instante (o jeito do e2e-411)
const { spawn } = require("child_process");
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  try {
    const res = await chamarRota("EstruturaIgrejas/index.js", { metodo: spec.metodo, binding: { acao: spec.acao, id: spec.id }, token: TOKENS[spec.quem](), corpo: spec.corpo });
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: true, status: res.status, body: res.body }) + "\n");
  } catch (e) {
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: false, erro: e && e.message }) + "\n");
  }
  L.shimEncerrar();
}
async function disparar(specs) {
  const t0 = Date.now() + 7000 + specs.length * 800;
  return Promise.all(specs.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { ok: false, erro: "sem resultado" }); });
  })));
}
const somaDias = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

async function principal() {
  const { ok, q, escalar, um } = L;
  const { chamarRota } = require("./lib-afm");
  const pool = await L.obterPool();
  if (process.env.E2E_RCSI !== "0") await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  const R = (quem, metodo, acao, id, corpo, query) => chamarRota("EstruturaIgrejas/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: typeof quem === "function" ? quem() : TOKENS[quem](), corpo, query });
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4)), ontem = somaDias(hoje, -1);
  const sessao = (sid) => escalar("SELECT CAST(Encerrada AS INT) FROM SessoesAtivas WHERE SessaoId = @s", { s: sid });
  const abrir = (...sids) => q(`UPDATE SessoesAtivas SET Encerrada = 0, EncerradaEm = NULL WHERE SessaoId IN (SELECT CAST(value AS UNIQUEIDENTIFIER) FROM OPENJSON(@s))`, { s: JSON.stringify(sids) });

  // ---------- o cenário: a Área X (a 5 do desenho) com 3 congregações, a Área Y com 1, e uma aberta hoje ----------
  await q(`INSERT INTO Areas (Nome, Ativa, Numero) VALUES (N'Área X E2E412A', 1, 905), (N'Área Y E2E412A', 1, 906)`);
  const areaX = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área X E2E412A'");
  const areaY = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área Y E2E412A'");
  const maiorCong = Number(await escalar("SELECT ISNULL(MAX(Numero), 0) FROM Congregacoes WHERE Ativa = 1")) || 0;
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug, Cidade, Estado) VALUES
           (@a1, 1, @x, @n1, N'a1-e2e412a', N'Parauapebas', N'PA'), (@a2, 1, @x, @n2, N'a2-e2e412a', N'Parauapebas', N'PA'),
           (@a3, 1, @x, @n3, N'a3-e2e412a', N'Parauapebas', N'PA'), (@a4, 1, @y, @n4, N'a4-e2e412a', N'Parauapebas', N'PA'),
           (@a5, 1, @y, @n5, N'a5-e2e412a', N'Parauapebas', N'PA')`,
  { a1: A1, a2: A2, a3: A3, a4: A4, a5: A5, x: areaX, y: areaY, n1: maiorCong + 1, n2: maiorCong + 2, n3: maiorCong + 3, n4: maiorCong + 4, n5: maiorCong + 5 });
  const c = {};
  for (const r of await q("SELECT CongregacaoId, Nome FROM Congregacoes WHERE Nome LIKE N'%E2E412A'")) c[r.Nome] = r.CongregacaoId;
  // os vínculos de área: os de antes desde o ano passado; a "Aberta Hoje" desde hoje
  await q(`INSERT INTO VinculoCongregacaoArea (CongregacaoId, AreaId, DataInicio) VALUES (@c1, @x, @d), (@c2, @x, @d), (@c3, @x, @d), (@c4, @y, @d), (@c5, @y, @h)`,
    { c1: c[A1], c2: c[A2], c3: c[A3], c4: c[A4], c5: c[A5], x: areaX, y: areaY, d: `${ano - 1}-01-01`, h: hoje });
  const pessoa = (id, nome, cong, extra = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, CargoMinisterial,
       Sexo, DataNascimento, DataAdmissao) VALUES (@id, @n, N'ATIVO', @sit, @c, @cm, N'M', '1980-01-01', @adm)`,
  { id, n: nome, c: cong, sit: extra.situacao || "EM_COMUNHAO", cm: extra.cargo || null, adm: extra.admissao || "2008-01-01" });
  await pessoa(M.joao, "João Silva E2E412A", c[A4]);
  await pessoa(M.natan, "Natan Barros E2E412A", c[A1], { cargo: "PASTOR" });
  await pessoa(M.elton, "Elton Freitas E2E412A", c[A2], { cargo: "PASTOR" });
  await pessoa(M.otavio, "Otávio Reis E2E412A", c[A4], { cargo: "PASTOR" });
  await pessoa(M.ivo, "Ivo Secretário E2E412A", c[A3]);
  await pessoa(M.novato, "Nilo Novato E2E412A", c[A3], { admissao: somaDias(hoje, -10) });
  await pessoa(M.congregado, "Caio Congregado E2E412A", c[A3], { situacao: "CONGREGADO" });
  await pessoa(M.gilson, "Gilson Alves E2E412A", c[A1]);
  const cargo = async (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const PASTOR = await cargo("AREA", "Pastor de área"), SECRETARIO = await cargo("AREA", "Secretário da área");
  const mand = (cargoId, id, membro, ini, fim) => q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim)
    VALUES (@c, 1, N'AREA', @i, @m, @ini, @fim)`, { c: cargoId, i: id, m: membro, ini, fim });
  // o Pr. Natan: pastor da Área X desde o ano passado ("desde AAAA"), com o mandato deste ano começando em 01/01 (ou hoje, se hoje é 01/01)
  const inicioNatan = hoje.slice(5) === "01-01" ? hoje : `${ano}-01-01`;
  await mand(PASTOR, areaX, M.natan, `${ano - 1}-01-01`, `${ano - 1}-12-31`);
  await q("UPDATE EstruturaMandatos SET EncerradoEm = @e, Motivo = N'VENCIDO' WHERE MembroId = @m AND Inicio = @i", { e: `${ano}-01-01`, m: M.natan, i: `${ano - 1}-01-01` });
  await mand(PASTOR, areaX, M.natan, inicioNatan, `${ano}-12-31`);
  await mand(SECRETARIO, areaX, M.ivo, inicioNatan, `${ano}-12-31`);
  const natanHoje = await escalar("SELECT MandatoId FROM EstruturaMandatos WHERE MembroId = @m AND CargoId = @c AND Inicio = @i", { m: M.natan, c: PASTOR, i: inicioNatan });
  await require(path.join(L.API, "shared/senhaPessoa")).gravarSenha(pool, M.joao, SENHA);
  await q("INSERT INTO SessoesAtivas (SessaoId, MembroId) VALUES (@s, @m), (@s2, @m2), (@s3, @m3)", { s: SID_GERAL, m: M.joao, s2: SID_NATAN, m2: M.natan, s3: SID_GILSON, m3: M.gilson });
  const tabelas = ["Areas", "Congregacoes", "VinculoCongregacaoArea", "OrgaosLocais", "EstruturaMandatos", "EstruturaTermos", "SessoesAtivas"];
  const retrato = async () => (await Promise.all(tabelas.map((t) => um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)))).map((x) => JSON.stringify(x)).join("|");

  console.log("== a migração 412 (o índice do mandato aberto) ==");
  ok(await escalar(`SELECT COUNT(*) FROM sys.index_columns ic JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id
      JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
      WHERE i.name = N'UX_EstruturaMandatos_Aberto' AND i.is_unique = 1 AND i.has_filter = 1 AND c.name IN (N'Ano', N'Inicio')`) === 2,
  "um mandato aberto por cargo, posição, lugar, ano E início (o de hoje até a véspera e o novo a partir do dia)");

  // ---------- quem pode ----------
  console.log("== quem pode ==");
  for (const quem of ["local", "area"]) {
    const st = [];
    for (const [metodo, acao, id] of [["GET", "pastor"], ["GET", "area-nova"], ["POST", "area-nova"], ["GET", "trocar-pastor", areaX], ["POST", "trocar-pastor", areaX]]) {
      st.push((await R(quem, metodo, acao, id, { nome: "x", senha: SENHA }, { q: "Natan" })).status);
    }
    ok(st.every((s) => s === 403), `${quem}: a área nova e a troca são só da Geral (403)`, JSON.stringify(st));
  }

  // ---------- a busca do pastor ----------
  console.log("== a busca do pastor ==");
  let r = await R("geral", "GET", "pastor", undefined, undefined, { q: "e2e412a" });
  const achados = (r.body.pessoas || []).map((p) => p.membroId);
  ok(r.status === 200 && achados.includes(M.otavio) && !achados.includes(M.congregado), "quem está em comunhão aparece; o congregado não", JSON.stringify(achados));
  const novato = (r.body.pessoas || []).find((p) => p.membroId === M.novato);
  ok(novato && novato.aindaNaoPode && novato.podeAPartirDe === somaDias(hoje, 80), "quem tem menos de 90 dias vem com o cadeado e a data", JSON.stringify(novato));
  const otavio = (r.body.pessoas || []).find((p) => p.membroId === M.otavio);
  ok(otavio && otavio.membroDesde === "2008-01-01" && /^Pr\./.test(otavio.nome), "o nome com o título e o 'membro desde'", JSON.stringify(otavio));

  // ---------- a área nova ----------
  console.log("== a área nova ==");
  const maiorArea = Number(await escalar("SELECT MAX(Numero) FROM Areas")) || 0;
  r = await R("geral", "GET", "area-nova");
  ok(r.status === 200 && r.body.proximoNumero === maiorArea + 1 && r.body.nomeSugerido === `Área ${maiorArea + 1}`
    && r.body.congregacoes.some((x) => x.id === c[A2] && x.area && x.area.id === areaX), "o formulário: o próximo número, o nome sugerido e a área de hoje de cada uma", JSON.stringify(r.body).slice(0, 300));
  const base = { nome: "Área Treze E2E412A", pastorMembroId: M.otavio, congregacaoIds: [c[A2], c[A3], c[A5]], senha: SENHA };
  // a congregação com mudança marcada (a F10b) não passa
  await q(`INSERT INTO EstruturaMudancas (Tipo, CongregacaoId, AreaDeId, AreaId, Em, PorMembroId) VALUES (N'AREA', @c, @y, @x, @em, @p)`,
    { c: c[A4], y: areaY, x: areaX, em: somaDias(hoje, 20), p: M.joao });
  let antes = await retrato();
  for (const [rotulo, corpo, status] of [
    ["senha errada", { ...base, senha: "outra-senha" }, 422], ["sem nome", { ...base, nome: " " }, 400], ["sem pastor", { ...base, pastorMembroId: null }, 400],
    ["sem congregação", { ...base, congregacaoIds: [] }, 400], ["nome repetido", { ...base, nome: "área x e2e412a" }, 409],
    ["congregação que não existe", { ...base, congregacaoIds: [c[A2], 99999999] }, 409], ["com mudança marcada", { ...base, congregacaoIds: [c[A2], c[A4]] }, 409],
    ["pastor congregado", { ...base, pastorMembroId: M.congregado }, 422], ["pastor com menos de 90 dias", { ...base, pastorMembroId: M.novato }, 409],
    ["pastor que não existe", { ...base, pastorMembroId: 99999999 }, 422]
  ]) {
    const x = await R("geral", "POST", "area-nova", undefined, corpo);
    ok(x.status === status, `recusa: ${rotulo} (${status})`, JSON.stringify([x.status, x.body]));
  }
  ok((await retrato()) === antes, "nada gravado nas recusas");
  await require(path.join(L.API, "shared/senhaPessoa")).gravarSenha(pool, M.joao, SENHA);   // a senha errada contou tentativa

  // o lixo: nunca 500, nunca mexe no banco (o pastor da base é o novato: o pedido que passar no resto para nele, sem criar nada)
  const quebras = [];
  for (const campo of ["nome", "pastorMembroId", "congregacaoIds", "senha"]) for (const lixo of L.LIXO) {
    const corpo = { ...base, nome: `Lixo ${campo} E2E412A`, pastorMembroId: M.novato, congregacaoIds: [c[A1]] };
    if (lixo === undefined) delete corpo[campo]; else corpo[campo] = lixo;
    const ant = await retrato();
    const rot = `${campo}=${String(JSON.stringify(lixo)).slice(0, 30)}`;
    const x = await R("geral", "POST", "area-nova", undefined, corpo);
    if (x.status === 500 || ![201, 400, 409, 422, 429].includes(x.status)) quebras.push(`${rot} -> ${x.status}`);
    else if (x.status !== 201 && (await retrato()) !== ant) quebras.push(`${rot} mexeu no banco`);
    else if (x.status === 201) quebras.push(`${rot} criou a área`);
  }
  ok(quebras.length === 0, "o lixo em cada campo: nenhuma 500, nenhuma área criada, a recusa nunca mexe no banco", quebras.slice(0, 5));
  await require(path.join(L.API, "shared/senhaPessoa")).gravarSenha(pool, M.joao, SENHA);

  r = await R("geral", "POST", "area-nova", undefined, base);
  const areaNova = r.body && r.body.areaId;
  ok(r.status === 201 && r.body.numero === maiorArea + 1 && r.body.congregacoes === 3 && /Otávio Reis/.test(r.body.pastor || "") && !r.body.avisoPastor,
    "criada: o próximo número, as 3 congregações e o pastor", JSON.stringify(r.body));
  const linha = await um("SELECT Nome, Ativa, Numero, CONVERT(char(10), AtivadaEm, 23) AS AtivadaEm FROM Areas WHERE AreaId = @id", { id: areaNova });
  ok(linha && linha.Nome === "Área Treze E2E412A" && linha.Ativa === true && linha.AtivadaEm === hoje, "a área nasce hoje", JSON.stringify(linha));
  ok(await escalar("SELECT COUNT(*) FROM OrgaosLocais WHERE Nivel = 2 AND ReferenciaId = @id AND Sigla IN (N'JEA', N'JUC')", { id: areaNova }) === 2, "a JEA e a JUC da área nova");
  ok(await escalar("SELECT COUNT(*) FROM Congregacoes WHERE AreaId = @a AND CongregacaoId IN (@c2, @c3, @c5)", { a: areaNova, c2: c[A2], c3: c[A3], c5: c[A5] }) === 3
    && await escalar("SELECT AreaId FROM Congregacoes WHERE CongregacaoId = @c", { c: c[A1] }) === areaX, "as marcadas passaram; a outra ficou");
  ok(await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c AND AreaId = @x AND DataFim = @o", { c: c[A2], x: areaX, o: ontem }) === 1
    && await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c AND AreaId = @a AND DataInicio = @h AND DataFim IS NULL", { c: c[A2], a: areaNova, h: hoje }) === 1,
  "o passado fica com a área antiga (até ontem); desde hoje, a nova");
  ok(await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c", { c: c[A5] }) === 1
    && await escalar("SELECT AreaId FROM VinculoCongregacaoArea WHERE CongregacaoId = @c", { c: c[A5] }) === areaNova, "a aberta hoje: um vínculo só, o da área nova (nenhum dia com duas áreas)");
  const posse = await um(`SELECT em.MandatoId, CONVERT(char(10), em.Inicio, 23) AS Inicio, CONVERT(char(10), em.Fim, 23) AS Fim, t.TermoId, t.AceitoEm
    FROM EstruturaMandatos em LEFT JOIN EstruturaTermos t ON t.MandatoId = em.MandatoId WHERE em.CargoId = @c AND em.EscopoTipo = N'AREA' AND em.EscopoId = @a AND em.MembroId = @m`,
  { c: PASTOR, a: areaNova, m: M.otavio });
  ok(posse && posse.Inicio === hoje && posse.Fim === `${ano}-12-31` && posse.TermoId && posse.AceitoEm === null, "o pastor: o mandato desde hoje e o termo de posse pendente", JSON.stringify(posse));
  ok(await sessao(SID_NATAN) === 1 && await sessao(SID_GILSON) === 1 && await sessao(SID_GERAL) === 0, "as sessões caem (o bilhete leva os nomes do escopo), menos a de quem criou");
  const trilha = await escalar("SELECT TOP 1 DadosDepois FROM AuditLog WHERE Tabela = N'Areas' AND RegistroId = @id AND Acao = N'AREA_CRIADA'", { id: areaNova });
  ok(trilha && trilha.includes(`"de":${areaX}`) && trilha.includes(`"de":${areaY}`), "a trilha com a área de onde cada uma veio", trilha);
  r = await R("geral", "GET", "areas");
  const naLista = (r.body.areas || []).find((a) => a.id === areaNova);
  ok(naLista && naLista.numero === maiorArea + 1 && naLista.congregacoes.length === 3 && /Otávio/.test(naLista.pastor || ""),
    "nas áreas e números: a área nova, com as 3 e o pastor (o mandato vale de hoje; o acesso, desde o aceite do termo)", JSON.stringify(naLista));

  console.log("== duas ao mesmo tempo ==");
  const corrida = await disparar([
    { quem: "geral", metodo: "POST", acao: "area-nova", corpo: { nome: "Corrida Um E2E412A", pastorMembroId: M.elton, congregacaoIds: [c[A1]], senha: SENHA } },
    { quem: "geral", metodo: "POST", acao: "area-nova", corpo: { nome: "Corrida Dois E2E412A", pastorMembroId: M.ivo, congregacaoIds: [c[A1]], senha: SENHA } }
  ]);
  ok(corrida.every((x) => x.ok && [201, 409].includes(x.status)), "nenhuma deu erro (201 ou 409)", JSON.stringify(corrida.map((x) => [x.status, x.erro || (x.body && x.body.mensagem)])));
  const nums = await q("SELECT Numero FROM Areas WHERE Nome LIKE N'Corrida % E2E412A'");
  ok(nums.length === corrida.filter((x) => x.status === 201).length && new Set(nums.map((x) => x.Numero)).size === nums.length, "os números não repetem", JSON.stringify(nums));
  ok(await escalar("SELECT COUNT(*) FROM VinculoCongregacaoArea WHERE CongregacaoId = @c AND DataFim IS NULL", { c: c[A1] }) === 1, "a congregação disputada fica com um vínculo aberto só");
  ok(await sessao(SID_GERAL) === 0, "a sessão de quem criou (nos dois pedidos) fica de pé");
  // a Monte Horebe volta para a Área X, para a troca (direto no banco: a mudança de área com data é da F10b)
  await q(`DELETE FROM VinculoCongregacaoArea WHERE CongregacaoId = @c AND DataInicio = @h; UPDATE VinculoCongregacaoArea SET DataFim = NULL WHERE CongregacaoId = @c AND AreaId = @x;
           UPDATE Congregacoes SET AreaId = @x WHERE CongregacaoId = @c`, { c: c[A1], h: hoje, x: areaX });

  // ---------- trocar o pastor ----------
  console.log("== trocar o pastor ==");
  const futuro = somaDias(hoje, 3) <= `${ano}-12-31` ? somaDias(hoje, 3) : null;
  r = await R("geral", "GET", "trocar-pastor", areaX);
  ok(r.status === 200 && r.body.area.id === areaX && r.body.area.congregacoes === 1 && r.body.pastor && r.body.pastor.membroId === M.natan
    && r.body.pastor.desde === `${ano - 1}-01-01` && r.body.marcada === null, "o formulário: a área, o pastor de hoje desde o ano passado, sem troca marcada", JSON.stringify(r.body));
  ok((await R("geral", "GET", "trocar-pastor", 99999999)).status === 404, "a área que não existe: 404");
  const troca = { membroId: M.elton, desde: futuro || hoje, decididoPor: "a Presidência", senha: SENHA };
  antes = await retrato();
  for (const [rotulo, corpo, status] of [
    ["senha errada", { ...troca, senha: "outra" }, 422], ["a mesma pessoa", { ...troca, membroId: M.natan }, 409], ["data no passado", { ...troca, desde: ontem }, 400],
    ["sem quem decidiu", { ...troca, decididoPor: "" }, 400], ["pastor com menos de 90 dias", { ...troca, membroId: M.novato }, 409],
    ["pastor congregado", { ...troca, membroId: M.congregado }, 422]
  ]) {
    const x = await R("geral", "POST", "trocar-pastor", areaX, corpo);
    ok(x.status === status, `recusa: ${rotulo} (${status})`, JSON.stringify([x.status, x.body]));
  }
  ok((await R("geral", "POST", "trocar-pastor", 99999999, troca)).status === 404, "a área que não existe: 404");
  ok((await retrato()) === antes, "nada gravado nas recusas");
  await require(path.join(L.API, "shared/senhaPessoa")).gravarSenha(pool, M.joao, SENHA);
  const quebrasT = [];
  for (const campo of ["membroId", "desde", "decididoPor", "senha"]) for (const lixo of L.LIXO) {
    const corpo = { ...troca, membroId: M.novato };
    if (lixo === undefined) delete corpo[campo]; else corpo[campo] = lixo;
    const ant = await retrato();
    const x = await R("geral", "POST", "trocar-pastor", areaX, corpo);
    const rot = `${campo}=${String(JSON.stringify(lixo)).slice(0, 30)}`;
    if (![400, 409, 422, 429].includes(x.status)) quebrasT.push(`${rot} -> ${x.status}`);
    else if ((await retrato()) !== ant) quebrasT.push(`${rot} mexeu no banco`);
  }
  ok(quebrasT.length === 0, "o lixo na troca: nenhuma 500, nada gravado", quebrasT.slice(0, 5));
  await require(path.join(L.API, "shared/senhaPessoa")).gravarSenha(pool, M.joao, SENHA);

  // a posse que não passa (o Ivo já é o secretário da área no mesmo período): a troca é desfeita
  await abrir(SID_NATAN, SID_GILSON);
  r = await R("geral", "POST", "trocar-pastor", areaX, { ...troca, membroId: M.ivo });
  const natanDepois = await um("SELECT CONVERT(char(10), Fim, 23) AS Fim, EncerradoEm, Motivo FROM EstruturaMandatos WHERE MandatoId = @id", { id: natanHoje });
  ok(r.status === 409 && natanDepois.Fim === `${ano}-12-31` && natanDepois.EncerradoEm === null && natanDepois.Motivo === null,
    "a posse recusada desfaz a troca: o Pr. Natan volta ao fim de antes", JSON.stringify([r.status, r.body, natanDepois]));
  ok(await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'Areas' AND RegistroId = @a AND Acao = N'PASTOR_DE_AREA_TROCA_DESFEITA'", { a: areaX }) === 1, "a trilha da troca desfeita");
  await abrir(SID_NATAN, SID_GILSON);

  if (futuro) {
    r = await R("geral", "POST", "trocar-pastor", areaX, troca);
    ok(r.status === 201 && r.body.desde === futuro && /Natan/.test(r.body.antigo || "") && /Elton/.test(r.body.nome || ""), "trocada, com data", JSON.stringify(r.body));
    const nat = await um("SELECT CONVERT(char(10), Fim, 23) AS Fim, EncerradoEm FROM EstruturaMandatos WHERE MandatoId = @id", { id: natanHoje });
    ok(nat.Fim === somaDias(futuro, -1) && nat.EncerradoEm === null, "o Pr. Natan segue até a véspera — o mandato NÃO é encerrado antes da hora", JSON.stringify(nat));
    r = await R("geral", "GET", "areas");
    ok(/Natan/.test(((r.body.areas || []).find((a) => a.id === areaX) || {}).pastor || ""), "hoje, o pastor da área continua o Pr. Natan");
    const el = await um(`SELECT CONVERT(char(10), em.Inicio, 23) AS Inicio, CONVERT(char(10), em.Fim, 23) AS Fim, t.TermoId FROM EstruturaMandatos em
      LEFT JOIN EstruturaTermos t ON t.MandatoId = em.MandatoId WHERE em.MembroId = @m AND em.CargoId = @c AND em.EscopoId = @a AND em.EncerradoEm IS NULL`, { m: M.elton, c: PASTOR, a: areaX });
    ok(el && el.Inicio === futuro && el.Fim === `${ano}-12-31` && el.TermoId, "o Pr. Elton: o mandato a partir do dia e o termo de posse", JSON.stringify(el));
    ok(await sessao(SID_NATAN) === 1, "as sessões do Pr. Natan caem NA HORA (o bilhete levava o fim de antes)");
    const sg = [await sessao(SID_GILSON), await sessao(SID_GERAL)];
    ok(sg[0] === 0 && sg[1] === 0, "as dos outros e a de quem trocou ficam", JSON.stringify(sg));
    const tr = await escalar("SELECT TOP 1 DadosDepois FROM AuditLog WHERE Tabela = N'Areas' AND RegistroId = @a AND Acao = N'PASTOR_DE_AREA_TROCADO' ORDER BY AuditId DESC", { a: areaX });
    ok(tr && tr.includes("a Presidência") && tr.includes(`"membroNovo":${M.elton}`), "a trilha com quem decidiu", tr);

    // a troca marcada na ficha da congregação (r36AreaLocal)
    r = await R("local", "GET", "troca", c[A1]);
    ok(r.status === 200 && r.body.troca && r.body.troca.area.id === areaX && r.body.troca.pastor.membroId === M.natan && r.body.troca.pastor.ate === somaDias(futuro, -1)
      && r.body.troca.proximo.membroId === M.elton && r.body.troca.proximo.desde === futuro, "o dirigente vê a troca marcada", JSON.stringify(r.body));
    const fora = await R("local", "GET", "troca", c[A4]), nada = await R("local", "GET", "troca", 99999999);
    ok(fora.status === 404 && JSON.stringify(fora.body) === JSON.stringify(nada.body), "a congregação de fora e a que não existe: a MESMA resposta");
    ok((await R("geral", "GET", "troca", c[A4])).body.troca === null, "sem troca marcada, nada");
    r = await R("geral", "GET", "trocar-pastor", areaX);
    ok(r.body.marcada && r.body.marcada.proximo.membroId === M.elton && r.body.pastor.ate === somaDias(futuro, -1), "o formulário mostra a troca já marcada", JSON.stringify(r.body));
  } else {
    console.log("(hoje é 31/12: a troca com data no futuro cai no ano que vem; o caso fica para outro dia)");
  }

  // a troca que vale HOJE: o de hoje acaba ontem (o motivo TROCA), a marcada é cancelada, o novo começa hoje; as sessões de quem tinha o cargo caem
  await abrir(SID_NATAN);
  const SID_ELTON = crypto.randomUUID();
  await q("INSERT INTO SessoesAtivas (SessaoId, MembroId) VALUES (@s, @m)", { s: SID_ELTON, m: M.elton });
  r = await R("geral", "POST", "trocar-pastor", areaX, { ...troca, membroId: M.otavio, desde: hoje });
  ok(r.status === 201 && r.body.desde === hoje, "trocada para hoje", JSON.stringify(r.body));
  const natFim = await um("SELECT CONVERT(char(10), Fim, 23) AS Fim, Motivo, EncerradoEm FROM EstruturaMandatos WHERE MandatoId = @id", { id: natanHoje });
  if (inicioNatan < hoje) ok(natFim.Fim === ontem && natFim.Motivo === "TROCA", "o Pr. Natan acabou ontem, com o motivo TROCA", JSON.stringify(natFim));
  else ok(natFim.EncerradoEm !== null && natFim.Motivo === "TROCA", "o mandato do Pr. Natan, que começava hoje, foi cancelado (TROCA)", JSON.stringify(natFim));
  if (futuro) {
    const elC = await um("SELECT CONVERT(char(10), EncerradoEm, 23) AS EncerradoEm, Motivo FROM EstruturaMandatos WHERE MembroId = @m AND CargoId = @c AND EscopoId = @a", { m: M.elton, c: PASTOR, a: areaX });
    ok(elC && elC.EncerradoEm === futuro && elC.Motivo === "TROCA", "a troca marcada para o Pr. Elton foi cancelada (TROCA)", JSON.stringify(elC));
    ok(await sessao(SID_ELTON) === 1, "as sessões do Pr. Elton (o cargo marcado) caem");
  }
  ok(await sessao(SID_NATAN) === 1, "as sessões do Pr. Natan caem na hora");
  r = await R("geral", "GET", "areas");
  ok(/Otávio/.test(((r.body.areas || []).find((a) => a.id === areaX) || {}).pastor || ""), "hoje, o pastor da Área X é o Pr. Otávio");
  ok((await R("local", "GET", "troca", c[A1])).body.troca === null, "nada marcado: a ficha não mostra aviso");

  L.fim();
}

if (process.argv[2] === "filho") filho(); else principal().catch((e) => { console.error(e); process.exit(1); });
