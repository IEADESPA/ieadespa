/* ================= RODADA 38: AS DESPESAS DA CONGREGAÇÃO (Financeiro, 2ª leva, issue #137; 18/12/2026) ================= */
// O cadastro da despesa e o aceitar e pagar da Geral nunca tiveram desenho (o levantamento do construtor, 10/12/2026). As regras, só as
// decididas por ele:
//  - 10/12: quem diz se a despesa é FIXA (sai antes do 60/40, como o aluguel) ou COMUM (sai do saldo da congregação na Geral) é a
//    Tesouraria Geral, ao aceitar; a congregação só cadastra. A conta com o extrato e os bens ficam para depois do lançamento.
//  - 18/12: (1) os dois jeitos valem: a congregação paga e a Geral repõe, ou a Geral paga; nos dois, o dinheiro é o da congregação.
//    Exemplo dele: conta de luz de R$ 180,00 com R$ 150,00 no caixa da congregação: a despesa sai do CAIXA da congregação na
//    Geral (o saldo dos comprovantes, antes do repasse); com algum saldo, paga-se a conta inteira e o caixa fica em -R$ 30,00, a
//    recompor com qualquer entrada (contribuição extra ou o que entrar no mês seguinte). Caixa zerado: não se paga. (2) a nota pode vir
//    depois, até o fechamento; sem ela, "falta a nota" na lista do contador. (3) os tipos: uma lista da Tesouraria Geral, pela tela; a
//    congregação escolhe um e escreve o detalhe. (4) cadastram: o dirigente, o tesoureiro local e a secretaria local; a área também, em
//    nome de uma congregação dela.
//  - antes (registro da fase 10, 19/11; memória, 21/11): a Geral aceita e paga, e o Presidente decide só acima de um valor-parâmetro,
//    que é dele, pela tela.
//  - aprovado antes: o prazo das despesas é o dia 5 do mês seguinte; depois cai no outro mês, com advertência (r27); o Conselho
//    Fiscal confere cada nota (r28); a congregação vê o que falta no ano em "Para o contador" (r21); o caixa na Geral é um extrato (r26).
// 18/12, as 4 respostas do ajuste: o caixa (acima); fecha o mês com advertência sem a nota; a despesa de todo mês repete até tirarem
// a repetição, nascendo no mês seguinte com o último valor, para conferir o valor e anexar a nota.
// O exemplo: fevereiro de 2027. Hoje é terça, 09/02/2027 (o cadastro e a fila da Geral) e terça, 16/02/2027 (o acompanhar).
const R38_HOJE = 'terça, 09/02/2027', R38_DEPOIS = 'terça, 16/02/2027', R38_LIMITE = 2000;
// quem está vendo, além dos de sempre (Rute Santos, a tesoureira de Vila Nova; Marcos Paiva, a Área 2; João da Silva, a Geral)
NIV13.dirig = { usuario: { ini: 'AN', nome: 'Pr. Abel Nogueira', papel: 'Dirigente · Vila Nova' }, escopo: 'Congregação Vila Nova' };
NIV13.secl = { usuario: { ini: 'DL', nome: 'Débora Lima', papel: 'Secretaria · Vila Nova' }, escopo: 'Congregação Vila Nova' };
NIV13.pres = { usuario: { ini: 'SA', nome: 'Pr. Samuel Araújo', papel: 'Presidente' }, escopo: 'Presidente · a Igreja toda' };
VE13.dirig = VE13.local; VE13.secl = VE13.local;
VE13.pres = ['Saídas', 'Parâmetros', 'Relatório do mês', 'Visão geral', 'Situação do tesouro'];
// o menu: o "Saldo na Geral" construído passa a se chamar "Caixa da congregação" (Contas e bancos) e "Tipos de entrada e saída" (Regras e cadastros)
if (!FIN13.tarefa[1][1].includes('Caixa da congregação')) FIN13.tarefa[1][1].push('Caixa da congregação');
if (!FIN13.tarefa[6][1].includes('Tipos de entrada e saída')) FIN13.tarefa[6][1].splice(1, 0, 'Tipos de entrada e saída');
['local', 'area'].forEach(k => ['Caixa da congregação'].forEach(x => { if (!VE13[k].includes(x)) VE13[k].push(x); }));
Object.assign(ICO13, { 'Caixa da congregação': 'banco', 'Tipos de entrada e saída': 'planilha', 'Parâmetros': 'engrenagem' });

/* ---------------- as peças da 38 ---------------- */
const r38Cor = (p, tom) => R17_TONS[tom][p.e ? 3 : 1];
// a situação da despesa
const R38_SIT = { espera: ['esperando a Geral', 'ouro'], pres: ['no Presidente', 'roxo'], pagar: ['aceita · a Geral paga', 'azul'], repor: ['aceita · a Geral repõe', 'azul'], paga: ['paga pela Geral', 'verde'], reposta: ['reposta', 'verde'], nao: ['não aceita', 'verm'], nasceu: ['confira e mande', 'ouro'] };
const r38Sit = (p, s) => r18Etiq(p, R38_SIT[s][0], R38_SIT[s][1]);
const r38Falta = (p, t = 'falta a nota') => r18Etiq(p, `${ic('camera', r38Cor(p, 'verm'), 12, 2.4)}${t}`, 'verm');
// fixa ou comum: a marca que a Geral põe ao aceitar
const r38Jeito = (p, j) => `<span style="display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:6px;border:1px solid ${p.campoBorda};font-size:11.5px;font-weight:700;color:${p.titulo};white-space:nowrap;flex:none">${j}</span>`;
// o dinheiro com o sinal de menos à frente (o caixa negativo: −R$ 30,00)
const r38Neg = v => v < 0 ? `−${r18R(-v)}` : r18R(v);
const r38Val = (p, v, cor, fs = 13.5) => `<span style="font-size:${fs}px;font-weight:700;color:${cor || (v < 0 ? m8Verm(p) : p.titulo)};font-variant-numeric:tabular-nums;white-space:nowrap">${r38Neg(v)}</span>`;
// o rótulo de um campo que não é caixa de texto (a escolha, a foto)
const r38Rot = (p, t, obrig, nota) => `<span style="font-size:12.5px;font-weight:600;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${t}${obrig ? `<span style="color:${m8Verm(p)}">*</span>` : ''}${nota ? `<span style="font-weight:400;color:${p.suave}"> · ${nota}</span>` : ''}</span>`;
// a escolha entre cartões (a bolinha): [título, explicação, escolhido]
const r38Escolha = (p, L, cel) => `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${L.map(x => `<div style="display:flex;align-items:flex-start;gap:9px;padding:${cel ? '7px 10px' : '8px 11px'};border-radius:10px;box-sizing:border-box;border:${x[2] ? '2px solid #FFB800' : `1px solid ${p.campoBorda}`};background:${x[2] ? (p.e ? '#3A2E0B' : '#FFF8E1') : p.campo};min-width:0"><span style="width:18px;height:18px;border-radius:9px;flex:none;margin-top:1px;box-sizing:border-box;${x[2] ? 'border:5px solid #0A2342;background:#FFFFFF' : `border:1.5px solid ${p.campoBorda};background:${p.sup}`}"></span><div style="flex:1;min-width:0;line-height:1.3"><div style="font-size:13.5px;font-weight:700;color:${p.titulo}">${x[0]}</div>${cel ? '' : `<div style="font-size:11.5px;color:${p.suave}">${x[1]}</div>`}</div></div>`).join('')}</div>`;
const r38Campo2 = (rotulo, corpo, gap = 5) => `<div style="display:flex;flex-direction:column;gap:${gap}px;min-width:0">${rotulo}${corpo}</div>`;
// um botão de linha pequeno (a foto, o arquivo)
const r38Bt = (p, t, ico, o = {}) => `<span style="height:${o.alt || 38}px;padding:0 12px;border-radius:10px;border:1px solid ${p.campoBorda};background:${p.sup};color:${p.titulo};display:flex;align-items:center;justify-content:center;gap:7px;font-size:13px;font-weight:600;white-space:nowrap;${o.flex ? 'flex:1;min-width:0;' : 'flex:none;'}">${ico ? ic(ico, p.icone, 16, 2) : ''}${t}</span>`;
// o arquivo anexado: [nome, o que é]
const r38Arq = (p, a, o = {}) => `<div style="display:flex;align-items:center;gap:10px;padding:5px 10px 5px 5px;border-radius:10px;border:1px solid ${p.campoBorda};background:${p.campo};min-width:0"><span style="width:${o.cel ? 34 : 38}px;height:${o.cel ? 34 : 38}px;border-radius:7px;flex:none;background:${p.e ? '#1E3A6E' : '#E3ECFD'};display:flex;align-items:center;justify-content:center">${ic(o.ico || 'doc', r38Cor(p, 'azul'), 18, 2)}</span><div style="flex:1;min-width:0;line-height:1.3"><div style="font-size:13px;font-weight:600;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${a[0]}</div><div style="font-size:11.5px;color:${p.suave};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${a[1]}</div></div>${o.dir === undefined ? `<span style="font-size:12.5px;font-weight:700;color:${p.link};flex:none">Trocar</span>` : o.dir}</div>`;
// a nota ou o boleto: com a foto, ou os botões para tirar a foto e o aviso de que pode vir depois
function r38Foto(p, arq, o = {}) {
  const rot = r38Rot(p, o.rot || 'A nota ou o boleto', 0, o.nota === undefined ? 'a foto; pode mandar depois' : o.nota);
  if (arq) return r38Campo2(rot, r38Arq(p, arq, { cel: o.cel }), 4);
  return r38Campo2(rot, `<div style="display:flex;gap:8px">${r38Bt(p, 'Tirar a foto', 'camera', { flex: 1 })}${r38Bt(p, 'Escolher o arquivo', 'clipe', { flex: 1 })}</div>${o.aviso || ''}`, 4);
}
// uma linha de conta (rótulo à esquerda, valor à direita); tipo: 'menos', 'soma', 'falta'
const r38Lin = (p, rot, v, tipo, o = {}) => `<div style="display:flex;align-items:center;gap:10px;min-height:${o.alt || 30}px;${o.i ? `border-top:${tipo === 'soma' ? 1.5 : 1}px solid ${tipo === 'soma' ? p.borda : p.linha};` : ''}"><span style="flex:1;min-width:0;font-size:${o.fs || 13}px;line-height:1.3;font-weight:${tipo === 'soma' || tipo === 'falta' ? 700 : 500};color:${tipo === 'falta' ? m8Verm(p) : p.titulo}">${rot}</span>${typeof v === 'number' ? `<span style="font-size:${o.fs || 13}px;font-weight:${tipo === 'soma' || tipo === 'falta' ? 800 : 600};color:${tipo === 'falta' ? m8Verm(p) : p.titulo};font-variant-numeric:tabular-nums;white-space:nowrap">${tipo === 'menos' ? '− ' : ''}${r38Neg(v)}</span>` : v}</div>`;
// a caixa de destaque (vermelha: falta dinheiro; verde: cobre)
const r38Caixa = (p, tom, html, ico) => `<div style="display:flex;gap:10px;align-items:flex-start;padding:9px 12px;border-radius:12px;background:${p.e ? R17_TONS[tom][2] : R17_TONS[tom][0]};font-size:12.5px;line-height:1.45;color:${p.texto}">${ic(ico || (tom === 'verm' ? 'alerta' : 'check'), r38Cor(p, tom), 17, 2.2)}<div style="flex:1;min-width:0">${html}</div></div>`;
// a lista de despesas: cada uma [ícone, título, subtítulo, à direita]
const r38Lista = (p, L, o = {}) => L.map((x, i) => r28Pes(p, r32Ic(p, x[0], x[4]), x[1], x[2], x[3], { i, alt: o.alt || 50, sel: o.sel === i })).join('');
const R38_ICO = { Luz: 'sol', Água: 'recibo', Aluguel: 'casa', Limpeza: 'bandeja', Manutenção: 'obra', Gás: 'recibo', 'Internet e telefone': 'celular', 'Material de escritório': 'doc', 'Som e instrumentos': 'megafone', Outras: 'pasta' };
const r38Ic = t => R38_ICO[t] || 'recibo';
// o caminho em pé: [o passo, o detalhe, 'ok' | 'agora' | 'depois']
const r38Passos = (p, L) => `<div style="display:flex;flex-direction:column">${L.map((x, i) => `<div style="display:flex;align-items:center;gap:10px;min-height:34px;${i ? `border-top:1px solid ${p.linha};` : ''}">${r27Bola(p, i + 1, x[2], 22)}<span style="flex:1;min-width:0;font-size:13px;font-weight:${x[2] === 'agora' ? 700 : 600};color:${p.titulo}">${x[0]}</span><span style="font-size:12px;color:${p.suave};white-space:nowrap">${x[1]}</span></div>`).join('')}</div>`;

/* ---------------- 1. CADASTRAR A DESPESA (a congregação: o dirigente, a tesouraria e a secretaria; a área, em nome de uma congregação) ---------------- */
// cada perfil: quem cadastra, o que, quem paga, a nota e o que o quadro "Como fica" mostra
const R38_CAD = {
  local: { k: 'local', quem: 'Rute Santos, tesoureira', cong: 'Vila Nova', tipo: 'Luz', det: 'conta de janeiro', valor: 180, paga: 'geral', data: '15/02/2027', arq: ['boleto-luz-janeiro.jpg', 'a foto do boleto · 1,2 MB'], saldo: 150, rep: 1 },
  pagou: { k: 'dirig', quem: 'Pr. Abel Nogueira, dirigente', cong: 'Vila Nova', tipo: 'Limpeza', det: 'produtos de limpeza', valor: 50, paga: 'pagou', data: '08/02/2027', arq: null, saldo: 150, rep: 0 },
  area: { k: 'area', quem: 'Marcos Paiva, tesouraria da Área 2', cong: 'Monte Sião', tipo: 'Aluguel', det: 'salão de fevereiro', valor: 900, paga: 'geral', data: '10/02/2027', arq: ['recibo-aluguel-fevereiro.pdf', 'o recibo do dono do salão · 240 KB'], saldo: 2310, rep: 1 },
  prazo: { k: 'secl', quem: 'Débora Lima, secretaria', cong: 'Vila Nova', tipo: 'Manutenção', det: 'conserto da fechadura', valor: 85, paga: 'pagou', data: '28/01/2027', arq: ['nota-chaveiro-2801.jpg', 'a foto da nota · 900 KB'], saldo: 150, rep: 0 }
};
// a marca "repete todo mês": a do mês seguinte nasce sozinha com o último valor, para conferir o valor e anexar a nota
const r38Repete = (p, on, cel) => `<div style="display:flex;align-items:center;gap:10px;padding:${cel ? '6px 10px' : '7px 11px'};border-radius:10px;border:1px solid ${on ? '#0F766E' : p.campoBorda};background:${p.campo}">${r38Chave(p, on)}<div style="flex:1;min-width:0;line-height:1.3"><div style="font-size:13.5px;font-weight:700;color:${p.titulo}">Repete todo mês${cel && on ? `<span style="font-weight:400;font-size:12px;color:${p.suave}"> · nasce em 01/03</span>` : ''}</div>${cel ? '' : `<div style="font-size:11.5px;color:${p.suave}">${on ? 'em 01/03 nasce de novo com este valor, para você conferir o valor e mandar a nota' : 'para o aluguel, a luz, a internet'}</div>`}</div></div>`;
function r38CadForm(p, c, cel, kp) {
  const pagou = c.paga === 'pagou';
  const cong = kp === 'area' ? r37Campo(p, 'Congregação', `${c.cong} · nº 14`, { obrig: 1, icone: 'igreja', dir: ic('setaBaixo', p.suave, 15, 2.2), dica: cel ? '' : 'só as 12 congregações da Área 2' }) : '';
  const tipo = r37Campo(p, 'Tipo', c.tipo, { obrig: 1, dir: ic('setaBaixo', p.suave, 15, 2.2), nota: cel ? '' : 'a lista da Tesouraria Geral' });
  const det = r37Campo(p, 'O detalhe', c.det, { obrig: 1, foco: kp === 'local' });
  const valor = r37Campo(p, 'Valor', r18R(c.valor), { obrig: 1 });
  const data = r37Campo(p, pagou ? 'Pago em' : 'Vence em', c.data, { obrig: 1, icone: 'calendario', erro: kp === 'prazo' ? (cel ? 'de janeiro: cai em fevereiro' : 'despesa de janeiro depois do dia 5: cai em fevereiro, com advertência') : '' });
  const quem = r38Campo2(r38Rot(p, 'Quem paga', 1), r38Escolha(p, [['A Geral vai pagar', 'mande o boleto: a Geral paga, do caixa da congregação', !pagou], [`${c.cong} já pagou`, 'a Geral repõe, do caixa da congregação', pagou]], cel));
  const avisoNota = c.arq ? '' : `<span style="display:flex;align-items:center;gap:6px;font-size:12px;color:${r38Cor(p, 'ouro')}">${ic('relogio', r38Cor(p, 'ouro'), 13, 2.2)}Sem a nota, fica “falta a nota” até ela chegar. O prazo é o fechamento do mês.</span>`;
  const foto = r38Foto(p, c.arq, { cel, rot: pagou ? 'A nota ou o recibo' : 'O boleto ou a nota', aviso: avisoNota });
  const rep = r38Repete(p, c.rep, cel);
  const bts = `<div style="display:flex;gap:10px">${r21Ouro(p, 'Mandar à Tesouraria Geral', 'check', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1.6')}${cel ? '' : r21Linha(p, 'Cancelar', 'fechar').replace('justify-content:center', 'justify-content:center;flex:1')}</div>`;
  if (cel) return `${cong}<div style="display:grid;grid-template-columns:1fr 1.25fr;gap:8px">${tipo}${det}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${valor}${data}</div>${quem}${rep}${foto}${bts}`;
  return r32Car(p, kp === 'area' ? 'Despesa nova, em nome de uma congregação' : `Despesa nova de ${c.cong}`, r18Etiq(p, `cadastra: ${c.quem.split(',')[0]}`, 'azul'), `<div style="display:flex;flex-direction:column;gap:10px">${cong}<div style="display:grid;grid-template-columns:1fr 1.5fr;gap:10px">${tipo}${det}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${valor}${data}</div>${quem}${rep}${foto}${bts}</div>`);
}
// "Como fica": o que acontece com o caixa da congregação (o saldo dos comprovantes na Geral, antes do repasse)
function r38ComoFica(p, c, cel, kp) {
  const pagou = c.paga === 'pagou', falta = Math.max(0, c.valor - c.saldo);
  const contas = `${r38Lin(p, `O caixa de ${c.cong} hoje`, c.saldo)}${r38Lin(p, 'Esta despesa', c.valor, 'menos', { i: 1 })}${r38Lin(p, falta ? 'O caixa fica em (a recompor)' : 'O caixa fica em', c.saldo - c.valor, falta ? 'falta' : 'soma', { i: 1 })}`;
  const comum = falta
    ? r38Caixa(p, 'ouro', cel ? `<strong>O caixa não cobre tudo, mas tem saldo:</strong> a Geral ${pagou ? 'repõe' : 'paga'} os ${r18R(c.valor)} inteiros. Os ${r18R(falta)} se recompõem com o que entrar.` : `<strong>Se a Geral aceitar como comum, o caixa não cobre tudo, mas tem saldo.</strong> A Geral ${pagou ? 'repõe' : 'paga'} os ${r18R(c.valor)} inteiros e o caixa fica em ${r38Neg(-falta)}, a recompor com o que entrar no caixa: uma contribuição extra ou as entradas do mês seguinte.`, 'alerta')
    : r38Caixa(p, 'verde', `<strong>Se a Geral aceitar como comum, o caixa cobre.</strong> ${pagou ? `A Geral repõe ${r18R(c.valor)} a ${c.cong}.` : `A Geral paga e ${r18R(c.valor)} saem do caixa de ${c.cong}.`}`);
  const fixa = `<div style="font-size:12.5px;line-height:1.45;color:${p.texto}"><strong style="color:${p.titulo}">Se a Geral aceitar como fixa</strong> (como o aluguel): sai do relatório do mês, antes da parte da Geral, e não do caixa.</div>`;
  const quem = `<div style="font-size:12px;line-height:1.45;color:${p.suave}">Com o caixa zerado, a Geral não paga nem repõe: a despesa espera entrar dinheiro. Quem marca fixa ou comum é a Tesouraria Geral, ao aceitar; acima de ${r18R(R38_LIMITE)}, decide o Presidente.</div>`;
  if (cel) return r32Car(p, 'Como fica', '', `${r38Lin(p, `O caixa: ${r18R(c.saldo)} → `, c.saldo - c.valor, falta ? 'falta' : 'soma')}${comum}`, 1);
  const prazo = kp === 'prazo'
    ? r16aAviso(p, '<strong>Despesa de janeiro cadastrada em 09/02, depois do dia 5.</strong> Ela entra em fevereiro, com advertência, como aprovado na rodada 27. O Conselho Fiscal vê a advertência.', 'alerta')
    : `<div style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:${p.texto}">${ic('calendario', p.icone, 15, 2)}<span>O prazo: até o <strong style="color:${p.titulo}">dia 5</strong> do mês seguinte (rodada 27).</span></div>`;
  const passos = [['Cadastrada', 'hoje', 'agora'], ['A Tesouraria Geral aceita', 'e marca fixa ou comum', 'depois'], [pagou ? 'A Geral repõe' : 'A Geral paga', `do caixa de ${c.cong}`, 'depois'], ['A nota', c.arq ? 'já mandada' : 'até o fechamento do mês', c.arq ? 'ok' : 'depois']];
  if (c.rep) passos.push(['Em 01/03, de novo', `com ${r18R(c.valor)}: conferir`, 'depois']);
  return r18Col(r32Car(p, 'Como fica', '', `${contas}${comum}${fixa}${quem}`), r32Car(p, 'O caminho', '', r38Passos(p, passos)), prazo);
}
function r38Cadastro(p, kp, d) {
  const cel = ehCel(d), c = R38_CAD[kp];
  if (cel) return r20Cel(p, c.k, 'Despesa nova', `${kp === 'prazo' ? r16aAviso(p, 'De janeiro, depois do dia 5: entra em fevereiro, com advertência.', 'alerta') : ''}${r38CadForm(p, c, 1, kp)}${kp === 'prazo' ? '' : r38ComoFica(p, c, 1, kp)}`);
  const tit = r18Tit(p, 'Despesa nova', `${kp === 'area' ? 'a área cadastra em nome de uma congregação dela' : `Congregação ${c.cong}`} · ${R38_HOJE}`, `${kp === 'area' ? r18Troca(p, 'area', { nome: 'As 12 da Área 2', rot: 'Vendo' }) : r18Troca(p, 'local')}${m8Linha(p, 'As despesas', 'voltar')}`);
  return r20Casca(p, c.k, 'Saídas', `${tit}${r17Dois(r38CadForm(p, c, 0, kp), r38ComoFica(p, c, 0, kp), '1.35fr 1fr')}`);
}
const PERFIS38_CAD = [['local', 'Tesoureira de Vila Nova · a Geral vai pagar (a luz)'], ['pagou', 'Dirigente de Vila Nova · já pagou, sem a nota'], ['prazo', 'Secretaria de Vila Nova · de janeiro, depois do dia 5'], ['area', 'Tesouraria da Área 2 · em nome de Monte Sião']];

/* ---------------- 2. AS DESPESAS DA CONGREGAÇÃO: acompanhar, o caixa a recompor, as que repetem, anexar a nota (e a área) ---------------- */
// Vila Nova em fevereiro (hoje, 16/02): [dia, tipo, detalhe, valor, quem paga, situação, nota? (2 = ainda não mandada), fixa/comum, o que aconteceu]
const R38_VN = [
  ['15/02', 'Água', 'conta de janeiro', 64.2, 'geral', 'espera', 1, '', 'caixa negativo: espera dinheiro'],
  ['09/02', 'Luz', 'conta de janeiro', 180, 'geral', 'paga', 1, 'comum · repete', 'paga inteira em 12/02'],
  ['08/02', 'Limpeza', 'produtos de limpeza', 50, 'pagou', 'reposta', 0, 'comum', 'reposta em 10/02'],
  ['05/02', 'Aluguel', 'salão de fevereiro', 900, 'geral', 'paga', 1, 'fixa · repete', 'paga em 05/02'],
  ['01/02', 'Manutenção', 'reforma do banheiro', 6940, 'geral', 'paga', 1, 'comum', 'o Presidente autorizou em 02/02'],
  ['01/02', 'Internet e telefone', 'plano de fevereiro', 99.9, 'geral', 'nasceu', 2, 'repete', 'nasceu com o último valor']
];
const r38VnLinha = (p, x, cel) => [r38Ic(x[1]), `${cel && x[1].startsWith('Internet') ? 'Internet' : x[1]} · ${x[2]}`, cel ? x[8] : `${x[0]} · ${x[7] ? `${x[7]} · ` : ''}${x[8]}`, `<span style="display:flex;align-items:center;gap:8px;flex:none">${x[6] ? '' : r38Falta(p, cel ? 'sem nota' : 'falta a nota')}${r38Val(p, x[3])}${cel ? '' : `<span style="width:128px;display:flex;justify-content:flex-end">${r38Sit(p, x[5])}</span>`}</span>`, x[6] ? '' : 'verm'];
// o caixa de Vila Nova: a luz paga inteira deixou o caixa em −R$ 30,00, a recompor com o que entrar (sem botão especial)
const r38CaixaVN = (p, cel) => r32Car(p, 'O caixa de Vila Nova', r18Etiq(p, 'a recompor', 'verm'), `${cel ? '' : `${r38Lin(p, 'Tinha em 12/02', 150)}${r38Lin(p, 'A luz, paga inteira pela Geral', 180, 'menos', { i: 1 })}`}${r38Lin(p, 'O caixa hoje', -30, 'falta', { i: !cel })}${r20Nota(p, cel ? 'Recompõe com o que entrar: uma contribuição extra ou as entradas de março.' : 'Recompõe sozinho com o que entrar no caixa: uma contribuição extra ou as entradas de março. Enquanto estiver negativo, a Geral não paga outra despesa comum de Vila Nova.')}`, cel);
// as que repetem todo mês: nascem no dia 1º com o último valor; "Tirar a repetição" para parar
const R38_REP = [['Aluguel', 'salão · fixa · último valor', 900], ['Luz', 'último valor · muda todo mês', 180], ['Internet e telefone', 'último valor · nasceu em 01/02', 99.9]];
const r38Repetem = (p, cel) => r32Car(p, 'Repetem todo mês', r18Etiq(p, '3', 'azul'), `${R38_REP.map((x, i) => r28Pes(p, r32Ic(p, r38Ic(x[0])), x[0], x[1], `<span style="display:flex;align-items:center;gap:10px;flex:none">${r38Val(p, x[2])}${cel ? '' : `<span style="font-size:12px;font-weight:700;color:${p.link}">Tirar</span>`}</span>`, { i, alt: 44 })).join('')}${r20Nota(p, cel ? 'No dia 1º, nascem com o último valor: confira e mande a nota.' : 'No dia 1º, cada uma nasce com o último valor e espera você conferir o valor (a luz e a internet mudam) e mandar a nota. “Tirar” para a repetição.')}`, cel);
function r38VilaNova(p, cel) {
  const nums = r16aNum(p, [[r38Neg(-30), 'Caixa de Vila Nova', 'a recompor', m8Verm(p)], ['1', 'Falta a nota', 'até o fechamento', m8Verm(p)], ['1', 'Confira o valor', 'a internet, que repete', r38Cor(p, 'ouro')], ['1', 'Esperando a Geral', 'a água, de 15/02']].slice(0, cel ? 2 : 4), cel ? 2 : 4);
  const lista = r32Car(p, cel ? 'Fevereiro' : 'As despesas de fevereiro', r18Etiq(p, '6', 'azul'), r38Lista(p, R38_VN.map(x => r38VnLinha(p, x, cel)), { alt: cel ? 48 : 47 }), cel);
  if (cel) return r20Cel(p, 'local', 'Despesas', `${nums}${r21Ouro(p, 'Despesa nova', 'mais', 42)}${lista}${r38CaixaVN(p, 1)}`);
  const tit = r18Tit(p, 'As despesas de Vila Nova', `o que a congregação cadastrou e o que a Geral fez · ${R38_DEPOIS}`, `${r18Troca(p, 'local')}${m8Ouro(p, 'Despesa nova', 'mais', 42)}`);
  return r20Casca(p, 'local', 'Saídas', `${tit}${nums}${r17Dois(lista, r18Col(r38CaixaVN(p), r38Repetem(p)), '1.7fr 1fr')}`);
}
// anexar a nota depois: a despesa de limpeza aberta, com a foto tirada agora
function r38AnexarNota(p, cel) {
  const x = R38_VN[2];
  const fatos = r31Fatos(p, [['O detalhe', x[2]], ['Pago em', '08/02, por Vila Nova'], ['A Geral', cel ? 'aceitou (comum) e repôs em 10/02' : 'aceitou como comum em 09/02 e repôs R$ 50,00 em 10/02'], ['Cadastrada', cel ? '08/02, Pr. Abel Nogueira' : '08/02, 19h20, por Pr. Abel Nogueira (dirigente)']], cel);
  const foto = r38Foto(p, ['nota-mercado-0802.jpg', 'a foto tirada agora · 1,4 MB'], { cel, rot: 'A nota', nota: 'chegou hoje' });
  const corpo = `${r38Val(p, 50, '', cel ? 22 : 24)}${fatos}${foto}${r21Ouro(p, 'Guardar a nota', 'check', cel ? 44 : 42)}${r20Nota(p, cel ? 'Com a nota, sai de “falta a nota”.' : 'Com a nota, a despesa sai de “falta a nota” e vai ao Conselho Fiscal para conferir.')}`;
  const card = r32Car(p, cel ? 'Limpeza · produtos' : 'Limpeza · produtos de limpeza', r38Sit(p, 'reposta'), corpo, cel);
  if (cel) return r20Cel(p, 'local', 'Anexar a nota', `${card}`);
  const tit = r18Tit(p, 'Anexar a nota', `a nota de uma despesa que já foi reposta · ${R38_DEPOIS}`, `${r18Troca(p, 'local')}${m8Linha(p, 'As despesas', 'voltar')}`);
  const lista = r32Car(p, 'As despesas de fevereiro', r18Etiq(p, '6', 'azul'), r38Lista(p, R38_VN.map(r => r38VnLinha(p, r, 1)), { alt: 47, sel: 2 }));
  return r20Casca(p, 'local', 'Saídas', `${tit}${r17Dois(lista, card, '1fr 1.1fr')}`);
}
// a que nasceu sozinha: a internet de fevereiro, com o último valor; a tesoureira confere o valor, anexa o boleto e manda
function r38Nasceu(p, cel) {
  const fatos = r31Fatos(p, [['Nasceu em', cel ? '01/02, sozinha' : '01/02, sozinha, da de janeiro'], ['O último valor', cel ? 'R$ 99,90, em janeiro' : 'R$ 99,90, o de janeiro'], ['Repete', cel ? 'desde 03/11/2026' : 'desde 03/11/2026, marcado por Rute Santos']], cel);
  const valor = r37Campo(p, 'Valor deste mês', 'R$ 104,90', { obrig: 1, foco: 1, dica: cel ? '' : 'veio diferente: corrija' });
  const venc = r37Campo(p, 'Vence em', '20/02/2027', { obrig: 1, icone: 'calendario' });
  const foto = r38Foto(p, ['boleto-internet-fevereiro.jpg', 'a foto do boleto · 800 KB'], { cel, rot: 'O boleto', nota: '' });
  const corpo = `${fatos}<div style="display:grid;grid-template-columns:1fr 1fr;gap:${cel ? 8 : 10}px">${valor}${venc}</div>${foto}${r38Repete(p, 1, cel)}<div style="display:flex;gap:10px">${r21Ouro(p, 'Mandar à Tesouraria Geral', 'check', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1.6')}${cel ? '' : r21Linha(p, 'Não houve este mês', 'fechar').replace('justify-content:center', 'justify-content:center;flex:1')}</div>`;
  const card = r32Car(p, cel ? 'Internet · fevereiro' : 'Internet e telefone · plano de fevereiro', r38Sit(p, 'nasceu'), corpo, cel);
  if (cel) return r20Cel(p, 'local', 'Conferir e mandar', card);
  const tit = r18Tit(p, 'Conferir e mandar', `a despesa que repete nasceu com o último valor · ${R38_DEPOIS}`, `${r18Troca(p, 'local')}${m8Linha(p, 'As despesas', 'voltar')}`);
  const lista = r32Car(p, 'As despesas de fevereiro', r18Etiq(p, '6', 'azul'), r38Lista(p, R38_VN.map(r => r38VnLinha(p, r, 1)), { alt: 47, sel: 5 }));
  return r20Casca(p, 'local', 'Saídas', `${tit}${r17Dois(lista, r18Col(card, r16aAviso(p, 'Para parar de repetir (mudou de plano, saiu do salão), desligue “Repete todo mês”: o mês que vem não nasce mais.')), '1fr 1.1fr')}`);
}
// a área: as 12 congregações em fevereiro; cadastra em nome de uma
const R38_AREA = [['Vila Nova', 6, 1, 1, -30], ['Cidade Jardim', 3, 0, 0, 0], ['Bela Vista', 2, 1, 0, 0, 'no Presidente'], ['Jardim Ipê', 4, 0, 2, 0], ['Monte Sião', 2, 1, 0, 0], ['Nova Esperança', 1, 0, 1, 0]];
function r38Area(p, cel) {
  const nums = r16aNum(p, [['18', 'Despesas em fevereiro', 'nas 12 congregações'], ['3', 'Esperando a Geral', '1 delas no Presidente'], ['4', 'Falta a nota', 'em 3 congregações', m8Verm(p)], [r38Neg(-30), 'A recompor', 'o caixa de Vila Nova', m8Verm(p)]].slice(0, cel ? 2 : 4), cel ? 2 : 4);
  const traco = `<span style="color:${p.suave}">—</span>`;
  if (cel) return r20Cel(p, 'area', 'Despesas', `${r18Troca(p, 'area', { nome: 'As 12 da Área 2', rot: 'Vendo', cel: true })}${nums}${r21Ouro(p, 'Despesa nova, por uma congregação', 'mais', 42)}${r16aListaCel(p, R38_AREA.map(x => [x[0], `${x[1]} despesas${x[2] ? ` · ${x[2]} esperando` : ''}${x[4] ? ` · caixa ${r38Neg(x[4])}` : ''}`, x[3] ? r38Falta(p, `${x[3]} sem nota`) : r18Etiq(p, 'em dia', 'verde')]))}`);
  const tab = r16aTab(p, 'minmax(0,1.3fr) 120px 150px 120px 150px', ['Congregação', 'Em fevereiro', 'Esperando a Geral', 'Falta a nota', 'Caixa a recompor'], R38_AREA.map(x => [x[0], `${x[1]} despesas`, x[2] ? r18Etiq(p, x[5] || `${x[2]} esperando`, x[5] ? 'roxo' : 'ouro') : traco, x[3] ? r38Falta(p, `${x[3]}`) : traco, x[4] ? r38Val(p, x[4], '', 13) : traco]));
  const tit = r18Tit(p, 'As despesas da Área 2', `a área acompanha e cadastra em nome de uma congregação · ${R38_DEPOIS}`, `${r18Troca(p, 'area', { nome: 'As 12 da Área 2', rot: 'Vendo' })}${m8Ouro(p, 'Despesa nova, por uma congregação', 'mais', 42)}`);
  return r20Casca(p, 'area', 'Saídas', `${tit}${nums}${tab}<div style="font-size:12.5px;color:${p.suave};padding:0 4px">+ 6 congregações sem despesa em fevereiro · toque numa linha para abrir as despesas dela</div>${r16aAviso(p, 'A área cadastra em nome de uma congregação dela e lembra quem está com a nota faltando. Quem aceita, marca fixa ou comum e paga é a Tesouraria Geral.')}`);
}
const r38Acompanhar = (p, k, d) => { const cel = ehCel(d); return k === 'nota' ? r38AnexarNota(p, cel) : k === 'nasceu' ? r38Nasceu(p, cel) : k === 'area' ? r38Area(p, cel) : r38VilaNova(p, cel); };
const PERFIS38_ACOMP = [['local', 'Tesoureira de Vila Nova · fevereiro, em 16/02'], ['nota', 'Tesoureira de Vila Nova · anexar a nota que faltava'], ['nasceu', 'Tesoureira de Vila Nova · a que repete nasceu: conferir'], ['area', 'Tesouraria da Área 2 · as 12 congregações']];
