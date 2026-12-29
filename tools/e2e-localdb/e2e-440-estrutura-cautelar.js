// e2e-440-estrutura-cautelar.js — a Estrutura (FASE 10, módulo 3): A MEDIDA CAUTELAR FECHA O ACESSO PELO CARGO (o B-2 do portão de 15/12/2026, a prova R5
// do revisor) contra o SQL Server de verdade. Só dados de mentira (nomes inventados). Prova:
//  - a 2ª tesoureira, com o acesso SÓ pelo cargo da Estrutura (sem linha na Lideranca), aceita o termo e entra com o Financeiro de Vila Nova;
//  - a Geral aplica a medida com "suspender o acesso ao sistema": o mandato fecha hoje como TIRADO, por quem aplicou; a sessão dela cai na hora; a
//    entrada seguinte é a de membro (sem a concessão do cargo e sem o Financeiro); a trilha da medida guarda o mandato e o fim de antes;
//  - a medida SEM "suspender o acesso" (só as chaves) não mexe no mandato: o 1º tesoureiro continua entrando com o Financeiro;
//  - o R-1 da reconferência de 16/12 (o N1 do revisor): com a medida, o dirigente e o pastor de área NÃO repõem a 2ª tesoureira (403 "Só a Geral pode
//    pôr esta pessoa em cargo.", sem o motivo, nada gravado); a Geral, sim (a Geral decide quando repor); ela continua a entrar como membro.
// Roda sobre a base cenario-435: `BASE=cenario-435 bash rodar.sh roteiro e2e-440-estrutura-cautelar.js`.
process.env.AUTH_SECRET = "segredo-das-corridas-da-estrutura-" + "x".repeat(24);

const L = require("./lib");
const { path } = L;

const VN = "Vila Nova E2E440";
const M = { davi: 997201, tania: 997202, lucas: 997203, samuel: 997204, abel: 997205 };
const SENHA = { tania: "Tania-Senha-440", lucas: "Lucas-Senha-440" };

async function principal() {
  const { ok, q, escalar } = L;
  const { chamarRota } = require("./lib-afm");
  const pool = await L.obterPool();
  const senhas = require(path.join(L.API, "shared/senhaPessoa"));
  let ipSeq = 0;
  const ip = () => ({ "x-forwarded-for": `177.44.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`, "user-agent": "Roteiro E2E440" });
  const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 240)}`;
  const entrar = (matricula, senha) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha }, headers: ip() });
  const doCargo = (s) => ((s && s.concessoes) || []).filter((c) => c.origem === "CARGO");
  const temFinanceiro = (token) => { const s = L.auth.getSessao(token); return !!s && !!L.auth.visaoDaPermissao(s, "financeiro"); };
  const MEDIDA = (corpo) => chamarRota("GestaoMedidasCautelares/index.js", { metodo: "POST", token: L.GERAL(M.samuel, ["pessoas", "permissoes"]), corpo });

  // o cenário: a Área E2E440 com Vila Nova E2E440 (nº 940)
  await q(`DELETE FROM MedidasCautelares WHERE MembroId BETWEEN 997201 AND 997299;
           DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 997201 AND 997299);
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997201 AND 997299;
           DELETE FROM AcessoTentativas WHERE MembroId BETWEEN 997201 AND 997299; DELETE FROM SenhasPessoa WHERE MembroId BETWEEN 997201 AND 997299;
           DELETE FROM Lideranca WHERE MembroId BETWEEN 997201 AND 997299; DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997201 AND 997299;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E440%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E440%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (N'Área E2E440', 1)`);
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E440'");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 940)`, { vn: VN, a: area });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @vn", { vn: VN });
  const pessoa = (id, nome, cargo = null, sexo = "M") =>
    q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial)
       VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1980-01-01', '2020-01-01', @cm)`, { id, n: nome, c: vn, cm: cargo, s: sexo });
  await pessoa(M.davi, "Davi Teixeira E2E440", "PASTOR");
  await pessoa(M.tania, "Tânia Prado E2E440", null, "F");
  await pessoa(M.lucas, "Lucas Moura E2E440");
  await pessoa(M.samuel, "Samuel Araújo E2E440", "PASTOR");
  await pessoa(M.abel, "Abel Nogueira E2E440", "PASTOR");
  const tes = await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Tesoureiro'");
  const hoje = L.hojeBr();
  const pastor = () => L.LIDER(M.davi, ["estrutura"], [VN], "AREA");
  const POR = (posicao, membroId) => chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: pastor(),
    corpo: { cargoId: tes, posicao, lugar: { tipo: "CONGREGACAO", id: vn }, membroId, inicio: hoje } });
  const ACEITAR = (token, termoId, senha) => chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(termoId) }, token,
    corpo: { frase: true, senha }, headers: ip() });

  console.log("== a 1ª e a 2ª tesouraria de Vila Nova, só pelo cargo ==");
  const posse = {};
  for (const [quem, posicao] of [["lucas", 1], ["tania", 2]]) {
    const r = await POR(posicao, M[quem]);
    ok(r.status === 201 && Number.isInteger(r.body.termoId) && Number.isInteger(r.body.mandatoId), `o pastor põe ${quem === "tania" ? "a 2ª tesoureira" : "o 1º tesoureiro"}`, resumo(r));
    await senhas.gravarSenha(pool, M[quem], SENHA[quem]);
    const e = await entrar(M[quem], SENHA[quem]);
    const a = await ACEITAR(e.body.token, r.body.termoId, SENHA[quem]);
    ok(a.status === 200 && a.body.entrada && temFinanceiro(a.body.entrada.token), `${quem === "tania" ? "ela" : "ele"} aceita o termo e já tem o Financeiro de Vila Nova`, resumo(a));
    posse[quem] = { mandatoId: r.body.mandatoId, token: a.body.entrada && a.body.entrada.token };
  }
  ok((await escalar("SELECT COUNT(*) FROM Lideranca WHERE MembroId IN (@t, @l)", { t: M.tania, l: M.lucas })) === 0, "nenhum dos dois tem linha na Lideranca (o acesso é só pelo cargo)");
  const eTania = await entrar(M.tania, SENHA.tania);
  const sTania = L.auth.getSessao(eTania.body.token);
  ok(eTania.body.sucesso === true && doCargo(sTania).length === 1 && JSON.stringify(doCargo(sTania)[0].escopoCongregacoes) === JSON.stringify([VN]) && temFinanceiro(eTania.body.token),
    "a 2ª tesoureira entra de novo: a concessão do cargo, só Vila Nova, com o Financeiro", resumo(eTania));

  console.log("== a medida sem \"suspender o acesso\" não mexe no cargo ==");
  let r = await MEDIDA({ membroId: M.lucas, motivo: "Conferência das chaves do templo (roteiro)", suspensaoChavesFisicas: true });
  ok(r.status === 201, "a Geral aplica a medida só das chaves ao 1º tesoureiro", resumo(r));
  let mandato = await L.um("SELECT EncerradoEm, Motivo FROM EstruturaMandatos WHERE MandatoId = @m", { m: posse.lucas.mandatoId });
  ok(mandato && mandato.EncerradoEm === null && mandato.Motivo === null, "o mandato dele continua aberto", JSON.stringify(mandato));
  const eLucas = await entrar(M.lucas, SENHA.lucas);
  ok(eLucas.body.sucesso === true && temFinanceiro(eLucas.body.token), "e ele continua entrando com o Financeiro", resumo(eLucas));

  console.log("== a medida com \"suspender o acesso\" fecha o cargo (R5) ==");
  r = await MEDIDA({ membroId: M.tania, motivo: "Conferência do caixa de Vila Nova (roteiro)", suspenderAcessoSistema: true });
  ok(r.status === 201, "a Geral aplica a medida com a suspensão do acesso à 2ª tesoureira", resumo(r));
  const medidaId = await escalar("SELECT TOP 1 MedidaId FROM MedidasCautelares WHERE MembroId = @m ORDER BY MedidaId DESC", { m: M.tania });
  mandato = await L.um("SELECT CONVERT(char(10), EncerradoEm, 23) AS EncerradoEm, Motivo, EncerradoPor, CONVERT(char(10), Fim, 23) AS Fim FROM EstruturaMandatos WHERE MandatoId = @m",
    { m: posse.tania.mandatoId });
  ok(mandato && mandato.EncerradoEm === hoje && mandato.Motivo === "TIRADO" && mandato.EncerradoPor === M.samuel,
    "o mandato dela fecha hoje, como TIRADO, por quem aplicou a medida", JSON.stringify(mandato));
  ok(L.auth.getSessao(eTania.body.token) === null && L.auth.getSessao(posse.tania.token) === null, "as sessões abertas dela caem na hora");
  const depois = await entrar(M.tania, SENHA.tania);
  const sDepois = depois.body && depois.body.token ? L.auth.getSessao(depois.body.token) : null;
  ok(!sDepois || (doCargo(sDepois).length === 0 && !temFinanceiro(depois.body.token)),
    "a entrada seguinte não traz mais o cargo nem o Financeiro (ela não entra pelo cargo)", resumo(depois));
  const trilha = await L.um(`SELECT DadosAntes FROM AuditLog WHERE Tabela = N'MedidasCautelares' AND RegistroId = @id ORDER BY AuditId DESC`, { id: medidaId });
  const antes = trilha ? JSON.parse(trilha.DadosAntes || "{}") : {};
  ok(Array.isArray(antes.mandatos) && antes.mandatos.length === 1 && antes.mandatos[0].mandatoId === posse.tania.mandatoId && antes.mandatos[0].fimAnterior === mandato.Fim,
    "a trilha da medida guarda o mandato fechado e o fim de antes", trilha && trilha.DadosAntes);
  mandato = await L.um("SELECT EncerradoEm FROM EstruturaMandatos WHERE MandatoId = @m", { m: posse.lucas.mandatoId });
  ok(mandato && mandato.EncerradoEm === null, "o 1º tesoureiro não foi atingido pela medida dela");

  console.log("== repor a pessoa suspensa: só a Geral (o R-1 da reconferência, o N1 do revisor) ==");
  const SO_A_GERAL = "Só a Geral pode pôr esta pessoa em cargo.";
  const abertos = () => escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MembroId = @m AND EncerradoEm IS NULL", { m: M.tania });
  const pedidoDe = (cargoId, posicao) => ({ cargoId, posicao, lugar: { tipo: "CONGREGACAO", id: vn }, membroId: M.tania, inicio: hoje });
  r = await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: L.LIDER(M.abel, ["estrutura"], [VN]), corpo: pedidoDe(tes, 2) });
  ok(r.status === 403 && r.body.mensagem === SO_A_GERAL && (await abertos()) === 0,
    "o dirigente tenta repor a 2ª tesoureira suspensa: 403 \"Só a Geral...\", sem o motivo, nada gravado", resumo(r));
  r = await POR(2, M.tania);
  ok(r.status === 403 && r.body.mensagem === SO_A_GERAL && (await abertos()) === 0, "o pastor de área também não repõe", resumo(r));
  const eMembro = await entrar(M.tania, SENHA.tania);
  ok(eMembro.body.sucesso === true && !temFinanceiro(eMembro.body.token), "ela continua a entrar como membro, sem o Financeiro", resumo(eMembro));
  const dir = await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Dirigente'");
  r = await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: L.GERAL(M.samuel, ["estrutura"]), corpo: pedidoDe(dir, 1) });
  ok(r.status === 201 && (await abertos()) === 1, "a Geral repõe a pessoa suspensa num cargo (a Geral decide quando)", resumo(r));
}

principal().then(() => L.fim("e2e-440 (a Estrutura: a medida cautelar fecha o acesso pelo cargo)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
