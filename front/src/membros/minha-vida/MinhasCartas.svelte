<!-- "Minhas cartas" (r31-pronto, que é a r29-pronto com o texto do histórico, e r31-carta): a única tela de quem saiu do rol com a carta de mudança, nos 30
     dias. A lista das cartas (a própria e as dos filhos que saíram junto), o "Baixar PDF" de cada uma e, ao abrir uma, a carta como o papel, com o protocolo,
     o código e os botões de baixar e imprimir (no celular, baixar e compartilhar). Os textos singulares (uma carta só, uma pessoa só) seguem os do desenho. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { ponte } from "../../comum/ponte";
  import { tela } from "../../comum/tela.svelte";
  import { avisarFalha } from "../../comum/api";
  import { dataBr } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import PapelDaCarta from "./PapelDaCarta.svelte";
  import { hojeIso } from "../arrolamento";
  import { lerMinhasCartas, lerCarta, baixarCarta, type MinhasCartas, type Carta } from "./saida";

  let dados = $state<MinhasCartas | null>(null);
  let erro = $state("");
  let aberta = $state<Carta | null>(null);
  let abrindo = $state(0);
  let baixando = $state(0);
  const hoje = dataBr(hojeIso());
  const LARGURA_PAPEL = 420;
  let larguraCel = $state(0);

  async function carregar(): Promise<void> {
    erro = "";
    const r = await lerMinhasCartas();
    if (r.ok) dados = r.dados; else { erro = r.mensagem; if (!r.jaAvisado) avisarFalha(r); }
  }
  onMount(() => { void carregar(); });

  const cartas = $derived(dados?.cartas ?? []);
  const varias = $derived(cartas.length > 1);
  const tituloCartas = $derived(varias ? `As ${cartas.length} cartas` : "A carta");

  async function abrir(saidaId: number): Promise<void> {
    abrindo = saidaId;
    const r = await lerCarta(saidaId);
    abrindo = 0;
    if (r.ok) aberta = r.dados; else avisarFalha(r);
  }
  async function baixar(saidaId: number, arquivo: string): Promise<void> {
    baixando = saidaId;
    const falha = await baixarCarta(saidaId, arquivo);
    baixando = 0;
    if (falha) ponte().avisar(falha, "erro");
  }
  // imprimir: o PDF num quadro escondido, e a impressão do navegador
  async function imprimir(c: Carta): Promise<void> {
    const p = ponte();
    let res: Response;
    try { res = await p.pedir(`${p.apiBase}/minhas-cartas/${c.saidaId}?matricula=${encodeURIComponent(p.sessao().matricula)}&formato=pdf`); } catch { p.avisar("Não deu para imprimir agora. Confira a internet e tente de novo.", "erro"); return; }
    if (!res.ok) { p.avisar("Não deu para imprimir agora. Tente de novo.", "erro"); return; }
    const url = URL.createObjectURL(await res.blob());
    const quadro = document.createElement("iframe");
    quadro.style.position = "fixed"; quadro.style.width = "0"; quadro.style.height = "0"; quadro.style.border = "0";
    quadro.src = url;
    quadro.onload = () => { try { quadro.contentWindow?.print(); } catch { window.open(url, "_blank", "noopener"); } setTimeout(() => { quadro.remove(); URL.revokeObjectURL(url); }, 60000); };
    document.body.appendChild(quadro);
  }
  // compartilhar (celular): o arquivo pelo compartilhar do aparelho; sem ele, baixa
  async function compartilhar(c: Carta): Promise<void> {
    const p = ponte();
    let res: Response;
    try { res = await p.pedir(`${p.apiBase}/minhas-cartas/${c.saidaId}?matricula=${encodeURIComponent(p.sessao().matricula)}&formato=pdf`); } catch { p.avisar("Não deu para compartilhar agora. Confira a internet e tente de novo.", "erro"); return; }
    if (!res.ok) { p.avisar("Não deu para compartilhar agora. Tente de novo.", "erro"); return; }
    const arquivo = new File([await res.blob()], c.arquivo, { type: "application/pdf" });
    if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      try { await navigator.share({ files: [arquivo], title: `Carta de mudança · ${c.nome}` }); } catch { /* a pessoa desistiu */ }
    } else {
      await baixar(c.saidaId, c.arquivo);
    }
  }

  // o caminho do topo: "Minhas cartas" e, com uma carta aberta, o ← de volta para a lista
  $effect(() => {
    const c = aberta;
    ponte().trilha(c ? [{ rotulo: "Minhas cartas", ir: () => (aberta = null) }, { rotulo: c.arquivo }] : [{ rotulo: "Minhas cartas" }], "Minhas cartas",
      c ? () => (aberta = null) : null);
  });
</script>

{#snippet linhaDaCarta(c: MinhasCartas["cartas"][number], i: number)}
  <div class="carta" class:primeira={i === 0}>
    <span class="doc"><Icone nome="doc" tam={18} traco={2} /></span>
    <button type="button" class="nome" onclick={() => abrir(c.saidaId)} aria-busy={abrindo === c.saidaId}>
      <strong>{tela.celular ? c.nome : `Carta de mudança · ${c.nome}`}</strong>
      <span>{tela.celular ? `${c.papel} · ${c.protocolo}` : [c.papel, c.situacao, c.protocolo].filter(Boolean).join(" · ")}</span>
    </button>
    <button type="button" class="baixar" onclick={() => baixar(c.saidaId, c.arquivo)} aria-busy={baixando === c.saidaId}
      aria-label="Baixar o PDF da carta de {c.nome}">Baixar PDF</button>
  </div>
{/snippet}

<div class="sv minhas-cartas" class:celular={tela.celular}>
  {#if aberta}
    {@const c = aberta}
    {#if tela.celular}
      <div class="arquivo-cel">
        <strong>{c.arquivo}</strong>
        <button type="button" class="link" onclick={() => baixar(c.saidaId, c.arquivo)}>Baixar</button>
        <span aria-hidden="true">·</span>
        <button type="button" class="link" onclick={() => compartilhar(c)}>Compartilhar</button>
      </div>
      <!-- o papel do celular é o mesmo do notebook, encolhido para caber na largura (como no desenho: a carta inteira à vista) -->
      <div class="papel-cel" bind:clientWidth={larguraCel}><div class="papel-encolhido" style:zoom={larguraCel ? larguraCel / LARGURA_PAPEL : 1}><PapelDaCarta carta={c} /></div></div>
    {:else}
      <div class="carta-aberta">
        <PapelDaCarta carta={c} />
        <div class="coluna">
          <Cartao titulo={c.arquivo}>
            {#snippet direita()}<Chip tom="info">em PDF</Chip>{/snippet}
            <dl class="fatos">
              <div><dt>Protocolo</dt><dd>{c.protocolo}</dd></div>
              <div><dt>Código</dt><dd>{c.codigo}</dd></div>
              <div><dt>Emitida em</dt><dd>{dataBr(c.emitidaEm)}</dd></div>
            </dl>
            <div class="botoes">
              <Botao tipo="ouro" icone="doc" largo ocupado={baixando === c.saidaId} onclick={() => baixar(c.saidaId, c.arquivo)}>Baixar o PDF</Botao>
              <Botao tipo="linha" icone="doc" onclick={() => imprimir(c)}>Imprimir</Botao>
            </div>
          </Cartao>
        </div>
      </div>
    {/if}
  {:else if erro && !dados}
    <Estado tipo="erro" texto={erro} ontentar={carregar} />
  {:else if !dados}
    <Estado tipo="carregando" linhas={4} />
  {:else if !cartas.length}
    {#if !tela.celular}<Cabecalho titulo="Minhas cartas" sub={hoje} />{/if}
    <Estado tipo="vazio" texto="Você não tem carta para baixar." />
  {:else}
    {#if !tela.celular}<Cabecalho titulo="Minhas cartas" sub={`o acesso fica aberto só para as cartas, até ${dataBr(dados.ultimoDia)} · ${hoje}`} />{/if}
    <div class="pronto" role="status">
      <span class="ok"><Icone nome="check" tam={tela.celular ? 18 : 20} traco={3} /></span>
      <div>
        <strong>{varias ? "Pronto: vocês saíram" : "Pronto: você saiu"}{dados.congregacao ? ` de ${dados.congregacao}` : ""} em {dataBr(dados.dia)}</strong>
        <span>{varias ? "Que Deus abençoe a caminhada da família" : "Que Deus abençoe a sua caminhada"}{dados.cidade ? ` em ${dados.cidade}` : ""}.</span>
      </div>
    </div>
    <div class="duas">
      <div class="coluna">
        <Cartao titulo={tituloCartas} pad={tela.celular ? "justo" : "normal"}>
          {#snippet direita()}<Chip tom="info">em PDF</Chip>{/snippet}
          <div class="lista">{#each cartas as c, i (c.saidaId)}{@render linhaDaCarta(c, i)}{/each}</div>
          {#if dados.emailMascarado}<p class="nota">Mandamos {varias ? `as ${cartas.length} cartas` : "a carta"} também para {dados.emailMascarado}.</p>{/if}
        </Cartao>
        <Aviso tom="info">
          {#if tela.celular}<strong>Até {dataBr(dados.ultimoDia)}</strong> você ainda entra aqui, só para baixar {varias ? "as cartas" : "a carta"}.
          {:else}<strong>Até {dataBr(dados.ultimoDia)}</strong> você ainda entra no aplicativo, só para baixar {varias ? "as cartas" : "a carta"} de novo. Depois disso o acesso acaba.{/if}
        </Aviso>
        {#if tela.celular}<p class="nota">Na igreja nova, entregue a carta: lá eles conferem pelo QR.</p>{/if}
      </div>
      {#if !tela.celular}
        <div class="coluna">
          <Cartao titulo="Na igreja nova">
            <ul class="passos">
              <li><span class="mini"><Icone nome="doc" tam={15} traco={2} /></span>Entregue a carta impressa ou mande o PDF</li>
              <li><span class="mini"><Icone nome="qr" tam={15} traco={2} /></span>A igreja que recebe aponta o celular para o QR e vê que a carta é verdadeira</li>
              <li><span class="mini"><Icone nome="igreja" tam={15} traco={2} /></span>Cada carta leva o histórico de quem sai: a chegada, os batismos, as consagrações e os cargos, com as datas</li>
            </ul>
          </Cartao>
          <p class="nota">Se mudar de ideia um dia, procure a secretaria de qualquer congregação: você volta com a mesma matrícula.</p>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .minhas-cartas { display: flex; flex-direction: column; gap: 14px; }
  .celular.minhas-cartas { padding: 16px; gap: 12px; }
  .pronto { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 14px; background: var(--sv-ok-fundo); border: 1px solid var(--sv-ok-borda); }
  .celular .pronto { padding: 12px 14px; }
  .ok { width: 34px; height: 34px; border-radius: 50%; flex: none; background: var(--sv-ok); color: #FFFFFF; display: flex; align-items: center; justify-content: center; }
  .celular .ok { width: 30px; height: 30px; }
  .pronto div { display: flex; flex-direction: column; line-height: 1.35; min-width: 0; }
  .pronto strong { font-size: 16px; font-weight: 800; color: var(--sv-titulo); }
  .celular .pronto strong { font-size: 15px; }
  .pronto span { font-size: 12.5px; color: var(--sv-texto); }
  .duas { display: grid; grid-template-columns: 1.1fr 1fr; gap: 14px; align-items: start; }
  .celular .duas { grid-template-columns: 1fr; gap: 12px; }
  .coluna { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .lista { display: flex; flex-direction: column; }
  .carta { display: flex; align-items: center; gap: 10px; min-height: 54px; border-top: 1px solid var(--sv-linha); }
  .celular .carta { min-height: 50px; }
  .carta.primeira { border-top: none; }
  .doc, .mini { flex: none; display: flex; align-items: center; justify-content: center; background: var(--sv-mod-fundo); color: var(--sv-mod); }
  .doc { width: 34px; height: 34px; border-radius: 9px; }
  .mini { width: 26px; height: 26px; border-radius: 8px; }
  .nome { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 1px; background: none; border: 0; padding: 4px 0; text-align: left;
    cursor: pointer; font: inherit; color: inherit; line-height: 1.25; }
  .nome strong, .nome span { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nome strong { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); }
  .nome span { font-size: 11.5px; color: var(--sv-suave); }
  .nome:hover strong { text-decoration: underline; }
  .baixar, .link { flex: none; background: none; border: 0; padding: 8px 0; font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); cursor: pointer; white-space: nowrap; }
  .baixar { min-height: 44px; }
  .nota { margin: 0; font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .passos { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .passos li { display: flex; align-items: flex-start; gap: 10px; padding: 7px 0; font-size: 13px; line-height: 1.35; color: var(--sv-texto); border-top: 1px solid var(--sv-linha); }
  .passos li:first-child { border-top: none; }
  .carta-aberta { display: grid; grid-template-columns: minmax(0, 470px) minmax(0, 1fr); gap: 22px; align-items: start; }
  .fatos { margin: 0; display: flex; flex-direction: column; }
  .fatos div { display: grid; grid-template-columns: 105px 1fr; gap: 10px; padding: 7px 0; border-top: 1px solid var(--sv-linha); font-size: 13px; }
  .fatos div:first-child { border-top: none; }
  .fatos dt { color: var(--sv-suave); }
  .fatos dd { margin: 0; font-weight: 700; color: var(--sv-titulo); }
  .botoes { display: flex; gap: 10px; margin-top: 8px; }
  .arquivo-cel { display: flex; align-items: center; gap: 8px; }
  .arquivo-cel strong { flex: 1; min-width: 0; font-size: 13px; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .arquivo-cel span { color: var(--sv-suave); }
  .papel-cel { box-shadow: 0 2px 10px rgba(0, 0, 0, .18); border-radius: 6px; overflow: hidden; }
  .papel-encolhido { width: 420px; }
</style>
