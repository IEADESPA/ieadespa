/* ---------------- 1. O PAINEL DO MÊS: quem mandou, quem falta, o prazo (o dirigente, o líder local, a área, a Geral do departamento e a Secretaria Geral) ---------------- */
const R39_HOJE = 'terça, 09/03/2027';
const r39Link = (p, t) => `<span style="font-size:12.5px;font-weight:700;color:${p.link};white-space:nowrap;flex:none">${t}</span>`;
// o cartão de um departamento (o dirigente vê os 8)
const r39CartaoDep = (p, x) => `<div style="background:${p.sup};border:1px solid ${x[3] === 'falta' ? (p.e ? '#7F1D1D' : '#F5C2C2') : p.borda};border-radius:14px;padding:11px 13px;display:flex;flex-direction:column;gap:7px;min-width:0"><div style="display:flex;align-items:center;gap:9px;min-width:0">${r39Sigla(p, x[0])}<div style="flex:1;min-width:0;line-height:1.25"><div style="font-size:14px;font-weight:700;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[1]}</div><div style="font-size:11.5px;color:${p.suave};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[2]}</div></div></div><div style="display:flex;align-items:center;gap:8px;min-width:0">${r39Sit(p, x[3])}<span style="flex:1"></span>${r39Link(p, x[3] === 'env' ? 'Ver' : x[3] === 'rasc' ? 'Lembrar' : 'Preencher')}</div><span style="font-size:12px;color:${x[3] === 'falta' ? m8Verm(p) : p.suave};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[4]}</span></div>`;
function r39PainelAbel(p, cel) {
  const nums = r39Nums(p, [['4 de 8', 'Enviados', 'nenhum muda mais no local'], ['2', 'Em rascunho', 'UMADESPA e EBD', R17_TONS.ouro[p.e ? 3 : 1]], ['2', 'Não começaram', 'UHADESPA e Família', m8Verm(p)], ['Quarta, 10/03', 'O prazo do local', 'falta 1 dia']].slice(0, cel ? 2 : 4), cel);
  if (cel) return r39Cel(p, 'Relatórios de fevereiro', `${r16aAviso(p, '<strong>O prazo é amanhã, quarta, 10/03.</strong> O senhor pode preencher qualquer um dos 8.', 'alerta')}${nums}${r16aListaCel(p, R39_OITO.map(x => [x[1], `${x[2]} · ${x[4]}`, r39Sit(p, x[3])]))}`);
  const tit = r18Tit(p, 'Os relatórios de fevereiro · Vila Nova', `os 8 departamentos e secretarias · hoje, ${R39_HOJE}`, `${m8Nivel(p, 'Fevereiro de 2027')}`);
  const grade = `<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px">${R39_OITO.map(x => r39CartaoDep(p, x)).join('')}</div>`;
  return r39Casca(p, 'abel', 'Painel do mês', `${tit}${nums}${grade}${r39Faixa(p, 0)}${r16aAviso(p, 'Como dirigente, o senhor preenche qualquer um dos 8 de Vila Nova (a Família está sem líder local). Quem enviou não edita mais: de 11 a 15/03 a área confere e pode corrigir.')}`);
}
function r39PainelLucas(p, cel) {
  const partes = [['Pessoas e ações', 'o cadastro trouxe 40; você anotou as ações', 'ok'], ['Eventos e integração', '2 eventos, 3 integrações', 'ok'], ['Dinheiro', 'R$ 200,00 · falta o comprovante da Geral', 'agora']];
  const mes = r32Car(p, 'Fevereiro de 2027', r39Sit(p, 'rasc'), `${r38Passos(p, partes)}${r16aAviso(p, '<strong>Falta a foto do comprovante</strong> dos R$ 50,00 que foram para a Geral. O prazo é amanhã, quarta, 10/03.', 'alerta')}${r21Ouro(p, 'Continuar o relatório', 'lapis', cel ? 44 : 42)}`, cel);
  const antes = r32Car(p, 'Os meses anteriores', '', `${r28Pes(p, r39Sigla(p, 'UMA', 32), 'Janeiro de 2027', 'aceito pela Secretaria Geral em 24/02 · o primeiro no sistema', `<span style="display:flex;gap:10px;align-items:center;flex:none">${r39Sit(p, 'aceito')}${cel ? '' : r39Link(p, 'Ver')}</span>`)}`, cel);
  if (cel) return r39Cel(p, 'UMADESPA · Vila Nova', `${mes}${antes}`);
  const tit = r18Tit(p, 'A UMADESPA de Vila Nova', `o seu relatório do mês · hoje, ${R39_HOJE}`, `${r18Troca(p, 'local')}`);
  const jan = r32Car(p, 'Depois de enviar', '', r39Janelas(p, 0));
  return r39Casca(p, 'lucas', 'Painel do mês', `${tit}${r17Dois(r18Col(mes, antes), jan, '1.3fr 1fr')}`);
}
function r39PainelTiago(p, cel) {
  const nums = r39Nums(p, [['7 de 12', 'Enviados', 'até hoje, 09/03'], ['2', 'Em rascunho', 'Vila Nova e Boas Novas', R17_TONS.ouro[p.e ? 3 : 1]], ['3', 'Não começaram', '2 sem líder local', m8Verm(p)], ['R$ 275,00', 'Para a Geral', 'nos 7 enviados']].slice(0, cel ? 2 : 4), cel);
  if (cel) return r39Cel(p, 'UMADESPA · Área 2', `${nums}${r16aListaCel(p, R39_A2.slice(0, 8).map(x => [x[0], `${x[1]} · ${x[3]}`, r39Sit(p, x[2])]))}${r20Nota(p, '+ 4 congregações · a sua janela: 11 a 15/03')}`);
  const tit = r18Tit(p, 'A UMADESPA da Área 2 · fevereiro', `as 12 congregações · o local manda até quarta, 10/03 · hoje, ${R39_HOJE}`, m8Nivel(p, 'Fevereiro de 2027'));
  const tab = r39Tab(p, 'minmax(0,1.2fr) minmax(0,1.2fr) 170px minmax(0,1fr) 110px', ['Congregação', 'Quem preenche', 'Situação', 'Enviado em', 'Para a Geral'], R39_A2.map(x => [x[0], x[1] === 'cargo vago' ? `<span style="color:${m8Verm(p)}">sem líder local</span>` : x[1], r39Sit(p, x[2]), x[3], x[4] ? r18R(x[4]) : R39_TRACO]), { alt: 35 });
  return r39Casca(p, 'tiago', 'Painel do mês', `${tit}${nums}${r17Dois(tab, r18Col(r32Car(p, 'A sua janela', r18Etiq(p, '11 a 15/03', 'ouro'), r39Janelas(p, 0)), r16aAviso(p, 'Quem não mandar até 10/03, a área preenche na sua janela (Bela Vista, Vale da Bênção e Recanto, por enquanto).')), '1.75fr 1fr')}`);
}
function r39PainelDaniel(p, cel) {
  const A = [['Área 1', 11, 8, 1, 2, 310], ['Área 2', 12, 7, 2, 3, 275], ['Área 3', 10, 8, 1, 1, 335], ['Área 4', 12, 8, 2, 2, 320]];
  const nums = r39Nums(p, [['31 de 45', 'Enviados', 'nas 4 áreas'], ['6', 'Em rascunho', '', R17_TONS.ouro[p.e ? 3 : 1]], ['8', 'Não começaram', '3 sem líder local', m8Verm(p)], ['R$ 1.240,00', 'Para a Geral', 'nos 31 enviados']].slice(0, cel ? 2 : 4), cel);
  if (cel) return r39Cel(p, 'UMADESPA · a Igreja toda', `${nums}${r16aListaCel(p, A.map(x => [x[0], `${x[2]} de ${x[1]} enviados · ${x[4]} não começaram`, r18Etiq(p, r18R(x[5]), 'azul')]))}${r32Car(p, 'A sua janela', r18Etiq(p, '16 a 20/03', 'ouro'), r20Nota(p, 'Depois da área, o senhor confirma ou corrige cada relatório.'), 1)}`);
  const tit = r18Tit(p, 'A UMADESPA na Igreja toda · fevereiro', `as 45 congregações, por área · hoje, ${R39_HOJE}`, m8Nivel(p, 'Fevereiro de 2027'));
  const tab = r39Tab(p, 'minmax(0,1fr) 110px 100px 100px 120px 120px', ['Área', 'Congregações', 'Enviados', 'Rascunho', 'Não começaram', 'Para a Geral'], A.map(x => [x[0], x[1], x[2], x[3], `<span style="color:${m8Verm(p)};font-weight:700">${x[4]}</span>`, r18R(x[5])]).concat([['Total', 45, 31, 6, 8, r18R(1240)]]), { alt: 42, total: 1, dir: 1 });
  const lado = r18Col(r32Car(p, 'A sua janela', r18Etiq(p, '16 a 20/03', 'ouro'), `${r39Janelas(p, 0)}`), r16aAviso(p, 'O dinheiro de cada relatório só entra na UMADESPA (Geral) depois que a Tesouraria Geral confere o comprovante.'));
  return r39Casca(p, 'daniel', 'Painel do mês', `${tit}${nums}${r17Dois(r18Col(tab, r16aAviso(p, 'Quem mais falta: Área 2 (3) e as congregações sem líder local da UMADESPA. Toque numa área para ver as congregações dela.')), lado, '1.6fr 1fr')}`);
}
const R39_SG = [['UCA', 'UCADESPA', 30, 7, 8, 3, 820], ['UMA', 'UMADESPA', 31, 6, 8, 4, 1240], ['USA', 'USADESPA', 33, 5, 7, 2, 1960], ['UHA', 'UHADESPA', 24, 8, 13, 6, 1130], ['SEMI', 'SEMIADESPA', 29, 7, 9, 5, 2870], ['AF', 'Ação da Fé', 22, 6, 17, 9, 410], ['EBD', 'EBD', 35, 7, 3, 1, 0], ['FAM', 'Família', 22, 6, 17, 8, 560]];
function r39PainelMiriam(p, cel) {
  const nums = r39Nums(p, [['226 de 360', 'Enviados', 'os 8 nas 45 congregações'], ['52', 'Em rascunho', '', R17_TONS.ouro[p.e ? 3 : 1]], ['82', 'Não começaram', '38 sem líder local', m8Verm(p)], ['21 a 25/03', 'A sua conferência', 'depois da Geral de cada um']].slice(0, cel ? 2 : 4), cel);
  if (cel) return r39Cel(p, 'Relatórios · a Igreja toda', `${nums}${r16aListaCel(p, R39_SG.map(x => [x[1], `${x[2]} de 45 enviados · ${x[4]} não começaram`, r18Etiq(p, `${x[5]} sem líder`, x[5] > 5 ? 'verm' : 'ouro')]))}`);
  const tit = r18Tit(p, 'Os relatórios de fevereiro · a Igreja toda', `os 8 departamentos e secretarias · hoje, ${R39_HOJE}`, m8Nivel(p, 'Fevereiro de 2027'));
  const tab = r39Tab(p, 'minmax(0,1.3fr) 110px 100px 120px 130px 120px', ['Departamento', 'Enviados', 'Rascunho', 'Não começaram', 'Sem líder local', 'Para a Geral'], R39_SG.map(x => [`<span style="display:flex;align-items:center;gap:9px">${r39Sigla(p, x[0], 28)}${x[1]}</span>`, `${x[2]} de 45`, x[3], `<span style="color:${m8Verm(p)};font-weight:700">${x[4]}</span>`, x[5], x[6] ? r18R(x[6]) : 'fica no local']).concat([['Total', '226 de 360', 52, 82, 38, r18R(8990)]]), { alt: 40, total: 1, dir: 1 });
  return r39Casca(p, 'miriam', 'Painel do mês', `${tit}${nums}${tab}${r39Faixa(p, 0)}`);
}
const r39Painel = (p, k, d) => { const cel = ehCel(d); return k === 'lucas' ? r39PainelLucas(p, cel) : k === 'tiago' ? r39PainelTiago(p, cel) : k === 'daniel' ? r39PainelDaniel(p, cel) : k === 'miriam' ? r39PainelMiriam(p, cel) : r39PainelAbel(p, cel); };
const PERFIS39_PAINEL = [['abel', 'Dirigente de Vila Nova · os 8 da congregação'], ['lucas', 'Líder local da UMADESPA · o seu relatório'], ['tiago', 'UMADESPA da Área 2 · as 12 congregações'], ['daniel', 'Líder geral da UMADESPA · as 4 áreas'], ['miriam', 'Secretaria Geral · os 8 na Igreja toda']];

/* ---------------- 2. O RELATÓRIO DO MÊS: o formulário (o que vem sozinho, o que vem do mês anterior, o dinheiro com o comprovante) ---------------- */
// o dinheiro: o que foi para a Geral e o que ficou no local; o = { geral, local, arqG, arqL, conta, erro, cel }
function r39Divisao(p, o) {
  const cel = o.cel, erro = o.erro;
  const fotoBts = `<div style="display:flex;gap:8px;flex:1;min-width:0">${r38Bt(p, 'Tirar a foto', 'camera', { flex: 1, alt: 36 })}${cel ? '' : r38Bt(p, 'Arquivo', 'clipe', { alt: 36 })}</div>`;
  const caixa = (rot, dir, campo, arq, vazio) => `<div style="flex:1;min-width:0;border:1px solid ${p.borda};border-radius:12px;padding:${cel ? '8px 10px' : '9px 11px'};display:flex;flex-direction:column;gap:7px;background:${p.fundo}"><div style="display:flex;align-items:center;gap:8px;min-height:22px"><strong style="font-size:13px;color:${p.titulo};flex:1;min-width:0;white-space:nowrap">${rot}</strong>${dir}</div><div style="display:flex;gap:8px;align-items:center">${campo}${arq ? `<div style="flex:1;min-width:0">${r39Comp(p, arq, cel)}</div>` : vazio}</div></div>`;
  const val = (v, er) => `<span style="width:${cel ? 104 : 118}px;flex:none;height:36px;border:${er ? `1.5px solid ${m8Verm(p)}` : `1px solid ${p.campoBorda}`};border-radius:8px;box-sizing:border-box;background:${p.campo};display:flex;align-items:center;justify-content:flex-end;padding:0 10px;font-size:14px;font-weight:700;color:${p.titulo};font-variant-numeric:tabular-nums">${r18R(v)}</span>`;
  const g = caixa('Foi para a Geral', `<span style="font-size:11.5px;color:${p.suave}">com o comprovante</span>`, val(o.geral, erro), o.arqG, fotoBts);
  const l = caixa('Ficou no local', `<span style="display:flex;align-items:center;gap:6px;flex:none">${r38Chave(p, o.conta)}<span style="font-size:11.5px;font-weight:600;color:${p.titulo}">na conta da igreja</span></span>`, val(o.local, erro), o.conta ? o.arqL : null, `<span style="flex:1;font-size:11.5px;color:${p.suave};line-height:1.3">${o.conta ? '' : 'só informação: não entra na conta'}</span>`);
  const msg = erro ? `<span style="display:flex;align-items:center;gap:6px;font-size:12px;color:${m8Verm(p)};line-height:1.35">${ic('alerta', m8Verm(p), 14, 2.2)}${erro}</span>` : '';
  return `<div style="display:${cel ? 'flex;flex-direction:column' : 'flex'};gap:${cel ? 8 : 10}px">${g}${l}</div>${msg}`;
}
// o formulário inteiro (notebook): dados = R39_VN; o = { erro, semArqG, mudou }
function r39Form(p, D, o = {}) {
  const quantos = r32Car(p, 'Quantos são', r20Nota(p, o.notaCad || 'do cadastro de Membros, hoje'), r39Grade(p, D.quantos, 4));
  const acoes = r32Car(p, 'Ações', '', r39Grade(p, D.acoes, 4, { campo: o.campoAcoes }));
  const ev = r17Dois(r32Car(p, 'Eventos', '', r39Grade(p, D.eventos, 3)), r32Car(p, 'Integração', '', r39Grade(p, D.integ.concat([['Total', D.integ.reduce((a, x) => a + x[1], 0), 'soma']]), 4)), '3fr 4fr');
  const din = r32Car(p, 'Dinheiro do mês', `<span style="font-size:13px;color:${p.suave}">Total do mês <strong style="font-size:15px;color:${p.titulo};font-variant-numeric:tabular-nums">${r18R(D.total)}</strong></span>`, `${r39Grade(p, D.din, 5)}${r39Divisao(p, { geral: o.geral !== undefined ? o.geral : D.geral, local: D.local, arqG: o.semArqG ? null : R39_ARQ_G, arqL: R39_ARQ_L, conta: o.conta !== undefined ? o.conta : 1, erro: o.erro })}`);
  return r18Col(quantos, acoes, ev, din);
}
const r39Legenda = (p, cel) => r32Car(p, 'De onde vem cada número', '', `<div style="display:flex;flex-direction:column;gap:8px">${[['cad', 'Não se digita. Está errado? A secretaria corrige a pessoa no cadastro.'], ['ant', 'Veio do mês passado: confira e mude só o que mudou.'], ['soma', 'O sistema soma sozinho.']].map(x => `<div style="display:flex;gap:8px;align-items:flex-start">${r39Orig(p, x[0])}<span style="font-size:12px;color:${p.texto};line-height:1.35">${x[1]}</span></div>`).join('')}<div style="display:flex;gap:8px;align-items:flex-start"><span style="height:18px;padding:0 6px;border-radius:9px;border:1px solid ${p.campoBorda};font-size:10.5px;font-weight:700;color:${p.suave};display:inline-flex;align-items:center;flex:none">sem marca</span><span style="font-size:12px;color:${p.texto};line-height:1.35">Anote o deste mês.</span></div></div>`, cel);
// o celular: as abas do formulário
const r39FormAbas = (p, ativo) => r37Pils(p, [['Pessoas e ações', '', 1.6], ['Eventos'], ['Dinheiro'], ['Enviar']], ativo);
function r39RelLucas(p, kp, cel) {
  const erro = kp === 'dinheiro' ? 'R$ 40,00 + R$ 150,00 = R$ 190,00, mas o total do mês é R$ 200,00. Falta dizer onde estão R$ 10,00.' : '';
  const o = kp === 'dinheiro' ? { geral: 40, erro, semArqG: 1 } : {};
  if (cel) {
    if (kp === 'dinheiro') return r39Cel(p, 'UMADESPA · fevereiro', `${r39FormAbas(p, 'Dinheiro')}${r32Car(p, 'Dinheiro do mês', `<span style="font-size:13px;font-weight:800;color:${p.titulo}">${r18R(200)}</span>`, `${r39Grade(p, [R39_VN.din[0], R39_VN.din[1]], 2, { cel: 1 })}${r39Grade(p, [R39_VN.din[2], R39_VN.din[3]], 2, { cel: 1 })}${r39Divisao(p, { geral: 40, local: 150, arqG: null, arqL: R39_ARQ_L, conta: 1, erro, cel: 1 })}`, 1)}`, { voltar: 1, semAbas: 1 });
    if (kp === 'enviar') return r39Cel(p, 'UMADESPA · fevereiro', `${r39FormAbas(p, 'Enviar')}${r32Car(p, 'Confira e envie', '', r31Fatos(p, [['Pessoas', '40 (do cadastro)'], ['Ações', '12 casas · 9 evangelizados'], ['Eventos', '2 · integração 3'], ['Dinheiro', ['R$ 200,00 no mês', 'R$ 50,00 para a Geral, com o comprovante', 'R$ 150,00 no local, na conta da igreja']]], 1), 1)}${r16aAviso(p, '<strong>Depois de enviar, você não edita mais.</strong> De 11 a 15/03 a área confere e pode corrigir; você vê aqui o que mudar.', 'alerta')}${r21Ouro(p, 'Enviar o relatório', 'check', 46)}`, { voltar: 1, semAbas: 1 });
    return r39Cel(p, 'UMADESPA · fevereiro', `${r39FormAbas(p, 'Pessoas e ações')}${r32Car(p, 'Quantos são', '', r39Grade(p, R39_VN.quantos, 2, { cel: 1 }), 1)}${r32Car(p, 'Ações', '', r39Grade(p, R39_VN.acoes, 2, { cel: 1 }), 1)}${r21Ouro(p, 'Próximo: eventos', 'seta', 44)}${r20Nota(p, 'Guardado sozinho às 21h05 · o prazo: quarta, 10/03')}`, { voltar: 1, semAbas: 1 });
  }
  const tit = r18Tit(p, 'Relatório de fevereiro · UMADESPA', `Congregação Vila Nova · o prazo: quarta, 10/03 · guardado sozinho às 21h05 de ${R39_HOJE}`, `${r39Sit(p, 'rasc')}${m8Linha(p, 'Painel', 'voltar')}`);
  const lado = r18Col(r39Legenda(p), r32Car(p, 'Depois de enviar', '', r39Janelas(p, 0)), r39Ouro(p, 'Enviar o relatório', 'check', 44, !!erro), r20Nota(p, erro ? 'Acerte o dinheiro para enviar.' : 'Depois de enviar, você não edita mais.'));
  const sobre = kp === 'enviar' ? r39Dialogo(p, 540, `<strong style="font-size:18px;color:${p.titulo}">Enviar o relatório de fevereiro?</strong>${r31Fatos(p, [['Pessoas', '40 jovens (31 em comunhão, 2 sem comunhão, 7 congregados)'], ['Ações', '12 casas visitadas · 9 jovens evangelizados · 4 orações · 1 extra'], ['Eventos', '2 (1 local, 1 Geral) · integração: 3'], ['Dinheiro', ['R$ 200,00 no mês, de 14 contribuintes', 'R$ 50,00 para a Geral, com o comprovante', 'R$ 150,00 no local, na conta da igreja, com o comprovante']]])}${r16aAviso(p, '<strong>Depois de enviar, você não edita mais.</strong> De 11 a 15/03 a área confere e pode corrigir; você vê o que mudar. O comprovante vai à Tesouraria Geral, que confere a partir de 11/03.', 'alerta')}<div style="display:flex;gap:10px;justify-content:flex-end">${m8Linha(p, 'Voltar e conferir')}${m8Ouro(p, 'Enviar', 'check', 40)}</div>`) : '';
  return r39Casca(p, 'lucas', 'Relatório do mês', `${tit}${r17Dois(r39Form(p, R39_VN, o), lado, '2.4fr 1fr')}`, sobre);
}
// a EBD: o que se lança domingo a domingo
const R39_EBD_DOM = ['07/02', '14/02', '21/02', '28/02'];
const R39_EBD = [['Presentes', [62, 58, 65]], ['Visitantes', [4, 2, 6]], ['Alunos visitados', [3, 5, 2]], ['Bíblias', [40, 37, 44]], ['Revistas', [51, 49, 55]], ['Ação social', [0, 1, 0]], ['Ação pró EBD', [1, 0, 0]], ['Ação pró Igreja', [0, 0, 1]]];
function r39RelSara(p, cel) {
  const cx = (v, foco) => `<span style="height:28px;border:${foco ? '2px solid #FFB800' : `1px solid ${p.campoBorda}`};border-radius:7px;box-sizing:border-box;background:${p.campo};display:flex;align-items:center;justify-content:flex-end;padding:0 8px;font-size:13px;font-weight:600;color:${p.titulo}">${v}</span>`;
  const topo = [['Alunos matriculados', 86, 'ant'], ['EBDs realizadas', 3, 'dom'], ['Ausentes no mês', 73, 'dom']];
  if (cel) {
    const campos = R39_EBD.map((x, i) => [x[0], '', '']);
    return r39Cel(p, 'EBD · fevereiro', `${r37Pils(p, R39_EBD_DOM.map(d => [d]), '28/02')}${r32Car(p, 'Domingo, 28/02', r39Sit(p, 'rasc', 'falta este'), `${r39Grade(p, campos, 2, { cel: 1, campo: { 0: { foco: 1 } } })}`, 1)}${r39Grade(p, [topo[0], topo[1]], 2, { cel: 1 })}${r21Ouro(p, 'Guardar o domingo', 'check', 44)}`, { voltar: 1, semAbas: 1 });
  }
  const linhas = R39_EBD.map((x, i) => [x[0]].concat(x[1].map(v => cx(v)), [cx('', i === 0)], [`<strong style="color:${p.titulo}">${x[1].reduce((a, b) => a + b, 0)}</strong>`]));
  linhas.push([`<span style="display:flex;align-items:center;gap:6px">Ausentes ${r39Orig(p, 'soma', 1)}</span>`, '24', '28', '21', R39_TRACO, '<strong>73</strong>']);
  const tab = r39Tab(p, 'minmax(0,1.4fr) repeat(4,minmax(0,1fr)) 70px', ['Domingo a domingo', ...R39_EBD_DOM, 'No mês'], linhas, { alt: 34, dir: 1 });
  const tit = r18Tit(p, 'Relatório de fevereiro · EBD', `Congregação Vila Nova · lance cada domingo e guarde; envie até quarta, 10/03 · hoje, ${R39_HOJE}`, `${r39Sit(p, 'rasc', 'rascunho · 3 de 4 domingos')}${m8Linha(p, 'Painel', 'voltar')}`);
  const esq = r18Col(r32Car(p, 'A turma toda', r20Nota(p, 'ausentes = matriculados − presentes, em cada domingo'), r39Grade(p, topo, 3)), tab);
  const dir = r18Col(r32Car(p, 'Eventos e integração', '', `${r39Grade(p, [['Eventos', 1], ['Conversão', 1], ['Reconciliação', 0]], 3)}`), r32Car(p, 'Dinheiro do mês', '', `${r39Grade(p, [['Ofertas', 320, '', 'r']], 1)}${r39Divisao(p, { geral: 0, local: 320, arqG: null, arqL: ['pix-ebd-local-0103.jpg', 'o Pix na conta da igreja · R$ 320,00'], conta: 1, cel: 1 }).replace(r38Bt(p, 'Tirar a foto', 'camera', { flex: 1, alt: 36 }), `<span style="font-size:11.5px;color:${p.suave}">nada foi para a Geral</span>`)}`), r39Ouro(p, 'Enviar o relatório', 'check', 42, 1), r20Nota(p, 'Falta o domingo 28/02.'));
  return r39Casca(p, 'sara', 'Relatório do mês', `${tit}${r17Dois(esq, dir, '1.55fr 1fr')}`);
}
const r39Relatorio = (p, k, d) => k === 'ebd' ? r39RelSara(p, ehCel(d)) : r39RelLucas(p, k, ehCel(d));
const PERFIS39_REL = [['local', 'Líder local da UMADESPA · preencher fevereiro'], ['dinheiro', 'Líder local da UMADESPA · o dinheiro não fecha'], ['enviar', 'Líder local da UMADESPA · enviar'], ['ebd', 'Superintendente local da EBD · domingo a domingo']];

/* ---------------- 3. AS CHANCELAS: enviar, a área corrige no prazo, a área preenche, a Geral confirma, a Secretaria Geral confere e trava ---------------- */
// o relatório só de leitura; mud = { acoes: { 0: 12 } } (o valor antigo, quando alguém corrigiu)
function r39Leitura(p, D, o = {}) {
  const mud = o.mud || {};
  const L = (lista, chave, tipo) => lista.map((x, i) => [x[0], x[1], x[3] || tipo, (mud[chave] || {})[i]]);
  const cel = o.cel;
  const corpo = `${r39Rot(p, 'Quantos são', r39Orig(p, 'cad', cel))}${r39LeGrade(p, L(D.quantos, 'q'), cel ? 2 : 4)}${r39Rot(p, 'Ações')}${r39LeGrade(p, L(D.acoes, 'acoes'), cel ? 2 : 4)}${cel ? '' : `${r39Rot(p, 'Eventos · Integração')}${r39LeGrade(p, L(D.eventos.map(x => [`Eventos ${x[0].toLowerCase()}`, x[1]]), 'ev').concat(L(D.integ, 'in')), 6)}`}${r39Rot(p, 'Dinheiro do mês', `<strong style="font-size:13px;color:${p.titulo}">${r18R(D.total)}</strong>`)}${cel ? r39LeGrade(p, [['Para a Geral', D.geral, 'r'], ['No local, na conta', D.local, 'r']], 2) : `${r39LeGrade(p, L(D.din, 'din'), 5)}<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${r39Comp(p, R39_ARQ_G)}${r39Comp(p, R39_ARQ_L)}</div>`}`;
  return r32Car(p, o.tit || 'O relatório de fevereiro', o.dir || '', `<div style="display:flex;flex-direction:column;gap:${cel ? 5 : 7}px">${corpo}</div>`, cel);
}
// a trilha: [quem, o quê, quando, estado]
const r39Trilha = (p, L, cel) => `<div style="display:flex;flex-direction:column">${L.map((x, i) => `<div style="display:flex;gap:10px;padding:${cel ? 5 : 6}px 0;${i ? `border-top:1px solid ${p.linha};` : ''}">${r27Bola(p, i + 1, x[3] || 'ok', 22)}<div style="flex:1;min-width:0;line-height:1.35"><div style="font-size:13px;font-weight:600;color:${p.titulo}">${x[1]}</div><div style="font-size:11.5px;color:${p.suave}">${x[0]} · ${x[2]}</div></div></div>`).join('')}</div>`;
const R39_TRILHA = [['Lucas Moreira, líder local', 'Enviou, com os 2 comprovantes', '09/03, 21h14'], ['Tesouraria Geral', 'Conferiu os comprovantes e lançou R$ 50,00 e R$ 150,00', '11/03'], ['Ev. Tiago Barros, Área 2', 'Corrigiu: Casas visitadas 12 → 10 (“2 eram da Cidade Jardim, contadas em dobro”)', '12/03, 19h02'], ['Pr. Daniel Rocha, líder geral', 'Confirmou', '17/03, 10h30'], ['Miriam Costa, Secretaria Geral', 'Aceitou: ninguém muda mais', '22/03, 15h48']];
const R39_VN2 = Object.assign({}, R39_VN, { acoes: [['Casas visitadas', 10], ...R39_VN.acoes.slice(1)] });
function r39ChEnviado(p, cel) {
  const sub = { 0: 'enviado em 09/03, às 21h14' };
  if (cel) return r39Cel(p, 'UMADESPA · fevereiro', `${r16aAviso(p, '<strong>Enviado em 09/03, às 21h14.</strong> Você não edita mais; até 15/03 a área pode corrigir.')}${r32Car(p, 'Onde está', r39Sit(p, 'env'), r39Janelas(p, 1, { sub, cel: 1 }), 1)}${r32Car(p, 'O dinheiro', r18Etiq(p, 'conferido', 'verde'), r20Nota(p, 'Os 2 comprovantes foram conferidos pela Tesouraria Geral em 11/03 e lançados.'), 1)}`);
  const tit = r18Tit(p, 'Relatório de fevereiro · UMADESPA', `Congregação Vila Nova · hoje, quinta, 11/03/2027`, `${r39Sit(p, 'env')}${m8Linha(p, 'Painel', 'voltar')}`);
  const lado = r18Col(r16aAviso(p, '<strong>Você enviou em 09/03, às 21h14, e não edita mais.</strong> De 11 a 15/03 a área confere e pode corrigir; o que ela mudar aparece aqui, com o motivo.'), r32Car(p, 'Onde está', '', r39Janelas(p, 1, { sub })), r32Car(p, 'O dinheiro', r18Etiq(p, 'conferido', 'verde'), r20Nota(p, 'A Tesouraria Geral conferiu os 2 comprovantes em 11/03: R$ 50,00 entraram na UMADESPA (Geral) e R$ 150,00 na UMADESPA de Vila Nova.')));
  return r39Casca(p, 'lucas', 'Relatório do mês', `${tit}${r17Dois(r39Leitura(p, R39_VN), lado, '1.5fr 1fr')}`);
}
function r39ChTiago(p, cel) {
  const corr = (c) => r32Car(p, 'A sua correção', r18Etiq(p, 'até 15/03', 'ouro'), `${r39Grade(p, [['Casas visitadas (era 12)', 10]], 1, { cel: c, campo: { 0: { foco: 1 } } })}${r37Campo(p, 'O motivo', '2 eram da Cidade Jardim, contadas em dobro', { obrig: 1, alto: c ? 0 : 54 })}<div style="display:flex;gap:10px">${r21Ouro(p, 'Guardar a correção', 'check', c ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1')}${c ? '' : m8Linha(p, 'Desfazer')}</div>${r20Nota(p, 'O Lucas e a Geral do departamento veem o que mudou e o motivo.')}`, c);
  if (cel) return r39Cel(p, 'Vila Nova · UMADESPA', `${r39Leitura(p, R39_VN2, { cel: 1, mud: { acoes: { 0: 12 } }, tit: 'Enviado em 09/03', dir: r39Sit(p, 'env') })}${corr(1)}`, { voltar: 1 });
  const tit = r18Tit(p, 'Conferir · UMADESPA de Vila Nova', `a área confere e pode corrigir até segunda, 15/03 · hoje, sexta, 12/03/2027`, `${r18Troca(p, 'area', { nome: 'Vila Nova', rot: 'Congregação da Área 2' })}`);
  return r39Casca(p, 'tiago', 'Para conferir', `${tit}${r17Dois(r39Leitura(p, R39_VN2, { mud: { acoes: { 0: 12 } }, dir: r39Sit(p, 'env', 'enviado em 09/03') }), r18Col(corr(0), r32Car(p, 'Depois', '', r39Janelas(p, 1))), '1.5fr 1fr')}`);
}
const R39_BV = { quantos: [['Membros em comunhão', 9, 'cad'], ['Membros sem comunhão', 1, 'cad'], ['Congregados', 2, 'cad'], ['Total do local', 12, 'soma']], acoes: [['Casas visitadas', 2], ['Jovens evangelizados', 3], ['Orações normais', 4, 'ant'], ['Extras', 0]], eventos: [['Local', 0], ['Área', 0], ['Geral', 0]], integ: [['Conversão', 0], ['Reconciliação', 0], ['De outra igreja', 0]], din: [['Contribuintes da mensalidade', 0, 'ant'], ['Mensalidades', 0, '', 'r'], ['Ofertas', 0, '', 'r'], ['Campanhas', 0, '', 'r'], ['Outros', 0, '', 'r']], total: 0, geral: 0, local: 0 };
function r39ChAreaPreenche(p, cel) {
  const av = '<strong>Bela Vista não mandou até 10/03</strong> (está sem líder local da UMADESPA). A área preenche. Como a área preencheu, o local não edita nem confere: vai direto à Geral do departamento.';
  const sub = { 0: 'Bela Vista não mandou', 1: 'a área preenche até 15/03' };
  if (cel) return r39Cel(p, 'Bela Vista · UMADESPA', `${r16aAviso(p, '<strong>Bela Vista não mandou até 10/03.</strong> A área preenche; vai direto à Geral.', 'alerta')}${r39FormAbas(p, 'Pessoas e ações')}${r32Car(p, 'Quantos são', '', r39Grade(p, R39_BV.quantos, 2, { cel: 1 }), 1)}${r32Car(p, 'Ações', '', r39Grade(p, R39_BV.acoes, 2, { cel: 1, campo: { 0: { foco: 1 } } }), 1)}`, { voltar: 1, semAbas: 1 });
  const tit = r18Tit(p, 'Relatório de fevereiro · UMADESPA · Bela Vista', 'a área preenche: o local não mandou até 10/03 · hoje, quinta, 11/03/2027', `${r39Sit(p, 'area')}${m8Linha(p, 'Para conferir', 'voltar')}`);
  const form = r39Form(p, R39_BV, { conta: 0, semArqG: 1, campoAcoes: { 0: { foco: 1 } } }).replace(r38Bt(p, 'Tirar a foto', 'camera', { flex: 1, alt: 36 }), `<span style="font-size:11.5px;color:${p.suave}">sem dinheiro este mês</span>`).replace(r38Bt(p, 'Arquivo', 'clipe', { alt: 36 }), '');
  const lado = r18Col(r16aAviso(p, av, 'alerta'), r32Car(p, 'O caminho', '', r39Caminho(p, [['O local', sub[0], 'depois'], ['A área preenche', sub[1], 'agora'], ['A Geral do departamento confirma ou corrige', '16 a 20/03', 'depois'], ['A Secretaria Geral confere', '21 a 25/03', 'depois'], ['Aceito: ninguém muda mais', '', 'depois']])), r39Ouro(p, 'Enviar à Geral do departamento', 'check', 44));
  return r39Casca(p, 'tiago', 'Para conferir', `${tit}${r17Dois(form, lado, '2.3fr 1fr')}`);
}
const R39_FILA_G = [['Vila Nova', 'corrigido pela área · 1 mudança', 'env', 'mud'], ['Cidade Jardim', 'enviado em 04/03 · sem mudança', 'env'], ['Bela Vista', 'a área preencheu em 11/03', 'area'], ['Jardim Ipê', 'enviado em 07/03 · sem mudança', 'env'], ['Monte Sião', 'enviado em 08/03 · o dinheiro não bateu', 'env', 'din'], ['Nova Esperança', 'enviado em 03/03 · sem mudança', 'env'], ['Boas Novas', 'enviado em 10/03 · sem mudança', 'env']];
function r39ChDaniel(p, cel) {
  const trilha = r39Trilha(p, R39_TRILHA.slice(0, 3), cel);
  const acao = (c) => r32Car(p, 'Vila Nova · o que aconteceu', r39Sit(p, 'geral'), `${trilha}<div style="display:flex;gap:10px">${r21Ouro(p, 'Confirmar', 'check', c ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1.3')}${r21Linha(p, 'Corrigir', 'lapis').replace('justify-content:center', 'justify-content:center;flex:1')}</div>${r20Nota(p, 'Até sábado, 20/03. O que o senhor não confirmar segue assim mesmo à Secretaria Geral.')}`, c);
  if (cel) return r39Cel(p, 'Confirmar · UMADESPA', `${r37Pils(p, [['Área 1', 8], ['Área 2', 12], ['Área 3', 9], ['Área 4', 11]], 'Área 2')}${r39Leitura(p, R39_VN2, { cel: 1, mud: { acoes: { 0: 12 } }, tit: 'Vila Nova · fevereiro' })}${acao(1)}`);
  const tit = r18Tit(p, 'Confirmar · UMADESPA · fevereiro', 'a Geral do departamento confirma ou corrige até sábado, 20/03 · hoje, quarta, 17/03/2027', m8Nivel(p, 'Área 2 · 12 para confirmar'));
  const fila = r32Car(p, 'Área 2', r18Etiq(p, '12', 'azul'), r38Lista(p, R39_FILA_G.map(x => [x[3] === 'din' ? 'alerta' : 'doc', x[0], x[1], r39Sit(p, x[2]), x[3] === 'din' ? 'ouro' : '']), { alt: 46, sel: 0 }) + r20Nota(p, '+ 5 congregações'));
  return r39Casca(p, 'daniel', 'Para conferir', `${tit}${r17Dois(fila, r18Col(acao(0), r39Leitura(p, R39_VN2, { mud: { acoes: { 0: 12 } }, tit: 'O relatório', cel: 1 })), '1fr 1.25fr')}`);
}
function r39ChMiriam(p, cel) {
  const ok = (t, tom = 'verde') => `<div style="display:flex;gap:9px;align-items:flex-start;padding:6px 0">${ic(tom === 'verde' ? 'check' : 'alerta', r38Cor(p, tom), 17, 2.4)}<span style="font-size:13px;line-height:1.4;color:${p.texto}">${t}</span></div>`;
  const conf = (c) => r32Car(p, 'A conferência simples · Vila Nova', r39Sit(p, 'sg', 'na Secretaria Geral'), `${ok('<strong>O dinheiro fecha:</strong> R$ 200,00 = R$ 50,00 para a Geral + R$ 150,00 no local')}${ok('<strong>Os 2 comprovantes:</strong> conferidos pela Tesouraria Geral em 11/03 e lançados')}${ok('<strong>Nenhum número fora do comum</strong> perto de janeiro')}${ok('<strong>1 correção da área</strong>, com o motivo; a Geral do departamento confirmou')}<div style="display:flex;gap:10px">${r21Ouro(p, 'Aceitar e travar', 'cadeado', c ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1.2')}${r37Verm(p, c ? 'Devolver' : 'Devolver à Geral do departamento', 'voltar', c ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1.5')}</div>${r20Nota(p, 'Aceito, ninguém muda mais. Devolver pede o motivo e dá 3 dias à Geral do departamento.')}`, c);
  if (cel) return r39Cel(p, 'Conferir · UMADESPA', `${r39Leitura(p, R39_VN2, { cel: 1, mud: { acoes: { 0: 12 } }, tit: 'Vila Nova · fevereiro' })}${conf(1)}`);
  const L = [['check', 'UMADESPA · Vila Nova', 'nada para olhar · 1 correção da área', r18Etiq(p, 'pronto', 'verde')], ['alerta', 'UMADESPA · Monte Sião', 'o dinheiro: lançado R$ 70,00; o relatório diz R$ 80,00', r18Etiq(p, '1 ponto', 'verm'), 'verm'], ['alerta', 'USADESPA · Jardim Ipê', 'Casas visitadas 140: em janeiro foram 14', r18Etiq(p, '1 ponto', 'verm'), 'verm'], ['check', 'UMADESPA · Bela Vista', 'a área preencheu · nada para olhar', r18Etiq(p, 'pronto', 'verde')], ['check', 'EBD · Vila Nova', 'nada para olhar', r18Etiq(p, 'pronto', 'verde')], ['check', 'SEMIADESPA · Recanto', 'nada para olhar', r18Etiq(p, 'pronto', 'verde')]];
  const fila = r32Car(p, 'Para conferir', r18Etiq(p, '214', 'azul'), `${r38Lista(p, L.map(x => [x[0], x[1], x[2], x[3], x[4] || '']), { alt: 46, sel: 0 })}${r21Linha(p, 'Aceitar os 196 sem nada para olhar', 'cadeado')}`);
  const tit = r18Tit(p, 'A conferência simples · fevereiro', 'o dinheiro e os erros, depois da Geral de cada departamento · até quinta, 25/03 · hoje, segunda, 22/03/2027', m8Nivel(p, 'Os 8 · a Igreja toda'));
  return r39Casca(p, 'miriam', 'Para conferir', `${tit}${r17Dois(fila, r18Col(conf(0), r39Leitura(p, R39_VN2, { mud: { acoes: { 0: 12 } }, tit: 'O relatório', cel: 1 })), '1fr 1.2fr')}`);
}
function r39ChTravado(p, cel) {
  const tr = r32Car(p, 'A trilha', r18Etiq(p, `${ic('cadeado', r38Cor(p, 'verde'), 12, 2.4)}aceito`, 'verde'), r39Trilha(p, cel ? R39_TRILHA.map(x => [x[0].split(',')[0], x[1].replace(/ \(“.*”\)/, ''), x[2]]) : R39_TRILHA, cel), cel);
  if (cel) return r39Cel(p, 'UMADESPA · fevereiro', `${r16aAviso(p, '<strong>Aceito pela Secretaria Geral em 22/03.</strong> Ninguém muda mais.')}${tr}`);
  const tit = r18Tit(p, 'Relatório de fevereiro · UMADESPA', 'Congregação Vila Nova · hoje, sexta, 26/03/2027', `${r39Sit(p, 'aceito')}${m8Linha(p, 'Imprimir', 'imprimir')}${m8Linha(p, 'Painel', 'voltar')}`);
  return r39Casca(p, 'abel', 'Relatório do mês', `${tit}${r17Dois(r39Leitura(p, R39_VN2, { mud: { acoes: { 0: 12 } } }), r18Col(r16aAviso(p, '<strong>Aceito pela Secretaria Geral em 22/03, às 15h48. Ninguém muda mais.</strong> O número corrigido mostra o antigo riscado; a trilha diz quem mudou e por quê.'), tr), '1.5fr 1fr')}`);
}
const r39Chancelas = (p, k, d) => { const cel = ehCel(d); return ({ enviado: r39ChEnviado, area: r39ChTiago, areap: r39ChAreaPreenche, geral: r39ChDaniel, sg: r39ChMiriam, travado: r39ChTravado })[k](p, cel); };
const PERFIS39_CH = [['enviado', 'Líder local · enviou: não edita mais'], ['area', 'UMADESPA da Área 2 · corrigir no prazo'], ['areap', 'UMADESPA da Área 2 · preencher Bela Vista'], ['geral', 'Líder geral da UMADESPA · confirmar'], ['sg', 'Secretaria Geral · conferir e travar'], ['travado', 'Dirigente de Vila Nova · aceito: ninguém muda']];
