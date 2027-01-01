// e2e-434-estrutura-varios-cargos.js — a Estrutura (FASE 10, módulo 3), F6d: VÁRIOS CARGOS AO MESMO TEMPO, CADA UM NO NÍVEL DELE (r36-varios), contra o
// SQL Server de verdade. Só dados de mentira (nomes inventados). Prova:
//  - "Pôr no cargo" quem já tem cargo (GET estrutura/candidatos/{membroId}): o João, 1º tesoureiro de Liberdade, posto como pastor da área; os cargos que ele
//    já tem, a tabela "como fica o acesso" (Membros e Estrutura passam à área inteira, o Financeiro fica só de Liberdade) e a regra; quem não tem cargo: null;
//  - quem pode: o dirigente não põe o pastor de área (403); fora do alcance da busca e quem não existe, o MESMO 404; o lixo, 400;
//  - o acesso de verdade (a sessão): cada cargo no nível dele, um não alarga o outro (o Financeiro só de Liberdade; Membros e Estrutura, a área inteira);
//  - "O meu acesso no sistema" (GET termos-posse/meu-acesso): o cargo sem o termo aceito aparece e não conta; depois do aceite, onde vejo cada módulo, o que
//    não vejo e onde o Financeiro abre; quem não tem cargo: tudo vazio; sem sessão, 401.
// Roda sobre a base cenario-433 (desde a F6e): `BASE=cenario-433 bash rodar.sh roteiro e2e-434-estrutura-varios-cargos.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-dos-varios-cargos-" + "x".repeat(24);
const L = require("./lib");
const { ok, q, escalar } = L;
const { chamarRota } = require("./lib-afm");

const LB = "Liberdade E2E434", VN = "Vila Nova E2E434", PV = "Primavera E2E434", JD = "Jardim E2E434", AREA = "Área E2E434", OUTRA = "Área Outra E2E434";
const M = { joao: 997401, abel: 997402, lia: 997403, marcos: 997404, samuel: 997405 };
const SENHA_JOAO = "Senha do João da Silva E2E434";
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.47.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`, "user-agent": "Roteiro E2E434" });
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 400)}`;
let lbId = 0;
const TOKENS = {
  local: () => L.LIDER(M.abel, ["estrutura"], [LB]),
  area: () => L.LIDER(M.abel, ["estrutura"], [LB, VN, PV], "AREA"),
  geral: () => L.GERAL(M.samuel, ["estrutura"]),
  semEstrutura: () => L.LIDER(M.abel, ["pessoas"], [LB])
};
const COMO = (quem, membroId, alvo) => chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "candidatos", id: String(membroId) }, token: TOKENS[quem](),
  query: { cargoId: String(alvo.cargoId), lugarTipo: alvo.lugarTipo, lugarId: String(alvo.lugarId) } });
const POR = (quem, corpo) => chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: TOKENS[quem](), corpo });
const entrar = (matricula, senha) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha }, headers: ip() });
const ACEITAR = (token, termoId, senha) => chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(termoId) }, token,
  corpo: { frase: true, senha }, headers: ip() });
const MEU = (token) => chamarRota("EstruturaTermos/index.js", { metodo: "GET", binding: { acao: "meu-acesso" }, token });
const doCargo = (s) => ((s && s.concessoes) || []).filter((c) => c.origem === "CARGO");

async function principal() {
  const pool = await L.obterPool();
  const senhas = require(L.path.join(L.API, "shared/senhaPessoa"));
  const hoje = L.hojeBr();

  // o cenário: a Área E2E434 (Liberdade 31, Vila Nova 7, Primavera 8) e outra área (Jardim 15)
  await q(`DELETE FROM Notificacoes WHERE DestinatarioMembroId BETWEEN 997401 AND 997499;
           DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 997401 AND 997499);
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997401 AND 997499;
           DELETE FROM AcessoTentativas WHERE MembroId BETWEEN 997401 AND 997499; DELETE FROM SenhasPessoa WHERE MembroId BETWEEN 997401 AND 997499;
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997401 AND 997499;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E434%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E434%'`);
  // os textos conferidos aqui são os dos três módulos de sempre; os departamentos (530) e os totais do pastor de área (517) têm o roteiro deles
  await q("DELETE FROM EstruturaPerfis WHERE Modulo IN (N'deptos', N'fin_totais')");
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (@a, 1), (@o, 1)`, { a: AREA, o: OUTRA });
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: AREA });
  const outra = await escalar("SELECT AreaId FROM Areas WHERE Nome = @n", { n: OUTRA });
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@lb, 1, @a, 31), (@vn, 1, @a, 7), (@pv, 1, @a, 8), (@jd, 1, @o, 15)`,
    { lb: LB, vn: VN, pv: PV, jd: JD, a: area, o: outra });
  const cong = (n) => escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n });
  lbId = await cong(LB);
  const vn = await cong(VN), jd = await cong(JD);
  for (const [id, nome, c, titulo] of [[M.joao, "João da Silva E2E434", lbId, "PASTOR"], [M.abel, "Abel Nogueira E2E434", lbId, "PASTOR"],
    [M.lia, "Lia Moura E2E434", lbId, null], [M.marcos, "Marcos Vieira E2E434", jd, null], [M.samuel, "Samuel Araújo E2E434", vn, "PASTOR"]]) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial)
             VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'M', '1975-01-01', '2009-03-01', @t)`, { id, n: nome, c, t: titulo });
  }
  const cargo = (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { dir: await cargo("CONGREGACAO", "Dirigente"), sec: await cargo("CONGREGACAO", "Secretário"), tes: await cargo("CONGREGACAO", "Tesoureiro"),
    pastor: await cargo("AREA", "Pastor de área") };
  const PASTOR = { cargoId: K.pastor, lugarTipo: "AREA", lugarId: area };
  const posse = async (quem, cargoId, posicao, tipo, id, membroId) => {
    const r = await POR(quem, { cargoId, posicao, lugar: { tipo, id }, membroId, inicio: hoje });
    if (r.status !== 201) console.log("posse recusada", membroId, resumo(r));
    return r.body;
  };
  const dir = await posse("geral", K.dir, 1, "CONGREGACAO", lbId, M.abel);
  const tes = await posse("local", K.tes, 1, "CONGREGACAO", lbId, M.joao);
  ok(!!tes.mandatoId && !!tes.termoId && !!dir.mandatoId, "o cenário: o João, 1º tesoureiro de Liberdade, e o Abel, dirigente (de mentira)", resumo({ status: 0, body: tes }));
  await senhas.gravarSenha(pool, M.joao, SENHA_JOAO);
  const e1 = await entrar(M.joao, SENHA_JOAO);
  const a1 = await ACEITAR(e1.body.token, tes.termoId, SENHA_JOAO);
  ok(a1.status === 200 && a1.body.acesso && a1.body.acesso.vale === true, "o João aceita o termo de tesoureiro: o Financeiro de Liberdade vale", resumo(a1));

  console.log("== quem pode ver como fica o acesso ==");
  ok((await chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "candidatos", id: String(M.joao) }, query: {} })).status === 401, "sem sessão: 401");
  ok((await COMO("semEstrutura", M.joao, PASTOR)).status === 403, "sem a permissão da Estrutura: 403");
  const r403 = await COMO("area", M.joao, PASTOR), rPor = await POR("area", { cargoId: K.pastor, posicao: 1, lugar: { tipo: "AREA", id: area }, membroId: M.joao, inicio: hoje });
  ok(r403.status === 403 && r403.body.mensagem === "Quem põe o pastor de área é quem tem a Estrutura na Geral." && JSON.stringify(rPor.body) === JSON.stringify(r403.body),
    "o nível da área não põe o pastor de área: 403 (o mesmo do \"Dar a posse\")", `${resumo(r403)} | ${resumo(rPor)}`);
  const r404 = await COMO("local", M.joao, PASTOR);
  ok(r404.status === 404 && r404.body.mensagem === "Área não encontrada.", "o dirigente nem alcança a área: 404", resumo(r404));
  const SEC_LB = { cargoId: K.sec, lugarTipo: "CONGREGACAO", lugarId: lbId };
  const fora = await COMO("local", M.marcos, SEC_LB), naoExiste = await COMO("local", 997499, SEC_LB);
  ok(fora.status === 404 && naoExiste.status === 404 && JSON.stringify(fora.body) === JSON.stringify(naoExiste.body),
    "a pessoa fora do alcance (o Marcos, de outra área) e a que não existe: o MESMO 404", `${resumo(fora)} | ${resumo(naoExiste)}`);
  for (const id of ["0", "-1", "1 OR 1=1", "abc"]) {
    const r = await chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "candidatos", id }, token: TOKENS.geral(), query: { cargoId: String(K.pastor), lugarTipo: "AREA", lugarId: String(area) } });
    ok(r.status === 400 && r.body.mensagem === "Pessoa inválida.", `a pessoa "${id}": 400`, resumo(r));
  }
  const lixo = await chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "candidatos", id: String(M.joao) }, token: TOKENS.geral(),
    query: { cargoId: "1;DROP TABLE EstruturaMandatos", lugarTipo: "AREA", lugarId: String(area) } });
  ok(lixo.status === 400 && (await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId = @m", { m: M.joao })) === 1, "o cargo com lixo: 400, e nada mudou", resumo(lixo));

  console.log("== a Geral põe o João como pastor da área: como fica o acesso dele ==");
  const c1 = await COMO("geral", M.joao, PASTOR);
  const j = c1.body.jaTem;
  ok(c1.status === 200 && j && j.cargos.length === 1 && j.cargos[0].texto === `1º tesoureiro de ${LB} (nº 31)` && j.cargos[0].acessoDe === `tesoureiro de ${LB}`,
    "o aviso: o João já tem um cargo, 1º tesoureiro de Liberdade (nº 31)", resumo(c1));
  ok(JSON.stringify(j && j.modulos) === JSON.stringify([
    { modulo: "membros", nome: "Membros", hoje: null, depois: `a ${AREA} inteira`, pelo: "pastor de área", muda: true },
    { modulo: "financeiro", nome: "Financeiro", hoje: `só ${LB}`, depois: `só ${LB}`, pelo: "tesoureiro", muda: false },
    { modulo: "estrutura", nome: "Estrutura", hoje: null, depois: `a ${AREA} inteira`, pelo: "pastor de área", muda: true }]),
  "a tabela: Membros e Estrutura passam à área inteira; o Financeiro fica só de Liberdade (não muda)", JSON.stringify(j && j.modulos));
  ok(j && j.regra && j.regra.ganha === `as fichas e a estrutura da ${AREA} inteira` && j.regra.fica === `o Financeiro continua só de ${LB}`
    && j.regra.naoTraz === "o cargo de pastor não traz o Financeiro" && j.regra.soDe === "o de tesoureiro é só da congregação",
  "a regra: um cargo não alarga o outro", JSON.stringify(j && j.regra));
  // 09/12 (r36: "Onde: Área 4 · 7 congregações"): o lugar do cargo novo, com as congregações ativas da área (a Jardim é de outra área)
  ok(j && j.onde === `${AREA} · 3 congregações`, "o onde do cargo novo: a área com as 3 congregações", JSON.stringify(j && j.onde));
  const c1b = await COMO("local", M.joao, { cargoId: K.sec, lugarTipo: "CONGREGACAO", lugarId: lbId });
  ok(c1b.status === 200 && c1b.body.jaTem && c1b.body.jaTem.onde === `${LB} (nº 31)`, "o onde de um cargo da congregação: o nome e o número", resumo(c1b));
  const semCargo = await COMO("geral", M.lia, PASTOR);
  ok(semCargo.status === 200 && semCargo.body.jaTem === null, "quem não tem cargo: nada a mostrar (a tela de sempre)", resumo(semCargo));

  console.log("== a posse soma, cada cargo no nível dele ==");
  const pastor = await posse("geral", K.pastor, 1, "AREA", area, M.joao);
  ok(!!pastor.mandatoId && !!pastor.termoId, "o João é pastor da área (o novo cargo soma)", JSON.stringify(pastor));
  ok((await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId = @m AND EncerradoEm IS NULL", { m: M.joao })) === 2, "os dois cargos valem juntos");

  console.log("== o meu acesso: antes do aceite do termo de pastor ==");
  ok((await chamarRota("EstruturaTermos/index.js", { metodo: "GET", binding: { acao: "meu-acesso" } })).status === 401, "sem sessão: 401");
  const e2 = await entrar(M.joao, SENHA_JOAO);
  const m1 = await MEU(e2.body.token);
  ok(m1.status === 200 && m1.body.cargos.length === 2 && m1.body.cargos[0].titulo === `Pastor da ${AREA}` && m1.body.cargos[0].vale === false
    && m1.body.cargos[0].falta === "termo" && m1.body.cargos[1].titulo === `1º tesoureiro de ${LB}` && m1.body.cargos[1].vale === true,
  "os dois cargos; o de pastor espera o termo", resumo(m1));
  ok(JSON.stringify(m1.body.modulos) === JSON.stringify([{ modulo: "financeiro", nome: "Financeiro", onde: `só ${LB}`, pelo: "pelo cargo de tesoureiro" }])
    && m1.body.naoVe.length === 0, "só o Financeiro de Liberdade vale por enquanto", JSON.stringify(m1.body.modulos));
  const sessao1 = doCargo(L.auth.getSessao(e2.body.token));
  ok(sessao1.length === 1 && sessao1[0].nivel === "CONGREGACAO" && JSON.stringify([...sessao1[0].permissoes].sort()) === JSON.stringify(["despesas", "financeiro"]),
    "a sessão de verdade concorda: uma concessão, o Financeiro e as despesas (#137, migração 507) de Liberdade", JSON.stringify(sessao1));

  console.log("== o meu acesso: depois do aceite ==");
  const a2 = await ACEITAR(e2.body.token, pastor.termoId, SENHA_JOAO);
  ok(a2.status === 200 && a2.body.acesso && a2.body.acesso.vale === true && a2.body.entrada, "o João aceita o termo de pastor", resumo(a2));
  const token2 = a2.body.entrada.token;
  const m2 = await MEU(token2);
  ok(m2.status === 200 && m2.body.cargos.every((c) => c.vale) && m2.body.cargos[0].onde === `as 3 congregações da ${AREA}` && m2.body.cargos[0].modulos === "Membros e Estrutura"
    && m2.body.cargos[1].onde === `só ${LB} (nº 31)` && m2.body.cargos[1].modulos === "Financeiro", "os seus cargos: a área (3 congregações) e Liberdade (nº 31)", resumo(m2));
  ok(JSON.stringify(m2.body.modulos) === JSON.stringify([
    { modulo: "membros", nome: "Membros", onde: `a ${AREA} inteira`, pelo: "pelo cargo de pastor de área" },
    { modulo: "financeiro", nome: "Financeiro", onde: `só ${LB}`, pelo: "pelo cargo de tesoureiro" },
    { modulo: "estrutura", nome: "Estrutura", onde: `a ${AREA} inteira`, pelo: "pelo cargo de pastor de área" }]), "onde vê cada módulo", JSON.stringify(m2.body.modulos));
  ok(JSON.stringify(m2.body.naoVe) === JSON.stringify([`O Financeiro das outras 2 congregações da ${AREA}: o cargo de pastor não traz o Financeiro.`])
    && JSON.stringify(m2.body.abre) === JSON.stringify([`O Financeiro abre direto em ${LB}; o seletor de congregação não mostra as outras.`]),
  "o que não vê e onde o Financeiro abre", JSON.stringify([m2.body.naoVe, m2.body.abre]));
  const sessao2 = doCargo(L.auth.getSessao(token2));
  // o pastor de área, pelo cargo, só VÊ o cadastro (o I-3 do portão de 15/12/2026, 58e6a24a): "pessoas_ver" na área, nunca "pessoas"
  const fin = L.auth.visaoDaPermissao(L.auth.getSessao(token2), "financeiro"), pes = L.auth.visaoDaPermissao(L.auth.getSessao(token2), "pessoas_ver");
  const muda = L.auth.visaoDaPermissao(L.auth.getSessao(token2), "pessoas");
  ok(sessao2.length === 2 && fin && fin.nivel === "CONGREGACAO" && JSON.stringify(fin.escopoCongregacoes) === JSON.stringify([LB])
    && pes && pes.nivel === "AREA" && [LB, VN, PV].every((n) => pes.escopoCongregacoes.includes(n)) && !pes.escopoCongregacoes.includes(JD) && !muda,
  "a sessão de verdade: o Financeiro só de Liberdade; os Membros da área inteira, só para ver (um cargo não alarga o outro)",
  JSON.stringify([fin && fin.escopoCongregacoes, pes && pes.escopoCongregacoes, !!muda]));

  console.log("== o novo cargo dentro da área: nada muda ==");
  const c2 = await COMO("local", M.joao, { cargoId: K.sec, lugarTipo: "CONGREGACAO", lugarId: lbId });
  ok(c2.status === 200 && c2.body.jaTem && c2.body.jaTem.cargos.length === 2 && c2.body.jaTem.regra === null
    && c2.body.jaTem.modulos.filter((x) => x.modulo !== "financeiro").every((x) => !x.muda && x.depois === `a ${AREA} inteira`),
  "o dirigente olha o João para secretário de Liberdade (dentro da área dele): Membros e Estrutura continuam a área inteira; sem regra a explicar", resumo(c2));

  console.log("== quem não tem cargo ==");
  await senhas.gravarSenha(pool, M.lia, "Senha da Lia Moura E2E434");
  const e3 = await entrar(M.lia, "Senha da Lia Moura E2E434");
  const m3 = await MEU(e3.body.token);
  ok(m3.status === 200 && m3.body.cargos.length === 0 && m3.body.modulos.length === 0 && m3.body.naoVe.length === 0, "a Lia, sem cargo: tudo vazio", resumo(m3));
  const m3b = await chamarRota("EstruturaTermos/index.js", { metodo: "GET", binding: { acao: "meu-acesso", id: String(M.joao) }, token: e3.body.token, query: { matricula: String(M.joao) } });
  ok(m3b.status === 200 && m3b.body.cargos.length === 0, "a matrícula do João na URL não mostra o acesso dele à Lia", resumo(m3b));
}

principal().then(() => L.fim("e2e-434 (a Estrutura: vários cargos, cada um no nível dele)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
