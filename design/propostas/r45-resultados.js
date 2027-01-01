/* ================= 45 · OS RESULTADOS DA PÁGINA ================= */
// Partem das telas já construídas (C:/tmp/fotos-194, 11, 12 e 13): "cresceu em X e caiu em Y", as barras do mês contra o anterior, as áreas, o mês a
// mês e o "monte o seu gráfico". O que é novo está marcado na explicação de cada tela. Quase sem dinheiro, como ele pediu na r39.
const r45Tag = (a, b) => (a > b ? r42Et(`cresceu +${r42N(a - b)}`, 'verde') : a < b ? r42Et(`caiu −${r42N(b - a)}`, 'verm') : r42Et('igual'));
// uma medida por linha: [nome, agora, antes, a frase]
const r45Cr = L => L.map(x => `<div class="r45cr"><b>${x[0]}</b>${r42Barras([['', x[1], x[2]]], { dif: 0, folga: 1.5 }).replace('<b></b>', '')}${r45Tag(x[1], x[2])}<small>${x[3] || ''}</small></div>`).join('');
const R45_MF = [['Março', 'var(--g1)'], ['Fevereiro', 'var(--ga)']];
const r45Placar = L => { const s = L.filter(x => x[1] > x[2]).length, c = L.filter(x => x[1] < x[2]).length; return s ? `Março cresceu em ${s} de ${L.length}${c ? ` e caiu em ${c}` : ''}` : `Março caiu em ${c} de ${L.length}`; };
const r45Cham = (t, s, bt, ir) => `<div class="r45cham">${r42Ic('tendencia', 26, '#FFB800')}<div><b>${t}</b>${s}</div>${bt ? r42Bt(bt, '', 'ouro', ir) : ''}</div>`;
const R45_MAR = r42Bt('Março de 2027', 'calendario'), R45_ABR = '<span style="display:inline-flex;align-items:center;gap:6px"><i style="width:10px;height:10px;border-radius:3px;background:#A9C2F8"></i>abril, ainda aberto</span>';
// as abas dos resultados, no nível de quem vê
const R45_NV = { lidia: 'lidia', edna: 'edna', marlene: 'marlene', pres: 'marlene', sg: 'marlene' };
const r45AbR = (k, on) => r42Abas([['O mês', '', 'r45-mes|' + R45_NV[k]], ['Mês a mês', '', 'r45-meses|' + R45_NV[k]], ...(k === 'lidia' ? [] : [['Comparar', '', 'r45-comparar|' + R45_NV[k]]]), ['Pessoas', '', 'r45-pessoas|' + R45_NV[k]], ['Cultos e ações', '', 'r45-acoes|' + R45_NV[k]], ...(k === 'lidia' ? [] : [['No prazo', '', 'r45-prazo|' + R45_NV[k]]]), ...(k === 'marlene' || k === 'pres' ? [['Meu gráfico', '', 'r45-grafico|escolher'], ['Levar à reunião', '', 'r45-reuniao|montar']] : [])], on);
const r45ResT = (k, d, aba, o, ...x) => r42Tela(k, 'Resultados', d, Object.assign({ casa: 'sen', cel: `Resultados · ${{ lidia: 'Vila Nova', edna: 'Área 2' }[k] || 'a Igreja toda'}`, dir: R45_MAR }, o), r45AbR(k, aba), ...x);

/* ---------------- os números (Senhoras) ---------------- */
// por área: [área, pessoas mar, fev, cultos mar, fev, casas mar, fev, integradas mar, fev]
const R45_RA = [['Área 1', 372, 369, 98, 94, 131, 120, 6, 5], ['Área 2', 418, 413, 112, 104, 148, 133, 8, 6], ['Área 3', 341, 341, 86, 88, 104, 109, 3, 5], ['Área 4', 421, 418, 109, 101, 139, 128, 7, 6]];
// as 12 da Área 2: [congregação, casas mar, fev, integradas mar, fev, pessoas fev]
const R45_R2 = [['Vila Nova', 12, 10, 1, 1, 45], ['Cidade Jardim', 24, 20, 3, 2, 55], ['Bela Vista', 7, 8, 0, 0, 24], ['Jardim Ipê', 13, 12, 0, 1, 39], ['Monte Sião', 20, 18, 2, 1, 50], ['Nova Esperança', 11, 11, 0, 0, 33], ['Boas Novas', 10, 8, 0, 0, 26], ['Monte Carmelo', 13, 11, 1, 0, 35], ['Vale da Bênção', 4, 6, 0, 0, 20], ['Santa Rita', 11, 10, 0, 0, 31], ['Parque Verde', 19, 16, 1, 1, 40], ['Recanto', 4, 3, 0, 0, 15]];
// [pessoas, cultos, casas, integradas]: cada uma com [março, fevereiro]
const R45_M4 = ['Senhoras', 'Cultos', 'Casas visitadas', 'Integradas na igreja'];
const R45_RV = { lidia: [[46, 45], [9, 8], [12, 10], [1, 1]], edna: [1, 3, 5, 7].map(i => [R45_RA[1][i], R45_RA[1][i + 1]]), marlene: [1, 3, 5, 7].map(i => [r42Soma(R45_RA, i), r42Soma(R45_RA, i + 1)]) };
R45_RV.pres = R45_RV.marlene;
// mês a mês: janeiro, fevereiro, março, abril até agora
const R45_MM4 = { lidia: [[44, 45, 46, 46], [7, 8, 9, 10], [9, 10, 12, 14], [0, 1, 1, 2]], edna: [[409, 413, 418, 418], [100, 104, 112, 77], [126, 133, 148, 104], [5, 6, 8, 5]], marlene: [[1530, 1541, 1552, 1552], [371, 387, 405, 286], [468, 490, 522, 371], [19, 22, 24, 17]] };
{ const S = (L, i) => r42Soma(L, i), M = R45_RV.marlene;
  [['pessoas', 0, 1552, 1541], ['cultos', 1, 405, 387], ['casas', 2, 522, 490], ['integradas', 3, 24, 22]].forEach(x => { r45Ok(x[0] + ' mar', M[x[1]][0], x[2]); r45Ok(x[0] + ' fev', M[x[1]][1], x[3]); });
  r45Ok('casas A2', S(R45_R2, 1), 148); r45Ok('casas A2 fev', S(R45_R2, 2), 133); r45Ok('integ A2', S(R45_R2, 3), 8); r45Ok('integ A2 fev', S(R45_R2, 4), 6); r45Ok('pessoas A2 fev', S(R45_R2, 5), 413);
  Object.keys(R45_MM4).forEach(k => [0, 1, 2, 3].forEach(i => { r45Ok('mês a mês mar ' + k + i, R45_MM4[k][i][2], R45_RV[k][i][0]); r45Ok('mês a mês fev ' + k + i, R45_MM4[k][i][1], R45_RV[k][i][1]); })); }

/* ---------------- 1. o mês contra o anterior ---------------- */
function r45Mes1(k, d) {
  const D = {
    lidia: { f: ['uma chegou da Mocidade', 'mais um Círculo de oração', '2 a mais que em fevereiro', 'a mesma quantidade'], c: ['Vila Nova cresceu. Agora é não deixar ninguém de fora.', '2 senhoras estão sem comunhão e 6 são congregadas: uma visita este mês pode trazer as 8 para mais perto.', 'Marcar visitas', ''], p: [['pessoas', 'Visitar as 2 sem comunhão', 'os nomes, só a líder vê', 'Ver'], ['coracao', 'Integrar mais uma', 'em 2 meses foi só 1 por mês', 'Ver'], ['calendario', 'Abril já passou março', '10 cultos e 14 casas até agora', 'Ver']] },
    edna: { f: ['Cidade Jardim ganhou 2', '9 das 12 fizeram mais', '9 das 12 visitaram mais', 'Cidade Jardim: 3'], c: ['Comece por Bela Vista e Vale da Bênção.', 'As duas caíram nos cultos e nas visitas, e as duas estão sem líder local.', 'Ver as duas', 'r45-comparar|edna'], p: [['pessoas', 'Pedir ao dirigente uma líder', 'Bela Vista e Vale da Bênção', 'Avisar'], ['megafone', 'Ligar para Jardim Ipê', 'integrou 1 em fevereiro e nenhuma em março', 'Ver'], ['sol', 'Agradecer a Cidade Jardim', 'a que mais cresceu na área', 'Ver']] },
    marlene: { f: ['Área 2 ganhou 5', 'só a Área 3 caiu', 'só a Área 3 caiu', 'Área 3: de 5 para 3'], c: ['Comece pela Área 3.', 'As outras três cresceram em tudo. A Área 3 fez menos cultos, visitou menos casas e integrou menos.', 'Ver a Área 3', 'r45-comparar|marlene'], p: [['megafone', 'Ligar para a líder da Área 3', 'menos 2 cultos e menos 5 casas', 'Ver'], ['pessoas', '4 congregações sem líder local', '2 delas caíram nos cultos', 'Ver'], ['calendario', 'Levar à reunião das líderes', 'sábado, 15/05, 9h', 'Montar', 'r45-reuniao|montar']] }
  };
  const X = D[k === 'pres' ? 'marlene' : k], L = R45_M4.map((n, i) => [n, ...R45_RV[k][i], X.f[i]]);
  const passos = k === 'pres' ? [['megafone', 'Falar com o Pastor da Área 3', 'as Senhoras e os Homens caíram lá', 'Ver', 'r45-todos|pres'], ['pessoas', '4 congregações sem líder local', 'quem põe é o dirigente', 'Ver'], ['sol', 'Agradecer às líderes', 'três áreas cresceram em tudo', 'Ver']] : X.p;
  return r45ResT(k, d, 'O mês', { t: { lidia: 'Como foi março em Vila Nova', edna: 'Como foi março na Área 2' }[k] || 'Como foi março nas Senhoras', s: { lidia: 'as Senhoras de Vila Nova', edna: 'as 12 congregações', marlene: 'as 45 congregações', pres: 'as 45 congregações' }[k] + ' · comparado com fevereiro', dir: R45_MAR + (ehCel(d) ? '' : r42Bt('Imprimir', 'imprimir', '', k === 'lidia' || k === 'edna' ? '' : 'r45-reuniao|papel')) },
    r45Cham(...X.c), r42G('1.75fr 1fr', r42Car(r45Placar(L), '', r42Leg(R45_MF), r45Cr(L)),
      r42Col(r42Car('O que fazer com isto', '', ...passos.map(x => r42Lin(r42Ic(x[0], 20, '#0A2342'), x[1], x[2], r42Lk(x[3], x[4])))), k === 'lidia' ? r42Avi('Os números vêm do relatório que a senhora já enviou e do cadastro. Nada se digita aqui.') : r42Avi(`Os ${k === 'edna' ? 12 : 45} relatórios de março já foram conferidos: estes números não mudam mais.`, 'verde'))), r42Car('Abril, até agora', `<small>${{ lidia: 'o relatório ainda é rascunho', edna: '7 das 12 já enviaram' }[k] || '31 das 45 já enviaram'}</small>`, r42Nums(R45_M4.map((n, i) => [n, R45_MM4[k === 'pres' ? 'marlene' : k][i][3], `março inteiro: ${r42N(R45_RV[k][i][0])}`]))));
}

/* ---------------- 2. mês a mês ---------------- */
function r45Meses(k, d) {
  const V = R45_MM4[k], cel = ehCel(d), m = ['jan', 'fev', 'mar', 'abr'], Fr = { lidia: ['mais 2 desde janeiro', 'abril já passou março', 'sobe todo mês', 'abril já tem 2'], edna: ['mais 9 desde janeiro', '7 das 12 já enviaram', 'março foi o melhor mês', 'sobe desde janeiro'], marlene: ['mais 22 desde janeiro', 'sobe desde janeiro', 'março foi o melhor mês', 'sobe desde janeiro'] }[k];
  const g = R45_M4.map((n, i) => r42Car(n, `<small>${Fr[i]}</small>`, r42Colunas(m.map((x, j) => [x, V[i][j], j === 3]), { h: cel ? 120 : 100, w: 46, v: 20 })));
  const tab = r42Tab(d, '1.4fr repeat(4,1fr) 1.3fr', ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril, até agora', 'Março contra janeiro'], R45_M4.map((n, i) => [`<b>${n}</b>`, ...V[i], r42Dif(V[i][2], V[i][0])]), l => [`jan ${r42N(l[1])} · fev ${r42N(l[2])} · mar ${r42N(l[3])} · abr ${r42N(l[4])}`, l[5]], { n: 1 });
  return r45ResT(k, d, 'Mês a mês', { t: 'Mês a mês, de janeiro a abril', s: `${{ lidia: 'Vila Nova', edna: 'Área 2', marlene: 'as 45 congregações' }[k]} · ${k === 'lidia' ? 'o relatório de abril ainda é rascunho' : `abril: ${k === 'edna' ? '7 de 12' : '31 de 45'} já enviaram`}`, dir: cel ? '' : r42Bt('2027', 'calendario') + r42Bt('Baixar a planilha', 'planilha') },
    r42Leg([['mês fechado', 'var(--g1)']]).replace('</div>', R45_ABR + '</div>'), r42G('1fr 1fr', ...g), tab);
}

/* ---------------- 3. comparar congregações e áreas ---------------- */
function r45Comparar(k, d) {
  const cel = ehCel(d);
  if (k === 'edna') {
    const L = R42_A2.map((x, i) => [x[0], x[7], x[8], R45_R2[i][1], R45_R2[i][2]]).sort((a, b) => (b[1] - b[2] + b[3] - b[4]) - (a[1] - a[2] + a[3] - a[4]));
    const sub = (t, i) => r42Car(t, '<small>por congregação</small>', r42Leg(R45_MF), r42Barras(L.map(x => [x[0], x[i], x[i + 1]]), { r: cel ? 104 : 112 }));
    return r45ResT(k, d, 'Comparar', { t: 'As 12 congregações, lado a lado', s: 'a que mais cresceu primeiro · março contra fevereiro' }, r42G('1fr 1fr', sub('Cultos', 1), sub('Casas visitadas', 3)), r42Avi('<b>Bela Vista e Vale da Bênção</b> caíram nos dois quadros e estão sem líder local. A senhora pede ao dirigente, e ele põe.', 'ouro', r42Bt('Avisar os dois', '', 'mini')));
  }
  if (k === 'cong') {
    const s = [['Porto Novo', 'Área 4', 9], ['Boa Esperança', 'Área 1', 8], ['Cidade Jardim', 'Área 2', 7], ['Monte Alegre', 'Área 4', 6], ['Jardim das Flores', 'Área 1', 5]], c = [['Santa Clara', 'Área 3', -6], ['Vila União', 'Área 3', -4], ['Vale da Bênção', 'Área 2', -3], ['Bela Vista', 'Área 2', -2], ['Ponta Grossa', 'Área 3', -2]];
    const li = (L, cor) => L.map(x => r42Lin('', x[0], x[1], `<span class="${x[2] > 0 ? 'sobe' : 'cai'}">${x[2] > 0 ? '▲' : '▼'} ${Math.abs(x[2])}</span>`));
    return r45ResT('marlene', d, 'Comparar', { t: 'Quem mais cresceu e quem pede ajuda', s: 'as 45 congregações · cultos, casas e integradas, somados · março contra fevereiro' }, r42Seg([['As 4 áreas', 'r45-comparar|marlene'], ['As 45 congregações', 'r45-comparar|cong']], 'As 45 congregações'),
      r42Nums([['Cresceram', 31, 'de 45', '#0F766E'], ['Ficaram iguais', 6, ''], ['Caíram', 8, '5 são da Área 3', '#B91C1C']]), r42G('1fr 1fr', r42Car('As 5 que mais cresceram', r42Lk('Ver as 31'), ...li(s)), r42Car('As 5 que mais caíram', r42Lk('Ver as 8'), ...li(c))),
      r42Avi('Não é disputa: é para saber <b>onde ajudar primeiro</b> e com quem aprender. A líder de uma congregação vê só a dela.'));
  }
  const por100 = R45_RA.map(x => [x[0], Math.round(x[5] / x[1] * 100)]);
  const tab = r42Tab(d, '.8fr repeat(4,1fr)', ['', 'Senhoras', 'Cultos', 'Casas visitadas', 'Integradas'], [...R45_RA, ['As 4', ...[1, 2, 3, 4, 5, 6, 7, 8].map(i => r42Soma(R45_RA, i))]].map(x => [`<b>${x[0]}</b>`, ...[1, 3, 5, 7].map(i => `${r42N(x[i])} <small>${r42Dif(x[i], x[i + 1])}</small>`)]), l => [`senhoras ${l[1]}<br>cultos ${l[2]}<br>casas ${l[3]}<br>integradas ${l[4]}`, ''], { n: 1, tot: 1 });
  return r45ResT(k, d, 'Comparar', { t: 'As 4 áreas, lado a lado', s: 'março contra fevereiro' }, r42Seg([['As 4 áreas', 'r45-comparar|marlene'], ['As 45 congregações', 'r45-comparar|cong']], 'As 4 áreas'), tab,
    r42G('1fr 1fr', r42Car('Casas visitadas', '', r42Leg(R45_MF), r42Barras(R45_RA.map(x => [x[0], x[5], x[6]]), { r: 62 })), r42Car('Para cada 100 senhoras, quantas casas', '', '<small>A conta justa: a área grande não ganha só por ser grande.</small>', r42Barras(por100, { r: 62, dif: 0 }), r42Avi('A Área 3 visitou menos, mesmo descontando o tamanho: 30 casas para cada 100 senhoras.', 'ouro'))));
}

/* ---------------- 4. as pessoas ---------------- */
function r45Pessoas(k, d) {
  const cel = ehCel(d), D = {
    lidia: { v: [38, 6, 2], f: [37, 6, 2], ch: [['Passou da Mocidade para as Senhoras', 1]], sa: [], p: 1 },
    edna: { v: [376, 30, 12], f: [371, 31, 11], ch: [['Passaram da Mocidade', 3], ['Batizadas nas águas', 2], ['Carta de outra igreja', 2]], sa: [['Mudaram de cidade', 1], ['Carta para outra igreja', 1]] },
    marlene: { v: [1398, 109, 45], f: [1385, 112, 44], ch: [['Passaram da Mocidade', 8], ['Batizadas nas águas', 6], ['Carta de outra igreja', 5]], sa: [['Mudaram de cidade', 5], ['Carta para outra igreja', 2], ['Falecimento', 1]] }
  }[k], so = L => L.reduce((a, x) => a + x[1], 0), t = D.v.reduce((a, b) => a + b), tf = D.f.reduce((a, b) => a + b); r45Ok('chegaram e saíram ' + k, t - tf, so(D.ch) - so(D.sa));
  const onde = k === 'lidia' ? r42Car('As 46 senhoras', '', r42Leg(R42_PES), r42Pilha([['Março', D.v], ['Fevereiro', D.f]], { r: 72 })) : r42Car(k === 'edna' ? 'Por congregação' : 'Por área', `<small>março</small>`, r42Leg(R42_PES), r42Pilha(k === 'edna' ? R42_A2.map(x => [x[0], [x[1], x[2], x[3]]]) : R42_AREAS.map(x => [x[0], [x[2], x[3], x[4]]]), { r: k === 'edna' ? 112 : 62 }));
  const mov = r42Car('O que mudou em março', r42Dif(t, tf), ...D.ch.map(x => r42Lin(r42Ic('mais', 18, '#0F766E'), x[0], 'chegaram', `<b class="r45e">+ ${x[1]}</b>`)), ...D.sa.map(x => r42Lin(r42Ic('saida', 18, '#B91C1C'), x[0], 'saíram', `<b class="r45s">− ${x[1]}</b>`)), D.sa.length ? '' : '<small>Ninguém saiu.</small>');
  const agir = r42Car('O que fazer com isto', '', r42Lin(r42Ic('coracao', 20, '#0A2342'), `${D.v[1]} congregadas ainda não se batizaram`, k === 'lidia' ? 'convide para a classe de novos convertidos' : 'quantas são, por congregação', r42Lk('Ver')), r42Lin(r42Ic('pessoas', 20, '#0A2342'), `${D.v[2]} estão sem comunhão`, k === 'lidia' ? 'uma visita ajuda a voltar' : 'os nomes, só a líder local e o dirigente veem', k === 'lidia' ? r42Lk('Ver') : ''));
  return r45ResT(k, d, 'Pessoas', { t: 'As pessoas', s: 'vem do cadastro: ninguém digita · março contra fevereiro' }, r42Nums([['Senhoras', t, r42Dif(t, tf, 'sobre fevereiro')], ['Em comunhão', D.v[0], r42Dif(D.v[0], D.f[0])], ['Congregadas', D.v[1], D.v[1] === D.f[1] ? 'igual a fevereiro' : `eram ${D.f[1]}; ${D.f[1] - D.v[1]} a menos, pelos batismos`], ['Sem comunhão', D.v[2], `${D.v[2] === D.f[2] ? 'igual a fevereiro' : `eram ${D.f[2]} em fevereiro`}`]]),
    r42G('1.25fr 1fr', k === 'marlene' ? r42Col(onde, agir) : k === 'lidia' ? r42Col(onde, r42Avi('Quem completa a idade passa de um departamento para o outro sozinho, e aparece aqui como “chegou”.')) : onde, k === 'marlene' ? mov : r42Col(mov, agir)));
}

/* ---------------- 5. os cultos e as ações ---------------- */
function r45Acoes(k, d) {
  if (k === 'moc') {
    return r42Tela('pres', 'Resultados', d, { casa: 'moc', cel: 'Resultados · Mocidade', t: 'Mocidade: os cultos e as ações', s: 'as 45 congregações · março contra fevereiro', dir: R45_MAR }, r42Abas([['O mês'], ['Mês a mês'], ['Comparar'], ['Pessoas'], ['Cultos e ações'], ['No prazo']], 'Cultos e ações'),
      r45Cham('De cada 100 evangelizados, 23 ficaram na igreja.', 'Em fevereiro também foram 23. Falar com mais gente ajuda; acompanhar quem ouviu ajuda mais.', 'Ver por área'),
      r42G('1.4fr 1fr', r42Car('Março cresceu em tudo', '', r42Leg(R45_MF), r45Cr([['Cultos', 352, 341, 'mais na Área 4'], ['Evangelizados', 262, 240, 'mais no evangelismo de 21/03'], ['Integrados', 61, 55, 'passaram a vir à igreja'], ['Casas visitadas', 120, 112, '']])),
        r42Col(r42Car('Do primeiro contato até ficar', '', r42Barras([['Evangelizados', 262], ['Integrados', 61]], { r: 104, dif: 0 }), '<small><b>Evangelizado</b> é quem ouviu o evangelho numa ação. <b>Integrado</b> é quem passou a vir à igreja e é acompanhado. Cada pessoa conta uma vez no mês.</small>'), r42Avi('Nem todos contam as mesmas coisas: as Senhoras contam só as integradas; a Escola Bíblica conta a presença.'))));
  }
  const D = { lidia: [[5, 4], [2, 2], [1, 1], [1, 1], [12, 10], [2, 1], [1, 1], [0, 0]], edna: [[60, 56], [27, 25], [12, 11], [13, 12], [148, 133], [11, 9], [8, 6], [3, 2]], marlene: [[214, 205], [96, 92], [45, 43], [50, 47], [522, 490], [38, 34], [24, 22], [9, 7]] }[k];
  r45Ok('cultos por tipo ' + k, D.slice(0, 4).reduce((a, x) => a + x[0], 0), R45_RV[k][1][0]); r45Ok('cultos por tipo fev ' + k, D.slice(0, 4).reduce((a, x) => a + x[1], 0), R45_RV[k][1][1]);
  const n = ['Círculo de oração', 'Culto das Senhoras', 'Vigília', 'Outros cultos', 'Casas visitadas', 'Visitas em hospital', 'Integradas na igreja', 'Cursos e palestras'], f = L => L.map(i => [n[i], ...D[i]]);
  const ag = { lidia: [['13', 'mar', 'Círculo de oração', '31 presentes'], ['20', 'mar', 'Visita ao abrigo', '9 foram']], edna: [['20', 'mar', 'Vigília da Área 2', '164 presentes'], ['27', 'mar', 'Curso das líderes', '21 foram']], marlene: [['08', 'mar', 'Culto do Dia da Mulher', '612 presentes'], ['27', 'mar', 'Curso das líderes', '38 foram']] }[k];
  return r45ResT(k, d, 'Cultos e ações', { t: 'Os cultos e as ações', s: 'vem da agenda e dos relatórios · março contra fevereiro' }, r42G('1fr 1fr',
    r42Car('Cultos, por tipo', `<b>${R45_RV[k][1][0]}</b> em março`, r42Leg(R45_MF), r42Barras(f([0, 1, 2, 3]), { r: ehCel(d) ? 104 : 128, folga: 1.5 })), r42Car('O que se fez', 'em março', r42Leg(R45_MF), r42Barras(f([4]), { r: ehCel(d) ? 104 : 128, folga: 1.5 }), '<hr style="border:0;border-top:1px solid var(--l);margin:2px 0;width:100%">', r42Barras(f([5, 6, 7]), { r: ehCel(d) ? 104 : 128, folga: 1.5 }), '<small>As visitas às casas ficam numa escala só delas, para as outras não sumirem.</small>')),
    r42G('1fr 1fr', r42Car('O que mais reuniu gente', r42Lk('Ver a agenda'), ...ag.map(x => r42Lin(r42Dia(x[0], x[1]), x[2], x[3]))), r42Avi('<b>Integrada</b> é quem passou a vir à igreja e está sendo acompanhada. Cada pessoa conta uma vez no mês, mesmo que tenha vindo a vários cultos.')));
}

/* ---------------- 6. quem mandou no prazo ---------------- */
// [quem, jan, fev, mar, abr]: p no prazo, t atrasado, n não mandou, v ainda não
const R45_PZ = [['Vila Nova', 'pppv'], ['Cidade Jardim', 'pppp'], ['Bela Vista', 'nttv'], ['Jardim Ipê', 'pppp'], ['Monte Sião', 'pppp'], ['Nova Esperança', 'pppp'], ['Boas Novas', 'tppv'], ['Monte Carmelo', 'pppp'], ['Vale da Bênção', 'tptv'], ['Santa Rita', 'pppp'], ['Parque Verde', 'pppp'], ['Recanto', 'pppv']];
r45Ok('no prazo mar A2', R45_PZ.filter(x => x[1][2] === 'p').length, 10); r45Ok('no prazo fev A2', R45_PZ.filter(x => x[1][1] === 'p').length, 11); r45Ok('enviados abr A2', R45_PZ.filter(x => x[1][3] === 'p').length, 7);
const R45_PK = { p: ['', r42Ic('check', 13, '#0B5A53', 3), 'no prazo'], t: ['t', '!', 'atrasado'], n: ['n', r42Ic('fechar', 12, '#991B1B', 3), 'não mandou'], v: ['v', '…', 'ainda não'] };
const r45Ck = s => `<span class="r45ck">${[...s].map((c, i) => `<i class="${R45_PK[c][0]}" title="${['janeiro', 'fevereiro', 'março', 'abril'][i]}: ${R45_PK[c][2]}">${R45_PK[c][1]}</i>`).join('')}</span>`;
const R45_PL = `<div class="r45filtro" style="gap:14px;align-items:center;font-size:12.5px">${Object.values(R45_PK).map(x => `<small style="display:flex;gap:6px;align-items:center"><em class="r45ck"><i class="${x[0]}" style="font-style:normal">${x[1]}</i></em>${x[2]}</small>`).join('')}</div>`;
function r45Prazo(k, d) {
  const cel = ehCel(d), M = ['jan', 'fev', 'mar', 'abr'];
  if (k === 'sg') {
    const L = [['cri', 38, 40, 42, 30], ['moc', 39, 41, 43, 32], ['sen', 33, 38, 41, 31], ['hom', 28, 27, 30, 24], ['mis', 35, 36, 39, 29], ['fe', 26, 29, 31, 22], ['ebd', 43, 44, 45, 36], ['fam', 24, 26, 28, 21]], so = i => r42Soma(L, i);
    return r42Tela('sg', 'Relatórios do mês', d, { t: 'Quem manda o relatório no prazo', s: 'os 8, nas 45 congregações · o prazo é o dia 10 do mês seguinte', dir: cel ? '' : r42Bt('Baixar a planilha', 'planilha') }, r42Nums([['No prazo em março', `${so(3)} de 360`, `eram ${so(2)} em fevereiro`, '#0F766E'], ['Melhor', 'Escola Bíblica', '45 de 45'], ['Pede ajuda', 'Família', '28 de 45', '#B91C1C'], ['Abril, até agora', `${so(4)} de 360`, 'faltam 4 dias']]),
      r42G('1.4fr 1fr', r42Tab(d, '1.5fr repeat(3,.7fr) 1.2fr', ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril, até agora'], L.map(x => [`<b>${R42_CASAS[x[0]].n}</b>`, x[1], x[2], `<b>${x[3]}</b>`, `${x[4]} enviaram`]), l => [`jan ${l[1]} · fev ${l[2]} · abr ${l[4]}`, l[3]], { n: 1 }), r42Car('No prazo em março', 'de 45', r42Barras(L.slice().sort((a, b) => b[3] - a[3]).map(x => [R42_CASAS[x[0]].n, x[3], x[2]]), { r: 106 }), r42Leg(R45_MF))),
      r42Avi('Família, Ação da Fé e Homens são os que têm mais congregações <b>sem líder local</b>: 12, 11 e 9. Com líder, o relatório chega.', 'ouro', r42Bt('Ver onde falta', '', 'mini')));
  }
  if (k === 'edna') {
    const r = [R45_PZ.slice(0, 6), R45_PZ.slice(6)], li = L => r42Car('', '', `<div class="lin" style="min-height:26px"><div><small>Congregação</small></div><span class="r45ck">${M.map(m => `<small style="width:30px;text-align:center">${m}</small>`).join('')}</span></div>`, ...L.map(x => r42Lin('', x[0], '', r45Ck(x[1]))));
    return r45ResT(k, d, 'No prazo', { t: 'Quem manda o relatório no prazo', s: 'as 12 congregações · o prazo é o dia 10 do mês seguinte' }, r42Nums([['No prazo em março', '10 de 12', 'eram 11 em fevereiro'], ['Sempre no prazo', 9, 'de janeiro a março', '#0F766E'], ['Atrasa mais', 'Bela Vista', 'os 3 meses', '#B91C1C'], ['Abril, até agora', '7 de 12', 'faltam 4 dias']]), R45_PL, r42G('1fr 1fr', ...r.map(li)), r42Avi('Bela Vista e Vale da Bênção estão sem líder: lá quem preenche é o dirigente. Um lembrete três dias antes já sai sozinho.', 'ouro', r42Bt('Lembrar as 5 de abril', 'sino', 'mini')));
  }
  const A = [['Área 1', 9, 10, 10, 11], ['Área 2', 9, 11, 10, 12], ['Área 3', 8, 9, 10, 10], ['Área 4', 7, 8, 11, 12]], so = i => r42Soma(A, i); r45Ok('prazo mar', so(3), 41); r45Ok('prazo fev', so(2), 38); r45Ok('prazo jan', so(1), 33);
  return r45ResT(k, d, 'No prazo', { t: 'Quem manda o relatório no prazo', s: 'as 45 congregações · o prazo é o dia 10 do mês seguinte' }, r42Nums([['No prazo em março', '41 de 45', r42Dif(41, 38, 'sobre fevereiro')], ['Atrasados em março', 4, 'eram 6', '#B45309'], ['Não mandaram', 0, 'em fevereiro foi 1', '#0F766E'], ['Abril, até agora', '31 de 45', 'faltam 4 dias']]),
    r42G('1fr 1fr', r42Car('No prazo, mês a mês', 'de 45', r42Colunas([['janeiro', 33], ['fevereiro', 38], ['março', 41]], { h: 150, w: 56, v: 30 })), r42Car('Por área, em março', '', r42Barras(A.map(x => [x[0], x[3], x[2]]), { r: 62 }), r42Leg(R45_MF), '<small>São 11, 12, 10 e 12 congregações.</small>')),
    r42G('1fr 1fr', r42Car('Atrasaram mais de uma vez', '<small>de janeiro a março</small>', ...[['Bela Vista', 'Área 2 · sem líder local', '3 vezes'], ['Vila União', 'Área 3', '2 vezes'], ['Vale da Bênção', 'Área 2 · sem líder local', '2 vezes']].map(x => r42Lin('', x[0], x[1], r42Et(x[2], 'ouro')))), r42Avi('Dos 4 atrasos de março, <b>2 são de congregação sem líder</b>. O lembrete sai sozinho três dias antes e no último dia; a senhora só liga para quem repete.')));
}

/* ---------------- 7. o consolidado dos 8 ---------------- */
function r45Todos(k, d) {
  const cel = ehCel(d);
  // por departamento: [casa, pessoas, cultos, casas, evangelizados, integrados], cada um [março, fevereiro]
  const D = {
    pres: { dep: [['cri', [1142, 1131], [268, 251], [96, 90], [171, 160], [32, 30]], ['moc', [1396, 1389], [352, 341], [120, 112], [262, 240], [61, 55]], ['sen', [1552, 1541], [405, 387], [522, 490], null, [24, 22]], ['hom', [958, 960], [181, 190], [143, 156], [88, 94], [19, 23]]],
      sec: [['mis', 'pessoas evangelizadas', 840, 812], ['fe', 'cestas entregues', 498, 480], ['ebd', 'vieram, em média, no domingo', 2870, 2811], ['fam', 'casais acompanhados', 74, 69]], c: ['A Igreja cresceu. Comece pelos Homens.', 'É o único dos 8 que caiu, e caiu nas 5 medidas. Em 9 congregações os Homens estão sem líder local.', 'Ver os Homens'], t: 'Os 8 na Igreja toda', s: '45 congregações' },
    jonas: { dep: [['cri', [262, 258], [66, 62], [24, 22], [41, 38], [8, 7]], ['moc', [371, 368], [92, 88], [30, 27], [66, 60], [15, 13]], ['sen', [418, 413], [112, 104], [148, 133], null, [8, 6]], ['hom', [249, 251], [45, 49], [34, 39], [20, 24], [4, 6]]],
      sec: [['mis', 'pessoas evangelizadas', 214, 205], ['fe', 'cestas entregues', 126, 120], ['ebd', 'vieram, em média, no domingo', 568, 561], ['fam', 'casais acompanhados', 18, 17]], c: ['A Área 2 cresceu. Comece pelos Homens.', 'Caíram nas 5 medidas, e 3 das 12 congregações estão sem líder dos Homens.', 'Ver as 3'], t: 'Os 8 na Área 2', s: '12 congregações' },
    abel: { dep: [['cri', [34, 33], [5, 5], [2, 2], [6, 5], [1, 1]], ['moc', [40, 39], [9, 8], [3, 2], [8, 7], [2, 1]], ['sen', [46, 45], [9, 8], [12, 10], null, [1, 1]], ['hom', [27, 27], [3, 4], [2, 4], [1, 3], [0, 1]]],
      sec: [['mis', 'pessoas evangelizadas', 12, 10], ['fe', 'cestas entregues', 14, 13], ['ebd', 'vieram, em média, no domingo', 58, 56], ['fam', 'sem líder local', null]], c: ['Vila Nova cresceu. Falta cuidar dos Homens.', 'Fizeram 3 cultos em março, contra 4, e visitaram 2 casas, contra 4. E a Família está sem líder local.', 'Pôr o líder'], t: 'Os 8 em Vila Nova', s: 'a sua congregação' }
  }[k], nm = ['Pessoas', 'Cultos', 'Casas visitadas', 'Evangelizados', 'Integrados'];
  const T = nm.map((n, i) => { const s = j => D.dep.reduce((a, x) => a + (x[i + 1] ? x[i + 1][j] : 0), 0), q = D.dep.filter(x => x[i + 1] && x[i + 1][0] < x[i + 1][1]); return [n, s(0), s(1), q.length ? `menos os ${R42_CASAS[q[0][0]].n}: de ${q[0][i + 1][1]} para ${q[0][i + 1][0]}` : '']; });
  const cx = v => (v ? `${r42N(v[0])} <small>${r42Dif(v[0], v[1])}</small>` : '<small>não conta</small>');
  const tab = r42Tab(d, '1.1fr 1.25fr repeat(4,1fr)', ['', 'Pessoas', 'Cultos', 'Casas', 'Evangeliz.', 'Integr.'], D.dep.map(x => [`<b>${R42_CASAS[x[0]].n}</b>`, ...x.slice(1).map(cx)]), l => [`pessoas ${l[1]} · cultos ${l[2]}<br>casas ${l[3]} · evangelizados ${l[4]}<br>integrados ${l[5]}`, ''], { n: 1 });
  return r42Tela(k, 'Resultados', d, { t: D.t, s: `${D.s} · março contra fevereiro`, dir: R45_MAR + (cel ? '' : r42Bt('Levar à reunião', 'grafico', '', 'r45-reuniao|montar')) }, r45Cham(...D.c), r42G('1.05fr 1fr', r42Car(r45Placar(T), '<small>os 4 departamentos</small>', r42Leg(R45_MF), r45Cr(T)).replace(/class="r45cr"/g, 'class="r45cr cu"'),
    r42Col(`<h3 class="sub">Os departamentos: as pessoas</h3>`, tab, `<h3 class="sub">As secretarias: o serviço</h3>`, r42Par('1fr 1fr', ...D.sec.map(x => `<div class="num"><small>${R42_CASAS[x[0]].n}</small>${x[2] === null ? '<strong style="color:#B91C1C">–</strong>' : `<strong>${r42N(x[2])}</strong>`}<small>${x[1]}${x[2] === null ? '' : ` · ${r42Dif(x[2], x[3])}`}</small></div>`)))));
}

/* ---------------- 8. monte o seu gráfico ---------------- */
function r45Grafico(k, d) {
  const cel = ehCel(d), g = h => r42Leg(R45_MF) + r42Barras(R45_RA.map(x => [x[0], x[5], x[6]]), { r: 62 });
  if (k === 'guardados') {
    const mini = (t, s, h) => r42Car(t, `<small>${s}</small>`, h, `<div class="bts" style="display:flex;gap:8px;justify-content:flex-end">${r42Lk('Abrir')}${r42Lk('Levar à reunião', 'r45-reuniao|montar')}</div>`);
    return r45ResT('marlene', d, 'Meu gráfico', { t: 'Os meus gráficos', s: 'os que a senhora guardou; todo mês os números se trocam sozinhos', dir: r42Bt('Novo gráfico', 'mais', 'ouro', 'r45-grafico|escolher') }, r42G('1fr 1fr', mini('Casas visitadas, por área', 'março', g()), mini('Cultos, mês a mês', 'a Igreja toda', r42Colunas([['jan', 371], ['fev', 387], ['mar', 405]], { h: 116, w: 48, v: 26 })), mini('As pessoas, por área', 'março', r42Leg(R42_PES) + r42Pilha(R42_AREAS.map(x => [x[0], [x[2], x[3], x[4]]]), { r: 62 })), mini('No prazo, por área', 'março', r42Leg(R45_MF) + r42Barras([['Área 1', 10, 10], ['Área 2', 10, 11], ['Área 3', 10, 9], ['Área 4', 11, 8]], { r: 62 }))));
  }
  const op = (t, L, on) => `<div><b style="font-size:13px">${t}</b><div class="r45cards" style="--n:2;margin-top:5px">${L.map(x => `<span class="${x === on ? 'on' : ''}" style="min-height:38px">${x}</span>`).join('')}</div></div>`;
  return r45ResT('marlene', d, 'Meu gráfico', { t: 'Monte o seu gráfico', s: 'quatro toques, e o gráfico muda na hora', dir: cel ? '' : r42Bt('Os que guardei', 'pasta', '', 'r45-grafico|guardados') }, r42G('1fr 1.35fr', r42Car('', '', op('1. O que mostrar', ['Pessoas', 'Cultos', 'Casas visitadas', 'Integradas', 'No prazo', 'Outra medida'], 'Casas visitadas'), op('2. De quem', ['As 4 áreas', 'As 45 congregações'], 'As 4 áreas'), op('3. De quando', ['Março e fevereiro', 'Mês a mês'], 'Março e fevereiro'), op('4. O jeito', ['Barras deitadas', 'Colunas', 'Só os números', 'Para cada 100'], 'Barras deitadas')),
    r42Col(r42Car('Casas visitadas pelas Senhoras, por área', r42Dif(522, 490), g(), '<hr style="border:0;border-top:1px solid var(--l);width:100%;margin:2px 0">', `<small><b>Em uma frase:</b> em março foram 522 casas, 32 a mais que em fevereiro. Só a Área 3 caiu, de 109 para 104.</small>`), r42Avi('O sistema só oferece o jeito que serve para aquela medida, para o gráfico nunca enganar.'), r42Par('1fr 1fr', r42Bt('Guardar', 'check', 'cheio', 'r45-grafico|guardados'), r42Bt('Levar à reunião', 'grafico', 'ouro cheio', 'r45-reuniao|montar')))));
}

/* ---------------- 9. levar à reunião ---------------- */
function r45Reuniao(k, d) {
  const cel = ehCel(d), L = R45_M4.map((n, i) => [n, ...R45_RV.marlene[i]]);
  if (k === 'tela1' || k === 'tela2') {
    const um = k === 'tela1', h = um ? `<h1>As Senhoras cresceram em março</h1><div class="r45gr">${L.map(x => `<div><small>${x[0]}</small><strong>${r42N(x[1])}</strong><small>${r42Dif(x[1], x[2])} sobre fevereiro</small></div>`).join('')}</div><div class="gb0">${r42Leg(R45_MF)}${r42Barras(L.slice(1, 3), { r: cel ? 104 : 210, folga: cel ? 1.75 : 1.4 })}</div>` : `<h1>A Área 3 precisa da nossa ajuda</h1><div class="gb0"><small>Casas visitadas, por área</small>${r42Leg(R45_MF)}${r42Barras(R45_RA.map(x => [x[0], x[5], x[6]]), { r: cel ? 62 : 110, folga: cel ? 1.7 : 1.34 })}</div><p style="margin:0">As outras três visitaram mais. A Área 3 foi de 109 para 104.</p>`;
    return r42Tela('marlene', 'Resultados', d, { cel: 'Reunião', sobre: `<div class="r45cheia"><div style="display:flex;align-items:center;gap:12px">${r42Logo(cel ? 30 : 44)}<small>Senhoras · USADESPA · março de 2027</small></div>${h}<div class="r45pe">${r42Bt(cel ? '' : 'Voltar', 'voltar', '', um ? 'r45-reuniao|montar' : 'r45-reuniao|tela1')}<span class="r45pts">${[0, 1, 2, 3, 4].map(i => `<i class="${i === (um ? 0 : 1) ? 'on' : ''}"></i>`).join('')}</span>${r42Bt(cel ? '' : 'Sair', 'fechar', '', 'r45-reuniao|montar')}${r42Bt(cel ? '' : 'Próxima', 'seta', 'ouro', um ? 'r45-reuniao|tela2' : 'r45-reuniao|montar')}</div></div>` }, '');
  }
  if (k === 'papel') {
    const folha = `<div class="papel folha r45fo"><div style="display:flex;gap:12px;align-items:center;border-bottom:2px solid var(--ti);padding-bottom:6px">${r42Logo(42)}<div><b style="font-size:16px;color:var(--ti)">Resultados das Senhoras · março de 2027</b><br>USADESPA · a Igreja toda, 45 congregações · comparado com fevereiro</div></div>
      <b>${r45Placar(L)}</b>${r42Leg(R45_MF)}${r45Cr(L.map((x, i) => [...x, ['', 'só a Área 3 caiu', 'só a Área 3 caiu', ''][i]]))}<b>Por área</b>${r42Tab('celular' === d ? d : 'notebook', '.8fr repeat(4,1fr)', ['', 'Senhoras', 'Cultos', 'Casas', 'Integradas'], R45_RA.map(x => [`<b>${x[0]}</b>`, ...[1, 3, 5, 7].map(i => `${x[i]} <small>${r42Dif(x[i], x[i + 1])}</small>`)]), l => [`senhoras ${l[1]} · cultos ${l[2]}<br>casas ${l[3]} · integradas ${l[4]}`, ''], { n: 1 })}
      <b>Para conversar</b><div>1. Como ajudar a Área 3 a voltar a visitar.<br>2. As 4 congregações que estão sem líder local.<br>3. O que Cidade Jardim fez para crescer tanto.</div><small style="text-align:right">Tirado do sistema em 06/05/2027 por Ir. Marlene Duarte</small></div>`;
    return r42Tela('marlene', 'Resultados', d, { volta: 1, cel: 'Para imprimir', t: 'O relatório da reunião, no papel', s: 'folha A4; sai igual a esta', dir: r42Bt('Baixar o PDF', 'doc') + r42Bt('Imprimir', 'imprimir', 'ouro') }, folha);
  }
  const pg = [['O mês contra fevereiro', 'cresceu em 4 de 4', 1], ['As 4 áreas, nas casas visitadas', 'o gráfico que a senhora guardou', 1], ['As pessoas: quem chegou e quem saiu', '19 chegaram, 8 saíram', 1], ['Os cultos e as ações', 'por tipo', 1], ['O que vamos fazer', '3 pontos para conversar', 1], ['Quem mandou no prazo', '41 de 45', 0], ['O dinheiro, num resumo', 'só se a reunião pedir', 0]];
  return r45ResT('marlene', d, 'Levar à reunião', { t: 'Levar à reunião', s: 'escolha as páginas; cada uma vira uma tela grande e uma parte da folha', dir: R45_MAR }, r42G('1.3fr 1fr', r42Car('As páginas', '5 escolhidas', ...pg.map((x, i) => r42Lin(`<i class="r45cx${x[2] ? ' on' : ''}">${x[2] ? r42Ic('check', 14, '#fff', 3) : ''}</i>`, x[0], x[1], i < 5 && !cel ? '<small>arraste para mudar a ordem</small>' : ''))),
    r42Col(r42Car('A reunião', '', r42Cp('Qual', 'Reunião das líderes · sábado, 15/05, 9h', 'setaBaixo'), r42Cp('Para conversar', '1. Como ajudar a Área 3.<br>2. As 4 sem líder local.<br>3. O que Cidade Jardim fez.', '', { area: 1 })), r42Bt('Abrir em tela cheia', 'grafico', 'ouro cheio', 'r45-reuniao|tela1'), r42Bt('Ver o papel', 'imprimir', 'cheio', 'r45-reuniao|papel'), r42Avi('Na tela cheia não aparece nome de ninguém, só números. Serve na televisão ou no projetor.'))));
}
