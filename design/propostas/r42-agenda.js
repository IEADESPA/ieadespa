/* ---------------- PARTE 4: A AGENDA E AS AÇÕES ---------------- */
// maio de 2027 começa no sábado; ev = { dia: [[nome, '' | 'a' (da área) | 'g' (da Geral)]] }
function r42Mes(ev, hoje = 6) {
  const c = []; for (let i = 0; i < 6; i++) c.push('<span class="fora"></span>');
  for (let n = 1; n <= 31; n++) c.push(`<span class="${n === hoje ? 'hoje' : ''}"><b>${n}</b>${(ev[n] || []).map(x => `<i class="${x[1] || ''}" title="${x[0]}">${x[0]}</i>`).join('')}</span>`);
  return `<div class="cal">${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map(x => `<b>${x}</b>`).join('')}${c.join('')}</div>`;
}
const R42_MAIO = { 8: [['Chá']], 12: [['Visitas']], 15: [['Reunião', 'a']], 22: [['Congresso', 'a']], 29: [['Louvor']] };
[4, 6, 11, 13, 18, 20, 25, 27].forEach(n => { R42_MAIO[n] = [['Oração']]; });
const r42AbasAg = on => r42Abas([['O mês', '', 'r42-agenda|lidia'], ['Campanhas', 3, 'r42-campanha|lidia'], ['O que já foi feito', '', 'r42-soma|lidia']], on);
const R42_TIPOS = ['Círculo de oração', 'Tarde de louvor', 'Culto especial', 'Palestra', 'Reunião', 'Visitas', 'Evangelismo', 'Outro'];
const r42Chips = (L, on) => `<div class="chips">${L.map(x => `<span class="${x === on ? 'on' : ''}">${x}</span>`).join('')}</div>`;
// o número com os botões grandes de menos e mais
const r42Mais = (rot, v, nota) => `<div class="qtos"><div><b>${rot}</b>${nota ? `<small>${nota}</small>` : ''}</div><span><i>−</i><b>${v}</b><i>+</i></span></div>`;
// as 12 da Área 2 em maio: quantos cultos e reuniões cada uma já marcou
const R42_MAIO_A2 = [['Vila Nova', 10], ['Cidade Jardim', 14], ['Bela Vista', 0], ['Jardim Ipê', 10], ['Monte Sião', 12], ['Nova Esperança', 9], ['Boas Novas', 8], ['Monte Carmelo', 10], ['Vale da Bênção', 0], ['Santa Rita', 9], ['Parque Verde', 11], ['Recanto', 8]];
const R42_VAO = [['Área 1', 86, 10], ['Área 2', 112, 11], ['Área 3', 74, 8], ['Área 4', 103, 9]]; // o Encontro geral: [área, quantas vão, quantas congregações responderam]
function r42Agenda(k, d) {
  const cel = ehCel(d), ok = t => `<div class="certo">${r42Ic('check', 17, '#166534', 2.6)}<span>${t}</span></div>`;
  if (k === 'edna') return r42Tela('edna', 'Agenda e ações', d, { t: 'A agenda das Senhoras na Área 2', s: 'maio de 2027 · o que é da área e o que cada congregação marcou', dir: r42Bt('Marcar na área', 'mais', 'ouro') },
    r42G('1fr 1.2fr', r42Col(r42Car('Da área', '', r42Lin(r42Dia('15', 'sáb'), 'Reunião das líderes', '9h, em Cidade Jardim'), r42Lin(r42Dia('22', 'sáb'), 'Congresso da Área 2', '14h, em Monte Sião'), `<div class="le"><p><span>Vão ao Congresso</span><b>148</b></p>${r42Prog(9, 12)}<small>9 das 12 congregações já disseram quantas vão</small></div>`, r42Bt('Lembrar as 3 que faltam', 'sino', 'cheio')), r42Car('Da Igreja toda', '', r42Lin(r42Dia('12', 'jun'), 'Encontro geral das Senhoras', '9h, na Sede · da Área 2 vão 112'))),
      r42Col(r42Car('O que as 12 já marcaram em maio', `<b>${r42Soma(R42_MAIO_A2, 1)}</b> <small>cultos e visitas</small>`, r42Barras(R42_MAIO_A2, { r: 118, dif: 0 })), r42Avi('<b>Bela Vista e Vale da Bênção</b> não marcaram nada: estão sem líder.', 'ouro', r42Bt('Ver', '', 'mini', 'r42-lideres|vago')))));
  if (k === 'marlene') {
    const A = [['22', 'mai', 'Congresso da Área 2', 'em Monte Sião', 'a'], ['12', 'jun', 'Encontro geral das Senhoras', 'na Sede', 'g'], ['19', 'jun', 'Congresso da Área 1', 'em Ponte Nova', 'a'], ['26', 'jun', 'Congresso da Área 3', 'em Rio Claro', 'a'], ['03', 'jul', 'Congresso da Área 4', 'em Betel', 'a'], ['07', 'ago', 'Reunião geral das líderes', 'na Sede', 'g'], ['09', 'out', 'Congresso geral das Senhoras', 'na Sede', 'g']];
    const v = r42Soma(R42_VAO, 1), q = r42Soma(R42_VAO, 2);
    return r42Tela('marlene', 'Agenda e ações', d, { t: 'A agenda das Senhoras, a Igreja toda', s: 'o que é da Geral e das áreas em 2027', dir: r42Bt('Marcar para todas', 'mais', 'ouro') },
      r42Abas([['O ano', A.length], ['Campanhas', 2, 'r42-campanha|marlene']], 'O ano'),
      r42G('1.1fr 1fr', r42Car('O que vem', '', ...A.map(x => r42Lin(r42Dia(x[0], x[1]), x[2], x[3], r42Et(x[4] === 'g' ? 'da Geral' : 'da área', x[4] === 'g' ? 'roxo' : 'azul')))),
        r42Col(r42Car('Encontro geral de 12/06: quantas vão', `<b>${v}</b>`, r42Barras(R42_VAO.map(x => x.slice(0, 2)), { r: 56, dif: 0 }), `<small>${q} das 45 congregações já responderam. Cada líder local diz só o número, sem lista de nomes.</small>`, r42Bt(`Lembrar as ${45 - q} que faltam`, 'sino', 'cheio')),
          r42Avi('O que a Geral marca aparece na agenda das 45, em roxo. O que a área marca aparece nas congregações dela, em azul.'))));
  }
  if (k === 'novo') return r42Tela('lidia', 'Agenda e ações', d, { volta: cel, cel: cel ? 'Marcar na agenda' : undefined, t: 'Marcar na agenda', s: 'Senhoras de Vila Nova' }, r42G('1.5fr 1fr',
    r42Car('O que é', '', r42Chips(R42_TIPOS, 'Tarde de louvor'), r42Cp('O nome (pode deixar assim)', 'Tarde de louvor'), r42Par('1.3fr 1fr', r42Cp('O dia', cel ? '29/05/2027' : 'sábado, 29/05/2027', 'calendario'), r42Cp('A hora', '16h00', 'relogio')), r42Par('1.3fr 1fr', r42Cp('Onde', 'No templo', 'setaBaixo'), r42Cp('Repete?', 'Não', 'setaBaixo')), r42Cp('Quem cuida', 'Ir. Rosana Prado, vice-líder', 'busca'), r42Cp('Recado (opcional)', 'Convidar as irmãs de Recanto.', '', { area: 1 })),
    r42Col(r42Car('O sistema já faz', '', ok('<b>O templo está livre</b> no dia 29, às 16h.'), ok('<b>Aparece na agenda da congregação.</b> O dirigente, Pr. Abel, vê.'), ok('<b>Conta no relatório de maio</b> como “Tarde de louvor”, depois que acontecer.')), r42Par('1fr 1.4fr', r42Bt('Cancelar', '', 'cheio', 'r42-agenda|lidia'), r42Bt('Marcar', 'check', 'ouro cheio', 'r42-agenda|lidia')))));
  if (k === 'evento') {
    const N = [['Aparecida Lemos', 1], ['Benedita Farias', 1], ['Cláudia Mota', 0], ['Dalva Pires', 0], ['Fátima Bento', 1], ['Helena Couto', 1]];
    return r42Tela('lidia', 'Agenda e ações', d, { volta: cel, cel: cel ? 'Como foi?' : undefined, t: 'Como foi o Círculo de oração?', s: 'quinta, 06/05/2027, 15h, no templo', dir: cel ? '' : r42Bt('Não aconteceu', 'fechar') }, r42G('1.2fr 1fr',
      r42Col(r42Car('Quantas pessoas', '', r42Mais('Vieram', 27, 'das 46 senhoras'), r42Mais('Visitantes', 2)), r42Car('Alguém para a integração?', '', r42Mais('Conversão', 0), r42Mais('Reconciliação', 0), r42Mais('De outra igreja', 0)),
        r42Par('1fr 1.5fr', r42Bt(cel ? 'Não aconteceu' : 'Depois', '', 'cheio', 'r42-agenda|lidia'), r42Bt('Guardar', 'check', 'ouro cheio', 'r42-agenda|lidia'))),
      r42Col(r42Car('Marcar quem veio', '<small>só se quiser</small>', ...N.map(x => r42Lin(`<i class="quad ${x[1] ? 'on' : ''}">${x[1] ? r42Ic('check', 13, '#fff', 3) : ''}</i>`, x[0])), r42Lk('Ver as 46'), '<small>Quem marca os nomes ganha o aviso de quem não tem vindo.</small>'),
        r42Avi('Teve oferta? Quem lança é a tesoureira, a Ir. Neide, no caixa.'))));
  }
  return r42Tela('lidia', 'Agenda e ações', d, { t: 'A agenda das Senhoras de Vila Nova', s: 'maio de 2027', dir: r42Bt('Marcar', 'mais', 'ouro', 'r42-agenda|novo') }, r42AbasAg('O mês'), r42G('1.55fr 1fr',
    r42Col(...(cel ? [r42Hoje()] : []), r42Car('Maio de 2027', `<span style="display:inline-flex;gap:14px">${r42Lk('‹ abril')}${r42Lk('junho ›')}</span>`, r42Mes(R42_MAIO), r42Leg([['daqui', '#BE185D'], ['da área', '#2563EB'], ['da Geral', '#6D28D9']]))),
    r42Col(...(cel ? [] : [r42Hoje()]), r42Car('Próximos', '', r42Lin(r42Dia('08', 'sáb'), 'Chá das mães', '16h, no salão · cuida: Ir. Rosana'), r42Lin(r42Dia('12', 'qua'), 'Visitas às 3 que não têm vindo', 'Dalva, Elza e Gilda'), r42Lin(r42Dia('15', 'sáb'), 'Reunião das líderes', '9h, em Cidade Jardim', r42Et('da área', 'azul')), r42Lin(r42Dia('22', 'sáb'), 'Congresso da Área 2', '14h, em Monte Sião', r42Et('da área', 'azul')), r42Bt('Dizer quantas vão ao Congresso', 'pessoas', 'cheio')))));
}
const r42Hoje = () => r42Car('Hoje', '', r42Lin(r42Dia('15h', 'hoje'), 'Círculo de oração', 'no templo', r42Bt('Como foi?', '', 'ouro mini', 'r42-agenda|evento')));

/* ---------------- da agenda ao relatório ---------------- */
const R42_ABRIL = [ // [dias, o quê, vezes, pessoas (média), o nome no relatório, quanto soma]
  ['01, 06, 08, 13, 15, 20, 27 e 29/04', 'Círculo de oração', 8, 24, 'Orações normais', 8], ['17/04', 'Tarde de louvor', 1, 39, 'Tarde de louvor', 1], ['24/04', 'Palestra: saúde da mulher', 1, 35, 'Extras', 1], ['07, 14 e 28/04', 'Visitas', 3, '', 'Casas visitadas', 14], ['10/04', 'Encontro da Área 2', 1, 18, 'Eventos da área', 1]
];
if (R42_ABRIL.slice(0, 3).reduce((s, x) => s + x[5], 0) !== R42_REL.sen.ev[0] || R42_ABRIL[3][5] !== R42_REL.sen.a[0][1]) throw new Error('a agenda de abril não fecha com o relatório');
function r42SomaMes(k, d) {
  const cai = (n, v) => `<div class="vai"><span>${n}</span><b>${v}</b></div>`;
  const jan = k === 'varios' ? r42Jan(470, '<h2>Pôr o mês de uma vez</h2>', '<div>Não anotou no dia? Diga só quantas vezes aconteceu em abril.</div>', `<div>${r42Mais('Círculo de oração', 8)}${r42Mais('Tarde de louvor', 1)}${r42Mais('Palestra ou culto especial', 1)}${r42Mais('Casas visitadas', 14)}</div>`, `<div class="bts">${r42Bt('Fechar', '', '', 'r42-soma|lidia')}${r42Bt('Guardar', 'check', 'ouro', 'r42-soma|lidia')}</div>`) : '';
  return r42Tela('lidia', 'Agenda e ações', d, { sobre: jan, t: 'O que foi feito em abril', s: 'o que foi anotado já entra no relatório; ninguém conta de novo', dir: r42Bt('Pôr de uma vez', 'mais', '', 'r42-soma|varios') }, r42AbasAg('O que já foi feito'), r42G('1.7fr 1fr',
    r42Col(r42Car('Anotado na agenda', '<small>abril de 2027</small>', ...R42_ABRIL.map(x => r42Lin(r42Sig(`${x[2]}×`, 1), x[1], `${x[0]}${x[3] ? ` · ${x[2] > 1 ? 'em média ' : ''}${x[3]} irmãs` : ''}`, `<span class="soma-em"><small>${x[4]}</small><b>${x[5]}</b></span>`))), r42Avi('O Círculo de oração de 22/04 foi cancelado por causa da chuva e não conta. A conversão foi anotada no dia 13 e a reconciliação, na palestra.')),
    r42Car('Chega assim no relatório', r42Or('age', 1), `<div>${cai('Cultos e eventos daqui', '8 + 1 + 1 = 10')}${cai('Eventos da área', 1)}${cai('Casas visitadas', 14)}${cai('Conversão', 1)}${cai('Reconciliação', 1)}</div>`, r42Bt('Abrir o relatório de abril', 'doc', 'ouro cheio', 'r42-rel|sen'))));
}

/* ---------------- as campanhas ---------------- */
const R42_AGA = [['Área 1', 410, 500], ['Área 2', 520, 500], ['Área 3', 298, 450], ['Área 4', 466, 550]]; // peças juntadas e a meta de cada área
function r42Campanha(k, d) {
  const meta = (v, m, un) => `<div class="meta"><strong>${v}</strong><small>${un}</small></div>${r42Prog(Math.min(m[0], m[1]), m[1])}`;
  if (k === 'marlene') {
    const v = r42Soma(R42_AGA, 1), m = r42Soma(R42_AGA, 2);
    return r42Tela('marlene', 'Agenda e ações', d, { t: 'Campanhas das Senhoras, a Igreja toda', s: 'a Geral abre, cada congregação anota a parte dela e a soma aparece aqui', dir: r42Bt('Abrir campanha', 'mais', 'ouro') }, r42Abas([['O ano', 7, 'r42-agenda|marlene'], ['Campanhas', 2]], 'Campanhas'), r42G('1.4fr 1fr',
      r42Car('Campanha do agasalho', r42Et('até 30/05', 'ouro'), meta(r42N(v), [v, m], `de ${r42N(m)} peças`), `<div>${R42_AGA.map(x => `<div class="falta quatro"><b>${x[0]}</b>${r42Prog(Math.min(x[1], x[2]), x[2])}<b class="qt">${x[1]} de ${x[2]}</b></div>`).join('')}</div>`, '<small>A Área 2 já passou da meta. Na Área 3 faltam 152 peças.</small>'),
      r42Col(r42Car('21 dias de oração', r42Et('01 a 21/05', 'ouro'), meta('38', [38, 45], 'das 45 congregações participam'), '<small>hoje é o dia 6</small>'), r42Avi('Campanha de dinheiro também se abre aqui. O que entra é lançado no caixa, e a barra anda sozinha.'))));
  }
  return r42Tela('lidia', 'Agenda e ações', d, { t: 'Campanhas em Vila Nova', s: 'as daqui e as que a Geral abriu para todas', dir: r42Bt('Abrir campanha', 'mais', 'ouro') }, r42AbasAg('Campanhas'), r42G('repeat(3,minmax(0,1fr))',
    r42Car('Agasalho', r42Et('da Geral', 'roxo'), meta('42', [42, 50], 'de 50 peças'), '<small>até 30/05 · faltam 8</small>', r42Bt('Anotar o que chegou', 'mais', 'ouro cheio')),
    r42Car('21 dias de oração', r42Et('da Geral', 'roxo'), meta('Dia 6', [6, 21], 'de 21 · 19 irmãs'), '<small>cada irmã escolhe a sua hora</small>', r42Bt('Ver quem participa', 'pessoas', 'cheio')),
    r42Car('Reforma da cozinha', r42Et('daqui'), meta(r42R(0), [0, 600], `de ${r42R(600)}`), '<small>começa em 16/05 · entra pelo caixa</small>', r42Bt('Mudar', 'lapis', 'cheio'))),
    r42Avi('Três tipos: <b>de juntar coisas</b> (anota quantas chegaram), <b>de oração</b> (os dias e quem participa) e <b>de dinheiro</b> (a barra anda com o que a tesoureira lança no caixa).'));
}
