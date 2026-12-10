// e2e-110-permissao-juntar.js — A PERMISSÃO DO BANCO QUE O JUNTAR FICHAS PEDE (#110, antes da importação dos membros), contra o SQL Server de verdade.
//
// No LocalDB o usuário do teste é dono de tudo: nenhum roteiro acusava a falta do ALTER. Aqui o banco ganha três usuários sem login (EXECUTE AS USER),
// como a nuvem pode estar: sem o ALTER, com o ALTER no esquema e com o ALTER no esquema mas negado numa tabela. Para cada um:
//   1) a conferência só de leitura (api/shared/permissaoJuntar.js, a mesma da tarefa do GitHub) dá o veredito certo;
//   2) o par que exercita os dois comandos (tools/ensaio-importacao/par-juntar.js: um consentimento de comunicação na ficha que sai e as duas no mesmo
//      ministério) junta e desfaz quando a conferência diz OK, e falha sem estragar nada quando ela diz que falta.
// Prova também que o par serve: como dono, o juntar manda DISABLE TRIGGER e o desfazer manda SET IDENTITY_INSERT (o par que a importação deixa não manda).
//
// Roda sobre a base cenario-190 (BASE=cenario-190 bash rodar.sh roteiro e2e-110-permissao-juntar.js), com a trava do banco de teste. Dados de mentira.
//
// Sem o pool de conexões: a ponte (ponte.ps1) recicla a conexão depois de QUALQUER erro de SQL, e o pool do .NET, ao limpar uma conexão ainda
// personificada (EXECUTE AS), faz o banco matar a sessão (o erro 596 no comando seguinte). Sem o pool, a conexão reciclada nasce limpa, como o dono.
// Isso é só do equipamento: na nuvem o usuário é o próprio login, sem EXECUTE AS.
process.env.AUTH_SECRET = "segredo-da-permissao-do-juntar-" + "x".repeat(24);
if (process.env.E2E_CS && !/Pooling\s*=/i.test(process.env.E2E_CS)) process.env.E2E_CS = process.env.E2E_CS.replace(/;?\s*$/, ";Pooling=false");
const L = require("./lib");
const { ok, fim, q, escalar, obterPool, path } = L;
const { chamarRota } = require("./lib-afm");
const P = require(path.join(L.API, "shared/permissaoJuntar"));
const { prepararPar, retratoDoPar, juntarEDesfazer } = require("../ensaio-importacao/par-juntar");
const sql = require("mssql");

const GERAL_ID = 911000;
const token = () => L.GERAL(GERAL_ID, ["pessoas"]);
const PROTECAO = /não deixou desligar a proteção do histórico/;
// o desfazer sem o ALTER: a mensagem fala do SET IDENTITY_INSERT (devolver com o número de antes) e da proteção (portão de 10/12/2026, M-3)
const SEM_ALTER_DESFAZER = /não deu a permissão \(ALTER\) para devolver os registros: o SET IDENTITY_INSERT/;

// cada usuário sem login, com o que a API precisa para ler e gravar (e executar), mais o ALTER do caso
const USUARIOS = {
  e2e110_sem_alter: [],
  e2e110_com_alter: ["GRANT ALTER ON SCHEMA::dbo TO e2e110_com_alter"],
  e2e110_uma_negada: ["GRANT ALTER ON SCHEMA::dbo TO e2e110_uma_negada", "DENY ALTER ON dbo.MembrosMinisterios TO e2e110_uma_negada"]
};
async function criarUsuarios() {
  for (const [u, extra] of Object.entries(USUARIOS)) {
    await q(`IF USER_ID(N'${u}') IS NULL CREATE USER ${u} WITHOUT LOGIN`);
    await q(`ALTER ROLE db_datareader ADD MEMBER ${u}`);
    await q(`ALTER ROLE db_datawriter ADD MEMBER ${u}`);
    await q(`GRANT EXECUTE TO ${u}`);
    for (const s of extra) await q(s);
  }
}
// a conferência como o usuário: a troca e a volta no mesmo lote (a ponte tem uma conexão só)
const conferirComo = async (u) => (await q(`EXECUTE AS USER = N'${u}'; ${P.CONSULTA}; REVERT;`))[0];
// o juntar e o desfazer como o usuário: a troca vale para a sessão inteira até o REVERT (a rota usa a mesma conexão da ponte)
async function comoUsuario(u, fazer) {
  await q(`EXECUTE AS USER = N'${u}'`);
  try {
    ok(await escalar("SELECT USER_NAME()") === u, `a sessão está como ${u}`);
    return await fazer();
  } finally { await q("REVERT"); }
}

let proximaFicha = 911100;
async function novoPar(congregacaoId, departamentoId) {
  const fica = proximaFicha++, sai = proximaFicha++;
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento) VALUES
    (@fica, @nf, @c, N'ATIVO', N'EM_COMUNHAO', '1979-05-14'), (@sai, @ns, @c, N'ATIVO', N'EM_COMUNHAO', '1979-05-14')`,
  { fica, sai, c: congregacaoId, nf: `Joana Ensaio Permissão ${fica}`, ns: `Joana Ensaio Permissao ${sai}` });
  await prepararPar(q, { fica, sai, departamentoId });
  return { fica, sai };
}
const existe = async (id) => Number(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId = @id", { id })) === 1;

async function principal() {
  await obterPool();
  await L.importacaoConcluida();
  const congregacaoId = await escalar("SELECT TOP 1 CongregacaoId FROM Congregacoes ORDER BY CongregacaoId");
  const departamentoId = await escalar("SELECT TOP 1 DepartamentoId FROM Departamentos WHERE Ativo = 1 ORDER BY DepartamentoId");
  ok(congregacaoId && departamentoId, "o cenário tem congregação e ministério");
  await q(`IF NOT EXISTS (SELECT 1 FROM MembroReferencia WHERE MembroId = @id) INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro)
    VALUES (@id, N'Secretaria Geral E2E110', @c, N'ATIVO', N'EM_COMUNHAO')`, { id: GERAL_ID, c: congregacaoId });

  console.log("== 1) a conferência só de leitura ==");
  const dono = await P.ler(await obterPool());
  ok(P.veredito(dono).ok === true, "como dono do banco: PERMISSAO OK", P.linhasDoRelatorio(dono, "localdb"));
  ok(dono.tabelas > 200 && dono.tabelasComGatilho > 0 && dono.tabelasComNumeroAutomatico > 0, "viu as tabelas, as com gatilho e as com número automático", dono);
  await criarUsuarios();
  const sem = await conferirComo("e2e110_sem_alter");
  ok(sem.alterNoEsquema === 0 && sem.tabelasSemAlter === sem.tabelas && P.veredito(sem).codigo === "FALTA_ALTER_NO_ESQUEMA",
    "sem o ALTER: FALTA_ALTER_NO_ESQUEMA, todas as tabelas sem ALTER", sem);
  const com = await conferirComo("e2e110_com_alter");
  ok(com.alterNoEsquema === 1 && com.tabelasSemAlter === 0 && P.veredito(com).ok === true, "com o ALTER no esquema (sem ser dono): PERMISSAO OK", com);
  ok(com.tabelas === dono.tabelas, "o usuário com ALTER vê as mesmas tabelas que o dono", [com.tabelas, dono.tabelas]);
  const neg = await conferirComo("e2e110_uma_negada");
  ok(neg.alterNoEsquema === 1 && neg.tabelasSemAlter === 1 && P.veredito(neg).codigo === "FALTA_ALTER_EM_TABELA",
    "com o ALTER no esquema e negado numa tabela: FALTA_ALTER_EM_TABELA (1 tabela)", neg);
  const relatorio = P.linhasDoRelatorio(neg, "localdb").join("\n");
  ok(!/e2e110|dbo|MembrosMinisterios/.test(relatorio) && /FALTA O ALTER \(FALTA_ALTER_EM_TABELA\)$/.test(relatorio), "o relatório só tem números e o veredito", relatorio);
  ok(await escalar("SELECT USER_NAME()") === "dbo", "a conferência voltou a sessão ao dono");

  console.log("== 2) o par serve: como dono, o juntar desliga a proteção e o desfazer devolve com o número de antes ==");
  const p1 = await novoPar(congregacaoId, departamentoId);
  const antes1 = await retratoDoPar(q, p1);
  const r1 = await juntarEDesfazer({ sql, chamarRota, token, ...p1 });
  ok(r1.juntar.r.status === 200 && r1.juntar.r.body.sucesso === true, "juntou", r1.juntar.r.body);
  ok(r1.juntar.desligar >= 1 && r1.juntar.religar === r1.juntar.desligar, "o juntar mandou DISABLE TRIGGER (e religou cada um)", [r1.juntar.desligar, r1.juntar.religar]);
  ok(r1.desfazer && r1.desfazer.r.status === 200 && r1.desfazer.r.body.sucesso === true, "desfez", r1.desfazer && r1.desfazer.r.body);
  ok(r1.desfazer.numero >= 1, "o desfazer mandou SET IDENTITY_INSERT ... ON (a linha do ministério voltou com o número de antes)", r1.desfazer.numero);
  ok(r1.desfazer.desligar >= 1, "o desfazer também desligou a proteção (o consentimento voltou para a ficha que saiu)", r1.desfazer.desligar);
  ok(await retratoDoPar(q, p1) === antes1, "tudo voltou como era (as fichas, o ministério com o mesmo número, o consentimento)");

  console.log("== 3) sem o ALTER: o juntar falha inteiro, sem estragar nada ==");
  const p2 = await novoPar(congregacaoId, departamentoId);
  const antes2 = await retratoDoPar(q, p2);
  const r2 = await comoUsuario("e2e110_sem_alter", () => juntarEDesfazer({ sql, chamarRota, token, ...p2 }));
  ok(r2.juntar.r.status === 500 && PROTECAO.test(r2.juntar.r.body.mensagem), "sem o ALTER: 'O banco não deixou desligar a proteção do histórico'", r2.juntar.r.body);
  ok(r2.desfazer === null, "nada para desfazer");
  ok(await retratoDoPar(q, p2) === antes2 && await existe(p2.sai), "nada mudou: as duas fichas, o ministério e o consentimento como estavam");
  ok(await escalar("SELECT COUNT(*) FROM JuncoesFichas WHERE MatriculaSai = @s", { s: p2.sai }) === 0, "nenhum registro de junção pela metade");

  console.log("== 4) com o ALTER no esquema (sem ser dono): junta e desfaz ==");
  const r3 = await comoUsuario("e2e110_com_alter", () => juntarEDesfazer({ sql, chamarRota, token, ...p2 }));
  ok(r3.juntar.r.status === 200 && r3.juntar.r.body.sucesso === true && r3.juntar.desligar >= 1, "juntou, desligando a proteção", r3.juntar.r.body);
  ok(r3.desfazer && r3.desfazer.r.status === 200 && r3.desfazer.numero >= 1, "desfez, com o número de antes", r3.desfazer && r3.desfazer.r.body);
  ok(await retratoDoPar(q, p2) === antes2, "tudo voltou como era");

  console.log("== 5) com o ALTER negado numa tabela só (a do ministério): o desfazer falha sem estragar nada ==");
  const p3 = await novoPar(congregacaoId, departamentoId);
  const antes3 = await retratoDoPar(q, p3);
  const r4 = await comoUsuario("e2e110_uma_negada", () => juntarEDesfazer({ sql, chamarRota, token, ...p3 }));
  ok(r4.juntar.r.status === 200, "o juntar passa (o ministério não tem gatilho)", r4.juntar.r.body);
  ok(r4.desfazer && r4.desfazer.r.status === 500 && SEM_ALTER_DESFAZER.test(r4.desfazer.r.body.mensagem),
    "o desfazer recusa com a mensagem clara (o SET IDENTITY_INSERT pede o ALTER no ministério)", r4.desfazer && r4.desfazer.r);
  ok(!(await existe(p3.sai)), "a junção continua de pé (o desfazer não deixou nada pela metade)");
  const juncao = await escalar("SELECT TOP 1 JuncaoId FROM JuncoesFichas WHERE MatriculaSai = @s ORDER BY JuncaoId DESC", { s: p3.sai });
  const dDono = await chamarRota("FichasRepetidas/index.js", { token: token(), metodo: "POST", binding: { acao: "desfazer" }, corpo: { juncaoId: juncao, motivo: "ensaio: o dono desfaz" } });
  ok(dDono.status === 200 && await retratoDoPar(q, p3) === antes3, "o dono desfaz depois e tudo volta como era", dDono.body);

  fim("e2e-110 (a permissão do banco do juntar fichas)");
}

principal().catch((e) => { console.error("ERRO:", e && e.stack ? e.stack : e); process.exitCode = 1; L.shimEncerrar && L.shimEncerrar(); });
