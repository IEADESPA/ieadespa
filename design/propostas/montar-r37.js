// Monta a página da rodada 37 (08/12/2026): a rodada das telas que NUNCA tiveram desenho aprovado, antes de construir
// (decisão do Presidente de 08/12/2026, docs/gestao/MUDANCAS.md): juntar fichas (#109), o endereço e o contato da
// congregação com o ponto de culto e o "Congregação nova" no celular (#87, F2), a página do link de criar a senha (#120), o
// "+ Modelo novo" do termo (#87, F4) e, no Financeiro, o relatório do mês fechado e "Minhas contribuições" (incremento 11).
// Parte da página da rodada 36 (propostas-r36/index.html, a publicada em 27/11/2026), que não muda. Uma página por rodada:
// a nova tem SÓ a 37 (a lista da 36 sai, e a poda leva o código que só ela usava). As peças que a poda das rodadas 31 a 36
// tirou e que a 37 usa (a casca do Membros e a do Financeiro, das rodadas 20 a 29) vêm das páginas antigas pelo IMPORTADOR:
// o fechamento das dependências que faltam na base, na ordem certa. No alto, os links das anteriores (XvrT…, 36; G6iC…, 35;
// 6szt…, 34; NF7z…, 33; HYtY…, 32; 58VZ…, 31; KMeb…, 19 a 30; G1gj…, 2 a 18). As escolhas: coleção 'escolhas', ids 'r37-*'
// e 'geral-r37'. No fim, a procura das palavras proibidas: a lista antiga (do Financeiro) na página toda, menos o código do
// Módulo 3 (os fontes da 32 à 36 e o da 37 da Estrutura); nos fontes da 37 da Estrutura, a lista do Módulo 3.
const fs = require('fs'), path = require('path');
const ts = (() => { try { return require('typescript'); } catch { return require(path.join(require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim(), 'typescript')); } })();
const pasta = __dirname;
let html = fs.readFileSync(path.join(pasta, 'propostas-r36', 'index.html'), 'utf8');
const t = (a, b, todos) => { if (!html.includes(a)) throw new Error('não achei: ' + a.slice(0, 90)); html = todos ? html.split(a).join(b) : html.replace(a, () => b); };
const antes = Buffer.byteLength(html);
// os fontes da 37: os da Estrutura (Módulo 3) à parte, para a procura das palavras
const FONTES_MOD3 = ['r37-endereco.js', 'r37-modelo.js', 'r37-lista-mod3.js'];
const FONTES = ['r37-base.js', 'r37-repetidas.js', 'r37-endereco.js', 'r37-senha.js', 'r37-modelo.js', 'r37-financeiro.js', 'r37-lista-mod3.js', 'r37-lista.js'];
const ler = f => fs.readFileSync(path.join(pasta, f), 'utf8');
const fontes37 = FONTES.map(ler).join('\n');
const fontes37Mod3 = FONTES_MOD3.map(ler).join('\n');
const fontesAntes = fs.readdirSync(pasta).filter(f => /^r3[23456]-.*[.]js$/.test(f)).map(ler).join('\n');

// as declarações de topo de um script: [{ nomes, texto }]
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

// 1. o IMPORTADOR: o que a 37 pede às páginas antigas (e tudo de que isso depende e a base não tem)
const IMPORTAR = ['r29Mb', 'r27MbCel', 'r20Casca', 'r20Cel', 'r18R', 'r16aNum', 'r27Votos', 'r27Dois', 'r27Trilha', 'r27Caminho', 'r27Check', 'r20Num', 'm8Verde', 'r27Ouro', 'r18Troca', 'R35_AREAS', 'R35_A2', 'R27_CF'];
const base = new Set(declaracoes(scriptDe(html)).flatMap(d => d.nomes || []));
const ORIGENS = ['propostas-r35/index.html', 'propostas-r30/index.html'].map(f => { const ds = declaracoes(scriptDe(fs.readFileSync(path.join(pasta, f), 'utf8'))); const m = new Map(); ds.forEach(d => (d.nomes || []).forEach(n => m.set(n, d))); return { f, m }; });
const importados = [], vistos = new Set(), deOnde = {};
function trazer(n) {
  if (base.has(n) || vistos.has(n)) return;
  const o = ORIGENS.find(x => x.m.has(n)); if (!o) throw new Error('o importador não achou: ' + n);
  const d = o.m.get(n); d.nomes.forEach(x => vistos.add(x));
  palavras(d.texto).forEach(w => { if (!base.has(w) && !vistos.has(w) && o.m.has(w)) trazer(w); });
  importados.push(d.texto); deOnde[o.f] = (deOnde[o.f] || 0) + 1;
}
IMPORTAR.forEach(trazer);
// o que a 37 declara não pode já existir na base nem vir importado
const nomes37 = declaracoes(fontes37).flatMap(d => d.nomes || []);
const repetidos = nomes37.filter(n => base.has(n) || vistos.has(n));
if (repetidos.length) throw new Error('nome da 37 que já existe: ' + repetidos.join(', '));
const blocoImportado = `/* ===== peças das rodadas 20 a 35 que a 37 usa (trazidas pelo importador do montar-r37) ===== */\n${importados.join('\n')}\n`;
console.log('importador:', importados.length, 'declarações', JSON.stringify(deOnde), '·', (Buffer.byteLength(blocoImportado) / 1024).toFixed(0), 'KB');

// 2. as telas da 37 NO LUGAR da lista da 36
t('TELAS.unshift(...TELAS_R36.map(t => Object.assign({}, t, { rodada: 36 })));', blocoImportado + fontes37);
// 3. a rodada atual e o grupo: só a 37
{ const i = html.indexOf('const RODADA_ATUAL = 36;'), j = html.indexOf('\n', html.indexOf('const GRUPOS_TELAS = ', i)); if (i < 0) throw new Error('não achei a rodada atual');
  html = html.slice(0, i) + 'const RODADA_ATUAL = 37;\nconst GRUPOS_TELAS = [[37, "Rodada 37: as telas que nunca tiveram desenho, antes de construir (juntar fichas, o endereço da congregação, o link de criar a senha, o modelo novo do termo, o relatório do mês fechado e Minhas contribuições) (para escolher agora)"]];' + html.slice(j); }
t('${EXPLICA_R36}', '${EXPLICA_R37}');
t("'propostas-explica-r36'", "'propostas-explica-r37'", true);
t("'propostas-r36-antigas'", "'propostas-r37-antigas'", true);
t('(GRUPOS_TELAS só com a 36)', '(GRUPOS_TELAS só com a 37)');
// 4. ao abrir, a tela lembrada só vale se for da rodada atual (a chave 'propostas-r15' não muda)
t('if (i >= 0 && TELAS[i].rodada === 36)', 'if (i >= 0 && TELAS[i].rodada === 37)');
t("'geral-r36'", "'geral-r37'", true);
t("escolhas/geral-r36'", "escolhas/geral-r37'", true);
// 5. o HTML em volta
t('<title>Propostas de tela · rodada 36</title>', '<title>Propostas de tela · rodada 37</title>\n<meta name="claude:search" content="Página de propostas de tela de um sistema de igreja: cada tela aparece desenhada no notebook e no celular, em cada nível de quem está vendo. Quem aprova escolhe a versão, toca em Aprovo e escreve uma observação por tela. Fundo claro, azul-marinho e dourado; rodadas anteriores em links no alto.">');
if (!html.startsWith('<!DOCTYPE')) html = '<!DOCTYPE html>\n' + html;
t('IEADESPA · FASE 10 · rodada 36', 'IEADESPA · FASE 10 · rodada 37');
t('Observação geral sobre a rodada 36', 'Observação geral sobre a rodada 37');
{ const r35 = '<a class="aprovados-btn" href="https://claude.ai/artifact/G6iCv25ZBDB6bcK9pjYHYC"';
  t(r35, '<a class="aprovados-btn" href="https://claude.ai/artifact/XvrTGUH4v34BgVnMHFRaQY" target="_blank" rel="noopener"><span class="aprovados-tit">Já aprovados (rodada 36)</span><span class="aprovados-n">abre em outra aba</span><svg class="aprovados-ext" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg></a>\n    ' + r35); }
t('Esta página tem só a rodada 36: cada rodada ganha a sua página. A rodada 35, a rodada 34, a rodada 33, a rodada 32, a rodada 31, as rodadas 19 a 30 e as rodadas 2 a 18 ficam nas sete páginas acima, com as escolhas e as observações guardadas como estavam.',
  'Esta página tem só a rodada 37: cada rodada ganha a sua página. A rodada 36, a rodada 35, a rodada 34, a rodada 33, a rodada 32, a rodada 31, as rodadas 19 a 30 e as rodadas 2 a 18 ficam nas oito páginas acima, com as escolhas e as observações guardadas como estavam.');

// 6. a poda: sai a declaração de topo que ninguém mais usa (nem as telas, nem a página, nem as ferramentas de conferir e de foto)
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

// 7. a procura obrigatória das palavras que não existem na Igreja
const procura = (texto, rx, pula) => { const L = []; let m; rx.lastIndex = 0; while ((m = rx.exec(texto))) { if (pula && pula(m, texto)) continue; L.push(texto.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\n/g, ' ')); } return L; };
// 7a. a lista antiga na página toda, menos o código do Módulo 3 (os fontes da 32 à 36 e os da Estrutura na 37) e o título do grupo
const linhaGrupos = html.slice(html.indexOf('const GRUPOS_TELAS = '), html.indexOf('\n', html.indexOf('const GRUPOS_TELAS = ')));
const semMod3 = (fontes37Mod3 + '\n' + fontesAntes + '\n' + linhaGrupos).split('\n').reduce((s, linha) => (linha.trim().length > 20 ? s.split(linha).join('') : s), html);
const achou = procura(semMod3, /culto|ceia|malote|cofre|segunda-feira|domingo à noite|lacre/gi, (m, s) => /^culto$/i.test(m[0]) && /oferta de $/i.test(s.slice(m.index - 10, m.index)));
// 7b. nos fontes da 37 da Estrutura (Módulo 3): "culto" liberado; "ceia" só em "Santa Ceia", "ceia local" e "ceia geral"
const achou37 = procura(fontes37Mod3, /(?<!santa )ceia(?!s? (?:locais|local|gerais|geral))|malote|cofre|segunda-feira|domingo à noite|lacre|extens[ãa]o da tenda|extens[õo]es|\bparecer\b|comiss[ãa]o de miss[õo]es|quadrante|regi[ãa]o\b|regi[õo]es|distrito(?! sede)|distritos|departamentos? como m[óo]dulo/gi);
console.log('Oferta de culto:', (html.match(/oferta de culto/gi) || []).length, '· palavras proibidas fora do Módulo 3:', achou.length, '· nos fontes da Estrutura da 37 (lista do módulo 3):', achou37.length);
achou.concat(achou37).slice(0, 30).forEach(x => console.log('   SOBROU:', x));
if (achou.length || achou37.length) process.exitCode = 1;
// 8. nada da lista da 36 pode sobrar na página
const sobra36 = ['TELAS_R36', 'geral-r36', 'EXPLICA_R36', 'R36_EX_', 'PERFIS36_', 'r36Perfis', 'r36Varios', 'r36Vago', 'r36Agenda', 'r36AreaTela'].filter(s => html.includes(s));
console.log('sobrou da 36:', sobra36.length ? sobra36.join(', ') : 'nada');
if (sobra36.length) process.exitCode = 1;
fs.mkdirSync(path.join(pasta, 'propostas-r37'), { recursive: true });
fs.writeFileSync(path.join(pasta, 'propostas-r37', 'index.html'), html);
fs.copyFileSync(path.join(pasta, '..', '..', 'site', 'public', 'logo.png'), path.join(pasta, 'propostas-r37', 'logo.png'));
console.log('fontes da 37:', FONTES.join(', '));
console.log('página:', (antes / 1024).toFixed(0), 'KB antes →', (Buffer.byteLength(html) / 1024).toFixed(0), 'KB (', Buffer.byteLength(html), 'bytes)');
