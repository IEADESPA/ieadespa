// shared/aparelhoLembrado.js (login novo, issue #120, 03/12/2026) — o APARELHO LEMBRADO: abrir o sistema sem digitar a senha de novo.
//
// Decisão do responsável (03/12/2026): o aparelho fica lembrado (não pede a senha a cada abertura); "Sair" e o encerrar sessões continuam valendo. Na Geral,
// abrir o aparelho lembrado também não pede a digital: ela vem ao entrar com a senha e nos atos de dinheiro grande (a confirmação reforçada).
//
// Como: a sessão de 12 h (o token) não muda. Quem entra com "Lembrar este aparelho" recebe um cookie que o JavaScript da página NÃO lê (HttpOnly), que só
// viaja por HTTPS (Secure), nunca vai num pedido que nasce em outro site (SameSite=Strict) e só vai para /api/auth. Ele leva o id da sessão (a mesma linha de
// SessoesAtivas) e um segredo de 32 bytes; no banco fica só o SHA-256 do segredo. A rota auth/renovar troca o cookie por um token novo de 12 h (com a pessoa
// relida do banco: cargo, suspensão, saída do rol) e por um segredo NOVO (rotação): o anterior ainda vale 1 minuto (duas abas abertas juntas); usado depois
// disso (ou um segredo mais velho), é cópia — o aparelho e a sessão são encerrados, com a trilha. 30 dias sem uso, o aparelho é esquecido.
//
// Encerrar a sessão (sair, "Minhas sessões", troca de senha, cargo alterado, saída do rol: auth.encerrarSessao / revogarSessoesDoMembro) encerra o aparelho
// junto, porque a linha é a mesma.
const crypto = require("crypto");
const { sql } = require("./db");
const auth = require("./auth");

const NOME_COOKIE = "ieadespa_aparelho";
const CAMINHO_COOKIE = "/api/auth";
const VALIDADE_DIAS = 30;
const CARENCIA_SEGUNDOS = 60;
const FORMA_GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORMA_SEGREDO = /^[A-Za-z0-9_-]{43}$/;

const novoSegredo = () => crypto.randomBytes(32).toString("base64url");
const hashDoSegredo = (segredo) => crypto.createHash("sha256").update(String(segredo)).digest();
const iguais = (a, b) => Buffer.isBuffer(a) && Buffer.isBuffer(b) && a.length === b.length && crypto.timingSafeEqual(a, b);
// O driver devolve VARBINARY como Buffer; a conferência só aceita Buffer de 32 bytes.
const comoBuffer = (v) => (Buffer.isBuffer(v) ? v : v instanceof Uint8Array ? Buffer.from(v) : null);

const atributos = (maxAge) => `Path=${CAMINHO_COOKIE}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
const cookieDoAparelho = (sid, segredo) => `${NOME_COOKIE}=${sid}.${segredo}; ${atributos(VALIDADE_DIAS * 24 * 60 * 60)}`;
const cookieApagado = () => `${NOME_COOKIE}=; ${atributos(0)}`;

// { sid, segredo } do cabeçalho Cookie, ou null se não há o cookie ou ele não tem a forma certa.
function lerCookie(req) {
  const bruto = req && req.headers ? (req.headers.cookie || req.headers.Cookie) : null;
  if (typeof bruto !== "string" || !bruto) return null;
  for (const parte of bruto.split(";")) {
    const i = parte.indexOf("=");
    if (i < 0 || parte.slice(0, i).trim() !== NOME_COOKIE) continue;
    const valor = parte.slice(i + 1).trim();
    const ponto = valor.indexOf(".");
    if (ponto < 0) return null;
    const sid = valor.slice(0, ponto);
    const segredo = valor.slice(ponto + 1);
    return FORMA_GUID.test(sid) && FORMA_SEGREDO.test(segredo) ? { sid: sid.toLowerCase(), segredo } : null;
  }
  return null;
}

// Marca a sessão recém-criada como lembrada. Devolve o cabeçalho Set-Cookie, ou null se a sessão já não está aberta. `comChave`: a entrada passou pela
// chave do aparelho (a Geral, migração 502); o renovar de quem é da Geral hoje exige isso.
async function lembrar(pool, sid, { comChave = false } = {}) {
  const segredo = novoSegredo();
  const r = await pool.request().input("sid", sql.UniqueIdentifier, sid).input("h", sql.VarBinary(32), hashDoSegredo(segredo)).input("chave", sql.Bit, comChave === true).query(`
    UPDATE SessoesAtivas SET AparelhoHash = @h, AparelhoAnteriorHash = NULL, AparelhoAnteriorAte = NULL, LembrarAte = DATEADD(DAY, ${VALIDADE_DIAS}, SYSUTCDATETIME()),
           LembradoComChave = @chave
    OUTPUT 1 AS n
    WHERE SessaoId = @sid AND Encerrada = 0`);
  return (r.recordset || []).length ? cookieDoAparelho(sid, segredo) : null;
}

// Confere o cookie. Devolve { ok: true, membroId, sid, cookie, comChave } (cookie = o Set-Cookie do segredo novo, ou null quando não troca), { ok: false } ou
// { ok: false, roubo: true, membroId, segredo: "ANTERIOR" | "DESCONHECIDO" } (o segredo anterior depois do minuto, ou um que a sessão não tem mais: o cookie
// foi copiado; o aparelho e a sessão foram encerrados).
async function renovar(pool, lido) {
  if (!lido || !lido.sid || !lido.segredo) return { ok: false };
  const l = (await pool.request().input("sid", sql.UniqueIdentifier, lido.sid).query(`
    SELECT MembroId, Encerrada, AparelhoHash, AparelhoAnteriorHash, AparelhoAnteriorAte, LembrarAte, LembradoComChave
    FROM SessoesAtivas WHERE SessaoId = @sid`)).recordset[0];
  if (!l || l.Encerrada === true || l.Encerrada === 1 || !l.LembrarAte || new Date(l.LembrarAte) <= new Date()) return { ok: false };
  const comChave = l.LembradoComChave === true || l.LembradoComChave === 1;
  const atual = comoBuffer(l.AparelhoHash);
  if (!atual) return { ok: false };
  const h = hashDoSegredo(lido.segredo);

  if (iguais(h, atual)) {
    // Dentro do minuto da última troca, não troca de novo: o segredo anterior continua valendo o minuto inteiro (com duas trocas seguidas, uma aba atrasada
    // com o segredo de duas trocas atrás pareceria "cookie copiado" e derrubaria a sessão; reconferência do login, m3). A condição vai também no UPDATE: duas
    // abas juntas respeitam o mesmo minuto.
    if (l.AparelhoAnteriorAte && new Date(l.AparelhoAnteriorAte) > new Date()) return { ok: true, membroId: l.MembroId, sid: lido.sid, cookie: null, comChave };
    const novo = novoSegredo();
    const u = await pool.request().input("sid", sql.UniqueIdentifier, lido.sid).input("atual", sql.VarBinary(32), h).input("novo", sql.VarBinary(32), hashDoSegredo(novo))
      .query(`
        UPDATE SessoesAtivas SET AparelhoAnteriorHash = AparelhoHash, AparelhoAnteriorAte = DATEADD(SECOND, ${CARENCIA_SEGUNDOS}, SYSUTCDATETIME()),
               AparelhoHash = @novo, LembrarAte = DATEADD(DAY, ${VALIDADE_DIAS}, SYSUTCDATETIME())
        OUTPUT 1 AS n
        WHERE SessaoId = @sid AND AparelhoHash = @atual AND Encerrada = 0 AND (AparelhoAnteriorAte IS NULL OR AparelhoAnteriorAte <= SYSUTCDATETIME())`);
    // a outra aba trocou primeiro: este segredo virou o anterior (vale 1 minuto) e o navegador já tem o novo
    return { ok: true, membroId: l.MembroId, sid: lido.sid, cookie: (u.recordset || []).length ? cookieDoAparelho(lido.sid, novo) : null, comChave };
  }
  const anterior = comoBuffer(l.AparelhoAnteriorHash);
  const ehAnterior = !!anterior && iguais(h, anterior);
  if (ehAnterior && l.AparelhoAnteriorAte && new Date(l.AparelhoAnteriorAte) > new Date()) return { ok: true, membroId: l.MembroId, sid: lido.sid, cookie: null, comChave };
  // Um segredo com a forma certa, para esta sessão lembrada e viva, que não é o de hoje nem o anterior dentro do minuto: o cookie foi copiado (quem copiou
  // renovou e o segredo mudou; o anterior depois do minuto, ou um mais velho, se quem copiou renovou mais de uma vez). O aparelho e a sessão se encerram:
  // quem copiou perde a sessão, e o dono entra de novo com a senha. Atenção: qualquer um que saiba o id da sessão monta um segredo com a forma certa e
  // encerra o aparelho (só isso: não entra). O risco é baixo, porque o id é um GUID que só o dono vê (Minhas sessões e o próprio token); por isso a trilha
  // diz "ANTERIOR" (cópia certa) ou "DESCONHECIDO" (cópia renovada mais de uma vez, ou um segredo inventado).
  await pool.request().input("sid", sql.UniqueIdentifier, lido.sid)
    .query(`UPDATE SessoesAtivas SET Encerrada = 1, EncerradaEm = SYSUTCDATETIME() WHERE SessaoId = @sid AND Encerrada = 0`);
  auth.marcarRevogadas([lido.sid]);
  return { ok: false, roubo: true, membroId: l.MembroId, segredo: ehAnterior ? "ANTERIOR" : "DESCONHECIDO" };
}

// "Sair" no aparelho lembrado: encerra a sessão do cookie, mas só com o segredo certo (o id sozinho não derruba a sessão de ninguém).
async function esquecer(pool, lido) {
  if (!lido || !lido.sid || !lido.segredo) return false;
  const r = await pool.request().input("sid", sql.UniqueIdentifier, lido.sid).input("h", sql.VarBinary(32), hashDoSegredo(lido.segredo))
    .query(`UPDATE SessoesAtivas SET Encerrada = 1, EncerradaEm = SYSUTCDATETIME() WHERE SessaoId = @sid AND AparelhoHash = @h AND Encerrada = 0;
            SELECT @@ROWCOUNT AS n`);
  const n = r.recordset && r.recordset[0] ? r.recordset[0].n : 0;
  if (n > 0) auth.marcarRevogadas([lido.sid]);
  return n > 0;
}

module.exports = { esquecer, NOME_COOKIE, CAMINHO_COOKIE, VALIDADE_DIAS, novoSegredo, hashDoSegredo, cookieDoAparelho, cookieApagado, lerCookie, lembrar, renovar };
