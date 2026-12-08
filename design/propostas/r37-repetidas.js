/* ---------------- 1. FICHAS REPETIDAS: PARECEM A MESMA PESSOA, OS NÚMEROS A CONFERIR, AS JUNÇÕES FEITAS E MARCAR (#109) ---------------- */
// A tela 11 aprovada ("Fichas repetidas": as duplas que parecem a mesma pessoa, com "Comparar") ganha o que só existia no
// servidor e foi construído numa página comprida no ramo v10-juntar-fichas (04/12): os números a conferir da importação, as
// junções feitas (desfazer: só a Secretaria Geral, em até 30 dias, se ninguém mexeu na ficha depois, com o motivo) e marcar
// duas fichas como repetidas. Aqui, em 4 abas, cada uma numa tela. As regras do construído: fica a matrícula mais antiga; o
// número que sobra vai para o próximo cadastro; fichas de áreas diferentes, só a Secretaria Geral junta; a importação abre um
// "número a conferir" em cada pessoa que ganhou número novo, e a carteirinha de papel fica parada até alguém conferir; ninguém
// confere a própria ficha; a credencial cancelada na junção continua cancelada. Hoje é 01/02/2027 (a importação foi em 30/12).
const R37_REP_HOJE = '01/02/2027';
const R37_AZUL = '#1D4ED8';
// as duplas: [a, b, motivo, quem junta: '' (quem vê) | 'area' | 'geral', níveis que veem]
const R37_DUPLAS = [
  [['AM', 'Ana Beatriz Moreira', '972101 · Vila Nova · 14/03/1990'], ['AM', 'ANA BEATRIZ MOREIRA', '972102 · Vila Nova · 14/03/1990'], 'mesmo nome e mesma data de nascimento', '', 'local area geral'],
  [['JR', 'Joana Ribeiro Lima', '972140 · Vila Nova · 12/05/1984'], ['JL', 'Joanna R. Lima', '972188 · Vila Nova · 21/05/1984'], 'marcada por Débora Lima em 28/01', '', 'local area geral'],
  [['JP', 'José Carlos Pinheiro', '972230 · Cidade Jardim · 02/08/1975'], ['JP', 'José Carlos Pinheiro', '972511 · Bela Vista · 02/08/1975'], 'mesmo nome e nascimento · duas congregações da Área 2', 'area', 'area geral'],
  [['RC', 'Raimundo Nonato Costa', '973045 · Monte Sião (Área 2) · 30/11/1962'], ['RC', 'Raimundo Nonato Costa', '978812 · Primavera (Área 5) · 30/11/1962'], 'mesmo nome e nascimento · áreas diferentes', 'geral', 'area geral'],
  [['FS', 'Francisca das Chagas Sousa', '976320 · Betel (Área 2) · 04/10/1958'], ['FS', 'Francisca C. Sousa', '979001 · Esperança (Área 11) · 04/10/1958'], 'mesmo nascimento, nome parecido · áreas diferentes', 'geral', 'geral']
];
const r37DupPes = (p, x, cel) => `<span style="display:flex;align-items:center;gap:9px;min-width:0;${cel ? '' : 'flex:1;'}">${r37Av(p, x[0], cel ? 28 : 32)}<span style="min-width:0;line-height:1.25"><span style="display:block;font-size:13.5px;font-weight:700;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[1]}</span><span style="display:block;font-size:11.5px;color:${p.suave};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums">${x[2]}</span></span></span>`;
// a ação de cada dupla, pelo nível de quem vê
function r37DupAcao(p, d, k) {
  if (d[3] === 'geral' && k !== 'geral') return r18Etiq(p, 'vai para a Secretaria Geral', 'roxo');
  return m8Ouro(p, 'Comparar', '', 38);
}
function r37DupLinha(p, d, k, i, cel) {
  if (cel) return `<div style="display:flex;flex-direction:column;gap:6px;padding:9px 0;${i ? `border-top:1px solid ${p.linha};` : ''}">${r37DupPes(p, d[0], 1)}${r37DupPes(p, d[1], 1)}<div style="display:flex;align-items:center;gap:8px"><span style="flex:1;min-width:0;font-size:11.5px;color:${p.suave};line-height:1.3">${d[2]}</span>${r37DupAcao(p, d, k).replace('height:38px', 'height:34px')}</div></div>`;
  return `<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 210px 196px;gap:12px;align-items:center;min-height:58px;padding:0 16px;${i ? `border-top:1px solid ${p.linha};` : ''}">${r37DupPes(p, d[0])}${r37DupPes(p, d[1])}<span style="font-size:12px;color:${p.suave};line-height:1.35">${d[2]}</span><span style="display:flex;justify-content:flex-end">${r37DupAcao(p, d, k)}</span></div>`;
}
// a linha de três andares: o nome, a matrícula e a congregação, e a nota que pode quebrar em duas linhas
const r37Linha3 = (p, av, tit, sub, nota, dir, o = {}) => `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;${o.i ? `border-top:1px solid ${p.linha};` : ''}${o.sel ? `background:${p.e ? '#3A2E0B' : '#FFF8E1'};box-shadow:inset 3px 0 0 #FFB800;margin:0 -14px;padding:8px 14px;` : ''}">${av}<div style="flex:1;min-width:0;line-height:1.3"><div style="font-size:13.5px;font-weight:600;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${tit}</div><div style="font-size:11.5px;color:${p.suave};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${sub}</div>${nota ? `<div style="font-size:12px;color:${p.texto};margin-top:1px">${nota}</div>` : ''}</div>${dir ? `<div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;flex:none">${dir}</div>` : ''}</div>`;
const r37Lista = (p, linhas, pe) => `<div style="background:${p.sup};border:1px solid ${p.borda};border-radius:14px;overflow:hidden;flex:none">${linhas}${pe ? `<div style="display:flex;align-items:center;min-height:36px;padding:0 16px;border-top:1px solid ${p.linha};font-size:12.5px;color:${p.suave}">${pe}</div>` : ''}</div>`;
// os números das abas, por nível
const R37_REP_N = { geral: [42, 186, 31], area: [9, 23, 6], local: [2, 3, 4] };
const r37RepAbas = (k, ativo) => { const n = R37_REP_N[k]; return [['Parecem a mesma pessoa', n[0]], ['Números a conferir', n[1]], ['Junções feitas', n[2]], ['Marcar duas fichas', '']]; };
const r37RepPils = (p, k, ativo) => { const n = R37_REP_N[k]; return r37Pils(p, [['Parecidas', n[0], 1.15], ['Números', n[1], 1.1], ['Junções', n[2], 1], ['Marcar', '', 0.85]], ativo); };
const R37_REP_SUB = { geral: 'Secretaria Geral · a igreja toda', area: 'Área 2 · 12 congregações', local: 'Congregação Vila Nova' };
// a tela do Membros com as abas
function r37RepTela(p, k, aba, conteudo, cel, celConteudo, usu) {
  const abaCel = { 'Parecem a mesma pessoa': 'Parecidas', 'Números a conferir': 'Números', 'Junções feitas': 'Junções', 'Marcar duas fichas': 'Marcar' }[aba];
  if (cel) return r27MbCel(p, 'Fichas repetidas', `${r37RepPils(p, k, abaCel)}${celConteudo}`);
  const tit = r18Tit(p, 'Fichas repetidas', `${R37_REP_SUB[k]} · a mesma pessoa em duas fichas: junte antes da assembleia geral · ${R37_REP_HOJE}`);
  return r29Mb(p, k, 'Fichas repetidas', `${tit}${r37Abas(p, r37RepAbas(k), aba, R37_AZUL)}${conteudo}`, ['Fichas repetidas'], usu);
}
const R37_REGRA_JUNTA = { geral: 'Fica sempre a matrícula mais antiga; o número que sobra vai para o próximo cadastro novo. Fichas de áreas diferentes, só a Secretaria Geral junta.', area: 'Fica sempre a matrícula mais antiga. Fichas de duas congregações da Área 2, a área junta; de áreas diferentes, vão para a Secretaria Geral.', local: 'Fica sempre a matrícula mais antiga. Aqui aparecem só as duplas de Vila Nova; as de outra congregação vão para a área.' };
// aba 1: parecem a mesma pessoa (a tela 11 aprovada)
function r37RepParecem(p, k, cel) {
  const L = R37_DUPLAS.filter(d => d[4].split(' ').includes(k));
  const pe = k === 'geral' ? '+ 37 duplas · as de áreas diferentes primeiro' : k === 'area' ? '+ 5 duplas da Área 2' : '';
  const filtros = k === 'local' ? '' : `<div style="display:flex;gap:8px;align-items:center;flex:none">${chipFiltro(p, 'Todas', true)}${chipFiltro(p, k === 'geral' ? 'Áreas diferentes' : 'Duas congregações')}${chipFiltro(p, 'Marcadas por alguém')}</div>`;
  if (cel) return r37RepTela(p, k, 'Parecem a mesma pessoa', '', 1, `${r37Lista(p, `<div style="padding:0 12px">${L.slice(0, k === 'local' ? 2 : 3).map((d, i) => r37DupLinha(p, d, k, i, 1)).join('')}</div>`, pe)}${r16aAviso(p, R37_REGRA_JUNTA[k].split('. ')[0] + '.')}`);
  return r37RepTela(p, k, 'Parecem a mesma pessoa', `${filtros}${r37Lista(p, L.slice(0, 5).map((d, i) => r37DupLinha(p, d, k, i)).join(''), pe)}${r16aAviso(p, R37_REGRA_JUNTA[k])}${r20Nota(p, '“Comparar” abre a tela aprovada de juntar: só o que é diferente, campo a campo, e o que fica de cada ficha. Ali também se diz “não são a mesma pessoa”, e a dupla sai da lista.')}`);
}
// aba 2: os números a conferir (a importação deu número novo)
const R37_NUMS = { local: [['PS', 'Paulo Henrique Souza', '972112 · Vila Nova', 'A matrícula 4521 veio repetida no arquivo do sistema pago: ganhou o número novo.'], ['RP', 'Raquel Antunes Prado', '972113 · Vila Nova', 'Veio sem matrícula do sistema pago: ganhou o número novo.'], ['DL', 'Débora Lima (você)', '972015 · Vila Nova', 'A matrícula 3310 veio repetida: outra pessoa da secretaria confere.', 1]],
  area: [['GT', 'Gilberto Teles', '972488 · Bela Vista', 'Veio sem matrícula do sistema pago.'], ['MS', 'Maria do Socorro Lima', '972602 · Monte Sião', 'A matrícula 1180 veio repetida.'], ['PS', 'Paulo Henrique Souza', '972112 · Vila Nova', 'A matrícula 4521 veio repetida.']],
  geral: [['AL', 'Antônia Lopes', '975010 · Sede', 'Veio sem matrícula do sistema pago.'], ['GT', 'Gilberto Teles', '972488 · Bela Vista', 'Veio sem matrícula do sistema pago.'], ['MS', 'Maria do Socorro Lima', '972602 · Monte Sião', 'A matrícula 1180 veio repetida.']] };
function r37NumLinha(p, x, i, sel, cel) {
  const acao = x[4] ? r18Etiq(p, 'outra pessoa confere', 'azul') : sel ? r18Etiq(p, 'conferindo', 'ouro') : m8Linha(p, 'Conferir', '').replace('height:40px', 'height:34px');
  return cel ? r28Pes(p, r37Av(p, x[0], 28), x[1], x[2], acao, { i, alt: 50, sel }) : r37Linha3(p, r37Av(p, x[0], 32), x[1], `${x[2]} · ${r18Etiq(p, 'carteirinha parada', 'ouro').replace('height:24px', 'height:18px').replace('font-size:12px', 'font-size:11px')}`, x[3], acao, { i, sel });
}
function r37RepNumeros(p, k, cel) {
  const L = R37_NUMS[k];
  const conferir = r32Car(p, 'Conferindo: Paulo Henrique Souza', r18Etiq(p, '972112', 'azul'), `${r31Fatos(p, [['Número novo', '972112 · fica com ele'], ['No sistema pago', '4521, que veio duas vezes'], ['A outra 4521', 'Rosa Souza · ganhou a 972118']], cel)}${r37Campo(p, 'O que foi conferido', 'Conferi com a carteirinha antiga dele: era a 4521. A outra 4521 é da Rosa, a irmã.', { obrig: 1, foco: 1, alto: cel ? 58 : 60 })}<div style="display:flex;gap:10px;align-items:center">${r21Ouro(p, 'Número conferido', 'check', cel ? 42 : 40).replace('justify-content:center', 'justify-content:center;flex:1')}${r28Mais(p, 'Desistir')}</div>${r20Nota(p, cel ? 'Conferido, a carteirinha de papel volta a sair. Fica registrado quem conferiu.' : 'Conferido, a pendência sai da ficha e a carteirinha de papel volta a sair. Fica registrado quem conferiu e o que escreveu. Ninguém confere a própria ficha.')}`, cel);
  if (cel) return r37RepTela(p, k, 'Números a conferir', '', 1, `${r37Lista(p, `<div style="padding:0 12px">${L.slice(0, 2).map((x, i) => r37NumLinha(p, x, i, i === 0, 1)).join('')}</div>`)}${conferir}`);
  const aviso = r16aAviso(p, '<strong>A importação deu número novo a quem veio sem matrícula ou com matrícula repetida.</strong> Confira cada um com a ficha ou a carteirinha de papel: até conferir, a carteirinha de papel dessa pessoa não sai.', 'alerta');
  const lista = r37Lista(p, `<div style="padding:0 14px">${L.map((x, i) => r37NumLinha(p, x, i, k === 'local' && i === 0)).join('')}</div>`, k === 'geral' ? '+ 183 · filtre pela área ou pela congregação' : k === 'area' ? '+ 20 nas congregações da Área 2' : '');
  if (k !== 'local') {
    const porCong = r32Car(p, k === 'geral' ? 'Onde estão os 186' : 'Onde estão os 23', '', `${r31Fatos(p, k === 'geral' ? [['Área 2', '23 · Vila Nova tem 3'], ['Área 5', '19'], ['Sede', '14'], ['As outras 8 áreas', '130']] : [['Vila Nova', '3'], ['Bela Vista', '6'], ['Monte Sião', '5'], ['As outras 9', '9']])}${r20Nota(p, 'Quem confere é a secretaria da congregação da pessoa; a área e a Geral também podem.')}`);
    return r37RepTela(p, k, 'Números a conferir', `${aviso}${r17Dois(lista, porCong, '1.75fr 1fr')}`);
  }
  return r37RepTela(p, k, 'Números a conferir', `${aviso}${r17Dois(lista, conferir, '1.3fr 1fr')}`);
}
// aba 3: as junções feitas (desfazer: só a Secretaria Geral, em até 30 dias, se ninguém mexeu depois, com o motivo)
const R37_JUNC = [['MC', 'Marta Silva Costa', 'a 972122 entrou na 972121 · Vila Nova', 'juntadas em 12/01 por Débora Lima · 6 registros passaram', 'pode', 'até 11/02 · faltam 10 dias'],
  ['SA', 'Sebastião Alves', 'a 972301 entrou na 972300 · Cidade Jardim', 'juntadas em 20/01 por Elias Prado · 3 registros passaram', 'mexeu', 'mexeram na ficha em 25/01'],
  ['LF', 'Lídia Gomes Ferreira', 'a 972132 entrou na 972131 · Vila Nova', 'juntadas em 15/01 · desfeita em 27/01 pela Secretaria Geral', 'desfeita', 'eram mãe e filha com o mesmo nome'],
  ['AF', 'Antônio Ferreira', 'a 972410 entrou na 972400 · Bela Vista', 'juntadas em 30/12 pela importação · 9 registros passaram', 'prazo', 'passou dos 30 dias em 29/01']];
function r37JuncDir(p, x, k, sel) {
  if (x[4] === 'desfeita') return r18Etiq(p, 'desfeita em 27/01', 'roxo');
  if (k !== 'geral') return r18Etiq(p, x[4] === 'pode' ? 'até 11/02' : x[4] === 'mexeu' ? 'não dá mais' : 'passou do prazo', x[4] === 'pode' ? 'azul' : 'verm');
  if (x[4] === 'pode') return sel ? r18Etiq(p, 'desfazendo', 'ouro') : r37Verm(p, 'Desfazer', '', 34);
  return r18Etiq(p, x[4] === 'mexeu' ? 'não dá: mexeram depois' : 'passou dos 30 dias', 'verm');
}
const r37JuncLinha = (p, x, k, i, sel, cel) => (cel ? r28Pes(p, r37Av(p, x[0], 28), x[1], x[2], r37JuncDir(p, x, k, sel), { i, alt: 50, sel }) : r37Linha3(p, r37Av(p, x[0], 32), x[1], x[2], `${x[3]}${x[4] !== 'desfeita' ? ` · <span style="color:${x[4] === 'pode' ? p.texto : m8Verm(p)}">${x[5]}</span>` : ` · motivo: ${x[5]}`}`, r37JuncDir(p, x, k, sel), { i, sel }));
function r37RepJuncoes(p, k, cel) {
  const L = k === 'local' ? R37_JUNC.filter(x => x[2].includes('Vila Nova')) : R37_JUNC;
  const geral = k === 'geral';
  const desf = r32Car(p, cel ? 'Desfazer: Marta Silva Costa' : 'Desfazer a junção de Marta Silva Costa', r18Etiq(p, 'até 11/02', 'azul'), `${r28Vai(p, [['pessoas', 'As duas fichas voltam como eram: a 972121 e a 972122.'], ['transferir', 'Os 6 registros que passaram voltam para a 972122.'], ['cartao', 'A credencial cancelada na junção continua cancelada.']], cel)}${r37Campo(p, 'O motivo', 'Não era a mesma pessoa: são primas com o mesmo nome. A secretaria de Vila Nova confirmou.', { obrig: 1, foco: 1, alto: cel ? 58 : 56 })}<div style="display:flex;gap:10px;align-items:center">${r37Verm(p, 'Desfazer a junção', 'voltar', cel ? 42 : 40).replace('justify-content:center', 'justify-content:center;flex:1')}${r28Mais(p, 'Desistir')}</div>`, cel);
  const regra = r32Car(p, 'Quem desfaz uma junção', '', `<div style="font-size:12.5px;line-height:1.45;color:${p.texto}">Só a Secretaria Geral, em até 30 dias, e só se ninguém mexeu nas fichas depois. O motivo fica registrado.</div>${r20Nota(p, k === 'local' ? 'Juntou por engano? Peça à Secretaria Geral: ela desfaz em até 30 dias.' : 'A área vê as junções das congregações dela; quem desfaz é a Geral.')}`, cel);
  if (cel) return r37RepTela(p, k, 'Junções feitas', '', 1, `${r37Lista(p, `<div style="padding:0 12px">${L.slice(0, geral ? 2 : 3).map((x, i) => r37JuncLinha(p, x, k, i, geral && i === 0, 1)).join('')}</div>`)}${geral ? desf : regra}`);
  const lista = r37Lista(p, `<div style="padding:0 14px">${L.map((x, i) => r37JuncLinha(p, x, k, i, geral && i === 0)).join('')}</div>`, geral ? '+ 27 junções · as mais novas primeiro' : '');
  return r37RepTela(p, k, 'Junções feitas', r17Dois(lista, geral ? desf : regra, geral ? '1.35fr 1fr' : '1.6fr 1fr'));
}
// aba 4: marcar duas fichas como repetidas (o nome escrito diferente ou o nascimento errado)
function r37RepMarcar(p, k, cel) {
  const ficha = (x) => `<div style="display:flex;align-items:center;gap:9px;padding:7px 10px;border-radius:10px;background:${p.fundo};border:1px solid ${p.borda}">${r37Av(p, x[0], 28)}<span style="flex:1;min-width:0;line-height:1.25"><span style="display:block;font-size:13px;font-weight:700;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[1]}</span><span style="display:block;font-size:11.5px;color:${p.suave};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[2]}</span></span>${ic('check', R37_AZUL, 16, 2.4)}</div>`;
  const a = ['WS', 'Valdirene Souza Melo', 'Vila Nova · nascida em 03/09/1979'], b = ['VM', 'Waldirene S. Melo', 'Vila Nova · nascida em 03/09/1997'];
  const form = r32Car(p, 'As duas fichas', '', `${r20Nota(p, 'A mesma pessoa com o nome escrito diferente ou o nascimento errado não aparece sozinha na lista: marque as duas matrículas.')}<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${r37Campo(p, 'Matrícula', '972157', { obrig: 1 })}${r37Campo(p, 'Outra matrícula', '972166', { obrig: 1, foco: 1 })}</div>${ficha(a)}${ficha(b)}${r37Campo(p, 'Por quê', 'Mesmo endereço e mesma mãe; o ano do nascimento foi trocado.', { nota: 'se quiser' })}${r21Ouro(p, 'Marcar como repetidas', 'pessoas', cel ? 42 : 40)}`, cel);
  if (cel) return r37RepTela(p, k, 'Marcar duas fichas', '', 1, form);
  const vai = r32Car(p, 'O que acontece', '', r28Vai(p, [['pessoas', 'A dupla entra em “Parecem a mesma pessoa”, marcada por você.'], ['alerta', 'As duas fichas ficam com o aviso até alguém juntar ou dizer que não são a mesma pessoa.'], ['igreja', k === 'local' ? 'As duas são de Vila Nova: você mesma pode juntar depois, em “Comparar”.' : 'Quem junta segue a regra de sempre: a congregação, a área ou, de áreas diferentes, a Secretaria Geral.']]));
  return r37RepTela(p, k, 'Marcar duas fichas', r17Dois(form, r18Col(vai, r20Nota(p, 'Só se marcam fichas que você vê. Marcar não junta nada: só põe a dupla na lista.')), '1.2fr 1fr'));
}
const R37_USU_REP = { geral: { ini: 'EM', nome: 'Ester Moraes', papel: 'Secretaria Geral' } };
function r37Repetidas(p, k, d) {
  const cel = ehCel(d);
  const nivel = k === 'desfazer' ? 'geral' : k;
  // a Geral do Membros é a Ester (como na 36), para o João da Silva não aparecer em dois papéis
  const troca = h => (nivel === 'geral' ? h.split('>João da Silva<').join('>Ester Moraes<').split('>JS<').join('>EM<') : h);
  if (k === 'desfazer') return troca(r37RepJuncoes(p, 'geral', cel));
  if (k === 'marcar') return r37RepMarcar(p, 'local', cel);
  if (k === 'local') return r37RepNumeros(p, 'local', cel);
  if (k === 'juncoes') return r37RepJuncoes(p, 'local', cel);
  if (k === 'area') return r37RepParecem(p, 'area', cel);
  return troca(r37RepParecem(p, 'geral', cel));
}
const PERFIS37_REP = [['geral', 'Secretaria Geral · parecem a mesma pessoa'], ['area', 'Secretaria da Área 2 · as da área'], ['local', 'Secretaria de Vila Nova · conferir um número'], ['desfazer', 'Secretaria Geral · desfazer uma junção'], ['juncoes', 'Secretaria de Vila Nova · as junções feitas'], ['marcar', 'Secretaria de Vila Nova · marcar duas fichas']];
