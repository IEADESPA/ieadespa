// e2e-439-estrutura-termo-lgpd.js — a Estrutura (FASE 10, módulo 3): O TERMO DE POSSE E A LGPD (o portão de 15/12/2026, I-5) contra o SQL Server de verdade.
// Só dados de mentira (o CPF é um de teste conhecido, de ninguém do cadastro). Prova:
//  (a) o aceite guarda o texto com o CPF MASCARADO (o resumo é o SHA-256 do guardado); a pessoa vê o inteiro, montado do cadastro; quem a pôs no cargo, mascarado;
//  (b) "Meus dados" (api/MeusDadosLGPD) traz os cargos e os termos da pessoa, com o texto aceito; a matrícula de outra pessoa, 403;
//  (c) a exclusão LGPD (api/ExecutarExclusaoLGPD) tira o CPF e o endereço do texto guardado, na mesma transação; o resumo é o do texto novo e a página do
//      QR continua dizendo que vale; a trilha leva só quantos;
//  (d) a rotina das 7h (api/EstruturaRotina) apaga o termo que passou dos 5 anos de guarda depois do fim do mandato (o de 2020 em 2026; o de 2021, não),
//      o mandato fica, a trilha guarda o protocolo; rodar de novo não apaga mais nada; o QR do termo apagado não acha nada.
// Roda sobre a base cenario-435: `BASE=cenario-435 bash rodar.sh roteiro e2e-439-estrutura-termo-lgpd.js`.
process.env.AUTH_SECRET = "segredo-das-corridas-da-estrutura-" + "x".repeat(24);
process.env.CRON_SECRET = "segredo-da-rotina-e2e-439";

const crypto = require("crypto");
const L = require("./lib");
const { path } = L;

const VN = "Vila Nova E2E439";
const M = { abel: 997101, debora: 997102, sueli: 997103, samuel: 997104, beto: 997105 };
const CPF_DEBORA = "52998224725";
const RUA = "Rua Onze, 52, bairro Vila Nova, Parauapebas-PA";
const sha = (t) => crypto.createHash("sha256").update(t, "utf8").digest("hex").toUpperCase();

async function principal() {
  const { ok, q, escalar } = L;
  const { chamarRota } = require("./lib-afm");
  const pool = await L.obterPool();
  const senhas = require(path.join(L.API, "shared/senhaPessoa"));
  const regras = require(path.join(L.API, "shared/estruturaTermo"));
  const TOKENS = { local: () => L.LIDER(M.abel, ["estrutura"], [VN]), dpo: () => L.GERAL(M.samuel, ["protecaodedados"]), pin: (id) => L.PIN(id) };
  const T = (quem, metodo, acao, id, corpo) => chamarRota("EstruturaTermos/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: typeof quem === "function" ? quem() : quem, corpo });
  const QR = async (codigo) => { const h = require(path.join(L.API, "ConferirTermo/index.js")); const ctx = { bindingData: { codigo }, log: Object.assign(() => {}, { error() {} }) };
    await h(ctx, { method: "GET", headers: { "x-forwarded-for": "203.0.113.41" } }); return ctx.res; };
  const MEUS = (quem, matricula) => chamarRota("MeusDadosLGPD/index.js", { binding: { matricula: String(matricula) }, token: TOKENS.pin(quem) });

  // o cenário: a Área E2E439 com Vila Nova E2E439 (nº 39)
  await q(`DELETE FROM EstruturaTermos WHERE MandatoId IN (SELECT MandatoId FROM EstruturaMandatos WHERE MembroId BETWEEN 997101 AND 997199);
           DELETE FROM EstruturaMandatos WHERE MembroId BETWEEN 997101 AND 997199;
           DELETE FROM SolicitacoesTitularLGPD WHERE MembroId BETWEEN 997101 AND 997199;
           DELETE FROM AcessoTentativas WHERE MembroId BETWEEN 997101 AND 997199; DELETE FROM MembroPins WHERE MembroId BETWEEN 997101 AND 997199;
           DELETE FROM MembroReferencia WHERE MembroId BETWEEN 997101 AND 997199;
           DELETE FROM Congregacoes WHERE Nome LIKE N'%E2E439%'; DELETE FROM Areas WHERE Nome LIKE N'%E2E439%'`);
  await q(`INSERT INTO Areas (Nome, Ativa) VALUES (N'Área E2E439', 1)`);
  const area = await escalar("SELECT AreaId FROM Areas WHERE Nome = N'Área E2E439'");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero) VALUES (@vn, 1, @a, 939)`, { vn: VN, a: area });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @vn", { vn: VN });
  const pessoa = (id, nome, cargo = null, sexo = "M") =>
    q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, CargoMinisterial)
       VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, @s, '1980-01-01', '2020-01-01', @cm)`, { id, n: nome, c: vn, cm: cargo, s: sexo });
  await pessoa(M.abel, "Abel Nogueira E2E439", "PASTOR");
  await pessoa(M.debora, "Débora Lima E2E439", null, "F");
  await pessoa(M.sueli, "Sueli Rocha E2E439", null, "F");
  await pessoa(M.samuel, "Samuel Araújo E2E439", "PASTOR");
  await pessoa(M.beto, "Beto Alves E2E439");
  await q(`UPDATE MembroReferencia SET Cpf = @cpf, Endereco = @rua WHERE MembroId = @m`, { cpf: CPF_DEBORA, rua: RUA, m: M.debora });
  const cargo = async (nome) => escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = @c", { c: nome });
  const K = { dir: await cargo("Dirigente"), sec: await cargo("Secretário"), tes: await cargo("Tesoureiro") };
  const hoje = L.hojeBr(), ano = Number(hoje.slice(0, 4));
  await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) VALUES (@d, 1, N'CONGREGACAO', @vn, @abel, @ini, @fim)`,
    { d: K.dir, vn, abel: M.abel, ini: `${ano}-01-01`, fim: `${ano}-12-31` });

  console.log("== (a) o aceite guarda o CPF mascarado ==");
  let r = await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: TOKENS.local(),
    corpo: { cargoId: K.sec, posicao: 1, lugar: { tipo: "CONGREGACAO", id: vn }, membroId: M.debora, inicio: hoje } });
  ok(r.status === 201 && Number.isInteger(r.body.termoId), "o dirigente põe a 1ª secretária: o termo nasce pendente", JSON.stringify(r.body));
  const tDebora = r.body.termoId;
  await senhas.gravarSenha(pool, M.debora, "Debora-Senha-439");
  r = await T(TOKENS.pin(M.debora), "POST", "meu", tDebora, { frase: true, senha: "Debora-Senha-439" });
  ok(r.status === 200 && r.body.codigo, "a Débora aceita com a senha dela", JSON.stringify(r.body));
  const codigo = r.body.codigo;
  let linha = await L.um("SELECT Texto, Resumo FROM EstruturaTermos WHERE TermoId = @id", { id: tDebora });
  ok(linha.Texto.includes("CPF nº ***.982.247-**") && !linha.Texto.includes("529.982.247-25") && !linha.Texto.includes(CPF_DEBORA), "o texto guardado leva o CPF mascarado, nunca o inteiro");
  ok(linha.Texto.includes(RUA) && sha(linha.Texto) === linha.Resumo, "o endereço no texto (é dela) e o resumo é o SHA-256 do guardado");
  r = await T(TOKENS.pin(M.debora), "GET", "meu", tDebora);
  ok(r.status === 200 && r.body.termo.parte1[0][1].includes("CPF nº 529.982.247-25"), "a Débora abre o termo aceito: o CPF dela inteiro (do cadastro)", r.body.termo && r.body.termo.parte1[0][1]);
  r = await T(TOKENS.local, "GET", "termo", tDebora);
  ok(r.status === 200 && !JSON.stringify(r.body).includes("529.982.247-25"), "quem a pôs no cargo nunca vê o CPF inteiro", r.status);
  r = await QR(codigo);
  ok(r.status === 200 && r.body.situacao === "VALENDO", "a página do QR: valendo", r.body && r.body.situacao);

  console.log("== (b) Meus dados traz os cargos e os termos ==");
  r = await MEUS(M.debora, M.debora);
  const cargos = r.body && r.body.estrutura && r.body.estrutura.cargos;
  ok(r.status === 200 && Array.isArray(cargos) && cargos.length === 1, "a Débora recebe o bloco da Estrutura com o cargo dela", JSON.stringify(r.body && r.body.estrutura).slice(0, 300));
  ok(cargos[0].cargo === "1º secretário" && cargos[0].lugar === VN && cargos[0].termo && cargos[0].termo.codigo === codigo,
    "o cargo, o lugar e o termo (o código do QR)", JSON.stringify(cargos[0]).slice(0, 300));
  ok(cargos[0].termo.texto.includes("***.982.247-**") && cargos[0].termo.aceitoComo === "PESSOA" && cargos[0].termo.resumo === linha.Resumo, "com o texto aceito e o resumo");
  ok(!/PostoPor|MotivoDoAcesso|Abel/.test(JSON.stringify(r.body.estrutura)), "sem o que outra pessoa fez ou escreveu");
  r = await MEUS(M.debora, M.abel);
  ok(r.status === 403, "a matrícula de outra pessoa: 403", r.status);
  r = await MEUS(M.beto, M.beto);
  ok(r.status === 200 && JSON.stringify(r.body.estrutura) === JSON.stringify({ cargos: [] }), "quem nunca teve cargo: a lista vazia");

  console.log("== (c) a exclusão LGPD tira o CPF e o endereço do termo ==");
  const sol = (await q("INSERT INTO SolicitacoesTitularLGPD (MembroId, Tipo, Status) VALUES (@m, 'EXCLUSAO', 'PENDENTE'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { m: M.debora }))[0].id;
  r = await chamarRota("ExecutarExclusaoLGPD/index.js", { metodo: "POST", binding: { id: String(sol) }, token: TOKENS.dpo(), corpo: {} });
  ok(r.status === 200 && r.body.sucesso, "a exclusão LGPD executa", JSON.stringify(r.body));
  linha = await L.um("SELECT Texto, Resumo FROM EstruturaTermos WHERE TermoId = @id", { id: tDebora });
  ok(!/982|Rua Onze/.test(linha.Texto) && linha.Texto.includes("CPF nº eliminado a pedido do titular (LGPD), residente em endereço eliminado a pedido do titular (LGPD)."),
    "o texto guardado ficou sem o CPF e sem o endereço", linha.Texto.split("\n")[2]);
  ok(linha.Texto.includes("PARTE 2 DE 3") && sha(linha.Texto) === linha.Resumo && regras.partesDoTexto(linha.Texto) !== null, "o resto do texto fica, e o resumo é o do texto novo");
  ok((await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId = @m AND Cpf IS NULL AND Endereco IS NULL", { m: M.debora })) === 1, "e o cadastro ficou sem o CPF e o endereço");
  r = await QR(codigo);
  ok(r.status === 200 && r.body.situacao === "VALENDO", "a página do QR continua dizendo que vale (não acusa \"não confere\")", r.body && r.body.situacao);
  r = await T(TOKENS.pin(M.debora), "GET", "meu", tDebora);
  ok(r.status === 200 && r.body.termo.parte1[0][1].includes("CPF nº eliminado a pedido do titular"), "o termo dela mostra a qualificação sem os dados");
  const trilha = await q("SELECT DadosDepois FROM AuditLog WHERE Tabela = N'EstruturaTermos' AND RegistroId = @m AND Acao LIKE N'Exclusão LGPD%'", { m: M.debora });
  ok(trilha.length === 1 && trilha[0].DadosDepois === JSON.stringify({ termos: 1, motivo: "EXCLUSAO_LGPD" }), "a trilha leva só quantos termos", JSON.stringify(trilha));

  console.log("== (d) a guarda de 5 anos ==");
  // a Sueli foi tesoureira em 2020 (acabou há mais de 5 anos: guardado até 2025) e em 2021 (guardado até 2026: ainda fica)
  const antigo = async (anoDoMandato, cod) => {
    const id = (await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) OUTPUT INSERTED.MandatoId AS id
                         VALUES (@t, 2, N'CONGREGACAO', @vn, @s, @ini, @fim)`, { t: K.tes, vn, s: M.sueli, ini: `${anoDoMandato}-02-01`, fim: `${anoDoMandato}-12-31` }))[0].id;
    const texto = `TERMO ANTIGO ${anoDoMandato}\nCPF nº ***.111.222-**, residente em Rua Velha, 1. FUNÇÃO: 2º Tesoureiro.`;
    const termoId = (await q(`INSERT INTO EstruturaTermos (MandatoId, Ano, Codigo, AceitoEm, AceitoComo, Texto, Resumo) OUTPUT INSERTED.TermoId AS id
                              VALUES (@m, @a, @c, @em, N'PESSOA', @tx, @res)`, { m: id, a: anoDoMandato, c: cod, em: `${anoDoMandato}-02-02`, tx: texto, res: sha(texto) }))[0].id;
    return { mandatoId: id, termoId };
  };
  const velho = await antigo(ano - 6, "E39-VVV-222");
  const quase = await antigo(ano - 5, "E39-QQQ-333");
  ok((await QR("E39-VVV-222")).body.situacao === "ENCERRADO", "antes da rotina: o termo de 6 anos atrás ainda está lá (encerrado)");
  const ROTINA = () => chamarRota("EstruturaRotina/index.js", { metodo: "POST", headers: { "x-cron-secret": process.env.CRON_SECRET } });
  r = await ROTINA();
  ok(r.body && r.body.termos && r.body.termos.falhas === 0 && r.body.termos.apagados >= 1, "a rotina das 7h roda o passo da guarda, sem falha", JSON.stringify(r.body && r.body.termos));
  ok((await escalar("SELECT COUNT(*) FROM EstruturaTermos WHERE TermoId = @id", { id: velho.termoId })) === 0, `o termo de ${ano - 6} (guardado até ${ano - 1}) se apagou`);
  ok((await escalar("SELECT COUNT(*) FROM EstruturaTermos WHERE TermoId = @id", { id: quase.termoId })) === 1, `o de ${ano - 5} (guardado até ${ano}) fica`);
  ok((await escalar("SELECT COUNT(*) FROM EstruturaTermos WHERE TermoId = @id", { id: tDebora })) === 1, "o termo de agora fica");
  ok((await escalar("SELECT COUNT(*) FROM EstruturaMandatos WHERE MandatoId IN (@a, @b)", { a: velho.mandatoId, b: quase.mandatoId })) === 2, "os mandatos ficam (o histórico dos cargos)");
  const reg = await L.um("SELECT UsuarioId, DadosDepois FROM AuditLog WHERE Tabela = N'EstruturaTermos' AND RegistroId = @id AND Acao = N'TERMO_APAGADO_GUARDA'", { id: velho.termoId });
  const esperado = { protocolo: `TP-${ano - 6}-${String(velho.termoId).padStart(5, "0")}`, mandatoId: velho.mandatoId, ano: ano - 6, guardaAnos: 5 };
  ok(reg && reg.UsuarioId === null && reg.DadosDepois === JSON.stringify(esperado), "a trilha guarda que o termo existiu (o protocolo, o mandato e o ano; nada da pessoa)", reg && reg.DadosDepois);
  r = await QR("E39-VVV-222");
  ok(r.status === 404 || (r.body && r.body.sucesso === false), "o QR do termo apagado não acha nada", r.status);
  r = await ROTINA();
  ok(r.body.termos.falhas === 0 && r.body.termos.apagados === 0, "rodar de novo não apaga mais nada", JSON.stringify(r.body.termos));

  console.log("== (e) o deploy seguinte: a 402 não recria o termo apagado ==");
  // o deploy roda todas as migrações a cada vez, e a 402 dá o termo pendente ao mandato que não tem (a reconferência de 16/12, M-1). O 2º secretário do
  // ano passado (ainda na guarda) sem termo ganha o dele; o mandato de 6 anos atrás, cujo termo a guarda apagou, não ganha outro.
  const semTermo = (await q(`INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim) OUTPUT INSERTED.MandatoId AS id
                             VALUES (@s, 2, N'CONGREGACAO', @vn, @b, @ini, @fim)`, { s: K.sec, vn, b: M.beto, ini: `${ano - 1}-02-01`, fim: `${ano - 1}-12-31` }))[0].id;
  const pasta = path.join(L.API, "..", "sql", "migrations");
  const a402 = require("fs").readFileSync(path.join(pasta, require("fs").readdirSync(pasta).find((n) => n.startsWith("402_"))), "utf8");
  for (const lote of a402.split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
  ok((await escalar("SELECT COUNT(*) FROM EstruturaTermos WHERE MandatoId = @m", { m: semTermo })) === 1, "a 402 de novo dá o termo pendente ao mandato na guarda que não tinha");
  ok((await escalar("SELECT COUNT(*) FROM EstruturaTermos WHERE MandatoId = @m", { m: velho.mandatoId })) === 0, "e não recria o termo que a guarda apagou");
  r = await ROTINA();
  const linhas = await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'EstruturaTermos' AND Acao = N'TERMO_APAGADO_GUARDA' AND DadosDepois LIKE @p`,
    { p: `%"mandatoId":${velho.mandatoId},%` });
  ok(r.body.termos.falhas === 0 && r.body.termos.apagados === 0 && linhas === 1, "a rotina seguinte não apaga nada e a trilha não ganha uma 2ª linha", `${JSON.stringify(r.body.termos)} · ${linhas}`);
}

principal().then(() => L.fim("e2e-439 (a Estrutura: o termo de posse e a LGPD)")).catch((e) => { console.log("ERRO:", e && e.stack); L.shimEncerrar(); process.exitCode = 1; });
