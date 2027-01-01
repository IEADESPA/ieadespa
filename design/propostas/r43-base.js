/* ================= RODADA 43: AS SECRETARIAS MISSÕES, AÇÃO DA FÉ E FAMÍLIA (01/01/2027, #362) ================= */
// A moldura é a da 42 (r42-base.js, r42.css). Aqui: quem está vendo, o menu de cada secretaria por pessoa, as ligações entre as telas e as peças
// que as três repetem (lideranças, caixa, áreas). Nomes, lugares e números inventados. Dado sensível: o nome da família atendida só aparece na
// congregação dela e para quem avalia o caso; o missionário em lugar de risco só aparece na contagem.
Object.assign(R42_V, {
  rui: { u: r42P('RM', 'Ev. Rui Magalhães', 'Líder geral'), casas: [['mis', 'líder geral']], nivel: 'geral', onde: 'a Igreja toda' },
  silas: { u: r42P('SR', 'Dc. Silas Rocha', 'Tesoureiro geral'), casas: [['mis', 'tesoureiro geral']], nivel: 'geral', onde: 'a Igreja toda' },
  noemi: { u: r42P('NT', 'Ir. Noemi Tavares', 'Líder da Área 2'), casas: [['mis', 'líder de área']], nivel: 'area', onde: 'Área 2' },
  moises: { u: r42P('ML', 'Moisés Lira', 'Líder local'), casas: [['mis', 'líder local']], nivel: 'local', onde: 'Vila Nova' },
  enoque: { u: r42P('EV', 'Dc. Enoque Vaz', 'Tesoureiro local'), casas: [['mis', 'tesoureiro local']], nivel: 'local', onde: 'Vila Nova' },
  saulo: { u: r42P('SB', 'Ev. Saulo Brandão', 'Missionário'), casas: [['mis', 'missionário']], nivel: 'eu', onde: 'Oiapoque, AP' },
  marta: { u: r42P('MA', 'Ir. Marta Aguiar', 'Líder geral'), casas: [['fe', 'líder geral']], nivel: 'geral', onde: 'a Igreja toda' },
  zilda: { u: r42P('ZP', 'Ir. Zilda Prado', 'Tesoureira geral'), casas: [['fe', 'tesoureira geral']], nivel: 'geral', onde: 'a Igreja toda' },
  freire: { u: r42P('JF', 'Dc. Jonas Freire', 'Líder da Área 2'), casas: [['fe', 'líder de área']], nivel: 'area', onde: 'Área 2' },
  tereza: { u: r42P('TM', 'Ir. Tereza Melo', 'Líder local'), casas: [['fe', 'líder local']], nivel: 'local', onde: 'Vila Nova' },
  sandra: { u: r42P('SL', 'Sandra Leal', 'Assistente social'), casas: [['fe', 'voluntária']], nivel: 'vol', onde: 'Áreas 1 e 2' },
  elton: { u: r42P('ED', 'Pr. Elton Dias', 'Líder geral'), casas: [['fam', 'líder geral']], nivel: 'geral', onde: 'a Igreja toda' },
  marilda: { u: r42P('MR', 'Ir. Marilda Reis', 'Tesoureira geral'), casas: [['fam', 'tesoureira geral']], nivel: 'geral', onde: 'a Igreja toda' },
  celia: { u: r42P('CN', 'Ir. Célia Nunes', 'Líder da Área 2'), casas: [['fam', 'líder de área']], nivel: 'area', onde: 'Área 2' },
  ivo: { u: r42P('IG', 'Pb. Ivo Gomes', 'Vila Nova'), casas: [['fam', 'líder local'], ['ebd', 'superintendente']], nivel: 'local', onde: 'Vila Nova' },
  caio: { u: r42P('CM', 'Caio Moreno', 'Membro · Vila Nova'), casas: [['fam', 'membro']], nivel: 'eu', onde: 'Vila Nova' }
});
// os itens próprios de cada secretaria: [ícone, nome, tela, quem vê]. geral, area e local; vol: a voluntária; eu: a própria pessoa
const R43_EXTRA = {
  mis: [['globo', 'Missionários', 'missionarios', 'geral local'], ['mapa', 'Frentes e campos', 'campos', 'geral area local'], ['envelope', 'Pedidos de envio', 'envio', 'geral'], ['coracao', 'Sustento', 'sustento', 'geral'], ['imprimir', 'Mural', 'mural', 'geral local']],
  fe: [['casas', 'Famílias', 'familias', 'area local'], ['bandeja', 'Entregas', 'entregas', 'geral area local'], ['maleta', 'Estoque', 'estoque', 'geral local'], ['megafone', 'Campanhas', 'campanhas', 'geral local'], ['prancheta', 'Avaliações', 'avaliacao', 'vol'], ['pessoas', 'Voluntários', 'voluntarios', 'geral local'], ['recibo', 'Prestação de contas', 'contas', 'geral']],
  fam: [['pessoas', 'Cursos e encontros', 'cursos', 'geral area local'], ['coracao', 'Apoio às famílias', 'apoio', 'geral local']]
};
const R43_SO = { saulo: [['doc', 'Meu relatório', 'relmis'], ['globo', 'Minha missão', 'missionarios'], ['coracao', 'Meu sustento', 'sustento']], sandra: [['prancheta', 'Avaliações', 'avaliacao'], ['calendario', 'Minha agenda', 'voluntarios']], caio: [['pessoas', 'Cursos e encontros', 'inscricao'], ['calendario', 'Meus encontros', 'inscricao']] };
const R43_COMUM = { 'r42-inicio': 'inicio', 'r42-lideres': 'lider', 'r42-agenda': 'agenda', 'r42-rel': 'rel', 'r42-caixa': 'caixa', 'r42-resultados': 'result' };
// a tela: k pode trazer o passo ("rui:2"); o item do menu de quem só vê o que é dele (o missionário, a voluntária, o membro) é outro
function r43Tela(kp, ativo, d, o, ...partes) {
  const k = kp.split(':')[0], V = R42_V[k], c = o.casa || V.casas[0][0], so = R43_SO[k], liga = n => `r43-${c}-${n}`;
  const guarda = R42_CASAS[c].extra, menu = R42_MENU.slice();
  const nivel = V.nivel;
  R42_CASAS[c].extra = so ? [] : (R43_EXTRA[c] || []).filter(x => x[3].includes(nivel)).map(x => [x[0], x[1], liga(x[2])]);
  if (so) { R42_MENU.length = 0; so.forEach(x => R42_MENU.push([x[0], x[1], liga(x[2])])); }
  const h = r42Tela(k, ativo, d, o, ...partes);
  R42_CASAS[c].extra = guarda; if (so) { R42_MENU.length = 0; R42_MENU.push(...menu); }
  return h.replace(/data-ir="(r42-[a-z]+)"/g, (m, x) => (R43_COMUM[x] ? `data-ir="${liga(R43_COMUM[x])}"` : ''));
}
const r43Passo = k => k.split(':')[1] || '1';

/* ---------------- as peças que as três repetem ---------------- */
const r43Ico = (n, cor = '') => `<i class="sig${cor}">${r42Ic(n, 17)}</i>`;
const r43Falta = (p, q) => r42Et(p, q || 'verm');
const R43_TRACO = '<span style="color:var(--su)">—</span>';
// o papel (o que se imprime)
const r43Papel = (tit, sub, ...x) => `<div class="papel"><div class="cab">${r42Logo(40)}<div><h2>${tit}</h2><small>${sub}</small></div></div>${x.join('')}</div>`;
// duas colunas de texto de uma linha: o rótulo e o que é
const r43Fatos = L => L.map(x => `<div class="lin" style="min-height:36px"><div style="display:grid;grid-template-columns:minmax(0,38fr) minmax(0,62fr);gap:10px"><small style="align-self:center">${x[0]}</small><b style="align-self:center">${x[1]}</b></div></div>`).join('');
const r43Texto = t => `<div style="font-size:13.5px;line-height:1.5">${t}</div>`;
// o campo de marcar: [texto, marcado]
const r43Marca = (t, on, sub) => `<div class="lin" style="min-height:40px"><i style="width:22px;height:22px;border-radius:6px;flex:none;display:flex;align-items:center;justify-content:center;${on ? 'background:#0F766E' : 'border:1.5px solid var(--cb);background:#fff'}">${on ? r42Ic('check', 14, '#fff', 3) : ''}</i><div><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
// a escolha de uma entre poucas
const r43Escolha = (rot, L, on, n) => `<div class="cp"><span>${rot}</span><div style="background:none;border:0;padding:0;display:grid;gap:8px;grid-template-columns:repeat(${n || L.length},minmax(0,1fr))">${L.map(x => `<span style="min-height:40px;border-radius:9px;display:flex;align-items:center;justify-content:center;text-align:center;padding:4px 8px;font-size:13.5px;line-height:1.2;${x === on ? 'background:#0A2342;color:#fff;font-weight:700' : 'border:1px solid var(--cb);background:#fff;color:var(--t)'}">${x}</span>`).join('')}</div></div>`;

// as lideranças: a = as 4 áreas [área, líder, com local, de, quem falta]; n = a dona da tela
function r43Lider(k, d, c, D) {
  const geral = R42_V[k].nivel === 'geral', nome = R42_CASAS[c].n;
  const como = r42Car('Quem põe cada um', '', r43Fatos([['O líder geral', 'o Presidente'], ['O líder de área', 'o pastor da área'], ['O líder local', 'o dirigente da congregação']]), `<small>O cargo se põe na Estrutura, e a pessoa aceita o termo. No dia seguinte, ${nome} já abre para ela.</small>`);
  if (geral) return r43Tela(k, 'Lideranças', d, { t: `Quem lidera ${nome}`, s: `${45 - D.sem} de 45 congregações têm líder local · ${D.tes} têm tesoureiro`, dir: r42Bt('Imprimir a lista', 'imprimir') },
    r42G('1.55fr 1fr', r42Col(r42Tab(d, '64px minmax(0,1.3fr) minmax(0,1fr) 76px', ['Área', 'Líder de área', 'Líderes locais', ''], D.areas.map((x, i) => [x[0], x[1] || r43Falta('sem líder'), `<span style="display:block;margin-bottom:3px">${x[2]} de ${x[3]}</span>${r42Prog(x[2], x[3])}`, r42Lk('Abrir ›', i === 1 ? `r43-${c}-lider|${D.area}` : '')]), l => [l[1], `${l[2].replace(/<div.*$/, '')}`], { larga: 1, sel: -1 }),
      r42Car('Quem ajuda na Geral', '', ...D.equipe.map(x => r42Lin(r42Av(x[0]), x[1], x[2], x[3] || '')))),
    r42Col(r42Car('Onde falta líder local', r42Et(String(D.sem), 'verm'), ...D.falta.map(x => r42Lin('', x[0], x[1], r42Lk('Lembrar ›'))), `<small>“Lembrar” manda um aviso ao dirigente, que é quem põe.</small>`), como)));
  return r43Tela(k, 'Lideranças', d, { t: `Quem lidera ${nome} na Área 2`, s: `${12 - D.a2.filter(x => !x[1]).length} de 12 congregações têm líder local`, dir: r42Bt('Imprimir a lista', 'imprimir') },
    r42G('1.7fr 1fr', r42Tab(d, 'minmax(0,1fr) minmax(0,1.25fr) 100px 72px', ['Congregação', 'Líder local', 'Desde', ''], D.a2.map(x => [x[0], x[1] || r43Falta('sem líder'), x[1] ? x[2] : '', r42Lk(x[1] ? 'Falar ›' : 'Lembrar ›')]), l => [l[1], l[3]], {}),
    r42Col(r42Car('O que pedir a cada líder local', '', ...D.pede.map(x => r42Lin(r43Ico(x[0]), x[1], x[2]))), como)));
}
// o caixa: só o que muda na secretaria; o = { saldo, ent, sai, linhas: [dia, sem, o que é, quem, valor, etiqueta], lado }
const R43_ETQ = { falta: ['falta validar', 'ouro'], ok: ['validada', 'verde'], volta: ['voltou', 'verm'], ent: ['na conta', 'verde'] };
function r43Caixa(k, d, o) {
  const V = R42_V[k], e = r42Soma(o.linhas.filter(x => x[4] > 0), 4), s = -r42Soma(o.linhas.filter(x => x[4] < 0), 4);
  return r43Tela(k, 'Caixa', d, { t: o.t, s: o.s, dir: r42Bt('Entrada', 'mais') + r42Bt('Saída', 'mais', 'ouro') },
    r42Nums([['Tinha em 30/04', r42R(o.saldo)], ['Entrou em maio', r42R(e)], ['Saiu em maio', r42R(s)], ['Tem hoje', r42R(o.saldo + e - s), o.obs || '', '#0F766E']]),
    r42G('1.75fr 1fr', r42Car('Maio, lançamento por lançamento', `<small>${o.linhas.length} lançamentos</small>`, ...o.linhas.map(x => r42Lin(r42Dia(x[0], x[1]), x[2], x[3], `<b style="color:${x[4] > 0 ? '#0B5A53' : 'var(--ti)'}">${r42R(x[4])}</b>${x[5] ? r42Et(...R43_ETQ[x[5]]) : ''}`))), r42Col(...o.lado)));
}
// o par de meses por área, para os resultados
const r43PorArea = (t, L, nota) => r42Car(t, '<small>março e fevereiro</small>', r42Leg([['março', 'var(--g1)'], ['fevereiro', 'var(--ga)']]), r42Barras(L, { r: 64 }), nota ? `<small>${nota}</small>` : '');
const r43Ok = (n, a, b) => { if (a !== b) throw new Error(`conta que não fecha na 43: ${n}: ${a} × ${b}`); };
