// e2e-106-saida-do-membro.js — a saída do rol pelo próprio membro, com a carta nova (FASE 10, Membros, missão B, fatia 1; rodadas 29 e 31), contra o SQL
// Server de verdade. Só dados de mentira. Prova a função única da saída (shared/saidaRol.js), numa transação:
//  - a prévia: os filhos menores que podem sair junto (o vínculo PAI_FILHO, ATIVO, menos de 18 anos no dia, sem saída aberta) e o cônjuge adulto;
//  - as recusas que não gravam nada: o destino que não é cidade e estado, o "filho" que não é da lista, a situação que a carta não conhece;
//  - a saída: uma linha na SaidasDoRol por pessoa (o filho ligado à de quem pediu), a impressão que confere, o protocolo e o código, DESLIGADO com a data e
//    a causa, a vacância (o cargo, a função), a carta antiga de mudança cancelada, as sessões caídas; os contatos ficam (o apagamento é aos 30 dias);
//  - a chegada do congregado é a apresentação (decisão de 02/12): a do pai ou da mãe, o mesmo nascimento e o mesmo nome sem acento;
//  - a segunda saída da mesma pessoa: "já saiu", sem linha nova; quem está em arrolamento sai (D1).
// Roda sobre a base cenario-500 (`BASE=cenario-500 bash rodar.sh roteiro e2e-106-saida-do-membro.js`): a 189 e, desde o login novo (#120, 03/12/2026),
// a senha própria (500 a 503). Pela rota: a Maria entra com a senha (auth/entrar) e confirma a saída com a mesma senha (#78);
// quem saiu entra de novo com a senha, só para as cartas.
// Roda também na cenario-prod com a 229 e a 230 (22/12/2026). Pela secretaria (fatia 3, api/SaidasDoRol): quem não usa o aplicativo sai pelo pedido da
// secretária, com o nome dela; a lista do mês, quem pediu e a carta, no escopo; e a página do QR (fatia 2, api/ConferirCarta).
const L = require("./lib");
const { ok, fim, q, escalar, um, obterPool } = L;
const saida = require(L.path.join(L.API, "shared/saidaMembro.js"));
const saidaRol = require(L.path.join(L.API, "shared/saidaRol.js"));

const CARLOS = 991061, BEATRIZ = 991062, LUCAS = 991063, ANA = 991064, PEDRINHO = 991065, JOANA = 991066, VAGO = 991067, DEBORA = 991068, ROSA = 991069, DE_FORA = 991060;
const TODOS = [CARLOS, BEATRIZ, LUCAS, ANA, PEDRINHO, JOANA, VAGO, DEBORA, ROSA, DE_FORA];
const lista = TODOS.join(", ");

async function limpar() {
  await q(`DELETE FROM SaidasDoRol WHERE MembroId IN (${lista}) AND JuntoComSaidaId IS NOT NULL;
           DELETE FROM SaidasDoRol WHERE MembroId IN (${lista});
           DELETE FROM CartasTransito WHERE MembroId IN (${lista});
           DELETE FROM Notificacoes WHERE DestinatarioMembroId IN (${lista});
           DELETE FROM ApresentacoesCrianca WHERE MembroIdPai IN (${lista}) OR MembroIdMae IN (${lista});
           DELETE FROM VinculosFamiliares WHERE MembroId IN (${lista}) OR MembroParenteId IN (${lista});
           DELETE FROM Lideranca WHERE MembroId IN (${lista});
           DELETE FROM CargosMinisteriaisHistorico WHERE MembroId IN (${lista});
           DELETE FROM ProcessosDisciplinares WHERE MembroId IN (${lista});
           DELETE FROM SessoesAtivas WHERE MembroId IN (${lista});
           DELETE FROM MembroPins WHERE MembroId IN (${lista});
           DELETE FROM AcessoTentativas WHERE MembroId IN (${lista});
           DELETE FROM CodigosAcessoMembro WHERE MembroId IN (${lista});
           IF OBJECT_ID(N'dbo.SenhasPessoa', N'U') IS NOT NULL DELETE FROM SenhasPessoa WHERE MembroId IN (${lista});
           DELETE FROM MembroReferencia WHERE MembroId IN (${lista})`);
}

async function principal() {
  const [c1] = await q("SELECT TOP 1 CongregacaoId FROM Congregacoes WHERE Ativa = 1 ORDER BY CongregacaoId");
  await limpar();
  const hoje = L.hojeBr();
  const anos = (n) => `${Number(hoje.slice(0, 4)) - n}${hoje.slice(4)}`;
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, FormaAdmissao, DataBatismo,
             CargoMinisterial, Email) VALUES
    (${CARLOS}, N'Carlos Saída E2E106', N'ATIVO', N'EM_COMUNHAO', @c, N'M', '1978-04-10', '2009-03-12', N'BATISMO', '2009-03-12', N'DIACONO', N'carlos.e2e106@exemplo.org'),
    (${BEATRIZ}, N'Beatriz Filha E2E106', N'ATIVO', N'CONGREGADO', @c, N'F', @b, NULL, NULL, NULL, NULL, NULL),
    (${LUCAS}, N'Lucas Filho E2E106', N'ATIVO', N'CONGREGADO', @c, N'M', @l, NULL, NULL, NULL, NULL, NULL),
    (${ANA}, N'Ana Paula Esposa E2E106', N'ATIVO', N'EM_COMUNHAO', @c, N'F', '1980-08-08', '2009-03-12', N'BATISMO', '2009-03-12', NULL, NULL),
    (${PEDRINHO}, N'Pedrinho Vizinho E2E106', N'ATIVO', N'CONGREGADO', @c, N'M', @l, NULL, NULL, NULL, NULL, NULL),
    (${JOANA}, N'Joana Arrolamento E2E106', N'ATIVO', N'ARROLAMENTO', @c, N'F', '1990-01-01', '2015-05-05', NULL, NULL, NULL, NULL),
    (${VAGO}, N'Situação Estranha E2E106', N'ATIVO', N'XPTO', @c, N'M', '1990-01-01', NULL, NULL, NULL, NULL, NULL)`,
  { c: c1.CongregacaoId, b: anos(15), l: anos(8) });
  const tipo = async (codigo) => escalar(`SELECT TipoVinculoId FROM TiposVinculoFamiliar WHERE Codigo = N'${codigo}'`);
  const paiFilho = await tipo("PAI_FILHO"), conjuge = await tipo("CONJUGE");
  await q(`INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId) VALUES (${CARLOS}, ${BEATRIZ}, @pf), (${CARLOS}, ${LUCAS}, @pf),
             (${ANA}, ${BEATRIZ}, @pf), (${ANA}, ${LUCAS}, @pf), (${ANA}, ${CARLOS}, @cj)`, { pf: paiFilho, cj: conjuge });
  const papelTes = await escalar("SELECT TOP 1 PapelId FROM Papeis WHERE Nome = N'Tesoureiro Local'");
  ok(!!papelTes, "a base tem o papel de Tesoureiro Local");
  await q(`INSERT INTO Lideranca (MembroId, Tipo, Escopo, PapelId, EscopoTipo, EscopoId, AtivoAte) VALUES (${CARLOS}, N'Tesoureiro', N'congregação', @p, N'CONGREGACAO', @c, NULL);
           INSERT INTO CargosMinisteriaisHistorico (MembroId, Cargo, Desde, Ate, Origem) VALUES (${CARLOS}, N'DIACONO', '2017-06-10', NULL, N'CADASTRO');
           INSERT INTO CartasTransito (MembroId, Tipo, Destino, SolicitadoPor, Status) VALUES (${CARLOS}, N'MUDANCA', N'Igreja antiga', ${CARLOS}, N'SOLICITADA');
           INSERT INTO SessoesAtivas (MembroId, DispositivoInfo) VALUES (${CARLOS}, N'e2e106')`, { p: papelTes, c: c1.CongregacaoId });
  // as apresentações: a do Lucas pelo pai (o nome com outra caixa, acento e espaço); uma mais antiga de mesmo nome e nascimento, mas de quem não é pai dele
  // (não vale); a da mãe com o nascimento da Beatriz e outro nome (não vale: a Beatriz fica sem chegada)
  await q(`INSERT INTO ApresentacoesCrianca (NomeCrianca, DataNascimento, MembroIdPai, MembroIdMae, Modalidade, DataApresentacao, CongregacaoId) VALUES
    (N'lúcas  FILHO e2e106', @l, ${CARLOS}, NULL, N'SOLENE', DATEADD(DAY, 60, @l), @c),
    (N'Lucas Filho E2E106', @l, ${VAGO}, NULL, N'SOLENE', DATEADD(DAY, 30, @l), @c),
    (N'Rute Outra E2E106', @b, NULL, ${ANA}, N'RESERVADA', DATEADD(DAY, 40, @b), @c)`, { c: c1.CongregacaoId, b: anos(15), l: anos(8) });
  const apresentacaoLucas = await escalar(`SELECT CONVERT(varchar(10), DataApresentacao, 120) FROM ApresentacoesCrianca WHERE MembroIdPai = ${CARLOS}`);
  const nomeC1 = await escalar(`SELECT Nome FROM Congregacoes WHERE CongregacaoId = ${Number(c1.CongregacaoId)}`);
  const pool = await obterPool();
  const linhas = async () => escalar(`SELECT COUNT(*) FROM SaidasDoRol WHERE MembroId IN (${lista})`);
  const status = async (id) => escalar(`SELECT Status FROM MembroReferencia WHERE MembroId = ${id}`);

  console.log("== a prévia ==");
  const previa = await saidaRol.lerPrevia(pool, CARLOS, hoje);
  ok(previa.ok === true, "a prévia do Carlos sai", previa);
  ok(previa.filhos.map((f) => f.membroId).join(",") === `${BEATRIZ},${LUCAS}`, "os filhos menores dele, do mais velho ao mais novo (sem o vizinho)", previa.filhos);
  ok(previa.filhos[0].idade === 15 && previa.filhos[1].idade === 8, "com a idade no dia", previa.filhos);
  ok(previa.conjuge && previa.conjuge.nome === "Ana Paula Esposa E2E106", "o cônjuge adulto (só para o aviso)", previa.conjuge);
  ok(previa.historico && previa.historico.chegada && previa.historico.chegada.data === "2009-03-12", "o histórico que a carta leva (a chegada)", previa.historico);
  ok(previa.vagos.some((v) => /Tesoureiro/.test(v)) && previa.funcao === "Diácono", "o que fica vago e a função que acaba", { vagos: previa.vagos, funcao: previa.funcao });

  console.log("== as recusas não gravam nada ==");
  const antes = await linhas();
  const r1 = await saidaRol.sairDoRol(pool, { membroId: CARLOS, filhos: [PEDRINHO], destino: "Marabá - PA", dia: hoje });
  ok(r1.ok === false && r1.motivo === "FILHO", "o filho que não é da lista: recusa", r1);
  const r2 = await saidaRol.sairDoRol(pool, { membroId: CARLOS, filhos: [], destino: "Igreja do Bairro Novo", dia: hoje });
  ok(r2.ok === false && r2.motivo === "DESTINO", "o destino que não é cidade e estado: recusa", r2);
  const r4 = await saidaRol.sairDoRol(pool, { membroId: CARLOS, filhos: [BEATRIZ, BEATRIZ], destino: "Marabá - PA", dia: hoje });
  ok(r4.ok === false && r4.motivo === "FILHO", "o mesmo filho duas vezes: recusa", r4);
  ok((await linhas()) === antes && (await status(CARLOS)) === "ATIVO" && (await status(VAGO)) === "ATIVO", "nada gravou nas recusas");

  console.log("== a saída do Carlos com os 2 filhos ==");
  const r = await saidaRol.sairDoRol(pool, { membroId: CARLOS, filhos: [LUCAS, BEATRIZ], destino: "Marabá -  PA", dia: hoje });
  ok(r.ok === true && r.saidas.length === 3, "a saída grava, uma carta para cada um", r);
  ok(r.saidas.map((s) => s.membroId).join(",") === `${CARLOS},${BEATRIZ},${LUCAS}`, "a do Carlos primeiro, depois os filhos do mais velho ao mais novo", r.saidas);
  ok(r.saidas.map((s) => s.papel).join("|") === "a sua|a filha|o filho", "o papel de cada carta", r.saidas);
  const rows = await q(`SELECT SaidaId, MembroId, PedidoComo, PedidoPorMembroId, JuntoComSaidaId, DestinoCidade, Protocolo, CodigoCurto, Sal, ImpressaoDigital, Conteudo,
                          CONVERT(varchar(10), DiaSaida, 120) AS Dia, CongregacaoId FROM SaidasDoRol WHERE MembroId IN (${lista}) ORDER BY SaidaId`);
  ok(rows.length === 3, "3 linhas na SaidasDoRol", rows.length);
  const doCarlos = rows.find((x) => x.MembroId === CARLOS);
  ok(doCarlos.PedidoComo === "PROPRIO" && doCarlos.PedidoPorMembroId === CARLOS && doCarlos.JuntoComSaidaId === null, "a do Carlos: pedida por ele", doCarlos);
  for (const f of rows.filter((x) => x.MembroId !== CARLOS)) {
    ok(f.PedidoComo === "RESPONSAVEL" && f.PedidoPorMembroId === CARLOS && f.JuntoComSaidaId === doCarlos.SaidaId, `a do filho ${f.MembroId}: ligada à do pai`, f);
  }
  for (const x of rows) {
    ok(x.DestinoCidade === "Marabá - PA" && x.Dia === hoje && x.CongregacaoId === c1.CongregacaoId, `a linha ${x.MembroId}: o destino arrumado, o dia, a congregação`, x);
    ok(/^CARTA-\d{4}-\d{4,}$/.test(x.Protocolo) && saida.codigoCurtoValido(x.CodigoCurto), `a linha ${x.MembroId}: o protocolo e o código`, x);
    ok(saida.impressaoDigital(JSON.parse(x.Conteudo), x.Sal) === x.ImpressaoDigital, `a linha ${x.MembroId}: a impressão confere`);
  }
  ok(new Set(rows.map((x) => x.Protocolo)).size === 3 && new Set(rows.map((x) => x.CodigoCurto)).size === 3, "protocolos e códigos diferentes");
  const cCarlos = JSON.parse(doCarlos.Conteudo), cLucas = JSON.parse(rows.find((x) => x.MembroId === LUCAS).Conteudo);
  ok(cCarlos.situacao.codigo === "COMUNHAO" && cCarlos.tratamento === "o irmão" && cCarlos.destino === "Marabá - PA", "a carta do Carlos: em comunhão, o irmão", cCarlos);
  ok(cCarlos.curto.funcao && cCarlos.curto.funcao.nome === "Diácono" && cCarlos.curto.cargos.some((c) => /Tesoureiro/.test(c.nome)), "a carta do Carlos tem a função e o cargo de antes da vacância", cCarlos.curto);
  ok(cCarlos.junto && cCarlos.junto.filhos.map((f) => `${f.nome}/${f.matricula}/${f.sexo}`).join("|") === `Beatriz Filha E2E106/${BEATRIZ}/F|Lucas Filho E2E106/${LUCAS}/M`,
    "a carta do Carlos diz quem saiu junto, com a matrícula", cCarlos.junto);
  ok(cLucas.situacao.codigo === "PAZ" && cLucas.tratamento === "o menor" && cLucas.junto && cLucas.junto.com.nome === "Carlos Saída E2E106"
    && cLucas.junto.com.matricula === CARLOS && cLucas.junto.com.sexo === "M", "a carta do Lucas: em Paz, o menor, saiu com o pai", cLucas);
  ok(cCarlos.pedido && cCarlos.pedido.como === "PROPRIO" && cLucas.pedido.como === "RESPONSAVEL", "o pedido de cada carta", [cCarlos.pedido, cLucas.pedido]);
  const cBeatriz = JSON.parse(rows.find((x) => x.MembroId === BEATRIZ).Conteudo);
  ok(JSON.stringify(cLucas.historico.chegada) === JSON.stringify({ data: apresentacaoLucas, forma: "APRESENTACAO", congregacao: nomeC1 }),
    "a chegada do Lucas (congregado): a apresentação pelo pai, com o nome sem acento nem caixa; não a de quem não é pai", [cLucas.historico.chegada, apresentacaoLucas]);
  ok(cBeatriz.historico.chegada === null, "a Beatriz: a apresentação da mãe tem outro nome; sem chegada (um traço)", cBeatriz.historico.chegada);
  ok(cCarlos.historico.chegada && cCarlos.historico.chegada.forma === "BATISMO", "o Carlos: a admissão da ficha", cCarlos.historico.chegada);
  const textosLucas = require(L.path.join(L.API, "shared/cartaMudanca.js")).textosDaCarta(cLucas, { selo: "0".repeat(32) });
  ok(textosLucas.historico.find((l) => l[0] === "Chegada")[1] === `${apresentacaoLucas.split("-").reverse().join("/")}, apresentado na Congregação ${nomeC1}`,
    "na carta: \"dd/mm/aaaa, apresentado na Congregação ...\"", textosLucas.historico[0]);

  console.log("== a ficha depois da saída ==");
  const fichas = await q(`SELECT MembroId, Status, SituacaoMembro, CONVERT(varchar(10), DataSaida, 120) AS DataSaida, MotivoSaida, CargoMinisterial, Email
                          FROM MembroReferencia WHERE MembroId IN (${CARLOS}, ${BEATRIZ}, ${LUCAS}, ${ANA}) ORDER BY MembroId`);
  for (const f of fichas.filter((x) => x.MembroId !== ANA)) {
    ok(f.Status === "DESLIGADO" && f.SituacaoMembro === "SEM_COMUNHAO" && f.DataSaida === hoje && f.MotivoSaida === "CARTA_MUDANCA", `${f.MembroId}: fora do rol, pela carta, hoje`, f);
  }
  ok(fichas.find((x) => x.MembroId === ANA).Status === "ATIVO", "a esposa continua (ela pede a carta dela no celular dela)");
  const fc = fichas.find((x) => x.MembroId === CARLOS);
  ok(fc.CargoMinisterial === null && fc.Email === "carlos.e2e106@exemplo.org", "a função acabou; o e-mail fica (o apagamento é aos 30 dias)", fc);
  ok((await escalar(`SELECT COUNT(*) FROM Lideranca WHERE MembroId = ${CARLOS} AND (AtivoAte IS NULL OR AtivoAte >= @h)`, { h: hoje })) === 0, "o cargo de tesoureiro ficou vago");
  ok((await escalar(`SELECT COUNT(*) FROM CargosMinisteriaisHistorico WHERE MembroId = ${CARLOS}`)) === 1, "o histórico do cargo ministerial fica (fecha, não se apaga)");
  ok((await escalar(`SELECT Status FROM CartasTransito WHERE MembroId = ${CARLOS} AND Tipo = N'MUDANCA'`)) === "CANCELADA", "a carta antiga de mudança foi cancelada (o processar antigo nunca a pega)");
  ok((await escalar(`SELECT COUNT(*) FROM SessoesAtivas WHERE MembroId = ${CARLOS} AND Encerrada = 0`)) === 0, "as sessões abertas dele caíram");
  ok((await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'SaidasDoRol' AND RegistroId IN (${rows.map((x) => x.SaidaId).join(",")})`)) === 3, "a trilha de cada saída");

  console.log("== a segunda vez, e a prévia de quem já saiu ==");
  const de2 = await saidaRol.sairDoRol(pool, { membroId: CARLOS, filhos: [], destino: "", dia: hoje });
  ok(de2.ok === false && de2.motivo === "JA_SAIU", "a segunda saída: já saiu", de2);
  ok((await linhas()) === 3, "nenhuma linha nova");
  const p2 = await saidaRol.lerPrevia(pool, CARLOS, hoje);
  ok(p2.ok === false && p2.motivo === "JA_SAIU", "a prévia de quem já saiu também diz", p2);
  const pAna = await saidaRol.lerPrevia(pool, ANA, hoje);
  ok(pAna.ok === true && pAna.filhos.length === 0 && pAna.conjuge === null, "a esposa: os filhos já saíram e o marido saiu do rol (nada a mostrar)", pAna);
  // "Minhas cartas": a consulta das cartas vivas (a do pai traz as dos filhos que saíram junto; a do filho, só a dele; a esposa, nenhuma)
  const saidaRolDb = require(L.path.join(L.API, "shared/saidaRolDb.js"));
  const doPai = await saidaRolDb.lerCartasVivas(pool, L.sql, CARLOS, hoje);
  ok(doPai.map((x) => x.MembroId).join(",") === `${CARLOS},${BEATRIZ},${LUCAS}` && doPai.every((x) => x.Email === "carlos.e2e106@exemplo.org"),
    "as cartas vivas do pai: a dele primeiro, depois as dos filhos; o e-mail de quem pediu", doPai.map((x) => [x.MembroId, x.Email]));
  const doFilho = await saidaRolDb.lerCartasVivas(pool, L.sql, LUCAS, hoje);
  ok(doFilho.length === 1 && doFilho[0].MembroId === LUCAS, "as do filho: só a dele", doFilho.map((x) => x.MembroId));
  ok((await saidaRolDb.lerCartasVivas(pool, L.sql, ANA, hoje)).length === 0, "a esposa (não saiu): nenhuma");
  const amanha31 = new Date(Date.parse(hoje + "T12:00:00Z") + 31 * 864e5).toISOString().slice(0, 10);
  ok((await saidaRolDb.lerCartasVivas(pool, L.sql, CARLOS, amanha31)).length === 0, "31 dias depois: nenhuma (a carta venceu)");

  console.log("== quem está em arrolamento sai (D1) ==");
  const rj = await saidaRol.sairDoRol(pool, { membroId: JOANA, filhos: [], destino: null, dia: hoje });
  ok(rj.ok === true && rj.saidas.length === 1, "a Joana sai", rj);
  const cj = JSON.parse(await escalar(`SELECT Conteudo FROM SaidasDoRol WHERE MembroId = ${JOANA}`));
  ok(cj.situacao.codigo === "ARROLAMENTO" && cj.destino === saida.CIDADE_PADRAO && cj.historico.chegada === null, "em branco fica Parauapebas; a carta diz que o cadastro estava em atualização", cj);

  console.log("== a carta sai em qualquer situação ==");
  const situacaoDaPrevia = async () => { const p = await saidaRol.lerPrevia(pool, VAGO, hoje); return p.ok ? saidaRol.rotuloDaSituacao(p.situacao) : p; };
  const estranha = await situacaoDaPrevia();
  const proc = await escalar(`INSERT INTO ProcessosDisciplinares (MembroId, DataAbertura, Status, Resultado, DataConclusao, HomologadoPeloCEI) OUTPUT INSERTED.ProcessoId VALUES (${VAGO}, '2026-01-10', 'JULGADO', 'EXCLUSAO', '2026-02-10', 0)`);
  await q(`UPDATE MembroReferencia SET SituacaoMembro = N'EM_COMUNHAO' WHERE MembroId = ${VAGO}`);
  const semCei = await situacaoDaPrevia();
  await q(`UPDATE ProcessosDisciplinares SET HomologadoPeloCEI = 1 WHERE ProcessoId = ${proc}`);
  const comCei = await situacaoDaPrevia();
  ok(typeof estranha === "string" && /observação/i.test(String(semCei)) && semCei === comCei, "a situação que não se conhece e a exclusão, com e sem a homologação: a prévia sai", [estranha, semCei, comCei]);
  const rv = await saidaRol.sairDoRol(pool, { membroId: VAGO, filhos: [], destino: null, dia: hoje });
  const cv = rv.ok ? JSON.parse(await escalar(`SELECT Conteudo FROM SaidasDoRol WHERE MembroId = ${VAGO}`)) : null;
  ok(rv.ok && (await status(VAGO)) === "DESLIGADO" && cv.situacao.texto === "em Observação" && !/exclu/i.test(JSON.stringify(cv)), "quem foi excluído e ainda está no rol tira a carta, em Observação, sem o motivo", [rv, cv && cv.situacao]);
  // a mesma matrícula volta a servir às partes seguintes
  await q(`DELETE FROM SaidasDoRol WHERE MembroId = ${VAGO}; DELETE FROM ProcessosDisciplinares WHERE MembroId = ${VAGO}; UPDATE MembroReferencia SET Status = N'ATIVO', DataSaida = NULL, MotivoSaida = NULL WHERE MembroId = ${VAGO}`);

  await pelaSecretaria(c1, hoje);
  await pelaRota(c1, hoje);
  await limpar();
  fim("e2e-106 a saída do membro");
}

// ---- pela rota de verdade, passando pela entrada única (shared/entrada.js): o PIN, a sessão restrita às cartas, a entrada de quem saiu ----
const { pelaEntrada } = L;
async function pelaSecretaria(c1, hoje) {
  console.log("== pela secretaria: o pedido por quem não usa o aplicativo, as listas, a carta e a conferência do QR ==");
  const nome = await escalar(`SELECT Nome FROM Congregacoes WHERE CongregacaoId = ${Number(c1.CongregacaoId)}`);
  const [outra] = await q("SELECT TOP 1 CongregacaoId, Nome FROM Congregacoes WHERE Ativa = 1 AND CongregacaoId <> @c ORDER BY CongregacaoId", { c: c1.CongregacaoId });
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao) VALUES
    (${DEBORA}, N'Débora Secretária E2E106', N'ATIVO', N'EM_COMUNHAO', @c, N'F', '1985-01-01', '2010-01-01'),
    (${ROSA}, N'Rosa Idosa E2E106', N'ATIVO', N'EM_COMUNHAO', @c, N'F', '1947-02-02', '1991-01-06'),
    (${DE_FORA}, N'Pessoa De Fora E2E106', N'ATIVO', N'EM_COMUNHAO', @o, N'M', '1980-01-01', '2010-01-01')`, { c: c1.CongregacaoId, o: outra.CongregacaoId });
  // a sessão de verdade leva o nome (entradaPessoa e sessaoLideranca); a do roteiro não leva
  const daDebora = { nome: "Débora Secretária E2E106", via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "CONGREGACAO", escopoCongregacoes: [nome], permissoes: ["pessoas"] };
  const local = L.sessao(DEBORA, daDebora);
  const soVe = L.LIDER(DEBORA, ["pessoas_ver"], [nome]), geral = L.GERAL(DEBORA, ["pessoas", "disciplina"]);
  const rota = (token, acao, id, resto = {}) => pelaEntrada("SaidasDoRol", { token, acao, id, ...resto });
  const pedir = (token, corpo) => rota(token, "pedir", undefined, { metodo: "POST", corpo });
  const stat = (id) => escalar(`SELECT Status FROM MembroReferencia WHERE MembroId = ${id}`);

  const previa = await rota(local, "previa", ROSA);
  ok(previa.status === 200 && previa.body.sucesso === true && previa.body.emailMascarado === null && previa.body.pedidoPor.onde === `secretaria de ${nome}`, "a prévia para a secretária, com quem pede", previa.body);
  const fora = await pedir(local, { membroId: DE_FORA, destino: "" }), ninguem = await pedir(local, { membroId: 2147483000, destino: "" });
  ok(fora.body && fora.body.sucesso === false && JSON.stringify(fora.body) === JSON.stringify(ninguem.body) && (await stat(DE_FORA)) === "ATIVO",
    "a pessoa de outra congregação: a mesma resposta da que não existe, e nada grava", [fora.body, ninguem.body]);
  const semAgir = await pedir(soVe, { membroId: ROSA, destino: "" });
  ok(semAgir.status === 403 && (await stat(ROSA)) === "ATIVO", "quem só vê não pede (403)", semAgir.status);

  // quatro pedidos ao mesmo tempo, cada um no seu processo e na sua conexão (worker.js): uma saída só
  const t0 = Date.now() + 5000;
  const juntos = await Promise.all([1, 2, 3, 4].map(() => new Promise((resolve) => {
    const spec = { t0, handler: "saidasDoRol", acao: "pedir", token: { tipo: "SESSAO", membroId: DEBORA, dados: daDebora }, corpo: { membroId: ROSA, destino: "Belém - PA", filhos: [] } };
    const p = require("child_process").spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), L.path.join(__dirname, "worker.js"), JSON.stringify(spec)], { env: process.env });
    let texto = ""; p.stdout.on("data", (d) => { texto += d; });
    p.on("exit", () => { const m = texto.split("\n").find((x) => x.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
  ok(juntos.every((x) => x.status === 200) && juntos.filter((x) => x.body && x.body.sucesso === true).length === 1 && (await escalar(`SELECT COUNT(*) FROM SaidasDoRol WHERE MembroId = ${ROSA}`)) === 1,
    "quatro pedidos ao mesmo tempo: uma saída só, e os outros recebem a recusa", juntos);
  const denovo = await pedir(local, { membroId: ROSA, destino: "" });
  ok(denovo.body && denovo.body.sucesso === false && denovo.body.motivo === "JA_SAIU", "o pedido de novo: a pessoa já saiu", denovo.body);
  const s = (await q(`SELECT SaidaId, PedidoComo, PedidoPorMembroId, AvisoPorEmail, Conteudo FROM SaidasDoRol WHERE MembroId = ${ROSA}`))[0];
  ok(s.PedidoComo === "SECRETARIA" && s.PedidoPorMembroId === DEBORA && s.AvisoPorEmail === null && JSON.parse(s.Conteudo).pedido.onde === `secretaria de ${nome}`,
    "a linha: pedida pela secretaria, com quem pediu e de onde, sem aviso por e-mail", s);

  const lista = await rota(local, undefined, undefined, { query: { mes: hoje.slice(0, 7) } });
  const daRosa = lista.body.itens.find((i) => i.membroId === ROSA), doLucas = lista.body.itens.find((i) => i.membroId === LUCAS);
  ok(lista.status === 200 && daRosa.como === "SECRETARIA" && daRosa.cartaId === s.SaidaId && doLucas.texto === "junto com o pai" && doLucas.sub === "8 anos", "a lista do mês da congregação", [daRosa, doLucas]);
  ok(lista.body.itens.every((i) => i.congregacao === nome) && lista.body.congregacoes.length === 1 && lista.body.vagos.some((v) => /Tesoureiro/.test(v.cargo) && v.dia === hoje),
    "só a congregação dela, com os cargos que ficaram vagos", [lista.body.congregacoes, lista.body.vagos]);
  const daGeral = await rota(geral, undefined, undefined, { query: { mes: hoje.slice(0, 7) } });
  ok(daGeral.body.itens === undefined && daGeral.body.areas.reduce((a, x) => a + x.total, 0) === daGeral.body.numeros.total && daGeral.body.numeros.secretaria >= 1,
    "a Geral recebe por área, e as áreas somam o total", daGeral.body);
  const p = (await rota(geral, "pedidas")).body.itens.find((i) => i.saidaId === s.SaidaId);
  ok(p && p.pedidaPor === `Débora Secretária E2E106 · ${nome}` && p.cidade === "Belém - PA" && p.aviso === "SEM_EMAIL" && p.quando.slice(0, 10) === hoje && p.cartaId === s.SaidaId,
    "quem pediu, para onde, quando (no dia de Belém) e o aviso", p);
  const carta = await rota(local, "carta", s.SaidaId);
  ok(carta.status === 200 && carta.body.pedida.por === `Débora Secretária E2E106, secretaria de ${nome}` && carta.body.pedida.quando.slice(0, 10) === hoje, "a carta para imprimir de novo diz quem pediu",
    carta.body && carta.body.pedida);
  const pdf = await rota(local, "carta", s.SaidaId, { query: { formato: "pdf" } });
  ok(pdf.status === 200 && Buffer.from(pdf.body).subarray(0, 5).toString("latin1") === "%PDF-", "o PDF pela secretaria", pdf.status);
  const deOutra = await rota(L.LIDER(DEBORA, ["pessoas"], [outra.Nome]), "carta", s.SaidaId), nada = await rota(local, "carta", 2147483000);
  ok(deOutra.status === 404 && JSON.stringify(deOutra.body) === JSON.stringify(nada.body), "a carta de outra congregação: o mesmo 404 da que não existe", [deOutra.status, deOutra.body]);

  // a página do QR, sem sessão: o endereço que está na carta, o código à mão, o selo trocado e o fim dos 30 dias
  const url = new URL(carta.body.textos.qr.url), doQr = Object.fromEntries(url.searchParams);
  const qr = await pelaEntrada("ConferirCarta", { query: doQr });
  ok(url.pathname === "/carta" && qr.status === 200 && qr.body.situacao === "VERDADEIRA" && JSON.stringify(qr.body).includes("Rosa Idosa E2E106"), "o QR da carta: verdadeira, com os dados", [url.href, qr.body]);
  const codigo = await pelaEntrada("ConferirCarta", { query: { c: carta.body.codigo } });
  ok(codigo.status === 200 && codigo.body.situacao === "VERDADEIRA", "o código à mão: verdadeira", codigo.body);
  const falsa = await pelaEntrada("ConferirCarta", { query: { p: doQr.p, s: (doQr.s[0] === "0" ? "1" : "0") + doQr.s.slice(1) } });
  ok(falsa.body && falsa.body.situacao === "NAO_CONFERE" && !JSON.stringify(falsa.body).includes("Rosa"), "o selo trocado: não é verdadeira e não diz o nome", falsa.body);
  await q("UPDATE SaidasDoRol SET DiaSaida = DATEADD(DAY, -31, @h) WHERE SaidaId = @id", { h: hoje, id: s.SaidaId });
  const vencida = await pelaEntrada("ConferirCarta", { query: doQr });
  ok(vencida.body.situacao === "APAGADA" && !/Rosa|Belém/.test(JSON.stringify(vencida.body)), "depois dos 30 dias: verdadeira, sem dado nenhum da pessoa", vencida.body);
  ok((await rota(local, "carta", s.SaidaId)).status === 404, "e a secretaria não imprime mais");
}
async function pelaRota(c1, hoje) {
  console.log("== pela rota: a senha, a sessão restrita e a entrada de quem saiu ==");
  const MARIA = VAGO;   // reaproveita a matrícula de mentira: a ficha volta a ser válida
  await q(`UPDATE MembroReferencia SET Nome = N'Maria Pela Rota E2E106', SituacaoMembro = N'EM_COMUNHAO', Sexo = N'F', Email = N'maria.e2e106@exemplo.org'
           WHERE MembroId = ${MARIA}`);
  const SENHA_MARIA = "Castanheira na beira do rio";
  await require(L.path.join(L.API, "shared/senhaPessoa.js")).gravarSenha(await obterPool(), MARIA, SENHA_MARIA);
  const entrar = () => pelaEntrada("AuthEntrar", { metodo: "POST", corpo: { matricula: MARIA, senha: SENHA_MARIA } });
  const entrou = await entrar();
  ok(entrou.body && entrou.body.sucesso === true && !entrou.body.restrita, "a Maria entra com a senha (sessão comum)", entrou.body);
  const tk = entrou.body && entrou.body.token;
  const previa = await pelaEntrada("MinhaSaida", { token: tk, query: { matricula: MARIA } });
  ok(previa.status === 200 && previa.body.sucesso === true && previa.body.emailMascarado === "m••••••@exemplo.org",
    "a prévia pela rota, com o e-mail mascarado", previa.body);
  const errado = await pelaEntrada("MinhaSaida", { metodo: "POST", acao: "sair", token: tk, corpo: { matricula: MARIA, destino: "Belém - PA", senha: "outra senha qualquer" } });
  ok(errado.body && errado.body.sucesso === false && (await escalar(`SELECT Status FROM MembroReferencia WHERE MembroId = ${MARIA}`)) === "ATIVO", "a senha errada: não sai", errado.body);
  const saiu = await pelaEntrada("MinhaSaida", { metodo: "POST", acao: "sair", token: tk, corpo: { matricula: MARIA, destino: "Belém - PA", senha: SENHA_MARIA } });
  ok(saiu.body && saiu.body.sucesso === true && saiu.body.saidas.length === 1 && saiu.body.saidas[0].papel === "a sua" && saiu.body.ultimoDia > hoje,
    "a senha certa: sai, com a carta dela", saiu.body);
  const tkCartas = saiu.body && saiu.body.token;
  ok((await escalar(`SELECT Status FROM MembroReferencia WHERE MembroId = ${MARIA}`)) === "DESLIGADO", "a ficha fora do rol");
  const velho = await pelaEntrada("MinhaSaida", { token: tk, query: { matricula: MARIA } });
  ok(velho.status === 401, "a sessão de antes caiu (401)", [velho.status, velho.body]);
  const barrada = await pelaEntrada("GestaoPessoas", { token: tkCartas, query: {} });
  ok(barrada.status === 403 && barrada.body.restrita === "CARTAS", "a sessão nova, só das cartas: barrada no resto do sistema", barrada.body);
  const linha = await pelaEntrada("MinhaLinhaDoTempo", { token: tkCartas, query: { matricula: MARIA } });
  ok(linha.status === 403 && linha.body.restrita === "CARTAS", "nem os próprios dados (a linha do tempo): só as cartas", linha.body);
  // "Minhas cartas" pela rota, com a sessão restrita: a lista, a carta na tela, o PDF; a carta de outra pessoa dá o mesmo 404 da que não existe
  const lista = await pelaEntrada("MinhasCartas", { token: tkCartas, query: { matricula: MARIA } });
  const minha = lista.body && lista.body.cartas && lista.body.cartas[0];
  ok(lista.status === 200 && lista.body.cartas.length === 1 && minha.papel === "a sua" && minha.protocolo === saiu.body.saidas[0].protocolo
    && minha.arquivo === "carta-maria-pela-rota-e2e106.pdf" && lista.body.cidade === "Belém" && lista.body.dia === hoje && lista.body.ultimoDia === saiu.body.ultimoDia
    && lista.body.emailMascarado === (saiu.body.emailEnviado ? "m••••••@exemplo.org" : null),
    "Minhas cartas pela sessão restrita: a carta dela, a cidade, o prazo e o e-mail (só se saiu)", lista.body);
  const naTela = await pelaEntrada("MinhasCartas", { token: tkCartas, id: minha && minha.saidaId, query: { matricula: MARIA } });
  const apresentacao = naTela.body && naTela.body.textos ? naTela.body.textos.apresentacao.map((p) => (typeof p === "string" ? p : p.forte)).join("") : "";
  ok(naTela.status === 200 && /a portadora desta carta, a irmã Maria Pela Rota E2E106/.test(apresentacao) && /cidade de Belém - PA.$/.test(apresentacao)
    && naTela.body.textos.qr.url.includes(`p=${minha.protocolo}`), "a carta na tela: os textos do conteúdo guardado", naTela.body);
  const pdf = await pelaEntrada("MinhasCartas", { token: tkCartas, id: minha && minha.saidaId, query: { matricula: MARIA, formato: "pdf" } });
  ok(pdf.status === 200 && pdf.isRaw === true && Buffer.from(pdf.body).subarray(0, 5).toString("latin1") === "%PDF-"
    && pdf.headers["Content-Disposition"] === 'attachment; filename="carta-maria-pela-rota-e2e106.pdf"', "o PDF da carta", [pdf.status, pdf.headers]);
  const doCarlos = await escalar(`SELECT SaidaId FROM SaidasDoRol WHERE MembroId = ${CARLOS}`);
  const alheia = await pelaEntrada("MinhasCartas", { token: tkCartas, id: doCarlos, query: { matricula: MARIA } });
  const inexistente = await pelaEntrada("MinhasCartas", { token: tkCartas, id: 2147483000, query: { matricula: MARIA } });
  ok(alheia.status === 404 && inexistente.status === 404 && JSON.stringify(alheia.body) === JSON.stringify(inexistente.body),
    "a carta de outra pessoa: o mesmo 404 da que não existe", [alheia.body, inexistente.body]);
  const denovo = await entrar();
  ok(denovo.body && denovo.body.sucesso === true && denovo.body.restrita === "CARTAS", "dentro dos 30 dias ela entra de novo com a senha, só para as cartas", denovo.body);
  await q(`UPDATE SaidasDoRol SET DiaSaida = DATEADD(DAY, -31, @h) WHERE MembroId = ${MARIA}`, { h: hoje });
  const depois = await entrar();
  ok(depois.body && depois.body.sucesso === false, "depois dos 30 dias: não entra mais (a mesma falha de sempre)", depois.body);
  const sair = await pelaEntrada("LogoutSecretaria", { metodo: "POST", token: tkCartas });
  ok(sair.status === 200, "o sair passa pela trava (está na lista curta)", sair.body);
}

principal().catch((e) => { console.error(e); process.exit(1); });
