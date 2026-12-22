/* ================= RODADA 41: OS ÓRGÃOS COM TELA PRÓPRIA, OS DEPARTAMENTOS, AS EQUIPES E O ENDEREÇO SUGERIDO (issue #196; 22/12/2026) ================= */
// Refaz a rodada 40 conforme as respostas dele de 22/12/2026: cada órgão primário com a sua tela (cadeiras, reunião, presença,
// justificativa, resumo da pauta e votações); só se criam comissões, dentro da Câmara; a votação conta sobre o TOTAL do órgão; com 3 faltas
// o sistema avisa e a Secretaria Geral decide; 4 departamentos (faixa etária) e 4 secretarias (serviço), criar outro pede justificativa;
// louvor, casais, bandas e coreografia num cadastro à parte; a congregação só sugere o endereço. Só o claro. Nomes e números inventados.
const R41_HOJE = '28/02/2027';
const R41_VERDE = '#0F766E', R41_VERM = '#B91C1C', R41_CINZA = '#C6CEDA';
const R41_NOMES = { ag: 'Assembleia Geral', cam: 'Câmara', dir: 'Diretoria', cf: 'Conselho Fiscal', cei: 'Ética e Integridade', cdc: 'Colégio de Dirigentes' };
const R41_ICO = { ag: 'pessoas', cam: 'balanca', dir: 'maleta', cf: 'dinheiro', cei: 'escudo', cdc: 'igreja' };
const r41Pessoa = (ini, nome, papel) => ({ ini, nome, papel });
const R41_ABEL = r41Pessoa('AN', 'Pr. Abel Nogueira', 'Dirigente · Vila Nova'), R41_DAVI = r41Pessoa('DT', 'Pr. Davi Teixeira', 'Pastor da Área 2');
// o menu: a Geral vê todos; quem tem cadeira vê só os órgãos dele
function r41Grupos(ativo, meus) {
  const itens = (meus || ['ag', 'cam', 'dir', 'cf', 'cei', 'cdc']).map(k => [R41_ICO[k], R41_NOMES[k]]);
  const G = meus ? [['Meus órgãos', itens]] : [['Os órgãos', itens], ['Dentro da Câmara', [['prancheta', 'Comissões']]], ['Só a Geral', [['alerta', 'Avisos de falta']]]];
  return G.map(g => [g[0], g[1].map(f => (f[1] === ativo ? f.concat([1]) : f)), true]);
}
function r41Tela(p, ativo, conteudo, o = {}) {
  return r16bAperta(casca(p, { lateralHtml: menuCor(p, 'catalogo', { titulo: 'Órgãos', escopo: o.escopo || 'Os órgãos da Igreja toda', grupos: r41Grupos(ativo, o.meus), usuario: o.usu || R36_USU.ger }), trilha: ['Órgãos'].concat(o.trilha || [ativo]), faixa: R40_COR, conteudo }));
}
// as Configurações, com o menu da 40 (as listas do sistema)
const r41Conf = (p, ativo, conteudo, trilha) => r16bAperta(casca(p, { lateralHtml: menuCor(p, 'catalogo', { titulo: 'Configurações', escopo: 'Só a Secretaria Geral', grupos: [['Listas do sistema', [['planilha', 'Todas as listas']].concat(R40_LISTAS.map(x => [x[1], x[0]])).map(f => (f[1] === ativo ? f.concat([1]) : f)), true]], usuario: R36_USU.ger }), trilha: ['Configurações', 'Listas do sistema'].concat(trilha || [ativo]), faixa: R40_COR, conteudo }));
// a Estrutura, com um grupo a mais no menu (Pessoas que servem) ou um item a mais no "Só a Geral" (Pedidos de endereço)
function r41Es(p, k, ativo, conteudo, trilha, usu) {
  const G = r35Grupos(k, ativo).map(g => (g[0] === 'Só a Geral' ? [g[0], g[1].concat([['mapa', 'Pedidos de endereço'].concat(ativo === 'Pedidos de endereço' ? [1] : [])]), g[2] || ativo === 'Pedidos de endereço'] : g));
  const S = [['pasta', 'Departamentos'], ['pessoas', 'Equipes']];
  G.splice(3, 0, ['Quem serve', S.map(f => (f[1] === ativo ? f.concat([1]) : f)), S.some(f => f[1] === ativo)]);
  return r16bAperta(casca(p, { lateralHtml: menuCor(p, 'estrutura', { titulo: 'Estrutura', escopo: { local: 'Congregação Vila Nova · nº 7', area: 'Área 2 · 12 congregações', geral: 'Secretaria Geral · 45 congregações' }[k], grupos: G, usuario: usu || { local: R41_ABEL, area: R41_DAVI, geral: R36_USU.ger }[k] }), trilha: ['Estrutura'].concat(trilha || [ativo]), faixa: R32_VERDE, conteudo }));
}
/* ---------------- as peças ---------------- */
// quantos a favor aprovam: a maioria do TOTAL do órgão (a resposta dele à pergunta 1 da rodada 40)
const r41Precisa = total => Math.floor(total / 2) + 1;
const r41N = n => n.toLocaleString('pt-BR');
// a barra do voto: a largura toda é o órgão inteiro; a risca marca quantos a favor aprovam. Órgão pequeno: um quadrado por cadeira.
function r41Barra(p, total, fav, contra, cel) {
  const pre = r41Precisa(total), pct = n => (n * 100 / total).toFixed(2) + '%', alt = cel ? 22 : 26;
  const leg = `<div style="display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12.5px;color:${p.texto}">${[[R41_VERDE, r41N(fav), 'a favor'], [R41_VERM, r41N(contra), 'contra'], [R41_CINZA, r41N(total - fav - contra), 'não votaram ou faltaram']].map(x => `<span style="display:flex;align-items:center;gap:5px"><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${x[0]}"></span><strong style="color:${p.titulo}">${x[1]}</strong>${x[2]}</span>`).join('')}</div>`;
  const corpo = total <= 12
    ? `<div style="display:grid;grid-template-columns:repeat(${total},minmax(0,1fr));gap:4px">${Array.from({ length: total }, (_, i) => `<span style="height:${alt}px;border-radius:6px;background:${i < fav ? R41_VERDE : i < fav + contra ? R41_VERM : R41_CINZA}"></span>`).join('')}</div>`
    : `<div style="display:flex;height:${alt}px;border-radius:7px;overflow:hidden;background:${R41_CINZA}"><span style="width:${pct(fav)};background:${R41_VERDE}"></span><span style="width:${pct(contra)};background:${R41_VERM}"></span></div>`;
  const risca = `<div style="position:relative;height:18px"><span style="position:absolute;left:calc(${pct(pre)} - 1px);top:-${alt + 3}px;width:3px;height:${alt + 8}px;background:#0A2342;border-radius:2px"></span><span style="position:absolute;right:${(100 - pre * 100 / total).toFixed(2)}%;top:2px;font-size:12px;font-weight:700;color:${p.titulo};white-space:nowrap;padding-right:5px">precisa de ${r41N(pre)}</span></div>`;
  return `<div style="display:flex;flex-direction:column;gap:3px;padding-top:4px">${corpo}${risca}${leg}</div>`;
}
const r41Result = (p, total, fav, fim = 1) => (fav >= r41Precisa(total) ? r18Etiq(p, `${ic('check', '#0F766E', 12, 2.6)}aprovada`, 'verde') : r18Etiq(p, fim ? 'não aprovada' : 'votando', fim ? 'verm' : 'ouro'));
// a presença: P presente, J justificou, F faltou, S suplente no lugar
const R41_PRES = { P: ['presente', 'verde'], J: ['justificou', 'azul'], F: ['faltou', 'verm'], S: ['no lugar do titular', 'ouro'], E: ['a chegar', 'roxo'] };
const r41Pres = (p, k) => r18Etiq(p, R41_PRES[k][0], R41_PRES[k][1]);
const r41Conta = (p, L, cel) => `<div style="display:grid;grid-template-columns:repeat(${L.length},minmax(0,1fr));gap:${cel ? 6 : 10}px">${L.map(x => `<div style="background:${p.fundo};border:1px solid ${p.borda};border-radius:10px;padding:${cel ? '6px 8px' : '8px 12px'};min-width:0"><div style="font-size:${cel ? 18 : 22}px;font-weight:800;line-height:1.15;color:${x[2] || p.titulo}">${x[0]}</div><div style="font-size:${cel ? 11 : 12}px;color:${p.suave};line-height:1.25">${x[1]}</div></div>`).join('')}</div>`;
const r41Linhas = (p, L, cel, alt) => L.map((x, i) => r28Pes(p, x[0] ? (x[0].startsWith('<') ? x[0] : r37Av(p, x[0], 28)) : '', x[1], x[2], x[3] || '', { i, alt: alt || (cel ? 42 : 42), sel: x[4] })).join('');
const r41Botoes = (...b) => `<div style="display:grid;grid-template-columns:repeat(${b.length},minmax(0,1fr));gap:10px">${b.join('')}</div>`;
const r41Cinza = (p, t, ico, alt = 40) => m8Linha(p, t, ico).replace('flex:none', 'justify-content:center').replace('height:40px', `height:${alt}px`);
const r41Sel = (p, rot, val, o = {}) => r37Campo(p, rot, val, Object.assign({ dir: ic('setaBaixo', p.suave, 14, 2) }, o));
const r41Sug = p => r18Etiq(p, 'sugestão', 'ouro');
// o assunto comprido quebra em duas linhas, em vez de cortar com reticências
const r41Quebra = h => h.split('white-space:nowrap;overflow:hidden;text-overflow:ellipsis').join('line-height:1.25');
