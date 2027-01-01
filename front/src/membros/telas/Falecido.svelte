<!-- A FICHA DE QUEM FALECEU (r29-falecimento, a ficha guardada): a família, o batismo, o cargo, quem informou e a linha do tempo. Fica inteira por 1 ano; depois se apaga
     sozinha, e ficam só o nome e a matrícula (decisão de 30/12/2026). A certidão
     que a família entregou abre daqui e, se chegar depois, se anexa aqui. -->
<script lang="ts">
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import { avisarFalha } from "../../comum/api";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import PessoaNoAlto from "../partes/PessoaNoAlto.svelte";
  import CampoCertidao from "../partes/CampoCertidao.svelte";
  import { corDaIdade } from "../minha-vida/saida";
  import { cuidaDoCadastro, presoNaCongregacao, nomeDaCongregacao } from "../estado.svelte";
  import { lerQuemFaleceu, lerCertidoes, anexarCertidao, subDeQuemFaleceu, type Certidao, type FichaDeQuemFaleceu } from "../falecimento";

  interface Props { id: number; celular: boolean; onnome?: (nome: string) => void }
  let { id, celular, onnome }: Props = $props();

  let ficha = $state<FichaDeQuemFaleceu | null>(null);
  let erro = $state("");
  let enviando = $state(false);

  async function ler(): Promise<void> {
    erro = "";
    const r = await lerQuemFaleceu(id);
    if (!r.ok) { erro = r.mensagem; return; }
    ficha = r.dados;
    onnome?.(r.dados.pessoa.nome);
  }
  $effect(() => { void id; void ler(); });

  async function abrirCertidao(falecimentoId: number): Promise<void> {
    // a janela nasce no toque (o navegador barra a que se abre depois da espera)
    const janela = window.open("", "_blank");
    const r = await lerCertidoes(falecimentoId);
    const url = r.ok ? r.dados[0]?.urlAssinada : null;
    if (url && janela) { janela.opener = null; janela.location.href = url; return; }
    janela?.close();
    if (!r.ok) avisarFalha(r); else ponte().avisar("Não deu para abrir a certidão agora. Tente de novo.", "erro");
  }
  async function anexar(falecimentoId: number, c: Certidao): Promise<void> {
    enviando = true;
    const r = await anexarCertidao(falecimentoId, c);
    enviando = false;
    if (!r.ok) { avisarFalha(r); return; }
    ponte().avisar("A certidão foi guardada.", "sucesso");
    void ler();
  }
  const quemOlha = (f: FichaDeQuemFaleceu): string => ponte().sessao().geral ? "Secretaria Geral" : presoNaCongregacao() && f.pessoa.congregacao ? `Congregação ${f.pessoa.congregacao}`
    : f.pessoa.congregacao ? nomeDaCongregacao(f.pessoa.congregacao) : "";
</script>

{#snippet nota(f: FichaDeQuemFaleceu)}
  <p class="nota">A ficha fica inteira até {dataBr(f.inteiraAte)}. Depois se apaga sozinha, e ficam só o nome e a matrícula, na lista do rol. Se a família quiser uma certidão, peça antes.</p>
{/snippet}
{#snippet certidao(f: FichaDeQuemFaleceu)}
  {#if f.falecimentoId}
    {@const falecimentoId = f.falecimentoId}
    {#if f.temCertidao}<button type="button" class="link" onclick={() => void abrirCertidao(falecimentoId)}>Ver a certidão de óbito ›</button>
    {:else if cuidaDoCadastro()}<CampoCertidao certidao={null} ocupado={enviando} onescolher={(c) => { if (c) void anexar(falecimentoId, c); }} />{/if}
  {/if}
{/snippet}
{#snippet linha(f: FichaDeQuemFaleceu)}
  <Cartao titulo="A linha do tempo" pad={celular ? "justo" : "normal"}>
    <ul class="linha">{#each f.linha as l, i (i)}<li><span class="sv-num">{l.quando}</span><strong>{l.texto}</strong></li>{/each}</ul>
  </Cartao>
{/snippet}

<div class="falecido" class:celular>
  {#if erro && !ficha}
    <Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
  {:else if !ficha}
    <Estado tipo="carregando" linhas={5} />
  {:else}
    {@const f = ficha}
    {#if !celular}<Cabecalho titulo="A ficha de quem faleceu" sub={[`fica inteira até ${dataBr(f.inteiraAte)}`, quemOlha(f), dataBr(f.hoje)].filter(Boolean).join(" · ")} />{/if}
    <PessoaNoAlto nome={f.pessoa.nome} sub={subDeQuemFaleceu(f.pessoa)} cor={corDaIdade(f.pessoa.idade, f.pessoa.sexo)} {celular}><Chip tom="neutro">faleceu</Chip></PessoaNoAlto>
    {#if celular}
      {@render linha(f)}
      {#if f.fatos.length}<Cartao titulo="A ficha" pad="justo"><Fatos fatos={f.fatos} {celular} /></Cartao>{/if}
      {@render nota(f)}
      {@render certidao(f)}
    {:else}
      <div class="duas">
        <div class="coluna">
          {#if f.fatos.length}<Cartao titulo="A ficha"><Fatos fatos={f.fatos} /></Cartao>{/if}
          {@render nota(f)}
          {@render certidao(f)}
        </div>
        {@render linha(f)}
      </div>
    {/if}
  {/if}
</div>

<style>
  .falecido { display: flex; flex-direction: column; gap: 12px; }
  .celular.falecido { gap: 10px; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 12px; align-items: start; }
  .coluna { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .linha { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 10px; align-items: center; min-height: 32px; padding: 4px 0; border-top: 1px solid var(--sv-linha); font-size: 13px; }
  .celular li { grid-template-columns: 78px minmax(0, 1fr); }
  li:first-child { border-top: 0; }
  li span { font-weight: 600; color: var(--sv-suave); }
  li strong { font-weight: 600; color: var(--sv-titulo); overflow-wrap: anywhere; }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .link { align-self: flex-start; min-height: 44px; padding: 0; border: 0; background: none; font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); cursor: pointer; }
</style>
