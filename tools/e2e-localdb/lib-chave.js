// lib-chave.js — uma chave de aparelho de mentira (WebAuthn, ES256, sem atestado) para os roteiros cadastrarem uma chave e confirmarem um ato
// com ela pela porta de verdade: o desafio e a resposta assinada (chaves-acesso). A chave privada nasce e morre no processo do roteiro.
const crypto = require("crypto");

const ORIGEM = "http://localhost:4280";
const b64 = (b) => Buffer.from(b).toString("base64url");
const sha = (b) => crypto.createHash("sha256").update(b).digest();
// o mínimo de CBOR que a resposta usa: inteiro, bytes, texto e mapa
function cbor(v) {
  const cabeca = (tipo, n) => (n < 24 ? Buffer.from([(tipo << 5) | n]) : n < 256 ? Buffer.from([(tipo << 5) | 24, n]) : Buffer.from([(tipo << 5) | 25, n >> 8, n & 255]));
  if (typeof v === "number") return v >= 0 ? cabeca(0, v) : cabeca(1, -1 - v);
  if (typeof v === "string") return Buffer.concat([cabeca(3, Buffer.byteLength(v)), Buffer.from(v)]);
  if (Buffer.isBuffer(v)) return Buffer.concat([cabeca(2, v.length), v]);
  return Buffer.concat([cabeca(5, v.size), ...[...v].flatMap(([k, x]) => [cbor(k), cbor(x)])]);
}

function novaChave() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const id = crypto.randomBytes(16);
  let contador = 0;
  const PRESENTE_E_CONFERIDO = 0x05, COM_A_CHAVE = 0x40;
  const dados = (sinais, resto = Buffer.alloc(0)) => { const c = Buffer.alloc(4); c.writeUInt32BE(contador); return Buffer.concat([sha("localhost"), Buffer.from([sinais]), c, resto]); };
  const cliente = (type, challenge) => Buffer.from(JSON.stringify({ type, challenge, origin: ORIGEM, crossOrigin: false }));
  const resposta = (response) => ({ id: b64(id), rawId: b64(id), type: "public-key", clientExtensionResults: {}, response });
  return {
    cadastrar(opcoes) {
      const cose = cbor(new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, "base64url")], [-3, Buffer.from(jwk.y, "base64url")]]));
      const authData = dados(PRESENTE_E_CONFERIDO | COM_A_CHAVE, Buffer.concat([Buffer.alloc(16), Buffer.from([0, id.length]), id, cose]));
      return resposta({ clientDataJSON: b64(cliente("webauthn.create", opcoes.challenge)), transports: ["internal"],
        attestationObject: b64(cbor(new Map([["fmt", "none"], ["attStmt", new Map()], ["authData", authData]]))) });
    },
    usar(opcoes) {
      contador += 1;
      const authData = dados(PRESENTE_E_CONFERIDO), c = cliente("webauthn.get", opcoes.challenge);
      return resposta({ clientDataJSON: b64(c), authenticatorData: b64(authData), signature: b64(crypto.sign("sha256", Buffer.concat([authData, sha(c)]), privateKey)) });
    }
  };
}

module.exports = { novaChave, ORIGEM };
