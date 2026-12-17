// conferir-financeiro.js — o script da página PÚBLICA que o QR do recibo do repasse e o de cada folha do mural abrem (conferir-financeiro.html; FASE 10,
// Financeiro, parte 10, issue #127). No molde de conferir.js (a carteirinha): autônomo, sem cookie nem armazenamento local; a resposta da API entra sempre
// por textContent, nunca como HTML. O código: o do recibo ("V3NB-H2NV") ou o da folha do mural (o do recibo que fechou o mês e o número da folha: "V3NB-H2NV-2").
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var SVG = "http://www.w3.org/2000/svg";
  var ICONES = { ok: "M5 12.5l4.5 4.5L19 7.5", nada: "M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17v.01", espera: "M12 7v5l3 2" };
  var FORMATO = /^[A-Z0-9]{4}-?[A-Z0-9]{4}(-[1-9][0-9]{0,2})?$/;

  // as letras em maiúsculas; o espaço vira traço ("v3nb h2nv 2" → "V3NB-H2NV-2"); o servidor confere o resto
  function limpar(t) { return String(t || "").toUpperCase().trim().replace(/\s+/g, "-"); }
  function reais(centavos) { return (Number(centavos || 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
  function icone(tipo) {
    var s = document.createElementNS(SVG, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2.4"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    var p = document.createElementNS(SVG, "path"); p.setAttribute("d", ICONES[tipo] || ICONES.nada); s.appendChild(p);
    return s;
  }
  function selo(tipo, titulo, texto) {
    $("selo").className = "selo " + tipo;
    $("seloIcone").textContent = "";
    $("seloIcone").appendChild(icone(tipo));
    $("seloTitulo").textContent = titulo;
    $("seloTexto").textContent = texto || "";
  }
  function lista(id, pares) {
    var dl = $(id);
    dl.textContent = "";
    pares.forEach(function (p) {
      if (!p[1]) return;
      var d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = p[0]; dd.textContent = p[1];
      d.appendChild(dt); d.appendChild(dd); dl.appendChild(d);
    });
    dl.hidden = !dl.children.length;
  }
  function esconder() { $("form").hidden = true; $("dados").hidden = true; $("contas").hidden = true; $("contasTitulo").hidden = true; }
  function linhas(r) {
    if (!r.quantas) return "nenhuma: só as contas";
    return r.quantas === 1 ? "1, a " + r.primeira : r.quantas + ", da " + r.primeira + " à " + r.ultima;
  }

  function recibo(r) {
    selo("ok", "Recibo verdadeiro", "Recibo nº " + r.numero + " · " + r.congregacao);
    lista("dados", [["Congregação", r.congregacao], ["Mês", r.mesNome], ["Recibo", "nº " + r.numero], ["Aceito pela Tesouraria Geral em", r.aceitoEm],
      ["Espécie entregue", reais(r.entregue)], ["Fecha o mês", r.fechouOMes ? "Sim: é o último repasse do mês" : "Não: é um repasse do meio do mês"], ["Código", r.codigo]]);
  }
  function folha(r) {
    selo("ok", "Folha do mural verdadeira", "Folha " + r.folha + " de " + r.de + " · " + r.congregacao + ", " + r.mesNome);
    lista("dados", [["Congregação", r.congregacao], ["Mês", r.mesNome], ["Folha", r.folha + " de " + r.de], ["Linhas", linhas(r)], ["Código", r.codigo]]);
    if (r.contas && Array.isArray(r.contas.linhas)) {
      // #159: o mês refeito na reabertura leva a marca ("Refeito em 12/03/2027, depois da reabertura"), como o relatório
      $("contasTitulo").textContent = (r.contas.titulo || "As contas do mês") + (r.contas.refeito ? " · " + r.contas.refeito : "");
      $("contasTitulo").hidden = false;
      lista("contas", r.contas.linhas.map(function (l) { return [l.rotulo, reais(l.valor)]; }));
    }
  }

  async function conferir(bruto) {
    var codigo = limpar(bruto);
    esconder();
    if (!FORMATO.test(codigo)) {
      selo("nada", "Código incompleto", "O código tem 8 letras e números; o da folha do mural leva também o número da folha (V3NB-H2NV-2). Aponte a câmera para o QR de novo ou digite o código.");
      $("form").hidden = false;
      return;
    }
    selo("espera", "Conferindo…", "");
    try {
      var res = await fetch("/api/conferencia-financeira/" + encodeURIComponent(codigo), { headers: { Accept: "application/json" }, cache: "no-store" });
      if (res.status === 429) { selo("nada", "Muitas leituras seguidas", "Aguarde um minuto e tente de novo."); return; }
      // erro do servidor (a página de erro do Azure vem em HTML): não é falta de internet de quem confere
      if (!/json/i.test(res.headers.get("content-type") || "") || res.status >= 500) { selo("nada", "O sistema não respondeu agora", "Tente de novo em instantes. Se continuar, avise a tesouraria da Igreja."); return; }
      var r = await res.json();
      if (r.sucesso && r.tipo === "recibo") recibo(r);
      else if (r.sucesso && r.tipo === "mural") folha(r);
      else if (r.situacao === "NAO_ENCONTRADO") {
        selo("nada", "Papel não encontrado", "Confira o código. Se ele estiver certo e o papel disser que é desta Igreja, o papel pode não ser verdadeiro.");
        $("form").hidden = false;
      } else selo("nada", "Não foi possível conferir agora", r.mensagem || "Tente de novo em instantes.");
    } catch (e) {
      selo("nada", "Não foi possível conferir agora", "Sem conexão com o servidor. Tente de novo em instantes.");
    }
  }

  $("onde").textContent = location.host + " · sem precisar entrar";
  $("form").addEventListener("submit", function (ev) { ev.preventDefault(); conferir($("codigo").value); });
  var inicial = new URLSearchParams(location.search).get("c");
  if (inicial) conferir(inicial);
  else { selo("nada", "Conferir um papel do Financeiro", "Aponte a câmera para o QR do recibo do repasse ou da folha do mural, ou digite o código."); $("form").hidden = false; }
})();
