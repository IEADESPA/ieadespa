// e2e-402-estrutura-termo.js — a Estrutura (FASE 10, módulo 3), fatia F4: O TERMO DE POSSE (r34-posse, r35-assinar; a resposta dele de 03/12: o aceite e a
// assinatura só com a senha, nada de código por e-mail) contra o SQL Server de verdade, com a migração 402. Só dados de mentira (o CPF é um de teste).
// Prova:
//  - o esquema da 402 (duas vezes): os 7 modelos, o modelo de cada cargo (os da Geral sem termo), o termo dos mandatos que já existiam;
//  - pôr no cargo cria o termo pendente, com o código de conferência e o protocolo; quem deu a posse já assinou;
//  - a pessoa: os meus termos, o meu termo com o CPF inteiro, o de outra pessoa igual ao que não existe (404);
//  - o aceite com a SENHA PRÓPRIA (a do login novo, #120): o PIN de 4 números não assina (crie a senha); sem a frase (400), a senha errada (422, a tentativa
//    contada junto com a entrada, no canal SENHA), a certa (o texto guardado com o resumo SHA-256, o aparelho, a tentativa limpa), de novo (409); a senha
//    provisória não assina; o bloqueio depois de 5 erros (429, mesmo com a senha certa);
//  - a senha velha do cargo não assina; a senha própria do dirigente, sim (o Art. 117); o aceite no balcão (a senha DELA, quem atendeu e onde; fora do
//    alcance, 404);
//  - as listas do nível (local, área, Geral) e o PDF de quem pôs no cargo; o lote do Presidente (a sessão da Geral) e do Secretário Geral (a sessão do PIN:
//    vale o mandato, não a permissão), só o que está pronto; quem não tem o cargo da Geral recebe 404;
//  - o PDF só para os quatro (o CPF inteiro só para a pessoa e a Geral; a trilha de cada PDF); os modelos (só a Geral; o do dirigente não muda; o
//    modelo novo vale só para o termo novo); a página pública do QR (sem CPF nem endereço; pendente, valendo, texto mexido); o mandato encerrado;
//  - lixo (400, nunca 500); a CORRIDA de dois aceites do mesmo termo (um só fica, sem 500).
// Roda sobre a base cenario-402 (cenario-401 + a 402 duas vezes): `BASE=cenario-402 bash rodar.sh roteiro e2e-402-estrutura-termo.js`.
process.env.AUTH_SECRET = "segredo-das-corridas-da-estrutura-" + "x".repeat(24);
const { spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const L = require("./lib");
const { path } = L;

const VN = "Vila Nova E2E402", MS = "Monte Sião E2E402", BE = "Betel E2E402";
const M = { abel: 996001, debora: 996002, sueli: 996003, davi: 996004, samuel: 996005, jonas: 996006, lia: 996007, beto: 996008, comum: 996009, raul: 996010 };
const TOKENS = {
  local: () => L.LIDER(M.abel, ["estrutura"], [VN]),
  localMS: () => L.LIDER(M.lia, ["estrutura"], [MS]),
  pastor: () => L.LIDER(M.davi, ["estrutura"], [VN, MS], "AREA"),
  geral: () => L.GERAL(M.samuel, ["estrutura"]),
  semEstrutura: () => L.GERAL(M.beto, ["pessoas"]),
  pin: (id) => L.PIN(id)
};
const CPF_DEBORA = "52998224725";                       // um CPF de teste conhecido (não é de ninguém do cadastro)

// o processo filho: espera o instante T0 e faz UM aceite
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  const { chamarRota } = require("./lib-afm");
  await L.obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  try {
    const res = await chamarRota("EstruturaTermos/index.js", { metodo: "POST", binding: { acao: "meu", id: String(spec.termoId) }, token: TOKENS.pin(spec.membroId),
      corpo: { frase: true, senha: spec.senha } });
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: true, status: res.status }) + "\n");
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
  const pool = await L.obterPool();
  const pinMembro = require(path.join(L.API, "shared/pinMembro"));
  const senhas = require(path.join(L.API, "shared/senhaPessoa"));
  if (process.env.E2E_RCSI !== "0") {
    await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
    ok((await escalar("SELECT CAST(is_read_committed_snapshot_on AS INT) FROM sys.databases WHERE name = DB_NAME()")) === 1, "READ_COMMITTED_SNAPSHOT ligado (como o Azure SQL)");
  }
  const T = (quem, metodo, acao, id, corpo, query, headers) => chamarRota("EstruturaTermos/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: typeof quem === "function" ? quem() : quem, corpo, query, headers });
  const POR = (quem, corpo) => chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: TOKENS[quem](), corpo });
  const QR = async (codigo) => { const h = require(path.join(L.API, "ConferirTermo/index.js")); const ctx = { bindingData: { codigo }, log: Object.assign(() => {}, { error() {} }) };
    await h(ctx, { method: "GET", headers: { "x-forwarded-for": "203.0.113.40" } }); return ctx.res; };
  const ANDROID = { "user-agent": "Mozilla/5.0 (Linux; Android 14; SM-A146M) AppleWebKit/537.36 Mobile Safari/537.36" };

  console.log("== o esquema da 402 ==");
  ok((await escalar("SELECT COUNT(*) FROM EstruturaTermoModelos")) === 7, "os 7 modelos da parte 1 (a 402 rodou duas vezes e não duplicou)");
  ok((await escalar("SELECT CAST(Regimento AS INT) FROM EstruturaTermoModelos WHERE Chave = N'DIRIGENTE'")) === 1, "o modelo do dirigente é o do Regimento (travado)");
  ok((await escalar("SELECT TermoModelo FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Dirigente'")) === "DIRIGENTE", "o dirigente usa o modelo do Regimento");
  ok((await escalar("SELECT TermoModelo FROM EstruturaCargos WHERE Nivel = N'AREA' AND Nome = N'Tesoureiro da área'")) === "DIRETORIA_AREA", "o tesoureiro da área usa o modelo da diretoria da área");
  ok((await escalar("SELECT COUNT(*) FROM EstruturaCargos WHERE Nivel = N'GERAL' AND TermoModelo IS NOT NULL")) === 0, "os cargos da Geral não têm termo nesta fatia");

  // o cenário: a Área E2E402 com Vila Nova (7) e Monte Sião (12); a Área B E2E402 com Betel (3)
  await q(`DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 996001 AND 996099 OR EscopoTipo = N'GLOBAL');
           DELETE FROM EstruturaAcessosConfirmados WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 996001 AND 996099 OR EscopoTipo = N'GLOBAL');
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 996001 AND 996099 OR EscopoTipo = N'GLOBAL';
           DELETE FROM AcessoTentativas WHERE MembroId BETWEEN 996001 AND 996099; DELETE FROM MembroPins WHERE MembroId BETWEEN 996001 AND 996099;
           DELETE FROM Lideranca WHERE MembroId BETWEEN 996001 AND 996099; DELETE FROM MembroReferencia WHERE MembroId BETWEEN 996001 AND 996099;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E402%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E402%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (N'Área E2E402', 1), (N'Área B E2E402', 1)`);
  const areaA = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E402'");
  const areaB = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área B E2E402'");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 7), (@ms, 1, @a, 12), (@be, 1, @b, 3)`, { vn: VN, ms: MS, be: BE, a: areaA, b: areaB });
  const c = {};
  for (const r of await q("SELECT CongregacaoId, Nome FROM Congregacoes WHERE Nome LIKE N'%E2E402'")) c[r.Nome] = r.CongregacaoId;
  const vn = c[VN], ms = c[MS], be = c[BE];
  const pessoa = (id, nome, cong, cargo = null, sexo = "M") =>
    q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial)
       VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1980-01-01', '2020-01-01', @cm)`, { id, n: nome, c: cong, cm: cargo, s: sexo });
  await pessoa(M.abel, "Abel Nogueira E2E402", vn, "PASTOR");
  await pessoa(M.debora, "Débora Lima E2E402", vn, null, "F");
  await pessoa(M.sueli, "Sueli Rocha E2E402", vn, null, "F");
  await pessoa(M.davi, "Davi Teixeira E2E402", ms, "PASTOR");
  await pessoa(M.samuel, "Samuel Araújo E2E402", vn, "PASTOR");
  await pessoa(M.jonas, "Jonas Ferraz E2E402", vn, "PASTOR");
  await pessoa(M.lia, "Lia Moura E2E402", ms, null, "F");
  await pessoa(M.beto, "Beto Alves E2E402", be);
  await pessoa(M.comum, "Caio Nunes E2E402", vn);
  await pessoa(M.raul, "Raul Pires E2E402", vn);
  await q(`UPDATE MembroReferencia SET Cpf = @cpf, Endereco = N'Rua Onze, 52, bairro Vila Nova, Parauapebas-PA' WHERE MembroId = @m`, { cpf: CPF_DEBORA, m: M.debora });
  const cargo = async (nivel, nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = @n AND Nome = @c", { n: nivel, c: nome });
  const K = { dir: await cargo("CONGREGACAO", "Dirigente"), vice: await cargo("CONGREGACAO", "Vice-dirigente"), sec: await cargo("CONGREGACAO", "Secretário"),
    tes: await cargo("CONGREGACAO", "Tesoureiro"), pastor: await cargo("AREA", "Pastor de área"), pres: await cargo("GERAL", "Presidente"), secg: await cargo("GERAL", "Secretário Geral") };
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4));
  // o Presidente e o Secretário Geral: o mandato do ano (a Geral), confirmado, sem termo
  await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) VALUES (@p, 1, N'GLOBAL', NULL, @s, @ini, @fim), (@g, 1, N'GLOBAL', NULL, @j, @ini, @fim)`,
    { p: K.pres, g: K.secg, s: M.samuel, j: M.jonas, ini: `${ano}-01-01`, fim: `${ano}-12-31` });
  await q("INSERT INTO EstruturaAcessosConfirmados (MandatoId, ConfirmadoPor) SELECT MandatoId, @s FROM EstruturaMandatos WHERE EscopoTipo = N'GLOBAL' AND MembroId IN (@s, @j)", { s: M.samuel, j: M.jonas });
  ok((await escalar("SELECT COUNT(*) FROM EstruturaTermos t JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId WHERE em.EscopoTipo = N'GLOBAL'")) === 0, "o Presidente e o Secretário Geral não ganham termo");

  console.log("== pôr no cargo cria o termo ==");
  const pedido = (cargoId, posicao, tipo, id, membroId) => ({ cargoId, posicao, lugar: { tipo, id }, membroId, inicio: hoje });
  let r = await POR("pastor", pedido(K.dir, 1, "CONGREGACAO", vn, M.abel));
  ok(r.status === 201 && Number.isInteger(r.body.termoId), "o pastor de área põe o dirigente: o termo nasce junto", JSON.stringify(r.body));
  const tAbel = r.body.termoId;
  r = await POR("local", pedido(K.sec, 1, "CONGREGACAO", vn, M.debora));
  ok(r.status === 201 && Number.isInteger(r.body.termoId), "o dirigente põe a 1ª secretária: o termo nasce junto", JSON.stringify(r.body));
  const tDebora = r.body.termoId;
  r = await POR("local", pedido(K.tes, 2, "CONGREGACAO", vn, M.sueli));
  const tSueli = r.body.termoId;
  r = await POR("geral", pedido(K.pastor, 1, "AREA", areaA, M.davi));
  ok(r.status === 201 && Number.isInteger(r.body.termoId), "a Geral põe o pastor de área: o termo nasce junto", JSON.stringify(r.body));
  const tDavi = r.body.termoId;
  r = await POR("local", pedido(K.tes, 1, "CONGREGACAO", vn, M.comum));
  const tComum = r.body.termoId;
  const linha = await L.um("SELECT t.*, em.PostoPor FROM EstruturaTermos t JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId WHERE t.TermoId = @id", { id: tDebora });
  ok(/^[2-9A-HJ-NP-Z]{3}-[2-9A-HJ-NP-Z]{3}-[2-9A-HJ-NP-Z]{3}$/.test(linha.Codigo), "o código de conferência: 9 letras e números em três grupos", linha.Codigo);
  ok(new RegExp(`^TP-${ano}-\\d{5}$`).test(linha.Protocolo), "o protocolo TP-ano-número", linha.Protocolo);
  ok(linha.AceitoEm === null && linha.Texto === null && Number(linha.PostoPor) === M.abel, "pendente, e quem deu a posse (o dirigente) já está no mandato");

  console.log("== a pessoa: os meus termos ==");
  r = await T(TOKENS.pin(M.debora), "GET", "meus");
  ok(r.status === 200 && r.body.lista.length === 1 && r.body.lista[0].termoId === tDebora && r.body.lista[0].aceito === false, "a Débora vê o termo dela, pendente", JSON.stringify(r.body).slice(0, 300));
  ok(/^1º secretário de Vila Nova E2E402 \(nº 7\), Área E2E402$/.test(r.body.lista[0].cargo), "o cargo e o lugar", r.body.lista[0].cargo);
  r = await T(TOKENS.pin(M.debora), "GET", "meu", tDebora);
  ok(r.status === 200 && r.body.termo.titulo === "TERMO DE POSSE E SERVIÇO VOLUNTÁRIO · 1º SECRETÁRIO", "o título do termo da secretária", r.body.termo && r.body.termo.titulo);
  ok(r.body.termo.parte1[0][1].includes("CPF nº 529.982.247-25") && r.body.termo.parte1[0][1].includes("Rua Onze, 52"), "a qualificação com o CPF inteiro e o endereço (é dela)");
  ok(r.body.termo.parte3.includes("a minha senha não se empresta") && /com a minha senha/.test(r.body.termo.frase), "o acesso e a frase falam da senha (nada de código por e-mail)");
  const outra = await T(TOKENS.pin(M.sueli), "GET", "meu", tDebora);
  const nada = await T(TOKENS.pin(M.sueli), "GET", "meu", 99999999);
  ok(outra.status === 404 && JSON.stringify(outra.body) === JSON.stringify(nada.body), "o termo de outra pessoa responde igual ao que não existe (404)");

  console.log("== o aceite com a senha própria ==");
  await pinMembro.gravarPin(pool, M.debora, "4821");
  r = await T(TOKENS.pin(M.debora), "POST", "meu", tDebora, { frase: true, senha: "4821" });
  ok(r.status === 422 && r.body.motivo === "SEM_CREDENCIAL" && !/PIN/.test(r.body.mensagem), "o PIN de 4 números não assina: crie a senha própria", JSON.stringify(r.body));
  await senhas.gravarSenha(pool, M.debora, "Debora-Senha-402");
  r = await T(TOKENS.pin(M.debora), "POST", "meu", tDebora, { senha: "Debora-Senha-402" });
  ok(r.status === 400, "sem a frase marcada: 400", r.status);
  r = await T(TOKENS.pin(M.debora), "POST", "meu", tDebora, { frase: true, senha: "Debora-Senha-403" }, {}, ANDROID);
  ok(r.status === 422 && r.body.motivo === "ERRADA", "a senha errada: 422 (a sessão continua)", JSON.stringify(r.body));
  ok((await escalar("SELECT Falhas FROM AcessoTentativas WHERE MembroId = @m AND Canal = N'SENHA'", { m: M.debora })) === 1, "a tentativa errada conta junto com as da entrada (canal SENHA)");
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaTermos' AND RegistroId = @id AND Acao = N'ACEITE_RECUSADO'", { id: tDebora })) === 2, "as recusas ficam na trilha (o PIN e a senha errada)");
  r = await T(TOKENS.pin(M.debora), "POST", "meu", tDebora, { frase: true, senha: "Debora-Senha-402" }, {}, ANDROID);
  ok(r.status === 200 && r.body.codigo === linha.Codigo && /^\d{2}\/\d{2}\/\d{4}, às \d{1,2}h\d{2}$/.test(r.body.aceitoEm), "a senha certa: aceito, com o código e a hora", JSON.stringify(r.body));
  const aceito = await L.um("SELECT AceitoComo, AceitoAparelho, Texto, Resumo FROM EstruturaTermos WHERE TermoId = @id", { id: tDebora });
  ok(aceito.AceitoComo === "PESSOA" && aceito.AceitoAparelho === "celular Android", "aceito pela pessoa, no celular Android");
  ok(aceito.Texto.includes("CPF nº ***.982.247-**") && !aceito.Texto.includes("529.982.247-25") && aceito.Texto.endsWith("e que essa assinatura eletrônica vale como a minha."),
    "o texto guardado tem a qualificação (o CPF mascarado: o portão de 15/12, I-5) e termina com a frase");
  r = await T(TOKENS.pin(M.debora), "GET", "meu", tDebora);
  ok(r.status === 200 && r.body.termo.parte1[0][1].includes("CPF nº 529.982.247-25"), "a Débora abre o termo aceito: o CPF dela inteiro (montado do cadastro)");
  ok(crypto.createHash("sha256").update(aceito.Texto, "utf8").digest("hex").toUpperCase() === aceito.Resumo, "o resumo guardado é o SHA-256 do texto guardado");
  ok((await escalar("SELECT Falhas FROM AcessoTentativas WHERE MembroId = @m AND Canal = N'SENHA'", { m: M.debora })) === 0, "o acerto limpa a conta das tentativas");
  r = await T(TOKENS.pin(M.debora), "POST", "meu", tDebora, { frase: true, senha: "Debora-Senha-402" });
  ok(r.status === 409, "aceitar de novo: 409", r.status);
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaTermos' AND RegistroId = @id AND Acao = N'ACEITO'", { id: tDebora })) === 1, "um aceite só na trilha");

  console.log("== a senha provisória e o bloqueio ==");
  await senhas.gravarSenha(pool, M.sueli, senhas.formaDaProvisoria("K7P3-XM9Q"), { provisoriaPor: M.abel });   // como a rota grava (GestaoPinMembro)
  r = await T(TOKENS.pin(M.sueli), "POST", "meu", tSueli, { frase: true, senha: "K7P3-XM9Q" });
  ok(r.status === 422 && r.body.motivo === "PROVISORIO", "a senha provisória (que a secretaria conhece) não assina", JSON.stringify(r.body));
  await senhas.gravarSenha(pool, M.sueli, "Sueli-Senha-402");
  const st = [];
  for (let i = 0; i < 6; i++) st.push((await T(TOKENS.pin(M.sueli), "POST", "meu", tSueli, { frase: true, senha: "Sueli-Errada-1" })).status);
  ok(JSON.stringify(st) === JSON.stringify([422, 422, 422, 422, 422, 429]), "5 erros bloqueiam: o 6º já é 429", JSON.stringify(st));
  r = await T(TOKENS.pin(M.sueli), "POST", "meu", tSueli, { frase: true, senha: "Sueli-Senha-402" });
  ok(r.status === 429, "bloqueada: nem a senha certa passa", r.status);
  await pinMembro.limparTentativas(pool, M.sueli, "SENHA");

  console.log("== o aceite no balcão ==");
  r = await T(TOKENS.localMS, "POST", "balcao", tSueli, { frase: true, senha: "Sueli-Senha-402" });
  const nadaB = await T(TOKENS.localMS, "POST", "balcao", 99999999, { frase: true, senha: "Sueli-Senha-402" });
  ok(r.status === 404 && JSON.stringify(r.body) === JSON.stringify(nadaB.body), "a secretaria de outra congregação: igual ao que não existe (404)");
  ok((await escalar("SELECT COUNT(*) FROM AcessoTentativas WHERE MembroId = @m AND Falhas > 0", { m: M.sueli })) === 0, "e nem gastou tentativa da Sueli");
  r = await T(TOKENS.semEstrutura, "POST", "balcao", tSueli, { frase: true, senha: "Sueli-Senha-402" });
  ok(r.status === 403, "sem a permissão 'estrutura': 403", r.status);
  r = await T(TOKENS.local, "POST", "balcao", tSueli, { frase: true, senha: "Sueli-Senha-402" });
  ok(r.status === 200, "no balcão de Vila Nova, a Sueli digita a senha dela: aceito", JSON.stringify(r.body));
  const balcao = await L.um("SELECT AceitoComo, AtendidoPor, AtendidoOnde FROM EstruturaTermos WHERE TermoId = @id", { id: tSueli });
  ok(balcao.AceitoComo === "BALCAO" && Number(balcao.AtendidoPor) === M.abel && balcao.AtendidoOnde === `secretaria de ${VN}`, "fica quem atendeu e onde", JSON.stringify(balcao));

  console.log("== a senha velha do cargo não assina; a própria, sim (o dirigente, com o Art. 117) ==");
  const papel = await escalar("SELECT TOP 1 PapelId FROM Papeis ORDER BY PapelId");
  await q("INSERT INTO Lideranca (MembroId, Tipo, Escopo, PapelId, EscopoTipo, EscopoId, SenhaHash) VALUES (@m, N'Dirigente', N'congregação', @p, N'CONGREGACAO', @c, @h)",
    { m: M.abel, p: papel, c: vn, h: L.auth.hashSenha("Senha-Abel-E2E-402") });
  r = await T(TOKENS.pin(M.abel), "POST", "meu", tAbel, { frase: true, senha: "Senha-Abel-E2E-402" });
  ok(r.status === 422 && r.body.motivo === "SEM_CREDENCIAL", "a senha velha do cargo, mesmo certa, não assina (a passagem é só na entrada)", JSON.stringify(r.body));
  await senhas.gravarSenha(pool, M.abel, "Abel-Senha-402");
  r = await T(TOKENS.pin(M.abel), "POST", "meu", tAbel, { frase: true, senha: "Senha-errada-402" });
  ok(r.status === 422, "a senha própria errada: 422", r.status);
  ok((await escalar("SELECT Falhas FROM AcessoTentativas WHERE MembroId = @m AND Canal = N'SENHA'", { m: M.abel })) === 1, "conta no canal da senha");
  r = await T(TOKENS.pin(M.abel), "POST", "meu", tAbel, { frase: true, senha: "Abel-Senha-402" });
  ok(r.status === 200, "a senha própria certa: aceito", JSON.stringify(r.body));
  ok((await escalar("SELECT CASE WHEN Texto LIKE N'%DA ADESÃO LEGAL E ESTATUTÁRIA:%' AND Texto LIKE N'TERMO DE POSSE E ADESÃO AO REGIMENTO INTERNO - IEADESPA%' THEN 1 ELSE 0 END FROM EstruturaTermos WHERE TermoId = @id", { id: tAbel })) === 1,
    "o termo do dirigente é o do Art. 117");

  console.log("== as listas do nível e o termo aberto ==");
  r = await T(TOKENS.local, "GET", "lista");
  const idsLocal = r.body.lista.map((x) => x.termoId).sort((a, b) => a - b);
  ok(r.status === 200 && JSON.stringify(idsLocal) === JSON.stringify([tAbel, tDebora, tSueli, tComum].sort((a, b) => a - b)), "o local vê os termos da congregação dele (não o da área)", JSON.stringify(idsLocal));
  const porId = (l, id) => l.find((x) => x.termoId === id);
  ok(porId(r.body.lista, tDebora).pdf === true && porId(r.body.lista, tAbel).pdf === true, "o PDF: de quem ele pôs no cargo e o dele mesmo");
  ok(r.body.numeros.termos === 4 && r.body.numeros.esperandoPessoa === 1 && r.body.numeros.faltaGeral === 3, "os números", JSON.stringify(r.body.numeros));
  r = await T(TOKENS.pastor, "GET", "lista");
  ok(r.status === 200 && r.body.nivel === "area" && porId(r.body.lista, tDavi) && porId(r.body.lista, tDebora), "a área vê a diretoria da área e as diretorias locais");
  ok(porId(r.body.lista, tDebora).pdf === false && porId(r.body.lista, tAbel).pdf === true, "a área: o PDF só de quem o pastor pôs no cargo (o dirigente), não o da secretária");
  ok(porId(r.body.lista, tDebora).falta === "faltam o Presidente e o Sec. Geral" && porId(r.body.lista, tDavi).falta === "falta a pessoa aceitar", "o que falta em cada um");
  r = await T(TOKENS.pastor, "GET", "termo", tDebora);
  ok(r.status === 200 && r.body.termo.feitas === 2 && r.body.termo.pdf === false && r.body.termo.semQualificacao === true
    && r.body.termo.parte1.every(([tit]) => tit !== "QUALIFICAÇÃO:") && !JSON.stringify(r.body).includes("982.247") && !JSON.stringify(r.body).includes("residente em"),
    "a área abre o termo da secretária: a situação e as três partes SEM a qualificação (sem CPF nem endereço)");
  ok(!r.body.termo.qrSvg && !r.body.termo.cabecalho, "a área não recebe as folhas do termo (o QR e a linha de cima, r34-termo)");
  ok(r.body.termo.modelo === "Secretário", "o termo aberto diz o modelo pelo nome (r34-secg: \"Modelo\"), não pela chave", r.body.termo.modelo);
  r = await T(TOKENS.local, "GET", "termo", tDebora);
  ok(r.status === 200 && r.body.termo.parte1[0][1].includes("***.982.247-**") && !JSON.stringify(r.body).includes("529.982.247-25"), "quem pôs no cargo vê o CPF mascarado");
  ok(/^<svg/.test(r.body.termo.qrSvg || "") && /^Congregação .* · mandato \d{2}\/\d{2}\/\d{4} a /.test(r.body.termo.cabecalho || ""), "quem pôs no cargo recebe as folhas na tela: o QR e a linha de cima", r.body.termo.cabecalho);
  const tipos = new Set((await T(TOKENS.local, "GET", "lista")).body.lista.map((x) => x.grupo));
  ok([...tipos].every((g) => ["AREA", "DIRIGENTE", "LOCAL", "OUTRAS"].includes(g)), "os grupos das pílulas", JSON.stringify([...tipos]));
  r = await T(TOKENS.localMS, "GET", "termo", tDebora);
  ok(r.status === 404, "a secretaria de outra congregação: 404", r.status);

  console.log("== o lote do Presidente e do Secretário Geral ==");
  r = await T(TOKENS.local, "GET", "assinar");
  ok(r.status === 404, "quem não tem o cargo da Geral: 404", r.status);
  r = await T(TOKENS.geral, "GET", "assinar");
  ok(r.status === 200 && r.body.papel === "PRESIDENTE" && r.body.numeros.prontos === 3 && r.body.numeros.esperandoPessoa >= 2, "o Presidente: 3 prontos para assinar", JSON.stringify(r.body.numeros));
  ok(/^\d{4}-\d{2}-\d{2}$/.test(r.body.hoje || "") && r.body.papelNome === "Presidente", "a lista do lote traz o dia de hoje e o nome do papel (o cabeçalho da tela)", r.body.hoje);
  // o painel (F4): o termo pendente conta até a pessoa aceitar; o Presidente vê "N termos para assinar" em primeiro, a mesma conta da página dele
  const PAINEL = async (quem) => (await chamarRota("Estrutura/index.js", { metodo: "GET", binding: { acao: "painel" }, token: TOKENS[quem]() })).body;
  const pendentesEm = (tipo, nomes) => escalar(`SELECT COUNT(*) FROM EstruturaTermos t JOIN EstruturaMandatos em ON em.MandatoId = t.MandatoId
      LEFT JOIN Congregacoes c ON em.EscopoTipo = N'CONGREGACAO' AND c.CongregacaoId = em.EscopoId LEFT JOIN Areas a ON em.EscopoTipo = N'AREA' AND a.AreaId = em.EscopoId
    WHERE t.AceitoEm IS NULL AND em.EncerradoEm IS NULL AND em.Fim >= CAST(SYSDATETIME() AS DATE)
      AND (${tipo === "todas" ? "1 = 1" : "c.Nome IN (SELECT value FROM OPENJSON(@n)) OR a.AreaId IN (SELECT AreaId FROM Congregacoes WHERE Nome IN (SELECT value FROM OPENJSON(@n)) AND @area = 1)"})`,
  { n: JSON.stringify(nomes || []), area: tipo === "area" ? 1 : 0 });
  const lotePres = r.body.numeros;
  let pn = await PAINEL("geral");
  ok(pn.precisa[0] && pn.precisa[0].chave === "assinar" && pn.precisa[0].titulo === `${lotePres.prontos} termos para assinar` && pn.precisa[0].acao.tela === "assinar",
    "o painel do Presidente: \"3 termos para assinar\" em primeiro", JSON.stringify(pn.precisa[0]));
  ok(pn.numeros.termos === await pendentesEm("todas") && pn.numeros.termos > 0, "o painel da Geral: os termos ainda sem o aceite da pessoa", pn.numeros.termos);
  ok(pn.areas.reduce((s, a) => s + a.termos, 0) === pn.numeros.termos, "a coluna Termos das áreas soma o total");
  pn = await PAINEL("local");
  ok(pn.numeros.termos === await pendentesEm("cong", [VN]), "o painel de Vila Nova: os termos dela sem o aceite", pn.numeros.termos);
  ok(!pn.precisa.some((x) => x.chave === "assinar"), "o local não vê \"termos para assinar\"");
  pn = await PAINEL("pastor");
  ok(pn.numeros.termos === await pendentesEm("area", [VN, MS]), "o painel da área: as congregações e a diretoria da área", pn.numeros.termos);
  await senhas.gravarSenha(pool, M.samuel, "Samuel-Senha-402");
  r = await T(TOKENS.geral, "POST", "assinar", undefined, { termoIds: [tDebora, tSueli, tDavi, 99999999], frase: true, senha: "Samuel-Senha-403" });
  ok(r.status === 422, "a senha errada do Presidente: 422", r.status);
  r = await T(TOKENS.geral, "POST", "assinar", undefined, { termoIds: [tDebora, tSueli, tDavi, 99999999], frase: true, senha: "Samuel-Senha-402" });
  ok(r.status === 200 && r.body.assinados === 2 && r.body.deFora === 2, "assina só o que está pronto (o da área ainda espera a pessoa)", JSON.stringify(r.body));
  ok((await escalar("SELECT COUNT(*) FROM EstruturaTermos WHERE TermoId IN (@a, @b) AND PresidenteId = @s AND PresidenteEm IS NOT NULL", { a: tDebora, b: tSueli, s: M.samuel })) === 2, "as duas assinaturas do Presidente gravadas");
  r = await T(TOKENS.geral, "POST", "assinar", undefined, { termoIds: [tDebora], frase: true, senha: "Samuel-Senha-402" });
  ok(r.status === 200 && r.body.assinados === 0, "assinar de novo não muda nada");
  pn = await PAINEL("geral");
  ok(pn.precisa[0] && pn.precisa[0].titulo === `${lotePres.prontos - 2} termo para assinar`, "depois de assinar 2, o painel do Presidente diz o que falta", JSON.stringify(pn.precisa[0]));
  await senhas.gravarSenha(pool, M.jonas, "Jonas-Senha-402");
  r = await T(TOKENS.pin(M.jonas), "GET", "assinar");
  ok(r.status === 200 && r.body.papel === "SECRETARIO" && r.body.numeros.presidenteAssinou === 2, "o Secretário Geral (pela sessão do PIN: vale o mandato) vê o que o Presidente já assinou", JSON.stringify(r.body.numeros));
  r = await T(TOKENS.pin(M.jonas), "POST", "assinar", undefined, { termoIds: [tDebora, tAbel], frase: true, senha: "Jonas-Senha-402" });
  ok(r.status === 200 && r.body.assinados === 2, "o Secretário Geral assina antes ou depois do Presidente", JSON.stringify(r.body));
  r = await T(TOKENS.pastor, "GET", "lista");
  ok(r.body.numeros.completos + r.body.numeros.faltaGeral + r.body.numeros.esperandoPessoa === r.body.numeros.termos && r.body.numeros.completos === r.body.lista.filter((x) => x.falta === "completo").length,
    "os números somam o total e o completo é o mesmo da linha", JSON.stringify(r.body.numeros));
  ok(porId(r.body.lista, tDebora).falta === "completo" && porId(r.body.lista, tDebora).feitas === 4 && porId(r.body.lista, tAbel).falta === "falta o Presidente", "as quatro assinaturas da Débora; o dirigente espera o Presidente");

  console.log("== o PDF ==");
  r = await T(TOKENS.pin(M.debora), "GET", "pdf", tDebora);
  ok(r.status === 200 && r.headers["Content-Type"] === "application/pdf" && Buffer.isBuffer(r.body) && r.body.slice(0, 5).toString() === "%PDF-", "a Débora baixa o PDF dela", r.status);
  ok(/^attachment; filename="termo-\d{4}-debora-lima-e2e402\.pdf"$/.test(r.headers["Content-Disposition"]), "o nome do arquivo", r.headers["Content-Disposition"]);
  ok((await T(TOKENS.local, "GET", "pdf", tDebora)).status === 200, "quem a pôs no cargo baixa");
  ok((await T(TOKENS.geral, "GET", "pdf", tDebora)).status === 200, "o Presidente baixa");
  ok((await T(TOKENS.pastor, "GET", "pdf", tDebora)).status === 404 && (await T(TOKENS.pin(M.sueli), "GET", "pdf", tDebora)).status === 404, "o pastor (que não a pôs) e outra pessoa: 404");
  ok((await T(TOKENS.local, "GET", "pdf", tComum)).status === 404, "o termo ainda não aceito não tem PDF");
  const trilha = await q("SELECT UsuarioId, DadosDepois FROM AuditLog WHERE Tabela = N'EstruturaTermos' AND RegistroId = @id AND Acao = N'PDF_BAIXADO' ORDER BY AuditId", { id: tDebora });
  ok(trilha.length === 3 && /"cpfInteiro":true/.test(trilha[0].DadosDepois) && /"cpfInteiro":false/.test(trilha[1].DadosDepois), "cada PDF na trilha, com o CPF inteiro ou não", JSON.stringify(trilha));

  console.log("== os modelos ==");
  ok((await T(TOKENS.local, "GET", "modelos")).status === 403, "o local não cuida dos modelos (403)");
  r = await T(TOKENS.geral, "GET", "modelos");
  ok(r.status === 200 && r.body.lista.length === 7 && r.body.lista.find((m) => m.chave === "TESOUREIRO").termos === 2, "a Geral: os 7 modelos e quantos termos do ano usam cada um", JSON.stringify(r.body.lista.map((m) => [m.chave, m.termos])));
  ok(r.body.lista.find((m) => m.chave === "TESOUREIRO").exemplo[1][1].includes("de [data da posse] a 31 de dezembro"), "o exemplo com o que o sistema preenche entre colchetes");
  r = await T(TOKENS.geral, "POST", "modelos", "DIRIGENTE", { texto: "um texto qualquer que tenta trocar o Regimento." });
  ok(r.status === 409, "o modelo do dirigente (o Art. 117) não se muda: 409", r.status);
  const NOVO = "lançar no sistema da IEADESPA as entradas e as saídas da Congregação, com os comprovantes, e prestar contas todo mês.";
  r = await T(TOKENS.geral, "POST", "modelos", "TESOUREIRO", { texto: NOVO });
  ok(r.status === 200, "a Geral salva o modelo do tesoureiro", r.status);
  r = await T(TOKENS.pin(M.comum), "GET", "meu", tComum);
  ok(r.body.termo.parte1[1][1].endsWith(NOVO), "o termo ainda pendente usa o modelo novo");
  ok(!(await escalar("SELECT Texto FROM EstruturaTermos WHERE TermoId = @id", { id: tSueli })).includes(NOVO), "o termo já aceito fica como foi aceito");
  // "Ver como fica no PDF": o termo de exemplo do modelo, com o texto de hoje, só para a Geral
  ok(/^\d{4}-\d{2}-\d{2}$/.test((await T(TOKENS.geral, "GET", "modelos")).body.hoje), "a lista dos modelos traz o dia de hoje");
  ok((await T(TOKENS.local, "GET", "modelos", "TESOUREIRO")).status === 403, "o local não baixa o exemplo do modelo (403)");
  ok((await T(TOKENS.geral, "GET", "modelos", "NAOEXISTE")).status === 404, "o modelo que não existe: 404");
  ok((await T(TOKENS.geral, "GET", "modelos", "teso'; --")).status === 400, "a chave lixo: 400, sem ir ao banco");
  const trilhaAntes = await escalar("SELECT COUNT(*) FROM AuditLog WHERE Acao = N'PDF_BAIXADO'");
  r = await T(TOKENS.geral, "GET", "modelos", "TESOUREIRO");
  ok(r.status === 200 && Buffer.isBuffer(r.body) && r.body.subarray(0, 5).toString() === "%PDF-" && /exemplo-termo-tesoureiro\.pdf/.test(r.headers["Content-Disposition"]),
    "a Geral baixa o PDF de exemplo do tesoureiro", r.status);
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Acao = N'PDF_BAIXADO'")) === trilhaAntes, "o exemplo não é o termo de ninguém: não entra na trilha dos PDFs");

  console.log("== a página pública do QR ==");
  const cod = (id) => escalar("SELECT Codigo FROM EstruturaTermos WHERE TermoId = @id", { id });
  r = await QR((await cod(tDebora)).replace(/-/g, ""));
  ok(r.status === 200 && r.body.situacao === "VALENDO" && r.body.completo === true && r.body.assinaturas.length === 4, "o termo da Débora: valendo, com as quatro assinaturas", JSON.stringify(r.body).slice(0, 200));
  ok(!/529|982\.247|Rua Onze|OUTORGADO/.test(JSON.stringify(r.body)), "sem CPF, sem endereço, sem o texto");
  ok(r.body.cargo === `1º secretário da Congregação ${VN} (nº 7), Área E2E402`, "o cargo como na página do QR", r.body.cargo);
  r = await QR(await cod(tDavi));
  ok(r.status === 200 && r.body.situacao === "PENDENTE", "o termo ainda não aceito: pendente", r.body.situacao);
  ok((await QR("ZZZZZZZZZ")).status === 404 && (await QR("'; DROP TABLE x --")).status === 404, "o código que não existe e o lixo: 404");
  await q("UPDATE EstruturaTermos SET Texto = Texto + N'.' WHERE TermoId = @id", { id: tSueli });
  r = await QR(await cod(tSueli));
  ok(r.body.situacao === "NAO_CONFERE", "o texto guardado mexido: a página diz que não confere", r.body.situacao);
  await q("UPDATE EstruturaTermos SET Texto = LEFT(Texto, LEN(Texto) - 1) WHERE TermoId = @id", { id: tSueli });

  console.log("== o mandato encerrado ==");
  await q("UPDATE EstruturaMandatos SET EncerradoEm = @h, Motivo = N'ERRO' WHERE MandatoId = (SELECT MandatoId FROM EstruturaTermos WHERE TermoId = @id)", { h: hoje, id: tComum });
  await senhas.gravarSenha(pool, M.comum, "Comum-Senha-402");
  r = await T(TOKENS.pin(M.comum), "POST", "meu", tComum, { frase: true, senha: "Comum-Senha-402" });
  ok(r.status === 409, "o cargo que não está mais com a pessoa: o termo não se aceita (409)", r.status);
  r = await T(TOKENS.pin(M.comum), "GET", "meus");
  ok(r.body.lista.length === 0, "e sai dos meus termos");

  console.log("== o termo dos mandatos que já existiam (a 402 de novo) ==");
  await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) VALUES (@c, 1, N'CONGREGACAO', @ms, @m, @ini, @fim),
    (@s, 1, N'CONGREGACAO', @be, @b, @ini, @fim)`, { c: K.vice, s: K.sec, ms, be, m: M.lia, b: M.beto, ini: hoje, fim: `${ano}-12-31` });
  const cru = await escalar("SELECT MAX(MandatoId) FROM EstruturaMandatos WHERE MembroId = @m", { m: M.lia });
  const cru2 = await escalar("SELECT MAX(MandatoId) FROM EstruturaMandatos WHERE MembroId = @m", { m: M.beto });
  const pasta = path.join(L.API, "..", "sql", "migrations");
  const lotes = fs.readFileSync(path.join(pasta, fs.readdirSync(pasta).find((n) => n.startsWith("402_"))), "utf8").split(/^\s*GO\s*$/gim).map((x) => x.trim()).filter(Boolean);
  for (let i = 0; i < 2; i++) for (const lote of lotes) await pool.request().query(lote);
  const novos = await q("SELECT Codigo FROM EstruturaTermos WHERE MandatoId = @m", { m: cru });
  ok(novos.length === 1 && /^[2-9A-HJ-NP-Z]{3}-[2-9A-HJ-NP-Z]{3}-[2-9A-HJ-NP-Z]{3}$/.test(novos[0].Codigo), "o mandato cru ganhou UM termo, com código válido (a 402 rodou mais duas vezes)", JSON.stringify(novos));
  const novos2 = await q("SELECT Codigo FROM EstruturaTermos WHERE MandatoId = @m", { m: cru2 });
  ok(novos2.length === 1 && novos2[0].Codigo !== novos[0].Codigo, "o sorteio é feito linha a linha (dois mandatos crus, dois códigos)", JSON.stringify([novos, novos2]));
  ok((await escalar("SELECT COUNT(*) FROM EstruturaTermoModelos")) === 7, "e os modelos continuam 7");
  ok((await escalar("SELECT Texto FROM EstruturaTermoModelos WHERE Chave = N'TESOUREIRO'")) === NOVO, "a migração não regrava o modelo que a Geral editou");

  console.log("== a ficha da área: \"termo pendente\" na situação (r32, a lista das congregações) ==");
  // Jardim E2E402 na Área B: conferida hoje, a diretoria cobrada cheia menos o 2º tesoureiro; a local põe o 2º e o termo dele fica pendente
  const JD = "Jardim E2E402";
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, DadosConferidosEm) VALUES (@n, 1, @b, @h)`, { n: JD, b: areaB, h: hoje });
  const jd = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: JD });
  const daJd = [[996020, K.dir, 1], [996021, K.vice, 1], [996022, K.sec, 1], [996023, K.sec, 2], [996024, K.tes, 1]];
  for (const [id, cargoId, pos] of daJd) {
    await pessoa(id, `Pessoa ${id} E2E402`, jd);
    await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) VALUES (@c, @p, N'CONGREGACAO', @l, @m, @i, @f)`,
      { c: cargoId, p: pos, l: jd, m: id, i: `${ano}-01-02`, f: `${ano}-12-31` });
  }
  await pessoa(996025, "Pessoa 996025 E2E402", jd);
  const situacaoJd = async () => {
    const fa = await chamarRota("Estrutura/index.js", { binding: { acao: "areas", id: String(areaB) }, token: TOKENS.geral() });
    return fa.status === 200 ? (fa.body.congregacoes.find((x) => x.nome === JD) || {}).situacao : { status: fa.status };
  };
  let sj = await situacaoJd();
  ok(sj && sj.texto === "tesoureiro vago", "antes: o 2º tesoureiro vago", sj);
  r = await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: L.LIDER(996020, ["estrutura"], [JD]),
    corpo: pedido(K.tes, 2, "CONGREGACAO", jd, 996025) });
  ok(r.status === 201 && r.body.termoId, "a local de Jardim põe o 2º tesoureiro (o termo nasce pendente)", r.body);
  sj = await situacaoJd();
  ok(sj && sj.texto === "termo pendente" && sj.tom === "ouro", "depois: \"termo pendente\", em ouro", sj);

  console.log("== lixo ==");
  let quinhentos = 0;
  for (const v of L.LIXO) {
    for (const corpo of [v, { frase: true, senha: v }, { frase: v, senha: "1234" }]) {
      const s = (await T(TOKENS.pin(M.raul), "POST", "meu", tDavi, corpo)).status;
      if (s >= 500) quinhentos++;
    }
    const s2 = (await T(TOKENS.geral, "POST", "assinar", undefined, { termoIds: v, frase: true, senha: "Samuel-Senha-402" })).status;
    const s3 = (await T(TOKENS.local, "GET", "termo", v)).status;
    const s4 = (await QR(v)).status;
    if (s2 >= 500 || s3 >= 500 || s4 >= 500) quinhentos++;
  }
  ok(quinhentos === 0, "nenhum lixo vira 500", quinhentos);

  console.log("== a corrida: dois aceites do mesmo termo ao mesmo tempo ==");
  r = await POR("local", pedido(K.vice, 1, "CONGREGACAO", vn, M.raul));
  const tRaul = r.body.termoId;
  await senhas.gravarSenha(pool, M.raul, "Raul-Senha-402");
  const rs = await disparar([{ termoId: tRaul, membroId: M.raul, senha: "Raul-Senha-402" }, { termoId: tRaul, membroId: M.raul, senha: "Raul-Senha-402" }]);
  ok(rs.every((x) => x.ok && x.status < 500), "sem erro 500", JSON.stringify(rs));
  ok(rs.filter((x) => x.status === 200).length === 1 && rs.filter((x) => x.status === 409).length === 1, "um aceite só fica; o outro recebe 409", JSON.stringify(rs));
  ok((await escalar("SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaTermos' AND RegistroId = @id AND Acao = N'ACEITO'", { id: tRaul })) === 1, "uma linha só na trilha");
}

if (process.argv[2] === "filho") filho();
else principal().then(() => L.fim("e2e-402 (a Estrutura: o termo de posse)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
