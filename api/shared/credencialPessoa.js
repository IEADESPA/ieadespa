// shared/credencialPessoa.js — "confirmar a credencial da pessoa" (FASE 10, módulo 3, F4; a resposta dele de 03/12/2026).
//
// O aceite e a assinatura do termo de posse se confirmam SÓ com a senha da pessoa: nada de código por e-mail. Esta é a ÚNICA função que confere essa
// senha. HOJE ela confere o que a pessoa já usa para entrar: o PIN de 4 números do membro (MembroPins, shared/pinMembro.js) ou a senha da liderança
// (Lideranca.SenhaHash, a mesma do LoginSecretaria). Quando o login mudar para a senha própria (uma issue separada, de outra frente), só esta função muda.
//
// As tentativas contam junto com as da entrada (AcessoTentativas, o mesmo canal e o mesmo limite): a tela de assinar não vira um caminho para adivinhar
// o PIN. A tentativa é reservada ANTES de conferir (chutes simultâneos não passam do limite) e só o acerto limpa a conta. O PIN provisório, que a
// secretaria gerou e conhece, não assina.
//
// Devolve { ok: true, via: "PIN" | "SENHA" } ou { ok: false, motivo: "ERRADA" | "BLOQUEADA" | "PROVISORIO" | "SEM_CREDENCIAL" }.
const { sql } = require("./db");
const auth = require("./auth");
const pinMembro = require("./pinMembro");

const MENSAGENS = {
  ERRADA: "Senha incorreta. Confira e digite de novo.",
  BLOQUEADA: "Muitas tentativas erradas. Espere um pouco e tente de novo.",
  PROVISORIO: "O PIN provisório não assina. Crie o seu PIN e depois assine.",
  SEM_CREDENCIAL: "Ainda não há uma senha para assinar. Crie o seu PIN e depois assine."
};

async function confirmarCredencial(pool, membroId, senha) {
  const id = Number(membroId);
  if (!Number.isInteger(id) || id <= 0 || typeof senha !== "string" || senha.length < 1 || senha.length > 200) return { ok: false, motivo: "ERRADA" };

  if (pinMembro.formatoPinValido(senha)) {
    const registro = await pinMembro.lerPin(pool, id);
    if (registro && registro.provisorio) return { ok: false, motivo: "PROVISORIO" };
    if (registro) {
      const reserva = await pinMembro.reservarTentativa(pool, id, "PIN");
      if (reserva.bloqueado) return { ok: false, motivo: "BLOQUEADA" };
      if (!pinMembro.verificarPin(senha, id, registro.pinHash)) return { ok: false, motivo: "ERRADA" };
      await pinMembro.limparTentativas(pool, id, "PIN");
      return { ok: true, via: "PIN" };
    }
  }

  const linhas = (await pool.request().input("m", sql.Int, id)
    .query(`SELECT l.SenhaHash FROM Lideranca l WHERE l.MembroId = @m AND l.SenhaHash IS NOT NULL`)).recordset
    .filter((l) => l.SenhaHash);
  if (!linhas.length) {
    pinMembro.conferenciaFalsa(senha);                       // o mesmo tempo de uma conferência de verdade
    return { ok: false, motivo: "SEM_CREDENCIAL" };
  }
  const reserva = await pinMembro.reservarTentativa(pool, id, "SENHA", pinMembro.LIMITE_FALHAS_SENHA);
  if (reserva.bloqueado) return { ok: false, motivo: "BLOQUEADA" };
  if (!linhas.some((l) => auth.verificarSenha(senha, l.SenhaHash))) return { ok: false, motivo: "ERRADA" };
  await pinMembro.limparTentativas(pool, id, "SENHA");
  return { ok: true, via: "SENHA" };
}

// A resposta HTTP de uma recusa: a senha errada é 422 (não 401: a sessão continua valendo); o bloqueio é 429.
const respostaDaRecusa = (motivo) => ({ status: motivo === "BLOQUEADA" ? 429 : 422, body: { sucesso: false, motivo, mensagem: MENSAGENS[motivo] || MENSAGENS.ERRADA } });

module.exports = { confirmarCredencial, respostaDaRecusa, MENSAGENS };
