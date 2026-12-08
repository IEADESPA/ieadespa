/* ---------------- 2. O ENDEREÇO E O CONTATO DA CONGREGAÇÃO, MUDAR O PONTO DE CULTO E O "CONGREGAÇÃO NOVA" NO CELULAR (#87, F2) ---------------- */
// A ficha aprovada (r32-ficha) tem o cartão "Endereço e contato" com "Editar ›", que abre a aba "Endereço e site" da ficha,
// sem desenho próprio. Construído no ramo v10-estrutura-f8 (04/12): o formulário à esquerda (o endereço, o bairro, o CEP, a
// cidade, o estado e o telefone da secretaria) e "como o site mostra" à direita. Aqui com o que a 33 aprovou: o bairro se
// escolhe na lista fixa da cidade (a mesma da ficha do membro) e o CEP geral da cidade (68515-000) não diz a rua; o lugar no
// mapa se muda no Mapa aprovado. Quem muda: a congregação (o dirigente e a secretaria), a área nas congregações dela e a
// Geral em todas; o site muda sozinho. Também sem desenho próprio: mudar um ponto de culto que já existe (o mesmo
// formulário do ponto novo da 35, com "Guardar" e "Encerrar") e o lugar do "Congregação nova" no celular. Hoje: 01/02/2027.
const R37_END_HOJE = '01/02/2027';
// a tela da Estrutura: a congregação com a secretaria (Débora), a área e a Geral (a Ester, como na 36)
const r37EsEnd = (p, k, ativo, conteudo, trilha) => (k === 'geral' ? r36Es(p, 'geral', ativo, conteudo, trilha) : r35Es(p, k, ativo, conteudo, trilha, k === 'local' ? R32_USU.sec : undefined));
// o cabeçalho da ficha da congregação, com as abas da r32 e "Endereço e site" aberta
const R37_CONG = { local: ['Vila Nova', '7', 'Área 2 · aberta em 14/03/1998 · dados conferidos em 14/05/2026'], area: ['Monte Sião', '12', 'Área 2 · sem dirigente · aberta em 09/09/2004'], geral: ['Vila Nova', '7', 'Área 2 · aberta em 14/03/1998 · dados conferidos em 14/05/2026'] };
function r37FichaCab(p, k) {
  const c = R37_CONG[k];
  const sel = k === 'local' ? '' : `<span style="height:40px;padding:0 12px;border-radius:10px;border:1px solid ${p.campoBorda};display:flex;align-items:center;gap:8px;font-size:13.5px;color:${p.titulo};white-space:nowrap">${ic('igreja', p.icone, 16, 2)}<span style="color:${p.suave}">Vendo:</span><strong>${c[0]}</strong>${ic('setaBaixo', p.icone, 14, 2)}</span>`;
  return `${r18Tit(p, `${c[0]} · congregação nº ${c[1]}`, c[2], `${sel}${m8Linha(p, 'Ver no site', 'globo')}`)}${r37Abas(p, [['Resumo'], ['Diretoria'], ['Cultos e pontos de culto'], ['Endereço e site'], ['Histórico']], 'Endereço e site', R32_VERDE)}`;
}
// os dados de cada congregação: [rua e número, bairro, CEP, cidade, UF, telefone]
const R37_END = { local: ['Rua Sete, 410', 'Vila Nova', '68515-000', 'Parauapebas', 'PA', '(94) 99100-0707'], area: ['Rua das Palmeiras, 88', 'Monte Sião', '68515-000', 'Parauapebas', 'PA', '(94) 99230-1144'], geral: ['Rua Sete, 410', 'Vila Nova', '68515-000', 'Parauapebas', 'PA', '(94) 99100-0707'] };
const R37_SITE_CULTOS = { local: 'Domingo, 8h30: Escola Bíblica Dominical · 18h: Culto da família · Terça, 19h30: Culto de oração · Quinta, 19h30: Culto de ensino · Sábado, 19h30: Jovens', area: 'Domingo, 8h30: Escola Bíblica Dominical · 18h: Culto da família · Quarta, 19h30: Culto de oração · Sábado, 19h30: Culto de jovens' };
// a lista aberta da escolha do bairro (a lista fixa da cidade, como na ficha do membro da 33)
function r37Bairros(p, cel) {
  const L = [['Vila Nova', 1], ['Vila Nova II', 0], ['Vale do Sol', 0], ['Novo Horizonte', 0]];
  return `<div style="display:flex;flex-direction:column;gap:4px;min-width:0"><span style="font-size:12.5px;font-weight:600;color:${p.titulo}">Bairro<span style="color:${m8Verm(p)}">*</span><span style="font-weight:400;color:${p.suave}"> · da lista de Parauapebas</span></span><div style="border:2px solid #FFB800;border-radius:10px;background:${p.sup};overflow:hidden"><div style="display:flex;align-items:center;gap:8px;height:36px;padding:0 10px;border-bottom:1px solid ${p.linha};font-size:13.5px;color:${p.texto}">${ic('busca', p.suave, 15, 2)}vila<span style="width:1.5px;height:16px;background:${p.titulo}"></span></div>${L.slice(0, cel ? 3 : 4).map((x, i) => `<div style="display:flex;align-items:center;gap:8px;height:32px;padding:0 10px;font-size:13px;${x[1] ? `background:${p.e ? '#3A2E0B' : '#FFF8E1'};font-weight:700;color:${p.titulo};` : `color:${p.texto};`}${i ? `border-top:1px solid ${p.linha};` : ''}">${ic('casas', x[1] ? R32_VERDE : p.suave, 14, 2)}<span style="flex:1">${x[0]}</span>${x[1] ? ic('check', R32_VERDE, 14, 2.4) : ''}</div>`).join('')}<div style="padding:6px 10px;border-top:1px solid ${p.linha};font-size:12px;color:${p.link};font-weight:700">Não achei o bairro: pedir à Geral</div></div></div>`;
}
// o formulário do endereço e do contato
function r37EndForm(p, k, cel, o = {}) {
  const e = R37_END[k];
  const bairro = o.lista ? r37Bairros(p, cel) : r37Campo(p, 'Bairro', e[1], { obrig: 1, icone: 'casas', nota: 'da lista', dir: ic('setaBaixo', p.suave, 14, 2) });
  const cep = o.erroCep ? r37Campo(p, 'CEP', '68515-00', { erro: 'O CEP tem 8 números' }) : r37Campo(p, 'CEP', e[2], { dica: cel ? '' : 'o CEP geral da cidade: o site mostra a rua escrita' });
  const campos = `${r37Campo(p, 'Endereço', e[0], { obrig: 1, icone: 'casa', nota: 'a rua e o número' })}<div style="display:grid;grid-template-columns:${cel ? '1fr' : '1.3fr 1fr'};gap:10px;align-items:start">${bairro}${cel ? '' : cep}</div>${cel ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${cep}${r37Campo(p, 'Telefone', e[5], { icone: 'celular' })}</div>` : `<div style="display:grid;grid-template-columns:1fr 1fr 70px;gap:10px">${r37Campo(p, 'Telefone', e[5], { icone: 'celular', nota: 'da secretaria', foco: o.foco })}${r37Campo(p, 'Cidade', e[3])}${r37Campo(p, 'Estado', e[4])}</div>`}`;
  const mapa = `<div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:${p.fundo};border:1px solid ${p.borda}">${ic('mapa', R32_VERDE, 17, 2)}<span style="flex:1;min-width:0;font-size:12.5px;color:${p.texto};line-height:1.35"><strong style="color:${p.titulo}">O lugar no mapa</strong>${cel ? '' : ' · o alfinete da igreja, posto em 14/05/2026'}</span>${r28Mais(p, 'Mudar no mapa ›')}</div>`;
  return r32Car(p, 'Endereço e contato', o.lista || o.erroCep ? r18Etiq(p, 'editando', 'ouro') : '', `<div style="display:flex;flex-direction:column;gap:10px;padding-top:4px">${campos}${mapa}${r21Ouro(p, 'Guardar', 'check', cel ? 44 : 42)}</div>`, cel);
}
// "como o site mostra" (só o que o site mostra: sem o endereço da casa dos pontos de culto)
function r37EndSite(p, k, cel) {
  const e = R37_END[k], c = R37_CONG[k];
  const pontos = k === 'area' ? '' : `<br><span style="color:#5F6673">Pontos de culto:</span> Altamira, quinta, às 19h30 · Nova Carajás, sábado, às 19h`;
  return `<div style="border:1px solid ${p.borda};border-radius:12px;overflow:hidden;background:#FFFFFF;flex:none"><div style="display:flex;align-items:center;gap:8px;padding:6px 12px;background:#0A2342">${logo(18)}<span style="flex:1;min-width:0;font-size:11.5px;color:#C9D4E3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">ieadespa.org.br/${c[0].toLowerCase().replace(/ /g, '-').replace('ã', 'a')} · como aparece no site</span></div><div style="padding:8px 12px;font-size:12.5px;line-height:1.5;color:#3B4A63"><strong style="color:#0A2342">Congregação ${c[0]}</strong><br>${e[0]} · bairro ${e[1]}<br>${e[3]} - ${e[4]} · ${e[2]} · ${e[5]}${cel ? '' : `<br>${R37_SITE_CULTOS[k === 'area' ? 'area' : 'local']}${pontos}`}</div></div>`;
}
function r37Endereco(p, k, cel, o = {}) {
  const nota = r20Nota(p, 'O site mostra o endereço, o telefone e os cultos daqui, e muda sozinho quando você guarda. Os cultos se mudam em “Cultos e pontos de culto”.');
  const quem = k === 'local' ? r20Nota(p, 'Mudam o endereço: o dirigente e a secretaria de Vila Nova, o pastor da Área 2 e a Secretaria Geral.') : k === 'area' ? r16aAviso(p, '<strong>Monte Sião está sem dirigente:</strong> enquanto isso, a área cuida da ficha, com o endereço.', 'alerta') : '';
  const hist = k === 'geral' ? r32Car(p, 'Quem mudou o endereço', '', r31Fatos(p, [['14/05/2026', 'Débora Lima: o telefone, de (94) 3346-1020 para (94) 99100-0707'], ['02/03/2025', 'Secretaria Geral: o bairro, da lista']], cel)) : '';
  if (cel) return r32EsCel(p, 'Ficha da congregação', `<div style="display:flex;align-items:baseline;gap:8px"><strong style="font-size:17px;color:${p.titulo}">${R37_CONG[k][0]} · nº ${R37_CONG[k][1]}</strong><span style="font-size:12px;color:${p.suave}">Área 2</span></div>${r37Pils(p, [['Resumo'], ['Diretoria'], ['Cultos'], ['Endereço']], 'Endereço')}${r37EndForm(p, k, 1, o)}${o.lista ? '' : r37EndSite(p, k, 1)}`);
  return r37EsEnd(p, k, 'Ficha da congregação', `${r37FichaCab(p, k)}${r17Dois(r37EndForm(p, k, 0, o), r18Col(r37EndSite(p, k, 0), nota, quem, hist), '1fr 1fr')}`, k === 'local' ? ['Vila Nova', 'Endereço e site'] : ['Congregações', R37_CONG[k][0], 'Endereço e site']);
}
// mudar um ponto de culto que já existe (o formulário do ponto novo da 35, preenchido)
function r37Ponto(p, cel) {
  const campos = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${r37Campo(p, 'Bairro', 'Altamira', { icone: 'casas', nota: cel ? '' : 'da lista', obrig: 1 })}${r37Campo(p, 'Dia e hora', 'Quinta, 19h30', { icone: 'relogio', obrig: 1 })}</div>${r37Campo(p, 'Responsável', 'Dc. Otávio Lima', { icone: 'pessoa', obrig: 1 })}${r37Campo(p, 'Endereço da casa', 'Rua do Cedro, 25 · casa do irmão Jair', { icone: 'cadeado', nota: 'só a liderança vê', foco: 1 })}`;
  const antes = r20Nota(p, 'Antes: na casa da irmã Lúcia. Mudou de casa em janeiro.');
  const site = `<div style="border:1px solid ${p.borda};border-radius:12px;overflow:hidden;background:#FFFFFF;flex:none"><div style="display:flex;align-items:center;gap:8px;padding:6px 12px;background:#0A2342">${logo(18)}<span style="font-size:11.5px;color:#C9D4E3">como aparece no site</span></div><div style="padding:6px 12px;font-size:12.5px;line-height:1.5;color:#3B4A63"><strong style="color:#0A2342">Ponto de culto em Altamira</strong> · quinta, às 19h30<br>Sem o endereço da casa.</div></div>`;
  const encerrar = r32Car(p, 'O ponto parou de acontecer?', '', `<div style="font-size:12.5px;line-height:1.45;color:${p.texto}">Encerrar tira o ponto do site e da agenda. Os membros que vão a ele continuam em Vila Nova. Se ele virou congregação, quem cadastra é a Geral.</div><div style="display:grid;grid-template-columns:1fr auto;gap:10px;align-items:end">${r37Campo(p, 'A partir de', '01/03/2027', { icone: 'calendario' })}${r37Verm(p, 'Encerrar este ponto', '', 38)}</div>`, cel);
  if (cel) return r32EsCel(p, 'Mudar o ponto', `${campos}${antes}${site}${r21Ouro(p, 'Guardar o ponto', 'check', 44)}${r28Mais(p, 'Encerrar este ponto ›')}`);
  const tit = r18Tit(p, 'Mudar o ponto de culto de Altamira', `ligado a Vila Nova desde 2019 · ${R37_END_HOJE}`, m8Linha(p, 'Cancelar', 'voltar'));
  return r35Es(p, 'local', 'Cultos e pontos', `${tit}${r17Dois(r32Car(p, 'O ponto de culto', r18Etiq(p, 'mudando', 'ouro'), `<div style="display:flex;flex-direction:column;gap:10px;padding-top:4px">${campos}${antes}${r21Ouro(p, 'Guardar o ponto', 'check', 42)}</div>`), r18Col(site, encerrar, r20Nota(p, 'Muda: o dirigente e a secretaria de Vila Nova, a área e a Geral. O site muda sozinho quando guarda.')), '1.2fr 1fr')}`, ['Vila Nova', 'Cultos e pontos', 'Mudar o ponto'], R32_USU.sec);
}
// as áreas e os números (a 35, aprovada): no celular, "Congregação nova" no alto, longe da barra do telefone
function r37Areas(p, cel) {
  const lista = R35_AREAS.map((x, i) => r28Pes(p, r35Num(p, x[0], i === 0), x[1], `${x[2]} · ${x[3]} ${x[3] === 1 ? 'congregação' : 'congregações'}`, cel ? r28Mais(p, '›') : '', { i, alt: cel ? 40 : 42, sel: !cel && i === 1 })).join('');
  if (cel) return r32EsCel(p, 'Áreas e números', `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${[['9', 'áreas'], ['45', 'congregações'], ['46', 'o próximo nº']].map(x => `<div style="background:${p.sup};border:1px solid ${p.borda};border-radius:12px;padding:7px 10px;line-height:1.2"><strong style="display:block;font-size:17px;color:${p.titulo}">${x[0]}</strong><span style="font-size:11.5px;color:${p.suave}">${x[1]}</span></div>`).join('')}</div><div style="display:flex;gap:8px">${r21Ouro(p, 'Congregação nova', 'mais', 42).replace('justify-content:center', 'justify-content:center;flex:1.4')}${r28Bt(p, 'Área nova', 'mais')}</div>${r32Car(p, 'As áreas', '', lista, 1)}`);
  const aberta = r32Car(p, 'Área 2 · 12 congregações, pelo número', r28Mais(p, 'Mudar o pastor'), `<div style="display:grid;grid-template-columns:1fr 1fr;column-gap:18px">${R35_A2.map((x, i) => r28Pes(p, r35Num(p, x[0]), x[1], x[2], '', { i: i > 1, alt: 40 })).join('')}</div>`);
  const tit = r18Tit(p, 'As áreas e os números', `9 áreas · 45 congregações · o próximo número é o 46 · ${R37_END_HOJE}`, `${m8Linha(p, '+ Área nova', '')}${r21Ouro(p, 'Congregação nova', 'mais', 40)}`);
  return r36Es(p, 'geral', 'Áreas e números', `${tit}${r16aAviso(p, '<strong>No notebook, nada muda:</strong> “Congregação nova” e “+ Área nova” ficam no alto, à direita, como aprovado. Troque para o celular para ver o lugar novo.')}${r17Dois(r32Car(p, 'As áreas', '', lista), aberta, '1fr 1.45fr')}`, ['Áreas e números']);
}
function r37EndTela(p, k, d) {
  const cel = ehCel(d);
  if (k === 'ponto') return r37Ponto(p, cel);
  if (k === 'areas') return r37Areas(p, cel);
  if (k === 'bairro') return r37Endereco(p, 'local', cel, { lista: 1, erroCep: 1 });
  return r37Endereco(p, k, cel, { foco: k === 'local' });
}
const PERFIS37_END = [['local', 'Secretaria de Vila Nova · o endereço e o site'], ['bairro', 'Secretaria de Vila Nova · escolhendo o bairro (e um erro)'], ['area', 'Pastor da Área 2 · Monte Sião, sem dirigente'], ['geral', 'Secretaria Geral · com quem mudou'], ['ponto', 'Secretaria de Vila Nova · mudar um ponto de culto'], ['areas', 'Secretaria Geral · “Congregação nova” no celular']];
