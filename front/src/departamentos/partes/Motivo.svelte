<!-- "O motivo", obrigatório, em duas linhas (r37Campo alto): vai para a trilha, onde todos leem. -->
<script lang="ts">
  let { valor, oninput, rotulo = "O motivo" }: { valor: string; oninput: (v: string) => void; rotulo?: string } = $props();
  const uid = `m-${Math.random().toString(36).slice(2, 9)}`;
</script>

<div class="m">
  <label for={uid}>{rotulo}<span aria-hidden="true">*</span></label>
  <textarea id={uid} rows="2" maxlength="300" required value={valor} oninput={(e) => oninput(e.currentTarget.value)}></textarea>
</div>

<style>
  .m { display: flex; flex-direction: column; gap: 4px; }
  label { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  label span { color: var(--sv-atr); }
  textarea { width: 100%; min-height: 54px; resize: vertical; border: 1px solid var(--sv-campo-borda); border-radius: 8px; background: var(--sv-campo); padding: 8px 11px; font: inherit; font-size: 13.5px; line-height: 1.4; color: var(--sv-titulo); }
  textarea:focus { outline: none; border-color: var(--sv-ouro); box-shadow: inset 0 0 0 1px var(--sv-ouro); }
  @media (max-width: 640px) { textarea { font-size: 16px; } }
</style>
