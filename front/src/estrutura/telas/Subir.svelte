<!-- "O 2º PASSA A 1º" (F6e, r36-vago "subir"): o cargo do 1º acabou por causa e quem põe o cargo (o dirigente ou a Geral, na diretoria da congregação)
     confirma que o 2º sobe. "Quem sobe" (a pessoa, "2º tesoureiro › 1º tesoureiro até 31/12" e a marca "Confirmo que..."), o termo de posse novo
     com as 4 assinaturas, "O que vai acontecer" e o "Confirmar". O desenho dizia "Confirmar com o meu PIN": o PIN não existe mais (a senha, decisão
     final de 08/12/2026), e confirmar a subida pede a confirmação reforçada, como o "Dar a posse" (a senha de novo ou a chave de acesso: o servidor responde 428 até
     ela; o portão de 15/12/2026, I-2). Confirmado, o painel troca o aviso ("2º tesoureiro vago:
     escolher quem"). O servidor confere de novo quem pode (a pessoa com a medida cautelar, só a Geral), o 1º vago e o 2º no cargo (GET e POST estrutura/subir/{mandatoId}). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr, primeiroNome } from "../../comum/formato";
  import { voltar, inicio } from "../estado.svelte";
  import type { SubiuFeito, TelaDoSubir } from "../tipos";

  interface Props { mandatoId: number; celular: boolean; onnome?: (nome: string) => void }
  let { mandatoId, celular, onnome }: Props = $props();

  let t = $state<TelaDoSubir | null>(null);
  let erroTela = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    t = null; erroTela = "";
    void (async () => {
      const r = await pedir<TelaDoSubir>(`/estrutura/subir/${mandatoId}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { t = r.dados; onnome?.(r.dados.lugar.nome); }
      else { erroTela = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  const hoje = $derived(inicio.dados?.hoje ?? "");
  const semTitulo = (n: string) => n.replace(/^(Pr|Pb|Ev|Dc)\.\s+/, "");
  let confirmo = $state(false);
  let erro = $state("");
  let enviando = $state(false);
  async function confirmar() {
    if (enviando || !t) return;
    if (!confirmo) { erro = "Marque a confirmação de quem sobe."; return; }
    enviando = true; erro = "";
    const r = await pedir<SubiuFeito>(`/estrutura/subir/${mandatoId}`, { metodo: "POST", corpo: { confirmo: true } });
    enviando = false;
    if (!r.ok) { erro = r.mensagem; return; }
    const ela = /ª/.test(r.dados.rotulo);
    ponte().avisar(`Pronto: ${ela ? "a" : "o"} ${primeiroNome(semTitulo(r.dados.nome))} é ${ela ? "a" : "o"} ${r.dados.rotulo} de ${r.dados.lugar}.`, "sucesso");
    voltar();
  }
</script>

{#snippet quem(x: TelaDoSubir)}
  <!-- "Confirmo que a **Sueli Rocha** passa a 1ª tesoureira de Vila Nova a partir de hoje, 01/02/2027." -->
  {@const partes = x.confirmo.split(x.sobe.nome)}
  <div class="pessoa">
    <Avatar nome={semTitulo(x.sobe.nome)} tam={34} cor="#15803D" />
    <span class="txt"><strong>{x.sobe.nome}</strong><small class="sv-num">{x.sobe.sub}</small></span>
  </div>
  <div class="de-para">
    <Chip tom="info">{x.de}</Chip>
    <span class="seta" aria-label="passa a"><Icone nome="seta" tam={16} traco={2} /></span>
    <Chip tom="ok">{x.para}</Chip>
    <span class="ate sv-num">até {dataBr(x.ate)}</span>
  </div>
  <label class="confirmo" class:marcado={confirmo}>
    <input type="checkbox" bind:checked={confirmo} onchange={() => (erro = "")} />
    <span class="caixa" aria-hidden="true">{#if confirmo}<Icone nome="check" tam={13} traco={3} />{/if}</span>
    <span>{partes[0]}{#if partes.length > 1}<strong>{x.sobe.nome}</strong>{partes.slice(1).join(x.sobe.nome)}{/if}</span>
  </label>
{/snippet}

{#snippet vai(x: TelaDoSubir)}
  <ul class="vai">
    {#each x.vai as v, i (i)}
      <li><span class="ic"><Icone nome={v.icone} tam={15} traco={2.2} /></span><span>{#if v.forte}<strong>{v.forte}</strong>{/if}{v.texto}</span></li>
    {/each}
  </ul>
{/snippet}

{#snippet botao(x: TelaDoSubir)}
  {#if erro}<p class="msg erro" role="alert">{erro}</p>{/if}
  <Botao tipo="ouro" icone="chave" tam="grande" largo ocupado={enviando} desligado={!confirmo} onclick={() => void confirmar()}>{x.botao}</Botao>
{/snippet}

{#if erroTela}
  <Estado tipo="erro" texto={erroTela} ontentar={() => (tentativa += 1)} />
{:else if !t}
  <Estado tipo="carregando" linhas={5} />
{:else}
  {@const x = t}
  <div class="subir" class:celular>
    {#if celular}
      <div class="pilha">
        {@render quem(x)}
        <Cartao titulo="O que vai acontecer">{@render vai(x)}</Cartao>
        {@render botao(x)}
      </div>
    {:else}
      <Cabecalho titulo={x.titulo} sub={`${x.sub} · ${dataBr(hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar()}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <div class="col">
          <Cartao titulo="Quem sobe"><div class="pilha justa">{@render quem(x)}</div></Cartao>
          {#if x.termo}
            <Cartao titulo={x.termo.titulo}>
              {#snippet direita()}<Chip tom="ouro">novo</Chip>{/snippet}
              <ul class="termo">
                {#each x.termo.assinaturas as a, i (i)}
                  <li><span class="ic-doc" class:agora={i === 1}><Icone nome="doc" tam={15} traco={2} /></span><span class="txt"><strong>{a.quem}</strong><small>{a.situacao}</small></span></li>
                {/each}
              </ul>
            </Cartao>
          {/if}
        </div>
        <div class="col">
          <Cartao titulo="O que vai acontecer">{@render vai(x)}</Cartao>
          {@render botao(x)}
          <p class="nota">{x.nota}</p>
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .subir { display: flex; flex-direction: column; gap: 14px; }
  .pilha { display: flex; flex-direction: column; gap: 10px; }
  .pilha.justa { padding-top: 2px; }
  .dois { display: grid; gap: 14px; align-items: start; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .pessoa { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; background: var(--sv-fundo); border: 1px solid var(--sv-borda); }
  .celular .pessoa { background: var(--sv-sup); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .txt strong { font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  .txt small { font-size: 12.5px; color: var(--sv-suave); }
  .de-para { display: flex; align-items: center; gap: 10px; padding: 2px 0; flex-wrap: wrap; }
  .seta { color: var(--sv-suave); display: inline-flex; }
  .ate { font-size: 12px; color: var(--sv-suave); }
  .confirmo { position: relative; display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; border: 1.5px solid #FFB800; background: #FFF8E1;
    font-size: 13px; line-height: 1.4; color: var(--sv-texto); cursor: pointer; }
  .confirmo input { position: absolute; opacity: 0; width: 18px; height: 18px; margin: 0; left: 12px; top: 11px; cursor: pointer; }
  .confirmo .caixa { width: 18px; height: 18px; border-radius: 5px; flex: none; border: 2px solid #0A2342; box-sizing: border-box; display: flex; align-items: center;
    justify-content: center; color: #FFFFFF; margin-top: 1px; }
  .confirmo.marcado .caixa { background: #0A2342; }
  .confirmo:has(input:focus-visible) { outline: 3px solid #FFB800; outline-offset: 2px; }
  .confirmo strong { color: var(--sv-titulo); }
  .termo { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .termo li { display: flex; align-items: center; gap: 10px; min-height: 38px; padding: 3px 0; }
  .termo li + li { border-top: 1px solid var(--sv-linha); }
  .termo .txt strong { font-size: 13px; font-weight: 600; }
  .termo .txt small { font-size: 11.5px; }
  .ic-doc { width: 26px; height: 26px; border-radius: 7px; flex: none; display: flex; align-items: center; justify-content: center; background: #FFF4D1; color: #8A5A00; }
  .ic-doc.agora { background: #DCFCE7; color: #15803D; }
  .vai { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .vai li { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .vai li + li { border-top: 1px solid var(--sv-linha); }
  .vai strong { color: var(--sv-titulo); }
  .ic { width: 22px; height: 22px; flex: none; border-radius: 6px; background: #E8EEFB; color: #1D4ED8; display: flex; align-items: center; justify-content: center; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; margin: 0; }
  .msg { font-size: 13px; margin: 0; color: var(--sv-suave); }
  .msg.erro { color: #B91C1C; font-weight: 600; }
  @media (max-width: 1100px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
