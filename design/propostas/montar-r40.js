// Monta a página da rodada 40 (22/12/2026): as telas novas da issue #196 (o cadastro dos conselhos em Órgãos Centrais, as listas do
// sistema nas Configurações da Geral, o nome e o "Como chegar" da congregação e o nome da área). Parte da página da rodada 39
// (propostas-r39/index.html), que não muda. Uma página por rodada: a nova tem SÓ a 40 (a lista da 39 sai, e a poda leva o código que só
// ela usava). As cascas da Estrutura e do Membros, que a poda da 38 tirou, vêm da página da 37 pelo IMPORTADOR (o mesmo do montar-r37).
// No alto, os links das anteriores. As escolhas: coleção 'escolhas', ids 'r40-*' e 'geral-r40'.
const fs = require('fs'), path = require('path');
const ts = (() => { try { return require('typescript'); } catch { return require(path.join(require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim(), 'typescript')); } })();
const pasta = __dirname;
let html = fs.readFileSync(path.join(pasta, 'propostas-r39', 'index.html'), 'utf8');
const t = (a, b, todos) => { if (!html.includes(a)) throw new Error('não achei: ' + a.slice(0, 90)); html = todos ? html.split(a).join(b) : html.replace(a, () => b); };
const antes = Buffer.byteLength(html);
const FONTES = ['r40-base.js', 'r40-conselhos.js', 'r40-listas.js', 'r40-nomes.js', 'r40-lista.js'];
const ler = f => fs.readFileSync(path.join(pasta, f), 'utf8');
const fontes40 = FONTES.map(ler).join('\n');
const fontesMod3 = fs.readdirSync(pasta).filter(f => /^(r3[234569]|r40)-.*[.]js$/.test(f) || ['r37-endereco.js', 'r37-modelo.js', 'r37-lista-mod3.js'].includes(f)).map(ler).join('\n');

const PAL = /[A-Za-z_$][\w$]*/g, palavras = s => new Set(s.match(PAL) || []);
function declaracoes(js) {
  const sf = ts.createSourceFile('p.js', js, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  return sf.statements.map(s => {
    let nomes = null;
    if (ts.isVariableStatement(s) && s.declarationList.declarations.every(d => ts.isIdentifier(d.name))) nomes = s.declarationList.declarations.map(d => d.name.text);
    else if (ts.isFunctionDeclaration(s) && s.name) nomes = [s.name.text];
    return { nomes, texto: js.slice(s.getStart(), s.getEnd()) };
  });
}
const scriptDe = h => { const i = h.indexOf('<script>') + 8; const js = h.slice(i, h.indexOf('</script>', i)); return js.slice(0, js.indexOf('const $ = id')); };
const base = new Set(declaracoes(scriptDe(html)).flatMap(d => d.nomes || []));
// o IMPORTADOR: o que a 40 usa e a página da 39 não tem mais (e tudo de que isso depende)
const IMPORTAR = ['R36_USU', 'r36Es', 'r35Es', 'R32_USU', 'r32EsCel', 'r28Mais', 'r28Vai', 'r35Num', 'r37Av', 'r37Caixa', 'R37_END', 'R37_SITE_CULTOS', 'r37FichaCab', 'r37EsEnd', 'R35_A2'];
const origem = new Map(); declaracoes(scriptDe(fs.readFileSync(path.join(pasta, 'propostas-r37', 'index.html'), 'utf8'))).forEach(d => (d.nomes || []).forEach(n => origem.set(n, d)));
const importados = [], vistos = new Set();
function trazer(n) {
  if (base.has(n) || vistos.has(n)) return;
  const d = origem.get(n); if (!d) throw new Error('o importador não achou: ' + n);
  d.nomes.forEach(x => vistos.add(x));
  palavras(d.texto).forEach(w => { if (!base.has(w) && !vistos.has(w) && origem.has(w)) trazer(w); });
  importados.push(d.texto);
}
IMPORTAR.forEach(trazer);
const blocoImportado = `/* ===== peças das rodadas 27 a 37 que a 40 usa (trazidas da página da 37 pelo importador do montar-r40) ===== */\n${importados.join('\n')}\n`;
vistos.forEach(n => base.add(n));
console.log('importador:', importados.length, 'declarações ·', (Buffer.byteLength(blocoImportado) / 1024).toFixed(0), 'KB');
const nomes40 = declaracoes(fontes40).flatMap(d => d.nomes || []);
const repetidos = nomes40.filter(n => base.has(n));
if (repetidos.length) throw new Error('nome da 40 que já existe: ' + repetidos.join(', '));
// o que a 40 usa e nem a base nem o importador têm: avisa, para pôr no IMPORTAR
const usa = [...palavras(fontes40)].filter(w => /^(r\d|R\d|m\d|PERFIS|NIV|VE|FIN|ICO)/.test(w) && w.length > 3 && !base.has(w) && !nomes40.includes(w));
if (usa.length) throw new Error('a 40 usa e a base não tem: ' + usa.join(', '));

// 1. as telas da 40 NO LUGAR da lista da 39
t('TELAS.unshift(...TELAS_R39.map(t => Object.assign({}, t, { rodada: 39 })));', blocoImportado + fontes40);
// 2. a rodada atual e o grupo: só a 40
{ const i = html.indexOf('const RODADA_ATUAL = 39;'), j = html.indexOf('\n', html.indexOf('const GRUPOS_TELAS = ', i)); if (i < 0) throw new Error('não achei a rodada atual');
  html = html.slice(0, i) + 'const RODADA_ATUAL = 40;\nconst GRUPOS_TELAS = [[40, "Rodada 40: os conselhos, as listas do sistema e o nome da congregação e da área (para escolher agora)"]];' + html.slice(j); }
t('${EXPLICA_R39}', '${EXPLICA_R40}');
t("'propostas-explica-r39'", "'propostas-explica-r40'", true);
t("'propostas-r39-antigas'", "'propostas-r40-antigas'", true);
t('(GRUPOS_TELAS só com a 39)', '(GRUPOS_TELAS só com a 40)');
// 3. ao abrir, a tela lembrada só vale se for da rodada atual (a chave 'propostas-r15' não muda)
t('if (i >= 0 && TELAS[i].rodada === 39)', 'if (i >= 0 && TELAS[i].rodada === 40)');
t("'geral-r39'", "'geral-r40'", true);
t("escolhas/geral-r39'", "escolhas/geral-r40'", true);
// 4. o HTML em volta
t('<title>Propostas de tela · rodada 39</title>', '<title>Propostas de tela · rodada 40</title>');
t('IEADESPA · FASE 10 · rodada 39', 'IEADESPA · FASE 10 · rodada 40');
t('Observação geral sobre a rodada 39', 'Observação geral sobre a rodada 40');
{ const r36 = '<a class="aprovados-btn" href="https://claude.ai/artifact/RgQiUpFB6AEubHQNe1z1qu"';
  t(r36, '<a class="aprovados-btn" href="https://claude.ai/artifact/QATskpEMduY8so4Gm1vyQv" target="_blank" rel="noopener"><span class="aprovados-tit">Rodada 39 (departamentos)</span><span class="aprovados-n">abre em outra aba</span><svg class="aprovados-ext" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg></a>\n    ' + r36); }
t('Esta página tem só a rodada 39: cada rodada ganha a sua página. A rodada 38, a rodada 37, a rodada 36, a rodada 35, a rodada 34, a rodada 33, a rodada 32, a rodada 31, as rodadas 19 a 30 e as rodadas 2 a 18 ficam nas dez páginas acima, com as escolhas e as observações guardadas como estavam.',
  'Esta página tem só a rodada 40: cada rodada ganha a sua página. A rodada 39, a rodada 38, a rodada 37, a rodada 36, a rodada 35, a rodada 34, a rodada 33, a rodada 32, a rodada 31, as rodadas 19 a 30 e as rodadas 2 a 18 ficam nas onze páginas acima, com as escolhas e as observações guardadas como estavam.');

// 5. a poda: sai a declaração de topo que ninguém mais usa (nem as telas, nem a página, nem as ferramentas de conferir e de foto)
{
  const ini = html.indexOf('<script>') + 8, fim = html.indexOf('</script>', ini), js = html.slice(ini, fim), corte = js.indexOf('const $ = id');
  const defs = js.slice(0, corte), resto = js.slice(corte);
  const sf = ts.createSourceFile('p.js', defs, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const st = sf.statements.map(s => {
    let nomes = null;
    if (ts.isVariableStatement(s) && s.declarationList.declarations.every(d => ts.isIdentifier(d.name))) nomes = s.declarationList.declarations.map(d => d.name.text);
    else if (ts.isFunctionDeclaration(s) && s.name) nomes = [s.name.text];
    const texto = defs.slice(s.getFullStart(), s.getEnd());
    return { texto, nomes, usa: palavras(texto), vivo: !nomes };
  });
  const dono = new Map(); st.forEach((s, i) => (s.nomes || []).forEach(n => dono.set(n, i)));
  const fila = [];
  const marca = n => { const i = dono.get(n); if (i !== undefined && !st[i].vivo) { st[i].vivo = true; fila.push(i); } };
  ['TELAS', 'P', 'comBarraDoCelular', 'ehCel'].forEach(marca);
  palavras(resto).forEach(marca);
  st.forEach((s, i) => { if (!s.nomes) fila.push(i); });
  while (fila.length) { const i = fila.pop(); st[i].usa.forEach(marca); }
  const fora = st.filter(s => !s.vivo);
  const novo = st.filter(s => s.vivo).map(s => s.texto).join('') + defs.slice(sf.statements.length ? sf.statements[sf.statements.length - 1].getEnd() : 0);
  html = html.slice(0, ini) + novo + resto + html.slice(fim);
  console.log('poda: saíram', fora.length, 'declarações de', st.length, '·', (fora.reduce((a, s) => a + Buffer.byteLength(s.texto), 0) / 1024).toFixed(0), 'KB');
}

// 6. a procura obrigatória das palavras que não existem na Igreja: a lista antiga na página toda, menos o código do Módulo 3 que sobrou
const procura = (texto, rx, pula) => { const L = []; let m; rx.lastIndex = 0; while ((m = rx.exec(texto))) { if (pula && pula(m, texto)) continue; L.push(texto.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\n/g, ' ')); } return L; };
const semMod3 = (fontesMod3 + '\n' + blocoImportado).split('\n').reduce((s, linha) => (linha.trim().length > 20 ? s.split(linha).join('') : s), html);
const achou = procura(semMod3, /culto|ceia|malote|cofre|segunda-feira|domingo à noite|lacre/gi, (m, s) => /^culto$/i.test(m[0]) && /oferta de $/i.test(s.slice(m.index - 10, m.index)));
// nos fontes da 40, a lista do Módulo 3 (libera "culto"; barra o vocabulário do Regimento)
const achou40 = procura(fontes40, /(?<!santa )ceia|malote|cofre|segunda-feira|domingo à noite|lacre|extens[ãa]o da tenda|\bparecer\b|quadrante|regi[ãa]o|distrito(?! sede)|\bPIN\b/gi);
console.log('palavras proibidas na página (fora do Módulo 3):', achou.length, '· nos fontes da 40:', achou40.length);
achou.concat(achou40).slice(0, 30).forEach(x => console.log('   SOBROU:', x));
if (achou.length || achou40.length) process.exitCode = 1;
// 7. nada da lista da 39 pode sobrar na página
const sobra39 = ['TELAS_R39', 'geral-r39', 'EXPLICA_R39', 'R39_EX_', 'PERFIS39_', 'r39Painel', 'r39Relatorio', 'r39Cons', 'r39Campos'].filter(s => html.includes(s));
console.log('sobrou da 39:', sobra39.length ? sobra39.join(', ') : 'nada');
if (sobra39.length) process.exitCode = 1;
fs.mkdirSync(path.join(pasta, 'propostas-r40'), { recursive: true });
fs.writeFileSync(path.join(pasta, 'propostas-r40', 'index.html'), html);
fs.copyFileSync(path.join(pasta, '..', '..', 'site', 'public', 'logo.png'), path.join(pasta, 'propostas-r40', 'logo.png'));
console.log('fontes da 40:', FONTES.join(', '));
console.log('página:', (antes / 1024).toFixed(0), 'KB antes →', (Buffer.byteLength(html) / 1024).toFixed(0), 'KB (', Buffer.byteLength(html), 'bytes)');
