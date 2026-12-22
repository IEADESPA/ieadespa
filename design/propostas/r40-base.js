/* ================= RODADA 40: OS CONSELHOS, AS LISTAS DO SISTEMA E O NOME DA CONGREGAÇÃO E DA ÁREA (issue #196; 22/12/2026) ================= */
// As 4 decisões dele de 17/12/2026 (comentário da #196): (1) o cadastro dos conselhos (sigla, nome, quórum, faltas) vai para o menu
// "Órgãos Centrais", num item só da Geral; (2) os níveis que a igreja não usa hoje saem da tela (fora desta rodada); (3) as listas do
// sistema mudam no dia a dia e vão para as Configurações da Geral, numa tela simples; (4) mudar o nome da congregação e da área e o
// "como chegar" entram em "Endereço e site" e na ficha da área. Só o claro (decisão de 24/11/2026). Os dois módulos usam a cor que já é
// deles no sistema (o ouro escuro de Órgãos Centrais e da Administração de Acesso: CORES_MOD.catalogo).
// O que o código já faz e o desenho respeita: a Assembleia e a CLI seguem o quórum do Estatuto (shared/estatuto.js), não o do
// cadastro; as 7 siglas do sistema não mudam nem saem; o que está em uso não se exclui (GestaoCatalogos, EM_USO).
const R40_HOJE = '15/02/2027';
const R40_COR = '#7A5800';
const R40_ORG = ['Assembleia Geral', 'CLI', 'Diretoria Executiva', 'Conselho Fiscal', 'Conselho de Ética', 'Conselho Técnico', 'Colégio de Dirigentes'];
const R40_LISTAS = [['Departamentos', 'pasta'], ['Cargos ministeriais', 'escudo'], ['Tipos de consagração', 'doc'], ['Status e situação', 'pessoa'], ['Vínculos de família', 'coracao'], ['Prazos', 'relogio']];
// o menu de cada um dos dois módulos: em Órgãos Centrais, as reuniões de hoje e, embaixo, "Só a Geral"
function r40Grupos(mod, ativo) {
  const G = mod === 'orgaos' ? [['Reuniões', R40_ORG.map(x => ['balanca', x])], ['Só a Geral', [['prancheta', 'Conselhos e regras']]]] : [['Listas do sistema', [['planilha', 'Todas as listas']].concat(R40_LISTAS.map(x => [x[1], x[0]]))]];
  return G.map(g => [g[0], g[1].map(f => (f[1] === ativo ? f.concat([1]) : f)), true]);
}
function r40Tela(p, mod, ativo, conteudo, trilha) {
  const tit = mod === 'orgaos' ? 'Órgãos Centrais' : 'Configurações';
  return r16bAperta(casca(p, { lateralHtml: menuCor(p, 'catalogo', { titulo: tit, escopo: mod === 'orgaos' ? 'Os conselhos da Igreja toda' : 'Só a Secretaria Geral', grupos: r40Grupos(mod, ativo), usuario: R36_USU.ger }), trilha: [tit].concat(trilha || [ativo]), faixa: R40_COR, conteudo }));
}
function r40Cel(p, titulo, conteudo, voltar) {
  const marca = '<div style="flex:1;min-height:0;overflow:hidden;padding:16px;display:flex;flex-direction:column;gap:14px">';
  const h = cascaCel(p, { titulo, corBarra: '#5A4100', conteudo, voltar }), i = h.indexOf(marca);
  return i < 0 ? h : h.slice(0, i) + r12Abas(p, R12_ITENS.lider, 'Trabalho', 'pilulas') + '<div style="flex:1;min-height:0;overflow:hidden;padding:12px 14px;display:flex;flex-direction:column;gap:10px">' + h.slice(i + marca.length);
}
/* ---------------- as peças ---------------- */
// quem usa: 'sis' (o sistema precisa dele: não sai), 'uso' (alguém usa: não se exclui, só para de usar), 'livre' (ninguém usa), 'par' (parado)
const R40_USO = { sis: ['do sistema', 'azul', 'cadeado'], uso: ['em uso', 'verde', 'check'], livre: ['ninguém usa', 'ouro', ''], par: ['parado', 'roxo', ''] };
const r40Uso = (p, u, t) => { const x = R40_USO[u]; const T = R17_TONS[x[1]]; return r18Etiq(p, `${x[2] ? ic(x[2], T[1], 12, 2.4) : ''}${t || x[0]}`, x[1]); };
// a legenda das etiquetas, sempre igual, no pé de cada lista
const r40Legenda = (p, cel, sis = 1, uso) => { const L = [sis ? ['sis', 'o sistema precisa: muda o nome, nunca sai'] : 0, ['uso', uso || (cel ? 'não se exclui; dá para parar de usar' : 'alguém usa: não se exclui, mas dá para parar de usar')], ['livre', 'pode excluir']].filter(Boolean); return `<div style="display:flex;flex-wrap:wrap;gap:${cel ? '5px 10px' : '6px 18px'};flex:none">${L.map(x => `<span style="display:flex;align-items:center;gap:6px;font-size:${cel ? 11.5 : 12}px;color:${p.suave}">${r40Uso(p, x[0])}${x[1]}</span>`).join('')}</div>`; };
// a tabela do notebook; a linha marcada (sel) é a que está aberta ao lado
const r40Tab = (p, cols, cab, linhas, sel, alt = 42) => `<div style="background:${p.sup};border:1px solid ${p.borda};border-radius:14px;overflow:hidden;min-width:0"><div style="display:grid;grid-template-columns:${cols};gap:10px;padding:0 14px;height:36px;align-items:center;font-size:12.5px;font-weight:700;color:${p.suave};background:${p.fundo}">${cab.map(c => `<span>${c}</span>`).join('')}</div>${linhas.map((l, i) => `<div style="display:grid;grid-template-columns:${cols};gap:10px;padding:0 14px;min-height:${alt}px;align-items:center;border-top:1px solid ${p.linha};font-size:13.5px;color:${p.texto};${i === sel ? 'background:#FFF8E1;box-shadow:inset 3px 0 0 #FFB800;' : ''}">${l.map((c, j) => `<div style="min-width:0;line-height:1.25;${j === 0 ? `font-weight:600;color:${p.titulo};` : ''}">${c}</div>`).join('')}</div>`).join('')}</div>`;
const r40Sub = (p, t) => `<div style="font-size:11.5px;font-weight:400;color:${p.suave}">${t}</div>`;
const r40Lista = (p, L, cel) => `<div style="background:${p.sup};border:1px solid ${p.borda};border-radius:14px;padding:2px 12px;flex:none">${L.map((x, i) => r28Pes(p, x[3] || '', x[0], x[1], x[2] || '', { i, alt: x[4] || 43 })).join('')}</div>`;
const r40Form = (...c) => `<div style="display:flex;flex-direction:column;gap:10px;padding-top:4px">${c.join('')}</div>`;
const r40Dois = (a, b) => `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:start">${a}${b}</div>`;
const r40Trava = (p, rot, val, nota) => r37Campo(p, rot, val, { icone: 'cadeado', auto: 1, nota });
const r40Texto = (p, t, cel) => `<div style="font-size:${cel ? 12.5 : 13}px;line-height:1.45;color:${p.texto}">${t}</div>`;
