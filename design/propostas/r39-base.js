/* ================= RODADA 39: OS RELATÓRIOS DOS DEPARTAMENTOS E DAS SECRETARIAS (issue #194; 18/12/2026) ================= */
// As regras são as respostas dele de 18/12/2026 (docs/decisoes/2026-12-18-departamentos-e-revistas-da-ebd.md, Seções 5.4 e 5.5):
//  - D1: as mesmas planilhas de janeiro de 2026 (os campos de cada um dos 8 estão na migração 092); o que o sistema sabe vem sozinho
//    (quantos do departamento são membros em comunhão, sem comunhão e congregados, do cadastro); o resto se anota; o que é "estado"
//    (o que não muda de um mês para o outro, o número de contribuintes da mensalidade) vem do mês anterior, para só conferir e enviar.
//  - D2: todo mês, até o dia 10 do mês seguinte.
//  - D3, as chancelas: qualquer instância preenche na sua esfera; quem preencheu primeiro define quem confere. O local (o dirigente
//    ou o líder do departamento) envia com o comprovante e não edita mais; a área edita no prazo; a Geral do departamento confirma ou
//    edita no prazo; a Secretaria Geral faz a conferência simples (o dinheiro e os erros) e, aceito, ninguém muda mais. Se a área
//    preencheu, o local não edita nem confere: vai direto à Geral. Se a Geral preencheu, só a Secretaria Geral mexe. Janelas com tempo.
//  - D4: o relatório informa o consolidado: o que foi para a Geral e o que ficou no local. O repasse à Geral vai com a foto do
//    comprovante; a Tesouraria Geral confere depois do prazo e, conferido, o valor lança sozinho no centro de custo do departamento. O
//    que ficou no local só entra na conta se marcado como na conta da igreja. SEM nome de contribuinte: só comprovantes.
//  - O acesso vem do cargo de departamento na Estrutura (o líder local da UMADESPA etc.).
// O exemplo: o relatório de FEVEREIRO de 2027 (o de janeiro, o primeiro no sistema, é o "mês anterior"). Hoje, conforme a tela, entre
// terça, 09/03/2027 e quinta, 25/03/2027. As respostas de 18/12 às perguntas P1 a P5 já estão no desenho;
// (as perguntas saíram do alto das telas).

/* ---------------- quem está vendo ---------------- */
const R39_U = {
  lucas: { ini: 'LM', nome: 'Lucas Moreira', papel: 'Líder local · UMADESPA' },
  abel: { ini: 'AN', nome: 'Pr. Abel Nogueira', papel: 'Dirigente · Vila Nova' },
  sara: { ini: 'SM', nome: 'Sara Mendes', papel: 'Superintendente local · EBD' },
  tiago: { ini: 'TB', nome: 'Ev. Tiago Barros', papel: 'UMADESPA · Área 2' },
  daniel: { ini: 'DR', nome: 'Pr. Daniel Rocha', papel: 'Líder geral · UMADESPA' },
  miriam: { ini: 'MC', nome: 'Miriam Costa', papel: 'Secretaria Geral' }
};
// [usuário, escopo do menu, o que o menu mostra]
const R39_NIV = {
  lucas: [R39_U.lucas, 'UMADESPA · Vila Nova', 'local'], abel: [R39_U.abel, 'Vila Nova · os 8', 'local'], sara: [R39_U.sara, 'EBD · Vila Nova', 'local'],
  tiago: [R39_U.tiago, 'UMADESPA · Área 2 · 12 congregações', 'area'], daniel: [R39_U.daniel, 'UMADESPA · a Igreja toda', 'geral'],
  miriam: [R39_U.miriam, 'Os 8 · a Igreja toda', 'sg']
};
// o menu do módulo: [grupo, [[ícone, função, quem vê]]]
const R39_MENU = [
  ['O mês', [['calendario', 'Painel do mês', 'local area geral sg'], ['doc', 'Relatório do mês', 'local area geral sg'], ['check', 'Para conferir', 'area geral sg']]],
  ['Resultados', [['grafico', 'Consolidado', 'local area geral sg'], ['tendencia', 'Mês a mês', 'local area geral sg']]],
  ['Regras', [['prancheta', 'Campos dos departamentos', 'sg'], ['relogio', 'Prazos', 'sg'], ['pessoas', 'Quem faz cada passo', 'sg']]]
];
CORES_MOD.departamentos = p => p.e ? { menu: '#2E0B1C', ativo: '#4A1530', cor: '#F9A8D4', cab: 'rgba(255,255,255,.10)', sub: '#F3C4DB' } : { menu: '#6B1238', ativo: '#861A49', cor: '#BE185D', cab: 'rgba(255,255,255,.12)', sub: '#F6CFE0' };
const r39Grupos = (nv, ativo) => R39_MENU.map(g => [g[0], g[1].filter(f => f[2].split(' ').includes(nv)).map(f => [f[0], f[1]].concat(f[1] === ativo ? [1] : [])), g[1].some(f => f[1] === ativo)]).filter(g => g[1].length);
// a casca do notebook (o módulo Departamentos, na cor dele) e a do celular
function r39Casca(p, k, ativo, conteudo, sobre) {
  const N = R39_NIV[k];
  return r16bAperta(casca(p, { lateralHtml: menuCor(p, 'departamentos', { titulo: 'Departamentos', escopo: N[1], grupos: r39Grupos(N[2], ativo), usuario: N[0] }), trilha: ['Departamentos', ativo], faixa: mc(p, 'departamentos').cor, conteudo, sobre }));
}
function r39Cel(p, titulo, conteudo, o = {}) {
  const h = cascaCel(p, { titulo, voltar: o.voltar, corBarra: p.e ? '#4A1530' : '#9D174D', conteudo, sobre: o.sobre });
  const marca = '<div style="flex:1;min-height:0;overflow:hidden;padding:16px;display:flex;flex-direction:column;gap:14px">';
  const i = h.indexOf(marca);
  const novo = '<div style="flex:1;min-height:0;overflow:hidden;padding:12px 14px;display:flex;flex-direction:column;gap:10px">';
  return i < 0 ? h : h.slice(0, i) + (o.semAbas ? '' : r12Abas(p, R12_ITENS.lider, 'Trabalho', 'pilulas')) + novo + h.slice(i + marca.length);
}

/* ---------------- as peças ---------------- */
const r39Cor = p => mc(p, 'departamentos').cor;
// a situação do relatório do mês
const R39_SIT = { falta: ['não começou', 'verm'], rasc: ['rascunho', 'ouro'], env: ['enviado · na área', 'azul'], area: ['a área preencheu', 'azul'], geral: ['na Geral', 'roxo'], sg: ['na Secretaria Geral', 'roxo'], aceito: ['aceito', 'verde'], dev: ['devolvido à Geral', 'verm'] };
const r39Sit = (p, s, t) => r18Etiq(p, t || R39_SIT[s][0], R39_SIT[s][1]);
// a sigla do departamento num quadradinho
const r39Sigla = (p, s, t = 34) => `<span style="width:${t}px;height:${t}px;border-radius:9px;flex:none;background:${mc(p, 'departamentos').fundo};color:${r39Cor(p)};display:flex;align-items:center;justify-content:center;font-size:${t > 30 ? 10.5 : 9.5}px;font-weight:800;letter-spacing:-.02em">${s}</span>`;
// de onde vem o número: 'cad' do cadastro (não se digita), 'ant' do mês anterior (confira), 'soma' (o sistema soma)
const R39_ORIG = { cad: ['do cadastro', 'cadeado', 'azul'], ant: ['do mês anterior', 'relogio', 'ouro'], soma: ['soma', 'mais', 'verde'], dom: ['dos domingos', 'calendario', 'verde'], calc: ['pela regra', 'cadeado', 'roxo'] };
const r39Orig = (p, o, curto) => { const x = R39_ORIG[o]; const T = R17_TONS[x[2]]; return `<span style="display:inline-flex;align-items:center;gap:3px;height:18px;padding:0 6px;border-radius:9px;font-size:10.5px;font-weight:700;white-space:nowrap;flex:none;background:${p.e ? T[2] : T[0]};color:${p.e ? T[3] : T[1]}">${ic(x[1], p.e ? T[3] : T[1], 11, 2.4)}${curto ? '' : x[0]}</span>`; };
// um campo de número: [rótulo, valor, origem, tipo ('n' número, 'r' dinheiro)]; o = { erro, foco, mudou: valor antigo, cel }
function r39Num(p, x, o = {}) {
  const [rot, v, orig, tipo] = x, din = tipo === 'r';
  const val = v === '' ? '' : din ? r18R(v) : String(v);
  const fixo = orig === 'cad' || orig === 'soma' || orig === 'dom' || orig === 'calc';
  const borda = o.erro ? `1.5px solid ${m8Verm(p)}` : o.foco ? '2px solid #FFB800' : fixo ? `1px dashed ${p.campoBorda}` : `1px solid ${p.campoBorda}`;
  const mudou = o.mudou !== undefined ? `<span style="font-size:11.5px;color:${p.suave};text-decoration:line-through;margin-right:6px">${din ? r18R(o.mudou) : o.mudou}</span>` : '';
  return `<div style="display:flex;flex-direction:column;gap:3px;min-width:0"><div style="display:flex;align-items:center;gap:5px;min-width:0;height:18px"><span style="font-size:12px;font-weight:600;color:${p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0">${rot}</span>${orig ? r39Orig(p, orig, 1) : ''}</div><span style="height:${o.cel ? 38 : 34}px;border:${borda};border-radius:8px;box-sizing:border-box;background:${fixo ? 'transparent' : p.campo};display:flex;align-items:center;justify-content:flex-end;gap:6px;padding:0 10px;font-size:14px;font-weight:${fixo ? 700 : 600};color:${p.titulo};font-variant-numeric:tabular-nums">${fixo && (orig === 'cad' || orig === 'calc') ? `<span style="margin-right:auto;display:flex">${ic('cadeado', p.suave, 13, 2)}</span>` : ''}${mudou}${val}</span></div>`;
}
// uma linha de campos (grade)
const r39Grade = (p, L, cols, o = {}) => `<div style="display:grid;grid-template-columns:repeat(${cols || L.length},minmax(0,1fr));gap:${o.cel ? 8 : 10}px">${L.map((x, i) => r39Num(p, x, Object.assign({ cel: o.cel }, (o.campo || {})[i] || {}))).join('')}</div>`;
// um valor só de leitura (a conferência): [rótulo, valor, tipo, valor antigo]
const r39Le = (p, x) => `<div style="display:flex;flex-direction:column;gap:1px;min-width:0"><span style="font-size:11.5px;color:${p.suave};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x[0]}</span><span style="font-size:15px;font-weight:700;color:${x[3] !== undefined ? r39Cor(p) : p.titulo};font-variant-numeric:tabular-nums;white-space:nowrap">${x[3] !== undefined ? `<span style="font-size:12px;font-weight:500;color:${p.suave};text-decoration:line-through;margin-right:5px">${x[2] === 'r' ? r18R(x[3]) : x[3]}</span>` : ''}${x[2] === 'r' ? r18R(x[1]) : x[1]}</span></div>`;
const r39LeGrade = (p, L, cols) => `<div style="display:grid;grid-template-columns:repeat(${cols || L.length},minmax(0,1fr));gap:8px 12px">${L.map(x => r39Le(p, x)).join('')}</div>`;
// o rótulo de um bloco dentro de um cartão
const r39Rot = (p, t, dir = '') => `<div style="display:flex;align-items:center;gap:8px;min-height:20px"><span style="font-size:11.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:${p.suave};flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${t}</span>${dir}</div>`;
// o caminho das chancelas: [título, quando, estado ('ok', 'agora', 'depois')]
const r39Caminho = (p, L) => r38Passos(p, L);
// os limites do mês (decisão de 18/12: em sequência, mas sem esperar; cada passo age assim que o de antes acontece, e os dias
// são LIMITES, não esperas; se tudo for feito no dia 5, o mês fecha no dia 5). Os dias são da Secretaria Geral, pela tela.
const R39_JAN = [['O local preenche e envia', 'até 10/03'], ['A área confere e pode corrigir', 'até 15/03'], ['A Geral do departamento confirma ou corrige', 'até 20/03'], ['A Secretaria Geral confere', 'até 25/03'], ['Aceito: ninguém muda mais', '']];
const r39Janelas = (p, agora, o = {}) => r39Caminho(p, R39_JAN.map((x, i) => [o.cel && i === 2 ? 'A Geral do departamento confirma' : x[0], (o.sub || {})[i] || x[1], i < agora ? 'ok' : i === agora ? 'agora' : 'depois']));
// a faixa das janelas, numa linha só (painel)
const r39Faixa = (p, agora) => `<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px">${R39_JAN.map((x, i) => `<div style="display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:10px;min-width:0;${i === agora ? 'background:#FFF4D1;border:1.5px solid #FFB800;' : `background:${p.sup};border:1px solid ${p.borda};`}">${r27Bola(p, i + 1, i < agora ? 'ok' : i === agora ? 'agora' : 'depois', 22)}<div style="min-width:0;line-height:1.25"><div style="font-size:12px;font-weight:700;color:${i === agora ? '#0A2342' : p.titulo};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${['Local', 'Área', 'Geral do departamento', 'Secretaria Geral', 'Aceito'][i]}</div><div style="font-size:11px;color:${i === agora ? '#5C4A12' : p.suave};white-space:nowrap">${x[1] || 'ninguém muda mais'}</div></div></div>`).join('')}</div>`;
// o comprovante (a foto): [arquivo, o que é]
const r39Comp = (p, a, cel) => r38Arq(p, a, { cel, ico: 'recibo', dir: `<span style="font-size:12px;font-weight:700;color:${p.link};flex:none">Ver</span>` });
// a foto do comprovante desenhada (a Tesouraria vê): [banco, valor, data, de, para]
const r39FotoPix = (p, x, alt = 210) => `<div style="height:${alt}px;border-radius:12px;background:${p.e ? '#0A1F3D' : '#EEF1F5'};border:1px solid ${p.borda};display:flex;align-items:center;justify-content:center;flex:none"><div style="width:220px;background:#FFFFFF;border-radius:8px;box-shadow:0 2px 10px rgba(10,35,66,.18);padding:12px 14px;display:flex;flex-direction:column;gap:5px;color:#1B2430;transform:rotate(-1.5deg)"><span style="font-size:11px;font-weight:700;color:#0F766E">${x[0]} · Pix enviado</span><strong style="font-size:20px;color:#0A2342">${r18R(x[1])}</strong><span style="font-size:10.5px;color:#5B6676">${x[2]}</span><span style="height:1px;background:#E2E8F0"></span><span style="font-size:10.5px;color:#5B6676">de ${x[3]}</span><span style="font-size:10.5px;color:#5B6676">para ${x[4]}</span></div></div>`;
// o fundo escuro e o diálogo por cima (notebook)
const r39Dialogo = (p, larg, html) => `<div style="position:absolute;inset:0;background:rgba(10,35,66,.45);display:flex;align-items:center;justify-content:center;z-index:5"><div style="width:${larg}px;background:${p.sup};border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.3);padding:20px 22px;display:flex;flex-direction:column;gap:12px">${html}</div></div>`;
// um botão de ouro ou de linha que ocupa o espaço
const r39Ouro = (p, t, ico, alt = 42, apagado) => apagado ? `<span style="height:${alt}px;padding:0 16px;border-radius:10px;background:${p.linha};color:${p.suave};display:flex;align-items:center;justify-content:center;gap:8px;font-size:14px;font-weight:700;white-space:nowrap">${ic(ico, p.suave, 18, 2.2)}${t}</span>` : r21Ouro(p, t, ico, alt);
// um número grande com rótulo (as contas do painel)
const r39Nums = (p, L, cel) => r16aNum(p, L, cel ? 2 : L.length);

/* ---------------- os dados de mentira: a UMADESPA de Vila Nova, fevereiro de 2027 ---------------- */
// [rótulo, valor, origem, tipo]
const R39_VN = {
  quantos: [['Em comunhão', 31, 'cad'], ['Sem comunhão', 2, 'cad'], ['Congregados', 7, 'cad'], ['Total do local', 40, 'soma']],
  acoes: [['Casas visitadas', 12], ['Jovens evangelizados', 9], ['Orações normais', 4, 'ant'], ['Extras', 1]],
  eventos: [['Local', 1], ['Área', 0], ['Geral', 1]],
  integ: [['Conversão', 2], ['Reconciliação', 1], ['De outra igreja', 0]],
  din: [['Contribuintes', 14, 'ant'], ['Mensalidades', 140, 'calc', 'r'], ['Ofertas de culto', 60, '', 'r'], ['Campanhas', 0, '', 'r'], ['Outros', 0, '', 'r']],
  total: 200, geral: 50, local: 150, regra: '25% do total'
};
const R39_ARQ_G = ['pix-geral.jpg', 'Pix · R$ 50,00 · 05/03'], R39_ARQ_L = ['pix-local.jpg', 'Pix · R$ 150,00 · 05/03'];
// os 8 de Vila Nova no painel do dirigente: [sigla, nome, quem preenche, situação, o que falta ou quando]
const R39_OITO = [
  ['UCA', 'UCADESPA', 'Ir. Joana Prado', 'env', 'enviado em 05/03'],
  ['UMA', 'UMADESPA', 'Lucas Moreira', 'rasc', 'falta o comprovante'],
  ['USA', 'USADESPA', 'Ir. Lídia Campos', 'env', 'enviado em 08/03'],
  ['UHA', 'UHADESPA', 'Dc. Paulo Reis', 'falta', 'ninguém abriu ainda'],
  ['SEMI', 'SEMIADESPA', 'Ev. Marta Silva', 'env', 'enviado em 02/03'],
  ['AF', 'Ação da Fé', 'Ir. Rosa Lima', 'env', 'enviado em 06/03'],
  ['EBD', 'EBD', 'Sara Mendes', 'rasc', '3 de 4 domingos'],
  ['FAM', 'Família', 'cargo vago', 'falta', 'o senhor preenche']
];
// as 12 congregações da Área 2 na UMADESPA: [congregação, quem preenche, situação, quando, para a Geral]
const R39_A2 = [
  ['Vila Nova', 'Lucas Moreira', 'rasc', 'falta o comprovante', 0], ['Cidade Jardim', 'Ana Beatriz', 'env', '04/03', 40], ['Bela Vista', 'cargo vago', 'falta', '—', 0],
  ['Jardim Ipê', 'Mateus Pinto', 'env', '07/03', 35], ['Monte Sião', 'Davi Araújo', 'env', '08/03', 80], ['Nova Esperança', 'Júlia Ramos', 'aceito', '03/03', 25],
  ['Boas Novas', 'Pedro Lins', 'rasc', 'faltam as ações', 0], ['Monte Carmelo', 'Raquel Dias', 'env', '09/03', 30], ['Vale da Bênção', 'Elias Souto', 'falta', '—', 0],
  ['Santa Rita', 'Noemi Faria', 'env', '06/03', 20], ['Parque Verde', 'Caleb Nunes', 'env', '09/03', 45], ['Recanto', 'Ester Gomes', 'falta', '—', 0]
];
// uma tabela compacta: cols (grid), cabeçalho, linhas (células em HTML); o.alt a altura da linha, o.total a última linha em negrito, o.sel a linha marcada
const r39Tab = (p, cols, cab, linhas, o = {}) => `<div style="background:${p.sup};border:1px solid ${p.borda};border-radius:14px;overflow:hidden;flex:none"><div style="display:grid;grid-template-columns:${cols};gap:10px;padding:0 14px;height:34px;align-items:center;font-size:12px;font-weight:700;color:${p.suave};background:${p.fundo}">${cab.map((c, i) => `<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;${i && o.dir ? 'text-align:right;' : ''}">${c}</span>`).join('')}</div>${linhas.map((l, li) => { const tot = o.total && li === linhas.length - 1, sel = o.sel === li; return `<div style="display:grid;grid-template-columns:${cols};gap:10px;padding:0 14px;min-height:${o.alt || 36}px;align-items:center;border-top:${tot ? 1.5 : 1}px solid ${tot ? p.borda : p.linha};font-size:13px;color:${p.texto};${tot ? `background:${p.fundo};font-weight:700;` : ''}${sel ? `background:${p.e ? '#3A2E0B' : '#FFF8E1'};box-shadow:inset 3px 0 0 #FFB800;` : ''}">${l.map((c, i) => `<span style="${i === 0 ? `font-weight:${tot ? 800 : 600};color:${p.titulo};` : ''}${i && o.dir ? 'text-align:right;font-variant-numeric:tabular-nums;' : ''}min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${c}</span>`).join('')}</div>`; }).join('')}</div>`;
const R39_TRACO = '—';
