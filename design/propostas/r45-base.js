/* ================= RODADA 45: O CAIXA E OS RESULTADOS DE QUALQUER CASA (01/01/2027; #360, #361) ================= */
// Parte da moldura da 42 (r42-base.js, sem mexer nela). O modelo é a página das Senhoras; o que muda nas outras está em r45-casas.js.
// As regras do caixa são as decisões dele de 01/01/2027 e da r39: só se lança o que passa pela conta da igreja; a saída vale na hora, com a
// foto da nota, e fica "falta validar" até a Tesouraria Geral conferir; a que não bate volta com o motivo; a divisão entre o local e a Geral é
// conta, travada, ninguém digita. As telas já construídas (C:/tmp/fotos-194: a divisão, os comprovantes, o consolidado, o mês a mês) são o
// ponto de partida. Valores em centavos, para a conta fechar sempre. Nomes e números inventados; Vila Nova e o campo batem com a 42.

/* ---------------- quem mais aparece ---------------- */
Object.assign(R42_V, {
  silas: { u: r42P('SR', 'Dc. Silas Rocha', 'Tesoureiro geral'), casas: [['mis', 'tesoureiro geral']], nivel: 'geral', onde: 'a Igreja toda' },
  tereza: { u: r42P('TM', 'Ir. Tereza Melo', 'Líder local'), casas: [['fe', 'líder local']], nivel: 'local', onde: 'Vila Nova' },
  rui: { u: r42P('RM', 'Ev. Rui Magalhães', 'Líder geral'), casas: [['mis', 'líder geral']], nivel: 'geral', onde: 'a Igreja toda' },
  debora: { u: r42P('DC', 'Ir. Débora Cunha', 'Tesoureira da EBD'), casas: [['ebd', 'tesoureira local']], nivel: 'local', onde: 'Vila Nova' },
  antunes: { u: r42P('SA', 'Pb. Silas Antunes', 'Superintendente geral'), casas: [['ebd', 'superintendente geral']], nivel: 'geral', onde: 'a Igreja toda' },
  marilda: { u: r42P('MR', 'Ir. Marilda Reis', 'Tesoureira geral'), casas: [['fam', 'tesoureira geral']], nivel: 'geral', onde: 'a Igreja toda' },
  elton: { u: r42P('ED', 'Pr. Elton Dias', 'Líder geral'), casas: [['fam', 'líder geral']], nivel: 'geral', onde: 'a Igreja toda' }
});
const R45_TES = r42P('JM', 'João Martins', 'Tesouraria Geral'), R45_CF = r42P('RS', 'Dc. Renato Sales', 'Conselho Fiscal');

/* ---------------- as peças ---------------- */
const r45R = c => r42R(c / 100).replace(' ', '\u00a0');
const R45_ET = { ent: ['na conta', 'verde'], ok: ['validada', 'verde'], falta: ['falta validar', 'ouro'], volta: ['voltou', 'verm'], est: ['estornada', ''], conta: ['pela regra', 'roxo'] };
const r45Sel = e => r42Et(...R45_ET[e]);
// o valor com o sinal e a cor (nunca só a cor: o sinal vai junto)
const r45V = c => `<b class="${c < 0 ? 'r45s' : 'r45e'}">${c < 0 ? '−' : '+'} ${r45R(Math.abs(c))}</b>`;
// a linha que leva a outra tela
const r45Ir = (ir, h) => h.replace('<div class="lin', `<div data-ir="${ir}" class="lin`);
const R45_MM = ['', 'jan', 'fev', 'mar', 'abr', 'mai', 'jun'];
const r45Lanc = (x, ir) => { const h = r42Lin(r42Dia(x[0].slice(0, 2), R45_MM[+x[0].slice(3)]), x[2], x[3], `<span class="r45vv">${r45V(x[4])}${r45Sel(x[5])}</span>`); return ir ? r45Ir(ir, h) : h; };
// a conta explicada, uma linha por parcela: [texto, centavos, 'ini' | 'mais' | 'menos' | 'tot', nota]
const r45Conta = L => `<div class="r45conta">${L.map(x => `<div class="${x[2]}"><i>${{ mais: '+', menos: '−', tot: '=', ini: '' }[x[2]]}</i><span>${x[0]}${x[3] ? `<small>${x[3]}</small>` : ''}</span><b>${r45R(x[1])}</b></div>`).join('')}</div>`;
// a divisão travada: duas caixas com cadeado
const r45Div = (geral, local, regra, nome = 'Vila Nova', sub = 'o resto, sempre', g = 'Vai para a Geral') => `<div class="r45div"><div><small>${r42Ic('cadeado', 13, '#5F6673')}${g}</small><strong>${r45R(geral)}</strong><small>${regra}</small></div><div class="l"><small>${r42Ic('cadeado', 13, '#5F6673')}Fica em ${nome}</small><strong>${r45R(local)}</strong><small>${sub}</small></div></div>`;
// a foto da nota: [loja, linhas [o quê, valor], total, data]; corte = a foto que saiu cortada
const r45Nota = (loja, L, tot, dia, corte) => `<div class="nota${corte ? ' r45corte' : ''}"><div><b>${loja}</b><small>${dia} · cupom fiscal</small><hr>${L.map(x => `<p><span>${x[0]}</span><span>${x[1]}</span></p>`).join('')}<hr><p><span>Total</span><strong>${tot}</strong></p></div></div>`;
const r45Pix = (de, val, dia) => `<div class="nota"><div><b style="color:#0F766E">Pix enviado</b><strong>${val}</strong><small>${dia}</small><hr><p><span>de ${de}</span></p><p><span>para IEADESPA, conta geral</span></p></div></div>`;
const r45Ok = (n, a, b) => { if (a !== b) throw new Error(`conta que não fecha na 45: ${n}: ${a} × ${b}`); };
// Finanças, para a Tesouraria Geral e o Conselho Fiscal
const r45Fin = (quem, d, o, ...x) => r42Fora('fin', quem === 'tes' ? R45_TES : R45_CF, 'Finanças', quem === 'tes' ? 'Sede administrativa · Tesouraria Geral' : 'Conselho Fiscal · só vê',
  [['grafico', 'Painel de Finanças'], ['planilha', 'Tesouraria do dia a dia'], ['banco', 'Contas e bancos'], ['pessoas', 'Deptos. e secretarias', 1, quem === 'tes' ? R45_NFALTA : ''], ['doc', 'Relatórios'], ...(quem === 'tes' ? [['engrenagem', 'Regras e cadastros']] : [])], d, Object.assign({ cel: 'Deptos. e secretarias' }, o), ...x);

/* ---------------- o mundo inventado do caixa (centavos) ---------------- */
// o livro de Vila Nova: [dia, dia da semana, o que é, detalhe, centavos, situação]
const R45_VN0 = 39600; // o saldo em 28/02
const R45_VN = [
  ['07/03', 'dom', 'Mensalidades de março', '11 contribuintes × R$ 10,00', 11000, 'ent'],
  ['16/03', 'ter', 'Oferta do Círculo de oração', 'Pix na conta da igreja', 6400, 'ent'],
  ['17/03', 'qua', 'Vasos e flores do templo', 'Floricultura Jardim', -3100, 'volta'],
  ['20/03', 'sáb', 'Tecido para as toalhas', 'Armarinho da Praça', -7200, 'ok'],
  ['31/03', 'qua', 'A parte da Geral em março', '11 contribuintes × R$ 5,00', -5500, 'conta'],
  ['06/04', 'ter', 'Mensalidades de abril', '12 contribuintes × R$ 10,00', 12000, 'ent'],
  ['13/04', 'ter', 'Oferta do Círculo de oração', 'Pix na conta da igreja', 6000, 'ent'],
  ['17/04', 'sáb', 'Bolo do aniversário do Círculo', 'Padaria Nova', -9640, 'ok'],
  ['20/04', 'ter', 'Convites do Chá das mães', '12 convites de R$ 5,00', 6000, 'ent'],
  ['24/04', 'sáb', 'Lembranças do Chá das mães', 'Papelaria Sol', -5800, 'falta']
];
const r45Mes = (L, m, s) => L.filter(x => x[0].endsWith(m) && (s > 0 ? x[4] > 0 : x[4] < 0)).reduce((a, x) => a + x[4], 0);
const R45_VNH = R45_VN0 + R45_VN.reduce((a, x) => a + x[4], 0); // hoje: 497,60
const R45_VNG = 6000, R45_VNL = R45_VNH - R45_VNG; // a parte da Geral em abril (12 × R$ 5,00) e o que é de Vila Nova: 437,60
// as 12 da Área 2 em abril: [congregação, contribuintes, entrou, saiu, tinha em 31/03, quem lança]
const R45_A2 = [['Vila Nova', 12, 24000, 15440, 41200, 'Ir. Neide Amaral'], ['Cidade Jardim', 31, 46000, 28000, 69000, 'Ir. Carla Dutra'], ['Bela Vista', 6, 6000, 0, 7450, 'Ir. Odete Lira'], ['Jardim Ipê', 16, 22000, 9500, 21000, 'Ir. Célia Braga'], ['Monte Sião', 27, 41000, 21050, 53000, 'Ir. Telma Assis'], ['Nova Esperança', 14, 19000, 6000, 18500, 'Ir. Jane Freire'],
  ['Boas Novas', 11, 15000, 8800, 14000, 'a líder'], ['Monte Carmelo', 15, 20500, 0, 24600, 'Ir. Inês Rocha'], ['Vale da Bênção', 5, 5000, 0, 6100, 'o dirigente'], ['Santa Rita', 12, 16000, 7500, 15800, 'Ir. Zilda Moura'], ['Parque Verde', 20, 29500, 19000, 30200, 'Ir. Regina Alves'], ['Recanto', 6, 7400, 4000, 5400, 'Ir. Creusa Santos']];
const r45Sa = x => x[4] + x[2] - x[3];
const r45T = (L, i) => L.reduce((a, x) => a + x[i], 0), r45TS = L => L.reduce((a, x) => a + r45Sa(x), 0);
// as 4 áreas: [área, contribuintes, entrou, saiu, tinha em 31/03, congregações]
const R45_AR = [['Área 1', 158, 268000, 118000, 286000, 11], ['Área 2', r45T(R45_A2, 1), r45T(R45_A2, 2), r45T(R45_A2, 3), r45T(R45_A2, 4), 12], ['Área 3', 139, 230500, 132000, 241000, 10], ['Área 4', 171, 293000, 149000, 302000, 12]];
const R45_CONTR = r45T(R45_AR, 1), R45_PARTE = R45_CONTR * 500; // abril, R$ 5,00 por contribuinte
// o livro da Geral das Senhoras
const R45_G0 = 635720; // em 30/03
const R45_G = [
  ['31/03', 'qua', 'A parte das 45 congregações', 'março: 628 contribuintes × R$ 5,00', 314000, 'conta'],
  ['10/04', 'sáb', 'Cartazes do Encontro geral', 'Gráfica Alvorada', -31800, 'ok'], ['17/04', 'sáb', 'Sinal do som e das cadeiras', 'Som e Festa · Encontro geral', -90000, 'ok'],
  ['20/04', 'ter', 'Inscrições do Encontro geral', '84 inscrições de R$ 15,00', 126000, 'ent'], ['22/04', 'qui', 'Passagens às Áreas 3 e 4', 'visita da líder geral', -18640, 'falta'],
  ['28/04', 'qua', 'Camisetas das equipes', 'Malharia Central · Encontro geral', -74200, 'falta'], ['30/04', 'sex', 'Apostilas do curso das líderes', 'Papelaria Sol', -26460, 'falta']
];
const R45_GH = R45_G0 + R45_G.reduce((a, x) => a + x[4], 0), R45_LOC = r45TS(R45_AR);
// os 8 em Finanças: [casa, caixa da Geral, caixas dos locais somados, saídas que faltam validar, quanto]
const R45_8 = [['cri', 312040, 524000, 9, 104230], ['moc', 1248000, 1091230, 17, 321580], ['sen', R45_GH, R45_LOC, 14, 248690], ['hom', 421570, 610400, 6, 79000], ['mis', 1130000, 431050, 8, 412000], ['fe', 645000, 842575, 12, 196540], ['ebd', 4110250, 321890, 5, 648000], ['fam', 187030, 294460, 3, 41500]];
const R45_NFALTA = r45T(R45_8, 3), R45_VFALTA = r45T(R45_8, 4), R45_TOT = r45T(R45_8, 1) + r45T(R45_8, 2);
// o rateio de cada um, o exemplo já aprovado: [casa, mensalidade, a regra, de R$ 200,00 com 12 contribuintes vai para a Geral]
const R45_RAT = [['cri', 'R$ 5,00', '50% do total', 10000], ['moc', 'R$ 10,00', '25% do total', 5000], ['sen', 'R$ 10,00', 'R$ 5,00 por contribuinte', 6000], ['hom', 'R$ 10,00', '50% do total', 10000], ['mis', 'não tem', '30% do total', 6000], ['fe', 'não tem', 'tudo fica no local', 0], ['ebd', 'não tem', 'tudo fica no local', 0], ['fam', 'R$ 5,00', '25% do total', 5000]];
r45Ok('Vila Nova hoje', R45_VNH, 49760); r45Ok('Vila Nova na Área 2', r45Sa(R45_A2[0]), R45_VNH); r45Ok('Recanto', r45Sa(R45_A2[11]), 8800); r45Ok('abril entrou', r45Mes(R45_VN, '/04', 1), 24000); r45Ok('abril saiu', r45Mes(R45_VN, '/04', -1), -15440); r45Ok('Vila Nova, 31/03', R45_VNH - 24000 + 15440, 41200);
r45Ok('a Geral', R45_GH, 834620); r45Ok('a Geral, faltam validar', R45_G.filter(x => x[5] === 'falta').length, 3); r45Ok('os 45', r45T(R45_AR, 5), 45);
