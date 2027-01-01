// Monta a página da rodada 42 (01/01/2027): o módulo "Departamentos e Secretarias", a página de cada departamento. Parte da página da rodada 41
// (propostas-r41/index.html), que não muda: fica só a casca da página (o alto, a prévia, a aprovação e o banco das escolhas) e a poda leva o
// resto. As telas e o aspecto delas são novos (r42.css, r42-*.js). As escolhas: coleção 'escolhas', ids 'r42-*' e 'geral-r42'.
// As rodadas 43 e 44 copiam este arquivo: trocam N, ANTES, TITULO e FONTES (r42-base.js fica, é a moldura).
const fs = require('fs'), path = require('path');
const ts = (() => { try { return require('typescript'); } catch { return require(path.join(require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim(), 'typescript')); } })();
const N = 42, TITULO = 'Rodada 42: a página de cada departamento (para escolher agora)';
const FONTES = ['r42-base.js', 'r42-entrada.js', 'r42-relatorios.js', 'r42-agenda.js', 'r42-proprios.js', 'r42-lista.js'].filter(f => fs.existsSync(path.join(__dirname, f)));
const pasta = __dirname, ler = f => fs.readFileSync(path.join(pasta, f), 'utf8');
let html = ler('propostas-r41/index.html');
const t = (a, b, todos) => { if (!html.includes(a)) throw new Error('não achei: ' + a.slice(0, 90)); html = todos ? html.split(a).join(b) : html.replace(a, () => b); };
const fontes = FONTES.map(ler).join('\n').replace(/R\$ (?=\d)/g, 'R$\u00a0'); // o valor em dinheiro nunca quebra de linha

// 1. as telas da 42 no lugar da lista da 41
{ const i = html.indexOf('TELAS.unshift(...TELAS_R41'); if (i < 0) throw new Error('não achei a lista da 41'); const j = html.indexOf('\n', i); html = html.slice(0, i) + fontes + html.slice(j); }
t('</style>', ler('r42.css') + `/* o índice por parte */
.parte-t { margin: 8px 0 0; font-size: 15px; font-weight: 700; color: var(--titulo); }
.parte-t small { font-weight: 500; font-size: 13px; color: var(--suave); }
.indice { display: flex; flex-wrap: wrap; gap: 8px; }
.indice a { min-height: 40px; display: flex; align-items: center; padding: 0 14px; border-radius: 20px; border: 1px solid var(--borda); background: var(--sup); color: var(--titulo); font-size: 14px; font-weight: 600; text-decoration: none; }
.desc .passo-expl { margin-bottom: 4px; } .desc { line-height: 1.6; max-width: 105ch; }
.palco [data-ir]:hover { outline: 2px solid #FFB800; outline-offset: 1px; }
.dica { margin: 0; font-size: 13.5px; color: var(--suave); }
</style>`);
// 2. a rodada atual e o grupo
{ const i = html.indexOf('const RODADA_ATUAL = 41;'), j = html.indexOf('\n', html.indexOf('const GRUPOS_TELAS = ', i)); if (i < 0) throw new Error('não achei a rodada atual');
  html = html.slice(0, i) + `const RODADA_ATUAL = ${N};\nconst GRUPOS_TELAS = [[${N}, ${JSON.stringify(TITULO)}]];` + html.slice(j); }
t('${EXPLICA_R41}', '${EXPLICA_R' + N + '}');
t("'propostas-explica-r41'", `'propostas-explica-r${N}'`, true);
t("'propostas-r41-antigas'", `'propostas-r${N}-antigas'`, true);
t('TELAS[i].rodada === 41)', `TELAS[i].rodada === ${N})`);
t('geral-r41', `geral-r${N}`, true);
t('rodada 41</title>', `rodada ${N}</title>`);
t('FASE 10 · rodada 41', `FASE 10 · rodada ${N}`);
t('Observação geral sobre a rodada 41', `Observação geral sobre a rodada ${N}`);
// 3. o índice por parte: um título por parte e, no alto, os atalhos
t("function botoesDaRodada(r) {\n  return TELAS.map((t, i) => {", "const PARTES = [...new Set(TELAS.map(t => t.parte))];\nfunction botoesDaRodada(r) {\n  return PARTES.map((pt, n) => `<h3 class=\"parte-t\" id=\"parte-${n + 1}\">${n + 1}. ${pt} <small>${TELAS.filter(t => t.parte === pt && escolhas[t.id] && escolhas[t.id].opcao).length} de ${TELAS.filter(t => t.parte === pt).length} aprovadas</small></h3><div class=\"telas-grid\">${botoesDaParte(pt)}</div>`).join('');\n}\nfunction botoesDaParte(pt) {\n  return TELAS.map((t, i) => {\n    if (t.parte !== pt) return '';\n    const r = t.rodada;");
t('<small>${t.parte}</small><strong>${t.nome}</strong>${marca}', '<strong>${t.nome}</strong>${marca}');
t('</details><div class="telas-grid">${botoesDaRodada(atual[0])}</div></div>`', '</details><nav class="indice" aria-label="As partes">${PARTES.map((pt, n) => `<a href="#parte-${n + 1}">${n + 1}. ${pt}</a>`).join("")}</nav>${botoesDaRodada(atual[0])}</div>`');
// 4. o celular de 360 px, e os menus e botões desenhados que levam à outra tela (data-ir="id|perfil")
t('{ w: 390, h: 844 }', '{ w: 360, h: 780 }');
t("  palco.innerHTML = desenhar();\n", "  palco.innerHTML = desenhar(); mostrarAceso(palco);\n");
t("  pc.innerHTML = desenhar();\n", "  pc.innerHTML = desenhar(); mostrarAceso(pc);\n");
t('function renderPrevia() {', "function mostrarAceso(el) { el.querySelectorAll('.pil .on, .abas > .on').forEach(x => { x.parentNode.scrollLeft = Math.max(0, x.offsetLeft - x.parentNode.offsetLeft - 14); }); }\nfunction irPara(alvo) { let [id, pf] = alvo.split('|'); const quem = tela().perfis[estado.perfil][0]; if (id === 'r42-rel' && !pf) { if (quem === 'edna' || quem === 'marlene') { id = 'r42-conferir'; pf = quem; } else if (['cri', 'moc', 'hom'].includes(quem)) pf = quem; } const i = porId(id); if (i < 0) { document.querySelector('.dica').innerHTML = `<strong>${/caixa|lancar|contas/.test(id) ? 'O Caixa está na rodada 45, em outra página.' : /resultados|comparar|reuniao/.test(id) ? 'Os Resultados estão na rodada 45, em outra página.' : /sala/.test(id) ? 'A sala das crianças está na rodada 46, em outra página.' : 'Esta tela ainda vai entrar nesta página.'}</strong>`; return; } const k = tela().perfis[estado.perfil][0]; estado.tela = i; estado.opcao = 0; const acha = x => TELAS[i].perfis.findIndex(y => y[0] === x); estado.perfil = Math.max(0, pf ? acha(pf) : acha(k)); tudo(true); }\nfunction renderPrevia() {");
t("document.addEventListener('click', ev => {\n", "document.addEventListener('click', ev => {\n  const lig = ev.target.closest('.palco [data-ir]');\n  if (lig) { irPara(lig.dataset.ir); return; }\n");
t('<div class="quadro" id="quadro">', '<p class="dica">O desenho funciona: toque nos itens do menu para ir de uma tela à outra. No celular, a tela rola com o dedo.</p>\n    <div class="quadro" id="quadro">');
t("estado.tela = +bt.dataset.tela; estado.opcao = 0; estado.perfil = 0; tudo(true); return;", "estado.tela = +bt.dataset.tela; estado.opcao = 0; estado.perfil = 0; tudo(true); $('decidido').scrollIntoView({ block: 'start' }); return;");
// 5. o texto em volta
t('1) Escolha a tela. 2) Clique nas opções para comparar. 3) Troque entre o notebook e o celular e, quando aparecer, em "Quem está vendo". 4) Quando gostar de uma, toque em <strong>Aprovo esta opção</strong> e, se quiser, escreva o que mudar.', '1) Escolha a tela no índice, por parte. 2) Troque em "Quem está vendo" e entre o notebook e o celular. 3) Gostou? Toque em <strong>Aprovo</strong>. Quer mudar? Escreva o que mudar e toque em <strong>Quero mudar</strong>.');
t('>Guardar só a observação</button>', '>Quero mudar (guardar o que escrevi)</button>');
t("`Aprovo a opção ${estado.opcao + 1} (${o[0]})`", "'Aprovo esta tela'");
t("`<strong>Opção ${estado.opcao + 1}: ${o[0]}.</strong> ${o[1]}`", "`<strong>O que é:</strong> ${o[1]}`");
t("$('opcoes').innerHTML = ", "$('opcoes').innerHTML = t.opcoes.length < 2 ? '' : ");
t('`<strong>Rodada ${t.rodada} · ${t.nome}.</strong> ${t.decidido}`', '`<strong>${t.parte} · ${t.nome}.</strong> ${t.decidido}`');
t('Aprovada: opção ${e.opcao}</span>', 'Aprovada</span>');
t("'<span class=\"marca\">Falta escolher</span>'", "(e && e.observacao ? '<span class=\"marca\">Quero mudar</span>' : '<span class=\"marca\">Falta escolher</span>')");
t('`Nesta tela você aprovou a <strong>opção ${e.opcao} (${e.nome || \'\'})</strong>${e.em', "`Você <strong>aprovou</strong> esta tela${e.em");
t("Você deixou uma observação nesta tela, mas ainda não aprovou nenhuma opção.", "Você escreveu o que quer mudar nesta tela.");
t('Você ainda não aprovou nenhuma opção desta tela.', 'Você ainda não respondeu esta tela.');
t('`Guardado: você aprovou a opção ${estado.opcao + 1} da tela "${t.nome}".`', '`Guardado: você aprovou a tela "${t.nome}".`');
t(' · opção ${estado.opcao + 1} de ${t.opcoes.length}: ${t.opcoes[estado.opcao][0]}`', '`');
t('<button type="button" class="modo-btn" id="cheia-anterior">‹ Opção anterior</button>', '<button type="button" class="modo-btn" id="cheia-anterior" hidden>‹</button>');
t('<button type="button" class="modo-btn" id="cheia-proxima">Próxima opção ›</button>', '<button type="button" class="modo-btn" id="cheia-proxima" hidden>›</button>');
t("'<span class=\"marca\">Falta escolher</span>')", "'<span class=\"marca\">Falta responder</span>')");
t('gostei da opção 2, mas quero a foto maior e o botão mais embaixo.', 'gostei, mas quero o botão de enviar mais em cima.');
t(' (as das rodadas 2 a 30 continuam guardadas nas páginas de "Já aprovados")', '');
t("perfil: 0, disp: 'notebook' }", "perfil: 0, disp: innerWidth < 700 ? 'celular' : 'notebook' }");
// os links das rodadas de onde esta parte: só as dos departamentos
{ const i = html.indexOf('<div class="aprovados">'), j = html.indexOf('</div>', i), um = (u, n) => `<a class="aprovados-btn" href="https://claude.ai/artifact/${u}" target="_blank" rel="noopener"><span class="aprovados-tit">${n}</span><span class="aprovados-n">abre em outra aba</span></a>`;
  html = html.slice(0, i) + `<div class="aprovados">\n    ${um('QATskpEMduY8so4Gm1vyQv', 'Rodada 39: os relatórios dos departamentos (aprovada)')}\n    ${um('Hpi9GNz2WtMtmUjc7hUr8m', 'Rodada 41: quem lidera os departamentos, a família e o endereço')}\n  ` + html.slice(j); }

// 6. a poda: sai a declaração de topo que ninguém mais usa
const PAL = /[A-Za-z_$][\w$]*/g, palavras = s => new Set(s.match(PAL) || []);
{
  const ini = html.indexOf('<script>') + 8, fim = html.indexOf('</script>', ini), js = html.slice(ini, fim), corte = js.indexOf('const $ = id');
  const defs = js.slice(0, corte), resto = js.slice(corte), sf = ts.createSourceFile('p.js', defs, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const st = sf.statements.map(s => {
    let nomes = null;
    if (ts.isVariableStatement(s) && s.declarationList.declarations.every(d => ts.isIdentifier(d.name))) nomes = s.declarationList.declarations.map(d => d.name.text);
    else if (ts.isFunctionDeclaration(s) && s.name) nomes = [s.name.text];
    const texto = defs.slice(s.getFullStart(), s.getEnd());
    // "I.x = ..." e "Object.assign(ICO13...)" só vivem se o objeto vive; fora os ícones, só os blocos e as listas da própria rodada ficam
    const mexe = !nomes && ts.isExpressionStatement(s) && /^(I)\.\w+ = /.test(s.getText()) ? 'I' : null;
    return { texto, nomes, usa: palavras(texto), vivo: !nomes && (!!mexe || fontes.includes(s.getText().slice(0, 80))) };
  });
  const dono = new Map(); st.forEach((s, i) => (s.nomes || []).forEach(n => dono.set(n, i)));
  const fila = [], marca = n => { const i = dono.get(n); if (i !== undefined && !st[i].vivo) { st[i].vivo = true; fila.push(i); } };
  ['TELAS', 'P', 'comBarraDoCelular', 'ehCel', 'ic'].forEach(marca); palavras(resto).forEach(marca); st.forEach((s, i) => { if (s.vivo) fila.push(i); });
  while (fila.length) st[fila.pop()].usa.forEach(marca);
  html = html.slice(0, ini) + st.filter(s => s.vivo).map(s => s.texto).join('') + '\n' + resto + html.slice(fim);
  console.log('poda: ficaram', st.filter(s => s.vivo).length, 'de', st.length, 'declarações');
}
// 7. as palavras que não existem na Igreja, nos fontes desta rodada (a lista do Módulo 3: "culto" vale; o vocabulário do Regimento, não)
{ const rx = /(?<!santa )ceia|malote|cofre|segunda-feira|domingo à noite|lacre|extens[ãa]o da tenda|\bparecer\b|quadrante|regi[ãa]o|distrito(?! sede)|\bPIN\b|\barts?[.] ?\d|artigo|minist[ée]rio/gi, L = []; let m; while ((m = rx.exec(fontes))) L.push(fontes.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\n/g, ' '));
  console.log('palavras proibidas nos fontes:', L.length); L.slice(0, 20).forEach(x => console.log('   SOBROU:', x)); if (L.length) process.exitCode = 1; }
const sobra = ['TELAS_R41', 'geral-r41', 'EXPLICA_R41', 'rodada 41</'].filter(s => html.includes(s)); console.log('sobrou da 41:', sobra.join(', ') || 'nada'); if (sobra.length) process.exitCode = 1;
const destino = path.join(pasta, 'propostas-r' + N); fs.mkdirSync(destino, { recursive: true });
fs.writeFileSync(path.join(destino, 'index.html'), html.startsWith('<!DOCTYPE') ? html : '<!DOCTYPE html>\n' + html);
fs.copyFileSync(path.join(pasta, 'propostas-r41', 'logo.png'), path.join(destino, 'logo.png'));
console.log('página:', (Buffer.byteLength(html) / 1024).toFixed(0), 'KB');
