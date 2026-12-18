/* ---------------- 3. A FILA DA TESOURARIA GERAL: aceitar (fixa ou comum), pagar ou repor; acima do valor, o Presidente ---------------- */
// [congregação, área, tipo, detalhe, valor, quem paga, a nota (nome do arquivo ou ''), dia, o caixa da congregação na Geral]
const R38_FILA = [
  ['Vila Nova', 'Área 2', 'Luz', 'conta de janeiro', 180, 'geral', 'boleto-luz-janeiro.jpg', '09/02', 150],
  ['Cidade Jardim', 'Área 2', 'Água', 'conta de janeiro', 96.4, 'pagou', 'conta-agua-janeiro.jpg', '09/02', 60],
  ['Bela Vista', 'Área 2', 'Manutenção', 'troca do telhado do salão', 6400, 'geral', 'orcamento-telhado.pdf', '08/02', 8210],
  ['Monte Sião', 'Área 2', 'Aluguel', 'salão de fevereiro', 900, 'geral', 'recibo-aluguel-fevereiro.pdf', '08/02', 2310],
  ['Liberdade', 'Área 4', 'Limpeza', 'produtos de limpeza', 62.9, 'pagou', '', '08/02', 1180],
  ['Primavera', 'Área 5', 'Internet e telefone', 'plano de fevereiro', 99.9, 'geral', 'boleto-internet.jpg', '07/02', 940],
  ['Cristo Rei', 'Área 1', 'Gás', 'botijão da cozinha', 120, 'pagou', 'nota-gas.jpg', '07/02', 1630]
];
const r38FilaLinha = (p, x, cel) => [r38Ic(x[2]), `${x[0]} · ${x[2]}`, cel ? `${x[3]} · ${x[5] === 'geral' ? 'a Geral paga' : 'já pagou'}` : `${x[3]} · ${x[1]} · ${x[5] === 'geral' ? 'a Geral paga' : 'já pagou, pede a reposição'} · ${x[7]}`, `<span style="display:flex;align-items:center;gap:8px;flex:none">${x[6] ? '' : r38Falta(p)}${x[4] > R38_LIMITE ? r18Etiq(p, 'Presidente', 'roxo') : ''}${r38Val(p, x[4])}</span>`, x[6] ? '' : 'verm'];
const R38_ABAS = (n) => [['Para aceitar', 7], ['Para pagar ou repor', 5], ['No Presidente', 1], ['Feitas', '']].map(x => (n === undefined ? x : x));
const r38Abas = (p, ativo, cel) => cel ? r37Pils(p, [['Aceitar', 7], ['Pagar', 5], ['Presidente', 1, 1.3]], ativo) : r37Abas(p, R38_ABAS(), ativo, '#0F766E');
// a despesa aberta para aceitar: os fatos, fixa ou comum, o caixa e os botões
function r38Aceitar(p, cel) {
  const x = R38_FILA[0];
  const fatos = r31Fatos(p, [['O detalhe', x[3]], ['Vence em', '15/02/2027'], ['Cadastrada', cel ? '09/02, Rute Santos' : '09/02, 08h40, Rute Santos'], ['O boleto', `<span style="color:${p.link}">${x[6]}</span>`]], cel);
  const jeito = r38Campo2(r38Rot(p, 'Como entra', 1, cel ? '' : 'a Geral decide'), r38Escolha(p, [['Comum', 'sai do caixa de Vila Nova', 1], ['Fixa', cel ? 'sai do relatório do mês, antes do 60/40' : 'sai do relatório do mês, antes do 60/40, como o aluguel', 0]], cel));
  const saldo = r38Caixa(p, 'ouro', cel ? '<strong>O caixa de Vila Nova tem R$ 150,00.</strong> Tem saldo: a Geral paga os R$ 180,00 inteiros e o caixa fica em −R$ 30,00, a recompor.' : '<strong>O caixa de Vila Nova tem R$ 150,00: não cobre tudo, mas tem saldo.</strong> A Geral paga os R$ 180,00 inteiros e o caixa fica em <strong>−R$ 30,00</strong>, a recompor com o que entrar. Com o caixa zerado, a despesa esperaria entrar dinheiro.', 'alerta');
  const bts = `<div style="display:flex;gap:10px">${r21Ouro(p, 'Aceitar', 'check', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1.5')}${r37Verm(p, 'Não aceitar', 'fechar', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1')}</div>`;
  return r32Car(p, 'Vila Nova · Luz', r18Etiq(p, 'a Geral paga', 'azul'), `${r38Val(p, 180, '', cel ? 22 : 24)}${fatos}${jeito}${saldo}${bts}${cel ? '' : r20Nota(p, 'Não aceitar pede o motivo, e a congregação vê.')}`, cel);
}
// pagar: a Geral paga a luz de Vila Nova inteira, do caixa dela (R$ 150,00 → −R$ 30,00, a recompor)
function r38Pagar(p, cel) {
  const conta = `${r38Lin(p, 'A conta de luz', 180, 'soma')}${r38Lin(p, cel ? 'Sai do caixa (tinha R$ 150,00)' : 'Sai do caixa de Vila Nova (tinha R$ 150,00)', 180, 'menos', { i: 1 })}${r38Lin(p, 'O caixa fica em (a recompor)', -30, 'falta', { i: 1 })}`;
  const campos = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:${cel ? 8 : 10}px">${r37Campo(p, 'Pago em', '12/02/2027', { obrig: 1, icone: 'calendario' })}${r37Campo(p, 'De onde', cel ? 'Conta geral' : 'Conta geral (Cora)', { obrig: 1, icone: 'banco', dir: ic('setaBaixo', p.suave, 15, 2.2) })}</div>`;
  const comp = r38Foto(p, ['comprovante-pagamento-luz.jpg', 'o comprovante do banco · 300 KB'], { cel, rot: 'O comprovante do pagamento', nota: '' });
  return r32Car(p, cel ? 'Pagar · Vila Nova · Luz' : 'Pagar: Vila Nova · Luz', `${r38Jeito(p, 'comum')}${r18Etiq(p, 'vence 15/02', 'ouro')}`, `${conta}${campos}${comp}${r21Ouro(p, 'Anotar o pagamento', 'check', cel ? 44 : 42)}${r20Nota(p, cel ? 'Vila Nova vê o caixa em −R$ 30,00.' : 'Ao anotar, o caixa de Vila Nova fica em −R$ 30,00 e se recompõe com o que entrar: uma contribuição extra ou as entradas do mês seguinte.')}`, cel);
}
// repor: Cidade Jardim já pagou a água (R$ 96,40) e o caixa dela tem R$ 60,00: a Geral repõe tudo e o caixa fica em −R$ 36,40
function r38Repor(p, cel) {
  const x = R38_FILA[1];
  const conta = `${r38Lin(p, 'Cidade Jardim pagou em 05/02', x[4], 'soma')}${r38Lin(p, cel ? 'Sai do caixa (tinha R$ 60,00)' : 'A Geral repõe, do caixa (tinha R$ 60,00)', x[4], 'menos', { i: 1 })}${r38Lin(p, 'O caixa fica em (a recompor)', -36.4, 'falta', { i: 1 })}`;
  const como = r38Campo2(r38Rot(p, 'Como repõe', 1), r38Escolha(p, [['Pix', 'a Geral manda o Pix', 1], ['Em espécie', 'entregue na Tesouraria Geral', 0]], cel));
  const comp = r38Foto(p, null, { cel, rot: 'O comprovante da reposição', nota: '' });
  return r32Car(p, cel ? 'Repor · Cidade Jardim' : 'Repor: Cidade Jardim · Água', r38Jeito(p, 'comum'), `${conta}${cel ? '' : r38Caixa(p, 'ouro', '<strong>O caixa de Cidade Jardim tem R$ 60,00: não cobre tudo, mas tem saldo.</strong> A Geral repõe os R$ 96,40 inteiros, e o caixa fica em −R$ 36,40, a recompor com o que entrar.', 'alerta')}${como}${comp}${r21Ouro(p, 'Anotar a reposição de R$ 96,40', 'check', cel ? 44 : 42)}`, cel);
}
// a lista das aceitas, para pagar ou repor
const R38_ACEITAS = [['Vila Nova', 'Luz', 'conta de janeiro · pagar · vence 15/02', 180, 'comum'], ['Cidade Jardim', 'Água', 'conta de janeiro · repor', 96.4, 'comum'], ['Monte Sião', 'Aluguel', 'salão de fevereiro · pagar · vence 10/02', 900, 'fixa'], ['Cristo Rei', 'Gás', 'botijão da cozinha · repor', 120, 'comum'], ['Jardim Ipê', 'Luz', 'conta de janeiro · caixa zerado: espera entrar', 132.5, 'comum', 1]];
const r38AceitasLista = (p, sel, cel) => r38Lista(p, R38_ACEITAS.map(x => [r38Ic(x[1]), `${x[0]} · ${x[1]}`, x[2], `<span style="display:flex;align-items:center;gap:8px;flex:none">${x[5] ? r18Etiq(p, 'caixa zerado', 'verm') : cel ? '' : r38Jeito(p, x[4])}${r38Val(p, x[3])}</span>`, x[5] ? 'verm' : '']), { sel, alt: cel ? 48 : 46 });
// o Presidente: a despesa acima de R$ 2.000,00
function r38PresDesp(p, cel) {
  const x = R38_FILA[2];
  const fatos = r31Fatos(p, [['O detalhe', x[3]], ['A Geral', cel ? 'aceitou como comum, 09/02' : 'aceitou como comum em 09/02 (João da Silva)'], ['O caixa', cel ? 'R$ 8.210,00: cobre' : 'Bela Vista tem R$ 8.210,00: cobre a despesa'], ['O orçamento', `<span style="color:${p.link}">${x[6]}</span>`]], cel);
  const bts = `<div style="display:flex;gap:10px">${r21Ouro(p, cel ? 'Autorizar' : 'Autorizar com a minha senha', 'chave', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1.5')}${r37Verm(p, 'Não autorizar', 'fechar', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1')}</div>`;
  return r32Car(p, 'Bela Vista · Manutenção', r18Etiq(p, `acima de ${r18R(R38_LIMITE)}`, 'roxo'), `${r38Val(p, x[4], '', cel ? 22 : 24)}${fatos}${bts}${r20Nota(p, cel ? 'Não autorizar pede o motivo.' : 'Não autorizar pede o motivo, e a Geral e Bela Vista veem. Autorizada, a Geral paga.')}`, cel);
}
function r38Fila(p, kp, d) {
  const cel = ehCel(d);
  if (kp === 'pres') {
    const feitas = r32Car(p, cel ? 'Autorizadas em 2027' : 'Você autorizou em 2027', r18Etiq(p, '2', 'verde'), r38Lista(p, [['obra', 'Vila Nova · Manutenção', 'reforma do banheiro · 02/02', r38Val(p, 6940)], ['casa', 'Primavera · Aluguel', 'salão novo, 1º mês · 15/01', r38Val(p, 2400)]], { alt: 48 }), cel);
    const valor = r16aAviso(p, cel ? `O valor de ${r18R(R38_LIMITE)} é seu: muda em Parâmetros.` : `<strong>Vem para você toda despesa acima de ${r18R(R38_LIMITE)}.</strong> O valor é seu: muda em Regras e cadastros, Parâmetros.`);
    if (cel) return r20Cel(p, 'pres', 'Despesas', `${r38PresDesp(p, 1)}${feitas}`);
    const tit = r18Tit(p, 'Despesas para você autorizar', `acima de ${r18R(R38_LIMITE)} · a Tesouraria Geral já aceitou · ${R38_HOJE}`, m8Nivel(p, 'Igreja toda'));
    return r20Casca(p, 'pres', 'Saídas', `${tit}${r17Dois(r18Col(r32Car(p, 'Esperando você', r18Etiq(p, '1', 'roxo'), r38Lista(p, [['obra', 'Bela Vista · Manutenção', 'troca do telhado do salão · Área 2 · 08/02', r38Val(p, 6400)]], { sel: 0 })), feitas, valor), r38PresDesp(p, 0), '1fr 1.1fr')}`);
  }
  const aba = kp === 'geral' ? 'Para aceitar' : 'Para pagar ou repor';
  const acao = kp === 'geral' ? r38Aceitar(p, cel) : kp === 'pagar' ? r38Pagar(p, cel) : r38Repor(p, cel);
  if (cel) return r20Cel(p, 'geral', 'Despesas', `${r38Abas(p, kp === 'geral' ? 'Aceitar' : 'Pagar', 1)}<span style="font-size:12.5px;font-weight:700;color:${p.link}">‹ ${kp === 'geral' ? '7 para aceitar' : '5 para pagar ou repor'}</span>${acao}`);
  const nums = r16aNum(p, [['7', 'Para aceitar', '2 há mais de 1 dia'], ['5', 'Para pagar ou repor', '1 espera o caixa'], ['1', 'No Presidente', `acima de ${r18R(R38_LIMITE)}`, r38Cor(p, 'roxo')], ['2', 'Sem a nota', 'podem seguir; até o fechamento', m8Verm(p)]], 4);
  const lista = kp === 'geral'
    ? r32Car(p, 'Esperando a Tesouraria Geral', `${chipFiltro(p, 'Todas', true)}${chipFiltro(p, 'Por área')}`, r38Lista(p, R38_FILA.map(x => r38FilaLinha(p, x)), { sel: 0, alt: 47 }))
    : r32Car(p, 'Aceitas, para pagar ou repor', r18Etiq(p, '5', 'azul'), r38AceitasLista(p, kp === 'pagar' ? 0 : 1));
  const tit = r18Tit(p, 'Despesas das congregações', `a Tesouraria Geral aceita, marca fixa ou comum e paga ou repõe · ${R38_HOJE}`, m8Nivel(p, 'Igreja toda'));
  return r20Casca(p, 'geral', 'Saídas', `${tit}${r38Abas(p, aba)}${kp === 'geral' ? nums : ''}${r17Dois(lista, acao, '1.25fr 1fr')}`);
}
const PERFIS38_FILA = [['geral', 'Tesouraria Geral · aceitar a luz de Vila Nova'], ['pagar', 'Tesouraria Geral · pagar: o caixa fica negativo'], ['repor', 'Tesouraria Geral · repor: o caixa fica negativo'], ['pres', 'Presidente · acima de R$ 2.000,00']];

/* ---------------- 4. A LISTA DE TIPOS DE DESPESA (a Tesouraria Geral) E O VALOR DO PRESIDENTE ---------------- */
// [tipo, o que escrever no detalhe, despesas em 2027, para escolher]
const R38_TIPOS = [['Luz', 'conta de janeiro', 41, 1], ['Água', 'conta de janeiro', 33, 1], ['Aluguel', 'salão de fevereiro', 11, 1], ['Internet e telefone', 'plano de fevereiro', 12, 1], ['Gás', 'botijão da cozinha', 8, 1], ['Limpeza', 'produtos de limpeza', 27, 1], ['Manutenção', 'conserto, pintura, reforma', 15, 1], ['Material de escritório', 'papel, tinta da impressora', 9, 1], ['Som e instrumentos', 'conserto da caixa de som', 3, 1], ['Combustível', 'desativado em 20/01', 2, 0], ['Outras', 'escreva o que foi', 6, 1]];
const r38Chave = (p, on) => `<span style="width:38px;height:22px;border-radius:11px;flex:none;box-sizing:border-box;padding:2px;display:flex;${on ? 'justify-content:flex-end;background:#0F766E' : `justify-content:flex-start;background:${p.campoBorda}`}"><span style="width:18px;height:18px;border-radius:9px;background:#FFFFFF"></span></span>`;
function r38TiposTab(p, desligar) {
  const L = R38_TIPOS.filter(x => !desligar || x[0] !== 'Combustível');
  return r16aTab(p, 'minmax(0,1.15fr) minmax(0,1.3fr) 66px 136px', ['Tipo', 'Exemplo do detalhe', 'Em 2027', 'Para escolher'], L.map(x => [`<span style="display:flex;align-items:center;gap:8px">${ic(r38Ic(x[0]), x[3] ? '#0F766E' : p.suave, 16, 2)}<span style="${x[3] ? '' : `color:${p.suave};text-decoration:line-through`}">${x[0]}</span></span>`, `<span style="color:${p.suave}">${x[1]}</span>`, `${x[2]}`, x[0] === desligar ? `<span style="display:flex;align-items:center;gap:8px">${r38Chave(p, 1)}${r18Etiq(p, 'desligando', 'ouro')}</span>` : r38Chave(p, x[3])])).replace(/min-height:44px/g, 'min-height:39px');
}
const r38TipoNovo = (p, cel) => r32Car(p, 'Tipo novo', '', `${r37Campo(p, 'Nome do tipo', 'Dedetização', { obrig: 1, foco: 1 })}${r37Campo(p, 'Exemplo do detalhe', 'a visita do mês', { dica: cel ? '' : 'aparece apagado no campo “O detalhe”, para ajudar quem cadastra' })}${r21Ouro(p, 'Guardar o tipo', 'check', cel ? 44 : 40)}`, cel);
const r38TiposRegra = (p, cel) => r16aAviso(p, cel ? 'Tipo já usado não se apaga: desliga, e as despesas antigas ficam com ele.' : '<strong>A congregação escolhe um destes e escreve o detalhe.</strong> Tipo já usado não se apaga: desliga, e deixa de aparecer para escolher; as despesas antigas ficam com ele. Faltou um tipo? A congregação usa “Outras”.');
function r38TipoDesligar(p, cel) {
  return r32Car(p, 'Desligar “Gás”?', r18Etiq(p, '8 despesas em 2027', 'ouro'), `<div style="font-size:12.5px;line-height:1.45;color:${p.texto}">“Gás” deixa de aparecer na lista para as congregações. As 8 despesas de 2027 continuam com ele, no relatório e no contador. Dá para ligar de novo quando quiser.</div>${r37Campo(p, 'Por quê', 'agora entra em “Manutenção da cozinha”', { obrig: 1, foco: 1 })}<div style="display:flex;gap:10px">${r21Ouro(p, 'Desligar', 'check', cel ? 44 : 40).replace('justify-content:center', 'justify-content:center;flex:1.4')}${r21Linha(p, 'Voltar', 'voltar').replace('justify-content:center', 'justify-content:center;flex:1')}</div>`, cel);
}
// a congregação: a lista aberta no campo "Tipo" do cadastro
function r38TipoEscolher(p, cel) {
  const L = R38_TIPOS.filter(x => x[3]);
  const lista = `<div style="background:${p.sup};border:1px solid ${p.campoBorda};border-radius:10px;box-shadow:0 8px 24px rgba(10,35,66,.16);padding:4px 0">${L.slice(0, cel ? 7 : 10).map((x, i) => `<div style="display:flex;align-items:center;gap:9px;height:${cel ? 36 : 34}px;padding:0 12px;${i === 4 ? `background:${p.e ? '#3A2E0B' : '#FFF8E1'};` : ''}font-size:13.5px;color:${p.titulo}">${ic(r38Ic(x[0]), '#0F766E', 16, 2)}<span style="flex:1;font-weight:${i === 4 ? 700 : 500}">${x[0]}</span><span style="font-size:11.5px;color:${p.suave}">${x[1]}</span></div>`).join('')}${cel ? `<div style="font-size:12px;color:${p.suave};padding:4px 12px">+ ${L.length - 7} tipos · role a lista</div>` : ''}</div>`;
  const campo = r37Campo(p, 'Tipo', 'Gás', { obrig: 1, foco: 1, dir: ic('setaBaixo', p.suave, 15, 2.2), nota: 'a lista da Tesouraria Geral' });
  return r32Car(p, 'Despesa nova de Vila Nova', '', `${campo}${lista}${r37Campo(p, 'O detalhe', 'botijão da cozinha', { obrig: 1, vazio: 1 })}${r20Nota(p, cel ? 'Não achou? Use “Outras” e escreva o que foi.' : 'Não achou o tipo? Use “Outras” e escreva o que foi no detalhe; a Tesouraria Geral pode criar o tipo.')}`, cel);
}
// o valor do Presidente (Parâmetros): só ele muda; a Tesouraria Geral vê
function r38Parametro(p, cel, soVer) {
  const campo = soVer ? r31Fatos(p, [['Vai ao Presidente', `toda despesa acima de ${r18R(R38_LIMITE)}`]], cel) : r37Campo(p, 'Toda despesa acima de', 'R$ 2.000,00', { obrig: 1, foco: 1, dica: 'vai ao Presidente depois que a Tesouraria Geral aceita' });
  const hist = r31Fatos(p, [['05/01/2027', 'de R$ 1.500,00 para R$ 2.000,00, por Pr. Samuel Araújo'], ['02/01/2027', 'R$ 1.500,00, o primeiro valor']], cel);
  const corpo = `${campo}${soVer ? r20Nota(p, 'Só o Presidente muda este valor.') : r21Ouro(p, 'Guardar com a minha senha', 'chave', cel ? 44 : 42)}${r38Rot(p, 'As mudanças')}${hist}`;
  return r32Car(p, cel ? 'Vai ao Presidente' : 'A despesa que vai ao Presidente', r18Etiq(p, soVer ? 'só ver' : 'só o Presidente muda', soVer ? 'azul' : 'roxo'), corpo, cel);
}
function r38Tipos(p, kp, d) {
  const cel = ehCel(d);
  if (kp === 'pres') {
    if (cel) return r20Cel(p, 'pres', 'Parâmetros', r38Parametro(p, 1));
    const tit = r18Tit(p, 'Parâmetros · as despesas', `o valor que leva a despesa ao Presidente · ${R38_HOJE}`, m8Nivel(p, 'Igreja toda'));
    return r20Casca(p, 'pres', 'Parâmetros', `${tit}${r17Dois(r38Parametro(p, 0), r18Col(r32Car(p, 'Como funciona', '', r28Vai(p, [['igreja', 'A congregação cadastra a despesa.'], ['check', 'A Tesouraria Geral aceita e marca fixa ou comum.'], ['chave', `Acima de ${r18R(R38_LIMITE)}, vai a você: autorizar ou não, com o motivo.`], ['dinheiro', 'Autorizada, a Tesouraria Geral paga ou repõe.']])), r16aAviso(p, 'A Tesouraria Geral vê este valor, mas não muda.')), '1fr 1fr')}`);
  }
  if (kp === 'local') {
    if (cel) return r20Cel(p, 'local', 'Despesa nova', r38TipoEscolher(p, 1));
    const tit = r18Tit(p, 'Despesa nova', `Congregação Vila Nova · escolher o tipo · ${R38_HOJE}`, `${r18Troca(p, 'local')}${m8Linha(p, 'As despesas', 'voltar')}`);
    return r20Casca(p, 'local', 'Saídas', `${tit}${r17Dois(r38TipoEscolher(p, 0), r16aAviso(p, '<strong>A lista é a mesma em todas as congregações.</strong> Quem cria, muda e desliga os tipos é a Tesouraria Geral. A congregação só escolhe e escreve o detalhe.'), '1.2fr 1fr')}`);
  }
  const lado = kp === 'desligar' ? r38TipoDesligar(p, cel) : r38TipoNovo(p, cel);
  if (cel) return r20Cel(p, 'geral', 'Tipos de despesa', `${r37Pils(p, [['Entradas', ''], ['Despesas', 11]], 'Despesas')}${lado}${r16aListaCel(p, R38_TIPOS.slice(0, 4).map(x => [x[0], `${x[1]} · ${x[2]} em 2027`, r38Chave(p, x[3])]))}${r38TiposRegra(p, 1)}`);
  const tit = r18Tit(p, 'Tipos de entrada e saída', `a lista que as congregações usam · só a Tesouraria Geral muda · ${R38_HOJE}`, m8Nivel(p, 'Igreja toda'));
  const tab = kp === 'desligar' ? r38TiposTab(p, 'Gás') : r38TiposTab(p);
  return r20Casca(p, 'geral', 'Tipos de entrada e saída', `${tit}${r37Abas(p, [['Entradas', 6], ['Despesas', 11]], 'Despesas', '#0F766E')}${r17Dois(tab, r18Col(lado, r38TiposRegra(p)), '1.75fr 1fr')}`);
}
const PERFIS38_TIPOS = [['geral', 'Tesouraria Geral · a lista e um tipo novo'], ['desligar', 'Tesouraria Geral · desligar um tipo'], ['local', 'Tesoureira de Vila Nova · escolher o tipo'], ['pres', 'Presidente · o valor que vem a ele']];

/* ---------------- 5. ONDE A DESPESA APARECE DEPOIS: o caixa da congregação (r26), o Conselho Fiscal (r28) e "Para o contador" (r21) ---------------- */
// o extrato do caixa de Vila Nova em fevereiro: [dia, o que, quanto sai ('' = não mexe no caixa), o caixa depois, nota]
const R38_EXT = [
  ['03/02', 'Manutenção · reforma do banheiro · comum · a Geral pagou', 6940, 200],
  ['05/02', 'Aluguel · salão de fevereiro · fixa · a Geral pagou', '', 200, 'sai do relatório de fevereiro, antes da parte da Geral'],
  ['10/02', 'Limpeza · produtos · comum · reposta a Vila Nova', 50, 150],
  ['12/02', 'Luz · conta de janeiro · comum · a Geral pagou inteira', 180, -30, 'o caixa ficou negativo: recompõe com o que entrar']
];
function r38Extrato(p, cel) {
  const linhas = R38_EXT.map((x, i) => `<div style="display:flex;align-items:center;gap:10px;min-height:${cel ? 50 : 48}px;${i ? `border-top:1px solid ${p.linha};` : ''}"><span style="width:${cel ? 40 : 46}px;flex:none;font-size:12.5px;color:${p.suave};font-variant-numeric:tabular-nums">${x[0]}</span><div style="flex:1;min-width:0;line-height:1.3"><div style="font-size:13px;font-weight:600;color:${p.titulo};${cel ? 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis' : ''}">${cel ? x[1].split(' · ').slice(1, 3).join(' · ') : x[1]}</div>${x[4] ? `<div style="font-size:11.5px;color:${x[3] < 0 ? m8Verm(p) : p.suave}">${x[4]}</div>` : ''}</div><span style="width:${cel ? 84 : 100}px;text-align:right;font-size:13px;font-weight:700;color:${x[2] === '' ? p.suave : p.titulo};font-variant-numeric:tabular-nums;white-space:nowrap">${x[2] === '' ? 'não mexe' : `− ${r18R(x[2])}`}</span>${cel ? '' : `<span style="width:96px;text-align:right;font-size:13px;color:${x[3] < 0 ? m8Verm(p) : p.suave};font-weight:${x[3] < 0 ? 700 : 400};font-variant-numeric:tabular-nums">${r38Neg(x[3])}</span>`}</div>`).join('');
  return r32Car(p, cel ? 'As despesas no caixa' : 'O caixa em fevereiro: as despesas', cel ? '' : `<span style="font-size:12px;color:${p.suave}">sai · fica</span>`, `${r38Lin(p, 'O caixa de Vila Nova em 01/02', 7140, 'soma')}${linhas}`, cel);
}
// o Conselho Fiscal: a fila (r28) com as despesas da congregação, e a nota da luz aberta
const R38_CF = [['12/02', 'despesa', 'Vila Nova · conta de luz', 180, 1], ['12/02', 'despesa', 'Monte Sião · aluguel do salão', 900, 1], ['11/02', 'entrada', 'Cidade Jardim · 1º repasse: dízimos e ofertas', 4310, 1], ['10/02', 'despesa', 'Vila Nova · produtos de limpeza', 50, 0], ['10/02', 'despesa', 'Cidade Jardim · conta de água', 96.4, 1]];
const r38Bolas = (p, n) => `<span style="display:flex;gap:3px;flex:none">${[0, 1, 2].map(i => `<span style="width:10px;height:10px;border-radius:5px;${i < n ? `background:${m8Verde(p)}` : `border:1.5px solid ${p.campoBorda};box-sizing:border-box`}"></span>`).join('')}</span>`;
function r38Conselho(p, cel) {
  const fila = r32Car(p, 'Esperando você', `${chipFiltro(p, 'Todas')}${chipFiltro(p, 'Despesas', true)}`, R38_CF.filter(x => x[1] === 'despesa').map((x, i) => r28Pes(p, r32Ic(p, x[4] ? 'recibo' : 'camera', x[4] ? '' : 'verm'), x[2], `${x[0]} · ${x[4] ? 'com a nota' : 'falta a nota: espera para conferir'}`, `<span style="display:flex;align-items:center;gap:8px;flex:none">${r38Val(p, x[3])}${r38Bolas(p, i === 0 ? 1 : 0)}</span>`, { i, alt: 46, sel: i === 0 })).join(''));
  const fatos = r31Fatos(p, [['A despesa', 'Luz · conta de janeiro · comum'], ['Quem pagou', cel ? 'a Geral, 12/02' : 'a Tesouraria Geral, em 12/02 (Conta geral, Cora)'], ['O dinheiro', cel ? ['R$ 180,00 do caixa de Vila Nova', 'o caixa ficou em −R$ 30,00'] : ['R$ 180,00 do caixa de Vila Nova (tinha R$ 150,00)', 'o caixa ficou em −R$ 30,00, a recompor']], ['Aceita', cel ? '09/02, João da Silva' : '09/02, por João da Silva (Tesouraria Geral)']], cel);
  const anexos = `<div style="display:flex;flex-direction:column;gap:6px">${r38Arq(p, ['boleto-luz-janeiro.jpg', 'o boleto, mandado por Vila Nova'], { dir: '', cel })}${r38Arq(p, ['comprovante-pagamento-luz.jpg', 'o comprovante, anexado pela Geral'], { dir: '', cel })}</div>`;
  const bts = `<div style="display:flex;gap:10px">${r21Ouro(p, 'Conferi: está certa', 'check', cel ? 44 : 42).replace('justify-content:center', 'justify-content:center;flex:1.4')}${r21Linha(p, cel ? 'Problema' : 'Achei um problema', 'alerta').replace('justify-content:center', 'justify-content:center;flex:1')}</div>`;
  const nota = r32Car(p, 'Vila Nova · conta de luz', `${r38Bolas(p, 1)}<span style="font-size:12px;color:${p.suave}">1 de 3</span>`, `${r38Val(p, 180, '', cel ? 22 : 24)}${fatos}${cel ? '' : anexos}${bts}`, cel);
  if (cel) return r20Cel(p, 'conselho', 'Fechamento do mês', `${r37Pils(p, [['Todas', 23], ['Despesas', 4]], 'Despesas')}${nota}${r16aAviso(p, 'Sem a nota, espera. No fechamento, o mês fecha com advertência.')}`);
  const tit = r18Tit(p, 'Fechamento do mês: fevereiro de 2027', `o Conselho Fiscal confere cada nota logo que ela entra · ${R38_DEPOIS}`, '');
  return r20Casca(p, 'conselho', 'Fechamento do mês', `${tit}${r17Dois(r18Col(fila, r16aAviso(p, '<strong>A despesa sem a nota espera.</strong> A de produtos de limpeza de Vila Nova fica na fila com “falta a nota” e só é conferida quando a nota chegar. Se não chegar até o fechamento, o mês fecha assim mesmo, com advertência.')), nota, '1.1fr 1fr')}`);
}
// "Para o contador": o que falta de Vila Nova no ano (r21), com a despesa sem a nota
function r38Contador(p, cel, area) {
  if (area) {
    const L = [['Vila Nova', '1 despesa sem a nota', 1], ['Jardim Ipê', '2 despesas sem a nota', 2], ['Nova Esperança', '1 despesa sem a nota · janeiro vai com fevereiro', 1], ['Cidade Jardim', 'nada falta', 0], ['Bela Vista', 'nada falta', 0], ['Monte Sião', 'nada falta', 0]];
    if (cel) return r20Cel(p, 'area', 'Para o contador', `${r18Troca(p, 'area', { nome: 'As 12 da Área 2', rot: 'Vendo', cel: true })}${r16aListaCel(p, L.map(x => [x[0], x[1], x[2] ? r38Falta(p, `${x[2]}`) : r18Etiq(p, 'em dia', 'verde')]))}`);
    const tit = r18Tit(p, '2027: o que falta na Área 2', `a área vê o que falta de cada congregação para o ano ficar completo · ${R38_DEPOIS}`, r18Troca(p, 'area', { nome: 'As 12 da Área 2', rot: 'Vendo' }));
    return r20Casca(p, 'area', 'Para o contador', `${tit}${r16aNum(p, [['4', 'Despesas sem a nota', 'em 3 congregações', m8Verm(p)], ['9 de 12', 'Congregações em dia', 'nada falta']], 2)}${r16aTab(p, 'minmax(0,1fr) minmax(0,2fr) 150px', ['Congregação', 'O que falta', ''], L.map(x => [x[0], x[1], x[2] ? `<span style="font-weight:700;color:${p.link}">Lembrar ›</span>` : r18Etiq(p, 'em dia', 'verde')]))}`);
  }
  const falta = r32Car(p, '2027: o que falta de Vila Nova', r18Etiq(p, '1', 'verm'), `${r28Pes(p, r32Ic(p, 'camera', 'verm'), cel ? 'Limpeza · R$ 50,00' : 'Limpeza · produtos de limpeza · R$ 50,00', cel ? '08/02 · falta a nota' : '08/02 · reposta em 10/02 · falta a nota', r21Linha(p, 'Anexar', 'camera').replace('height:40px', 'height:34px'), { alt: 48 })}${r20Nota(p, cel ? 'Aqui está só o que falta de Vila Nova no ano.' : 'Aqui está só o que falta de Vila Nova no ano. Nada precisa ser redigitado: anexada a nota, a linha some.')}`, cel);
  const dia = r32Car(p, 'Em dia', r18Etiq(p, 'ok', 'verde'), r31Fatos(p, [['As despesas', cel ? '4 de 5 com a nota' : '4 das 5 despesas mandadas em fevereiro com a nota'], ['O relatório', 'janeiro fechado em 17/02'], ['Quem manda', cel ? 'a Tesouraria Geral' : 'o pacote ao contador: a Tesouraria Geral']], cel), cel);
  if (cel) return r20Cel(p, 'local', 'Para o contador', `${falta}${dia}`);
  const tit = r18Tit(p, 'Para o contador', `o que falta de Vila Nova no ano · ${R38_DEPOIS}`, r18Troca(p, 'local'));
  return r20Casca(p, 'local', 'Para o contador', `${tit}${r17Dois(falta, dia, '1.3fr 1fr')}`);
}
function r38Depois(p, k, d) {
  const cel = ehCel(d);
  if (k === 'conselho') return r38Conselho(p, cel);
  if (k === 'contador') return r38Contador(p, cel);
  if (k === 'area') return r38Contador(p, cel, 1);
  const lado = r18Col(r16aAviso(p, cel ? 'Fixa não mexe no caixa: sai do relatório do mês.' : '<strong>A comum sai deste caixa; a fixa não.</strong> A fixa (o aluguel) sai do relatório do mês, como despesa congregacional, antes da parte da Geral, como no relatório do mês fechado (rodada 37).'), r38CaixaVN(p, cel));
  if (cel) return r20Cel(p, 'local', 'Caixa da congregação', `${r16aNum(p, [[r38Neg(-30), 'O caixa hoje', 'a recompor', m8Verm(p)], ['1', 'Esperando', 'a água, R$ 64,20']], 2)}${r38Extrato(p, 1)}${r16aAviso(p, 'Fixa não mexe no caixa: sai do relatório do mês.')}`);
  const tit = r18Tit(p, 'O caixa de Vila Nova', `o saldo dos comprovantes na Geral, antes do repasse, como um extrato de banco (rodada 26) · ${R38_DEPOIS}`, r18Troca(p, 'local'));
  return r20Casca(p, 'local', 'Caixa da congregação', `${tit}${r17Dois(r38Extrato(p, 0), lado, '1.5fr 1fr')}`);
}
const PERFIS38_DEPOIS = [['saldo', 'Tesoureira de Vila Nova · o caixa da congregação'], ['conselho', 'Conselho Fiscal · conferir a despesa'], ['contador', 'Tesoureira de Vila Nova · o que falta para o contador'], ['area', 'Tesouraria da Área 2 · o que falta das 12']];
