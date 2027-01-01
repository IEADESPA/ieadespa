/* ---------------- as peças que só a Escola Bíblica usa (o aspecto em r44.css) ---------------- */
const r44Ini = n => n.replace(/^(Ir\.|Pr\.|Dc\.|Pb\.) /, '').split(' ').filter((_, i, a) => i === 0 || i === a.length - 1).map(x => x[0]).join('');
const r44Av = n => r42Av(r44Ini(n));
const r44Pc = (a, b) => Math.round(a * 100 / b) + '%';
const r44Ic = (ico, tom = '') => `<i class="sig q ${tom}">${r42Ic(ico, 18, 'currentColor')}</i>`;
// o medidor: quantos vieram dos que estão matriculados: L = [[rótulo, presentes, matriculados, o que vem à direita]]
const r44Med = (L, r = 104) => `<div class="med" style="--r:${r}px">${L.map(x => `<b>${x[0]}</b><div class="pr" title="${x[0]}: ${x[1]} de ${x[2]}"><i style="width:${(x[1] * 100 / x[2]).toFixed(1)}%"></i></div><small>${x[3] || `<b>${r44Pc(x[1], x[2])}</b> · ${r42N(x[1])} de ${r42N(x[2])}`}</small>`).join('')}</div>`;
// a curva de domingo a domingo: matriculados e presentes no mesmo eixo, com o nome e o número na ponta
function r44Curva(rot, mat, pre, d, W = 560, H = 190) {
  if (ehCel(d)) { W = 330; H = 180; }
  const e = 26, dir = 84, a = 12, b = 22, n = rot.length, x = i => e + i * (W - e - dir) / (n - 1), y = v => a + (1 - v / 100) * (H - a - b);
  const linha = (L, cor) => `<polyline points="${L.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round"/>${L.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${i === n - 1 ? 4.5 : 3}" fill="${cor}" stroke="#fff" stroke-width="1.5"><title>${rot[i]}: ${v}</title></circle>`).join('')}`;
  const ponta = (L, t) => `<text x="${W - dir + 9}" y="${y(L[n - 1]) + 1}" font-size="13" font-weight="800" fill="#0A2342">${L[n - 1]}</text><text x="${W - dir + 9}" y="${y(L[n - 1]) + 14}" font-size="11" fill="#5F6673">${t}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block" font-family="inherit" role="img" aria-label="Matriculados e presentes, de domingo a domingo">${[0, 50, 100].map(v => `<line x1="${e}" x2="${W - dir}" y1="${y(v)}" y2="${y(v)}" stroke="${v ? '#EEF1F5' : '#C9CFD8'}"/><text x="${e - 5}" y="${y(v) + 4}" font-size="10.5" text-anchor="end" fill="#5F6673">${v}</text>`).join('')}${rot.map((t, i) => (ehCel(d) && i % 2 ? '' : `<text x="${x(i)}" y="${H - 5}" font-size="10.5" text-anchor="middle" fill="#5F6673">${t}</text>`)).join('')}${linha(mat, '#BE185D')}${linha(pre, '#2563EB')}${ponta(mat, 'matriculados')}${ponta(pre, 'presentes')}</svg>`;
}
// o contador com menos e mais
const r44Mm = (v, foco) => `<i class="ps44${foco ? ' foco' : ''}"><i>−</i><b>${v}</b><i>+</i></i>`;
// um aluno na chamada: a linha inteira é o botão; verde = veio
const r44Al = (n, on, sub) => `<span class="al${on ? ' on' : ''}">${r44Av(n)}<b>${n}${sub ? `<small>${sub}</small>` : ''}</b><em>${on ? 'veio' : ''}<i>${on ? r42Ic('check', 15, '#fff', 3) : ''}</i></em></span>`;
// a faixa da internet, no alto da chamada
const r44Rede = (sem, t) => `<div class="rede${sem ? ' sem' : ''}">${r42Ic(sem ? 'alerta' : 'check', 16, 'currentColor', 2.2)}<span>${t}</span></div>`;
// a escolha de uma opção: [título, detalhe, escolhida]
const r44Esc = L => `<div class="esc">${L.map(x => `<span class="${x[2] ? 'on' : ''}"><i></i><span><b>${x[0]}</b>${x[1] ? `<small>${x[1]}</small>` : ''}</span></span>`).join('')}</div>`;
// o pé fixo do celular (fora da lista que rola)
const r44Pe = (...x) => `<div class="pe44">${x.join('')}</div>`;
// as abas das Classes e das Revistas
const r44AbasC = on => r42Abas([['Classes', 5, 'r44-classes|local'], ['Alunos', 86, 'r44-alunos|lista'], ['Quem está faltando', 6, 'r44-faltas|local']], on);
const R44_ABR = { local: [['Pedir', '', 'r44-pedido|pedir'], ['Receber', '', 'r44-entrega|local'], ['Pagar', '', 'r44-pagar|local']], geral: [['O trimestre', '', 'r44-editora|abrir'], ['Juntar os pedidos', '', 'r44-editora|juntar'], ['Mandar à editora', '', 'r44-editora|editora'], ['Entregar', '', 'r44-entrega|silas'], ['Pagamentos', '', 'r44-pagar|silas']] };
const r44AbasR = (nv, on) => r42Abas(R44_ABR[nv], on);
