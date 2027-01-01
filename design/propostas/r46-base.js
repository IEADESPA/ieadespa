/* ================= RODADA 46: A FAMÍLIA E O QUE É PRÓPRIO DAS CRIANÇAS (01/01/2027, #362 e #194) ================= */
// A moldura é a da 42 (r42-base.js, r42.css). Aqui: quem está vendo, o menu das duas páginas, as ligações entre as telas e as contas que fecham.
// Nomes, lugares e números inventados. Dado de criança e de família: o nome só aparece a quem cuida; a área e a Geral veem números.
Object.assign(R42_V, {
  elton: { u: r42P('ED', 'Pr. Elton Dias', 'Líder geral'), casas: [['fam', 'líder geral']], nivel: 'geral', onde: 'a Igreja toda' },
  marilda: { u: r42P('MR', 'Ir. Marilda Reis', 'Tesoureira geral'), casas: [['fam', 'tesoureira geral']], nivel: 'geral', onde: 'a Igreja toda' },
  celia: { u: r42P('CN', 'Ir. Célia Nunes', 'Líder da Área 2'), casas: [['fam', 'líder de área']], nivel: 'area', onde: 'Área 2' },
  ivo: { u: r42P('IG', 'Pb. Ivo Gomes', 'Líder local'), casas: [['fam', 'líder local']], nivel: 'local', onde: 'Cidade Jardim' },
  ednaldo: { u: r42P('EF', 'Ednaldo Farias', 'Membro · Monte Sião'), casas: [['fam', 'membro']], nivel: 'eu', onde: 'Monte Sião' },
  rute: { u: r42P('RA', 'Ir. Rute Amorim', 'Líder geral'), casas: [['cri', 'líder geral']], nivel: 'geral', onde: 'a Igreja toda' },
  keila: { u: r42P('KS', 'Ir. Keila Sena', 'Líder da Área 2'), casas: [['cri', 'líder de área']], nivel: 'area', onde: 'Área 2' },
  talita: { u: r42P('TN', 'Ir. Talita Nunes', 'Cuida dos Pequenos'), casas: [['cri', 'na sala']], nivel: 'sala', onde: 'Vila Nova' },
  debora: { u: r42P('DL', 'Débora Lima', 'Membro · Vila Nova'), casas: [['cri', 'mãe']], nivel: 'eu', onde: 'Vila Nova' }
});
// os itens próprios: [ícone, nome, tela, quem vê]
const R46_EXTRA = {
  fam: [['pessoas', 'Cursos e encontros', 'cursos', 'geral area local'], ['coracao', 'Apoio às famílias', 'apoio', 'geral area local']],
  cri: [['escudo', 'Entrada e saída', 'sala', 'geral area local'], ['check', 'Quem pode servir', 'servir', 'geral area local'], ['sol', 'EBF', 'ebf', 'geral local'], ['pessoa', 'Apresentações', 'apres', 'local'], ['transferir', 'Mudam de idade', 'idade', 'geral local']]
};
const R46_SO = { talita: [['escudo', 'A minha sala', 'sala'], ['check', 'Os meus papéis', 'servir']], debora: [['pessoas', 'Meus filhos', 'filhos'], ['sol', 'Inscrições', 'ebf']], ednaldo: [['pessoas', 'Cursos e encontros', 'encontro'], ['calendario', 'As minhas inscrições', 'encontro']] };
const R46_COMUM = { fam: { inicio: 'inicio', lideres: 'lider', agenda: 'agenda', rel: 'rel', resultados: 'result' }, cri: { inicio: 'inicio', rel: 'rel' } };
// a tela: k pode trazer o passo ("ivo:2"); as ligações r42-* vão para a tela desta página, quando há
function r46Tela(kp, ativo, d, o, ...partes) {
  const k = kp.split(':')[0], V = R42_V[k], c = o.casa || V.casas[0][0], so = R46_SO[k], liga = n => `r46-${c}-${n}`;
  const guarda = R42_CASAS[c].extra, menu = R42_MENU.slice();
  R42_CASAS[c].extra = so ? [] : !R46_EXTRA[c] ? guarda : R46_EXTRA[c].filter(x => x[3].includes(V.nivel)).map(x => [x[0], x[1], liga(x[2])]);
  if (so) { R42_MENU.length = 0; so.forEach(x => R42_MENU.push([x[0], x[1], liga(x[2])])); }
  let h = r42Tela(k, ativo, d, o, ...partes);
  R42_CASAS[c].extra = guarda; if (so) { R42_MENU.length = 0; R42_MENU.push(...menu); }
  if (V.nivel === 'eu') h = h.replace(/<em>Departamentos e Secretarias<\/em><strong>[^<]*<\/strong><span>[^<]*<\/span>/, `<em>A minha página</em><strong>Meu Painel</strong><span>${V.u.nome}</span>`).replace(/(<div class="alto">)[^<]*/, '$1Meu Painel');
  return h.replace(/data-ir="r42-(\w+)"/g, (m, x) => ((R46_COMUM[c] || {})[x] ? `data-ir="${liga(R46_COMUM[c][x])}"` : m));
}
// a página do site, pelo link, para quem não entra no sistema
function r46Site(d, o, ...partes) {
  const cel = ehCel(d), corpo = `<div class="cabs">${r42Logo(36)}IEADESPA</div><div class="corpo"><div class="tt"><div><h1>${o.t}</h1><p>${o.s}</p></div></div>${partes.join('')}</div>`;
  return cel ? `<div style="width:360px;height:780px;display:flex;flex-direction:column;background:#000"><div class="d42 cel site"><div class="topo-c"><div class="st"><span>9:41</span><i style="width:22px;height:10px;border-radius:3px;border:1.5px solid #fff"></i></div></div>${corpo}</div>${R42_BARRA}</div>` : `<div class="d42 site">${corpo}</div>`;
}
const r46Passo = k => k.split(':')[1] || '1';

/* ---------------- as peças ---------------- */
const r46Ico = (n, cor = '') => `<i class="sig ${cor}">${r42Ic(n, 17)}</i>`;
const r46Mq = (t, on, s, dir) => r42Lin(`<i class="mq${on ? ' on' : ''}">${on ? r42Ic('check', 16, '#fff', 3) : ''}</i>`, t, s, dir);
const r46Esc = (L, on, n) => `<div class="esc" style="--n:${n || L.length}">${L.map(x => `<span class="${(Array.isArray(on) ? on.includes(x) : x === on) ? 'on' : ''}">${x}</span>`).join('')}</div>`;
const r46Cuida = t => `<span class="cuida">${r42Ic('alerta', 14, '#991B1B', 2.2)}${t}</span>`;
const r46Fatos = L => L.map(x => `<div class="lin" style="min-height:38px"><div style="display:grid;grid-template-columns:minmax(0,40fr) minmax(0,60fr);gap:10px;align-items:center"><small>${x[0]}</small><b>${x[1]}</b></div></div>`).join('');
const r46Senha = (L, cls = '', foco = -1) => `<div class="senha ${cls}">${[0, 1, 2, 3].map(i => `<i class="${i === foco ? 'foco' : ''}">${L[i] || ''}</i>`).join('')}</div>`;
const r46Cal = (ini, n, hoje, E) => `<div class="cal">${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map(x => `<b>${x}</b>`).join('')}${Array.from({ length: ini }, () => '<span class="fora"></span>').join('')}${Array.from({ length: n }, (_, i) => `<span class="${i + 1 === hoje ? 'hoje' : ''}">${i + 1}${(E[i + 1] || []).map(x => `<i class="${x[1] || ''}" title="${x[0]}">${x[0]}</i>`).join('')}</span>`).join('')}</div>`;
// as três cores das pessoas, com outra legenda
const r46Tres = (rot, L, r) => r42Leg(rot.map((x, i) => [x, R42_PES[i][1]])) + r42Pilha(L, { r });
const r46Ok = (n, a, b) => { if (a !== b) throw new Error(`conta que não fecha na 46: ${n}: ${a} × ${b}`); };

/* ---------------- o mundo da Família ---------------- */
// [área, congregações, todos crentes, com quem não é, um só membro, líder de área, com líder local, enviados, casais assistidos de março, de fevereiro, pedidos de apoio abertos, há mais de 7 dias]
const R46_FA = [['Área 1', 11, 152, 74, 36, 'Pb. Davi Moura', 8, 6, 19, 17, 9, 1], ['Área 2', 12, 156, 75, 37, 'Ir. Célia Nunes', 8, 5, 21, 18, 11, 2], ['Área 3', 10, 135, 64, 32, '', 8, 5, 14, 16, 8, 0], ['Área 4', 12, 155, 74, 38, 'Dc. Elias Torres', 9, 5, 20, 18, 11, 3]];
// as 12 da Área 2: [congregação, famílias, líder local, situação de abril, casais assistidos de março, de fevereiro]
const R46_F2 = [['Vila Nova', 31, '', 'falta', 2, 2], ['Cidade Jardim', 38, 'Pb. Ivo Gomes', 'rasc', 4, 3], ['Bela Vista', 14, '', 'falta', 0, 1], ['Jardim Ipê', 25, 'Ir. Laura Pinto', 'env', 3, 2], ['Monte Sião', 34, 'Dc. Rubens Farias', 'env', 4, 3], ['Nova Esperança', 22, 'Ir. Cíntia Ramos', 'aceito', 2, 2], ['Boas Novas', 17, 'Dc. Otávio Lins', 'rasc', 1, 1], ['Monte Carmelo', 24, 'Pb. Nilo Dias', 'env', 2, 2], ['Vale da Bênção', 11, '', 'falta', 0, 0], ['Santa Rita', 20, 'Ir. Vilma Faria', 'falta', 1, 1], ['Parque Verde', 22, 'Dc. Caio Nunes', 'env', 2, 1], ['Recanto', 10, '', 'falta', 0, 0]];
/* ---------------- o mundo das Crianças ---------------- */
// [área, congregações, crianças, com líder local, enviados, cultos de março, de fevereiro, podem servir, vencem em 60 dias, parados, fizeram 12 em abril, fazem até julho, com EBF marcada, inscritos]
const R46_CA = [['Área 1', 11, 296, 10, 8, 66, 61, 82, 9, 6, 4, 11, 7, 268], ['Área 2', 12, 262, 11, 8, 71, 66, 74, 12, 8, 3, 9, 8, 251], ['Área 3', 10, 271, 8, 7, 60, 60, 71, 8, 7, 3, 9, 5, 212], ['Área 4', 12, 313, 11, 7, 71, 64, 91, 12, 6, 4, 12, 8, 285]];
{
  const S = r42Soma, O = k => R42_OITO.find(x => x[0] === k), f = O('fam'), c = O('cri');
  const fam = R46_FA.map(x => x[2] + x[3] + x[4]);
  r46Ok('famílias', fam.reduce((a, b) => a + b), f[1]); r46Ok('famílias da Área 2', fam[1], 268); r46Ok('famílias da Área 2, uma a uma', S(R46_F2, 1), 268);
  r46Ok('Família: enviados', S(R46_FA, 7), f[3]); r46Ok('Família: sem líder', 45 - S(R46_FA, 6), f[4]); r46Ok('casais de março', S(R46_FA, 8), f[6]); r46Ok('casais de fevereiro', S(R46_FA, 9), f[7]);
  r46Ok('casais da Área 2', S(R46_F2, 4), 21); r46Ok('casais da Área 2, fevereiro', S(R46_F2, 5), 18); r46Ok('sem líder na Área 2', R46_F2.filter(x => !x[2]).length, 4); r46Ok('enviados na Área 2', R46_F2.filter(x => x[3] === 'env' || x[3] === 'aceito').length, 5);
  r46Ok('crianças', S(R46_CA, 2), c[1]); r46Ok('Crianças: sem líder', 45 - S(R46_CA, 3), c[4]); r46Ok('Crianças: enviados', S(R46_CA, 4), c[3]); r46Ok('Crianças: cultos', S(R46_CA, 5), c[6]); r46Ok('Crianças: cultos de fevereiro', S(R46_CA, 6), c[7]);
}
