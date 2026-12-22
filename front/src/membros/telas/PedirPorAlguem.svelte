<!-- PEDIR A CARTA POR ALGUÉM (r31-pedido): para quem não sabe usar o aplicativo e foi à secretaria. Quem pediu fica registrado sozinho, sem papel nem prova;
     a cidade e os filhos menores; o que vai acontecer; e a saída é na hora, com a carta para imprimir. -->
<script lang="ts">
  import { ponte } from "../../comum/ponte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import BuscaPessoa from "../partes/BuscaPessoa.svelte";
  import OQueAcontece from "../partes/OQueAcontece.svelte";
  import CampoCidade from "../minha-vida/CampoCidade.svelte";
  import FilhosDaSaida from "../minha-vida/FilhosDaSaida.svelte";
  import { corDaIdade, tomDaSituacao, imprimirCarta } from "../minha-vida/saida";
  import { corDoDepartamento, hojeIso } from "../arrolamento";
  import { ir, voltar, nomeDaCongregacao, presoNaCongregacao } from "../estado.svelte";
  import { lerPreviaDe, pedirPorAlguem, oQueVaiAcontecer, type PreviaDaSecretaria } from "../saidas";

  interface Props { membroId: number | null; celular: boolean }
  let { membroId, celular }: Props = $props();

  let previa = $state<PreviaDaSecretaria | null>(null);
  let lendo = $state(false);
  let erro = $state("");
  let cidade = $state("");
  let campoCidade = $state<CampoCidade | null>(null);
  let marcados = $state<readonly number[]>([]);
  let enviando = $state(false);
  let hora = $state("");

  async function escolher(id: number): Promise<void> {
    lendo = true; erro = "";
    const r = await lerPreviaDe(id);
    lendo = false;
    if (!r.ok) { previa = null; erro = r.mensagem; return; }
    previa = r.dados;
    marcados = r.dados.filhos.map((f) => f.membroId);
    hora = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  }
  $effect(() => { if (membroId) void escolher(membroId); });

  const filhos = $derived(previa ? previa.filhos.filter((f) => marcados.includes(f.membroId)) : []);
  const br = (iso: string): string => iso.split("-").reverse().join("/");
  const sai = () => voltar({ tela: "saidas" });

  async function pedir(): Promise<void> {
    if (enviando || !previa) return;
    erro = "";
    const destino = await campoCidade?.conferir();
    if (destino == null) return;
    enviando = true;
    const r = await pedirPorAlguem({ membroId: previa.pessoa.membroId, destino, filhos: filhos.map((f) => f.membroId) });
    enviando = false;
    if (!r.ok) { erro = r.mensagem; return; }
    const s = r.dados.saidas[0];
    const p = ponte();
    const aviso = r.dados.aviso === "SEM_EMAIL" ? " A ficha não tem e-mail: avise a pessoa." : r.dados.aviso === "NAO_SAIU" ? " O aviso não saiu no e-mail: avise a pessoa." : "";
    p.avisar(`Pronto: a saída foi registrada.${r.dados.saidas.length > 1 ? " As cartas dos filhos estão na lista das saídas." : ""}${aviso}`, "sucesso");
    if (!s) { ir({ tela: "saidas" }, true); return; }
    ir({ tela: "saidas" }, true);
    ir({ tela: "cartaDaSaida", id: s.saidaId });
    const falha = await imprimirCarta(s.saidaId, `carta-${s.protocolo}.pdf`, "secretaria");
    if (falha) p.avisar(falha, "erro");
  }
</script>

{#snippet passo(n: number, titulo: string, sub: string, agora: boolean)}
  <div class="topo"><span class="bola" class:agora>{n}</span><span class="tit"><strong>{titulo}</strong><small>{sub}</small></span></div>
{/snippet}
{#snippet pessoalmente(pr: PreviaDaSecretaria)}
  <div class="opcao"><span class="ponto" aria-hidden="true"></span>
    <span><strong>{pr.pessoa.sexo === "M" ? "Ele" : pr.pessoa.sexo === "F" ? "Ela" : "A pessoa"} pediu pessoalmente, aqui na secretaria{pr.pedidoPor.onde.startsWith("secretaria da Área") ? " da área" : ""}</strong><small>não precisa de papel nem de prova</small></span></div>
{/snippet}
{#snippet onde(pr: PreviaDaSecretaria)}
  <CampoCidade bind:this={campoCidade} bind:cidade {celular} rotulo={`Para qual cidade ${pr.pessoa.sexo === "M" ? "ele" : pr.pessoa.sexo === "F" ? "ela" : "a pessoa"} vai?`}
    nota={celular ? "" : `Só a cidade e o estado, sem o nome da igreja. Em branco, fica Parauapebas - PA.${pr.filhos.length ? "" : " Filhos menores que saem junto: nenhum."}`} />
{/snippet}
{#snippet botao()}
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <Botao tipo="ouro" icone="impressora" largo ocupado={enviando} onclick={() => void pedir()}>Pedir a carta e imprimir</Botao>
{/snippet}

<div class="por" class:celular>
  {#if !celular}
    <Cabecalho titulo="Pedir a carta por alguém" sub={["para quem não sabe usar o aplicativo", previa?.pessoa.congregacao ? `Congregação ${previa.pessoa.congregacao}` : "",
      previa ? `${previa.pessoa.sexo === "M" ? "ele" : previa.pessoa.sexo === "F" ? "ela" : "a pessoa"} veio à secretaria` : "", br(previa?.dia ?? hojeIso())].filter(Boolean).join(" · ")}>
      {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={sai}>Cancelar</Botao>{/snippet}
    </Cabecalho>
  {/if}
  {#if lendo}
    <Estado tipo="carregando" linhas={5} />
  {:else if !previa}
    <Cartao titulo="Quem vai sair?"><BuscaPessoa rotulo="Procure a pessoa" onescolher={(p) => void escolher(p.membroId)} />
      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}</Cartao>
  {:else}
    {@const pr = previa}
    {@const p = pr.pessoa}
    <div class="pessoa">
      <Avatar nome={p.nome} tam={celular ? 32 : 36} cor={p.departamento ? corDoDepartamento(p.departamento) : corDaIdade(p.idade, p.sexo)} />
      <span class="tit"><strong>{p.nome}</strong><small>{[`matrícula ${p.membroId.toLocaleString("pt-BR")}`, p.idade !== null ? `${p.idade} anos` : "", p.departamento ?? "",
        presoNaCongregacao() || !p.congregacao ? "" : nomeDaCongregacao(p.congregacao), "não usa o aplicativo"].filter(Boolean).join(" · ")}</small></span>
      {#if !celular && pr.situacao.rotulo}<Chip tom={tomDaSituacao(pr.situacao.codigo)}>{pr.situacao.rotulo}</Chip>{/if}
    </div>
    {#if celular}
      {@render pessoalmente(pr)}
      {@render onde(pr)}
      {#if pr.filhos.length}<Cartao titulo="Quem sai junto" pad="justo"><FilhosDaSaida filhos={pr.filhos} bind:marcados {celular} /></Cartao>{/if}
      <Cartao titulo="O que vai acontecer" pad="justo"><OQueAcontece itens={oQueVaiAcontecer(pr, filhos, true)} {celular} /></Cartao>
      <p class="nota">Fica registrado: {pr.pedidoPor.nome}, {br(pr.dia)}, às {hora}.</p>
      {@render botao()}
    {:else}
      <div class="duas">
        <div class="coluna">
          <section class="passo">
            {@render passo(1, "Quem pediu", "fica registrado sozinho", false)}
            {@render pessoalmente(pr)}
            <dl class="fatos"><div><dt>Pedido por</dt><dd>{pr.pedidoPor.nome}, {pr.pedidoPor.onde}</dd></div><div><dt>Quando</dt><dd>{br(pr.dia)}, às {hora}</dd></div></dl>
          </section>
          <section class="passo acima">
            {@render passo(2, "Para onde vai", "e quem sai junto", false)}
            {@render onde(pr)}
            {#if pr.filhos.length}<FilhosDaSaida filhos={pr.filhos} bind:marcados {celular} />{/if}
          </section>
        </div>
        <section class="passo marcado">
          {@render passo(3, "O que vai acontecer", "na hora, como pelo aplicativo", true)}
          <OQueAcontece itens={oQueVaiAcontecer(pr, filhos, false)} />
          {@render botao()}
          <p class="nota">{p.sexo === "M" ? "Ele" : p.sexo === "F" ? "Ela" : "A pessoa"} leva a carta impressa, com o histórico; o QR vale do mesmo jeito.</p>
        </section>
      </div>
    {/if}
  {/if}
</div>

<style>
  .por { display: flex; flex-direction: column; gap: 12px; }
  .celular.por { gap: 10px; }
  .pessoa { display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 4px 14px; border: 1px solid var(--sv-borda); border-radius: 14px; background: var(--sv-sup); }
  .celular .pessoa { min-height: 50px; padding: 4px 12px; }
  .tit { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .tit strong { font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  .tit small { font-size: 12px; color: var(--sv-suave); }
  .celular .tit small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: start; }
  .coluna { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .passo { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 10px 14px 12px; border: 1px solid var(--sv-borda); border-radius: 14px; background: var(--sv-sup); }
  .acima { position: relative; z-index: 3; }
  .marcado { border-color: var(--sv-ouro); box-shadow: 0 0 0 1px var(--sv-ouro); }
  .topo { display: flex; align-items: center; gap: 10px; }
  .bola { width: 26px; height: 26px; border-radius: 13px; flex: none; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; background: #166534; color: #FFFFFF; }
  .bola.agora { background: var(--sv-ouro); color: #0A2342; }
  .opcao { display: flex; align-items: flex-start; gap: 9px; padding: 8px 11px; border: 2px solid var(--sv-ouro); border-radius: 11px; background: var(--sv-alerta-fundo); line-height: 1.3; }
  .opcao > span:last-child { display: flex; flex-direction: column; min-width: 0; }
  .opcao strong { font-size: 13px; color: var(--sv-titulo); }
  .opcao small { font-size: 11.5px; color: var(--sv-suave); }
  .ponto { width: 18px; height: 18px; border-radius: 9px; flex: none; margin-top: 1px; border: 5px solid var(--sv-titulo); background: var(--sv-sup); }
  .fatos { margin: 0; }
  .fatos div { display: grid; grid-template-columns: 105px minmax(0, 1fr); gap: 10px; padding: 7px 0; border-top: 1px solid var(--sv-linha); font-size: 13px; }
  .fatos div:first-child { border-top: 0; }
  .fatos dt { color: var(--sv-suave); }
  .fatos dd { margin: 0; font-weight: 700; color: var(--sv-titulo); }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .erro { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
