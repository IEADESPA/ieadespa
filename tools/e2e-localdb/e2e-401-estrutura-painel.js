// e2e-401-estrutura-painel.js — a Estrutura (FASE 10, módulo 3), fatia 7: o PAINEL DA ESTRUTURA (r32-painel; o texto da virada da r33) contra o SQL
// Server de verdade. Só dados de mentira. Roda sobre a base cenario-402 (desde a F4, pôr no cargo cria o termo): `BASE=cenario-402 bash rodar.sh roteiro
// e2e-401-estrutura-painel.js`. Prova:
//  - quem pode: sem sessão 401, sem "estrutura" 403, o POST 405; a query lixo não muda nada;
//  - o local: os números, o "Precisa de você" (o cargo vago com o "Preencher" e o alvo certo, a virada em dezembro, os cultos para conferir), a virada
//    do ano (quem vence em 31/12 e o que perde) e NADA de outra congregação;
//  - o pastor de área: o dirigente que falta (você ou a Geral), a diretoria da área, a lista "quem precisa de atenção primeiro" na ordem, e NADA de outra
//    área; o pastor sem a área inteira no alcance vê o painel do local;
//  - a Geral: as congregações sem dirigente, a área sem pastor, os cargos da Geral vagos e a lista das áreas (vagos, sem dirigente, para conferir e, em
//    dezembro, os dirigentes e os pastores renovados para o ano que vem);
//  - o renovado (o mandato do ano que vem) conta na Geral e aparece na virada do local, sem preencher o vago de hoje;
//  - o fluxo: o "Dar a posse" do cargo vago tira o aviso do painel.
process.env.AUTH_SECRET = "segredo-do-painel-da-estrutura-" + "x".repeat(24);
const L = require("./lib");

const SUF = "E2E4P";
const VN = `Vila Nova ${SUF}`, MS = `Monte Sião ${SUF}`, BT = `Betel ${SUF}`, BS = `Boa Sorte ${SUF}`;
const AP = `Área P ${SUF}`, AQ = `Área Q ${SUF}`;
const TOKENS = {
  local: () => L.LIDER(995190, ["estrutura"], [VN]),
  pastor: () => L.LIDER(995191, ["estrutura"], [VN, MS, BT], "AREA"),
  geral: () => L.GERAL(995192, ["estrutura", "permissoes"]),   // os cargos da Geral só põe quem também dá o acesso (#242)
  semEstrutura: () => L.GERAL(995193, ["pessoas"]),
  dois: () => L.LIDER(995194, ["estrutura"], [VN, BS]),
  pastorParcial: () => L.LIDER(995195, ["estrutura"], [VN, MS], "AREA")
};

async function principal() {
  const { ok, q, escalar } = L;
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const PAINEL = (quem, query) => chamarRota("Estrutura/index.js", { binding: { acao: "painel" }, token: quem ? TOKENS[quem]() : undefined, query });

  // o cenário: a Área P com Vila Nova (7), Monte Sião (12) e Betel (27); a Área Q com Boa Sorte (44), sem ninguém em cargo nenhum
  await q(`DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 995101 AND 995199 OR EscopoTipo = N'GLOBAL';
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 995101 AND 995199;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%${SUF}'; DELETE FROM Areas WHERE Nome LIKE N'%${SUF}'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (@ap, 1), (@aq, 1)`, { ap: AP, aq: AQ });
  const areaP = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: AP });
  const areaQ = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: AQ });
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4)), dezembro = hoje.slice(5, 7) === "12";
  // uma data N dias antes de hoje, sem sair deste ano (o roteiro roda em qualquer dia)
  const antes = (n) => { const d = new Date(Date.parse(hoje + "T12:00:00Z") - n * 86400000).toISOString().slice(0, 10); return d.slice(0, 4) === String(ano) ? d : `${ano}-01-06`; };
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, DadosConferidosEm) VALUES
    (@vn, 1, @ap, 7, @c1), (@ms, 1, @ap, 12, @c2), (@bt, 1, @ap, 27, @c3), (@bs, 1, @aq, 44, NULL)`,
  { vn: VN, ms: MS, bt: BT, bs: BS, ap: areaP, aq: areaQ, c1: new Date(Date.parse(hoje + "T12:00:00Z") - 200 * 86400000).toISOString().slice(0, 10), c2: antes(60), c3: antes(30) });
  const c = {};
  for (const r of await q(`SELECT CongregacaoId, Nome FROM Congregacoes WHERE Nome LIKE N'%${SUF}'`)) c[r.Nome] = r.CongregacaoId;
  const vn = c[VN], ms = c[MS], bt = c[BT], bs = c[BS];
  let mid = 995101;
  const pessoa = async (nome, cong, cm = null) => {
    const id = mid++;
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, CargoMinisterial, DataAdmissao)
      VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'M', '1980-01-01', @cm, '2015-01-01')`, { id, n: `${nome} ${SUF}`, c: cong, cm });
    return id;
  };
  const cargo = async (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { dir: await cargo("CONGREGACAO", "Dirigente"), vice: await cargo("CONGREGACAO", "Vice-dirigente"), sec: await cargo("CONGREGACAO", "Secretário"),
    tes: await cargo("CONGREGACAO", "Tesoureiro"), pastor: await cargo("AREA", "Pastor de área"), secA: await cargo("AREA", "Secretário da área"),
    tesA: await cargo("AREA", "Tesoureiro da área") };
  const mand = (cargoId, pos, tipo, id, membro, extra = {}) => q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, EncerradoEm, Motivo)
    VALUES (@c, @p, @t, @i, @m, @ini, @fim, @enc, @mot)`, { c: cargoId, p: pos, t: tipo, i: id, m: membro, ini: extra.ini || `${ano}-01-05`, fim: extra.fim || `${ano}-12-31`,
    enc: extra.enc || null, mot: extra.mot || null });
  const abel = await pessoa("Abel Nogueira", vn, "PASTOR");
  await mand(K.dir, 1, "CONGREGACAO", vn, abel);
  await mand(K.vice, 1, "CONGREGACAO", vn, await pessoa("Ivan Castro", vn, "PRESBITERO"));
  await mand(K.sec, 1, "CONGREGACAO", vn, await pessoa("Débora Lima", vn));
  await mand(K.sec, 2, "CONGREGACAO", vn, await pessoa("Paulo Mendes", vn));
  await mand(K.tes, 1, "CONGREGACAO", vn, await pessoa("Carlos Souza", vn), { enc: antes(8), mot: "SAIDA_DO_ROL" });
  await mand(K.tes, 2, "CONGREGACAO", vn, await pessoa("Sueli Rocha", vn));
  const marcos = await pessoa("Marcos Vieira", vn);
  await mand(K.dir, 1, "CONGREGACAO", ms, await pessoa("Jairo Matos", ms, "PRESBITERO"), { enc: antes(30), mot: "CANDIDATURA" });
  for (const [k, p] of [[K.vice, 1], [K.sec, 1], [K.tes, 1], [K.tes, 2]]) await mand(k, p, "CONGREGACAO", ms, await pessoa(`Gente ${k}-${p} MS`, ms));
  for (const [k, p] of [[K.dir, 1], [K.vice, 1], [K.sec, 1], [K.sec, 2]]) await mand(k, p, "CONGREGACAO", bt, await pessoa(`Gente ${k}-${p} BT`, bt));
  await mand(K.tes, 1, "CONGREGACAO", bt, await pessoa("Rita Paz", bt), { enc: antes(30), mot: "TROCA" });
  await mand(K.tes, 2, "CONGREGACAO", bt, await pessoa("Lia Paz", bt), { enc: antes(30), mot: "TROCA" });
  await mand(K.pastor, 1, "AREA", areaP, await pessoa("Davi Teixeira", vn, "PASTOR"));
  await mand(K.secA, 1, "AREA", areaP, await pessoa("Elias Prado", bt));
  await mand(K.tesA, 1, "AREA", areaP, await pessoa("Sílvia Moraes", bt), { enc: antes(17), mot: "TROCA" });
  const titulos = (r) => (r.body.precisa || []).map((x) => x.titulo);
  const achar = (r, t) => (r.body.precisa || []).find((x) => x.titulo === t);

  console.log("== quem pode ==");
  ok((await PAINEL(null)).status === 401, "sem sessão: 401");
  ok((await PAINEL("semEstrutura")).status === 403, "sem 'estrutura': 403");
  ok((await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "painel" }, token: TOKENS.local(), corpo: {} })).status === 405, "POST no painel: 405");

  console.log("== o dirigente (local) ==");
  let r = await PAINEL("local");
  ok(r.status === 200 && r.body.sucesso && r.body.nivel === "local" && r.body.onde === `em ${VN}` && r.body.hoje === hoje, "200, o nível local, \"em Vila Nova\" e o hoje", r.body.onde);
  ok(r.body.numeros.vagos === 1 && r.body.numeros.semDirigente === 0 && r.body.numeros.termos === 0 && r.body.numeros.paraConferir === 1 && r.body.numeros.vencem === 5
    && r.body.numeros.renovados === null, "os números: 1 vago, 5 vencem em 31/12, 0 termos, 1 para conferir", r.body.numeros);
  ok(JSON.stringify(titulos(r)) === JSON.stringify(["1º tesoureiro vago", ...(dezembro ? ["A virada do ano"] : []), "Cultos e pontos de culto"]),
    "Precisa de você: o vago, a virada (em dezembro) e os cultos", titulos(r));
  const vago = achar(r, "1º tesoureiro vago");
  // desde a F6e (r36-vago, 09/12/2026): o cargo que acabou por causa (aqui, a saída do rol) diz "o cargo do Carlos … acabou", sem a causa, e o "Resolver"
  // abre o "o que fazer" com a mesma chave (com o 2º no cargo: a Sueli passa a 1º)
  const card = (r.body.resolver || []).find((x) => x.chave === vago.chave);
  ok(vago.meu === true && vago.sub === `desde ${antes(8).slice(8, 10)}/${antes(8).slice(5, 7)} · o cargo do Carlos Souza ${SUF} acabou`
    && vago.acao.rotulo === "Resolver" && vago.acao.tela === "resolver" && vago.acao.chave === vago.chave && !!card
    && card.passos[0].titulo === `O 2º tesoureiro, Sueli Rocha ${SUF}, passa a 1º` && card.passos[0].acao.tela === "subir" && !/sa[ií]da do rol/i.test(JSON.stringify(r.body)),
  "o vago: \"o cargo do Carlos acabou\" (sem a causa), o Resolver e o \"o que fazer\" (a Sueli passa a 1º)", { vago, card });
  ok(achar(r, "Cultos e pontos de culto").acao.tela === "cultos" && /passou dos 6 meses$/.test(achar(r, "Cultos e pontos de culto").sub), "os cultos: \"passou dos 6 meses\" e o Conferir");
  if (dezembro) ok(/^falta/.test(achar(r, "A virada do ano").etiqueta.texto) || achar(r, "A virada do ano").etiqueta.texto === "vence hoje", "a virada: os dias que faltam");
  ok(r.body.virada && r.body.virada.vencem.length === 5 && r.body.virada.vencem[0].nome === `Pr. Abel Nogueira ${SUF}`
    && r.body.virada.vencem[2].sub === `1º secretário · se não estiver em ${ano + 1}, perde a secretaria de ${VN}` && /a Geral renova em dezembro/.test(r.body.virada.nota),
  "a virada do ano: os 5 que vencem, com o que perdem, e a nota da r33", r.body.virada);
  ok(r.body.congregacoes === null && r.body.areas === null && !JSON.stringify(r.body).includes(MS) && !JSON.stringify(r.body).includes(BS), "nada de outra congregação");
  const lixo = await PAINEL("local", { nivel: "geral", congregacaoId: "1 OR 1=1", areaId: String(areaQ) });
  ok(lixo.status === 200 && lixo.body.nivel === "local" && JSON.stringify(lixo.body.numeros) === JSON.stringify(r.body.numeros), "a query lixo não muda o painel");

  console.log("== o pastor de área ==");
  r = await PAINEL("pastor");
  ok(r.status === 200 && r.body.nivel === "area" && r.body.onde === `na ${AP}`, "o nível área, \"na Área P\"", r.body.onde);
  ok(r.body.numeros.vagos === 6 && r.body.numeros.semDirigente === 1 && r.body.numeros.paraConferir === 1 && r.body.numeros.termos === 0,
    "os números: 6 vagos (as congregações e a diretoria da área), 1 sem dirigente, 1 para conferir", r.body.numeros);
  ok(JSON.stringify(titulos(r)) === JSON.stringify([`Dirigente de ${MS}`, `Tesoureiro da ${AP}`, ...(dezembro ? ["A virada do ano"] : [])]), "Precisa de você", titulos(r));
  const dirMS = achar(r, `Dirigente de ${MS}`);
  ok(dirMS.meu && dirMS.acao.rotulo === "Pôr" && dirMS.acao.alvo.lugarId === ms && dirMS.acao.alvo.cargoId === K.dir && / · você ou a Geral$/.test(dirMS.sub), "o dirigente que falta: Pôr, você ou a Geral", dirMS);
  const tesA = achar(r, `Tesoureiro da ${AP}`);
  ok(tesA.meu && tesA.acao.alvo.lugarTipo === "AREA" && tesA.acao.alvo.lugarId === areaP && /^vago desde /.test(tesA.sub), "a diretoria da área: Preencher na área", tesA);
  const lista = r.body.congregacoes.map((x) => [x.nome, x.etiqueta.texto]);
  ok(JSON.stringify(lista) === JSON.stringify([[MS, "sem dirigente"], [BT, "2 vagos"], [VN, "1 vago"]]), "a lista: quem precisa de atenção primeiro", lista);
  ok(r.body.congregacoes[0].texto === "sem dirigente · 1 vago" && /^os 2 tesoureiros vagos desde \d\d\/\d\d/.test(r.body.congregacoes[1].texto)
    && /^1º tesoureiro vago · cultos há \d+ meses$/.test(r.body.congregacoes[2].texto), "os textos da lista", r.body.congregacoes.map((x) => x.texto));
  ok(!JSON.stringify(r.body).includes(BS) && !JSON.stringify(r.body).includes(AQ), "nada da outra área");
  r = await PAINEL("pastorParcial");
  ok(r.status === 200 && r.body.nivel === "local" && r.body.onde === "nas suas 2 congregações", "sem a área inteira no alcance: o painel do local", r.body.onde);

  console.log("== a Geral ==");
  r = await PAINEL("geral");
  ok(r.status === 200 && r.body.nivel === "geral" && r.body.onde === "na igreja toda", "o nível Geral");
  const subDe = (t) => (achar(r, t) || {}).sub;
  ok(achar(r, `${MS} sem dirigente`) && new RegExp(`^${AP} · desde `).test(subDe(`${MS} sem dirigente`)) && subDe(`${BS} sem dirigente`) === AQ
    && subDe(`${AQ} sem pastor de área`) === "ninguém no cargo ainda", "as congregações sem dirigente e a área sem pastor", titulos(r));
  ok(["Presidente vago", "Secretário Geral vago", "Tesoureiro Geral vago"].every((t) => achar(r, t) && achar(r, t).meu && achar(r, t).acao.alvo.lugarTipo === "GLOBAL"),
    "os cargos da Geral vagos, com o Preencher da Geral");
  ok(r.body.precisa.filter((x) => x.acao).every((x) => x.meu), "a Geral põe tudo o que o painel dela oferece");
  const linhaArea = (n) => r.body.areas.find((a) => a.nome === n);
  ok(linhaArea(AP) && linhaArea(AP).vagos === 6 && linhaArea(AP).semDirigente === 1 && linhaArea(AP).paraConferir === 1 && linhaArea(AP).termos === 0, "a Área P na lista", linhaArea(AP));
  ok(linhaArea(AQ) && linhaArea(AQ).vagos === 9 && linhaArea(AQ).semDirigente === 1 && linhaArea(AQ).paraConferir === 1, "a Área Q: 6 da congregação e 3 da área", linhaArea(AQ));
  if (dezembro) {
    ok(JSON.stringify(linhaArea(AP).renovados) === JSON.stringify({ feitos: 0, total: 4 }) && r.body.numeros.renovados && r.body.numeros.renovados.feitos === 0,
      "em dezembro: a de 2027 (os dirigentes e o pastor renovados)", linhaArea(AP).renovados);
  }

  console.log("== o renovado para o ano que vem ==");
  await mand(K.dir, 1, "CONGREGACAO", vn, abel, { ini: `${ano + 1}-01-01`, fim: `${ano + 1}-12-31` });
  r = await PAINEL("geral");
  ok(r.body.areas.find((a) => a.nome === AP).renovados.feitos === 1 && r.body.numeros.renovados.feitos >= 1, "a Geral conta o dirigente renovado", r.body.areas.find((a) => a.nome === AP));
  r = await PAINEL("local");
  ok(r.body.virada.vencem[0].sub === `Dirigente · renovado para ${ano + 1}` && r.body.numeros.vagos === 1, "a virada do local: \"renovado\"; o vago de hoje continua vago", r.body.virada.vencem[0]);

  console.log("== duas congregações ==");
  r = await PAINEL("dois");
  const dirBS = (r.body.precisa || []).find((x) => x.titulo === "Dirigente vago");
  ok(r.body.onde === "nas suas 2 congregações" && dirBS && dirBS.sub === `${BS} · o pastor de área ou a Geral põe` && dirBS.meu === false && dirBS.acao === null,
    "o local de duas congregações: o nome em cada aviso; o dirigente vago sem o botão", dirBS);

  console.log("== o fluxo: Dar a posse tira o aviso ==");
  const posse = await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: TOKENS.local(),
    corpo: { cargoId: K.tes, posicao: 1, lugar: { tipo: "CONGREGACAO", id: vn }, membroId: marcos, inicio: hoje } });
  ok(posse.status === 201, "o Marcos toma posse do 1º tesoureiro", posse.body);
  r = await PAINEL("local");
  ok(r.body.numeros.vagos === 0 && !titulos(r).includes("1º tesoureiro vago") && r.body.virada.vencem.length === 6, "o painel sem o vago, e ele entra na virada", titulos(r));
}

principal().then(() => L.fim("e2e-401 (a Estrutura: o painel)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
