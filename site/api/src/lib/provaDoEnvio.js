const crypto = require("crypto");

/*
 * O BILHETE DO ENVIO do "Quero me cadastrar" (#338, 30/12/2026).
 *
 * Cada abertura do formulário recebe um bilhete assinado por este servidor. Ele traz o identificador do envio: um bilhete é um cadastro só (repetido,
 * o sistema devolve o mesmo resultado sem gravar de novo). Enquanto a pessoa preenche, o aparelho dela faz uma conta pequena
 * (public/cadastro-conta.js), sem ninguém ver nem tocar em nada. Nada sai do site: nenhum serviço de fora, nenhum dado da pessoa, nada guardado no
 * aparelho. Quem tem um celular que não faz a conta também envia: o cadastro chega à secretaria com a marca "conferir com atenção".
 *
 * O bilhete: <identificador>.<hora em que saiu, base 36>.<selo>. O selo leva o ambiente (o da prévia não vale na produção).
 */
const IDADE_MIN_MS = 5000;
const ESPERA_MS = 6000; // o que a página espera: um pouco mais do que se exige aqui
const VALIDADE_MS = 2 * 60 * 60 * 1000;
const PARTES = 16;
const BITS = 13; // 16 partes de 13 bits: perto de 130 mil voltas, menos de 2 segundos num celular simples

const FORMATO = /^([0-9a-f]{32})\.([0-9a-z]{8,9})\.([0-9a-f]{32})$/;

function selar(id, em, alvo) {
  const chave = crypto.createHmac("sha256", String(process.env.CHAVE_SITE_SISTEMA).trim()).update("bilhete-do-cadastro").digest();
  return crypto.createHmac("sha256", chave).update(`${alvo}.${id}.${em}`).digest("hex").slice(0, 32);
}

/** O bilhete novo e o que a página precisa para a conta. */
function emitir(alvo, agora = Date.now()) {
  const id = crypto.randomBytes(16).toString("hex");
  const em = agora.toString(36);
  const selo = selar(id, em, alvo);
  return { texto: `${id}.${em}.${selo}`, selo, partes: PARTES, bits: BITS, esperaMs: ESPERA_MS };
}

function contaCerta(selo, conta) {
  if (!Array.isArray(conta) || conta.length !== PARTES) return false;
  return conta.every((n, i) => Number.isInteger(n) && n >= 0 && n <= 0xffffffff
    && crypto.createHash("sha256").update(`${selo}:${i}:${n}`).digest().readUInt32BE(0) >>> (32 - BITS) === 0);
}

/** { ok: false } (a página pede outro bilhete) ou { ok: true, envioId, semConta }. */
function conferir({ bilhete, conta, alvo }, agora = Date.now()) {
  const m = typeof bilhete === "string" ? FORMATO.exec(bilhete) : null;
  if (!m) return { ok: false };
  const [, id, em, selo] = m;
  if (!crypto.timingSafeEqual(Buffer.from(selo), Buffer.from(selar(id, em, alvo)))) return { ok: false };
  const idade = agora - parseInt(em, 36);
  if (idade < IDADE_MIN_MS || idade > VALIDADE_MS) return { ok: false };
  if (conta === undefined || conta === null) return { ok: true, envioId: id, semConta: true };
  return contaCerta(selo, conta) ? { ok: true, envioId: id, semConta: false } : { ok: false };
}

module.exports = { emitir, conferir, IDADE_MIN_MS, VALIDADE_MS };
