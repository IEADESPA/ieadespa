// e2e-113-volta-e-apagamento.js — a volta de quem saiu do rol e o apagamento do que vence (#78, 23/12/2026), contra o SQL Server de verdade. Só dados de mentira:
//  - a volta pela fila de cadastros, com a mesma matrícula: os filhos escolhidos, o cadastro que mudou, o contato que já é de outra ficha, quem está fora do alcance;
//  - a volta pela ficha antiga; duas confirmações juntas; a volta contra o apagamento no mesmo instante;
//  - o apagamento nasce ligado; desligado na tela, só conta quem entraria; o abandono homologado antes da ciência nunca entra, nem por uma saída nova;
//  - o apagamento: a carta com 30 dias, a primeira leva e, com 1 ano, tudo: só o nome e a matrícula ficam; quem voltou, o recurso em aberto, a rodada repetida, duas rodadas juntas e a
//    pessoa que falhou; quem faleceu e quem saiu pela ficha antiga;
//  - o falecimento de quem tinha uma saída antiga aberta conta do registro; o arquivo que o armazenamento não apagou, ou que ficou porque o processo caiu, sai no dia seguinte;
//  - a trilha: o endereço não entra nela, e o apagamento não mexe nas linhas que já existem;
//  - o acesso por e-mail (#356): quem saiu não cria a senha pelo botão antigo, não recebe acesso novo nem o que estava na fila, e com 30 dias os envios saem;
//  - a guarda: o nome sai do recibo e o processo sai no dia certo, e nem um dia antes;
//  - a exclusão que o CEI ainda não homologou: a carta sai na hora, em observação;
//  - o catálogo: toda tabela ligada à pessoa tem a decisão dela em shared/apagamentoSaida.js (TABELAS).
// Roda sobre uma base com a migração 521 (`BASE=cenario-saida-521 bash rodar.sh roteiro e2e-113-volta-e-apagamento.js`), sozinho.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-do-e2e-113-" + "x".repeat(24);
const L = require("./lib");
const { ok, fim, q, escalar, um, pelaEntrada } = L;

const LOCAL = 991301, GERAL = 991302, FORA = 991303, CARLOS = 991310, BIA = 991311, CAIO = 991312, DORA = 991313, OTTO = 991314, IVO = 991315, NICO = 991316, RITA = 991320, SARA = 991321, TALES = 991322,
  UGO = 991323, VERA = 991324, XICO = 991325, ZECA = 991326, NAIR = 991327, MILTON = 991328, LEVI = 991329, OUTRO = 991330, FALHA = 991331, JOSE = 991332, PAULO = 991333,
  MARTA = 991334, NEUSA = 991335, OLAVO = 991336, QUITO = 991337, RUTE = 991338;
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
    [SARA, "Sara Um Ano", { sexo: "F" }], [TALES, "Tales Abandono"], [UGO, "Ugo Recurso"], [VERA, "Vera Voltou", { sexo: "F" }], [XICO, "Xico Limite"], [ZECA, "Zeca Atrasado"], [NAIR, "Nair Antiga", { sexo: "F" }], [MILTON, "Milton Antigo"], [LEVI, "Levi Antigo"], [FALHA, "Fausto Falha"], [OUTRO, "Olga Outra", { sexo: "F" }], [JOSE, "José Falecido"], [PAULO, "Paulo Excluído"],
    [MARTA, "Marta Reativada", { sexo: "F" }], [NEUSA, "Neusa Reativada", { sexo: "F" }], [OLAVO, "Olavo Arquivo"], [QUITO, "Quito Queda"], [RUTE, "Rute Botão", { sexo: "F" }]]) await pessoa(id, nome, x);

  const fator = { via: "CHAVE", em: Date.now() };
  const dados = (nome, nivel, congs, permissoes) => ({ nome: NOME(nome), via: "SENHA", fator, nivel, escopoCongregacoes: congs, permissoes });
  const dLocal = dados("Lia", "CONGREGACAO", [c.nome], ["pessoas"]), local = L.sessao(LOCAL, dLocal);
  const geral = L.sessao(GERAL, dados("Gina", "GLOBAL", "TODAS", ["pessoas", "disciplina", "permissoes", "auditoria"]));
  const deFora = L.sessao(FORA, dados("Fabio", "CONGREGACAO", [outra.nome], ["pessoas"]));
  const pre = async (id, x = {}) => Number((await um(`INSERT INTO PreCadastros (Origem, CongregacaoId, Nome, DataNascimento, Sexo, Telefone, Email, EstadoCivil, Situacao, Pendencias, MembroIdRepetido)
    OUTPUT INSERTED.PreCadastroId AS id SELECT N'SITE', @c, Nome, COALESCE(@n, DataNascimento), Sexo, @t, @e, N'VIUVO', N'CORRECAO', N'NOME_REPETIDO', MembroId FROM MembroReferencia WHERE MembroId = ${id}`,
  { c: x.c || c.id, n: x.nasc || null, t: x.tel || "(91) 98111-0000", e: x.email || `novo${id}@exemplo.test` })).id);
  const ver = (token, id) => pelaEntrada("PreCadastros", { token, id, acao: "volta" });
  const confirmar = (token, id, corpo) => pelaEntrada("PreCadastros", { token, id, acao: "volta", metodo: "POST", corpo });
  const sair = async (id, dia, filhos = []) => { const r = await sairDoRol(pool, { membroId: id, filhos, dia }); if (!r.ok) throw new Error("não saiu: " + JSON.stringify(r)); return r; };
  const atrasarFila = (id, dia) => q(`UPDATE ApagamentoDoRol SET ContaDe = @d WHERE MembroId = ${id}`, { d: dia });
  const atrasar = (id, dia) => q(`UPDATE SaidasDoRol SET DiaSaida = @d WHERE MembroId = ${id}; UPDATE MembroReferencia SET DataSaida = @d WHERE MembroId = ${id}`, { d: dia });
  const rodada = () => apagamento.rotinaDiaria(pool, { hoje, orcamentoMs: 120000 });
  const fila = async (id) => (await um(`SELECT CONVERT(char(10), ContaDe, 23) AS Conta, CONVERT(char(10), ApagadoEm, 23) AS Apagado FROM ApagamentoDoRol WHERE MembroId = ${id}`)) || {};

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
  const importacao = Number((await um(`INSERT INTO ImportacoesMembros (Situacao, HashArquivo, CriadaPor, DescartadaEm) OUTPUT INSERTED.ImportacaoId AS id VALUES (N'DESCARTADA', REPLICATE('a', 64), ${GERAL}, SYSUTCDATETIME())`)).id);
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
    INSERT INTO AcessosPorEmail (MembroId, EnviadoPor) VALUES (@m, ${OUTRO});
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
    INSERT INTO Dizimistas (CongregacaoId, Nome, MembroId) VALUES (${c.id}, N'Dizimista', @m);
    -- os cargos, os acessos e as provas
    INSERT INTO Lideranca (MembroId, Tipo) VALUES (@m, N'Antigo');
    INSERT INTO DelegacoesAcesso (LiderancaId, DeleganteMembroId, DelegadoMembroId, DataInicio, DataFim, Status) VALUES (SCOPE_IDENTITY(), @m, ${OUTRO}, '2024-01-01', '2024-01-02', N'CANCELADA');
    INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, DataInicio, DataFim) SELECT TOP 1 OrgaoId, @m, N'ELETIVO', '2020-01-01', '2021-01-01' FROM Orgaos;
    INSERT INTO ComissaoMembros (Sigla, MembroId, DataInicio, DataFim) VALUES (N'CCJ', @m, '2020-01-01', '2021-01-01');
    INSERT INTO EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, MembroId, Inicio, Fim, EncerradoEm, Motivo) SELECT TOP 1 CargoId, 1, N'CONGREGACAO', ${c.id}, @m, '2025-01-01', '2025-12-31', '2025-06-01', N'SAIDA_DO_ROL' FROM EstruturaCargos;
    INSERT INTO EstruturaTermos (MandatoId, Ano, Codigo) VALUES (SCOPE_IDENTITY(), 2025, RIGHT(CAST(@m AS NVARCHAR(12)), 6));
    INSERT INTO SessoesAtivas (MembroId, Encerrada) VALUES (@m, 1);
    INSERT INTO CpfLeituras (MembroId, LidoPor, Onde) VALUES (@m, ${OUTRO}, N'FICHA');
    INSERT INTO CheckinInfantilSaude (MenorMembroId, Texto, Forma, RegistradoPorMembroId) VALUES (@m, N'Alergia de mentira', N'RESPONSAVEL', ${OUTRO});
    INSERT INTO ImportacoesMembrosLinhas (ImportacaoId, Linha, Acao, Estado, NumeroNovo, MatriculaFinal, Nome, Telefone) VALUES (${importacao}, @m, N'NOVA', N'IMPORTADA', 0, @m, N'Da planilha', N'(91) 90000-0000');
    INSERT INTO NotasPastorais (Nivel, Texto, AutorMembroId, MembroId) VALUES (N'PASTORAL', N'Nota de mentira', ${OUTRO}, @m);
    INSERT INTO ProcessosDisciplinares (MembroId, DataAbertura, Status, Resultado, Motivo) VALUES (@m, '2020-01-01', N'ARQUIVADO', N'ABSOLVICAO', N'Motivo de mentira');
    INSERT INTO MedidasCautelares (MembroId, Motivo) VALUES (@m, N'Motivo de mentira');
    INSERT INTO ConsentimentosLGPD (MembroId, Tipo, Concedido, BaseLegal) VALUES (@m, N'FOTO', 1, N'CONSENTIMENTO');
    INSERT INTO TermosAssinados (MembroId, TipoTermo, VersaoTermo) VALUES (@m, N'LGPD', N'1');`, { m: id });
  const naTabela = async (tabela, id) => {
    const col = { EscalasTrocas: "SolicitadaPorMembroId", Notificacoes: "DestinatarioMembroId", CasosCadastroGeral: "MembroIdExistente", FichasPendencias: "OutroMembroId", CheckinInfantilSaude: "MenorMembroId", ImportacoesMembrosLinhas: "MatriculaFinal", PreCadastros: "MembroIdResultado",
      DelegacoesAcesso: "DeleganteMembroId" }[tabela] || (tabela === "ApresentacoesCrianca" ? "MembroIdPai" : "MembroId");
    return Number(await escalar(`SELECT COUNT(*) FROM ${tabela} WHERE ${col} = ${id}`));
  };
  const T1 = ["CargosMinisteriaisHistorico", "Consagracoes", "MembrosMinisterios", "EbdTurmaProfessores", "EscalasEquipeMembros", "EscalasAlocacoes", "EscalasTrocas", "EscalasIndisponibilidades", "VinculosFamiliares", "MembroPins",
    "SenhasPessoa", "AcessosPorEmail", "ChavesAcesso", "DesafiosWebAuthn", "CodigosAcessoMembro", "PushInscricoesMembro", "SolicitacoesEdicaoPessoa"];
  const T2 = ["MarcosMembro", "ApresentacoesCrianca", "EbdAlunos", "TrilhaMatriculas", "CertificadosEmitidos", "AFMCursoMatriculas", "CredenciaisEclesiasticas", "CarteirinhasQr", "CarteirinhasPedidos",
    "ConquistasDesbloqueadas", "ConquistasEventos", "TransferenciasCongregacao", "FichasPendencias", "CasosCadastroGeral", "CartasTransito", "LicencasCandidatura", "TentativasContatoAbandono", "Notificacoes",
    "CandidatosBatismo", "Lideranca", "DelegacoesAcesso", "Assentos", "ComissaoMembros", "EstruturaMandatos", "SessoesAtivas", "CpfLeituras", "CheckinInfantilSaude", "ImportacoesMembrosLinhas", "NotasPastorais",
    "PreCadastros", "SaidasDoRol"];
  const PROVAS = ["ProcessosDisciplinares", "MedidasCautelares", "ConsentimentosLGPD", "TermosAssinados"];
  const contar = async (ts, id) => { const r = {}; for (const t of ts) r[t] = await naTabela(t, id); return r; };
  const comLinha = (r) => Object.keys(r).filter((k) => r[k] > 0), semLinha = (r) => Object.keys(r).filter((k) => r[k] === 0);

  for (const id of [RITA, SARA, VERA, XICO, ZECA]) { await sair(id, hoje); await atrasar(id, { [RITA]: TRINTA, [SARA]: TRINTA, [VERA]: TRINTA, [XICO]: dias(hoje, -30), [ZECA]: ANO }[id]); }
  for (const id of [RITA, SARA, VERA, XICO, ZECA]) await encher(id);
  // Zeca e Sara têm recibos dos últimos anos; quem não tem nenhum não tem o que guardar
  for (const [id, termo] of [[ZECA, 991300], [SARA, 991310]]) await q(`INSERT INTO LancamentosTesouraria (CongregacaoId, DizimistaId, TermoNumero, Tipo, Valor, FormaPagamento, MesReferencia, RegistradoPor)
    SELECT CongregacaoId, DizimistaId, ${termo} + z.n, N'DIZIMO', 10, N'PIX', z.mes, ${LOCAL} FROM Dizimistas CROSS JOIN (VALUES (1, '2019-03'), (2, '2024-11')) z(n, mes) WHERE MembroId = ${id}`);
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
  // a trilha: o endereço não entra nela; o que já estava escrito fica como está
  const cadeia = async () => (await pelaEntrada("GestaoAuditoria", { token: geral, recurso: "cadeia" })).body;
  const cadeia0 = await cadeia();
  for (const id of [SARA, OUTRO]) await api("auditoria.js").registrarAuditoria({ tabela: "MembroReferencia", registroId: id, acao: "Mudou endereço (campo a campo)", usuarioId: LOCAL,
    dadosAntes: { endereco: "Rua da Trilha, 1" }, dadosDepois: { endereco: "Rua da Trilha, 2" } });
  const mudou = await api("edicaoFichaDb.js").gravarCampoSecretaria(pool, { visao: { membroId: GERAL, geral: true, nivel: "GLOBAL", permissoes: ["pessoas"], escopoCongregacoes: "TODAS" }, membroId: OUTRO, chave: "endereco",
    valor: { logradouro: "Travessa do Segredo", numero: "77", cidade: "Belém", uf: "PA" }, hoje });
  const daOlga = await q(`SELECT DadosAntes, DadosDepois FROM AuditLog WHERE Tabela = N'MembroReferencia' AND RegistroId = ${OUTRO} ORDER BY AuditId`);
  ok(mudou.sucesso && /Segredo/.test((await ficha(OUTRO)).Endereco) && daOlga.length === 2 && !/Segredo|Mentira/.test(JSON.stringify(daOlga[1])) && /o anterior/.test(daOlga[1].DadosAntes) && /o novo/.test(daOlga[1].DadosDepois),
    "a edição do endereço: a trilha diz que mudou, sem dizer qual", [mudou, daOlga]);
  const linhas = () => q(`SELECT * FROM AuditLog WHERE AuditId <= ${ultima} ORDER BY AuditId`), ultima = Number(await escalar("SELECT MAX(AuditId) FROM AuditLog")), trilhaAntes = JSON.stringify(await linhas());
  const veraAntes = JSON.stringify(await contar([...T1, ...T2], VERA));

  ok(Number(await escalar("SELECT COUNT(*) FROM PoliticasRetencao WHERE Categoria = @l AND Ativo = 1", { l: apagamento.LIGADO })) === 1, "o apagamento nasce ligado");
  await q("UPDATE PoliticasRetencao SET Ativo = 0 WHERE Categoria = @l", { l: apagamento.LIGADO });
  const r0 = await rodada();
  ok(r0.ligado === false && r0.falhas.length === 0 && JSON.stringify(r0.entrariam) === JSON.stringify({ cartas: 5, etapa1: 4, etapa2: 1 }) && (await ficha(RITA)).Telefone !== null && (await carta(ZECA)).Conteudo !== null,
    "desligado na tela: conta quem entraria e não apaga nada", r0);
  await q("UPDATE PoliticasRetencao SET Ativo = 1 WHERE Categoria = @l", { l: apagamento.LIGADO });
  const r1 = await rodada();
  ok(r1.ligado && r1.falhas.length === 0 && r1.naoApagadas === 0 && r1.cartas === 5 && r1.etapa1 === 4 && r1.etapa2 === 1, "a rodada: 5 cartas vencidas, 4 primeiras levas (três cartas e um abandono), 1 atrasado com as duas", r1);
  const fNair = await ficha(NAIR), fMilton = await ficha(MILTON), fLevi = await ficha(LEVI);
  ok(fNair.Telefone !== null && fNair.Cpf !== null && fNair.EstadoCivil !== null && (await fila(NAIR)).Conta === hoje, "o abandono antigo, sem a ciência, não apaga a ficha de quem saiu depois por outro caminho", fNair);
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
  ok([RITA, SARA, TALES, UGO, XICO, CAIO].every((id) => daqui.includes(id)) && ![VERA, CARLOS, BIA, ZECA].some((id) => daqui.includes(id)) && ![RITA, UGO].some((id) => deLa.includes(id)) && (await nomes(geral)).includes(RITA), "a lista: quem saiu daqui no último ano, sem quem voltou nem quem já foi apagado; a outra congregação não vê", [daqui, deLa]);
  const r2 = await rodada();
  ok(r2.falhas.length === 0 && r2.cartas + r2.etapa1 + r2.etapa2 === 0, "a rodada repetida não faz nada", r2);

  await atrasar(SARA, ANO);
  const r3 = await rodada();
  ok(r3.falhas.length === 0 && r3.etapa2 === 1 && r3.etapa1 === 0, "1 ano: a segunda leva de quem já fez a primeira", r3);
  for (const [id, nome] of [[SARA, "em duas rodadas"], [ZECA, "atrasado, numa só"]]) {
    const x = await ficha(id), quem = `1 ano (${nome})`;
    ok(comLinha(await contar([...T1, ...T2], id)).length === 0, `${quem}: as duas levas inteiras`, comLinha(await contar([...T1, ...T2], id)));
    const ficou = Object.entries(x).filter(([, val]) => val !== null).map(([k]) => k).filter((k) => !["MembroId", "Nome", "NomeChave", "EmailChave", "TelefoneChave", "Status", "SituacaoMembro"].includes(k));
    ok(ficou.length === 0 && x.EmailChave === `#${id}` && x.TelefoneChave === `#${id}` && x.Nome && x.Status === "DESLIGADO" && x.SituacaoMembro === "ARROLAMENTO", `${quem}: da ficha, só o nome e a matrícula`, ficou);
    ok(JSON.stringify(await fila(id)) === JSON.stringify({ Conta: null, Apagado: hoje }), `${quem}: a marca do apagamento, sem dizer quando saiu`, await fila(id));
    ok((await naTabela("Casamentos", id)) === 1 && (await escalar(`SELECT COUNT(*) FROM Casamentos WHERE MembroId = ${id} AND MembroConjugeId = ${OUTRO}`)) === 1, `${quem}: o casamento fica só na ficha da esposa, que continua na igreja`);
    ok(arquivos.includes(`foto-${id}`) && (await naTabela("Dizimistas", id)) === 1 && semLinha(await contar(PROVAS, id)).length === 0, `${quem}: a foto saiu; os recibos e as provas esperam o prazo da lei`, await contar(PROVAS, id));
  }
  ok((await escalar(`SELECT COUNT(*) FROM ApresentacoesCrianca WHERE MembroIdMae = ${OUTRO} AND MembroIdPai IS NULL`)) === 2 && (await escalar("SELECT COUNT(*) FROM EbdAlunos WHERE NomeNaoMembro LIKE N'Aluno anonimizado #%' AND Matricula LIKE N'E113-%'")) === 2,
    "a apresentação continua com a mãe, e a presença da EBD sem dizer de quem");
  const trilhaAud = await q(`SELECT Acao, DadosDepois FROM AuditLog WHERE Acao LIKE N'Apagou a%' AND DadosDepois LIKE N'%${SARA}%' ORDER BY AuditId`);
  ok(trilhaAud.length === 2 && !/E2E113|exemplo.test/.test(JSON.stringify(trilhaAud)) && !/contaDe/.test(trilhaAud[1].DadosDepois), "a trilha guarda os dois atos, sem os dados; o de 1 ano não diz quando a pessoa saiu", trilhaAud);
  const cadeia1 = await cadeia();
  ok(JSON.stringify(await linhas()) === trilhaAntes && cadeia1.total > cadeia0.total && JSON.stringify(cadeia1.quebrados) === JSON.stringify(cadeia0.quebrados), "o apagamento não mexe na trilha que já existia, e a cadeia confere", [cadeia0, cadeia1]);

  const gz = await guardado(geral, ZECA);
  ok(gz.sucesso && gz.etapa === 2 && JSON.stringify(gz.pessoa) === JSON.stringify({ membroId: ZECA, nome: NOME("Zeca Atrasado") }) && JSON.stringify(gz.tesouraria) === JSON.stringify({ de: 2019, ate: 2024, nomeSaiEm: "2030-01-01" })
    && !/Dia|leva|congregacao|nascimento/i.test(JSON.stringify(gz)), "o guardado depois de 1 ano: só o nome, a matrícula e os anos dos recibos", gz);
  ok(!(await guardado(local, ZECA)).sucesso, "depois de 1 ano, só a Geral alcança: a congregação também saiu da ficha");

  console.log("== o recurso sem resposta há mais de 1 ano ==");
  await q(`UPDATE ProcedimentosAbandono SET CienciaEm = '${ANO}', DataHomologacao = '${ANO}' WHERE MembroId IN (${TALES}, ${UGO})`);
  const rr = await rodada();
  ok(rr.etapa2 === 1 && (await fila(TALES)).Apagado === hoje && (await escalar(`SELECT COUNT(*) FROM ProcedimentosAbandono WHERE MembroId = ${TALES}`)) === 0 && (await ficha(UGO)).Telefone !== null && !(await fila(UGO)).Conta,
    "o abandono com o recurso negado sai inteiro com 1 ano; com o recurso sem resposta, nada, por mais que demore", [rr, await fila(UGO)]);

  console.log("== depois de anos ==");
  const pSara = await pre(SARA, { tel: "(91) 98222-0000", nasc: "1978-04-02" });
  await q(`UPDATE PreCadastros SET Cpf = N'00099132199', Sexo = N'F' WHERE PreCadastroId = ${pSara}`);
  ok(!sim(await ver(local, pSara)) && !sim(await confirmar(local, pSara, { filhos: [] })) && (await ficha(SARA)).Status === "DESLIGADO", "a volta de quem só tem o nome: a congregação não vê nem confirma");
  const vs = (await ver(geral, pSara)).body;
  ok(vs.sucesso && vs.volta.etapa === 2 && vs.volta.inteira === false && vs.volta.cargos.length === 0 && vs.volta.situacao === "ARROLAMENTO" && vs.volta.pessoa.saiuEm === null && ["Nascimento", "CPF", "Telefone"].every((x) => vs.volta.vieram.includes(x)),
    "a Geral vê que pode ser uma volta, pelo nome, e o que veio no cadastro", vs);
  const cs = await confirmar(geral, pSara, { filhos: [] }), fs2 = await ficha(SARA);
  ok(sim(cs) && fs2.Status === "ATIVO" && fs2.SituacaoMembro === "ARROLAMENTO" && fs2.Nasc === "1978-04-02" && fs2.Cpf === "00099132199" && fs2.Telefone === "(91) 98222-0000" && Number(fs2.CongregacaoId) === Number(c.id)
    && (await escalar(`SELECT COUNT(*) FROM FichasPendencias WHERE MembroId = ${SARA} AND Tipo = N'ARROLAMENTO' AND Situacao = N'ABERTA'`)) === 1, "volta com a mesma matrícula, com o que veio no cadastro e a ficha a completar", [cs.body, fs2]);
  ok((await rodada()).etapa2 === 0 && (await ficha(SARA)).Telefone !== null && JSON.stringify(await fila(SARA)) === "{}", "quem voltou sai da fila, e o apagamento não a alcança mais");

  console.log("== quem faleceu e quem saiu pela ficha antiga ==");
  await encher(JOSE);
  const rj = await pelaEntrada("SaidasDoRol", { token: geral, acao: "falecimento", metodo: "POST", corpo: { membroId: JOSE, data: dias(hoje, -400), informadoPor: "a filha, de mentira" } });
  ok(sim(rj), "o falecimento registrado", rj);
  await q(`INSERT INTO AnexosGenericos (Tabela, RegistroId, NomeArquivo, Url, MimeType) VALUES (N'Falecimentos', ${Number(rj.body.falecimentoId)}, N'certidao.pdf', N'https://conta/documentos/certidao-jose', N'application/pdf')`);
  const fj = (await pelaEntrada("SaidasDoRol", { token: local, acao: "falecido", id: JOSE })).body;
  const umAnoDepois = `${Number(hoje.slice(0, 4)) + 1}${hoje.slice(4)}`.replace("-02-29", "-02-28");
  ok(sim(rj) && fj.sucesso && fj.inteiraAte === umAnoDepois && fj.temCertidao, "a ficha de quem faleceu fica inteira por 1 ano, contado do registro, e não da data da morte", [rj.body, fj]);
  await atrasarFila(JOSE, dias(hoje, -360)); await q(`UPDATE MembroReferencia SET DataSaida = '${dias(hoje, -900)}' WHERE MembroId = ${NAIR}`);
  const rf0 = await rodada();
  ok(rf0.etapa1 + rf0.etapa2 === 0 && (await ficha(JOSE)).Telefone !== null && (await ficha(NAIR)).Telefone !== null, "antes de 1 ano, a ficha do falecido está inteira; a data antiga na ficha de quem saiu não apaga de um dia para o outro", rf0);
  await atrasarFila(JOSE, ANO); await atrasarFila(NAIR, ANO);
  const juntas = await juntos([1, 2].map(() => ({ funcao: { modulo: "apagamentoSaida", nome: "rotinaDiaria", args: [{ hoje }] } })));
  const fjose = await ficha(JOSE), fnair = await ficha(NAIR);
  ok(comLinha(await contar([...T1, ...T2], JOSE)).length === 0 && fjose.Status === "FALECIDO" && fjose.Nome && fjose.DataNascimento === null && fjose.DataSaida === null && fnair.DataNascimento === null
    && (await escalar(`SELECT COUNT(*) FROM Falecimentos WHERE MembroId = ${JOSE}`)) === 0 && (await escalar("SELECT COUNT(*) FROM AnexosGenericos WHERE Tabela = N'Falecimentos' AND Url LIKE N'%certidao-jose'")) === 0,
  "com 1 ano, a ficha do falecido, o registro e a certidão saem; ficam o nome e a matrícula", [comLinha(await contar([...T1, ...T2], JOSE)), juntas]);
  for (const id of [JOSE, NAIR]) {
    ok((await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Acao LIKE N'Apagou a%' AND DadosDepois LIKE N'%${id}%'`)) === 1, "duas rodadas no mesmo instante: cada pessoa é apagada uma vez só");
  }
  ok(!(await pelaEntrada("SaidasDoRol", { token: geral, acao: "falecido", id: JOSE })).body.sucesso && (await guardado(geral, JOSE)).etapa === 2, "depois, a tela do falecido não tem mais o que mostrar: só o nome e a matrícula");
  // José não tem recibo nenhum: a ligação com o dizimista sai na mesma rodada ou, com duas ao mesmo tempo, na seguinte
  const rf1 = await rodada(), rf2 = await rodada();
  ok(rf1.falhas.length === 0 && rf1.etapa1 + rf1.etapa2 === 0 && rf1.guardas <= 1 && (await naTabela("Dizimistas", JOSE)) === 0 && rf2.etapa1 + rf2.etapa2 + rf2.guardas === 0, "as rodadas seguintes não apagam ninguém de novo", [rf1, rf2]);

  console.log("== a saída antiga que ficou aberta ==");
  // reativada pelo código antigo, que não fecha a carta: a ficha ativa com uma carta de 400 dias
  const reativar = async (id) => { await sair(id, hoje); await atrasar(id, dias(hoje, -400)); await q(`UPDATE MembroReferencia SET Status = N'ATIVO', DataSaida = NULL, MotivoSaida = NULL WHERE MembroId = ${id}`); };
  await reativar(MARTA);
  const rm = await pelaEntrada("SaidasDoRol", { token: geral, acao: "falecimento", metodo: "POST", corpo: { membroId: MARTA, data: dias(hoje, -2), informadoPor: "o filho, de mentira" } });
  ok(sim(rm) && (await carta(MARTA)).Volta === hoje && (await fila(MARTA)).Conta === hoje, "o falecimento fecha a carta antiga e conta do registro", [rm.body, await carta(MARTA), await fila(MARTA)]);
  await reativar(NEUSA);
  await q(`INSERT INTO ProcedimentosAbandono (MembroId, Status, DataNotificacao, DataHomologacao, CienciaEm) VALUES (${NEUSA}, N'HOMOLOGADO', '2025-01-01', '${dias(hoje, -500)}', '${dias(hoje, -490)}')`);
  const rv = await rodada();
  ok(rv.etapa1 + rv.etapa2 === 0 && (await ficha(MARTA)).Telefone !== null && (await ficha(NEUSA)).Telefone !== null, "a rodada não apaga nenhuma das duas", rv);
  ok((await carta(NEUSA)).Volta === hoje && (await escalar(`SELECT COUNT(*) FROM ProcedimentosAbandono WHERE MembroId = ${NEUSA} AND VoltouEm = '${hoje}'`)) === 1, "a rodada fecha a saída que ficou aberta em quem está no rol");
  await sair(NEUSA, hoje);
  ok((await rodada()).etapa1 === 0 && (await ficha(NEUSA)).Telefone !== null, "saindo de novo, a conta é a da saída nova");

  console.log("== o acesso por e-mail de quem saiu ==");
  const acesso = api("acessoEmail.js"), acessoDb = api("acessoEmailDb.js"), botao = acesso.gerarToken(), doBotao = { acesso: botao, senha: "Castanha do Pará no quintal" };
  await q(`INSERT INTO AcessosPorEmail (MembroId, EnviadoPor, Situacao, TokenHash, EmailHash, CriadoEm, EnviadoEm, ExpiraEm) SELECT m.MembroId, ${GERAL}, N'ENVIADO', @h, ${acesso.HASH_DO_EMAIL()}, DATEADD(DAY, -1, SYSUTCDATETIME()),
    DATEADD(DAY, -1, SYSUTCDATETIME()), DATEADD(DAY, 6, SYSUTCDATETIME()) FROM MembroReferencia m WHERE m.MembroId = ${RUTE}; INSERT INTO AcessosPorEmail (MembroId, EnviadoPor) VALUES (${RUTE}, ${GERAL})`, { h: acesso.hashDoToken(botao) });
  const abrir = () => pelaEntrada("AuthAcesso", { metodo: "POST", corpo: { acesso: botao } });
  ok(sim(await abrir()), "antes de sair, o botão vale");
  await sair(RUTE, hoje);
  const semSenha = async () => (await naTabela("SenhasPessoa", RUTE)) === 0 && (await naTabela("SessoesAtivas", RUTE)) === 0;
  const criada = await pelaEntrada("AuthCriarSenha", { metodo: "POST", corpo: doBotao });
  ok(!sim(await abrir()) && criada.status === 401 && !criada.body.token && (await semSenha()), "saiu com a carta viva: o botão antigo não abre, não cria a senha e não dá sessão", criada);
  const mandados = [], fila0 = await acessoDb.mandar(pool, { ids: [RUTE], deps: { enviarEmail: async (m) => { mandados.push(m); return { ok: true }; } } });
  ok(mandados.length === 0 && fila0.enviados.length === 0 && (await escalar(`SELECT COUNT(*) FROM AcessosPorEmail WHERE MembroId = ${RUTE} AND Situacao IN (N'PENDENTE', N'ENVIANDO')`)) === 0, "o que esperava na fila não sai", fila0);
  const novo = await pelaEntrada("AcessoPorEmail", { token: geral, metodo: "POST", corpo: { matriculas: [RUTE] } });
  ok(sim(novo) && novo.body.enviados.length === 0 && novo.body.naFila.length === 0 && novo.body.ficam.length === 1 && novo.body.ficam[0].impede === acessoDb.IMPEDE.situacao && (await naTabela("AcessosPorEmail", RUTE)) === 2,
    "a secretaria não consegue mandar acesso novo a quem saiu", novo.body);
  // quem saiu entra pela senha dela ou pelo código, só para as cartas: o bilhete continua a dar a sessão restrita
  const entrada = api("entradaPessoa.js"), peloBilhete = await pelaEntrada("AuthCriarSenha", { metodo: "POST", corpo: { bilhete: entrada.bilheteDeCriarSenha(RUTE, null, "ESQUECI"), senha: doBotao.senha } });
  ok(sim(peloBilhete) && peloBilhete.body.restrita === "CARTAS" && peloBilhete.body.tipo === entrada.TIPO_CARTAS && peloBilhete.body.permissoes.length === 0, "pelo bilhete do código, a sessão é só das cartas", peloBilhete.body);
  await atrasar(RUTE, TRINTA); await rodada();
  ok((await naTabela("AcessosPorEmail", RUTE)) === 0 && (await naTabela("SenhasPessoa", RUTE)) === 0 && (await ficha(RUTE)).Email === null, "com 30 dias, os envios do acesso saem com a senha e os contatos");

  console.log("== a exclusão que o CEI ainda não homologou ==");
  await q(`INSERT INTO ProcessosDisciplinares (MembroId, DataAbertura, Status, Resultado, DataConclusao, HomologadoPeloCEI) VALUES (${PAULO}, '${dias(hoje, -60)}', N'JULGADO', N'EXCLUSAO', '${dias(hoje, -10)}', NULL)`);
  await sair(PAULO, hoje);
  const sp = JSON.parse((await carta(PAULO)).Conteudo).situacao;
  ok((await ficha(PAULO)).Status === "DESLIGADO" && sp.codigo === "OBSERVACAO" && sp.texto === "em Observação", "a carta sai na hora, em observação, sem dizer que há processo", sp);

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

  console.log("== o arquivo que não saiu ==");
  const porApagar = async (id) => (await q(`SELECT Arquivo FROM ApagamentoArquivos WHERE Matricula = ${id} ORDER BY ArquivoId`)).map((l) => l.Arquivo);
  const avisos = (id) => escalar(`SELECT COUNT(*) FROM Notificacoes WHERE RegraChave = N'SAIDA_NAO_APAGADA' AND DestinatarioMembroId = ${GERAL} AND ReferenciaId = ${id}`);
  const { excluirDocumento, excluirFoto } = storage;
  await sair(OLAVO, hoje); await encher(OLAVO); await atrasar(OLAVO, ANO);
  storage.excluirDocumento = async () => false; storage.excluirFoto = async () => { throw new Error("armazenamento fora"); };
  const a1 = await rodada(), ficaram = await porApagar(OLAVO);
  ok(a1.etapa2 === 1 && a1.naoApagadas === 1 && a1.falhas.length === 0 && ficaram.includes(`https://conta/documentos/doc-${OLAVO}`) && ficaram.includes("foto") && (await avisos(OLAVO)) === 1, "o armazenamento não apagou: os arquivos ficam na fila, e a Geral fica sabendo", [a1, ficaram]);
  await rodada();
  ok((await porApagar(OLAVO)).length === ficaram.length && (await avisos(OLAVO)) === 1 && (await escalar(`SELECT COUNT(*) FROM AuditLog WHERE RegistroId = ${OLAVO} AND Acao = N'O apagamento de quem saiu não terminou'`)) === 1, "no outro dia, tenta de novo, com um aviso só");
  storage.excluirDocumento = excluirDocumento; storage.excluirFoto = excluirFoto;
  arquivos.length = 0;
  ok((await rodada()).naoApagadas === 0 && (await porApagar(OLAVO)).length === 0 && arquivos.includes(`https://conta/documentos/doc-${OLAVO}`) && arquivos.includes(`foto-${OLAVO}`), "o armazenamento voltou: os arquivos saem e a fila fica vazia", arquivos);
  // o processo cai depois da transação: a ficha já foi apagada, e nenhum arquivo foi pedido
  await sair(QUITO, hoje); await encher(QUITO); await atrasar(QUITO, ANO);
  arquivos.length = 0;
  await apagamento.apagarPessoa(pool, { origem: "CARTA", id: Number((await carta(QUITO)).SaidaId), membroId: QUITO, hoje });
  ok((await ficha(QUITO)).Telefone === null && arquivos.length === 0 && (await porApagar(QUITO)).length > 1, "a queda: a ficha apagada e os arquivos na fila");
  await q(`UPDATE MembroReferencia SET FotoUrl = N'https://conta/fotos/nova' WHERE MembroId = ${QUITO}`);
  await rodada();
  ok(arquivos.includes(`https://conta/documentos/doc-${QUITO}`) && !arquivos.includes(`foto-${QUITO}`) && (await porApagar(QUITO)).length === 0, "a rodada seguinte apaga os arquivos que ficaram; a foto nova da mesma matrícula não", arquivos);
  await q(`UPDATE MembroReferencia SET FotoUrl = NULL WHERE MembroId = ${QUITO}`);

  console.log("== a volta contra o apagamento ==");
  await sair(IVO, hoje); await atrasar(IVO, TRINTA);
  const pIvo = await pre(IVO, { tel: "(91) 98333-0000" });
  const corrida = await juntos([{ handler: "preCadastros", acao: "volta", id: pIvo, token: { tipo: "SESSAO", membroId: LOCAL, dados: dLocal }, corpo: { filhos: [] } }, { funcao: { modulo: "apagamentoSaida", nome: "rotinaDiaria", args: [{ hoje }] } }]);
  const fi = await ficha(IVO), ci = await carta(IVO), etapa = Number(ci.EtapaApagamento);
  ok(sim(corrida[0]) && fi.Status === "ATIVO" && fi.Telefone !== null && ci.Volta === hoje && (etapa === 1 ? fi.NomeMae === null : fi.NomeMae !== null), `no mesmo instante: um espera o outro, e a ficha fica coerente (o apagamento ${etapa ? "veio antes" : "parou"})`, [corrida, etapa]);

  console.log("== a guarda da lei ==");
  // os recibos do financeiro novo e a correção de um deles; as chaves do bloco e da folha não entram nesta conta
  await q(`ALTER TABLE FinLancamentos NOCHECK CONSTRAINT ALL;
    INSERT INTO FinLancamentos (CongregacaoId, BlocoId, Folha, SaidaId, Dia, Referente, MesSoma, Tipo, Forma, Valor, MembroId, PelaGeral, RegistradoPor, PreenchidoPor, PreenchidoEm) VALUES
      (${c.id}, 99113, 9911301, 99113, '2024-05-05', N'ESTE_MES', '2024-05-01', N'DIZIMO', N'PIX', 50, ${ZECA}, 0, ${LOCAL}, ${LOCAL}, SYSUTCDATETIME()),
      (${c.id}, 99113, 9911302, 99113, '2023-05-05', N'ESTE_MES', '2023-05-01', N'OFERTA_VOLUNTARIA', N'PIX', 30, ${ZECA}, 0, ${LOCAL}, ${LOCAL}, SYSUTCDATETIME());
    ALTER TABLE FinLancamentos WITH NOCHECK CHECK CONSTRAINT ALL;
    INSERT INTO FinLancamentosCorrecoes (LancamentoId, Antes, Depois, Motivo, RegistradoPor) SELECT LancamentoId, N'{"valor":40,"membroId":${ZECA},"quem":"Zeca Atrasado"}', N'{"valor":50,"membroId":${ZECA},"quem":"Zeca Atrasado"}', N'engano', ${LOCAL}
      FROM FinLancamentos WHERE Folha = 9911301;
    INSERT INTO FinDizimosDigitais (MembroId, CongregacaoId, Valor, PixEm, Situacao) VALUES (${ZECA}, ${c.id}, 50, '2022-01-01', N'INFORMADO')`);
  const guarda = (dia) => apagamento.encerrarGuarda(pool, { membroId: ZECA, hoje: dia });
  const recibos = () => q("SELECT Tipo, Valor, MembroId, NomeDigitado FROM FinLancamentos WHERE Folha IN (9911301, 9911302) ORDER BY Folha");
  ok((await guarda("2029-12-31")) === null && (await recibos()).every((x) => x.MembroId === ZECA), "na véspera do prazo, o recibo ainda diz de quem é");
  const naHora = await guarda("2030-01-01"), semNome = await recibos(), cor = await um("SELECT x.Antes, x.Depois FROM FinLancamentosCorrecoes x JOIN FinLancamentos f ON f.LancamentoId = x.LancamentoId WHERE f.Folha = 9911301");
  ok(naHora === true && semNome.every((x) => x.MembroId === null) && semNome[0].NomeDigitado === "(nome apagado)" && semNome[1].NomeDigitado === null && Number(semNome[0].Valor) === 50 && !/Zeca|9913/.test(cor.Antes + cor.Depois) && /"valor":50/.test(cor.Depois),
    "em 1º de janeiro do 6º ano depois do último recibo, o nome sai e o valor fica", [naHora, semNome, cor]);
  ok((await naTabela("Dizimistas", ZECA)) === 0 && (await escalar("SELECT COUNT(*) FROM LancamentosTesouraria WHERE TermoNumero IN (991301, 991302)")) === 2 && semLinha(await contar(PROVAS, ZECA)).length === 0, "os lançamentos antigos ficam sem dizer de quem; as provas continuam até o prazo delas");
  const anoDaProva = Number(hoje.slice(0, 4)) + 5;
  ok((await guarda(`${anoDaProva - 1}-12-31`)) === null && (await guarda(`${anoDaProva}-01-01`)) === true && comLinha(await contar(PROVAS, ZECA)).length === 0 && (await guarda(`${anoDaProva + 1}-01-01`)) === null,
    "a disciplina, os consentimentos e os termos saem no 5º ano depois do apagamento, e uma vez só", await contar(PROVAS, ZECA));
  ok((await naTabela("ProcessosDisciplinares", SARA)) === 1 && (await naTabela("ProcessosDisciplinares", OUTRO)) === 0 && (await naTabela("Dizimistas", SARA)) === 1, "de quem voltou, nada sai pela guarda");

  console.log("== o catálogo ==");
  const decididas = new Set(Object.values(apagamento.TABELAS).flat());
  // a pessoa de quem o registro fala; as colunas de quem registrou, decidiu ou assinou ("...Por", "...PorMembroId") são trilha
  const ligadas = [...new Set((await q(`SELECT OBJECT_NAME(k.parent_object_id) AS t, c.name AS c FROM sys.foreign_key_columns k
    JOIN sys.columns c ON c.object_id = k.parent_object_id AND c.column_id = k.parent_column_id WHERE k.referenced_object_id = OBJECT_ID(N'MembroReferencia')`))
    .filter((x) => !/(Por|PorId|PorMembroId)$/.test(x.c)).map((x) => x.t))].filter((t) => t !== "MembroReferencia");
  const faltam = ligadas.filter((t) => !decididas.has(t)), sobram = [...decididas].filter((t) => !ligadas.includes(t));
  ok(ligadas.length > 100 && faltam.length === 0 && sobram.length === 0, "toda tabela ligada à pessoa tem a decisão do que acontece com ela", { faltam, sobram });

  console.log("== a base inteira, anos depois ==");
  // todo mundo que está fora do rol nesta base passa pelo apagamento e pela guarda, e quem está no rol não perde nada
  const noRol = () => escalar("SELECT CHECKSUM_AGG(BINARY_CHECKSUM(MembroId, Nome, Telefone, Email, Cpf, DataNascimento, DataBatismo, CongregacaoId, Status)) FROM MembroReferencia WHERE Status NOT IN (N'DESLIGADO', N'FALECIDO')");
  const antes = await noRol(), futuro = `${Number(hoje.slice(0, 4)) + 12}-01-02`, somas = { etapa2: 0, guardas: 0, naoApagadas: 0, falhas: 0 };
  for (let i = 0; i < 6; i++) { const x = await apagamento.rotinaDiaria(pool, { hoje: futuro, orcamentoMs: 300000 }); for (const k of ["etapa2", "guardas", "naoApagadas"]) somas[k] += x[k]; somas.falhas += x.falhas.length; }
  const sobrou = Number(await escalar(`SELECT COUNT(*) FROM MembroReferencia m WHERE m.Status IN (N'DESLIGADO', N'FALECIDO') AND (m.DataNascimento IS NOT NULL OR m.Telefone IS NOT NULL OR m.Cpf IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM ProcedimentosAbandono p WHERE p.MembroId = m.MembroId AND p.RecursoInterposto = 1 AND p.ResultadoRecurso IS NULL) AND NOT EXISTS (SELECT 1 FROM ApagamentoDoRol a WHERE a.MembroId = m.MembroId AND a.ContaDe = '${futuro}')`));
  ok(somas.naoApagadas === 0 && somas.falhas === 0 && somas.etapa2 > 5 && somas.guardas > 0 && sobrou === 0, "ninguém trava: todos os que saíram terminam só com o nome e a matrícula", [somas, sobrou]);
  ok((await noRol()) === antes, "quem está no rol não perde nada");

  fim("e2e-113 a volta e o apagamento");
}
principal().catch((e) => { console.error(e); process.exit(1); });
