/* ---------------- 5 e 6. FINANCEIRO, O INCREMENTO 11: O RELATÓRIO DO MÊS FECHADO E "MINHAS CONTRIBUIÇÕES" ---------------- */
// O fechamento do mês e a reabertura JÁ TÊM desenho aprovado: a r28 "A auditoria ao vivo e o fechamento do mês" (23/11/2026):
// o Conselho Fiscal confere cada nota, a nota trava com 2 de 3, o voto da maioria fecha o mês perto da prestação de contas, e
// reabrir só com a maioria e a autorização do Ministério, com a data. O que falta desenhar é (a) o RELATÓRIO de cada congregação
// no mês fechado (o que ficou, para a congregação, a área, a Geral e o Conselho) e (b) "Minhas contribuições" na Minha vida.
// As regras do dinheiro, só as decididas (plano da fase 10, "A realidade do dinheiro" e as rodadas 20 a 27): o relatório fecha
// quando a Geral aceita o último repasse do mês; do arrecadado saem antes as despesas congregacionais (o aluguel, o lote); a
// parte da Geral é 60% do líquido e só ela sai do saldo da congregação na Geral; o resto já é da congregação. Os tipos de oferta
// são a oferta de culto (sem nome) e a oferta voluntária (pode vir junto do dízimo). O adiantado ("mês posterior") soma no mês a
// que se refere. O relatório que não fechou no mês vai junto com o seguinte ("referente aos meses de janeiro e fevereiro").
// O dinheiro em espécie vira Pix logo (a realidade da igreja, não o Regimento). O que NÃO está decidido vai em pergunta, no alto.
// O exemplo: janeiro de 2027 (o 1º mês no sistema novo), fechado pelo Conselho Fiscal em 17/02/2027; hoje é 22/02/2027.
const R37_FIN_HOJE = '22/02/2027';
// janeiro de Vila Nova: os 3 repasses, o que entrou e as despesas congregacionais
const R37_VN_REP = [['1º', '01 a 10/01', '11/01', '0512', 5840], ['2º', '11 a 20/01', '21/01', '0538', 6110], ['3º', '21 a 31/01', '01/02', '0571', 4970]];
const R37_VN_ENT = [['Dízimos', '158 folhas lançadas no mês', 15380], ['Oferta de culto', '9 lançamentos', 1260], ['Oferta voluntária', 'junto do dízimo, 14 folhas', 280]];
const R37_VN_DESP = [['Despesas congregacionais', 'o aluguel do salão (R$ 900,00) e a parcela do lote (R$ 350,00), descontados antes', 1250]];
const r37Soma = (L, i) => L.reduce((a, x) => a + x[i === undefined ? x.length - 1 : i], 0);
const r37Liq = (arr, desp) => arr - desp, r37Geral = (arr, desp) => Math.round((arr - desp) * 0.6 * 100) / 100;
// uma linha do relatório: rótulo, detalhe, valor (o tipo: 'soma' em negrito, 'menos' com o sinal, 'geral' em ouro)
function r37RelLinha(p, rot, det, v, tipo, cel) {
  const forte = tipo === 'soma' || tipo === 'geral' || tipo === 'fica';
  const cor = tipo === 'geral' ? (p.e ? '#FFC933' : '#8A5A00') : p.titulo;
  return `<div style="display:flex;align-items:center;gap:10px;min-height:${cel ? 32 : 34}px;${tipo === 'soma' || tipo === 'geral' ? `border-top:1.5px solid ${p.borda};` : `border-top:1px solid ${p.linha};`}${tipo === 'geral' ? `background:${p.e ? '#3A2E0B' : '#FFF8E1'};margin:0 -14px;padding:0 14px;` : ''}"><div style="flex:1;min-width:0;line-height:1.25"><div style="font-size:13px;font-weight:${forte ? 700 : 500};color:${p.titulo}">${rot}</div>${det && !cel ? `<div style="font-size:11.5px;color:${p.suave}">${det}</div>` : ''}</div><span style="font-size:${forte ? 14 : 13}px;font-weight:${forte ? 800 : 600};color:${cor};font-variant-numeric:tabular-nums;white-space:nowrap">${tipo === 'menos' ? '− ' : ''}${r18R(v)}</span></div>`;
}
function r37RelDinheiro(p, cel) {
  const arr = r37Soma(R37_VN_ENT), desp = r37Soma(R37_VN_DESP), liq = r37Liq(arr, desp), g = r37Geral(arr, desp);
  const linhas = `${R37_VN_ENT.map(x => r37RelLinha(p, x[0], x[1], x[2], '', cel)).join('')}${r37RelLinha(p, 'Arrecadado em janeiro', 'nos 3 repasses', arr, 'soma', cel)}${R37_VN_DESP.map(x => r37RelLinha(p, x[0], x[1], x[2], 'menos', cel)).join('')}${r37RelLinha(p, 'Líquido', '', liq, 'soma', cel)}${r37RelLinha(p, 'A parte da Geral (60% do líquido)', 'saiu do saldo de Vila Nova na Geral em 01/02', g, 'geral', cel)}${r37RelLinha(p, 'O resto, de Vila Nova', '40% do líquido e o dinheiro das despesas congregacionais', arr - g, 'fica', cel)}`;
  return r32Car(p, cel ? 'O dinheiro de janeiro' : 'O dinheiro de janeiro de 2027', r18Etiq(p, `${ic('cadeado', R17_TONS.verde[1], 12, 2.4)}fechado`, 'verde'), `<div style="display:flex;flex-direction:column">${linhas.replace(/border-top:1px solid [^;]*;/, '')}</div>`, cel);
}
const R37_CF_FECHOU = 'Fechado em 17/02/2027 pelo Conselho Fiscal, por maioria';
// o relatório de Vila Nova, para a tesouraria (e o mesmo para o Conselho, com o "reabrir")
function r37RelLocal(p, cel, conselho) {
  const k = conselho ? 'conselho' : 'local';
  const fatos = r31Fatos(p, [['As folhas', 'da 70.051 à 70.212 · 3 marcadas “mês posterior” somam em fevereiro'], ['O relatório fechou', '01/02, quando a Geral aceitou o 3º repasse (recibo 0571)'], ['O Conselho Fiscal', '41 notas de Vila Nova, todas travadas · o mês fechado em 17/02, com os votos de Ana Lúcia Ramos e Paulo Mendes'], ['A prestação de contas', '18/02/2027']], cel);
  const reps = r32Car(p, 'Os repasses de janeiro', r18Etiq(p, '3', 'azul'), R37_VN_REP.map((x, i) => r28Pes(p, r32Ic(p, 'recibo'), `${x[0]} repasse · ${x[1]}`, `aceito em ${x[2]} · recibo ${x[3]}`, `<span style="font-size:13px;font-weight:700;color:${p.titulo};font-variant-numeric:tabular-nums">${r18R(x[4])}</span>`, { i, alt: 42 })).join(''));
  const reabrir = conselho ? r32Car(p, 'Reabrir janeiro?', '', `<div style="font-size:12.5px;line-height:1.45;color:${p.texto}">Só com a maioria do Conselho Fiscal e a autorização do Ministério, com a data da reunião, como aprovado na rodada 28. Enquanto faltar uma das duas, janeiro continua fechado.</div>${r21Linha(p, 'Pedir a reabertura de janeiro', 'chave')}`, cel) : r20Nota(p, 'Fechado, nada mais muda em janeiro: o que chegar depois cai em fevereiro. Reabrir, só a maioria do Conselho Fiscal com a autorização do Ministério.');
  const baixar = m8Linha(p, 'Baixar para a prestação de contas', 'impressora');
  if (cel) return r20Cel(p, k, 'Relatório do mês', `<div style="display:flex;align-items:center;gap:8px"><strong style="flex:1;font-size:15px;color:${p.titulo}">Vila Nova · janeiro de 2027</strong>${r18Etiq(p, 'fechado em 17/02', 'verde')}</div>${r37RelDinheiro(p, 1)}${conselho ? r21Linha(p, 'Pedir a reabertura de janeiro', 'chave') : r21Linha(p, 'Baixar para a prestação de contas', 'impressora')}${r20Nota(p, conselho ? 'Reabrir: a maioria do Conselho e a autorização do Ministério.' : 'Fechado: nada mais muda em janeiro.')}`);
  const tit = r18Tit(p, 'Relatório de janeiro de 2027 · Vila Nova', conselho ? R37_CF_FECHOU : `${R37_CF_FECHOU} · ${R37_FIN_HOJE}`, `${conselho ? r18Troca(p, 'area', { nome: 'Vila Nova', rot: 'Vendo' }) : ''}${baixar}`);
  return r20Casca(p, k, 'Relatório do mês', `${tit}${r27Caminho(p, [['Aberto', '01/01', 'ok'], ['Repasses', '3 mandados e aceitos', 'ok'], ['O relatório fechou', '01/02, o 3º repasse', 'ok'], ['Notas travadas', '2 de 3 em cada', 'ok'], ['O mês fechado', 'Conselho, 17/02', 'ok']])}${(conselho ? r17Dois(r18Col(r37RelDinheiro(p, 0), reabrir), r18Col(reps, r32Car(p, 'Como fechou', '', fatos)), '1.1fr 1fr') : r17Dois(r37RelDinheiro(p, 0), r18Col(reps, r32Car(p, 'Como fechou', '', fatos), reabrir), '1.1fr 1fr'))}`);
}
// as congregações no mês: [nome, área, arrecadado, despesas congregacionais, fechou em (ou '' = não fechou)]
const R37_CONGS = [['Vila Nova', 'Área 2', 16920, 1250, '01/02'], ['Cidade Jardim', 'Área 2', 12480, 600, '31/01'], ['Bela Vista', 'Área 2', 10950, 0, '01/02'], ['Jardim Ipê', 'Área 2', 8730, 450, '31/01'], ['Monte Sião', 'Área 2', 6210, 0, '02/02'], ['Nova Esperança', 'Área 2', 0, 0, '']];
const R37_CONGS_G = [['Cristo Rei', 'Área 1', 14650, 800, '31/01'], ['Vila Nova', 'Área 2', 16920, 1250, '01/02'], ['Primavera', 'Área 5', 11340, 900, '01/02'], ['Liberdade', 'Área 4', 9870, 300, '31/01'], ['Nova Esperança', 'Área 2', 0, 0, ''], ['Esperança', 'Área 11', 7420, 0, '02/02']];
function r37RelTabela(p, L, comArea) {
  const linha = x => { const fechou = !!x[4]; return [x[0], ...(comArea ? [x[1]] : []), fechou ? r20Num(r18R(x[2]), p.titulo, 13) : `<span style="color:${p.suave}">—</span>`, fechou ? r20Num(r18R(r37Liq(x[2], x[3])), p.titulo, 13) : `<span style="color:${p.suave}">—</span>`, fechou ? r20Num(r18R(r37Geral(x[2], x[3])), p.e ? '#FFC933' : '#8A5A00', 13) : `<span style="color:${p.suave}">—</span>`, fechou ? r18Etiq(p, `fechou em ${x[4]}`, 'verde') : r18Etiq(p, 'vai com fevereiro', 'verm')]; };
  return r16aTab(p, comArea ? 'minmax(0,1.2fr) 80px 120px 120px 130px 140px' : 'minmax(0,1.3fr) 130px 130px 140px 150px', ['Congregação', ...(comArea ? ['Área'] : []), 'Arrecadado', 'Líquido', 'Parte da Geral', 'O relatório'], L.map(linha));
}
function r37RelArea(p, cel) {
  const nums = r16aNum(p, [['11 de 12', 'Relatórios de janeiro fechados', 'na Área 2'], ['17/02', 'O Conselho fechou janeiro', 'por maioria'], ['1', 'Vai com fevereiro', 'Nova Esperança', m8Verm(p)]], 3);
  if (cel) return r20Cel(p, 'area', 'Relatório do mês', `${r16aNum(p, [['11 de 12', 'fechados'], ['1', 'vai com fevereiro', '', m8Verm(p)]], 2)}${r16aListaCel(p, R37_CONGS.map(x => [x[0], x[4] ? `parte da Geral ${r18R(r37Geral(x[2], x[3]))}` : 'não fechou janeiro', x[4] ? r18Etiq(p, x[4], 'verde') : r18Etiq(p, 'fevereiro', 'verm')]))}`);
  const tit = r18Tit(p, 'Relatórios de janeiro de 2027 · Área 2', `a área acompanha · ${R37_CF_FECHOU.replace('Fechado', 'o mês fechado')} · ${R37_FIN_HOJE}`, r18Troca(p, 'area', { nome: 'As 12 da Área 2', rot: 'Vendo' }));
  return r20Casca(p, 'area', 'Relatório do mês', `${tit}${nums}${r37RelTabela(p, R37_CONGS)}<div style="font-size:12.5px;color:${p.suave};padding:0 4px">+ 6 congregações da Área 2 · toque numa linha para abrir o relatório</div>${r16aAviso(p, '<strong>Nova Esperança não fechou o relatório de janeiro.</strong> Ele vai junto com o de fevereiro, “referente aos meses de janeiro e fevereiro”.', 'alerta')}`);
}
function r37RelGeral(p, cel) {
  const nums = r16aNum(p, [['44 de 45', 'Relatórios de janeiro fechados', 'o último aceito em 02/02'], ['17/02', 'O mês fechado', 'pelo Conselho Fiscal'], ['18/02', 'A prestação de contas', 'de janeiro'], ['1', 'Vai com fevereiro', 'Nova Esperança, Área 2', m8Verm(p)]], 4);
  if (cel) return r20Cel(p, 'geral', 'Relatório do mês', `${r16aNum(p, [['44 de 45', 'fechados'], ['17/02', 'o mês fechado']], 2)}${r16aListaCel(p, R37_CONGS_G.slice(0, 5).map(x => [`${x[0]} · ${x[1]}`, x[4] ? `parte da Geral ${r18R(r37Geral(x[2], x[3]))}` : 'não fechou janeiro', x[4] ? r18Etiq(p, x[4], 'verde') : r18Etiq(p, 'fevereiro', 'verm')]))}`);
  const tit = r18Tit(p, 'Relatórios de janeiro de 2027 · as 45 congregações', `${R37_CF_FECHOU} · ${R37_FIN_HOJE}`, `${chipFiltro(p, 'Todas', true)}${chipFiltro(p, 'Por área')}`);
  return r20Casca(p, 'geral', 'Relatório do mês', `${tit}${nums}${r37RelTabela(p, R37_CONGS_G, 1)}<div style="font-size:12.5px;color:${p.suave};padding:0 4px">+ 39 congregações · a ordem é pelo número de abertura</div>${r16aAviso(p, 'A parte da Geral de cada relatório já saiu do saldo de cada congregação quando a Geral aceitou o último repasse do mês. O rateio divide só a parte da Geral.')}`);
}
// o Conselho Fiscal: o mês fechado, os votos e o caminho para reabrir (o relatório de Vila Nova aberto)
const r37RelConselho = (p, cel) => r37RelLocal(p, cel, 1);
const r37Relatorio = (p, k, d) => { const cel = ehCel(d); return k === 'area' ? r37RelArea(p, cel) : k === 'geral' ? r37RelGeral(p, cel) : k === 'conselho' ? r37RelConselho(p, cel) : r37RelLocal(p, cel); };
const PERFIS37_REL = [['local', 'Tesouraria de Vila Nova · janeiro, fechado'], ['area', 'Tesouraria da Área 2 · as 12 em janeiro'], ['geral', 'Tesouraria Geral · as 45 em janeiro'], ['conselho', 'Conselho Fiscal · o relatório e reabrir']];

/* ---- "Minhas contribuições": o que a tesouraria lançou no nome do membro (o r22 "Meus dízimos" cresce) ---- */
// A Márcia Alves, de Vila Nova. Cada recibo: [dia, o que, folha, valor, nota]. O bloco sai da folha (blocos de 50: a 70.051 é do 1.401).
const R37_MARCIA = { ini: 'MA', nome: 'Márcia Alves', papel: 'Membro · Vila Nova' };
const r37Bloco = n => Math.floor((n - 1) / 50).toLocaleString('pt-BR');
const r37Folha = n => n.toLocaleString('pt-BR');
const R37_JAN = [['05/01', 'Dízimo e oferta voluntária', 70064, 320, ''], ['15/01', 'Dízimo por Pix', 70131, 200, 'o Pix que você informou, ligado a este recibo'], ['28/01', 'Dízimo', 70198, 160, '']];
const R37_FEV = [['30/01', 'Dízimo de fevereiro, entregue em janeiro', 70205, 300, 'mês posterior: soma em fevereiro'], ['10/02', 'Oferta voluntária', 70251, 40, '']];
const r37RecLinha = (p, x, i, cel) => r28Pes(p, r32Ic(p, x[1].includes('Pix') ? 'celular' : 'recibo'), x[1], `${x[0]} · recibo nº ${r37Folha(x[2])} · bloco ${r37Bloco(x[2])}${x[4] && !cel ? ` · ${x[4]}` : ''}`, `<span style="font-size:13.5px;font-weight:700;color:${p.titulo};font-variant-numeric:tabular-nums">${r18R(x[3])}</span>`, { i, alt: cel ? 46 : 48 });
function r37Meses(p, sel, cel) {
  const M = [['Fevereiro', 'aberto · a tesouraria ainda lança', r37Soma(R37_FEV, 3), 2, 'azul'], ['Janeiro', 'fechado pelo Conselho Fiscal em 17/02', r37Soma(R37_JAN, 3), 3, 'verde']];
  return r32Car(p, '2027, mês a mês', '', `${M.map((x, i) => r28Pes(p, `<span style="width:32px;height:32px;border-radius:9px;flex:none;background:${x[4] === 'verde' ? '#DDF3EF' : '#E3ECFD'};display:flex;align-items:center;justify-content:center">${ic(x[4] === 'verde' ? 'cadeado' : 'calendario', x[4] === 'verde' ? '#0F766E' : '#1D4ED8', 16, 2)}</span>`, `${x[0]} · ${x[3]} recibos`, x[1], `<span style="font-size:14px;font-weight:800;color:${p.titulo};font-variant-numeric:tabular-nums">${r18R(x[2])}</span>`, { i, alt: 50, sel: x[0] === sel })).join('')}${r20Nota(p, 'Até 31/12/2026, as contribuições ficaram no sistema antigo.')}`, cel);
}
const r37ContNums = (p, cel) => r16aNum(p, [[r18R(r37Soma(R37_JAN, 3) + r37Soma(R37_FEV, 3)), 'Em 2027', 'janeiro e fevereiro'], ['5', 'Recibos', 'no seu nome'], ['1', 'Pix esperando', 'o recibo da tesouraria']].slice(0, cel ? 2 : 3), cel ? 2 : 3);
const r37PixInformar = (p, cel) => r21Ouro(p, 'Informar um dízimo dado por Pix', 'celular', cel ? 44 : 42);
function r37ContMes(p, mes, cel) {
  const L = mes === 'Janeiro' ? R37_JAN : R37_FEV;
  const cab = mes === 'Janeiro' ? r18Etiq(p, `${ic('cadeado', R17_TONS.verde[1], 12, 2.4)}fechado`, 'verde') : r18Etiq(p, 'aberto', 'azul');
  const pe = mes === 'Janeiro' ? 'Janeiro está fechado: estes recibos não mudam mais.' : 'Fevereiro ainda está aberto: se faltar um recibo, fale com a tesouraria de Vila Nova.';
  const pix = mes === 'Fevereiro' ? r28Pes(p, r32Ic(p, 'relogio', 'ouro'), 'Dízimo por Pix · R$ 200,00', '14/02 · você informou · esperando o recibo da tesouraria', r18Etiq(p, 'esperando', 'ouro'), { i: 1, alt: cel ? 46 : 48 }) : '';
  return r32Car(p, `Os recibos de ${mes.toLowerCase()}`, cab, `${L.map((x, i) => r37RecLinha(p, x, i, cel)).join('')}${pix}${r20Nota(p, pe)}`, cel);
}
function r37Contrib(p, mes, cel) {
  if (cel) return r28MvCel(p, 'Minhas contribuições', `${r37ContNums(p, 1)}${r37ContMes(p, mes, 1)}${r37PixInformar(p, 1)}`);
  const tit = r18Tit(p, 'Minhas contribuições', `o que a tesouraria lançou no seu nome · só você vê · ${R37_FIN_HOJE}`);
  return r28Mv(p, R37_MARCIA, ['Minhas contribuições'], `${tit}${r37ContNums(p)}${r17Dois(r18Col(r37Meses(p, mes), r37PixInformar(p), r20Nota(p, 'A oferta de culto não tem nome: não aparece aqui. Aparecem o dízimo e a oferta voluntária lançados no seu nome.')), r37ContMes(p, mes), '1fr 1.25fr')}`);
}
// informar um Pix (o r22 aprovado, sem mudança) e o Pix que a tesouraria não confirmou, com o motivo
function r37ContPix(p, cel) {
  const form = r32Car(p, 'Informar um dízimo dado por Pix', '', `${r16aAviso(p, cel ? 'O normal é entregar à tesouraria. Pelo Pix, ela escreve o recibo no bloco, e o número aparece aqui.' : 'O normal é entregar à tesouraria. Mesmo pelo Pix, ela escreve o recibo de papel no bloco, e você vê o número aqui.')}<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${r37Campo(p, 'Valor', 'R$ 150,00', { obrig: 1, foco: 1 })}${r37Campo(p, 'Dia e hora do Pix', '22/02/2027, 10h15', { obrig: 1, icone: 'calendario' })}</div>${r21Ouro(p, 'Informar à tesouraria', 'check', cel ? 44 : 42)}`, cel);
  const nao = r32Car(p, 'Um Pix não confirmado', r18Etiq(p, 'não confirmado', 'verm'), `${r31Fatos(p, [['O Pix', '14/02, R$ 200,00'], ['A tesouraria', 'não confirmou em 16/02'], ['O motivo', 'o mesmo dízimo foi entregue no papel no mesmo dia: recibo nº 70.262']], cel)}${r20Nota(p, 'Você também foi avisada no sininho. Não concorda? Fale com a tesouraria de Vila Nova.')}`, cel);
  if (cel) return r28MvCel(p, 'Minhas contribuições', `${nao}${form}`);
  const tit = r18Tit(p, 'Minhas contribuições · o dízimo por Pix', `como aprovado na rodada 22 · ${R37_FIN_HOJE}`, m8Linha(p, 'Voltar', 'voltar'));
  return r28Mv(p, R37_MARCIA, ['Minhas contribuições', 'Pix'], `${tit}${r17Dois(form, nao, '1.1fr 1fr')}`);
}
const r37Contribuicoes = (p, k, d) => { const cel = ehCel(d); return k === 'pix' ? r37ContPix(p, cel) : r37Contrib(p, k === 'fevereiro' ? 'Fevereiro' : 'Janeiro', cel); };
const PERFIS37_CONT = [['janeiro', 'Márcia, membro de Vila Nova · janeiro, fechado'], ['fevereiro', 'Márcia · fevereiro, aberto, com o dízimo adiantado'], ['pix', 'Márcia · informar um Pix e o Pix não confirmado']];

// As regras de dinheiro que NÃO estão decididas: vão em pergunta no alto de cada tela, com a minha recomendação.
const R37_PERG_REL = r37Pergunta([
  ['Quando o Conselho Fiscal reabre um mês e a correção muda a parte da Geral (por exemplo, um dízimo de R$ 200,00 lançado em Vila Nova em vez de Monte Sião), onde entra a diferença?', 'a diferença entra no próprio mês reaberto, e o saldo das duas congregações na Geral se acerta no dia em que o Conselho fecha de novo, com uma linha “acerto da reabertura de janeiro” no extrato de cada uma. O relatório antigo fica guardado, com a data e a ata da reabertura.'],
  ['A congregação que não fechou o relatório no mês (Nova Esperança, no exemplo) entra no fechamento do Conselho Fiscal daquele mês?', 'o Conselho fecha o mês com as outras 44, e Nova Esperança entra no fechamento de fevereiro com o relatório “referente aos meses de janeiro e fevereiro”, sem prender o fechamento de todos.']
]);
const R37_PERG_CONT = r37Pergunta([
  ['As contribuições de antes de 2027 (do sistema antigo) aparecem em “Minhas contribuições”?', 'não. A lista começa em 01/01/2027, o 1º mês no sistema novo; a importação de 30/12 traz o cadastro das pessoas, não os recibos antigos. Quem precisar de um recibo antigo pede à tesouraria.'],
  ['Quando a tesouraria não acha o Pix que o membro informou, o que ela faz?', 'ela marca “não confirmado” com o motivo, numa lista curta (não achei o Pix no extrato; já foi entregue no papel), e o membro é avisado no sininho. O Pix não confirmado não entra em nenhum relatório.']
]);
