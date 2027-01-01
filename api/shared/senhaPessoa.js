// shared/senhaPessoa.js (login novo, issue #120, 03/12/2026) — a SENHA PRÓPRIA da pessoa: a única credencial de entrada do membro e da liderança.
//
// Decisão do responsável (03/12/2026): todos entram com a matrícula e uma senha própria, que o navegador guarda; nada de código por e-mail para entrar nem
// para assinar (o e-mail só no "esqueci a senha"). Esta é a ÚNICA conferência dessa senha: a entrada (auth/entrar), a confirmação reforçada de quem não é
// da Geral e o aceite do termo de posse chamam `conferir`.
//
// As travas (as mesmas do PIN, shared/pinMembro.js):
//   1. a tentativa é RESERVADA no banco antes de conferir (canal "SENHA"): cem chutes ao mesmo tempo não passam de cinco; 5 erros bloqueiam 15 minutos, e o
//      bloqueio cresce (1 h, 4 h, 24 h) enquanto a pessoa não acertar;
//   2. senha fácil de adivinhar não é aceita (menos de 8, a mesma letra, sequência, as mais usadas, a matrícula, a data de nascimento);
//   3. a senha nunca é guardada: só o scrypt dela com sal, presa à matrícula e ao segredo do sistema (um vazamento só do banco não basta para testar senhas);
//   4. a senha PROVISÓRIA (a secretaria gera para quem não tem e-mail) só serve para criar a própria (e não pode ser a própria), e vence em 7 dias.
//
// A PASSAGEM (quem ainda não tem a senha própria, `passagem: true`, só na entrada): a senha velha do cargo (Lideranca.SenhaHash) que confere vira a senha
// própria, se for boa; se for fraca, ou se a pessoa digitou o PIN de 4 números, a resposta é "crie a sua senha". Nada se migra no banco às cegas: a passagem
// acontece na hora da entrada, pessoa por pessoa. Quem já tem a linha em SenhasPessoa (mesmo a provisória vencida) não volta a entrar pelo PIN nem pela
// senha velha.
const crypto = require("crypto");
const { sql } = require("./db");
const auth = require("./auth");
const pinMembro = require("./pinMembro");
const { SO_DA_PESSOA } = require("./acessoEmail");
const { hojeBrasilia } = require("./dataBrasilia");

const PEPPER = require("./segredoSessao").resolverSegredo();
const TAMANHO_MINIMO = 8;
const TAMANHO_MAXIMO = 200;
const CANAL = "SENHA";
const LIMITE_FALHAS = 5;
const VALIDADE_PROVISORIA_DIAS = 7;
const ALFABETO_PROVISORIA = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";         // sem 0/O, 1/I/L: a secretaria dita e a pessoa digita sem engano

// ---------------------------------------------------------------
// A regra da senha
// ---------------------------------------------------------------

// As mais usadas (sem acento, em minúsculas). Lista curta de propósito: o resto da proteção é o bloqueio por erros.
const MAIS_USADAS = new Set(["12345678", "123456789", "1234567890", "senha123", "senha1234", "senha12345", "password", "password1", "ieadespa", "ieadespa1",
  "ieadespa123", "igreja123", "igreja1234", "jesus123", "jesus1234", "jesuscristo", "jesusteama", "deusefiel", "deus1234", "deusfiel", "qwertyui", "qwerty123",
  "abc12345", "abcd1234", "mudar123", "asdfghjk", "11223344", "12341234", "assembleia", "assembleiadedeus", "aleluia123", "glorias123", "102030405060"]);

const semAcento = (s) => String(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Toda a senha é a mesma letra ou uma sequência de um passo (12345678, 87654321, abcdefgh).
function repetidaOuSequencia(s) {
  const c = [...s].map((x) => x.charCodeAt(0));
  if (c.every((x) => x === c[0])) return true;
  const passos = c.slice(1).map((x, i) => x - c[i]);
  return passos.every((p) => p === 1) || passos.every((p) => p === -1);
}

// A data de nascimento nos formatos que se digitam: 15031985, 19850315, 15/03/1985, 15-03-1985, 15.03.1985.
function formasDoNascimento(nascimento) {
  if (nascimento == null || nascimento === "") return [];
  const iso = nascimento instanceof Date ? nascimento.toISOString().slice(0, 10) : String(nascimento).slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return [];
  const [, a, mes, d] = m;
  return [`${d}${mes}${a}`, `${a}${mes}${d}`, `${d}/${mes}/${a}`, `${d}-${mes}-${a}`, `${d}.${mes}.${a}`];
}

// null se a senha serve; senão a frase para a tela. `matricula` e `nascimento` são da própria pessoa.
function regraDaSenha(senha, { matricula = null, nascimento = null } = {}) {
  if (typeof senha !== "string" || [...senha].length < TAMANHO_MINIMO) return `A senha precisa ter pelo menos ${TAMANHO_MINIMO} caracteres.`;
  if ([...senha].length > TAMANHO_MAXIMO) return `A senha pode ter até ${TAMANHO_MAXIMO} caracteres.`;
  const s = semAcento(senha);
  if (repetidaOuSequencia(s) || MAIS_USADAS.has(s) || MAIS_USADAS.has(s.replace(/\s+/g, ""))) return "Essa senha é fácil de adivinhar. Escolha outra, de preferência uma frase.";
  if (matricula != null && s === String(matricula)) return "A senha não pode ser a sua matrícula.";
  if (formasDoNascimento(nascimento).some((f) => s.includes(f))) return "A senha não pode ter a sua data de nascimento.";
  return null;
}

// ---------------------------------------------------------------
// O hash
// ---------------------------------------------------------------

// O acento pode chegar composto ou separado (teclados diferentes): a senha é a mesma.
const forma = (senha) => String(senha).normalize("NFC");
// O custo da versão "s1", explícito: N=16384, r=8, p=1 (16 MiB e ~50 ms por conferência; o padrão do Node, com que os hashes s1 foram gravados). Abaixo do
// que a OWASP recomenda hoje (N=2^17), de propósito: 2^17 pede 128 MiB por conferência, e o plano das Functions não aguenta várias entradas juntas. O que
// compensa: o segredo do sistema no sal (um vazamento só do banco não basta para testar senhas) e o bloqueio por erros. Subir o custo seria uma versão "s2"
// (as senhas s1 continuariam conferindo e passariam para s2 na próxima entrada certa).
const CUSTO_S1 = Object.freeze({ N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
function derivar(senha, membroId, sal) {
  return crypto.scryptSync(`${forma(senha)}:${membroId}`, `${sal}:${PEPPER}`, 64, CUSTO_S1).toString("hex");
}
function hashSenha(senha, membroId) {
  const sal = crypto.randomBytes(16).toString("hex");
  return `s1:${sal}:${derivar(senha, membroId, sal)}`;
}
function verificarSenha(senha, membroId, guardado) {
  if (typeof guardado !== "string") return false;
  const [versao, sal, hash] = guardado.split(":");
  if (versao !== "s1" || !sal || !hash || hash.length !== 128) return false;
  const a = Buffer.from(derivar(senha, membroId, sal), "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// O mesmo tempo de uma conferência de verdade: quem pergunta por matrícula sem senha não distingue pelo tempo da resposta.
const HASH_FALSO = `s1:${"0".repeat(32)}:${"0".repeat(128)}`;
function conferenciaFalsa(senha) { verificarSenha(typeof senha === "string" ? senha : "", 0, HASH_FALSO); }

// A senha provisória: 8 letras e números (31 símbolos, ~40 bits), mostrada como "K7P3-XM9Q". Digitada com ou sem o traço, em maiúsculas ou minúsculas.
function gerarProvisoria() {
  let s = "";
  for (let i = 0; i < 8; i++) s += ALFABETO_PROVISORIA[crypto.randomInt(0, ALFABETO_PROVISORIA.length)];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
const formaDaProvisoria = (digitada) => String(digitada).toUpperCase().replace(/[\s-]+/g, "");

// ---------------------------------------------------------------
// O banco
// ---------------------------------------------------------------

async function lerSenha(pool, membroId) {
  const r = (await pool.request().input("m", sql.Int, membroId)
    .query(`SELECT SenhaHash, Provisoria, ProvisoriaExpiraEm FROM SenhasPessoa WHERE MembroId = @m`)).recordset[0];
  return r ? { hash: r.SenhaHash, provisoria: !!r.Provisoria, expiraEm: r.ProvisoriaExpiraEm || null } : null;
}

// Grava (ou troca) a senha. `provisoriaPor`: a matrícula de quem gerou a provisória (a secretaria); nulo = a própria pessoa escolheu.
// Numa consulta só (serve dentro de uma transação, `executor`): a linha travada (UPDLOCK, SERIALIZABLE) e a inserção só se ela não existe. O PIN de 4 números
// deixa de existir junto (a senha própria o substitui), o botão do acesso por e-mail que ainda valia também (#356), e os erros da senha e do PIN zeram: quem acabou de criar a senha não nasce bloqueado.
async function gravarSenha(executor, membroId, senha, { provisoriaPor = null } = {}) {
  const prov = provisoriaPor != null;
  await executor.request().input("m", sql.Int, membroId).input("h", sql.NVarChar(200), hashSenha(senha, membroId)).input("prov", sql.Bit, prov)
    .input("dias", sql.Int, VALIDADE_PROVISORIA_DIAS).input("por", sql.Int, prov ? provisoriaPor : null)
    // UMA transação (dentro da de quem chama, se houver): sem ela, a trava do UPDATE acaba com ele, e dois pedidos juntos (o clique duplo em "Salvar a senha")
    // podiam inserir os dois e um cair com chave duplicada.
    .query(`SET XACT_ABORT ON;
            BEGIN TRAN;
            UPDATE SenhasPessoa WITH (UPDLOCK, SERIALIZABLE) SET SenhaHash = @h, Provisoria = @prov,
              ProvisoriaExpiraEm = CASE WHEN @prov = 1 THEN DATEADD(DAY, @dias, SYSUTCDATETIME()) ELSE NULL END, DefinidaPorMembroId = @por, AtualizadaEm = SYSUTCDATETIME()
            WHERE MembroId = @m;
            IF @@ROWCOUNT = 0
              INSERT INTO SenhasPessoa (MembroId, SenhaHash, Provisoria, ProvisoriaExpiraEm, DefinidaPorMembroId)
              VALUES (@m, @h, @prov, CASE WHEN @prov = 1 THEN DATEADD(DAY, @dias, SYSUTCDATETIME()) ELSE NULL END, @por);
            DELETE FROM MembroPins WHERE MembroId = @m;
            UPDATE a SET Situacao = N'CANCELADO', TokenHash = NULL FROM AcessosPorEmail a ${SO_DA_PESSOA} WHERE a.MembroId = @m AND Situacao NOT IN (N'USADO', N'CANCELADO');
            COMMIT;`);
  await pinMembro.limparTentativas(executor, membroId, CANAL);
  await pinMembro.limparTentativas(executor, membroId, "PIN");
}

// Tem algum cargo (mesmo suspenso ou sem a senha velha)? O bilhete do PIN não vale para quem ganhou um cargo depois de entrar com ele.
// F5 (04/12/2026): o cargo da Estrutura (o mandato que não foi encerrado e não venceu; o do ano que vem também) também é cargo: dá acesso
// (shared/acessoPeloCargo.js) e o PIN de membro não vale para ele.
async function temCargoNaEstrutura(pool, membroId) {
  const r = await pool.request().input("m", sql.Int, membroId).input("hoje", sql.Date, hojeBrasilia())
    .query(`IF OBJECT_ID(N'dbo.EstruturaMandatos', N'U') IS NOT NULL
              SELECT TOP 1 1 AS n FROM EstruturaMandatos WHERE MembroId = @m AND EncerradoEm IS NULL AND Fim >= @hoje`);
  return !!(r && Array.isArray(r.recordset) && r.recordset.length > 0);
}
async function temCargo(pool, membroId) {
  if ((await pool.request().input("m", sql.Int, membroId).query(`SELECT TOP 1 1 AS n FROM Lideranca WHERE MembroId = @m`)).recordset.length > 0) return true;
  return temCargoNaEstrutura(pool, membroId);
}

// A senha nova digitada é a própria provisória (com ou sem o traço, em minúsculas)? A provisória é conhecida de quem a gerou: não vira a senha da pessoa.
function ehAProvisoria(registro, senha, membroId) {
  return !!(registro && registro.provisoria && typeof senha === "string" && verificarSenha(formaDaProvisoria(senha), membroId, registro.hash));
}

async function lerNascimento(pool, membroId) {
  const r = (await pool.request().input("m", sql.Int, membroId).query(`SELECT DataNascimento FROM MembroReferencia WHERE MembroId = @m`)).recordset[0];
  return r ? r.DataNascimento : null;
}

// A conferência. Devolve:
//   { ok: true }                                — a senha própria certa;
//   { ok: true, migrada: true }                 — (passagem) a senha velha do cargo, boa, agora é a senha própria;
//   { ok: true, criarSenha: "PROVISORIA" | "FRACA" | "PIN" } — certa, mas só serve para criar a senha própria;
//   { ok: false, motivo: "ERRADA" | "BLOQUEADA" | "SEM_SENHA", bloqueadaAgora?, falhas? }.
// Sem `passagem` (o termo de posse, a confirmação reforçada), quem ainda não tem a senha própria recebe SEM_SENHA e a provisória não vale (PROVISORIA).
async function conferir(pool, membroId, senha, { passagem = false } = {}) {
  const id = Number(membroId);
  if (!Number.isInteger(id) || id <= 0 || typeof senha !== "string" || senha.length < 1 || senha.length > TAMANHO_MAXIMO) {
    conferenciaFalsa(senha);
    return { ok: false, motivo: "ERRADA" };
  }
  const registro = await lerSenha(pool, id);
  if (!registro && !passagem) {
    conferenciaFalsa(senha);
    return { ok: false, motivo: "SEM_SENHA" };
  }
  // a passagem: o que a pessoa tinha antes (a senha velha de algum cargo, o PIN). Sem nada disso, não há o que conferir nem o que bloquear: a recusa
  // não gasta a tentativa de ninguém (quem chuta matrículas sem credencial não trava o primeiro acesso de quem ainda vai criar a senha).
  let velhas = [];
  let pinAntigo = null;
  if (!registro) {
    const cargos = (await pool.request().input("m", sql.Int, id).query(`SELECT SenhaHash FROM Lideranca WHERE MembroId = @m`)).recordset;
    velhas = cargos.map((l) => l.SenhaHash).filter(Boolean);
    // O PIN é de MEMBRO (a 4ª trava do PIN, shared/pinMembro.js): quem tem cargo não entra por ele, nem pelo provisório. Para essa pessoa o PIN nem é lido:
    // vale a senha velha do cargo, o "Esqueci a senha" ou a senha provisória da secretaria do nível de cima.
    pinAntigo = cargos.length || (await temCargoNaEstrutura(pool, id)) ? null : await pinMembro.lerPin(pool, id);
    if (pinAntigo && pinAntigo.provisorio && pinAntigo.expiraEm && new Date(pinAntigo.expiraEm) < new Date()) pinAntigo = null;
    if (!velhas.length && !pinAntigo) {
      conferenciaFalsa(senha);
      return { ok: false, motivo: "ERRADA" };
    }
  }

  const reserva = await pinMembro.reservarTentativa(pool, id, CANAL, LIMITE_FALHAS);
  if (reserva.bloqueado) {
    conferenciaFalsa(senha);
    return { ok: false, motivo: "BLOQUEADA", falhas: reserva.falhas };
  }
  const errada = () => ({ ok: false, motivo: "ERRADA", bloqueadaAgora: !!reserva.bloqueadaAgora, falhas: reserva.falhas });

  if (registro) {
    const vencida = registro.provisoria && registro.expiraEm && new Date(registro.expiraEm) < new Date();
    if (vencida) { conferenciaFalsa(senha); return errada(); }
    if (!verificarSenha(registro.provisoria ? formaDaProvisoria(senha) : senha, id, registro.hash)) return errada();
    await pinMembro.limparTentativas(pool, id, CANAL);
    if (registro.provisoria) return passagem ? { ok: true, criarSenha: "PROVISORIA" } : { ok: false, motivo: "PROVISORIA" };
    return { ok: true };
  }

  // a passagem: a senha velha do cargo (qualquer linha) ou o PIN de 4 números
  if (velhas.some((h) => auth.verificarSenha(senha, h))) {
    await pinMembro.limparTentativas(pool, id, CANAL);
    if (regraDaSenha(senha, { matricula: id, nascimento: await lerNascimento(pool, id) })) return { ok: true, criarSenha: "FRACA" };
    await gravarSenha(pool, id, senha);
    return { ok: true, migrada: true };
  }
  if (pinAntigo && pinMembro.formatoPinValido(senha) && pinMembro.verificarPin(senha, id, pinAntigo.pinHash)) {
    await pinMembro.limparTentativas(pool, id, CANAL);
    return { ok: true, criarSenha: "PIN" };
  }
  if (!velhas.length) conferenciaFalsa(senha);
  return errada();
}

module.exports = {
  TAMANHO_MINIMO, TAMANHO_MAXIMO, LIMITE_FALHAS, VALIDADE_PROVISORIA_DIAS, CANAL,
  regraDaSenha, hashSenha, verificarSenha, conferenciaFalsa, gerarProvisoria, formaDaProvisoria,
  lerSenha, gravarSenha, lerNascimento, conferir, temCargo, ehAProvisoria
};
