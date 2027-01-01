/* ---------------- PARTE 1 a 3: A ENTRADA, QUEM TEM DOIS CARGOS, O INÍCIO, AS PESSOAS E AS LIDERANÇAS ---------------- */
const R42_MES = r42Bt('Abril de 2027', 'calendario');
// a linha de um dos 8 no consolidado: toca e abre
const r42Linha8 = (c, s, dir) => `<div class="lin" data-ir="r42-inicio|pres">${r42Sig(c)}<div><b>${R42_CASAS[c].n}</b><small>${s}</small></div><span class="dir">${dir}${r42Ic('seta', 15, '#5F6673')}</span></div>`;
function r42EntradaGeral(k, d) {
  const L = R42_OITO, deps = L.slice(0, 4), secs = L.slice(4), env = r42Soma(L, 3), sem = r42Soma(L, 4), pes = r42Soma(deps, 1), cm = r42Soma(deps, 6), cf = r42Soma(deps, 7), cel = ehCel(d);
  const nums = r42Nums([['Pessoas nos 4 departamentos', pes, 'crianças, jovens, senhoras e homens'], ['Cultos em março', cm, r42Dif(cm, cf, 'sobre fevereiro')], ['Relatórios de abril', `${env} de 360`, 'prazo: 10/05, faltam 4 dias'], ['Sem líder local', sem, 'nos 8, nas 45 congregações', '#B91C1C']]);
  const lista = (t, s, X) => r42Car(t, `<small>${s}</small>`, ...X.map(x => r42Linha8(x[0], `${r42N(x[1])} ${x[2]} · ${x[6]} ${x[5]} em março (${r42Dif(x[6], x[7])})`, cel ? `<b>${x[3]}/45</b>` : `<span style="width:128px"><small>${x[3]} de 45 enviaram</small>${r42Prog(x[3], 45)}</span>`)));
  const chama = r42Car('Precisa de atenção', '', r42Lin(r42Sig('hom'), 'Homens fez 9 cultos a menos', '181 em março, 190 em fevereiro', r42Lk('Ver onde caiu', 'r42-comparar|sg')), r42Lin(r42Sig('fam'), 'Família: 12 congregações sem líder', 'é a que mais falta; 24 ainda não mandaram', r42Lk('Ver quais', 'r42-lideres|marlene')));
  const pe = k === 'sg' ? r42Avi(`<b>${360 - env} relatórios de abril ainda não chegaram.</b> Um toque manda o lembrete só a quem falta.`, 'ouro', r42Bt('Cobrar quem falta', 'sino', 'ouro mini', 'r42-cobrar|sg')) : r42Avi('Toque em qualquer um dos 8 para abrir a página dele, com as lideranças, a agenda, os relatórios, o caixa e os resultados.');
  return r42Tela(k, 'Todos os 8', d, { t: 'Departamentos e Secretarias', s: 'a Igreja toda, 45 congregações · hoje, quinta, 06/05/2027', dir: R42_MES, avisos: k === 'sg' ? { 'Relatórios do mês': 18 } : {} }, nums, r42G('1fr 1fr', lista('Departamentos', 'cuidam das pessoas', deps), lista('Secretarias', 'cuidam dos serviços', secs)), r42G('1fr 1fr', chama, pe));
}
// a área e a congregação veem os mesmos 8, só os delas
const R42_8A2 = [['cri', 262, 'crianças', 8, 1], ['moc', 371, 'jovens', 8, 1], ['sen', 418, 'senhoras', 7, 2], ['hom', 249, 'homens', 6, 3], ['mis', 78, 'no discipulado', 8, 2], ['fe', 118, 'famílias atendidas', 5, 4], ['ebd', 964, 'matriculados', 10, 0], ['fam', 268, 'famílias', 5, 4]];
const R42_8VN = [['cri', 34, 'crianças', 'Ir. Joana Prado', 'env'], ['moc', 40, 'jovens', 'Lucas Moreira', 'env'], ['sen', 46, 'senhoras', 'Ir. Lídia Campos', 'rasc'], ['hom', 27, 'homens', 'Dc. Paulo Reis', 'falta'], ['mis', 9, 'no discipulado', 'Ev. Marta Silva', 'env'], ['fe', 12, 'famílias atendidas', 'Ir. Rosa Lima', 'aceito'], ['ebd', 96, 'matriculados', 'Sara Mendes', 'env'], ['fam', 31, 'famílias', '', 'falta']];
function r42EntradaArea(d) {
  const L = R42_8A2, env = r42Soma(L, 3), sem = r42Soma(L, 4), cel = ehCel(d);
  const lista = (t, s, X) => r42Car(t, `<small>${s}</small>`, ...X.map(x => r42Linha8(x[0], `${r42N(x[1])} ${x[2]}${x[4] ? ` · ${x[4]} sem líder local` : ' · todas com líder'}`, cel ? `<b>${x[3]}/12</b>` : `<span style="width:128px"><small>${x[3]} de 12 enviaram</small>${r42Prog(x[3], 12)}</span>`)));
  return r42Tela('jonas', 'Todos os 8', d, { t: 'Departamentos e Secretarias da Área 2', s: '12 congregações · hoje, quinta, 06/05/2027', dir: R42_MES }, r42Nums([['Pessoas nos 4 departamentos', r42Soma(L.slice(0, 4), 1), 'nas 12 congregações'], ['Relatórios de abril', `${env} de 96`, 'os 8 nas 12'], ['Sem líder local', sem, 'o dirigente de cada uma põe', '#B91C1C']]),
    r42G('1fr 1fr', lista('Departamentos', 'cuidam das pessoas', L.slice(0, 4)), lista('Secretarias', 'cuidam dos serviços', L.slice(4))), r42Avi('O senhor vê os 8 nas 12 congregações da Área 2, sem mexer. Quem preenche é o líder de cada um; onde falta líder, o dirigente põe, na Estrutura.'));
}
function r42EntradaLocal(d) {
  const cartao = x => `<div class="car" data-ir="r42-inicio|lidia"><div class="lin" style="min-height:36px">${r42Sig(x[0])}<div><b>${R42_CASAS[x[0]].n}</b><small>${x[3] || '<span class="cai">sem líder local</span>'}</small></div></div><div style="display:flex;align-items:center;gap:6px"><b>${x[1]}</b><small style="flex:1">${x[2]}</small>${r42Sit(x[4])}</div></div>`;
  return r42Tela('abel', 'Todos os 8', d, { t: 'Os 8 em Vila Nova', s: 'o que cada departamento e secretaria tem hoje, quinta, 06/05/2027', dir: R42_MES }, r42Nums([['Relatórios de abril', '5 de 8', 'um já foi aceito'], ['Em rascunho', 1, 'Senhoras: falta só enviar'], ['Não começaram', 2, 'Homens e Família', '#B91C1C'], ['O prazo', '10/05', 'faltam 4 dias']]),
    '<h3 class="sub">Departamentos</h3>', r42G('repeat(4,minmax(0,1fr))', ...R42_8VN.slice(0, 4).map(cartao)), '<h3 class="sub">Secretarias</h3>', r42G('repeat(4,minmax(0,1fr))', ...R42_8VN.slice(4).map(cartao)),
    r42Avi('<b>Família está sem líder.</b> O senhor põe alguém pela Estrutura ou, neste mês, preenche o relatório dela.', 'ouro', r42Bt('Pôr líder', 'pessoa', 'mini', 'r42-lideres|por')));
}
const r42Entrada = (k, d) => (k === 'jonas' ? r42EntradaArea(d) : k === 'abel' ? r42EntradaLocal(d) : r42EntradaGeral(k, d));

/* ---------------- quem tem dois cargos ---------------- */
function r42Duas(k, d) {
  if (k === 'ester') return r42Tela('ester', 'Início', d, { t: 'Senhoras de Recanto', s: 'a senhora é a líder local · 15 senhoras', outra: 'r42-duas|ester2', avisos: { 'Relatórios': 1 } },
    r42Avi('<b>O relatório de abril das Senhoras ainda não começou.</b> O prazo é 10/05. As 15 senhoras e os 7 cultos já vêm prontos.', 'ouro', r42Bt('Começar', 'lapis', 'ouro mini')),
    r42Nums([['Senhoras', 15, '13 em comunhão'], ['Cultos em abril', 7, r42Dif(7, 7, 'a março')], ['Casas visitadas', 5, r42Dif(5, 4, 'sobre março')], ['Caixa', 'R$ 88,00', 'na conta da igreja']]),
    r42G('1fr 1fr', r42Car('Próximos dias', '', r42Lin(r42Dia('06', 'hoje'), 'Círculo de oração', '15h, no templo'), r42Lin(r42Dia('08', 'sáb'), 'Chá das mães', '16h · 15 convidadas')), r42Car('Liderança das Senhoras', '', r42Lin(r42Av('EG'), 'Ir. Ester Gomes', 'líder local · a senhora'), r42Lin(r42Av('CS'), 'Ir. Creusa Santos', 'tesoureira local'), r42Lin(r42Sig('–', 1), 'Vice e secretária', 'vagas; não são obrigatórias'))));
  return r42Tela('ester2', 'Início', d, { t: 'Crianças de Recanto', s: 'a senhora é a vice-líder · 11 crianças', outra: 'r42-duas|ester' },
    r42Avi('O relatório de abril das Crianças <b>já foi enviado</b> em 04/05, pela líder, Ir. Paula Rios.', 'verde'),
    r42Nums([['Crianças', 11, 'de 0 a 11 anos'], ['Cultos em abril', 4, r42Dif(4, 3, 'sobre março')], ['Visitantes', 2, 'no mês'], ['Caixa', 'R$ 41,50', 'na conta da igreja']]),
    r42G('1fr 1fr', r42Car('Próximos dias', '', r42Lin(r42Dia('09', 'dom'), 'Sala das crianças no culto', '18h · a senhora recebe', r42Lk('Abrir a sala', 'r42-sala|receber')), r42Lin(r42Dia('16', 'dom'), 'Culto das crianças', '9h')), r42Car('Liderança das Crianças', '', r42Lin(r42Av('PR'), 'Ir. Paula Rios', 'líder local'), r42Lin(r42Av('EG'), 'Ir. Ester Gomes', 'vice-líder · a senhora'))));
}

/* ---------------- o início da página, em cada nível ---------------- */
const R42_PROX_VN = [['06', 'hoje', 'Círculo de oração', '15h, no templo'], ['08', 'sáb', 'Chá das mães', '16h · 31 confirmadas'], ['11', 'ter', 'Círculo de oração', '15h, no templo'], ['22', 'sáb', 'Congresso da Área 2', '14h, em Monte Sião']];
const r42Prox = L => L.map(x => r42Lin(r42Dia(x[0], x[1]), x[2], x[3])).join('');
const r42PesVN = () => r42Car('As 46 senhoras', r42Lk('Ver a lista', 'r42-pessoas|lidia'), r42Leg(R42_PES), r42Pilha([['Vila Nova', [38, 6, 2]]], { r: 70 }), '<small>Vem do cadastro de Membros: quem chega, muda ou completa idade entra sozinho.</small>');
function r42InicioLocal(d) {
  return r42Tela('lidia', 'Início', d, { t: 'Senhoras de Vila Nova', s: 'Paz do Senhor, Ir. Lídia · hoje, quinta, 06/05/2027', avisos: { 'Relatórios': 1 }, dir: r42Bt('Marcar na agenda', 'mais', '', 'r42-agenda|novo') },
    r42Nums([['Senhoras', 46, '1 a mais que em março'], ['Cultos em abril', 10, r42Dif(10, 9, 'sobre março')], ['Casas visitadas em abril', 14, r42Dif(14, 12, 'sobre março')], ['Caixa', 'R$ 497,60', '1 saída falta validar']]),
    r42G('1.25fr 1fr', r42Col(
      r42Car('O que fazer agora', '', r42Lin(r42Sig('1'), 'Enviar o relatório de abril', 'está pronto; o prazo é 10/05', r42Bt('Abrir', '', 'ouro mini', 'r42-rel|sen')), r42Lin(r42Sig('2', 1), 'Anotar quantas vieram hoje', 'Círculo de oração, 15h', r42Bt('Anotar', '', 'mini', 'r42-agenda|evento')), r42Lin(r42Sig('3', 1), 'Visitar quem está faltando', '3 senhoras não vêm há um mês', r42Bt('Ver', '', 'mini', 'r42-pessoas|lidia'))),
      r42Car('Cultos, mês a mês', '<small>2027</small>', r42Colunas([['janeiro', 7], ['fevereiro', 8], ['março', 9], ['abril', 10]], { h: 110 }))),
      r42Col(r42Car('Próximos dias', r42Lk('Agenda', 'r42-agenda|lidia'), r42Prox(R42_PROX_VN)), r42PesVN())));
}
function r42InicioArea(d) {
  const falta = R42_A2.filter(x => x[5] === 'falta');
  return r42Tela('edna', 'Início', d, { t: 'Senhoras da Área 2', s: '12 congregações · hoje, quinta, 06/05/2027', avisos: { 'Relatórios': 6 } },
    r42Nums([['Senhoras', 418, '376 em comunhão'], ['Cultos em março', 112, r42Dif(112, 104, 'sobre fevereiro')], ['Relatórios de abril', '7 de 12', '3 não começaram'], ['Sem líder local', 2, 'Bela Vista e Vale da Bênção', '#B91C1C']]),
    r42G('1.25fr 1fr', r42Col(
      r42Car('O que fazer agora', '', r42Lin(r42Sig('1'), 'Conferir 6 relatórios que chegaram', 'até 15/05, sem esperar o prazo', r42Bt('Conferir', '', 'ouro mini', 'r42-conferir|edna')), r42Lin(r42Sig('2', 1), 'Lembrar quem não começou', falta.map(x => x[0]).join(', '), r42Bt('Lembrar', '', 'mini', 'r42-cobrar|edna')), r42Lin(r42Sig('3', 1), 'Avisar o dirigente: falta líder', 'Bela Vista e Vale da Bênção', r42Bt('Ver', '', 'mini', 'r42-lideres|vago'))),
      r42Car('Onde mais cresceu e onde caiu', '<small>cultos, março e fevereiro</small>', r42Barras([['Cidade Jardim', 15, 13], ['Vila Nova', 9, 8], ['Bela Vista', 6, 7], ['Vale da Bênção', 5, 6]], { folga: ehCel(d) ? 1.55 : 1.34 }))),
      r42Col(r42Car('Próximos da área', r42Lk('Agenda', 'r42-agenda|edna'), r42Prox([['15', 'sáb', 'Reunião das líderes', '9h, em Cidade Jardim'], ['22', 'sáb', 'Congresso da Área 2', '14h, em Monte Sião'], ['12', 'jun', 'Encontro geral das Senhoras', 'na Sede, a Igreja toda']])), r42Car('Liderança da área', r42Lk('Todas', 'r42-lideres|edna'), r42Lin(r42Av('EB'), 'Ir. Edna Barbosa', 'líder da Área 2'), r42Lin(r42Av('SR'), 'Ir. Sônia Reis', 'vice'), r42Lin(r42Av('TM'), 'Ir. Tânia Melo', 'secretária')))));
}
function r42InicioGeral(k, d) {
  const pres = k === 'pres';
  return r42Tela(k, 'Início', d, { casa: 'sen', cel: 'Senhoras · a Igreja toda', t: 'Senhoras, a Igreja toda', s: '45 congregações em 4 áreas · líder geral: Ir. Marlene Duarte · hoje, quinta, 06/05/2027', avisos: pres ? {} : { 'Relatórios': 12 }, dir: r42Bt('Levar à reunião', 'imprimir', '', 'r42-reuniao|geral') },
    r42Nums([['Senhoras', 1552, '1.398 em comunhão'], ['Cultos em março', 405, r42Dif(405, 387, 'sobre fevereiro')], ['Relatórios de abril', '31 de 45', '8 não começaram'], ['Sem líder local', 4, 'em 3 áreas', '#B91C1C'], ['Caixa geral', 'R$ 8.346,20', '3 saídas faltam validar']], 5),
    r42G('1.25fr 1fr', r42Col(
      pres ? r42Car('O que chama a atenção', '', r42Lin(r42Sig('A3', 1), 'A Área 3 fez 2 cultos a menos', '86 em março, 88 em fevereiro', r42Lk('Ver', 'r42-comparar|marlene')), r42Lin(r42Sig('A4', 1), 'A Área 4 cresceu 8 cultos', '109 em março, 101 em fevereiro', r42Lk('Ver', 'r42-comparar|marlene')))
        : r42Car('O que fazer agora', '', r42Lin(r42Sig('1'), 'Confirmar 12 relatórios', 'as áreas já conferiram; o limite é 20/05', r42Bt('Confirmar', '', 'ouro mini', 'r42-conferir|marlene')), r42Lin(r42Sig('2', 1), 'Lembrar 8 congregações', 'não começaram o relatório de abril', r42Bt('Lembrar', '', 'mini', 'r42-cobrar|marlene'))),
      r42Car('Cultos por área', '<small>março e fevereiro</small>', r42Barras(R42_AREAS.map(x => [x[0], x[8], x[9]]), { r: 60 }), r42Leg([['março', 'var(--g1)'], ['fevereiro', 'var(--ga)']]))),
      r42Col(r42Car('As pessoas, por área', '', r42Leg(R42_PES), r42Pilha(R42_AREAS.map(x => [x[0], x.slice(2, 5)]), { r: 60 })), r42Car('Próximos da Igreja toda', r42Lk('Agenda', 'r42-agenda|marlene'), r42Prox([['22', 'sáb', 'Congresso da Área 2', '14h, em Monte Sião'], ['12', 'jun', 'Encontro geral das Senhoras', '9h, na Sede']])))));
}
function r42InicioTes(d) {
  return r42Tela('neide', 'Início', d, { t: 'Senhoras de Vila Nova', s: 'Paz do Senhor, Ir. Neide · a senhora cuida do caixa', avisos: { 'Caixa': 1 } },
    r42Nums([['No caixa agora', 'R$ 497,60', 'na conta da igreja'], ['Entrou em abril', 'R$ 240,00', '3 entradas'], ['Saiu em abril', 'R$ 154,40', '2 saídas'], ['Falta validar', 1, 'R$ 58,00, de 24/04']]),
    r42Par('1fr 1fr', r42Bt('Lançar entrada', 'mais', 'ouro cheio', 'r42-lancar|entrada'), r42Bt('Lançar saída', 'saida', 'cheio', 'r42-lancar|saida')),
    r42G('1.25fr 1fr', r42Car('O que fazer agora', '', r42Lin(r42Sig('1'), 'Uma saída voltou', 'a foto da nota de 17/03 saiu cortada: R$ 31,00', r42Bt('Corrigir', '', 'ouro mini', 'r42-lancar|voltou')), r42Lin(r42Sig('2', 1), 'Fechar a prestação de contas de abril', 'com o relatório, até 10/05', r42Bt('Abrir', '', 'mini', 'r42-contas|neide'))), r42Car('Próximos dias', r42Lk('Agenda', 'r42-agenda|lidia'), r42Prox(R42_PROX_VN.slice(0, 3)))));
}
const r42Inicio = (k, d) => (k === 'edna' ? r42InicioArea(d) : k === 'marlene' || k === 'pres' ? r42InicioGeral(k, d) : k === 'neide' ? r42InicioTes(d) : r42InicioLocal(d));

/* ---------------- as pessoas do departamento ---------------- */
function r42Pessoas(k, d) {
  if (k === 'edna') return r42Tela('edna', 'Início', d, { t: 'As 418 senhoras da Área 2', s: 'quantas em cada congregação; os nomes ficam com a líder local', dir: r42Bt('Imprimir', 'imprimir') }, r42Leg(R42_PES), r42Car('', '', r42Pilha(R42_A2.map(x => [x[0], x.slice(1, 4)]), { r: 120 })), r42Avi('Na área e na Geral aparecem os números. Nome e telefone de cada uma, só para quem cuida delas na congregação.'));
  const L = [['Aparecida Lemos', 'em comunhão', '09/05 · faz 58', 'matriculada', 'hoje'], ['Benedita Farias', 'em comunhão', '11/05 · faz 71', 'matriculada', '04/05'], ['Cláudia Mota', 'congregada', '14/05 · faz 36', '', '04/05'], ['Dalva Pires', 'em comunhão', '02/09', 'matriculada', 'não vem há 5 semanas'], ['Elza Torres', 'sem comunhão', '18/11', '', 'não vem há 7 semanas'], ['Fátima Bento', 'em comunhão', '27/07', 'matriculada', '29/04'], ['Gilda Ramos', 'em comunhão', '03/12', '', 'não vem há 4 semanas'], ['Helena Couto', 'em comunhão', '15/06', 'matriculada', '04/05']];
  const veio = t => (t.startsWith('não') ? `<span class="cai">${t}</span>` : t === 'hoje' ? 'veio hoje' : `veio em ${t}`);
  return r42Tela('lidia', 'Início', d, { t: 'As 46 senhoras de Vila Nova', s: 'mulheres de 31 anos em diante e as casadas antes disso, do cadastro de Membros', dir: r42Bt('Imprimir a lista', 'imprimir') }, r42Abas([['Todas', 46], ['Não têm vindo', 3], ['Aniversário em maio', 5], ['Não matriculadas', 16]], 'Todas'),
    r42Tab(d, 'minmax(0,1.5fr) 130px 140px 130px minmax(0,1fr) 70px', ['Nome', 'Situação', 'Aniversário', 'No departamento', 'Última vez', ''], L.map(x => [x[0], r42Et(x[1], x[1] === 'congregada' ? 'azul' : x[1][0] === 's' ? 'ouro' : 'verde'), x[2], x[3] || 'não matriculada', veio(x[4]), r42Lk('Ligar')]), (l, i) => [`${L[i][1]} · ${veio(L[i][4])}`, r42Lk('Ligar')], { larga: 1 }),
    r42Avi('<b>3 senhoras não têm vindo.</b> Marque a visita: ela entra na agenda e conta em “casas visitadas” no relatório.', 'ouro', r42Bt('Marcar as visitas', 'casas', 'mini', 'r42-agenda|novo')));
}

/* ---------------- as lideranças ---------------- */
const R42_LID = { // as 12 da Área 2: [vice, secretária, tesoureira]
  'Vila Nova': ['Ir. Rosana Prado', 'Ir. Bianca Telles', 'Ir. Neide Amaral'], 'Cidade Jardim': ['Ir. Lúcia Paes', 'Ir. Rita Gama', 'Ir. Carla Dutra'], 'Bela Vista': ['', '', 'Ir. Odete Lira'], 'Jardim Ipê': ['Ir. Simone Luz', 'Ir. Alda Nery', 'Ir. Célia Braga'],
  'Monte Sião': ['Ir. Ivone Matos', 'Ir. Lia Campelo', 'Ir. Telma Assis'], 'Nova Esperança': ['Ir. Rute Galvão', 'Ir. Nilza Porto', 'Ir. Jane Freire'], 'Boas Novas': ['Ir. Elisa Prates', '', ''], 'Monte Carmelo': ['Ir. Vilma Sá', 'Ir. Dora Leite', 'Ir. Inês Rocha'],
  'Vale da Bênção': ['', '', ''], 'Santa Rita': ['Ir. Marli Diniz', 'Ir. Sueli Costa', 'Ir. Zilda Moura'], 'Parque Verde': ['Ir. Norma Tavares', 'Ir. Kátia Melo', 'Ir. Regina Alves'], 'Recanto': ['', '', 'Ir. Creusa Santos'] };
const r42QLid = i => R42_A2.filter(x => (i === 0 ? x[4] : R42_LID[x[0]][i - 1])).length;
// a Igreja toda: [área, congregações, com líder, com vice, com secretária, com tesoureira, a líder da área]
const R42_TLID = [['Área 1', 11, 10, 8, 7, 9, 'Ir. Gláucia Reis'], ['Área 2', 12, 10, 9, 8, 10, 'Ir. Edna Barbosa'], ['Área 3', 10, 10, 7, 6, 8, 'Ir. Míriam Lopes'], ['Área 4', 12, 11, 9, 8, 10, 'Ir. Judite Simões']];
if ([0, 1, 2, 3].some(i => r42QLid(i) !== R42_TLID[1][i + 2])) throw new Error('as lideranças da Área 2 não fecham com a Geral');
const R42_VAGA = '<small>vaga</small>';
const r42Mandato = (ini, n, cargo, desde) => r42Lin(r42Av(ini), n, `${cargo} · desde ${desde} · termo de posse aceito`, r42Lk('Ligar'));
function r42Lideres(k, d) {
  if (k === 'lidia') return r42Tela('lidia', 'Lideranças', d, { t: 'Lideranças das Senhoras em Vila Nova', s: 'quem serve no departamento, na congregação, na área e na Geral' },
    r42G('1.3fr 1fr', r42Car('Em Vila Nova', r42Et('completa', 'verde'), r42Mandato('LC', 'Ir. Lídia Campos', 'líder local', '10/01/2027'), r42Mandato('RP', 'Ir. Rosana Prado', 'vice-líder', '10/01/2027'), r42Mandato('BT', 'Ir. Bianca Telles', 'secretária', '10/01/2027'), r42Mandato('NA', 'Ir. Neide Amaral', 'tesoureira', '14/02/2027')),
      r42Col(r42Car('Na Área 2', '', r42Lin(r42Av('EB'), 'Ir. Edna Barbosa', 'líder da área', r42Lk('Ligar'))), r42Car('Na Geral', '', r42Lin(r42Av('MD'), 'Ir. Marlene Duarte', 'líder geral', r42Lk('Ligar'))))),
    r42Avi('Trocar alguém? Quem põe o cargo em Vila Nova é o dirigente, Pr. Abel Nogueira, na Estrutura. Posto lá, a pessoa aceita o termo de posse e já entra aqui com o acesso dela.', '', r42Bt('Pedir ao dirigente', 'envelope', 'mini')));
  if (k === 'edna' || k === 'vago') {
    const nu = x => x.replace(/<[^>]*>/g, '');
    const tab = r42Tab(d, '150px repeat(4,minmax(0,1fr))', ['Congregação', 'Líder', 'Vice', 'Secretária', 'Tesoureira'], R42_A2.map(x => [x[0], x[4] || r42Et('sem líder', 'verm'), ...R42_LID[x[0]].map(y => y || R42_VAGA)]), l => [`${l[1].startsWith('<') ? '' : `<b>${l[1]}</b> · `}vice: ${nu(l[2])} · secretária: ${nu(l[3])} · tesoureira: ${nu(l[4])}`, l[1].startsWith('<') ? l[1] : ''], { sel: k === 'vago' ? 2 : undefined });
    const jan = k === 'vago' ? r42Jan(500, '<h2>Bela Vista está sem líder</h2>', '<div>O cargo está vago desde 21/03/2027. Quem põe o líder local é o <b>dirigente, Pb. Caio Mendes</b>, na Estrutura.</div>', `<div>${r42Ps([['O dirigente escolhe a pessoa', 'na Estrutura, como todo cargo'], ['Ela aceita o termo de posse', 'no celular dela'], ['O nome aparece aqui, sozinho', 'e ela já entra na página']])}</div>`, r42Avi('Enquanto isso, quem preenche o relatório de Bela Vista é a senhora ou o dirigente.'), `<div class="bts">${r42Bt('Fechar')}${r42Bt('Avisar o dirigente', 'envelope', 'ouro')}</div>`) : '';
    return r42Tela('edna', 'Lideranças', d, { sobre: jan, t: 'Lideranças das Senhoras na Área 2', s: '12 congregações · o líder é obrigatório; vice, secretária e tesoureira, onde houver', dir: r42Bt('Imprimir', 'imprimir') }, r42Nums([['Com líder', `${r42QLid(0)} de 12`, 'faltam 2', '#B91C1C'], ['Com vice', `${r42QLid(1)} de 12`, 'não é obrigatória'], ['Com secretária', `${r42QLid(2)} de 12`, 'não é obrigatória'], ['Com tesoureira', `${r42QLid(3)} de 12`, 'sem ela, a líder lança']]), tab);
  }
  if (k === 'por') return r42Fora('est', R42_V.abel.u, 'Estrutura', 'Congregação Vila Nova', [['casa', 'Painel'], ['pessoas', 'Diretoria'], ['pasta', 'Departamentos', 1], ['calendario', 'Cultos e agenda'], ['doc', 'Termos de posse']], d, { cel: 'Pôr no cargo', volta: 1, t: 'Pôr líder local da Família', s: 'é a tela que já existe na Estrutura; o senhor veio do aviso “Família está sem líder”' },
    r42G('1.2fr 1fr', r42Car('Quem vai liderar', '', r42Cp('Pessoa', 'Dc. Marcos Vieira', 'busca', { foco: 1, nota: 'membro em comunhão de Vila Nova · já é porteiro' }), r42Par('1fr 1fr', r42Cp('Começa em', '09/05/2027', 'calendario'), r42Cp('Vai até', '31/12/2027', 'calendario')), r42Cp('Cargo', 'Líder local da Família', 'cadeado'), r42Bt('Pôr no cargo', 'check', 'ouro cheio')),
      r42Car('Depois disso', '', `<div>${r42Ps([['Ele aceita o termo de posse', 'no celular dele'], ['Recebe o acesso', 'só da Família em Vila Nova'], ['Entra e cai na página da Família', 'sem escolher nada']])}</div>`, r42Avi('O cargo se põe num lugar só, a Estrutura. Em Departamentos ele só aparece: ninguém digita o nome duas vezes.'))));
  const T = R42_TLID;
  return r42Tela('marlene', 'Lideranças', d, { t: 'Lideranças das Senhoras', s: 'a Igreja toda: a Geral, as 4 áreas e as 45 congregações', dir: r42Bt('Imprimir', 'imprimir') },
    r42Nums([['Congregações com líder', `${r42Soma(T, 2)} de 45`, 'faltam 4', '#B91C1C'], ['Com vice', `${r42Soma(T, 3)} de 45`, 'não é obrigatória'], ['Com secretária', `${r42Soma(T, 4)} de 45`, 'não é obrigatória'], ['Com tesoureira', `${r42Soma(T, 5)} de 45`, 'sem ela, a líder lança']]),
    r42G('1fr 2.3fr', r42Car('Na Geral', r42Et('completa', 'verde'), r42Lin(r42Av('MD'), 'Ir. Marlene Duarte', 'líder geral'), r42Lin(r42Av('CF'), 'Ir. Célia Fontes', 'vice-líder geral'), r42Lin(r42Av('PN'), 'Ir. Patrícia Nunes', 'secretária geral'), r42Lin(r42Av('VB'), 'Ir. Vera Brito', 'tesoureira geral')),
      r42Col(r42Tab(d, '70px minmax(0,1fr) 110px 64px 90px 90px', ['Área', 'Líder da área', 'Líder local', 'Vice', 'Secretária', 'Tesoureira'], T.map(x => [x[0], x[6], x[2] === x[1] ? `${x[2]} de ${x[1]}` : `<span class="cai">${x[2]} de ${x[1]}</span>`, x[3], x[4], x[5]]), l => [`${l[1]} · vice ${l[3]}, secretária ${l[4]}, tesoureira ${l[5]}`, l[2]], { larga: 1 }),
        r42Car('Onde falta líder local', r42Et('4', 'verm'), ...[['Alto da Serra', 'Área 1 · vago desde 02/02/2027'], ['Bela Vista', 'Área 2 · vago desde 21/03/2027'], ['Vale da Bênção', 'Área 2 · nunca teve'], ['Porto Belo', 'Área 4 · vago desde 18/04/2027']].map(x => r42Lin('', x[0], x[1], r42Lk('Avisar o dirigente')))))));
}
