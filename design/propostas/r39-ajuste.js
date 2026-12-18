/* ================= RODADA 39, REVISÃO (18/12/2026, à tarde): o que ele pediu nas observações ================= */
// - O painel: separar os DEPARTAMENTOS (focados nas pessoas: UCADESPA, UMADESPA, USADESPA, UHADESPA) das SECRETARIAS (focadas nas
//   ações: SEMIADESPA, Ação da Fé, EBD, Família). A primeira tela da Secretaria Geral é ESCOLHER qual ver; o demonstrativo do
//   dirigente (que ele aprovou) serve também ao Presidente e à Secretaria Geral. O painel do líder local, bem mais completo.
// - O consolidado: um relatório de verdade, com gráfico (a habilidade dataviz: 2 cores validadas, #2563EB a Geral e #BE185D o local,
//   ponta arredondada, 2px entre as partes, rótulo direto só no total, sem dois eixos).
// - O rateio de cada um fica nas regras (r39-campos). A Tesouraria: só a parte da Geral passa por ela; o que não bate volta ao local.

/* ---------------- peças ---------------- */
R39_SIT.corr = ['para corrigir', 'verm'];
R39_NIV.pres = [{ ini: 'SA', nome: 'Pr. Samuel Araújo', papel: 'Presidente' }, 'Os 8 · a Igreja toda', 'sg'];
R39_NIV.davi = [{ ini: 'DA', nome: 'Davi Araújo', papel: 'Líder local · UMADESPA' }, 'UMADESPA · Monte Sião', 'local'];
const R39_DEP = ['UCA', 'UMA', 'USA', 'UHA'], R39_SEC = ['SEMI', 'AF', 'EBD', 'FAM'];
const R39_GRUPO = { dep: 'Departamentos · focados nas pessoas', sec: 'Secretarias · focadas nas ações' };
const R39_COR = { g: '#2563EB', l: '#BE185D' };
const r39K = v => `R$ ${v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
const r39Secao = (p, t, dir = '') => `<div style="display:flex;align-items:center;gap:10px;min-height:22px"><span style="width:4px;height:16px;border-radius:2px;background:${r39Cor(p)};flex:none"></span><strong style="font-size:14px;color:${p.titulo};flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${t}</strong>${dir}</div>`;
const r39Leg = (p, L) => `<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">${L.map(x => `<span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:${p.texto};white-space:nowrap"><span style="width:10px;height:10px;border-radius:3px;background:${x[1]};flex:none"></span>${x[0]}</span>`).join('')}</div>`;
const r39Prog = (p, n, de) => `<div style="display:flex;flex-direction:column;gap:4px"><div style="height:8px;border-radius:4px;background:${p.linha};overflow:hidden"><div style="height:100%;width:${Math.round(n / de * 100)}%;background:${r39Cor(p)};border-radius:0 4px 4px 0"></div></div><span style="font-size:12px;color:${p.suave}"><strong style="color:${p.titulo}">${n} de ${de}</strong> enviados</span></div>`;
// barras empilhadas na horizontal (a Geral junto da base, o local depois): L = [[rótulo, geral, local]] ou ['#', título do grupo]
function r39Empilha(p, L, o = {}) {
  const max = Math.max(...L.filter(x => x[0] !== '#').map(x => x[1] + x[2])) * 1.32;
  const seg = (v, cor, fim) => v ? `<span style="height:${o.esp || 14}px;width:${(v / max * 100).toFixed(2)}%;background:${cor};border-radius:${fim ? '0 4px 4px 0' : '0'};flex:none"></span>` : '';
  return `<div style="display:flex;flex-direction:column;gap:${o.gap || 5}px">${L.map(x => x[0] === '#' ? `<div style="font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:${p.suave};margin-top:3px">${x[1]}</div>` : `<div style="display:grid;grid-template-columns:${o.rot || 112}px minmax(0,1fr);gap:10px;align-items:center;height:${o.alt || 21}px"><span style="font-size:12.5px;font-weight:600;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[0]}</span><div style="display:flex;align-items:center;gap:2px;min-width:0;border-left:1px solid ${p.borda};height:100%">${seg(x[1], R39_COR.g, !x[2])}${seg(x[2], R39_COR.l, 1)}<span style="margin-left:6px;font-size:12px;font-weight:700;color:${p.titulo};white-space:nowrap;font-variant-numeric:tabular-nums">${(o.fmt || r39K)(x[1] + x[2])}</span></div></div>`).join('')}</div>`;
}
// barras simples (uma cor só, sem legenda): L = [[rótulo, valor, marca]]
function r39Barras(p, L, o = {}) {
  const max = Math.max(...L.map(x => x[1])) * 1.25;
  return `<div style="display:flex;flex-direction:column;gap:${o.gap || 4}px">${L.map(x => `<div style="display:grid;grid-template-columns:${o.rot || 112}px minmax(0,1fr);gap:10px;align-items:center;height:${o.alt || 20}px"><span style="font-size:12.5px;font-weight:600;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[0]}</span><div style="display:flex;align-items:center;min-width:0;border-left:1px solid ${p.borda};height:100%"><span style="height:12px;width:${(x[1] / max * 100).toFixed(2)}%;background:${R39_COR.l};border-radius:0 4px 4px 0;flex:none"></span><span style="margin-left:6px;font-size:12px;font-weight:700;color:${p.titulo};white-space:nowrap">${x[1]}</span>${x[2] ? `<span style="margin-left:6px;font-size:11.5px;color:${p.suave};white-space:nowrap">${x[2]}</span>` : ''}</div></div>`).join('')}</div>`;
}
// colunas empilhadas mês a mês (a Geral embaixo, junto da base; o local em cima)
function r39Colunas(p, meses, G, Lc, alt) {
  const max = Math.max(...G.map((g, i) => g + Lc[i])) * 1.15, h = v => Math.round((alt - 20) * v / max);
  return `<div style="display:flex;align-items:flex-end;gap:12px;height:${alt}px;border-bottom:1px solid ${p.borda};padding:0 6px">${meses.map((m, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;min-width:0;height:100%"><span style="font-size:11px;font-weight:700;color:${p.titulo};white-space:nowrap;margin-bottom:2px">${(G[i] + Lc[i]).toLocaleString('pt-BR')}</span><span style="width:72%;max-width:38px;height:${h(Lc[i])}px;background:${R39_COR.l};border-radius:4px 4px 0 0"></span><span style="width:72%;max-width:38px;height:${h(G[i])}px;background:${R39_COR.g}"></span></div>`).join('')}</div><div style="display:flex;gap:12px;padding:4px 6px 0">${meses.map(m => `<span style="flex:1;text-align:center;font-size:11.5px;color:${p.suave}">${m}</span>`).join('')}</div>`;
}
// a linha (uma série, sem legenda): rótulo só no primeiro, no menor e no último
function r39Linha(p, meses, V, w, h, maxY) {
  const t = 18, b = 22, e = 30, d = 26, x = i => e + i * (w - e - d) / (V.length - 1), y = v => t + (h - t - b) * (1 - v / maxY);
  const grade = [0, maxY / 2, maxY].map(v => `<line x1="${e}" x2="${w - d + 10}" y1="${y(v)}" y2="${y(v)}" stroke="${p.linha}" stroke-width="1"/><text x="${e - 6}" y="${y(v) + 4}" font-size="10.5" text-anchor="end" fill="${p.suave}">${v}</text>`).join('');
  const min = V.indexOf(Math.min(...V)), rot = [0, min, V.length - 1];
  const pts = V.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" style="display:block;font-family:inherit">${grade}<polyline points="${pts}" fill="none" stroke="${R39_COR.l}" stroke-width="2" stroke-linejoin="round"/>${V.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4.5" fill="${R39_COR.l}" stroke="${p.sup}" stroke-width="2"/>${rot.includes(i) ? `<text x="${x(i)}" y="${y(v) - 9}" font-size="11.5" font-weight="700" text-anchor="middle" fill="${p.titulo}">${v}</text>` : ''}<text x="${x(i)}" y="${h - 5}" font-size="11" text-anchor="middle" fill="${p.suave}">${meses[i]}</text>`).join('')}</svg>`;
}

/* ---------------- 1. O PAINEL DO MÊS ---------------- */
// o dirigente: o demonstrativo dos 8 de Vila Nova, agora em 2 grupos
function r39PainelAbel2(p, cel) {
  const nums = r39Nums(p, [['4 de 8', 'Enviados', 'nenhum muda mais no local'], ['2', 'Em rascunho', 'UMADESPA e EBD', R17_TONS.ouro[p.e ? 3 : 1]], ['2', 'Não começaram', 'UHADESPA e Família', m8Verm(p)], ['Quarta, 10/03', 'O prazo do local', 'falta 1 dia']].slice(0, cel ? 2 : 4), cel);
  const de = L => R39_OITO.filter(x => L.includes(x[0]));
  if (cel) return r39Cel(p, 'Relatórios de fevereiro', `${nums}${r39Secao(p, 'Departamentos · as pessoas')}${r16aListaCel(p, de(R39_DEP).map(x => [x[1], `${x[2]} · ${x[4]}`, r39Sit(p, x[3])]))}${r39Secao(p, 'Secretarias · as ações')}${r16aListaCel(p, de(R39_SEC).map(x => [x[1], `${x[2]} · ${x[4]}`, r39Sit(p, x[3])]))}`);
  const tit = r18Tit(p, 'Os relatórios de fevereiro · Vila Nova', `os 4 departamentos e as 4 secretarias · o prazo é amanhã · hoje, ${R39_HOJE}`, `${m8Nivel(p, 'Fevereiro de 2027')}`);
  const grade = L => `<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px">${de(L).map(x => r39CartaoDep(p, x)).join('')}</div>`;
  return r39Casca(p, 'abel', 'Painel do mês', `${tit}${nums}${r39Secao(p, R39_GRUPO.dep)}${grade(R39_DEP)}${r39Secao(p, R39_GRUPO.sec)}${grade(R39_SEC)}${r39Faixa(p, 0)}`);
}
// o líder local: o mês dele, completo (o que falta, o dinheiro pela regra, os jovens, os prazos, os meses de antes)
function r39PainelLucas2(p, cel) {
  const passos = [['Quantos são', '40 jovens, do cadastro', 'ok'], ['Ações', '12 casas · 9 evangelizados', 'ok'], ['Eventos e integração', '2 eventos · 3 integrações', 'ok'], ['Dinheiro', 'falta a foto do Pix da Geral', 'agora'], ['Enviar', 'até amanhã, 10/03', 'depois']];
  const mes = r32Car(p, 'Fevereiro: falta só 1 coisa', r39Sit(p, 'rasc'), `${r38Passos(p, cel ? passos.slice(2) : passos)}${r21Ouro(p, 'Pôr a foto do Pix e enviar', 'camera', cel ? 44 : 42)}`, cel);
  const din = r32Car(p, 'O dinheiro de fevereiro', r18Etiq(p, 'pela regra', 'roxo'), `${r31Fatos(p, [['Entradas', 'R$ 200,00 (mensalidades R$ 140,00 · ofertas de culto R$ 60,00)'], ['Vai para a Geral', 'R$ 50,00 (25% do total)'], ['Fica no local', 'R$ 150,00, na conta da igreja']], cel)}`, cel);
  if (cel) return r39Cel(p, 'UMADESPA · Vila Nova', `${r16aAviso(p, '<strong>O prazo é amanhã, quarta, 10/03.</strong> Falta a foto do Pix da Geral.', 'alerta')}${mes}${din}`);
  const nums = r39Nums(p, [['Amanhã, 10/03', 'O seu prazo', 'depois, a área confere', R17_TONS.ouro[p.e ? 3 : 1]], ['40', 'Jovens', '+2 desde janeiro (do cadastro)'], ['R$ 200,00', 'Entradas do mês', 'janeiro: R$ 180,00'], ['3', 'Integrações', 'janeiro: 1']]);
  const jovens = r32Car(p, 'Os seus jovens', r39Orig(p, 'cad'), `${r39Barras(p, [['Em comunhão', 31], ['Sem comunhão', 2], ['Congregados', 7]], { rot: 104 })}${r20Nota(p, 'Mudou alguém? A secretaria acerta no cadastro de Membros.')}`);
  const antes = r32Car(p, 'Os meses anteriores', '', r28Pes(p, r39Sigla(p, 'UMA', 32), 'Janeiro de 2027', 'aceito pela Secretaria Geral em 24/02 · o primeiro no sistema', `<span style="display:flex;gap:10px;align-items:center;flex:none">${r39Sit(p, 'aceito')}${r39Link(p, 'Ver')}</span>`));
  const tit = r18Tit(p, 'A UMADESPA de Vila Nova · fevereiro', `o seu relatório do mês · hoje, ${R39_HOJE}`, `${r18Troca(p, 'local')}`);
  return r39Casca(p, 'lucas', 'Painel do mês', `${tit}${nums}${r17Dois(r18Col(mes, antes), r18Col(din, jovens), '1.15fr 1fr')}${r39Faixa(p, 0)}`);
}
// o cartão de um dos 8 no campo: progresso, rascunho, não começaram, sem líder
const r39CartaoCampo = (p, x, ver) => `<div style="background:${p.sup};border:1px solid ${p.borda};border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:9px;min-width:0"><div style="display:flex;align-items:center;gap:10px;min-width:0">${r39Sigla(p, x[0], 36)}<div style="flex:1;min-width:0;line-height:1.25"><div style="font-size:14.5px;font-weight:700;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[1]}</div><div style="font-size:11.5px;color:${p.suave};white-space:nowrap">${x[7]}</div></div>${ver ? ic('seta', p.link, 18, 2.2) : ''}</div>${r39Prog(p, x[2], 45)}<div style="display:flex;align-items:center;gap:6px;min-width:0">${r18Etiq(p, `${x[3]} rascunho`, 'ouro')}${r18Etiq(p, `${x[4]} sem começar`, 'verm')}</div></div>`;
const R39_FOCO = { UCA: 'as crianças', UMA: 'os jovens', USA: 'as irmãs', UHA: 'os irmãos', SEMI: 'o discipulado', AF: 'as cestas e a ajuda', EBD: 'as aulas de domingo', FAM: 'as famílias' };
const r39Oito = () => R39_SG.map(x => x.concat([R39_FOCO[x[0]]]));
// a Secretaria Geral escolhe qual ver; o Presidente vê o mesmo demonstrativo
function r39PainelCampo(p, cel, k) {
  const sg = k === 'miriam', O = r39Oito(), de = L => O.filter(x => L.includes(x[0]));
  const nums = r39Nums(p, [['226 de 360', 'Enviados', 'os 8 nas 45 congregações'], ['52', 'Em rascunho', '', R17_TONS.ouro[p.e ? 3 : 1]], ['82', 'Não começaram', '38 sem líder local', m8Verm(p)], ['Quarta, 10/03', 'O prazo do local', 'depois, até 25/03, o resto']].slice(0, cel ? 2 : 4), cel);
  if (cel) return r39Cel(p, sg ? 'Escolha o que ver' : 'Os 8 · fevereiro', `${nums}${r39Secao(p, 'Departamentos · as pessoas')}${r16aListaCel(p, de(R39_DEP).map(x => [x[1], `${x[2]} de 45 enviados · ${x[4]} sem começar`, r39Link(p, 'Ver')]))}${r39Secao(p, 'Secretarias · as ações')}${r16aListaCel(p, de(R39_SEC).map(x => [x[1], `${x[2]} de 45 enviados · ${x[4]} sem começar`, r39Link(p, 'Ver')]))}`);
  const tit = r18Tit(p, sg ? 'Os relatórios de fevereiro · escolha qual ver' : 'Os relatórios de fevereiro · a Igreja toda', `os 4 departamentos e as 4 secretarias nas 45 congregações · hoje, ${R39_HOJE}`, m8Nivel(p, 'Fevereiro de 2027'));
  const grade = L => `<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px">${de(L).map(x => r39CartaoCampo(p, x, 1)).join('')}</div>`;
  return r39Casca(p, k, 'Painel do mês', `${tit}${nums}${r39Secao(p, R39_GRUPO.dep, r20Nota(p, 'quantos são, quem entrou, quem saiu'))}${grade(R39_DEP)}${r39Secao(p, R39_GRUPO.sec, r20Nota(p, 'o que fizeram no mês'))}${grade(R39_SEC)}${r39Faixa(p, 0)}`);
}
// a Secretaria Geral depois de escolher a UMADESPA: as 4 áreas
function r39PainelSgUma(p, cel) {
  const A = [['Área 1', 11, 8, 1, 2], ['Área 2', 12, 7, 2, 3], ['Área 3', 10, 8, 1, 1], ['Área 4', 12, 8, 2, 2]];
  const nums = r39Nums(p, [['31 de 45', 'Enviados', 'nas 4 áreas'], ['6', 'Em rascunho', '', R17_TONS.ouro[p.e ? 3 : 1]], ['8', 'Não começaram', '4 sem líder local', m8Verm(p)], ['1.380', 'Jovens', 'do cadastro, nas 45']].slice(0, cel ? 2 : 4), cel);
  if (cel) return r39Cel(p, 'UMADESPA · fevereiro', `${r37Pils(p, [['UCA'], ['UMA'], ['USA'], ['UHA'], ['mais']], 'UMA')}${nums}${r16aListaCel(p, A.map(x => [x[0], `${x[2]} de ${x[1]} enviados · ${x[4]} não começaram`, r39Link(p, 'Ver')]))}`, { voltar: 1 });
  const tit = r18Tit(p, 'UMADESPA · a Igreja toda · fevereiro', `um dos 4 departamentos · hoje, ${R39_HOJE}`, `${m8Linha(p, 'Os 8', 'voltar')}${m8Nivel(p, 'UMADESPA')}`);
  const tab = r39Tab(p, 'minmax(0,1fr) 120px 150px 90px 110px 120px', ['Área', 'Congregações', 'Enviados', 'Rascunho', 'Não começaram', ''], A.map(x => [x[0], x[1], r39Prog(p, x[2], x[1]).replace(' enviados', ''), x[3], `<span style="color:${m8Verm(p)};font-weight:700">${x[4]}</span>`, r39Link(p, 'Ver as congregações')]).concat([['Total', 45, '31 de 45', 6, 8, '']]), { alt: 52, total: 1 });
  return r39Casca(p, 'miriam', 'Painel do mês', `${tit}${r37Pils(p, [['UCADESPA'], ['UMADESPA'], ['USADESPA'], ['UHADESPA'], ['SEMIADESPA'], ['Ação da Fé'], ['EBD'], ['Família']], 'UMADESPA')}${nums}${tab}${r39Faixa(p, 0)}`);
}
const r39Painel2 = (p, k, d) => { const cel = ehCel(d); return k === 'lucas' ? r39PainelLucas2(p, cel) : k === 'tiago' ? r39PainelTiago(p, cel) : k === 'daniel' ? r39PainelDaniel(p, cel) : k === 'miriam' || k === 'pres' ? r39PainelCampo(p, cel, k) : k === 'sguma' ? r39PainelSgUma(p, cel) : r39PainelAbel2(p, cel); };
const PERFIS39_PAINEL2 = [['abel', 'Dirigente de Vila Nova · os 8 da congregação'], ['lucas', 'Líder local da UMADESPA · o seu mês'], ['tiago', 'UMADESPA da Área 2 · as 12 congregações'], ['daniel', 'Líder geral da UMADESPA · as 4 áreas'], ['miriam', 'Secretaria Geral · escolher qual ver'], ['sguma', 'Secretaria Geral · escolheu a UMADESPA'], ['pres', 'Presidente · os 8 na Igreja toda']];

/* ---------------- 5. O CONSOLIDADO: um relatório de verdade ---------------- */
// Vila Nova, fevereiro, pela regra de cada um: [sigla, nome, quantos são, casas visitadas, eventos, integração, para a Geral, no local, na conta]
const R39_CVN2 = [['UCA', 'UCADESPA', '28 crianças', 6, 1, 1, 40, 40], ['UMA', 'UMADESPA', '40 jovens', 10, 2, 3, 50, 150, 1], ['USA', 'USADESPA', '36 irmãs', 14, 1, 0, 60, 140, 1], ['UHA', 'UHADESPA', '22 irmãos', 5, 0, 1, 50, 50], ['SEMI', 'SEMIADESPA', '9 no discipulado', 18, 2, 3, 45, 105], ['AF', 'Ação da Fé', '12 cestas', '', 1, 0, 0, 85], ['EBD', 'EBD', '86 alunos', '', 0, 1, 0, 320, 1], ['FAM', 'Família', '24 famílias', 7, 1, 0, 15, 45]];
// o campo, fevereiro: [sigla, nome, quantos são, casas visitadas, eventos, integração, para a Geral, no local, aceitos]
const R39_CG2 = [['UCA', 'UCADESPA', '1.120 crianças', 210, 38, 31, 1395, 1395, 45], ['UMA', 'UMADESPA', '1.380 jovens', 340, 52, 58, 1175, 3525, 45], ['USA', 'USADESPA', '1.540 irmãs', 520, 41, 17, 1900, 2950, 45], ['UHA', 'UHADESPA', '960 irmãos', 180, 22, 24, 1315, 1315, 45], ['SEMI', 'SEMIADESPA', '310 no discipulado', 690, 47, 96, 1737, 4053, 45], ['AF', 'Ação da Fé', '480 cestas', '', 30, 9, 0, 2860, 45], ['EBD', 'EBD', '3.650 alunos', '', 12, 40, 0, 14300, 45], ['FAM', 'Família', '1.020 famílias', 260, 25, 14, 442.5, 1327.5, 44]];
const r39Grupos8 = (D, f) => [['#', 'Departamentos · as pessoas']].concat(D.filter(x => R39_DEP.includes(x[0])).map(f), [['#', 'Secretarias · as ações']], D.filter(x => R39_SEC.includes(x[0])).map(f));
const r39TabGrupos = (p, D, cols, cab, f, o = {}) => r39Tab(p, cols, cab, r39Grupos8(D, x => x).map(x => x[0] === '#' ? [`<span style="font-size:12px;font-weight:800;color:${p.suave}">${x[1].split(' · ')[0]}</span>`].concat(cab.slice(1).map(() => '')) : f(x)).concat(o.total ? [o.total] : []), { alt: o.alt || 30, total: !!o.total, dir: 1 });
const r39GrafDin = (p, D, cel, fmt) => r32Car(p, 'O dinheiro de cada um', r39Leg(p, [['Para a Geral', R39_COR.g], ['No local', R39_COR.l]]), r39Empilha(p, r39Grupos8(D, x => [x[1], x[6], x[7]]), { rot: cel ? 90 : 104, fmt, alt: cel ? 19 : 21 }), cel);
function r39ConsVN2(p, cel) {
  const nums = r39Nums(p, [['8 de 8', 'Relatórios aceitos', 'todos no prazo'], ['R$ 1.195,00', 'Dinheiro do mês', 'nos 8'], ['R$ 260,00', 'Para a Geral', 'pela regra de cada um'], ['R$ 935,00', 'No local', 'R$ 610,00 na conta da igreja']].slice(cel ? 1 : 0, 4).slice(0, cel ? 2 : 4), cel);
  if (cel) return r39Cel(p, 'Vila Nova · fevereiro', `${nums}${r39GrafDin(p, R39_CVN2, 1)}${r20Nota(p, 'Integração 9 · eventos 8 · casas visitadas 60, nos 8.')}`);
  const tit = r18Tit(p, 'Consolidado de fevereiro · Vila Nova', 'os 8, aceitos pela Secretaria Geral · emitido na sexta, 26/03/2027', `${m8Nivel(p, 'Fevereiro de 2027')}${m8Linha(p, 'Imprimir', 'imprimir')}`);
  const tab = r32Car(p, 'As pessoas e as ações', '', r39TabGrupos(p, R39_CVN2, 'minmax(0,1fr) 118px 48px 56px 74px', ['', 'Quantos são', 'Casas', 'Eventos', 'Integração'], x => [x[1], x[2], r39N(x[3]), x[4], x[5]], { total: ['Os 8', '', 60, 8, 9] }).replace(/border-radius:14px;overflow:hidden;flex:none/, 'border-radius:10px;overflow:hidden;flex:none'));
  return r39Casca(p, 'abel', 'Consolidado', `${tit}${nums}${r17Dois(r39GrafDin(p, R39_CVN2), tab, '1fr 1.05fr')}${r20Nota(p, 'Pela regra de cada um: o que vai para a Geral sai do rateio (nas regras); o local é o resto. Na conta da igreja: UMADESPA, USADESPA e EBD.')}`);
}
// a Área 2 da UMADESPA: [congregação, jovens, casas, eventos, integração, para a Geral, no local, a área preencheu]
const R39_CA22 = [['Monte Sião', 44, 12, 2, 1, 70, 210], ['Vila Nova', 40, 10, 2, 3, 50, 150], ['Jardim Ipê', 31, 8, 1, 2, 35, 105], ['Parque Verde', 29, 9, 2, 1, 45, 135], ['Monte Carmelo', 27, 7, 1, 2, 30, 90], ['Cidade Jardim', 25, 6, 1, 1, 40, 120], ['Boas Novas', 22, 5, 1, 1, 30, 90], ['Santa Rita', 20, 5, 1, 1, 20, 60], ['Nova Esperança', 18, 4, 1, 0, 25, 75], ['Vale da Bênção', 15, 3, 0, 0, 5, 15, 1], ['Bela Vista', 12, 2, 0, 0, 0, 0, 1], ['Recanto', 10, 1, 0, 0, 0, 0, 1]];
function r39ConsA22(p, cel) {
  const nums = r39Nums(p, [['293', 'Jovens', 'nas 12 congregações'], ['12', 'Integrações', 'e 12 eventos'], ['R$ 1.400,00', 'Dinheiro do mês', 'R$ 350,00 para a Geral (25%)'], ['3', 'A área preencheu', 'sem líder local', R17_TONS.ouro[p.e ? 3 : 1]]].slice(0, cel ? 2 : 4), cel);
  const graf = c => r32Car(p, 'Jovens por congregação', r20Nota(p, 'do cadastro'), r39Barras(p, R39_CA22.slice(0, c ? 8 : 12).map(x => [x[0], x[1], x[7] ? 'a área preencheu' : '']), { rot: c ? 100 : 112, alt: c ? 19 : 18, gap: 3 }), c);
  if (cel) return r39Cel(p, 'UMADESPA · Área 2', `${nums}${graf(1)}${r20Nota(p, '+ 4 congregações · R$ 1.400,00 no mês, R$ 350,00 para a Geral')}`);
  const tit = r18Tit(p, 'Consolidado de fevereiro · UMADESPA · Área 2', 'as 12 congregações, aceitas pela Secretaria Geral · emitido na sexta, 26/03/2027', `${m8Nivel(p, 'Fevereiro de 2027')}${m8Linha(p, 'Imprimir', 'imprimir')}`);
  const tab = r32Car(p, 'As ações e o dinheiro', '', r39Tab(p, 'minmax(0,1fr) 48px 74px 76px 80px', ['', 'Casas', 'Integração', 'Geral', 'Local'], R39_CA22.map(x => [x[0], x[2], x[4], r39K(x[5]), r39K(x[6])]).concat([['Área 2', 72, 12, r39K(350), r39K(1050)]]), { alt: 25, total: 1, dir: 1 }).replace(/border-radius:14px;overflow:hidden;flex:none/, 'border-radius:10px;overflow:hidden;flex:none'));
  return r39Casca(p, 'tiago', 'Consolidado', `${tit}${nums}${r17Dois(graf(0), tab, '1fr 1.15fr')}`);
}
function r39ConsGeral2(p, cel) {
  const nums = r39Nums(p, [['359 de 360', 'Relatórios aceitos', '1 devolvido à Geral'], ['R$ 39.690,00', 'Dinheiro do mês', 'os 8, nas 45 congregações'], ['R$ 7.964,50', 'Para a Geral', 'pela regra de cada um'], ['289', 'Integrações', 'e 267 eventos']].slice(0, cel ? 2 : 4), cel);
  if (cel) return r39Cel(p, 'O campo · fevereiro', `${nums}${r39GrafDin(p, R39_CG2, 1, v => r39K(v))}${r20Nota(p, 'A EBD e a Ação da Fé ficam todas no local, pela regra delas.')}`);
  const tit = r18Tit(p, 'Consolidado de fevereiro · a Igreja toda', 'os 4 departamentos e as 4 secretarias nas 45 congregações · emitido na sexta, 26/03/2027', `${m8Nivel(p, 'Fevereiro de 2027')}${m8Linha(p, 'Imprimir', 'imprimir')}`);
  const tab = r32Car(p, 'As pessoas e as ações', '', r39TabGrupos(p, R39_CG2, 'minmax(0,1fr) 140px 60px 78px', ['', 'Quantos são', 'Eventos', 'Integração'], x => [x[1], x[2], x[4], x[5]], { total: ['Os 8', '', 267, 289] }).replace(/border-radius:14px;overflow:hidden;flex:none/, 'border-radius:10px;overflow:hidden;flex:none'));
  return r39Casca(p, 'miriam', 'Consolidado', `${tit}${nums}${r17Dois(r39GrafDin(p, R39_CG2), tab, '1fr 1.1fr')}`);
}
const R39_MM2 = { G: [1100, 1175, 1250, 1150, 1300, 1450], L: [3300, 3525, 3750, 3450, 3900, 4350], I: [49, 58, 63, 51, 60, 71] };
const R39_MM2T = [['Relatórios aceitos', [45, 45, 45, 44, 45, 45]], ['Jovens', [1352, 1380, 1391, 1404, 1398, 1415]], ['Casas visitadas', [318, 340, 362, 301, 355, 372]], ['Eventos', [44, 52, 61, 48, 57, 66]], ['Integração', R39_MM2.I], ['Para a Geral', R39_MM2.G, 'r'], ['No local', R39_MM2.L, 'r']];
function r39ConsMeses2(p, cel) {
  const col = c => r32Car(p, 'O dinheiro, mês a mês', r39Leg(p, [['Para a Geral', R39_COR.g], ['No local', R39_COR.l]]), r39Colunas(p, R39_MESES, R39_MM2.G, R39_MM2.L, c ? 140 : 150), c);
  const lin = c => r32Car(p, 'Integração, mês a mês', c ? '' : r20Nota(p, 'conversão, reconciliação, de outra igreja'), r39Linha(p, R39_MESES, R39_MM2.I, c ? 330 : 440, c ? 150 : 176, 80), c);
  if (cel) return r39Cel(p, 'UMADESPA · mês a mês', `${r39Nums(p, [['71', 'Integração em junho', 'o maior do semestre'], ['R$ 5.800,00', 'Junho', 'R$ 1.450,00 para a Geral']], 1)}${col(1)}${lin(1)}`);
  const tit = r18Tit(p, 'Mês a mês · UMADESPA · a Igreja toda', 'janeiro a junho de 2027 · só os aceitos · emitido na quinta, 15/07/2027', `${m8Nivel(p, 'UMADESPA')}${m8Linha(p, 'Baixar a planilha', 'planilha')}`);
  const tab = r39Tab(p, `minmax(0,1.3fr) repeat(6,minmax(0,1fr))`, ['', ...R39_MESES.map(m => `${m}/2027`)], R39_MM2T.map(x => [x[0], ...x[1].map(v => x[2] ? r39K(v) : v.toLocaleString('pt-BR'))]), { alt: 27, dir: 1 });
  return r39Casca(p, 'daniel', 'Mês a mês', `${tit}${r17Dois(col(0), lin(0), '1fr 1fr')}${tab}${r20Nota(p, 'Abril: 44 de 45 aceitos (um devolvido à Geral do departamento; conta em abril quando for aceito).')}`);
}
const r39Cons2 = (p, k, d) => { const cel = ehCel(d); return k === 'area' ? r39ConsA22(p, cel) : k === 'geral' ? r39ConsGeral2(p, cel) : k === 'meses' ? r39ConsMeses2(p, cel) : r39ConsVN2(p, cel); };
const PERFIS39_CONS2 = [['local', 'Dirigente de Vila Nova · os 8 em fevereiro'], ['area', 'UMADESPA da Área 2 · as 12 congregações'], ['geral', 'Secretaria Geral · a Igreja toda em fevereiro'], ['meses', 'Líder geral da UMADESPA · mês a mês']];

/* ---------------- 4. OS COMPROVANTES: a Tesouraria Geral confere a parte da Geral e o que fica no local, na conta da igreja; o que não bate volta ao local ---------------- */
const R39_COMP2 = [['UMA', 'UMADESPA · Vila Nova', '25% de R$ 200,00 · Pix de 05/03', 50], ['UMA', 'UMADESPA · Vila Nova', 'o local, na conta da igreja · Pix de 05/03', 150], ['UMA', 'UMADESPA · Monte Sião', '25% de R$ 320,00 · Pix de 08/03', 80], ['USA', 'USADESPA · Vila Nova', '12 × R$ 5,00 · Pix de 08/03', 60], ['SEMI', 'SEMIADESPA · Cidade Jardim', '30% de R$ 150,00 · Pix de 02/03', 45], ['UCA', 'UCADESPA · Bela Vista', '50% de R$ 60,00 · Pix de 09/03', 30], ['UHA', 'UHADESPA · Jardim Ipê', '50% de R$ 140,00 · Pix de 07/03', 70], ['FAM', 'Família · Recanto', '25% de R$ 80,00 · Pix de 06/03', 20]];
const r39CompLista2 = (p, sel) => r32Car(p, 'Os comprovantes de fevereiro', r18Etiq(p, '76', 'azul'), R39_COMP2.map((x, i) => r28Pes(p, r39Sigla(p, x[0], 32), x[1], x[2], `<strong style="font-size:13.5px;color:${p.titulo};font-variant-numeric:tabular-nums;flex:none">${r18R(x[3])}</strong>`, { i, alt: 46, sel: sel === i })).join('') + r20Nota(p, '+ 68 comprovantes · da Geral e do local, na conta da igreja'));
function r39CompAberto2(p, kp, cel) {
  if (kp === 'naobate') {
    const corpo = `${r39FotoPix(p, ['Banco', 70, '08/03/2027, 08h12', 'Davi Araújo', 'IEADESPA (conta geral)'], cel ? 130 : 150)}${r31Fatos(p, [['A conta do relatório', 'R$ 80,00 para a Geral: 25% de R$ 320,00'], ['O comprovante', 'R$ 70,00, em 08/03']], cel)}${r37Campo(p, 'O que não bateu', 'o Pix é de R$ 70,00; a conta dá R$ 80,00', { obrig: 1 })}${r16aAviso(p, '<strong>Nada é lançado até bater.</strong> O aviso vai ao líder local, ao dirigente de Monte Sião, ao líder geral da UMADESPA e à Secretaria Geral. Até 10/03, o local corrige o relatório.', 'alerta')}${r37Verm(p, 'Não bate: avisar e devolver', 'alerta', cel ? 44 : 42)}`;
    return r32Car(p, cel ? 'Monte Sião · para a Geral' : 'UMADESPA · Monte Sião · para a Geral', r18Etiq(p, 'não bate', 'verm'), corpo, cel);
  }
  if (kp === 'local') {
    const corpo = `${r39FotoPix(p, ['Banco', 150, '05/03/2027, 19h44', 'Lucas Moreira', 'IEADESPA (conta da igreja)'], cel ? 130 : 160)}${r31Fatos(p, [['A conta do relatório', 'R$ 150,00: R$ 200,00 − R$ 50,00 da Geral'], ['Enviado', '09/03, por Lucas Moreira, líder local']], cel)}${r39Lanca(p, [['UMADESPA · Vila Nova (local)', 150, 'o saldo do local, fevereiro']])}<div style="display:flex;gap:10px">${r21Ouro(p, cel ? 'Conferido: lançar' : 'Conferido no extrato: lançar', 'check', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1.6')}${r37Verm(p, 'Não bate', 'alerta', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1')}</div>`;
    return r32Car(p, cel ? 'Vila Nova · o local' : 'UMADESPA · Vila Nova · o local, na conta', r18Etiq(p, 'para conferir', 'ouro'), corpo, cel);
  }
  const corpo = `${r39FotoPix(p, ['Banco', 50, '05/03/2027, 19h40', 'Lucas Moreira', 'IEADESPA (conta geral)'], cel ? 130 : 160)}${r31Fatos(p, [['A conta do relatório', 'R$ 50,00: 25% de R$ 200,00, a regra da UMADESPA'], ['Enviado', '09/03, por Lucas Moreira, líder local']], cel)}${r39Lanca(p, [['UMADESPA (Geral)', 50, 'repasse de Vila Nova, fevereiro']])}<div style="display:flex;gap:10px">${r21Ouro(p, cel ? 'Conferido: lançar' : 'Conferido no extrato: lançar', 'check', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1.6')}${r37Verm(p, 'Não bate', 'alerta', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1')}</div>`;
  return r32Car(p, cel ? 'Vila Nova · para a Geral' : 'UMADESPA · Vila Nova · para a Geral', r18Etiq(p, 'para conferir', 'ouro'), corpo, cel);
}
// o líder local de Monte Sião recebe o aviso e corrige o relatório, dentro do prazo
function r39CompCorrige(p, cel) {
  const MS = [['Contribuintes', 18, 'ant'], ['Mensalidades', 180, 'calc', 'r'], ['Ofertas de culto', 100, '', 'r'], ['Campanhas', 0, '', 'r'], ['Outros', 0, '', 'r']];
  const av = '<strong>A Tesouraria Geral não achou R$ 80,00:</strong> o Pix de 08/03 é de R$ 70,00. Corrija até quarta, 10/03.';
  const jeito = r38Escolha(p, [['Corrigir o que digitei', 'as ofertas de culto eram R$ 100,00, não R$ 140,00', 1], ['Mandar o Pix que falta', 'R$ 10,00 para a Geral, com a foto']], cel);
  const din = c => r32Car(p, 'Dinheiro do mês', `<span style="font-size:13px;color:${p.suave}">Total <strong style="color:${p.titulo}">${r18R(280)}</strong></span>`, `${c ? r39Grade(p, MS.slice(1, 3), 1, { cel: 1, campo: { 1: { foco: 1, mudou: 140 } } }) : r39Grade(p, MS.slice(0, 3), 3, { campo: { 2: { foco: 1, mudou: 140 } } }) + r39Grade(p, MS.slice(3), 2)}${r39Divisao(p, { geral: 70, local: 210, regra: '25% do total', arqG: ['pix-geral.jpg', 'Pix · R$ 70,00 · 08/03'], arqL: ['pix-local.jpg', 'Pix · R$ 210,00 · 08/03'], conta: 1, cel: c })}`, c);
  if (cel) return r39Cel(p, 'Monte Sião · fevereiro', `${r16aAviso(p, av, 'alerta')}${jeito}${din(1)}${r21Ouro(p, 'Reenviar corrigido', 'check', 44)}`, { voltar: 1 });
  const tit = r18Tit(p, 'Relatório de fevereiro · UMADESPA · Monte Sião', 'o comprovante não bateu: corrija dentro do prazo · hoje, terça, 09/03/2027', `${r39Sit(p, 'corr')}${m8Linha(p, 'Painel', 'voltar')}`);
  const lado = r18Col(r16aAviso(p, av, 'alerta'), r32Car(p, 'Como acertar', '', jeito), r20Nota(p, 'O líder geral da UMADESPA e a Secretaria Geral receberam o mesmo aviso. A correção fica na trilha; só entra na Geral o que bater.'), r21Ouro(p, 'Reenviar o relatório corrigido', 'check', 44));
  return r39Casca(p, 'davi', 'Relatório do mês', `${tit}${r17Dois(din(0), lado, '1.6fr 1fr')}`);
}
function r39Lancados2(p, cel) {
  const L = [['11/03', 'UMADESPA (Geral)', 'repasse de Vila Nova', 50], ['11/03', 'UMADESPA · Vila Nova', cel ? 'o local, na conta' : 'o local, na conta da igreja', 150], ['09/03', 'UMADESPA (Geral)', cel ? 'Monte Sião, corrigido' : 'repasse de Monte Sião, corrigido pelo local', 70], ['09/03', 'UCADESPA (Geral)', 'repasse de Bela Vista', 30], ['08/03', 'USADESPA (Geral)', 'repasse de Vila Nova', 60], ['07/03', 'UHADESPA (Geral)', 'repasse de Jardim Ipê', 70], ['06/03', 'Família (Geral)', 'repasse de Recanto', 20], ['02/03', 'SEMIADESPA (Geral)', 'repasse de Cidade Jardim', 45]];
  if (cel) return r39Nums(p, [['R$ 7.480,00', 'Lançados', '70 comprovantes'], ['1', 'Não bateu', 'corrigido', m8Verm(p)]], 1) + r16aListaCel(p, L.slice(0, 6).map(x => [x[1], `${x[0]} · ${x[2]}`, `<strong style="font-size:13px;color:${m8Verde(p)};white-space:nowrap">+ ${r18R(x[3])}</strong>`]));
  const nums = r39Nums(p, [['70 de 76', 'Conferidos', 'de fevereiro'], ['R$ 7.480,00', 'Lançados', 'R$ 2.940,00 na Geral, o resto nos locais'], ['1', 'Não bateu', 'Monte Sião: corrigido em 09/03', m8Verm(p)], ['5', 'Para conferir', 'chegaram hoje']]);
  const tab = r39Tab(p, '70px minmax(0,1.1fr) minmax(0,1.6fr) 120px 150px', ['Quando', 'Centro de custo', 'De onde', 'Valor', 'Quem conferiu'], L.map(x => [x[0], x[1], x[2], `<strong style="color:${m8Verde(p)}">+ ${r18R(x[3])}</strong>`, 'João da Silva']), { alt: 38 });
  return `${nums}${tab}${r16aAviso(p, 'Cada entrada leva ao relatório e ao comprovante de onde veio. O que fica no local, na conta da igreja, também é conferido aqui antes de entrar no saldo do departamento na congregação.')}`;
}
function r39Dinheiro2(p, k, d) {
  const cel = ehCel(d);
  if (k === 'corrige') return r39CompCorrige(p, cel);
  const ativo = k === 'naobate' ? 'Não bate' : k === 'centro' ? 'Lançados' : 'Para conferir';
  const abas = r37Abas(p, [['Para conferir', 5], ['Não bate', 1], ['Lançados', 70]], ativo, r18F(p));
  const pils = r37Pils(p, [['Conferir', 5], ['Não bate', 1], ['Lançados', 70]], ativo === 'Para conferir' ? 'Conferir' : ativo);
  if (cel) return r20Cel(p, 'geral', 'Comprovantes', `${pils}${k === 'centro' ? r39Lancados2(p, 1) : r39CompAberto2(p, k, 1)}`);
  const hoje = k === 'naobate' ? 'segunda, 08/03/2027' : 'quinta, 11/03/2027';
  const tit = r18Tit(p, 'Comprovantes dos departamentos · fevereiro', `a da Geral e a do local, na conta da igreja: confira assim que chega · hoje, ${hoje}`, m8Nivel(p, 'Os 8 · a Igreja toda'));
  if (k === 'centro') return r20Casca(p, 'geral', 'Comprovantes dos departamentos', `${tit}${abas}${r39Lancados2(p, 0)}`);
  return r20Casca(p, 'geral', 'Comprovantes dos departamentos', `${tit}${abas}${r17Dois(r39CompLista2(p, k === 'naobate' ? 2 : k === 'local' ? 1 : 0), r39CompAberto2(p, k, 0), '1fr 1.15fr')}`);
}
const PERFIS39_DIN2 = [['geral', 'Tesouraria Geral · o comprovante da Geral'], ['local', 'Tesouraria Geral · o que fica no local, na conta'], ['naobate', 'Tesouraria Geral · o comprovante não bate'], ['corrige', 'Líder local de Monte Sião · corrigir no prazo'], ['centro', 'Tesouraria Geral · o que já lançou']];

/* ---------------- 6. AS REGRAS: o rateio de cada um ---------------- */
// [sigla, nome, a mensalidade, o rateio (o que vai para a Geral), num mês de R$ 200,00]
const R39_RAT = [['UCA', 'UCADESPA', 'R$ 5,00', '50% do total', 100], ['UMA', 'UMADESPA', 'R$ 10,00', '25% do total', 50], ['USA', 'USADESPA', 'R$ 10,00', 'R$ 5,00 por contribuinte', 60, 'com 12 contribuintes'], ['UHA', 'UHADESPA', 'R$ 10,00', '50% do total', 100], ['SEMI', 'SEMIADESPA', 'não tem', '30% do total', 60], ['AF', 'Ação da Fé', 'não tem', 'tudo fica no local', 0], ['EBD', 'EBD', 'não tem', 'tudo fica no local', 0], ['FAM', 'Família', 'R$ 5,00', '25% do total', 50]];
function r39Rateio(p, cel) {
  if (cel) return r39Cel(p, 'O rateio de cada um', `${r16aListaCel(p, R39_RAT.map(x => [x[1], `mensalidade ${x[2]} · ${x[3]}`, r39Link(p, 'Mudar')]))}${r20Nota(p, 'O local é sempre o total menos a Geral. Mudou? Vale no mês seguinte. Os números são de exemplo: a Secretaria Geral cadastra os de verdade.')}`, { voltar: 1, semAbas: 1 });
  const tit = r18Tit(p, 'O rateio de cada um', 'quanto do total do mês vai para a Geral; o resto fica no local · a Secretaria Geral muda pela tela', m8Linha(p, 'Campos dos departamentos', 'voltar'));
  const f = x => [`<span style="display:flex;align-items:center;gap:9px">${r39Sigla(p, x[0], 28)}${x[1]}</span>`, x[2], `<strong style="color:${p.titulo}">${x[3]}</strong>`, `${r18R(x[4])} · ${r18R(200 - x[4])}`, r39Link(p, 'Mudar')];
  const tab = r39Tab(p, 'minmax(0,1fr) 92px 172px 168px 48px', ['', 'Mensalidade', 'Vai para a Geral', 'Exemplo: R$ 200,00', ''], r39Grupos8(R39_RAT, x => x).map(x => x[0] === '#' ? [`<span style="font-size:12px;font-weight:800;color:${p.suave}">${x[1].split(' · ')[0]}</span>`, '', '', '', ''] : f(x)), { alt: 40 });
  const conta = r32Car(p, 'A conta, sempre igual', r18Etiq(p, 'os 8', 'azul'), `${r31Fatos(p, [['Mensalidades', 'contribuintes × a mensalidade'], ['Total do mês', 'mensalidades + ofertas de culto + campanhas + outros'], ['Vai para a Geral', 'o rateio'], ['Fica no local', 'o total − a Geral']])}${r20Nota(p, 'Ninguém digita a Geral nem o local: é conta. Mudou o rateio? Vale a partir do mês seguinte. O exemplo da USADESPA é com 12 contribuintes.')}${r16aAviso(p, '<strong>Os números desta tabela são de exemplo.</strong> A Secretaria Geral cadastra os de verdade dos 8 por esta tela, quando o módulo entrar.', 'alerta')}`);
  return r39Casca(p, 'miriam', 'Campos dos departamentos', `${tit}${r17Dois(tab, conta, '2.6fr 1fr')}`);
}
const r39Campos2 = (p, k, d) => k === 'rateio' ? r39Rateio(p, ehCel(d)) : r39Campos(p, k, d);
const PERFIS39_CAMPOS2 = PERFIS39_CAMPOS.slice(0, 1).concat([['rateio', 'Secretaria Geral · o rateio de cada um']], PERFIS39_CAMPOS.slice(1));
