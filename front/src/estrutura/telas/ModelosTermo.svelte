<!-- MODELOS DO TERMO (r34-modelos; só a Geral). A parte 1 do termo muda conforme o cargo: à esquerda, os modelos (o do dirigente é o texto do Regimento,
     Art. 117, e não se muda aqui); à direita, o modelo escolhido como fica no termo, com o que o sistema preenche com a pessoa em amarelo. O texto do
     serviço do cargo se ajusta ali mesmo, no meio da cláusula ("Salvar o modelo"); "Ver como fica no PDF" baixa o termo de exemplo. A mudança vale para
     os termos novos; os já aceitos ficam como foram aceitos (o servidor guarda o texto aceito). No celular: o aviso, a lista e, ao tocar, o modelo.
     r37-modelo: "+ Modelo novo" no cartão da lista (a tela ModeloNovo); o criado hoje leva "novo hoje"; logo depois de salvar, o aviso "O modelo ... foi
     salvo", o novo marcado na lista e, à direita, "O que acontece agora" (até se tocar num modelo). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Chip from "../../comum/Chip.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import { baixarExemplo } from "../termos";
  import { ir } from "../estado.svelte";
  import type { ModeloSalvo, ModeloTermo, ModelosDoTermo } from "../tipos";

  interface Props { celular: boolean; salvo?: ModeloSalvo | null }
  let { celular, salvo = null }: Props = $props();

  // ---------- os modelos ----------
  let dados = $state<ModelosDoTermo | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<ModelosDoTermo>("/termos-posse/modelos", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) dados = r.dados;
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  // o escolhido: no notebook, o primeiro que se pode mudar; no celular, nenhum até tocar. Logo depois de salvar um modelo novo (r37-modelo), o novo fica
  // marcado na lista e, à direita, "O que acontece agora", até se tocar num modelo.
  let chave = $state<string | null>(null);
  const agora = $derived(salvo !== null && chave === null);
  const escolhido = $derived(dados?.lista.find((m) => m.chave === chave)
    ?? (celular || agora ? null : dados?.lista.find((m) => !m.regimento) ?? dados?.lista[0] ?? null));
  const marcado = $derived(agora ? salvo?.chave : escolhido?.chave);
  // "líder da EBD ou vice-líder da EBD" (os cargos do modelo salvo, em minúscula como na frase)
  const minusculo = (x: string) => (/^\p{Lu}\p{Ll}/u.test(x) ? x[0]!.toLowerCase() + x.slice(1) : x);
  const ouCargos = (s: ModeloSalvo) => { const n = s.cargos.map(minusculo); return n.length > 1 ? `${n.slice(0, -1).join(", ")} ou ${n[n.length - 1]}` : n[0] ?? ""; };

  // ---------- o texto do serviço, que se muda no meio da cláusula ----------
  let rascunho = $state("");
  let erroTexto = $state("");
  let salvando = $state(false);
  let erroPdf = $state("");
  let baixando = $state(false);
  $effect(() => { rascunho = escolhido?.texto ?? ""; erroTexto = ""; erroPdf = ""; });

  const PREENCHE = /\[([^\]]+)\]/g;
  /** a cláusula em pedaços: o texto comum e o que o sistema preenche (entre colchetes no servidor; aqui, em amarelo, sem os colchetes) */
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
  /** as cláusulas que a tela mostra (a qualificação vem antes, igual em todos: não aparece); na do serviço, onde fica o texto do modelo */
  const clausulas = $derived.by(() => {
    if (!escolhido) return [];
    return escolhido.exemplo.filter(([tit]) => !/^QUALIFICA/.test(tit)).map(([tit, txt]) => {
      const onde = !escolhido.regimento && tit === "DO SERVIÇO:" ? txt.lastIndexOf(escolhido.texto) : -1;
      return onde < 0 ? { tit, antes: txt, depois: "", editavel: false } : { tit, antes: txt.slice(0, onde), depois: txt.slice(onde + escolhido.texto.length), editavel: true };
    });
  });
  const temOndeMudar = $derived(clausulas.some((c) => c.editavel));

  async function salvar() {
    if (!escolhido || escolhido.regimento || salvando) return;
    const texto = rascunho.replace(/\s+/g, " ").trim();
    if (/[<>]/.test(texto)) { erroTexto = "O texto não pode ter < nem >."; return; }
    if (texto.length < 20 || texto.length > 1500) { erroTexto = "O texto do modelo tem de ter de 20 a 1.500 letras."; return; }
    erroTexto = "";
    if (texto === escolhido.texto) { ponte().avisar("O modelo já está assim: nada mudou."); return; }
    salvando = true;
    const r = await pedir<{ salvo: boolean }>(`/termos-posse/modelos/${encodeURIComponent(escolhido.chave)}`, { metodo: "POST", corpo: { texto } });
    salvando = false;
    if (!r.ok) { erroTexto = r.mensagem; avisarFalha(r); return; }
    ponte().avisar(`Modelo ${escolhido.nome} salvo. Vale para os termos novos.`, "sucesso");
    chave = escolhido.chave;
    tentativa += 1;
  }
  async function verPdf() {
    if (!escolhido || baixando) return;
    baixando = true;
    erroPdf = await baixarExemplo(escolhido.chave);
    baixando = false;
  }
  const sub = (m: ModeloTermo, ano: number) => `${m.quemUsa} · ${m.termos} ${m.termos === 1 ? "termo" : "termos"} em ${ano}`;
  const novo = () => ir({ tela: "modeloNovo" });
</script>

{#snippet icone(m: ModeloTermo)}
  <span class="ic" class:regimento={m.regimento} class:novo={m.novoHoje} aria-hidden="true"><Icone nome={m.regimento ? "livro" : "doc"} tam={15} traco={2} /></span>
{/snippet}

{#snippet modelo(m: ModeloTermo, ano: number)}
  <div class="pre" class:editando={temOndeMudar}>
    {#each clausulas as c (c.tit + c.antes.slice(0, 20))}
      <p>
        {#if c.tit}<strong class="tit">{c.tit}</strong>{" "}{/if}{#each pedacos(c.antes) as p, i (i)}{#if p.marca}<mark>{p.texto}</mark>{:else}{p.texto}{/if}{/each}{#if c.editavel}<span
            class="muda" contenteditable="plaintext-only" role="textbox" tabindex="0" aria-multiline="true" aria-label="O serviço do cargo de {m.nome} (o texto que se muda)"
            spellcheck="true" bind:textContent={rascunho}></span>{#each pedacos(c.depois) as p, i (i)}{#if p.marca}<mark>{p.texto}</mark>{:else}{p.texto}{/if}{/each}{/if}
      </p>
    {/each}
  </div>
  <p class="nota">O que está em amarelo o sistema preenche com a pessoa. A qualificação (nome, CPF, endereço) vem antes, igual em todos os modelos.</p>
  {#if m.regimento}<p class="nota"><strong>Este é o texto do Regimento (Art. 117):</strong> não se muda aqui.</p>{/if}
  {#if erroTexto}<p class="erro" role="alert">{erroTexto}</p>{/if}
  {#if erroPdf}<p class="erro" role="alert">{erroPdf}</p>{/if}
  <div class="botoes" class:pilha={celular}>
    {#if !m.regimento}<Botao tipo="ouro" icone="check" tam={celular ? "grande" : "normal"} largo ocupado={salvando} onclick={salvar}>Salvar o modelo</Botao>{/if}
    <Botao tipo="linha" icone="doc" tam={celular ? "grande" : "normal"} largo={celular || m.regimento} ocupado={baixando} onclick={verPdf}>Ver como fica no PDF</Botao>
  </div>
  {#if celular}<p class="nota">{m.termos} {m.termos === 1 ? "termo" : "termos"} em {ano} usam este modelo.</p>{/if}
{/snippet}

{#snippet aviso(s: ModeloSalvo)}
  <Aviso>
    {#if celular}<strong>Modelo salvo.</strong> Os termos novos para {s.quemUsa} já saem com ele.
    {:else}<strong>O modelo “{s.nome}” foi salvo.</strong> Os termos novos para {s.quemUsa} já saem com ele.{/if}
  </Aviso>
{/snippet}

{#snippet acontece(s: ModeloSalvo)}
  <div class="col">
    <Cartao titulo="O que acontece agora">
      <ul class="vai">
        <li><span class="ic-vai"><Icone nome="doc" tam={15} traco={2.2} /></span><span>Quem for posto como {ouCargos(s)} recebe o termo com este texto.</span></li>
        <li><span class="ic-vai"><Icone nome="cadeado" tam={15} traco={2.2} /></span><span>{#if s.aceitos > 0}{s.aceitos === 1 ? "O termo desses cargos já aceito" : `Os ${s.aceitos} termos desses cargos já aceitos`} em {s.ano}
          {s.aceitos === 1 ? "fica como foi aceito" : "ficam como foram aceitos"}, com o texto de “Outras funções”.{:else}Os termos já aceitos ficam como foram aceitos; desses
          cargos, nenhum tinha sido aceito em {s.ano}.{/if}</span></li>
        <li><span class="ic-vai"><Icone nome="lapis" tam={15} traco={2.2} /></span><span>Mudar o modelo depois vale só para os termos novos, como nos outros modelos.</span></li>
      </ul>
    </Cartao>
    <p class="nota">Um modelo não se apaga: os termos aceitos com ele continuam guardados com o texto dele.</p>
  </div>
{/snippet}

{#if erro && !dados}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  {@const d = dados}
  <div class="modelos" class:celular>
    {#if celular && escolhido}
      {@const m = escolhido}
      <button type="button" class="link" onclick={() => (chave = null)}>‹ Voltar aos modelos</button>
      <Cartao titulo="{m.nome} · {m.quemUsa}">
        {@render modelo(m, d.ano)}
      </Cartao>
    {:else if celular}
      {#if salvo}{@render aviso(salvo)}
      {:else}<Aviso>A parte 1 muda conforme o cargo. A LGPD e o acesso são iguais para todos, com o nome e o cargo de cada um.</Aviso>{/if}
      <Cartao titulo="Os modelos da parte 1" pad="justo">
        <ul class="lista">
          {#each d.lista as m (m.chave)}
            <li class:sel={marcado === m.chave}>
              <button type="button" class="linha" onclick={() => (chave = m.chave)}>
                {@render icone(m)}
                <span class="txt"><strong>{m.nome}</strong><small>{sub(m, d.ano)}</small></span>
                {#if m.regimento}<Chip tom="pendente">Regimento</Chip>
                {:else if m.novoHoje}<Chip tom="ok">novo hoje</Chip>
                {:else}<span class="seta" aria-hidden="true"><Icone nome="seta" tam={16} traco={2.2} /></span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      </Cartao>
      <!-- "O que acontece agora" também no celular, com os termos já aceitos (#163, portão do PR #190) -->
      {#if agora && salvo}{@render acontece(salvo)}
      {:else if !salvo}<p class="nota">Mudar um modelo vale para os termos novos; os já aceitos ficam como foram aceitos.</p>{/if}
      <button type="button" class="link" onclick={novo}>+ Modelo novo</button>
    {:else}
      <Cabecalho titulo="Os modelos do termo, por cargo" sub="a parte 1 muda conforme o cargo · a LGPD e o acesso são iguais para todos · {dataBr(d.hoje)}" />
      {#if salvo}{@render aviso(salvo)}
      {:else}<Aviso><strong>O modelo do dirigente é o texto do Regimento (Art. 117)</strong> e não se muda aqui. Os outros a Secretaria Geral ajusta; a mudança vale para os termos novos, e os já aceitos ficam como foram aceitos.</Aviso>{/if}
      <div class="dois" class:meio={agora}>
        <Cartao titulo="Os modelos da parte 1" pad="justo">
          {#snippet direita()}<button type="button" class="link mais" onclick={novo}>+ Modelo novo</button>{/snippet}
          <ul class="lista">
            {#each d.lista as m (m.chave)}
              <li class:sel={marcado === m.chave}>
                <button type="button" class="linha" aria-current={marcado === m.chave ? "true" : undefined} onclick={() => (chave = m.chave)}>
                  {@render icone(m)}
                  <span class="txt"><strong>{m.nome}</strong><small>{sub(m, d.ano)}</small></span>
                  {#if m.regimento}<Chip tom="pendente">Regimento</Chip>{:else if m.novoHoje}<Chip tom="ok">novo hoje</Chip>{/if}
                </button>
              </li>
            {/each}
          </ul>
        </Cartao>
        {#if agora && salvo}
          {@render acontece(salvo)}
        {:else if escolhido}
          {@const m = escolhido}
          <Cartao titulo="{m.nome} · {m.quemUsa}">
            {#snippet direita()}<Chip tom="info">{m.termos} {m.termos === 1 ? "termo" : "termos"} em {d.ano}</Chip>{/snippet}
            {@render modelo(m, d.ano)}
          </Cartao>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .modelos { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 0.78fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .lista { list-style: none; margin: 0; padding: 0 0 6px; }
  .lista li { border-radius: 8px; }
  .lista li + li { border-top: 1px solid var(--sv-linha); }
  .lista li.sel { background: var(--sv-ouro-tinta); box-shadow: inset 3px 0 0 var(--sv-ouro); border-top-color: transparent; }
  .lista li.sel + li { border-top-color: transparent; }
  .linha { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 4px 8px; border: 0; background: transparent; font: inherit; text-align: left;
    cursor: pointer; color: var(--sv-texto); border-radius: 8px; }
  .celular .linha { padding: 4px 2px; }
  .dois.meio { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .link.mais { padding: 0; font-size: 13px; }
  .vai { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .vai li { display: flex; align-items: flex-start; gap: 10px; padding: 7px 0; font-size: 13px; line-height: 1.35; color: var(--sv-texto); }
  .vai li + li { border-top: 1px solid var(--sv-linha); }
  .ic-vai { width: 26px; height: 26px; border-radius: 8px; flex: none; display: flex; align-items: center; justify-content: center; background: #E3ECFD; color: #1D4ED8; }
  .vai li > span:last-child { padding-top: 3px; }
  .ic { width: 26px; height: 26px; border-radius: 7px; flex: none; display: flex; align-items: center; justify-content: center; background: var(--sv-ok-fundo); color: var(--sv-ok); }
  .ic.regimento, .ic.novo { background: var(--sv-pend-fundo); color: var(--sv-pend); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); }
  .txt small { font-size: 11.5px; color: var(--sv-suave); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* no celular, a linha de baixo quebra em vez de cortar com "…" (#163, portão do PR #190) */
  .celular .txt small { white-space: normal; overflow-wrap: anywhere; }
  .seta { color: var(--sv-link); display: flex; flex: none; }
  .pre { border: 1px solid var(--sv-borda); border-radius: 10px; background: var(--sv-fundo); padding: 10px 12px; font-size: 12.5px; line-height: 1.55; color: var(--sv-texto);
    text-align: justify; hyphens: auto; }
  .pre p { margin: 0; }
  .pre p + p { margin-top: 8px; }
  .tit { color: var(--sv-titulo); font-weight: 800; }
  mark { background: var(--sv-ouro-tinta); color: var(--sv-titulo); font-weight: 700; padding: 0 3px; border-radius: 4px; box-shadow: inset 0 -1px 0 var(--sv-ouro-borda); }
  .muda { outline: none; border-radius: 3px; text-decoration: underline dotted var(--sv-campo-borda); text-underline-offset: 3px; cursor: text; white-space: pre-wrap; }
  .muda:hover { background: var(--sv-sup); }
  .muda:focus-visible, .muda:focus { background: var(--sv-sup); box-shadow: 0 0 0 2px var(--sv-ouro); text-decoration: none; }
  .botoes { display: flex; gap: 10px; }
  .botoes:not(.pilha) > :global(*) { flex: 1; }
  .botoes.pilha { flex-direction: column; }
  .nota { margin: 0; font-size: 12px; line-height: 1.45; color: var(--sv-suave); }
  .nota strong { color: var(--sv-titulo); }
  .erro { margin: 0; font-size: 12.5px; font-weight: 600; color: var(--sv-atr); }
  .link { font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 4px 0; text-align: left; align-self: flex-start; }
  @media (max-width: 1100px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
