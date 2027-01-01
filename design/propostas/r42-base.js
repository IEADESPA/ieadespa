/* ================= RODADA 42: A MOLDURA DO MÓDULO "DEPARTAMENTOS E SECRETARIAS" (01/01/2027) ================= */
// Um módulo só, com uma página para cada um dos 8 (a decisão dele de 01/01/2027). Esta é a moldura comum: as rodadas 43 (Missões, Ação da
// Fé, Família) e 44 (Escola Bíblica) partem dela. O aspecto vem de r42.css (classe .d42); um desenho só serve aos dois aparelhos: no celular
// (.cel, 360 px) as colunas se empilham e a tela rola de verdade. COMO USAR, em 4 linhas:
//   const r43Familias = (k, d) => r42Tela(k, 'Famílias atendidas', d, { t: 'Título', s: 'a linha de baixo', dir: r42Bt('Nova', 'mais', 'ouro') }, r42G('2fr 1fr', r42Car('...', '', ...), r42Car(...)));
//   k = quem está vendo (R42_V); o 2º argumento é o item do menu que fica aceso; r42T(id, parte, nome, desc, fn, perfis, explica) faz a tela da página.
//   A secretaria acrescenta os itens dela em R42_CASAS.fe.extra; quem está vendo entra com R42_V.nome = {...}; data-ir="id|perfil" liga as telas.
// Nomes e números inventados. Hoje, nos desenhos: quinta, 06/05/2027. O mês aberto é abril (prazo 10/05); o último fechado é março.

/* ---------------- os 8 ---------------- */
const R42_CASAS = {
  cri: { n: 'Crianças', s: 'UCADESPA', q: 'CRI', tipo: 'dep', quem: 'crianças', extra: [['escudo', 'Entrada e saída'], ['sol', 'EBF'], ['transferir', 'Mudam de idade']] },
  moc: { n: 'Mocidade', s: 'UMADESPA', q: 'MOC', tipo: 'dep', quem: 'jovens', extra: [['transferir', 'Mudam de idade', 'r42-moc|idade']] },
  sen: { n: 'Senhoras', s: 'USADESPA', q: 'SEN', tipo: 'dep', quem: 'senhoras', extra: [] },
  hom: { n: 'Homens', s: 'UHADESPA', q: 'HOM', tipo: 'dep', quem: 'homens', extra: [] },
  mis: { n: 'Missões', s: 'SEMIADESPA', q: 'MIS', tipo: 'sec', quem: 'pessoas', extra: [['globo', 'Missionários'], ['coracao', 'Sustento']] },
  fe: { n: 'Ação da Fé', s: 'assistência social', q: 'FÉ', tipo: 'sec', quem: 'famílias', extra: [['casas', 'Famílias atendidas'], ['bandeja', 'Entregas']] },
  ebd: { n: 'Escola Bíblica', s: 'EBD', q: 'EBD', tipo: 'sec', quem: 'alunos', extra: [['pessoas', 'Classes'], ['check', 'Chamada'], ['livro', 'Revistas']] },
  fam: { n: 'Família', s: 'casais e famílias', q: 'FAM', tipo: 'sec', quem: 'famílias', extra: [['casas', 'Casais e famílias']] }
};
// o menu de cada página: igual nos 8; os itens próprios (extra) entram depois da Agenda
const R42_MENU = [['casa', 'Início', 'r42-inicio'], ['pessoas', 'Lideranças', 'r42-lideres'], ['calendario', 'Agenda e ações', 'r42-agenda'], ['doc', 'Relatórios', 'r42-rel'], ['dinheiro', 'Caixa', 'r42-caixa'], ['grafico', 'Resultados', 'r42-resultados']];
// o menu do consolidado (quem vê todos)
const R42_MENU_GERAL = [['casa', 'Todos os 8', 'r42-entrada'], ['doc', 'Relatórios do mês', 'r42-cobrar'], ['grafico', 'Resultados', 'r42-comparar'], ['prancheta', 'Campos e prazos', 'r42-campos']];

/* ---------------- quem está vendo ---------------- */
// casas: as páginas da pessoa [[chave, cargo]] (duas = a troca de um toque no alto do menu); todos: vê o consolidado; nivel: local, area, geral
const r42P = (ini, nome, papel) => ({ ini, nome, papel });
const R42_V = {
  pres: { u: r42P('SF', 'Pr. Samuel Ferraz', 'Presidente'), todos: 1, nivel: 'geral', onde: 'a Igreja toda' },
  sg: { u: r42P('MC', 'Miriam Costa', 'Secretaria Geral'), todos: 1, nivel: 'geral', onde: 'a Igreja toda' },
  jonas: { u: r42P('JR', 'Pr. Jonas Ribeiro', 'Pastor da Área 2'), todos: 1, nivel: 'area', onde: 'Área 2' },
  abel: { u: r42P('AN', 'Pr. Abel Nogueira', 'Dirigente · Vila Nova'), todos: 1, nivel: 'local', onde: 'Vila Nova' },
  marlene: { u: r42P('MD', 'Ir. Marlene Duarte', 'Líder geral'), casas: [['sen', 'líder geral']], nivel: 'geral', onde: 'a Igreja toda' },
  vera: { u: r42P('VB', 'Ir. Vera Brito', 'Tesoureira geral'), casas: [['sen', 'tesoureira geral']], nivel: 'geral', onde: 'a Igreja toda' },
  edna: { u: r42P('EB', 'Ir. Edna Barbosa', 'Líder da Área 2'), casas: [['sen', 'líder de área']], nivel: 'area', onde: 'Área 2' },
  lidia: { u: r42P('LC', 'Ir. Lídia Campos', 'Líder local'), casas: [['sen', 'líder local']], nivel: 'local', onde: 'Vila Nova' },
  neide: { u: r42P('NA', 'Ir. Neide Amaral', 'Tesoureira local'), casas: [['sen', 'tesoureira local']], nivel: 'local', onde: 'Vila Nova' },
  ester: { u: r42P('EG', 'Ir. Ester Gomes', 'Recanto'), casas: [['sen', 'líder local'], ['cri', 'vice-líder']], nivel: 'local', onde: 'Recanto' },
  ester2: { u: r42P('EG', 'Ir. Ester Gomes', 'Recanto'), casas: [['cri', 'vice-líder'], ['sen', 'líder local']], nivel: 'local', onde: 'Recanto' },
  joana: { u: r42P('JP', 'Ir. Joana Prado', 'Líder local'), casas: [['cri', 'líder local']], nivel: 'local', onde: 'Vila Nova' },
  lucas: { u: r42P('LM', 'Lucas Moreira', 'Líder local'), casas: [['moc', 'líder local']], nivel: 'local', onde: 'Vila Nova' },
  paulo: { u: r42P('PR', 'Dc. Paulo Reis', 'Líder local'), casas: [['hom', 'líder local']], nivel: 'local', onde: 'Vila Nova' }
};

/* ---------------- a moldura ---------------- */
const r42Ic = (n, t = 18, cor = 'currentColor', w = 2) => ic(n, cor, t, w);
const r42Liga = id => (id ? ` data-ir="${id}"` : '');
const r42Logo = t => `<i style="width:${t}px;height:${t}px;border-radius:50%;background:#fff;border:2px solid #FFB800;display:flex;align-items:center;justify-content:center;overflow:hidden;flex:none"><img src="logo.png" alt="" style="width:${Math.round(t * .8)}px;height:${Math.round(t * .8)}px;object-fit:contain"></i>`;
// os itens do menu de quem vê a página c (ou o consolidado, sem c); cada item: [ícone, nome, tela, quantos pedem atenção]
const r42Itens = c => { if (!c) return R42_MENU_GERAL; const M = R42_MENU.slice(); M.splice(3, 0, ...R42_CASAS[c].extra); return M; };
// a barra dos botões do telefone: nada do sistema fica colado nela
const R42_BARRA = `<div style="height:48px;flex:none;background:#000;display:flex;align-items:center;justify-content:space-around;padding:0 60px">${['M16 5L7 12l9 7z', 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M5 5h14v14H5z'].map(x => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E5E7EB" stroke-width="2" stroke-linejoin="round"><path d="${x}"/></svg>`).join('')}</div>`;
// k: quem vê; ativo: o item aceso do menu; o = { t, s, dir, casa (a página aberta por quem vê todos), sobre (janela), volta (celular: o ←), avisos: {item: n}, mod, trilha }
function r42Tela(k, ativo, d, o, ...partes) {
  const V = R42_V[k], cel = ehCel(d), c = o.casa || (V.casas && V.casas[0][0]), K = c && R42_CASAS[c], duas = (V.casas || []).length > 1, av = o.avisos || {};
  const itens = r42Itens(c).map(f => ({ ico: f[0], nome: f[1], ir: f[2], n: av[f[1]], on: f[1] === ativo }));
  const tit = o.t ? `<div class="tt"><div><h1>${o.t}</h1>${o.s ? `<p>${o.s}</p>` : ''}</div>${o.dir || ''}</div>` : '';
  const corpo = `<div class="corpo">${tit}${partes.join('')}</div>`;
  const nomeCasa = K ? K.n : 'Departamentos e Secretarias';
  if (cel) {
    const troca = duas ? `<div class="duas-c">${[...V.casas].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(x => `<span class="${x[0] === c ? 'on' : ''}"${r42Liga(x[0] === c ? '' : o.outra)}>${R42_CASAS[x[0]].n}<small>${x[1]}</small></span>`).join('')}</div>` : '';
    return `<div style="width:360px;height:780px;display:flex;flex-direction:column;background:#000"><div class="d42 cel"><div class="topo-c"><div class="st"><span>9:41</span><i style="width:22px;height:10px;border-radius:3px;border:1.5px solid #fff"></i></div><div class="ba">${r42Ic(o.volta ? 'voltar' : 'menu', 24, '#fff')}<span>${o.cel || (K ? `${K.n} · ${V.onde}` : 'Departamentos')}</span>${r42Ic('busca', 21, '#fff')}${r42Ic('sino', 21, '#fff')}</div>${troca}</div>${o.volta ? '' : `<div class="pil">${itens.map(f => `<span class="${f.on ? 'on' : ''}"${r42Liga(f.ir)}>${f.nome}${f.n ? `<i class="bola">${f.n}</i>` : ''}</span>`).join('')}</div>`}<main style="position:relative">${corpo}</main>${o.sobre || ''}</div>${R42_BARRA}</div>`;
  }
  const cab = duas
    ? `<div class="rot">As suas duas páginas</div><div class="duas">${[...V.casas].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(x => `<span class="${x[0] === c ? 'on' : ''}"${r42Liga(x[0] === c ? '' : o.outra)}>${r42Sig(x[0])}<i>${R42_CASAS[x[0]].n}<small>${x[1]} · ${V.onde}</small></i></span>`).join('')}</div>`
    : `<div class="mod"><em>Departamentos e Secretarias</em><strong>${K ? K.n : 'Todos os 8'}</strong><span>${K ? `${K.s} · ` : ''}${V.onde}</span></div>`;
  const nav = `<nav><div class="marca">${r42Logo(34)}IEADESPA</div><div class="volta"${V.todos && K ? r42Liga('r42-entrada') : ''}>${r42Ic('voltar', 15)}${V.todos && K ? 'Todos os 8' : 'Menu principal'}</div>${cab}${itens.map(f => `<span class="it${f.on ? ' on' : ''}"${r42Liga(f.ir)}>${r42Ic(f.ico, 19, f.on ? '#FFB800' : '#F6CFE0')}${f.nome}${f.n ? `<u class="bola">${f.n}</u>` : ''}</span>`).join('')}<div class="eu"><i class="av ouro">${V.u.ini}</i><i>${V.u.nome}<small>${V.u.papel}</small></i></div></nav>`;
  return `<div class="d42">${nav}<main><div class="alto">${nomeCasa}${r42Ic('seta', 14)}<b>${o.trilha || ativo}</b><span class="bu">${r42Ic('busca', 17)}Buscar pessoa ou módulo</span><span class="q">${r42Ic('sino', 19, '#0A2342')}</span></div><div class="faixa"></div>${corpo}</main>${o.sobre || ''}</div>`;
}
// as telas que moram em outro módulo: Finanças ('fin') e Estrutura ('est'), com o menu deles; itens = [[ícone, nome, aceso?]]
function r42Fora(mod, u, titulo, onde, itens, d, o, ...partes) {
  const cel = ehCel(d), at = (itens.find(x => x[2]) || itens[0])[1];
  const corpo = `<div class="corpo"><div class="tt"><div><h1>${o.t}</h1>${o.s ? `<p>${o.s}</p>` : ''}</div>${o.dir || ''}</div>${partes.join('')}</div>`;
  if (cel) return `<div style="width:360px;height:780px;display:flex;flex-direction:column;background:#000"><div class="d42 cel ${mod}"><div class="topo-c"><div class="st"><span>9:41</span><i style="width:22px;height:10px;border-radius:3px;border:1.5px solid #fff"></i></div><div class="ba">${r42Ic(o.volta ? 'voltar' : 'menu', 24, '#fff')}<span>${o.cel || at}</span>${r42Ic('busca', 21, '#fff')}${r42Ic('sino', 21, '#fff')}</div></div><main style="position:relative">${corpo}</main>${o.sobre || ''}</div>${R42_BARRA}</div>`;
  return `<div class="d42 ${mod}"><nav><div class="marca">${r42Logo(34)}IEADESPA</div><div class="volta">${r42Ic('voltar', 15)}Menu principal</div><div class="mod"><em>Módulo</em><strong>${titulo}</strong><span>${onde}</span></div>${itens.map(f => `<span class="it${f[2] ? ' on' : ''}">${r42Ic(f[0], 19, f[2] ? '#FFB800' : '#CDEBE4')}${f[1]}${f[3] ? `<u class="bola">${f[3]}</u>` : ''}</span>`).join('')}<div class="eu"><i class="av ouro">${u.ini}</i><i>${u.nome}<small>${u.papel}</small></i></div></nav><main><div class="alto">${titulo}${r42Ic('seta', 14)}<b>${at}</b><span class="bu">${r42Ic('busca', 17)}Buscar pessoa ou módulo</span><span class="q">${r42Ic('sino', 19, '#0A2342')}</span></div><div class="faixa"></div>${corpo}</main>${o.sobre || ''}</div>`;
}

/* ---------------- as peças ---------------- */
const r42N = n => (typeof n === 'number' ? n.toLocaleString('pt-BR') : n);
const r42R = v => `<span class="rs">${v < 0 ? '−' : ''}R$\u00a0${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>`; // nunca quebra de linha
const r42G = (cols, ...x) => `<div class="g" style="--cols:${cols}">${x.join('')}</div>`; // as colunas (no celular, uma embaixo da outra)
const r42Par = (cols, ...x) => `<div class="g par" style="--cols:${cols}">${x.join('')}</div>`; // as que ficam duas a duas no celular (os números)
const r42Col = (...x) => `<div class="col">${x.join('')}</div>`;
const r42Car = (t, dir, ...x) => `<div class="car">${t ? `<h3><span>${t}</span>${dir ? `<span>${dir}</span>` : ''}</h3>` : ''}${x.join('')}</div>`;
const r42Et = (t, tom = '') => `<span class="et ${tom}">${t}</span>`;
const r42Sig = (c, cinza) => `<i class="sig${cinza ? ' q' : ''}">${R42_CASAS[c] ? R42_CASAS[c].q : c}</i>`;
const r42Av = ini => `<i class="av">${ini}</i>`;
const r42Bt = (t, ico, tom = '', ir) => `<span class="bt ${tom}"${r42Liga(ir)}>${ico ? r42Ic(ico, 17) : ''}${t}</span>`;
const r42Lk = (t, ir) => `<span class="lk"${r42Liga(ir)}>${t}</span>`;
const r42Lin = (esq, t, s, dir, sel) => `<div class="lin${sel ? ' sel' : ''}">${esq || ''}<div><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div>${dir ? `<span class="dir">${dir}</span>` : ''}</div>`;
const r42Dia = (n, sem) => `<span class="dia"><b>${n}</b>${sem}</span>`;
const r42Avi = (html, tom = '', bt = '') => `<div class="avi ${tom}">${r42Ic(tom === 'verde' ? 'check' : tom ? 'alerta' : 'ajudaQ', 17, tom === 'verm' ? '#B91C1C' : tom === 'ouro' ? '#7A5800' : tom === 'verde' ? '#0F766E' : '#1D4ED8')}<div>${html}</div>${bt}</div>`;
// um número grande: [rótulo, valor, embaixo, cor]
const r42Num = x => `<div class="num"><small>${x[0]}</small><strong${x[3] ? ` style="color:${x[3]}"` : ''}>${r42N(x[1])}</strong>${x[2] ? `<small>${x[2]}</small>` : ''}</div>`;
const r42Nums = (L, n) => r42Par(`repeat(${n || L.length},minmax(0,1fr))`, ...L.map(r42Num));
// a diferença sobre o mês de antes, com a seta (nunca só a cor)
const r42Dif = (a, b, t) => `<span class="${a > b ? 'sobe' : a < b ? 'cai' : ''}">${a > b ? `▲ ${r42N(a - b)}` : a < b ? `▼ ${r42N(b - a)}` : 'igual'}</span>${t ? ` ${t}` : ''}`;
// a tabela: no celular vira linhas (título = a 1ª célula; cel = l => [embaixo, à direita]); o = { n: números à direita, tot: a última é o total, sel, larga }
const r42Tab = (d, cols, cab, L, cel, o = {}) => ehCel(d)
  ? `<div class="car">${L.map((l, i) => { const x = cel(l, i); return r42Lin('', l[0], x[0], x[1], o.sel === i); }).join('')}</div>`
  : `<div class="tab${o.n ? ' n' : ''}${o.larga ? ' larga' : ''}" style="--cols:${cols}"><div>${cab.map(x => `<span>${x}</span>`).join('')}</div>${L.map((l, i) => `<div class="${o.tot && i === L.length - 1 ? 'tot' : ''}${o.sel === i ? ' sel' : ''}"${o.ir ? r42Liga(o.ir(l, i)) : ''}>${l.map(x => `<span>${r42N(x)}</span>`).join('')}</div>`).join('')}</div>`;
// o campo de preencher: [rótulo, valor, ícone à direita]; o = { foco, erro, nota, area }
const r42Cp = (rot, val, ico, o = {}) => `<div class="cp${o.foco ? ' foco' : ''}${o.erro ? ' erro' : ''}"><span>${rot}</span><div${o.area ? ' class="area"' : ''}>${val}${ico ? r42Ic(ico, 16, '#5F6673') : ''}</div>${o.nota ? `<em>${o.nota}</em>` : ''}</div>`;
// de onde vem cada número do relatório: cad e calc não se digitam; age e cai vêm do que já foi lançado na Agenda e no Caixa
const R42_OR = { cad: ['do cadastro', 'cadeado'], ant: ['do mês anterior', 'relogio'], soma: ['soma', 'mais'], calc: ['pela regra', 'cadeado'], age: ['da agenda', 'calendario'], cai: ['do caixa', 'dinheiro'], dig: ['digita', 'lapis'] };
const r42Or = (o, curto) => `<i class="or ${o}" title="${R42_OR[o][0]}">${r42Ic(R42_OR[o][1], 11, 'currentColor', 2.4)}${curto ? '' : R42_OR[o][0]}</i>`;
// o número do relatório: [rótulo, valor, origem, 'r' se for dinheiro]
const r42Nf = (n, L) => `<div class="nf" style="--n:${n}">${L.map(x => { const fixo = x[2] && x[2] !== 'ant' && x[2] !== 'dig'; const or = x[2] && x[2] !== 'dig' ? r42Or(x[2], 1) : '', din = L.some(y => y[3]); /* na linha do dinheiro a etiqueta vai junto do nome: cabe R$ 12.450,00 */ return `<div class="cp${fixo ? ' fixo' : ''}"><span${din ? ' class="com-or"' : ''}>${x[0]}${din ? or : ''}</span><div>${din ? '' : or}${x[3] ? r42R(x[1]) : r42N(x[1])}</div></div>`; }).join('')}</div>`;
// os passos: [título, à direita, 'ok' | 'agora' | '']
const r42Ps = L => L.map((x, i) => `<div class="ps ${x[2] || ''}"><i>${x[2] === 'ok' ? r42Ic('check', 13, '#fff', 3) : i + 1}</i><span>${x[0]}</span>${x[1] ? `<small>${x[1]}</small>` : ''}</div>`).join('');
const r42Abas = (L, on) => `<div class="abas">${L.map(x => `<span class="${x[0] === on ? 'on' : ''}"${r42Liga(x[2])}>${x[0]}${x[1] !== undefined && x[1] !== '' ? `<span class="n">${x[1]}</span>` : ''}</span>`).join('')}</div>`;
const r42Seg = (L, on) => `<div class="seg">${L.map(x => { const [t, ir] = Array.isArray(x) ? x : [x]; return `<span class="${t === on ? 'on' : ''}"${r42Liga(ir)}>${t}</span>`; }).join('')}</div>`;
const r42Jan = (w, ...x) => `<div class="veu"><div class="jan" style="--w:${w}px">${x.join('')}</div></div>`;
/* ---------------- os gráficos (dataviz) ---------------- */
// azul = o que interessa agora; cinza = o mês de antes; nas pessoas, azul, rosa e cinza, como na rodada 39
const r42Leg = L => `<div class="leg">${L.map(x => `<span><i style="background:${x[1]}"></i>${x[0]}</span>`).join('')}</div>`;
// barras deitadas: L = [[rótulo, agora, antes?]]; com "antes", a barra fina e cinza embaixo e a diferença ao lado
const r42Barras = (L, o = {}) => { const max = Math.max(...L.flatMap(x => [x[1], x[2] || 0])) * (o.folga || (o.dif === 0 ? 1.18 : 1.34)), w = v => (v / max * 100).toFixed(2); return `<div class="gb" style="--r:${o.r || 110}px">${L.map(x => `<b>${x[0]}</b><div title="${x[0]}: ${r42N(x[1])}${x[2] !== undefined ? ` (antes: ${r42N(x[2])})` : ''}"><p><i style="width:${w(x[1])}%;background:${o.cor || 'var(--g1)'}"></i><b>${o.f ? o.f(x[1]) : r42N(x[1])}</b>${x[2] !== undefined && o.dif !== 0 ? `<small style="margin-left:5px">${r42Dif(x[1], x[2])}</small>` : ''}</p>${x[2] !== undefined ? `<p class="antes"><i style="width:${w(x[2])}%;background:var(--ga)"></i></p>` : ''}</div>`).join('')}</div>`; };
// as pessoas empilhadas: L = [[rótulo, [em comunhão, congregados, sem comunhão]]]
const R42_PES = [['Em comunhão', 'var(--g1)'], ['Congregadas', 'var(--g2)'], ['Sem comunhão', 'var(--g3)']];
const r42Pilha = (L, o = {}) => { const soma = v => v.reduce((a, b) => a + b, 0), max = Math.max(...L.map(x => soma(x[1]))) * 1.2; return `<div class="gb" style="--r:${o.r || 110}px">${L.map(x => `<b>${x[0]}</b><div title="${x[0]}: ${x[1].map(r42N).join(' / ')}"><p>${x[1].map((v, i) => (v ? `<i style="width:${(v / max * 100).toFixed(2)}%;background:${R42_PES[i][1]}"></i>` : '')).join('')}<b>${r42N(soma(x[1]))}</b></p></div>`).join('')}</div>`; };
// colunas do mês a mês: L = [[mês, valor, parcial?]]; a coluna do mês aberto fica clara, com a legenda
const r42Colunas = (L, o = {}) => { const max = Math.max(...L.map(x => x[1])) * 1.16; return `<div><div class="gc" style="--h:${o.h || 150}px;--v:${o.v || 18}px">${L.map(x => `<div title="${x[0]}: ${r42N(x[1])}"><span style="width:${o.w || 34}px">${o.f ? o.f(x[1]) : r42N(x[1])}<i style="height:${(x[1] / max * 100).toFixed(1)}%;background:${x[2] ? '#A9C2F8' : o.cor || 'var(--g1)'}"></i></span></div>`).join('')}</div><div class="gcx" style="--v:${o.v || 18}px">${L.map(x => `<span>${x[0]}</span>`).join('')}</div></div>`; };
const r42Prog = (v, max) => `<div class="pr" title="${v} de ${max}"><i style="width:${(v / max * 100).toFixed(1)}%"></i></div>`;

/* ---------------- o mundo inventado, com as contas que fecham ---------------- */
const r42Soma = (L, i) => L.reduce((a, x) => a + x[i], 0);
// as 4 áreas nas Senhoras: [área, congregações, em comunhão, congregadas, sem comunhão, enviados, rascunho, não começou, cultos de março, de fevereiro, casas visitadas de março, de fevereiro]
const R42_AREAS = [['Área 1', 11, 336, 26, 10, 8, 1, 2, 98, 94, 131, 120], ['Área 2', 12, 376, 30, 12, 7, 2, 3, 112, 104, 148, 133], ['Área 3', 10, 307, 24, 10, 8, 1, 1, 86, 88, 104, 109], ['Área 4', 12, 379, 29, 13, 8, 2, 2, 109, 101, 139, 128]];
// as 12 da Área 2: [congregação, em comunhão, congregadas, sem comunhão, líder local, situação de abril, quando, cultos de março, de fevereiro]
const R42_A2 = [
  ['Vila Nova', 38, 6, 2, 'Ir. Lídia Campos', 'rasc', 'falta enviar', 9, 8], ['Cidade Jardim', 52, 4, 1, 'Ir. Ana Rocha', 'env', '03/05', 15, 13], ['Bela Vista', 21, 2, 1, '', 'falta', '', 6, 7],
  ['Jardim Ipê', 35, 3, 1, 'Ir. Helena Pinto', 'env', '04/05', 10, 9], ['Monte Sião', 47, 2, 2, 'Ir. Débora Araújo', 'env', '02/05', 12, 11], ['Nova Esperança', 30, 2, 1, 'Ir. Júlia Ramos', 'aceito', '03/05', 9, 9],
  ['Boas Novas', 24, 2, 0, 'Ir. Marta Lins', 'rasc', 'faltam as ações', 8, 7], ['Monte Carmelo', 33, 2, 1, 'Ir. Raquel Dias', 'env', '05/05', 10, 9], ['Vale da Bênção', 19, 1, 0, '', 'falta', '', 5, 6],
  ['Santa Rita', 28, 2, 1, 'Ir. Noemi Faria', 'env', '04/05', 9, 8], ['Parque Verde', 36, 3, 1, 'Ir. Silvana Nunes', 'env', '05/05', 12, 11], ['Recanto', 13, 1, 1, 'Ir. Ester Gomes', 'falta', '', 7, 6]
];
const R42_SIT = { falta: ['não começou', 'verm'], rasc: ['rascunho', 'ouro'], env: ['enviado', 'azul'], aceito: ['aceito', 'verde'] };
const r42Sit = s => r42Et(...R42_SIT[s]);
// os 8 na Igreja toda: [chave, pessoas ou o que conta, o nome do que conta, enviados de 45, sem líder local, a medida do mês, março, fevereiro]
const R42_OITO = [
  ['cri', 1142, 'crianças', 30, 5, 'cultos', 268, 251], ['moc', 1396, 'jovens', 32, 3, 'cultos', 352, 341], ['sen', 1552, 'senhoras', 31, 4, 'cultos', 405, 387], ['hom', 958, 'homens', 24, 9, 'cultos', 181, 190],
  ['mis', 312, 'no discipulado', 29, 7, 'evangelismos', 96, 84], ['fe', 466, 'famílias atendidas', 22, 11, 'cestas', 498, 480], ['ebd', 3684, 'matriculados', 36, 1, 'domingos dados', 178, 176], ['fam', 1028, 'famílias', 21, 12, 'casais assistidos', 74, 69]
];
{ // as contas se conferem ao montar: se um número mudar e não fechar, a página não sai
  const ok = (n, a, b) => { if (a !== b) throw new Error(`conta que não fecha na 42: ${n}: ${a} × ${b}`); };
  ok('congregações', r42Soma(R42_AREAS, 1), 45); ok('senhoras', r42Soma(R42_AREAS, 2) + r42Soma(R42_AREAS, 3) + r42Soma(R42_AREAS, 4), 1552);
  [1, 2, 3].forEach(i => ok('Área 2, pessoas ' + i, r42Soma(R42_A2, i), R42_AREAS[1][i + 1])); ok('cultos de março da Área 2', r42Soma(R42_A2, 7), 112); ok('cultos de fevereiro da Área 2', r42Soma(R42_A2, 8), 104);
  ok('cultos de março', r42Soma(R42_AREAS, 8), 405); ok('cultos de fevereiro', r42Soma(R42_AREAS, 9), 387); ok('enviados', r42Soma(R42_AREAS, 5), 31); ok('enviados da Área 2', R42_A2.filter(x => x[5] === 'env' || x[5] === 'aceito').length, 7);
  ok('abril', r42Soma(R42_AREAS, 5) + r42Soma(R42_AREAS, 6) + r42Soma(R42_AREAS, 7), 45); ok('faltam na Área 2', R42_A2.filter(x => x[5] === 'falta').length, 3);
}

/* ---------------- a tela da página de propostas ---------------- */
// quem = [[papel, o que pode]]; ex = o exemplo da igreja; explica = { perfil: texto }
const r42T = (id, parte, nome, o, fn, perfis, explica) => ({ id, nome, parte, grupo: parte, w: 1280, h: 800, disp: true, mod3: true, perfis, perfisRot: o.rot || 'Quem está vendo', explica,
  decidido: o.d || '', opcoes: [['Versão única', `${o.faz}<br><strong>Exemplo:</strong> ${o.ex}<br><strong>Quem vê e o que pode:</strong> ${o.quem}${o.conferir ? `<br><strong>Para conferir:</strong> ${o.conferir}` : ''}${o.ja ? `<br><strong>Já está construído:</strong> ${o.ja}` : ''}${o.novo ? `<br><strong>O que é novo:</strong> ${o.novo}` : ''}`, (p, k, d) => fn(k, d)]] });
