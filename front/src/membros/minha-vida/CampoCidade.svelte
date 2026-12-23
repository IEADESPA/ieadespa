<!-- O campo da cidade de destino da carta (r31-pedido): escreve, a lista mostra as 4 primeiras que começam assim, e escolhe. Usado pelo membro ("Pedir a minha
     carta") e pela secretaria ("Pedir a carta por alguém"). Quem usa chama `conferir()` antes de seguir: "" em branco (fica Parauapebas - PA), o nome certo da
     cidade, ou null (não é da lista, ou a lista não baixou: o erro já aparece no campo). -->
<script lang="ts">
  import Icone from "../../comum/Icone.svelte";
  import { buscarCidades, cidadeEscolhida } from "./saida";

  interface Props { rotulo: string; cidade: string; nota: string; celular: boolean }
  let { rotulo, cidade = $bindable(), nota, celular }: Props = $props();

  const MENSAGEM_DESTINO = "Escolha a cidade e o estado da lista (por exemplo, Marabá - PA), sem o nome da igreja. Em branco, fica Parauapebas - PA.";
  const ID_LISTA = "lista-cidades-carta";
  let sugestoes = $state<readonly string[]>([]);
  let ativa = $state(-1);
  let aberta = $state(false);
  let erro = $state("");
  let pedidoBusca = 0;

  export async function conferir(): Promise<string | null> {
    let c: string | null;
    try { c = await cidadeEscolhida(cidade); } catch { erro = "Não deu para conferir a cidade agora. Confira a internet e tente de novo."; return null; }
    if (c === null) { erro = MENSAGEM_DESTINO; return null; }
    cidade = c;
    aberta = false;
    return c;
  }
  async function escrever(v: string): Promise<void> {
    cidade = v;
    erro = "";
    const meu = ++pedidoBusca;
    let achadas: readonly string[] = [];
    try { achadas = await buscarCidades(v, 4); } catch { achadas = []; }
    if (meu !== pedidoBusca) return;
    sugestoes = achadas;
    ativa = achadas.length ? 0 : -1;
    aberta = achadas.length > 0;
  }
  function escolher(c: string): void {
    cidade = c;
    pedidoBusca++;
    sugestoes = [];
    aberta = false;
    erro = "";
  }
  function teclar(e: KeyboardEvent): void {
    if (!aberta || !sugestoes.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); ativa = (ativa + 1) % sugestoes.length; }
    else if (e.key === "ArrowUp") { e.preventDefault(); ativa = (ativa - 1 + sugestoes.length) % sugestoes.length; }
    else if (e.key === "Enter" && ativa >= 0) { e.preventDefault(); escolher(sugestoes[ativa] ?? cidade); }
    else if (e.key === "Escape") aberta = false;
  }
  // o pedaço que a pessoa escreveu, em negrito (r31: "<strong>Mara</strong>bá - PA")
  const escrito = $derived(cidade.trim().length);
</script>

<div class="onde" class:celular>
  <div class="campo-cidade">
    <label for="cidade-da-carta">{rotulo}{#if !celular}<span class="nota-rot">{" · cidade e estado"}</span>{/if}</label>
    <div class="caixa-cidade" class:erro={!!erro}>
      <Icone nome="mapa" tam={16} traco={2} />
      <input id="cidade-da-carta" type="text" role="combobox" autocomplete="off" spellcheck="false" placeholder="Parauapebas - PA" value={cidade}
        aria-autocomplete="list" aria-expanded={aberta} aria-controls={ID_LISTA} aria-activedescendant={aberta && ativa >= 0 ? `${ID_LISTA}-${ativa}` : undefined}
        aria-invalid={erro ? true : undefined} aria-describedby="cidade-da-carta-nota"
        oninput={(e) => void escrever((e.currentTarget as HTMLInputElement).value)} onkeydown={teclar} onblur={() => (aberta = false)} />
    </div>
    {#if aberta}
      <ul class="lista" id={ID_LISTA} role="listbox" aria-label="Cidades">
        {#each sugestoes as c, i (c)}
          <li id="{ID_LISTA}-{i}" role="option" aria-selected={i === ativa} class:ativa={i === ativa}
            onmousedown={(e) => { e.preventDefault(); escolher(c); }} onmouseenter={() => (ativa = i)}>
            <Icone nome="mapa" tam={15} traco={2} /><span><strong>{c.slice(0, escrito)}</strong>{c.slice(escrito)}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
  <p class="nota" id="cidade-da-carta-nota" class:erro-texto={!!erro} role={erro ? "alert" : undefined}>{erro || nota}</p>
</div>

<style>
  .onde { display: flex; flex-direction: column; gap: 8px; position: relative; z-index: 3; }
  .celular.onde { gap: 7px; }
  .campo-cidade { position: relative; display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  label { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .nota-rot { font-weight: 400; color: var(--sv-suave); }
  .caixa-cidade { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 11px; border: 1px solid var(--sv-campo-borda); border-radius: 9px;
    background: var(--sv-campo); color: var(--sv-suave); }
  .caixa-cidade:focus-within { border-color: var(--sv-ouro); box-shadow: 0 0 0 3px rgba(255, 184, 0, .35); }
  .caixa-cidade.erro { border-color: var(--sv-atr); }
  .caixa-cidade input { flex: 1; min-width: 0; width: auto; height: 38px; margin: 0; padding: 0; border: 0; border-radius: 0; box-shadow: none; background: transparent;
    color: var(--sv-titulo); font: inherit; font-size: 14px; outline: none; }
  .celular .caixa-cidade input { height: 42px; font-size: 16px; }
  .caixa-cidade input::placeholder { color: var(--sv-suave); }
  .lista { position: absolute; left: 0; right: 0; top: 100%; margin: 4px 0 0; padding: 6px; list-style: none; background: var(--sv-sup); border: 1px solid var(--sv-borda);
    border-radius: 12px; box-shadow: 0 12px 32px rgba(0, 0, 0, .18); display: flex; flex-direction: column; gap: 2px; z-index: 5; }
  .lista li { display: flex; align-items: center; gap: 9px; min-height: 40px; padding: 0 10px; border-radius: 9px; font-size: 14px; color: var(--sv-titulo); cursor: pointer; }
  .celular .lista li { min-height: 44px; }
  .lista li :global(svg) { color: var(--sv-suave); flex: none; }
  .lista li strong { font-weight: 700; }
  .lista li.ativa { background: var(--sv-info-fundo); }
  .nota { margin: 0; font-size: 12px; color: var(--sv-suave); line-height: 1.45; }
  .erro-texto { font-size: 13px; font-weight: 600; color: var(--sv-atr); line-height: 1.4; }
</style>
