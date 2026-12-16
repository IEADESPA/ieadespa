<!-- Aba 2 de Fichas repetidas (r37-repetidas): os NÚMEROS A CONFERIR. A importação abre um em cada pessoa que ganhou número novo (veio sem matrícula ou com
     matrícula repetida), e a carteirinha de papel dela fica parada até alguém conferir. "Conferir" abre o cartão com o que a importação gravou e pede o que foi
     conferido (fica registrado quem conferiu). Ninguém confere a própria ficha. A congregação já abre conferindo o primeiro; a área e a Geral veem onde estão. -->
<script lang="ts">
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Avatar from "../../comum/Avatar.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { ir } from "../estado.svelte";
  import type { CaixaRepetidas, EscopoRepetidas, FatoRotulado, NumeroAConferir } from "../tipos";

  interface Props {
    caixa: CaixaRepetidas<NumeroAConferir>; ondeEstao: readonly FatoRotulado[]; nivel: EscopoRepetidas["nivel"]; celular: boolean; ontentar: () => void; onconferido: () => void;
  }
  let { caixa, ondeEstao, nivel, celular, ontentar, onconferido }: Props = $props();

  let escolhida = $state<number | null>(null);
  // a congregação abre já conferindo o primeiro (o desenho aprovado); "Desistir" fecha e não abre outro sozinho
  let automatico = $state(true);
  const conferindo = $derived(caixa.itens.find((n) => n.podeConferir && n.pendenciaId === escolhida)
    ?? (automatico && nivel === "LOCAL" ? caixa.itens.find((n) => n.podeConferir) : undefined) ?? null);
  let nota = $state("");
  let ocupado = $state(false);
  let erroNota = $state("");

  function abrir(n: NumeroAConferir) { escolhida = n.pendenciaId; nota = ""; erroNota = ""; }
  function desistir() { escolhida = null; automatico = false; nota = ""; erroNota = ""; }
  async function conferir(n: NumeroAConferir) {
    const txt = nota.trim();
    if (txt.length < 3) { erroNota = "Escreva o que foi conferido (de 3 a 300 letras)."; return; }
    if (ocupado) return;
    ocupado = true;
    const r = await pedir<{ mensagem?: string }>("/fichas-repetidas/conferir-numero", { metodo: "POST", corpo: { pendenciaId: n.pendenciaId, nota: txt } });
    ocupado = false;
    if (!r.ok) { avisarFalha(r); if (r.status === 409) onconferido(); return; }
    ponte().avisar(`${n.nome}: número conferido. A carteirinha de papel volta a sair.`, "sucesso");
    escolhida = null; nota = ""; erroNota = "";
    onconferido();
  }
  const resto = $derived(Math.max(0, caixa.total - caixa.itens.length));
  // o cartão do lado: conferindo um número; sem nenhum escolhido, a área e a Geral veem onde estão
  const lado = $derived(conferindo ? "conferir" : nivel !== "LOCAL" && ondeEstao.length ? "onde" : null);
  const tituloOnde = $derived(caixa.total === 1 ? "Onde está o 1" : `Onde estão os ${caixa.total}`);
</script>

{#if !celular}
  <div class="alerta"><Aviso tom="alerta"><strong>A importação deu número novo a quem veio sem matrícula ou com matrícula repetida.</strong> Confira cada um com a ficha ou a carteirinha de papel: até conferir, a carteirinha de papel dessa pessoa não sai.</Aviso></div>
{/if}

{#if caixa.erro}<Estado tipo="erro" texto={caixa.erro} {ontentar} />
{:else if !caixa.lido}<div class="r-caixa pad"><Estado tipo="carregando" linhas={3} /></div>
{:else if !caixa.itens.length}<div class="r-caixa pad"><Estado tipo="vazio" texto="Nenhum número a conferir no seu escopo." /></div>
{:else}
  <div class="r-dois" class:celular class:local={nivel === "LOCAL"} class:so={!lado}>
    <div class="r-caixa">
      <ul class="r-lista">
        {#each caixa.itens as n (n.pendenciaId)}
          {@const sel = conferindo?.pendenciaId === n.pendenciaId}
          <li class="num" class:r-sel={sel}>
            <Avatar nome={n.nome} tam={celular ? 28 : 32} />
            <div class="tx">
              <button type="button" class="nome" onclick={() => ir({ tela: "ficha", id: n.matricula, secao: "documentos" })}>{n.nome}{n.podeConferir ? "" : " (você)"}</button>
              <small class="sv-num" title={celular ? undefined : n.nota}>{n.matricula} · {n.congregacao ?? "sem congregação"}{celular ? "" : ` · ${n.nota}`}</small>
            </div>
            {#if !celular}<Chip tom="pendente">carteirinha parada</Chip>{/if}
            <span class="acao">
              {#if !n.podeConferir}<Chip tom="info">outra pessoa confere</Chip>
              {:else if sel}<Chip tom="pendente">conferindo</Chip>
              {:else}<Botao tipo="linha" tam="pequeno" onclick={() => abrir(n)}>Conferir</Botao>{/if}
            </span>
          </li>
        {/each}
      </ul>
      {#if resto > 0}<p class="r-pe sv-num">+ {resto} · aparecem à medida que estes forem conferidos</p>{/if}
    </div>

    {#if lado === "conferir" && conferindo}
      {@const n = conferindo}
      <section class="r-cartao" aria-labelledby="tit-conferindo">
        <div class="r-topo"><h2 id="tit-conferindo">{celular ? `Conferindo: ${n.nome}` : `Conferindo o número de ${n.nome}`}</h2><Chip tom="info"><span class="sv-num">{n.matricula}</span></Chip></div>
        <dl class="fatos">
          {#each n.fatos as f, i (i)}<div><dt>{f.rotulo}</dt><dd>{f.valor}</dd></div>{/each}
        </dl>
        <label class="r-rot" for="nota-conferido">O que foi conferido<span class="obr" aria-hidden="true">*</span></label>
        <textarea id="nota-conferido" class="r-campo" rows="2" maxlength="300" required aria-invalid={erroNota ? true : undefined} aria-describedby={erroNota ? "erro-conferido" : undefined}
          bind:value={nota} oninput={() => (erroNota = "")}></textarea>
        {#if erroNota}<small id="erro-conferido" class="erro">{erroNota}</small>{/if}
        <div class="botoes">
          <span class="cresce"><Botao tipo="ouro" icone="check" largo {ocupado} onclick={() => void conferir(n)}>Número conferido</Botao></span>
          <button type="button" class="r-desistir" onclick={desistir}>Desistir</button>
        </div>
        <p class="r-nota">{celular ? "Conferido, a carteirinha de papel volta a sair. Fica registrado quem conferiu."
          : "Conferido, a pendência sai da ficha e a carteirinha de papel volta a sair. Fica registrado quem conferiu e o que escreveu. Ninguém confere a própria ficha."}</p>
      </section>
    {:else if lado === "onde"}
      <section class="r-cartao" aria-labelledby="tit-onde">
        <div class="r-topo"><h2 id="tit-onde">{tituloOnde}</h2></div>
        <dl class="fatos">
          {#each ondeEstao as f, i (i)}<div><dt>{f.rotulo}</dt><dd class="sv-num">{f.valor}</dd></div>{/each}
        </dl>
        <p class="r-nota">Quem confere é a secretaria da congregação da pessoa; a área e a Geral também podem.</p>
      </section>
    {/if}
  </div>
{/if}

<style>
  .alerta :global(div.aviso) { padding: 10px 12px; font-size: 13px; line-height: 1.4; }
  .pad { padding: 14px 18px; }
  .r-dois { grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr); }
  .r-dois.local { grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); }
  .r-dois.so { grid-template-columns: minmax(0, 1fr); }
  ul.r-lista { padding: 0 14px; }

  /* a linha: o nome; a matrícula, a congregação e a nota; a carteirinha parada; a ação */
  .num { display: flex; align-items: center; gap: 10px; padding: 8px 0; }
  .num + .num { border-top: 1px solid var(--sv-linha); }
  .num.r-sel { margin: 0 -14px; padding: 8px 14px; }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .nome {
    border: 0; background: transparent; padding: 0; font: inherit; text-align: left; cursor: pointer; font-size: 13.5px; font-weight: 600; color: var(--sv-titulo);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;
  }
  @media (hover: hover) { .nome:hover { text-decoration: underline; } }
  .nome:focus-visible { outline: 2px solid var(--sv-mod); outline-offset: 2px; border-radius: 4px; }
  .tx small { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .acao { flex: none; display: flex; justify-content: flex-end; }

  /* os fatos do cartão (rótulo | valor) */
  .fatos { margin: 0; display: flex; flex-direction: column; }
  .fatos div { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 10px; padding: 6px 0; }
  .fatos div + div { border-top: 1px solid var(--sv-linha); }
  dt { font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; }
  dd { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-titulo); line-height: 1.4; min-width: 0; }
  .erro { font-size: 12px; font-weight: 600; color: var(--sv-atr); }
  .botoes { display: flex; gap: 10px; align-items: center; }
  .cresce { flex: 1; min-width: 0; display: flex; }
  .botoes :global(button.b) { height: 40px; font-size: 14px; border-radius: 10px; }

  .celular.r-dois, .celular.r-dois.local { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .celular ul.r-lista { padding: 0 12px; }
  .celular .num { min-height: 50px; padding: 0; }
  .celular .num.r-sel { margin: 0 -12px; padding: 0 12px; }
  .celular .fatos div { grid-template-columns: 96px minmax(0, 1fr); padding: 5px 0; }
  .celular .botoes :global(button.b) { height: 42px; }
</style>
