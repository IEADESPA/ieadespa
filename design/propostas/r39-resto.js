/* ---------------- 4. O DINHEIRO: a Tesouraria Geral confere os comprovantes depois do prazo e, conferido, lança sozinho no centro de custo ---------------- */
// fica no Financeiro (a casca da Tesouraria Geral), em "Pessoas e repasses", logo depois de "Repasses"
{ const G = FIN13.tarefa.find(x => x[0] === 'Pessoas e repasses'); if (!G[1].includes('Comprovantes dos departamentos')) G[1].splice(G[1].indexOf('Repasses') + 1, 0, 'Comprovantes dos departamentos'); }
ICO13['Comprovantes dos departamentos'] = 'recibo';
// a fila: [sigla, congregação, o quê, valor, tom]
const R39_COMP = [['UMA', 'UMADESPA · Vila Nova', 'para a Geral · Pix de 05/03', 50], ['UMA', 'UMADESPA · Vila Nova', 'no local, na conta da igreja · Pix de 05/03', 150], ['UMA', 'UMADESPA · Monte Sião', 'para a Geral · Pix de 08/03', 80], ['USA', 'USADESPA · Vila Nova', 'para a Geral · Pix de 08/03', 120], ['SEMI', 'SEMIADESPA · Cidade Jardim', 'para a Geral · Pix de 02/03', 95], ['EBD', 'EBD · Jardim Ipê', 'no local, na conta da igreja · Pix de 01/03', 260], ['UCA', 'UCADESPA · Bela Vista', 'para a Geral · Pix de 09/03', 30]];
const r39CompLista = (p, sel, cel) => r32Car(p, cel ? 'Para conferir' : 'Os comprovantes de fevereiro', r18Etiq(p, '41', 'azul'), R39_COMP.slice(0, cel ? 4 : 7).map((x, i) => r28Pes(p, r39Sigla(p, x[0], 32), x[1], x[2], `<strong style="font-size:13.5px;color:${p.titulo};font-variant-numeric:tabular-nums;flex:none">${r18R(x[3])}</strong>`, { i, alt: 46, sel: sel === i })).join('') + r20Nota(p, cel ? '+ 37 comprovantes' : '+ 34 comprovantes · o que ficou no local sem a marca “na conta da igreja” não vem para cá: é só informação'), cel);
// o que lança: [centro de custo, valor, a descrição]
const r39Lanca = (p, L) => `<div style="border:1px dashed ${p.campoBorda};border-radius:12px;padding:9px 12px;display:flex;flex-direction:column;gap:4px"><span style="font-size:11.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:${p.suave}">Conferido, lança sozinho</span>${L.map(x => `<div style="display:flex;align-items:center;gap:10px"><span style="flex:1;min-width:0;font-size:13px;line-height:1.35;color:${p.texto}">Entrada no centro de custo <strong style="color:${p.titulo}">${x[0]}</strong> · ${x[2]}</span><strong style="font-size:14px;color:${m8Verde(p)};font-variant-numeric:tabular-nums;white-space:nowrap">+ ${r18R(x[1])}</strong></div>`).join('')}</div>`;
function r39CompAberto(p, kp, cel) {
  const D = {
    geral: { tit: 'UMADESPA · Vila Nova · para a Geral', pix: ['Banco', 50, '05/03/2027, 19h40', 'Lucas Moreira', 'IEADESPA (conta geral)'], fatos: [['O relatório diz', 'R$ 50,00 para a Geral, de R$ 200,00 no mês'], ['Enviado', '09/03, por Lucas Moreira, líder local']], lanca: [['UMADESPA (Geral)', 50, 'repasse de Vila Nova, fevereiro']] },
    local: { tit: 'UMADESPA · Vila Nova · no local', pix: ['Banco', 150, '05/03/2027, 19h44', 'Lucas Moreira', 'IEADESPA (conta geral)'], fatos: [['O relatório diz', 'R$ 150,00 ficaram no local, marcados “na conta da igreja”'], ['Enviado', '09/03, por Lucas Moreira, líder local']], lanca: [['UMADESPA · Vila Nova', 150, 'o que ficou no local, fevereiro']] },
    naobate: { tit: 'UMADESPA · Monte Sião · para a Geral', pix: ['Banco', 70, '08/03/2027, 08h12', 'Davi Araújo', 'IEADESPA (conta geral)'], fatos: [['O relatório diz', 'R$ 80,00 para a Geral'], ['O comprovante', 'R$ 70,00, em 08/03']] }
  }[kp];
  const nb = kp === 'naobate';
  const corpo = `${r39FotoPix(p, D.pix, cel ? 150 : 176)}${r31Fatos(p, D.fatos, cel)}${nb ? `${r39Grade(p, [['O que entrou de verdade', 70, '', 'r']], 1, { cel, campo: { 0: { foco: 1 } } })}${r37Campo(p, 'O que aconteceu', 'o comprovante é de R$ 70,00; faltam R$ 10,00', { obrig: 1 })}${r39Lanca(p, [['UMADESPA (Geral)', 70, 'repasse de Monte Sião, fevereiro']])}${r21Ouro(p, 'Lançar R$ 70,00 e avisar a Secretaria Geral', 'check', cel ? 44 : 42)}` : `${r39Lanca(p, D.lanca)}<div style="display:flex;gap:10px">${r21Ouro(p, cel ? 'Conferido: lançar' : 'Conferido no extrato: lançar', 'check', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1.6')}${r37Verm(p, 'Não bate', 'alerta', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1')}</div>`}`;
  return r32Car(p, cel ? D.tit.replace('UMADESPA · ', '') : D.tit, nb ? r18Etiq(p, 'não bate', 'verm') : r18Etiq(p, 'para conferir', 'ouro'), corpo, cel);
}
function r39Lancados(p, cel) {
  const L = [['11/03', 'UMADESPA (Geral)', 'repasse de Vila Nova', 50], ['11/03', 'UMADESPA · Vila Nova', 'ficou no local', 150], ['11/03', 'UMADESPA (Geral)', cel ? 'repasse de Monte Sião' : 'repasse de Monte Sião (o comprovante: R$ 70,00)', 70], ['11/03', 'USADESPA (Geral)', 'repasse de Vila Nova', 120], ['11/03', 'SEMIADESPA (Geral)', 'repasse de Cidade Jardim', 95], ['12/03', 'EBD · Jardim Ipê', 'ficou no local', 260], ['12/03', 'UCADESPA (Geral)', 'repasse de Bela Vista', 30]];
  if (cel) return r39Nums(p, [['R$ 7.480,00', 'Lançados', '38 comprovantes'], ['1', 'Não bateu', 'Monte Sião', m8Verm(p)]], 1) + r16aListaCel(p, L.slice(0, 6).map(x => [x[1], `${x[0]} · ${x[2]}`, `<strong style="font-size:13px;color:${m8Verde(p)};white-space:nowrap">+ ${r18R(x[3])}</strong>`]));
  const nums = r39Nums(p, [['38 de 41', 'Conferidos', 'de fevereiro'], ['R$ 7.480,00', 'Lançados', 'nos centros de custo dos 8'], ['1', 'Não bateu', 'Monte Sião, R$ 10,00 a menos', m8Verm(p)], ['3', 'Para conferir', 'mandados em 10/03']]);
  const tab = r39Tab(p, '70px minmax(0,1.1fr) minmax(0,1.6fr) 120px 150px', ['Quando', 'Centro de custo', 'De onde', 'Valor', 'Quem conferiu'], L.map(x => [x[0], x[1], x[2], `<strong style="color:${m8Verde(p)}">+ ${r18R(x[3])}</strong>`, 'João da Silva']), { alt: 38 });
  return `${nums}${tab}${r16aAviso(p, 'Cada entrada leva ao relatório e ao comprovante de onde veio. O centro de custo de cada congregação (a UMADESPA de Vila Nova) nasce com este módulo; o do departamento na Geral já existe (a UMADESPA (Geral), #86).')}`;
}
function r39Dinheiro(p, k, d) {
  const cel = ehCel(d);
  const abas = r37Abas(p, [['Para conferir', 3], ['Não bate', 1], ['Lançados', 38]], k === 'naobate' ? 'Não bate' : k === 'centro' ? 'Lançados' : 'Para conferir', r18F(p));
  const pils = r37Pils(p, [['Conferir', 3], ['Não bate', 1], ['Lançados', 38]], k === 'naobate' ? 'Não bate' : k === 'centro' ? 'Lançados' : 'Conferir');
  if (cel) return r20Cel(p, 'geral', 'Comprovantes', `${pils}${k === 'centro' ? r39Lancados(p, 1) : r39CompAberto(p, k, 1)}`);
  const tit = r18Tit(p, 'Comprovantes dos departamentos · fevereiro', 'o local mandou até 10/03; confira com o extrato e lance · hoje, quinta, 11/03/2027', m8Nivel(p, 'Os 8 · a Igreja toda'));
  if (k === 'centro') return r20Casca(p, 'geral', 'Comprovantes dos departamentos', `${tit}${abas}${r39Lancados(p, 0)}`);
  const sel = k === 'local' ? 1 : k === 'naobate' ? 2 : 0;
  return r20Casca(p, 'geral', 'Comprovantes dos departamentos', `${tit}${abas}${r17Dois(r39CompLista(p, sel), r39CompAberto(p, k, 0), '1fr 1.15fr')}`);
}
const PERFIS39_DIN = [['geral', 'Tesouraria Geral · o que foi para a Geral'], ['local', 'Tesouraria Geral · o que ficou no local, na conta'], ['naobate', 'Tesouraria Geral · o comprovante não bate'], ['centro', 'Tesouraria Geral · o que já lançou']];

/* ---------------- 5. O CONSOLIDADO: a congregação, a área e o campo, mês a mês ---------------- */
// [sigla, nome, quantos são, casas visitadas, eventos, integração, para a Geral, no local]
const R39_CVN = [['UCA', 'UCADESPA', '28 crianças', 6, 1, 1, 30, 45], ['UMA', 'UMADESPA', '40 jovens', 10, 2, 3, 50, 150], ['USA', 'USADESPA', '36 irmãs', 14, 1, 0, 120, 80], ['UHA', 'UHADESPA', '22 irmãos', 5, 0, 1, 60, 40], ['SEMI', 'SEMIADESPA', '9 no discipulado', 18, 2, 3, 90, 60], ['AF', 'Ação da Fé', '12 cestas', '', 1, 0, 0, 85], ['EBD', 'EBD', '86 alunos', '', 0, 1, 0, 410], ['FAM', 'Família', '24 famílias', 7, 1, 0, 25, 35]];
const r39Rs = v => v === '' ? R39_TRACO : r18R(v);
const r39N = v => v === '' ? R39_TRACO : v.toLocaleString('pt-BR');
function r39ConsVN(p, cel) {
  if (cel) return r39Cel(p, 'Vila Nova · fevereiro', `${r39Nums(p, [['9', 'Integrações', 'nos 8'], ['R$ 375,00', 'Para a Geral', 'R$ 905,00 no local']], 1)}${r16aListaCel(p, R39_CVN.map(x => [x[1], `${x[2]} · ${r18R(x[6])} à Geral`, r39Sit(p, 'aceito')]))}`);
  const tit = r18Tit(p, 'Consolidado · Vila Nova · fevereiro', 'os 8 departamentos e secretarias, aceitos pela Secretaria Geral · hoje, sexta, 26/03/2027', `${m8Nivel(p, 'Fevereiro de 2027')}${m8Linha(p, 'Imprimir', 'imprimir')}`);
  const linhas = R39_CVN.map(x => [`<span style="display:flex;align-items:center;gap:9px">${r39Sigla(p, x[0], 28)}${x[1]}</span>`, x[2], r39N(x[3]), x[4], x[5], r39Rs(x[6]), r39Rs(x[7])]).concat([['Os 8', '', 60, 8, 9, r18R(375), r18R(905)]]);
  const tab = r39Tab(p, 'minmax(0,1.3fr) minmax(0,1.2fr) 120px 80px 100px 120px 120px', ['Departamento', 'Quantos são', 'Casas visitadas', 'Eventos', 'Integração', 'Para a Geral', 'No local'], linhas, { alt: 44, total: 1, dir: 1 });
  return r39Casca(p, 'abel', 'Consolidado', `${tit}${tab}${r16aAviso(p, 'No local: R$ 905,00, dos quais <strong>R$ 640,00 na conta da igreja</strong> (UMADESPA, USADESPA e EBD), lançados nos centros de custo de Vila Nova. O resto ficou com os departamentos e é só informação. Integração soma conversão, reconciliação e de outra igreja, nos 8.')}`);
}
const R39_CA2 = [['Vila Nova', 40, 10, 2, 3, 50, 150], ['Cidade Jardim', 25, 6, 1, 1, 40, 60], ['Bela Vista', 12, 2, 0, 0, 0, 0, 'a'], ['Jardim Ipê', 31, 8, 1, 2, 35, 90], ['Monte Sião', 44, 12, 2, 1, 70, 110], ['Nova Esperança', 18, 4, 1, 0, 25, 40], ['Boas Novas', 22, 5, 1, 1, 30, 45], ['Monte Carmelo', 27, 7, 1, 2, 30, 70], ['Vale da Bênção', 15, 3, 0, 0, 0, 20, 'a'], ['Santa Rita', 20, 5, 1, 1, 20, 35], ['Parque Verde', 29, 9, 2, 1, 45, 80], ['Recanto', 10, 1, 0, 0, 0, 0, 'a']];
function r39ConsA2(p, cel) {
  const nums = r39Nums(p, [['293', 'Jovens', 'nas 12 congregações'], ['12', 'Integrações', '12 eventos'], ['R$ 345,00', 'Para a Geral', 'conferido e lançado'], ['3', 'A área preencheu', 'sem líder local', R17_TONS.ouro[p.e ? 3 : 1]]].slice(0, cel ? 2 : 4), cel);
  if (cel) return r39Cel(p, 'UMADESPA · Área 2', `${nums}${r16aListaCel(p, R39_CA2.slice(0, 8).map(x => [x[0], `${x[1]} jovens · ${x[4]} integrações · ${r18R(x[5])}`, x[7] ? r18Etiq(p, 'a área', 'azul') : r39Sit(p, 'aceito')]))}${r20Nota(p, '+ 4 congregações')}`);
  const tit = r18Tit(p, 'Consolidado · UMADESPA · Área 2 · fevereiro', 'as 12 congregações, aceitas pela Secretaria Geral · hoje, sexta, 26/03/2027', `${m8Nivel(p, 'Fevereiro de 2027')}`);
  const linhas = R39_CA2.map(x => [x[0], x[1], x[2], x[3], x[4], r18R(x[5]), r18R(x[6]), x[7] ? r18Etiq(p, 'a área preencheu', 'azul') : r39Sit(p, 'aceito')]).concat([['Área 2', 293, 72, 12, 12, r18R(345), r18R(700), '']]);
  const tab = r39Tab(p, 'minmax(0,1.3fr) 80px 120px 80px 100px 110px 110px 150px', ['Congregação', 'Jovens', 'Casas visitadas', 'Eventos', 'Integração', 'Para a Geral', 'No local', 'Situação'], linhas, { alt: 33, total: 1, dir: 1 });
  return r39Casca(p, 'tiago', 'Consolidado', `${tit}${nums}${tab}`);
}
const R39_CG = [['UCA', 'UCADESPA', '1.120 crianças', 210, 38, 31, 1150, 1640, 45], ['UMA', 'UMADESPA', '1.380 jovens', 340, 52, 58, 1725, 2980, 45], ['USA', 'USADESPA', '1.540 irmãs', 520, 41, 17, 2640, 2210, 45], ['UHA', 'UHADESPA', '960 irmãos', 180, 22, 24, 1480, 1150, 45], ['SEMI', 'SEMIADESPA', '310 no discipulado', 690, 47, 96, 3920, 1870, 45], ['AF', 'Ação da Fé', '480 cestas', '', 30, 9, 520, 2340, 45], ['EBD', 'EBD', '3.650 alunos', '', 12, 40, 0, 14300, 45], ['FAM', 'Família', '1.020 famílias', 260, 25, 14, 790, 980, 44]];
function r39ConsGeral(p, cel) {
  const nums = r39Nums(p, [['359 de 360', 'Relatórios aceitos', '1 devolvido à Geral', ''], ['289', 'Integrações', 'conversão, reconciliação, de outra igreja'], ['267', 'Eventos', 'local, área e Geral'], ['R$ 12.225,00', 'Para a Geral', 'conferido e lançado']].slice(0, cel ? 2 : 4), cel);
  if (cel) return r39Cel(p, 'O campo · fevereiro', `${nums}${r16aListaCel(p, R39_CG.map(x => [x[1], `${x[2]} · ${x[5]} integrações`, `<strong style="font-size:13px;color:${p.titulo};white-space:nowrap">${r18R(x[6])}</strong>`]))}`);
  const tit = r18Tit(p, 'Consolidado · a Igreja toda · fevereiro', 'os 8 departamentos e secretarias nas 45 congregações · hoje, sexta, 26/03/2027', `${m8Nivel(p, 'Fevereiro de 2027')}${m8Linha(p, 'Imprimir', 'imprimir')}`);
  const linhas = R39_CG.map(x => [`<span style="display:flex;align-items:center;gap:9px">${r39Sigla(p, x[0], 28)}${x[1]}</span>`, `${x[8]} de 45`, x[2], r39N(x[3]), x[4], x[5], r18R(x[6]), r18R(x[7])]).concat([['Os 8', '359 de 360', '', '2.200', 267, 289, r18R(12225), r18R(27470)]]);
  const tab = r39Tab(p, 'minmax(0,1.2fr) 95px minmax(0,1.25fr) 110px 75px 95px 120px 120px', ['Departamento', 'Aceitos', 'Quantos são', 'Casas visitadas', 'Eventos', 'Integração', 'Para a Geral', 'No local'], linhas, { alt: 42, total: 1, dir: 1 });
  return r39Casca(p, 'miriam', 'Consolidado', `${tit}${nums}${tab}`);
}
const R39_MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun'];
const R39_MM = [['Relatórios aceitos', [45, 45, 45, 44, 45, 45]], ['Jovens', [1352, 1380, 1391, 1404, 1398, 1415]], ['Casas visitadas', [318, 340, 362, 301, 355, 372]], ['Eventos', [44, 52, 61, 48, 57, 66]], ['Integração', [49, 58, 63, 51, 60, 71]], ['Para a Geral', [1610, 1725, 1840, 1690, 1905, 2130], 'r'], ['No local', [2760, 2980, 3150, 2870, 3240, 3410], 'r']];
function r39ConsMeses(p, cel) {
  const integ = R39_MM[4][1], max = Math.max(...integ);
  const barras = (alt) => `<div style="display:flex;align-items:flex-end;gap:${cel ? 10 : 14}px;height:${alt}px;padding-top:6px">${integ.map((v, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0"><span style="font-size:11.5px;font-weight:700;color:${p.titulo}">${v}</span><span style="width:100%;max-width:46px;height:${Math.round((alt - 44) * v / max)}px;border-radius:6px 6px 2px 2px;background:${i === 5 ? r39Cor(p) : (p.e ? '#4A1530' : '#F3C4DB')}"></span><span style="font-size:11.5px;color:${p.suave}">${R39_MESES[i]}</span></div>`).join('')}</div>`;
  const graf = r32Car(p, 'Integração, mês a mês', cel ? '' : r20Nota(p, 'conversão, reconciliação e de outra igreja'), barras(cel ? 150 : 170), cel);
  if (cel) return r39Cel(p, 'UMADESPA · mês a mês', `${r39Nums(p, [['71', 'Integração em junho', 'o maior do ano'], ['R$ 2.130,00', 'Para a Geral', 'em junho']], 1)}${graf}${r16aListaCel(p, R39_MM.slice(1, 5).map(x => [x[0], R39_MESES.map((m, i) => `${m} ${x[1][i].toLocaleString('pt-BR')}`).slice(3).join(' · '), '']))}`);
  const tit = r18Tit(p, 'Mês a mês · UMADESPA · a Igreja toda', 'janeiro a junho de 2027 · hoje, quinta, 15/07/2027', `${m8Nivel(p, 'UMADESPA · a Igreja toda')}${m8Linha(p, 'Baixar a planilha', 'planilha')}`);
  const tab = r39Tab(p, `minmax(0,1.4fr) repeat(6,minmax(0,1fr))`, ['', ...R39_MESES.map(m => `${m}/2027`)], R39_MM.map(x => [x[0], ...x[1].map(v => x[2] ? r18R(v) : v.toLocaleString('pt-BR'))]), { alt: 38, dir: 1 });
  return r39Casca(p, 'daniel', 'Mês a mês', `${tit}${tab}${r17Dois(graf, r18Col(r16aAviso(p, 'Só entram os relatórios aceitos pela Secretaria Geral. Abril mostra 44 de 45: um foi devolvido à Geral do departamento e, quando for aceito, conta em abril, o mês dele.'), r20Nota(p, 'Troque o departamento e o nível no alto: a área vê as congregações dela; a congregação vê os 8 dela.')), '1.4fr 1fr')}`);
}
const r39Consolidado = (p, k, d) => { const cel = ehCel(d); return k === 'area' ? r39ConsA2(p, cel) : k === 'geral' ? r39ConsGeral(p, cel) : k === 'meses' ? r39ConsMeses(p, cel) : r39ConsVN(p, cel); };
const PERFIS39_CONS = [['local', 'Dirigente de Vila Nova · os 8 em fevereiro'], ['area', 'UMADESPA da Área 2 · as 12 congregações'], ['geral', 'Secretaria Geral · o campo em fevereiro'], ['meses', 'Líder geral da UMADESPA · mês a mês']];

/* ---------------- 6. OS CAMPOS DE CADA DEPARTAMENTO, OS PRAZOS E QUEM FAZ CADA PASSO (a Secretaria Geral, pela tela) ---------------- */
const R39_CAMPOS = [['Membros em comunhão', 'Quantos são', 'cad', 'número'], ['Membros sem comunhão', 'Quantos são', 'cad', 'número'], ['Congregados', 'Quantos são', 'cad', 'número'], ['Casas visitadas', 'Ações', '', 'número'], ['Jovens evangelizados', 'Ações', '', 'número'], ['Orações normais', 'Ações', 'ant', 'número'], ['Extras', 'Ações', '', 'número'], ['Contribuintes da mensalidade', 'Dinheiro', 'ant', 'número'], ['Mensalidades', 'Dinheiro', '', 'dinheiro'], ['Ofertas', 'Dinheiro', '', 'dinheiro'], ['Campanhas', 'Dinheiro', '', 'dinheiro'], ['Outros', 'Dinheiro', '', 'dinheiro']];
const R39_DEPS = [['UCA', 'UCADESPA', 10], ['UMA', 'UMADESPA', 12], ['USA', 'USADESPA', 14], ['UHA', 'UHADESPA', 14], ['SEMI', 'SEMIADESPA', 14], ['AF', 'Ação da Fé', 28], ['EBD', 'EBD', 12], ['FAM', 'Família', 14]];
const r39Anota = p => `<span style="height:18px;padding:0 6px;border-radius:9px;border:1px solid ${p.campoBorda};font-size:10.5px;font-weight:700;color:${p.suave};display:inline-flex;align-items:center">anota todo mês</span>`;
function r39CamposLista(p, cel) {
  if (cel) return r32Car(p, 'Os campos da UMADESPA', r18Etiq(p, '12', 'azul'), R39_CAMPOS.slice(0, 9).map((x, i) => r28Pes(p, '', x[0], `${x[1]} · ${x[3]}`, x[2] ? r39Orig(p, x[2]) : r39Anota(p), { i, alt: 42 })).join('') + r20Nota(p, '+ 3 campos · e os iguais nos 8'), 1);
  const tab = r39Tab(p, 'minmax(0,1.8fr) minmax(0,0.9fr) 140px 76px 56px', ['Campo', 'Grupo', 'De onde vem', 'Tipo', ''], R39_CAMPOS.map(x => [x[0], x[1], x[2] ? r39Orig(p, x[2]) : r39Anota(p), x[3], r39Link(p, 'Mudar')]), { alt: 34 });
  return tab;
}
function r39CamposSG(p, cel) {
  if (cel) return r39Cel(p, 'Campos · UMADESPA', `${r37Pils(p, [['UCA'], ['UMA'], ['USA'], ['UHA'], ['mais']], 'UMA')}${r39CamposLista(p, 1)}${r21Ouro(p, 'Campo novo', 'mais', 44)}`);
  const tit = r18Tit(p, 'Campos dos departamentos', 'o que cada relatório pede; a Secretaria Geral muda pela tela, sem programador', `${m8Ouro(p, 'Campo novo', 'mais', 42)}`);
  const deps = r32Car(p, 'Os 8', '', R39_DEPS.map((x, i) => r28Pes(p, r39Sigla(p, x[0], 30), x[1], `${x[2]} campos · desde jan/2027`, '', { i, alt: 44, sel: i === 1 })).join(''));
  const fixos = r16aAviso(p, '<strong>Iguais nos 8, não se mudam aqui:</strong> Eventos (local, área, Geral), Integração (conversão, reconciliação, de outra igreja), os totais e “Foi para a Geral / Ficou no local”, com o comprovante.');
  return r39Casca(p, 'miriam', 'Campos dos departamentos', `${tit}${r17Dois(deps, r18Col(r32Car(p, 'Os campos da UMADESPA', r18Etiq(p, '12', 'azul'), r39CamposLista(p, 0).replace(/background:[^;]*;border:1px solid [^;]*;border-radius:14px;overflow:hidden;flex:none/, 'overflow:hidden;flex:none;margin:0 -14px -11px')), fixos), '1fr 2.6fr')}`);
}
function r39CamposNovo(p, cel) {
  const form = (c) => `${r37Campo(p, 'Nome do campo', 'Cultos de jovens', { obrig: 1, foco: 1 })}${r38Campo2(r38Rot(p, 'Grupo', 1), r38Escolha(p, [['Ações', 'o que fizeram no mês', 1], ['Quantos são', 'pessoas, famílias, cestas']], c))}${r38Campo2(r38Rot(p, 'De onde vem', 1), r38Escolha(p, [['Do mês anterior', 'vem preenchido; confere', 1], ['Anota todo mês', 'começa vazio']], c))}${r38Campo2(r38Rot(p, 'Tipo', 1), r38Escolha(p, [['Número', '', 1], ['Dinheiro', '']], 1))}${r16aAviso(p, c ? 'Vale a partir do relatório de março. O de fevereiro fica como está.' : '<strong>Vale a partir do relatório de março de 2027.</strong> O de fevereiro já começou e fica como está; os meses antigos não mudam.')}`;
  if (cel) return r39Cel(p, 'Campo novo · UMADESPA', `${form(1)}${r21Ouro(p, 'Guardar o campo', 'check', 44)}`, { voltar: 1, semAbas: 1 });
  const fundo = r39CamposSG(p, 0);
  const dlg = r39Dialogo(p, 560, `<strong style="font-size:18px;color:${p.titulo}">Campo novo na UMADESPA</strong>${form(0)}<div style="display:flex;gap:10px;justify-content:flex-end">${m8Linha(p, 'Cancelar')}${m8Ouro(p, 'Guardar o campo', 'check', 40)}</div>`);
  return fundo.replace(/<\/div>\s*$/, `${dlg}</div>`);
}
function r39Prazos(p, cel) {
  const dia = (rot, v, d) => `<div style="display:flex;align-items:center;gap:12px;min-height:${cel ? 46 : 44}px;border-top:1px solid ${p.linha}"><span style="flex:1;min-width:0;font-size:13.5px;font-weight:600;color:${p.titulo};line-height:1.3">${rot}${d && !cel ? `<span style="display:block;font-size:11.5px;font-weight:400;color:${p.suave}">${d}</span>` : ''}</span><span style="width:${cel ? 92 : 110}px;height:36px;border:1px solid ${p.campoBorda};border-radius:8px;box-sizing:border-box;background:${p.campo};display:flex;align-items:center;justify-content:space-between;padding:0 10px;font-size:13.5px;color:${p.suave};flex:none">dia <strong style="font-size:14px;color:${p.titulo}">${v}</strong></span></div>`;
  const corpo = `${dia('O local preenche e envia até', 10, 'o dirigente ou o líder local; depois não edita mais')}${dia('A área confere e corrige até', 15, 'do dia seguinte ao do local')}${dia('A Geral do departamento até', 20, 'confirma ou corrige')}${dia('A Secretaria Geral confere até', 25, 'aceito, ninguém muda mais')}${dia('A Tesouraria Geral confere a partir do', 11, 'os comprovantes; conferido, lança sozinho')}`;
  const card = r32Car(p, 'As janelas do mês', r18Etiq(p, 'os 8', 'azul'), `<div style="display:flex;flex-direction:column">${corpo}</div>${r20Nota(p, 'Mudou um dia? Vale a partir do mês seguinte. Ao fechar uma janela, o relatório segue como está.')}`, cel);
  if (cel) return r39Cel(p, 'Prazos', `${card}${r21Ouro(p, 'Guardar', 'check', 44)}`, { voltar: 1, semAbas: 1 });
  const tit = r18Tit(p, 'Prazos', 'as janelas de cada passo, todo mês, para os 8', m8Ouro(p, 'Guardar', 'check', 42));
  return r39Casca(p, 'miriam', 'Prazos', `${tit}${r17Dois(card, r18Col(r32Car(p, 'Como fica o relatório de março', '', r39Janelas(p, -1, { sub: { 0: 'até 10/04', 1: '11 a 15/04', 2: '16 a 20/04', 3: '21 a 25/04' } })), r16aAviso(p, 'Os dias valem para os 8. Quem não mandou até o fim da janela do local: a área preenche na janela dela.')), '1.3fr 1fr')}`);
}
const R39_PASSOS = [['1', 'Preenche e envia', 'Dirigente da congregação · Líder local do departamento (na EBD, Superintendente local)', 'local', 'Dirigente · líder local'], ['2', 'Confere e pode corrigir', 'Líder de área do departamento', 'área', 'Líder de área'], ['3', 'Confirma ou corrige', 'Líder geral do departamento', 'Geral', 'Líder geral'], ['4', 'Conferência simples e trava', 'Secretaria Geral', 'Geral', 'Secretaria Geral'], ['$', 'Confere os comprovantes e lança', 'Tesouraria Geral', 'Geral', 'Tesouraria Geral']];
function r39Cargos(p, cel) {
  if (cel) return r39Cel(p, 'Quem faz cada passo', `${r16aListaCel(p, R39_PASSOS.map(x => [x[1], x[4], r18Etiq(p, x[3], 'azul')]))}${r16aAviso(p, 'O acesso vem do cargo, na Estrutura. A Geral muda o ver e o editar pela tela.')}`);
  const tit = r18Tit(p, 'Quem faz cada passo', 'o acesso vem do cargo, na Estrutura; ninguém ganha acesso pelo nome', `${m8Linha(p, 'Abrir os perfis de acesso', 'seta')}`);
  const tab = r39Tab(p, '44px minmax(0,1fr) minmax(0,2fr) 90px', ['', 'O passo', 'Quem faz (o cargo)', 'Nível'], R39_PASSOS.map(x => [r27Bola(p, x[0], 'ok', 24), x[1], x[2], r18Etiq(p, x[3], 'azul')]), { alt: 44 });
  const novos = r32Car(p, 'Os cargos novos na Estrutura', r18Etiq(p, '24', 'azul'), `${r20Nota(p, 'Para cada um dos 8: o líder local, o líder de área e o líder geral (o nome do cargo se muda na Estrutura; na EBD, “Superintendente”).')}<div style="display:flex;flex-wrap:wrap;gap:6px">${R39_DEPS.map(x => r18Etiq(p, x[1], 'roxo')).join('')}</div>`);
  const vago = r16aAviso(p, '<strong>Cargo vago:</strong> quem está acima preenche. Bela Vista está sem líder local da UMADESPA: o dirigente preenche até o dia 10; se não, a área, na janela dela.');
  return r39Casca(p, 'miriam', 'Quem faz cada passo', `${tit}${tab}${r17Dois(novos, vago, '1.3fr 1fr')}${r16aAviso(p, 'Ver e editar de cada cargo se mudam em Estrutura › Perfis de acesso (rodada 36), pela Geral, sem programador.')}`);
}
const r39Campos = (p, k, d) => { const cel = ehCel(d); return k === 'novo' ? r39CamposNovo(p, cel) : k === 'prazos' ? r39Prazos(p, cel) : k === 'cargos' ? r39Cargos(p, cel) : r39CamposSG(p, cel); };
const PERFIS39_CAMPOS = [['sg', 'Secretaria Geral · os campos da UMADESPA'], ['novo', 'Secretaria Geral · um campo novo'], ['prazos', 'Secretaria Geral · as janelas do mês'], ['cargos', 'Secretaria Geral · quem faz cada passo']];
