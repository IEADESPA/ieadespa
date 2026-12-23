// prova-meses.js — os meses do batismo (#247) no Edge de verdade (sempre com --disable-gpu), com a CSP final: a Geral e a congregação, a 360, 390, 412 e
// 1280 px. Usa o equipamento das provas da Estrutura; só a rota meses-batismo e a lista das turmas respondem daqui, com dados de mentira e o texto de ataque.
// Rodar: node prova-meses.js (PUPPETEER_CORE e FOTOS=<pasta> opcionais).
"use strict";
const E = require("../front-estrutura/equipamento.js");
const dados = require("../front-estrutura/dados-celular.js");
const { ok, abrir, limpo, foto, fim, rodar, calmo, pausa } = E;
const NOMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const texto = (m) => m.map((x) => NOMES[x - 1]).join(", ").replace(/, ([^,]+)$/, " e $1");
const TURMA = { turmaId: 1, dataBatismo: "2027-05-09", local: "Templo Sede <img src=x onerror=alert(1)>", tipoLocal: "TEMPLO", autorizacaoMesa: false, totalCandidatos: 3, status: "ABERTA" };

function responder(estado, metodo, u, corpo) {
  const rota = u.pathname.replace("/api/", "");
  estado.meses = estado.meses || [5, 10];
  if (rota === "turmas-batismo") return { corpo: [TURMA] };
  if (rota === "candidatos-batismo") return { corpo: [] };
  if (rota !== "meses-batismo") return dados.responder(estado, metodo, u, corpo);
  if (metodo === "PUT") { estado.enviado = corpo; estado.meses = corpo.meses; }
  return { corpo: { sucesso: true, meses: estado.meses, texto: texto(estado.meses), ...(metodo === "PUT" ? { mensagem: `Meses do batismo gravados: ${texto(estado.meses)}.` } : {}),
    ...(estado.nivel === "geral" ? { foraDosMeses: estado.meses.includes(5) ? [] : [{ dataBatismo: TURMA.dataBatismo, local: TURMA.local }] } : {}) } };
}
async function abrirBatismo(nivel, largura) {
  const s = await abrir(nivel, largura, { responder, extra: { nivel } });
  await s.page.evaluate((geral) => { authPermissoes = ["consagracoes"]; authPermissoesGerais = geral ? ["consagracoes"] : []; entrarModulo("eclesiastica"); }, nivel === "geral");
  await s.page.waitForFunction(() => document.querySelector("#resultadoListaTurmasBatismo table") && document.querySelector("#batismoMesesOpcoes input"), { timeout: 15000 }).catch(() => null);
  await calmo(s.page);
  return s;
}
const tela = (page) => page.evaluate(() => {
  const ve = (id) => { const e = document.getElementById(id); return !!(e && e.getClientRects().length); };
  const form = document.getElementById("batismoMesesForm"), w = document.documentElement.clientWidth;
  const alvos = [...form.querySelectorAll("label, button")].filter((e) => e.getClientRects().length);
  const rotulo = document.querySelector('label[for="turmaBatismoData"]'), data = document.getElementById("turmaBatismoData");
  const perto = data.getBoundingClientRect().top - rotulo.getBoundingClientRect().bottom;
  return { rotulo: ve("turmaBatismoMeses") && perto >= 0 && perto < 30 ? rotulo.textContent : "", titulo: ve("batismoMesesTexto"), form: ve("batismoMesesForm"), texto: document.getElementById("batismoMesesTexto").textContent,
    marcados: [...form.querySelectorAll("input:checked")].map((i) => Number(i.value)), resultado: document.getElementById("resultadoMesesBatismo").innerText,
    baixos: alvos.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent), fora: alvos.filter((e) => e.getBoundingClientRect().right > w + 1).map((e) => e.textContent),
    lista: document.getElementById("resultadoListaTurmasBatismo").innerText, imagens: document.querySelectorAll("#resultadoMesesBatismo img, #resultadoListaTurmasBatismo img").length };
});
const rolar = (page) => page.evaluate(() => document.getElementById("batismoMesesTexto").scrollIntoView({ block: "start" }));

async function aGeralEscolhe(largura) {
  const s = await abrirBatismo("geral", largura);
  let t = await tela(s.page);
  ok(t.titulo && t.form && t.texto === "maio e outubro" && t.marcados.join() === "5,10" && t.rotulo === "Data do batismo: só em maio e outubro.", `${largura}: a Geral vê os 12 meses, com maio e outubro marcados, e os meses logo acima da data`, t);
  ok(!t.baixos.length && !t.fora.length, `${largura}: alvos de 44 px e nada fora da tela`, [t.baixos, t.fora]);
  await rolar(s.page); await foto(s, "meses-antes");
  // o clique de verdade em cada mês, com ele no meio da tela (no alto, a barra fixa do celular o cobriria)
  for (const n of [5, 10, 3, 7, 11]) { const alvo = await s.page.$(`label:has(#batismoMes_${n})`); await alvo.evaluate((e) => e.scrollIntoView({ block: "center" })); await calmo(s.page); await alvo.click(); }
  await (await s.page.$("#batismoMesesForm button")).click();
  await s.page.waitForFunction(() => /gravados/.test(document.getElementById("resultadoMesesBatismo").textContent), { timeout: 10000 }).catch(() => null);
  await pausa(150); await calmo(s.page);
  t = await tela(s.page);
  ok(s.estado.enviado && JSON.stringify(s.estado.enviado) === '{"meses":[3,7,11]}', `${largura}: envia março, julho e novembro`, s.estado.enviado);
  ok(t.texto === "março, julho e novembro" && /março, julho e novembro/.test(t.rotulo) && /09\/05\/2027 \(Templo Sede/.test(t.resultado) && /continua valendo/.test(limpo(t.resultado)), `${largura}: mostra os meses novos e avisa do batismo marcado em maio`, t.resultado);
  ok(/09\/05\/2027/.test(t.lista) && !t.imagens, `${largura}: a lista mostra o mesmo dia, e o texto do servidor não vira código`, t.lista);
  await rolar(s.page); await foto(s, "meses-depois");
  await fim(s, `Geral ${largura}`);
}
async function aCongregacaoSoLe(largura) {
  const s = await abrirBatismo("local", largura);
  const t = await tela(s.page);
  ok(t.titulo && !t.form && t.texto === "maio e outubro" && t.rotulo === "Data do batismo: só em maio e outubro." && !t.resultado, `${largura}: a congregação lê os meses, também junto da data, sem o formulário nem o aviso`, t);
  await rolar(s.page); await foto(s, "meses-congregacao");
  await fim(s, `congregação ${largura}`);
}
rodar("prova dos meses do batismo (#247)", { meses: [aGeralEscolhe, aCongregacaoSoLe] }, async () => { await aGeralEscolhe(1280); await aCongregacaoSoLe(1280); });
