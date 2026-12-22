/* ---------------- 1. ÓRGÃOS CENTRAIS › CONSELHOS E REGRAS (só a Geral) ---------------- */
// [sigla, nome, cadeiras, para abrir (%), para decidir (%), faltas, uso]; 'E' = pelo Estatuto. Os números são de mentira.
const R40_CONS = [
  ['AG', 'Assembleia Geral', 'os membros em comunhão', 'E', 'E', 0, 'sis'], ['CLI', 'Câmara de Liderança Institucional', '62 cadeiras', 'E', 'E', 'E', 'sis'],
  ['DE', 'Diretoria Executiva', '8 cadeiras', '51% · 5 de 8', '51% · 5 de 8', 3, 'sis'], ['CF', 'Conselho Fiscal', '3 cadeiras', '60% · 2 de 3', '60% · 2 de 3', 3, 'sis'],
  ['CEI', 'Conselho de Ética e Integridade', '5 cadeiras', '60% · 3 de 5', '60% · 3 de 5', 3, 'sis'], ['CCT', 'Conselho Consultivo Técnico', '6 cadeiras', '50% · 3 de 6', '50% · 3 de 6', 0, 'sis'],
  ['CDC', 'Colégio de Dirigentes Congregacionais', '45 cadeiras', '40% · 18 de 45', '51% · 23 de 45', 4, 'sis'], ['COT', 'Conselho de Obras e Templos', '5 cadeiras', '60% · 3 de 5', '60% · 3 de 5', 3, 'uso'],
  ['CMU', 'Conselho de Música', 'sem cadeira', '—', '—', 0, 'livre']
];
const r40Est = p => `<span style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:${p.suave}">${ic('cadeado', p.suave, 13, 2)}pelo Estatuto</span>`;
function r40ConsLista(p, cel) {
  const v = x => (x === 'E' ? r40Est(p) : x === 0 ? `<span style="color:${p.suave}">não conta</span>` : typeof x === 'number' ? `${x} seguidas` : x);
  const curto = x => (x[3] === 'E' ? 'quórum pelo Estatuto' : x[3] === '—' ? 'ainda sem cadeira nem regra' : `abre com ${x[3].split(' · ')[1]} · ${x[5] ? `${x[5]} faltas` : 'faltas não contam'}`);
  if (cel) return r40Cel(p, 'Conselhos e regras', `${r21Ouro(p, 'Conselho novo', 'mais', 44)}${r40Lista(p, R40_CONS.map(x => [x[1], curto(x), r28Mais(p, x[6] === 'livre' ? 'sem uso ›' : '›'), r35Num(p, x[0], 1), 44]))}${r20Nota(p, 'Toque no conselho para mudar o nome, o quórum, as faltas e as cadeiras. As reuniões continuam no menu, como hoje.')}`);
  const tit = r18Tit(p, 'Os conselhos e as regras de cada um', `quantos precisam vir, quantos decidem e quantas faltas tiram a cadeira · ${R40_HOJE}`, r21Ouro(p, 'Conselho novo', 'mais', 40));
  const tab = r40Tab(p, '52px minmax(0,1.75fr) minmax(0,1fr) minmax(0,1fr) 92px 118px 62px', ['Sigla', 'Conselho', 'Para abrir', 'Para decidir', 'Faltas', 'Situação', ''],
    R40_CONS.map(x => [x[0], `<span style="font-weight:600;color:${p.titulo}">${x[1]}</span>${r40Sub(p, x[2])}`, v(x[3]), v(x[4]), x[5] === 'E' ? `3 seguidas${r40Sub(p, 'pelo Estatuto')}` : v(x[5]), r40Uso(p, x[6]), r28Mais(p, 'Mudar ›')]), -1, 48);
  return r40Tela(p, 'orgaos', 'Conselhos e regras', `${tit}${tab}${r40Legenda(p, 0, 1, 'já tem cadeira ou reunião: não se exclui')}${r20Nota(p, '<strong>Para abrir</strong> é o quórum mínimo: quantos precisam estar presentes para a reunião começar. <strong>Para decidir</strong> é o quórum deliberativo: quantos precisam estar presentes na hora de votar.')}`);
}
// o quórum explicado: a porcentagem e, ao lado, a conta com as cadeiras de hoje
const r40Conta = (p, rot, nota, pct, conta, o = {}) => `<div style="display:grid;grid-template-columns:${o.cel ? '1.35fr 1fr' : '1.3fr 1fr'};gap:10px;align-items:end">${r37Campo(p, rot, pct, { nota: o.cel ? '' : nota, foco: o.foco, dir: `<span style="color:${p.suave}">% das cadeiras</span>` })}<span style="height:38px;display:flex;align-items:center;gap:6px;font-size:13px;color:${p.texto}">${ic('pessoas', R40_COR, 16, 2)}<span><strong style="color:${p.titulo}">${conta}</strong> presentes</span></span></div>`;
// as cadeiras do conselho que não tem tela própria (a lista genérica antiga sai; sem isto, um conselho novo não teria onde pôr gente)
const R40_CADEIRAS = [['PM', 'Pr. Paulo Mendonça', 'Presidente · até 31/12/2028'], ['RC', 'Raquel Coutinho', 'Secretária · até 31/12/2028'], ['JT', 'Dc. Jair Torres', 'Membro · até 31/12/2028'], ['NB', 'Pr. Natan Barros', 'Membro · até 31/12/2028'], ['EL', 'Edson Lacerda', 'Membro · até 31/12/2028']];
const r40Cadeiras = (p, cel, n = 5) => r32Car(p, 'Quem tem cadeira', r28Mais(p, '+ Pôr na cadeira'), `${R40_CADEIRAS.slice(0, n).map((x, i) => r28Pes(p, r37Av(p, x[0], 28), x[1], x[2], r28Mais(p, 'Tirar'), { i, alt: cel ? 38 : 42 })).join('')}${n < 5 ? r28Mais(p, `Ver as 5 cadeiras ›`) : ''}`, cel);
function r40ConsMudar(p, cel) {
  const nome = `<div style="display:grid;grid-template-columns:${cel ? '84px' : '110px'} 1fr;gap:10px">${r37Campo(p, 'Sigla', 'COT', { obrig: 1 })}${r37Campo(p, 'Nome', 'Conselho de Obras e Templos', { obrig: 1 })}</div>`;
  const abrir = r40Conta(p, cel ? 'Para abrir' : 'Quórum mínimo', 'para abrir a reunião', '60', '3 de 5', { foco: 1, cel }), decidir = r40Conta(p, cel ? 'Para decidir' : 'Quórum deliberativo', 'para votar e decidir', '60', '3 de 5', { cel });
  const faltas = r37Campo(p, 'Faltas que tiram a cadeira', '3', { dir: `<span style="color:${p.suave}">seguidas, sem justificativa</span>`, dica: 'Vazio: as faltas não contam neste conselho.' });
  const avisa = r20Nota(p, 'Na 3ª falta seguida, o sistema avisa a Secretaria Geral, e é ela quem tira a cadeira.');
  const form = r32Car(p, cel ? 'As regras' : 'O conselho e as regras', r18Etiq(p, 'mudando', 'ouro'), r40Form(nome, abrir, decidir, faltas, avisa, r21Ouro(p, 'Guardar', 'check', cel ? 44 : 42)), cel);
  if (cel) return r40Cel(p, 'Obras e Templos', `${form}${r40Cadeiras(p, 1, 2)}${r20Nota(p, 'Este conselho não se exclui: já tem cadeiras e reuniões.')}`, 1);
  const tit = r18Tit(p, 'Conselho de Obras e Templos', `5 cadeiras · 2 reuniões feitas · criado em 12/01/2027 pela Ester Moraes`, m8Linha(p, 'Voltar', 'voltar'));
  const excl = r32Car(p, 'Excluir este conselho', r40Uso(p, 'uso'), r40Texto(p, 'Não dá: ele já tem cadeiras e reuniões, e as atas precisam dele. Só se exclui o conselho que nunca teve cadeira nem reunião.'));
  return r40Tela(p, 'orgaos', 'Conselhos e regras', `${tit}${r17Dois(form, r18Col(r40Cadeiras(p), excl), '1.15fr 1fr')}`, ['Conselhos e regras', 'Obras e Templos']);
}
function r40ConsCli(p, cel) {
  const nome = `<div style="display:grid;grid-template-columns:${cel ? '1fr' : '120px 1fr'};gap:10px">${r40Trava(p, 'Sigla', 'CLI')}${r37Campo(p, 'Nome', 'Câmara de Liderança Institucional', { obrig: 1 })}</div>`;
  const regras = r31Fatos(p, [['Para abrir', ['Na 1ª chamada: metade mais um', '32 de 62 cadeiras']], ['Meia hora depois', 'Na 2ª chamada: com quantos vierem'], ['Para decidir', 'A maioria dos votos de quem está presente'], ['Faltas', '3 seguidas sem justificativa tiram a cadeira']], cel);
  const form = r32Car(p, 'O nome', '', r40Form(nome, r20Nota(p, 'A sigla CLI está em muitos lugares do sistema: por isso não muda.'), r21Ouro(p, 'Guardar', 'check', cel ? 44 : 42)), cel);
  const est = r32Car(p, 'As regras da CLI', `<span style="display:flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:${p.suave}">${ic('cadeado', p.suave, 14, 2)}pelo Estatuto</span>`, regras, cel);
  const porque = r16aAviso(p, cel ? '<strong>Estas regras estão no Estatuto.</strong> Aqui só se leem. Na Assembleia Geral é igual.' : '<strong>O quórum e as faltas da CLI estão no Estatuto.</strong> Aqui eles só se leem. Mudam quando a Assembleia mudar o Estatuto. Na Assembleia Geral é igual.');
  if (cel) return r40Cel(p, 'CLI', `${form}${est}${porque}`, 1);
  const tit = r18Tit(p, 'Câmara de Liderança Institucional', '62 cadeiras · as cadeiras se põem na tela da CLI, como hoje', m8Linha(p, 'Voltar', 'voltar'));
  return r40Tela(p, 'orgaos', 'Conselhos e regras', `${tit}${r17Dois(form, r18Col(est, porque), '1fr 1.15fr')}`, ['Conselhos e regras', 'CLI']);
}
function r40ConsNovo(p, cel) {
  const nome = `<div style="display:grid;grid-template-columns:${cel ? '84px' : '110px'} 1fr;gap:10px">${r37Campo(p, 'Sigla', 'CJV', { obrig: 1 })}${r37Campo(p, 'Nome', 'Conselho da Juventude', { obrig: 1, foco: 1 })}</div>`;
  const q = r40Dois(r37Campo(p, cel ? 'Para abrir' : 'Quórum mínimo', '50', { nota: cel ? '' : 'para abrir', dir: `<span style="color:${p.suave}">%</span>` }), r37Campo(p, cel ? 'Para decidir' : 'Quórum deliberativo', '50', { nota: cel ? '' : 'para decidir', dir: `<span style="color:${p.suave}">%</span>` }));
  const faltas = r37Campo(p, 'Faltas que tiram a cadeira', 'não contar', { vazio: 1, nota: 'se quiser' });
  const vai = r28Vai(p, [['balanca', 'O Conselho da Juventude aparece no menu Órgãos Centrais, com as reuniões e as atas dele.'], ['pessoas', 'O passo seguinte é pôr as cadeiras: quem é do conselho e até quando.'], ['check', 'Quem tem cadeira vê o conselho em “Meus órgãos”.']], cel);
  const form = r32Car(p, 'O conselho', '', r40Form(nome, q, faltas, r21Ouro(p, 'Criar e pôr as cadeiras', 'check', cel ? 44 : 42)), cel);
  if (cel) return r40Cel(p, 'Conselho novo', `${form}${r32Car(p, 'O que vai acontecer', '', vai, 1)}`, 1);
  const tit = r18Tit(p, 'Conselho novo', `só a Secretaria Geral cria · ${R40_HOJE}`, m8Linha(p, 'Cancelar', 'voltar'));
  return r40Tela(p, 'orgaos', 'Conselhos e regras', `${tit}${r17Dois(form, r32Car(p, 'O que vai acontecer', '', vai), '1.15fr 1fr')}`, ['Conselhos e regras', 'Conselho novo']);
}
const r40Conselhos = (p, k, d) => ({ lista: r40ConsLista, mudar: r40ConsMudar, cli: r40ConsCli, novo: r40ConsNovo }[k])(p, ehCel(d));
const PERFIS40_CONS = [['lista', 'Secretaria Geral · a lista'], ['mudar', 'Secretaria Geral · muda um conselho'], ['cli', 'Secretaria Geral · a CLI, pelo Estatuto'], ['novo', 'Secretaria Geral · um conselho novo']];
