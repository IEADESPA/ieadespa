<!-- REGISTRAR UM FALECIMENTO (r29-falecimento, a congregação): a data e quem informou bastam; a certidão é opcional, porque a família nem sempre entrega. O sistema
     faz o resto sozinho e pergunta se o cônjuge passa a viúvo. No celular os campos ficam num cartão antes do "O que vai acontecer". -->
<script lang="ts">
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Campo from "../../comum/Campo.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import BuscaPessoa from "../partes/BuscaPessoa.svelte";
  import OQueAcontece from "../partes/OQueAcontece.svelte";
  import PessoaNoAlto from "../partes/PessoaNoAlto.svelte";
  import Passo from "../partes/Passo.svelte";
  import CampoCertidao from "../partes/CampoCertidao.svelte";
  import { corDaIdade, tomDaSituacao } from "../minha-vida/saida";
  import { corDoDepartamento, hojeIso } from "../../comum/arrolamento";
  import { ir, voltar, nomeDaCongregacao, presoNaCongregacao } from "../estado.svelte";
  import { lerPreviaDoFalecimento, registrarFalecimento, anexarCertidao, oQueVaiAcontecer, perguntaDaViuvez, type Certidao, type Conjuge, type PreviaDoFalecimento } from "../falecimento";

  interface Props { membroId: number | null; celular: boolean; onnome?: (nome: string) => void }
  let { membroId, celular, onnome }: Props = $props();

  let previa = $state<PreviaDoFalecimento | null>(null);
  let lendo = $state(false);
  let erro = $state("");
  let data = $state("");
  let informadoPor = $state("");
  let certidao = $state<Certidao | null>(null);
  let viuvez = $state<boolean | null>(null);   // null: a pessoa ainda não respondeu (conta como "agora não")
  let enviando = $state(false);

  async function escolher(id: number): Promise<void> {
    lendo = true; erro = "";
    const r = await lerPreviaDoFalecimento(id);
    lendo = false;
    if (!r.ok) { previa = null; erro = r.mensagem; return; }
    previa = r.dados;
    viuvez = null;
    onnome?.(r.dados.pessoa.nome);
  }
  $effect(() => { if (membroId) void escolher(membroId); });
  // corrigiu o campo: o recado do que faltava sai
  $effect(() => { void data; void informadoPor; erro = ""; });

  async function confirmar(): Promise<void> {
    if (enviando || !previa) return;
    erro = !data ? "Informe a data do falecimento." : !informadoPor.trim() ? "Informe quem avisou do falecimento." : "";
    if (erro) return;
    enviando = true;
    const id = previa.pessoa.membroId;
    const r = await registrarFalecimento({ membroId: id, data, informadoPor, viuvez: viuvez === true });
    if (!r.ok) { enviando = false; erro = r.mensagem; return; }
    const anexo = certidao ? await anexarCertidao(r.dados.falecimentoId, certidao) : null;
    enviando = false;
    const p = ponte();
    p.avisar("O falecimento foi registrado. A ficha fica inteira por 1 ano.", "sucesso");
    if (anexo && !anexo.ok) p.avisar(`A certidão não subiu: ${anexo.mensagem} Anexe de novo nesta ficha.`, "erro");
    ir({ tela: "saidas" }, true);
    ir({ tela: "falecido", id });
  }
</script>

{#snippet campos()}
  <div class="campos">
    <Campo rotulo="Data do falecimento" tipo="date" obrigatorio valor={data} oninput={(v) => (data = v)} />
    <Campo rotulo="Quem informou" obrigatorio maxlength={120} placeholder="O nome e o parentesco" valor={informadoPor} oninput={(v) => (informadoPor = v)} />
  </div>
  <CampoCertidao {certidao} onescolher={(c) => (certidao = c)} />
{/snippet}
{#snippet pergunta(c: Conjuge, pr: PreviaDoFalecimento)}
  {@const [era, passar] = perguntaDaViuvez(c, pr.pessoa)}
  <div class="viuva" role="group" aria-label={passar}>
    <p><strong>{era}</strong> {passar}</p>
    <div>
      <button type="button" class:sim={viuvez === true} aria-pressed={viuvez === true} onclick={() => (viuvez = true)}><Icone nome="check" tam={16} traco={2.2} />Sim, passar</button>
      <button type="button" class:sim={viuvez === false} aria-pressed={viuvez === false} onclick={() => (viuvez = false)}>Agora não</button>
    </div>
  </div>
{/snippet}
{#snippet botao()}
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <Botao tipo="ouro" icone="check" largo ocupado={enviando} onclick={() => void confirmar()}>Confirmar o falecimento</Botao>
{/snippet}

<div class="falecimento" class:celular>
  {#if !celular}
    <Cabecalho titulo="Registrar um falecimento" sub={[previa?.pessoa.congregacao ? `Congregação ${previa.pessoa.congregacao}` : "", dataBr(previa?.hoje ?? hojeIso())].filter(Boolean).join(" · ")}>
      {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "saidas" })}>Cancelar</Botao>{/snippet}
    </Cabecalho>
  {/if}
  {#if lendo}
    <Estado tipo="carregando" linhas={5} />
  {:else if !previa}
    <Cartao titulo="Quem faleceu?"><BuscaPessoa rotulo="Procure a pessoa" onescolher={(p) => void escolher(p.membroId)} />
      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}</Cartao>
  {:else}
    {@const pr = previa}
    {@const p = pr.pessoa}
    <PessoaNoAlto nome={p.nome} {celular} cor={p.departamento ? corDoDepartamento(p.departamento) : corDaIdade(p.idade, p.sexo)}
      sub={[`matrícula ${p.membroId.toLocaleString("pt-BR")}`, p.idade !== null ? `${p.idade} anos` : "", p.departamento ?? "", presoNaCongregacao() || !p.congregacao ? "" : nomeDaCongregacao(p.congregacao)].filter(Boolean).join(" · ")}>
      {#if pr.situacao?.rotulo}<Chip tom={tomDaSituacao(pr.situacao.codigo)}>{pr.situacao.rotulo}</Chip>{/if}
    </PessoaNoAlto>
    {#if celular}
      <Cartao titulo="A data e quem informou?" pad="justo">{@render campos()}</Cartao>
      <Cartao titulo="O que vai acontecer" pad="justo"><OQueAcontece itens={oQueVaiAcontecer(pr, true)} {celular} /></Cartao>
      {#if pr.conjuge}{@render pergunta(pr.conjuge, pr)}{/if}
      {@render botao()}
    {:else}
      <div class="duas">
        <div class="coluna">
          <Passo n={1} titulo="A data e quem informou?">{@render campos()}</Passo>
          <p class="nota">A data e quem informou bastam; a certidão é opcional, porque a família nem sempre entrega.</p>
        </div>
        <Passo n={2} titulo="O que vai acontecer" sub="o sistema faz sozinho, ao confirmar" agora>
          <OQueAcontece itens={oQueVaiAcontecer(pr, false)} />
          <p class="nota">Depois de 1 ano a ficha se apaga sozinha: ninguém precisa mandar. Se a família quiser uma certidão, peça antes.</p>
          {#if pr.conjuge}{@render pergunta(pr.conjuge, pr)}{/if}
          {@render botao()}
        </Passo>
      </div>
    {/if}
  {/if}
</div>

<style>
  .falecimento { display: flex; flex-direction: column; gap: 12px; }
  .celular.falecimento { gap: 10px; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 12px; align-items: start; }
  .coluna { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .campos { display: grid; grid-template-columns: 170px minmax(0, 1fr); gap: 10px; }
  .celular :global(.certidao) { margin-bottom: 8px; }
  .celular .campos { grid-template-columns: minmax(0, 1fr); margin-bottom: 10px; }
  .viuva { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px solid var(--sv-borda); border-radius: 12px; background: var(--sv-campo); }
  .viuva p { margin: 0; font-size: 12.5px; line-height: 1.4; color: var(--sv-texto); }
  .viuva strong { color: var(--sv-titulo); }
  .viuva div { display: flex; gap: 8px; }
  .viuva button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; border: 1px solid var(--sv-campo-borda); border-radius: 12px; background: var(--sv-sup); font: inherit; font-size: 14px; font-weight: 600; color: var(--sv-titulo); cursor: pointer; }
  .viuva button.sim { border-color: var(--sv-ouro); background: var(--sv-ouro-tinta); box-shadow: 0 0 0 1px var(--sv-ouro); }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .erro { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
