// carta.js — o script da página PÚBLICA que o QR da carta de mudança abre (carta.html, servida em /carta; FASE 10, Membros, fatia 2 da #78, rodada 31). No molde
// de conferir-termo.js: autônomo, sem cookie nem armazenamento local; a resposta da API entra sempre por textContent. O que se mostra quem decide é a API
// (api/ConferirCarta): aqui não há regra. O notebook e o celular mostram textos diferentes, como no desenho (.so-note e .so-cel, em carta.css).
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var SVG = "http://www.w3.org/2000/svg";
  var ICONES = {
    ok: "M5 12l5 5 9-10", erro: "M6 6l12 12M18 6L6 18", nada: "M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17v.01", espera: "M12 7v5l3 2",
    alerta: "M12 3l10 18H2zM12 10v5M12 18v.01", ajuda: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01",
    qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z", cadeado: "M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3",
    digital: "M12 11v4M8.5 8.5a5 5 0 0 1 7 0M6 13c0-3.3 2.7-6 6-6s6 2.7 6 6v1M9 14c0-1.7 1.3-3 3-3s3 1.3 3 3c0 2-.5 4-1.5 6M9 17c.3 1.3.3 2.5 0 3.5",
    busca: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4", pessoa: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6",
    igreja: "M12 2v4M10 4h4M12 6l6 5v10H6V11zM10 21v-5h4v5"
  };
  var CARTOES = ["selo", "cartaoDados", "cartaoFazer", "apagou", "form", "comoE", "lado", "cartaoHist", "cartaoConfere", "geral", "alerta", "ateCel"];

  function icone(tipo, traco) {
    var s = document.createElementNS(SVG, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", traco || "2"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    var p = document.createElementNS(SVG, "path"); p.setAttribute("d", ICONES[tipo]); s.appendChild(p);
    return s;
  }
  function mostrar(ids, classe) {
    CARTOES.forEach(function (id) { $(id).hidden = ids.indexOf(id) < 0; });
    $("ate").textContent = "";
    document.querySelector(".pagina").className = "pagina" + (classe ? " " + classe : "");
  }
  function selo(tipo, titulo, note, cel) {
    $("selo").className = "selo " + tipo;
    $("seloIcone").textContent = "";
    $("seloIcone").appendChild(icone(tipo, "2.8"));
    $("seloTitulo").textContent = titulo;
    $("seloNote").textContent = note || "";
    $("seloCel").textContent = cel === undefined ? note || "" : cel;
  }
  // um valor em cada linha: no notebook, o texto inteiro; no celular, o curto (null: a linha não aparece no celular)
  function fatos(alvo, lista) {
    alvo.textContent = "";
    lista.forEach(function (f) {
      var note = f.linhas || [f.valor], cel = f.celular === null ? null : [].concat(f.celular);
      var d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
      if (cel === null) d.className = "so-grande";
      dt.textContent = f.rotulo;
      [[note, "so-note"], [cel || [], "so-cel"]].forEach(function (par) {
        par[0].forEach(function (texto) {
          var linha = document.createElement("div");
          linha.className = par[1]; linha.textContent = String(texto);
          dd.appendChild(linha);
        });
      });
      d.appendChild(dt); d.appendChild(dd); alvo.appendChild(d);
    });
  }
  function naoDeu(titulo, texto) { mostrar(["selo"], "sozinha"); selo("nada", titulo, texto); }
  function pedirCodigo(note, cel) {
    mostrar(["form", "comoE"], "codigo");
    var erro = $("erro");
    erro.textContent = "";
    $("codigo").setAttribute("aria-invalid", note ? "true" : "false");
    if (!note) return;
    [[note, "so-note"], [cel || note, "so-cel"]].forEach(function (par) {
      var s = document.createElement("span");
      s.className = par[1]; s.textContent = par[0];
      erro.appendChild(s);
    });
    $("codigo").focus();
  }

  function verdadeira(r) {
    mostrar(["selo", "cartaoDados", "lado", "cartaoHist", "alerta", "ateCel"]);
    selo("ok", "Esta carta é verdadeira", "A impressão digital confere com a carta guardada em " + r.emitidaEm + ". Confira se os dados abaixo são os mesmos do papel.",
      "Confira se os dados são os mesmos do papel.");
    $("titDados").textContent = "Os dados da carta";
    fatos($("dados"), r.dados);
    fatos($("historico"), r.historico);
    $("ate").textContent = "Até " + r.ate + " a página mostra os dados da carta. Depois, eles são apagados, e a página diz só se a carta é verdadeira, até 1 ano depois da saída.";
    $("ateCel").textContent = "Até " + r.ate + ". Depois, os dados são apagados.";
  }
  function apagada(r, peloCodigo) {
    mostrar(["selo", "cartaoDados", "apagou", "lado", "cartaoConfere", "geral"]);
    selo("ok", "Esta carta é verdadeira", peloCodigo ? "O protocolo existe, e o código digitado é o da carta guardada no dia da emissão."
      : "O protocolo existe, e a impressão digital deste QR é a da carta guardada no dia da emissão.",
    peloCodigo ? "O protocolo e o código conferem." : "O protocolo e a impressão digital conferem.");
    $("apagouTit").textContent = r.apagados ? "Os dados da pessoa já foram apagados," : "Os dados da pessoa já não aparecem aqui,";
    $("confereDados").textContent = "Os dados da pessoa não aparecem mais: " + (r.apagados ? "saíram com o apagamento, 30 dias depois da saída" : "a página só os mostra enquanto a carta vale");
    $("titDados").textContent = "O que ainda dá para conferir";
    fatos($("dados"), r.dados);
    $("confereComo").textContent = peloCodigo ? "O código do rodapé é o da carta guardada no dia: confira se o protocolo é o do papel"
      : "A impressão digital do QR é a da carta guardada no dia: o QR não foi trocado";
  }
  function naoConfere(note, cel) {
    mostrar(["selo", "cartaoFazer"], "sozinha");
    selo("erro", "Esta carta não confere", note, cel);
  }

  // pedido: { p, s } (o QR) ou { c } (o código à mão)
  async function conferir(pedido) {
    var peloCodigo = !!pedido.c;
    if (!peloCodigo) { mostrar(["selo"], "sozinha"); selo("espera", "Conferindo…"); }
    $("botao").disabled = true;
    try {
      var res = await fetch("/api/conferir-carta?" + new URLSearchParams(pedido), { headers: { Accept: "application/json" }, cache: "no-store" });
      // a página de erro do Azure vem em HTML: não é falta de internet de quem confere
      if (!/json/i.test(res.headers.get("content-type") || "") || res.status >= 500) return naoDeu("O sistema não respondeu agora", "Tente de novo em instantes. Se continuar, fale com a Secretaria Geral da IEADESPA.");
      var r = await res.json();
      if (res.status === 429) return peloCodigo ? pedirCodigo(r.mensagem) : naoDeu("Muitas leituras seguidas", r.mensagem);
      if (r.situacao === "VERDADEIRA") return verdadeira(r);
      if (r.situacao === "APAGADA") return apagada(r, peloCodigo);
      if (r.situacao === "NAO_CONFERE") {
        return naoConfere("O protocolo " + r.protocolo + " existe, mas a impressão digital " + (peloCodigo ? "desta carta" : "deste QR") + " não é a da carta guardada.",
          "A impressão digital " + (peloCodigo ? "desta carta" : "deste QR") + " não é a da carta.");
      }
      if (r.situacao === "NAO_ENCONTRADA") {
        return peloCodigo ? pedirCodigo("Nenhum documento tem o código " + pedido.c + ". Confira as letras e os números no rodapé do papel.", "Nenhum documento tem esse código. Confira no rodapé.")
          : naoConfere("Nenhuma carta guardada tem o protocolo deste QR. As cartas com mais de 1 ano já saíram do sistema: se esta é mais antiga, pergunte à Secretaria Geral da IEADESPA.",
            "Nenhuma carta guardada tem este protocolo. Com mais de 1 ano, a carta já saiu do sistema: pergunte à Secretaria Geral.");
      }
      naoDeu("Não foi possível conferir agora", r.mensagem || "Tente de novo em instantes.");
    } catch (e) {
      naoDeu("Não foi possível conferir agora", "Sem conexão com o servidor. Tente de novo em instantes.");
    } finally {
      $("botao").disabled = false;
    }
  }

  document.querySelectorAll("[data-icone]").forEach(function (el) { el.appendChild(icone(el.getAttribute("data-icone"))); });
  $("form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var limpo = $("codigo").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (limpo.length !== 6) return pedirCodigo("O código tem 6 letras ou números, como K7P-4M2. Confira no rodapé do papel.");
    var codigo = limpo.slice(0, 3) + "-" + limpo.slice(3);
    $("codigo").value = codigo;
    conferir({ c: codigo });
  });
  var url = new URLSearchParams(location.search);
  if (url.get("p") && url.get("s")) conferir({ p: url.get("p"), s: url.get("s") });
  else pedirCodigo();
})();
