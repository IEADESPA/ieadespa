// e2e-228-avisos-dos-pedidos.js — os avisos dos pedidos de mudança da congregação (#235, decisão dele de 22/12/2026), contra o SQL Server de verdade
// (base cenario-225, a 228 aplicada duas vezes). Só dados de mentira. Prova:
//  - o pedido novo, do culto e do endereço, põe um aviso no sino de cada um que responde na Geral ("estrutura" no nível geral, com escopo de todas), e só deles:
//    não de quem tem o papel da Geral com escopo de uma congregação, do cargo vencido, de quem está sem a permissão nem de quem pediu;
//  - o aviso some do sino de TODOS (também de quem já tinha lido) quando o pedido é aceito, recusado ou atendido pela mudança direta; o de outro pedido, que
//    ainda espera, fica; a recusa que não vale (409) não tira nada;
//  - quem pediu a mudança do culto recebe a resposta, aceita ou recusada com o motivo, uma vez; os outros não;
//  - a resposta que chega enquanto os avisos saem não deixa aviso esquecido; sem a regra no banco (o aviso falha), o pedido e a resposta valem do mesmo jeito.
// (A congregação que fecha com pedido esperando: e2e-412-estrutura-mudancas.js.)
// `BASE=cenario-225 bash rodar.sh roteiro e2e-228-avisos-dos-pedidos.js`
process.env.AUTH_SECRET = "segredo-dos-avisos-da-estrutura-" + "x".repeat(24);
const L = require("./lib");
const VN = "Vila Nova E2E228", OUT = "Outra E2E228";
const M = { ana: 998201, bia: 998202, caio: 998203, davi: 998204, edna: 998205, debora: 998206, lia: 998207 };
const TOKENS = {
  local: () => L.LIDER(M.debora, ["estrutura"], [VN]),
  outra: () => L.LIDER(M.lia, ["estrutura"], [OUT]),
  geral: () => L.GERAL(M.ana, ["estrutura"])
};

async function principal() {
  const { ok, q, escalar, um } = L;
  const { chamarRota } = require("./lib-afm");
  const pool = await L.obterPool();
  await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
  const G = (quem, metodo, acao, id, corpo) => chamarRota("EstruturaAgenda/index.js",
    { metodo, binding: { acao, id: id === undefined ? undefined : String(id) }, token: TOKENS[quem](), corpo });
  const N = (token, metodo, recurso, corpo) => chamarRota("Notificacoes/index.js", { metodo, binding: { recurso }, token, corpo });
  const hoje = L.hojeBr();

  console.log("== a migração 228 (duas vezes) ==");
  for (let i = 0; i < 2; i++) await L.aplicarMigracao(228);
  const regras = await q("SELECT Chave, PermissaoAlvo, CAST(CanalEmail AS INT) AS Email, CAST(CanalPush AS INT) AS Push, CAST(Obrigatoria AS INT) AS Obrig, CAST(Ativa AS INT) AS Ativa FROM NotificacaoRegras WHERE Chave IN (N'ESTRUTURA_PEDIDO_NOVO', N'CULTO_PEDIDO_RESPONDIDO')");
  ok(regras.length === 2 && regras.every((x) => x.PermissaoAlvo === null && x.Email === 0 && x.Push === 1 && x.Obrig === 1 && x.Ativa === 1), "as duas regras, uma de cada, no sino e no celular, sem e-mail", JSON.stringify(regras));

  // ---------- o cenário ----------
  await q(`DELETE FROM EstruturaAgendaPedidos; DELETE FROM EstruturaCultosAcrescentados; DELETE FROM EstruturaAgendaDomingos; DELETE FROM EstruturaAgendaCultos; DELETE FROM EstruturaAgendaVersoes`);
  await q("INSERT INTO Areas (Nome, Ativa) VALUES (N'Área E2E228', 1)");
  await q(`INSERT INTO Congregacoes (Nome, Ativa, AreaId, Numero, Slug, Cidade, Estado) SELECT v.Nome, 1, a.AreaId, v.Numero, v.Slug, N'Parauapebas', N'PA'
    FROM (VALUES (@vn, 9281, N'vila-nova-e2e228'), (@out, 9282, N'outra-e2e228')) v(Nome, Numero, Slug) CROSS JOIN Areas a WHERE a.Nome = N'Área E2E228'`, { vn: VN, out: OUT });
  const vn = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: VN }), out = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: OUT });
  for (const [quem, id] of Object.entries(M)) await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
    VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'F', '1980-01-01', '2010-01-01')`, { id, n: `${quem} E2E228`, c: vn });
  // a Geral de verdade: ana e bia. Fora: caio (o papel da Geral com escopo de uma congregação), davi (o cargo venceu) e edna (a Geral sem "estrutura")
  await q(`INSERT INTO Papeis (Nome, Nivel, Permissoes) VALUES (N'Geral E2E228', N'GLOBAL', N'pessoas,estrutura'), (N'Geral sem Estrutura E2E228', N'GLOBAL', N'pessoas')`);
  const papel = (n) => escalar("SELECT PapelId FROM Papeis WHERE Nome = @n", { n });
  const comE = await papel("Geral E2E228"), semE = await papel("Geral sem Estrutura E2E228");
  const lider = (m, p, tipo, id, ate) => q("INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId, AtivoAte) VALUES (@m, @p, @t, @e, @ate)", { m, p, t: tipo, e: id, ate: ate || null });
  await lider(M.ana, comE, "GLOBAL", null); await lider(M.bia, comE, "GLOBAL", null);
  await lider(M.caio, comE, "CONGREGACAO", vn); await lider(M.davi, comE, "GLOBAL", null, "2026-01-01"); await lider(M.edna, semE, "GLOBAL", null);
  // a agenda padrão, já valendo
  const chaves = [];
  for (const [dia, hora, nome] of [[4, "19:30", "Culto de ensino"], [2, "19:30", "Culto de oração"], [6, "19:30", "Culto de doutrina"]]) {
    chaves.push((await G("geral", "POST", "cultos", undefined, { dia, hora, nome, paraQuem: "TODAS", porDomingo: false })).body.chave);
  }
  ok((await G("geral", "POST", "mandar")).status === 200, "a agenda padrão mandada");
  await q("UPDATE EstruturaAgendaVersoes SET ValeDesde = DATEADD(DAY, -35, CAST(@h AS DATE)) WHERE Estado = N'MANDADA'", { h: hoje });

  // quem do cenário tem o aviso do pedido no sino (sem os arquivados), e em qualquer lugar
  const doPedido = (tabela, id, sino) => q(`SELECT DestinatarioMembroId AS M, Titulo, Mensagem FROM Notificacoes WHERE RegraChave = N'ESTRUTURA_PEDIDO_NOVO' AND ReferenciaTabela = @t
    AND ReferenciaId = @id AND DestinatarioMembroId BETWEEN 998201 AND 998207 ${sino ? "AND Arquivada = 0" : ""} ORDER BY DestinatarioMembroId`, { t: tabela, id });
  const quemVe = async (tabela, id) => (await doPedido(tabela, id, true)).map((x) => x.M).join();
  const esquecidos = (tabela, id) => escalar("SELECT COUNT(*) FROM Notificacoes WHERE RegraChave = N'ESTRUTURA_PEDIDO_NOVO' AND ReferenciaTabela = @t AND ReferenciaId = @id AND Arquivada = 0", { t: tabela, id });
  const resposta = (regra, id) => q("SELECT DestinatarioMembroId AS M, Titulo, Mensagem FROM Notificacoes WHERE RegraChave = @r AND ReferenciaId = @id", { r: regra, id });
  const CULTO = "EstruturaAgendaPedidos", END = "EstruturaEnderecoPedidos", AS_DUAS = `${M.ana},${M.bia}`;
  const pedeCulto = (chave, resto = {}) => G("local", "POST", "pedir", vn, { chave, oQue: "HORA", novaHora: "20:00", motivo: "O turno acaba às 19h E2E228", ...resto });

  console.log("== o pedido do culto ==");
  let r = await pedeCulto(chaves[0]);
  const c1 = r.body.pedidoId;
  ok(r.status === 201 && c1 > 0, "a congregação pede", JSON.stringify(r.body));
  ok(await quemVe(CULTO, c1) === AS_DUAS, "o aviso vai às duas da Geral que respondem; não ao escopo de uma congregação, ao cargo vencido, a quem não tem a permissão nem a quem pediu", await quemVe(CULTO, c1));
  const a1 = (await doPedido(CULTO, c1))[0] || {};
  ok(a1.Titulo === `Pedido de mudança de culto de ${VN}` && /Quinta, 19h30 · Culto de ensino: passar para as 20h\. Responda em Estrutura › Agenda padrão › Pedidos de mudança\./.test(a1.Mensagem), "diz de quem, o quê e onde responder", JSON.stringify(a1));
  ok((await pedeCulto(chaves[0])).status === 409 && (await doPedido(CULTO, c1)).length === 2, "o mesmo pedido de novo: 409, sem outro aviso");
  const c2 = (await pedeCulto(chaves[1])).body.pedidoId;
  const antes = (await N(TOKENS.geral(), "GET", "contagem")).body.naoLidas;
  ok(antes === 2, "o sino da Geral conta os dois", antes);
  await q("UPDATE Notificacoes SET Lida = 1, LidaEm = SYSUTCDATETIME() WHERE RegraChave = N'ESTRUTURA_PEDIDO_NOVO' AND ReferenciaId = @id AND DestinatarioMembroId = @m", { id: c1, m: M.bia });
  ok((await G("local", "POST", "responder", c1, { aceitar: true })).status === 403 && await quemVe(CULTO, c1) === AS_DUAS, "a congregação não responde (403), e o aviso continua");
  r = await G("geral", "POST", "responder", c1, { aceitar: true });
  ok(r.status === 200 && r.body.estado === "ACEITO", "uma da Geral aceita", JSON.stringify(r.body));
  ok(await quemVe(CULTO, c1) === "" && await quemVe(CULTO, c2) === AS_DUAS, "o aviso some para as duas (também para a que já tinha lido); o do outro pedido fica");
  ok((await N(TOKENS.geral(), "GET", "contagem")).body.naoLidas === antes - 1, "o sino desce um");
  let av = await resposta("CULTO_PEDIDO_RESPONDIDO", c1);
  ok(av.length === 1 && av[0].M === M.debora && /foi aceito/.test(av[0].Titulo) && /Quinta, 19h30 · Culto de ensino/.test(av[0].Mensagem), "quem pediu recebe a resposta, e só ela", JSON.stringify(av));
  r = await G("geral", "POST", "responder", c1, { aceitar: false, motivo: "de novo" });
  ok(r.status === 409 && (await resposta("CULTO_PEDIDO_RESPONDIDO", c1)).length === 1, "responder de novo: 409, sem outro aviso");
  ok((await G("geral", "POST", "responder", 99999999, { aceitar: true })).status === 404, "o pedido que não existe: 404");
  r = await G("geral", "POST", "responder", c2, { aceitar: false, motivo: "Já há reunião nessa hora E2E228" });
  av = await resposta("CULTO_PEDIDO_RESPONDIDO", c2);
  ok(r.status === 200 && av.length === 1 && av[0].M === M.debora && /foi recusado/.test(av[0].Titulo) && /Já há reunião nessa hora E2E228/.test(av[0].Mensagem), "a recusa também chega, com o motivo", JSON.stringify(av));
  ok(await quemVe(CULTO, c2) === "", "e o aviso da Geral some");

  console.log("== o pedido do endereço ==");
  await q("INSERT INTO Bairros (Nome, Cidade, UF, Ativo) VALUES (N'Bairro E2E228', N'Parauapebas', N'PA', 1)");
  const bairroId = await escalar("SELECT BairroId FROM Bairros WHERE Nome = N'Bairro E2E228'");
  const novo = { endereco: "Rua Nova, 1", bairroId, cep: null, telefone: null };
  const pedeEnd = async (quem, id, x = {}) => (await G(quem, "POST", "pedir-endereco", id, { ...novo, ...x, motivo: "Mudamos E2E228" })).body.pedidoId;
  const e1 = await pedeEnd("local", vn), e2 = await pedeEnd("outra", out);
  ok(e1 > 0 && e2 > 0 && await quemVe(END, e1) === AS_DUAS && await quemVe(END, e2) === AS_DUAS, "dois pedidos, um aviso de cada para as duas da Geral");
  r = await G("geral", "POST", "responder-endereco", e1, { aceitar: false, motivo: "Confira o número E2E228" });
  ok(r.status === 200 && await quemVe(END, e1) === "" && await quemVe(END, e2) === AS_DUAS, "recusado: some o dele; o da outra congregação fica");
  r = await G("geral", "POST", "endereco", out, novo);
  ok(r.status === 200 && await quemVe(END, e2) === "" && (await resposta("ENDERECO_PEDIDO_RESPONDIDO", e2)).length === 1, "a Geral muda direto o que foi pedido: o aviso some, e quem pediu é avisado", JSON.stringify(r.body));
  const e3 = await pedeEnd("local", vn, { endereco: "Rua Aceita, 3" });
  ok((await G("geral", "POST", "responder-endereco", e3, { aceitar: true })).status === 200 && await quemVe(END, e3) === "", "aceito: some");

  console.log("== quem é da Geral e responde o próprio pedido ==");
  r = await G("geral", "POST", "pedir", vn, { chave: chaves[1], oQue: "HORA", novaHora: "20:00", motivo: "A Geral pede E2E228" });
  const c4 = r.body.pedidoId;
  ok(r.status === 201 && await quemVe(CULTO, c4) === String(M.bia), "ela pede: só a outra da Geral é avisada", await quemVe(CULTO, c4));
  ok((await G("geral", "POST", "responder", c4, { aceitar: true })).status === 200 && await quemVe(CULTO, c4) === "" && (await resposta("CULTO_PEDIDO_RESPONDIDO", c4)).length === 0,
    "ela mesma aceita: o aviso some da outra, e ela não recebe a resposta de si mesma");

  console.log("== a resposta no meio do aviso e a falha do aviso ==");
  const avisos = require(L.path.join(L.API, "shared/estruturaPedidosAvisos"));
  await q("DELETE FROM Notificacoes WHERE RegraChave = N'ESTRUTURA_PEDIDO_NOVO' AND ReferenciaTabela = @t AND ReferenciaId = @id", { t: END, id: e3 });
  await avisos.pedidoNovo(pool, { membroId: M.debora }, { tabela: END, pedidoId: e3, congNome: VN, oQue: "x" });
  ok(await esquecidos(END, e3) === 0 && (await doPedido(END, e3)).length === 2, "os avisos que saem depois da resposta não ficam no sino");
  await q("DELETE FROM Notificacoes WHERE RegraChave IN (N'ESTRUTURA_PEDIDO_NOVO', N'CULTO_PEDIDO_RESPONDIDO'); DELETE FROM NotificacaoRegras WHERE Chave IN (N'ESTRUTURA_PEDIDO_NOVO', N'CULTO_PEDIDO_RESPONDIDO')");
  r = await pedeCulto(chaves[2]);
  const c3 = r.body.pedidoId;
  ok(r.status === 201 && (await G("geral", "POST", "responder", c3, { aceitar: true })).body.estado === "ACEITO" && (await um("SELECT Estado FROM EstruturaAgendaPedidos WHERE PedidoId = @id", { id: c3 })).Estado === "ACEITO",
    "o aviso falhando (sem a regra), o pedido e a resposta valem do mesmo jeito", JSON.stringify(r.body));
}
principal().catch((e) => { L.ok(false, "o roteiro parou no meio", e && e.stack); }).finally(() => L.fim("e2e-228 (os avisos dos pedidos de mudança)"));
