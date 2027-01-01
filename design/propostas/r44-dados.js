/* ================= RODADA 44: A CASA DA ESCOLA BÍBLICA (01/01/2027): os dados de mentira ================= */
// Nomes, valores e números inventados, e os números fecham entre as telas (e com o consolidado da 39): Vila Nova fecha fevereiro de 2027
// com 86 matriculados, média de 62 presentes, 4 domingos e R$ 320,00 de ofertas; o campo, com 3.650 matriculados e 2.904 presentes em média.
// Conta se faz aqui, nunca à mão na tela.
const r44Soma = L => L.reduce((a, b) => a + b, 0);
const r44N = v => v.toLocaleString('pt-BR');
const R44_DOM = ['07/02', '14/02', '21/02', '28/02'];
// as 5 classes de Vila Nova: [classe, idades, professores, [matriculados por domingo], [presentes], e em 28/02: visitantes, Bíblias, revistas, oferta]
const R44_CL = [
  ['Crianças', 'até 11 anos', 'Ir. Noemi Prado e Ir. Lia Barros', [20, 21, 22, 22], [16, 15, 18, 16], 1, 7, 14, 10],
  ['Adolescentes', '12 a 17 anos', 'Tiago Nunes', [11, 11, 12, 12], [8, 7, 9, 8], 0, 5, 7, 8],
  ['Jovens', '18 a 30 anos', 'Marcos Vieira', [17, 18, 18, 18], [12, 11, 13, 13], 2, 9, 10, 20],
  ['Irmãs', '31 anos ou mais', 'Ir. Lídia Campos', [18, 19, 19, 19], [15, 15, 14, 15], 0, 12, 12, 26],
  ['Irmãos', '31 anos ou mais', 'Dc. Paulo Reis', [14, 14, 15, 15], [11, 10, 11, 11], 0, 8, 9, 20]
];
const R44_MAT = R44_DOM.map((_, i) => r44Soma(R44_CL.map(c => c[3][i]))), R44_PRE = R44_DOM.map((_, i) => r44Soma(R44_CL.map(c => c[4][i])));
const R44_AUS = R44_MAT.map((m, i) => m - R44_PRE[i]);
// os outros números de cada domingo (os 3 primeiros são os do relatório aprovado na 39)
const R44_VISI = [4, 2, 6, 3], R44_VISITADOS = [3, 5, 2, 4], R44_BIB = [40, 37, 44, 41], R44_REV = [51, 49, 55, 52], R44_OFE = [78, 72, 86, 84];
const R44_SOC = [0, 1, 0, 0], R44_PEBD = [1, 0, 0, 0], R44_PIGR = [0, 0, 1, 1];
// janeiro, para a curva: 5 domingos
const R44_JMAT = [76, 78, 79, 81, 83], R44_JPRE = [55, 57, 60, 61, 57];
// a Área 2: [congregação, matriculados, presentes em média, classes, professores, situação do domingo 28/02, caminho ('c' chamada, 't' totais), visitantes no mês]
const R44_A2 = [
  ['Monte Sião', 118, 95, 7, 11, 'ok', 'c', 21], ['Jardim Ipê', 96, 71, 6, 8, 'ok', 'c', 14], ['Vila Nova', 86, 62, 5, 6, 'ok', 'c', 15], ['Parque Verde', 83, 66, 5, 7, 'ok', 'c', 12],
  ['Cidade Jardim', 74, 58, 5, 6, 'ok', 'c', 9], ['Monte Carmelo', 67, 50, 4, 5, 'ok', 'c', 8], ['Santa Rita', 58, 45, 4, 5, 'ok', 'c', 7], ['Boas Novas', 52, 39, 3, 4, 'ok', 't', 6],
  ['Bela Vista', 41, 27, 2, 2, 'falta', 't', 3], ['Nova Esperança', 38, 31, 2, 3, 'ok', 't', 5], ['Vale da Bênção', 29, 19, 1, 1, 'falta', 't', 2], ['Recanto', 24, 17, 1, 1, 'falta', 't', 4]
];
const R44_A2T = [1, 2, 3, 4, 7].map(i => r44Soma(R44_A2.map(x => x[i])));
// as 4 áreas: [área, congregações, matriculados, presentes em média, classes, professores, usam a chamada, professor com curso vencido, ofertas]
const R44_AR = [['Área 1', 10, 1050, 860, 58, 79, 8, 9, 4180], ['Área 2', 12, R44_A2T[0], R44_A2T[1], R44_A2T[2], R44_A2T[3], 7, 8, 2960], ['Área 3', 11, 948, 752, 51, 68, 7, 11, 3720], ['Área 4', 12, 886, 712, 49, 66, 6, 14, 3440]];
const r44Campo = i => r44Soma(R44_AR.map(x => x[i]));
// os 18 alunos da classe Jovens e quem veio em 28/02: [nome, veio, domingos seguidos sem vir, trouxe a Bíblia]
const R44_JOV = [['Amanda Rocha', 1], ['Bruno Tavares', 1], ['Caio Menezes', 0, 4], ['Camila Duarte', 1], ['Daniel Freitas', 1], ['Débora Pires', 1], ['Eduardo Lima', 0, 1], ['Gabriel Moraes', 1], ['Isabela Nunes', 1], ['João Pedro Sales', 1], ['Karina Lopes', 0, 1], ['Larissa Melo', 1], ['Natália Reis', 1], ['Otávio Braga', 0, 3], ['Priscila Antunes', 1], ['Rafael Costa', 1], ['Thaís Moreira', 0, 2], ['Vinícius Prates', 1]];
// quem falta há 3 domingos ou mais em Vila Nova: [nome, classe, domingos, visita, quem]
const R44_FAL = [['Caio Menezes', 'Jovens', 4, '', ''], ['Ir. José Vidal', 'Irmãos', 4, 'visitado em 24/02', 'Dc. Paulo Reis'], ['Otávio Braga', 'Jovens', 3, '', ''], ['Ir. Celina Rosa', 'Irmãs', 3, 'visitada em 25/02', 'Ir. Lídia Campos'], ['Kevin Souza', 'Adolescentes', 3, '', ''], ['Ir. Marta Dias', 'Irmãs', 3, '', '']];
// as revistas do 2º trimestre: [revista, faixa, preço, pedido de Vila Nova, sugestão (alunos ou professores), pedido do campo, pedidos que faltavam em 01/03: Bela Vista, Vale da Bênção]
const R44_RV = [
  ['Adultos · aluno', 12, 30, 34, 1460, 18, 10], ['Adultos · professor', 15, 2, 2, 96, 1, 1], ['Jovens · aluno', 12, 16, 18, 742, 7, 5], ['Jovens · professor', 15, 1, 1, 48, 1, 0],
  ['Adolescentes · aluno', 11, 12, 12, 418, 6, 3], ['Adolescentes · professor', 14, 1, 1, 46, 0, 0], ['Juniores (8 a 11) · aluno', 10, 12, 13, 436, 6, 3], ['Juniores (8 a 11) · professor', 14, 1, 1, 47, 0, 1],
  ['Infantil (até 7) · aluno', 10, 9, 9, 362, 5, 3], ['Infantil (até 7) · professor', 14, 1, 1, 45, 1, 0]
];
const r44Rv = i => r44Soma(R44_RV.map(x => x[i])), r44RvR = i => r44Soma(R44_RV.map(x => x[1] * x[i]));
// o 1º trimestre, para os pagamentos: Vila Nova recebeu em 27/12/2026 e paga até 25/02/2027 (60 dias)
const R44_T1 = { qt: 82, valor: 948, parte1: 500, parte2: 448 };
// quem pagou o 1º trimestre, a Área 2 em 24/02: [congregação, valor, pago, recebeu em, prazo]
const R44_PG = [['Monte Sião', 1284, 1284, '27/12', '25/02'], ['Jardim Ipê', 1062, 1062, '27/12', '25/02'], ['Vila Nova', 948, 500, '27/12', '25/02'], ['Parque Verde', 905, 905, '28/12', '26/02'], ['Cidade Jardim', 816, 816, '27/12', '25/02'], ['Monte Carmelo', 742, 742, '27/12', '25/02'], ['Santa Rita', 634, 300, '27/12', '25/02'], ['Boas Novas', 571, 571, '29/12', '27/02'], ['Bela Vista', 447, 0, '27/12', '25/02'], ['Nova Esperança', 420, 420, '27/12', '25/02'], ['Vale da Bênção', 318, 318, '28/12', '26/02'], ['Recanto', 263, 263, '27/12', '25/02']];
const R44_PGA = [['Área 1', 10, 11890, 10240, 8], ['Área 2', 12, r44Soma(R44_PG.map(x => x[1])), r44Soma(R44_PG.map(x => x[2])), R44_PG.filter(x => x[1] === x[2]).length], ['Área 3', 11, 10715, 8930, 8], ['Área 4', 12, 10765, 8420, 7]];
/* ---------------- quem está vendo ---------------- */
const R44_U = {
  sara: { ini: 'SM', nome: 'Sara Mendes', papel: 'Superintendente · Vila Nova' }, marcos: { ini: 'MV', nome: 'Marcos Vieira', papel: 'Professor · Jovens' }, noemi: { ini: 'NP', nome: 'Ir. Noemi Prado', papel: 'Professora · Crianças' },
  renato: { ini: 'RF', nome: 'Dc. Renato Farias', papel: 'Superintendente · Área 2' }, samuel: { ini: 'SA', nome: 'Pb. Samuel Antunes', papel: 'Superintendente Geral' },
  josue: { ini: 'JA', nome: 'Pr. Josué Amaral', papel: 'Dirigente · Recanto' }, debora: { ini: 'DC', nome: 'Ir. Débora Cunha', papel: 'Tesoureira da EBD · Vila Nova' }, tes: { ini: 'CP', nome: 'Cláudia Peres', papel: 'Tesouraria Geral' }
};
