/* ---------------- 1. OS ÓRGÃOS: a mesma forma em todos (cadeiras, reunião, votações) e o que é só de cada um ---------------- */
// cadeira: [iniciais, nome, cadeira, até quando, faltas seguidas]; reunião: presença [iniciais, nome, cadeira, P/J/F/S]; pauta: [assunto, situação]
const R41_ATE = '31/12/2028';
const R41_ORG = {
  cam: {
    tit: 'Câmara', sub: '181 cadeiras · reunião todo mês · mandato conforme o cargo de cada um', total: 181, abas: [['Cadeiras', '181'], ['Reuniões', '2'], ['Votações', '5'], ['Comissões', '7']],
    data: '28/02/2027, domingo, 15h', local: 'Sede', cont: [['112', 'presentes', R41_VERDE], ['9', 'justificaram'], ['60', 'faltaram', R41_VERM]],
    pres: [['AN', 'Pr. Abel Nogueira', 'Dirigente de Vila Nova', 'P'], ['HM', 'Ev. Hélio Martins', 'Dirigente de Jardim Ipê', 'P'], ['GS', 'Pb. Gilmar Sousa', 'Dirigente de Nova Esperança', 'J'], ['CB', 'Ev. Caio Barbosa', 'Dirigente de Recanto', 'F'], ['LT', 'Lídia Torres', 'Líder geral da União de Senhoras', 'P'], ['ST', 'Pb. Saulo Teles', 'Dirigente de Altamira', 'P'], ['HL', 'Pb. Hugo Lemos', 'Dirigente de Novo Brasil', 'J']],
    just: [['GS', 'Pb. Gilmar Sousa', 'Saúde: internação da esposa'], ['HL', 'Pb. Hugo Lemos', 'Viagem de trabalho']],
    pauta: [['Comprar o terreno de Monte Sião', 'v', 96], ['Mudar o congresso da Mocidade para julho', 'v', 84], ['Notícias da obra da Sede', 'l']],
    voto: { t: 'Comprar o terreno de Monte Sião', r: 'Terreno de 12 por 30 metros, ao lado do templo, por R$ 85.000,00, pago em 10 vezes.', f: 96, c: 11, quem: [['AN', 'Pr. Abel Nogueira', 'Vila Nova', 'f'], ['HM', 'Ev. Hélio Martins', 'Jardim Ipê', 'f'], ['ST', 'Pb. Saulo Teles', 'Altamira', 'c'], ['LT', 'Lídia Torres', 'União de Senhoras', 'f']] },
    votos: [['28/02/2027', 'Comprar o terreno de Monte Sião', 96, 11], ['28/02/2027', 'Mudar o congresso da Mocidade para julho', 84, 20], ['31/01/2027', 'O calendário de 2027', 131, 4], ['31/01/2027', 'A comissão da obra de Monte Sião', 118, 9], ['31/01/2027', 'O orçamento do ano', 109, 16]],
    nota: '<strong>84 a favor não bastam:</strong> foi a maioria de quem veio, mas a Câmara tem 181 pessoas e precisa de 91.'
  },
  dir: {
    tit: 'Diretoria', sub: '10 cadeiras, 1 vaga · mandato até 31/12/2028', total: 9, abas: [['Cadeiras', '10'], ['Reuniões', '3'], ['Votações', '6']],
    data: '22/02/2027, 19h30', local: 'sala da Diretoria', cont: [['7', 'presentes', R41_VERDE], ['1', 'justificou'], ['1', 'faltou', R41_VERM]],
    cad: [['SA', 'Pr. Samuel Araújo', 'Presidente', 0], ['NB', 'Pr. Natan Barros', '1º Vice-Presidente', 0], ['DT', 'Pr. Davi Teixeira', '2º Vice-Presidente', 0], ['HM', 'Ev. Hélio Martins', '3º Vice-Presidente', 2], ['', '', '4º Vice-Presidente', 0], ['JF', 'Pr. Jonas Ferraz', '1º Secretário', 0], ['EM', 'Ester Moraes', '2ª Secretária', 0], ['MP', 'Ev. Marcos Pinto', '3º Secretário', 1], ['RC', 'Raquel Coutinho', '1ª Tesoureira', 0], ['SV', 'Pb. Sérgio Alves', '2º Tesoureiro', 0]],
    pres: [['SA', 'Pr. Samuel Araújo', 'Presidente', 'P'], ['NB', 'Pr. Natan Barros', '1º Vice-Presidente', 'P'], ['DT', 'Pr. Davi Teixeira', '2º Vice-Presidente', 'P'], ['HM', 'Ev. Hélio Martins', '3º Vice-Presidente', 'F'], ['JF', 'Pr. Jonas Ferraz', '1º Secretário', 'P'], ['EM', 'Ester Moraes', '2ª Secretária', 'P'], ['MP', 'Ev. Marcos Pinto', '3º Secretário', 'J'], ['RC', 'Raquel Coutinho', '1ª Tesoureira', 'P'], ['SV', 'Pb. Sérgio Alves', '2º Tesoureiro', 'P']],
    just: [['MP', 'Ev. Marcos Pinto', 'Luto: falecimento do pai']],
    pauta: [['Contratar a reforma do telhado da Sede', 'v', 5], ['Quem dirige Monte Sião enquanto está vaga', 'v', 7], ['Preparar a reunião da Câmara', 'l']],
    voto: { t: 'Contratar a reforma do telhado da Sede', r: 'Três orçamentos pedidos. O escolhido foi o de R$ 18.400,00, com prazo de 20 dias.', f: 5, c: 2, quem: [['SA', 'Pr. Samuel Araújo', 'Presidente', 'f'], ['NB', 'Pr. Natan Barros', '1º Vice-Presidente', 'f'], ['DT', 'Pr. Davi Teixeira', '2º Vice-Presidente', 'c'], ['JF', 'Pr. Jonas Ferraz', '1º Secretário', 'f'], ['EM', 'Ester Moraes', '2ª Secretária', 'f'], ['RC', 'Raquel Coutinho', '1ª Tesoureira', 'c'], ['SV', 'Pb. Sérgio Alves', '2º Tesoureiro', 'f']] },
    votos: [['22/02/2027', 'Contratar a reforma do telhado da Sede', 5, 2], ['22/02/2027', 'Quem dirige Monte Sião enquanto está vaga', 7, 0], ['25/01/2027', 'Trocar o carro da Secretaria', 4, 3], ['25/01/2027', 'As datas das visitas às áreas', 8, 0]],
    nota: '<strong>A cadeira vaga não conta.</strong> São 10 cadeiras, com 1 vaga: a conta é sobre 9 pessoas, e precisa de 5.'
  },
  cf: {
    tit: 'Conselho Fiscal', sub: '3 titulares e 3 suplentes · mandato até 31/12/2028', total: 3, abas: [['Cadeiras', '6'], ['Reuniões', '2'], ['Votações', '3']],
    data: '20/02/2027, sábado, 9h', local: 'sala da Tesouraria Geral', cont: [['3', 'votam hoje', R41_VERDE], ['1', 'justificou'], ['0', 'faltaram']],
    cad: [['ED', 'Edson Lacerda', '1º Titular', 0], ['VR', 'Vera Rocha', '2ª Titular', 0], ['AF', 'Pb. Adão Ferreira', '3º Titular', 0], ['NC', 'Neide Campos', '1ª Suplente', 0], ['WS', 'Wagner Silveira', '2º Suplente', 0], ['', '', '3º Suplente', 0]],
    pres: [['ED', 'Edson Lacerda', '1º Titular', 'P'], ['VR', 'Vera Rocha', '2ª Titular', 'J'], ['NC', 'Neide Campos', '1ª Suplente · no lugar da Vera', 'S'], ['AF', 'Pb. Adão Ferreira', '3º Titular', 'P'], ['WS', 'Wagner Silveira', '2º Suplente · veio, não vota', 'P']],
    just: [['VR', 'Vera Rocha', 'Saúde: consulta marcada']],
    pauta: [['As contas de janeiro da Tesouraria Geral', 'v', 2], ['Pedir as notas que faltam de Bela Vista', 'v', 3], ['Marcar a visita à Área 5', 'l']],
    voto: { t: 'As contas de janeiro da Tesouraria Geral', r: 'Entradas e saídas conferidas com o extrato. Faltava uma nota, entregue no dia 18.', f: 2, c: 1, quem: [['ED', 'Edson Lacerda', '1º Titular', 'f'], ['NC', 'Neide Campos', 'no lugar da 2ª Titular', 'f'], ['AF', 'Pb. Adão Ferreira', '3º Titular', 'c']] },
    votos: [['20/02/2027', 'As contas de janeiro da Tesouraria Geral', 2, 1], ['20/02/2027', 'Pedir as notas que faltam de Bela Vista', 3, 0], ['23/01/2027', 'As contas de dezembro', 3, 0]],
    nota: '<strong>Votam 3:</strong> os titulares ou o suplente que entrou no lugar. Precisa de 2 a favor.'
  },
  cei: {
    tit: 'Conselho de Ética e Integridade', sub: '7 titulares e 2 suplentes · mandato até 31/12/2028', total: 7, abas: [['Cadeiras', '9'], ['Reuniões', '3'], ['Votações', '2']],
    data: '25/02/2027, 19h', local: 'sala reservada da Sede', cont: [['5', 'presentes', R41_VERDE], ['1', 'justificou'], ['1', 'faltou', R41_VERM]],
    cad: [['OL', 'Pr. Osmar Leite', '1º Titular · preside', 0], ['BN', 'Pr. Benedito Nunes', '2º Titular', 0], ['IC', 'Inês Cardoso', '3ª Titular', 0], ['RM', 'Ev. Rui Magalhães', '4º Titular', 1], ['JT', 'Dc. Jair Torres', '5º Titular', 3], ['PA', 'Pb. Paulo Amaral', '6º Titular', 0], ['CD', 'Cleide Duarte', '7ª Titular', 0], ['FR', 'Pb. Fábio Reis', '1º Suplente', 0], ['MA', 'Marta Aguiar', '2ª Suplente', 0]],
    pres: [['OL', 'Pr. Osmar Leite', '1º Titular · preside', 'P'], ['BN', 'Pr. Benedito Nunes', '2º Titular', 'P'], ['IC', 'Inês Cardoso', '3ª Titular', 'P'], ['RM', 'Ev. Rui Magalhães', '4º Titular', 'J'], ['JT', 'Dc. Jair Torres', '5º Titular', 'F'], ['PA', 'Pb. Paulo Amaral', '6º Titular', 'P'], ['CD', 'Cleide Duarte', '7ª Titular', 'P']],
    just: [['RM', 'Ev. Rui Magalhães', 'Viagem de trabalho']],
    pauta: [['Caso nº 3 de 2027: arquivar?', 'v', 3], ['Caso nº 1 de 2027: ouvir as duas partes', 'v', 5], ['Marcar a próxima reunião', 'l']],
    voto: { t: 'Caso nº 3 de 2027: arquivar?', r: 'O resumo aqui só leva o número do caso. O nome e os papéis ficam na pasta do caso, fechada.', f: 3, c: 2, quem: [['OL', 'Pr. Osmar Leite', '1º Titular', 'f'], ['BN', 'Pr. Benedito Nunes', '2º Titular', 'c'], ['IC', 'Inês Cardoso', '3ª Titular', 'f'], ['PA', 'Pb. Paulo Amaral', '6º Titular', 'c'], ['CD', 'Cleide Duarte', '7ª Titular', 'f']] },
    votos: [['25/02/2027', 'Caso nº 3 de 2027: arquivar?', 3, 2], ['25/02/2027', 'Caso nº 1 de 2027: ouvir as duas partes', 5, 0]],
    nota: '<strong>3 a 2 não aprova.</strong> São 7 titulares: precisa de 4 a favor. O caso continua aberto e volta na próxima reunião.'
  }
};
const r41Reg = p => `<span style="display:flex;align-items:center;gap:6px;font-size:12px;color:${p.suave}">${ic('cadeado', p.suave, 14, 2)}só o órgão vê</span>`;
// a moldura: o título, as abas e o conteúdo (notebook) ou os botões de aba e o conteúdo (celular)
function r41Orgao(p, k, aba, cel, dir, corpo, o = {}) {
  const x = R41_ORG[k] || o.x, nome = R41_NOMES[k];
  if (cel) return r40Cel(p, nome, `${r37Pils(p, x.abas.map(a => [a[0], '', a[0].length > 8 ? 1.25 : 1]), aba)}${corpo}`);
  return r41Tela(p, nome, `${r18Tit(p, x.tit, o.sub || x.sub, dir)}${r37Abas(p, x.abas, aba, R40_COR)}${corpo}`, Object.assign({ trilha: [nome, aba] }, o));
}
const r41Falt = (p, n) => (n >= 3 ? r18Etiq(p, '3 faltas', 'verm') : n ? `<span style="font-size:13px;color:${p.texto}">${n} ${n === 1 ? 'falta' : 'faltas'}</span>` : `<span style="font-size:13px;color:${p.suave}">nenhuma</span>`);
// as cadeiras de um órgão pequeno (Diretoria, Conselho Fiscal, CEI)
function r41Cadeiras(p, k, cel) {
  const x = R41_ORG[k], extra = {
    dir: r16aAviso(p, cel ? '<strong>4º Vice-Presidente:</strong> cadeira vaga desde 10/02/2027.' : '<strong>A cadeira de 4º Vice-Presidente está vaga</strong> desde 10/02/2027. A Secretaria Geral põe quem vai ficar nela.', 'alerta'),
    cf: r16aAviso(p, cel ? '<strong>Parente até o 2º grau</strong> de alguém da Diretoria: o sistema avisa antes de guardar.' : '<strong>Ao pôr alguém, o sistema confere a família na ficha.</strong> Se for parente até o 2º grau de alguém da Diretoria, ele avisa antes de guardar.'),
    cei: r16aAviso(p, cel ? '<strong>Dc. Jair Torres:</strong> 3 faltas seguidas. A Secretaria Geral decide.' : '<strong>O Dc. Jair Torres chegou a 3 faltas seguidas.</strong> O sistema avisou a Secretaria Geral, que decide a troca. A cadeira continua dele até lá.', 'alerta')
  }[k];
  if (cel) return r41Orgao(p, k, 'Cadeiras', 1, '', `${extra}${r40Lista(p, x.cad.map(c => [c[1] || `<span style="color:${R41_VERM}">Vaga</span>`, c[2], c[1] ? (c[3] ? r41Falt(p, c[3]) : '') + r28Mais(p, '›') : r28Mais(p, 'Pôr ›'), c[1] ? r37Av(p, c[0], 28) : r32Ic(p, 'pessoa', 'verm'), 44]))}${r21Ouro(p, 'Abrir reunião', 'calendario', 44)}`);
  const tab = r40Tab(p, 'minmax(0,1.1fr) minmax(0,1.5fr) minmax(0,.9fr) 118px 78px', ['Cadeira', 'Quem ocupa', 'Até', 'Faltas seguidas', ''],
    x.cad.map(c => [c[2], c[1] ? `<span style="display:flex;align-items:center;gap:8px">${r37Av(p, c[0], 26)}${c[1]}</span>` : r18Etiq(p, 'cadeira vaga', 'verm'), c[1] ? R41_ATE : '—', c[1] ? r41Falt(p, c[3]) : '—', r28Mais(p, c[1] ? 'Trocar ›' : 'Pôr ›')]), -1, 41);
  return r41Orgao(p, k, 'Cadeiras', 0, `${m8Linha(p, 'Quem já passou', 'relogio')}${r21Ouro(p, 'Abrir reunião', 'calendario', 40)}`, `${extra}${tab}`);
}
// a Câmara tem cadeira pelo cargo: não se põe à mão; a lista diz por que cada um está nela
const R41_CAMQ = [['Pastores, evangelistas e presbíteros', 'pelo cargo ministerial, com a credencial em dia', 162], ['Dirigentes que ainda não são ministros', 'pelo cargo na congregação', 6], ['Diretoria, Conselho Fiscal e Ética', 'pela cadeira que já têm', 8], ['Líderes gerais dos departamentos e secretarias', 'pelo cargo', 5]];
function r41CamCad(p, cel) {
  const L = [['AN', 'Pr. Abel Nogueira', 'Pastor · dirigente de Vila Nova', 0], ['CB', 'Ev. Caio Barbosa', 'Evangelista · dirigente de Recanto', 3], ['GS', 'Pb. Gilmar Sousa', 'Presbítero · Nova Esperança', 0], ['LT', 'Lídia Torres', 'Líder geral da União de Senhoras', 1], ['VR', 'Vera Rocha', '2ª Titular do Conselho Fiscal', 0], ['ST', 'Pb. Saulo Teles', 'Presbítero · dirigente de Altamira', 0]];
  if (cel) return r41Orgao(p, 'cam', 'Cadeiras', 1, '', `${r41Conta(p, [['181', 'cadeiras'], ['91', 'a favor aprovam'], ['1', 'com 3 faltas', R41_VERM]], 1)}${r32Car(p, 'De onde vêm as cadeiras', '', r41Linhas(p, R41_CAMQ.map(x => ['', x[0], x[1], `<strong style="color:${p.titulo}">${x[2]}</strong>`]), 1, 40), 1)}${r37Campo(p, '', 'Procurar pelo nome ou pela congregação', { icone: 'busca', vazio: 1 })}${r40Lista(p, L.slice(0, 4).map(x => [x[1], x[2], (x[3] ? r41Falt(p, x[3]) : '') + r28Mais(p, '›'), r37Av(p, x[0], 28), 42]))}`);
  const esq = r18Col(r32Car(p, 'De onde vêm as 181 cadeiras', '', r41Linhas(p, R41_CAMQ.map(x => ['', x[0], x[1], `<strong style="font-size:16px;color:${p.titulo}">${x[2]}</strong>`]), 0, 46)), r16aAviso(p, '<strong>Ninguém é posto aqui à mão.</strong> Quem recebe o cargo entra na Câmara; quem deixa o cargo sai. A lista se acerta sozinha.'), r41Conta(p, [['181', 'cadeiras'], ['91', 'a favor aprovam']]));
  const tab = r18Col(r37Campo(p, '', 'Procurar pelo nome ou pela congregação', { icone: 'busca', vazio: 1 }), r40Tab(p, 'minmax(0,1.7fr) 100px 60px', ['Quem está', 'Faltas', ''], L.map(x => [`<span style="display:flex;align-items:center;gap:9px">${r37Av(p, x[0], 28)}<span style="min-width:0">${x[1]}${r40Sub(p, x[2])}</span></span>`, r41Falt(p, x[3]), r28Mais(p, 'Ver ›')]), -1, 47), r28Mais(p, 'Ver as 181 ›'));
  return r41Orgao(p, 'cam', 'Cadeiras', 0, r21Ouro(p, 'Abrir reunião', 'calendario', 40), r17Dois(esq, tab, '1fr 1.25fr'));
}
const r41PautaLin = (p, x, tot, cel) => x.map((a, i) => `<div style="display:flex;align-items:center;gap:8px;min-height:${cel ? 34 : 40}px;${i ? `border-top:1px solid ${p.linha};` : ''}"><span style="width:20px;font-size:13px;font-weight:800;color:${R40_COR}">${i + 1}</span><span style="flex:1;min-width:0;font-size:13px;line-height:1.3;color:${p.titulo}">${a[0]}</span>${a[1] === 'v' ? r41Result(p, tot, a[2]) : `<span style="font-size:12px;color:${p.suave}">só notícia</span>`}</div>`).join('');
// a reunião: a presença, as justificativas que chegaram e o resumo da pauta (a ata inteira continua no editor de texto)
function r41Reuniao(p, k, cel) {
  const x = R41_ORG[k], pre = r41Precisa(x.total), veio = +x.cont[0][0], reg = k === 'cei';
  const dir = r18Etiq(p, 'aberta', 'verde'), quorum = `Votam ${r41N(x.total)}. Para aprovar, <strong>${pre} a favor</strong>. ${veio >= pre ? `Com ${veio}, dá para votar.` : `Com ${veio}, dá para conversar, não para aprovar.`}`;
  const pres = x.pres.map(m => [m[0], m[1], m[2], cel ? r41Pres(p, m[3]) : `${r41Pres(p, m[3])}${r28Mais(p, 'Mudar')}`]);
  const pauta = r32Car(p, 'Resumo da pauta', r28Mais(p, '+ Assunto'), `${r41PautaLin(p, x.pauta, x.total, cel)}${cel ? '' : r20Nota(p, reg ? 'Só o número do caso. A ata se escreve no editor de texto.' : 'Uma linha por assunto. A ata inteira se escreve no editor de texto, como hoje.')}`, cel);
  const just = r32Car(p, 'Justificativas que chegaram', r18Etiq(p, String(x.just.length), 'azul'), x.just.map((j, i) => `<div style="display:flex;align-items:center;gap:9px;min-height:44px;${i ? `border-top:1px solid ${p.linha};` : ''}">${r37Av(p, j[0], 28)}<div style="flex:1;min-width:0;line-height:1.25"><div style="font-size:13px;font-weight:600;color:${p.titulo}">${j[1]}</div><div style="font-size:11.5px;color:${p.suave}">${j[2]}</div></div>${r28Mais(p, 'Aceitar')}<span style="font-size:12.5px;font-weight:700;color:${R41_VERM}">Recusar</span></div>`).join(''), cel);
  if (cel) return r41Orgao(p, k, 'Reuniões', 1, '', `<div style="display:flex;align-items:center;gap:8px;flex:none"><div style="flex:1;min-width:0"><strong style="font-size:15px;color:${p.titulo}">${x.data}</strong><div style="font-size:12px;color:${p.suave}">${x.local}</div></div>${dir}</div>${r41Conta(p, x.cont, 1)}${r20Nota(p, quorum)}${r32Car(p, 'Presença', r28Mais(p, 'Ver todos ›'), r41Linhas(p, pres.slice(0, 4), 1, 39), 1)}${just}${pauta}`);
  const esq = r32Car(p, 'Presença', k === 'cam' ? `<span style="font-size:12.5px;color:${p.suave}">procure pelo nome ·</span>${r28Mais(p, 'Ver os 181 ›')}` : r28Mais(p, 'Marcar todos presentes'), `${r41Conta(p, x.cont)}${r41Linhas(p, pres, 0, x.pres.length > 7 ? 41 : 44)}`);
  return r41Orgao(p, k, 'Reuniões', 0, `${reg ? r41Reg(p) : ''}${r41Cinza(p, 'Encerrar a reunião', 'check')}`, r17Dois(esq, r18Col(r32Car(p, 'Quantos precisa para aprovar', '', r40Texto(p, quorum)), pauta, just), '1.15fr 1fr'), { sub: `Reunião de ${x.data} · ${x.local}`, usu: reg ? r41Pessoa('OL', 'Pr. Osmar Leite', 'Preside o Conselho de Ética') : 0, meus: reg ? ['cei'] : 0, escopo: reg ? 'O órgão de que você é' : 0 });
}
const r41QuemLin = (p, v) => (v === 'f' ? r18Etiq(p, 'a favor', 'verde') : r18Etiq(p, 'contra', 'verm'));
// as votações: a aberta, com a conta sobre o TOTAL do órgão, quem votou e as outras
function r41Votacao(p, k, cel) {
  const x = R41_ORG[k], v = x.voto, ok = v.f >= r41Precisa(x.total), reg = k === 'cei';
  const barra = r41Barra(p, x.total, v.f, v.c, cel);
  const frase = `<div style="font-size:${cel ? 13 : 14}px;line-height:1.4;color:${p.texto}"><strong style="color:${ok ? R41_VERDE : R41_VERM}">${ok ? 'Aprovada' : 'Não aprovada'}: ${r41N(v.f)} a favor.</strong> ${k === 'cam' ? 'A Câmara tem' : k === 'dir' ? 'A Diretoria tem' : 'Votam'} ${r41N(x.total)} pessoas: precisa de ${r41Precisa(x.total)}.</div>`;
  const card = r32Car(p, v.t, r41Result(p, x.total, v.f), `${r40Texto(p, v.r, cel)}${barra}${frase}`, cel);
  const outras = cel
    ? r40Lista(p, x.votos.slice(1, 4).map(o => [o[1], `${o[0]} · ${o[2]} a favor, ${o[3]} contra`, r41Result(p, x.total, o[2]), '', 44]))
    : r40Tab(p, '88px minmax(0,1fr) 62px 62px 118px', ['Dia', 'Assunto', 'A favor', 'Contra', 'Resultado'], x.votos.map(o => [`<span style="font-weight:400">${o[0]}</span>`, `<span style="font-weight:600;color:${p.titulo}">${o[1]}</span>`, r41N(o[2]), r41N(o[3]), r41Result(p, x.total, o[2])]), 0, 44);
  const quem = r32Car(p, 'Quem votou', k === 'cam' ? r28Mais(p, 'Ver todos ›') : '', r41Linhas(p, (cel ? v.quem.slice(0, 3) : v.quem).map(m => [m[0], m[1], m[2], r41QuemLin(p, m[3])]), cel, cel ? 38 : 41), cel);
  if (cel) return r41Orgao(p, k, 'Votações', 1, '', `${card}${quem}<strong style="font-size:14.5px;color:${p.titulo};flex:none">As outras votações</strong>${outras}${r20Nota(p, x.nota)}`);
  return r41Orgao(p, k, 'Votações', 0, `${reg ? r41Reg(p) : ''}${r21Ouro(p, 'Votação nova', 'mais', 40)}`, r17Dois(r18Col(card, r16aAviso(p, x.nota), quem), r18Col(outras, r20Nota(p, 'Cada um vota no celular, ou quem secretaria marca aqui o voto de quem está na sala.')), '1fr 1.1fr'), { usu: reg ? r41Pessoa('OL', 'Pr. Osmar Leite', 'Preside o Conselho de Ética') : 0, meus: reg ? ['cei'] : 0, escopo: reg ? 'O órgão de que você é' : 0 });
}
// quem tem cadeira na Câmara (o dirigente): vota e justifica pelo próprio acesso
function r41CamMeu(p, cel) {
  const voto = r32Car(p, 'Votação aberta agora', r18Etiq(p, 'até 17h', 'ouro'), `${r40Texto(p, '<strong>Comprar o terreno de Monte Sião.</strong> Terreno de 12 por 30 metros, ao lado do templo, por R$ 85.000,00, pago em 10 vezes.', cel)}<div style="padding-top:6px">${r41Botoes(r21Ouro(p, 'A favor', 'check', 44), r37Verm(p, 'Contra', '', 44))}</div>${r20Nota(p, 'Você pode mudar o voto até a votação fechar.')}`, cel);
  const prox = r32Car(p, 'Próxima reunião', r18Etiq(p, '28/03/2027', 'azul'), `${r40Texto(p, 'Domingo, 15h, na Sede.', cel)}<div style="display:flex;flex-direction:column;gap:9px;padding-top:6px">${r41Sel(p, 'Não posso ir, porque', 'Viagem de trabalho', { obrig: 1 })}${r37Campo(p, 'Conte em uma frase', 'Curso da firma em Marabá, de 26 a 30 de março', { foco: 1 })}${r21Ouro(p, 'Mandar a justificativa', 'check', 44)}</div>`, cel);
  const hist = r32Car(p, 'Minhas presenças', '', r41Linhas(p, [['', '28/02/2027', 'Câmara · Sede', r41Pres(p, 'P')], ['', '31/01/2027', 'Câmara · Sede', r41Pres(p, 'P')], ['', '29/11/2026', 'Câmara · Sede', r41Pres(p, 'J')]].slice(0, cel ? 2 : 3), cel, 40), cel);
  if (cel) return r40Cel(p, 'Câmara', `${voto}${prox}${hist}`);
  return r41Tela(p, 'Câmara', `${r18Tit(p, 'Câmara', 'sua cadeira: pastor e dirigente de Vila Nova · nenhuma falta', '')}${r17Dois(r18Col(voto, hist), prox, '1fr 1fr')}`, { meus: ['ag', 'cam', 'cdc'], escopo: 'Os órgãos de que você é', usu: R41_ABEL });
}
const r41Camara = (p, k, d) => ({ cadeiras: r41CamCad, reuniao: (a, c) => r41Reuniao(a, 'cam', c), votacao: (a, c) => r41Votacao(a, 'cam', c), local: r41CamMeu }[k])(p, ehCel(d));
const PERFIS41_CAM = [['cadeiras', 'Secretaria Geral · as cadeiras'], ['reuniao', 'Secretaria Geral · a reunião'], ['votacao', 'Secretaria Geral · as votações'], ['local', 'Dirigente de Vila Nova · vota e justifica']];
const r41Tres = o => (p, k, d) => (k === 'cadeiras' ? r41Cadeiras : k === 'reuniao' ? r41Reuniao : r41Votacao)(p, o, ehCel(d));
const PERFIS41_TRES = [['cadeiras', 'Secretaria Geral · as cadeiras'], ['reuniao', 'Secretaria Geral · a reunião'], ['votacao', 'Secretaria Geral · as votações']];
const PERFIS41_CEI = [['cadeiras', 'Secretaria Geral · as cadeiras'], ['reuniao', 'Quem preside o Conselho · a reunião'], ['votacao', 'Quem preside o Conselho · as votações']];

/* ---------------- 2. AS COMISSÕES, dentro da Câmara (não se cria conselho) ---------------- */
const R41_COM = [['CCJ', 'Constituição e Justiça', 3, 'permanente'], ['CFO', 'Finanças e Orçamento', 5, 'permanente'], ['CEP', 'Ética da Câmara', 7, 'permanente'], ['CDER', 'Doutrina e Ensino', 3, 'permanente'], ['CME', 'Missões', 6, 'permanente'], ['PMO', 'Acompanhamento de Projetos', 4, 'permanente'], ['', 'Obra do templo de Monte Sião', 5, 'até 31/08/2027']];
function r41ComLista(p, cel) {
  const tipo = x => (x[0] ? r18Etiq(p, 'permanente', 'azul') : r18Etiq(p, x[3], 'ouro'));
  if (cel) return r41Orgao(p, 'cam', 'Comissões', 1, '', `${r21Ouro(p, 'Comissão nova', 'mais', 44)}${r40Lista(p, R41_COM.map(x => [x[1], `${x[0] ? x[0] + ' · ' : ''}${x[2]} pessoas`, `${tipo(x)}${r28Mais(p, '›')}`, '', 46]))}${r20Nota(p, 'Na Igreja não se cria conselho novo: cria-se comissão, dentro da Câmara, com prazo para acabar.')}`);
  const tab = r40Tab(p, '70px minmax(0,1.6fr) 110px 150px minmax(0,1.2fr) 66px', ['Sigla', 'Comissão', 'Pessoas', 'Duração', 'Última reunião', ''], R41_COM.map((x, i) => [x[0] || '—', `<span style="font-weight:600;color:${p.titulo}">${x[1]}</span>`, String(x[2]), tipo(x), ['12/02/2027', '19/02/2027', '—', '05/02/2027', '16/02/2027', '09/02/2027', '24/02/2027'][i], r28Mais(p, 'Abrir ›')]), 6, 46);
  return r41Tela(p, 'Comissões', `${r18Tit(p, 'Comissões da Câmara', '6 permanentes e 1 com prazo · cada uma tem as cadeiras, as reuniões e as votações dela', r21Ouro(p, 'Comissão nova', 'mais', 40))}${tab}${r16aAviso(p, '<strong>Não se cria conselho novo.</strong> Para um trabalho novo (uma obra, um congresso), cria-se uma comissão, dentro da Câmara, com o motivo e o dia de acabar. O antigo “Conselho de Obras” vira a comissão da obra.')}`, { trilha: ['Câmara', 'Comissões'] });
}
function r41ComNova(p, cel) {
  const L = [['JT', 'Pb. Jaime Tavares', 'Preside · Betel'], ['RC', 'Raquel Coutinho', '1ª Tesoureira'], ['HL', 'Pb. Hugo Lemos', 'Novo Brasil'], ['SL', 'Suely Lopes', 'Vila Nova'], ['CB', 'Ev. Caio Barbosa', 'Recanto']];
  const form = r32Car(p, 'A comissão', '', r40Form(r37Campo(p, 'Nome', 'Congresso da Mocidade 2027', { obrig: 1, foco: 1 }), r37Campo(p, 'Para quê', 'Preparar o congresso de julho: o local, o som, a comida e os convidados.', { obrig: 1, alto: 54 }), r40Dois(r37Campo(p, 'Começa', '01/03/2027', { obrig: 1, icone: 'calendario' }), r37Campo(p, 'Acaba', '31/07/2027', { obrig: 1, icone: 'calendario', nota: cel ? '' : 'até 12 meses' })), cel ? '' : r20Nota(p, 'No dia de acabar, a comissão se encerra sozinha e fica guardada. Se precisar, a Geral aumenta o prazo antes.')), cel);
  const quem = r32Car(p, 'Quem faz parte', r28Mais(p, '+ Pôr pessoa'), `${r41Linhas(p, L.slice(0, cel ? 3 : 5).map(x => [x[0], x[1], x[2], r28Mais(p, 'Tirar')]), cel, 41)}${cel ? r28Mais(p, 'Ver as 5 pessoas ›') : ''}`, cel);
  const conta = r20Nota(p, 'São 5 pessoas: nas votações da comissão, precisa de 3 a favor.');
  if (cel) return r40Cel(p, 'Comissão nova', `${form}${quem}${conta}${r21Ouro(p, 'Criar a comissão', 'check', 44)}`, 1);
  return r41Tela(p, 'Comissões', `${r18Tit(p, 'Comissão nova', `dentro da Câmara · ${R41_HOJE}`, m8Linha(p, 'Cancelar', 'voltar'))}${r17Dois(form, r18Col(quem, conta, r21Ouro(p, 'Criar a comissão', 'check', 42)), '1.1fr 1fr')}`, { trilha: ['Câmara', 'Comissões', 'Nova'] });
}
function r41ComVoto(p, cel) {
  const card = r32Car(p, 'Trocar a empresa da fundação', r41Result(p, 5, 2), `${r40Texto(p, 'A empresa atrasou 15 dias. Trocar custa R$ 3.200,00 a mais.', cel)}${r41Barra(p, 5, 2, 1, cel)}<div style="font-size:${cel ? 13 : 14}px;line-height:1.4;color:${p.texto}"><strong style="color:${R41_VERM}">Não aprovada: 2 a favor.</strong> A comissão tem 5 pessoas: precisa de 3.</div>`, cel);
  const quem = r32Car(p, 'Quem votou e quem faltou', '', r41Linhas(p, [['HL', 'Pb. Hugo Lemos', 'Preside', r41QuemLin(p, 'f')], ['SL', 'Suely Lopes', 'Vila Nova', r41QuemLin(p, 'f')], ['RC', 'Raquel Coutinho', '1ª Tesoureira', r41QuemLin(p, 'c')], ['JT', 'Pb. Jaime Tavares', 'Betel', r41Pres(p, 'F')], ['CB', 'Ev. Caio Barbosa', 'Recanto', r41Pres(p, 'F')]], cel, 42), cel);
  const nota = r16aAviso(p, `<strong>É o exemplo que o senhor deu:</strong> 5 pessoas, vieram 3, 2 a favor e 1 contra.${cel ? '' : ' Dois não podem decidir por cinco.'} O assunto volta na próxima reunião.`);
  const dados = r32Car(p, 'A comissão', r18Etiq(p, 'até 31/08/2027', 'ouro'), r31Fatos(p, [['Para quê', 'Acompanhar a obra do templo de Monte Sião'], ['Pessoas', '5'], ['Reuniões', '2 feitas · a próxima em 10/03/2027']], cel), cel);
  if (cel) return r40Cel(p, 'Obra de Monte Sião', `${dados}${card}${quem}${nota}`, 1);
  return r41Tela(p, 'Comissões', `${r18Tit(p, 'Obra do templo de Monte Sião', 'comissão da Câmara · reunião de 24/02/2027', `${m8Linha(p, 'Aumentar o prazo', 'calendario')}${m8Linha(p, 'Voltar', 'voltar')}`)}${r17Dois(r18Col(card, nota), r18Col(quem, dados), '1.1fr 1fr')}`, { trilha: ['Câmara', 'Comissões', 'Obra de Monte Sião'] });
}
const r41Comissoes = (p, k, d) => ({ lista: r41ComLista, nova: r41ComNova, votar: r41ComVoto }[k])(p, ehCel(d));
const PERFIS41_COM = [['lista', 'Secretaria Geral · as comissões'], ['nova', 'Secretaria Geral · uma comissão nova'], ['votar', 'Secretaria Geral · a votação de uma comissão']];

/* ---------------- 3. AS 3 FALTAS: o sistema avisa, a Secretaria Geral decide ---------------- */
const R41_FALT = [['JT', 'Dc. Jair Torres', 'Ética e Integridade', '5º Titular', 3], ['CB', 'Ev. Caio Barbosa', 'Câmara', 'dirigente de Recanto', 3], ['HM', 'Ev. Hélio Martins', 'Diretoria', '3º Vice-Presidente', 2]];
function r41FaltLista(p, cel) {
  const sit = x => (x[4] >= 3 ? r18Etiq(p, '3 faltas', 'verm') : r18Etiq(p, '2 faltas', 'ouro'));
  const nota = r16aAviso(p, cel ? '<strong>O sistema só avisa.</strong> Quem decide é a Secretaria Geral.' : '<strong>O sistema nunca tira ninguém sozinho.</strong> Com 3 faltas seguidas sem justificativa, ele avisa aqui e no sino da Secretaria Geral. Quem decide é ela.');
  if (cel) return r40Cel(p, 'Avisos de falta', `${nota}${r40Lista(p, R41_FALT.map(x => [x[1], `${x[2]} · ${x[3]}`, `${sit(x)}${r28Mais(p, '›')}`, r37Av(p, x[0], 28), 50]))}${r32Car(p, 'Decididos', '', r31Fatos(p, [['31/01/2027', 'Câmara: Pb. Adão Ferreira continua (estava em tratamento)'], ['12/12/2026', 'Conselho Fiscal: saiu Ivo Prado, entrou Vera Rocha']], 1), 1)}`);
  const tab = r40Tab(p, 'minmax(0,1.4fr) minmax(0,1.1fr) minmax(0,1.6fr) 100px 90px', ['Quem', 'Órgão', 'As faltas', 'Situação', ''], R41_FALT.map((x, i) => [`<span style="display:flex;align-items:center;gap:9px">${r37Av(p, x[0], 28)}<span>${x[1]}${r40Sub(p, x[3])}</span></span>`, x[2], ['17/12/2026, 28/01 e 25/02/2027', '29/11/2026, 31/01 e 28/02/2027', '25/01 e 22/02/2027'][i], sit(x), r28Mais(p, x[4] >= 3 ? 'Decidir ›' : 'Avisar ›')]), 0, 52);
  return r41Tela(p, 'Avisos de falta', `${r18Tit(p, 'Avisos de falta', `2 para decidir · 1 para lembrar · ${R41_HOJE}`)}${nota}${tab}${r32Car(p, 'O que já foi decidido', r28Mais(p, 'Ver tudo ›'), r31Fatos(p, [['31/01/2027', 'Câmara: o Pb. Adão Ferreira continua. Motivo: estava em tratamento de saúde.'], ['12/12/2026', 'Conselho Fiscal: saiu Ivo Prado e entrou Vera Rocha.']]))}`);
}
function r41FaltTrocar(p, cel) {
  const hist = r32Car(p, 'As 3 faltas', r18Etiq(p, 'sem justificativa', 'verm'), r41Linhas(p, [['', '25/02/2027', 'não avisou', r41Pres(p, 'F')], ['', '28/01/2027', 'não avisou', r41Pres(p, 'F')], ['', '17/12/2026', 'mandou “trabalho na igreja”: não foi aceito', r41Pres(p, 'F')]], cel, 40), cel);
  const op = (on, t, s) => `<div style="display:flex;gap:10px;align-items:flex-start;padding:9px 11px;border-radius:10px;${on ? 'border:2px solid #FFB800;background:#FFF8E1' : `border:1px solid ${p.borda}`}"><span style="width:16px;height:16px;border-radius:8px;box-sizing:border-box;flex:none;margin-top:1px;border:${on ? '5px solid #0A2342' : `2px solid ${p.campoBorda}`}"></span><div style="line-height:1.35"><strong style="font-size:13.5px;color:${p.titulo}">${t}</strong><div style="font-size:12px;color:${p.suave}">${s}</div></div></div>`;
  const form = r32Car(p, 'O que a Secretaria Geral decide', '', r40Form(op(1, 'Trocar', 'ele deixa a cadeira hoje e outra pessoa entra'), op(0, 'Ele continua', 'as faltas voltam a zero; escreva o motivo'), r41Sel(p, 'Quem entra no lugar', 'Pb. Fábio Reis · 1º Suplente', { obrig: 1, icone: 'pessoa', dica: cel ? '' : 'O sistema sugere o 1º suplente. A Geral pode escolher outra pessoa.' }), r37Campo(p, 'Motivo', 'Três faltas seguidas sem avisar. Conversamos com ele em 26/02.', { obrig: 1, foco: 1, alto: cel ? 52 : 44 }), r21Ouro(p, 'Trocar na cadeira', 'check', cel ? 44 : 42)), cel);
  const vai = r28Vai(p, [['sino', 'O Dc. Jair e o Pb. Fábio recebem o aviso no celular.'], ['relogio', 'A troca fica guardada em “Quem já passou”, com o dia, o motivo e quem decidiu.'], ['pessoa', 'Os outros cargos do Dc. Jair na igreja não mudam.']], cel);
  if (cel) return r40Cel(p, 'Dc. Jair Torres', `<div style="font-size:12.5px;color:${p.suave}">Ética e Integridade · 5º Titular</div>${hist}${form}${r20Nota(p, 'Os dois recebem o aviso. Os outros cargos do Dc. Jair na igreja não mudam.')}`, 1);
  return r41Tela(p, 'Avisos de falta', `${r18Tit(p, 'Dc. Jair Torres', 'Conselho de Ética e Integridade · 5º Titular · na cadeira desde 10/08/2026', m8Linha(p, 'Voltar', 'voltar'))}${r17Dois(form, r18Col(hist, r32Car(p, 'O que acontece ao trocar', '', vai)), '1.1fr 1fr')}`, { trilha: ['Avisos de falta', 'Dc. Jair Torres'] });
}
function r41FaltJust(p, cel) {
  const av = r16aAviso(p, `<strong>Você faltou à reunião do Colégio de Dirigentes de 20/02/2027.</strong> Se teve um motivo, conte aqui${cel ? '.' : ': a falta justificada não entra na conta das 3.'}`, 'alerta');
  const mot = [['Saúde, sua ou de alguém da família', 1], ['Viagem de trabalho'], ['Trabalho na firma ou na empresa'], ['Luto'], ['Emergência na família'], ['Outro motivo']];
  const lista = `<div style="display:flex;flex-direction:column;border:1px solid ${p.borda};border-radius:10px;overflow:hidden">${mot.map((m, i) => `<div style="display:flex;align-items:center;gap:10px;height:${cel ? 40 : 38}px;padding:0 12px;font-size:13.5px;color:${p.titulo};${i ? `border-top:1px solid ${p.linha};` : ''}${m[1] ? 'background:#FFF8E1;font-weight:700;' : ''}"><span style="width:16px;height:16px;border-radius:8px;box-sizing:border-box;border:${m[1] ? '5px solid #0A2342' : `2px solid ${p.campoBorda}`}"></span>${m[0]}</div>`).join('')}</div>`;
  const form = r32Car(p, 'Por que você faltou', '', r40Form(lista, r37Campo(p, 'Conte em uma frase', 'Levei minha mãe ao hospital em Marabá', { obrig: 1, foco: 1 }), m8Linha(p, 'Juntar uma foto do papel (se tiver)', 'camera').replace('flex:none', 'justify-content:center'), r21Ouro(p, 'Mandar', 'check', 44)), cel);
  const nota = r20Nota(p, 'Trabalho na igreja no mesmo dia não justifica: a reunião do órgão vem primeiro. Quem aceita ou não é a Secretaria Geral.');
  const hist = r32Car(p, 'Minhas faltas seguidas', '', r41Linhas(p, [['', '20/02/2027', 'Colégio de Dirigentes', r41Pres(p, 'F')], ['', '16/01/2027', 'Colégio de Dirigentes', r41Pres(p, 'P')]], cel, 40), cel);
  if (cel) return r40Cel(p, 'Justificar a falta', `${av}${form}${nota}${hist}`, 1);
  return r41Tela(p, 'Colégio de Dirigentes', `${r18Tit(p, 'Justificar a falta', 'Colégio de Dirigentes · reunião de 20/02/2027', m8Linha(p, 'Voltar', 'voltar'))}${av}${r17Dois(form, r18Col(hist, nota), '1.1fr 1fr')}`, { meus: ['ag', 'cam', 'dir', 'cdc'], escopo: 'Os órgãos de que você é', usu: R41_DAVI, trilha: ['Colégio de Dirigentes', 'Justificar'] });
}
const r41Faltas = (p, k, d) => ({ lista: r41FaltLista, trocar: r41FaltTrocar, justificar: r41FaltJust }[k])(p, ehCel(d));
const PERFIS41_FALT = [['lista', 'Secretaria Geral · os avisos'], ['trocar', 'Secretaria Geral · decide a troca'], ['justificar', 'Pastor da Área 2 · justifica a falta dele']];

/* ---------------- 4. A ASSEMBLEIA GERAL: quem está em comunhão, a reunião e a votação ---------------- */
const R41_AG = { tit: 'Assembleia Geral', abas: [['Quem participa'], ['Reuniões', '1'], ['Votações', '2']], total: 3812 };
const R41_AREAS = [[702, 24, 7, 8], [611, 19, 6, 12], [548, 18, 6, 5], [497, 17, 5, 5], [463, 16, 5, 6], [421, 14, 5, 4], [356, 12, 4, 3], [296, 11, 3, 2]];
const R41_A2N = [118, 74, 52, 61, 48, 57, 43, 39, 36, 33, 27, 23], R41_A2S = [4, 2, 3, 1, 2, 1, 2, 1, 1, 1, 0, 1], R41_A2A = [1, 0, 2, 0, 1, 0, 0, 1, 0, 0, 1, 0];
function r41AgMold(p, k, aba, cel, dir, corpo, sub) {
  const u = { local: r41Pessoa('DL', 'Débora Lima', 'Secretaria · Vila Nova'), area: R41_DAVI }[k];
  if (cel) return r40Cel(p, 'Assembleia Geral', `${r37Pils(p, R41_AG.abas.map((a, i) => [a[0], '', i ? 1 : 1.35]), aba)}${corpo}`);
  return r41Tela(p, 'Assembleia Geral', `${r18Tit(p, 'Assembleia Geral', sub, dir)}${r37Abas(p, R41_AG.abas, aba, R40_COR)}${corpo}`, u ? { usu: u, meus: k === 'local' ? ['ag'] : ['ag', 'cam', 'dir', 'cdc'], escopo: k === 'local' ? 'Congregação Vila Nova' : 'Área 2 · 12 congregações', trilha: ['Assembleia Geral', aba] } : { trilha: ['Assembleia Geral', aba] });
}
const r41Sigilo = (p, cel) => r20Nota(p, cel ? 'O motivo de alguém estar sem comunhão não aparece aqui.' : 'Aqui só aparece se a pessoa está ou não em comunhão. O motivo é reservado: fica na ficha, só para quem cuida do caso.');
function r41AgGeral(p, cel) {
  const conta = r41Conta(p, [['3.894', 'em comunhão', R41_VERDE], ['131', 'sem comunhão', R41_VERM], ['41', cel ? 'falta conferir' : 'com a ficha a conferir'], ['3.812', 'podem votar']], cel);
  if (cel) return r41AgMold(p, 'geral', 'Quem participa', 1, '', `${conta}${r37Campo(p, '', 'Procurar uma pessoa', { icone: 'busca', vazio: 1 })}${r32Car(p, 'Por área', r28Mais(p, 'Sem comunhão ›'), r41Linhas(p, R41_AREAS.map((x, i) => ['', `Área ${i + 1}`, `${x[3]} congregações · ${x[1]} sem comunhão`, `<strong style="color:${p.titulo}">${x[0]}</strong>${r28Mais(p, '›')}`]), 1, 41), 1)}${r41Sigilo(p, 1)}`);
  const tab = r40Tab(p, 'minmax(0,1fr) 120px 110px 120px 110px 62px', ['Área', 'Congregações', 'Em comunhão', 'Sem comunhão', 'A conferir', ''], R41_AREAS.map((x, i) => [`Área ${i + 1}`, String(x[3]), r41N(x[0]), String(x[1]), String(x[2]), r28Mais(p, 'Abrir ›')]), -1, 39);
  return r41AgMold(p, 'geral', 'Quem participa', 0, `${m8Linha(p, 'Procurar pessoa', 'busca')}${r21Ouro(p, 'Marcar a Assembleia', 'calendario', 40)}`, `${conta}${tab}${r20Nota(p, '<strong>Podem votar 3.812:</strong> dos 3.894 em comunhão, 82 ainda não têm 90 dias de membro.')}${r41Sigilo(p)}`, `quem está em comunhão e quem não está, nas 45 congregações · ${R41_HOJE}`);
}
function r41AgArea(p, cel) {
  const conta = r41Conta(p, [['611', 'em comunhão', R41_VERDE], ['19', 'sem comunhão', R41_VERM], ['6', cel ? 'falta conferir' : 'com a ficha a conferir']], cel);
  if (cel) return r41AgMold(p, 'area', 'Quem participa', 1, '', `${conta}${r32Car(p, 'As 12 congregações da Área 2', '', r41Linhas(p, R35_A2.slice(0, 10).map((x, i) => ['', x[1], `${R41_A2S[i]} sem comunhão${R41_A2A[i] ? ` · ${R41_A2A[i]} a conferir` : ''}`, `<strong style="color:${p.titulo}">${R41_A2N[i]}</strong>${r28Mais(p, '›')}`]), 1, 41), 1)}${r28Mais(p, 'Ver as 12 ›')}${r41Sigilo(p, 1)}`);
  const tab = r40Tab(p, '44px minmax(0,1fr) minmax(0,1.1fr) 110px 120px 100px 62px', ['Nº', 'Congregação', 'Dirigente', 'Em comunhão', 'Sem comunhão', 'A conferir', ''], R35_A2.map((x, i) => [x[0], x[1], x[2] === 'sem dirigente' ? r18Etiq(p, 'sem dirigente', 'verm') : x[2], String(R41_A2N[i]), String(R41_A2S[i]), String(R41_A2A[i]), r28Mais(p, 'Abrir ›')]), -1, 34);
  return r41AgMold(p, 'area', 'Quem participa', 0, '', `${conta}${tab}${r41Sigilo(p)}`, `Área 2 · só as suas 12 congregações · ${R41_HOJE}`);
}
function r41AgLocal(p, cel) {
  const L = [['RA', 'Rute Alencar', 'membro desde 2011', 1], ['ML', 'Moisés Lira', 'membro desde 2004', 1], ['TB', 'Tânia Brito', 'membro desde 12/01/2027 · vota a partir de 12/04/2027', 2], ['CV', 'Célio Vasques', 'membro desde 2019', 0], ['PN', 'Priscila Neves', 'membro desde 2016', 1], ['OC', 'Otávio Castro', 'falta a data de admissão na ficha', 3], ['JB', 'Josefa Bento', 'membro desde 1998', 1]];
  const et = n => [r18Etiq(p, 'sem comunhão', 'verm'), r18Etiq(p, 'vota', 'verde'), r18Etiq(p, 'ainda não vota', 'ouro'), r18Etiq(p, 'a conferir', 'roxo')][n];
  const conta = r41Conta(p, [['118', 'em comunhão', R41_VERDE], ['4', 'sem comunhão', R41_VERM], ['1', 'a conferir']], cel);
  const pil = r37Pils(p, [['Todos', '123'], ['Em comunhão', cel ? '' : '118', 1.4], ['Sem comunhão', cel ? '' : '4', 1.4]], 'Todos');
  const lista = r32Car(p, 'As pessoas de Vila Nova', '', `${pil}${r41Linhas(p, L.map(x => [x[0], x[1], cel ? x[2].split(' · ')[0] : x[2], et(x[3])]), cel, cel ? 46 : 45)}`, cel);
  if (cel) return r41AgMold(p, 'local', 'Quem participa', 1, '', `${conta}${lista}${r41Sigilo(p, 1)}`);
  const lado = r18Col(conta, r16aAviso(p, '<strong>Falta 1 ficha.</strong> O Otávio Castro está sem a data de admissão. Sem ela, o sistema não sabe se ele já pode votar.', 'alerta'), r21Ouro(p, 'Completar a ficha do Otávio', 'lapis', 42), r41Sigilo(p));
  return r41AgMold(p, 'local', 'Quem participa', 0, m8Linha(p, 'Imprimir a lista', 'impressora'), r17Dois(lista, lado, '1.35fr 1fr'), `Vila Nova · quem participa da Assembleia · ${R41_HOJE}`);
}
function r41AgReuniao(p, cel) {
  const conta = r41Conta(p, [['2.312', 'chegaram', R41_VERDE], ['1.500', cel ? 'não vieram' : 'não vieram até agora'], ['1.907', 'a favor aprovam']], cel);
  const cheg = [[688, 455], [598, 402], [537, 317], [486, 281], [453, 262], [412, 238], [348, 197], [290, 160]];
  const barra = (x, i) => `<div style="display:grid;grid-template-columns:58px minmax(0,1fr) 84px;gap:10px;align-items:center;height:${cel ? 28 : 33}px;font-size:13px;color:${p.texto}"><span>Área ${i + 1}</span><span style="height:12px;border-radius:6px;background:${p.fundo};border:1px solid ${p.borda};overflow:hidden;display:flex"><span style="width:${Math.round(x[1] * 100 / x[0])}%;background:${R41_VERDE}"></span></span><span style="text-align:right"><strong style="color:${p.titulo}">${x[1]}</strong> de ${x[0]}</span></div>`;
  const cre = r32Car(p, 'Chegada, por área', '', cheg.map(barra).join(''), cel);
  const porta = r32Car(p, 'Na porta', r18Etiq(p, 'aberta', 'verde'), `${r37Campo(p, '', 'Nome, matrícula ou a carteirinha', { icone: 'qr', foco: 1, vazio: 1 })}${r41Linhas(p, [['PN', 'Priscila Neves', 'Vila Nova · chegou 14h52', r18Etiq(p, 'vota', 'verde')], ['TB', 'Tânia Brito', 'Vila Nova · menos de 90 dias', r18Etiq(p, 'só assiste', 'ouro')]].slice(0, 2), cel, 42)}`, cel);
  const pauta = r32Car(p, 'Resumo da pauta', cel ? '' : r28Mais(p, '+ Assunto'), r41PautaLin(p, [['As contas de 2026', 'v', 2180], ['O 4º Vice-Presidente: Ev. Davi Rocha', 'v', 1840], ['Notícias da Igreja', 'l']], 3812, cel), cel);
  if (cel) return r41AgMold(p, 'geral', 'Reuniões', 1, '', `<strong style="font-size:15px;color:${p.titulo};flex:none">28/02/2027, domingo, 15h · Sede</strong>${conta}${porta}${cre}${pauta}`);
  return r41AgMold(p, 'geral', 'Reuniões', 0, r41Cinza(p, 'Encerrar a reunião', 'check'), `${conta}${r17Dois(cre, r18Col(porta, pauta), '1fr 1.1fr')}${r20Nota(p, 'Para marcar uma Assembleia, a Geral escolhe o dia, o lugar e os assuntos. O sistema confere o prazo do aviso e chama cada membro pelo celular.')}`, 'Reunião de 28/02/2027, domingo, 15h · Sede');
}
function r41AgVoto(p, cel) {
  const V = [['As contas de 2026', 'Entradas, saídas e o que ficou no banco, já conferidos pelo Conselho Fiscal.', 2180, 41], ['O 4º Vice-Presidente: Ev. Davi Rocha', 'Escolha para a cadeira vaga desde 10/02/2027.', 1840, 312]];
  const card = v => { const ok = v[2] >= 1907; return r32Car(p, v[0], r41Result(p, 3812, v[2]), `${r40Texto(p, v[1], cel)}${r41Barra(p, 3812, v[2], v[3], cel)}<div style="font-size:${cel ? 13 : 14}px;line-height:1.4;color:${p.texto}"><strong style="color:${ok ? R41_VERDE : R41_VERM}">${ok ? 'Aprovada' : 'Não aprovada'}: ${r41N(v[2])} a favor.</strong> Podem votar 3.812: precisa de 1.907.</div>`, cel); };
  const nota = r16aAviso(p, `<strong>Veja a pergunta 1.</strong> Aqui a conta é sobre todos os que podem votar na Igreja, como o senhor decidiu para os órgãos. ${cel ? 'Se vierem só 1.500, nada se aprova.' : 'Se um dia vierem só 1.500 pessoas, nada se aprova, mesmo com todos a favor.'}`, 'alerta');
  if (cel) return r41AgMold(p, 'geral', 'Votações', 1, '', `${V.map(card).join('')}${nota}`);
  return r41AgMold(p, 'geral', 'Votações', 0, r21Ouro(p, 'Votação nova', 'mais', 40), `${r17Dois(card(V[0]), card(V[1]), '1fr 1fr')}${nota}${r20Nota(p, 'Cada um vota no próprio celular. Quem não tem celular vota na mesa, e quem está na mesa marca aqui.')}`, 'Reunião de 28/02/2027 · chegaram 2.312 dos 3.812 que podem votar');
}
const r41Assembleia = (p, k, d) => ({ geral: r41AgGeral, area: r41AgArea, local: r41AgLocal, reuniao: r41AgReuniao, votacao: r41AgVoto }[k])(p, ehCel(d));
const PERFIS41_AG = [['geral', 'Secretaria Geral · quem participa'], ['area', 'Pastor da Área 2 · quem participa'], ['local', 'Secretaria de Vila Nova · quem participa'], ['reuniao', 'Secretaria Geral · a reunião'], ['votacao', 'Secretaria Geral · as votações']];

/* ---------------- 5. O COLÉGIO DE DIRIGENTES: opina, não obriga ---------------- */
const R41_CDC = { tit: 'Colégio de Dirigentes', abas: [['Cadeiras', '48'], ['Reuniões', '2'], ['Opiniões', '3']] };
function r41CdcCad(p, cel) {
  const A = [['1', 'Pr. Osmar Leite', 7, 8], ['2', 'Pr. Davi Teixeira', 11, 12], ['3', 'Pr. Elton Dias', 4, 5], ['4', 'Pr. João da Silva', 5, 5], ['5', 'Pr. Natan Barros', 5, 6], ['6', 'Pr. Rubens Melo', 4, 4], ['7', 'Pr. Ivan Castro', 3, 3], ['8', 'Pr. Benedito Nunes', 1, 2]];
  const nota = r16aAviso(p, cel ? '<strong>A cadeira vem do cargo:</strong> os pastores de área e os dirigentes. As 5 sem dirigente aparecem como vaga.' : '<strong>A cadeira vem do cargo:</strong> os 8 pastores de área e os dirigentes das congregações. São 45 congregações, 5 sem dirigente: 40 mais 8, 48 pessoas. Quando a congregação ganha dirigente, ele já entra aqui.');
  const falta = (a, b) => (a < b ? r18Etiq(p, `${b - a} sem dirigente`, 'verm') : r18Etiq(p, 'completa', 'verde'));
  if (cel) return r41Orgao(p, 'cdc', 'Cadeiras', 1, '', `${nota}${r40Lista(p, A.map(x => [`Área ${x[0]} · ${x[1]}`, `${x[2]} dirigentes de ${x[3]} congregações`, `${x[2] < x[3] ? falta(x[2], x[3]) : ''}${r28Mais(p, '›')}`, '', 46]))}`, { x: R41_CDC });
  const tab = r40Tab(p, '90px minmax(0,1.3fr) minmax(0,1fr) 150px 66px', ['Área', 'Pastor da área', 'Dirigentes', 'Situação', ''], A.map(x => [`Área ${x[0]}`, x[1], `${x[2]} de ${x[3]}`, falta(x[2], x[3]), r28Mais(p, 'Abrir ›')]), -1, 41);
  return r41Orgao(p, 'cdc', 'Cadeiras', 0, r21Ouro(p, 'Abrir reunião', 'calendario', 40), `${nota}${tab}`, { x: R41_CDC, sub: '48 pessoas: os pastores de área e os dirigentes' });
}
function r41CdcOp(p, cel) {
  const card = r32Car(p, 'Começar o culto de ensino às 19h', r18Etiq(p, 'a favor', 'azul'), `${r40Texto(p, 'Hoje começa às 19h30. Muitos irmãos moram longe e voltam tarde.', cel)}<div style="display:flex;height:${cel ? 22 : 26}px;border-radius:7px;overflow:hidden;background:${R41_CINZA};margin-top:4px"><span style="width:60.4%;background:#1D4ED8"></span><span style="width:16.7%;background:#8A5A00"></span></div><div style="display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12.5px;color:${p.texto}"><span><strong style="color:#1D4ED8">29</strong> acham bom</span><span><strong style="color:#8A5A00">8</strong> não acham</span><span><strong>11</strong> não vieram</span></div>`, cel);
  const nota = r16aAviso(p, `<strong>O Colégio dá a opinião; ele não obriga.</strong> ${cel ? 'O assunto segue para a Câmara, que decide.' : 'O resultado vai junto com o assunto para a Câmara, que decide.'}`);
  const manda = r21Ouro(p, 'Mandar para a pauta da Câmara', 'seta', cel ? 44 : 42);
  const reu = r32Car(p, 'Reunião de 20/02/2027', r18Etiq(p, 'encerrada', 'azul'), `${r41Conta(p, [['37', 'presentes', R41_VERDE], ['6', 'justificaram'], ['5', 'faltaram', R41_VERM]], cel)}${cel ? '' : r41Linhas(p, [['AN', 'Pr. Abel Nogueira', 'Dirigente de Vila Nova', r41Pres(p, 'P')], ['DT', 'Pr. Davi Teixeira', 'Pastor da Área 2', r41Pres(p, 'F')], ['MP', 'Ev. Marcos Pinto', 'Dirigente de Cidade Jardim', r41Pres(p, 'J')]], 0, 42)}`, cel);
  const outras = r32Car(p, 'As outras opiniões', '', r41Linhas(p, [['', 'Uma visita da Secretaria Geral por mês em cada área', '16/01/2027 · 35 acham bom, 2 não', r18Etiq(p, 'a favor', 'azul')], ['', 'Juntar o congresso das crianças com o da Mocidade', '16/01/2027 · 9 acham bom, 28 não', r18Etiq(p, 'contra', 'ouro')]], cel, 46), cel);
  if (cel) return r41Orgao(p, 'cdc', 'Opiniões', 1, '', `${reu}${card}${nota}${manda}${outras}`, { x: R41_CDC });
  return r41Orgao(p, 'cdc', 'Opiniões', 0, m8Linha(p, 'Perguntar ao Colégio', 'mais'), r17Dois(r18Col(card, nota, manda), r18Col(reu, outras), '1fr 1fr'), { x: R41_CDC, sub: '48 pessoas · opina antes de a Câmara decidir' });
}
const r41Colegio = (p, k, d) => ({ cadeiras: r41CdcCad, opiniao: r41CdcOp }[k])(p, ehCel(d));
const PERFIS41_CDC = [['cadeiras', 'Secretaria Geral · as cadeiras'], ['opiniao', 'Secretaria Geral · a reunião e a opinião']];
