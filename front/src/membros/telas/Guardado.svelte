<!-- O QUE FICA GUARDADO DE QUEM SAIU (r29-guardado, refeito pela decisão de 30/12/2026): a régua do apagamento com as datas da pessoa e, depois de 1 ano, só o nome e a
     matrícula. Os recibos da tesouraria aparecem à parte: são da contabilidade, e não da ficha. Ninguém manda apagar: aqui se acompanha. -->
<script lang="ts">
  import { dataBr } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import PessoaNoAlto from "../partes/PessoaNoAlto.svelte";
  import Regua from "../partes/Regua.svelte";
  import { corDaIdade } from "../minha-vida/saida";
  import { ir, nomeDaCongregacao } from "../estado.svelte";
  import { lerGuardado, reguaDe, recadoDoGuardado, comoTexto, deQuem, matricula, JA_APAGADO, type Guardado, type NaTesouraria, type SoORegistro } from "../guardado";

  interface Props { id: number; celular: boolean; onnome?: (nome: string) => void }
  let { id, celular, onnome }: Props = $props();

  let dados = $state<Guardado | SoORegistro | null>(null);
  let erro = $state("");
  async function ler(): Promise<void> {
    erro = "";
    const r = await lerGuardado(id);
    if (!r.ok) { erro = r.mensagem; return; }
    dados = r.dados;
    onnome?.(r.dados.pessoa.nome);
  }
  $effect(() => { void id; void ler(); });
  const pad = $derived(celular ? "justo" as const : "normal" as const);
</script>

{#snippet ficou(g: SoORegistro)}
  <Cartao titulo="O que ficou" {pad}>
    <Fatos {celular} fatos={[["Nome", g.pessoa.nome], ["Matrícula", matricula(g.pessoa.membroId)]]} />
    <p class="nota">Ficam só os dois, porque a lista do rol de membros precisa deles. Se a pessoa voltar, recebe a mesma matrícula.</p>
  </Cartao>
{/snippet}
{#snippet tesouraria(t: NaTesouraria | null)}
  {#if t}
    <Cartao titulo={celular ? "Na tesouraria" : "Na tesouraria, fora da ficha"} {pad}>
      {#snippet direita()}<Chip tom="info">a lei manda guardar 5 anos</Chip>{/snippet}
      <Fatos {celular} fatos={[["Recibos de dízimos e ofertas", t.de === t.ate ? `${t.de}` : `de ${t.de} a ${t.ate}`], ["Os valores", "só a tesouraria vê"], ["O nome sai do recibo", `em ${dataBr(t.nomeSaiEm)}`]]} />
      <p class="nota">O recibo é da contabilidade da igreja, não da ficha da pessoa. No fim do prazo, o nome sai sozinho; fica só o valor, para as contas fecharem.</p>
    </Cartao>
  {/if}
{/snippet}
{#snippet apagado()}
  <Cartao titulo="O que já foi apagado" {pad}><ul class="riscos">{#each JA_APAGADO as t (t)}<li><s>{t}</s></li>{/each}</ul></Cartao>
{/snippet}

<div class="guardado" class:celular>
  {#if erro && !dados}
    <Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
  {:else if !dados}
    <Estado tipo="carregando" linhas={5} />
  {:else}
    {@const g = dados}
    {#if g.etapa === 2}
      {#if celular}{@render ficou(g)}{@render apagado()}{@render tesouraria(g.tesouraria)}
      {:else}
        <Cabecalho titulo="Quem saiu há mais de 1 ano" sub={[g.pessoa.nome, "a ficha já foi apagada", dataBr(g.hoje)].join(" · ")} />
        <div class="duas"><div class="coluna">{@render ficou(g)}{@render tesouraria(g.tesouraria)}</div>{@render apagado()}</div>
      {/if}
    {:else}
      {@const lugar = g.congregacao ? nomeDaCongregacao(g.congregacao) : ""}
      {@const recado = recadoDoGuardado(g, celular)}
      {#if !celular}<Cabecalho titulo="O que fica guardado de quem saiu" sub={[`a ficha ${deQuem(g.pessoa)}`, lugar, dataBr(g.hoje)].filter(Boolean).join(" · ")} />{/if}
      <PessoaNoAlto nome={g.pessoa.nome} cor={corDaIdade(null, g.pessoa.sexo)} {celular}
        sub={`matrícula ${matricula(g.pessoa.membroId)} · saiu em ${dataBr(g.saiuEm)} ${comoTexto(g.como)}${g.filhos ? `, com ${g.filhos === 1 ? "o filho" : `os ${g.filhos} filhos`}` : ""}`}>
        <Chip tom="neutro">fora do rol desde {dataBr(g.saiuEm)}</Chip>
      </PessoaNoAlto>
      <Regua partes={reguaDe(g.saiuEm, g.leva1, g.leva2, g.hoje)} {celular} />
      <Aviso tom="info"><strong>{recado[0]}</strong>{recado[1]}</Aviso>
      {#if g.cartaId}{@const cartaId = g.cartaId}<button type="button" class="link" onclick={() => ir({ tela: "cartaDaSaida", id: cartaId })}>Abrir a carta ›</button>{/if}
      {@render tesouraria(g.tesouraria)}
    {/if}
  {/if}
</div>

<style>
  .guardado { display: flex; flex-direction: column; gap: 12px; }
  .celular.guardado { gap: 10px; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: start; }
  .coluna { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .riscos { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  .riscos li { display: inline-flex; align-items: center; min-height: 24px; padding: 2px 9px; border: 1px solid var(--sv-borda); border-radius: 12px; font-size: 12px; color: var(--sv-suave); }
  .link { align-self: flex-start; min-height: 44px; padding: 0; border: 0; background: none; font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); cursor: pointer; }
</style>
