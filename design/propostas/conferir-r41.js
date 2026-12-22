// O conferir.js de sempre para a página da rodada 41 (22/12/2026; uma página por rodada: só a 41): a sintaxe, cada desenho
// (só no claro, cada nível e os dois aparelhos), undefined/NaN/[object Object]/${ esquecido, caixas <div> e <span> desiguais,
// emojis e as palavras que não existem na Igreja: nas telas da Estrutura (mod3), a lista do Módulo 3, que libera "culto"; nas
// outras (Membros, a entrada, o Financeiro), a lista antiga, sem "culto" nem "ceia". Na 37, dentro dos DESENHOS, também não
// pode sobrar o PIN (desde 03/12/2026 ninguém entra nem assina com PIN: é a senha própria, #120).
const fs = require('fs'), path = require('path');
const arq = process.argv[2] || 'propostas-r41/index.html';
const h = fs.readFileSync(path.join(__dirname, arq), 'utf8');
const ini = h.indexOf('<script>') + 8, js = h.slice(ini, h.indexOf('</script>', ini));
new Function(js);
const { TELAS, P } = new Function(js.slice(0, js.indexOf('const $ = id')) + '; return { TELAS, P };')();
const PROIB_MOD3 = /(?<!santa )ceia(?!s? (?:locais|local|gerais|geral))|malote|cofre|segunda-feira|domingo à noite|lacre|extens[ãa]o da tenda|extens[õo]es|\bparecer\b|comiss[ãa]o de miss[õo]es|quadrante|regi[ãa]o|regi[õo]es|distrito(?! sede)|distritos/i;
const PROIB_ANTIGA = /culto|ceia|malote|cofre|segunda-feira|domingo à noite|lacre|extens[ãa]o da tenda|\bparecer\b|quadrante|regi[ãa]o|distrito(?! sede)/i;
const NOVAS = /minist[ée]rio(?!s? do SETA)|\barts?\.\s?\d|artigo|estatuto|regimento/i; // na 41: ele largou a palavra "Ministério" e a prévia do Estatuto não se cita
const PIN = /\bPIN\b/, AVISO = /segunda|duas pessoas/i, EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
let n = 0, ruins = 0; const avisos = new Set();
for (const t of TELAS) for (const o of t.opcoes)
  for (const pf of (t.perfis || [[undefined]]).map(x => x[0]))
    for (const d of (t.disp ? ['notebook', 'celular'] : ['notebook'])) {
      let s;
      try { s = o[2](P('claro'), pf, d); } catch (e) { ruins++; console.log('EXCEÇÃO', t.id, pf, d, e.message); continue; }
      n++;
      const m = s.match(/.{0,50}(undefined|NaN|\[object Object\]|\$\{).{0,50}/);
      if (m) { ruins++; console.log('PROBLEMA', t.id, '|', pf, '|', d, '\n   ', m[0]); }
      const abre = (s.match(/<div\b/g) || []).length, fecha = (s.match(/<\/div>/g) || []).length;
      if (abre !== fecha) { ruins++; console.log('CAIXAS DESIGUAIS', t.id, '|', pf, '|', d, '| abre', abre, 'fecha', fecha); }
      const abreS = (s.match(/<span\b/g) || []).length, fechaS = (s.match(/<\/span>/g) || []).length;
      if (abreS !== fechaS) { ruins++; console.log('SPAN DESIGUAL', t.id, '|', pf, '|', d, '| abre', abreS, 'fecha', fechaS); }
      if (d === 'celular' && !/^\s*<div style="width:390px;height:844px/.test(s)) { ruins++; console.log('CELULAR SEM A BARRA DO TELEFONE', t.id, pf); }
      const txt = s.replace(/<[^>]*>/g, ' ').replace(/oferta de culto/gi, '');
      const pm = txt.match(t.mod3 ? PROIB_MOD3 : PROIB_ANTIGA); if (pm) { ruins++; console.log('PALAVRA PROIBIDA', t.id, pf, d, '·', txt.slice(Math.max(0, pm.index - 40), pm.index + 40)); }
      const nv = txt.match(NOVAS); if (nv) { ruins++; console.log('PALAVRA QUE SAIU', t.id, pf, d, '·', txt.slice(Math.max(0, nv.index - 40), nv.index + 40)); }
      const pn = txt.match(PIN); if (pn) { ruins++; console.log('PIN NO DESENHO', t.id, pf, d, '·', txt.slice(Math.max(0, pn.index - 40), pn.index + 40)); }
      if (EMOJI.test(s)) { ruins++; console.log('EMOJI', t.id, pf, d); }
      const av = txt.match(AVISO); if (av) avisos.add(`${t.id} · ${pf} · ${txt.slice(Math.max(0, av.index - 40), av.index + 30).replace(/\s+/g, ' ')}`);
    }
for (const t of TELAS) {
  const tx = `${t.nome} ${t.decidido} ${t.opcoes.map(o => o[1]).join(' ')} ${(t.perfis || []).map(x => x[1]).join(' ')} ${JSON.stringify(t.explica || {})}`.replace(/<[^>]*>/g, ' ').replace(/oferta de culto/gi, '');
  const tm = tx.match(t.mod3 ? PROIB_MOD3 : PROIB_ANTIGA); if (tm) { ruins++; console.log('PALAVRA PROIBIDA NAS DESCRIÇÕES', t.id, '·', tx.slice(Math.max(0, tm.index - 40), tm.index + 40)); }
}
if (TELAS.some(t => t.rodada !== 41)) { ruins++; console.log('TELA DE OUTRA RODADA NA PÁGINA:', TELAS.filter(t => t.rodada !== 41).map(t => t.id).join(', ')); }
for (const t of TELAS) for (const [k] of t.perfis || []) if (!(t.explica || {})[k]) { ruins++; console.log('SEM EXPLICAÇÃO', t.id, k); }
console.log(arq, '· telas', TELAS.length, '· desenhos conferidos', n, '· com problema', ruins);
if (avisos.size) { console.log('para olhar (segunda/duas pessoas no texto):'); [...avisos].slice(0, 20).forEach(x => console.log('   ', x)); }
