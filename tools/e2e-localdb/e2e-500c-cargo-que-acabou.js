// e2e-500c-cargo-que-acabou.js — a issue #207 (18/12/2026), contra o SQL Server de verdade: quem teve um cargo que ACABOU e continua membro ativo entra
// como membro, pela porta única do login novo (#120). A regra dele de 08/12/2026: a senha é uma, para sempre; ganhar, perder ou trocar de cargo nunca derruba
// a entrada. Só a medida cautelar com o acesso suspenso (Art. 45 §1º, I) barra, com a mesma mensagem de antes ("Acesso suspenso — procure a Secretaria Geral.").
// O irmão João foi dirigente até 30/06/2025 e hoje é só membro: antes da correção, a senha certa dele recebia "Acesso suspenso". Prova:
//   1. o mandato que acabou: a sessão de membro, sem permissão, e a resposta igual, campo a campo, à de quem nunca teve cargo (não conta que teve);
//   2. o cargo da Geral que acabou: entra como membro, sem a etapa da chave do aparelho;
//   3. o cargo que vale e o que acabou: a Lideranca que acabou não derruba o cargo da Estrutura que vale (o termo aceito: o Financeiro de Vila Nova);
//      o dirigente com o cargo valendo entra como sempre (o controle);
//   4. o aparelho lembrado: o cargo acabou depois que o aparelho foi lembrado — renova a MESMA sessão, agora de membro;
//   5. a medida cautelar (pela rota de verdade, a Geral): a senha certa recebe "Acesso suspenso", sem sessão; o aparelho lembrado não abre; a senha errada
//      recebe a resposta de sempre (não conta da medida); a Geral repõe o cargo e ele volta a entrar com o cargo; o prazo do cargo reposto vence e ele entra como
//      membro, com a mesma senha (#212); uma medida nova volta a barrar; a medida SEM a suspensão do acesso não barra o cargo que acabou;
//   6. a 2ª etapa da Geral: o cargo acaba entre a senha e a chave — a etapa não abre sessão ("entre de novo"); a senha de novo entra como membro, sem a chave;
//      a medida aplicada depois barra, com a mesma mensagem;
//   7. a resposta errada é a MESMA para quem teve cargo, quem nunca teve, quem tem a medida e quem não existe; lixo e injeção: nunca 500, nunca sessão.
// Monta o próprio cenário sobre a base cenario-500 (`BASE=cenario-500 bash rodar.sh roteiro e2e-500c-cargo-que-acabou.js`).
// Dados de mentira: "Pessoa ... E2E500C", na faixa de matrícula 5.070.000.
process.env.AUTH_SECRET = "segredo-do-roteiro-do-cargo-que-acabou-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, obterPool } = L;
const { chamarRota } = require("./lib-afm");

const BASE_ID = 5070000;
const VN = "Vila Nova E2E500C";
const ORIGEM_APP = { origin: "http://localhost:4280" };
const SENHA = "Açaizeiro na beira do rio";
const SUSPENSO = "Acesso suspenso — procure a Secretaria Geral.";
const BILHETE_VENCIDO = "A confirmação venceu. Entre de novo com a matrícula e a senha.";
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 220)}`;
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.75.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}` });   // cada chamada com a sua conexão: o roteiro não esbarra no freio por origem
const UA = { "user-agent": "Roteiro E2E500C" };

// com a origem do aplicativo: a etapa da chave da Geral só monta as opções do aparelho para ela
const entrar = (matricula, senha, extra = {}) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha, ...extra }, headers: { ...ip(), ...UA, ...ORIGEM_APP } });
const renovar = (cookie) => chamarRota("AuthRenovar/index.js", { metodo: "POST", corpo: {}, headers: { ...ip(), ...UA, ...ORIGEM_APP, ...(cookie ? { cookie } : {}) } });
const sf = (acao, corpo) => chamarRota("SegundoFator/index.js", { metodo: "POST", binding: { acao }, corpo, headers: { ...ORIGEM_APP, ...ip(), ...UA } });
const cookieDe = (r) => { const c = r && r.headers && r.headers["Set-Cookie"]; return c ? String(c).split(";")[0] : null; };
const sessaoDe = (r) => (r && r.body && r.body.token ? L.auth.getSessao(r.body.token) : null);
const sessoesAbertas = (id) => escalar("SELECT COUNT(*) FROM SessoesAtivas WHERE MembroId = @id AND Encerrada = 0", { id });
const ehMembro = (r) => { const s = sessaoDe(r); return r.status === 200 && r.body.sucesso === true && !!s && s.via === "MEMBRO" && s.permissoes.length === 0
  && s.nivel === null && !L.auth.ehSessaoDeLideranca(s) && r.body.nivel === null && Array.isArray(r.body.permissoes) && r.body.permissoes.length === 0; };
const barrado = (r) => r.status === 200 && JSON.stringify(r.body) === JSON.stringify({ sucesso: false, mensagem: SUSPENSO }) && !cookieDe(r);
// o que a resposta conta da pessoa, fora o token e o que ela mesma digitou ou é (o nome e a matrícula)
const semOProprio = (r) => { const { token, nome, matricula, ...resto } = (r && r.body) || {}; return JSON.stringify({ status: r && r.status, resto, cookie: !!cookieDe(r) }); };

async function principal() {
  const pool = await obterPool();
  const senhaPessoa = require(L.path.join(L.API, "shared/senhaPessoa.js"));
  const hoje = L.hojeBr();
  const ontem = await escalar("SELECT CONVERT(char(10), DATEADD(day, -1, CAST(@h AS date)), 23)", { h: hoje });

  console.log("== o cenário ==");
  ok(Number(await escalar("SELECT COUNT(*) FROM sys.tables WHERE name IN (N'SenhasPessoa', N'MedidasCautelares', N'EstruturaMandatos', N'EstruturaTermos')")) === 4,
    "a base tem o login novo, as medidas cautelares e a Estrutura");
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (N'Área E2E500C', 1)`);
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E500C'");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 9507)`, { vn: VN, a: area });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @vn", { vn: VN });
  let proxima = BASE_ID;
  const pessoa = async (rotulo, { senha = SENHA, sexo = "M" } = {}) => {
    const id = ++proxima;
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
      VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1980-01-01', '2015-03-01')`, { id, n: `Pessoa ${rotulo} E2E500C`, c: vn, s: sexo });
    if (senha) await senhaPessoa.gravarSenha(pool, id, senha);
    return id;
  };
  const papel = (nome, nivel, permissoes) => escalar("INSERT INTO Papeis (Nome, Nivel, Permissoes) OUTPUT INSERTED.PapelId VALUES (@n, @v, @p)", { n: nome, v: nivel, p: permissoes });
  const cargo = (m, p, tipo, escopo, ativoAte = null) => q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, AtivoAte) VALUES (@m, @p, @t, @e, @a)",
    { m, p, t: tipo, e: escopo, a: ativoAte });
  const dirigente = await papel("Dirigente E2E500C", "CONGREGACAO", "pessoas,reunioes");
  const tesGeral = await papel("Tesouraria Geral E2E500C", "GLOBAL", "financeiro");
  const samuel = await pessoa("Samuel da Geral", { senha: null });
  const davi = await pessoa("Davi pastor de área", { senha: null });
  const MEDIDA = (membroId) => chamarRota("GestaoMedidasCautelares/index.js", { metodo: "POST", token: L.GERAL(samuel, ["pessoas", "permissoes"]),
    corpo: { membroId, motivo: "Conferência do caixa (roteiro, dado de mentira)", suspenderAcessoSistema: true } });
  const MEDIDA_SEM_SUSPENDER = (membroId) => chamarRota("GestaoMedidasCautelares/index.js", { metodo: "POST", token: L.GERAL(samuel, ["pessoas", "permissoes"]),
    corpo: { membroId, motivo: "Conferência do caixa (roteiro, dado de mentira)", suspenderAcessoSistema: false, suspensaoChavesFisicas: true } });

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 1. o mandato acabou (o irmão João, dirigente até 30/06/2025): entra como membro ==");
  const joao = await pessoa("João ex-dirigente");
  await cargo(joao, dirigente, "CONGREGACAO", vn, "2025-06-30");
  const nunca = await pessoa("Nunca teve cargo");
  const eJoao = await entrar(joao, SENHA);
  ok(ehMembro(eJoao), "a senha certa do João abre a sessão de MEMBRO, sem permissão nenhuma (antes: \"Acesso suspenso\")", resumo(eJoao));
  const eNunca = await entrar(nunca, SENHA);
  ok(ehMembro(eNunca), "quem nunca teve cargo entra como membro (o controle)", resumo(eNunca));
  ok(semOProprio(eJoao) === semOProprio(eNunca), "a resposta do João é igual, campo a campo (fora o token, o nome e a matrícula), à de quem nunca teve cargo",
    `${semOProprio(eJoao)} × ${semOProprio(eNunca)}`);
  ok((await escalar("SELECT CONVERT(char(10), AtivoAte, 23) FROM Lideranca WHERE MembroId = @m", { m: joao })) === "2025-06-30",
    "a linha do cargo que acabou fica como estava (nada regravado pela entrada)");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 2. o cargo da Geral que acabou: membro, sem a etapa da chave ==");
  const exGeral = await pessoa("Ex-tesoureiro geral");
  await cargo(exGeral, tesGeral, "GLOBAL", null, "2025-12-31");
  const eExGeral = await entrar(exGeral, SENHA);
  ok(ehMembro(eExGeral) && eExGeral.body.segundoFator === undefined && eExGeral.body.bilhete === undefined,
    "o ex-tesoureiro geral entra como membro, sem pedir a chave do aparelho", resumo(eExGeral));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 3. o cargo que vale e o que acabou ==");
  const ana = await pessoa("Ana dirigente", { sexo: "F" });
  await cargo(ana, dirigente, "CONGREGACAO", vn, null);
  const eAna = await entrar(ana, SENHA);
  const sAna = sessaoDe(eAna);
  ok(eAna.body.sucesso === true && !!sAna && sAna.via === "SENHA" && eAna.body.tipo === "Dirigente E2E500C" && sAna.permissoes.includes("pessoas"),
    "a dirigente com o cargo valendo entra com a sessão da liderança (o controle)", resumo(eAna));
  const marta = await pessoa("Marta ex-dirigente e tesoureira", { sexo: "F" });
  await cargo(marta, dirigente, "CONGREGACAO", vn, "2026-01-31");
  const tes = await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Tesoureiro'");
  const posse = await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: L.LIDER(davi, ["estrutura"], [VN], "AREA"),
    corpo: { cargoId: tes, posicao: 1, lugar: { tipo: "CONGREGACAO", id: vn }, membroId: marta, inicio: hoje } });
  ok(posse.status === 201 && Number.isInteger(posse.body.termoId), "o pastor de área põe a Marta (dirigente até 31/01/2026) como 1ª tesoureira de Vila Nova", resumo(posse));
  const eMarta = await entrar(marta, SENHA);
  const aceite = await chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(posse.body.termoId) }, token: eMarta.body.token,
    corpo: { frase: true, senha: SENHA }, headers: { ...ip(), ...UA } });
  ok(aceite.status === 200 && aceite.body.entrada && aceite.body.entrada.sucesso === true, "ela entra e aceita o termo de posse com a senha", resumo(aceite));
  const eMarta2 = await entrar(marta, SENHA);
  const sMarta = sessaoDe(eMarta2);
  const doCargo = ((sMarta && sMarta.concessoes) || []).filter((c) => c.origem === "CARGO");
  ok(eMarta2.body.sucesso === true && !!sMarta && sMarta.via === "SENHA" && doCargo.length === 1 && !!L.auth.visaoDaPermissao(sMarta, "financeiro")
    && !L.auth.visaoDaPermissao(sMarta, "pessoas") && !(sMarta.concessoes || []).some((c) => c.origem === "PROPRIA"),
  "a entrada seguinte é pelo cargo que vale (o Financeiro de Vila Nova); o de dirigente, que acabou, fica de fora", resumo(eMarta2));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 4. o aparelho lembrado: o cargo acaba depois ==");
  const lembrada = await entrar(ana, SENHA, { lembrar: true });
  const cookieAna = cookieDe(lembrada);
  const sidAna = sessaoDe(lembrada) && sessaoDe(lembrada).sid;
  ok(lembrada.body.sucesso === true && !!cookieAna && !!sidAna, "a dirigente entra lembrando o aparelho", resumo(lembrada));
  await q("UPDATE Lideranca SET AtivoAte = @o WHERE MembroId = @m", { o: ontem, m: ana });
  const rAna = await renovar(cookieAna);
  const sRAna = sessaoDe(rAna);
  ok(rAna.status === 200 && ehMembro(rAna) && !!sRAna && sRAna.sid === sidAna && !!cookieDe(rAna),
    "o mandato acabou ontem: o aparelho lembrado renova a MESMA sessão, agora de membro (antes: 401 \"Acesso suspenso\")", resumo(rAna));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 5. a medida cautelar com o acesso suspenso: continua barrando ==");
  const pedro = await pessoa("Pedro dirigente com medida");
  await cargo(pedro, dirigente, "CONGREGACAO", vn, null);
  const ePedro = await entrar(pedro, SENHA, { lembrar: true });
  const cookiePedro = cookieDe(ePedro);
  ok(ePedro.body.sucesso === true && !!cookiePedro, "o Pedro entra com o cargo e lembra o aparelho", resumo(ePedro));
  const medida = await MEDIDA(pedro);
  ok(medida.status === 201, "a Geral aplica a medida com a suspensão do acesso (a rota de verdade)", resumo(medida));
  ok((await escalar("SELECT CONVERT(char(10), AtivoAte, 23) FROM Lideranca WHERE MembroId = @m", { m: pedro })) === ontem && (await sessoesAbertas(pedro)) === 0,
    "o cargo dele acaba ontem e as sessões caem na hora");
  const bPedro = await entrar(pedro, SENHA);
  ok(barrado(bPedro), "a senha certa recebe \"Acesso suspenso — procure a Secretaria Geral.\", sem sessão (a mesma mensagem de antes)", resumo(bPedro));
  const rPedro = await renovar(cookiePedro);
  ok(rPedro.status === 401 && !rPedro.body.token && /Max-Age=0/.test(String((rPedro.headers || {})["Set-Cookie"] || "")),
    "o aparelho lembrado não abre: 401, o cookie apagado", resumo(rPedro));
  ok((await sessoesAbertas(pedro)) === 0, "nenhuma sessão aberta para ele");
  const repor = await chamarRota("GestaoLideranca/index.js", { metodo: "POST", token: L.GERAL(samuel, ["permissoes"]),
    corpo: { membroId: pedro, papelId: dirigente, escopoTipo: "CONGREGACAO", escopoId: vn, duracaoMeses: 12 } });
  ok(repor.status === 200 && repor.body && repor.body.sucesso === true, "a Geral repõe o cargo dele (a medida não tem \"levantar\")", resumo(repor));
  const ePedro2 = await entrar(pedro, SENHA);
  ok(ePedro2.body.sucesso === true && ePedro2.body.tipo === "Dirigente E2E500C" && sessaoDe(ePedro2).via === "SENHA",
    "reposto, ele volta a entrar com o cargo", resumo(ePedro2));
  // #212: a medida é de 100 dias atrás, a Geral repôs o cargo com prazo e o prazo venceu ontem (o relógio não anda no roteiro: as datas recuam no banco)
  await q("UPDATE MedidasCautelares SET DataAplicacao = DATEADD(day, -100, CAST(@h AS date)) WHERE MembroId = @m", { h: hoje, m: pedro });
  await q("UPDATE Lideranca SET AtivoAte = @o WHERE MembroId = @m", { o: ontem, m: pedro });
  const ePedro3 = await entrar(pedro, SENHA, { lembrar: true });
  ok(ehMembro(ePedro3), "#212: o prazo do cargo reposto venceu: entra como MEMBRO, com a mesma senha (antes: \"Acesso suspenso\")", resumo(ePedro3));
  const rPedro3 = await renovar(cookieDe(ePedro3));
  ok(ehMembro(rPedro3), "#212: e o aparelho lembrado renova a sessão de membro", resumo(rPedro3));
  const medida2 = await MEDIDA(pedro);
  ok(medida2.status === 201 && barrado(await entrar(pedro, SENHA)), "#212: uma medida NOVA, depois do cargo vencido, volta a barrar", resumo(medida2));
  const tiago = await pessoa("Tiago com medida sem suspensão");
  await cargo(tiago, dirigente, "CONGREGACAO", vn, "2025-06-30");
  const leve = await MEDIDA_SEM_SUSPENDER(tiago);
  const eTiago = await entrar(tiago, SENHA);
  ok(leve.status === 201 && ehMembro(eTiago), "#212: a medida que não suspende o acesso (só as chaves do templo) não barra quem teve o cargo vencido", resumo(eTiago));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 6. a 2ª etapa da Geral ==");
  const rita = await pessoa("Rita tesoureira geral", { sexo: "F" });
  await cargo(rita, tesGeral, "GLOBAL", null, null);
  const etapa = await entrar(rita, SENHA);
  ok(etapa.status === 200 && etapa.body.segundoFator === "cadastrar" && typeof etapa.body.bilhete === "string" && !etapa.body.token,
    "a Tesouraria Geral: a senha certa abre só a etapa da chave (o cadastro da 1ª)", resumo(etapa));
  await q("UPDATE Lideranca SET AtivoAte = @o WHERE MembroId = @m", { o: ontem, m: rita });
  const antesDaEtapa = await escalar("SELECT COUNT(*) FROM SessoesAtivas WHERE MembroId = @m", { m: rita });
  for (const acao of ["cadastro/opcoes", "cadastro", "chave/opcoes", "chave"]) {
    const r = await sf(acao, { bilhete: etapa.body.bilhete, resposta: { id: "Y3JlZA" } });
    ok(r.status === 401 && r.body.mensagem === BILHETE_VENCIDO && !r.body.token, `o cargo acabou entre a senha e a chave: ${acao} responde 401 "entre de novo"`, resumo(r));
  }
  ok((await escalar("SELECT COUNT(*) FROM SessoesAtivas WHERE MembroId = @m", { m: rita })) === antesDaEtapa, "a 2ª etapa não abriu sessão nenhuma");
  const eRita = await entrar(rita, SENHA);
  ok(ehMembro(eRita) && eRita.body.segundoFator === undefined, "a senha de novo: entra como membro, sem a chave (o cargo acabou, sem medida)", resumo(eRita));
  const medidaRita = await MEDIDA(rita);
  ok(medidaRita.status === 201, "a Geral aplica a medida à Rita (o cargo dela já tinha acabado)", resumo(medidaRita));
  ok(barrado(await entrar(rita, SENHA)), "com a medida, a senha certa recebe \"Acesso suspenso\", sem sessão");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 7. a resposta não conta nada: a senha errada, o lixo e a injeção ==");
  const erradas = [];
  for (const [rotulo, m] of [["teve cargo", joao], ["nunca teve", nunca], ["com a medida", pedro], ["com a medida, sem cargo valendo", rita], ["não existe", BASE_ID + 999]]) {
    erradas.push([rotulo, await entrar(m, "Senha errada de propósito 1")]);
  }
  const primeira = JSON.stringify({ s: erradas[0][1].status, b: erradas[0][1].body });
  ok(erradas.every(([, r]) => JSON.stringify({ s: r.status, b: r.body }) === primeira) && /Matrícula ou senha incorreta/.test(erradas[0][1].body.mensagem),
    "a senha errada recebe a MESMA resposta para quem teve cargo, quem nunca teve, quem tem a medida e quem não existe", erradas.map(([r, x]) => `${r}: ${resumo(x)}`).join(" | "));
  const lixos = [["' OR 1=1 --", SENHA], [`${joao}; DROP TABLE Lideranca`, SENHA], [joao, { $ne: null }], [joao, ["x"]], [null, SENHA], [joao, "x".repeat(5000)], [{ $gt: 0 }, SENHA]];
  let quebrou = 0; let abriu = 0;
  for (const [matricula, senha] of lixos) {
    const r = await entrar(matricula, senha);
    if (!r || r.status >= 500 || r.status === 0) quebrou++;
    if (r && r.body && r.body.token && String(matricula) !== String(joao)) abriu++;
  }
  ok(quebrou === 0 && abriu === 0, `lixo e injeção na matrícula e na senha (${lixos.length} pedidos): nunca 500, nunca sessão de outra pessoa`);
  ok(Number(await escalar("SELECT COUNT(*) FROM Lideranca WHERE MembroId BETWEEN @a AND @b", { a: BASE_ID, b: BASE_ID + 999 })) === 7, "a tabela de cargos continua inteira");
}

principal().then(() => fim("e2e-500c (#207: o cargo que acabou não derruba a entrada)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
