// prova-fica.js — o dinheiro que fica com a congregação (issue #354) no Edge sem tela, com a CSP final. Chamada pelo navegador.js (SO=fica); com
// FOTOS=<pasta>, as fotos do desenho. Dados de mentira (dados-fica.js). Prova, no notebook e no celular (360 px):
// - "a entregar" é só a espécie que ainda não tem recibo; quanto ficou com ela aparece em cada repasse, sem somar de um mês para o outro;
// - ao mandar e ao receber, a tela diz que o que fica vai no recibo e não se lança o gasto; a parte da Geral é sobre tudo o que entrou;
// - a despesa comum sem a nota não se paga: a Geral anexa a que recebeu, e a nota vai junto do pagamento; a fixa segue como antes.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { semCortes } = require("./cortes.js");
const { respostasDaFica, AGORA_FICA } = require("./dados-fica.js");

module.exports = async function provarFica(f) {
  const { abrir, fechar, ok, calmo, espera, pedidos, textoTela, clicar } = f;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "prova-fica-"));
  const NOTA = path.join(pasta, "boleto-luz-fevereiro.jpg");
  fs.writeFileSync(NOTA, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(840 * 1024)]));

  async function foto(s, nome) {
    if (!process.env.FOTOS) return;
    fs.mkdirSync(process.env.FOTOS, { recursive: true });
    const vp = s.page.viewport();
    const alto = await s.page.evaluate(() => { window.scrollTo(0, 0); return Math.max(...[...document.querySelectorAll(".conteudo, #financeiroRaiz")].map((e) => { e.scrollTop = 0; return e.scrollHeight + e.getBoundingClientRect().top; })); });
    if (alto > vp.height) { await s.page.setViewport({ ...vp, height: Math.ceil(alto) + 8 }); await calmo(s.page); await espera(400); }
    await s.page.screenshot({ path: path.join(process.env.FOTOS, `${nome}.png`) });
    if (alto > vp.height) { await s.page.setViewport(vp); await calmo(s.page); }
  }
  async function ir(s, grupo, item) {
    await s.page.evaluate((g) => { const b = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes(g)); if (b && b.getAttribute("aria-expanded") === "false") b.click(); }, grupo);
    await calmo(s.page);
    const foi = await s.page.evaluate((r) => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === r); if (b) b.click(); return !!b; }, item);
    ok(foi, `o menu tem "${item}"`);
    await calmo(s.page); await espera(250); await calmo(s.page);
  }
  async function tocar(s, seletor, texto) {
    await s.page.evaluate((q, t) => { const b = [...document.querySelectorAll(`#financeiroRaiz ${q}`)].find((x) => x.textContent.includes(t)); if (b) b.click(); }, seletor, texto);
    await calmo(s.page); await espera(200); await calmo(s.page);
  }
  async function digitar(s, rotulo, valor) {
    await s.page.evaluate((r) => document.querySelector(`#financeiroRaiz input[aria-label="${r}"]`).focus(), rotulo);
    await s.page.keyboard.type(valor, { delay: 8 });
    await calmo(s.page);
  }
  const ACUMULADO = /5\.900,00|4\.700,00/;   // 2.000 + 2.700, com e sem os 1.200 de março: a conta que crescia para sempre

  for (const [disp, nome] of [["notebook", "notebook"], ["celular-360", "celular"]]) {
    const cel = nome === "celular";
    const inteiro = async (s, r) => { if (cel) await semCortes(ok, s.page, `${r}, 360`); };

    // 1. a congregação manda o repasse de fevereiro e fica com uma parte
    let s = await abrir("local", disp, { agora: AGORA_FICA.aceite, respostas: respostasDaFica("local", "mandar") });
    await ir(s, "Pessoas e repasses", "Repasses");
    await digitar(s, "Quanto vai levar à Geral, em espécie", "6.300,00");
    let t = await textoTela(s.page);
    ok(/Ficam R\$ 2\.700,00 com Vila Nova: o recibo diz quanto ficou, e o gasto desse dinheiro não se lança\./.test(t), `${nome}, mandar: o que fica é informação do recibo`, t.slice(0, 900));
    ok(/a parte da Geral do mês é R\$ 5\.400,00/.test(t), `${nome}, mandar: a parte da Geral é sobre tudo o que entrou`, t.slice(-600));
    await inteiro(s, "mandar"); await foto(s, `1-mandar-o-repasse-${nome}`); await fechar(s, `mandar ${nome}`);

    // 2. a Geral recebe e conta a espécie
    s = await abrir("geral", disp, { agora: AGORA_FICA.aceite, respostas: respostasDaFica("geral", "receber") });
    await ir(s, "Pessoas e repasses", "Repasses");
    await s.page.evaluate(() => document.querySelector("#financeiroRaiz button.troca")?.click());
    await calmo(s.page); await s.page.keyboard.type("Vila"); await calmo(s.page); await s.page.keyboard.press("Enter"); await calmo(s.page); await espera(250);
    await digitar(s, "Quanto foi entregue em espécie, contado agora", "6.300,00");
    t = await textoTela(s.page);
    ok(cel ? /ficam 2\.700,00 com Vila Nova/.test(t) : /Fica com Vila Nova, em espécie R\$ 2\.700,00 O recibo diz quanto ficou\. Não é dívida/.test(t), `${nome}, receber: quanto fica com ela`, t.slice(0, 1400));
    ok(cel ? /Fica de Vila Nova na Geral R\$ 2\.900,00/.test(t) : /R\$ 8\.300,00 − R\$ 5\.400,00 = R\$ 2\.900,00/.test(t), `${nome}, receber: o que fica dela na Geral`, t.slice(-700));
    await inteiro(s, "receber"); await foto(s, `2-receber-o-repasse-${nome}`); await fechar(s, `receber ${nome}`);

    // 3. a Geral vê o saldo de cada uma e o extrato
    s = await abrir("geral", disp, { agora: AGORA_FICA.hoje, respostas: respostasDaFica("geral") });
    await ir(s, "Contas e bancos", "Saldo das congregações");
    t = await textoTela(s.page);
    ok(cel ? /Vila Nova a entregar 1\.200,00/.test(t) && /Cidade Jardim nada a entregar/.test(t) : /Congregação Na Geral A entregar/.test(t), `${nome}, saldos: a lista diz o que falta entregar`, t.slice(0, 900));
    ok(!ACUMULADO.test(t), `${nome}, saldos: nada acumulado`, t);
    await inteiro(s, "saldos"); await foto(s, `3-saldo-das-congregacoes-${nome}`);
    await tocar(s, cel ? "button.lc" : "button.linha", "Vila Nova");
    t = await textoTela(s.page);
    ok(/A entregar à Geral R\$ 1\.200,00/.test(t) && /ficou na congregação R\$ 2\.000,00/.test(t) && /ficou na congregação R\$ 2\.700,00/.test(t) && !ACUMULADO.test(t), `${nome}, extrato: quanto ficou em cada repasse, sem somar`, t.slice(0, 1600));
    await inteiro(s, "extrato"); await foto(s, `4-extrato-de-vila-nova-${nome}`); await fechar(s, `saldos ${nome}`);

    // 4. a área acompanha os repasses do mês
    s = await abrir("area", disp, { agora: AGORA_FICA.hoje, respostas: respostasDaFica("area") });
    await ir(s, "Pessoas e repasses", "Repasses da área");
    t = await textoTela(s.page);
    ok(cel ? /recebido no mês R\$ 6\.300,00 ficou com ela R\$ 2\.700,00 ainda a entregar R\$ 1\.200,00/.test(t) : /Recebido no mês Ficou com ela A entregar/.test(t) && /R\$ 6\.300,00 R\$ 2\.700,00 R\$ 1\.200,00/.test(t),
      `${nome}, área: recebido, ficou com ela no mês e a entregar`, t.slice(0, 1200));
    await inteiro(s, "área"); await foto(s, `5-repasses-da-area-${nome}`); await fechar(s, `área ${nome}`);

    // 5. a congregação vê o próprio caixa
    s = await abrir("local", disp, { agora: AGORA_FICA.hoje, respostas: respostasDaFica("local") });
    await ir(s, "Contas e bancos", "Caixa da congregação");
    t = await textoTela(s.page);
    ok(/É nosso, na Geral R\$ 2\.250,00/.test(t) && /A entregar à Geral R\$ 1\.200,00/.test(t) && !ACUMULADO.test(t), `${nome}, caixa da congregação: os dois números`, t.slice(0, 1600));
    ok((cel ? /em 01\/03 R\$ 2\.000,00 O que entrou, menos o que saiu no repasse \+ R\$ 900,00 04\/03 conserto do ventilador · comum − R\$ 650,00/
      : /em 01\/03 R\$ 2\.000,00 O que entrou, menos o que saiu no repasse \+ R\$ 900,00 R\$ 2\.900,00 04\/03 .*? − R\$ 650,00 R\$ 2\.250,00/).test(t), `${nome}, caixa da congregação: a conta das despesas fecha`, t.slice(0, 700));
    await inteiro(s, "caixa"); await foto(s, `6-caixa-da-congregacao-${nome}`); await fechar(s, `caixa ${nome}`);
    // o que entrou depois da última despesa também aparece: no cartão do caixa (notebook) e na lista
    s = await abrir("local", disp, { agora: AGORA_FICA.hoje, respostas: respostasDaFica("local", "receber", "2027-02-10") });
    await ir(s, "Contas e bancos", "Caixa da congregação");
    t = await textoTela(s.page);
    ok(/em 01\/03 R\$ 1\.350,00 O que entrou, menos o que saiu no repasse \+ R\$ 900,00 (R\$ 2\.250,00 )?Nenhuma despesa paga em março\./.test(t)
      && (cel || /Tinha em 10\/02 R\$ 2\.000,00 A manutenção, paga pela Geral − R\$ 650,00 O que entrou, menos o que saiu no repasse \+ R\$ 900,00 O caixa hoje R\$ 2\.250,00/.test(t)),
    `${nome}, caixa da congregação: a conta fecha com o que veio depois`, t.slice(0, 1800));
    await inteiro(s, "caixa, a despesa antes"); await fechar(s, `caixa, a despesa antes ${nome}`);

    // 6. a despesa do que é dela na Geral: sem a nota, não se paga
    s = await abrir("geral", disp, { agora: AGORA_FICA.hoje, respostas: respostasDaFica("geral") });
    await ir(s, "Tesouraria do dia a dia", "Saídas");
    await tocar(s, "[role='tab']", cel ? "Pagar" : "Para pagar");
    await tocar(s, "button.pes", "Vila Nova");
    const travado = () => s.page.evaluate(() => { const b = [...document.querySelectorAll("#financeiroRaiz button.bt-ouro")].find((x) => /Anotar/.test(x.textContent)); return b ? b.disabled : null; });
    t = await textoTela(s.page);
    ok(/Falta a nota\. O dinheiro sai do caixa da igreja: sem a nota, a Geral não paga\./.test(t) && (await travado()) === true, `${nome}, pagar: sem a nota, o botão não anda`, t.slice(0, 1600));
    await inteiro(s, "pagar sem a nota"); await foto(s, `7-pagar-sem-a-nota-${nome}`);
    await (await s.page.$('#financeiroRaiz input[type="file"]:not([capture])')).uploadFile(NOTA);
    await calmo(s.page); await espera(300);
    ok((await travado()) === false && !/Falta a nota\./.test(await textoTela(s.page)), `${nome}, pagar: com a nota, o botão anda e o aviso some`);
    await inteiro(s, "pagar com a nota"); await foto(s, `8-pagar-com-a-nota-${nome}`);
    await clicar(s.page, "Anotar o pagamento"); await calmo(s.page);
    const pg = s.api.estado.despesas.atos.find((x) => x.acao === "pagar");
    ok(pg && pg.corpo.id === 501 && pg.corpo.nota && pg.corpo.nota.nome === "boleto-luz-fevereiro.jpg", `${nome}, pagar: a nota vai junto do pagamento`, pg && { ...pg.corpo, nota: !!pg.corpo.nota });
    await tocar(s, "button.pes", "Bela Vista");
    ok((await travado()) === false, `${nome}, pagar: a fixa (o aluguel) segue como hoje`);
    await fechar(s, `pagar ${nome}`);

    // 7. a congregação anexou a nota no mesmo instante: a tela lê a despesa de novo, com a nota, e o pagamento anda sem mandar outra
    const notaNaHora = { chegou: false };
    s = await abrir("geral", disp, { agora: AGORA_FICA.hoje, respostas: respostasDaFica("geral", "receber", undefined, notaNaHora), notaNaHora });
    await ir(s, "Tesouraria do dia a dia", "Saídas");
    await tocar(s, "[role='tab']", cel ? "Pagar" : "Para pagar");
    await tocar(s, "button.pes", "Vila Nova");
    await (await s.page.$('#financeiroRaiz input[type="file"]:not([capture])')).uploadFile(NOTA);
    await calmo(s.page); await espera(300);
    await clicar(s.page, "Anotar o pagamento"); await calmo(s.page); await espera(300); await calmo(s.page);
    t = await textoTela(s.page);
    ok(/A congregação acabou de anexar a nota desta despesa/.test(t) && !/Falta a nota\./.test(t) && !/boleto-luz-fevereiro/.test(t) && (await travado()) === false,
      `${nome}, pagar: a nota da congregação chegou na hora, e a tela mostra a dela`, t.slice(0, 1600));
    await clicar(s.page, "Anotar o pagamento"); await calmo(s.page);
    const atos = s.api.estado.despesas.atos.filter((x) => x.acao === "pagar");
    ok(atos.length === 2 && atos[0].corpo.nota && !atos[1].corpo.nota, `${nome}, pagar: de novo, sem mandar outra nota`, atos.length);
    await fechar(s, `nota na hora ${nome}`);
  }
  fs.rmSync(pasta, { recursive: true, force: true });
};
