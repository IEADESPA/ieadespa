// e2e-430-estrutura-acesso.js — a Estrutura (FASE 10, módulo 3), fatia F5: O ACESSO PELO CARGO (r35-perfis; as decisões dele de 25/11, 03/12 e 08/12)
// contra o SQL Server de verdade, com a migração 430. Só dados de mentira (nomes inventados, e-mails @exemplo.org).
// Prova:
//  - o esquema da 430 (duas vezes): a tabela dos perfis e as marcas de partida da r36, sem duplicar;
//  - a senha nunca cai por causa de cargo (decisão final do Presidente de 08/12/2026, que substitui a de 04/12): a posse do 1º cargo, a de um de nível
//    acima, a do mesmo nível, a da Geral e o aceite não mexem na senha, no aparelho lembrado nem nas sessões, e nenhum e-mail sai;
//  - sem o termo aceito, a entrada é a do membro; o aceite liga o acesso NA HORA: a resposta traz "o acesso vale" e a MESMA sessão (o mesmo sid) com o
//    crachá do cargo (a concessão CARGO no nível do cargo, só os módulos do perfil, só o lugar do cargo); a entrada seguinte também;
//  - dois cargos não se alargam (os membros de Vila Nova não viram os da área inteira pela tesoureira da área); o do ano que vem (a virada): o aceite diz
//    a partir de quando vale;
//  - os 90 dias de membro (a admissão corrigida para 30 dias atrás: o acesso espera); o mandato encerrado (a vacância) ou vencido: nada;
//  - o nível de cima: a senha provisória de quem tem cargo da Estrutura só pela secretaria do nível de cima (a do mesmo nível: 403);
//  - a rota da Estrutura abre com o acesso do cargo (o painel do dirigente e da secretária) e a de quem não tem o módulo, não.
// Roda sobre a base cenario-433 (desde a F6e; a 432 desde a F6c: o acesso pelo cargo lê a coluna do acesso sem cargo): `BASE=cenario-433 bash rodar.sh roteiro e2e-430-estrutura-acesso.js`.
process.env.AUTH_SECRET = "segredo-do-roteiro-do-acesso-pelo-cargo-" + "x".repeat(24);
const L = require("./lib");
const { ok, q, escalar } = L;

// O provedor de e-mail no lugar do de verdade (o banco local não tem o Azure Communication Services): guarda cada envio (a posse não manda nenhum)
const EMAILS = [];
require.cache[require.resolve(L.path.join(L.API, "shared/notificacaoEmail.js"))] = { id: "notificacaoEmail-falso", loaded: true,
  exports: { enviarEmailNotificacao: async ({ email, titulo, mensagem }) => { if (!email) return false; EMAILS.push({ email, titulo, mensagem }); return true; },
    enviarEmailComunicado: async () => ({ ok: false }) } };
const { chamarRota } = require("./lib-afm");

const VN = "Vila Nova E2E430", MS = "Monte Sião E2E430";
const M = { abel: 997001, debora: 997002, sueli: 997003, davi: 997004, samuel: 997005, jonas: 997006, lia: 997007, nina: 997008, secVN: 997009, secArea: 997010 };
const EMAIL = { abel: "abel.e2e430@exemplo.org", debora: "debora.e2e430@exemplo.org", sueli: "sueli.e2e430@exemplo.org", nina: "nina.e2e430@exemplo.org",
  jonas: "jonas.e2e430@exemplo.org" };
const TOKENS = {
  local: () => L.LIDER(M.abel, ["estrutura"], [VN]),
  localMS: () => L.LIDER(M.lia, ["estrutura"], [MS]),
  pastor: () => L.LIDER(M.davi, ["estrutura"], [VN, MS], "AREA"),
  geral: () => L.GERAL(M.samuel, ["estrutura", "permissoes"]),   // os cargos da Geral só põe quem também dá o acesso (#242)
  secVN: () => L.LIDER(M.secVN, ["pessoas"], [VN]),
  secArea: () => L.LIDER(M.secArea, ["pessoas"], [VN, MS], "AREA")
};
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.43.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`, "user-agent": "Roteiro E2E430" });
const ORIGEM_APP = { origin: "http://localhost:4280" };
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 240)}`;

const entrar = (matricula, senha, extra = {}) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha, ...extra }, headers: ip() });
const renovar = (cookie) => chamarRota("AuthRenovar/index.js", { metodo: "POST", corpo: {}, headers: { ...ip(), ...ORIGEM_APP, ...(cookie ? { cookie } : {}) } });
const cookieDe = (r) => { const c = r && r.headers && r.headers["Set-Cookie"]; return c ? String(c).split(";")[0] : null; };
const POR = (quem, corpo) => chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: TOKENS[quem](), corpo });
const PAINEL = (token) => chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "painel" }, token });
const ACEITAR = (token, termoId, senha) => chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(termoId) }, token,
  corpo: { frase: true, senha }, headers: ip() });
const gerarProv = (token, membroId) => chamarRota("GestaoPinMembro/index.js", { metodo: "POST", token, corpo: { membroId } });
const hashDaSenha = async (m) => ((await L.um("SELECT SenhaHash FROM SenhasPessoa WHERE MembroId = @m", { m })) || {}).SenhaHash || null;
const sessao = (token) => L.auth.getSessao(token);
const doCargo = (s) => ((s && s.concessoes) || []).filter((c) => c.origem === "CARGO");

async function principal() {
  const pool = await L.obterPool();
  const senhas = require(L.path.join(L.API, "shared/senhaPessoa"));

  console.log("== o esquema da 430 ==");
  ok((await escalar("SELECT COUNT(*) FROM sys.tables WHERE name = N'EstruturaPerfis'")) === 1, "a tabela dos perfis dos cargos existe");
  // (o módulo dos departamentos, da 508, e o das despesas, da 507, têm o roteiro deles: e2e-508 e e2e-218c)
  ok((await escalar("SELECT COUNT(*) FROM EstruturaPerfis WHERE Modulo NOT IN (N'deptos', N'despesas', N'despesas_ver')")) === 18, "as 18 marcas de partida da r36, com o Secretário Geral sem o Financeiro inteiro (09/12/2026; a 430 rodou duas vezes e não duplicou)");
  const perfil = async (nivel, nome) => (await q(`SELECT p.Modulo FROM EstruturaPerfis p JOIN EstruturaCargos c ON c.CargoId = p.CargoId
    WHERE c.Nivel = @n AND c.Nome = @c AND p.Modulo NOT IN (N'deptos', N'despesas', N'despesas_ver') ORDER BY p.Modulo`, { n: nivel, c: nome })).map((l) => l.Modulo).join(",");
  ok(await perfil("CONGREGACAO", "Dirigente") === "estrutura,membros" && await perfil("CONGREGACAO", "Secretário") === "estrutura,membros"
    && await perfil("CONGREGACAO", "Tesoureiro") === "financeiro" && await perfil("AREA", "Pastor de área") === "estrutura,membros"
    && await perfil("GERAL", "Presidente") === "estrutura,financeiro,membros" && await perfil("GERAL", "Tesoureiro Geral") === "financeiro"
    && await perfil("GERAL", "Secretário Geral") === "estrutura,membros",
  "o dirigente, o secretário e o pastor de área: membros e estrutura; o tesoureiro: financeiro; o Presidente: os três; o Secretário Geral: membros e estrutura");
  let recusou = false;
  try { await q(`INSERT INTO EstruturaPerfis (CargoId, Modulo) SELECT TOP 1 CargoId, N'permissoes' FROM EstruturaCargos`); } catch (_) { recusou = true; }
  ok(recusou, "um módulo fora dos três é recusado pelo banco");

  // o cenário: a Área E2E430 com Vila Nova (7) e Monte Sião (12)
  await q(`DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 997001 AND 997099 OR EscopoTipo = N'GLOBAL');
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997001 AND 997099 OR EscopoTipo = N'GLOBAL';
           DELETE FROM AcessoTentativas WHERE MembroId BETWEEN 997001 AND 997099; DELETE FROM SenhasPessoa WHERE MembroId BETWEEN 997001 AND 997099;
           DELETE FROM Lideranca WHERE MembroId BETWEEN 997001 AND 997099; DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997001 AND 997099;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E430%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E430%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (N'Área E2E430', 1)`);
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E430'");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 7), (@ms, 1, @a, 12)`, { vn: VN, ms: MS, a: area });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: VN });
  const ms = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: MS });
  const pessoa = (id, nome, cong, cargo = null, sexo = "M", email = null) =>
    q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial, Email)
       VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1980-01-01', '2020-01-01', @cm, @e)`, { id, n: nome, c: cong, cm: cargo, s: sexo, e: email });
  await pessoa(M.abel, "Abel Nogueira E2E430", vn, "PASTOR", "M", EMAIL.abel);
  await pessoa(M.debora, "Débora Lima E2E430", vn, null, "F", EMAIL.debora);
  await pessoa(M.sueli, "Sueli Rocha E2E430", vn, null, "F", EMAIL.sueli);
  await pessoa(M.davi, "Davi Teixeira E2E430", ms, "PASTOR");
  await pessoa(M.samuel, "Samuel Araújo E2E430", vn, "PASTOR");
  await pessoa(M.jonas, "Jonas Ferraz E2E430", vn, null, "M", EMAIL.jonas);
  await pessoa(M.lia, "Lia Moura E2E430", ms, null, "F");
  await pessoa(M.nina, "Nina Prado E2E430", vn, null, "F", EMAIL.nina);
  await pessoa(M.secVN, "Rute Sales E2E430", vn, null, "F");
  await pessoa(M.secArea, "Paulo Viana E2E430", ms);
  // a importação concluída de mentira (só enquanto a conferência do cadastro roda; se o cenário já tiver uma, não mexe)
  const comMatriculasLiberadas = async (fn) => {
    const ja = await escalar("SELECT COUNT(*) FROM ImportacoesMembros WHERE Situacao = N'CONCLUIDA'");
    let id = null;
    if (!ja) {
      id = await escalar(`INSERT INTO ImportacoesMembros (Situacao, NomeArquivo, HashArquivo, CriadaPor, ConfirmadaEm, ConfirmadaPor, ConcluidaEm)
        OUTPUT inserted.ImportacaoId VALUES (N'CONCLUIDA', N'E2E430 cadastro pelo cargo', REPLICATE('0', 64), 997001, SYSUTCDATETIME(), 997001, SYSUTCDATETIME())`);
    }
    try { return await fn(); } finally { if (id) await q("DELETE FROM ImportacoesMembros WHERE ImportacaoId = @i", { i: id }); }
  };
  const cargo = async (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { dir: await cargo("CONGREGACAO", "Dirigente"), sec: await cargo("CONGREGACAO", "Secretário"), tes: await cargo("CONGREGACAO", "Tesoureiro"), tesArea: await cargo("AREA", "Tesoureiro da área"),
    pastor: await cargo("AREA", "Pastor de área"), secArea: await cargo("AREA", "Secretário da área"), tesGeral: await cargo("GERAL", "Tesoureiro Geral") };
  const hoje = L.hojeBr();
  const pedido = (cargoId, posicao, tipo, id, membroId) => ({ cargoId, posicao, lugar: { tipo, id }, membroId, inicio: hoje });
  const termoDe = (mandatoId) => escalar("SELECT TermoId FROM EstruturaTermos WHERE MandatoId = @m", { m: mandatoId });
  // o pastor de área (a Geral põe): a resposta não fala de senha
  let r = await POR("geral", pedido(K.pastor, 1, "AREA", area, M.davi));
  ok(r.status === 201 && r.body.acessoDeAntes === undefined && !/senha|link/i.test(JSON.stringify(r.body)), "a Geral põe o pastor de área; a resposta não fala de senha",
    resumo(r));

  console.log("== a posse do 1º cargo não mexe na senha ==");
  await senhas.gravarSenha(pool, M.abel, "Senha do Abel de antes 1");
  const antesAbel = await entrar(M.abel, "Senha do Abel de antes 1", { lembrar: true });
  const cookieAbel = cookieDe(antesAbel);
  ok(antesAbel.body.sucesso === true && !!antesAbel.body.token && !!cookieAbel && (antesAbel.body.permissoes || []).length === 0,
    "antes do cargo, o Abel entra como membro, com o aparelho lembrado", resumo(antesAbel));
  const hashAbel = await hashDaSenha(M.abel);
  r = await POR("pastor", pedido(K.dir, 1, "CONGREGACAO", vn, M.abel));
  const mAbel = r.body.mandatoId;
  ok(r.status === 201 && r.body.acessoDeAntes === undefined && !/senha|link/i.test(JSON.stringify(r.body)) && EMAILS.length === 0,
    "o pastor põe o Abel como dirigente: a resposta não fala de senha e nenhum e-mail sai", resumo(r));
  ok(!!hashAbel && (await hashDaSenha(M.abel)) === hashAbel && (await renovar(cookieAbel)).status === 200,
    "a senha e o aparelho lembrado de antes da posse continuam valendo");
  const audAbel = await L.um(`SELECT TOP 1 DadosDepois FROM AuditLog WHERE Tabela = N'EstruturaMandatos' AND RegistroId = @m ORDER BY AuditId DESC`, { m: mAbel });
  ok(!!audAbel && !/acessoDeAntes/.test(audAbel.DadosDepois)
    && (await escalar("SELECT COUNT(*) FROM AuditLog WHERE RegistroId = @m AND Acao = N'CARGO_RECEBIDO_ACESSO_NOVO'", { m: M.abel })) === 0,
  "a trilha da posse não fala de acesso zerado, e não há trilha de cargo que zera", audAbel && audAbel.DadosDepois);

  console.log("== sem o termo aceito, a entrada é a do membro ==");
  const cAbel = await entrar(M.abel, "Senha do Abel de antes 1");
  const sAbel = sessao(cAbel.body.token);
  ok(cAbel.status === 200 && cAbel.body.sucesso === true && !!sAbel && doCargo(sAbel).length === 0 && (cAbel.body.permissoes || []).length === 0,
    "o Abel entra com a MESMA senha, ainda sem o acesso do cargo (o termo não foi aceito)", resumo(cAbel));
  ok((await PAINEL(cAbel.body.token)).status === 403, "sem o termo aceito, o painel da Estrutura não abre (403)");

  console.log("== o aceite liga o acesso na hora ==");
  const termoAbel = await termoDe(mAbel);
  const aAbel = await ACEITAR(cAbel.body.token, termoAbel, "Senha do Abel de antes 1");
  const novaAbel = aAbel.body.entrada ? sessao(aAbel.body.entrada.token) : null;
  ok(aAbel.status === 200 && aAbel.body.acesso && aAbel.body.acesso.vale === true && aAbel.body.acesso.rotulo === "Dirigente" && !!novaAbel,
    "o Abel aceita o termo: a resposta diz que o acesso de dirigente já vale e traz a sessão nova", resumo(aAbel));
  const cAbelCargo = doCargo(novaAbel);
  ok(!!novaAbel && novaAbel.sid === sAbel.sid && cAbelCargo.length === 1 && cAbelCargo[0].permissoes.filter((p) => !["relatorios_departamentais", "despesas"].includes(p)).join() === "pessoas,estrutura"
    && cAbelCargo[0].nivel === "CONGREGACAO" && JSON.stringify(cAbelCargo[0].escopoCongregacoes) === JSON.stringify([VN]) && cAbelCargo[0].ate === `${hoje.slice(0, 4)}-12-31`,
  "a MESMA sessão (o mesmo sid), com a concessão do cargo: membros e estrutura, só Vila Nova, até o fim do mandato", JSON.stringify(cAbelCargo));
  ok(aAbel.body.entrada.tipo === `Dirigente · ${VN}` && aAbel.body.entrada.nivel === "CONGREGACAO" && (aAbel.body.entrada.termosPendentes || []).length === 0,
    "o nome do cargo na sessão e nenhum termo do sistema pendente", JSON.stringify({ tipo: aAbel.body.entrada.tipo, nivel: aAbel.body.entrada.nivel }));
  ok((await PAINEL(aAbel.body.entrada.token)).status === 200, "com a sessão nova, o painel da Estrutura abre");
  ok(!L.auth.visaoDaPermissao(novaAbel, "financeiro") && !L.auth.visaoDaPermissao(novaAbel, "permissoes"), "o dirigente não ganha o financeiro nem as permissões");
  // o cadastro de pessoas vem PELO CARGO (decisão dele de 09/12/2026: sem papel de acesso duplicado): o dirigente cadastra na congregação dele, não noutra
  // (a ficha nova só nasce depois da importação do sistema pago, para todos; aqui a importação aparece concluída só durante a conferência)
  const CADASTRO = (token, corpo) => comMatriculasLiberadas(() => chamarRota("GestaoPessoas/index.js", { metodo: "POST", token, corpo }));
  const cadVN = await CADASTRO(aAbel.body.entrada.token, { membroId: 997090, nome: "Pessoa Nova do Abel E2E430", congregacaoId: vn, status: "ATIVO" });
  const cadMS = await CADASTRO(aAbel.body.entrada.token, { membroId: 997091, nome: "Pessoa de Fora do Abel E2E430", congregacaoId: ms, status: "ATIVO" });
  const criadas = await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId IN (997090, 997091)");
  const ondeFicou = await escalar("SELECT CongregacaoId FROM MembroReferencia WHERE MembroId = 997090");
  ok(cadVN.status === 200 && cadVN.body.sucesso === true && ondeFicou === vn && [403, 404].includes(cadMS.status) && criadas === 1,
    "o dirigente, pelo cargo, cadastra uma pessoa em Vila Nova; em Monte Sião (fora do cargo), não", `${resumo(cadVN)} | ${resumo(cadMS)}`);
  const eAbel2 = await entrar(M.abel, "Senha do Abel de antes 1");
  ok(eAbel2.body.sucesso === true && doCargo(sessao(eAbel2.body.token)).length === 1 && (await hashDaSenha(M.abel)) === hashAbel,
    "a entrada seguinte também traz o acesso do cargo, com a MESMA senha (o aceite não mexe nela)", resumo(eAbel2));

  console.log("== a secretária: o perfil do cargo e dois cargos que não se alargam ==");
  await senhas.gravarSenha(pool, M.debora, "Senha nova da Debora 2027");
  r = await POR("local", pedido(K.sec, 1, "CONGREGACAO", vn, M.debora));
  const mDebora = r.body.mandatoId;
  ok(r.status === 201 && r.body.acessoDeAntes === undefined && EMAILS.length === 0, "o dirigente põe a Débora como 1ª secretária (o 1º cargo dela: nenhum e-mail)", resumo(r));
  const cDebora = await entrar(M.debora, "Senha nova da Debora 2027");
  const aDebora = await ACEITAR(cDebora.body.token, await termoDe(mDebora), "Senha nova da Debora 2027");
  ok(aDebora.status === 200 && aDebora.body.acesso && aDebora.body.acesso.vale === true && aDebora.body.acesso.rotulo === "1º secretário" && !!aDebora.body.entrada,
    "a Débora aceita: o acesso de 1º secretário já vale", resumo(aDebora));
  // o 2º cargo do MESMO nível (a virada: o mesmo cargo no ano que vem, posto antes): o aceite diz a partir de quando vale
  const anoQueVem = Number(hoje.slice(0, 4)) + 1;
  r = await POR("local", { ...pedido(K.sec, 1, "CONGREGACAO", vn, M.debora), inicio: `${anoQueVem}-01-01` });
  const mDeboraVirada = r.body.mandatoId;
  ok(r.status === 201 && r.body.acessoDeAntes === undefined && EMAILS.length === 0, "o cargo do ano que vem, do mesmo nível: nenhum e-mail", resumo(r));
  ok((await entrar(M.debora, "Senha nova da Debora 2027")).body.sucesso === true && !!sessao(aDebora.body.entrada.token), "a senha e a sessão dela continuam valendo");
  const aVirada = await ACEITAR(aDebora.body.entrada.token, await termoDe(mDeboraVirada), "Senha nova da Debora 2027");
  ok(aVirada.status === 200 && aVirada.body.acesso && aVirada.body.acesso.vale === false && aVirada.body.acesso.aPartirDe === `${anoQueVem}-01-01` && !aVirada.body.entrada,
    "o aceite do termo do ano que vem: o acesso vale a partir de 01/01 (e nenhuma sessão nova)", resumo(aVirada));
  // o 2º cargo de nível ACIMA (a tesoureira da área, que o pastor põe): a senha e a sessão continuam, e os dois acessos não se alargam
  const hashDebora = await hashDaSenha(M.debora);
  r = await POR("pastor", pedido(K.tesArea, 1, "AREA", area, M.debora));
  const mDebora2 = r.body.mandatoId;
  ok(r.status === 201 && r.body.acessoDeAntes === undefined && EMAILS.length === 0 && (await hashDaSenha(M.debora)) === hashDebora
    && (await entrar(M.debora, "Senha nova da Debora 2027")).body.sucesso === true && !!sessao(aDebora.body.entrada.token),
  "o cargo que sobe (a tesoureira da área): a MESMA senha e a sessão continuam, e nenhum e-mail sai", resumo(r));
  await ACEITAR(aDebora.body.entrada.token, await termoDe(mDebora2), "Senha nova da Debora 2027");
  const eDebora = await entrar(M.debora, "Senha nova da Debora 2027");
  const sDebora = sessao(eDebora.body.token);
  const vPessoas = L.auth.visaoDaPermissao(sDebora, "pessoas"), vFin = L.auth.visaoDaPermissao(sDebora, "financeiro");
  ok(doCargo(sDebora).length === 2 && vPessoas && JSON.stringify(vPessoas.escopoCongregacoes) === JSON.stringify([VN]) && vFin
    && JSON.stringify([...vFin.escopoCongregacoes].sort()) === JSON.stringify([MS, VN].sort()) && eDebora.body.tipo === "Tesoureiro da área · Área E2E430",
  "com os dois aceitos: os membros só de Vila Nova e o financeiro da área inteira (um cargo não alarga o outro); a sessão mostra o cargo da área",
    JSON.stringify({ pessoas: vPessoas && vPessoas.escopoCongregacoes, financeiro: vFin && vFin.escopoCongregacoes, tipo: eDebora.body.tipo }));
  // a secretária, pelo cargo, também cadastra pessoas na congregação dela (09/12/2026); o cargo da área (o financeiro) não leva o cadastro às outras
  const cadDebVN = await CADASTRO(eDebora.body.token, { membroId: 997092, nome: "Pessoa Nova da Débora E2E430", congregacaoId: vn, status: "ATIVO" });
  const cadDebMS = await CADASTRO(eDebora.body.token, { membroId: 997093, nome: "Pessoa de Fora da Débora E2E430", congregacaoId: ms, status: "ATIVO" });
  ok(cadDebVN.status === 200 && cadDebVN.body.sucesso === true && [403, 404].includes(cadDebMS.status)
    && (await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId IN (997092, 997093)")) === 1,
  "a secretária, pelo cargo, cadastra uma pessoa em Vila Nova; em Monte Sião (o cargo da área é só o financeiro), não", `${resumo(cadDebVN)} | ${resumo(cadDebMS)}`);

  console.log("== o nível de cima: a senha provisória de quem tem cargo da Estrutura ==");
  await senhas.gravarSenha(pool, M.sueli, "Senha nova da Sueli 2027");
  r = await POR("local", pedido(K.tes, 2, "CONGREGACAO", vn, M.sueli));
  const mSueli = r.body.mandatoId;
  const cSueli = await entrar(M.sueli, "Senha nova da Sueli 2027");
  ok(r.status === 201 && cSueli.status === 200 && doCargo(sessao(cSueli.body.token)).length === 0, "a Sueli (2ª tesoureira, termo ainda não aceito) entra como membro", resumo(cSueli));
  const p1 = await gerarProv(TOKENS.secVN(), M.sueli);
  ok(p1.status === 403 && /nível de cima/.test(String(p1.body.mensagem)) && !p1.body.senhaProvisoria
    && (await entrar(M.sueli, "Senha nova da Sueli 2027")).body.sucesso === true,
  "a secretaria do MESMO nível (Vila Nova) não gera a provisória da tesoureira: 403, e a senha dela continua", resumo(p1));
  const p2 = await gerarProv(TOKENS.secArea(), M.sueli);
  ok(p2.status === 200 && typeof p2.body.senhaProvisoria === "string", "a secretaria da área (o nível de cima) gera", resumo(p2));
  // o cargo que SOBE (a secretária da área, que o pastor põe): a provisória que a área gerou continua (a senha nunca cai por causa de cargo). O aviso da
  // provisória já foi ao e-mail dela (GestaoPinMembro): conta-se só o que sai na posse.
  const hashSueli = await hashDaSenha(M.sueli);
  const emailsAntesSueli = EMAILS.length;
  r = await POR("pastor", pedido(K.secArea, 1, "AREA", area, M.sueli));
  const provSueli = await entrar(M.sueli, p2.body.senhaProvisoria);
  ok(r.status === 201 && r.body.acessoDeAntes === undefined && EMAILS.length === emailsAntesSueli && !!hashSueli && (await hashDaSenha(M.sueli)) === hashSueli
    && provSueli.body.criarSenha === "PROVISORIA",
  "o cargo que sobe (secretária da área): a senha provisória continua valendo e nenhum e-mail sai", `${resumo(r)} | ${resumo(provSueli)}`);
  const p3 = await gerarProv(TOKENS.secArea(), M.sueli);
  ok(p3.status === 403 && /nível de cima/.test(String(p3.body.mensagem)), "com o cargo da área, nem a secretaria da área gera a provisória dela (só a Geral)", resumo(p3));
  void mSueli;

  console.log("== o cargo da Geral: a senha fica, e a entrada passa a pedir a chave do aparelho (#242) ==");
  await senhas.gravarSenha(pool, M.jonas, "Senha do Jonas de antes 1");
  const emailsAntesJonas = EMAILS.length;
  r = await POR("geral", pedido(K.tesGeral, 1, "GLOBAL", null, M.jonas));
  ok(r.status === 201 && r.body.acessoDeAntes === undefined && EMAILS.length === emailsAntesJonas, "a Geral põe o Tesoureiro Geral: nenhum e-mail", resumo(r));
  const eJonas = await chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula: M.jonas, senha: "Senha do Jonas de antes 1" }, headers: { ...ip(), origin: "http://localhost:4280" } });
  ok(eJonas.body.sucesso === true && eJonas.body.segundoFator === "cadastrar" && !eJonas.body.token, "a senha dele continua e abre só a etapa da chave (a sessão da Geral: e2e-226)",
    resumo(eJonas));

  console.log("== os 90 dias de membro ==");
  await senhas.gravarSenha(pool, M.nina, "Senha nova da Nina 2027");
  r = await POR("local", pedido(K.sec, 2, "CONGREGACAO", vn, M.nina));
  const mNina = r.body.mandatoId;
  const cNina = await entrar(M.nina, "Senha nova da Nina 2027");
  await q("UPDATE MembroReferencia SET DataAdmissao = DATEADD(DAY, -30, CAST(@h AS date)) WHERE MembroId = @m", { h: hoje, m: M.nina });   // a admissão corrigida
  const aNina = await ACEITAR(cNina.body.token, await termoDe(mNina), "Senha nova da Nina 2027");
  const aPartir = await escalar("SELECT CONVERT(char(10), DATEADD(DAY, 60, CAST(@h AS date)), 23)", { h: hoje });
  const fimDoAno = `${hoje.slice(0, 4)}-12-31`;
  ok(aNina.status === 200 && !aNina.body.entrada && (aPartir > fimDoAno ? aNina.body.acesso === null
    : (aNina.body.acesso && aNina.body.acesso.vale === false && aNina.body.acesso.aPartirDe === aPartir)),
  "a admissão corrigida para 30 dias atrás: o aceite fica, o acesso espera os 90 dias (e nenhuma sessão nova)", resumo(aNina));
  ok(doCargo(sessao((await entrar(M.nina, "Senha nova da Nina 2027")).body.token)).length === 0, "e a entrada também não traz o acesso do cargo");

  console.log("== o mandato encerrado (a vacância) ou vencido: nada ==");
  await q("UPDATE EstruturaMandatos SET EncerradoEm = @h, Motivo = N'TROCA' WHERE MandatoId = @m", { h: hoje, m: mAbel });
  const eAbel3 = await entrar(M.abel, "Senha do Abel de antes 1");
  ok(eAbel3.body.sucesso === true && doCargo(sessao(eAbel3.body.token)).length === 0, "o mandato encerrado: a entrada é a do membro", resumo(eAbel3));
  // o mandato da área passa para o ano passado (vencido)
  await q(`UPDATE EstruturaMandatos SET Inicio = DATEFROMPARTS(YEAR(@h) - 1, 1, 1), Fim = DATEFROMPARTS(YEAR(@h) - 1, 12, 31) WHERE MandatoId = @m`, { h: hoje, m: mDebora2 });
  const sDebora2 = sessao((await entrar(M.debora, "Senha nova da Debora 2027")).body.token);
  ok(doCargo(sDebora2).length === 1 && !L.auth.visaoDaPermissao(sDebora2, "financeiro"), "o mandato vencido (o da área): só fica o de Vila Nova");
  await q("UPDATE MembroReferencia SET Status = N'INATIVO' WHERE MembroId = @m", { m: M.debora });
  const eInativa = await entrar(M.debora, "Senha nova da Debora 2027");
  ok(!eInativa.body.token || doCargo(sessao(eInativa.body.token)).length === 0, "quem saiu do rol não entra com o acesso do cargo", resumo(eInativa));
}

principal().then(() => L.fim("e2e-430 (a Estrutura: o acesso pelo cargo)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
