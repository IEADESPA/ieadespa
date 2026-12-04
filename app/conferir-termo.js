// conferir-termo.js — o script da página PÚBLICA que o QR do termo de posse abre (conferir-termo.html; FASE 10, Estrutura F4, rodada 34). No molde de
// conferir.js: autônomo, sem cookie nem armazenamento local; a resposta da API entra sempre por textContent, nunca como HTML. A API (api/ConferirTermo) já
// não manda o CPF, o endereço nem o texto das três partes; aqui só se mostra o que ela manda.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var SVG = "http://www.w3.org/2000/svg";
  var ICONES = {
    ok: "M5 12.5l4.5 4.5L19 7.5", pend: "M12 4l9 16H3zM12 10v4M12 17.5v.01", erro: "M6 6l12 12M18 6L6 18", nada: "M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17v.01",
    espera: "M12 7v5l3 2", encerrado: "M8 12h8",
    cadeado: "M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5zM12 15v2", doc: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"
  };

  function icone(tipo, traco) {
    var s = document.createElementNS(SVG, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", traco || "2.6"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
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
  function esconderTudo() {
    ["cartaoDados", "cartaoAss", "cartaoNao", "form"].forEach(function (id) { $(id).hidden = true; });
  }
  // os dados do termo (r34-qr: Documento, Protocolo, Nome, Cargo, Mandato; no celular, sem o Documento)
  function dados(r) {
    var dl = $("dados");
    dl.textContent = "";
    [["Documento", r.documento, "so-grande"], ["Protocolo", r.protocolo], ["Nome", r.nome], ["Cargo", r.cargo], ["Mandato", r.mandato]].forEach(function (p) {
      if (!p[1]) return;
      var d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
      if (p[2]) d.className = p[2];
      dt.textContent = p[0]; dd.textContent = String(p[1]);
      d.appendChild(dt); d.appendChild(dd); dl.appendChild(d);
    });
    $("cartaoDados").hidden = !dl.children.length;
  }
  // as quatro assinaturas: quem e quando (a feita com o visto verde; a que falta, com o círculo tracejado)
  function assinaturas(lista) {
    var ul = $("assinaturas");
    ul.textContent = "";
    (Array.isArray(lista) ? lista : []).forEach(function (a) {
      var li = document.createElement("li");
      var marca = document.createElement("span");
      marca.className = a.feita ? "visto" : "falta";
      if (a.feita) marca.appendChild(icone("ok", "3"));
      var txt = document.createElement("span");
      txt.className = "txt";
      var linha = document.createElement("span");
      var papel = document.createElement("strong");
      papel.textContent = a.papel || "";
      linha.appendChild(papel);
      if (a.feita && a.nome) linha.appendChild(document.createTextNode(" · " + a.nome));
      var quando = document.createElement("small");
      quando.textContent = a.feita ? (a.quando || "") : "ainda não assinou";
      txt.appendChild(linha); txt.appendChild(quando);
      li.appendChild(marca); li.appendChild(txt);
      ul.appendChild(li);
    });
    $("cartaoAss").hidden = !ul.children.length;
  }
  function pedirCodigo() { $("form").hidden = false; }

  // o código tem 9 letras e números (o PDF mostra "XXX-XXX-XXX"); o QR leva sem os tracinhos
  function limpar(t) { return String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }

  async function conferir(bruto) {
    var codigo = limpar(bruto);
    esconderTudo();
    if (codigo.length !== 9) {
      selo("nada", "Código incompleto", "O código de conferência tem 9 letras e números. Aponte a câmera para o QR de novo ou digite o código.");
      pedirCodigo();
      return;
    }
    selo("espera", "Conferindo…", "");
    try {
      var res = await fetch("/api/conferir-termo/" + encodeURIComponent(codigo), { headers: { Accept: "application/json" }, cache: "no-store" });
      if (res.status === 429) { selo("nada", "Muitas leituras seguidas", "Aguarde um minuto e tente de novo."); return; }
      // erro do servidor (a página de erro do Azure vem em HTML): não é falta de internet de quem confere
      if (!/json/i.test(res.headers.get("content-type") || "") || res.status >= 500) { selo("nada", "O sistema não respondeu agora", "Tente de novo em instantes. Se continuar, avise a secretaria da Igreja."); return; }
      var r = await res.json();
      if (r.situacao === "VALENDO") {
        selo("ok", "Este termo é verdadeiro", r.completo
          ? "O protocolo existe, o QR é o do termo guardado, as quatro assinaturas estão nele e o mandato está valendo."
          : "O protocolo existe, o QR é o do termo guardado e o mandato está valendo. Ainda " + (r.falta || "falta uma assinatura") + " para o termo ficar completo.");
      } else if (r.situacao === "ENCERRADO") {
        selo("encerrado", "Este termo é verdadeiro, mas o mandato acabou", "O protocolo existe e o QR é o do termo guardado. O mandato terminou em " + (r.fimEm || "—") + ".");
      } else if (r.situacao === "PENDENTE") {
        selo("pend", "Termo ainda não aceito", "O protocolo existe, mas a pessoa ainda não aceitou este termo. Ele só vale depois do aceite.");
      } else if (r.situacao === "NAO_CONFERE") {
        selo("erro", "Este termo não confere", "O texto guardado não é o mesmo que foi assinado. Não aceite o papel e avise a Secretaria Geral da Igreja.");
      } else if (r.situacao === "NAO_ENCONTRADO") {
        selo("erro", "Termo não encontrado", "Confira se o QR é desta Igreja. Se estiver certo, o documento pode não ser autêntico.");
        pedirCodigo();
        return;
      } else {
        selo("nada", "Não foi possível conferir agora", r.mensagem || "Tente de novo em instantes.");
        return;
      }
      dados(r);
      assinaturas(r.assinaturas);
      $("cartaoNao").hidden = false;
    } catch (e) {
      selo("nada", "Não foi possível conferir agora", "Sem conexão com o servidor. Tente de novo em instantes.");
    }
  }

  document.querySelectorAll("[data-icone]").forEach(function (el) { el.appendChild(icone(el.getAttribute("data-icone"), "2")); });
  $("form").addEventListener("submit", function (ev) { ev.preventDefault(); conferir($("codigo").value); });
  var inicial = new URLSearchParams(location.search).get("c");
  if (inicial) conferir(inicial);
  else { selo("nada", "Conferir um termo de posse", "Aponte a câmera do celular para o QR do termo ou digite o código de conferência."); pedirCodigo(); }
})();
