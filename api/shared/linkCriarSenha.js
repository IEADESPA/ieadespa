// shared/linkCriarSenha.js (login novo, issue #120; decisão do Presidente de 04/12/2026) — o LINK de criar a senha que vai para o e-mail da ficha quando a
// pessoa RECEBE um cargo (shared/cargoRecebido.js; migração 505).
//
// O link é `<endereço do aplicativo>/#criar-senha=<segredo>`: o segredo vai depois do "#", que o navegador nunca manda ao servidor (não fica em registro de
// acesso nem no Referer). A página lê o segredo e o manda em auth/link-senha, que devolve o bilhete de "crie a sua senha" (5 minutos), nunca a sessão; a
// senha é criada em auth/criar-senha, que GASTA o link na mesma transação em que grava a senha. Assim o leitor de e-mail que abre os links para conferir não
// gasta o link de ninguém, e o link vale uma vez só.
//   - o segredo: 32 bytes aleatórios (base64url, 43 letras); no banco, só o SHA-256 dele (um segredo longo e aleatório não precisa de hash lento);
//   - 24 horas; cai quando sai outro link para a mesma pessoa, quando o cargo sai e quando a pessoa cria a senha por outro caminho;
//   - o endereço do aplicativo vem da origem do pedido de quem deu o cargo só quando ela é um endereço NOSSO (a produção, a homologação, o computador de
//     teste); qualquer outro (até outro site do Azure) cai no da produção: o link nunca aponta para fora.
const crypto = require("crypto");
const { sql } = require("./db");

const VALIDADE_HORAS = 24;
const FORMATO = /^[A-Za-z0-9_-]{43}$/;
const PRODUCAO = "https://app.ieadespa.org.br";
const ENDERECOS_DO_APP = [
  /^https:\/\/app\.ieadespa\.org\.br$/,
  /^https:\/\/white-grass-048208e0f(-\d+)?\.(eastus2\.)?6\.azurestaticapps\.net$/,   // a homologação (o Static Web App e os ambientes de prévia dele)
  /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/
];

const hashDoSegredo = (segredo) => crypto.createHash("sha256").update(String(segredo)).digest("hex");
const formatoValido = (segredo) => typeof segredo === "string" && FORMATO.test(segredo);

function baseDoLink(req) {
  const h = (req && req.headers) || {};
  const origem = typeof h.origin === "string" ? h.origin : typeof h.Origin === "string" ? h.Origin : "";
  if (origem && ENDERECOS_DO_APP.some((re) => re.test(origem))) return origem;
  return String(process.env.APP_BASE_URL || PRODUCAO).replace(/\/+$/, "");
}
const enderecoDoLink = (base, segredo) => `${base}/#criar-senha=${segredo}`;

const CANCELAR_PENDENTES = `UPDATE LinksCriarSenha SET CanceladoEm = SYSUTCDATETIME()
  WHERE MembroId = @m AND UsadoEm IS NULL AND CanceladoEm IS NULL`;

// Um link novo para a pessoa (os pendentes dela caem na mesma consulta). Devolve { linkId, segredo } — o segredo só para o e-mail, nunca para o banco.
async function criar(executor, membroId, { motivo, porMembroId = null }) {
  const segredo = crypto.randomBytes(32).toString("base64url");
  const r = await executor.request().input("m", sql.Int, membroId).input("h", sql.Char(64), hashDoSegredo(segredo)).input("horas", sql.Int, VALIDADE_HORAS)
    .input("motivo", sql.NVarChar(30), String(motivo || "").slice(0, 30)).input("por", sql.Int, porMembroId)
    .query(`SET XACT_ABORT ON;
            BEGIN TRAN;
            ${CANCELAR_PENDENTES};
            INSERT INTO LinksCriarSenha (MembroId, SegredoHash, Motivo, CriadoPor, ExpiraEm) OUTPUT INSERTED.LinkId
            VALUES (@m, @h, @motivo, @por, DATEADD(HOUR, @horas, SYSUTCDATETIME()));
            COMMIT;`);
  return { linkId: r.recordset && r.recordset[0] ? r.recordset[0].LinkId : null, segredo };
}

async function cancelarPendentes(executor, membroId) {
  await executor.request().input("m", sql.Int, membroId).query(CANCELAR_PENDENTES);
}

// O link que vale agora (não usado, não cancelado, dentro das 24 horas): { linkId, membroId } ou null. O formato errado nem chega ao banco.
async function ler(executor, segredo) {
  if (!formatoValido(segredo)) return null;
  const l = (await executor.request().input("h", sql.Char(64), hashDoSegredo(segredo)).query(`SELECT LinkId, MembroId FROM LinksCriarSenha
    WHERE SegredoHash = @h AND UsadoEm IS NULL AND CanceladoEm IS NULL AND ExpiraEm > SYSUTCDATETIME()`)).recordset[0];
  return l ? { linkId: Number(l.LinkId), membroId: Number(l.MembroId) } : null;
}

// Gasta o link (uma vez só: a condição está no próprio UPDATE; dois pedidos juntos, só um gasta). true se gastou agora.
async function consumir(executor, linkId, membroId) {
  const r = await executor.request().input("id", sql.Int, linkId).input("m", sql.Int, membroId).query(`UPDATE LinksCriarSenha SET UsadoEm = SYSUTCDATETIME()
    OUTPUT INSERTED.LinkId
    WHERE LinkId = @id AND MembroId = @m AND UsadoEm IS NULL AND CanceladoEm IS NULL AND ExpiraEm > SYSUTCDATETIME()`);
  return !!(r.recordset && r.recordset.length);
}

module.exports = { VALIDADE_HORAS, PRODUCAO, CANCELAR_PENDENTES, hashDoSegredo, formatoValido, baseDoLink, enderecoDoLink, criar, cancelarPendentes, ler, consumir };
