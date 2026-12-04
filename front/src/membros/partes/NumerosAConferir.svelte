<!-- NÚMEROS A CONFERIR (dentro de Fichas repetidas, 04/12/2026): a importação abre um em cada pessoa que recebeu número novo, e a carteirinha física fica
     bloqueada até alguém conferir. "Conferir" pede o que foi conferido (fica registrado quem conferiu). Ninguém confere a própria ficha. -->
<script lang="ts">
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import Avatar from "../../comum/Avatar.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { ir, lerContadores } from "../estado.svelte";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  interface Numero { pendenciaId: number; matricula: number; nome: string; congregacao: string | null; detalhe: string | null; abertaEm: string | null; podeConferir: boolean }
  let itens = $state<Numero[] | null>(null);
  let erro = $state("");
  let conferindo = $state<number | null>(null);
  let nota = $state("");
  let ocupado = $state<number | null>(null);

  async function carregar() {
    erro = "";
    const r = await pedir<{ itens: Numero[] }>("/fichas-repetidas/numeros");
    if (!r.ok) { erro = r.mensagem; return; }
    itens = [...r.dados.itens];
  }
  void carregar();
  function abrir(n: Numero) { conferindo = n.pendenciaId; nota = ""; }
  async function conferir(n: Numero) {
    const txt = nota.trim();
    if (txt.length < 3) { ponte().avisar("Escreva o que foi conferido (de 3 a 300 letras).", "erro"); return; }
    ocupado = n.pendenciaId;
    const r = await pedir<{ mensagem?: string }>("/fichas-repetidas/conferir-numero", { metodo: "POST", corpo: { pendenciaId: n.pendenciaId, nota: txt } });
    ocupado = null;
    if (!r.ok) { avisarFalha(r); if (r.status === 409) void carregar(); return; }
    ponte().avisar(`${n.nome}: número conferido.`, "sucesso");
    conferindo = null; nota = "";
    void lerContadores();
    void carregar();
  }
</script>

<section class="sec" class:celular aria-labelledby="tit-numeros">
  <h2 id="tit-numeros">Números a conferir{#if itens}<span class="sv-num">{itens.length}</span>{/if}</h2>
  {#if erro}<Estado tipo="erro" texto={erro} ontentar={carregar} />
  {:else if itens === null}<div class="caixa pad"><Estado tipo="carregando" linhas={2} /></div>
  {:else if !itens.length}<div class="caixa pad"><Estado tipo="vazio" texto="Nenhum número a conferir no seu escopo." /></div>
  {:else}
    <ul class="caixa">
      {#each itens as n (n.pendenciaId)}
        <li class="linha">
          <button type="button" class="quem" onclick={() => ir({ tela: "ficha", id: n.matricula, secao: "documentos" })}>
            <Avatar nome={n.nome} tam={32} /><span><strong>{n.nome}</strong><small class="sv-num">{n.matricula} · {n.congregacao ?? "sem congregação"}{n.abertaEm ? ` · desde ${dataBr(n.abertaEm)}` : ""}</small></span>
          </button>
          <span class="det">{n.detalhe ?? "Confira o número da matrícula."}</span>
          <div class="acoes">
            {#if !n.podeConferir}
              <span class="trava"><Icone nome="cadeado" tam={15} traco={2} />A sua ficha: outra pessoa da Secretaria confere</span>
            {:else if conferindo === n.pendenciaId}
              <input class="nota" placeholder="O que foi conferido" aria-label="O que foi conferido" maxlength="300" bind:value={nota} />
              <Botao tipo="ouro" icone="check" ocupado={ocupado === n.pendenciaId} onclick={() => void conferir(n)}>Número conferido</Botao>
              <Botao tipo="texto" onclick={() => (conferindo = null)}>Desistir</Botao>
            {:else}
              <Botao tipo="linha" onclick={() => abrir(n)}>Conferir</Botao>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .sec { display: flex; flex-direction: column; gap: 8px; }
  h2 { display: flex; align-items: center; gap: 8px; font-size: 15.5px; font-weight: 700; color: var(--sv-titulo); padding: 2px 4px 0; }
  h2 span { color: var(--sv-suave); font-size: 13px; font-weight: 600; }
  .caixa { list-style: none; margin: 0; padding: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .pad { padding: 14px 18px; }
  .linha { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.4fr) auto; gap: 14px; align-items: center; padding: 12px 18px; border-top: 1px solid var(--sv-linha); }
  .linha:first-child { border-top: 0; }
  .quem { display: flex; align-items: center; gap: 10px; border: 0; background: transparent; text-align: left; cursor: pointer; padding: 0; min-width: 0; font: inherit; }
  .quem span { display: flex; flex-direction: column; min-width: 0; }
  .quem strong { font-size: 15px; color: var(--sv-titulo); }
  .quem small { font-size: 12.5px; color: var(--sv-suave); }
  .det { font-size: 13.5px; color: var(--sv-texto); }
  .acoes { display: flex; gap: 8px; align-items: center; justify-content: flex-end; flex-wrap: wrap; }
  .trava { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--sv-suave); }
  .nota { height: 44px; padding: 0 12px; border: 1.5px solid var(--sv-ouro); border-radius: 10px; background: var(--sv-campo); color: var(--sv-titulo); font: inherit; min-width: 200px; }
  .celular .linha { grid-template-columns: 1fr; gap: 8px; padding: 12px 14px; }
  .celular .acoes { justify-content: flex-start; }
  .celular .nota { flex: 1 1 100%; min-width: 0; }
</style>
