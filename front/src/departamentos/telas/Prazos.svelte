<!-- Os prazos (r39-campos-prazos): o limite de cada passo, os mesmos para os 8; ao lado, como fica o relatório do mês com os dias digitados. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { avisarFalha } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import { faltaNosPrazos, guardarPrazos, lerRegras, passosDosPrazos, type Regras } from "../regras";
  import Caminho from "../partes/Caminho.svelte";
  import Etiqueta from "../partes/Etiqueta.svelte";
  let { celular }: { celular: boolean } = $props();
  const LINHAS = [["O local preenche e envia até", "o dirigente ou o líder local; depois não edita mais"], ["A área confere e corrige até", "assim que o local envia"], ["A Geral do departamento até", "assim que a área confere"],
    ["A Secretaria Geral confere até", "assim que a Geral confirma; aceito, ninguém muda mais"]] as const;
  let r = $state.raw<Regras | null>(null), erro = $state(""), dias = $state<string[]>([]), tentou = $state(false), mandando = $state(false);
  const guardados = $derived.by(() => { const p = r?.prazos[0]; return p ? [p.local, p.area, p.geral, p.secretaria].map(String) : []; });
  const falta = $derived(faltaNosPrazos(dias)), mudou = $derived(dias.some((d, i) => d.trim() !== guardados[i])), certos = $derived((falta ? guardados : dias).map(Number));
  const n = $derived(r?.departamentos.length ?? 8);
  async function ler() {
    erro = "";
    const x = await lerRegras();
    if (!x.ok) { erro = x.mensagem || "Não deu para ler os prazos agora."; avisarFalha(x); return; }
    r = x.dados; dias = [...guardados];
  }
  void ler();
  async function guardar() {
    tentou = true;
    if (falta) return;
    mandando = true;
    const x = await guardarPrazos(dias.map(Number));
    mandando = false;
    if (!x.ok) { avisarFalha(x); return; }
    ponte().avisar(x.dados.mensagem);
    await ler();
  }
</script>

{#snippet botao()}{#if r?.editar}<Botao tipo="ouro" icone="check" largo={celular} desligado={!mudou} ocupado={mandando} onclick={() => void guardar()}>Guardar</Botao>{/if}{/snippet}

{#if erro && !r}<Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
{:else if !r}<Estado tipo="carregando" linhas={5} />
{:else}
  {#if !celular}<Cabecalho titulo="Prazos" sub="o limite de cada passo, todo mês, para os {n}; ninguém espera o limite" acoes={botao} />{/if}
  <div class="duas" class:sem-pilulas={celular}>
    <Cartao titulo="Os limites do mês">
      {#snippet direita()}<Etiqueta tom="azul">os {n}</Etiqueta>{/snippet}
      <ul>
        {#each LINHAS as [rotulo, nota], i (rotulo)}
          <li><label for="dep-dia-{i}"><strong>{rotulo}</strong>{#if !celular}<small>{nota}</small>{/if}</label>
            <span class="dia" class:ruim={tentou && !!falta}><span>dia</span><input id="dep-dia-{i}" inputmode="numeric" maxlength="2" autocomplete="off" disabled={!r.editar} aria-invalid={tentou && !!falta} value={dias[i] ?? ""} oninput={(e) => (dias[i] = e.currentTarget.value)} /></span></li>
        {/each}
        <li><span class="tx"><strong>A Tesouraria Geral confere</strong>{#if !celular}<small>os comprovantes; conferido, lança sozinho</small>{/if}</span><Etiqueta tom="verde">assim que chega</Etiqueta></li>
      </ul>
      {#if tentou && falta}<p class="falta" role="alert">{falta}</p>{/if}
      <p class="nota">São limites, não esperas: cada passo age assim que o de antes acontece. Passou o limite, o relatório segue como está. Mudou um dia? Vale a partir do relatório de {mesLongo(r.prazosDe)}.</p>
    </Cartao>
    {#if celular}{@render botao()}{/if}
    <div class="col">
      <Cartao titulo="Como fica o relatório de {mesLongo(r.prazosDe)}"><Caminho passos={passosDosPrazos(r.prazosDe, certos)} /></Cartao>
      <Aviso>Os dias valem para os {n}. Se todos fizerem a sua parte até o dia 5, o mês fecha no dia 5. Quem não mandou até o dia {certos[0]}: a área preenche, até o {certos[1]}.</Aviso>
    </div>
  </div>
{/if}

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 4px 0; border-top: 1px solid var(--sv-linha); }
  label, .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); }
  small { font-size: 12px; color: var(--sv-suave); }
  .dia { flex: none; width: 110px; height: 36px; display: flex; align-items: center; gap: 8px; padding: 0 11px; border: 1px solid var(--sv-campo-borda); border-radius: 8px; background: var(--sv-campo); font-size: 13px; color: var(--sv-suave); }
  .dia:focus-within { border-color: var(--sv-ouro); box-shadow: inset 0 0 0 1px var(--sv-ouro); }
  .ruim { border-color: var(--sv-atr); }
  input { flex: 1; min-width: 0; width: 100%; height: 100%; border: 0; background: transparent; padding: 0; text-align: right; font: inherit; font-size: 14px; font-weight: 700; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  input:focus { outline: none; box-shadow: none; }
  .nota { font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .falta { font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 640px) { .duas { grid-template-columns: minmax(0, 1fr); gap: 10px; } .dia { width: 92px; height: 38px; } input { font-size: 16px; } }
</style>
