// e2e-108-dados-unicos.js — e-mail, celular, CPF e nome completo NÃO repetem entre as fichas (FASE 10, Membros, #124, migração 190), contra o SQL Server
// de verdade. Só dados de mentira. Roda sobre a base cenario-190 (`BASE=cenario-190 bash rodar.sh roteiro e2e-108-dados-unicos.js`).
//  Parte 1 — o banco (a migração 190):
//   - as colunas calculadas e guardadas (EmailChave, TelefoneChave, NomeChave) e os índices (os únicos do e-mail e do celular; o do nome, não único);
//   - o e-mail repetido com outra caixa e outros espaços: o banco recusa (2601); vazio, nulo e o valor que não é e-mail nunca colidem;
//   - o celular repetido com outra pontuação: o banco recusa; o vazio e o com letras nunca colidem;
//   - a chave do nome junta os espaços e compara sem acento e sem maiúscula (o índice do nome é usado na procura);
//   - a migração com repetidos de antes: não cria o índice, não falha e não mexe em nada; resolvidos, a próxima aplicação cria sozinha.
//  Parte 2 — as rotas (a régua do CPF repetido, de 17/11, nos quatro campos; shared/dadosUnicos.js e dadosUnicosDb.js):
//   6. a importação nova: o nome, o e-mail e o celular gravados em outra ficha DEPOIS da prévia (a linha fica de fora pelo nome; entra sem o e-mail ou o celular);
//   7. a conferência ao digitar: no escopo, a ficha (nome e matrícula); fora, só "já está em outra ficha", sem vazar nada, e o caso à Geral (os três tipos
//      novos passam na trava da tabela, sem repetir o caso); a Geral alcança tudo; o lixo em cada campo nunca dá 500;
//   8. o cadastro completo: criar e editar recusam o repetido sem gravar; a ficha antiga de nome repetido continua editável no resto;
//   9. a ficha campo a campo (a secretaria e a Geral); o próprio valor escrito de outro jeito não é repetição;
//  10. a própria pessoa (Meus Dados e a sugestão): só "já está em outro cadastro", sem dizer de quem;
//  11. a decisão da sugestão: o nome que foi para outra ficha nesse meio-tempo não é aplicado;
//  12. a fila de cadastros: o repetido vai para CORREÇÃO junto da ficha, sem ficha nova (e o caso à Geral quando é de outra congregação);
//  13. o importador antigo: o nome de outra ficha fica de fora;
//  14. as corridas do nome (seis pedidos ao mesmo tempo, cada um num processo): a ficha campo a campo, o cadastro novo (matrícula gerada e digitada), a
//      decisão da sugestão e a fila de cadastros. As da reconferência de 09/12 (N-3) falham sem o UPDLOCK, HOLDLOCK de dadosUnicosDb.procurar.
// Reconferência de 09/12/2026: o celular grava só os números com o DDD em todos os caminhos (N-1, seções 8 e 9) e o acento do próprio nome, na ficha que já
// tinha homônimo, não é repetição (N-2, seções 9 e 11).
process.env.AUTH_SECRET = "segredo-do-e2e-108-dados-unicos-" + "x".repeat(24);
const fs = require("fs");
const { spawn } = require("child_process");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool } = L;

const B = 1080000;   // as matrículas deste roteiro: 1080001 em diante
const ID = (n) => B + n;

// um CPF de teste com os dígitos verificadores certos (de mentira)
function cpfDe(base9) {
  const d = String(base9).padStart(9, "0").split("").map(Number);
  const dv = (arr) => { const n = arr.length + 1; const s = arr.reduce((acc, x, i) => acc + x * (n - i), 0); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(d);
  return [...d, d1, dv([...d, d1])].join("");
}
async function erroDe(fn) {
  try { await fn(); return 0; } catch (e) { return (e && (e.number || (e.originalError && e.originalError.info && e.originalError.info.number))) || -1; }
}
async function ficha(n, { nome, email = null, telefone = null, cpf = null, congregacaoId = null } = {}) {
  const pool = await obterPool();
  await pool.request().input("id", L.sql.Int, ID(n)).input("nome", L.sql.NVarChar(200), nome || `Pessoa E2E108 nº ${n}`).input("e", L.sql.NVarChar(150), email)
    .input("t", L.sql.NVarChar(20), telefone).input("cpf", L.sql.Char(11), cpf).input("c", L.sql.Int, congregacaoId)
    .query(`INSERT INTO MembroReferencia (MembroId, Nome, Status, SituacaoMembro, CongregacaoId, Email, Telefone, Cpf) VALUES (@id, @nome, N'ATIVO', N'CONGREGADO', @c, @e, @t, @cpf)`);
}
async function aplicar190(vezes = 1) {
  const pasta = L.path.join(L.API, "..", "sql", "migrations");
  const arquivo = fs.readdirSync(pasta).find((n) => n.startsWith("190_"));
  const lotes = fs.readFileSync(L.path.join(pasta, arquivo), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean);
  const pool = await obterPool();
  for (let i = 0; i < vezes; i++) for (const lote of lotes) await pool.request().query(lote);
}
const indice = async (nome) => Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name = @n AND object_id = OBJECT_ID(N'dbo.MembroReferencia')`, { n: nome }));
const limpar = () => q(`DELETE FROM MembroReferencia WHERE MembroId BETWEEN ${B} AND ${B + 999}`);

async function parteBanco() {
  await limpar();
  // 1. as colunas e os índices
  const cols = await q(`SELECT c.name, CAST(c.is_computed AS INT) AS calc, CAST(cc.is_persisted AS INT) AS guardada FROM sys.columns c
    LEFT JOIN sys.computed_columns cc ON cc.object_id = c.object_id AND cc.column_id = c.column_id
    WHERE c.object_id = OBJECT_ID(N'dbo.MembroReferencia') AND c.name IN (N'EmailChave', N'TelefoneChave', N'NomeChave')`);
  ok(cols.length === 3 && cols.every((c) => c.calc === 1 && c.guardada === 1), "as três chaves são colunas calculadas e guardadas (PERSISTED)", cols);
  ok((await indice("UX_MembroReferencia_EmailChave")) === 1, "o índice único do e-mail existe");
  ok((await indice("UX_MembroReferencia_TelefoneChave")) === 1, "o índice único do celular existe");
  ok((await indice("IX_MembroReferencia_NomeChave")) === 1, "o índice do nome existe");
  ok(Number(await escalar("SELECT CAST(is_unique AS INT) FROM sys.indexes WHERE name = N'IX_MembroReferencia_NomeChave'")) === 0, "o índice do nome NÃO é único (a regra do nome mora na API)");

  // 2. o e-mail
  await ficha(1, { email: "fulana.teste@exemplo.com" });
  ok((await erroDe(() => ficha(2, { email: "  Fulana.Teste@EXEMPLO.com " }))) === 2601, "o mesmo e-mail com outra caixa e espaços: o banco recusa (2601)");
  ok((await erroDe(() => ficha(3, { email: "fulana . teste@exemplo.com" }))) === 2601, "o mesmo e-mail com espaço no meio: o banco recusa");
  ok((await erroDe(() => ficha(4, { email: null }))) === 0 && (await erroDe(() => ficha(5, { email: null }))) === 0, "duas fichas sem e-mail: gravam");
  ok((await erroDe(() => ficha(6, { email: "" }))) === 0 && (await erroDe(() => ficha(7, { email: "   " }))) === 0, "o e-mail vazio (ou só espaço) não colide");
  ok((await erroDe(() => ficha(8, { email: "nao tem" }))) === 0 && (await erroDe(() => ficha(9, { email: "naotem" }))) === 0, "o valor que não é e-mail (sem @) não colide");
  ok((await erroDe(() => q(`UPDATE MembroReferencia SET Email = N'FULANA.TESTE@exemplo.com' WHERE MembroId = ${ID(4)}`))) === 2601, "trocar o e-mail para um que já existe: o banco recusa");
  ok((await escalar(`SELECT EmailChave FROM MembroReferencia WHERE MembroId = ${ID(4)}`)) === `#${ID(4)}`, "a ficha sem e-mail tem a chave própria (#matrícula)");

  // 3. o celular
  await ficha(10, { telefone: "91988887777" });
  ok((await erroDe(() => ficha(11, { telefone: "(91) 98888-7777" }))) === 2601, "o mesmo celular com parênteses e traço: o banco recusa (2601)");
  ok((await erroDe(() => ficha(12, { telefone: "+91 9.8888/7777" }))) === 2601, "o mesmo celular com +, ponto e barra: o banco recusa");
  ok((await erroDe(() => ficha(13, { telefone: "91988880000" }))) === 0, "outro celular: grava");
  ok((await erroDe(() => ficha(14, { telefone: "não tem" }))) === 0 && (await erroDe(() => ficha(15, { telefone: "não tem" }))) === 0, "o valor com letras não colide");
  ok((await erroDe(() => ficha(16, { telefone: "" }))) === 0 && (await erroDe(() => ficha(17, { telefone: "" }))) === 0, "o celular vazio não colide");
  // o código do país e o 0 da frente saem da chave (portão de 09/12/2026): o mesmo número copiado do WhatsApp ou da planilha colide
  ok((await erroDe(() => ficha(18, { telefone: "+55 (91) 98888-7777" }))) === 2601, "o mesmo celular com +55: o banco recusa");
  ok((await erroDe(() => ficha(19, { telefone: "091 98888-7777" }))) === 2601, "o mesmo celular com o 0 do DDD: o banco recusa");
  ok((await erroDe(() => ficha(25, { telefone: "0055 91 98888-7777" }))) === 2601, "o mesmo celular com 0055: o banco recusa");
  ok((await escalar(`SELECT TelefoneChave FROM MembroReferencia WHERE MembroId = ${ID(10)}`)) === "91988887777", "a chave é o número com o DDD", null);
  await ficha(26, { telefone: "+55 91 3222-1111" });
  ok((await escalar(`SELECT TelefoneChave FROM MembroReferencia WHERE MembroId = ${ID(26)}`)) === "9132221111"
    && (await erroDe(() => ficha(27, { telefone: "(91) 3222-1111" }))) === 2601, "o fixo com +55 e sem: a mesma chave");
  // a chave do banco é a mesma da API (shared/dadosUnicos.js, chaveTelefone) em cada formato
  const regrasUnicos = require(L.path.join(L.API, "shared", "dadosUnicos.js"));
  const formatos = ["+55 (91) 98100-0040", "5591981000041", "091 98100-0042", "(091) 3100-0043", "0055 91 98100-0044", "+55 091 98100-0045", "(55) 98100-0046",
    "+55 (55) 98100-0047", "98100-0048", "+1 555 0100049", "0 91 3100-0050", "91.98100.0051"];
  const diferentes = [];
  for (let i = 0; i < formatos.length; i++) {
    await ficha(40 + i, { telefone: formatos[i] });
    const doBanco = await escalar(`SELECT TelefoneChave FROM MembroReferencia WHERE MembroId = ${ID(40 + i)}`);
    if (doBanco !== regrasUnicos.chaveTelefone(formatos[i])) diferentes.push({ v: formatos[i], banco: doBanco, api: regrasUnicos.chaveTelefone(formatos[i]) });
  }
  ok(diferentes.length === 0, `a chave do celular no banco é a mesma da API (${formatos.length} formatos)`, diferentes);
  ok((await erroDe(() => ficha(28, { telefone: "(55) 99999-8888" }))) === 0
    && (await escalar(`SELECT TelefoneChave FROM MembroReferencia WHERE MembroId = ${ID(28)}`)) === "55999998888", "o DDD 55 não é confundido com o código do país");

  // 4. o nome
  await ficha(20, { nome: "  José   da  Conceição Teste " });
  const chave = await escalar(`SELECT NomeChave FROM MembroReferencia WHERE MembroId = ${ID(20)}`);
  ok(chave === "José da Conceição Teste", "a chave do nome tira as pontas e junta os espaços", chave);
  const achou = await escalar(`SELECT COUNT(*) FROM MembroReferencia WHERE NomeChave = @n`, { n: "JOSE DA CONCEICAO TESTE" });
  ok(Number(achou) === 1, "a chave do nome compara sem acento e sem maiúscula");
  ok((await erroDe(() => ficha(21, { nome: "José da Conceição Teste" }))) === 0, "o banco não recusa o nome repetido (a regra é da API: o índice não é único)");

  // 5. a migração com repetidos de antes: não cria o índice, não falha, não mexe; resolvidos, cria sozinha
  await q(`DROP INDEX UX_MembroReferencia_EmailChave ON dbo.MembroReferencia; DROP INDEX UX_MembroReferencia_TelefoneChave ON dbo.MembroReferencia;`);
  await ficha(30, { email: "repetido.antes@exemplo.com", telefone: "91977776666" });
  await ficha(31, { email: "REPETIDO.ANTES@exemplo.com", telefone: "(91) 97777-6666" });
  const antes = await escalar(`SELECT CHECKSUM_AGG(CHECKSUM(*)) FROM MembroReferencia WHERE MembroId BETWEEN ${B} AND ${B + 999}`);
  ok((await erroDe(() => aplicar190(2))) === 0, "a 190 com e-mail e celular repetidos de antes roda sem falhar (duas vezes)");
  ok((await indice("UX_MembroReferencia_EmailChave")) === 0 && (await indice("UX_MembroReferencia_TelefoneChave")) === 0, "com repetidos, os índices únicos NÃO nascem");
  ok((await escalar(`SELECT CHECKSUM_AGG(CHECKSUM(*)) FROM MembroReferencia WHERE MembroId BETWEEN ${B} AND ${B + 999}`)) === antes, "a migração não mexe em ficha nenhuma");
  await q(`UPDATE MembroReferencia SET Email = NULL, Telefone = NULL WHERE MembroId = ${ID(31)}`);
  await aplicar190(1);
  ok((await indice("UX_MembroReferencia_EmailChave")) === 1 && (await indice("UX_MembroReferencia_TelefoneChave")) === 1, "resolvidos os repetidos, a próxima aplicação cria os índices sozinha");
}

// ---------------------------------------------------------------- Parte 2 — as rotas (a régua do CPF repetido, de 17/11, nos quatro campos)
const { chamarRota } = require("./lib-afm");
const fator = () => ({ via: "CHAVE", em: Date.now() });
const CG = { VA: "Vila A E2E108", VB: "Vila B E2E108" };
const LOCAL_VA = (membroId) => L.sessao(membroId, { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [CG.VA], permissoes: ["pessoas"] });
const tok = {
  geral: () => L.sessao(ID(901), { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] }),
  va: () => LOCAL_VA(ID(902)),
  davi: () => L.PIN(ID(104))
};
const corpoDe = (r) => JSON.stringify((r && r.body) || {});
// a sugestão do próprio membro (ele entra com o PIN dele) e a decisão da Geral (aplicar)
const sugerirComo = (n, campos) => chamarRota("SolicitarEdicaoPessoa/index.js", { metodo: "POST", token: L.PIN(ID(n)), binding: { matricula: String(ID(n)) }, corpo: { campos } });
const pedidoDoNome = (n) => L.um(`SELECT TOP 1 c.SolicitacaoId, c.CampoId FROM SolicitacoesEdicaoCampos c JOIN SolicitacoesEdicaoPessoa s ON s.SolicitacaoId = c.SolicitacaoId
  WHERE s.MembroId = ${ID(n)} AND c.NomeCampo = N'nome' ORDER BY c.CampoId DESC`);
const decisaoDe = (p) => ({ binding: { solicitacaoId: String(p.SolicitacaoId), acao: "decidir" }, corpo: { decisoes: [{ campoId: p.CampoId, decisao: "APROVADO" }] } });
const aprovar = (p) => chamarRota("GestaoFilaAprovacoes/index.js", { metodo: "POST", token: tok.geral(), ...decisaoDe(p) });
const casos = (tipo, membroId) => escalar(`SELECT COUNT(*) FROM CasosCadastroGeral WHERE Tipo = @t AND MembroIdExistente = @m AND Situacao = N'ABERTO'`, { t: tipo, m: membroId });

async function parteRotas() {
  console.log("== o cenário das rotas: duas congregações (a secretaria local alcança só a Vila A), as fichas e o membro ==");
  const area = (await q("INSERT INTO Areas (Nome) VALUES (N'Área E2E108'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id"))[0].id;
  const cong = async (nome) => (await q("INSERT INTO Congregacoes (Nome, AreaId, Ativa) VALUES (@n, @a, 1); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id", { n: nome, a: area }))[0].id;
  const VA = await cong(CG.VA), VB = await cong(CG.VB);
  await ficha(901, { nome: "Geral Teste E2E108", congregacaoId: VA });
  await ficha(902, { nome: "Secretaria Vila A E2E108", congregacaoId: VA });
  await ficha(101, { nome: "Ana Unica Teste E2E108", email: "ana.unica@example.org", telefone: "91981080101", congregacaoId: VA });
  await ficha(102, { nome: "Bruno Unico Teste E2E108", email: "bruno.unico@example.org", telefone: "91981080102", congregacaoId: VB });
  await ficha(103, { nome: "Carla Livre Teste E2E108", congregacaoId: VA });
  await ficha(104, { nome: "Davi Membro Teste E2E108", email: "davi@example.org", congregacaoId: VA });
  // duas fichas ANTIGAS com o mesmo nome (de antes da 190: o índice do nome não é único): a que não muda o nome continua editável
  await ficha(105, { nome: "Elias Antigo Teste E2E108", congregacaoId: VA });
  await ficha(106, { nome: "Elias Antigo Teste E2E108", congregacaoId: VA });

  // 6. a importação nova (antes da trava das matrículas: esta é a importação do sistema pago da base): a ficha gravada DEPOIS da prévia com o nome, o e-mail
  //    ou o celular de uma linha (a gravação confere de novo, no mesmo comando que cria a ficha)
  console.log("== 6. a importação: o nome, o e-mail e o celular gravados em outra ficha depois da prévia ==");
  const imp = (acao, corpo) => chamarRota("ImportacaoMembros/index.js", { metodo: "POST", token: tok.geral(), binding: { acao }, corpo });
  const igreja = `IEADESPA - ${CG.VA}`;
  const texto = ["MATRÍCULA;NOME;IGREJA;SEXO;NASCIMENTO;ESTADO CIVIL;E-MAIL;CELULAR;MÃE;PAI;CPF",
    `${ID(201)};Ivo Importado Teste E2E108;${igreja};MASCULINO;01/01/1990;CASADO(A);ivo.imp@example.org;(91) 98108-0201;;;`,
    `${ID(202)};Jane Importada Teste E2E108;${igreja};FEMININO;02/02/1991;SOLTEIRO(A);jane.imp@example.org;(91) 98108-0202;;;`,
    `${ID(203)};Kleber Importado Teste E2E108;${igreja};MASCULINO;03/03/1992;SOLTEIRO(A);kleber.imp@example.org;(91) 98108-0203;;;`,
    `${ID(204)};Lia Importada Teste E2E108;${igreja};FEMININO;04/04/1993;SOLTEIRO(A);lia.imp@example.org;(91) 98108-0204;;;`].join("\r\n") + "\r\n";
  const pv = await imp("previa", { nomeArquivo: "e2e108.csv", texto });
  ok(pv.status === 200 && pv.body.sucesso === true && pv.body.resumo && pv.body.resumo.novas === 4, "a prévia: as 4 linhas entram", corpoDe(pv));
  const importacaoId = pv.body.importacaoId;
  // depois da prévia, outra pessoa grava: uma ficha com o nome do Ivo, uma com o e-mail da Jane e uma com o celular do Kleber
  await ficha(301, { nome: "IVO  importado teste e2e108", congregacaoId: VA });
  await ficha(302, { nome: "Outra do E-mail E2E108", email: "JANE.IMP@example.org", congregacaoId: VA });
  await ficha(303, { nome: "Outra do Celular E2E108", telefone: "91981080203", congregacaoId: VA });
  const cf = await imp("confirmar", { importacaoId });
  ok(cf.status === 200 && cf.body.sucesso === true, "a confirmação", corpoDe(cf));
  let fimImp = null;
  for (let n = 0; n < 20 && !fimImp; n++) { const lt = await imp("lote", { importacaoId }); if (lt.status !== 200 || lt.body.sucesso !== true) { ok(false, "o lote passou", corpoDe(lt)); break; } if (lt.body.concluida) fimImp = lt.body.resultado || {}; }
  // pela linha do arquivo (a 1ª é o cabeçalho): a linha que fica de fora termina sem os dados da pessoa, nem a matrícula do arquivo
  const linhaImp = (n) => L.um(`SELECT Estado, Problemas, Avisos FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @id AND Linha = @n`, { id: importacaoId, n });
  const ivo = await linhaImp(2), jane = await linhaImp(3), kleber = await linhaImp(4);
  ok(ivo && ivo.Estado === "FORA" && /NOME_EM_OUTRA_FICHA/.test(ivo.Problemas || "") && Number(await escalar(`SELECT COUNT(*) FROM MembroReferencia WHERE MembroId = ${ID(201)}`)) === 0,
    "o nome gravado em outra ficha depois da prévia: a linha fica de fora (NOME_EM_OUTRA_FICHA), sem ficha nova", ivo);
  const fJane = await L.um(`SELECT Email, Telefone FROM MembroReferencia WHERE MembroId = ${ID(202)}`);
  ok(jane && jane.Estado === "IMPORTADA" && /EMAIL_EM_OUTRA_FICHA/.test(jane.Avisos || "") && fJane && fJane.Email === null && fJane.Telefone === "91981080202",
    "o e-mail gravado em outra ficha depois da prévia: a pessoa entra SEM o e-mail (com o aviso) e com o celular", { jane, fJane });
  const fKleber = await L.um(`SELECT Email, Telefone FROM MembroReferencia WHERE MembroId = ${ID(203)}`);
  ok(kleber && kleber.Estado === "IMPORTADA" && /CELULAR_EM_OUTRA_FICHA/.test(kleber.Avisos || "") && fKleber && fKleber.Telefone === null && fKleber.Email === "kleber.imp@example.org",
    "o celular gravado em outra ficha depois da prévia: a pessoa entra SEM o celular (com o aviso) e com o e-mail", { kleber, fKleber });
  ok(Number(await escalar(`SELECT COUNT(*) FROM MembroReferencia WHERE MembroId = ${ID(204)}`)) === 1 && fimImp && fimImp.importadas === 3 && fimImp.fora === 1,
    "a linha sem repetição entra; o resultado: 3 importadas e 1 de fora", fimImp);

  // 7. a conferência ao digitar (a barra do Cadastrar)
  console.log("== 7. a conferência ao digitar: no escopo, a ficha; fora, só 'já está em outra ficha' e o caso à Geral ==");
  const conferir = (token, corpo) => chamarRota("ConferenciaCadastro/index.js", { metodo: "POST", token, binding: { acao: "conferir" }, corpo });
  let r = await conferir(tok.va(), { email: "  ANA.Unica@Example.org " });
  ok(r.status === 200 && r.body.bloqueia === true && r.body.repetidos.length === 1 && r.body.repetidos[0].campo === "email" && r.body.repetidos[0].situacao === "NO_ESCOPO"
    && r.body.repetidos[0].matricula === ID(101), "o e-mail de uma ficha da Vila A (outra caixa e espaços): bloqueia, com a ficha", corpoDe(r));
  r = await conferir(tok.va(), { nome: "ANA  ÚNICA teste e2e108" });
  ok(r.body.bloqueia === true && r.body.repetidos[0] && r.body.repetidos[0].campo === "nome" && r.body.repetidos[0].matricula === ID(101), "o nome completo com acento, caixa e espaços diferentes: bloqueia", corpoDe(r));
  r = await conferir(tok.va(), { telefone: "(91) 98108-0102" });
  ok(r.body.bloqueia === true && r.body.repetidos[0] && r.body.repetidos[0].situacao === "FORA_DO_ESCOPO" && r.body.repetidos[0].matricula === undefined,
    "o celular de uma ficha da Vila B (fora do alcance): bloqueia, sem a ficha", corpoDe(r));
  ok(!/Bruno|Vila B/.test(corpoDe(r)) && !corpoDe(r).includes(String(ID(102))), "fora do alcance: nem o nome, nem a congregação, nem a matrícula da outra ficha", corpoDe(r));
  ok(Number(await casos("TELEFONE_FORA_DO_ESCOPO", ID(102))) === 1, "o caso do celular foi à Secretaria Geral (o tipo novo passa na trava da tabela)");
  await conferir(tok.va(), { telefone: "91981080102" });
  ok(Number(await casos("TELEFONE_FORA_DO_ESCOPO", ID(102))) === 1, "digitar o mesmo celular de novo não abre outro caso");
  await conferir(tok.va(), { email: "bruno.unico@example.org" });
  await conferir(tok.va(), { nome: "Bruno Unico Teste E2E108" });
  ok(Number(await casos("EMAIL_FORA_DO_ESCOPO", ID(102))) === 1 && Number(await casos("NOME_FORA_DO_ESCOPO", ID(102))) === 1, "os casos do e-mail e do nome também vão à Geral");
  r = await conferir(tok.geral(), { email: "bruno.unico@example.org" });
  ok(r.body.repetidos[0] && r.body.repetidos[0].situacao === "NO_ESCOPO" && r.body.repetidos[0].matricula === ID(102), "a Geral alcança todas as fichas: a ficha da Vila B", corpoDe(r));
  r = await conferir(tok.va(), { nome: "Nome Livre Teste E2E108", email: "livre@example.org", telefone: "91981080999" });
  ok(r.status === 200 && r.body.bloqueia === false && r.body.repetidos.length === 0, "os valores livres não bloqueiam", corpoDe(r));
  // o lixo em cada campo: nunca 500 (cada chamada com uma pessoa diferente, para o limite de conferências por minuto não entrar no meio)
  const estranhos = [];
  let k = 0;
  for (const campo of ["email", "telefone", "nome"]) for (const lixo of L.LIXO) {
    const rr = await conferir(LOCAL_VA(ID(700) + (k++ % 250)), { [campo]: lixo });
    if (![200, 400].includes(rr.status)) estranhos.push({ campo, lixo: String(lixo).slice(0, 20), status: rr.status });
  }
  ok(estranhos.length === 0, `o lixo no e-mail, no celular e no nome (${k} chamadas): só 200 ou 400, nunca 500`, estranhos);

  // 7b. "o caso foi enviado à Secretaria Geral" só quando o caso existe (portão de 09/12/2026): a congregação que pediu entra no caso só se existir e estiver
  //     no alcance de quem confere; senão o caso fica sem ela (quem conferiu continua no caso). O CPF tem a mesma regra.
  console.log("== 7b. o caso à Geral nasce sempre que a resposta diz que foi enviado (também o do CPF) ==");
  await ficha(108, { nome: "Heloisa Fora Teste E2E108", email: "heloisa.fora@example.org", telefone: "91981080108", cpf: cpfDe(108000108), congregacaoId: VB });
  const vc = () => LOCAL_VA(ID(903));
  const casoDe = (tipo) => L.um(`SELECT COUNT(*) AS n, MAX(CongregacaoQuePediuId) AS cong, MAX(PedidoPor) AS por FROM CasosCadastroGeral
    WHERE Tipo = @t AND MembroIdExistente = @m AND Situacao = N'ABERTO'`, { t: tipo, m: ID(108) });
  for (const [campo, valor, tipo] of [["nome", "Heloisa Fora Teste E2E108", "NOME_FORA_DO_ESCOPO"], ["email", "heloisa.fora@example.org", "EMAIL_FORA_DO_ESCOPO"],
    ["telefone", "91981080108", "TELEFONE_FORA_DO_ESCOPO"]]) {
    r = await conferir(vc(), { [campo]: valor, congregacaoId: 987654 });
    const c = await casoDe(tipo);
    ok(r.status === 200 && r.body.repetidos[0] && r.body.repetidos[0].enviadoGeral === true && c && c.n === 1 && c.cong === null && c.por === ID(903),
      `${campo} de fora com uma congregação que não existe: a resposta diz "enviado" e o caso existe (sem a congregação, com quem conferiu)`, { r: corpoDe(r), c });
  }
  r = await conferir(vc(), { cpf: cpfDe(108000108), congregacaoId: 987654 });
  let cc = await casoDe("CPF_FORA_DO_ESCOPO");
  ok(r.status === 200 && r.body.cpf && r.body.cpf.situacao === "FORA_DO_ESCOPO" && r.body.cpf.enviadoGeral === true && cc && cc.n === 1 && cc.por === ID(903),
    "o CPF de fora com uma congregação que não existe: 200, \"enviado\" e o caso existe", { r: corpoDe(r), cc });
  await q(`UPDATE CasosCadastroGeral SET Situacao = N'RESOLVIDO', ResolvidoEm = SYSUTCDATETIME() WHERE MembroIdExistente = ${ID(108)}`);
  r = await conferir(vc(), { cpf: cpfDe(108000108), congregacaoId: VB });
  cc = await casoDe("CPF_FORA_DO_ESCOPO");
  ok(r.status === 200 && cc && cc.n === 1 && cc.cong === null, "uma congregação que existe mas está fora do alcance de quem confere não entra no caso", { r: corpoDe(r), cc });
  await q(`UPDATE CasosCadastroGeral SET Situacao = N'RESOLVIDO', ResolvidoEm = SYSUTCDATETIME() WHERE MembroIdExistente = ${ID(108)}`);
  r = await conferir(vc(), { email: "heloisa.fora@example.org", congregacaoId: VA });
  cc = await casoDe("EMAIL_FORA_DO_ESCOPO");
  ok(r.status === 200 && cc && cc.n === 1 && cc.cong === VA, "a congregação de quem confere entra no caso", { r: corpoDe(r), cc });

  // 8. o cadastro completo (GestaoPessoas): a gravação confere de novo
  console.log("== 8. o cadastro completo: criar e editar ==");
  const pessoas = (quem, corpo) => chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tok[quem](), corpo });
  const contar = (nome) => escalar("SELECT COUNT(*) FROM MembroReferencia WHERE Nome = @n", { n: nome });
  const nova = { nome: "Nova Pessoa Teste E2E108", congregacaoId: VA, gerarMatricula: true, status: "ATIVO", dataAdmissao: "2020-01-01" };
  r = await pessoas("va", { ...nova, email: "ana.unica@EXAMPLE.org" });
  ok(r.status === 200 && r.body.sucesso === false && r.body.campoRepetido === "email" && r.body.matricula === ID(101) && Number(await contar(nova.nome)) === 0,
    "criar com o e-mail de uma ficha da Vila A: recusa, com a ficha, e nada é gravado", corpoDe(r));
  r = await pessoas("va", { ...nova, telefone: "91 98108 0102" });
  ok(r.body.sucesso === false && r.body.campoRepetido === "telefone" && r.body.matricula === undefined && !/Bruno/.test(corpoDe(r)) && Number(await contar(nova.nome)) === 0,
    "criar com o celular de uma ficha fora do alcance: recusa sem dizer de quem", corpoDe(r));
  r = await pessoas("va", { ...nova, nome: "  bruno  único teste e2e108 " });
  ok(r.body.sucesso === false && r.body.campoRepetido === "nome" && r.body.matricula === undefined, "criar com o nome completo de uma ficha fora do alcance: recusa", corpoDe(r));
  r = await pessoas("va", { ...nova, email: "nova.pessoa@example.org", telefone: "91981080199" });
  ok(r.body.sucesso === true && Number(await contar(nova.nome)) === 1, "sem repetição: cria", corpoDe(r));
  r = await pessoas("va", { ...nova, email: "outra.nova@example.org" });
  ok(r.body.sucesso === false && r.body.campoRepetido === "nome" && Number(await contar(nova.nome)) === 1, "o mesmo nome de novo, logo depois: recusa (a ficha que acabou de nascer)", corpoDe(r));
  r = await pessoas("va", { membroId: ID(105), nome: "Elias Antigo Teste E2E108", congregacaoId: VA, status: "ATIVO", telefone: "91981080105", situacaoMembro: "CONGREGADO" });
  ok(r.body.sucesso === true && (await escalar(`SELECT Telefone FROM MembroReferencia WHERE MembroId = ${ID(105)}`)) === "91981080105",
    "a ficha antiga de nome repetido continua editável no resto (o nome que não muda não trava)", corpoDe(r));
  r = await pessoas("va", { membroId: ID(103), nome: "Ana Unica Teste E2E108", congregacaoId: VA, status: "ATIVO" });
  ok(r.body.sucesso === false && r.body.campoRepetido === "nome" && (await escalar(`SELECT Nome FROM MembroReferencia WHERE MembroId = ${ID(103)}`)) === "Carla Livre Teste E2E108",
    "editar pondo o nome de outra ficha: recusa e a ficha fica como estava", corpoDe(r));
  // reconferência de 09/12/2026 (N-1): o celular com uma palavra ou com um espaço especial gravava como veio e ganhava no banco a chave "#matrícula", que nunca
  // colide; depois, o mesmo número limpo entrava em outra ficha. Agora todos os caminhos gravam só os números com o DDD (shared/dadosUnicos.js, lerCelular).
  const novaCom = (nome, telefone) => pessoas("va", { nome, telefone, congregacaoId: VA, gerarMatricula: true, status: "ATIVO", dataAdmissao: "2020-01-01" });
  const telDe = (nome) => escalar("SELECT Telefone FROM MembroReferencia WHERE Nome = @n", { n: nome });
  r = await novaCom("Zeca Zap Teste E2E108", "91 98108-0557 zap");
  ok(r.body.sucesso === true && (await telDe("Zeca Zap Teste E2E108")) === "91981080557", "o celular com uma palavra: grava só os números com o DDD", corpoDe(r));
  r = await novaCom("Lia Limpo Teste E2E108", "(91) 98108-0557");
  ok(r.body.sucesso === false && r.body.campoRepetido === "telefone" && Number(await contar("Lia Limpo Teste E2E108")) === 0,
    "depois, o mesmo número limpo em outra ficha: recusa, sem gravar", corpoDe(r));
  r = await novaCom("Nina Espaco Teste E2E108", "91\u00a098108-0558");
  ok(r.body.sucesso === true && (await telDe("Nina Espaco Teste E2E108")) === "91981080558", "o celular com um espaço especial (NBSP): grava só os números", corpoDe(r));
  r = await novaCom("Otto Mais55 Teste E2E108", "+55 91 98108-0558");
  ok(r.body.sucesso === false && r.body.campoRepetido === "telefone" && Number(await contar("Otto Mais55 Teste E2E108")) === 0, "depois, o mesmo número com +55: recusa", corpoDe(r));
  r = await novaCom("Rui Ramal Teste E2E108", "91 98108-0559 r22");
  ok(r.body.sucesso === false && /Celular inválido/.test(r.body.mensagem || "") && Number(await contar("Rui Ramal Teste E2E108")) === 0,
    "o que não dá um celular com o DDD (o ramal junto): recusa, sem gravar", corpoDe(r));
  const chavesIguais = await escalar(`SELECT COUNT(*) FROM MembroReferencia WHERE Nome IN (N'Zeca Zap Teste E2E108', N'Nina Espaco Teste E2E108') AND TelefoneChave = Telefone`);
  ok(Number(chavesIguais) === 2, "o que se grava é a própria chave do banco (TelefoneChave = Telefone)", chavesIguais);
  await q(`UPDATE MembroReferencia SET Telefone = N'ramal 22' WHERE MembroId = ${ID(106)}`);   // um celular de antes da régua
  r = await pessoas("va", { membroId: ID(106), nome: "Elias Antigo Teste E2E108", congregacaoId: VA, status: "ATIVO", telefone: "ramal 22", situacaoMembro: "CONGREGADO", estadoCivil: "CASADO" });
  ok(r.body.sucesso === true && (await escalar(`SELECT CONCAT(Telefone, '/', EstadoCivil) FROM MembroReferencia WHERE MembroId = ${ID(106)}`)) === "ramal 22/CASADO",
    "a tela antiga reenvia o celular de antes da régua com o mesmo texto: não impede de salvar o resto", corpoDe(r));

  // 9. a ficha campo a campo (EdicaoFicha)
  console.log("== 9. a ficha campo a campo ==");
  const campo = (quem, membroId, corpo) => chamarRota("EdicaoFicha/index.js", { metodo: "POST", token: tok[quem](), binding: { membroId: String(membroId), acao: "campo" }, corpo });
  r = await campo("va", ID(103), { campo: "telefone", valor: "(91) 98108-0101" });
  ok(r.body.sucesso === false && r.body.campoRepetido === "telefone" && r.body.matricula === ID(101), "o celular de outra ficha da Vila A: recusa, com a ficha", corpoDe(r));
  r = await campo("va", ID(103), { campo: "telefone", valor: "+55 (91) 98108-0101" });
  ok(r.body.sucesso === false && r.body.campoRepetido === "telefone" && r.body.matricula === ID(101), "o mesmo celular com +55: recusa, com a ficha", corpoDe(r));
  r = await campo("va", ID(103), { campo: "telefone", valor: "091 98108-0101" });
  ok(r.body.sucesso === false && r.body.campoRepetido === "telefone", "o mesmo celular com o 0 do DDD: recusa", corpoDe(r));
  r = await conferir(tok.va(), { telefone: "+55 91 98108-0101" });
  ok(r.body.bloqueia === true && r.body.repetidos[0] && r.body.repetidos[0].matricula === ID(101), "a conferência ao digitar acha o celular com +55", corpoDe(r));
  r = await campo("va", ID(103), { campo: "email", valor: "BRUNO.unico@example.org" });
  ok(r.body.sucesso === false && r.body.campoRepetido === "email" && r.body.matricula === undefined && !/Bruno/.test(corpoDe(r)), "o e-mail de uma ficha fora do alcance: recusa sem dizer de quem", corpoDe(r));
  r = await campo("geral", ID(103), { campo: "nome", valor: "bruno unico teste e2e108" });
  ok(r.body.sucesso === false && r.body.campoRepetido === "nome" && r.body.matricula === ID(102), "a Geral pondo o nome de outra ficha: recusa, com a ficha", corpoDe(r));
  r = await campo("va", ID(101), { campo: "telefone", valor: "91 98108 0101" });
  ok(r.body.sucesso === true && r.body.campoRepetido === undefined, "o próprio celular escrito de outro jeito: não é repetição", corpoDe(r));
  r = await campo("va", ID(103), { campo: "telefone", valor: "91981080103" });
  ok(r.body.sucesso === true && (await escalar(`SELECT Telefone FROM MembroReferencia WHERE MembroId = ${ID(103)}`)) === "91981080103", "um celular livre: grava", corpoDe(r));
  r = await campo("va", ID(106), { campo: "telefone", valor: "91 98108-0560 zap" });   // N-1: a mesma régua do cadastro completo
  ok(r.body.sucesso === true && (await escalar(`SELECT Telefone FROM MembroReferencia WHERE MembroId = ${ID(106)}`)) === "91981080560",
    "a ficha campo a campo: o celular com uma palavra grava só os números com o DDD", corpoDe(r));
  r = await campo("va", ID(103), { campo: "telefone", valor: "+55 91 98108-0560" });
  ok(r.body.sucesso === false && r.body.campoRepetido === "telefone" && r.body.matricula === ID(106), "depois, o mesmo número com +55 em outra ficha: recusa, com a ficha", corpoDe(r));
  // reconferência de 09/12/2026 (N-2): a ficha que já tinha homônimo (de antes da 190) acerta só o acento do próprio nome. A chave do nome não muda: não é
  // repetição, e a frase "acabou de ser gravado em outra ficha" não pode aparecer (o cadastro completo já deixava).
  await ficha(120, { nome: "Jose Homonimo Teste E2E108", congregacaoId: VA });
  await ficha(121, { nome: "Jose Homonimo Teste E2E108", congregacaoId: VA });
  r = await campo("geral", ID(120), { campo: "nome", valor: "José Homônimo Teste E2E108" });
  ok(r.body.sucesso === true && (await escalar(`SELECT Nome FROM MembroReferencia WHERE MembroId = ${ID(120)}`)) === "José Homônimo Teste E2E108",
    "a ficha campo a campo: a ficha com homônimo antigo acerta só o acento do próprio nome", corpoDe(r));
  r = await campo("geral", ID(120), { campo: "nome", valor: "Jose Homonimo Outro Teste E2E108" });
  ok(r.body.sucesso === true, "e troca para um nome livre", corpoDe(r));
  r = await campo("geral", ID(120), { campo: "nome", valor: "JOSÉ HOMÔNIMO TESTE E2E108" });
  ok(r.body.sucesso === false && r.body.campoRepetido === "nome" && r.body.matricula === ID(121), "mas voltar para o nome da outra ficha continua recusado, com a ficha", corpoDe(r));

  // 10. a própria pessoa: Meus Dados e a sugestão (só "já está em outro cadastro", sem caso)
  console.log("== 10. a própria pessoa: Meus Dados e a sugestão ==");
  const meus = (corpo) => chamarRota("AtualizarMeusDados/index.js", { metodo: "POST", token: tok.davi(), binding: { matricula: String(ID(104)) }, corpo });
  r = await meus({ email: "Bruno.Unico@example.org" });
  ok(r.body.sucesso === false && r.body.campo === "email" && /outro cadastro/.test(r.body.mensagem || "") && !/Bruno/.test(corpoDe(r)) && !corpoDe(r).includes(String(ID(102))),
    "Meus Dados com o e-mail de outra pessoa: recusa, sem dizer de quem", corpoDe(r));
  r = await meus({ telefone: "(91) 98108-0101" });
  ok(r.body.sucesso === false && r.body.campo === "telefone", "Meus Dados com o celular de outra pessoa: recusa", corpoDe(r));
  r = await meus({ email: "davi.novo@example.org" });
  ok(r.body.sucesso === true && (await escalar(`SELECT Email FROM MembroReferencia WHERE MembroId = ${ID(104)}`)) === "davi.novo@example.org", "um e-mail livre: grava", corpoDe(r));
  const sugerir = (campos) => chamarRota("SolicitarEdicaoPessoa/index.js", { metodo: "POST", token: tok.davi(), binding: { matricula: String(ID(104)) }, corpo: { campos } });
  const pedidos = () => escalar(`SELECT COUNT(*) FROM SolicitacoesEdicaoPessoa WHERE MembroId = ${ID(104)}`);
  r = await sugerir({ nome: "Ana Unica Teste E2E108" });
  ok(r.body.sucesso === false && /outro cadastro/.test(r.body.mensagem || "") && Number(await pedidos()) === 0, "sugerir o nome de outra pessoa: recusa, sem criar o pedido", corpoDe(r));
  r = await sugerir({ nome: "Fábio Futuro Teste E2E108" });
  ok((r.status === 201 || r.body.sucesso === true) && Number(await pedidos()) === 1, "sugerir um nome livre: o pedido vai para a caixa da secretaria", corpoDe(r));
  // a própria pessoa não confere os dados dos outros sem rastro nem freio (portão de 09/12/2026): cada repetição abre o caso da Secretaria Geral com quem
  // tentou (a mesma régua do CPF dela), e Meus Dados e a sugestão somam no máximo 10 conferências por hora, com a mesma resposta para o que existe e o que não
  const casoDoDavi = (tipo, de) => escalar(`SELECT COUNT(*) FROM CasosCadastroGeral WHERE Tipo = @t AND MembroIdExistente = @m AND PedidoPor = @p AND Situacao = N'ABERTO'`,
    { t: tipo, m: de, p: ID(104) });
  ok(Number(await casoDoDavi("EMAIL_FORA_DO_ESCOPO", ID(102))) === 1 && Number(await casoDoDavi("TELEFONE_FORA_DO_ESCOPO", ID(101))) === 1
    && Number(await casoDoDavi("NOME_FORA_DO_ESCOPO", ID(101))) === 1, "cada dado de outro cadastro que a própria pessoa tentou abre o caso da Geral, com quem tentou");
  const tentativas = [];
  for (let i = 0; i < 8; i++) tentativas.push(await meus({ email: "bruno.unico@example.org" }));
  const barradas = tentativas.filter((x) => x.status === 429);
  ok(tentativas[0].status === 200 && /outro cadastro/.test(tentativas[0].body.mensagem || "") && barradas.length >= 1 && tentativas[tentativas.length - 1].status === 429,
    "passadas 10 conferências na hora (Meus Dados e a sugestão somados), a própria pessoa recebe 429", tentativas.map((x) => x.status));
  const livreDepois = await meus({ email: "livre.depois.do.limite@example.org" });
  const sugestaoDepois = await sugerir({ nome: "Bruno Unico Teste E2E108" });
  ok(livreDepois.status === 429 && sugestaoDepois.status === 429 && corpoDe(livreDepois) === corpoDe(barradas[0]) && !/Bruno|outro cadastro/.test(corpoDe(barradas[0]))
    && (await escalar(`SELECT Email FROM MembroReferencia WHERE MembroId = ${ID(104)}`)) === "davi.novo@example.org",
    "depois do limite, a mesma resposta para o dado livre e para o de outro cadastro, também na sugestão, e nada muda", [corpoDe(livreDepois), corpoDe(sugestaoDepois)]);

  // 11. a decisão da sugestão: o nome que, nesse meio-tempo, foi para outra ficha não é aplicado
  console.log("== 11. a decisão da sugestão ==");
  await ficha(107, { nome: "Fabio Futuro Teste E2E108", congregacaoId: VA });
  const pedido = await L.um(`SELECT TOP 1 c.SolicitacaoId, c.CampoId FROM SolicitacoesEdicaoCampos c JOIN SolicitacoesEdicaoPessoa s ON s.SolicitacaoId = c.SolicitacaoId
    WHERE s.MembroId = ${ID(104)} AND c.NomeCampo = N'nome'`);
  r = await chamarRota("GestaoFilaAprovacoes/index.js", { metodo: "POST", token: tok.geral(), binding: { solicitacaoId: String(pedido.SolicitacaoId), acao: "decidir" },
    corpo: { decisoes: [{ campoId: pedido.CampoId, decisao: "APROVADO" }] } });
  ok(r.body.sucesso === false && /Recuse a sugestão/.test(r.body.mensagem || "") && (await escalar(`SELECT Nome FROM MembroReferencia WHERE MembroId = ${ID(104)}`)) === "Davi Membro Teste E2E108",
    "aplicar o nome que já está em outra ficha: não aplica e pede para recusar com o motivo", corpoDe(r));
  // reconferência de 09/12/2026 (N-2): a sugestão que só acerta o acento do próprio nome (a ficha tem homônimo de antes da 190) é aplicada: a chave do nome
  // não muda, não é repetição
  await ficha(122, { nome: "Joao Homonimo Teste E2E108", congregacaoId: VA });
  await ficha(123, { nome: "Joao Homonimo Teste E2E108", congregacaoId: VA });
  r = await sugerirComo(122, { nome: "João Homônimo Teste E2E108" });
  const pedidoAcento = await pedidoDoNome(122);
  ok(!!pedidoAcento, "o membro com homônimo antigo sugere só o acento do próprio nome: o pedido vai para a caixa", corpoDe(r));
  r = pedidoAcento ? await aprovar(pedidoAcento) : r;
  ok(r.body.sucesso === true && (await escalar(`SELECT Nome FROM MembroReferencia WHERE MembroId = ${ID(122)}`)) === "João Homônimo Teste E2E108",
    "a decisão da sugestão: o acento do próprio nome é aplicado (a ficha com homônimo antigo)", corpoDe(r));

  // 12. a fila de cadastros (o pré-cadastro): o repetido vai para CORREÇÃO, sem ficha nova
  console.log("== 12. a fila de cadastros ==");
  const lancar = (corpo) => chamarRota("PreCadastros/index.js", { metodo: "POST", token: tok.va(), corpo: { congregacaoId: VA, consentimentoDaPessoa: true, dataNascimento: "1990-02-02",
    sexo: "F", estadoCivil: "SOLTEIRO", ...corpo } });
  const pre = (nome) => L.um(`SELECT TOP 1 Situacao, Pendencias, MembroIdRepetido, PreCadastroId FROM PreCadastros WHERE Nome = @n ORDER BY PreCadastroId DESC`, { n: nome });
  r = await lancar({ nome: "Gabi Fila Teste E2E108", email: "ana.unica@example.org" });
  let p = await pre("Gabi Fila Teste E2E108");
  ok(p && p.Situacao === "CORRECAO" && /EMAIL_REPETIDO/.test(p.Pendencias || "") && p.MembroIdRepetido === ID(101) && Number(await contar("Gabi Fila Teste E2E108")) === 0,
    "lançar com o e-mail de outra ficha: CORREÇÃO (EMAIL_REPETIDO), junto da ficha, sem ficha nova", { p, r: corpoDe(r) });
  r = await lancar({ nome: "Bruno Unico Teste E2E108", telefone: "91981080777" });
  p = await pre("Bruno Unico Teste E2E108");
  ok(p && p.Situacao === "CORRECAO" && /NOME_REPETIDO/.test(p.Pendencias || "") && p.MembroIdRepetido === ID(102), "lançar com o nome de outra ficha: CORREÇÃO (NOME_REPETIDO)", p);
  ok(Number(await escalar(`SELECT COUNT(*) FROM CasosCadastroGeral WHERE Tipo = N'PRECADASTRO_REPETIDO' AND MembroIdExistente = ${ID(102)} AND PreCadastroId = @p`, { p: p && p.PreCadastroId })) === 1,
    "a ficha repetida é de outra congregação: o caso vai também à Secretaria Geral");

  // 13. o importador antigo (a planilha do app antigo, só da Geral)
  console.log("== 13. o importador antigo ==");
  r = await chamarRota("ImportarPessoas/index.js", { metodo: "POST", token: tok.geral(), corpo: { linhas: [
    { membroId: ID(110), nome: "ANA ÚNICA TESTE E2E108" }, { membroId: ID(111), nome: "Hugo Planilha Teste E2E108" },
    { membroId: ID(105), nome: "Elias Antigo Teste E2E108", sobrescrever: true }] } });
  ok(r.status === 200 && r.body.resumo && r.body.resumo.criados === 1 && r.body.resumo.atualizados === 1 && r.body.resumo.nomeRepetido === 1
    && Number(await escalar(`SELECT COUNT(*) FROM MembroReferencia WHERE MembroId = ${ID(110)}`)) === 0,
    "o nome de outra ficha fica de fora; o nome que não muda (a ficha antiga repetida) atualiza", corpoDe(r));

  // 14. a corrida do nome (portão de 09/12/2026): o índice do nome não é único, então a conferência tem de ficar dentro da transação de quem grava, com a
  //     faixa da chave travada. Seis pedidos ao mesmo tempo, cada um com a sua conexão, com o MESMO nome novo: só um grava.
  console.log("== 14. a corrida do nome: seis pedidos ao mesmo tempo com o mesmo nome ==");
  for (let i = 1; i <= 6; i++) await ficha(500 + i, { nome: `Pessoa ${i} Da Corrida Teste E2E108`, congregacaoId: VA });
  const NOME_CAMPO = "Nome Da Corrida Campo Teste E2E108";
  let rr = await disparar([1, 2, 3, 4, 5, 6].map((i) => ({ quem: "geral", rota: "EdicaoFicha/index.js", binding: { membroId: String(ID(500 + i)), acao: "campo" },
    corpo: { campo: "nome", valor: NOME_CAMPO } })));
  const comNome = (n) => escalar("SELECT COUNT(*) FROM MembroReferencia WHERE NomeChave = @n", { n });
  ok(rr.filter((x) => x.sucesso === true).length === 1 && Number(await comNome(NOME_CAMPO)) === 1 && rr.every((x) => x.ok && x.status === 200),
    "a ficha campo a campo: seis pedidos com o mesmo nome ao mesmo tempo, só um grava (os outros recusam, sem erro)", rr);
  const NOME_NOVO = "Nome Da Corrida Cadastro Teste E2E108";
  rr = await disparar([1, 2, 3, 4, 5, 6].map(() => ({ quem: "geral", rota: "GestaoPessoas/index.js", corpo: { nome: NOME_NOVO, congregacaoId: VA, gerarMatricula: true, status: "ATIVO" } })));
  ok(rr.filter((x) => x.sucesso === true).length === 1 && Number(await comNome(NOME_NOVO)) === 1 && rr.every((x) => x.ok && x.status === 200),
    "o cadastro novo: seis pedidos com o mesmo nome ao mesmo tempo, só uma ficha nasce", rr);

  // Reconferência de 09/12/2026 (N-3): as três corridas abaixo NÃO passam sem a trava da faixa do nome (o UPDLOCK, HOLDLOCK de dadosUnicosDb.procurar). A de
  // cima, com a matrícula gerada, passava mesmo sem ela: os seis disputam a MESMA matrícula, e a chave primária já os põe em fila. Aqui cada pedido tem a sua
  // ficha (a matrícula digitada da tela antiga; a ficha de quem sugeriu) ou o seu pré-cadastro (CPF, e-mail e nascimento próprios): só a trava do nome segura.
  const NOME_DIGITADA = "Nome Da Corrida Digitada Teste E2E108";
  rr = await disparar([1, 2, 3, 4, 5, 6].map((i) => ({ quem: "geral", rota: "GestaoPessoas/index.js",
    corpo: { membroId: ID(600 + i), nome: NOME_DIGITADA, congregacaoId: VA, status: "ATIVO" } })));
  ok(rr.filter((x) => x.sucesso === true).length === 1 && Number(await comNome(NOME_DIGITADA)) === 1 && rr.every((x) => x.ok && x.status === 200),
    "o cadastro novo com a matrícula digitada (cada pedido com a sua): seis com o mesmo nome ao mesmo tempo, só uma ficha nasce", rr);

  const NOME_SUGESTAO = "Nome Da Corrida Sugestao Teste E2E108";
  const pedidosDaCorrida = [];
  for (let i = 1; i <= 6; i++) {
    await ficha(510 + i, { nome: `Membro ${i} Da Sugestao Teste E2E108`, congregacaoId: VA });
    await sugerirComo(510 + i, { nome: NOME_SUGESTAO });
    pedidosDaCorrida.push(await pedidoDoNome(510 + i));
  }
  ok(pedidosDaCorrida.every(Boolean), "seis membros sugerem o mesmo nome novo: seis pedidos na caixa da secretaria", pedidosDaCorrida);
  rr = await disparar(pedidosDaCorrida.filter(Boolean).map((p) => ({ quem: "geral", rota: "GestaoFilaAprovacoes/index.js", ...decisaoDe(p) })));
  ok(rr.filter((x) => x.sucesso === true).length === 1 && Number(await comNome(NOME_SUGESTAO)) === 1 && rr.every((x) => x.ok && x.status === 200),
    "a decisão da sugestão: seis aprovações com o mesmo nome ao mesmo tempo, só uma aplica", rr);

  const NOME_FILA = "Nome Da Corrida Fila Teste E2E108";
  rr = await disparar([1, 2, 3, 4, 5, 6].map((i) => ({ quem: "va", rota: "PreCadastros/index.js", corpo: { nome: NOME_FILA, cpf: cpfDe(108000600 + i),
    email: `corrida.fila${i}@example.org`, dataNascimento: `1980-01-0${i}`, sexo: "F", estadoCivil: "SOLTEIRO", congregacaoId: VA, consentimentoDaPessoa: true } })));
  const aceitos = Number(await escalar("SELECT COUNT(*) FROM PreCadastros WHERE Nome = @n AND Situacao = N'ACEITO'", { n: NOME_FILA }));
  const corrigir = Number(await escalar("SELECT COUNT(*) FROM PreCadastros WHERE Nome = @n AND Situacao = N'CORRECAO' AND Pendencias LIKE N'%NOME_REPETIDO%'", { n: NOME_FILA }));
  ok(aceitos === 1 && corrigir === 5 && Number(await comNome(NOME_FILA)) === 1 && rr.every((x) => x.ok && x.status === 200),
    "a fila de cadastros: seis lançamentos com o mesmo nome ao mesmo tempo, só uma ficha nasce (os outros cinco vão para CORREÇÃO)", { aceitos, corrigir, rr });
}

// um processo = uma conexão própria: espera o instante T0 e faz UMA chamada à rota real (as corridas da seção 14; o mesmo jeito do e2e-91)
async function filho() {
  const spec = JSON.parse(process.argv[3]);
  await obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  try {
    const res = await chamarRota(spec.rota, { metodo: "POST", token: tok[spec.quem](), binding: spec.binding || {}, corpo: spec.corpo || {} });
    const b = res.body || {};
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: true, status: res.status, sucesso: b.sucesso, mensagem: b.mensagem }) + "\n");
  } catch (e) {
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ ok: false, erro: e && e.message }) + "\n");
  }
  L.shimEncerrar();
}
async function disparar(specs) {
  const t0 = Date.now() + 7000 + specs.length * 800;
  return Promise.all(specs.map((s, i) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", L.path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ n: i, t0, ...s })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { ok: false, erro: "sem resultado" }); });
  })));
}

async function principal() {
  await parteBanco();
  await limpar();
  await parteRotas();   // (as fichas da parte 2 ficam: a base é restaurada a cada roteiro, e os casos e pedidos apontam para elas)
  fim("e2e-108 dados que não repetem");
}
if (process.argv[2] === "filho") filho();
else principal().catch((e) => { console.log("ERRO no roteiro:", e && e.stack ? e.stack : e); L.shimEncerrar(); process.exitCode = 1; });
