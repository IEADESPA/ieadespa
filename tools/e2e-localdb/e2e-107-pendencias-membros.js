// e2e-107-pendencias-membros.js — as pendências do Membros antes da produção (#113 e #118, 04/12/2026), contra o SQL Server de verdade, com as rotas de
// verdade. Só dados de mentira. Prova:
//  1. (#113) GET /api/pessoas?lista=congregacoes: as congregações ATIVAS do catálogo no alcance de quem cadastra, com ou sem gente no rol.
//     - a secretaria local de uma congregação VAZIA recebe a dela (só ela) e cadastra a primeira pessoa (POST /api/pessoas, com o corpo da tela);
//     - a da área recebe as ativas da área (a vazia também), nenhuma de outra área, nenhuma inativa;
//     - a Geral recebe todas as ativas (a vazia também), nenhuma inativa; a resposta não leva pessoa nenhuma e não fica em cache;
//     - sem sessão 401; membro comum (PIN) e liderança sem "pessoas" 403; outro valor de "lista" não abre o catálogo.
//  2. (#118) SolicitarCarta: pedir e confirmar a carta de MUDANCA é recusado com a frase de hoje, sem gravar nada (carta, trilha, aviso); a Carta de
//     Recomendação continua saindo na hora; o Atestado de Trânsito Supletivo é do CEI (#226): o pedido é recusado, e o já emitido continua na lista e em PDF; a matrícula de outra pessoa continua 403.
//  0. (#114) a mesma lista diz se as matrículas novas já começaram (matriculasLiberadas): false antes da importação do sistema pago concluída (a base não tem
//     nenhuma), para a local e para a Geral, com a lista do mesmo jeito; true depois; quem não pode ver a lista também não vê a situação.
// Roda sobre a base cenario-189 (`BASE=cenario-189 bash rodar.sh roteiro e2e-107-pendencias-membros.js`); monta o próprio cenário.
const L = require("./lib");
const { ok, fim, q, escalar, um } = L;
const { chamarRota } = require("./lib-afm");

const GERAL = 991071, SEC_VILA = 991072, SEC_AREA = 991073, MEMBRO = 991074, TESOUREIRO = 991075;
const IDS = [GERAL, SEC_VILA, SEC_AREA, MEMBRO, TESOUREIRO];
const C = { VILA: "Vila Nova E2E107", CENTRO: "Centro E2E107", FECHADA: "Fechada E2E107", SUL: "Sul E2E107" };
const FRASE_MUDANCA = "A carta de mudança ainda não sai pelo aplicativo. Por enquanto, fale com a secretaria da sua congregação.";

const tok = {
  geral: () => L.GERAL(GERAL, ["pessoas"]),
  vila: () => L.LIDER(SEC_VILA, ["pessoas"], [C.VILA]),
  area: () => L.LIDER(SEC_AREA, ["pessoas"], [C.VILA, C.CENTRO, C.FECHADA], "AREA"),
  membro: () => L.PIN(MEMBRO),
  tesoureiro: () => L.LIDER(TESOUREIRO, ["financeiro"], [C.CENTRO])
};

async function principal() {
  await L.obterPool();
  await L.aplicarMigracao(229);   // a Carta de Recomendação (#241) grava a situação com que foi tirada; a base é de antes

  console.log("== o cenário: duas áreas, uma congregação vazia, uma com gente, uma inativa e uma de outra área ==");
  await q(`DELETE FROM CartasTransito WHERE MembroId IN (${IDS.join(",")}); DELETE FROM MembroReferencia WHERE MembroId IN (${IDS.join(",")})`);
  const area = async (nome) => (await q("INSERT INTO Areas (Nome) VALUES (@n); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: nome }))[0].id;
  const cong = async (nome, a, ativa) => (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (@n, @a, @at); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id",
    { n: nome, a, at: ativa ? 1 : 0 }))[0].id;
  const norte = await area("Área Norte E2E107"), sul = await area("Área Sul E2E107");
  const VILA = await cong(C.VILA, norte, true), CENTRO = await cong(C.CENTRO, norte, true), FECHADA = await cong(C.FECHADA, norte, false), SUL = await cong(C.SUL, sul, true);
  for (const [id, nome] of [[GERAL, "Secretaria Geral E2E107"], [SEC_VILA, "Secretária da Vila Nova E2E107"], [SEC_AREA, "Secretário da Área E2E107"],
    [MEMBRO, "Irmã Comum E2E107"], [TESOUREIRO, "Tesoureiro E2E107"]]) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao)
             VALUES (@id, @n, N'ATIVO', N'EM_COMUNHAO', @c, N'F', '1980-01-01', '2005-05-05')`, { id, n: nome, c: CENTRO });
  }
  const genteNa = (c) => escalar("SELECT COUNT(*) FROM MembroReferencia WHERE CongregacaoId = @c", { c });
  ok((await genteNa(VILA)) === 0 && (await genteNa(CENTRO)) === IDS.length, "a Vila Nova começa sem ninguém no rol; o Centro tem gente");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 0. (#114) a lista diz se as matrículas novas já começaram: o aviso ao abrir o cadastro ==");
  const listaDe = (quem) => chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: quem ? tok[quem]() : undefined, query: { lista: "congregacoes" } });
  ok((await escalar("SELECT COUNT(*) FROM ImportacoesMembros WHERE Situacao = N'CONCLUIDA'")) === 0, "a base não tem importação concluída (as matrículas travadas)");
  for (const quem of ["vila", "geral"]) {
    const r = await listaDe(quem);
    ok(r.status === 200 && r.body && r.body.matriculasLiberadas === false && Array.isArray(r.body.congregacoes) && r.body.congregacoes.length > 0,
      `antes da importação: matriculasLiberadas false para ${quem}, e a lista vem do mesmo jeito`, r.body && { liberadas: r.body.matriculasLiberadas, n: (r.body.congregacoes || []).length });
  }
  const travadoAoSalvar = await chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tok.vila(), corpo: { gerarMatricula: true, nome: "Antes da Importação E2E107",
    dataNascimento: "1990-04-04", sexo: "F", estadoCivil: null, escolaridade: null, telefone: null, email: null, congregacaoId: VILA, departamentoId: null,
    situacaoMembro: "CONGREGADO", status: "ATIVO", cargoMinisterial: null } });
  ok(travadoAoSalvar.status === 409 && (await genteNa(VILA)) === 0, "e o salvar continua recusado (o aviso só antecipa a recusa)", travadoAoSalvar.status);
  for (const [quem, status] of [[null, 401], ["membro", 403], ["tesoureiro", 403]]) {
    const r = await listaDe(quem);
    ok(r.status === status && !(r.body && "matriculasLiberadas" in r.body), `${quem || "sem sessão"}: ${status}, sem a situação da importação`, r.status);
  }
  await L.importacaoConcluida();   // a trava das matrículas (23/11/2026) solta: o resto do roteiro cadastra a primeira pessoa da congregação vazia
  for (const quem of ["vila", "geral"]) {
    const r = await listaDe(quem);
    ok(r.status === 200 && r.body && r.body.matriculasLiberadas === true, `depois da importação concluída: matriculasLiberadas true para ${quem} (o aviso some)`, r.body && r.body.matriculasLiberadas);
  }

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 1. (#113) a lista de onde se cadastra vem do catálogo, no alcance de quem cadastra ==");
  const lista = (quem, valor = "congregacoes") => chamarRota("GestaoPessoas/index.js", { metodo: "GET", token: quem ? tok[quem]() : undefined, query: { lista: valor } });
  const lidas = (r) => (r.body && Array.isArray(r.body.congregacoes) ? r.body.congregacoes : []);
  const nomes = (r) => lidas(r).map((c) => c.nome).filter((n) => /E2E107$/.test(n)).sort();
  const soCatalogo = (r) => lidas(r).every((c) => Object.keys(c).sort().join(",") === "areaNome,congregacaoId,nome");

  const rVila = await lista("vila");
  ok(rVila.status === 200 && rVila.body && rVila.body.sucesso === true && JSON.stringify(nomes(rVila)) === JSON.stringify([C.VILA])
    && lidas(rVila).length === 1 && lidas(rVila)[0].congregacaoId === VILA,
  "a secretaria local da congregação vazia recebe a dela, e só ela", rVila.body);
  ok(rVila.headers && rVila.headers["Cache-Control"] === "no-store" && soCatalogo(rVila), "sem cache, e só o catálogo (nome, número e área; nada de pessoa)", rVila.headers);
  ok((lidas(rVila)[0] || {}).areaNome === "Área Norte E2E107", "com o nome da área", lidas(rVila)[0]);

  const pessoas = (quem, corpo) => chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tok[quem](), corpo });
  const corpoDaTela = (congregacaoId, nome) => ({ gerarMatricula: true, nome, dataNascimento: "1990-04-04", sexo: "F", estadoCivil: null, escolaridade: null,
    telefone: null, email: null, congregacaoId, departamentoId: null, situacaoMembro: "CONGREGADO", status: "ATIVO", cargoMinisterial: null });
  const primeira = await pessoas("vila", corpoDaTela(VILA, "Primeira Pessoa da Vila E2E107"));
  ok(primeira.status === 200 && primeira.body && primeira.body.sucesso !== false && (await genteNa(VILA)) === 1,
    "e cadastra a primeira pessoa da congregação vazia (o mesmo corpo que a tela manda)", primeira.body);
  const foraDaVila = await pessoas("vila", corpoDaTela(CENTRO, "Fora do Alcance E2E107"));
  ok(foraDaVila.body && foraDaVila.body.sucesso !== true && (await genteNa(CENTRO)) === IDS.length,
    "a congregação que não está na lista dela continua recusada no cadastro (a lista e o cadastro têm a mesma regra)", foraDaVila.body);

  const rArea = await lista("area");
  ok(rArea.status === 200 && JSON.stringify(nomes(rArea)) === JSON.stringify([C.CENTRO, C.VILA].sort()) && soCatalogo(rArea),
    "a da área recebe as ativas da área (a vazia também), sem a inativa e sem a de outra área", nomes(rArea));

  const rGeral = await lista("geral");
  const ativas = await escalar("SELECT COUNT(*) FROM Congregacoes WHERE Ativa = 1");
  ok(rGeral.status === 200 && JSON.stringify(nomes(rGeral)) === JSON.stringify([C.CENTRO, C.SUL, C.VILA].sort()) && lidas(rGeral).length === ativas && soCatalogo(rGeral),
    "a Geral recebe todas as ativas (com ou sem gente), sem a inativa", { nomes: nomes(rGeral), total: lidas(rGeral).length, ativas });
  ok(!((rGeral.body && rGeral.body.congregacoes) || []).some((c) => c.congregacaoId === FECHADA), "a inativa não aparece para ninguém");

  const semSessao = await lista(null);
  ok(semSessao.status === 401, "sem sessão: 401", semSessao.status);
  const doMembro = await lista("membro");
  ok(doMembro.status === 403 && !(doMembro.body && doMembro.body.congregacoes), "o membro comum (PIN): 403, sem lista", doMembro.status);
  const doTesoureiro = await lista("tesoureiro");
  ok(doTesoureiro.status === 403 && !(doTesoureiro.body && doTesoureiro.body.congregacoes), "a liderança sem a permissão de pessoas: 403, sem lista", doTesoureiro.status);
  for (const valor of ["CONGREGACOES", "congregacoes ", "congregacao", "'; DROP TABLE Congregacoes; --", ""]) {
    const r = await lista("vila", valor);
    ok(r.status !== 500 && !(r.body && Array.isArray(r.body.congregacoes)), `lista=${JSON.stringify(valor)} não abre o catálogo`, r.status);
  }
  ok((await escalar("SELECT COUNT(*) FROM Congregacoes WHERE Nome LIKE N'%E2E107'")) === 4, "e o catálogo continua inteiro");

  // ------------------------------------------------------------------------------------------------------------------
  console.log("== 2. (#118) a carta de mudança antiga não fica mais \"confirmada\" sem chegar a ninguém ==");
  const minhas = (corpo, quem = "membro", matricula = MEMBRO) => chamarRota("SolicitarCarta/index.js", { metodo: "POST", token: tok[quem](), corpo: { matricula, ...corpo } });
  const retrato = async () => JSON.stringify(await um(`SELECT
      (SELECT COUNT(*) FROM CartasTransito) AS cartas,
      (SELECT COUNT(*) FROM AuditLog WHERE Tabela = N'CartasTransito') AS trilha,
      (SELECT COUNT(*) FROM Notificacoes) AS avisos`));
  const antes = await retrato();
  const pedido = await minhas({ tipo: "MUDANCA", destino: "Igreja de Mentira E2E107", motivoSaida: "Mudança de cidade (roteiro)" });
  ok(pedido.status === 200 && pedido.body && pedido.body.sucesso === false && pedido.body.mensagem === FRASE_MUDANCA, "pedir a carta de mudança: a frase de hoje", pedido.body);
  const confirmou = await minhas({ tipo: "MUDANCA", confirmar: true });
  ok(confirmou.body && confirmou.body.sucesso === false && confirmou.body.mensagem === FRASE_MUDANCA, "confirmar a carta de mudança: a mesma frase", confirmou.body);
  const confirmouOutra = await minhas({ tipo: "RECOMENDACAO", confirmar: true });
  ok(confirmouOutra.body && confirmouOutra.body.sucesso === false && /Nenhuma solicitação pendente/.test(confirmouOutra.body.mensagem), "não há o que confirmar nas outras", confirmouOutra.body);
  ok((await retrato()) === antes, "e nada foi gravado: nem carta, nem trilha, nem aviso", { antes, depois: await retrato() });
  const deOutro = await minhas({ tipo: "RECOMENDACAO" }, "membro", TESOUREIRO);
  ok(deOutro.status === 403 && (await retrato()) === antes, "pedir carta com a matrícula de outra pessoa: 403, nada gravado", deOutro.status);

  const recomendacao = await minhas({ tipo: "RECOMENDACAO", destino: "Igreja de Mentira E2E107" });
  const carta = recomendacao.body && recomendacao.body.cartaId
    ? await um("SELECT Tipo, Status, CONVERT(varchar(10), DataValidade, 120) AS validade, DATEDIFF(day, DataEmissao, DataValidade) AS dias FROM CartasTransito WHERE CartaId = @c", { c: recomendacao.body.cartaId })
    : null;
  ok(recomendacao.status === 201 && carta && carta.Tipo === "RECOMENDACAO" && carta.Status === "EMITIDA" && carta.dias === 30,
    "a Carta de Recomendação continua saindo na hora, válida por 30 dias", { r: recomendacao.body, carta });
  const antesAtestado = await retrato();
  for (const extra of [{}, { confirmar: true }]) {
    const atestado = await minhas({ tipo: "ATESTADO_SUPLETIVO", ...extra });
    ok(atestado.status === 200 && atestado.body.sucesso === false && /quem emite é o Conselho de Ética e Integridade/.test(atestado.body.mensagem),
      `o Atestado de Trânsito Supletivo (${extra.confirmar ? "confirmar" : "pedir"}): recusado, quem emite é o CEI`, atestado.body);
  }
  ok((await retrato()) === antesAtestado, "o atestado recusado não grava nada: nem carta, nem trilha, nem aviso");
  // o que já foi emitido antes da #226 continua na lista da pessoa e em PDF
  const antigo = await escalar(`INSERT INTO CartasTransito (MembroId, Tipo, SolicitadoPor, EmitidoPor, Status, DataConfirmacao, DataEmissao, DataValidade)
    OUTPUT INSERTED.CartaId VALUES (@m, N'ATESTADO_SUPLETIVO', @m, @m, N'EMITIDA', SYSUTCDATETIME(), CAST(SYSUTCDATETIME() AS DATE), DATEADD(day, 30, CAST(SYSUTCDATETIME() AS DATE)))`, { m: MEMBRO });
  const minhasCartas = await chamarRota("SolicitarCarta/index.js", { metodo: "GET", query: { matricula: String(MEMBRO) }, token: tok.membro() });
  ok(minhasCartas.status === 200 && minhasCartas.body.some((c) => c.cartaId === antigo && c.tipo === "ATESTADO_SUPLETIVO"), "o atestado já emitido continua na lista da pessoa", minhasCartas.status);
  const pdf = await chamarRota("CartaPdf/index.js", { metodo: "GET", binding: { id: String(antigo) }, query: { matricula: String(MEMBRO) }, token: tok.membro() });
  ok(pdf.status === 200 && pdf.headers && pdf.headers["Content-Type"] === "application/pdf", "e o PDF dele ainda sai", pdf.status);
  ok((await escalar(`SELECT COUNT(*) FROM CartasTransito WHERE MembroId = ${MEMBRO} AND Tipo = N'MUDANCA'`)) === 0, "e nenhuma carta de mudança da irmã no banco");
}

principal().then(() => fim("e2e-107 (#113 a lista de onde se cadastra; #114 o aviso das matrículas; #118 a carta de mudança antiga fechada)"))
  .catch((e) => { console.error(e); ok(false, "o roteiro estourou", String(e && e.message)); fim("e2e-107"); });
