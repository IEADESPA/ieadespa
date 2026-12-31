<!-- MUDAR DE ÁREA (rodada 35, r35Mudar, aprovada; só a Geral): a congregação (fixa, com a área de hoje), para qual área vai, a partir de quando e o
     motivo, que fica guardado; "O que vai acontecer" e "Mudar de área". O passado fica com a área antiga; a mudança tem data (hoje: vale na hora; depois:
     a rotina das 7h do dia). "Com o meu PIN" virou "com a minha senha" (03/12). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import CampoSenha from "../../comum/CampoSenha.svelte";
  import Vai from "../../comum/Vai.svelte";
  import MudancaMarcada from "../partes/MudancaMarcada.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { voltar } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import { comNumero, diaMes, somaDias, type FormMudar, type MudancaFeita } from "../igrejas";

  interface Props { congregacaoId: number; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, celular, onnome }: Props = $props();

  let form = $state<FormMudar | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let areaId = $state(0);
  let desde = $state("");
  let motivo = $state("");
  let senha = $state("");
  $effect(() => {
    void tentativa;
    const id = congregacaoId;
    const ctl = new AbortController();
    form = null; erro = "";
    void (async () => {
      const r = await pedir<FormMudar>(`/estrutura-igrejas/mudar/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      form = r.dados;
      onnome(r.dados.congregacao.nome);
      if (!desde) desde = r.dados.hoje;
    })();
    return () => ctl.abort();
  });

  const dataOk = $derived(!!form && /^\d{4}-\d{2}-\d{2}$/.test(desde) && desde >= form.hoje && desde <= somaDias(form.hoje, 365));
  const pronto = $derived(areaId > 0 && dataOk && motivo.length <= 500 && senha.length > 0);
  const nova = $derived(form?.areas.find((a) => a.id === areaId) ?? null);

  const vai = $derived.by(() => {
    if (!form) return [];
    const c = form.congregacao;
    const antiga = c.area?.nome ?? "área de antes";
    const para = nova?.nome ?? "área nova";
    const hoje = !dataOk || desde === form.hoje;
    return [
      hoje ? { icone: "relogio", forte: `Até ontem, tudo fica com a ${antiga}:`, texto: "os números, os relatórios e o dinheiro de antes." }
        : { icone: "relogio", forte: `Até ${diaMes(somaDias(desde, -1))}, tudo fica com a ${antiga}:`, texto: "os números, os relatórios e o dinheiro de antes." },
      { icone: "igreja", texto: `${hoje ? "Desde hoje" : `Desde ${diaMes(desde)}`}, ${c.nome} conta para a ${para}, e o pastor da ${para} passa a cuidar dela.` },
      { icone: "maleta", texto: "O dirigente, a diretoria, os membros e os cultos continuam como estão." }
    ];
  });

  let enviando = $state(false);
  let falha = $state("");
  let erroSenha = $state("");
  async function mudar() {
    if (!pronto || enviando || !form) return;
    falha = ""; erroSenha = "";
    enviando = true;
    const r = await pedir<MudancaFeita>(`/estrutura-igrejas/mudar/${congregacaoId}`, { metodo: "POST", corpo: { areaId, desde, motivo, senha } });
    enviando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 429) erroSenha = r.mensagem;
      else falha = r.mensagem;
      avisarFalha(r);
      return;
    }
    senha = "";
    const t = r.dados;
    ponte().avisar(t.aplicada ? `Pronto: ${t.congregacao} já conta para a ${t.area}.` : `Marcado: ${t.congregacao} passa para a ${t.area} em ${dataBr(t.desde ?? desde)}.`, "sucesso");
    voltar({ tela: "ficha", congregacaoId, aba: "resumo" });
  }
</script>

{#snippet campos()}
  {@const c = form!.congregacao}
  <CampoCaixa rotulo="A congregação" icone="cadeado" fixo><span class="valor">{`${comNumero(c.nome, c.numero)} · hoje na ${c.area?.nome ?? "nenhuma área"}`}</span></CampoCaixa>
  <div class="par">
    <CampoCaixa rotulo="Vai para" para="mu-area" icone="igreja" obrig>
      <select id="mu-area" value={areaId} onchange={(e) => (areaId = Number(e.currentTarget.value))}>
        <option value={0} disabled>Escolha a área</option>
        {#each form!.areas as a (a.id)}<option value={a.id}>{a.nome}</option>{/each}
      </select>
    </CampoCaixa>
    <CampoCaixa rotulo="A partir de" para="mu-desde" icone="calendario" obrig>
      <input id="mu-desde" type="date" min={form!.hoje} max={somaDias(form!.hoje, 365)} value={desde} aria-invalid={dataOk ? undefined : "true"} oninput={(e) => (desde = e.currentTarget.value)} />
    </CampoCaixa>
  </div>
  {#if desde && !dataOk}<p class="falha">A data vai de hoje até um ano para a frente: o passado fica como estava.</p>{/if}
  <CampoCaixa rotulo="Motivo (fica guardado)" para="mu-motivo" texto erro={motivo.length > 500 ? "O motivo vai em até 500 letras." : undefined}>
    <textarea id="mu-motivo" rows={celular ? 2 : 3} maxlength="500" value={motivo} oninput={(e) => (motivo = e.currentTarget.value)}></textarea>
  </CampoCaixa>
{/snippet}

{#snippet confirmar(rotulo: string)}
  <CampoSenha id="mu-senha" titulo="Sua senha" sub="a mesma com que você entra no sistema" valor={senha} erro={erroSenha} {celular}
    oninput={(v) => (senha = v)} onenter={() => void mudar()} />
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="ouro" icone="chave" tam={celular ? "grande" : "normal"} largo ocupado={enviando} desligado={!pronto} onclick={() => void mudar()}>{rotulo}</Botao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !form}
  <Estado tipo="carregando" linhas={5} />
{:else}
  <div class="mudar" class:celular>
    <!-- PARA CONFERIR (fora do desenho): a mudança que já está marcada, com "Desmarcar"; marcar de novo vale por cima -->
    {#if form.marcada}<MudancaMarcada congregacaoId={congregacaoId} marcada={form.marcada} hoje={form.hoje} ondesmarcada={() => (tentativa += 1)} />{/if}
    {#if celular}
      {@render campos()}
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} celular /></Cartao>
      {@render confirmar("Mudar com a minha senha")}
    {:else}
      <Cabecalho titulo={`Mudar de área: ${form.congregacao.nome}`} sub={`só a Secretaria Geral muda · o passado fica com a área antiga · ${dataBr(form.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "ficha", congregacaoId, aba: "resumo" })}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="A mudança"><div class="pilha">{@render campos()}</div></Cartao>
        <div class="col">
          <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
          {@render confirmar("Mudar de área com a minha senha")}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .mudar { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .col { gap: 14px; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
