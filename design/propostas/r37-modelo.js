/* ---------------- 4. "+ MODELO NOVO" DOS MODELOS DO TERMO DE POSSE (#87, F4) ---------------- */
// A r34 aprovou os modelos da parte 1 do termo, um por cargo ou função (o do dirigente é o Art. 117 do Regimento e não se
// muda; os outros a Secretaria Geral ajusta; a mudança vale para os termos novos, e os já aceitos ficam como foram aceitos).
// O "+ Modelo novo" estava no cartão, sem desenho. Aqui: o nome, para quais cargos (cada cargo tem um modelo só; o cargo que
// não tem modelo próprio usa "Outras funções com acesso"), o texto do serviço com os campos que o sistema preenche, e o que
// acontece depois de salvar. A qualificação, a natureza voluntária e a entrega são iguais em todos e o sistema põe sozinho.
// O exemplo: a Secretaria Geral cria o modelo da EBD (líder e vice-líder); o Lucas, líder da EBD de Vila Nova, recebe o termo de
// 2027 já com o texto novo. Hoje: 08/01/2027.
const R37_MOD_HOJE = '08/01/2027';
const R37_EBD = 'dirigir a Escola Bíblica Dominical da Congregação, organizar as classes, os professores e as revistas, cuidar da chamada e prestar contas do trabalho a quem o pôs na função. O vice-líder auxilia o líder e o substitui nas ausências.';
// o texto com os campos que o sistema preenche (em amarelo)
const r37Preenche = t => `<span style="background:#FFF4D1;color:#8A5A00;font-weight:700;border-radius:4px;padding:0 3px">${t}</span>`;
const r37TextoEbd = (cargo, cong, data) => `O OUTORGADO assume, de ${data} a 31 de dezembro de 2027, a função de ${cargo} da Congregação ${cong}, para ${R37_EBD}`;
// os cargos para escolher: [nome, situação: 'on' | 'off' | 'tem' (já tem modelo)]
const R37_CARGOS_MOD = [['Líder da EBD', 'on'], ['Vice-líder da EBD', 'on'], ['Secretário da EBD', 'off'], ['Líder dos jovens', 'off'], ['Tesoureiro', 'tem'], ['Dirigente', 'tem']];
const r37ChipCargo = (p, x) => `<span style="height:30px;padding:0 11px;border-radius:15px;box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;white-space:nowrap;${x[1] === 'on' ? 'background:#0A2342;color:#FFFFFF;' : x[1] === 'tem' ? `background:${p.fundo};color:${p.suave};border:1px dashed ${p.campoBorda};` : `border:1px solid ${p.campoBorda};color:${p.texto};`}">${x[1] === 'on' ? ic('check', '#FFFFFF', 13, 2.6) : x[1] === 'tem' ? ic('cadeado', p.suave, 12, 2.2) : ''}${x[0]}${x[1] === 'tem' ? ' · já tem modelo' : ''}</span>`;
function r37ModNovo(p, cel) {
  const cargos = `<div style="display:flex;flex-direction:column;gap:5px"><span style="font-size:12.5px;font-weight:600;color:${p.titulo}">Para quais cargos<span style="color:${m8Verm(p)}">*</span><span style="font-weight:400;color:${p.suave}"> · cada cargo tem um modelo só</span></span><div style="display:flex;flex-wrap:wrap;gap:6px">${R37_CARGOS_MOD.slice(0, cel ? 4 : 6).map(x => r37ChipCargo(p, x)).join('')}</div></div>`;
  const nome = r37Campo(p, 'Nome do modelo', 'Líder da EBD', { obrig: 1, icone: 'doc' });
  const barra = `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><span style="font-size:12px;color:${p.suave}">Pôr no texto:</span>${['cargo', 'congregação', 'data da posse'].map(t => `<span style="height:26px;padding:0 9px;border-radius:7px;border:1px solid #F2D27A;background:#FFF4D1;color:#8A5A00;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:4px">${ic('mais', '#8A5A00', 11, 2.6)}${t}</span>`).join('')}</div>`;
  const texto = `<div style="display:flex;flex-direction:column;gap:5px"><span style="font-size:12.5px;font-weight:600;color:${p.titulo}">O serviço do cargo<span style="color:${m8Verm(p)}">*</span><span style="font-weight:400;color:${p.suave}"> · a parte que muda</span></span>${barra}<div style="border:2px solid #FFB800;border-radius:10px;background:${p.campo};padding:9px 12px;font-size:13px;line-height:1.55;color:${p.texto};text-align:justify">${r37TextoEbd(r37Preenche('cargo'), r37Preenche('congregação'), r37Preenche('data da posse'))}${cel ? '' : `<span style="display:inline-block;width:1.5px;height:15px;background:${p.titulo};vertical-align:-2px;margin-left:1px"></span>`}</div></div>`;
  const fixo = r20Nota(p, cel ? 'A qualificação, a natureza voluntária e a entrega o sistema põe sozinho, iguais em todos.' : 'O que está em amarelo o sistema preenche com cada pessoa. A qualificação (nome, CPF, endereço), a natureza voluntária e a entrega vêm iguais em todos os modelos, e o sistema põe sozinho.');
  if (cel) return r32EsCel(p, 'Modelo novo', `${nome}${cargos}${texto}${fixo}${r21Ouro(p, 'Salvar o modelo', 'check', 44)}`);
  const esq = r32Car(p, 'O modelo', '', `<div style="display:flex;flex-direction:column;gap:12px;padding-top:4px">${nome}${cargos}${r31Fatos(p, [['Vale para', 'os termos novos, de hoje em diante'], ['Hoje esses cargos usam', '“Outras funções com acesso” (12 termos aceitos em 2027)']])}</div>`);
  const dir = r32Car(p, 'O texto da parte 1', r18Etiq(p, 'escrevendo', 'ouro'), `${texto}${fixo}<div style="display:flex;gap:10px;padding-top:4px">${r21Ouro(p, 'Salvar o modelo', 'check', 42).replace('justify-content:center', 'justify-content:center;flex:1.4')}${r28Bt(p, 'Ver como fica no PDF', 'doc')}</div>`);
  const tit = r18Tit(p, 'Modelo novo do termo', `a parte 1, a do cargo · a LGPD e o acesso são iguais para todos · ${R37_MOD_HOJE}`, m8Linha(p, 'Cancelar', 'voltar'));
  return r36Es(p, 'geral', 'Modelos do termo', `${tit}${r17Dois(esq, dir, '1fr 1.25fr')}`, ['Modelos do termo', 'Modelo novo']);
}
// depois de salvar: a lista dos modelos, com o novo
function r37ModLista(p, cel) {
  const L = [['Dirigente', 'o titular', '45', 'reg'], ['Vice-dirigente', 'da congregação', '41'], ['Secretário', '1º e 2º, da congregação', '84'], ['Tesoureiro', '1º e 2º, da congregação', '82'], ['Pastor de área', 'um por área', '9'], ['Secretário e tesoureiro da área', 'da área', '18'], ['Líder da EBD', 'líder e vice-líder da EBD', '0', 'novo'], ['Outras funções com acesso', 'departamentos', '27']];
  const linhas = L.map((m, i) => r28Pes(p, r32Ic(p, m[3] === 'reg' ? 'livro' : 'doc', m[3] === 'reg' || m[3] === 'novo' ? 'ouro' : ''), m[0], `${m[1]} · ${m[2]} termos em 2027`, m[3] === 'reg' ? r18Etiq(p, 'Regimento', 'ouro') : m[3] === 'novo' ? r18Etiq(p, 'novo hoje', 'verde') : cel ? r28Mais(p, '›') : '', { i, alt: cel ? 42 : 44, sel: m[3] === 'novo' })).join('');
  const lista = r32Car(p, 'Os modelos da parte 1', cel ? '' : r28Mais(p, '+ Modelo novo'), linhas, cel);
  const ok = r16aAviso(p, cel ? '<strong>Modelo salvo.</strong> Os termos novos da EBD já saem com ele.' : '<strong>O modelo “Líder da EBD” foi salvo.</strong> Os termos novos do líder e do vice-líder da EBD já saem com ele.');
  if (cel) return r32EsCel(p, 'Modelos do termo', `${ok}${lista}`);
  const vai = r32Car(p, 'O que acontece agora', '', r28Vai(p, [['doc', 'Quem for posto como líder ou vice-líder da EBD recebe o termo com este texto.'], ['cadeado', 'Os 12 termos da EBD já aceitos em 2027 ficam como foram aceitos, com o texto de “Outras funções”.'], ['lapis', 'Mudar o modelo depois vale só para os termos novos, como nos outros modelos.']]));
  const tit = r18Tit(p, 'Os modelos do termo, por cargo', `a parte 1 muda conforme o cargo · a LGPD e o acesso são iguais para todos · ${R37_MOD_HOJE}`);
  return r36Es(p, 'geral', 'Modelos do termo', `${tit}${ok}${r17Dois(lista, r18Col(vai, r20Nota(p, 'Um modelo não se apaga: os termos aceitos com ele continuam guardados com o texto dele.')), '1fr 1fr')}`, ['Modelos do termo']);
}
// o Lucas, líder da EBD de Vila Nova, recebe o termo de 2027 com o texto novo (Minha vida, a 1ª das três partes)
function r37ModPessoa(p, cel) {
  const texto = `<div style="font-size:13px;line-height:1.55;color:${p.texto};text-align:justify"><p style="margin:0 0 8px"><strong style="color:${p.titulo}">DO SERVIÇO:</strong> ${r37TextoEbd('Líder da EBD', 'Vila Nova', '8 de janeiro')}</p>${cel ? '' : `<p style="margin:0"><strong style="color:${p.titulo}">DA NATUREZA VOLUNTÁRIA:</strong> O OUTORGADO declara exercer a função de forma voluntária, nos termos da Lei nº 9.608/98 (Voluntariado), sem vínculo empregatício nem salário, e aderir ao Estatuto Social e ao Regimento Interno da IEADESPA.</p>`}</div>`;
  if (cel) return r28MvCel(p, 'Termo de posse', `<strong style="font-size:14px;color:${p.titulo}">1 de 3 · O cargo: Líder da EBD</strong>${r37Caixa(p, texto, { fundo: p.sup })}${r21Ouro(p, 'Li. Próxima: LGPD', 'seta', 44)}${r20Nota(p, 'O aceite com a sua senha vem na 3ª parte e vale para as três.')}`);
  const lado = r32Car(p, 'O seu termo de 2027', r18Etiq(p, 'lendo a 1ª', 'ouro'), r31Fatos(p, [['O cargo', 'Líder da EBD de Vila Nova (nº 7)'], ['Mandato', '08/01/2027 a 31/12/2027'], ['Posto por', 'Pr. Abel Nogueira, dirigente'], ['A parte 1', 'o modelo “Líder da EBD”, de hoje'], ['O aceite', 'na 3ª parte, com a sua senha']]));
  const parte1 = r32Car(p, '1 de 3 · Termo de posse e serviço voluntário · Líder da EBD', '', `${texto}<div style="border-top:1px solid ${p.linha};padding-top:10px;display:flex;align-items:center;gap:10px"><span style="flex:1;font-size:12.5px;color:${p.suave}">Depois vêm a LGPD e o acesso, iguais para todos.</span>${r21Ouro(p, 'Li. Próxima: LGPD', 'seta', 42)}</div>`);
  const tit = r18Tit(p, 'O seu termo de 2027 para aceitar', `todo mundo que trabalha na igreja e usa o sistema assina o seu · chegou hoje · ${R37_MOD_HOJE}`);
  return r28Mv(p, R36_USU.lucas, ['Termo de posse'], `${tit}${r17Dois(lado, parte1, '1fr 1.5fr')}`);
}
const r37Modelo = (p, k, d) => { const cel = ehCel(d); return k === 'lista' ? r37ModLista(p, cel) : k === 'pessoa' ? r37ModPessoa(p, cel) : r37ModNovo(p, cel); };
const PERFIS37_MOD = [['novo', 'Secretaria Geral · o modelo novo'], ['lista', 'Secretaria Geral · depois de salvar'], ['pessoa', 'Lucas, líder da EBD de Vila Nova · o termo com o texto novo']];
