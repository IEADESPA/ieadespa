// Monta a página da rodada 39 (18/12/2026): os relatórios dos departamentos e das secretarias (issue #194): o painel do mês, o
// formulário, as chancelas, os comprovantes na Tesouraria Geral, o consolidado e as regras (campos, prazos, quem faz cada passo).
// Parte da página da rodada 38 (propostas-r38/index.html, a publicada em 18/12/2026), que não muda. Uma página por rodada: a nova tem
// SÓ a 39 (a lista da 38 sai, e a poda leva o código que só ela usava). A 39 reaproveita peças da 37 e da 38 (r37T, r37Campo, r37Pils,
// r38Passos, r38Arq, r38Chave...) e a casca genérica (casca, cascaCel, menuCor), com o módulo Departamentos na cor dele. No alto, os
// links das anteriores (RgQi…, 38; JHrr…, 37; ...). As escolhas: coleção 'escolhas', ids 'r39-*' e 'geral-r39'. As telas da 39 usam a
// lista de palavras do Módulo 3 (libera "culto": os cultos dos departamentos existem), menos o vocabulário do Regimento.
const fs = require('fs'), path = require('path');
const ts = (() => { try { return require('typescript'); } catch { return require(path.join(require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim(), 'typescript')); } })();
const pasta = __dirname;
let html = fs.readFileSync(path.join(pasta, 'propostas-r38', 'index.html'), 'utf8');
const t = (a, b, todos) => { if (!html.includes(a)) throw new Error('não achei: ' + a.slice(0, 90)); html = todos ? html.split(a).join(b) : html.replace(a, () => b); };
const antes = Buffer.byteLength(html);
const FONTES = ['r39-base.js', 'r39-mes.js', 'r39-resto.js', 'r39-lista.js'];
const ler = f => fs.readFileSync(path.join(pasta, f), 'utf8');
const fontes39 = FONTES.map(ler).join('\n');
const fontesMod3 = fs.readdirSync(pasta).filter(f => /^r3[234569]-.*[.]js$/.test(f) || ['r37-endereco.js', 'r37-modelo.js', 'r37-lista-mod3.js'].includes(f)).map(ler).join('\n');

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
// o que a 38 declara não pode já existir na base
const base = new Set(declaracoes(scriptDe(html)).flatMap(d => d.nomes || []));
const nomes39 = declaracoes(fontes39).flatMap(d => d.nomes || []);
const repetidos = nomes39.filter(n => base.has(n));
if (repetidos.length) throw new Error('nome da 39 que já existe: ' + repetidos.join(', '));
// o que a 38 usa e a base não tem (as peças podadas das rodadas antigas): avisa, para trazer pelo importador da 37 se precisar
const usa = [...palavras(fontes39)].filter(w => /^(r\d|R\d|m\d|PERFIS|NIV|VE|FIN|ICO)/.test(w) && w.length > 3 && !base.has(w) && !nomes39.includes(w));
if (usa.length) throw new Error('a 39 usa e a base não tem: ' + usa.join(', '));

// 1. as telas da 38 NO LUGAR da lista da 37
t('TELAS.unshift(...TELAS_R38.map(t => Object.assign({}, t, { rodada: 38 })));', fontes39);
// 2. a rodada atual e o grupo: só a 38
{ const i = html.indexOf('const RODADA_ATUAL = 38;'), j = html.indexOf('\n', html.indexOf('const GRUPOS_TELAS = ', i)); if (i < 0) throw new Error('não achei a rodada atual');
  html = html.slice(0, i) + 'const RODADA_ATUAL = 39;\nconst GRUPOS_TELAS = [[39, "Rodada 39: os relatórios dos departamentos e das secretarias (o painel do mês, o formulário, as chancelas, os comprovantes, o consolidado e as regras) (para escolher agora)"]];' + html.slice(j); }
t('${EXPLICA_R38}', '${EXPLICA_R39}');
t("'propostas-explica-r38'", "'propostas-explica-r39'", true);
t("'propostas-r38-antigas'", "'propostas-r39-antigas'", true);
t('(GRUPOS_TELAS só com a 38)', '(GRUPOS_TELAS só com a 39)');
// 3. ao abrir, a tela lembrada só vale se for da rodada atual (a chave 'propostas-r15' não muda)
t('if (i >= 0 && TELAS[i].rodada === 38)', 'if (i >= 0 && TELAS[i].rodada === 39)');
t("'geral-r38'", "'geral-r39'", true);
t("escolhas/geral-r38'", "escolhas/geral-r39'", true);
// 4. o HTML em volta
t('<title>Propostas de tela · rodada 38</title>', '<title>Propostas de tela · rodada 39</title>\n<meta name="claude:search" content="Página de propostas de tela da rodada 39: os relatórios mensais dos departamentos e das secretarias de uma igreja (painel do mês, formulário, conferências, comprovantes, consolidado e regras). Quem abre escolhe cada tela, troca quem está vendo e escreve observações. Desenhos de notebook e celular com dados de mentira.">');
t('IEADESPA · FASE 10 · rodada 38', 'IEADESPA · FASE 10 · rodada 39');
t('Observação geral sobre a rodada 38', 'Observação geral sobre a rodada 39');
{ const r36 = '<a class="aprovados-btn" href="https://claude.ai/artifact/JHrrReUGP2d3wSp52AUwNs"';
  t(r36, '<a class="aprovados-btn" href="https://claude.ai/artifact/RgQiUpFB6AEubHQNe1z1qu" target="_blank" rel="noopener"><span class="aprovados-tit">Já aprovados (rodada 38)</span><span class="aprovados-n">abre em outra aba</span><svg class="aprovados-ext" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg></a>\n    ' + r36); }
t('Esta página tem só a rodada 38: cada rodada ganha a sua página. A rodada 37, a rodada 36, a rodada 35, a rodada 34, a rodada 33, a rodada 32, a rodada 31, as rodadas 19 a 30 e as rodadas 2 a 18 ficam nas nove páginas acima, com as escolhas e as observações guardadas como estavam.',
  'Esta página tem só a rodada 39: cada rodada ganha a sua página. A rodada 38, a rodada 37, a rodada 36, a rodada 35, a rodada 34, a rodada 33, a rodada 32, a rodada 31, as rodadas 19 a 30 e as rodadas 2 a 18 ficam nas dez páginas acima, com as escolhas e as observações guardadas como estavam.');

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
const semMod3 = fontesMod3.split('\n').reduce((s, linha) => (linha.trim().length > 20 ? s.split(linha).join('') : s), html);
const achou = procura(semMod3, /culto|ceia|malote|cofre|segunda-feira|domingo à noite|lacre/gi, (m, s) => /^culto$/i.test(m[0]) && /oferta de $/i.test(s.slice(m.index - 10, m.index)));
// nos fontes da 39, a lista do Módulo 3 (libera "culto"; barra o vocabulário do Regimento)
const achou39 = procura(fontes39, /(?<!santa )ceia|malote|cofre|segunda-feira|domingo à noite|lacre|extens[ãa]o da tenda|\bparecer\b|quadrante|regi[ãa]o|distrito(?! sede)|\bPIN\b/gi);
console.log('palavras proibidas na página (fora do Módulo 3):', achou.length, '· nos fontes da 39:', achou39.length);
achou.concat(achou39).slice(0, 30).forEach(x => console.log('   SOBROU:', x));
if (achou.length || achou39.length) process.exitCode = 1;
// 7. nada da lista da 38 pode sobrar na página
const sobra38 = ['TELAS_R38', 'geral-r38', 'EXPLICA_R38', 'R38_EX_', 'PERFIS38_', 'r38Cadastro', 'r38Acompanhar', 'r38Fila', 'r38Tipos', 'r38Depois'].filter(s => html.includes(s));
console.log('sobrou da 38:', sobra38.length ? sobra38.join(', ') : 'nada');
if (sobra38.length) process.exitCode = 1;
fs.mkdirSync(path.join(pasta, 'propostas-r39'), { recursive: true });
fs.writeFileSync(path.join(pasta, 'propostas-r39', 'index.html'), html);
fs.copyFileSync(path.join(pasta, '..', '..', 'site', 'public', 'logo.png'), path.join(pasta, 'propostas-r39', 'logo.png'));
console.log('fontes da 39:', FONTES.join(', '));
console.log('página:', (antes / 1024).toFixed(0), 'KB antes →', (Buffer.byteLength(html) / 1024).toFixed(0), 'KB (', Buffer.byteLength(html), 'bytes)');
