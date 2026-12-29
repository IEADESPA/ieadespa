// e2e-435-estrutura-cargo-vago.js — a Estrutura (FASE 10, módulo 3), F6e: O CARGO VAGO (r36-vago), contra o SQL Server de verdade. Só dados de mentira
// (nomes inventados). Prova:
//  - o cargo acaba por causa (a vacância: a disciplina e a carta de mudança, com o motivo CARTA_MUDANCA da migração 433);
//  - o painel do dirigente: "1º tesoureiro vago · o cargo do Marcos ... acabou · Resolver ›" (sem a causa), o "o que fazer" com a Sueli, o termo pendente
//    com o "Lembrar ›";
//  - os cargos vagos: a área (o que falta e quem resolve, sem a causa nem quem saiu) e a Geral (a causa e quem saiu; a fila do 2º que subiu fica no 1º);
//  - "O 2º passa a 1º" (GET e POST estrutura/subir/{mandatoId}): quem pode (o dirigente; a área e o tesoureiro não; fora do alcance e o que não existe, o
//    MESMO 404), o lixo, o 1º que já está no cargo, a marca da confirmação, os dois "Confirmar" ao mesmo tempo (só um vale);
//  - depois de subir: o 2º fecha com SUBIU, o 1º nasce hoje com o mesmo fim e o termo novo; o acesso dela NÃO para (a sessão nova tem o Financeiro pelo
//    mandato de 1º, valendo pelo termo de 2º já aceito); os acessos dos cargos dizem "subiu de 2ª"; o painel troca o aviso;
//  - quem saiu: "O seu cargo de 1º tesoureiro de ... acabou" no meu-acesso dele.
// Roda sobre a base cenario-433: `BASE=cenario-433 bash rodar.sh roteiro e2e-435-estrutura-cargo-vago.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-do-cargo-vago-" + "x".repeat(28);
const L = require("./lib");
const { ok, q, escalar } = L;
const { chamarRota } = require("./lib-afm");
const { spawn } = require("child_process");

const VN = "Vila Nova E2E435", BT = "Betel E2E435", JD = "Jardim E2E435", AREA = "Área E2E435", OUTRA = "Área Outra E2E435";
const M = { abel: 997501, marcos: 997502, sueli: 997503, paulo: 997504, debora: 997505, samuel: 997506, davi: 997507, lia: 997508, noemi: 997509, ana: 997510,
  joana: 997511, ivan: 997512 };
const SENHA = (k) => `Senha de mentira da pessoa ${k} E2E435`;
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.48.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`, "user-agent": "Roteiro E2E435" });
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 500)}`;
const TOKENS = {
  abel: () => L.LIDER(M.abel, ["estrutura"], [VN]),
  noemi: () => L.LIDER(M.noemi, ["estrutura"], [BT]),
  lia: () => L.LIDER(M.lia, ["estrutura"], [JD]),
  area: () => L.LIDER(M.davi, ["estrutura"], [VN, BT], "AREA"),
  geral: () => L.GERAL(M.samuel, ["estrutura"]),
  tesoureiro: () => L.LIDER(M.sueli, ["financeiro"], [VN])
};
const R = (quem, metodo, acao, id, corpo) => chamarRota("Estrutura/index.js", { metodo, binding: { acao, ...(id !== undefined ? { id: String(id) } : {}) },
  token: TOKENS[quem](), ...(corpo !== undefined ? { corpo } : {}) });
const POR = (quem, corpo) => R(quem, "POST", "mandatos", undefined, corpo);
const entrar = (matricula, senha) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha }, headers: ip() });
const ACEITAR = (token, termoId, senha) => chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(termoId) }, token,
  corpo: { frase: true, senha }, headers: ip() });
const MEU = (token) => chamarRota("EstruturaTermos/index.js", { metodo: "GET", binding: { acao: "meu-acesso" }, token });
const doCargo = (s) => ((s && s.concessoes) || []).filter((c) => c.origem === "CARGO");
// as linhas de Vila Nova (o resto do cenário e da base tem outros cargos vagos)
const minhas = (linhas) => (linhas || []).filter((l) => l.lugarTipo === "CONGREGACAO" && l.congregacao === `7 · ${VN}`);
// a corrida de verdade: cada chamada num processo node próprio, com a sua conexão (como o e2e-21); todos chamam no mesmo instante
function disparar(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 700;
  return Promise.all(chamadas.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), L.path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1, erro: "sem resultado" }); });
  })));
}

async function principal() {
  const pool = await L.obterPool();
  const { sql } = L;
  const senhas = require(L.path.join(L.API, "shared/senhaPessoa"));
  const vacancia = require(L.path.join(L.API, "shared/vacancia"));
  const hoje = L.hojeBr();

  // o cenário: a Área E2E435 (Vila Nova 7 e Betel 27) e outra área (Jardim 15)
  await q(`DELETE FROM Notificacoes WHERE DestinatarioMembroId BETWEEN 997501 AND 997599;
           DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 997501 AND 997599);
           UPDATE EstruturaMandatos SET SubiuDeMandatoId = NULL WHERE MembroId BETWEEN 997501 AND 997599;
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997501 AND 997599;
           DELETE FROM AcessoTentativas WHERE MembroId BETWEEN 997501 AND 997599; DELETE FROM SenhasPessoa WHERE MembroId BETWEEN 997501 AND 997599;
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997501 AND 997599;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E435%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E435%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (@a, 1), (@o, 1)`, { a: AREA, o: OUTRA });
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: AREA });
  const outra = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: OUTRA });
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 7), (@bt, 1, @a, 27), (@jd, 1, @o, 15)`, { vn: VN, bt: BT, jd: JD, a: area, o: outra });
  const cong = (n) => escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n });
  const vn = await cong(VN), bt = await cong(BT), jd = await cong(JD);
  for (const [id, nome, c, sexo, titulo] of [[M.abel, "Abel Nogueira E2E435", vn, "M", "PASTOR"], [M.marcos, "Marcos Vieira E2E435", vn, "M", null],
    [M.sueli, "Sueli Rocha E2E435", vn, "F", null], [M.paulo, "Paulo Mendes E2E435", vn, "M", null], [M.debora, "Débora Lima E2E435", vn, "F", null],
    [M.samuel, "Samuel Araújo E2E435", vn, "M", "PASTOR"], [M.davi, "Davi Teixeira E2E435", vn, "M", "PASTOR"], [M.lia, "Lia Moura E2E435", jd, "F", null],
    [M.noemi, "Noemi Castro E2E435", bt, "F", null], [M.ana, "Ana Lúcia Prado E2E435", bt, "F", null], [M.joana, "Joana Prado E2E435", bt, "F", null],
    [M.ivan, "Ivan Castro E2E435", vn, "M", "PRESBITERO"]]) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial)
             VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1975-01-01', '2011-03-02', @t)`, { id, n: nome, c, s: sexo, t: titulo });
  }
  const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { dir: await cargo("CONGREGACAO", "Dirigente"), vice: await cargo("CONGREGACAO", "Vice-dirigente"), sec: await cargo("CONGREGACAO", "Secretário"), tes: await cargo("CONGREGACAO", "Tesoureiro") };
  const posse = async (quem, cargoId, posicao, lugarId, membroId) => {
    const r = await POR(quem, { cargoId, posicao, lugar: { tipo: "CONGREGACAO", id: lugarId }, membroId, inicio: hoje });
    if (r.status !== 201) console.log("posse recusada", membroId, resumo(r));
    return r.body;
  };
  const aceitar = async (k, termoId) => {
    await senhas.gravarSenha(pool, M[k], SENHA(k));
    const e = await entrar(M[k], SENHA(k));
    return ACEITAR(e.body.token, termoId, SENHA(k));
  };
  await posse("geral", K.dir, 1, vn, M.abel);
  const ivan = await posse("abel", K.vice, 1, vn, M.ivan);
  const marcos = await posse("abel", K.tes, 1, vn, M.marcos);
  const sueli2 = await posse("abel", K.tes, 2, vn, M.sueli);
  const debora = await posse("abel", K.sec, 1, vn, M.debora);
  const paulo = await posse("abel", K.sec, 2, vn, M.paulo);
  ok(!!ivan.mandatoId && !!marcos.mandatoId && !!sueli2.mandatoId && !!paulo.mandatoId, "o cenário de Vila Nova (de mentira): o dirigente, o vice, os tesoureiros e os secretários");
  const a1 = await aceitar("sueli", sueli2.termoId);
  const a2 = await aceitar("debora", debora.termoId);
  ok(a1.status === 200 && a1.body.acesso && a1.body.acesso.vale && a2.status === 200, "a Sueli (2ª tesoureira) e a Débora aceitam o termo; o Paulo ainda não", resumo(a1));

  console.log("== o cargo acaba por causa: a disciplina ==");
  await vacancia.encerrarVinculos(pool, sql, M.marcos, "DISCIPLINA");
  const fimMarcos = (await q(`SELECT CONVERT(char(10), EncerradoEm, 23) AS E, Motivo FROM EstruturaMandatos WHERE MandatoId = @id`, { id: marcos.mandatoId }))[0];
  ok(fimMarcos.E === hoje && fimMarcos.Motivo === "DISCIPLINA", "o mandato do Marcos fecha hoje, pela disciplina", JSON.stringify(fimMarcos));

  console.log("== o painel do dirigente ==");
  const p1 = await R("abel", "GET", "painel");
  const vago1 = (p1.body.precisa || []).find((x) => x.titulo === "1º tesoureiro vago");
  ok(p1.status === 200 && vago1 && vago1.sub === `desde ${hoje.slice(8, 10)}/${hoje.slice(5, 7)} · o cargo do Marcos Vieira E2E435 acabou`
    && vago1.acao && vago1.acao.rotulo === "Resolver", "o vago: o cargo acabou (sem a causa) e o Resolver", resumo(p1));
  ok(!/disciplin/i.test(JSON.stringify(p1.body)), "o painel do dirigente não fala da causa");
  const card = (p1.body.resolver || [])[0];
  ok(card && card.passos[0].titulo === "A 2ª tesoureira, Sueli Rocha E2E435, passa a 1ª" && card.passos[0].acao.mandatoId === sueli2.mandatoId
    && card.botao === "Passar a Sueli a 1ª", "o \"o que fazer\": a Sueli passa a 1ª", JSON.stringify(card));
  const termo = (p1.body.precisa || []).find((x) => x.chave === `termo:${paulo.mandatoId}`);
  ok(termo && termo.titulo === "O termo do 2º secretário" && termo.sub === "o Paulo Mendes E2E435 ainda não aceitou" && termo.acao.tela === "lembrar",
    "o termo pendente do Paulo, com o Lembrar", JSON.stringify(termo));
  ok(p1.body.numeros.comGente && p1.body.numeros.comGente.feitos === 5 && p1.body.numeros.comGente.total === 6, "5 de 6 cargos com gente", JSON.stringify(p1.body.numeros));

  console.log("== os cargos vagos: a área e a Geral ==");
  const va = await R("area", "GET", "vagos");
  const la = minhas(va.body.linhas);
  ok(va.status === 200 && va.body.nivel === "area" && la.length === 1 && la[0].congregacao === `7 · ${VN}` && la[0].cargo === "1º tesoureiro"
    && la[0].oQueFalta === "o 2º subir a 1º" && la[0].quemResolve === "o dirigente ou a Geral", "a área: Vila Nova, o 2º subir a 1º, quem resolve é o dirigente ou a Geral", resumo(va));
  ok(la[0].causa === undefined && la[0].quemSaiu === undefined && !/disciplin/i.test(JSON.stringify(va.body)), "a área não vê a causa nem quem saiu");
  const vg = await R("geral", "GET", "vagos");
  const lg = minhas(vg.body.linhas);
  ok(vg.status === 200 && lg.length === 1 && lg[0].quemSaiu === "Marcos Vieira E2E435" && lg[0].causa && lg[0].causa.texto === "Disciplina"
    && lg[0].onde === `${VN} · ${AREA}`, "a Geral: quem saiu e a causa", resumo({ status: vg.status, body: lg }));
  ok(lg[0].voce === true && lg[0].quemResolve === "você" && lg[0].acao.tela === "subir" && lg[0].acao.mandatoId === sueli2.mandatoId,
    "a Geral também resolve (#216): tocar abre o \"O 2º passa a 1º\"", JSON.stringify(lg[0]));
  const vl = await R("abel", "GET", "vagos");
  ok(vl.status === 200 && vl.body.nivel === "local" && minhas(vl.body.linhas).length === 1 && !/disciplin/i.test(JSON.stringify(vl.body)), "o local: só os dele, sem a causa", resumo(vl));

  console.log("== O 2º passa a 1º: quem pode ==");
  const t1 = await R("abel", "GET", "subir", sueli2.mandatoId);
  ok(t1.status === 200 && t1.body.titulo === `O 2º passa a 1º: tesoureiro de ${VN}` && t1.body.sobe.mandatoId === sueli2.mandatoId
    && t1.body.confirmo.startsWith("Confirmo que a Sueli Rocha E2E435 passa a 1ª tesoureira de ") && t1.body.termo.assinaturas[1].quem === "Pr. Abel Nogueira E2E435, quem deu a posse",
  "a tela do dirigente", resumo(t1));
  const naoExiste = await R("abel", "GET", "subir", 2147483000);
  const fora = await R("lia", "GET", "subir", sueli2.mandatoId);
  ok(naoExiste.status === 404 && fora.status === 404 && JSON.stringify(naoExiste.body) === JSON.stringify(fora.body),
    "fora do alcance (a dirigente de outra congregação) e o que não existe: a MESMA resposta (404)", `${resumo(naoExiste)} | ${resumo(fora)}`);
  const daArea = await R("area", "GET", "subir", sueli2.mandatoId);
  ok(daArea.status === 403 && daArea.body.mensagem === "A diretoria da congregação, quem põe é quem tem a Estrutura nela ou na Geral; sem dirigente, também quem a tem na área.", "a área vê, mas não confirma (403: Vila Nova tem dirigente)", resumo(daArea));
  const daGeralSubir = await R("geral", "GET", "subir", sueli2.mandatoId);
  ok(daGeralSubir.status === 200 && daGeralSubir.body.sub.endsWith("quem confirma é o dirigente ou a Geral") && daGeralSubir.body.termo.assinaturas[1].quem === "Pr. Samuel Araújo E2E435, quem deu a posse",
    "a tela da Geral, que também confirma (#216)", resumo(daGeralSubir));
  const tes = await R("tesoureiro", "GET", "subir", sueli2.mandatoId);
  ok(tes.status === 403, "o tesoureiro (sem a Estrutura): 403", resumo(tes));
  const doPrimeiro = await R("abel", "GET", "subir", marcos.mandatoId);
  ok(doPrimeiro.status === 409 && doPrimeiro.body.mensagem === "Só o 2º passa a 1º.", "o mandato do 1º não sobe (409)", resumo(doPrimeiro));
  const comPrimeiro = await R("abel", "GET", "subir", paulo.mandatoId);
  ok(comPrimeiro.status === 409 && /O 1º já está no cargo/.test(comPrimeiro.body.mensagem), "o 2º secretário não sobe: a Débora é a 1ª (409)", resumo(comPrimeiro));
  for (const id of ["abc", "0", "-1", "1 OR 1=1"]) {
    const r = await R("abel", "GET", "subir", id);
    ok(r.status === 400, `lixo no id (${id}): 400`, resumo(r));
  }
  const semMarca = await R("abel", "POST", "subir", sueli2.mandatoId, { confirmo: "sim" });
  ok(semMarca.status === 400, "o Confirmar sem a marca: 400", resumo(semMarca));
  const daAreaPost = await R("area", "POST", "subir", sueli2.mandatoId, { confirmo: true });
  ok(daAreaPost.status === 403, "a área não confirma (403)", resumo(daAreaPost));

  console.log("== O 2º passa a 1º: o Confirmar ==");
  const c1 = await R("abel", "POST", "subir", sueli2.mandatoId, { confirmo: true });
  ok(c1.status === 201 && c1.body.rotulo === "1ª tesoureira" && !!c1.body.termoId, "o dirigente confirma: 201, o termo novo", resumo(c1));
  const velho = (await q(`SELECT CONVERT(char(10), EncerradoEm, 23) AS E, Motivo FROM EstruturaMandatos WHERE MandatoId = @id`, { id: sueli2.mandatoId }))[0];
  const novo = (await q(`SELECT Posicao, MembroId, CONVERT(char(10), Inicio, 23) AS I, CONVERT(char(10), Fim, 23) AS F, SubiuDeMandatoId, EncerradoEm FROM EstruturaMandatos
    WHERE MandatoId = @id`, { id: c1.body.mandatoId }))[0];
  const termoNovo = (await q(`SELECT AceitoEm FROM EstruturaTermos WHERE TermoId = @id`, { id: c1.body.termoId }))[0];
  ok(velho.E === hoje && velho.Motivo === "SUBIU", "o mandato de 2ª fecha hoje com SUBIU", JSON.stringify(velho));
  ok(novo.Posicao === 1 && novo.MembroId === M.sueli && novo.I === hoje && novo.F === `${hoje.slice(0, 4)}-12-31` && novo.SubiuDeMandatoId === sueli2.mandatoId && !novo.EncerradoEm,
    "o de 1ª nasce hoje, com o mesmo fim e de onde subiu", JSON.stringify(novo));
  ok(termoNovo && termoNovo.AceitoEm === null, "o termo de 1ª nasce pendente");
  const de_novo = await R("abel", "POST", "subir", sueli2.mandatoId, { confirmo: true });
  ok(de_novo.status === 409, "confirmar de novo: 409", resumo(de_novo));

  console.log("== o acesso dela não para ==");
  const e2 = await entrar(M.sueli, SENHA("sueli"));
  const s2 = doCargo(L.auth.getSessao(e2.body.token));
  ok(e2.status === 200 && s2.length === 1 && s2[0].mandatoId === c1.body.mandatoId && JSON.stringify(s2[0].permissoes) === JSON.stringify(["financeiro"])
    && JSON.stringify(s2[0].escopoCongregacoes) === JSON.stringify([VN]), "a sessão nova: o Financeiro de Vila Nova pelo mandato de 1ª (o termo de 2ª já aceito vale)",
  JSON.stringify(s2));
  const meuS = await MEU(e2.body.token);
  ok(meuS.status === 200 && meuS.body.cargos.length === 1 && meuS.body.cargos[0].vale === true && meuS.body.cargos[0].titulo === `1º tesoureiro de ${VN}`,
    "o meu acesso dela: 1º tesoureiro, valendo", resumo(meuS));
  const ac = await chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "acessos" }, token: TOKENS.abel(), query: { congregacao: String(vn) } });
  const linhaS = (ac.body.linhas || []).find((l) => l.rotulo === "1º tesoureiro");
  ok(ac.status === 200 && linhaS && linhaS.situacao === "ok" && linhaS.subiuEm === hoje && linhaS.subiuDe === "2ª", "os acessos dos cargos: valendo, subiu de 2ª", JSON.stringify(linhaS));
  const linha2 = (ac.body.linhas || []).find((l) => l.rotulo === "2º tesoureiro");
  ok(linha2 && linha2.situacao === "vago" && linha2.podePreencher === true, "o 2º tesoureiro vago, com o Escolher", JSON.stringify(linha2));

  console.log("== o painel troca o aviso ==");
  const p2 = await R("abel", "GET", "painel");
  const vago2 = (p2.body.precisa || []).find((x) => x.titulo === "2º tesoureiro vago: escolher quem");
  ok(vago2 && vago2.sub.endsWith("· a Sueli subiu a 1ª") && vago2.acao.rotulo === "Escolher" && vago2.acao.alvo.posicao === 2 && vago2.acao.alvo.subiu === "a Sueli"
    && (p2.body.resolver || []).length === 0, "\"2º tesoureiro vago: escolher quem\", com o Escolher", resumo(p2));
  ok((p2.body.precisa || []).some((x) => x.chave === `termo:${c1.body.mandatoId}` && x.sub === "a Sueli Rocha E2E435 ainda não aceitou"), "o termo novo dela no painel");
  const vg2 = minhas((await R("geral", "GET", "vagos")).body.linhas);
  ok(vg2.length === 1 && vg2[0].quemSaiu === "Marcos Vieira E2E435" && vg2[0].cargoGeral === "1º tesoureiro" && vg2[0].oQueFaltaGeral === "falta o novo 2º"
    && vg2[0].causa.texto === "Disciplina", "a Geral: a fila fica no Marcos, falta o novo 2º", JSON.stringify(vg2));
  const a3 = await ACEITAR(e2.body.token, c1.body.termoId, SENHA("sueli"));
  ok(a3.status === 200 && a3.body.acesso && a3.body.acesso.vale, "ela aceita o termo de 1ª", resumo(a3));

  console.log("== quem saiu ==");
  await senhas.gravarSenha(pool, M.marcos, SENHA("marcos"));
  const em = await entrar(M.marcos, SENHA("marcos"));
  const mm = await MEU(em.body.token);
  ok(mm.status === 200 && mm.body.cargos.length === 0 && mm.body.acabou && mm.body.acabou.aviso.forte === `O seu cargo de 1º tesoureiro de ${VN} acabou`
    && mm.body.acabou.aviso.texto.includes("com a decisão do processo disciplinar. O Financeiro de ") && mm.body.acabou.fatos[3][1] === "o cargo não volta quando a disciplina terminar",
  "o Marcos: o aviso do cargo que acabou, o menu e os fatos", resumo(mm));
  const ms = await MEU(e2.body.token);
  ok(ms.body.acabou === null, "a Sueli (que subiu) não tem aviso de cargo que acabou", resumo(ms));

  console.log("== a carta de mudança e os dois Confirmar ao mesmo tempo ==");
  await posse("geral", K.dir, 1, bt, M.noemi);
  const ana = await posse("noemi", K.tes, 1, bt, M.ana);
  const joana = await posse("noemi", K.tes, 2, bt, M.joana);
  await vacancia.encerrarVinculos(pool, sql, M.ana, "CARTA_MUDANCA");
  const fimAna = (await q(`SELECT Motivo FROM EstruturaMandatos WHERE MandatoId = @id`, { id: ana.mandatoId }))[0];
  ok(fimAna.Motivo === "CARTA_MUDANCA", "a carta de mudança grava CARTA_MUDANCA (a migração 433)", JSON.stringify(fimAna));
  const vg3 = ((await R("geral", "GET", "vagos")).body.linhas || []).find((x) => x.congregacao === `27 · ${BT}` && x.cargo === "1º tesoureiro" && x.onde === `${BT} · ${AREA}`);
  ok(vg3 && vg3.causa.texto === "Carta de mudança" && vg3.causa.curto === "Carta" && vg3.oQueFaltaGeral === "o 2º subir a 1º", "a Geral: Carta de mudança", JSON.stringify(vg3));
  const confirmar = { handler: "estrutura", acao: "subir", id: joana.mandatoId, metodo: "POST", corpo: { confirmo: true },
    token: { tipo: "LIDER", membroId: M.noemi, permissoes: ["estrutura"], escopo: [BT] } };
  const [x1, x2] = await disparar([confirmar, confirmar]);
  const st = [x1.status, x2.status].sort();
  const abertos = await escalar(`SELECT COUNT(*) FROM EstruturaMandatos WHERE EscopoTipo = N'CONGREGACAO' AND EscopoId = @bt AND CargoId = @tes AND Posicao = 1 AND EncerradoEm IS NULL`,
    { bt, tes: K.tes });
  ok(st[0] === 201 && st[1] === 409 && abertos === 1, "dois Confirmar ao mesmo tempo (dois processos, duas conexões): um vale (201), o outro 409; um 1º só", `${JSON.stringify(x1)} | ${JSON.stringify(x2)} | ${abertos}`);

  console.log("== a Geral confirma a subida e põe o novo 2º, com o dirigente no cargo (#216) ==");
  await vacancia.encerrarVinculos(pool, sql, M.debora, "CARTA_MUDANCA");
  const daG = await R("geral", "POST", "subir", paulo.mandatoId, { confirmo: true });
  ok(daG.status === 201 && daG.body.rotulo === "1º secretário" && (await escalar("SELECT PostoPor FROM EstruturaMandatos WHERE MandatoId = @id", { id: daG.body.mandatoId })) === M.samuel,
    "o Paulo passa a 1º secretário pela Geral: 201", resumo(daG));
  const siMesma = await POR("geral", { cargoId: K.sec, posicao: 2, lugar: { tipo: "CONGREGACAO", id: vn }, membroId: M.samuel, inicio: hoje });
  ok(siMesma.status === 403 && /Ninguém põe a si mesmo/.test(siMesma.body.mensagem), "a Geral não põe a si mesma (403)", resumo(siMesma));
  const novo2 = await POR("geral", { cargoId: K.sec, posicao: 2, lugar: { tipo: "CONGREGACAO", id: vn }, membroId: M.davi, inicio: hoje });
  ok(novo2.status === 201 && novo2.body.rotulo === "2º secretário", "e põe o novo 2º secretário: 201", resumo(novo2));
}

principal().then(() => L.fim("e2e-435 (a Estrutura: o cargo vago)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
