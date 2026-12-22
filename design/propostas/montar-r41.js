// Monta a página da rodada 41 (22/12/2026): refaz a 40 conforme as respostas dele (issue #196). Parte da página da rodada 40
// (propostas-r40/index.html), que não muda. Uma página por rodada: a nova tem SÓ a 41 (a lista da 40 sai, e a poda leva o que só ela
// usava); as peças da 40 que a 41 usa ficam. No alto, os links das anteriores. As escolhas: coleção 'escolhas', ids 'r41-*' e 'geral-r41'.
const fs = require('fs'), path = require('path');
const ts = (() => { try { return require('typescript'); } catch { return require(path.join(require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim(), 'typescript')); } })();
const pasta = __dirname;
let html = fs.readFileSync(path.join(pasta, 'propostas-r40', 'index.html'), 'utf8');
const t = (a, b, todos) => { if (!html.includes(a)) throw new Error('não achei: ' + a.slice(0, 90)); html = todos ? html.split(a).join(b) : html.replace(a, () => b); };
const antes = Buffer.byteLength(html);
const FONTES = ['r41-base.js', 'r41-orgaos.js', 'r41-listas.js', 'r41-lista.js'];
const ler = f => fs.readFileSync(path.join(pasta, f), 'utf8');
const fontes41 = FONTES.map(ler).join('\n');
const fontesMod3 = fs.readdirSync(pasta).filter(f => /^(r3[234569]|r4[01])-.*[.]js$/.test(f) || ['r37-endereco.js', 'r37-modelo.js', 'r37-lista-mod3.js'].includes(f)).map(ler).join('\n');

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
const nomes41 = declaracoes(fontes41).flatMap(d => d.nomes || []);
const repetidos = nomes41.filter(n => base.has(n));
if (repetidos.length) throw new Error('nome da 41 que já existe: ' + repetidos.join(', '));
// o que a 41 usa e a base não tem
const usa = [...palavras(fontes41)].filter(w => /^(r\d|R\d|m\d|PERFIS|NIV|VE|FIN|ICO)/.test(w) && w.length > 3 && !base.has(w) && !nomes41.includes(w));
if (usa.length) throw new Error('a 41 usa e a base não tem: ' + usa.join(', '));

// 1. as telas da 41 NO LUGAR da lista da 40
t('TELAS.unshift(...TELAS_R40.map(t => Object.assign({}, t, { rodada: 40 })));', fontes41);
// 2. a rodada atual e o grupo: só a 41
{ const i = html.indexOf('const RODADA_ATUAL = 40;'), j = html.indexOf('\n', html.indexOf('const GRUPOS_TELAS = ', i)); if (i < 0) throw new Error('não achei a rodada atual');
  html = html.slice(0, i) + 'const RODADA_ATUAL = 41;\nconst GRUPOS_TELAS = [[41, "Rodada 41: os órgãos com tela própria, os departamentos, as equipes e o endereço (para escolher agora)"]];' + html.slice(j); }
t('${EXPLICA_R40}', '${EXPLICA_R41}');
t("'propostas-explica-r40'", "'propostas-explica-r41'", true);
t("'propostas-r40-antigas'", "'propostas-r41-antigas'", true);
t('(GRUPOS_TELAS só com a 40)', '(GRUPOS_TELAS só com a 41)');
// 3. ao abrir, a tela lembrada só vale se for da rodada atual (a chave 'propostas-r15' não muda)
t('if (i >= 0 && TELAS[i].rodada === 40)', 'if (i >= 0 && TELAS[i].rodada === 41)');
t('geral-r40', 'geral-r41', true);
// 4. o HTML em volta
t('<title>Propostas de tela · rodada 40</title>', '<title>Propostas de tela · rodada 41</title>');
// a largura do telefone: sem isto, aberta fora da moldura do claude.ai, a página encolhe para 980 px
t('<title>Propostas de tela · rodada 41</title>', '<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Propostas de tela · rodada 41</title>');
t('IEADESPA · FASE 10 · rodada 40', 'IEADESPA · FASE 10 · rodada 41');
t('Observação geral sobre a rodada 40', 'Observação geral sobre a rodada 41');
{ const r39 = '<a class="aprovados-btn" href="https://claude.ai/artifact/QATskpEMduY8so4Gm1vyQv"', i = html.indexOf(r39), um = html.slice(i, html.indexOf('</a>', i) + 4);
  t(um, um.replace('QATskpEMduY8so4Gm1vyQv', 'S5i39iWEhAUiZN43ihHrDj').replace('Rodada 39 (departamentos)', 'Rodada 40 (as suas respostas)') + '\n    ' + um); }
t('Esta página tem só a rodada 40: cada rodada ganha a sua página. A rodada 39,', 'Esta página tem só a rodada 41: cada rodada ganha a sua página. A rodada 40, a rodada 39,');
t('ficam nas onze páginas acima', 'ficam nas doze páginas acima');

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
// (e os horários dos cultos de Vila Nova e Monte Sião, da ficha da 37, que a tela do nome mostra)
const semMod3 = (fontesMod3 + '\n' + html.split('\n').filter(l => l.includes('R37_SITE_CULTOS = ')).join('\n')).split('\n').reduce((s, linha) => (linha.trim().length > 20 ? s.split(linha).join('') : s), html);
const achou = procura(semMod3, /culto|ceia|malote|cofre|segunda-feira|domingo à noite|lacre/gi, (m, s) => /^culto$/i.test(m[0]) && /oferta de $/i.test(s.slice(m.index - 10, m.index)));
// nos fontes da 41, a lista do Módulo 3 (libera "culto"; barra o vocabulário do Regimento)
const achou41 = procura(fontes41, /(?<!santa )ceia|malote|cofre|segunda-feira|domingo à noite|lacre|extens[ãa]o da tenda|\bparecer\b|quadrante|regi[ãa]o|distrito(?! sede)|\bPIN\b|\barts?[.] ?\d|artigo|conselho novo de/gi);
console.log('palavras proibidas na página (fora do Módulo 3):', achou.length, '· nos fontes da 41:', achou41.length);
achou.concat(achou41).slice(0, 30).forEach(x => console.log('   SOBROU:', x));
if (achou.length || achou41.length) process.exitCode = 1;
// 7. nada da lista da 40 pode sobrar na página
const sobra40 = ['TELAS_R40', 'geral-r40', 'EXPLICA_R40', 'R40_EX_', 'PERFIS40_', 'r40ConsLista', 'R40_CONS', 'r40DepNovo', 'r40Prazos'].filter(s => html.includes(s));
console.log('sobrou da 40:', sobra40.length ? sobra40.join(', ') : 'nada');
if (sobra40.length) process.exitCode = 1;
fs.mkdirSync(path.join(pasta, 'propostas-r41'), { recursive: true });
fs.writeFileSync(path.join(pasta, 'propostas-r41', 'index.html'), html);
fs.copyFileSync(path.join(pasta, '..', '..', 'site', 'public', 'logo.png'), path.join(pasta, 'propostas-r41', 'logo.png'));
console.log('fontes da 41:', FONTES.join(', '));
console.log('página:', (antes / 1024).toFixed(0), 'KB antes →', (Buffer.byteLength(html) / 1024).toFixed(0), 'KB (', Buffer.byteLength(html), 'bytes)');
