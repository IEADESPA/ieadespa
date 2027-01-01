<!-- UM CASO DE ABANDONO (r31-abandono, "o caso aprovado, com a ata"): depois da reunião, o que ficou registrado, o caminho do caso e o que aconteceu. Antes
     dela (no celular, e na lista da área), o mesmo cartão que o notebook mostra ao lado da lista. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import Avatar from "../../comum/Avatar.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Caminho from "../../comum/Caminho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import CartaoDoCaso from "../partes/CartaoDoCaso.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import OQueAcontece from "../partes/OQueAcontece.svelte";
  import { corDoDepartamento } from "../../comum/arrolamento";
  import { voltar } from "../estado.svelte";
  import { lerCaso, caminhoDoCaso, oQueAconteceu, PASSOS, passoDe, type Caso } from "../abandono";

  interface Props { id: number; celular: boolean; onnome: (nome: string) => void }
  let { id, celular, onnome }: Props = $props();
  const qual = untrack(() => id);   // outra rota monta a tela de novo

  const sessao = ponte().sessao();
  const daGeral = sessao.geral;
  const decide = daGeral && sessao.permissoes.includes("disciplina");
  let caso = $state<Caso | null>(null);
  let hoje = $state("");
  let erro = $state("");
  async function ler(): Promise<void> {
    erro = "";
    const r = await lerCaso(qual);
    if (!r.ok) { erro = r.mensagem; return; }
    caso = r.dados.caso; hoje = r.dados.hoje;
    onnome(r.dados.caso.nome);
  }
  void ler();
  const sai = () => voltar({ tela: "abandono" });
</script>

<div class="caso" class:celular>
  {#if erro && !caso}
    <Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
  {:else if !caso}
    <Estado tipo="carregando" linhas={5} />
  {:else}
    {@const c = caso}
    {@const aprovado = c.onde === "APROVADO"}
    {#if !celular}
      <Cabecalho titulo="{c.nome} · abandono" sub={[daGeral ? "Secretaria Geral" : "", aprovado ? "o caso depois da reunião da Câmara" : "o caso, passo a passo", dataBr(hoje)].filter(Boolean).join(" · ")}>
        {#snippet acoes()}<Botao icone="voltar" onclick={sai}>Voltar</Botao>{/snippet}</Cabecalho>
    {/if}
    {#if !celular || !aprovado}<Caminho passos={PASSOS} agora={passoDe(c.onde)} {celular} rotulo="O caminho do abandono" />{/if}
    {#if !aprovado}
      <div class="um"><CartaoDoCaso caso={c} {decide} euId={Number(sessao.matricula)} {celular} onmudou={sai} /></div>
    {:else}
      {#if !celular}
        <div class="pessoa"><Avatar nome={c.nome} tam={36} cor={corDoDepartamento(c.departamento)} />
          <span class="txt"><strong>{c.nome}</strong><small>{[`matrícula ${c.membroId.toLocaleString("pt-BR")}`, c.congregacao, c.area].filter(Boolean).join(" · ")}</small></span>
          <Chip tom="atrasado">aprovado na Câmara</Chip></div>
      {/if}
      <div class="feito"><span class="bola"><Icone nome="check" tam={celular ? 16 : 18} traco={2.6} /></span>
        <strong>{c.ata ? `Abandono aprovado na reunião da Câmara de liderança de ${dataBr(c.reuniao)}, ata nº ${c.ata}.` : `Abandono homologado pela Geral em ${dataBr(c.reuniao)}.`}</strong></div>
      <div class="duas">
        <Cartao titulo="O caminho do caso"><Fatos fatos={caminhoDoCaso(c)} {celular} /></Cartao>
        <Cartao titulo="O que aconteceu"><OQueAcontece itens={oQueAconteceu(c, celular)} {celular} /></Cartao>
      </div>
    {/if}
  {/if}
</div>

<style>
  .caso { display: flex; flex-direction: column; gap: 14px; }
  .celular.caso { gap: 10px; }
  .um { max-width: 620px; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 14px; align-items: start; }
  .celular .duas { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .pessoa { display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 6px 14px; border: 1px solid var(--sv-borda); border-radius: 14px; background: var(--sv-sup); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .txt strong { font-size: 14px; color: var(--sv-titulo); }
  .txt small { font-size: 12px; color: var(--sv-suave); }
  .feito { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid #A9DDBF; border-radius: 14px; background: #E8F6EE; }
  .celular .feito { padding: 10px 12px; }
  .feito strong { font-size: 14.5px; line-height: 1.35; color: var(--sv-titulo); }
  .celular .feito strong { font-size: 13.5px; }
  .bola { width: 32px; height: 32px; border-radius: 16px; flex: none; display: flex; align-items: center; justify-content: center; background: #166534; color: #FFFFFF; }
  .celular .bola { width: 28px; height: 28px; }
  :global(html[data-tema="escuro"]) .feito { background: #0F3B2E; border-color: #1F6B50; }
</style>
