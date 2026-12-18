<!-- "+ MODELO NOVO" DO TERMO (r37-modelo; só a Geral, pela lista dos modelos). A parte 1 do termo, a do cargo: o nome do modelo, para quais cargos (só os
     que hoje usam "Outras funções com acesso" se escolhem; cada cargo tem um modelo só, e os que já têm vêm travados) e o texto do serviço, escrito depois do
     "para", com a barra "Pôr no texto" (cargo, congregação, data da posse: o que o sistema preenche com cada pessoa, em amarelo). "Ver como fica no PDF"
     baixa o termo de exemplo com o rascunho, sem guardar nada. Salvo, volta à lista com o aviso e "O que acontece agora". O servidor confere de novo quem
     pode, os cargos e o nome (POST /api/termos-posse/modelos). No celular: o nome, os cargos que se escolhem, o texto e "Salvar o modelo"; e, pela regra dele de 11/12
     (#163: toda função do notebook vai ao celular), também o "Ver como fica no PDF". -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { dataBr } from "../../comum/formato";
  import { ir, voltar } from "../estado.svelte";
  import { baixarExemploDoRascunho } from "../termos";
  import type { CargoDoModelo, ModeloSalvo, ModelosDoTermo } from "../tipos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let dados = $state<ModelosDoTermo | null>(null);
  let erroTela = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erroTela = "";
    void (async () => {
      const r = await pedir<ModelosDoTermo>("/termos-posse/modelos", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) dados = r.dados;
      else { erroTela = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  // ---------- o nome e os cargos ----------
  let nome = $state("");
  let escolhidos = $state<readonly number[]>([]);
  const livres = $derived((dados?.novo.cargos ?? []).filter((c) => c.modelo === null));
  // no celular, só os que se escolhem (o desenho mostra os quatro primeiros)
  const chips = $derived(celular ? livres : (dados?.novo.cargos ?? []));
  function alternar(c: CargoDoModelo) {
    if (c.modelo !== null) return;
    escolhidos = escolhidos.includes(c.id) ? escolhidos.filter((x) => x !== c.id) : [...escolhidos, c.id];
    erro = "";
  }
  const outras = $derived(dados?.lista.find((m) => m.chave === "OUTRAS")?.nome ?? "Outras funções com acesso");
  const aceitos = $derived(livres.filter((c) => escolhidos.includes(c.id)).reduce((n, c) => n + c.aceitos, 0));
  const hojeUsam = $derived(escolhidos.length
    ? `“${outras}” (${aceitos} ${aceitos === 1 ? "termo aceito" : "termos aceitos"} em ${dados?.ano ?? ""})`
    : `“${outras}”`);

  // ---------- o texto do serviço: o que vem depois do "para", com os campos em amarelo ----------
  // O texto guardado tem os campos entre colchetes ("[cargo]"); no editor, cada campo é uma marca que não se edita por dentro (apaga-se inteira).
  const CAMPOS = ["cargo", "congregação", "data da posse"] as const;
  let ed = $state<HTMLSpanElement | null>(null);
  let texto = $state("");
  let faixa: Range | null = null;
  function ler(no: Node): string {
    let s = "";
    no.childNodes.forEach((n) => {
      if (n.nodeType === Node.TEXT_NODE) s += n.nodeValue ?? "";
      else if (n instanceof HTMLElement) s += n.dataset.campo ? `[${n.dataset.campo}]` : n.tagName === "BR" ? " " : ler(n);
    });
    return s;
  }
  function atualizar() {
    if (ed) texto = ler(ed).replace(/\u00a0/g, " ");
    erro = "";
  }
  const dentro = (r: Range | null): r is Range => !!(r && ed && ed.contains(r.commonAncestorContainer));
  function guardarFaixa() {
    const sel = document.getSelection();
    const r = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    if (dentro(r)) faixa = r.cloneRange();
  }
  $effect(() => {
    document.addEventListener("selectionchange", guardarFaixa);
    return () => document.removeEventListener("selectionchange", guardarFaixa);
  });
  /** põe um pedaço onde está o cursor do texto (ou no fim, se o cursor não está nele) */
  function inserir(nos: readonly Node[]) {
    if (!ed || !nos.length) return;
    ed.focus();
    const sel = document.getSelection();
    const viva = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    let r: Range;
    if (dentro(viva)) r = viva;
    else if (dentro(faixa)) r = faixa;
    else { r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); }
    r.deleteContents();
    for (const no of nos) { r.insertNode(no); r.setStartAfter(no); r.collapse(true); }
    sel?.removeAllRanges();
    sel?.addRange(r);
    faixa = r.cloneRange();
    atualizar();
  }
  /** a letra logo antes do cursor do texto ("" no começo) */
  function letraAntes(): string {
    if (!ed) return "";
    const sel = document.getSelection();
    const viva = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    const r = dentro(viva) ? viva : dentro(faixa) ? faixa : null;
    if (!r) return (ed.textContent ?? "").slice(-1);
    const antes = document.createRange();
    antes.selectNodeContents(ed);
    antes.setEnd(r.startContainer, r.startOffset);
    return antes.toString().slice(-1);
  }
  function porCampo(campo: (typeof CAMPOS)[number]) {
    const m = document.createElement("mark");
    m.contentEditable = "false";
    m.dataset.campo = campo;
    m.textContent = campo;
    // o campo fica separado da palavra de antes e da de depois (o espaço que não some no fim do texto editável; vira espaço comum ao ler)
    const antes = letraAntes();
    inserir([...(antes && !/\s/.test(antes) ? [document.createTextNode(" ")] : []), m, document.createTextNode("\u00a0")]);
  }
  // só texto simples: nada de formatação, de parágrafo nem de coisa arrastada
  function antesDeEscrever(e: InputEvent) {
    if (e.inputType === "insertParagraph" || e.inputType === "insertLineBreak" || e.inputType.startsWith("format") || e.inputType === "insertFromDrop") e.preventDefault();
  }
  function colar(e: ClipboardEvent) {
    e.preventDefault();
    const t = (e.clipboardData?.getData("text/plain") ?? "").replace(/\s+/g, " ");
    if (t) inserir([document.createTextNode(t)]);
  }

  const PREENCHE = /\[([^\]]+)\]/g;
  /** o começo da cláusula em pedaços: o texto comum e o que o sistema preenche (em amarelo, sem os colchetes) */
  function pedacos(txt: string): { readonly texto: string; readonly marca: boolean }[] {
    const r: { texto: string; marca: boolean }[] = [];
    let i = 0;
    for (const m of txt.matchAll(PREENCHE)) {
      if (m.index > i) r.push({ texto: txt.slice(i, m.index), marca: false });
      r.push({ texto: m[1] ?? "", marca: true });
      i = m.index + m[0].length;
    }
    if (i < txt.length) r.push({ texto: txt.slice(i), marca: false });
    return r;
  }

  // ---------- salvar e o PDF ----------
  let erro = $state("");
  let salvando = $state(false);
  let baixando = $state(false);
  function conferir(): { nome: string; texto: string } | null {
    const n = nome.replace(/\s+/g, " ").trim();
    const t = texto.replace(/\s+/g, " ").trim();
    if (n.length < 3 || n.length > 60) { erro = "Escreva o nome do modelo (de 3 a 60 letras)."; return null; }
    if (/[<>]/.test(n) || /[<>]/.test(t)) { erro = "O nome e o texto não podem ter < nem >."; return null; }
    if (!escolhidos.length) { erro = "Escolha para quais cargos é o modelo."; return null; }
    if (t.length < 20 || t.length > 1500) { erro = "O serviço do cargo tem de ter de 20 a 1.500 letras."; return null; }
    if (/[[\]]/.test(t.replace(/\[(cargo|congregação|data da posse)\]/g, ""))) { erro = "Entre colchetes, só os campos da barra \"Pôr no texto\"."; return null; }
    return { nome: n, texto: t };
  }
  async function salvar() {
    if (salvando) return;
    const ok = conferir();
    if (!ok) return;
    salvando = true;
    const r = await pedir<ModeloSalvo>("/termos-posse/modelos", { metodo: "POST", corpo: { nome: ok.nome, cargoIds: escolhidos, texto: ok.texto } });
    salvando = false;
    if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
    ir({ tela: "modelos", salvo: r.dados }, true);
  }
  async function verPdf() {
    if (baixando) return;
    const t = texto.replace(/\s+/g, " ").trim();
    if (t.length < 20) { erro = "Escreva o serviço do cargo para ver como fica no PDF."; return; }
    baixando = true;
    erro = await baixarExemploDoRascunho(t);
    baixando = false;
  }
</script>

{#snippet campoNome()}
  <div class="campo">
    <label class="rot" for="modelo-novo-nome">Nome do modelo<span class="obr" aria-hidden="true">*</span></label>
    <span class="caixa-nome">
      <Icone nome="doc" tam={16} traco={2} />
      <input id="modelo-novo-nome" type="text" maxlength="60" autocomplete="off" required placeholder="ex.: Líder da EBD" bind:value={nome} oninput={() => (erro = "")} />
    </span>
  </div>
{/snippet}

{#snippet cargos()}
  <div class="campo" role="group" aria-labelledby="modelo-novo-cargos">
    <span class="rot" id="modelo-novo-cargos">Para quais cargos<span class="obr" aria-hidden="true">*</span><span class="nota-rot">{" · cada cargo tem um modelo só"}</span></span>
    {#if livres.length}
      <div class="chips">
        {#each chips as c (c.id)}
          {#if c.modelo !== null}
            <span class="chip tem" title="usa o modelo {c.modelo}"><Icone nome="cadeado" tam={12} traco={2.2} />{c.nome} · já tem modelo</span>
          {:else}
            {@const on = escolhidos.includes(c.id)}
            <button type="button" class="chip" class:on aria-pressed={on} onclick={() => alternar(c)}>{#if on}<Icone nome="check" tam={13} traco={2.6} />{/if}{c.nome}</button>
          {/if}
        {/each}
      </div>
    {:else}
      <p class="vazio">Hoje nenhum cargo usa “{outras}”: os cargos da EBD e dos departamentos entram com o módulo deles, e aí podem ganhar um modelo.</p>
    {/if}
  </div>
{/snippet}

{#snippet editor(prefixo: string)}
  <div class="campo">
    <span class="rot" id="modelo-novo-servico">O serviço do cargo<span class="obr" aria-hidden="true">*</span><span class="nota-rot">{" · a parte que muda"}</span></span>
    <div class="barra">
      <span class="por">Pôr no texto:</span>
      {#each CAMPOS as campo (campo)}
        <!-- o mousedown não tira o cursor do texto: o campo entra onde ele está -->
        <button type="button" class="campo-btn" onmousedown={(e) => e.preventDefault()} onclick={() => porCampo(campo)}><Icone nome="mais" tam={11} traco={2.6} />{campo}</button>
      {/each}
    </div>
    <div class="texto">
      {#each pedacos(prefixo) as p, i (i)}{#if p.marca}<mark>{p.texto}</mark>{:else}{p.texto}{/if}{/each}<span bind:this={ed} class="muda" contenteditable="true"
        role="textbox" tabindex="0" aria-multiline="true" aria-labelledby="modelo-novo-servico" aria-describedby="modelo-novo-nota" spellcheck="true"
        oninput={atualizar} onbeforeinput={antesDeEscrever} onpaste={colar} ondrop={(e) => e.preventDefault()}></span>
    </div>
  </div>
{/snippet}

{#snippet botoes()}
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <div class="botoes" class:pilha={celular}>
    <span class="salvar"><Botao tipo="ouro" icone="check" tam={celular ? "grande" : "normal"} largo ocupado={salvando} desligado={!livres.length} onclick={() => void salvar()}>Salvar o modelo</Botao></span>
    <span class="pdf"><Botao tipo="linha" icone="doc" largo ocupado={baixando} onclick={() => void verPdf()}>Ver como fica no PDF</Botao></span>
  </div>
{/snippet}

{#if erroTela && !dados}
  <Estado tipo="erro" texto={erroTela} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  {@const d = dados}
  <div class="novo" class:celular>
    {#if celular}
      {@render campoNome()}
      {@render cargos()}
      {@render editor(d.novo.prefixo)}
      <p class="nota" id="modelo-novo-nota">A qualificação, a natureza voluntária e a entrega o sistema põe sozinho, iguais em todos.</p>
      {@render botoes()}
    {:else}
      <Cabecalho titulo="Modelo novo do termo" sub="a parte 1, a do cargo · a LGPD e o acesso são iguais para todos · {dataBr(d.hoje)}">
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "modelos" })}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="O modelo">
          <div class="pilha">
            {@render campoNome()}
            {@render cargos()}
            <Fatos linhas={[["Vale para", "os termos novos, de hoje em diante"], ["Hoje esses cargos usam", hojeUsam]]} />
          </div>
        </Cartao>
        <Cartao titulo="O texto da parte 1">
          {#snippet direita()}<Chip tom="ouro">escrevendo</Chip>{/snippet}
          <div class="pilha">
            {@render editor(d.novo.prefixo)}
            <p class="nota" id="modelo-novo-nota">O que está em amarelo o sistema preenche com cada pessoa. A qualificação (nome, CPF, endereço), a natureza voluntária e a
              entrega vêm iguais em todos os modelos, e o sistema põe sozinho.</p>
            {@render botoes()}
          </div>
        </Cartao>
      </div>
    {/if}
  </div>
{/if}

<style>
  .novo { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 12px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 14px; align-items: start; }
  .pilha { display: flex; flex-direction: column; gap: 12px; padding-top: 4px; }
  .campo { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .obr { color: var(--sv-atr); }
  .nota-rot { font-weight: 400; color: var(--sv-suave); }
  .caixa-nome { min-height: 38px; border: 1px solid var(--sv-campo-borda); border-radius: 9px; box-sizing: border-box; background: var(--sv-campo); display: flex;
    align-items: center; gap: 8px; padding: 0 11px; color: var(--sv-suave); }
  .caixa-nome:focus-within { border: 2px solid var(--sv-ouro); padding: 0 10px; }
  .caixa-nome input { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; font: inherit; font-size: 13.5px; color: var(--sv-texto); height: 36px; padding: 0; }
  .celular .caixa-nome input { font-size: 16px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { height: 30px; padding: 0 11px; border-radius: 15px; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 12.5px;
    font-weight: 600; white-space: nowrap; border: 1px solid var(--sv-campo-borda); color: var(--sv-texto); background: transparent; cursor: pointer; }
  .chip.on { background: #0A2342; color: #FFFFFF; border-color: #0A2342; }
  .chip:focus-visible, .campo-btn:focus-visible { outline: 3px solid var(--sv-ouro); outline-offset: 2px; }
  .chip.tem { background: var(--sv-fundo); color: var(--sv-suave); border: 1px dashed var(--sv-campo-borda); cursor: default; }
  .vazio { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .barra { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .por { font-size: 12px; color: var(--sv-suave); }
  .campo-btn { height: 26px; padding: 0 9px; border-radius: 7px; border: 1px solid #F2D27A; background: #FFF4D1; color: #8A5A00; font: inherit; font-size: 12px; font-weight: 700;
    display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
  .texto { border: 1px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); padding: 9px 12px; font-size: 13px; line-height: 1.55; color: var(--sv-texto);
    text-align: justify; hyphens: auto; cursor: text; }
  .texto:focus-within { border: 2px solid var(--sv-ouro); padding: 8px 11px; }
  .texto mark, .muda :global(mark) { background: #FFF4D1; color: #8A5A00; font-weight: 700; border-radius: 4px; padding: 0 3px; }
  .muda { outline: none; white-space: pre-wrap; }
  .muda:empty::before { content: "escreva aqui o serviço do cargo"; color: var(--sv-suave); }
  .nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .erro { margin: 0; font-size: 12.5px; font-weight: 600; color: var(--sv-atr); }
  .botoes { display: flex; gap: 10px; padding-top: 4px; }
  .botoes .salvar { flex: 1.4; min-width: 0; }
  .botoes .pdf { flex: 1; min-width: 0; }
  .botoes.pilha { flex-direction: column; }
  @media (max-width: 1100px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
