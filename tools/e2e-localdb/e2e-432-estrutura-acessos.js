// e2e-432-estrutura-acessos.js — a Estrutura (FASE 10, módulo 3), F6b: OS ACESSOS DOS CARGOS (r36-varios, local e área) e o "Lembrar" contra o SQL
// Server de verdade. Só dados de mentira (nomes inventados). Prova:
//  - o dirigente vê os cargos de Vila Nova: quem está, valendo (o termo aceito), esperando o termo (com o termo) e vago; "você" na linha dele; os números;
//  - o pastor de área vê as congregações da área em números (com acesso, esperando, vagos, o que olhar), a diretoria da área e quem tem cargo em dois
//    níveis; a congregação da área abre como o dirigente vê, com o "+1 na área" de quem tem cargo também na área;
//  - a Geral escolhe a área; o lugar fora do alcance e o que não existe dão a MESMA resposta (404);
//  - "Lembrar" põe UM aviso no sino de quem não aceitou (lembrar de novo não repete); o termo aceito e o cargo fora do alcance são recusados.
// Roda sobre a base cenario-433 (desde a F6e; a 432 desde a F6c): `BASE=cenario-433 bash rodar.sh roteiro e2e-432-estrutura-acessos.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-dos-acessos-dos-cargos-" + "x".repeat(24);
const L = require("./lib");
const { ok, q, escalar } = L;
const { chamarRota } = require("./lib-afm");

const VN = "Vila Nova E2E432", MS = "Monte Sião E2E432", LB = "Liberdade E2E432", AREA = "Área E2E432", OUTRA = "Área Outra E2E432";
const M = { davi: 997201, abel: 997202, paulo: 997203, sueli: 997204, rita: 997205, marcos: 997206, samuel: 997207 };
const SENHA = { abel: "Senha do Abel E2E432", paulo: "Senha do Paulo E2E432", sueli: "Senha da Sueli E2E432", rita: "Senha da Rita E2E432", davi: "Senha do Davi E2E432" };
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.45.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`, "user-agent": "Roteiro E2E432" });
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 300)}`;
const TOKENS = {
  local: () => L.LIDER(M.abel, ["estrutura"], [VN]),
  pastor: () => L.LIDER(M.davi, ["estrutura"], [VN, MS], "AREA"),
  geral: () => L.GERAL(M.samuel, ["estrutura"])
};
const ACESSOS = (quem, query = {}) => chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "acessos" }, token: TOKENS[quem](), query });
const LEMBRAR = (quem, mandatoId) => chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "lembrar", id: String(mandatoId) }, token: TOKENS[quem](), corpo: {} });
const POR = (quem, corpo) => chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: TOKENS[quem](), corpo });
const entrar = (matricula, senha) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha }, headers: ip() });

async function principal() {
  const pool = await L.obterPool();
  const senhas = require(L.path.join(L.API, "shared/senhaPessoa"));
  const hoje = L.hojeBr();

  // o cenário: a Área E2E432 (Vila Nova 7 e Monte Sião 12, sem dirigente) e outra área (Liberdade 31), fora do alcance do pastor
  await q(`DELETE FROM Notificacoes WHERE DestinatarioMembroId BETWEEN 997201 AND 997299;
           DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 997201 AND 997299);
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997201 AND 997299;
           DELETE FROM AcessoTentativas WHERE MembroId BETWEEN 997201 AND 997299; DELETE FROM SenhasPessoa WHERE MembroId BETWEEN 997201 AND 997299;
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997201 AND 997299;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E432%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E432%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (@a, 1), (@o, 1)`, { a: AREA, o: OUTRA });
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: AREA });
  const outra = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: OUTRA });
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 7), (@ms, 1, @a, 12), (@lb, 1, @o, 31)`, { vn: VN, ms: MS, lb: LB, a: area, o: outra });
  const cong = (n) => escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n });
  const vn = await cong(VN), ms = await cong(MS), lb = await cong(LB);
  for (const [id, nome, c, titulo] of [[M.davi, "Davi Teixeira E2E432", ms, "PASTOR"], [M.abel, "Abel Nogueira E2E432", vn, "PASTOR"], [M.paulo, "Paulo Mendes E2E432", vn, null],
    [M.sueli, "Sueli Rocha E2E432", vn, null], [M.rita, "Rita Gomes E2E432", vn, null], [M.marcos, "Marcos Vieira E2E432", lb, null], [M.samuel, "Samuel Araújo E2E432", vn, "PASTOR"]]) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial)
             VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'M', '1980-01-01', '2015-01-01', @t)`, { id, n: nome, c, t: titulo });
  }
  const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { dir: await cargo("CONGREGACAO", "Dirigente"), sec: await cargo("CONGREGACAO", "Secretário"), tes: await cargo("CONGREGACAO", "Tesoureiro"),
    pastor: await cargo("AREA", "Pastor de área"), tesArea: await cargo("AREA", "Tesoureiro da área") };
  const pedido = (cargoId, posicao, tipo, id, membroId) => ({ cargoId, posicao, lugar: { tipo, id }, membroId, inicio: hoje });
  const posse = {};
  const por = async (chave, quem, corpo) => { const r = await POR(quem, corpo); if (r.status !== 201) console.log("posse recusada", chave, resumo(r)); posse[chave] = r.body.mandatoId; };
  await por("davi", "geral", pedido(K.pastor, 1, "AREA", area, M.davi));
  await por("rita", "pastor", pedido(K.tesArea, 1, "AREA", area, M.rita));
  await por("abel", "pastor", pedido(K.dir, 1, "CONGREGACAO", vn, M.abel));
  await por("paulo", "local", pedido(K.sec, 2, "CONGREGACAO", vn, M.paulo));
  await por("sueli", "local", pedido(K.tes, 1, "CONGREGACAO", vn, M.sueli));
  await por("ritaVN", "local", pedido(K.sec, 1, "CONGREGACAO", vn, M.rita));
  await por("marcos", "geral", pedido(K.dir, 1, "CONGREGACAO", lb, M.marcos));
  const termo = (mandatoId) => escalar("SELECT TermoId FROM EstruturaTermos WHERE MandatoId = @m", { m: mandatoId });
  // os aceites (o Paulo fica sem)
  for (const [quem, chaves] of [["davi", ["davi"]], ["abel", ["abel"]], ["sueli", ["sueli"]], ["rita", ["rita", "ritaVN"]]]) {
    await senhas.gravarSenha(pool, M[quem], SENHA[quem]);
    for (const k of chaves) {
      const e = await entrar(M[quem], SENHA[quem]);
      const r = await chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(await termo(posse[k])) }, token: e.body.token,
        corpo: { frase: true, senha: SENHA[quem] }, headers: ip() });
      if (r.status !== 200) console.log("aceite recusado", k, resumo(r));
    }
  }
  ok(Object.keys(posse).length === 7 && Object.values(posse).every(Boolean), "o cenário: 7 posses de mentira, 6 aceites", JSON.stringify(posse));

  console.log("== o dirigente: os acessos dos cargos de Vila Nova ==");
  const loc = await ACESSOS("local");
  const linha = (lista, rotulo) => (lista || []).find((l) => l.rotulo === rotulo) || {};
  const L1 = loc.body.linhas || [];
  ok(loc.status === 200 && loc.body.tipo === "congregacao" && loc.body.congregacao.nome === VN && loc.body.congregacao.numero === 7,
    "sem lugar, o dirigente cai em Vila Nova (nº 7)", resumo(loc));
  ok(linha(L1, "Dirigente").situacao === "ok" && linha(L1, "Dirigente").voce === true && linha(L1, "Dirigente").aceitoEm === hoje,
    "o Dirigente: o Abel, valendo desde o aceite de hoje, marcado como \"você\"", JSON.stringify(linha(L1, "Dirigente")));
  const p2 = linha(L1, "2º secretário");
  ok(p2.situacao === "termo" && /Paulo Mendes/.test(p2.nome) && p2.postoEm === hoje && !!p2.termoId && p2.voce === false && !p2.aceitoEm,
    "o 2º secretário: o Paulo, esperando o termo, posto hoje", JSON.stringify(p2));
  ok(linha(L1, "1º tesoureiro").situacao === "ok" && linha(L1, "2º tesoureiro").situacao === "vago" && linha(L1, "Vice-dirigente").situacao === "vago",
    "o 1º tesoureiro valendo; o 2º tesoureiro e o vice-dirigente vagos");
  const cobrados = await escalar("SELECT SUM(CASE WHEN Cobrado = 1 THEN Posicoes ELSE 0 END) FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Ativo = 1");
  const n1 = loc.body.numeros || {};
  ok(n1.comAcesso === 3 && n1.peloCargo === 3 && n1.semCargo === 0 && n1.esperando === 1 && n1.vagos === cobrados - 4,
    "os números: 3 com acesso (pelo cargo), 0 sem cargo, 1 esperando, os vagos que contam", JSON.stringify(n1));
  const r1 = linha(L1, "1º secretário");
  ok(r1.situacao === "ok" && JSON.stringify(r1.outros) === JSON.stringify([{ nivel: "AREA", texto: `tesoureiro da ${AREA}` }]),
    "a 1ª secretária, a Rita, com o outro cargo dela marcado (\"+1 na área\")", JSON.stringify(r1));
  ok(L1.length === 6 && L1.every((l) => l.lugarTipo === "CONGREGACAO" && l.lugarId === vn), "uma linha por cargo e posição (6), todas de Vila Nova");

  console.log("== o alcance: o que está fora e o que não existe dão a mesma resposta ==");
  const foraMS = await ACESSOS("local", { congregacao: String(ms) });
  const naoExiste = await ACESSOS("local", { congregacao: "999999" });
  const areaDoLocal = await ACESSOS("local", { area: String(area) });
  ok(foraMS.status === 404 && naoExiste.status === 404 && areaDoLocal.status === 404 && foraMS.body.mensagem === naoExiste.body.mensagem,
    "o dirigente pede Monte Sião, a área e um id que não existe: 404, a mesma mensagem", `${resumo(foraMS)} | ${resumo(naoExiste)}`);
  const lixo = await ACESSOS("local", { congregacao: `${vn}' OR 1=1` });
  ok(lixo.status === 400, "o id com injeção: 400", resumo(lixo));

  console.log("== o pastor de área: os acessos da área ==");
  const ar = await ACESSOS("pastor");
  const cVN = (ar.body.congregacoes || []).find((c) => c.nome === VN) || {}, cMS = (ar.body.congregacoes || []).find((c) => c.nome === MS) || {};
  ok(ar.status === 200 && ar.body.tipo === "area" && ar.body.area.nome === AREA && ar.body.area.congregacoes === 2 && ar.body.areas === undefined,
    "sem lugar, o pastor cai na Área E2E432 (2 congregações), sem a escolha de área", resumo(ar));
  ok(cVN.comAcesso === 3 && cVN.esperando === 1 && cVN.numero === 7 && cMS.comAcesso === 0 && cMS.olhar.texto === "sem dirigente: a área põe" && cMS.olhar.tom === "verm",
    "Vila Nova: 3 com acesso e 1 esperando; Monte Sião: ninguém, sem dirigente (a área põe)", JSON.stringify([cVN, cMS]));
  const dir = ar.body.diretoria || [];
  ok(linha(dir, "Pastor de área").voce === true && linha(dir, "Pastor de área").situacao === "ok" && /Rita Gomes/.test(linha(dir, "Tesoureiro da área").nome || "")
    && linha(dir, "Secretário da área").situacao === "vago", "a diretoria da área: o pastor (você), a Rita tesoureira e o secretário vago", JSON.stringify(dir));
  const dois = ar.body.doisNiveis || [];
  ok(dois.length === 1 && /Rita Gomes/.test(dois[0].nome) && JSON.stringify(dois[0].cargos) === JSON.stringify([`tesoureiro da ${AREA}`, `1º secretário de ${VN}`]),
    "com cargo em dois níveis: a Rita (tesoureiro da área e 1º secretário de Vila Nova)", JSON.stringify(dois));
  ok(ar.body.numeros.comAcesso === 5 && ar.body.numeros.esperando === 1 && ar.body.numeros.doisNiveis === 1,
    "os números da área: 5 com acesso (3 nas congregações e 2 na diretoria), 1 esperando, 1 em dois níveis", JSON.stringify(ar.body.numeros));
  const msLocal = await ACESSOS("pastor", { congregacao: String(ms) });
  ok(msLocal.status === 200 && msLocal.body.tipo === "congregacao" && msLocal.body.linhas.every((l) => l.situacao === "vago")
    && linha(msLocal.body.linhas, "Dirigente").situacao === "vago" && linha(msLocal.body.linhas, "Dirigente").podePreencher === true,
  "o pastor abre Monte Sião como o dirigente vê: tudo vago; o dirigente, o pastor pode pôr", JSON.stringify(msLocal.body.linhas));
  ok((await ACESSOS("pastor", { congregacao: String(lb) })).status === 404 && (await ACESSOS("pastor", { area: String(outra) })).status === 404,
    "Liberdade e a outra área estão fora do alcance do pastor: 404");

  console.log("== a Geral escolhe a área ==");
  const g = await ACESSOS("geral", { area: String(area) });
  ok(g.status === 200 && g.body.tipo === "area" && (g.body.areas || []).some((a) => a.id === area && a.nome === AREA) && (g.body.areas || []).some((a) => a.id === outra)
    && g.body.numeros.comAcesso === 5, "a Geral vê a lista das áreas para escolher e a Área E2E432 com os mesmos números", resumo(g));
  const gLb = await ACESSOS("geral", { congregacao: String(lb) });
  ok(gLb.status === 200 && linha(gLb.body.linhas, "Dirigente").situacao === "termo", "a Geral abre Liberdade: o Marcos esperando o termo");

  console.log("== Lembrar ==");
  const l1 = await LEMBRAR("local", posse.paulo);
  const avisos = async () => q(`SELECT RegraChave, ReferenciaTabela, ReferenciaId, Mensagem FROM Notificacoes WHERE DestinatarioMembroId = @m`, { m: M.paulo });
  const av = await avisos();
  ok(l1.status === 200 && l1.body.criada === true && /Paulo Mendes/.test(l1.body.nome) && av.length === 1 && av[0].RegraChave === "TERMO_POSSE_LEMBRETE"
    && av[0].ReferenciaTabela === "EstruturaTermos" && av[0].ReferenciaId === p2.termoId && av[0].Mensagem.includes(`2º secretário de ${VN}`),
  "o dirigente lembra o Paulo: um aviso no sino dele, do termo de 2º secretário de Vila Nova", `${resumo(l1)} | ${JSON.stringify(av)}`);
  const l2 = await LEMBRAR("pastor", posse.paulo);
  ok(l2.status === 200 && l2.body.criada === false && (await avisos()).length === 1, "lembrar de novo (o pastor) não repete o aviso", resumo(l2));
  const aceito = await LEMBRAR("local", posse.sueli);
  ok(aceito.status === 409 && aceito.body.mensagem === "O termo já foi aceito.", "o termo já aceito: 409", resumo(aceito));
  const fora = await LEMBRAR("local", posse.marcos);
  const nenhum = await LEMBRAR("local", 99999999);
  ok(fora.status === 404 && nenhum.status === 404 && fora.body.mensagem === nenhum.body.mensagem
    && (await escalar("SELECT COUNT(*) FROM Notificacoes WHERE DestinatarioMembroId = @m", { m: M.marcos })) === 0,
  "o cargo fora do alcance e o que não existe: 404, a mesma mensagem, nenhum aviso", `${resumo(fora)} | ${resumo(nenhum)}`);

  console.log("== o Paulo aceita: o acesso passa a valer ==");
  await senhas.gravarSenha(pool, M.paulo, SENHA.paulo);
  const eP = await entrar(M.paulo, SENHA.paulo);
  await chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(p2.termoId) }, token: eP.body.token, corpo: { frase: true, senha: SENHA.paulo }, headers: ip() });
  const depois = await ACESSOS("local");
  ok(linha(depois.body.linhas, "2º secretário").situacao === "ok" && depois.body.numeros.esperando === 0 && depois.body.numeros.comAcesso === 4,
    "depois do aceite, o 2º secretário vale e ninguém espera o termo", JSON.stringify(depois.body.numeros));
  const tarde = await LEMBRAR("local", posse.paulo);
  ok(tarde.status === 409, "lembrar depois do aceite: 409", resumo(tarde));
}

principal().then(() => L.fim("e2e-432 (a Estrutura: os acessos dos cargos)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
