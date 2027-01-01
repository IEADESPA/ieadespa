/* ================= RODADA 44: A ESCOLA BÍBLICA INTEIRA (01/01/2027): quem está vendo, o menu e o mundo inventado ================= */
// Parte da moldura da 42 (r42-base.js, r42.css). Hoje, nos desenhos: quinta, 06/05/2027; a chamada é a do domingo 09/05 (a lição 6). O mês aberto
// é abril (prazo 10/05). O trimestre é o de abril a junho: maio é o mês 2, o de pedir as revistas de julho a setembro e terminar de pagar as de agora.
// Conta se faz aqui, nunca à mão na tela; no fim, as contas se conferem ao montar.
/* ---------------- o menu: os itens próprios depois da Agenda, como nas outras; o professor só vê o que é da classe dele ---------------- */
R42_CASAS.ebd.extra = [['check', 'Chamada', 'r44-domingo'], ['pessoas', 'Classes e alunos', 'r44-classes'], ['livro', 'Lições', 'r44-licoes'], ['bandeja', 'Revistas', 'r44-pedido']];
R42_CASAS.ebd.menu = [['casa', 'Início', 'r44-inicio'], R42_MENU[1], R42_MENU[2], ...R42_CASAS.ebd.extra, ['doc', 'Relatórios', 'r44-relatorio'], ['dinheiro', 'Caixa', 'r44-caixa'], ['grafico', 'Resultados', 'r44-resultados']];
R42_CASAS.ebdp = Object.assign({}, R42_CASAS.ebd, { menu: [['casa', 'Minha classe', 'r44-professor'], ['check', 'Chamada', 'r44-chamada'], ['coracao', 'Quem está faltando', 'r44-faltas|prof'], ['livro', 'Lições', 'r44-licoes|prof']] });
R42_CASAS.ebdk = Object.assign({}, R42_CASAS.ebdp, { menu: R42_CASAS.ebdp.menu.concat([['escudo', 'Entrada e saída', 'r44-criancas']]) });
// quem cuida da área ou da Igreja toda: o mesmo menu, mas a Chamada e as Revistas abrem na parte dele
const r44Menu = (ch, rv) => R42_CASAS.ebd.menu.map(x => (x[1] === 'Chamada' ? [x[0], x[1], ch] : x[1] === 'Revistas' ? [x[0], x[1], rv] : x));
R42_CASAS.ebda = Object.assign({}, R42_CASAS.ebd, { menu: r44Menu('r44-domingo|renato', 'r44-pagar|renato') });
R42_CASAS.ebdg = Object.assign({}, R42_CASAS.ebd, { menu: r44Menu('r44-domingo|renato', 'r44-editora|abrir') });
Object.assign(R42_V, {
  sara: { u: r42P('SM', 'Sara Mendes', 'Superintendente local'), casas: [['ebd', 'superintendente']], nivel: 'local', onde: 'Vila Nova' },
  renato: { u: r42P('RF', 'Dc. Renato Farias', 'Superintendente da Área 2'), casas: [['ebda', 'superintendente']], nivel: 'area', onde: 'Área 2' },
  silas: { u: r42P('SA', 'Pb. Silas Antunes', 'Superintendente geral'), casas: [['ebdg', 'superintendente geral']], nivel: 'geral', onde: 'a Igreja toda' },
  marcos: { u: r42P('MV', 'Marcos Vieira', 'Professor · Jovens'), casas: [['ebdp', 'professor dos Jovens']], nivel: 'local', onde: 'Vila Nova' },
  marcos2: { u: r42P('MV', 'Marcos Vieira', 'Vila Nova'), casas: [['ebdp', 'professor'], ['moc', 'vice-líder']], nivel: 'local', onde: 'Vila Nova' },
  noemi: { u: r42P('NP', 'Ir. Noemi Prado', 'Professora · Crianças'), casas: [['ebdk', 'professora das Crianças']], nivel: 'local', onde: 'Vila Nova' },
  josue: { u: r42P('JA', 'Pr. Josué Amaral', 'Dirigente · Recanto'), todos: 1, nivel: 'local', onde: 'Recanto' },
  debora: { u: r42P('DC', 'Ir. Débora Cunha', 'Tesoureira da EBD'), casas: [['ebd', 'tesoureira local']], nivel: 'local', onde: 'Vila Nova' },
  caleb: { u: r42P('CN', 'Dc. Caleb Nunes', 'Tesoureiro geral da EBD'), casas: [['ebdg', 'tesoureiro geral']], nivel: 'geral', onde: 'a Igreja toda' }
});
const R44_CP = r42P('CP', 'Cláudia Peres', 'Tesouraria Geral');
/* ---------------- Vila Nova ---------------- */
const r44S = L => L.reduce((a, b) => a + b, 0);
const R44_DOM = ['04/04', '11/04', '18/04', '25/04'];
// as 5 classes: [classe, idades, professores, [matriculados nos 4 domingos], [presentes], e no dia 09/05: presentes, visitantes, Bíblias, revistas, oferta]
const R44_CL = [
  ['Crianças', 'até 11 anos', 'Ir. Noemi Prado e Ir. Lia Barros', [20, 21, 22, 22], [16, 15, 18, 16], 17, 1, 7, 14, 10],
  ['Adolescentes', '12 a 17 anos', 'Tiago Nunes', [11, 11, 12, 12], [8, 7, 9, 8], 8, 0, 5, 7, 8],
  ['Jovens', '18 a 30 anos', 'Marcos Vieira', [17, 18, 18, 18], [12, 11, 13, 13], 13, 2, 9, 10, 20],
  ['Senhoras', '31 em diante', 'Ir. Lídia Campos', [18, 19, 19, 19], [15, 15, 14, 15], 15, 0, 12, 12, 26],
  ['Homens', '31 em diante', 'Dc. Paulo Reis', [14, 14, 15, 15], [11, 10, 11, 11], 12, 0, 8, 9, 20]
];
const R44_MAT = R44_DOM.map((_, i) => r44S(R44_CL.map(c => c[3][i]))), R44_PRE = R44_DOM.map((_, i) => r44S(R44_CL.map(c => c[4][i]))), R44_AUS = R44_MAT.map((m, i) => m - R44_PRE[i]);
const R44_VIS = [4, 2, 6, 3], R44_CASA = [3, 5, 2, 4], R44_BIB = [40, 37, 44, 41], R44_REV = [51, 49, 55, 52], R44_OFE = [78, 72, 86, 84], R44_SOC = [0, 1, 0, 0], R44_PEB = [1, 0, 0, 0], R44_PIG = [0, 0, 1, 1];
// de março a 02/05, para a curva
const R44_CDOM = ['07/03', '14/03', '21/03', '28/03', ...R44_DOM, '02/05'], R44_CMAT = [76, 78, 79, 83, ...R44_MAT, 86], R44_CPRE = [55, 57, 60, 60, ...R44_PRE, 64];
const R44_MARCO = 58; // a média de março (232 em 4 domingos)
// o domingo 09/05, das 5 classes ou sem a dos Adolescentes (que ainda não fez a chamada): [matriculados, presentes, visitantes, Bíblias, revistas, oferta]
const r44Dia = sem => { const C = R44_CL.filter(c => !sem || c[0] !== 'Adolescentes'); return [r44S(C.map(c => c[3][3])), ...[5, 6, 7, 8, 9].map(i => r44S(C.map(c => c[i])))]; };
// os 18 alunos dos Jovens e quem veio em 09/05: [nome, veio, domingos seguidos sem vir]
const R44_JOV = [['Amanda Rocha', 1], ['Bruno Tavares', 1], ['Caio Menezes', 0, 4], ['Camila Duarte', 1], ['Daniel Freitas', 1], ['Débora Pires', 1], ['Eduardo Lima', 0, 1], ['Gabriel Moraes', 1], ['Isabela Nunes', 1], ['João Pedro Sales', 1], ['Karina Lopes', 0, 1], ['Larissa Melo', 1], ['Natália Reis', 1], ['Otávio Braga', 0, 3], ['Priscila Antunes', 1], ['Rafael Costa', 1], ['Thaís Moreira', 0, 1], ['Vinícius Prates', 1]];
// faltam há 3 domingos ou mais: [nome, classe, domingos, visitado, por quem]
const R44_FAL = [['Caio Menezes', 'Jovens', 4, '', ''], ['Ir. José Vidal', 'Homens', 4, '28/04', 'Dc. Paulo Reis'], ['Otávio Braga', 'Jovens', 3, '', ''], ['Ir. Celina Rosa', 'Senhoras', 3, '29/04', 'Ir. Lídia Campos'], ['Kevin Souza', 'Adolescentes', 3, '', ''], ['Ir. Marta Dias', 'Senhoras', 3, '', '']];
/* ---------------- a área e a Igreja toda ---------------- */
// a Área 2: [congregação, matriculados, presentes em média, classes, professores, cursos vencidos, lança: 'classe' ou 'totais', relatório de abril, presentes em média em março]
const R44_A2 = [
  ['Monte Sião', 118, 95, 7, 11, 1, 'classe', 'env', 91], ['Jardim Ipê', 96, 71, 6, 8, 1, 'classe', 'env', 74], ['Vila Nova', 86, 62, 5, 6, 1, 'classe', 'rasc', 58], ['Parque Verde', 83, 66, 5, 7, 1, 'classe', 'env', 63],
  ['Cidade Jardim', 74, 58, 5, 6, 0, 'classe', 'env', 55], ['Monte Carmelo', 67, 50, 4, 5, 1, 'classe', 'env', 49], ['Santa Rita', 58, 45, 4, 5, 0, 'classe', 'env', 42], ['Boas Novas', 52, 39, 3, 4, 1, 'totais', 'env', 40],
  ['Bela Vista', 41, 27, 2, 2, 1, 'totais', 'falta', 30], ['Nova Esperança', 38, 31, 2, 3, 0, 'totais', 'aceito', 29], ['Vale da Bênção', 29, 19, 1, 1, 1, 'totais', 'falta', 21], ['Recanto', 24, 17, 1, 1, 0, 'totais', 'env', 16]
];
const r44A = i => r44S(R44_A2.map(x => x[i]));
// as 4 áreas: [área, congregações, matriculados, presentes em média em abril, em março, classes, professores, cursos vencidos, lançam pela chamada, relatórios enviados, ofertas de abril]
const R44_AR = [['Área 1', 11, 1096, 884, 861, 61, 83, 9, 8, 9, 4180], ['Área 2', 12, r44A(1), r44A(2), r44A(8), r44A(3), r44A(4), r44A(5), 7, 9, 2960], ['Área 3', 10, 904, 727, 735, 49, 65, 11, 6, 8, 3720], ['Área 4', 12, 918, 731, 706, 50, 67, 14, 6, 10, 3440]];
const r44G = i => r44S(R44_AR.map(x => x[i]));
/* ---------------- as revistas ---------------- */
// de julho a setembro: [revista, preço, o pedido de Vila Nova, a sugestão (alunos ou professores), o pedido das 45, os 2 que faltavam em 01/06 (Bela Vista, Vale da Bênção), e as de agora (abril a junho) em Vila Nova]
const R44_RV = [
  ['Adultos · aluno', 12, 30, 34, 1460, 18, 10, 29], ['Adultos · professor', 15, 2, 2, 96, 1, 1, 2], ['Jovens · aluno', 12, 16, 18, 742, 7, 5, 16], ['Jovens · professor', 15, 1, 1, 48, 1, 0, 1],
  ['Adolescentes · aluno', 11, 12, 12, 418, 6, 3, 11], ['Adolescentes · professor', 14, 1, 1, 46, 0, 0, 1], ['Juniores (8 a 11) · aluno', 10, 12, 13, 436, 6, 3, 12], ['Juniores · professor', 14, 1, 1, 47, 0, 1, 1],
  ['Infantil (até 7) · aluno', 10, 9, 9, 362, 5, 3, 8], ['Infantil · professor', 14, 1, 1, 45, 1, 0, 1]
];
const r44Q = i => r44S(R44_RV.map(x => x[i])), r44V = i => r44S(R44_RV.map(x => x[1] * x[i]));
// quem já pagou as de abril a junho, na Área 2: [congregação, valor, pago, recebeu, prazo de 60 dias]
const R44_PG = [['Monte Sião', 1284, 1284, '28/03', '27/05'], ['Jardim Ipê', 1062, 1062, '28/03', '27/05'], ['Vila Nova', r44V(7), 500, '28/03', '27/05'], ['Parque Verde', 905, 905, '29/03', '28/05'], ['Cidade Jardim', 816, 816, '28/03', '27/05'], ['Monte Carmelo', 742, 742, '28/03', '27/05'], ['Santa Rita', 634, 300, '28/03', '27/05'], ['Boas Novas', 571, 571, '30/03', '29/05'], ['Bela Vista', 447, 0, '28/03', '27/05'], ['Nova Esperança', 420, 420, '28/03', '27/05'], ['Vale da Bênção', 318, 318, '29/03', '28/05'], ['Recanto', 263, 263, '28/03', '27/05']];
// por área: [área, congregações, valor, pago, quantas pagaram tudo]
const R44_PA = [['Área 1', 11, 12340, 10690, 8], ['Área 2', 12, r44S(R44_PG.map(x => x[1])), r44S(R44_PG.map(x => x[2])), R44_PG.filter(x => x[1] === x[2]).length], ['Área 3', 10, 10265, 8480, 7], ['Área 4', 12, 10765, 8420, 8]];
const r44P = i => r44S(R44_PA.map(x => x[i]));
/* ---------------- as lições dos Jovens, de abril a junho ---------------- */
const R44_LIC = [['04/04', 'O Reino e as parábolas', 'Mateus 13.10-17'], ['11/04', 'O joio e o trigo', 'Mateus 13.24-30'], ['18/04', 'O grão de mostarda', 'Mateus 13.31-32'], ['25/04', 'O tesouro escondido', 'Mateus 13.44-46'], ['02/05', 'A ovelha perdida', 'Lucas 15.1-7'], ['09/05', 'O semeador', 'Mateus 13.1-23'], ['16/05', 'O filho que voltou', 'Lucas 15.11-32'], ['23/05', 'O bom samaritano', 'Lucas 10.25-37'], ['30/05', 'Os talentos', 'Mateus 25.14-30'], ['06/06', 'As dez virgens', 'Mateus 25.1-13'], ['13/06', 'O rico e Lázaro', 'Lucas 16.19-31'], ['20/06', 'O fariseu e o publicano', 'Lucas 18.9-14'], ['27/06', 'Revisão do trimestre', 'todas as anteriores']];
{ // as contas se conferem ao montar
  const ok = (n, a, b) => { if (a !== b) throw new Error(`conta que não fecha na 44: ${n}: ${a} × ${b}`); };
  ok('matriculados da EBD na 42', r44G(2), R42_OITO.find(x => x[0] === 'ebd')[1]); ok('relatórios enviados na 42', r44G(9), R42_OITO.find(x => x[0] === 'ebd')[3]); ok('congregações', r44G(1), 45);
  ok('enviados da Área 2', R44_A2.filter(x => x[7] === 'env' || x[7] === 'aceito').length, R44_AR[1][9]); ok('pela chamada na Área 2', R44_A2.filter(x => x[6] === 'classe').length, R44_AR[1][8]);
  ok('Vila Nova na Área 2', R44_A2[2][1], R44_MAT[3]); ok('média de abril', r44S(R44_PRE) / 4, R44_A2[2][2]); ok('média de março', r44S(R44_CPRE.slice(0, 4)) / 4, R44_MARCO);
  ok('jovens que vieram', r44S(R44_JOV.map(x => x[1])), R44_CL[2][5]); ok('jovens matriculados', R44_JOV.length, 18); ok('professores', R44_A2[2][4], 6);
  ok('revistas de professor', r44S(R44_RV.filter(x => /professor/.test(x[0])).map(x => x[3])), 6); ok('sugestão de aluno', r44S(R44_RV.filter(x => /aluno/.test(x[0])).map(x => x[3])), 86);
}
