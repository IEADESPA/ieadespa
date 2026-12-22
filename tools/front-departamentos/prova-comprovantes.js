// prova-comprovantes.js — a 4ª fatia (#194; r39-dinheiro): no Financeiro, a Tesouraria Geral confere os comprovantes dos departamentos. O que bate lança
// sozinho; o que não bate pede o valor visto e o motivo, e nada entra; os lançados do mês, com a conta, a foto e o estorno. Rodar pelo PowerShell (README).
"use strict";
const { ok, abrir, clicar, escrever, menu, texto, foto, limpa, fim, rodar } = require("./equipamento.js");
const M = require("./servidor-de-mentira.js");

const FEV = "2027-02", ITEM = "Comprovantes dos departamentos";
const pedido = (e, acao) => e.pedidos.filter((p) => p.caminho === `comprovantes/${acao}`).at(-1);
const fotos = (e, dep, cong, destino) => e.relatorios.get(M.chaveDe(dep, cong, FEV)).comprovantes.filter((k) => k.destino === destino);
const MONTE_SIAO = { ...M.VILA_NOVA, valores: { ...M.VILA_NOVA.valores, contribuintes: 26 } };
function igreja(hoje = "2027-03-11") {
  const e = M.novoEstado({ perfil: "joao", hoje });
  M.por(e, 2, 12, FEV, M.VILA_NOVA, "NA_AREA", { lider: "Lucas Moreira" });
  M.por(e, 2, 16, FEV, MONTE_SIAO, "NA_AREA", { lider: "Davi Araújo" });
  M.por(e, 3, 12, FEV, { ...M.VILA_NOVA, valores: { ...M.VILA_NOVA.valores, contribuintes: 12 }, naConta: false }, "NA_AREA");
  M.encher(e, FEV, "ACEITO", { so: (d, c) => c >= 17 && c <= 24 });
  return e;
}
const aba = (s, nome) => clicar(s, nome, `${s.raiz} ${s.celular ? ".abas button" : "nav.abas button"}`);

async function conferencia(largura) {
  const e = igreja(), rot = `conferir ${largura}`, s = await abrir(e, largura, { modulo: "financeiro" });
  ok(await menu(s, ITEM), `${rot}: o item está no menu do Financeiro`);
  let t = await texto(s);
  ok(s.celular || t.includes("Comprovantes dos departamentos · fevereiro") && t.includes("confira assim que chega · hoje, quinta, 11/03/2027"), `${rot}: o título e o dia`, t.slice(0, 300));
  ok(t.includes("Vila Nova · para a Geral") && t.includes("R$ 50,00: 25% de R$ 200,00, a regra da UMADESPA") && t.includes("09/03, por Lucas Moreira, líder local"), `${rot}: a conta e quem enviou`, t.slice(0, 1200));
  ok(/conferido, lança sozinho/i.test(t) && t.includes("Entrada no centro de custo UMADESPA (Geral) · repasse de Vila Nova, fevereiro") && t.includes("+ R$ 50,00"), `${rot}: o que lança sozinho`, t.slice(0, 1400));
  if (!s.celular) ok(t.includes("UMADESPA · Monte Sião") && t.includes("o local, na conta da igreja · foto de 05/03") && t.includes("12 × R$ 5,00"), `${rot}: a fila diz a conta de cada um`, t.slice(300, 900));
  await limpa(s, rot); await foto(s, "comprovantes-conferir", s.celular);
  ok(await clicar(s, s.celular ? "Conferido: lançar" : "Conferido no extrato: lançar"), `${rot}: confere`);
  ok(pedido(e, "conferir")?.corpo.id === fotos(e, 2, 12, "GERAL")[0].id && fotos(e, 2, 12, "GERAL")[0].situacao === "CONFERIDO", `${rot}: lança a parte da Geral`, pedido(e, "conferir"));
  t = await texto(s);
  ok(t.includes("Vila Nova · o local, na conta") && t.includes("R$ 150,00: R$ 200,00 − R$ 50,00 da Geral") && t.includes("UMADESPA · Vila Nova (local) · o saldo do local, fevereiro"), `${rot}: passa ao seguinte, o do local`, t.slice(0, 900));
  await fim(s, rot);
}

async function naoBate(largura) {
  const e = igreja("2027-03-08"), rot = `não bate ${largura}`;
  fotos(e, 2, 16, "GERAL")[0].naFoto = 7000;
  const s = await abrir(e, largura, { modulo: "financeiro" });
  await menu(s, ITEM);
  ok(await clicar(s, "~UMADESPA · Monte Sião"), `${rot}: abre Monte Sião na fila`);
  ok(await clicar(s, "Não bate", `${s.raiz} .corpo button`), `${rot}: não bate`);
  let t = await texto(s);
  ok(t.includes("Nada é lançado até bater. O aviso vai ao líder local, ao dirigente de Monte Sião, ao líder geral da UMADESPA e à Secretaria Geral. Até 10/03, o local corrige o relatório."), `${rot}: diz quem é avisado e o prazo`, t.slice(0, 1500));
  ok(await clicar(s, "Não bate: avisar e devolver") && !pedido(e, "nao-bate") && (await texto(s)).includes("Diga o valor que está na foto"), `${rot}: sem o valor não vai`);
  ok(await escrever(s, "O valor no comprovante", "70,00") && await clicar(s, "Não bate: avisar e devolver") && !pedido(e, "nao-bate") && (await texto(s)).includes("Escreva o que não bateu."), `${rot}: nem sem o motivo`);
  ok(await escrever(s, "O que não bateu", "o Pix é de R$ 70,00; a conta dá R$ 80,00"), `${rot}: o motivo`);
  await limpa(s, `${rot} escrevendo`); await foto(s, "comprovantes-nao-bate", s.celular);
  ok(await clicar(s, "Não bate: avisar e devolver") && pedido(e, "nao-bate")?.corpo.valorVisto === "70,00", `${rot}: vai com o valor e o motivo`, pedido(e, "nao-bate"));
  ok(await aba(s, "Não bate"), `${rot}: a aba do que não bate`);
  t = await texto(s);
  ok(t.includes("Monte Sião · para a Geral") && t.includes("R$ 70,00, na foto de 05/03") && t.includes("a conta dá R$ 80,00") && !t.includes("Conferido no extrato"), `${rot}: fica lá, sem botão de lançar`, t.slice(0, 1200));
  await limpa(s, `${rot} marcado`); await foto(s, "comprovantes-marcado", s.celular);
  await fim(s, rot);
}

async function lancados(largura) {
  const e = igreja(), rot = `lançados ${largura}`, s = await abrir(e, largura, { modulo: "financeiro" });
  await menu(s, ITEM);
  ok(await aba(s, "Lançados"), `${rot}: abre`);
  let t = await texto(s);
  ok(/Lançados R\$ [\d.]+,\d\d/.test(t) && (s.celular || /Conferidos \d+ de \d+ de fevereiro/.test(t) && t.includes("Quando Centro de custo De onde Valor Quem conferiu") && t.includes("João da Silva")), `${rot}: os números e a tabela`, t.slice(0, 900));
  await limpa(s, rot); await foto(s, "comprovantes-lancados");
  ok(await clicar(s, "~(Geral)", `${s.raiz} ${s.celular ? ".fila" : "table"} button`), `${rot}: toca na entrada`);
  t = await texto(s, "dialog");
  ok(t.includes("A conta do relatório") && t.includes("Conferido por João da Silva"), `${rot}: a conta e quem conferiu`, t);
  await limpa(s, `${rot} entrada`); await foto(s, "comprovantes-entrada");
  ok(await clicar(s, "Estornar", "dialog button") && await clicar(s, "Estornar com o motivo", "dialog button") && !pedido(e, "estornar"), `${rot}: o estorno pede o motivo`);
  ok(await escrever(s, "O motivo do estorno", "conferi a foto errada", "dialog") && await clicar(s, "Estornar com o motivo", "dialog button") && pedido(e, "estornar")?.corpo.motivo === "conferi a foto errada", `${rot}: estorna com o motivo`, pedido(e, "estornar"));
  ok(!(await s.page.$("dialog[open]")) && await aba(s, s.celular ? "Conferir" : "Para conferir"), `${rot}: volta para a conferência`);
  ok(await clicar(s, "Os 8 · a Igreja toda", `${s.raiz} button[aria-haspopup=listbox]`) && await clicar(s, "USADESPA", "[role=option]") && (await texto(s)).includes("12 × R$ 5,00"), `${rot}: só a USADESPA`, (await texto(s)).slice(0, 500));
  ok(await clicar(s, "Fevereiro de 2027", `${s.raiz} button[aria-haspopup=listbox]`) && await clicar(s, "Janeiro de 2027", "[role=option]") && pedido(e, "").q.mes === "2027-01", `${rot}: troca o mês`, pedido(e, "")?.q);
  await fim(s, rot);
}

async function vazios(largura) {
  const e = M.novoEstado({ perfil: "joao", hoje: "2027-03-02" }), rot = `sem nada ${largura}`, s = await abrir(e, largura, { modulo: "financeiro" });
  await menu(s, ITEM);
  ok((await texto(s)).includes("Nenhum comprovante espera a conferência."), `${rot}: diz que nada espera`, (await texto(s)).slice(0, 300));
  await limpa(s, rot);
  await aba(s, "Lançados"); ok((await texto(s)).includes("Nada lançado de fevereiro ainda."), `${rot}: nada lançado`);
  await fim(s, rot);
  const e2 = igreja(); e2.falhar = "comprovantes";
  const s2 = await abrir(e2, largura, { modulo: "financeiro" });
  await menu(s2, ITEM);
  ok((await texto(s2)).includes("Não deu para ler"), `${rot}: a falha aparece`, (await texto(s2)).slice(0, 300));
  await fim(s2, rot);
}

void rodar("prova-comprovantes", { conferencia, naoBate, lancados, vazios });
