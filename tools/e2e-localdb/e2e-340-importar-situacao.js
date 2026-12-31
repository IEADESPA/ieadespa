// e2e-340-importar-situacao.js — a importação com a SITUAÇÃO e o ENDEREÇO na planilha (issue #340; migração 513; 30/12/2026), contra o SQL Server de verdade e
// pela rota. Só dados de mentira ("... E2E340", matrículas 997400 a 997440). Prova:
//   1. a migração 513 roda duas vezes, volta (o bloco VOLTA-513) e roda de novo;
//   2. a prévia: os quatro números, os avisos de cada linha, e nada do endereço na resposta, na lista e no CSV;
//   3. quem entra completo e quem entra a completar, com a situação, a data, a forma e o batismo na ficha; o CPF e a matrícula tomados depois da prévia;
//   4. a pendência resolvida por quem importou, a trilha (e a cadeia), o painel e o andamento do arrolamento, e o 409 ao completar de novo;
//   5. o voto (18 anos e 90 dias) e o "pôr no cargo", como nas fichas completadas pela secretaria;
//   6. o endereço: o bairro do catálogo, o escrito, as partes que não servem; quem vê e quem não vê;
//   7. no fim, os dados pessoais das linhas apagados, também a situação e o endereço.
// `BASE=cenario-509 bash rodar.sh roteiro e2e-340-importar-situacao.js`
process.env.AUTH_SECRET = "segredo-da-importacao-com-situacao-" + "x".repeat(24);
const fs = require("fs");
const crypto = require("crypto");
const L = require("./lib");
const { ok, q, um, escalar, path } = L;
const { chamarRota } = require("./lib-afm");

const T = "E2E340", VN = `Vila Nova ${T}`, MS = `Monte Sião ${T}`, ADM = 997400;
const fator = () => ({ via: "CHAVE", em: Date.now() });
const geral = () => L.sessao(ADM, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas", "assembleia", "estrutura", "permissoes"] });
const local = (c) => L.LIDER(997401, ["pessoas"], [c]);
const dia = (atras) => new Date(Date.now() - 3 * 3600e3 - atras * 864e5).toISOString().slice(0, 10);
const br = (iso) => iso.split("-").reverse().join("/");
function cpfDe(base9) {
  const b = String(base9).padStart(9, "0");
  const dv = (s) => { let t = 0; for (let i = 0; i < s.length; i++) t += Number(s[i]) * (s.length + 1 - i); const r = (t * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(b); return b + d1 + dv(b + d1);
}
const CPF_A = cpfDe(997400001), CPF_B = cpfDe(997400002);
const CAB = "MATRÍCULA;NOME;IGREJA;NASCIMENTO;CPF;SITUAÇÃO;DATA DE ENTRADA;FORMA DE ENTRADA;DATA DE BATISMO;RUA;NÚMERO;COMPLEMENTO;BAIRRO;CIDADE;UF;CEP";
const END = "Rua Exemplo;S/N;;NOVA CONQUISTA/ PALMARES SUL;Cidade Exemplo;PA;";
// matrícula, nome, congregação, nascimento, CPF, situação, data, forma, batismo, endereço; e o esperado: a situação na ficha e os avisos da prévia
const GENTE = [
  [997410, "Ana Comunhão", VN, "01/01/1980", "", "EM COMUNHÃO", "10/05/2010", "BATISMO", "10/05/2010", END, "EM_COMUNHAO", []],
  [997411, "Beto Semcomunhão", VN, "01/01/1981", "", "Sem Comunhão", "10/05/2011", "CARTA", "", "Rua Exemplo;QD99 LT99;;bairro da paz e2e340;cidade exemplo;pa;68515000", "SEM_COMUNHAO", []],
  [997412, "Caio Congregado", MS, "01/01/1982", "", "CONGREGADO", "", "", "", ";;;;;;", "CONGREGADO", []],
  [997413, "Davi Novato", VN, "01/01/1983", "", "EM COMUNHÃO", br(dia(89)), "RECONCILIAÇÃO", "", "Rua Exemplo;999C;;Bairro da Paz E2E340;Cidade Exemplo;PA;123", "EM_COMUNHAO", ["ENDERECO_EM_PARTE"]],
  [997414, "Eva Noventa", VN, "01/01/1984", "", "EM COMUNHÃO", br(dia(90)), "ACLAMAÇÃO", "", "Rua Exemplo;;;Bairro sem Cidade;;;", "EM_COMUNHAO", ["ENDERECO_EM_PARTE"]],
  [997415, "Fábio Menor", VN, br(dia(365 * 10)), "", "EM COMUNHÃO", br(dia(200)), "BATISMO", "", ";;;;;;", "EM_COMUNHAO", []],
  [997416, "Gabi Menor", VN, br(dia(365 * 11)), "", "SEM COMUNHÃO", br(dia(200)), "BATISMO", "", ";;;;;;", "SEM_COMUNHAO", []],
  [997417, "Hugo Semnascimento", VN, "", "", "EM COMUNHÃO", "10/05/2012", "BATISMO", "", ";;;;;;", "EM_COMUNHAO", []],
  [997418, "Iara Semdata", VN, "01/01/1988", "", "EM COMUNHÃO", "", "BATISMO", "", ";;;;;;", "ARROLAMENTO", ["SITUACAO_INCOMPLETA"]],
  [997419, "João Outra", VN, "01/01/1989", "", "ATIVO", "10/05/2010", "BATISMO", "", ";;;;;;", "ARROLAMENTO", ["SITUACAO_DESCONHECIDA"]],
  [997420, "Kátia Vazia", VN, "01/01/1990", "", "", "10/05/2010", "BATISMO", "", ";;;;;;", "ARROLAMENTO", []],
  [997421, "Lucas Repetido", VN, "01/01/1991", CPF_A, "EM COMUNHÃO", "10/05/2010", "BATISMO", "", ";;;;;;", "ARROLAMENTO", ["CPF_EM_OUTRA_FICHA", "SITUACAO_REPETIDA"]],
  // depois da prévia: o CPF desta vai para outra ficha; a matrícula da de baixo é usada por outro cadastro
  [997422, "Marta Tomado", VN, "01/01/1992", CPF_B, "EM COMUNHÃO", "10/05/2010", "BATISMO", "", ";;;;;;", "ARROLAMENTO", []],
  [997423, "Nilo Adiado", VN, "01/01/1993", "", "EM COMUNHÃO", "10/05/2010", "BATISMO", "", END, "EM_COMUNHAO", []]
].map(([m, nome, c, nasc, cpf, sit, data, forma, bat, end, espera, avisos]) => ({ m, nome: `${nome} ${T}`, espera, avisos,
  linha: `${m};${nome} ${T};IEADESPA - ${c};${nasc};${cpf};${sit};${data};${forma};${bat};${end}` }));
const ARQUIVO = [CAB, ...GENTE.map((g) => g.linha)].join("\r\n");
const R = (metodo, acao, corpo, query) => chamarRota("ImportacaoMembros/index.js", { metodo, token: geral(), binding: { acao }, corpo: corpo || {}, query: query || {} });

async function principal() {
  await L.obterPool();
  console.log("== 1. a migração 513 ==");
  const colunas = () => escalar("SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.ImportacoesMembrosLinhas') AND name IN (N'SituacaoMembro', N'Endereco')");
  const regra = () => escalar("SELECT COUNT(*) FROM sys.check_constraints WHERE name = N'CK_ImportacoesMembrosLinhas_Situacao'");
  await L.aplicarMigracao(513); await L.aplicarMigracao(513);
  ok(await colunas() === 2 && await regra() === 1, "duas vezes: as duas colunas e a regra da situação");
  const pasta = path.join(L.API, "..", "sql", "migrations");
  const volta = fs.readFileSync(path.join(pasta, fs.readdirSync(pasta).find((n) => n.startsWith("513_"))), "utf8").match(/\/\* VOLTA-513\s([\s\S]*?)VOLTA-513 \*\//)[1];
  for (const c of volta.split(/;\s*(?:\r?\n|$)/).map((t) => t.trim()).filter(Boolean)) await q(c);
  ok(await colunas() === 0 && await regra() === 0, "a volta tira as colunas e a regra");
  await L.aplicarMigracao(513);
  ok(await colunas() === 2 && await regra() === 1, "e a 513 roda de novo");

  console.log("== o cenário ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (@n); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: `Área ${T}` }))[0].id;
  const cong = {};
  for (const n of [VN, MS]) cong[n] = (await q("INSERT INTO Congregacoes (Nome, AreaId) VALUES (@n, @a); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n, a: area }))[0].id;
  const ficha = (m, nome, cpf = null) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, Cpf) VALUES (@m, @n, @c, N'ATIVO', N'EM_COMUNHAO', @cpf)`,
    { m, n: `${nome} ${T}`, c: cong[VN], cpf });
  await ficha(ADM, "Secretaria Geral"); await ficha(997401, "Secretaria Local"); await ficha(997402, "Já Cadastrada", CPF_A); await ficha(997403, "Recebe o CPF");
  await q("INSERT INTO Bairros (Nome, Cidade, UF) VALUES (@n, N'Cidade Exemplo', N'PA')", { n: `Bairro da Paz ${T}` });
  const auditAntes = await escalar("SELECT ISNULL(MAX(AuditId), 0) FROM AuditLog");

  console.log("== 2. a prévia ==");
  const pv = await R("POST", "previa", { nomeArquivo: "e2e340.csv", texto: ARQUIVO });
  const resumo = (pv.body && pv.body.resumo) || {}, id = pv.body && pv.body.importacaoId;
  ok(pv.status === 200 && resumo.novas === GENTE.length && resumo.problemas === 0, "todos entram", pv.body && (pv.body.mensagem || resumo));
  ok(JSON.stringify(resumo.situacoes) === JSON.stringify({ emComunhao: 7, semComunhao: 2, congregados: 1, aCompletar: 4 }), "os quatro números", resumo.situacoes);
  const gravadas = await q("SELECT Linha, Avisos, SituacaoMembro, Endereco FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @id ORDER BY Linha", { id });
  GENTE.forEach((g, i) => ok(String(gravadas[i].Avisos || "").split(",").filter(Boolean).sort().join() === [...g.avisos].sort().join(), `os avisos de ${g.nome}`, gravadas[i].Avisos));
  const lista = await R("GET", "lista", null, { importacaoId: String(id) }), csv = await R("GET", "lista.csv", null, { importacaoId: String(id) });
  ok(lista.status === 200 && csv.status === 200 && ![pv, lista, csv].some((x) => /Rua Exemplo|QD99|PALMARES|68515/i.test(JSON.stringify(x.body))), "nada do endereço na prévia, na lista nem no CSV");

  console.log("== 3. os lotes ==");
  await q("UPDATE MembroReferencia SET Cpf = @c WHERE MembroId = 997403", { c: CPF_B });
  await ficha(997423, "Tomou a Matrícula");
  const cf = await R("POST", "confirmar", { importacaoId: id });
  ok(cf.status === 200, "confirmada", cf.body);
  let fim = null;
  for (let n = 0; n < 10 && !fim; n++) { const l = await R("POST", "lote", { importacaoId: id }); if (l.status !== 200) { ok(false, "o lote passou", l.body); break; } if (l.body.concluida) fim = l.body.resultado; }
  ok(fim && fim.importadas === GENTE.length && fim.fora === 0, "todos entraram", fim);
  const fichas = await q(`SELECT m.MembroId AS m, m.Nome AS nome, m.SituacaoMembro AS s, CONVERT(varchar(10), m.DataAdmissao, 120) AS da, m.FormaAdmissao AS fa, CONVERT(varchar(10), m.DataBatismo, 120) AS bat,
      m.Cpf AS cpf, m.Endereco AS e, m.EnderecoNumero AS numero, m.EnderecoBairroId AS bairroId, m.EnderecoBairroTexto AS bairro, m.EnderecoCidade AS cidade, m.EnderecoUF AS uf, m.EnderecoCep AS cep, m.EnderecoLogradouro AS rua
    FROM ImportacoesMembrosLinhas l JOIN MembroReferencia m ON m.MembroId = l.MatriculaFinal WHERE l.ImportacaoId = @id`, { id });
  const f = Object.fromEntries(fichas.map((x) => [x.nome.split(" ")[0], x]));
  for (const g of GENTE) ok((f[g.nome.split(" ")[0]] || {}).s === g.espera, `${g.nome}: ${g.espera}`, f[g.nome.split(" ")[0]]);
  ok(f.Ana.da === "2010-05-10" && f.Ana.fa === "BATISMO" && f.Ana.bat === "2010-05-10" && f.Beto.fa === "CARTA_MUDANCA" && f.Caio.da === null && f.Caio.fa === null, "a data, a forma e o batismo na ficha; o congregado sem os dois", [f.Ana, f.Beto, f.Caio]);
  ok(f.Iara.fa === "BATISMO" && f.João.da === "2010-05-10" && f.Kátia.da === "2010-05-10", "quem ficou a completar entra com o que veio");
  ok(f.Marta.cpf === null && f.Nilo.m !== 997423, "o CPF tomado depois da prévia: a completar e sem ele; a matrícula tomada: a próxima, e completo");

  console.log("== 4. a pendência, a trilha e o arrolamento ==");
  const completas = GENTE.filter((g) => g.espera !== "ARROLAMENTO").length;
  const pend = await q(`SELECT p.MembroId AS m, p.Situacao AS s, p.Resolucao AS r, p.ResolvidaPor AS por, p.ResolvidaEm AS em FROM FichasPendencias p WHERE p.Tipo = N'ARROLAMENTO' AND p.Origem = N'IMPORTACAO'
    AND p.MembroId IN (${fichas.map((x) => x.m).join(",")})`);
  const porFicha = new Map(pend.map((p) => [p.m, p]));
  ok(pend.length === GENTE.length && fichas.every((x) => { const p = porFicha.get(x.m); return x.s === "ARROLAMENTO" ? p.s === "ABERTA" && !p.em : p.s === "RESOLVIDA" && p.r === "COMPLETADA" && p.por === ADM && p.em; }),
    "uma pendência por ficha: aberta em quem falta, resolvida por quem importou em quem entrou completo", pend);
  const trilha = await q("SELECT AuditId, Tabela, RegistroId, Acao, UsuarioId, DadosAntes, DadosDepois, HashRegistro FROM AuditLog WHERE AuditId > @a AND Tabela = N'MembroReferencia' ORDER BY AuditId", { a: auditAntes });
  ok(trilha.filter((t) => t.Acao === "Importou pessoa do sistema pago, já completada pela importação").length === completas && trilha.filter((t) => t.Acao === "Importou pessoa do sistema pago").length === GENTE.length - completas,
    "a trilha diz quem foi completada pela importação");
  ok(!trilha.some((t) => /Rua Exemplo|QD99|PALMARES/.test(String(t.DadosDepois))), "a trilha sem o endereço");
  let cadeia = true;
  for (const t of trilha) {
    const ant = await escalar("SELECT TOP 1 HashRegistro FROM AuditLog WHERE Tabela = N'MembroReferencia' AND AuditId < @a ORDER BY AuditId DESC", { a: t.AuditId });
    const texto = JSON.stringify({ tabela: t.Tabela, registroId: t.RegistroId, acao: t.Acao, usuarioId: t.UsuarioId || null, dadosAntes: t.DadosAntes, dadosDepois: t.DadosDepois });
    if (crypto.createHash("sha256").update(texto + (ant || ""), "utf8").digest("hex") !== t.HashRegistro) cadeia = false;
  }
  ok(cadeia, "a cadeia da trilha confere");
  const arr = (token, acao, extra = {}) => chamarRota("Arrolamento/index.js", { token, binding: { acao }, query: {}, ...extra });
  const pa = await arr(geral(), "");
  const linhaVN = ((pa.body || {}).porCongregacao || []).find((c) => c.nome === VN) || {};
  ok(linhaVN.vieram === 13 && linhaVN.completadas === 8 && linhaVN.faltam === 5, "o andamento da congregação: vieram 13, completadas 8, faltam 5", linhaVN);
  const fi = await arr(local(VN), "ficha", { query: { matricula: String(f.Ana.m) } });
  const dn = await arr(local(VN), "completar", { metodo: "POST", corpo: { matricula: f.Ana.m, situacao: "SEM_COMUNHAO", formaAdmissao: "BATISMO", dataAdmissao: "2010-05-10" } });
  ok(dn.status === 409 && (await escalar("SELECT SituacaoMembro FROM MembroReferencia WHERE MembroId = @m", { m: f.Ana.m })) === "EM_COMUNHAO", "completar de novo: 409, como na completada pela secretaria", [fi.status, dn.status, dn.body]);
  const ci = await arr(local(VN), "completar", { metodo: "POST", corpo: { matricula: f.Iara.m, situacao: "EM_COMUNHAO", formaAdmissao: "BATISMO", dataAdmissao: "2010-05-10" } });
  ok(ci.status === 200, "quem ficou a completar se completa como sempre", ci.body);

  console.log("== 5. o voto e o cargo ==");
  const el = await chamarRota("GestaoElegiveisAssembleia/index.js", { token: geral() });
  const votam = new Set((Array.isArray(el.body) ? el.body : []).map((x) => x.membroId));
  const vota = Object.fromEntries(Object.entries(f).map(([n, x]) => [n, votam.has(x.m)]));
  const querem = ["Ana", "Eva", "Nilo", "Iara"];
  ok(Object.entries(vota).every(([n, v]) => v === querem.includes(n)), "votam só em comunhão, com 18 anos e 90 dias: Ana, Eva (90 dias), Nilo e Iara (completada agora); não: 89 dias, menor, sem nascimento, sem comunhão, congregado, a completar", vota);
  const cargoId = await escalar("SELECT CargoId FROM EstruturaCargos WHERE Nivel = N'CONGREGACAO' AND Nome = N'Secretário' AND Ativo = 1");
  const alvo = { cargoId: String(cargoId), lugarTipo: "CONGREGACAO", lugarId: String(cong[VN]) };
  const esc = async (m) => (await chamarRota("Estrutura/index.js", { token: geral(), binding: { acao: "candidatos", id: String(m) }, query: alvo }));
  const ea = await esc(f.Ana.m), ek = await esc(f.Kátia.m);
  ok(ea.status === 200 && !("completar" in ea.body) && ek.status === 200 && "completar" in ek.body, "no \"pôr no cargo\", quem entrou completo não pede para completar; quem falta, pede", [ea.body, ek.body]);
  const po = await chamarRota("Estrutura/index.js", { metodo: "POST", token: geral(), binding: { acao: "mandatos" },
    corpo: { cargoId, posicao: 1, lugar: { tipo: "CONGREGACAO", id: cong[VN] }, membroId: f.Ana.m, inicio: "2027-01-01" } });
  ok(po.status === 201, "e o cargo é posto", po.body);

  console.log("== 6. o endereço ==");
  const paz = await um("SELECT BairroId AS id, Nome AS nome FROM Bairros WHERE Nome = @n", { n: `Bairro da Paz ${T}` });
  ok(f.Ana.e === "Rua Exemplo, S/N — NOVA CONQUISTA/ PALMARES SUL — Cidade Exemplo/PA" && f.Ana.bairro === "NOVA CONQUISTA/ PALMARES SUL" && f.Ana.bairroId === null && f.Ana.cep === null, "o bairro que não está no catálogo entra escrito; sem o CEP", f.Ana);
  ok(f.Beto.bairroId === paz.id && f.Beto.bairro === null && f.Beto.cidade === "Cidade Exemplo" && f.Beto.cep === "68515-000" && f.Beto.e === `Rua Exemplo, QD99 LT99 — ${paz.nome} — Cidade Exemplo/PA — CEP 68515-000`,
    "o do catálogo (escrito sem maiúscula) vira o do catálogo", f.Beto);
  ok(f.Davi.numero === "999C" && f.Davi.bairroId === paz.id && f.Davi.cep === null, "o CEP estragado sai, o resto entra", f.Davi);
  ok(f.Eva.rua === "Rua Exemplo" && f.Eva.bairro === null && f.Eva.bairroId === null, "o bairro sem a cidade sai, a rua entra", f.Eva);
  ok(f.Caio.e === null && f.Nilo.e === f.Ana.e, "sem endereço, nada; e o de quem foi para o fim da fila entra também", [f.Caio.e, f.Nilo.e]);
  const ver = (token) => chamarRota("GestaoPessoas/index.js", { metodo: "GET", token, query: { pagina: "1", matricula: String(f.Ana.m) } });
  const v1 = await ver(local(VN)), v2 = await ver(local(MS)), v3 = await ver(L.LIDER(997401, ["estrutura"], [VN]));
  ok(/Rua Exemplo/.test(JSON.stringify(v1.body)) && !/Rua Exemplo|Ana Comunh/.test(JSON.stringify(v2.body)) && v3.status === 403, "o endereço, só para quem cuida das pessoas daquela congregação", [v1.status, v2.status, v3.status]);

  console.log("== 7. o fim ==");
  ok(await escalar(`SELECT COUNT(*) FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @id AND (SituacaoMembro IS NOT NULL OR Endereco IS NOT NULL OR DataAdmissao IS NOT NULL OR FormaAdmissao IS NOT NULL
    OR DataBatismo IS NOT NULL OR DataNascimento IS NOT NULL OR Cpf IS NOT NULL)`, { id }) === 0, "a situação, o endereço e os outros dados pessoais saíram das linhas");
}
principal().catch((e) => ok(false, "o roteiro parou no meio", e && e.stack)).finally(() => { L.fim("e2e-340"); L.shimEncerrar(); });
