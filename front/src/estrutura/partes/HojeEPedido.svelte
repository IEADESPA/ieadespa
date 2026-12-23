<!-- O endereço de HOJE e o SUGERIDO, lado a lado (#222, 22/12/2026), no mesmo jeito dos Fatos: o que muda fica em destaque; o que não muda, apagado. Serve ao
     pedido aberto da Geral ("Pedidos de mudança") e à congregação que espera a resposta ("Endereço e site"). -->
<script lang="ts">
  import type { EnderecoNoPedido } from "../agenda";

  interface Props { hoje: EnderecoNoPedido; sugerido: EnderecoNoPedido }
  let { hoje, sugerido }: Props = $props();
  const CAMPOS = [["Endereço", "endereco"], ["Bairro", "bairro"], ["CEP", "cep"], ["Telefone", "telefone"]] as const;
</script>

<table class="hp">
  <thead><tr><th scope="col"><span class="so-leitor">O dado</span></th><th scope="col">Hoje</th><th scope="col">O pedido</th></tr></thead>
  <tbody>
    {#each CAMPOS as [rotulo, k] (k)}
      {@const mudou = (hoje[k] ?? "") !== (sugerido[k] ?? "")}
      <tr class:mudou><th scope="row">{rotulo}</th><td>{hoje[k] ?? "—"}</td><td class="novo">{sugerido[k] ?? "—"}</td></tr>
    {/each}
  </tbody>
</table>

<style>
  .hp { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th, td { text-align: left; vertical-align: top; padding: 6px 8px 6px 0; font-size: 13px; line-height: 1.4; overflow-wrap: anywhere; font-weight: 400; color: var(--sv-suave); }
  thead th { font-size: 12px; font-weight: 700; padding-top: 0; color: var(--sv-titulo); }
  tbody tr { border-top: 1px solid var(--sv-linha); }
  th:first-child { width: 74px; font-size: 12.5px; }
  .mudou td { color: var(--sv-texto); }
  .mudou .novo { font-weight: 700; color: var(--sv-titulo); }
  .so-leitor { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
