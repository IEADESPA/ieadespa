/*
 * A conta do "Quero me cadastrar" (#338): roda à parte (Web Worker), sem travar a página, enquanto a pessoa preenche o formulário. Para cada parte,
 * procura o número que faz a SHA-256 de "selo:parte:número" começar com os bits zerados que o site pediu (api/src/lib/provaDoEnvio.js confere).
 * A SHA-256 está escrita aqui porque a do navegador é assíncrona, lenta demais para muitas contas pequenas. Um bloco só: o texto tem menos de 56 letras.
 */
const K = new Uint32Array(64);
const INICIO = new Uint32Array(8);
{
  // as constantes da SHA-256: os 32 primeiros bits da parte quebrada das raízes cúbica (K) e quadrada (INICIO) dos primeiros primos
  let n = 0;
  for (let p = 2; n < 64; p++) {
    let primo = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) { primo = false; break; }
    if (!primo) continue;
    if (n < 8) INICIO[n] = (Math.sqrt(p) % 1) * 4294967296;
    K[n++] = (Math.cbrt(p) % 1) * 4294967296;
  }
}
const W = new Uint32Array(64);
const bloco = new Uint8Array(64);

/** Os 32 primeiros bits da SHA-256 das `tam` primeiras letras de `bloco`. */
function comeco(tam) {
  bloco[tam] = 128;
  bloco.fill(0, tam + 1);
  bloco[62] = (tam * 8) >>> 8;
  bloco[63] = (tam * 8) & 255;
  for (let i = 0; i < 16; i++) W[i] = (bloco[i * 4] << 24) | (bloco[i * 4 + 1] << 16) | (bloco[i * 4 + 2] << 8) | bloco[i * 4 + 3];
  for (let i = 16; i < 64; i++) {
    const x = W[i - 15], y = W[i - 2];
    W[i] = W[i - 16] + W[i - 7] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10));
  }
  let a = INICIO[0], b = INICIO[1], c = INICIO[2], d = INICIO[3], e = INICIO[4], f = INICIO[5], g = INICIO[6], h = INICIO[7];
  for (let i = 0; i < 64; i++) {
    const t = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
    const u = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    h = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0;
  }
  return (INICIO[0] + a) >>> 0;
}

self.onmessage = ({ data: { selo, partes, bits } }) => {
  const respostas = [];
  for (let parte = 0; parte < partes; parte++) {
    const prefixo = `${selo}:${parte}:`;
    for (let i = 0; i < prefixo.length; i++) bloco[i] = prefixo.charCodeAt(i);
    for (let n = 0; ; n++) {
      const numero = String(n);
      for (let i = 0; i < numero.length; i++) bloco[prefixo.length + i] = numero.charCodeAt(i);
      if (comeco(prefixo.length + numero.length) >>> (32 - bits) === 0) { respostas.push(n); break; }
    }
  }
  self.postMessage(respostas);
};
