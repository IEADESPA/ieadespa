/* ================= RODADA 39, O CONSOLIDADO REFEITO (18/12/2026, à noite): as pessoas, os cultos e as ações ================= */
// Observação dele (escolhas, r39-consolidado, v2): o consolidado focava demais no dinheiro. A Geral (a Secretaria Geral e o
// Presidente), o pastor da área e o dirigente precisam do TOTAL: quantas pessoas em cada departamento, quantas em comunhão, quantos
// congregados, o total de cultos realizados, as ações e as COMPARAÇÕES (com o mês anterior, com o mesmo mês do ano passado, entre
// áreas, congregações e departamentos). O dinheiro vira uma faixa pequena no pé. O mês a mês (que ele aprovou) não muda.
// Gráficos pela habilidade dataviz: as 2 cores validadas (#2563EB e #BE185D) e um cinza de contexto só para "sem comunhão" (fatia
// pequena, sempre no fim, com legenda e a tabela ao lado); 2px entre as partes; ponta arredondada; rótulo só no total e no mês atual.
// Os números batem: o campo (45 congregações) = a soma das 4 áreas; a Área 2 = a soma das 12; Vila Nova é uma das 12.

/* ---------------- quem está vendo: o pastor da área ---------------- */
R39_NIV.jonas = [{ ini: 'JR', nome: 'Pr. Jonas Ribeiro', papel: 'Pastor da Área 2' }, 'Área 2 · 12 congregações · os 8', 'area'];

/* ---------------- as peças ---------------- */
const R39X_CINZA = '#64748B';
const R39X_PES = [['Em comunhão', R39_COR.g], ['Congregados', R39_COR.l], ['Sem comunhão', R39X_CINZA]];
const r39xN = v => v === '' ? R39_TRACO : v.toLocaleString('pt-BR');
const r39xDif = v => v > 0 ? `+${v.toLocaleString('pt-BR')}` : v < 0 ? `−${(-v).toLocaleString('pt-BR')}` : '0';
const r39xCmp = (p, v, t) => `<span style="font-size:11.5px;color:${p.suave};white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><strong style="color:${p.titulo};font-variant-numeric:tabular-nums">${r39xDif(v)}</strong> sobre ${t}</span>`;
// os totais: [valor, rótulo, diferença sobre janeiro, diferença sobre fevereiro de 2026]
const r39xTot = (p, L, cols, cel) => `<div style="display:grid;grid-template-columns:repeat(${cols || L.length},minmax(0,1fr));gap:${cel ? 8 : 10}px;flex:none">${L.map(x => `<div style="background:${p.sup};border:1px solid ${p.borda};border-radius:12px;padding:${cel ? '7px 10px' : '9px 12px'};display:flex;flex-direction:column;gap:1px;min-width:0"><span style="font-size:12px;color:${p.suave};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[1]}</span><strong style="font-size:${cel ? 19 : 22}px;font-weight:800;color:${p.titulo};font-variant-numeric:tabular-nums;line-height:1.2">${x[0]}</strong>${r39xCmp(p, x[2], 'janeiro')}${r39xCmp(p, x[3], 'fev/2026')}</div>`).join('')}</div>`;
// as pessoas empilhadas: L = [[rótulo, [em comunhão, congregados, sem comunhão]]]; o total na ponta
function r39xPilha(p, L, o = {}) {
  const cores = R39X_PES.map(x => x[1]), soma = v => v.reduce((a, b) => a + b, 0);
  const max = Math.max(...L.map(x => soma(x[1]))) * (o.folga || 1.2);
  const linha = x => { const ult = x[1].reduce((u, v, i) => v ? i : u, -1);
    return `<div style="display:grid;grid-template-columns:${o.rot || 104}px minmax(0,1fr);gap:10px;align-items:center;height:${o.alt || 24}px"><span style="font-size:12.5px;font-weight:600;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[0]}</span><div style="display:flex;align-items:center;gap:2px;min-width:0;border-left:1px solid ${p.borda};height:100%">${x[1].map((v, i) => v ? `<span style="height:${o.esp || 14}px;width:${(v / max * 100).toFixed(2)}%;background:${cores[i]};border-radius:${i === ult ? '0 4px 4px 0' : '0'};flex:none"></span>` : '').join('')}<span style="margin-left:6px;font-size:12px;font-weight:700;color:${p.titulo};white-space:nowrap;font-variant-numeric:tabular-nums">${r39xN(soma(x[1]))}</span></div></div>`; };
  return `<div style="display:flex;flex-direction:column;gap:${o.gap || 4}px">${L.map(linha).join('')}</div>`;
}
// o par: o mês de agora (azul, com o número e a diferença) e o de comparar (rosa, logo abaixo): L = [[rótulo, agora, antes]]
function r39xPar(p, L, o = {}) {
  const max = Math.max(...L.flatMap(x => [x[1], x[2]])) * (o.folga || 1.3), w = v => (v / max * 100).toFixed(2);
  return `<div style="display:flex;flex-direction:column;gap:${o.gap || 6}px">${L.map(x => `<div style="display:grid;grid-template-columns:${o.rot || 104}px minmax(0,1fr);gap:10px;align-items:center"><span style="font-size:12.5px;font-weight:600;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[0]}</span><div style="display:flex;flex-direction:column;gap:2px;min-width:0;border-left:1px solid ${p.borda};padding:1px 0"><div style="display:flex;align-items:center;min-width:0;height:11px"><span style="height:10px;width:${w(x[1])}%;background:${R39_COR.g};border-radius:0 4px 4px 0;flex:none"></span><span style="margin-left:6px;font-size:11.5px;font-weight:700;color:${p.titulo};white-space:nowrap;font-variant-numeric:tabular-nums">${r39xN(x[1])} <span style="font-weight:600;color:${p.suave}">${x[1] === x[2] ? 'igual' : r39xDif(x[1] - x[2])}</span></span></div><div style="display:flex;align-items:center;height:11px"><span style="height:10px;width:${w(x[2])}%;background:${R39_COR.l};border-radius:0 4px 4px 0;flex:none"></span></div></div></div>`).join('')}</div>`;
}
// a faixa do dinheiro, pequena, no pé
const r39xDin = (p, txt, cel) => `<div style="display:flex;align-items:center;gap:10px;padding:${cel ? '7px 10px' : '8px 14px'};border:1px dashed ${p.campoBorda};border-radius:12px;min-width:0;flex:none">${ic('recibo', p.icone, 16, 2)}<span style="font-size:12.5px;font-weight:700;color:${p.titulo};white-space:nowrap;flex:none">O dinheiro${cel ? '' : ' do mês'}</span><span style="flex:1;min-width:0;font-size:12.5px;color:${p.texto};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${txt}</span>${cel ? '' : r39Link(p, 'Ver o dinheiro de cada um')}</div>`;
// as secretarias contam o que fazem: [sigla, nome, o número, o detalhe, a diferença sobre janeiro]
const r39xSec = (p, L, cel) => r32Car(p, 'As secretarias contam', r20Nota(p, 'sobre janeiro'), `<div style="display:flex;flex-direction:column">${L.map((x, i) => `<div style="display:flex;align-items:center;gap:10px;padding:${cel ? 4 : 5}px 0;${i ? `border-top:1px solid ${p.linha};` : ''}">${r39Sigla(p, x[0], 26)}<div style="flex:1;min-width:0;line-height:1.25"><div style="font-size:13px;font-weight:700;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[2]}</div><div style="font-size:11.5px;color:${p.suave};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[1]} · ${x[3]}</div></div><strong style="font-size:12.5px;color:${p.titulo};font-variant-numeric:tabular-nums;flex:none">${r39xDif(x[4])}</strong></div>`).join('')}</div>`, cel);
const r39xMini = t => t.replace(/border-radius:14px;overflow:hidden;flex:none/, 'border-radius:10px;overflow:hidden;flex:none');
const r39xTopo = (p, t, s, dir) => r18Tit(p, t, s, dir || `${m8Nivel(p, 'Fevereiro de 2027')}${m8Linha(p, 'Imprimir', 'imprimir')}`);
const r39xAbas = (p, ativo, cel) => `<div style="${cel ? '' : 'width:440px;'}flex:none">${r37Pils(p, [['O total'], ['Cultos e ações'], ['As áreas']], ativo)}</div>`;
const R39X_LEG_PES = p => r39Leg(p, R39X_PES);
const r39xLegPar = (p, a, b) => r39Leg(p, [[a, R39_COR.g], [b, R39_COR.l]]);

/* ---------------- os dados de mentira, fevereiro de 2027 ---------------- */
// o campo: os 4 departamentos [nome, em comunhão, congregados, sem comunhão, × jan, × fev/2026]; a UCADESPA conta as crianças como
// congregados (é o campo dela); em comunhão em fev/2026 e em janeiro, para o par
const R39X_DEP = [['UCADESPA', 0, 1120, 0, 9, 96], ['UMADESPA', 1072, 267, 41, 28, 131], ['USADESPA', 1388, 106, 46, 4, 118], ['UHADESPA', 842, 87, 31, -3, 67]];
const R39X_COM = [['UMADESPA', 1072, 1001], ['USADESPA', 1388, 1318], ['UHADESPA', 842, 825]];
const R39X_SEC = [['SEMI', 'SEMIADESPA', '310 no discipulado', '214 no I · 96 no II', 12], ['EBD', 'EBD', '3.650 matriculados', '2.904 presentes em média', 41], ['FAM', 'Família', '1.020 famílias', '388 com alguém não crente', 6], ['AF', 'Ação da Fé', '480 cestas', '4.320 kg de alimentos', 22]];
// as ações do campo: [sigla, nome, cultos, casas, evangelizados, integração, eventos]
const R39X_ACO = [['UCA', 'UCADESPA', 113, 210, 164, 31, 38], ['UMA', 'UMADESPA', 214, 340, 251, 58, 52], ['USA', 'USADESPA', 249, 520, '', 17, 41], ['UHA', 'UHADESPA', 228, 180, '', 24, 22], ['SEMI', 'SEMIADESPA', 118, 690, 812, 96, 47], ['AF', 'Ação da Fé', '', '', '', 9, 30], ['EBD', 'EBD', 180, '', '', 40, 12], ['FAM', 'Família', '', 260, '', 14, 25]];
const R39X_CULTOS = [['UCADESPA', 113, 108], ['UMADESPA', 214, 203], ['USADESPA', 249, 240], ['UHADESPA', 228, 214], ['SEMIADESPA', 118, 102], ['EBD', 180, 180]];
// as 4 áreas: [área, congregações, pessoas, em comunhão, congregados, sem comunhão, cultos, casas, integração, aceitos, de]
const R39X_AREAS = [['Área 1', 10, 1460, 990, 440, 30, 290, 560, 74, 80, 80], ['Área 2', 12, 1330, 868, 428, 34, 300, 610, 82, 96, 96], ['Área 3', 11, 1150, 752, 370, 28, 262, 540, 69, 87, 88], ['Área 4', 12, 1060, 692, 342, 26, 250, 490, 64, 96, 96]];
const R39X_AREAS_COM = [['Área 1', 990, 941], ['Área 2', 868, 812], ['Área 3', 752, 730], ['Área 4', 692, 661]];
const R39X_AREAS_CUL = [['Área 1', 290, 276], ['Área 2', 300, 281], ['Área 3', 262, 250], ['Área 4', 250, 240]];
const R39X_AREAS_INT = [['Área 1', 74, 66], ['Área 2', 82, 71], ['Área 3', 69, 60], ['Área 4', 64, 54]];
// as 12 congregações da Área 2, os 8 juntos: [congregação, em comunhão, congregados, sem comunhão, cultos, casas, integração]
const R39X_A2 = [['Monte Sião', 124, 60, 4, 34, 92, 12], ['Jardim Ipê', 86, 43, 3, 28, 66, 9], ['Parque Verde', 84, 41, 3, 27, 64, 8], ['Vila Nova', 81, 41, 4, 24, 60, 9], ['Monte Carmelo', 78, 39, 3, 26, 58, 8], ['Cidade Jardim', 74, 37, 3, 25, 56, 7], ['Boas Novas', 69, 34, 3, 24, 50, 6], ['Santa Rita', 65, 32, 3, 23, 46, 6], ['Nova Esperança', 63, 31, 2, 23, 42, 6], ['Vale da Bênção', 56, 28, 2, 22, 30, 4], ['Bela Vista', 51, 25, 2, 22, 24, 4], ['Recanto', 37, 17, 2, 22, 22, 3]];
// Vila Nova: os 4 departamentos e as ações dos 8
const R39X_VN = [['UCADESPA', [0, 28, 0]], ['UMADESPA', [31, 7, 2]], ['USADESPA', [31, 4, 1]], ['UHADESPA', [19, 2, 1]]];
const R39X_VN_SEC = [['SEMI', 'SEMIADESPA', '9 no discipulado', '6 no I · 3 no II', 1], ['EBD', 'EBD', '86 matriculados', '62 presentes em média', 3], ['FAM', 'Família', '24 famílias', '9 com alguém não crente', 0], ['AF', 'Ação da Fé', '12 cestas', '108 kg de alimentos', 2]];
const R39X_VN_CUL = [['UCADESPA', 2, 2], ['UMADESPA', 5, 4], ['USADESPA', 5, 5], ['UHADESPA', 5, 4], ['SEMIADESPA', 3, 3], ['EBD', 4, 4]];
// [ação, UCA, UMA, USA, UHA, SEMI, AF, EBD, FAM, os 8]
const R39X_VN_ACO = [['Cultos', 2, 5, 5, 5, 3, '', 4, '', 24], ['Casas visitadas', 6, 10, 14, 5, 18, '', '', 7, 60], ['Evangelizados', 3, 9, '', '', 11, '', '', '', 23], ['Integração', 1, 3, 0, 1, 3, 0, 1, 0, 9], ['Eventos', 1, 2, 1, 0, 2, 1, 0, 1, 8]];

/* ---------------- o dirigente: o total de Vila Nova ---------------- */
function r39xLocal(p, cel) {
  const tot = r39xTot(p, [['126', 'Pessoas', 3, 11], ['81', 'Em comunhão', 1, 7], ['41', 'Congregados', 2, 5], ['24', 'Cultos realizados', 2, 5], ['60', 'Casas visitadas', 6, 14], ['9', 'Integração', 3, 4]].filter((x, i) => !cel || [0, 1, 2, 3].includes(i)), cel ? 2 : 6, cel);
  const pes = (c, mais = '') => r32Car(p, 'Pessoas por departamento', '', R39X_LEG_PES(p) + r39xPilha(p, R39X_VN, { rot: c ? 84 : 92, alt: c ? 20 : 24 }) + mais, c);
  const din = c => r39xDin(p, c ? 'R$ 1.195,00 · R$ 260,00 para a Geral' : 'R$ 1.195,00 nos 8 · R$ 260,00 para a Geral · R$ 935,00 no local, pela regra de cada um', c);
  if (cel) return r39Cel(p, 'Vila Nova · fevereiro', `${tot}${pes(1)}${r20Nota(p, 'Cultos 24 · casas visitadas 60 · evangelizados 23 · eventos 8, nos 8.')}${din(1)}`);
  const tit = r39xTopo(p, 'Consolidado de fevereiro · Vila Nova', 'os 8, aceitos · comparado com janeiro e com fevereiro de 2026');
  const cul = r32Car(p, 'Cultos realizados por departamento', '', r39xLegPar(p, 'Fevereiro', 'Janeiro') + r39xPar(p, R39X_VN_CUL, { rot: 92, gap: 5 }));
  const aco = r39xMini(r39Tab(p, 'minmax(0,1.25fr) repeat(9,minmax(0,1fr))', ['As ações dos 8', 'UCADESPA', 'UMADESPA', 'USADESPA', 'UHADESPA', 'SEMIADESPA', 'Ação da Fé', 'EBD', 'Família', 'Os 8'], R39X_VN_ACO.map(x => [x[0], ...x.slice(1).map((v, i) => i === 8 ? `<strong style="color:${p.titulo}">${r39xN(v)}</strong>` : r39xN(v))]), { alt: 26, dir: 1 }));
  return r39Casca(p, 'abel', 'Consolidado', `${tit}${tot}${r17Dois(pes(0, `<div style="border-top:1px solid ${p.linha};margin-top:4px;padding-top:8px">${r39LeGrade(p, R39X_VN_SEC.map(x => [`${x[1]} · ${x[3]}`, x[2]]), 2)}</div>`), cul, '1fr 1fr')}${aco}${din(0)}`);
}

/* ---------------- o pastor da área: as 12 congregações, os 8 juntos ---------------- */
function r39xArea(p, cel) {
  const tot = r39xTot(p, [['1.330', 'Pessoas', 11, 98], ['868', 'Em comunhão', 6, 56], ['428', 'Congregados', 4, 38], ['300', 'Cultos realizados', 19, 41], ['610', 'Casas visitadas', 28, 77], ['82', 'Integração', 9, 16]].filter((x, i) => !cel || [0, 1, 2, 3].includes(i)), cel ? 2 : 6, cel);
  const pes = c => r32Car(p, 'Pessoas por congregação', '', R39X_LEG_PES(p) + r39xPilha(p, R39X_A2.slice(0, c ? 7 : 12).map(x => [x[0], [x[1], x[2], x[3]]]), { rot: c ? 100 : 110, alt: c ? 19 : 20, gap: 3, esp: 12 }), c);
  const din = c => r39xDin(p, c ? 'R$ 10.480,00 · R$ 2.096,00 para a Geral' : 'R$ 10.480,00 nos 8 das 12 · R$ 2.096,00 para a Geral · R$ 8.384,00 no local, pela regra de cada um', c);
  if (cel) return r39Cel(p, 'Área 2 · fevereiro', `${tot}${pes(1)}${r20Nota(p, '+ 5 congregações · cultos 300 · casas 610, nas 12.')}${din(1)}`);
  const tit = r39xTopo(p, 'Consolidado de fevereiro · Área 2', 'as 12 congregações, os 8 juntos · comparado com janeiro e com fevereiro de 2026');
  const tab = r39xMini(r39Tab(p, 'minmax(0,1fr) 88px 86px 52px 50px 76px', ['', 'Em comunhão', 'Congregados', 'Cultos', 'Casas', 'Integração'], R39X_A2.map(x => [x[0], x[1], x[2], x[4], x[5], x[6]]).concat([['Área 2', 868, 428, 300, 610, 82]]), { alt: 23, total: 1, dir: 1 }));
  return r39Casca(p, 'jonas', 'Consolidado', `${tit}${tot}${r17Dois(pes(0), tab, '1fr 1.32fr')}${din(0)}`);
}

/* ---------------- a Secretaria Geral (e o Presidente): o total do campo ---------------- */
function r39xGeral(p, cel) {
  const tot = r39xTot(p, [['5.000', 'Pessoas', 38, 412], ['3.302', 'Em comunhão', 21, 158], ['1.580', 'Congregados', 15, 240], ['118', 'Sem comunhão', 2, 14], ['1.102', 'Cultos realizados', 55, 134], ['289', 'Integração', 38, 56]].filter((x, i) => !cel || [0, 1, 2, 4].includes(i)), cel ? 2 : 6, cel);
  const pes = c => r32Car(p, 'Pessoas por departamento', '', R39X_LEG_PES(p) + r39xPilha(p, R39X_DEP.map(x => [x[0], [x[1], x[2], x[3]]]), { rot: c ? 88 : 100, alt: c ? 20 : 26 }), c);
  const din = c => r39xDin(p, c ? 'R$ 39.690,00 · R$ 7.964,50 para a Geral' : 'R$ 39.690,00 nos 8 · R$ 7.964,50 para a Geral · R$ 31.725,50 no local, pela regra de cada um', c);
  if (cel) return r39Cel(p, 'O campo · fevereiro', `${r39xAbas(p, 'O total', 1)}${tot}${pes(1)}${din(1)}`);
  const tit = r39xTopo(p, 'Consolidado de fevereiro · o campo todo', '45 congregações · 359 de 360 aceitos · comparado com janeiro e com fevereiro de 2026');
  const tab = r39xMini(r39Tab(p, 'minmax(0,1fr) 86px 84px 50px 70px 76px', ['', 'Em comunhão', 'Congregados', 'Total', '× janeiro', '× fev/2026'], R39X_DEP.map(x => [x[0], r39xN(x[1] || ''), r39xN(x[2]), r39xN(x[1] + x[2] + x[3]), r39xDif(x[4]), r39xDif(x[5])]).concat([['Os 4', '3.302', '1.580', '5.000', '+38', '+412']]), { alt: 27, total: 1, dir: 1 }));
  const com = r32Car(p, 'Em comunhão · fevereiro de 2027 e de 2026', '', r39xLegPar(p, 'fev/2027', 'fev/2026') + r39xPar(p, R39X_COM, { rot: 100 }));
  const esq = `<div style="display:flex;flex-direction:column;gap:10px;min-width:0">${pes(0)}${r39xSec(p, R39X_SEC)}</div>`, dir = `<div style="display:flex;flex-direction:column;gap:10px;min-width:0">${tab}${com}</div>`;
  return r39Casca(p, 'miriam', 'Consolidado', `${tit}${r39xAbas(p, 'O total')}${tot}${r17Dois(esq, dir, '1fr 1.28fr')}${din(0)}`);
}
function r39xAcoes(p, cel) {
  const tot = r39xTot(p, [['1.102', 'Cultos realizados', 55, 134], ['2.200', 'Casas visitadas', 104, 290], ['1.227', 'Evangelizados', 63, 177], ['289', 'Integração', 38, 56], ['267', 'Eventos', 26, 37]].filter((x, i) => !cel || i < 4), cel ? 2 : 5, cel);
  const cul = c => r32Car(p, 'Cultos realizados por departamento', '', r39xLegPar(p, 'Fevereiro', 'Janeiro') + r39xPar(p, R39X_CULTOS, { rot: c ? 84 : 92, gap: c ? 4 : 6 }), c);
  if (cel) return r39Cel(p, 'O campo · fevereiro', `${r39xAbas(p, 'Cultos e ações', 1)}${tot}${cul(1)}`);
  const tit = r39xTopo(p, 'Consolidado de fevereiro · os cultos e as ações', 'os 8 nas 45 congregações · comparado com janeiro e com fevereiro de 2026');
  const vem = r32Car(p, 'De onde vêm os 1.102 cultos', '', r31Fatos(p, [['Orações', '616 · os 4 departamentos'], ['Tardes de louvor', '86 · USADESPA e UHADESPA'], ['Evangelísticos', '118 · SEMIADESPA'], ['Extras', '102 · os 4 departamentos'], ['EBDs', '180 · 4 domingos nas 45']]));
  const tab = r39xMini(r39TabGrupos(p, R39X_ACO, 'minmax(0,1fr) 50px 48px 94px 76px 56px', ['', 'Cultos', 'Casas', 'Evangelizados', 'Integração', 'Eventos'], x => [x[1], r39xN(x[2]), r39xN(x[3]), r39xN(x[4]), x[5], x[6]], { total: ['Os 8', '1.102', '2.200', '1.227', 289, 267], alt: 27 }));
  const esq = `<div style="display:flex;flex-direction:column;gap:10px;min-width:0">${cul(0)}${vem}</div>`;
  return r39Casca(p, 'miriam', 'Consolidado', `${tit}${r39xAbas(p, 'Cultos e ações')}${tot}${r17Dois(esq, tab, '1fr 1.15fr')}`);
}
function r39xAreas(p, cel) {
  const com = c => r32Car(p, 'Em comunhão por área', '', r39xLegPar(p, 'fev/2027', 'fev/2026') + r39xPar(p, R39X_AREAS_COM, { rot: c ? 56 : 64, folga: c ? 1.3 : 1.42 }), c);
  const cul = c => r32Car(p, 'Cultos realizados por área', '', r39xLegPar(p, 'Fevereiro', 'Janeiro') + r39xPar(p, R39X_AREAS_CUL, { rot: c ? 56 : 64, folga: 1.42 }), c);
  const int = r32Car(p, 'Integração por área', '', r39xLegPar(p, 'Fevereiro', 'Janeiro') + r39xPar(p, R39X_AREAS_INT, { rot: 64, folga: 1.42 }));
  if (cel) return r39Cel(p, 'O campo · fevereiro', `${r39xAbas(p, 'As áreas', 1)}${com(1)}${r16aListaCel(p, R39X_AREAS.map(x => [`${x[0]} · ${x[1]} congregações`, `${r39xN(x[2])} pessoas · ${x[6]} cultos · ${(x[6] / x[1]).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por congregação`, '']))}`);
  const tit = r39xTopo(p, 'Consolidado de fevereiro · as 4 áreas lado a lado', 'os 8 juntos · as áreas têm tamanhos diferentes: compare também “por congregação”');
  const tab = r39xMini(r39Tab(p, 'minmax(0,1fr) 100px 70px 96px 92px 56px 120px 60px 90px', ['', 'Congregações', 'Pessoas', 'Em comunhão', 'Congregados', 'Cultos', 'Por congregação', 'Casas', 'Relatórios'], R39X_AREAS.map(x => [x[0], x[1], r39xN(x[2]), x[3], x[4], x[6], (x[6] / x[1]).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), x[7], `${x[9]} de ${x[10]}`]).concat([['O campo', 45, '5.000', '3.302', '1.580', '1.102', '24,5', '2.200', '359 de 360']]), { alt: 30, total: 1, dir: 1 }));
  return r39Casca(p, 'miriam', 'Consolidado', `${tit}${r39xAbas(p, 'As áreas')}<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;align-items:start">${com(0)}${cul(0)}${int}</div>${tab}${r20Nota(p, 'Área 3: 87 de 88 aceitos (1 devolvido à Geral do departamento; conta em fevereiro quando for aceito). “Por congregação” = os cultos da área divididos pelas congregações dela.')}`);
}
const r39Cons3 = (p, k, d) => { const cel = ehCel(d); return k === 'area' ? r39xArea(p, cel) : k === 'geral' ? r39xGeral(p, cel) : k === 'acoes' ? r39xAcoes(p, cel) : k === 'areas' ? r39xAreas(p, cel) : k === 'meses' ? r39ConsMeses2(p, cel) : r39xLocal(p, cel); };
const PERFIS39_CONS3 = [['local', 'Dirigente de Vila Nova · o total da congregação'], ['area', 'Pastor da Área 2 · as 12 congregações'], ['geral', 'Secretaria Geral · o total do campo'], ['acoes', 'Secretaria Geral · os cultos e as ações'], ['areas', 'Secretaria Geral · as 4 áreas lado a lado'], ['meses', 'Líder geral da UMADESPA · mês a mês']];
