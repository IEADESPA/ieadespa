// e2e-113-volta-e-apagamento.js — a volta de quem saiu do rol e o apagamento do que vence (#78, 23/12/2026), contra o SQL Server de verdade. Só dados de mentira:
//  - a volta pela fila de cadastros, com a mesma matrícula: os filhos escolhidos, o cadastro que mudou, o contato que já é de outra ficha, quem está fora do alcance;
//  - a volta pela ficha antiga; duas confirmações juntas; a volta contra o apagamento no mesmo instante;
//  - o apagamento desligado: só conta quem entraria; o abandono homologado antes da ciência nunca entra, nem por uma saída nova;
//  - o apagamento: a carta com 30 dias, a primeira leva e o resto com 1 ano, o que fica para sempre, quem voltou, o recurso em aberto, a rodada repetida e a pessoa que falhou;
//  - o catálogo: toda tabela ligada à pessoa tem a decisão dela em shared/apagamentoSaida.js (TABELAS).
// Roda sobre a cenario-prod com a 231 (`BASE=cenario-prod-231 bash rodar.sh roteiro e2e-113-volta-e-apagamento.js`), sozinho.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-do-e2e-113-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, um, pelaEntrada } = L;

const LOCAL = 991301, GERAL = 991302, FORA = 991303, CARLOS = 991310, BIA = 991311, CAIO = 991312, DORA = 991313, OTTO = 991314, IVO = 991315, NICO = 991316, RITA = 991320, SARA = 991321, TALES = 991322,
  UGO = 991323, VERA = 991324, XICO = 991325, ZECA = 991326, NAIR = 991327, MILTON = 991328, LEVI = 991329, OUTRO = 991330, FALHA = 991331;
const NOME = (n) => `${n} E2E113`;
const dias = (hoje, n) => new Date(Date.parse(`${hoje}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const sim = (r) => !!(r.body && r.body.sucesso === true);
const ficha = (id) => um(`SELECT m.*, CONVERT(char(10), DataSaida, 23) AS Saida, CONVERT(char(10), DataAdmissao, 23) AS Entrada, CONVERT(char(10), DataNascimento, 23) AS Nasc FROM MembroReferencia m WHERE MembroId = ${id}`);
const carta = (id) => um(`SELECT TOP 1 *, CONVERT(char(10), VoltouEm, 23) AS Volta FROM SaidasDoRol WHERE MembroId = ${id} ORDER BY SaidaId DESC`);
function juntos(specs) {
  const t0 = Date.now() + 5000;
  return Promise.all(specs.map((spec) => new Promise((resolve) => {
    const p = require("child_process").spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), L.path.join(__dirname, "worker.js"), JSON.stringify({ t0, ...spec })], { env: process.env });
    let texto = ""; p.stdout.on("data", (d) => { texto += d; });
    p.on("exit", () => { const m = texto.split("\n").find((x) => x.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
}

async function principal() {
  const hoje = L.hojeBr();
  const pool = await L.obterPool();
  await L.importacaoConcluida();
  const api = (m) => require(L.path.join(L.API, "shared", m));
  const { sairDoRol } = api("saidaRol.js"), apagamento = api("apagamentoSaida.js"), storage = api("storage.js");
  const arquivos = [];
  storage.excluirDocumento = async (u) => { arquivos.push(u); return true; };
  storage.excluirFoto = async (id) => { arquivos.push(`foto-${id}`); return true; };
  const [c, outra] = await q("SELECT TOP 2 CongregacaoId AS id, Nome AS nome FROM Congregacoes WHERE Ativa = 1 AND AreaId IS NOT NULL ORDER BY CongregacaoId");
  const pessoa = (id, nome, x = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Sexo, DataNascimento, DataAdmissao, DataBatismo, Telefone, Email, Endereco, EnderecoLogradouro,
      EnderecoCidade, EnderecoUF, NomeMae, NomePai, Cpf, Escolaridade, EstadoCivil, FotoUrl, Origem, IgrejaAnterior, DizimistaFiel, CargoMinisterial, Funcao, FormaAdmissao)
    VALUES (@id, @nome, N'ATIVO', N'EM_COMUNHAO', @c, @sx, @n, '2010-01-03', @b, @t, @e, N'Rua de Mentira, 10', N'Rua de Mentira', N'Belém', N'PA', N'Mãe E2E', N'Pai E2E', @cpf, N'SUPERIOR_COMPLETO', N'CASADO',
      N'https://conta/fotos/x', N'Transferido', N'Outra Igreja', 1, @cargo, N'Porteiro', N'BATISMO')`, { id, nome: NOME(nome), c: x.c || c.id, sx: x.sexo || "M", n: x.nasc || "1978-04-02",
    b: x.batismo === undefined ? "1994-08-10" : x.batismo, t: x.semContato ? null : `(91) 98000-${String(id).slice(-4)}`, e: x.semContato ? null : `e2e${id}@exemplo.test`, cpf: x.semContato ? null : `000${id}00`.padEnd(11, "0").slice(0, 11), cargo: x.cargo || null });
  for (const [id, nome, x] of [[LOCAL, "Lia Local"], [GERAL, "Gina Geral"], [FORA, "Fabio Fora"], [CARLOS, "Carlos Moreira", { cargo: "Diácono", semContato: true }], [BIA, "Beatriz Moreira", { nasc: "2014-02-01", batismo: null, sexo: "F" }],
    [CAIO, "Caio Moreira", { nasc: "2016-02-01", batismo: null }], [DORA, "Dora Volta", { sexo: "F" }], [OTTO, "Otto Duplo"], [IVO, "Ivo Instante"], [NICO, "Nico Contato", { semContato: true }], [RITA, "Rita Trinta", { sexo: "F", cargo: "Diácono" }],
    [SARA, "Sara Um Ano", { sexo: "F" }], [TALES, "Tales Abandono"], [UGO, "Ugo Recurso"], [VERA, "Vera Voltou", { sexo: "F" }], [XICO, "Xico Limite"], [ZECA, "Zeca Atrasado"], [NAIR, "Nair Antiga", { sexo: "F" }], [MILTON, "Milton Antigo"], [LEVI, "Levi Antigo"], [FALHA, "Fausto Falha"], [OUTRO, "Olga Outra", { sexo: "F" }]]) await pessoa(id, nome, x);

  const fator = { via: "CHAVE", em: Date.now() };
  const dados = (nome, nivel, congs, permissoes) => ({ nome: NOME(nome), via: "SENHA", fator, nivel, escopoCongregacoes: congs, permissoes });
  const dLocal = dados("Lia", "CONGREGACAO", [c.nome], ["pessoas"]), local = L.sessao(LOCAL, dLocal);
  const geral = L.sessao(GERAL, dados("Gina", "GLOBAL", "TODAS", ["pessoas", "disciplina", "permissoes"]));
  const deFora = L.sessao(FORA, dados("Fabio", "CONGREGACAO", [outra.nome], ["pessoas"]));
  const pre = async (id, x = {}) => Number((await um(`INSERT INTO PreCadastros (Origem, CongregacaoId, Nome, DataNascimento, Sexo, Telefone, Email, EstadoCivil, Situacao, Pendencias, MembroIdRepetido)
    OUTPUT INSERTED.PreCadastroId AS id SELECT N'SITE', @c, Nome, COALESCE(@n, DataNascimento), Sexo, @t, @e, N'VIUVO', N'CORRECAO', N'NOME_REPETIDO', MembroId FROM MembroReferencia WHERE MembroId = ${id}`,
  { c: x.c || c.id, n: x.nasc || null, t: x.tel || "(91) 98111-0000", e: x.email || `novo${id}@exemplo.test` })).id);
  const ver = (token, id) => pelaEntrada("PreCadastros", { token, id, acao: "volta" });
  const confirmar = (token, id, corpo) => pelaEntrada("PreCadastros", { token, id, acao: "volta", metodo: "POST", corpo });
  const sair = async (id, dia, filhos = []) => { const r = await sairDoRol(pool, { membroId: id, filhos, dia }); if (!r.ok) throw new Error("não saiu: " + JSON.stringify(r)); return r; };
  const atrasar = (id, dia) => q(`UPDATE SaidasDoRol SET DiaSaida = @d WHERE MembroId = ${id}; UPDATE MembroReferencia SET DataSaida = @d WHERE MembroId = ${id}`, { d: dia });
  const rodada = () => apagamento.rotinaDiaria(pool, { hoje });

  console.log("== a volta pela fila ==");
  await q(`INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId, ResponsavelLegal) SELECT ${CARLOS}, x.id, (SELECT TOP 1 TipoVinculoId FROM TiposVinculoFamiliar WHERE Codigo = N'PAI_FILHO'), 1
    FROM (VALUES (${BIA}), (${CAIO})) x(id)`);
  await sair(CARLOS, hoje);
  await sair(BIA, hoje); await sair(CAIO, hoje);
  await q(`UPDATE s SET PedidoComo = N'RESPONSAVEL', PedidoPorMembroId = ${CARLOS}, JuntoComSaidaId = (SELECT SaidaId FROM SaidasDoRol WHERE MembroId = ${CARLOS}) FROM SaidasDoRol s WHERE s.MembroId IN (${BIA}, ${CAIO})`);
  const pCarlos = await pre(CARLOS);
  const lista = await pelaEntrada("PreCadastros", { token: local, query: { caixa: "fila", porPagina: 100 } });
  const naFila = ((lista.body && lista.body.itens) || []).find((x) => x.preCadastroId === pCarlos);
  ok(naFila && naFila.repetido && naFila.repetido.volta === true, "a fila marca que o cadastro é de quem saiu", naFila);
  const v = (await ver(local, pCarlos)).body;
  ok(v.sucesso && v.volta.pessoa.membroId === CARLOS && v.volta.etapa === 0 && v.volta.inteira && v.volta.filhos.length === 2 && v.volta.situacao === "EM_COMUNHAO", "a prévia: a matrícula, a ficha inteira, os dois filhos", v);
  ok(!sim(await ver(deFora, pCarlos)) && !sim(await confirmar(deFora, pCarlos, { versao: v.volta.versao, filhos: [] })) && (await ficha(CARLOS)).Status === "DESLIGADO", "de outra congregação: não vê nem confirma");
  ok(!sim(await confirmar(local, pCarlos, { versao: v.volta.versao, filhos: [OUTRO] })) && (await ficha(CARLOS)).Status === "DESLIGADO", "um filho que não é dele: nada muda");
  ok((await confirmar(local, pCarlos, { versao: "1", filhos: [] })).status === 409, "o cadastro mudou desde que a tela abriu: 409");
  const dois = await juntos([1, 2].map(() => ({ handler: "preCadastros", acao: "volta", id: pCarlos, token: { tipo: "SESSAO", membroId: LOCAL, dados: dLocal }, corpo: { versao: v.volta.versao, filhos: [BIA] } })));
  const f = await ficha(CARLOS), cb = await carta(BIA), cc = await carta(CARLOS);
  ok(dois.filter(sim).length === 1, "duas confirmações juntas: vale uma", dois);
  ok(f.Status === "ATIVO" && f.SituacaoMembro === "EM_COMUNHAO" && f.Entrada === hoje && f.FormaAdmissao === "RECONCILIACAO" && f.CargoMinisterial === null && f.Telefone === "(91) 98111-0000" && f.EstadoCivil === "CASADO",
    "a mesma ficha volta: sem cargo, com a data nova, o telefone que faltava, sem trocar o que ela já tinha", f);
  ok((await ficha(BIA)).Status === "ATIVO" && (await ficha(CAIO)).Status === "DESLIGADO" && cb.Volta === hoje && cc.Volta === hoje && (await carta(CAIO)).Volta === null, "a filha marcada voltou; o filho não marcado, não", [cb.Volta, cc.Volta]);
  ok((await escalar(`SELECT COUNT(*) FROM PreCadastros WHERE PreCadastroId = ${pCarlos} AND Situacao = N'ACEITO' AND MembroIdResultado = ${CARLOS}`)) === 1, "o cadastro ficou aceito com a matrícula de sempre");
  // o contato que já é de outra ficha: nada muda
  await sair(NICO, hoje);
  const pNico = await pre(NICO, { email: `e2e${OUTRO}@exemplo.test` });
  const rNico = await confirmar(local, pNico, { filhos: [] });
  ok(rNico.status === 200 && !sim(rNico) && /já está em outra ficha/.test(rNico.body.mensagem) && (await ficha(NICO)).Status === "DESLIGADO" && (await carta(NICO)).Volta === null, "o e-mail já é de outra ficha: diz isso e nada muda", rNico.body);
  // o homônimo
  await sair(OTTO, hoje);
  ok(!sim(await ver(local, await pre(OTTO, { nasc: "1999-09-09" }))), "o mesmo nome com outro nascimento não é volta");

  console.log("== a volta pela ficha ==");
  await sair(DORA, hoje);
  const rd = await pelaEntrada("GestaoPessoas", { token: geral, metodo: "POST", corpo: { membroId: DORA, nome: NOME("Dora Volta"), congregacaoId: c.id, status: "ATIVO", situacaoMembro: "EM_COMUNHAO", dataNascimento: "1978-04-02" } });
  ok(sim(rd) && (await ficha(DORA)).Status === "ATIVO" && (await carta(DORA)).Volta === hoje, "a secretaria reativou pela ficha: a saída se fecha", rd.body);

  console.log("== o apagamento ==");
  const TRINTA = dias(hoje, -31), ANO = dias(hoje, -367);
  // Rita e Sara com o que cada tabela pede; as duas levas são medidas nas duas
  const trilha = Number((await um("INSERT INTO Trilhas (Nome) OUTPUT INSERTED.TrilhaId AS id VALUES (N'Trilha E2E113')")).id);
  const modulo = Number((await um(`INSERT INTO TrilhaModulos (TrilhaId, Ordem, Titulo) OUTPUT INSERTED.ModuloId AS id VALUES (${trilha}, 1, N'M1')`)).id);
  const equipe = Number((await um(`INSERT INTO EscalasEquipes (Nome, CongregacaoId, LiderMembroId) OUTPUT INSERTED.EquipeId AS id VALUES (N'Equipe E2E113', ${c.id}, ${OUTRO})`)).id);
  const servico = Number((await um(`INSERT INTO EscalasServicos (CongregacaoId, DataHora) OUTPUT INSERTED.ServicoId AS id VALUES (${c.id}, '2026-01-10T19:00:00')`)).id);
  const encher = async (id) => q(`
    INSERT INTO Consagracoes (MembroId, Assunto, Modalidade) VALUES (@m, N'Diácono', N'INDICACAO');
    DECLARE @consagracao INT = SCOPE_IDENTITY();
    -- o cargo que veio da consagração feita pelo sistema aponta para ela
    INSERT INTO CargosMinisteriaisHistorico (MembroId, Cargo, Desde, Ate, Origem, ConsagracaoId) SELECT @m, N'Diácono', '2015-01-01', '2020-01-01', N'CONSAGRACAO', ConsagracaoId FROM Consagracoes WHERE Numero = @consagracao;
    INSERT INTO AnexosGenericos (Tabela, RegistroId, NomeArquivo, Url, MimeType) VALUES (N'Consagracoes', @consagracao, N'rg.pdf', N'https://conta/documentos/doc-' + CAST(@m AS NVARCHAR(12)), N'application/pdf');
    INSERT INTO MembrosMinisterios (MembroId, DepartamentoId, EncerradoEm) SELECT TOP 1 @m, DepartamentoId, SYSUTCDATETIME() FROM Departamentos;
    INSERT INTO EbdTurmaProfessores (TurmaId, MembroId, Ativo, EncerradoEm) SELECT TOP 1 TurmaId, @m, 0, SYSUTCDATETIME() FROM EbdTurmas;
    INSERT INTO EscalasEquipeMembros (EquipeId, MembroId, Ativo) VALUES (${equipe}, @m, 0);
    INSERT INTO EscalasAlocacoes (ServicoId, EquipeId, MembroId) VALUES (${servico}, ${equipe}, @m);
    INSERT INTO EscalasTrocas (AlocacaoOrigemId, MembroDestinoId, SolicitadaPorMembroId) VALUES (SCOPE_IDENTITY(), ${OUTRO}, @m);
    INSERT INTO EscalasIndisponibilidades (MembroId, DataInicio, DataFim) VALUES (@m, '2025-01-01', '2025-01-05');
    INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId) SELECT TOP 1 @m, ${OUTRO}, TipoVinculoId FROM TiposVinculoFamiliar;
    INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId) SELECT TOP 1 ${OUTRO}, @m, TipoVinculoId FROM TiposVinculoFamiliar;
    INSERT INTO MembroPins (MembroId, PinHash) VALUES (@m, N'mentira');
    INSERT INTO SenhasPessoa (MembroId, SenhaHash) VALUES (@m, N'mentira');
    INSERT INTO ChavesAcesso (MembroId, CredencialId, ChavePublica) VALUES (@m, N'cred-' + CAST(@m AS NVARCHAR(12)), N'mentira');
    INSERT INTO DesafiosWebAuthn (MembroId, Tipo, Desafio, ExpiraEm) VALUES (@m, N'LOGIN', N'd', SYSUTCDATETIME());
    INSERT INTO CodigosAcessoMembro (MembroId, CodigoHash, ExpiraEm) VALUES (@m, N'h', SYSUTCDATETIME());
    INSERT INTO PushInscricoesMembro (MembroId, Endpoint, P256dh, Auth) VALUES (@m, N'https://push/' + CAST(@m AS NVARCHAR(12)), N'p', N'a');
    INSERT INTO SolicitacoesEdicaoPessoa (MembroId, AnexoNome, AnexoTipo) VALUES (@m, N'sug-1234567890-' + CAST(@m AS NVARCHAR(12)), N'image/png');
    INSERT INTO SolicitacoesEdicaoCampos (SolicitacaoId, NomeCampo, ValorProposto) VALUES (SCOPE_IDENTITY(), N'telefone', N'(91) 90000-0000');
    INSERT INTO PreCadastros (Origem, CongregacaoId, Nome, Telefone, Email, Situacao, MembroIdResultado) VALUES (N'SITE', ${c.id}, N'Pré', N'(91) 90000-0000', N'pre@exemplo.test', N'ACEITO', @m);
    INSERT INTO MarcosMembro (MembroId, Tipo, Descricao) VALUES (@m, N'CONVERSAO', N'Converteu-se');
    INSERT INTO CandidatosBatismo (MembroId) VALUES (@m);
    INSERT INTO Casamentos (MembroId, MembroConjugeId, Modalidade, DataCasamento) VALUES (@m, ${OUTRO}, N'RELIGIOSO', '2012-01-01');
    INSERT INTO Casamentos (MembroId, NomeConjuge, Modalidade, DataCasamento) VALUES (@m, N'Fulano de Fora', N'RELIGIOSO', '2002-01-01');
    INSERT INTO ApresentacoesCrianca (NomeCrianca, DataNascimento, MembroIdPai, MembroIdMae, Modalidade, DataApresentacao) VALUES (N'Criança A', '2015-01-01', @m, ${OUTRO}, N'TEMPLO', '2015-03-01'), (N'Criança B', '2016-01-01', @m, NULL, N'TEMPLO', '2016-03-01');
    INSERT INTO EbdAlunos (MembroId, TurmaId, Matricula) SELECT TOP 1 @m, TurmaId, N'E113-' + CAST(@m AS NVARCHAR(12)) FROM EbdTurmas;
    INSERT INTO TrilhaMatriculas (TrilhaId, MembroId) VALUES (${trilha}, @m);
    DECLARE @mat INT = SCOPE_IDENTITY();
    INSERT INTO TrilhaModuloConclusoes (MatriculaId, ModuloId, ConcluidoEm, CargaHorariaRegistrada) VALUES (@mat, ${modulo}, '2024-01-01', 2);
    INSERT INTO CertificadosEmitidos (MembroId, Titulo, Protocolo, TrilhaMatriculaId) VALUES (@m, N'Trilha', N'P113-' + CAST(@m AS NVARCHAR(12)), @mat);
    INSERT INTO AFMCursoMatriculas (CursoId, MembroId, DataInicio) SELECT TOP 1 CursoId, @m, '2024-01-01' FROM AFMCursos;
    INSERT INTO CredenciaisEclesiasticas (MembroId, Via, Codigo, Situacao, EncerradaEm) VALUES (@m, 1, N'CR113-' + CAST(@m AS NVARCHAR(12)), N'CANCELADA', SYSUTCDATETIME());
    INSERT INTO CarteirinhasQr (Codigo, MembroId) VALUES (N'QR113-' + CAST(@m AS NVARCHAR(12)) + N'-abc', @m);
    INSERT INTO CarteirinhasPedidos (MembroId, Motivo, PedidoPor) VALUES (@m, N'NOVA', ${OUTRO});
    INSERT INTO ConquistasDesbloqueadas (ConquistaId, MembroId) SELECT TOP 1 ConquistaId, @m FROM CatalogoConquistas;
    INSERT INTO ConquistasEventos (MembroId, TipoEvento, OcorridoEm) SELECT TOP 1 @m, TipoEvento, '2024-01-01' FROM ConquistaTiposEvento;
    INSERT INTO TransferenciasCongregacao (MembroId, CongregacaoOrigemId, CongregacaoDestinoId, Regra, PedidoComo, PedidoPor, Situacao, CanceladoEm, CanceladoPor) VALUES (@m, ${c.id}, ${outra.id}, N'GERAL', N'GERAL', ${OUTRO}, N'CANCELADA', SYSUTCDATETIME(), ${OUTRO});
    INSERT INTO FichasPendencias (MembroId, Tipo, OutroMembroId) VALUES (${OUTRO}, N'REPETIDA', @m);
    INSERT INTO CasosCadastroGeral (Tipo, MembroIdExistente) VALUES (N'NOME_FORA_DO_ESCOPO', @m);
    INSERT INTO CartasTransito (MembroId, Tipo) VALUES (@m, N'RECOMENDACAO');
    INSERT INTO LicencasCandidatura (MembroId, DataPleito, DataInicioLicenca, Status) VALUES (@m, '2024-10-06', '2024-04-06', N'RETORNADO');
    INSERT INTO TentativasContatoAbandono (MembroId, CanalId, DataTentativa) SELECT TOP 1 @m, CanalId, '2024-01-01' FROM CanaisOficiaisComunicacao;
    INSERT INTO Notificacoes (RegraChave, DestinatarioMembroId, Titulo, Mensagem, Categoria) SELECT TOP 1 Chave, @m, N't', N'm', N'GERAL' FROM NotificacaoRegras;
    INSERT INTO Dizimistas (CongregacaoId, Nome, MembroId) VALUES (${c.id}, N'Dizimista', @m);`, { m: id });
  const naTabela = async (tabela, id) => {
    const col = { EscalasTrocas: "SolicitadaPorMembroId", Notificacoes: "DestinatarioMembroId", CasosCadastroGeral: "MembroIdExistente", FichasPendencias: "OutroMembroId" }[tabela] || (tabela === "ApresentacoesCrianca" ? "MembroIdPai" : "MembroId");
    return Number(await escalar(`SELECT COUNT(*) FROM ${tabela} WHERE ${col} = ${id}`));
  };
  const T1 = ["CargosMinisteriaisHistorico", "Consagracoes", "MembrosMinisterios", "EbdTurmaProfessores", "EscalasEquipeMembros", "EscalasAlocacoes", "EscalasTrocas", "EscalasIndisponibilidades", "VinculosFamiliares", "MembroPins",
    "SenhasPessoa", "ChavesAcesso", "DesafiosWebAuthn", "CodigosAcessoMembro", "PushInscricoesMembro", "SolicitacoesEdicaoPessoa"];
  const T2 = ["MarcosMembro", "ApresentacoesCrianca", "EbdAlunos", "TrilhaMatriculas", "CertificadosEmitidos", "AFMCursoMatriculas", "CredenciaisEclesiasticas", "CarteirinhasQr", "CarteirinhasPedidos",
    "ConquistasDesbloqueadas", "ConquistasEventos", "TransferenciasCongregacao", "FichasPendencias", "CasosCadastroGeral", "CartasTransito", "LicencasCandidatura", "TentativasContatoAbandono", "Notificacoes"];
  const contar = async (ts, id) => { const r = {}; for (const t of ts) r[t] = await naTabela(t, id); return r; };
  const comLinha = (r) => Object.keys(r).filter((k) => r[k] > 0), semLinha = (r) => Object.keys(r).filter((k) => r[k] === 0);

  for (const id of [RITA, SARA, VERA, XICO, ZECA]) { await sair(id, hoje); await atrasar(id, { [RITA]: TRINTA, [SARA]: TRINTA, [VERA]: TRINTA, [XICO]: dias(hoje, -30), [ZECA]: ANO }[id]); }
  for (const id of [RITA, SARA, VERA, XICO, ZECA]) await encher(id);
  await q(`UPDATE MembroReferencia SET Status = N'ATIVO' WHERE MembroId = ${VERA}; UPDATE SaidasDoRol SET VoltouEm = '${dias(hoje, -5)}' WHERE MembroId = ${VERA}`);
  for (const [id, recurso, resultado] of [[TALES, 1, "MANTIDO"], [UGO, 1, null]]) {
    await q(`UPDATE MembroReferencia SET Status = N'DESLIGADO', SituacaoMembro = N'SEM_COMUNHAO', DataSaida = '${TRINTA}', MotivoSaida = N'ABANDONO_MATERIAL' WHERE MembroId = ${id};
      INSERT INTO ProcedimentosAbandono (MembroId, Status, DataNotificacao, DataHomologacao, CienciaEm, RecursoInterposto, ResultadoRecurso, CargosNaSaida) VALUES (${id}, N'HOMOLOGADO', '2025-01-01', '${TRINTA}', '${TRINTA}', ${recurso}, @r, N'["Tesoureiro"]')`, { r: resultado });
  }
  // o abandono homologado há 400 dias, de antes da ciência: Nair voltou e foi desligada hoje pelo caminho antigo; Milton voltou e saiu com carta há 31 dias; Levi, com a ciência, saiu com carta hoje
  const ANTIGO = dias(hoje, -400);
  for (const id of [NAIR, MILTON, LEVI]) await q(`INSERT INTO ProcedimentosAbandono (MembroId, Status, DataNotificacao, DataHomologacao, CienciaEm) VALUES (${id}, N'HOMOLOGADO', '2025-01-01', '${ANTIGO}', @c)`, { c: id === LEVI ? ANTIGO : null });
  await q(`UPDATE MembroReferencia SET Status = N'DESLIGADO', DataSaida = '${hoje}', MotivoSaida = N'DESLIGAMENTO' WHERE MembroId = ${NAIR}`);
  await sair(MILTON, hoje); await atrasar(MILTON, TRINTA); await sair(LEVI, hoje);
  await q(`UPDATE CandidatosBatismo SET Status = N'BATIZADO', ParecerObservacao = N'Parecer de mentira' WHERE MembroId = ${SARA}`);
  ok(semLinha(await contar([...T1, ...T2], RITA)).length === 0, "o teste encheu todas as tabelas que mede", semLinha(await contar([...T1, ...T2], RITA)));
  const veraAntes = JSON.stringify(await contar([...T1, ...T2], VERA));

  const r0 = await rodada();
  ok(r0.ligado === false && r0.falhas.length === 0 && JSON.stringify(r0.entrariam) === JSON.stringify({ cartas: 5, etapa1: 4, etapa2: 1 }) && (await ficha(RITA)).Telefone !== null && (await carta(ZECA)).Conteudo !== null,
    "desligado (como nasce): conta quem entraria e não apaga nada", r0);
  await q("UPDATE PoliticasRetencao SET Ativo = 1 WHERE Categoria = @l", { l: apagamento.LIGADO });
  const r1 = await rodada();
  ok(r1.ligado && r1.falhas.length === 0 && r1.naoApagadas === 0 && r1.cartas === 5 && r1.etapa1 === 4 && r1.etapa2 === 1, "a rodada: 5 cartas vencidas, 4 primeiras levas (três cartas e um abandono), 1 atrasado com as duas", r1);
  const fNair = await ficha(NAIR), fMilton = await ficha(MILTON), fLevi = await ficha(LEVI);
  ok(fNair.Telefone !== null && fNair.Cpf !== null && fNair.EstadoCivil !== null, "o abandono antigo, sem a ciência, não apaga a ficha de quem saiu depois por outro caminho", fNair);
  ok(fMilton.Telefone === null && fMilton.Cpf !== null && fMilton.EstadoCivil !== null && Number((await carta(MILTON)).EtapaApagamento) === 1, "a saída nova conta do dia dela, não do abandono antigo", fMilton);
  ok(fLevi.Telefone !== null && (await carta(LEVI)).Conteudo !== null, "com uma saída mais nova, a antiga não conta", fLevi);
  const c1 = await carta(RITA), f1 = await ficha(RITA);
  ok(c1.Conteudo === null && c1.DestinoCidade === null && c1.ConteudoApagadoEm && c1.Protocolo && c1.ImpressaoDigital && Number(c1.EtapaApagamento) === 1, "a carta vence: ficam o protocolo e a impressão digital");
  ok(comLinha(await contar(T1, RITA)).length === 0, "30 dias: os cargos, as escalas, a família e a entrada no aplicativo saíram", comLinha(await contar(T1, RITA)));
  ok(semLinha(await contar(T2, RITA)).length === 0, "30 dias: o resto do histórico continua", semLinha(await contar(T2, RITA)));
  ok([f1.Telefone, f1.Email, f1.Endereco, f1.EnderecoLogradouro, f1.EnderecoCidade, f1.NomeMae, f1.NomePai, f1.CargoMinisterial, f1.Funcao].every((x) => x === null) && f1.Cpf && f1.DataBatismo && f1.EstadoCivil && f1.FotoUrl,
    "30 dias: a ficha sem contato nem filiação, com o resto", f1);
  ok((await escalar(`SELECT COUNT(*) FROM PreCadastros WHERE MembroIdResultado = ${RITA} AND (Telefone IS NOT NULL OR Email IS NOT NULL)`)) === 0 && arquivos.includes(`https://conta/documentos/doc-${RITA}`) && arquivos.includes(`sug-1234567890-${RITA}`)
    && !arquivos.includes(`foto-${RITA}`), "30 dias: o contato do cadastro do site e os documentos saíram; a foto espera", arquivos);
  ok((await escalar(`SELECT COUNT(*) FROM ProcedimentosAbandono WHERE MembroId = ${TALES} AND EtapaApagamento = 1 AND CargosNaSaida IS NULL`)) === 1 && (await ficha(TALES)).Telefone === null, "o abandono com o recurso negado: a mesma conta");
  ok((await ficha(UGO)).Telefone !== null, "o recurso sem resposta: nada é apagado");
  ok((await ficha(XICO)).Telefone !== null && (await carta(XICO)).Conteudo !== null, "no 30º dia, ainda tudo inteiro");
  ok(JSON.stringify(await contar([...T1, ...T2], VERA)) === veraAntes && (await ficha(VERA)).Telefone !== null && (await carta(VERA)).Conteudo === null, "quem voltou não perde nada; só a carta antiga vence");
  // o que a tela mostra (r29-guardado)
  const guardado = async (token, id) => (await pelaEntrada("SaidasDoRol", { token, acao: "guardado", id })).body;
  const gRita = await guardado(local, RITA), gUgo = await guardado(geral, UGO);
  ok(gRita.sucesso && gRita.etapa === 1 && gRita.leva1.feita && gRita.leva1.dia === hoje && !gRita.leva2.feita && gRita.cartaId === null && gUgo.esperaRecurso === true && gUgo.como === "ABANDONO", "o guardado: a 1ª leva feita hoje, a carta vencida; o recurso espera", [gRita, gUgo]);
  ok((await guardado(local, XICO)).cartaId !== null && !(await guardado(deFora, RITA)).sucesso && !(await guardado(local, VERA)).sucesso && !(await guardado(local, OUTRO)).sucesso, "o guardado: no prazo, a carta abre; de fora, quem voltou e quem não saiu: não há");
  const nomes = async (token) => { const b = (await pelaEntrada("SaidasDoRol", { token, acao: "guardados" })).body; return (b.itens || []).map((i) => i.membroId); };
  const daqui = await nomes(local), deLa = await nomes(deFora);
  ok([RITA, SARA, TALES, UGO, XICO, ZECA, CAIO].every((id) => daqui.includes(id)) && ![VERA, CARLOS, BIA].some((id) => daqui.includes(id)) && ![RITA, UGO].some((id) => deLa.includes(id)) && (await nomes(geral)).includes(RITA), "a lista: quem saiu daqui, sem quem voltou; a outra congregação não vê", [daqui, deLa]);
  const r2 = await rodada();
  ok(r2.falhas.length === 0 && r2.cartas + r2.etapa1 + r2.etapa2 === 0, "a rodada repetida não faz nada", r2);

  await atrasar(SARA, ANO);
  const r3 = await rodada();
  ok(r3.falhas.length === 0 && r3.etapa2 === 1 && r3.etapa1 === 0, "1 ano: a segunda leva de quem já fez a primeira", r3);
  for (const [id, nome] of [[SARA, "em duas rodadas"], [ZECA, "atrasado, numa só"]]) {
    const x = await ficha(id), quem = `1 ano (${nome})`;
    ok(comLinha(await contar([...T1, ...T2], id)).length === 0, `${quem}: as duas levas inteiras`, comLinha(await contar([...T1, ...T2], id)));
    const ficou = Object.entries(x).filter(([, val]) => val !== null).map(([k]) => k).filter((k) => !["MembroId", "Nome", "NomeChave", "EmailChave", "TelefoneChave", "CongregacaoId", "Status", "SituacaoMembro", "DataNascimento", "DataAdmissao", "DataBatismo", "Entrada", "DataSaida", "MotivoSaida", "CriadoEm", "Saida", "Nasc"].includes(k));
    ok(ficou.length === 0 && x.EmailChave === `#${id}` && x.TelefoneChave === `#${id}` && x.Nome && x.Nasc === "1978-04-02" && x.Entrada === "2010-01-03" && x.DataBatismo && x.Saida === ANO && x.MotivoSaida === "CARTA_MUDANCA" && Number(x.CongregacaoId) === Number(c.id), `${quem}: da ficha, só o nome, a matrícula, o nascimento, a admissão, o batismo e a saída`, ficou);
    ok((await naTabela("Casamentos", id)) === 2, `${quem}: o livro de casamentos fica`);
    ok(arquivos.includes(`foto-${id}`) && (await naTabela("Dizimistas", id)) === 1, `${quem}: a foto saiu; os dízimos ficam para a contabilidade`);
  }
  const batizada = await um(`SELECT Status, ParecerObservacao FROM CandidatosBatismo WHERE MembroId = ${SARA}`);
  ok(batizada && batizada.Status === "BATIZADO" && batizada.ParecerObservacao === null && (await naTabela("CandidatosBatismo", ZECA)) === 0, "o livro de batismos fica, sem o parecer; quem não se batizou sai", batizada);
  ok((await escalar(`SELECT COUNT(*) FROM ApresentacoesCrianca WHERE MembroIdMae = ${OUTRO} AND MembroIdPai IS NULL`)) === 2 && (await escalar("SELECT COUNT(*) FROM EbdAlunos WHERE NomeNaoMembro LIKE N'Aluno anonimizado #%' AND Matricula LIKE N'E113-%'")) === 2,
    "a apresentação continua com a mãe, e a presença da EBD sem dizer de quem");
  const trilhaAud = await q(`SELECT DadosDepois FROM AuditoriaGenerica WHERE Acao LIKE N'Apagou%' AND DadosDepois LIKE N'%${SARA}%'`).catch(() => null);
  ok(trilhaAud === null || (trilhaAud.length === 2 && !/E2E113|exemplo.test/.test(JSON.stringify(trilhaAud))), "a trilha guarda os dois atos, sem os dados", trilhaAud);

  await q(`INSERT INTO LancamentosTesouraria (CongregacaoId, DizimistaId, TermoNumero, Tipo, Valor, FormaPagamento, MesReferencia, RegistradoPor) SELECT CongregacaoId, DizimistaId, 991300 + z.n, N'DIZIMO', 10, N'PIX', z.mes, ${LOCAL}
    FROM Dizimistas CROSS JOIN (VALUES (1, '2019-03'), (2, '2024-11')) z(n, mes) WHERE MembroId = ${ZECA}`);
  const gz = await guardado(local, ZECA);
  ok(gz.sucesso && gz.etapa === 2 && gz.leva1.feita && gz.leva2.feita && gz.pessoa.sexo === null && gz.pessoa.nascimento === "1978-04-02" && JSON.stringify(gz.dizimos) === JSON.stringify({ de: 2019, ate: 2024 }), "o guardado depois de 1 ano: só os anos dos dízimos", gz);

  console.log("== depois de anos ==");
  const vs = (await ver(geral, await pre(SARA, { tel: "(91) 98222-0000" }))).body;
  ok(vs.sucesso && vs.volta.etapa === 2 && vs.volta.inteira === false && vs.volta.cargos.length === 0 && vs.volta.situacao === "EM_COMUNHAO", "a volta depois do apagamento é reconhecida pelo nome e pelo nascimento", vs);
  ok(sim(await confirmar(geral, vs.volta.preCadastroId, { filhos: [] })) && (await ficha(SARA)).Telefone === "(91) 98222-0000" && (await ficha(SARA)).EstadoCivil === "VIUVO" && (await rodada()).etapa2 === 0 && (await ficha(SARA)).Telefone !== null,
    "volta com o que veio no cadastro, e o apagamento não a alcança mais");

  console.log("== a pessoa que falhou ==");
  const papelGeral = await escalar("SELECT TOP 1 PapelId FROM Papeis WHERE Nivel = N'GLOBAL' AND ',' + REPLACE(Permissoes, ' ', '') + ',' LIKE N'%,pessoas,%' ORDER BY PapelId");
  await q(`INSERT INTO Lideranca (MembroId, Tipo, Escopo, PapelId, EscopoTipo, EscopoId) VALUES (${GERAL}, N'Secretária', N'geral', @p, N'GLOBAL', NULL)`, { p: papelGeral });
  await sair(FALHA, hoje); await atrasar(FALHA, TRINTA); await encher(FALHA);
  await sair(LOCAL, hoje); await atrasar(LOCAL, TRINTA);
  await q(`CREATE TRIGGER TR_E2E113_Falha ON MembrosMinisterios AFTER DELETE AS IF EXISTS (SELECT 1 FROM deleted WHERE MembroId = ${FALHA}) THROW 51000, N'falha de mentira', 1`);
  const f1a = await rodada(), f1b = await rodada();
  ok(f1a.naoApagadas === 1 && f1a.etapa1 === 1 && f1a.falhas.length === 0 && (await ficha(LOCAL)).Telefone === null && f1b.naoApagadas === 1 && f1b.etapa1 === 0, "a falha de uma pessoa não para as outras nem derruba a rotina", [f1a, f1b]);
  ok((await ficha(FALHA)).Telefone !== null && (await naTabela("Consagracoes", FALHA)) === 1 && Number((await carta(FALHA)).EtapaApagamento) === 0, "a ficha que falhou continua inteira: nada pela metade");
  ok((await escalar(`SELECT COUNT(*) FROM Notificacoes WHERE RegraChave = N'SAIDA_NAO_APAGADA' AND DestinatarioMembroId = ${GERAL} AND ReferenciaId = ${FALHA}`)) === 1, "a Geral recebe um aviso só, e não um por dia");
  await q("DROP TRIGGER TR_E2E113_Falha");
  ok((await rodada()).etapa1 === 1 && (await ficha(FALHA)).Telefone === null, "resolvida a causa, a rodada seguinte termina");
  await q(`UPDATE MembroReferencia SET Status = N'ATIVO' WHERE MembroId = ${LOCAL}; UPDATE SaidasDoRol SET VoltouEm = '${hoje}' WHERE MembroId = ${LOCAL}`);

  console.log("== a volta contra o apagamento ==");
  await sair(IVO, hoje); await atrasar(IVO, TRINTA);
  const pIvo = await pre(IVO, { tel: "(91) 98333-0000" });
  const corrida = await juntos([{ handler: "preCadastros", acao: "volta", id: pIvo, token: { tipo: "SESSAO", membroId: LOCAL, dados: dLocal }, corpo: { filhos: [] } }, { funcao: { modulo: "apagamentoSaida", nome: "rotinaDiaria", args: [{ hoje }] } }]);
  const fi = await ficha(IVO), ci = await carta(IVO), etapa = Number(ci.EtapaApagamento);
  ok(sim(corrida[0]) && fi.Status === "ATIVO" && fi.Telefone !== null && ci.Volta === hoje && (etapa === 1 ? fi.NomeMae === null : fi.NomeMae !== null), `no mesmo instante: um espera o outro, e a ficha fica coerente (o apagamento ${etapa ? "veio antes" : "parou"})`, [corrida, etapa]);

  console.log("== o catálogo ==");
  const decididas = new Set(Object.values(apagamento.TABELAS).flat());
  // a pessoa de quem o registro fala; as colunas de quem registrou, decidiu ou assinou ("...Por", "...PorMembroId") são trilha
  const ligadas = [...new Set((await q(`SELECT OBJECT_NAME(k.parent_object_id) AS t, c.name AS c FROM sys.foreign_key_columns k
    JOIN sys.columns c ON c.object_id = k.parent_object_id AND c.column_id = k.parent_column_id WHERE k.referenced_object_id = OBJECT_ID(N'MembroReferencia')`))
    .filter((x) => !/(Por|PorId|PorMembroId)$/.test(x.c)).map((x) => x.t))].filter((t) => t !== "MembroReferencia");
  const faltam = ligadas.filter((t) => !decididas.has(t)), sobram = [...decididas].filter((t) => !ligadas.includes(t));
  ok(ligadas.length > 100 && faltam.length === 0 && sobram.length === 0, "toda tabela ligada à pessoa tem a decisão do que acontece com ela", { faltam, sobram });

  fim("e2e-113 a volta e o apagamento");
}
principal().catch((e) => { console.error(e); process.exit(1); });
