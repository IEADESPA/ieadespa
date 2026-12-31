<!-- O passo da senha (r35Passo adaptado à resposta dele de 03/12: só a senha, nada de código por e-mail). O campo diz "Sua senha" (ou "A senha da
     Sueli", no balcão); a recusa do servidor (senha errada, bloqueio) aparece embaixo. A senha não fica guardada em lugar nenhum da tela. -->
<script lang="ts">
  interface Props {
    id: string;
    titulo: string;
    sub: string;
    valor: string;
    erro?: string;
    celular?: boolean;
    oninput: (v: string) => void;
    onenter?: () => void;
  }
  let { id, titulo, sub, valor, erro = "", celular = false, oninput, onenter }: Props = $props();
</script>

<div class="passo" class:celular>
  <div class="topo">
    <span class="n" aria-hidden="true">1</span>
    <label for={id}><strong>{titulo}</strong></label>
    <span class="sub">{sub}</span>
  </div>
  <input {id} type="password" autocomplete="current-password" maxlength="200" value={valor} aria-invalid={erro ? "true" : undefined}
    aria-describedby={erro ? `${id}-erro` : undefined}
    oninput={(e) => oninput(e.currentTarget.value)} onkeydown={(e) => { if (e.key === "Enter" && onenter) { e.preventDefault(); onenter(); } }} />
  {#if erro}<p class="erro" id="{id}-erro" role="alert">{erro}</p>{/if}
</div>

<style>
  .passo { display: flex; flex-direction: column; gap: 8px; }
  .topo { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .n { width: 22px; height: 22px; border-radius: 11px; flex: none; background: #FFB800; color: #0A2342; font-size: 12px; font-weight: 800; display: flex; align-items: center; justify-content: center; }
  strong { font-size: 13.5px; color: var(--sv-titulo); }
  .sub { font-size: 12px; color: var(--sv-suave); }
  input { min-height: 44px; padding: 0 12px; border: 1px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); color: var(--sv-texto);
    font: inherit; font-size: 15px; letter-spacing: .12em; outline: none; }
  input:focus { border-color: #FFB800; box-shadow: 0 0 0 3px rgba(255, 184, 0, .25); }
  input[aria-invalid="true"] { border-color: #DC2626; }
  /* no celular, 16 px: o navegador não dá zoom ao tocar */
  .celular input { font-size: 16px; }
  .erro { margin: 0; font-size: 12.5px; font-weight: 600; color: var(--sv-atr); }
</style>
