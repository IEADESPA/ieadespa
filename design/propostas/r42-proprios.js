/* ---------------- PARTE 6: O QUE MUDA NA MOCIDADE E NOS HOMENS; QUEM PODE O QUÊ ---------------- */
// a regra dele: Mocidade de 12 a 30; quem casa antes dos 31 sobe sozinho
function r42Moc(k, d) {
  if (k === 'idade') return r42Tela('lucas', 'Mudam de idade', d, { t: 'Quem chega e quem sai da Mocidade', s: 'Vila Nova · maio de 2027 · o sistema muda sozinho, no dia' },
    r42Nums([['Jovens hoje', 40], ['Chegam em maio', 2], ['Saem em maio', 2], ['No fim de maio', 40]]), r42G('1fr 1fr',
      r42Car('Chegam das Crianças', r42Et('fazem 12 anos', 'verde'), r42Lin(r42Dia('09', 'mai'), 'Ana Clara Rios', 'mãe: Ir. Sandra Rios', r42Bt('Ligar', '', 'mini')), r42Lin(r42Dia('23', 'mai'), 'Davi Pires', 'pai: Dc. Josué Pires', r42Bt('Ligar', '', 'mini'))),
      r42Car('Saem da Mocidade', r42Et('fazem 31 anos ou casam', 'azul'), r42Lin(r42Dia('18', 'mai'), 'Renato Leal', 'faz 31 anos · vai para os Homens'), r42Lin(r42Dia('29', 'mai'), 'Priscila Nunes', 'casa aos 24 anos · vai para as Senhoras'))),
    r42Avi('O líder não muda ninguém de lugar. A lista serve para <b>receber quem chega</b> e <b>entregar quem sai</b>: a Ir. Lídia e o Dc. Paulo recebem o aviso no mesmo dia.'));
  return r42Tela('lucas', 'Início', d, { t: 'Mocidade de Vila Nova', s: 'Paz do Senhor, Lucas · hoje, quinta, 06/05/2027' },
    r42Nums([['Jovens', 40, '31 em comunhão'], ['Jovens evangelizados', 15, r42Dif(15, 11, 'sobre março')], ['Cultos em abril', 6, r42Dif(6, 5, 'sobre março')], ['Relatório de abril', 'enviado', 'em 02/05', '#0F766E']]),
    r42G('1.25fr 1fr', r42Col(r42Car('O que fazer agora', '', r42Lin(r42Sig('1'), 'Receber 2 que fazem 12 anos', 'Ana Clara e Davi chegam das Crianças', r42Bt('Ver', '', 'ouro mini', 'r42-moc|idade')), r42Lin(r42Sig('2', 1), 'Visitar 4 jovens que não têm vindo', 'há um mês ou mais', r42Bt('Ver', '', 'mini')), r42Lin(r42Sig('3', 1), 'Dizer quantos vão à vigília', '21/05, em Cidade Jardim', r42Bt('Dizer', '', 'mini'))),
      r42Car('Jovens evangelizados, mês a mês', '<small>2027</small>', r42Colunas([['janeiro', 8], ['fevereiro', 9], ['março', 11], ['abril', 15]], { h: 105 }))),
      r42Col(r42Car('Próximos dias', '', r42Prox([['08', 'sáb', 'Culto da Mocidade', '19h30, no templo'], ['15', 'sáb', 'Evangelismo na praça', '16h'], ['21', 'sex', 'Vigília com Cidade Jardim', '22h'], ['22', 'sáb', 'Culto da Mocidade', '19h30, no templo']])), r42Car('Os 40 jovens', '', r42Leg(R42_PES.map(x => [x[0].replace('gadas', 'gados'), x[1]])), r42Pilha([['Vila Nova', [31, 7, 2]]], { r: 70 })))));
}
function r42Hom(k, d) {
  const T = [['Pintar a frente', 4, 4, 'Paulo, José, André e Nilo'], ['Trocar as lâmpadas', 1, 2, 'Wagner'], ['Limpar a calha', 2, 2, 'Renê e Tadeu'], ['Café e almoço', 2, 3, 'Ivo e Saulo']], v = r42Soma(T, 1), m = r42Soma(T, 2);
  if (k === 'mutirao') return r42Tela('paulo', 'Agenda e ações', d, { t: 'Mutirão: pintura do templo', s: 'sábado, 15/05/2027, 7h30 · Homens de Vila Nova', dir: r42Bt('Chamar mais irmãos', 'megafone', 'ouro') }, r42G('1.5fr 1fr',
    r42Car('As tarefas', `<b>${v} de ${m}</b> <small>lugares</small>`, ...T.map(x => r42Lin('', x[0], x[3], x[1] === x[2] ? r42Et('completo', 'verde') : r42Bt('Falta 1', 'mais', 'mini'))), r42Bt('Acrescentar tarefa', 'mais', 'cheio')),
    r42Col(r42Car('O material', '', r42Lin('', 'Tinta e rolos', 'o tesoureiro lança no caixa dos Homens, com a foto da nota'), r42Lin('', 'Escada', 'o Dc. Josué leva')), r42Car('Depois do dia', '', '<small>O Dc. Paulo toca em “Como foi?” e diz quantos vieram. O mutirão conta em “Extras” no relatório de maio.</small>'))));
  return r42Tela('paulo', 'Início', d, { avisos: { 'Relatórios': 1 }, t: 'Homens de Vila Nova', s: 'Paz do Senhor, Dc. Paulo · hoje, quinta, 06/05/2027' },
    r42Nums([['Homens', 27, '18 matriculados'], ['No mutirão de 15/05', `${v} de ${m}`, `faltam ${m - v} irmãos`], ['Cultos em abril', 5, r42Dif(5, 5, 'a março')], ['Relatório de abril', 'não enviado', 'até 10/05', '#B45309']]),
    r42G('1.25fr 1fr', r42Col(r42Car('O que fazer agora', '', r42Lin(r42Sig('1'), 'Enviar o relatório de abril', 'os 27 homens e os 5 cultos já vêm prontos', r42Bt('Abrir', '', 'ouro mini', 'r42-rel|hom')), r42Lin(r42Sig('2', 1), 'Completar o mutirão', 'falta 1 para as lâmpadas e 1 para o almoço', r42Bt('Abrir', '', 'mini', 'r42-hom|mutirao')), r42Lin(r42Sig('3', 1), 'Visitar mais casas', 'foram 4 em abril e 6 em março', r42Bt('Marcar', '', 'mini'))), r42Car('Casas visitadas, mês a mês', '<small>2027</small>', r42Colunas([['janeiro', 5], ['fevereiro', 7], ['março', 6], ['abril', 4]], { h: 105 }))),
      r42Car('Próximos dias', '', r42Prox([['08', 'sáb', 'Oração dos homens', '6h, no templo'], ['15', 'sáb', 'Mutirão: pintura do templo', '7h30'], ['26', 'qua', 'Culto dirigido pelos Homens', '19h30, no templo'], ['29', 'sáb', 'Palestra: o pai em casa', '19h, no salão']]))));
}
/* ---------------- quem pode o quê ---------------- */
const R42_PAPEIS = ['Líder local', 'Vice e secretário', 'Tesou-reiro', 'Dirigente', 'Líder de área', 'Pastor da área', 'Líder geral', 'Secretaria Geral', 'Tesouraria Geral', 'Presi-dente'].map(x => x.replace('-', '&shy;'));
const R42_PODE = [ // F faz · V só vê · S faz onde não há líder · vazio: não aparece para ele
  ['Marcar na agenda e anotar', 'FFVVFVFV V'], ['Ver os nomes e o telefone', 'VV V      '], ['Preencher o relatório', 'FF SSVVV V'], ['Enviar o relatório', 'F  SS     '], ['Conferir e corrigir', '    F FF  '], ['Aceitar e travar', '       F  '], ['Lembrar quem falta', '    F FF  '],
  ['Lançar entrada e saída', 'VVFVVVVVVV'], ['Validar as saídas', '        F '], ['Pôr e trocar o líder', '   F F   F'], ['Mudar campos e prazos', '       F V'], ['Ver os resultados', 'VVVVVVVVVV']
];
const R42_PD = { F: r42Et('faz', 'verde'), V: r42Et('vê'), S: r42Et('se vago', 'ouro'), ' ': '<small>·</small>' };
if (R42_PODE.some(x => x[1].length !== 10)) throw new Error('a tabela de quem pode está com coluna a mais ou a menos: ' + R42_PODE.filter(x => x[1].length !== 10).map(x => x[0]));
function r42Quem(k, d) {
  const leg = `<div class="orig deitado"><div>${R42_PD.F}<small>pode fazer</small></div><div>${R42_PD.V}<small>só olha</small></div><div>${R42_PD.S}<small>faz só onde não há líder</small></div><div>${R42_PD[' ']}<small>não aparece para ele</small></div></div>`;
  const corpo = ehCel(d) ? r42Cp('De quem', 'Líder local', 'setaBaixo') + r42Car('O líder local', '', ...R42_PODE.map(x => r42Lin('', x[0], '', x[1][0] === ' ' ? '<small>não aparece</small>' : R42_PD[x[1][0]])))
    : `<div class="tab quem" style="--cols:200px repeat(10,minmax(0,1fr))"><div><span>O que</span>${R42_PAPEIS.map(x => `<span>${x}</span>`).join('')}</div>${R42_PODE.map(x => `<div><span>${x[0]}</span>${[...x[1]].map(y => `<span>${R42_PD[y]}</span>`).join('')}</div>`).join('')}</div>`;
  return r42Tela('sg', 'Campos e prazos', d, { t: 'Quem pode o quê', s: 'igual nos 4 departamentos; cada um só no seu lugar: a congregação, a área ou a Igreja toda' }, r42Abas([['O que cada um pede', '', 'r42-campos|sg'], ['Mensalidade, divisão e prazos', '', 'r42-campos|regra'], ['Quem pode o quê']], 'Quem pode o quê'), leg, corpo, r42Avi('O acesso nasce do cargo posto na Estrutura: quem entra no cargo já pode, e quem sai deixa de poder.'));
}
