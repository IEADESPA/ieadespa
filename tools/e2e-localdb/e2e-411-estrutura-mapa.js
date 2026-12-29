// e2e-411-estrutura-mapa.js — a Estrutura (FASE 10, módulo 3), fatia F9: O MAPA E OS BAIRROS (r33-mapa), contra o SQL Server de verdade (base
// cenario-411). Só dados de mentira.
// Prova:
//  - o mapa da congregação: cada membro com o ponto (o meio do bairro da ficha; o arrastado até a casa enquanto a rua e o número forem os mesmos), o resumo
//    (na casa, no meio do bairro, sem bairro), sem o inativo nem o congregado; SÓ a congregação vê: a área e a Geral recebem 403 (o mesmo para a que existe
//    e a que não existe); a congregação de fora e a que não existe, o MESMO 404;
//  - o alfinete: a secretaria solta na casa (a trilha sem as coordenadas), a casa muda e o ponto volta ao meio do bairro, a LGPD apaga o ponto com o endereço;
//    o membro de fora e o que não existe, o MESMO 404; lixo e fora de Parauapebas, 400; sem endereço, 422;
//  - a contagem da área (só os membros dela, sem nome de ninguém; as igrejas dela "nossas", as de outra área não; a de outra cidade fora do desenho) e a da
//    Geral (onde falta igreja: o bairro a mais de 3 km da congregação mais perto);
//  - a lista dos bairros (só a Geral): os pedidos de bairro novo (um aberto por nome, mesmo pedido ao mesmo tempo), "Pôr na lista", "É o mesmo que…",
//    recusar, os escritos à mão juntos pelo que parecem e "Passar ›" (a injeção não passa), o bairro novo com a marca da zona rural, mudar o nome sem perder o meio.
// `BASE=cenario-411 bash rodar.sh roteiro e2e-411-estrutura-mapa.js`.
process.env.AUTH_SECRET = "segredo-do-mapa-da-estrutura-" + "x".repeat(24);
const L = require("./lib");
const { path } = L;

const VN = "Vila Nova E2E411", MS = "Monte Sião E2E411", OUT = "Outra Área E2E411", FORA = "Canaã E2E411";
const B = { vn: "Vila Nova E2E411", cj: "Cidade Jardim E2E411", nc: "Nova Carajás E2E411", sm: "Sem Meio E2E411" };
const M = { debora: 997201, davi: 997202, joao: 997203, beto: 997204, marta: 997211, paulo: 997212, rute: 997213, ana: 997214, lia: 997215, ze: 997216, eli: 997217,
  inativo: 997218, congregado: 997219, sara: 997220 };
const TOKENS = {
  // a secretaria vê o cadastro (Membros); quem tem só a Estrutura vê o mapa sem os membros (o portão da Estrutura, I-4, 15/12/2026)
  local: () => L.LIDER(M.debora, ["estrutura", "pessoas"], [VN]),
  localMs: () => L.LIDER(M.sara, ["estrutura", "pessoas"], [MS]),
  soEstrutura: () => L.LIDER(M.debora, ["estrutura"], [VN]),
  area: () => L.LIDER(M.davi, ["estrutura"], [VN, MS], "AREA"),
  geral: () => L.GERAL(M.joao, ["estrutura"]),
  semEstrutura: () => L.GERAL(M.beto, ["pessoas"])
};

// as corridas de verdade: cada pedido num processo próprio, todos soltos no mesmo instante (a ponte do LocalDB é uma conexão só por processo; num
// processo só, duas transações ao mesmo tempo nem chegam ao banco — o mesmo jeito do e2e-401)
const { spawn } = require("child_process");
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  try {
    const res = await chamarRota("EstruturaMapa/index.js", { metodo: spec.metodo, binding: { acao: spec.acao, id: spec.id }, token: TOKENS[spec.quem](), corpo: spec.corpo });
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

async function principal() {
  const { ok, q, escalar } = L;
  const { chamarRota } = require("./lib-afm");
  const { LIMPAR_ENDERECO_LINHAS } = require(path.join(L.API, "shared/territorio"));
  // as corridas rodam com o READ_COMMITTED_SNAPSHOT ligado, como o Azure SQL (`E2E_RCSI=0` para rodar sem)
  await L.obterPool();
  if (process.env.E2E_RCSI !== "0") await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  const R = (quem, metodo, acao, id, corpo) => chamarRota("EstruturaMapa/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: TOKENS[quem](), corpo });

  // o cenário (os pedidos limpos: este roteiro é dono deles na base dele)
  await q(`DELETE FROM EstruturaBairroPedidos;
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997201 AND 997299;
           DELETE FROM Bairros WHERE Nome LIKE N'%E2E411%';
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E411%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E411%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (N'Área A E2E411', 1), (N'Área B E2E411', 1)`);
  const areaA = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área A E2E411'");
  const areaB = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área B E2E411'");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug, Cidade, Estado, Lat, Lng) VALUES
           (@vn, 1, @a, 41, N'vn-e2e411', N'Parauapebas', N'PA', -6.070000, -49.900000),
           (@ms, 1, @a, 42, N'ms-e2e411', N'Parauapebas', N'PA', -6.050000, -49.880000),
           (@out, 1, @b, 43, N'out-e2e411', N'Parauapebas', N'PA', -6.095000, -49.930000),
           (@fora, 1, @b, 44, N'fora-e2e411', N'Canaã dos Carajás', N'PA', -6.497000, -49.878000)`, { vn: VN, ms: MS, out: OUT, fora: FORA, a: areaA, b: areaB });
  const c = {};
  for (const r of await q("SELECT CongregacaoId, Nome FROM Congregacoes WHERE Nome LIKE N'%E2E411'")) c[r.Nome] = r.CongregacaoId;
  await q(`INSERT INTO Bairros (Nome, Cidade, UF, Lat, Lng) VALUES (@vn, N'Parauapebas', N'PA', -6.071000, -49.901000), (@cj, N'Parauapebas', N'PA', -6.060000, -49.890000),
           (@nc, N'Parauapebas', N'PA', -6.140000, -49.840000), (@sm, N'Parauapebas', N'PA', NULL, NULL)`, { vn: B.vn, cj: B.cj, nc: B.nc, sm: B.sm });
  const b = {};
  for (const r of await q("SELECT BairroId, Nome, Versao FROM Bairros WHERE Nome LIKE N'%E2E411'")) b[r.Nome] = r.BairroId;
  const pessoa = (id, nome, cong, extra = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao,
       Endereco, EnderecoLogradouro, EnderecoNumero, EnderecoBairroId, EnderecoBairroTexto, EnderecoCidade, EnderecoUF)
       VALUES (@id, @n, @st, @sit, @c, N'F', '1980-01-01', '2020-01-01', @end, @rua, @num, @bid, @btx, @cid, @uf)`,
  { id, n: nome, c: cong, st: extra.status || "ATIVO", sit: extra.situacao || "EM_COMUNHAO", end: extra.end || null, rua: extra.rua || null, num: extra.num || null,
    bid: extra.bairro || null, btx: extra.texto || null, cid: extra.rua || extra.texto || extra.bairro ? "Parauapebas" : null, uf: extra.rua || extra.texto || extra.bairro ? "PA" : null });
  await pessoa(M.debora, "Débora Lima E2E411", c[VN]);
  await pessoa(M.sara, "Sara Moura E2E411", c[MS]);
  await pessoa(M.davi, "Davi Teixeira E2E411", c[MS]);
  await pessoa(M.joao, "João Silva E2E411", c[OUT]);
  await pessoa(M.beto, "Beto Alves E2E411", c[OUT]);
  await pessoa(M.marta, "Marta Souza E2E411", c[VN], { rua: "Rua Dez", num: "233", bairro: b[B.vn], end: `Rua Dez, 233 — ${B.vn}` });
  await pessoa(M.paulo, "Paulo Reis E2E411", c[VN], { bairro: b[B.vn], end: B.vn });
  await pessoa(M.rute, "Rute Dias E2E411", c[VN], { rua: "Rua Um", num: "5", texto: "VL Nova E2E411", end: "Rua Um, 5 — VL Nova E2E411" });
  await pessoa(M.ana, "Ana Prado E2E411", c[VN]);
  await pessoa(M.eli, "Eli Rocha E2E411", c[VN], { rua: "Rua Três", num: "9", bairro: b[B.sm], end: `Rua Três, 9 — ${B.sm}` });
  await pessoa(M.lia, "Lia Campos E2E411", c[MS], { bairro: b[B.cj], end: B.cj });
  await pessoa(M.ze, "Zé Nunes E2E411", c[OUT], { bairro: b[B.nc], end: B.nc });
  await pessoa(M.inativo, "Inativo E2E411", c[VN], { status: "INATIVO", bairro: b[B.vn] });
  await pessoa(M.congregado, "Congregado E2E411", c[VN], { situacao: "CONGREGADO", bairro: b[B.vn] });

  console.log("== o mapa da congregação: só ela vê cada membro ==");
  let r = await R("local", "GET", "congregacao", c[VN]);
  ok(r.status === 200 && r.body.congregacao.nome === VN, "a secretaria abre o mapa de Vila Nova", r.status);
  const doMapa = (corpo, id) => corpo.membros.find((x) => x.membroId === id);
  // os 6 ativos de Vila Nova: a Débora (a secretária, sem endereço), a Marta e o Paulo (no bairro), a Rute (escrito à mão), a Ana (sem endereço) e o Eli
  ok(r.body.membros.length === 6 && !doMapa(r.body, M.inativo) && !doMapa(r.body, M.congregado), "os 6 membros ativos (sem o inativo nem o congregado)", r.body.membros.length);
  ok(JSON.stringify(r.body.resumo) === JSON.stringify({ total: 6, naCasa: 0, meioDoBairro: 2, semBairro: 3, bairroSemPonto: 1 }), "o resumo: 2 no meio do bairro, 3 sem bairro (Débora, Ana, Rute), 1 no bairro sem o meio", JSON.stringify(r.body.resumo));
  ok(doMapa(r.body, M.marta).origem === "MEIO_BAIRRO" && doMapa(r.body, M.marta).lat === -6.071, "a Marta começa no meio do bairro", JSON.stringify(doMapa(r.body, M.marta)));
  ok(doMapa(r.body, M.marta).casa === `Rua Dez, 233 · ${B.vn}`, "a casa da Marta (a rua, o número e o bairro)", doMapa(r.body, M.marta).casa);
  ok(r.body.igrejas.some((g) => g.nome === MS) && !r.body.igrejas.some((g) => g.nome === VN), "as outras igrejas (a própria fica de fora da lista das vizinhas)");
  ok(r.body.raioKm > 0, "o raio do círculo", r.body.raioKm);
  // só a Estrutura (sem o cadastro): o mapa sem os membros, a mesma contagem; o alfinete de um membro, 403 (o portão da Estrutura, I-4)
  const so = await R("soEstrutura", "GET", "congregacao", c[VN]);
  ok(so.status === 200 && so.body.membros.length === 0 && so.body.membrosOcultos === true && JSON.stringify(so.body.resumo) === JSON.stringify(r.body.resumo)
    && !JSON.stringify(so.body).includes("Rua Dez"), "só a Estrutura: o mapa sem os membros (nem nome, nem casa), com a mesma contagem", JSON.stringify(so.body).slice(0, 300));
  const soAlfinete = await R("soEstrutura", "GET", "membro", M.marta);
  const soSolta = await R("soEstrutura", "POST", "ponto", M.marta, { lat: -6.0712, lng: -49.9012 });
  ok(soAlfinete.status === 403 && soSolta.status === 403, "só a Estrutura: o alfinete de um membro e soltar o alfinete, 403", `${soAlfinete.status}/${soSolta.status}`);
  const fora = await R("local", "GET", "congregacao", c[MS]);
  const naoExiste = await R("local", "GET", "congregacao", 999999);
  ok(fora.status === 404 && naoExiste.status === 404 && JSON.stringify(fora.body) === JSON.stringify(naoExiste.body), "a congregação de fora e a que não existe: o MESMO 404", `${fora.status}/${naoExiste.status}`);
  for (const quem of ["area", "geral"]) {
    const a = await R(quem, "GET", "congregacao", c[VN]);
    const z = await R(quem, "GET", "congregacao", 999999);
    ok(a.status === 403 && z.status === 403 && JSON.stringify(a.body) === JSON.stringify(z.body), `${quem}: 403 no mapa com cada membro (o mesmo para a que existe e a que não existe)`, `${a.status}/${z.status}`);
  }
  ok((await R("semEstrutura", "GET", "congregacao", c[VN])).status === 403, "sem a permissão: 403");

  console.log("== o alfinete da casa ==");
  r = await R("local", "POST", "ponto", M.marta, { lat: -6.0705, lng: -49.9005 });
  ok(r.status === 200, "a secretaria solta o alfinete na casa da Marta", `${r.status} ${JSON.stringify(r.body)}`);
  const ponto = (await q("SELECT PontoLat, PontoLng, PontoEndereco, PontoPor FROM MembroReferencia WHERE MembroId = @id", { id: M.marta }))[0];
  ok(Number(ponto.PontoLat) === -6.0705 && ponto.PontoEndereco === "rua dez|233" && ponto.PontoPor === M.debora, "gravado com a casa de quando foi posto e quem pôs", JSON.stringify(ponto));
  const trilha = await q("SELECT TOP 1 DadosDepois FROM AuditLog WHERE Tabela = N'MembroReferencia' AND RegistroId = @id ORDER BY AuditId DESC", { id: M.marta });
  ok(trilha.length === 1 && /PONTO_DA_CASA/.test(trilha[0].DadosDepois) && !/6\.07|49\.9/.test(trilha[0].DadosDepois), "a trilha diz o ato, sem as coordenadas da casa", trilha[0] && trilha[0].DadosDepois);
  r = await R("local", "GET", "congregacao", c[VN]);
  ok(doMapa(r.body, M.marta).origem === "CASA" && doMapa(r.body, M.marta).lat === -6.0705 && r.body.resumo.naCasa === 1, "o mapa mostra a Marta na casa", JSON.stringify(doMapa(r.body, M.marta)));
  await q("UPDATE MembroReferencia SET EnderecoNumero = N'10' WHERE MembroId = @id", { id: M.marta });
  r = await R("local", "GET", "congregacao", c[VN]);
  ok(doMapa(r.body, M.marta).origem === "MEIO_BAIRRO", "mudou o número da casa: o alfinete volta ao meio do bairro", doMapa(r.body, M.marta).origem);
  await q("UPDATE MembroReferencia SET EnderecoNumero = N'233' WHERE MembroId = @id", { id: M.marta });
  ok(doMapa((await R("local", "GET", "congregacao", c[VN])).body, M.marta).origem === "CASA", "a casa de volta: o ponto de antes vale de novo");
  const foraP = await R("local", "POST", "ponto", M.lia, { lat: -6.06, lng: -49.89 });
  const naoP = await R("local", "POST", "ponto", 999999, { lat: -6.06, lng: -49.89 });
  ok(foraP.status === 404 && naoP.status === 404 && JSON.stringify(foraP.body) === JSON.stringify(naoP.body), "o membro de outra congregação e o que não existe: o MESMO 404", `${foraP.status}/${naoP.status}`);
  ok((await R("local", "POST", "ponto", M.inativo, { lat: -6.06, lng: -49.89 })).status === 404, "o inativo: 404");
  for (const quem of ["area", "geral"]) ok((await R(quem, "POST", "ponto", M.marta, { lat: -6.06, lng: -49.89 })).status === 403, `${quem}: 403 para soltar o alfinete`);
  for (const corpo of [{ lat: "x", lng: 1 }, { lat: -23.5, lng: -46.6 }, { lat: -6.06 }, [], "x"]) {
    const x = await R("local", "POST", "ponto", M.marta, corpo);
    ok(x.status === 400, `lixo no alfinete: 400 (${JSON.stringify(corpo)})`, x.status);
  }
  ok((await R("local", "POST", "ponto", M.ana, { lat: -6.06, lng: -49.89 })).status === 422, "sem endereço na ficha: primeiro o endereço (422)");
  ok(Number((await q("SELECT PontoLat FROM MembroReferencia WHERE MembroId = @id", { id: M.marta }))[0].PontoLat) === -6.0705, "nada do lixo foi gravado");

  console.log("== o alfinete de um membro (a ficha dele) ==");
  r = await R("local", "GET", "membro", M.marta);
  ok(r.status === 200 && r.body.membro.origem === "CASA" && r.body.bairro.nome === B.vn && r.body.bairros.some((x) => x.nome === B.cj) && !r.body.bairros.some((x) => x.nome === B.sm),
    "o ponto, o bairro e os bairros com o meio (o desenho)", JSON.stringify(r.body).slice(0, 200));
  const fm = await R("local", "GET", "membro", M.lia), nm = await R("local", "GET", "membro", 999999);
  ok(fm.status === 404 && nm.status === 404 && JSON.stringify(fm.body) === JSON.stringify(nm.body), "o de fora e o que não existe: o MESMO 404");
  ok((await R("area", "GET", "membro", M.marta)).status === 403, "a área: 403");

  console.log("== a LGPD apaga o ponto com o endereço ==");
  await q(`UPDATE MembroReferencia SET Endereco = NULL, ${LIMPAR_ENDERECO_LINHAS} WHERE MembroId = @id`, { id: M.paulo });
  await q("UPDATE MembroReferencia SET PontoLat = -6.07, PontoLng = -49.9, PontoEndereco = N'linha|x' WHERE MembroId = @id", { id: M.rute });
  await q(`UPDATE MembroReferencia SET Endereco = NULL, ${LIMPAR_ENDERECO_LINHAS} WHERE MembroId = @id`, { id: M.rute });
  const apagado = (await q("SELECT PontoLat, PontoLng, PontoEndereco, PontoEm, PontoPor FROM MembroReferencia WHERE MembroId = @id", { id: M.rute }))[0];
  ok(Object.values(apagado).every((v) => v === null), "o ponto saiu junto com o endereço", JSON.stringify(apagado));
  // a Rute volta com o escrito à mão (para a fila dos escritos, abaixo)
  await q("UPDATE MembroReferencia SET EnderecoLogradouro = N'Rua Um', EnderecoNumero = N'5', EnderecoBairroTexto = N'VL Nova E2E411', EnderecoCidade = N'Parauapebas', EnderecoUF = N'PA' WHERE MembroId = @id", { id: M.rute });

  console.log("== a contagem da área e da Geral: sem pessoa ==");
  r = await R("area", "GET", "contagem");
  ok(r.status === 200 && r.body.nivel === "area", "a área abre a contagem", r.status);
  const nb = (corpo, nome) => corpo.bairros.find((x) => x.nome === nome);
  ok(nb(r.body, B.vn) && nb(r.body, B.vn).membros === 1 && nb(r.body, B.cj).membros === 1 && !nb(r.body, B.nc), "só os membros da área, pelo bairro da ficha (o de outra área não entra)",
    JSON.stringify(r.body.bairros.map((x) => [x.nome, x.membros])));
  ok(!/E2E411"?,?\s*"?(Marta|Paulo|Rute|Ana|Eli|Lia)/.test(JSON.stringify(r.body)) && !/Marta|Rute|Lia Campos/.test(JSON.stringify(r.body)), "nenhum nome de pessoa na contagem");
  const un = (corpo, nome) => corpo.unidades.find((x) => x.nome === nome);
  ok(un(r.body, VN).nossa && un(r.body, MS).nossa && un(r.body, OUT) && !un(r.body, OUT).nossa && !un(r.body, FORA), "as igrejas: as da área \"nossas\", a de outra área não, a de outra cidade fora do desenho");
  ok(r.body.congregacoes.total === 2 && r.body.congregacoes.naCidade === 2, "as congregações da área", JSON.stringify(r.body.congregacoes));
  // sem bairro da lista na Área A: Débora, Paulo (a LGPD apagou), Ana e Rute (escrita à mão) em Vila Nova; Sara e Davi em Monte Sião (o Eli tem bairro da lista)
  ok(r.body.semBairro === 6 && r.body.escritos === 1, "as fichas sem bairro da lista (Débora, Paulo sem endereço, Ana, Sara, Davi e a Rute escrita à mão)", `${r.body.semBairro}/${r.body.escritos}`);
  r = await R("geral", "GET", "contagem");
  ok(r.status === 200 && nb(r.body, B.nc) && nb(r.body, B.nc).longe && r.body.ondeFalta.some((x) => x.nome === B.nc), "a Geral: Nova Carajás a mais do raio da igreja mais perto (onde falta igreja)",
    JSON.stringify(r.body.ondeFalta.filter((x) => /E2E411/.test(x.nome))));
  ok(un(r.body, OUT).nossa && !un(r.body, FORA), "a Geral: todas as igrejas da cidade são dela");
  ok((await R("local", "GET", "contagem")).status === 200, "a congregação também pode ver a contagem dela");
  ok((await R("semEstrutura", "GET", "contagem")).status === 403, "sem a permissão: 403");

  console.log("== a lista dos bairros, os pedidos e os escritos (só a Geral) ==");
  for (const [metodo, acao, id] of [["GET", "bairros"], ["POST", "bairro"], ["POST", "bairro-mudar"], ["POST", "pedido", 1], ["POST", "passar"]]) {
    ok((await R("local", metodo, acao, id, { nome: "X", acao: "POR", textos: ["x"], bairroId: 1 })).status === 403, `a congregação: 403 em ${metodo} ${acao}`);
    ok((await R("area", metodo, acao, id, { nome: "X", acao: "POR", textos: ["x"], bairroId: 1 })).status === 403, `a área: 403 em ${metodo} ${acao}`);
  }
  r = await R("geral", "GET", "bairros");
  const nl = (corpo, nome) => corpo.bairros.find((x) => x.nome === nome);
  ok(r.status === 200 && nl(r.body, B.vn).membros === 1 && nl(r.body, B.vn).posto && !nl(r.body, B.sm).posto, "a lista: pela ficha e o meio posto ou não", JSON.stringify(nl(r.body, B.vn)));
  const grupo = r.body.escritos.find((g) => g.textos.includes("VL Nova E2E411"));
  ok(grupo && grupo.fichas === 1 && grupo.parece && grupo.parece.bairroId === b[B.vn], "o escrito à mão “VL Nova” parece Vila Nova", JSON.stringify(grupo));

  r = await R("local", "POST", "pedir-bairro", c[VN], { nome: "Jardim dos Ipês E2E411" });
  ok(r.status === 201 && r.body.pedidoId, "a congregação pede o bairro que não está na lista", `${r.status} ${JSON.stringify(r.body)}`);
  const pedido1 = r.body.pedidoId;
  r = await R("localMs", "POST", "pedir-bairro", c[MS], { nome: "jardim dos ipes e2e411" });
  ok(r.status === 200 && r.body.jaPedido && r.body.pedidoId === pedido1, "outra congregação pede o mesmo (sem acento e maiúscula): é o mesmo pedido", JSON.stringify(r.body));
  ok((await R("local", "POST", "pedir-bairro", c[VN], { nome: "vila nova e2e411" })).status === 409, "o bairro que já está na lista: 409 (escolha na lista)");
  const fp = await R("local", "POST", "pedir-bairro", c[MS], { nome: "Outro E2E411" }), np = await R("local", "POST", "pedir-bairro", 999999, { nome: "Outro E2E411" });
  ok(fp.status === 404 && np.status === 404 && JSON.stringify(fp.body) === JSON.stringify(np.body), "pedir por outra congregação e pela que não existe: o MESMO 404");
  for (const corpo of [{ nome: "x" }, { nome: 5 }, {}, { nome: "y".repeat(151) }]) ok((await R("local", "POST", "pedir-bairro", c[VN], corpo)).status === 400, `lixo no pedido: 400 (${JSON.stringify(corpo).slice(0, 30)})`);
  // ao mesmo tempo, o mesmo nome novo: um pedido só
  const [p1, p2] = await disparar([{ quem: "local", metodo: "POST", acao: "pedir-bairro", id: String(c[VN]), corpo: { nome: "Chácaras E2E411" } },
    { quem: "localMs", metodo: "POST", acao: "pedir-bairro", id: String(c[MS]), corpo: { nome: "Chácaras E2E411" } }]);
  ok([p1.status, p2.status].sort().join() === "200,201" && (await escalar("SELECT COUNT(*) FROM EstruturaBairroPedidos WHERE Nome = N'Chácaras E2E411'")) === 1,
    "dois pedidos do mesmo nome ao mesmo tempo: um pedido só", `${p1.status}/${p2.status}`);
  r = await R("local", "POST", "pedir-bairro", c[VN], { nome: "Cid Jardim E2E411" });
  const pedido2 = r.body.pedidoId;
  const pedido3 = (await R("local", "POST", "pedir-bairro", c[VN], { nome: "Bairro Errado E2E411" })).body.pedidoId;
  // a Ana escreveu o nome do pedido 1 na ficha (a tela pede e grava o escrito)
  await q("UPDATE MembroReferencia SET EnderecoBairroTexto = N'Jardim dos Ipês E2E411', EnderecoCidade = N'Parauapebas', EnderecoUF = N'PA', Endereco = N'Jardim dos Ipês E2E411' WHERE MembroId = @id", { id: M.ana });
  r = await R("geral", "GET", "bairros");
  const ped = (corpo, id) => corpo.pedidos.find((x) => x.id === id);
  ok(ped(r.body, pedido1) && ped(r.body, pedido1).congregacao.nome === VN && ped(r.body, pedido2).parece && ped(r.body, pedido2).parece.bairroId === b[B.cj],
    "os pedidos: quem pediu; “Cid Jardim” parece Cidade Jardim", JSON.stringify(r.body.pedidos.map((x) => [x.nome, x.parece && x.parece.nome])));
  ok(!r.body.escritos.some((g) => g.textos.some((t) => /Ipês/.test(t))), "o escrito que é o nome de um pedido aberto fica no pedido (não aparece duas vezes)");

  r = await R("geral", "POST", "pedido", pedido1, { acao: "POR" });
  ok(r.status === 200 && r.body.estado === "POSTO" && r.body.fichasLigadas === 1, "a Geral põe na lista: a ficha escrita entra no bairro novo", JSON.stringify(r.body));
  const ana = (await q("SELECT EnderecoBairroId, EnderecoBairroTexto, Endereco FROM MembroReferencia WHERE MembroId = @id", { id: M.ana }))[0];
  ok(ana.EnderecoBairroId === r.body.bairroId && ana.EnderecoBairroTexto === null && /Jardim dos Ipês E2E411/.test(ana.Endereco), "a ficha da Ana com o bairro da lista", JSON.stringify(ana));
  ok((await R("geral", "POST", "pedido", pedido1, { acao: "RECUSAR" })).status === 409, "o pedido já respondido: 409");
  ok((await R("geral", "POST", "pedido", 999999, { acao: "RECUSAR" })).status === 404, "o pedido que não existe: 404");
  ok((await R("geral", "POST", "pedido", pedido2, { acao: "MESMO" })).status === 400, "“É o mesmo que…” sem o bairro: 400");
  ok((await R("geral", "POST", "pedido", pedido2, { acao: "MESMO", bairroId: 999999 })).status === 404, "“É o mesmo que…” um bairro que não existe: 404");
  ok((await R("geral", "POST", "pedido", pedido2, { acao: "APAGAR" })).status === 400, "a resposta lixo: 400");
  r = await R("geral", "POST", "pedido", pedido2, { acao: "MESMO", bairroId: b[B.cj] });
  ok(r.status === 200 && r.body.estado === "MESMO" && r.body.bairroId === b[B.cj], "“Juntar ao Cidade Jardim”", JSON.stringify(r.body));
  r = await R("geral", "POST", "pedido", pedido3, { acao: "RECUSAR" });
  ok(r.status === 200 && r.body.estado === "RECUSADO", "recusar");
  ok((await escalar("SELECT COUNT(*) FROM EstruturaBairroPedidos WHERE Estado = N'PENDENTE' AND Nome LIKE N'%E2E411'")) === 1, "sobrou só o pedido das Chácaras");

  r = await R("geral", "POST", "passar", undefined, { textos: ["VL Nova E2E411"], bairroId: b[B.vn] });
  ok(r.status === 200 && r.body.fichasLigadas === 1, "“Passar ›” o escrito para Vila Nova", JSON.stringify(r.body));
  const rute = (await q("SELECT EnderecoBairroId, EnderecoBairroTexto, Endereco FROM MembroReferencia WHERE MembroId = @id", { id: M.rute }))[0];
  ok(rute.EnderecoBairroId === b[B.vn] && rute.EnderecoBairroTexto === null && new RegExp(B.vn).test(rute.Endereco), "a ficha da Rute com Vila Nova (e a linha única refeita)", JSON.stringify(rute));
  r = await R("geral", "POST", "passar", undefined, { textos: ["'; DROP TABLE Bairros; --", "x' OR '1'='1"], bairroId: b[B.vn] });
  ok(r.status === 200 && r.body.fichasLigadas === 0 && (await escalar("SELECT COUNT(*) FROM Bairros WHERE Nome LIKE N'%E2E411'")) >= 4, "a injeção é só texto: nada ligado, a tabela inteira", JSON.stringify(r.body));
  for (const corpo of [{ textos: "x", bairroId: b[B.vn] }, { textos: [], bairroId: b[B.vn] }, { textos: ["x".repeat(151)], bairroId: b[B.vn] }, { textos: [5], bairroId: b[B.vn] }, { textos: ["x"] }]) {
    ok((await R("geral", "POST", "passar", undefined, corpo)).status === 400, `lixo no passar: 400 (${JSON.stringify(corpo).slice(0, 40)})`);
  }
  ok((await R("geral", "POST", "passar", undefined, { textos: ["x"], bairroId: 999999 })).status === 404, "passar para o bairro que não existe: 404");

  console.log("== o bairro novo e o que se muda ==");
  r = await R("geral", "POST", "bairro", undefined, { nome: "Vila Sansão E2E411", rural: true });
  ok(r.status === 201 && (await escalar("SELECT CAST(Rural AS INT) FROM Bairros WHERE Nome = N'Vila Sansão E2E411'")) === 1, "o bairro novo, com a marca da zona rural", `${r.status} ${JSON.stringify(r.body)}`);
  ok((await R("geral", "POST", "bairro", undefined, { nome: "vila sansão e2e411" })).status === 409, "o mesmo nome de novo: 409");
  ok((await R("geral", "POST", "bairro", undefined, { nome: "Longe E2E411", lat: -23.5, lng: -46.6 })).status === 400, "o meio fora de Parauapebas: 400");
  ok((await R("geral", "POST", "bairro", undefined, { nome: "Lixo E2E411", rural: "sim" })).status === 400, "a marca lixo: 400");
  const versaoSm = await escalar("SELECT Versao FROM Bairros WHERE BairroId = @id", { id: b[B.sm] });
  r = await R("geral", "POST", "bairro-mudar", undefined, { bairroId: b[B.sm], versao: versaoSm, lat: -6.08, lng: -49.91 });
  ok(r.status === 200, "a Geral põe o meio do bairro que faltava", `${r.status} ${JSON.stringify(r.body)}`);
  ok(doMapa((await R("local", "GET", "congregacao", c[VN])).body, M.eli).origem === "MEIO_BAIRRO", "o Eli passa a ter o ponto no meio do bairro");
  ok((await R("geral", "POST", "bairro-mudar", undefined, { bairroId: b[B.sm], versao: versaoSm, lat: -6.08, lng: -49.91 })).status === 409, "a versão velha: 409 (mudou enquanto olhava)");
  const versaoCj = await escalar("SELECT Versao FROM Bairros WHERE BairroId = @id", { id: b[B.cj] });
  r = await R("geral", "POST", "bairro-mudar", undefined, { bairroId: b[B.cj], versao: versaoCj, nome: "Cidade Jardim II E2E411" });
  const cj = (await q("SELECT Nome, Lat FROM Bairros WHERE BairroId = @id", { id: b[B.cj] }))[0];
  ok(r.status === 200 && cj.Nome === "Cidade Jardim II E2E411" && Number(cj.Lat) === -6.06, "mudar o nome sem mandar o meio: o meio fica", JSON.stringify(cj));
  ok(/Cidade Jardim II E2E411/.test(await escalar("SELECT Endereco FROM MembroReferencia WHERE MembroId = @id", { id: M.lia })), "a linha única da Lia acompanha o nome novo");
  ok((await R("geral", "POST", "bairro-mudar", undefined, { bairroId: 999999, versao: 0, nome: "X E2E411" })).status === 404, "mudar o bairro que não existe: 404");

  console.log("== a lista para escolher na ficha ==");
  r = await R("local", "GET", "escolher");
  const vs = r.body.bairros.find((x) => x.nome === "Vila Sansão E2E411");
  ok(r.status === 200 && vs && vs.rural === true && r.body.bairros.find((x) => x.nome === B.vn).rural === false && !("membros" in vs), "os bairros e vilas, com a zona rural, sem contagem", JSON.stringify(vs));
  ok((await R("semEstrutura", "GET", "escolher")).status === 403, "sem a permissão: 403");

}

if (process.argv[2] === "filho") filho();
else principal().then(() => L.fim("e2e-411 (a Estrutura: o mapa e os bairros)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
