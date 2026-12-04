<!-- MARCAR DUAS FICHAS COMO REPETIDAS (dentro de Fichas repetidas, 04/12/2026): para a mesma pessoa com o nome escrito diferente ou o nascimento errado,
     que a lista não acha sozinha. A dupla entra na lista ("marcada como repetida") e a ficha fica com a pendência até alguém juntar ou dizer que não são. -->
<script lang="ts">
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Botao from "../../comum/Botao.svelte";
  import Campo from "../../comum/Campo.svelte";
  import { lerContadores } from "../estado.svelte";

  interface Props { celular: boolean; onmarcada: () => void }
  let { celular, onmarcada }: Props = $props();

  let a = $state("");
  let b = $state("");
  let nota = $state("");
  let ocupado = $state(false);
  const so = (v: string) => v.replace(/\D/g, "").slice(0, 9);

  async function marcar() {
    if (!a || !b || a === b) { ponte().avisar("Informe as duas matrículas (diferentes).", "erro"); return; }
    ocupado = true;
    const r = await pedir<{ mensagem?: string }>("/fichas-repetidas/marcar", { metodo: "POST", corpo: { a: Number(a), b: Number(b), nota: nota.trim() } });
    ocupado = false;
    if (!r.ok) { avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem ?? "As duas fichas entraram na lista de repetidas.", "sucesso");
    a = ""; b = ""; nota = "";
    void lerContadores();
    onmarcada();
  }
</script>

<section class="sec" class:celular aria-labelledby="tit-marcar">
  <h2 id="tit-marcar">Marcar duas fichas como repetidas</h2>
  <div class="caixa">
    <p class="exp">A mesma pessoa com o nome escrito diferente ou o nascimento errado não aparece sozinha na lista: marque as duas matrículas.</p>
    <div class="campos">
      <Campo rotulo="Matrícula" valor={a} oninput={(v) => (a = so(v))} inputmode="numeric" obrigatorio />
      <Campo rotulo="Outra matrícula" valor={b} oninput={(v) => (b = so(v))} inputmode="numeric" obrigatorio />
      <Campo rotulo="Por quê" valor={nota} oninput={(v) => (nota = v)} opcional maxlength={300} />
    </div>
    <div class="botoes"><Botao tipo="linha" ocupado={ocupado} onclick={() => void marcar()}>Marcar como repetidas</Botao></div>
  </div>
</section>

<style>
  .sec { display: flex; flex-direction: column; gap: 8px; }
  h2 { font-size: 15.5px; font-weight: 700; color: var(--sv-titulo); padding: 2px 4px 0; }
  .caixa { display: flex; flex-direction: column; gap: 12px; padding: 14px 18px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .exp { font-size: 13.5px; color: var(--sv-suave); }
  .campos { display: grid; grid-template-columns: 160px 160px minmax(0, 1fr); gap: 12px; align-items: start; }
  .botoes { display: flex; justify-content: flex-end; }
  .celular .campos { grid-template-columns: 1fr 1fr; }
  .celular .campos > :global(:last-child) { grid-column: 1 / -1; }
  .celular .botoes { justify-content: stretch; }
  .celular .botoes > :global(*) { flex: 1; }
</style>
