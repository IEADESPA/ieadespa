/* ---------------- 4. O NOME E O "COMO CHEGAR": "ENDEREÇO E SITE" DA CONGREGAÇÃO E A FICHA DA ÁREA ---------------- */
// A tela construída e no ar (front/src/estrutura/telas/EnderecoESite.svelte, r37 com a observação dele: não há alfinete, o lugar é o link do
// Google Maps, e só a Secretaria Geral o põe) ganha dois campos: "Nome da congregação" (só a Geral muda; os outros veem com o cadeado) e
// "Como chegar" (muda quem muda o endereço; o site já tem o lugar dele). Na ficha da área, "Mudar o nome", só da Geral.
const R40_END = {
  geral: { nome: 'Vila Nova', n: '7', novo: 'Vila Nova II', como: 'Entrada pela lateral, ao lado da padaria' },
  local: { nome: 'Vila Nova', n: '7', como: 'Entrada pela lateral, ao lado da padaria' },
  area: { nome: 'Monte Sião', n: '12', como: '' }
};
function r40EndForm(p, k, cel) {
  const e = R37_END[k], x = R40_END[k], g = k === 'geral';
  const nome = g ? r37Campo(p, 'Nome da congregação', x.novo, { obrig: 1, foco: 1, icone: 'igreja', dir: cel ? '' : `<span style="font-size:12px;color:${p.suave}">era ${x.nome}</span>` }) : r40Trava(p, 'Nome da congregação', x.nome, 'só a Geral muda');
  const como = r37Campo(p, 'Como chegar', x.como || (cel ? 'Uma dica para quem vem' : 'Escreva uma dica para quem vem pela primeira vez'), { icone: 'mapa', foco: k === 'local', vazio: !x.como, nota: 'se precisar', dica: cel ? '' : 'Uma frase curta. Aparece no site, embaixo do endereço.' });
  const bairro = r37Campo(p, 'Bairro', e[1], { obrig: 1, icone: 'casas', nota: cel ? '' : 'da lista', dir: ic('setaBaixo', p.suave, 14, 2) });
  const cep = r37Campo(p, 'CEP', e[2]), tel = r37Campo(p, 'Telefone', e[5], { icone: 'celular' });
  const end = r37Campo(p, 'Endereço', e[0], { obrig: 1, icone: 'casa', nota: 'a rua e o número' });
  const mapa = `<div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:${p.fundo};border:1px solid ${p.borda}">${ic('mapa', R32_VERDE, 17, 2)}<span style="flex:1;min-width:0;font-size:12.5px;color:${p.texto};line-height:1.35"><strong style="color:${p.titulo}">O lugar no mapa</strong>${cel ? '' : ` · o link do Google Maps${g ? '' : ', posto pela Secretaria Geral'}`}</span>${r28Mais(p, g ? 'Mudar o link ›' : 'Abrir no mapa ›')}</div>`;
  const campos = cel ? `${nome}${end}${como}${r40Dois(bairro, cep)}${r40Dois(tel, r37Campo(p, 'No mapa', r28Mais(p, g ? 'Mudar o link ›' : 'Abrir ›'), { icone: 'mapa' }))}` : `${nome}${end}${como}<div style="display:grid;grid-template-columns:1.2fr 1fr 1.2fr;gap:10px;align-items:start">${bairro}${cep}${tel}</div>${mapa}`;
  return r32Car(p, 'Nome, endereço e contato', k === 'area' ? '' : r18Etiq(p, 'editando', 'ouro'), r40Form(campos, r21Ouro(p, g ? 'Guardar e mudar o nome' : 'Guardar', 'check', cel ? 44 : 42)), cel);
}
function r40Site(p, k, cel) {
  const e = R37_END[k], x = R40_END[k];
  return `<div style="border:1px solid ${p.borda};border-radius:12px;overflow:hidden;background:#FFFFFF;flex:none"><div style="display:flex;align-items:center;gap:8px;padding:6px 12px;background:#0A2342">${logo(18)}<span style="flex:1;min-width:0;font-size:11.5px;color:#C9D4E3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">ieadespa.org.br/${k === 'area' ? 'monte-siao' : 'vila-nova'} · como aparece no site</span></div><div style="padding:8px 12px;font-size:12.5px;line-height:1.5;color:#3B4A63">${cel ? '' : `<strong style="color:#0A2342">Congregação ${x.novo || x.nome}</strong><br>`}${e[0]} · bairro ${e[1]}${x.como ? `<br><em style="background:#FFF4D1">${x.como}</em>` : ''}${cel ? '' : `<br>${e[3]} - ${e[4]} · ${e[2]} · ${e[5]}<br>${R37_SITE_CULTOS[k === 'area' ? 'area' : 'local']}`}</div></div>`;
}
const r40MudaNome = (p, cel) => r32Car(p, 'O que muda com o nome', '', r28Vai(p, [['igreja', '“Vila Nova II” aparece no lugar de “Vila Nova” em todo o sistema e no site, na hora. O número continua 7.'], ['relogio', 'O nome antigo fica guardado no Histórico, com a data e quem mudou.'], ['pessoa', 'Quem está usando o sistema precisa entrar de novo, com a mesma senha.'], ['globo', 'O endereço no site continua ieadespa.org.br/vila-nova: os links que já foram mandados não quebram.']], cel), cel);
function r40Ender(p, k, cel) {
  const x = R40_END[k];
  if (cel) return r32EsCel(p, 'Ficha da congregação', `<div style="display:flex;align-items:baseline;gap:8px"><strong style="font-size:17px;color:${p.titulo}">${x.nome} · nº ${x.n}</strong><span style="font-size:12px;color:${p.suave}">Área 2</span></div>${r37Pils(p, [['Resumo'], ['Diretoria'], ['Cultos'], ['Endereço']], 'Endereço')}${r40EndForm(p, k, 1)}${k === 'geral' ? r20Nota(p, 'O nome muda em todo o sistema e no site. O nº 7 e o link do site continuam. Quem está usando entra de novo.') : r40Site(p, k, 1)}`);
  const quem = k === 'local' ? r20Nota(p, 'Mudam o endereço e o “Como chegar”: o dirigente e a secretaria de Vila Nova, o pastor da Área 2 e a Secretaria Geral. O nome, só a Secretaria Geral.') : k === 'area' ? r16aAviso(p, '<strong>Monte Sião está sem dirigente:</strong> enquanto isso, a área cuida da ficha, com o endereço e o “Como chegar”. O nome, só a Secretaria Geral muda.', 'alerta') : r40MudaNome(p);
  return r37EsEnd(p, k, 'Ficha da congregação', `${r37FichaCab(p, k)}${r17Dois(r40EndForm(p, k, 0), r18Col(r40Site(p, k, 0), quem), '1.1fr 1fr')}`, k === 'local' ? ['Vila Nova', 'Endereço e site'] : ['Congregações', x.nome, 'Endereço e site']);
}
/* a ficha da área: a Geral muda o nome; o pastor vê o nome novo */
const R40_DIR_A2 = [['DT', 'Pr. Davi Teixeira', 'Pastor de área'], ['EP', 'Elias Prado', 'Secretário da área'], ['SM', 'Sílvia Matos', 'Tesoureira da área']];
function r40Area(p, k, cel) {
  const g = k === 'nomearea', nome = g ? 'Área 2' : 'Área 2 · Cidade Nova';
  const dir = r32Car(p, 'Diretoria da área', '', R40_DIR_A2.map((x, i) => r28Pes(p, r37Av(p, x[0], 28), x[1], x[2], '', { i, alt: 40 })).join(''), cel);
  const info = r32Car(p, 'A área', '', r31Fatos(p, [['Número', '2 · 12 congregações'], ['Pontos de culto', '19, em 11 congregações'], ['Pessoas', '2.104 membros e 266 congregados']], cel), cel);
  const form = r32Car(p, 'O nome da área', r18Etiq(p, 'mudando', 'ouro'), r40Form(cel ? `${r37Campo(p, 'Nome', 'Área 2 · Cidade Nova', { obrig: 1, foco: 1 })}` : `<div style="display:grid;grid-template-columns:90px 1fr;gap:10px">${r40Trava(p, 'Número', '2')}${r37Campo(p, 'Nome', 'Área 2 · Cidade Nova', { obrig: 1, foco: 1 })}</div>`, r20Nota(p, 'O número não muda. O nome novo aparece no menu, na ficha das 12 congregações, no mapa e no site. O antigo fica no histórico.'), `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${m8Linha(p, 'Cancelar').replace('flex:none', 'justify-content:center')}${r21Ouro(p, 'Guardar', 'check', 40)}</div>`), cel);
  if (cel) return r32EsCel(p, 'Ficha da área', `<div style="display:flex;align-items:center;gap:8px"><strong style="flex:1;font-size:17px;color:${p.titulo}">${nome}</strong>${g ? '' : `<span style="font-size:12px;color:${p.suave}">12 congregações</span>`}</div>${g ? form : r16aAviso(p, 'A Secretaria Geral mudou o nome em 15/02/2027. Antes: “Área 2”.')}${dir}${g ? '' : info}<div style="display:flex;align-items:center;flex:none"><strong style="flex:1;font-size:14.5px;color:${p.titulo}">As 12 congregações</strong>${r28Mais(p, 'Ver todas ›')}</div>${r40Lista(p, R35_A2.slice(0, 3).map(x => [`${x[0]} · ${x[1]}`, x[2], r28Mais(p, '›'), '', 40]))}`);
  const tab = r40Tab(p, '40px minmax(0,1fr) minmax(0,1.1fr) 60px', ['Nº', 'Congregação', 'Dirigente', ''], R35_A2.map(x => [x[0], x[1], x[2] === 'sem dirigente' ? r18Etiq(p, 'sem dirigente', 'verm') : x[2], r28Mais(p, 'Abrir ›')]), -1, 40);
  const tit = r18Tit(p, `${nome} · ficha da área`, `12 congregações, pela ordem do número de abertura · ${R40_HOJE}`, m8Linha(p, 'Ver no mapa', 'mapa'));
  const esq = g ? r18Col(form, dir, info) : r18Col(r16aAviso(p, '<strong>A área tem nome novo desde 15/02/2027.</strong> Quem mudou foi a Secretaria Geral. Antes: “Área 2”. O número continua 2.'), dir, info);
  return g ? r36Es(p, 'geral', 'Áreas e números', `${tit}${r17Dois(esq, tab, '1fr 1.45fr')}`, ['Áreas e números', 'Área 2']) : r35Es(p, 'area', 'Ficha da área', `${tit}${r17Dois(esq, tab, '1fr 1.45fr')}`, ['Área 2 · Cidade Nova']);
}
const r40Nomes = (p, k, d) => (k === 'nomearea' || k === 'pastor' ? r40Area(p, k, ehCel(d)) : r40Ender(p, k, ehCel(d)));
const PERFIS40_NOMES = [['geral', 'Secretaria Geral · muda o nome de Vila Nova'], ['local', 'Secretaria de Vila Nova · o “Como chegar”'], ['area', 'Pastor da Área 2 · Monte Sião, sem dirigente'], ['nomearea', 'Secretaria Geral · muda o nome da área'], ['pastor', 'Pastor da Área 2 · a ficha com o nome novo']];
