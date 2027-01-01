/* ---------------- PARTE 5: OS RELATÓRIOS DO MÊS (os 4 departamentos, campo por campo) ---------------- */
// a verdade é o que já está construído (fotos 01 a 17 dos departamentos): os mesmos cartões, campos, prazos e divisão. O que muda aqui: o que está na
// Agenda e no Caixa já chega somado e travado; por isso somem do formulário as duas fotos do Pix e a chave "na conta da igreja" (moram no Caixa)
Object.assign(R42_V, { cri: R42_V.joana, moc: R42_V.lucas, sen: R42_V.lidia, hom: R42_V.paulo });
// Vila Nova em abril: q = quantos são; a = ações; ev = [local, área, geral]; it = integração; d = [contribuintes, mensalidade, ofertas, campanhas, outros, a regra, vai para a Geral]
const R42_REL = {
  cri: { q: [['Congregadas', 34, 'cad'], ['Visitantes', 6, 'age']], tot: 'de 0 a 11 anos, do cadastro', a: [['Casas visitadas', 3, 'age'], ['Crianças evangelizadas', 12, 'age'], ['Orações normais', 4, 'age'], ['Extras', 1, 'age']], ev: [5, 0, 0], it: [1, 0, 0], d: [6, 10, 40, 0, 0, '50% do total', 50], hoje: 'terça, 04/05/2027' },
  moc: { q: [['Em comunhão', 31, 'cad'], ['Sem comunhão', 2, 'cad'], ['Congregados', 7, 'cad'], ['Total do local', 40, 'soma']], a: [['Casas visitadas', 9, 'age'], ['Jovens evangelizados', 15, 'age'], ['Orações normais', 4, 'age'], ['Extras', 2, 'age']], ev: [6, 1, 0], it: [2, 1, 0], d: [14, 10, 60, 0, 80, '25% do total', 70], hoje: 'domingo, 02/05/2027' },
  sen: { q: [['Em comunhão', 38, 'cad'], ['Sem comunhão', 2, 'cad'], ['Congregadas', 6, 'cad'], ['Total do local', 46, 'soma'], ['Matriculadas', 30, 'ant'], ['Não matric.', 16, 'soma']], a: [['Casas visitadas', 14, 'age'], ['Tarde de louvor', 1, 'age'], ['Orações normais', 8, 'age'], ['Extras', 1, 'age']], ev: [10, 1, 0], it: [1, 1, 0], d: [12, 10, 60, 0, 60, 'R$ 5,00 por contribuinte', 60], hoje: 'quinta, 06/05/2027', so: ['Matriculadas', '30, como em março'] },
  hom: { q: [['Em comunhão', 21, 'cad'], ['Sem comunhão', 1, 'cad'], ['Congregados', 5, 'cad'], ['Total do local', 27, 'soma'], ['Matriculados', 18, 'ant'], ['Não matric.', 9, 'soma']], a: [['Casas visitadas', 4, 'age'], ['Tarde de louvor', 0, 'age'], ['Orações normais', 4, 'age'], ['Extras', 1, 'age']], ev: [5, 1, 0], it: [0, 1, 0], d: [12, 10, 40, 0, 0, '50% do total', 80], hoje: 'sábado, 08/05/2027', so: ['Matriculados', '18, como em março'] }
};
const r42Din = x => { const [c, m, o, k, u, regra, g] = x.d, mens = c * m, tot = mens + o + k + u; return { c, m, o, k, u, regra, g, mens, tot, loc: tot - g }; };
{ const ok = (n, a, b) => { if (a !== b) throw new Error(`relatório que não fecha: ${n}: ${a} × ${b}`); };
  for (const [k, x] of Object.entries(R42_REL)) { const tot = x.q.find(y => y[0] === 'Total do local'); if (tot) ok(k + ' pessoas', x.q[0][1] + x.q[1][1] + x.q[2][1], tot[1]); if (x.q[4]) ok(k + ' matrícula', x.q[4][1] + x.q[5][1], tot[1]);
    ok(k + ' cultos', x.a.filter(y => /oraç|louvor|extras/i.test(y[0])).reduce((s, y) => s + y[1], 0), x.ev[0]); ok(k + ' no cartão dos 8', (tot || x.q[0])[1], R42_8VN.find(y => y[0] === k)[1]); }
  const g = k => r42Din(R42_REL[k]); ok('Crianças', g('cri').g, g('cri').tot / 2); ok('Mocidade', g('moc').g, g('moc').tot / 4); ok('Senhoras', g('sen').g, 12 * 5); ok('Homens', g('hom').g, g('hom').tot / 2); ok('o caixa de Vila Nova', g('sen').tot, 240); }
const R42_PASSOS = (n, ok) => [['O local confere e envia', 'até 10/05'], ['A área confere e pode corrigir', 'até 15/05'], ['A Geral confirma ou corrige', 'até 20/05'], ['A Secretaria Geral confere', 'até 25/05'], ['Aceito: ninguém muda mais', '']].map((x, i) => [x[0], ok && ok[i] ? ok[i] : x[1], i < n ? 'ok' : i === n ? 'agora' : '']);
function r42Form(c, d, sobre) {
  const x = R42_REL[c], K = R42_CASAS[c], D = r42Din(x);
  const din = r42Car('Dinheiro do mês', `<small>total do mês</small> <b>${r42R(D.tot)}</b>`, r42Nf(5, [['Contribuintes', D.c, 'cai'], ['Mensalidades', D.mens, 'calc', 'r'], ['Ofertas de culto', D.o, 'cai', 'r'], ['Campanhas', D.k, 'cai', 'r'], ['Outros', D.u, 'cai', 'r']]),
    `<div class="g" style="--cols:1fr 1fr">${[['Vai para a Geral', D.g, D.regra], ['Fica no local', D.loc, 'no caixa daqui']].map(y => `<div class="parte"><span>${y[0]}<small>${y[2]}</small></span><b>${r42Ic('cadeado', 13, '#5F6673')}${r42R(y[1])}</b></div>`).join('')}</div>`,
    `<div class="lin" style="min-height:26px;border:0">${r42Ic('recibo', 16, '#1D4ED8')}<div><small>As fotos do Pix já estão no caixa: cada entrada foi lançada com a dela.</small></div><span class="dir">${r42Lk('Ver no caixa', 'r42-caixa|neide')}</span></div>`);
  const esq = r42Col(
    r42Car('Quantos são', `<small>${x.tot || 'do cadastro de Membros, hoje'}</small>`, r42Nf(x.q.length === 2 ? 4 : x.q.length, x.q)),
    r42Car('Ações', c === 'sen' ? r42Lk('Ver na agenda', 'r42-soma|lidia') : '<small>da agenda do mês</small>', r42Nf(4, x.a)),
    r42G('1fr 1fr', r42Car('Cultos e eventos', '', r42Nf(3, ['Local', 'Área', 'Geral'].map((n, i) => [n, x.ev[i], 'age']))), r42Car('Integração', '', r42Nf(3, ['Conversão', 'Reconciliação', 'De outra igreja'].map((n, i) => [n, x.it[i], 'age'])))),
    din);
  const dir = r42Col(
    x.so ? r42Car('Só falta conferir', r42Et('1', 'ouro'), r42Lin('', x.so[0], x.so[1], r42Or('ant', 1)), '<small>Mudou? Toque no número e corrija. O resto já veio pronto.</small>') : r42Car('Tudo já veio pronto', r42Ic('check', 18, '#0F766E', 2.6), '<small>Faltou alguma coisa? Anote na agenda ou no caixa, e o número muda aqui.</small>'),
    r42Car('De onde vem cada número', '', `<div class="orig">${[['cad', 'a secretaria corrige a pessoa lá'], ['age', 'o que foi anotado no mês'], ['cai', 'o que foi lançado, com a foto'], ...(x.so ? [['ant', 'mude só o que mudou']] : []), ['soma', 'o sistema soma sozinho'], ['calc', 'mensalidade e divisão']].map(y => `<div>${r42Or(y[0])}<small>${y[1]}</small></div>`).join('')}</div>`),
    r42Car('Depois de enviar', '', `<div>${r42Ps(R42_PASSOS(0))}</div>`),
    r42Bt('Enviar o relatório', 'check', 'ouro cheio', c === 'sen' ? 'r42-enviar|envia' : ''));
  return r42Tela(c, 'Relatórios', d, { sobre, t: `Relatório de abril · ${K.n}`, s: `Congregação Vila Nova · o prazo: 10/05 · hoje, ${x.hoje} · guarda sozinho`, dir: `${r42Et('rascunho', 'ouro')}<span class="so-note">${r42Bt('Imprimir', 'imprimir', '', c === 'sen' ? 'r42-papel|lidia' : '')}</span>`, avisos: { 'Relatórios': 1 } }, `<div class="g form" style="--cols:minmax(0,1fr) 290px">${esq}${dir}</div>`);
}
const r42Rel = (k, d) => r42Form(k, d);

/* ---------------- enviar e acompanhar ---------------- */
function r42Enviar(k, d) {
  if (k === 'envia') {
    const D = r42Din(R42_REL.sen), L = [['Senhoras', 46, 45], ['Cultos', 10, 9], ['Casas visitadas', 14, 12], ['Integração', 2, 3]];
    return r42Form('sen', d, r42Jan(520, '<h2>Enviar o relatório de abril?</h2>', `<div class="tab n" style="--cols:minmax(0,1fr) 50px 50px 60px"><div><span>O mês</span><span>Abril</span><span>Março</span><span></span></div>${L.map(x => `<div><span>${x[0]}</span><span><b>${x[1]}</b></span><span>${x[2]}</span><span>${r42Dif(x[1], x[2])}</span></div>`).join('')}</div>`,
      `<div>Dinheiro do mês: <b>${r42R(D.tot)}</b>. Vai para a Geral ${r42R(D.g)} e fica no local ${r42R(D.loc)}.</div>`, r42Avi('<b>Depois de enviar, a senhora não edita mais.</b> A área já pode conferir e corrigir, até 15/05; a senhora vê o que mudar.', 'ouro'), `<div class="bts">${r42Bt('Voltar e conferir', '', '', 'r42-rel|sen')}${r42Bt('Enviar', 'check', 'ouro', 'r42-enviar|foi')}</div>`));
  }
  const cor = k === 'corr';
  const passos = cor ? r42Ps(R42_PASSOS(2, ['06/05, às 15h42', '08/05, Ir. Edna'])) : r42Ps(R42_PASSOS(1, ['06/05, às 15h42']));
  const hist = [['Abril', cor ? r42Et('na Geral', 'roxo') : r42Et('na área', 'azul'), 10, 14, 2, 'R$ 240,00'], ['Março', r42Et('aceito', 'verde'), 9, 12, 3, 'R$ 225,00'], ['Fevereiro', r42Et('aceito', 'verde'), 8, 10, 1, 'R$ 210,00'], ['Janeiro', r42Et('aceito', 'verde'), 7, 9, 2, 'R$ 200,00']];
  return r42Tela('lidia', 'Relatórios', d, { t: 'Os relatórios das Senhoras de Vila Nova', s: cor ? 'hoje, sábado, 08/05/2027' : 'hoje, quinta, 06/05/2027', dir: r42Bt('Imprimir', 'imprimir', '', 'r42-papel|lidia') },
    cor ? r42Avi('<b>A área corrigiu um número.</b> Casas visitadas: era 14, ficou 12. O motivo da Ir. Edna: “2 foram com as irmãs de Cidade Jardim e já estão no relatório de lá”.', 'ouro', r42Bt('Está bem', 'check', 'mini')) : r42Avi('<b>Relatório de abril enviado.</b> A Ir. Edna, líder da Área 2, já pode conferir. A senhora não precisa fazer mais nada.', 'verde'),
    r42G('1fr 1.5fr', r42Car('Onde está o de abril', '', `<div>${passos}</div>`), r42Car('Os meses', '', r42Tab(d, 'minmax(0,1fr) 100px 60px 60px 80px 90px', ['Mês', 'Situação', 'Cultos', 'Casas', 'Integração', 'Dinheiro'], hist.map((x, i) => (cor && i === 0 ? [x[0], x[1], x[2], '<s>14</s> <b>12</b>', x[4], x[5]] : x)), l => [`${l[2]} cultos · ${l[3]} casas · ${l[5]}`, l[1]], { larga: 1 }))));
}

/* ---------------- conferir: a área, a Geral e a Secretaria Geral ---------------- */
const r42Le = (t, n, L, dir = '') => `<div class="le"><p><b>${t}</b>${dir}</p><div class="gr" style="--n:${n}">${L.map(x => `<span>${x[0]}<b>${r42N(x[1])}</b>${x[2] ? `<small>${x[2]}</small>` : ''}</span>`).join('')}</div></div>`;
const r42Fila = (t, n, L, sel, mais) => `<div class="car densa"><h3><span>${t}</span><span>${r42Et(String(n), 'azul')}</span></h3>${L.map((x, i) => r42Lin('', x[0], x[1], x[2], i === sel)).join('')}${mais ? `<small class="mais">${mais}</small>` : ''}<span class="so-cel lk">Ver os ${n}</span></div>`;
function r42Conferir(k, d) {
  const cel = ehCel(d);
  if (k === 'edna' || k === 'corrige') {
    const F = [['Cidade Jardim', '03/05', 14, 15, 1], ['Jardim Ipê', '04/05', 11, 10], ['Monte Sião', '02/05', 13, 12], ['Monte Carmelo', '05/05', 10, 10], ['Santa Rita', '04/05', 9, 9], ['Parque Verde', '05/05', 12, 12]], cor = k === 'corrige';
    const fila = r42Fila('Chegaram', 6, F.map(x => [x[0], `em ${x[1]} · ${x[2]} cultos (${r42Dif(x[2], x[3])})`, x[4] ? r42Et('olhe', 'ouro') : r42Ic('seta', 15, '#5F6673')]), 0);
    const rel = r42Car('Cidade Jardim · abril', r42Et('enviado em 03/05', 'azul'), r42Le('Quantos são', cel ? 3 : 6, [['Em comunhão', 52], ['Sem comunhão', 1], ['Congreg.', 4], ['Total', 57], ['Matricul.', 41], ['Não matric.', 16]]),
      r42Le('Ações', 4, [['Casas visitadas', cor ? '<s>21</s> <span class="cor">12</span>' : '<span class="cor">21</span>', 'março: 12'], ['Tarde de louvor', 2, 'março: 2'], ['Orações normais', 9, 'março: 9'], ['Extras', 3, 'março: 4']]),
      r42Le('Cultos, eventos e integração', 6, [['Local', 14], ['Área', 1], ['Geral', 0], ['Conversão', 2], ['Reconcil.', 0], ['Outra igreja', 1]]),
      r42Le('Dinheiro do mês', 3, [['Contrib.', 16], ['Mensalid.', 'R$ 160,00'], ['Ofertas', 'R$ 140,00'], ['Para a Geral', 'R$ 80,00'], ['No local', 'R$ 220,00']], '<small>total R$ 300,00</small>'));
    const lado = cor ? r42Car('A sua correção', r42Et('até 15/05', 'ouro'), r42Cp('Casas visitadas (era 21)', '12'), r42Cp('O motivo', '9 foram de Vila Nova e já estão no relatório de lá', '', { area: 1, foco: 1 }), r42Bt('Guardar a correção', 'check', 'ouro cheio'), r42Bt('Desfazer', '', 'cheio', 'r42-conferir|edna'), '<small>O local e a Geral do departamento veem o que mudou e o motivo.</small>')
      : r42Col(r42Avi('<b>Casas visitadas quase dobraram:</b> 21 em abril, 12 em março. O sistema só avisa; quem decide é a senhora.', 'ouro'), r42Bt('Está certo', 'check', 'ouro cheio'), r42Bt('Corrigir', 'lapis', 'cheio', 'r42-conferir|corrige'), r42Lk('Ligar para a Ir. Ana Rocha'));
    return r42Tela('edna', 'Relatórios', d, { cel: cel && cor ? 'Cidade Jardim' : undefined, volta: cel && cor, avisos: { 'Relatórios': 6 }, t: 'Conferir os relatórios de abril', s: 'a área confere e pode corrigir até 15/05; não precisa esperar o prazo do local' }, cor && cel ? '' : r42Abas([['Para conferir', 6, 'r42-conferir|edna'], ['Quem falta', 5, 'r42-cobrar|edna'], ['Já seguiram', 1]], 'Para conferir'), `<div class="g" style="--cols:250px minmax(0,1fr) 220px">${cor && cel ? '' : fila}${rel}${lado}</div>`);
  }
  const acon = L => L.map((x, i) => `<div class="ps ok"><i>${i + 1}</i><span>${x[0]}<small style="display:block;text-align:left;max-width:none">${x[1]}</small></span></div>`).join('');
  if (k === 'marlene') {
    const L = [['Campo Belo', 'Área 3 · cultos: 4, eram 9', 1], ['Santa Luzia', 'Área 4 · a área corrigiu 1 número', 1], ['Jardim das Flores', 'Área 1'], ['Sítio Novo', 'Área 1'], ['Ponte Nova', 'Área 1'], ['Vila Esperança', 'Área 1'], ['Bom Pastor', 'Área 1'], ['Rio Claro', 'Área 3'], ['Monte Horebe', 'Área 3'], ['Nova Aliança', 'Área 3'], ['Porto Seguro', 'Área 4'], ['Betel', 'Área 4']];
    return r42Tela('marlene', 'Relatórios', d, { avisos: { 'Relatórios': 12 }, t: 'Confirmar os relatórios de abril', s: 'as áreas já conferiram estes 12; a Geral confirma ou corrige até 20/05', dir: r42Bt('Confirmar os 10 sem aviso', 'check', cel ? 'cheio' : '') }, r42Abas([['Para confirmar', 12], ['Nas áreas', 6], ['Quem falta', 14, 'r42-cobrar|marlene'], ['Já seguiram', 13]], 'Para confirmar'),
      r42G('1fr 1.25fr', r42Fila('Chegaram à Geral', 12, L.map(x => [x[0], x[2] ? x[1] : `${x[1]} · sem mudança`, x[2] ? r42Et('olhe', 'ouro') : r42Ic('seta', 15, '#5F6673')]), 0),
        r42Col(r42Car('Campo Belo · o que aconteceu', r42Et('na Geral', 'roxo'), `<div>${acon([['Enviou o relatório', 'Ir. Nair Lopes, líder local · 03/05, 19h40'], ['Conferiu, sem mudar nada', 'Ir. Míriam Lopes, Área 3 · 05/05, 08h15']])}</div>`, r42Avi('<b>Cultos caíram de 9 para 4.</b> A Ir. Nair escreveu: “o templo ficou em obra duas semanas”.', 'ouro'), r42Par('1.4fr 1fr', r42Bt('Confirmar', 'check', 'ouro cheio'), r42Bt('Corrigir', 'lapis', 'cheio')), '<small>O que a senhora não confirmar até 20/05 segue assim mesmo à Secretaria Geral.</small>'),
          r42Car('O relatório', r42Lk('Abrir inteiro'), r42Le('Quantos são', 4, [['Em comunhão', 22], ['Sem comunhão', 1], ['Congregadas', 3], ['Total', 26]]), r42Le('O mês', 4, [['Cultos', '<span class="cor">4</span>', 'março: 9'], ['Casas visitadas', 3, 'março: 8'], ['Integração', 0, 'março: 1'], ['Dinheiro', 'R$ 90,00', 'março: R$ 110,00']])))));
  }
  const Q = [['Mocidade · Betel', 'sem mudança', 0], ['Mocidade · Jardim Ipê', 'sem mudança', 0], ['Mocidade · Monte Sião', '1 correção da área', 0], ['Mocidade · Campo Belo', 'sem mudança', 0], ['Crianças · Rio Claro', 'sem mudança', 0], ['Crianças · Sede', 'sem mudança', 0], ['Crianças · Santa Luzia', 'sem mudança', 0], ['Senhoras · Nova Aliança', 'sem mudança', 0], ['Senhoras · Sede', 'sem mudança', 0], ['Homens · Porto Seguro', 'visitas: 30, eram 4', 1]];
  const certo = (a, b) => `<div class="certo">${r42Ic('check', 17, '#166534', 2.6)}<span><b>${a}</b> ${b}</span></div>`;
  return r42Tela('sg', 'Relatórios do mês', d, { avisos: { 'Relatórios do mês': 18 }, t: 'A conferência simples · abril', s: 'as lideranças gerais já confirmaram; a Secretaria Geral confere até 25/05', dir: r42Bt('Aceitar os 17 sem aviso', 'check', cel ? 'cheio' : '') }, r42Abas([['Para aceitar', 18], ['No caminho', 183], ['Quem falta', 135, 'r42-cobrar|sg'], ['Aceitos', 24]], 'Para aceitar'),
    r42G('1fr 1.25fr', r42Fila('Os 8 departamentos e secretarias', 18, Q.map(x => [x[0], x[1], x[2] ? r42Et('olhe', 'ouro') : r42Et('pronto', 'verde')]), 2, 'e mais 8: Missões 3, Ação da Fé 1, Escola Bíblica 4'),
      r42Col(r42Car('Mocidade de Monte Sião', r42Et('na Secretaria Geral', 'roxo'), certo('O dinheiro, pela regra:', 'R$ 395,00 no mês; 25% (R$ 98,75) para a Geral'), certo('As entradas', 'estão no caixa, cada uma com a foto'), certo('Nenhum número fora do comum', 'perto de março'), certo('1 correção da área,', 'com o motivo; a Geral do departamento confirmou'),
        `<div class="bts">${r42Bt('Aceitar e travar', 'cadeado', 'ouro')}${r42Bt('Corrigir', 'lapis')}${r42Bt('Devolver à Geral', 'voltar', 'verm')}</div>`, '<small>Aceito, ninguém muda mais. Corrigir pede o motivo, e trava. Devolver: com o motivo, 3 dias à Geral do departamento.</small>'),
        r42Car('O relatório', r42Lk('Abrir inteiro'), r42Le('Quantos são', 4, [['Em comunhão', 41], ['Sem comunhão', 2], ['Congregados', 9], ['Total', 52]]), r42Le('O mês', 4, [['Cultos', 11, 'março: 10'], ['Casas visitadas', '<s>16</s> <span class="cor">14</span>', 'março: 13'], ['Evangelizados', 22, 'março: 18'], ['Integração', 2, 'março: 2']])))));
}

/* ---------------- quem falta, e a cobrança ---------------- */
const r42Msg = (t, para) => r42Car('O lembrete que vai', r42Lk('Mudar o texto'), `<div class="msg">${t}</div>`, `<small>${para}</small>`);
function r42Cobrar(k, d) {
  if (k === 'sg') {
    const L = R42_OITO.map(x => [x[0], 45 - x[3]]), tot = L.reduce((s, x) => s + x[1], 0);
    return r42Tela('sg', 'Relatórios do mês', d, { avisos: { 'Relatórios do mês': 18 }, t: 'Quem ainda não mandou abril', s: `${tot} relatórios dos 360 · o prazo do local é 10/05, faltam 4 dias`, dir: r42Bt('Lembrar todos', 'sino', 'ouro') }, r42Abas([['Para aceitar', 18, 'r42-conferir|sg'], ['No caminho', 183], ['Quem falta', tot], ['Aceitos', 24]], 'Quem falta'),
      r42G('1.3fr 1fr', r42Car('Faltam, em cada um', '<small>de 45 congregações</small>', ...[...L].sort((a, b) => b[1] - a[1]).map(x => `<div class="falta">${r42Sig(x[0])}<b>${R42_CASAS[x[0]].n}</b>${r42Prog(x[1], 45)}<b class="qt">${x[1]}</b>${r42Lk('Lembrar')}</div>`)),
        r42Col(r42Msg('Paz do Senhor. O relatório de abril da <b>Família</b> de <b>Monte Sião</b> ainda não chegou. O prazo é 10/05. Abra a sua página e toque em “Relatórios”.', 'Vai pelo aviso do sistema e pelo e-mail, com o nome de cada congregação.'), r42Avi('Sem líder local, o lembrete vai ao dirigente. O sistema também lembra sozinho 5 dias antes e no dia do prazo.'))));
  }
  const ger = k === 'marlene', A = R42_AREAS.map((x, i) => [x[0], R42_TLID[i][6], x[6], x[7]]);
  const F = [['Bela Vista', 'não começou', 'sem líder: vai ao dirigente, Pb. Caio Mendes', 'verm'], ['Vale da Bênção', 'não começou', 'sem líder: vai ao dirigente, Ev. Nelson Prado', 'verm'], ['Recanto', 'não começou', 'vai à Ir. Ester Gomes', 'verm'], ['Vila Nova', 'rascunho', 'vai à Ir. Lídia Campos · falta só enviar', 'ouro'], ['Boas Novas', 'rascunho', 'vai à Ir. Marta Lins · falta conferir', 'ouro']];
  const lista = ger ? r42Car('Por área', r42Et('14 de 45', 'ouro'), ...A.map(x => r42Lin(r42Sig(x[0].slice(-1), 1), x[0], `${x[1]} · ${x[3]} não ${x[3] === 1 ? 'começou' : 'começaram'}, ${x[2]} em rascunho`, r42Bt('Lembrar', 'sino', 'mini')))) : r42Car('Faltam 5 de 12', '', ...F.map(x => r42Lin('', x[0], x[2], r42Et(x[1], x[3]))));
  return r42Tela(k, 'Relatórios', d, { avisos: { 'Relatórios': ger ? 12 : 6 }, t: 'Quem ainda não mandou abril', s: `${ger ? 'a Igreja toda' : 'Área 2'} · o prazo do local é 10/05, faltam 4 dias`, dir: r42Bt(ger ? 'Lembrar os 14' : 'Lembrar os 5', 'sino', 'ouro') }, r42Abas(ger ? [['Para confirmar', 12, 'r42-conferir|marlene'], ['Nas áreas', 6], ['Quem falta', 14], ['Já seguiram', 13]] : [['Para conferir', 6, 'r42-conferir|edna'], ['Quem falta', 5], ['Já seguiram', 1]], 'Quem falta'),
    r42G('1.3fr 1fr', lista, r42Col(r42Msg(`Paz do Senhor, Ir. ${ger ? 'Ester' : 'Lídia'}. O relatório de abril das <b>Senhoras</b> de <b>${ger ? 'Recanto' : 'Vila Nova'}</b> ${ger ? 'ainda não começou' : 'está pronto, falta só enviar'}. O prazo é 10/05.`, 'Vai pelo aviso do sistema e pelo e-mail.'), ger ? r42Avi('A líder de área recebe a lista das congregações dela. Assim ninguém cobra duas vezes a mesma pessoa.') : r42Avi('Passou do prazo e ninguém preencheu? A senhora pode preencher pela congregação, e o relatório mostra que foi a área.', '', r42Bt('Preencher por uma', 'lapis', 'mini')))));
}

/* ---------------- o relatório impresso ---------------- */
const R42_INT = { 'Área 1': 13, 'Área 2': 16, 'Área 3': 9, 'Área 4': 16 }; // a integração de março: 54
if (Object.values(R42_INT).reduce((a, b) => a + b, 0) !== 54 || r42Soma(R42_AREAS, 10) !== 522) throw new Error('a integração ou as casas de março não fecham');
function r42Papel(k, d) {
  const cab = (t, s) => `<div class="cab"><img src="logo.png" alt="" style="width:44px;height:44px"><div><h2>${t}</h2><small>${s}</small></div></div>`, ass = L => `<div class="ass">${L.map(x => `<span>${x[0]}<br><small>${x[1]}</small></span>`).join('')}</div>`;
  const bt = `<span class="so-note">${r42Bt('Guardar em PDF', 'doc')}</span>${r42Bt('Imprimir', 'imprimir', 'ouro')}`;
  if (k === 'lidia') {
    const x = R42_REL.sen, D = r42Din(x);
    return r42Tela('lidia', 'Relatórios', d, { t: 'O relatório de abril, no papel', s: 'uma folha só; sai igual ao que está no sistema', dir: bt }, `<div class="papel folha">${cab('Relatório mensal das Senhoras (USADESPA)', 'Congregação Vila Nova · Área 2 · abril de 2027')}${r42Le('Quantas são', 6, x.q.map(y => y.slice(0, 2)))}${r42Le('Ações', 4, x.a.map(y => y.slice(0, 2)))}${r42Le('Cultos e eventos · integração', 6, [['Local', 10], ['Área', 1], ['Geral', 0], ['Conversão', 1], ['Reconciliação', 1], ['De outra igreja', 0]])}${r42Le('Dinheiro do mês', 5, [['Mensalidades (12)', r42R(D.mens)], ['Ofertas de culto', r42R(D.o)], ['Campanhas', r42R(D.k)], ['Outros', r42R(D.u)], ['Total', r42R(D.tot)]])}<div>Vai para a Geral: <b>${r42R(D.g)}</b> (R$ 5,00 por contribuinte). Fica no local: <b>${r42R(D.loc)}</b>, na conta da igreja.</div>${ass([['Ir. Lídia Campos', 'líder local'], ['Ir. Neide Amaral', 'tesoureira local'], ['Pr. Abel Nogueira', 'dirigente']])}</div>`);
  }
  const T = R42_AREAS.map(x => [x[0], x[1], x[2] + x[3] + x[4], x[8], x[9], x[10], R42_INT[x[0]]]), s = i => r42Soma(T, i), linha = x => [x[0], x[1], x[2], x[3], r42Dif(x[3], x[4]), x[5], x[6]], tot = ['A Igreja toda', s(1), s(2), s(3), s(4), s(5), s(6)];
  const tab = `<div class="tab n larga" style="--cols:minmax(0,1.3fr) repeat(6,minmax(0,1fr))"><div>${['Área', 'Congreg.', 'Senhoras', 'Cultos', 'Sobre fev.', 'Casas', 'Integração'].map(x => `<span>${x}</span>`).join('')}</div>${[...T, tot].map((x, i) => `<div class="${i === T.length ? 'tot' : ''}">${linha(x).map(y => `<span>${r42N(y)}</span>`).join('')}</div>`).join('')}</div>`;
  const cels = [...T, tot].map(x => r42Lin('', x[0], `${x[1]} congregações · ${r42N(x[2])} senhoras · ${x[5]} casas · integração ${x[6]}`, `<b>${x[3]}</b> ${r42Dif(x[3], x[4])}`)).join('');
  return r42Tela('marlene', 'Relatórios', d, { t: 'O relatório de março da Geral, no papel', s: 'a soma das 45 congregações, já aceita pela Secretaria Geral', dir: bt }, `<div class="papel folha">${cab('Relatório geral das Senhoras (USADESPA)', 'a Igreja toda · março de 2027 · 45 de 45 relatórios aceitos')}${ehCel(d) ? `<div>${cels}</div>` : tab}<div>O que mais cresceu: <b>Área 2 e Área 4</b>, 8 cultos a mais cada uma. O que pede cuidado: <b>Área 3</b>, 2 cultos e 5 casas a menos que em fevereiro.</div>${ass([['Ir. Marlene Duarte', 'líder geral'], ['Ir. Vera Brito', 'tesoureira geral'], ['Miriam Costa', 'Secretaria Geral']])}</div>`);
}

/* ---------------- o que cada relatório pede, lado a lado ---------------- */
const R42_CAMPOS = [ // [grupo, campo, crianças, mocidade, senhoras, homens]
  ['Quantos são', 'Em comunhão', '', 'cad', 'cad', 'cad'], ['', 'Sem comunhão', '', 'cad', 'cad', 'cad'], ['', 'Congregados', 'cad', 'cad', 'cad', 'cad'], ['', 'Visitantes', 'age', '', '', ''], ['', 'Matriculados', '', '', 'ant', 'ant'], ['', 'Não matriculados', '', '', 'soma', 'soma'],
  ['Ações', 'Casas visitadas', 'age', 'age', 'age', 'age'], ['', 'Crianças ou jovens evangelizados', 'age', 'age', '', ''], ['', 'Tarde de louvor', '', '', 'age', 'age'], ['', 'Orações normais', 'age', 'age', 'age', 'age'], ['', 'Extras', 'age', 'age', 'age', 'age'],
  ['Iguais em todos', 'Cultos e eventos: local, área e Geral', 'age', 'age', 'age', 'age'], ['', 'Integração: conversão, reconciliação, de outra igreja', 'age', 'age', 'age', 'age'],
  ['Dinheiro', 'Contribuintes', 'cai', 'cai', 'cai', 'cai'], ['', 'Mensalidades; vai para a Geral; fica no local', 'calc', 'calc', 'calc', 'calc'], ['', 'Ofertas de culto, campanhas e outros', 'cai', 'cai', 'cai', 'cai']
];
function r42Campos(k, d) {
  const cel = ehCel(d), abas = r42Abas([['O que cada um pede', '', 'r42-campos|sg'], ['Mensalidade, divisão e prazos', '', 'r42-campos|regra'], ['Quem pode o quê', '', 'r42-quem|sg']], k === 'sg' ? 'O que cada um pede' : 'Mensalidade, divisão e prazos');
  if (k === 'regra') {
    const L = [['cri', 'R$ 10,00', '50% do total', 100], ['moc', 'R$ 10,00', '25% do total', 50], ['sen', 'R$ 10,00', 'R$ 5,00 por contribuinte', 60], ['hom', 'R$ 10,00', '50% do total', 100]];
    return r42Tela('sg', 'Campos e prazos', d, { t: 'Mensalidade, divisão e prazos', s: 'a conta é do sistema: ninguém digita a parte da Geral nem a do local' }, abas,
      r42G('1.6fr 1fr', r42Tab(d, '34px 84px 92px minmax(0,1fr) 160px 46px', ['', 'Departamento', 'Mensalidade', 'Vai para a Geral', 'Exemplo: R$ 200,00', ''], L.map(x => [r42Sig(x[0]), `<b>${R42_CASAS[x[0]].n}</b>`, x[1], x[2], `${r42R(x[3])} · ${r42R(200 - x[3])}`, r42Lk('Mudar')]), (l, i) => [`<b>${R42_CASAS[L[i][0]].n}</b> · mensalidade ${l[2]}<br>para a Geral: ${l[3]}`, l[5]], { larga: 1 }),
        r42Car('Os prazos, no mês seguinte', r42Lk('Mudar'), ...[['10', 'O local envia'], ['15', 'A área confere'], ['20', 'A Geral confirma'], ['25', 'A Secretaria Geral aceita']].map(x => r42Lin(r42Dia(x[0], 'dia'), x[1], '')))),
      r42Avi('Mudou a divisão? Vale a partir do mês seguinte; os meses aceitos não mudam. O exemplo das Senhoras é com 12 contribuintes.'));
  }
  const ds = ['cri', 'moc', 'sen', 'hom'];
  const leg = `<div class="orig deitado">${[['cad', 'não se digita'], ['age', 'do que foi anotado'], ['cai', 'do que foi lançado'], ['ant', 'muda só o que mudou'], ['soma', 'o sistema soma'], ['calc', 'mensalidade e divisão']].map(y => `<div>${r42Or(y[0])}<small>${y[1]}</small></div>`).join('')}</div>`;
  const mat = cel ? r42Seg(ds.map(c => R42_CASAS[c].n), 'Senhoras') + r42Car('As Senhoras', '<small>toque em outro para trocar</small>', ...R42_CAMPOS.filter(x => x[4]).map(x => r42Lin('', x[1], '', r42Or(x[4]))))
    : `<div class="tab mat" style="--cols:106px minmax(0,1.5fr) repeat(4,minmax(0,.62fr))"><div><span></span><span>O que o relatório pede</span>${ds.map(c => `<span>${R42_CASAS[c].n}</span>`).join('')}</div>${R42_CAMPOS.map(x => `<div class="${x[0] ? 'gru' : ''}"><span>${x[0]}</span><span>${x[1]}</span>${[2, 3, 4, 5].map(i => `<span>${x[i] ? r42Or(x[i]) : '<small>não pede</small>'}</span>`).join('')}</div>`).join('')}</div>`;
  return r42Tela('sg', 'Campos e prazos', d, { t: 'O que cada relatório pede', s: 'os 4 departamentos lado a lado, e de onde vem cada número', dir: r42Bt('Campo novo', 'mais', 'ouro') }, abas, leg, mat);
}
