<!-- AS EXCLUÍDAS (issue #333; só a Geral, em "Áreas e números", e só quando há): cada congregação excluída, o dia, e "Trazer de volta", que pede a senha
     ali mesmo e diz o número que ela recebe: as outras desceram quando ela saiu, e ela volta no fim da lista. -->
<script lang="ts">
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Linha from "./Linha.svelte";
  import CampoSenha from "../../comum/CampoSenha.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { lerInicio } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import type { AreasDaGeral, TrazidaDeVolta } from "../igrejas";

  interface Props { lista: AreasDaGeral["excluidas"]; proximo: number; celular: boolean; onvoltou: () => void }
  let { lista, proximo, celular, onvoltou }: Props = $props();

  let trazendo = $state<number | null>(null);
  let senha = $state("");
  let enviando = $state(false);
  let falha = $state("");
  let erroSenha = $state("");
  function abrir(id: number | null) { trazendo = id; senha = ""; falha = ""; erroSenha = ""; }
  async function trazer(id: number) {
    if (!senha || enviando) return;
    falha = ""; erroSenha = "";
    enviando = true;
    const r = await pedir<TrazidaDeVolta>(`/estrutura-igrejas/trazer/${id}`, { metodo: "POST", corpo: { senha } });
    enviando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 429) erroSenha = r.mensagem;
      else falha = r.mensagem;
      avisarFalha(r);
      return;
    }
    const t = r.dados;
    abrir(null);
    ponte().avisar(`Pronto: ${t.congregacao} voltou${t.numero !== null ? `, no fim da lista, com o nº ${t.numero}` : ""}.`, "sucesso");
    void lerInicio();
    onvoltou();
  }
</script>

<Cartao titulo={`Excluídas · ${lista.length}`}>
  <ul class="lista">
    {#each lista as c (c.id)}
      <Linha num="—" titulo={c.nome} sub={`${c.numero === null ? "" : `era a nº ${c.numero} · `}excluída em ${dataBr(c.excluidaEm)}`} alt={44}>
        {#snippet direita()}
          {#if trazendo !== c.id}<Botao tipo="linha" tam="pequeno" rotulo={`Trazer ${c.nome} de volta`} onclick={() => abrir(c.id)}>Trazer de volta</Botao>{/if}
        {/snippet}
      </Linha>
      {#if trazendo === c.id}
        <li class="passo">
          {#if c.numero !== null}<p class="fim">Ela volta no fim da lista, com o nº {proximo}. As outras não mudam.</p>{/if}
          <CampoSenha id="volta-senha" titulo="Sua senha" sub={`para trazer ${c.nome} de volta`} valor={senha} erro={erroSenha} {celular}
            oninput={(v) => (senha = v)} onenter={() => void trazer(c.id)} />
          {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
          <div class="botoes">
            <Botao tipo="linha" onclick={() => abrir(null)}>Cancelar</Botao>
            <Botao tipo="ouro" icone="check" ocupado={enviando} desligado={!senha} onclick={() => void trazer(c.id)}>Trazer de volta</Botao>
          </div>
        </li>
      {/if}
    {/each}
  </ul>
</Cartao>

<style>
  .lista { list-style: none; margin: 0; padding: 0; }
  .passo { display: flex; flex-direction: column; gap: 10px; padding: 4px 0 12px; }
  .botoes { display: flex; justify-content: flex-end; gap: 8px; }
  .fim { margin: 0; font-size: 13px; line-height: 1.45; color: var(--sv-texto); }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
