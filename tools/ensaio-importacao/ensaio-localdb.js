// tools/ensaio-importacao/ensaio-localdb.js — o ENSAIO DA IMPORTAÇÃO no tamanho real, contra o SQL Server local (LocalDB), pela rota de verdade
// (api/ImportacaoMembros): a prévia do arquivo inteiro, a confirmação e os lotes até o fim. Mede o tempo de cada passo, as idas ao banco (cada consulta
// é uma ida; na nuvem, cada ida custa a distância entre a API e o banco), a memória do processo e as consultas mais pesadas do banco
// (sys.dm_exec_query_stats). Confere o resultado contra o gabarito da massa (gerar-massa.js). Só dados de mentira. A ponte não conta o BEGIN e o COMMIT de
// cada transação: na nuvem, são mais duas idas por chamada.
//
// Roda sobre a base cenario-190 (ou mais nova; a 190 são as chaves do nome, do e-mail e do celular que não repetem, #124), com a trava do banco de teste:
//   until mkdir /c/tmp/localdb-trava 2>/dev/null; do sleep 20; done && \
//   (cd tools/e2e-localdb && BASE=cenario-190 bash rodar.sh roteiro ../ensaio-importacao/ensaio-localdb.js) ; rmdir /c/tmp/localdb-trava
// Variáveis: ENSAIO_LINHAS (padrão 6000), ENSAIO_SEMENTE, ENSAIO_SAIDA (a pasta do relatório; padrão C:/tmp/ieadespa-membros/ensaio), ENSAIO_ORCAMENTO_MS
// (os lotes chamam a camada do banco com esse orçamento de tempo, em vez da rota com o de sempre: simula a nuvem longe, com o lote cortado pelo tempo) e
// ENSAIO_FICHAS_EXTRA (padrão 0: as fichas fictícias postas no banco antes da importação. Com 0, o banco tem poucas fichas, como a produção antes da
// importação grande: é o caso em que, sem os índices da 190, a procura do mesmo nome, e-mail e celular releria o arquivo inteiro para cada ficha. Com 5000, o
// banco fica como a massa grande da homologação, onde o plano é outro). ENSAIO_REALISTA=1 (#79, decisão de 08/12/2026): a massa com a variedade de uma
// igreja de verdade (gerar-massa.js --realista) e, depois da importação, a conferência de cada caso no banco. O ensaio dele: ENSAIO_LINHAS=300 ENSAIO_REALISTA=1.
process.env.AUTH_SECRET = "segredo-do-ensaio-da-importacao-" + "x".repeat(24);
const fs = require("fs");
const sql = require("mssql");
const L = require("../e2e-localdb/lib");
const { chamarRota } = require("../e2e-localdb/lib-afm");
const { gerarMassa, avisosDaPrevia, comSituacao } = require("./gerar-massa");
const { prepararPar, retratoDoPar, quemFicaPelaRota, juntarEDesfazer } = require("./par-juntar");
const { ok, fim, q, escalar, obterPool } = L;

const LINHAS = Number(process.env.ENSAIO_LINHAS || 6000);
const SEMENTE = Number(process.env.ENSAIO_SEMENTE || 20261205);
const SAIDA = process.env.ENSAIO_SAIDA || "C:/tmp/ieadespa-membros/ensaio";
const ORCAMENTO = process.env.ENSAIO_ORCAMENTO_MS ? Number(process.env.ENSAIO_ORCAMENTO_MS) : null;
const FICHAS_EXTRA = Number(process.env.ENSAIO_FICHAS_EXTRA || 0);
const REALISTA = process.env.ENSAIO_REALISTA === "1";
const SITUACAO = process.env.ENSAIO_SITUACAO === "1";   // #340: a planilha com a situação, a data e a forma de entrada e o endereço
const TETO_LEITURAS = 100000;   // páginas lidas numa execução de uma consulta: acima disso, ela lê a tabela inteira (ou mais) e não aguenta o Basic
const GERAL_ID = 9701;
const tok = () => L.GERAL(GERAL_ID, ["pessoas"]);

// as idas ao banco: cada request.query da ponte conta uma, com o tempo, dentro da fase que estiver valendo
const idas = { fase: "preparo", porFase: {} };
const queryOriginal = sql.Request.prototype.query;
sql.Request.prototype.query = async function (texto) {
  const f = (idas.porFase[idas.fase] = idas.porFase[idas.fase] || { idas: 0, ms: 0 });
  const t0 = process.hrtime.bigint();
  try { return await queryOriginal.call(this, texto); } finally { f.idas++; f.ms += Number(process.hrtime.bigint() - t0) / 1e6; }
};
const fase = (nome) => { idas.fase = nome; return idas.porFase[nome] = idas.porFase[nome] || { idas: 0, ms: 0 }; };

// a memória: a maior que o processo usou enquanto a fase rodava (amostra a cada 25 ms, mais a de antes e a de depois)
async function medirMemoria(fazer) {
  const mb = (b) => Math.round((b / 1048576) * 10) / 10;
  let pico = process.memoryUsage().rss;
  const antes = process.memoryUsage();
  const timer = setInterval(() => { pico = Math.max(pico, process.memoryUsage().rss); }, 25);
  const t0 = Date.now();
  try {
    const r = await fazer();
    pico = Math.max(pico, process.memoryUsage().rss);
    return { r, ms: Date.now() - t0, memoria: { rssAntesMb: mb(antes.rss), rssPicoMb: mb(pico), heapDepoisMb: mb(process.memoryUsage().heapUsed) } };
  } finally { clearInterval(timer); }
}

const R = (opcoes) => chamarRota("ImportacaoMembros/index.js", { token: tok(), ...opcoes });

// (#79) Depois da importação da massa realista, cada caso da variedade conferido nas fichas e nas pendências que ficaram no banco. Devolve as contas para o
// relatório; `mesmaPessoaSemAviso` é o que a regra de hoje deixa passar (a mesma pessoa com duas matrículas, o nome escrito de outro jeito e sem CPF).
async function conferirVariedade(importacaoId, plantio) {
  const V = plantio.realista;
  console.log("== a variedade de uma igreja de verdade (a massa realista, #79) ==");
  const { chaveNome } = require(L.path.join(L.API, "shared/importacaoMembros"));
  const linhas = await q(`SELECT l.MatriculaArquivo AS arq, l.Estado AS estado, l.Problemas AS problemas, l.MatriculaFinal AS final, l.Nome AS nome,
      m.Telefone AS telefone, m.DataNascimento AS nascimento, m.Sexo AS sexo
    FROM ImportacoesMembrosLinhas l LEFT JOIN MembroReferencia m ON m.MembroId = l.MatriculaFinal WHERE l.ImportacaoId = @id`, { id: importacaoId });
  const porMatricula = new Map(linhas.map((l) => [String(l.arq), l]));
  const linha = (m) => porMatricula.get(String(m)) || {};
  const entrou = (m) => linha(m).estado === "IMPORTADA" && Number.isInteger(linha(m).final);
  const digitos = (v) => String(v || "").replace(/\D/g, "");
  const repetidas = await q(`SELECT MembroId AS a, OutroMembroId AS b FROM FichasPendencias WHERE Origem = N'IMPORTACAO' AND Tipo = N'REPETIDA'`);
  const marcadas = (x, y) => repetidas.some((p) => (p.a === x && p.b === y) || (p.a === y && p.b === x));
  const marcadasNoArquivo = (d) => marcadas(linha(d.matriculas[0]).final, linha(d.matriculas[1]).final);

  ok(V.familias.every((f) => f.matriculas.every(entrou)), `as ${V.familias.length} famílias entraram inteiras`);
  ok(V.familias.every((f) => {
    const ordem = [...f.matriculas].sort((a, b) => Number(a) - Number(b));
    return digitos(linha(ordem[0]).telefone) === f.celular && ordem.slice(1).every((m) => !linha(m).telefone);
  }), "o celular da família ficou só na ficha de menor matrícula; as outras, sem celular (para a secretaria completar)");
  const comCpf = V.mesmaPessoa.filter((d) => d.comCpf), semCpf = V.mesmaPessoa.filter((d) => !d.comCpf);
  ok(comCpf.every((d) => d.matriculas.every(entrou) && marcadasNoArquivo(d)),
    "a mesma pessoa com duas matrículas e o mesmo CPF: as duas entram, marcadas como possível repetida");
  const semAviso = semCpf.filter((d) => d.matriculas.every(entrou) && !marcadasNoArquivo(d));
  ok(semAviso.length === semCpf.length, `a mesma pessoa com duas matrículas e sem CPF: as duas entram, sem aviso (a regra de hoje; ${semCpf.length} duplas)`);
  ok(V.homonimos.every((par) => par.every(entrou)), `os ${V.homonimos.length} pares de homônimos (pessoas diferentes) entraram os dois`);
  // a linha que fica de fora não guarda a matrícula do arquivo (a minimização): acha-se pelo nome, com a chave da regra (sem acento e sem maiúscula)
  const foraPeloNome = new Set(linhas.filter((l) => l.estado === "FORA" && /NOME_REPETIDO_NO_ARQUIVO/.test(l.problemas || "")).map((l) => chaveNome(l.nome)));
  ok(V.mesmoNomeSemAcento.every((par) => {
    const menor = [...par].sort((a, b) => Number(a) - Number(b))[0];
    return entrou(menor) && !porMatricula.has(String(par.find((m) => m !== menor))) && foraPeloNome.has(chaveNome(linha(menor).nome));
  }), "o mesmo nome escrito sem acento: a de menor matrícula entra; a outra fica de fora pelo nome repetido");
  ok(V.camposFaltando.every((m) => entrou(m) && (linha(m).nascimento == null || linha(m).sexo == null)),
    `as ${V.camposFaltando.length} sem o nascimento ou o sexo entraram assim mesmo`);
  const cadastradas = plantio.fichasNoBanco.filter((f) => f.cpf);
  const agora = new Map((await q(`SELECT MembroId, Cpf, Telefone, Email FROM MembroReferencia WHERE MembroId IN (${cadastradas.map((f) => Number(f.membroId)).join(",") || 0})`))
    .map((l) => [l.MembroId, l]));
  ok(cadastradas.length > 0 && cadastradas.every((f) => { const a = agora.get(f.membroId) || {}; return a.Cpf === f.cpf && digitos(a.Telefone) === digitos(f.telefone) && (a.Email || null) === (f.email || null); }),
    `as ${cadastradas.length} pessoas já cadastradas no sistema continuaram como estavam (o CPF, o celular e o e-mail)`);
  return { familias: V.familias.length, pessoasNasFamilias: V.familias.reduce((s, f) => s + f.matriculas.length, 0), mesmaPessoaComCpf: comCpf.length,
    mesmaPessoaSemAviso: semAviso.length, homonimos: V.homonimos.length, mesmoNomeSemAcento: V.mesmoNomeSemAcento.length, camposFaltando: V.camposFaltando.length,
    jaCadastradas: cadastradas.length };
}
const percentil = (lista, p) => { const o = [...lista].sort((a, b) => a - b); return o.length ? o[Math.min(o.length - 1, Math.ceil((p / 100) * o.length) - 1)] : 0; };

async function principal() {
  await obterPool();
  fs.mkdirSync(SAIDA, { recursive: true });
  const relatorio = { quando: new Date().toISOString(), linhas: LINHAS, semente: SEMENTE, banco: "LocalDB (ponte PowerShell)", orcamentoMs: ORCAMENTO, realista: REALISTA, situacao: SITUACAO };

  console.log("== o cenário ==");
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembros") === 0, "nenhuma importação na base");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área Ensaio'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const nomesCongs = Array.from({ length: 45 }, (_, i) => `Congregação Ensaio ${String(i + 1).padStart(2, "0")}`);
  for (const nome of nomesCongs) await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a)", { n: nome, a: area });
  const congSede = await escalar("SELECT CongregacaoId FROM Congregacoes WHERE Nome = @n", { n: nomesCongs[0] });
  await q(`IF NOT EXISTS (SELECT 1 FROM MembroReferencia WHERE MembroId = @id) INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro)
    VALUES (@id, N'Secretaria Geral Ensaio', @c, N'ATIVO', N'EM_COMUNHAO')`, { id: GERAL_ID, c: congSede });
  const massa = gerarMassa({ linhas: LINHAS, semente: SEMENTE, congregacoes: nomesCongs, realista: REALISTA });
  const plantio = massa.plantio, texto = SITUACAO ? comSituacao(massa.texto) : massa.texto;
  // metade dos bairros da massa já no catálogo, escritos sem maiúscula: a ficha tem de ficar com o do catálogo
  if (SITUACAO) for (let i = 1; i <= 30; i++) await q("INSERT INTO Bairros (Nome, Cidade, UF) VALUES (@n, N'Cidade Exemplo', N'PA')", { n: `bairro ensaio ${String(i).padStart(2, "0")}` });
  // as fichas que já existem e batem com linhas do arquivo (a matrícula, o CPF, o nome completo, o celular e o e-mail)
  for (const f of plantio.fichasNoBanco) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, Cpf, Email, Telefone)
      VALUES (@id, @n, @c, N'ATIVO', N'EM_COMUNHAO', @d, @cpf, @em, @tel)`,
      { id: f.membroId, n: f.nome, c: congSede, d: f.dataNascimento || "1970-01-01", cpf: f.cpf || null, em: f.email || null, tel: f.telefone || null });
  }
  // as fichas que já estão no banco antes da importação (fictícias, matrículas 600001 em diante: fora da massa, das fichas plantadas e da base), com o
  // nascimento espalhado em 70 anos; nenhuma tem o nome de uma linha do arquivo
  if (FICHAS_EXTRA > 0) {
    await q(`WITH n AS (SELECT TOP (@k) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS i FROM sys.all_objects a CROSS JOIN sys.all_objects b)
      INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento)
      SELECT 600000 + n.i, CONCAT(N'Ficha Base ', n.i, N' (Fictícia)'), @c, N'ATIVO', N'EM_COMUNHAO', DATEADD(DAY, (n.i * 37) % 25550, '1940-01-01')
      FROM n WHERE NOT EXISTS (SELECT 1 FROM MembroReferencia m WHERE m.MembroId = 600000 + n.i)`, { k: FICHAS_EXTRA, c: congSede });
  }
  const fichasAntes = await escalar("SELECT COUNT(*) FROM MembroReferencia");
  relatorio.fichasNoBancoAntes = fichasAntes;
  // a maior matrícula do banco antes da prévia (as fichas plantadas vão até 900403): diz os avisos gerais esperados e o primeiro número novo
  const esperadoDaPrevia = avisosDaPrevia(plantio.gabarito, await escalar("SELECT ISNULL(MAX(MembroId), 0) FROM MembroReferencia"));
  relatorio.arquivo ={ bytes: Buffer.byteLength(texto, "utf8"), corpoJsonBytes: Buffer.byteLength(JSON.stringify({ nomeArquivo: "massa.csv", texto }), "utf8") };
  relatorio.gabarito = plantio.gabarito;
  console.log(`  massa: ${LINHAS} pessoas, ${relatorio.arquivo.bytes.toLocaleString("pt-BR")} bytes (o corpo do pedido: ${relatorio.arquivo.corpoJsonBytes.toLocaleString("pt-BR")}); ${fichasAntes} fichas no banco antes`);

  // a ida ao banco mais simples, para separar o custo da ponte do trabalho do banco
  fase("calibragem");
  const tc = Date.now();
  for (let i = 0; i < 200; i++) await q("SELECT 1 AS um");
  relatorio.idaVaziaMs = Math.round(((Date.now() - tc) / 200) * 100) / 100;
  await q("DBCC FREEPROCCACHE WITH NO_INFOMSGS");

  console.log("== a prévia do arquivo inteiro ==");
  const fp = fase("previa");
  const pv = await medirMemoria(() => R({ metodo: "POST", binding: { acao: "previa" }, corpo: { nomeArquivo: "massa-ensaio.csv", texto } }));
  ok(pv.r.status === 200 && pv.r.body.sucesso === true, "a prévia passou", pv.r.status === 200 ? undefined : pv.r.body);
  const resumo = (pv.r.body && pv.r.body.resumo) || {};
  relatorio.previa = { ms: pv.ms, idas: fp.idas, idasMs: Math.round(fp.ms), memoria: pv.memoria,
    resumo: { total: resumo.total, novas: resumo.novas, problemas: resumo.problemas, numeroNovo: resumo.numeroNovo, possivelRepetida: resumo.possivelRepetida, jaExistem: resumo.jaExistem,
      nomeRepetido: resumo.nomeRepetido, contatoRepetido: resumo.contatoRepetido },
    avisosGerais: (resumo.avisosGerais || []).map((a) => a.codigo).sort(), primeiraMatriculaNova: resumo.primeiraMatriculaNova };
  console.log(`  ${pv.ms} ms, ${fp.idas} idas ao banco, memória: ${JSON.stringify(pv.memoria)}`);
  ok(JSON.stringify(relatorio.previa.avisosGerais) === JSON.stringify(esperadoDaPrevia.avisosGerais),
    `os avisos gerais: ${esperadoDaPrevia.avisosGerais.join(", ")}`, relatorio.previa.avisosGerais);
  ok(resumo.primeiraMatriculaNova === esperadoDaPrevia.primeiraMatriculaNova, `o primeiro número novo: ${esperadoDaPrevia.primeiraMatriculaNova}`, resumo.primeiraMatriculaNova);
  ok(resumo.total === plantio.gabarito.total, `o total da prévia é o do arquivo (${plantio.gabarito.total})`, resumo.total);
  ok(resumo.problemas === plantio.gabarito.problemas, `as que ficam de fora: ${plantio.gabarito.problemas} (congregação desconhecida, GERAL e vazia, sem nome, ';' solto, matrícula de outra ficha)`, resumo.problemas);
  ok(resumo.numeroNovo === plantio.gabarito.numeroNovo, `as que entram com a próxima matrícula: ${plantio.gabarito.numeroNovo} (zerada, vazia, que não é número, repetida)`, resumo.numeroNovo);
  ok(resumo.possivelRepetida >= plantio.gabarito.possivelRepetidaNoMinimo, `as possíveis repetidas: pelo menos ${plantio.gabarito.possivelRepetidaNoMinimo}`, resumo.possivelRepetida);
  ok(resumo.nomeRepetido === plantio.gabarito.nomeRepetido, `as de fora pelo nome completo repetido: ${plantio.gabarito.nomeRepetido} (#124)`, resumo.nomeRepetido);
  ok(resumo.contatoRepetido === plantio.gabarito.contatoRepetido, `as que entram sem o celular ou o e-mail repetido: ${plantio.gabarito.contatoRepetido} (#124)`, resumo.contatoRepetido);
  const sit = resumo.situacoes || null;
  relatorio.previa.situacoes = sit;
  if (SITUACAO) {
    ok(sit && sit.emComunhao > 0 && sit.semComunhao > 0 && sit.congregados > 0 && sit.aCompletar > 0 && sit.emComunhao + sit.semComunhao + sit.congregados + sit.aCompletar === resumo.novas,
      `a situação de cada uma: ${JSON.stringify(sit)}`, sit);
  } else ok(sit === null, "sem a coluna da situação, a prévia não fala dela", sit);
  const importacaoId = pv.r.body && pv.r.body.importacaoId;
  const linhasGravadas = await escalar("SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @id", { id: importacaoId });
  ok(linhasGravadas === LINHAS, "a prévia gravou uma linha por pessoa do arquivo", linhasGravadas);

  console.log("== a confirmação (428 sem o fator recente) ==");
  const fc = fase("confirmar");
  const semFator = await chamarRota("ImportacaoMembros/index.js", { metodo: "POST", binding: { acao: "confirmar" }, corpo: { importacaoId },
    token: L.sessao(GERAL_ID, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] }) });
  ok(semFator.status === 428, "sem o fator recente: 428", semFator.status);
  const tcf = Date.now();
  const cf = await R({ metodo: "POST", binding: { acao: "confirmar" }, corpo: { importacaoId } });
  ok(cf.status === 200 && cf.body.sucesso === true, "confirmada", cf.body);
  relatorio.confirmar = { ms: Date.now() - tcf, idas: fc.idas };

  console.log("== os lotes até o fim ==");
  const lotes = [];
  let resultado = null;
  for (let n = 1; n <= 2000 && !resultado; n++) {
    const f = fase(`lote${n}`);
    const lt = await medirMemoria(async () => {
      if (ORCAMENTO == null) return R({ metodo: "POST", binding: { acao: "lote" }, corpo: { importacaoId } });
      const camada = require(L.path.join(L.API, "shared/importacaoMembrosDb"));
      const pool = await require(L.path.join(L.API, "shared/db")).getPool();
      return { status: 200, body: await camada.importarLote(pool, { membroId: GERAL_ID }, importacaoId, { orcamentoMs: ORCAMENTO }) };
    });
    if (lt.r.status !== 200 || lt.r.body.sucesso !== true) { ok(false, `o lote ${n} passou`, lt.r.body); break; }
    lotes.push({ n, ms: lt.ms, idas: f.idas, importadas: lt.r.body.importadas, restantes: lt.r.body.restantes, rssPicoMb: lt.memoria.rssPicoMb });
    if (n === 1 || lt.r.body.concluida || n % (ORCAMENTO == null ? 5 : 25) === 0) console.log(`  lote ${n}: ${lt.ms} ms, ${f.idas} idas, ${lt.r.body.importadas} entraram, faltam ${lt.r.body.restantes}`);
    if (lt.r.body.concluida) resultado = lt.r.body.resultado;
  }
  ok(!!resultado, "a importação terminou (CONCLUIDA)");
  const tempos = lotes.map((l) => l.ms), idasLote = lotes.map((l) => l.idas);
  relatorio.lotes = { quantos: lotes.length, totalMs: tempos.reduce((a, b) => a + b, 0), mediaMs: Math.round(tempos.reduce((a, b) => a + b, 0) / (lotes.length || 1)),
    p95Ms: percentil(tempos, 95), maxMs: Math.max(0, ...tempos), idasPorLoteMedia: Math.round(idasLote.reduce((a, b) => a + b, 0) / (lotes.length || 1)),
    idasPorLoteMax: Math.max(0, ...idasLote), ultimo: lotes[lotes.length - 1] || null, rssPicoMb: Math.max(0, ...lotes.map((l) => l.rssPicoMb)), cadaUm: lotes };
  relatorio.resultado = resultado;

  console.log("== o que ficou no banco ==");
  fase("conferencia");
  const fichasDepois = await escalar("SELECT COUNT(*) FROM MembroReferencia");
  const entraram = fichasDepois - fichasAntes;
  ok(entraram === plantio.gabarito.entram, `entraram ${plantio.gabarito.entram} fichas (o total menos as que ficam de fora)`, entraram);
  ok(resultado && resultado.importadas === entraram && resultado.fora === plantio.gabarito.problemas, "o resultado bate com as fichas e com as de fora", resultado);
  const pend = Object.fromEntries((await q(`SELECT Tipo, COUNT(*) AS n FROM FichasPendencias WHERE Origem = N'IMPORTACAO' AND Situacao = N'ABERTA' GROUP BY Tipo`)).map((l) => [l.Tipo, l.n]));
  relatorio.pendencias = pend;
  const completas = SITUACAO && sit ? sit.emComunhao + sit.semComunhao + sit.congregados : 0;
  ok(pend.ARROLAMENTO === entraram - completas, `cada ficha a completar com a pendência do arrolamento (${entraram - completas})`, pend);
  ok(await escalar(`SELECT COUNT(*) FROM FichasPendencias WHERE Origem = N'IMPORTACAO' AND Tipo = N'ARROLAMENTO' AND Situacao = N'RESOLVIDA' AND Resolucao = N'COMPLETADA' AND ResolvidaPor = @g`,
    { g: GERAL_ID }) === completas, `as completas com a pendência já resolvida (${completas})`);
  ok(pend.NUMERO === plantio.gabarito.numeroNovo, "a pendência do número para cada uma que entrou com a próxima matrícula", pend);
  ok((pend.REPETIDA || 0) >= plantio.gabarito.possivelRepetidaNoMinimo, "a pendência de possível repetida, pelo menos as plantadas", pend);
  const porSituacao = Object.fromEntries((await q(`SELECT m.SituacaoMembro AS s, COUNT(*) AS n FROM ImportacoesMembrosLinhas l JOIN MembroReferencia m ON m.MembroId = l.MatriculaFinal
    WHERE l.ImportacaoId = @id GROUP BY m.SituacaoMembro`, { id: importacaoId })).map((l) => [l.s, l.n]));
  const esperadas = SITUACAO && sit ? { EM_COMUNHAO: sit.emComunhao, SEM_COMUNHAO: sit.semComunhao, CONGREGADO: sit.congregados, ARROLAMENTO: sit.aCompletar } : { ARROLAMENTO: entraram };
  ok(Object.keys(porSituacao).length === Object.keys(esperadas).length && Object.entries(esperadas).every(([s, n]) => porSituacao[s] === n),
    SITUACAO ? "no banco, as situações que a prévia disse" : "todas em arrolamento", porSituacao);
  // o endereço de cada uma, pela posição dela na massa (a linha do arquivo - 1): 1 em 10 sem endereço, 1 só com a rua, 1 sem o CEP
  const en = (await q(`SELECT COUNT(*) AS n, SUM(CASE WHEN m.Endereco IS NULL THEN 1 ELSE 0 END) AS sem,
      SUM(CASE WHEN (l.Linha - 1) % 10 = 9 AND m.Endereco IS NULL THEN 1 WHEN (l.Linha - 1) % 10 = 8 AND m.EnderecoLogradouro IS NOT NULL AND m.EnderecoBairroId IS NULL AND m.EnderecoBairroTexto IS NULL THEN 1
        WHEN (l.Linha - 1) % 10 < 8 AND m.EnderecoCidade = N'Cidade Exemplo' AND (CASE WHEN m.EnderecoCep IS NULL THEN 1 ELSE 0 END) = (CASE WHEN (l.Linha - 1) % 10 = 7 THEN 1 ELSE 0 END)
          AND (((l.Linha - 1) % 60 < 30 AND m.EnderecoBairroId IS NOT NULL AND m.EnderecoBairroTexto IS NULL AND m.Endereco LIKE N'%bairro ensaio%') OR ((l.Linha - 1) % 60 >= 30 AND m.EnderecoBairroId IS NULL AND m.EnderecoBairroTexto IS NOT NULL)) THEN 1 ELSE 0 END) AS certas
    FROM ImportacoesMembrosLinhas l JOIN MembroReferencia m ON m.MembroId = l.MatriculaFinal WHERE l.ImportacaoId = @id`, { id: importacaoId }))[0];
  ok(SITUACAO ? en.certas === entraram : en.sem === entraram, SITUACAO ? "o endereço de cada uma: o bairro do catálogo quando bate, escrito quando não; sem o CEP e o bairro que não serviam" : "nenhuma com endereço", en);
  ok(await escalar("SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @id AND (Cpf IS NOT NULL OR Telefone IS NOT NULL OR NomeMae IS NOT NULL OR Email IS NOT NULL OR SituacaoMembro IS NOT NULL OR Endereco IS NOT NULL)",
    { id: importacaoId }) === 0, "no fim, as linhas da importação sem o CPF, o celular, a mãe, o e-mail, a situação e o endereço");
  ok(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId BETWEEN 810001 AND 899999 AND (Nome LIKE N'%ã%' OR Nome LIKE N'%ç%' OR Nome LIKE N'%''%')") > 0,
    "os acentos e o apóstrofo chegaram inteiros nas fichas");
  // (só os grupos com alguma ficha desta importação: a base pode ter nomes repetidos de antes, que a 190 lista e não apaga)
  const repetidosComImportada = (col) => escalar(`SELECT COUNT(*) FROM (SELECT m.${col} FROM MembroReferencia m LEFT JOIN ImportacoesMembrosLinhas l
    ON l.ImportacaoId = @id AND l.MatriculaFinal = m.MembroId GROUP BY m.${col} HAVING COUNT(*) > 1 AND COUNT(l.Linha) > 0) x`, { id: importacaoId });
  ok(await repetidosComImportada("NomeChave") === 0 && await repetidosComImportada("TelefoneChave") === 0 && await repetidosComImportada("EmailChave") === 0,
    "depois da importação, nenhum nome completo, celular ou e-mail repetido entre as fichas (#124)");
  if (REALISTA) relatorio.variedade = await conferirVariedade(importacaoId, plantio);

  // as consultas mais pesadas do banco durante o ensaio (o plano de cada uma fica para quem for olhar; aqui, o custo). O banco do comando vem dos atributos
  // do plano: no comando com parâmetros (sp_executesql), o dbid do texto vem nulo (o primeiro ensaio, de 26/11, voltou sem nenhuma linha por isso)
  const pesadas = await q(`SELECT TOP 12 qs.execution_count AS execucoes, CAST(qs.total_elapsed_time / 1000.0 AS DECIMAL(12,1)) AS totalMs,
      CAST(qs.max_elapsed_time / 1000.0 AS DECIMAL(12,1)) AS maxMs, qs.total_logical_reads AS leituras, qs.max_logical_reads AS maxLeituras,
      qs.total_logical_writes AS escritas, LEFT(REPLACE(REPLACE(SUBSTRING(t.text, qs.statement_start_offset / 2 + 1,
        (CASE WHEN qs.statement_end_offset = -1 THEN DATALENGTH(t.text) ELSE qs.statement_end_offset END - qs.statement_start_offset) / 2 + 1), CHAR(10), ' '), CHAR(13), ' '), 160) AS trecho
    FROM sys.dm_exec_query_stats qs CROSS APPLY sys.dm_exec_sql_text(qs.sql_handle) t
    CROSS APPLY (SELECT CONVERT(INT, value) AS dbid FROM sys.dm_exec_plan_attributes(qs.plan_handle) WHERE attribute = N'dbid') pa
    WHERE pa.dbid = DB_ID() ORDER BY qs.total_elapsed_time DESC`);
  // a que mais leu numa execução (pode não estar entre as mais demoradas): nenhuma consulta pode reler o arquivo inteiro (ou a tabela das fichas) uma
  // vez para cada ficha ou para cada linha
  const maisLeu = (await q(`SELECT TOP 1 qs.max_logical_reads AS maxLeituras, qs.execution_count AS execucoes, LEFT(REPLACE(REPLACE(SUBSTRING(t.text, qs.statement_start_offset / 2 + 1,
        (CASE WHEN qs.statement_end_offset = -1 THEN DATALENGTH(t.text) ELSE qs.statement_end_offset END - qs.statement_start_offset) / 2 + 1), CHAR(10), ' '), CHAR(13), ' '), 160) AS trecho
    FROM sys.dm_exec_query_stats qs CROSS APPLY sys.dm_exec_sql_text(qs.sql_handle) t
    CROSS APPLY (SELECT CONVERT(INT, value) AS dbid FROM sys.dm_exec_plan_attributes(qs.plan_handle) WHERE attribute = N'dbid') pa
    WHERE pa.dbid = DB_ID() ORDER BY qs.max_logical_reads DESC`))[0] || { maxLeituras: 0, trecho: "" };
  relatorio.consultaQueMaisLeu = { ...maisLeu, maxLeituras: Number(maisLeu.maxLeituras), trecho: String(maisLeu.trecho).replace(/\s+/g, " ").trim() };
  ok(relatorio.consultaQueMaisLeu.maxLeituras <= TETO_LEITURAS,
    `nenhuma consulta lê mais de ${TETO_LEITURAS.toLocaleString("pt-BR")} páginas numa execução (a que mais leu: ${relatorio.consultaQueMaisLeu.maxLeituras.toLocaleString("pt-BR")})`,
    relatorio.consultaQueMaisLeu.trecho.slice(0, 120));
  relatorio.consultasPesadas = pesadas.map((l) => ({ ...l, totalMs: Number(l.totalMs), maxMs: Number(l.maxMs), trecho: String(l.trecho).replace(/\s+/g, " ").trim() }));
  relatorio.idasPorFase = Object.fromEntries(Object.entries(idas.porFase).filter(([k]) => !/^lote\d+$/.test(k)));

  // #110: o par que exercita os dois comandos que pedem o ALTER do banco (par-juntar.js). Depois da medida das consultas, para o juntar não entrar nela.
  console.log("== o juntar e o desfazer com um par que pede o ALTER (#110) ==");
  fase("juntar");
  const dupla = (await q(`SELECT TOP 1 p.MembroId AS a, p.OutroMembroId AS b FROM FichasPendencias p
    JOIN MembroReferencia a ON a.MembroId = p.MembroId JOIN MembroReferencia b ON b.MembroId = p.OutroMembroId
    WHERE p.Origem = N'IMPORTACAO' AND p.Tipo = N'REPETIDA' AND p.Situacao = N'ABERTA' ORDER BY p.PendenciaId`))[0];
  ok(!!dupla, "a importação marcou ao menos um par de possíveis repetidas", dupla);
  // quem fica é a rota que decide (a regra dela): o consentimento e o ministério vão na ficha que SAI de verdade
  const par = dupla ? await quemFicaPelaRota({ chamarRota, token: tok, a: dupla.a, b: dupla.b }) : null;
  ok(!dupla || !!par, "a comparação diz quem fica e quem sai", dupla);
  if (par) {
    const departamentoId = await escalar("SELECT TOP 1 DepartamentoId FROM Departamentos WHERE Ativo = 1 ORDER BY DepartamentoId");
    await prepararPar(q, { fica: par.fica, sai: par.sai, departamentoId });
    const antesDoPar = await retratoDoPar(q, par);
    const jd = await juntarEDesfazer({ sql, chamarRota, token: tok, fica: par.fica, sai: par.sai });
    ok(jd.juntar.r.status === 200 && jd.juntar.r.body.sucesso === true, "juntou o par", jd.juntar.r.body);
    ok(jd.juntar.desligar >= 1, "o juntar desligou a proteção do histórico (DISABLE TRIGGER: pede o ALTER)", jd.juntar.desligar);
    ok(jd.desfazer && jd.desfazer.r.status === 200 && jd.desfazer.r.body.sucesso === true, "desfez a junção (pela rota: a tela não tem o botão)", jd.desfazer && jd.desfazer.r.body);
    ok(jd.desfazer && jd.desfazer.numero >= 1, "o desfazer devolveu a linha arquivada com o número de antes (SET IDENTITY_INSERT: pede o ALTER)", jd.desfazer && jd.desfazer.numero);
    ok(await retratoDoPar(q, par) === antesDoPar, "tudo voltou como era");
    relatorio.juntar = { desligar: jd.juntar.desligar, numeroNoDesfazer: jd.desfazer ? jd.desfazer.numero : 0 };
  }

  const arq = `${SAIDA}/relatorio-ensaio-${LINHAS}${SITUACAO ? "-situacao" : ""}${ORCAMENTO == null ? "" : `-orcamento-${ORCAMENTO}`}.json`;
  fs.writeFileSync(arq, JSON.stringify(relatorio, null, 2));
  console.log("== resumo ==");
  console.log(`  ida vazia ao banco (a ponte): ${relatorio.idaVaziaMs} ms`);
  console.log(`  prévia: ${relatorio.previa.ms} ms, ${relatorio.previa.idas} idas, pico de memória ${relatorio.previa.memoria.rssPicoMb} MB`);
  console.log(`  lotes: ${relatorio.lotes.quantos}, total ${relatorio.lotes.totalMs} ms, média ${relatorio.lotes.mediaMs} ms, p95 ${relatorio.lotes.p95Ms} ms, máx ${relatorio.lotes.maxMs} ms`);
  console.log(`  idas por lote: média ${relatorio.lotes.idasPorLoteMedia}, máx ${relatorio.lotes.idasPorLoteMax}; o último (o fim): ${JSON.stringify(relatorio.lotes.ultimo)}`);
  for (const p of relatorio.consultasPesadas.slice(0, 6)) console.log(`  pesada: ${p.execucoes}x, ${p.totalMs} ms no total, máx ${p.maxMs} ms, ${p.leituras} leituras — ${p.trecho.slice(0, 110)}`);
  console.log(`  relatório: ${arq}`);
  fim("ensaio-importacao");
}

principal().catch((e) => { console.error("ERRO NO ENSAIO:", e && e.stack ? e.stack : e); process.exitCode = 1; L.shimEncerrar && L.shimEncerrar(); });
