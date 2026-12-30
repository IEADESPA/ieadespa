// e2e-500b-geral-chave.js — a issue #320, contra o SQL Server de verdade: A SENHA CERTA SEMPRE ENTRA, em todo cargo, e a chave do aparelho (a vD.4) é só um
// atalho para não digitar a senha. (Até 28/12/2026 este roteiro provava o contrário: a Geral e o Conselho Fiscal só entravam com a senha E a chave, a #92.)
//   1. cada papel de nível GLOBAL do catálogo e dois papéis novos: sem chave nenhuma e com a chave feita NOUTRO aparelho, a senha abre a sessão;
//   2. o Conselho Fiscal (congregação, área e por delegação), o cargo da Geral posto pela Estrutura, os cargos locais e o membro: o mesmo;
//   3. as outras portas: a provisória ("crie a sua senha"), o aparelho lembrado de antes do cargo; e a etapa antiga da chave, aposentada (410);
//   4. a confirmação dos atos sensíveis: continua existindo (428) e aceita a senha OU a chave, também na Geral; a senha errada na confirmação conta nas 5
//      tentativas da pessoa e tranca, e a tranca vale também para a entrada;
//   5. o aviso do aparelho novo no sino: quando sai, quando não sai, o que diz, quem o tira de vez, e a entrada que segue quando ele falha;
//   6. quem está com a sessão aberta desde a versão de antes continua, sem entrar de novo.
// Monta o próprio cenário sobre a base cenario-509 (`bash rodar.sh preparar-509`, depois `BASE=cenario-509 bash rodar.sh roteiro e2e-500b-geral-chave.js`).
// Dados de mentira: "Pessoa ... E2E500B", na faixa de matrícula 5.050.000.
process.env.AUTH_SECRET = "segredo-do-roteiro-da-chave-da-geral-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, obterPool } = L;
const { chamarRota } = require("./lib-afm");
const { novaChave, ORIGEM } = require("./lib-chave");
const { hojeBrasilia } = require(L.path.join(L.API, "shared/dataBrasilia.js"));

const BASE_ID = 5050000;
const NOME_SEDE = "Sede Chave E2E500B";
const SENHA = { geral: "Castanheira-da-Geral-na-chuva", nova: "Igarapé de águas claras", criada: "Mangueira carregada no quintal" };
const NOTEBOOK = "0b8f2c1e-4a77-4e0b-9d3a-1f5a6c7d8e90", CELULAR = "7c1d9a42-0e5b-4f36-8a21-b4c3d2e1f0a9";
const UA = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0" };
const UA_CEL = { "user-agent": "Mozilla/5.0 (Linux; Android 15; Pixel) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36" };
const resumo = (r) => `${r && r.status} ${JSON.stringify((r && r.body) || {}).slice(0, 200)}`;
let ipSeq = 0;
const ip = () => ({ "x-forwarded-for": `177.70.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}` });   // cada chamada com a sua conexão: o roteiro não esbarra no freio por origem

const H = (extra = {}) => ({ ...ip(), ...UA, origin: ORIGEM, ...extra });
const entrar = (matricula, senha, corpo = {}, headers = {}) => chamarRota("AuthEntrar/index.js", { metodo: "POST", corpo: { matricula, senha, ...corpo }, headers: H(headers) });
const criarSenha = (bilhete, senha, corpo = {}) => chamarRota("AuthCriarSenha/index.js", { metodo: "POST", corpo: { bilhete, senha, ...corpo }, headers: H() });
const renovar = (cookie, corpo = {}) => chamarRota("AuthRenovar/index.js", { metodo: "POST", corpo, headers: H(cookie ? { cookie } : {}) });
const chaves = (token, acao, corpo = {}) => chamarRota("ChavesAcesso/index.js", { metodo: acao ? "POST" : "GET", binding: { acao }, token, corpo, headers: H() });
const cookieDe = (r) => { const c = r && r.headers && r.headers["Set-Cookie"]; return c ? String(c).split(";")[0] : null; };
const sessaoDe = (r) => (r && r.body && r.body.token && L.auth.getSessao(r.body.token)) || {};
const entrou = (r) => r.status === 200 && r.body.sucesso === true && typeof r.body.token === "string" && r.body.segundoFator === undefined && r.body.bilhete === undefined
  && (sessaoDe(r).via === "MEMBRO" || sessaoDe(r).fator.via === "SENHA");   // (a sessão de membro não faz ato sensível: sem o carimbo)
const sino = (token, metodo = "GET", recurso, corpo = {}) => chamarRota("Notificacoes/index.js", { metodo, binding: { recurso }, token, corpo });
const avisos = (id) => q("SELECT Titulo, Mensagem FROM Notificacoes WHERE DestinatarioMembroId = @m AND RegraChave = N'APARELHO_NOVO' ORDER BY NotificacaoId", { m: id });

async function principal() {
  const pool = await obterPool();
  const senhaPessoa = require(L.path.join(L.API, "shared/senhaPessoa.js"));
  const { TERMOS } = require(L.path.join(L.API, "shared/termos.js"));

  console.log("== o cenário ==");
  ok(Number(await escalar("SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.SessoesAtivas') AND name = N'AparelhoId'")) === 1
    && Number(await escalar("SELECT COUNT(*) FROM NotificacaoRegras WHERE Chave = N'APARELHO_NOVO'")) === 1, "a base tem a migração 509 (o número do aparelho e a regra do aviso)");
  await L.aplicarMigracao(509); await L.aplicarMigracao(509);
  ok(Number(await escalar("SELECT COUNT(*) FROM NotificacaoRegras WHERE Chave = N'APARELHO_NOVO'")) === 1, "a 509 roda de novo, duas vezes, e não repete a regra");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Chave E2E500B'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const sede = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: NOME_SEDE, a: area }))[0].id;
  let proxima = BASE_ID;
  const pessoa = async (rotulo) => {
    const id = ++proxima;
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, DataAdmissao, Sexo, EstadoCivil, Email)
      VALUES (@id, @n, @c, 'ATIVO', 'EM_COMUNHAO', '1979-08-21', '2008-02-10', 'M', 'CASADO', NULL)`, { id, n: `Pessoa ${rotulo} E2E500B`, c: sede });
    for (const [tipo, t] of Object.entries(TERMOS)) await q("INSERT INTO TermosAssinados (MembroId, TipoTermo, VersaoTermo) VALUES (@m, @t, @v)", { m: id, t: tipo, v: t.versao });
    return id;
  };
  const papel = (nome, nivel, permissoes) => escalar("INSERT INTO Papeis (Nome, Nivel, Permissoes) OUTPUT INSERTED.PapelId VALUES (@n, @v, @p)", { n: nome, v: nivel, p: permissoes });
  const cargo = (m, p, tipo, escopo) => escalar("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, SenhaHash) OUTPUT INSERTED.LiderancaId VALUES (@m, @p, @t, @e, NULL)",
    { m, p, t: tipo, e: escopo });
  const comSenha = async (rotulo, senha = SENHA.nova) => { const id = await pessoa(rotulo); await senhaPessoa.gravarSenha(pool, id, senha); return id; };
  const comCargo = async (rotulo, papelId, tipo, escopo, senha) => { const id = await comSenha(rotulo, senha); await cargo(id, papelId, tipo, escopo); return id; };
  // a chave de verdade, cadastrada por ele noutro aparelho: `usar` assina como aquele aparelho, que aqui não está
  const cadastrarChave = async (token) => {
    const chave = novaChave();
    const o = await chaves(token, "registrar/opcoes");
    const r = await chaves(token, "registrar", { resposta: chave.cadastrar(o.body.opcoes), apelido: "Celular de casa" });
    return { chave, r };
  };

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 1. cada papel da Geral: a senha entra, com ou sem chave noutro aparelho ==");
  const doCatalogo = await q("SELECT PapelId, Nome FROM Papeis WHERE Nivel = 'GLOBAL' ORDER BY PapelId");
  ok(["Presidente", "Secretário Geral"].every((n) => doCatalogo.some((p) => p.Nome === n)) && doCatalogo.length >= 5, "o catálogo tem os papéis da Geral", doCatalogo.map((p) => p.Nome).join(" · "));
  const novos = [{ PapelId: await papel("Conselheiro Fiscal da Geral E2E500B", "GLOBAL", "conselho_fiscal"), Nome: "Conselheiro Fiscal da Geral (papel novo)" },
    { PapelId: await papel("Assessor da Geral E2E500B", "GLOBAL", "relatorios,financeiro"), Nome: "Assessor da Geral (papel novo)" }];
  const gerais = [];
  for (const p of [...doCatalogo, ...novos]) {
    const id = await comCargo(`geral ${p.PapelId}`, p.PapelId, "GLOBAL", null, SENHA.geral);
    const sem = await entrar(id, SENHA.geral, { aparelho: NOTEBOOK });
    const comChave = sessaoDe(sem).membroId ? await cadastrarChave(sem.body.token) : null;
    const com = await entrar(id, SENHA.geral, { aparelho: NOTEBOOK });
    const semOrigem = await entrar(id, SENHA.geral, { aparelho: NOTEBOOK }, { origin: undefined });
    const errada = await entrar(id, "nao-e-esta-senha", { aparelho: NOTEBOOK });
    const temPermissao = sessaoDe(sem).permissoes && sessaoDe(sem).permissoes.length > 0;
    gerais.push({ id, papel: p.Nome, token: com.body.token, chave: comChave && comChave.chave });
    // o papel que não dá permissão nenhuma (só a cadeira) entra como membro e não cadastra chave
    ok(entrou(sem) && entrou(com) && entrou(semOrigem) && !errada.body.token && (temPermissao ? comChave.r.status < 300 && Number(await escalar("SELECT COUNT(*) FROM ChavesAcesso WHERE MembroId = @m AND Ativa = 1", { m: id })) === 1 : true),
      `${p.Nome}: a senha entra sem chave e com a chave feita noutro aparelho; a senha errada, não`, `${resumo(sem)} | ${resumo(com)} | ${comChave && resumo(comChave.r)}`);
  }

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 2. o Conselho Fiscal, a Estrutura, a delegação, a congregação e o membro ==");
  const pConsLocal = await papel("Conselheiro da Congregação E2E500B", "CONGREGACAO", "reunioes,conselho_fiscal");
  const pConsArea = await papel("Conselheiro da Área E2E500B", "AREA", "conselho_fiscal");
  const pDir = await papel("Dirigente E2E500B", "CONGREGACAO", "reunioes");
  const consLocal = await comCargo("conselho local", pConsLocal, "CONGREGACAO", sede);
  const consArea = await comCargo("conselho da área", pConsArea, "AREA", area);
  const dirigente = await comCargo("dirigente", pDir, "CONGREGACAO", sede);
  const membro = await comSenha("só membro");
  const permissoes = (r) => ((sessaoDe(r).concessoes || []).flatMap((c) => c.permissoes)).concat(sessaoDe(r).permissoes || []);
  for (const [rotulo, id, espera] of [["o Conselho Fiscal da congregação", consLocal, "conselho_fiscal"], ["o Conselho Fiscal da área", consArea, "conselho_fiscal"], ["o dirigente", dirigente, "reunioes"], ["o membro", membro, null]]) {
    const r = await entrar(id, SENHA.nova, { aparelho: NOTEBOOK });
    ok(entrou(r) && (espera ? permissoes(r).includes(espera) : !permissoes(r).filter(Boolean).length), `${rotulo} entra com a senha`, `${resumo(r)} ${permissoes(r)}`);
  }
  const lid = await escalar("SELECT LiderancaId FROM Lideranca WHERE MembroId = @m", { m: consLocal });
  const hoje = hojeBrasilia();
  await q(`INSERT INTO DelegacoesAcesso (LiderancaId, DeleganteMembroId, DelegadoMembroId, DataInicio, DataFim, Motivo)
    VALUES (@l, @g, @d, @i, DATEADD(DAY, 10, CAST(@i AS DATE)), N'Viagem do conselheiro (de mentira)')`, { l: lid, g: consLocal, d: dirigente, i: hoje });
  const eDeleg = await entrar(dirigente, SENHA.nova, { aparelho: NOTEBOOK });
  ok(entrou(eDeleg) && permissoes(eDeleg).includes("conselho_fiscal"), "o dirigente que recebeu o Conselho Fiscal por delegação entra com a senha", `${resumo(eDeleg)} ${permissoes(eDeleg)}`);
  // o cargo da Geral posto pela Estrutura (sem linha em Permissões): o mandato confirmado
  const daEstrutura = await comSenha("tesoureiro pela Estrutura");
  const adm = gerais.find((g) => g.papel === "Presidente");
  await q("UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > @h THEN Inicio ELSE @h END, Motivo = N'SAIDA_DO_ROL' WHERE EscopoTipo = N'GLOBAL' AND EncerradoEm IS NULL", { h: hoje });
  const posse = await chamarRota("Estrutura/index.js", { metodo: "POST", binding: { acao: "mandatos" }, token: L.GERAL(adm.id, ["estrutura", "permissoes", "pessoas"]), headers: H(),
    corpo: { cargoId: await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'GERAL' AND Nome = N'Tesoureiro Geral' AND Ativo = 1"), posicao: 1, lugar: { tipo: "GLOBAL", id: null }, membroId: daEstrutura, inicio: hoje } });
  const eEstrutura = await entrar(daEstrutura, SENHA.nova, { aparelho: NOTEBOOK });
  ok(posse.status === 201 && entrou(eEstrutura) && permissoes(eEstrutura).includes("financeiro") && (sessaoDe(eEstrutura).concessoes || []).some((c) => c.origem === "CARGO"),
    "o Tesoureiro Geral posto pela Estrutura entra com a senha, com o acesso do cargo", `${resumo(posse)} | ${resumo(eEstrutura)}`);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 3. as outras portas ==");
  const quemDa = gerais.find((g) => g.papel === "Secretário Geral");
  const provisoria = senhaPessoa.gerarProvisoria();
  await senhaPessoa.gravarSenha(pool, adm.id, senhaPessoa.formaDaProvisoria(provisoria), { provisoriaPor: quemDa.id });
  const p4 = await entrar(adm.id, provisoria);
  const c4 = p4.body.bilhete ? await criarSenha(p4.body.bilhete, SENHA.criada, { aparelho: CELULAR }) : { status: 0, body: {} };
  ok(p4.body.criarSenha === "PROVISORIA" && !p4.body.token && entrou(c4) && sessaoDe(c4).nivel === "GLOBAL", "a provisória do Presidente (que tem chave): cria a senha dele e entra", `${resumo(p4)} | ${resumo(c4)}`);
  const lembrada = await comSenha("lembrada antes do cargo");
  const eL = await entrar(lembrada, SENHA.nova, { lembrar: true, aparelho: CELULAR });
  await cargo(lembrada, novos[1].PapelId, "GLOBAL", null);
  const rL = await renovar(cookieDe(eL), { aparelho: CELULAR });
  ok(rL.status === 200 && sessaoDe(rL).nivel === "GLOBAL" && sessaoDe(rL).fator.via === "NENHUM", "o aparelho lembrado de antes do cargo da Geral abre, sem valer como confirmação", resumo(rL));
  const velhas = [];
  for (const acao of ["chave/opcoes", "chave", "cadastro/opcoes", "cadastro", "codigo", "codigo/enviar"]) {
    velhas.push(await chamarRota("SegundoFator/index.js", { metodo: "POST", binding: { acao }, corpo: { bilhete: "x", resposta: {} }, headers: H() }));
  }
  ok(velhas.every((r) => r.status === 410 && !r.body.token && /senha/i.test(r.body.mensagem)), "a etapa antiga da chave está aposentada (410), com a frase que manda entrar com a senha", velhas.map(resumo).slice(0, 2));

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 4. a confirmação dos atos sensíveis: a senha ou a chave ==");
  const tes = gerais.find((g) => /^Tesoureiro/.test(g.papel) && g.chave) || gerais.find((g) => g.chave);
  const ato = (token) => chaves(token, "registrar/opcoes");   // um ato que passa pela mesma porta (exigirFatorRecente)
  const velho = (id, fator) => L.sessao(id, { via: "SENHA", fator, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] });
  const ONZE_MIN = 11 * 60000;
  for (const [rotulo, fator] of [["o aparelho lembrado", { via: "NENHUM", em: Date.now() }], ["a senha de 11 minutos atrás", { via: "SENHA", em: Date.now() - ONZE_MIN }], ["a chave de 11 minutos atrás", { via: "CHAVE", em: Date.now() - ONZE_MIN }], ["sem confirmação nenhuma", null]]) {
    const r = await ato(velho(tes.id, fator));
    ok(r.status === 428 && r.body.precisaFator === true && r.body.confirmarCom === "SENHA" && !r.body.opcoes, `na Geral, ${rotulo}: a confirmação continua existindo (428)`, resumo(r));
  }
  const parado = velho(tes.id, { via: "NENHUM", em: Date.now() });
  const cSenha = await chaves(parado, "confirmar/senha", { senha: SENHA.geral });
  ok(cSenha.status === 200 && sessaoDe(cSenha).fator.via === "SENHA" && (await ato(cSenha.body.token)).status === 200, "a Geral confirma com a senha, e o ato passa", resumo(cSenha));
  const oChave = await chaves(parado, "confirmar/opcoes");
  const cChave = await chaves(parado, "confirmar", { resposta: tes.chave.usar(oChave.body.opcoes) });
  ok(cChave.status === 200 && sessaoDe(cChave).fator.via === "CHAVE" && (await ato(cChave.body.token)).status === 200, "a Geral confirma com a chave dela, e o ato passa", resumo(cChave));
  const consParado = L.sessao(consArea, { via: "SENHA", fator: null, nivel: "AREA", escopoCongregacoes: [NOME_SEDE], permissoes: ["conselho_fiscal"] });
  ok((await chaves(consParado, "confirmar/senha", { senha: SENHA.nova })).status === 200, "o Conselho Fiscal confirma com a senha, sem ter chave nenhuma");
  const outroCargo = await chaves(consParado, "confirmar/senha", { senha: SENHA.geral });
  ok(outroCargo.status === 403 && !outroCargo.body.token, "a senha de outra pessoa não confirma", resumo(outroCargo));
  const alvo = gerais.find((g) => g.id !== tes.id && g.id !== adm.id && g.id !== quemDa.id && g.chave);
  const alvoParado = velho(alvo.id, null), erros = [];
  await q("DELETE FROM AcessoTentativas WHERE MembroId = @m", { m: alvo.id });
  for (let i = 0; i < 5; i++) erros.push((await chaves(alvoParado, "confirmar/senha", { senha: `chute numero ${i}` })).status);
  const sexta = await chaves(alvoParado, "confirmar/senha", { senha: SENHA.geral }), porta = await entrar(alvo.id, SENHA.geral);
  ok(erros.every((s) => s >= 400) && sexta.status >= 400 && !sexta.body.token && !porta.body.token, "5 senhas erradas na confirmação trancam a pessoa: nem a certa confirma, nem entra pela porta", `${erros} | ${resumo(sexta)} | ${resumo(porta)}`);
  const lixo = [];
  for (const senha of [undefined, null, 5, {}, [], "", "x".repeat(5000), "' OR 1=1 --"]) lixo.push((await chaves(consParado, "confirmar/senha", { senha })).status);
  ok(lixo.every((s) => s >= 400 && s < 500), "o lixo na confirmação: 4xx, nunca 500", lixo);
  await q("DELETE FROM AcessoTentativas WHERE MembroId IN (@a, @b)", { a: consArea, b: alvo.id });

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 5. o aviso do aparelho novo ==");
  const ana = await comCargo("Ana dos avisos", novos[1].PapelId, "GLOBAL", null);
  await entrar(ana, SENHA.nova, { aparelho: NOTEBOOK });
  let a = await avisos(ana);
  ok(a.length === 1 && a[0].Titulo === "A sua conta entrou num aparelho novo" && /\d{2}\/\d{2}\/\d{4}/.test(a[0].Mensagem) && /\d{2}[:h]\d{2}/.test(a[0].Mensagem) && /Windows|Edge|computador/i.test(a[0].Mensagem)
    && !/177\.70/.test(a[0].Mensagem) && !a[0].Mensagem.includes(SENHA.nova), "o aviso diz o dia, a hora e o tipo de aparelho, sem a conexão nem a senha", a);
  await entrar(ana, SENHA.nova, { aparelho: NOTEBOOK }); await entrar(ana, SENHA.nova, { aparelho: NOTEBOOK.toUpperCase() });
  ok((await avisos(ana)).length === 1, "de novo no mesmo aparelho: nenhum aviso novo", await avisos(ana));
  const eCel = await entrar(ana, SENHA.nova, { aparelho: CELULAR, lembrar: true }, UA_CEL);
  a = await avisos(ana);
  ok(a.length === 2 && /Android/.test(a[1].Mensagem), "noutro aparelho: o aviso, com o tipo dele", a);
  await renovar(cookieDe(eCel), { aparelho: CELULAR });
  ok((await avisos(ana)).length === 2, "o aparelho lembrado que abre sozinho não avisa");
  await entrar(ana, "senha errada mesmo", { aparelho: "11111111-2222-4333-8444-555555555555" });
  ok((await avisos(ana)).length === 2, "a senha errada não gera aviso (ninguém enche o sino dos outros)");
  let antes = 2;
  for (const [rotulo, corpo] of [["sem o número do aparelho (a tela de antes)", {}], ["um número torto", { aparelho: "'; DROP TABLE SessoesAtivas --" }], ["um objeto no lugar", { aparelho: { a: 1 } }]]) {
    const r = await entrar(ana, SENHA.nova, corpo); const n = (await avisos(ana)).length;
    ok(entrou(r) && n === antes + 1, `${rotulo}: entra, e a pessoa é avisada`, `${resumo(r)} ${n}`); antes = n;
  }
  const lembradoAntigo = await comSenha("lembrada de antes da versão");
  const eAnt = await entrar(lembradoAntigo, SENHA.nova, { lembrar: true });
  await q("UPDATE SessoesAtivas SET AparelhoId = NULL WHERE MembroId = @m; DELETE FROM Notificacoes WHERE DestinatarioMembroId = @m", { m: lembradoAntigo });
  await renovar(cookieDe(eAnt), { aparelho: NOTEBOOK });
  await entrar(lembradoAntigo, SENHA.nova, { aparelho: NOTEBOOK });
  ok((await avisos(lembradoAntigo)).length === 0, "o aparelho lembrado de antes fica conhecido ao abrir: a senha nele não avisa");
  const beto = await comSenha("Beto no aparelho da Ana");
  await entrar(beto, SENHA.nova, { aparelho: NOTEBOOK });
  ok((await avisos(beto)).length === 1, "outra pessoa no mesmo aparelho recebe o aviso dela (o conhecido é por pessoa)");
  // quem tira o aviso de vez: um aparelho que a pessoa já usava antes dele
  const caio = await comSenha("Caio do sino"), IGREJA = "3f2a1b0c-9d8e-4c7b-a6f5-e4d3c2b1a090";
  const eCasa = await entrar(caio, SENHA.nova, { aparelho: NOTEBOOK });
  await q("UPDATE SessoesAtivas SET CriadoEm = DATEADD(HOUR, -3, CriadoEm) WHERE MembroId = @m; DELETE FROM Notificacoes WHERE DestinatarioMembroId = @m", { m: caio });
  const eNovo = await entrar(caio, SENHA.nova, { aparelho: CELULAR }, UA_CEL);
  const doCaio = async () => (await q("SELECT NotificacaoId AS id, Lida AS lida, Arquivada AS arquivada FROM Notificacoes WHERE DestinatarioMembroId = @m AND RegraChave = N'APARELHO_NOVO' ORDER BY NotificacaoId", { m: caio }))
    .map((n) => ({ id: n.id, solto: !n.lida && !n.arquivada }));
  const noSino = async (token) => { const l = (await sino(token)).body; return { ids: l.map((n) => n.notificacaoId), abertos: l.filter((n) => !n.lida).map((n) => n.notificacaoId), conta: (await sino(token, "GET", "contagem")).body.naoLidas }; };
  const [n1] = await doCaio();
  const antesDeVer = await noSino(eNovo.body.token);
  ok(antesDeVer.conta === 1 && antesDeVer.abertos.includes(n1.id), "o aviso aparece também no aparelho que entrou", antesDeVer);
  const rTodas = await sino(eNovo.body.token, "PUT", "marcar-todas-lidas"), depoisDeTodas = await noSino(eNovo.body.token);
  ok(rTodas.status === 200 && depoisDeTodas.conta === 0 && depoisDeTodas.ids.includes(n1.id), "nele, 'marcar todas' limpa o sino dele", depoisDeTodas);
  const rArq = await sino(eNovo.body.token, "PUT", String(n1.id), { acao: "ARQUIVAR" }), depoisDeArquivar = await noSino(eNovo.body.token);
  const eOutra = await entrar(caio, SENHA.nova, { aparelho: CELULAR }, UA_CEL), outraEntrada = await noSino(eOutra.body.token);
  ok(rArq.status === 200 && /neste aparelho/.test(rArq.body.mensagem) && !depoisDeArquivar.ids.length && !outraEntrada.ids.length && outraEntrada.conta === 0, "e o arquivado sai da lista dele, também na entrada seguinte", { rArq: rArq.body, depoisDeArquivar, outraEntrada });
  const eIgreja = await entrar(caio, SENHA.nova, { aparelho: IGREJA });   // um terceiro aparelho, mais novo que o aviso
  await sino(eIgreja.body.token, "PUT", String(n1.id), { acao: "LER" }); await sino(eIgreja.body.token, "PUT", String(n1.id), { acao: "ARQUIVAR" }); await sino(eIgreja.body.token, "PUT", "marcar-todas-lidas");
  const eSemNumero = await entrar(caio, SENHA.nova);   // e a tela de antes, sem o número
  await sino(eSemNumero.body.token, "PUT", String(n1.id), { acao: "ARQUIVAR" });
  const emCasa = await noSino(eCasa.body.token);
  ok((await doCaio()).find((n) => n.id === n1.id).solto && emCasa.abertos.includes(n1.id) && emCasa.conta === 3, "no aparelho que a pessoa já usava, o aviso continua aberto e contado", emCasa);
  const rCasa = await sino(eCasa.body.token, "PUT", String(n1.id), { acao: "ARQUIVAR" });
  await sino(eCasa.body.token, "PUT", "marcar-todas-lidas");
  const fimEmCasa = await noSino(eCasa.body.token);
  ok(rCasa.status === 200 && (await doCaio()).every((n) => !n.solto) && fimEmCasa.conta === 0 && !fimEmCasa.ids.includes(n1.id), "e dele o aviso sai de vez: arquivar e 'marcar todas'", fimEmCasa);
  const alheio = await sino(eCasa.body.token, "PUT", String((await escalar("SELECT TOP 1 NotificacaoId FROM Notificacoes WHERE DestinatarioMembroId = @m", { m: beto }))), { acao: "ARQUIVAR" });
  ok(alheio.status === 404, "o aviso de outra pessoa: a mesma recusa de sempre", resumo(alheio));
  // duas entradas juntas no mesmo aparelho novo: as duas sessões já têm o número quando cada uma pergunta "já entrou aqui?"
  const { avisarSeNovo } = require(L.path.join(L.API, "shared/aparelhoNovo.js"));
  const dora = await comSenha("Dora duas vezes");
  const juntas = await q(`INSERT INTO SessoesAtivas (MembroId, AparelhoId, CriadoEm) OUTPUT INSERTED.SessaoId AS sid VALUES (@m, @a, DATEADD(MILLISECOND, -40, SYSUTCDATETIME()));
    INSERT INTO SessoesAtivas (MembroId, AparelhoId) OUTPUT INSERTED.SessaoId AS sid VALUES (@m, @a)`, { m: dora, a: IGREJA });
  const duas = juntas.length === 2 ? juntas : await q("SELECT SessaoId AS sid FROM SessoesAtivas WHERE MembroId = @m ORDER BY CriadoEm", { m: dora });
  for (const { sid } of duas) await avisarSeNovo(pool, { headers: UA, body: { aparelho: IGREJA } }, L.sessao(dora, { via: "MEMBRO", sid }));
  ok(duas.length === 2 && (await avisos(dora)).length === 1, "duas entradas juntas no mesmo aparelho novo: a primeira avisa", await avisos(dora));
  // o motor quebrado: a entrada segue
  await q("EXEC sp_rename 'dbo.NotificacaoRegras', 'NotificacaoRegras_fora'");
  const calado = console.error; console.error = () => {};
  const t0 = Date.now(), semMotor = await entrar(ana, SENHA.nova, {}), gasto = Date.now() - t0;
  console.error = calado;
  await q("EXEC sp_rename 'dbo.NotificacaoRegras_fora', 'NotificacaoRegras'");
  ok(entrou(semMotor), `o aviso que falha não impede a entrada (${gasto} ms)`, resumo(semMotor));
  await q("EXEC sp_rename 'dbo.SessoesAtivas.AparelhoId', 'AparelhoId_fora', 'COLUMN'");
  console.error = () => {};
  const semColuna = await entrar(ana, SENHA.nova, { aparelho: NOTEBOOK }), lembSemColuna = await renovar(cookieDe(eCel), { aparelho: CELULAR });
  console.error = calado;
  await q("EXEC sp_rename 'dbo.SessoesAtivas.AparelhoId_fora', 'AparelhoId', 'COLUMN'");
  ok(entrou(semColuna) && lembSemColuna.status === 200 && sessaoDe(lembSemColuna).membroId === ana, "sem a migração 509 (o servidor na frente do banco), a senha entra e o aparelho lembrado abre", `${resumo(semColuna)} | ${resumo(lembSemColuna)}`);

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 6. quem está com a sessão aberta continua ==");
  // a sessão como a versão de antes gravava: a entrada com a senha E a chave (fator CHAVE), o aparelho lembrado com a chave, sem o número do aparelho
  const lembrado = require(L.path.join(L.API, "shared/aparelhoLembrado.js"));
  const deAntes = gerais.find((g) => g.papel === "Secretário Geral"), segredo = lembrado.novoSegredo();
  const sid = await escalar("INSERT INTO SessoesAtivas (MembroId, DispositivoInfo) OUTPUT INSERTED.SessaoId VALUES (@m, N'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')", { m: deAntes.id });
  await q("UPDATE SessoesAtivas SET AparelhoHash = CONVERT(VARBINARY(32), @h, 2), LembrarAte = DATEADD(DAY, 20, SYSUTCDATETIME()), LembradoComChave = 1, CriadoEm = DATEADD(HOUR, -2, SYSUTCDATETIME()) WHERE SessaoId = @s",
    { h: lembrado.hashDoSegredo(segredo).toString("hex"), s: sid });
  const { sid: _sid, fator: _fator, exp: _exp, ...claims } = sessaoDe({ body: { token: deAntes.token } });
  const tokenDeAntes = L.auth.reassinarSessao({ ...claims, via: "SENHA", fator: { via: "CHAVE", em: Date.now() - 60000 }, sid });
  const nAvisos = (await avisos(deAntes.id)).length;
  const lista = await chaves(tokenDeAntes, ""), confirma = await ato(tokenDeAntes);
  ok(lista.status === 200 && Array.isArray(lista.body.chaves) && confirma.status === 200, "o token dela vale, e a confirmação com a chave de um minuto atrás também", `${resumo(lista)} | ${resumo(confirma)}`);
  const abre = await renovar(`${lembrado.NOME_COOKIE}=${sid}.${segredo}`, { aparelho: IGREJA });
  ok(abre.status === 200 && String(sessaoDe(abre).sid).toLowerCase() === String(sid).toLowerCase() && sessaoDe(abre).nivel === "GLOBAL" && sessaoDe(abre).membroId === deAntes.id,
    "o aparelho lembrado com a chave abre a MESMA sessão, com o cargo da Geral", resumo(abre));
  await entrar(deAntes.id, SENHA.geral, { aparelho: IGREJA });
  ok((await avisos(deAntes.id)).length === nAvisos, "e fica conhecido: a senha nele, depois, não avisa");
}

const NOME = "e2e-500b (a senha sempre entra; a chave é um atalho)";
principal().then(() => fim(NOME)).catch((e) => { console.error("ERRO NO ROTEIRO:", e); ok(false, "o roteiro chegou ao fim sem erro", String(e && e.stack)); fim(NOME); });
