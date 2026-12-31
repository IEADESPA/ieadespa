<!-- A ÁREA NOVA (rodada 36, r36AreaNova, aprovada em 08/12; só a Geral): o nome, o número (o próximo, sozinho), o pastor de área e as congregações que
     passam para ela; "O que vai acontecer" e "Criar a área". A área nasce hoje; o passado das congregações fica com a área antiga; o pastor recebe o
     termo de posse. "Com o meu PIN" virou "com a minha senha" (a senha própria substituiu o PIN em 03/12): o campo da senha vem antes do botão. No celular, pela regra dele de 11/12 (#163: o que o notebook mostra vai ao celular), também
     "O que vai acontecer", antes da senha. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import CampoSenha from "../../comum/CampoSenha.svelte";
  import BuscaPessoa from "../partes/BuscaPessoa.svelte";
  import LinhaMarca from "../partes/LinhaMarca.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Vai from "../../comum/Vai.svelte";
  import { pedir, avisarFalha, qs } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { ir, voltar } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import { pastorNaBusca, comArtigo, congregacoes, diaMes, type FormAreaNova, type AreaCriada, type PastorAchado, type PessoaDaBusca } from "../igrejas";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let form = $state<FormAreaNova | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let nome = $state("");
  let pastor = $state<PessoaDaBusca | null>(null);
  let marcadas = $state<ReadonlySet<number>>(new Set());
  let senha = $state("");
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    form = null; erro = "";
    void (async () => {
      const r = await pedir<FormAreaNova>("/estrutura-igrejas/area-nova", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      form = r.dados;
      if (!nome) nome = r.dados.nomeSugerido;
    })();
    return () => ctl.abort();
  });

  async function buscarPastor(t: string, sinal: AbortSignal): Promise<readonly PessoaDaBusca[]> {
    const r = await pedir<{ pessoas: readonly PastorAchado[] }>(`/estrutura-igrejas/pastor${qs({ q: t })}`, { sinal });
    return r.ok ? r.dados.pessoas.map(pastorNaBusca) : [];
  }
  function marcar(id: number, sim: boolean) {
    const novo = new Set(marcadas);
    if (sim) novo.add(id); else novo.delete(id);
    marcadas = novo;
  }
  const n = $derived(marcadas.size);
  const subDa = (c: FormAreaNova["congregacoes"][number]) =>
    c.mudancaMarcada ? `mudança marcada para ${diaMes(c.mudancaMarcada)}` : c.area ? `hoje na ${c.area.nome}` : "hoje sem área";
  const tituloDa = (c: FormAreaNova["congregacoes"][number]) => (c.numero !== null ? `${c.numero} · ${c.nome}` : c.nome);
  const pronto = $derived(nome.trim().length >= 2 && pastor !== null && n > 0 && senha.length > 0);

  const comQuantas = $derived(n === 0 ? "as congregações marcadas" : n === 1 ? "a congregação marcada" : `as ${n} congregações marcadas`);
  const vai = $derived([
    { icone: "igreja", texto: `A ${nome.trim() || "área nova"} nasce hoje, com ${comQuantas}. O passado delas fica com a área antiga.` },
    { icone: "doc", texto: `${pastor ? cap(comArtigo(pastor.nome)) : "O pastor"} recebe o termo de posse de pastor de área. O acesso vale desde o aceite.` },
    { icone: "mapa", texto: "O mapa e o site mostram a área nova." }
  ]);
  function cap(t: string) { return t.charAt(0).toUpperCase() + t.slice(1); }

  let enviando = $state(false);
  let falha = $state("");
  let erroSenha = $state("");
  async function criar() {
    if (!pronto || enviando || !pastor) return;
    falha = ""; erroSenha = "";
    enviando = true;
    const r = await pedir<AreaCriada>("/estrutura-igrejas/area-nova", { metodo: "POST",
      corpo: { nome, pastorMembroId: pastor.membroId, congregacaoIds: [...marcadas], senha } });
    enviando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 429) erroSenha = r.mensagem;
      else falha = r.mensagem;
      avisarFalha(r);
      return;
    }
    senha = "";
    const a = r.dados;
    const feito = `${a.nome} (nº ${a.numero}) criada, com ${congregacoes(a.congregacoes)}${a.pastor ? `. ${cap(comArtigo(a.pastor))} recebeu o termo de posse` : ""}.`;
    ponte().avisar([feito, a.avisoPastor].filter(Boolean).join(" "), a.avisoPastor ? "erro" : "sucesso");
    ir({ tela: "areas" }, true);
  }
</script>

{#snippet campos()}
  <div class="par">
    <CampoCaixa rotulo="Nome" para="area-nome" icone="igreja">
      <input id="area-nome" type="text" maxlength="150" autocomplete="off" value={nome} oninput={(e) => (nome = e.currentTarget.value)} />
    </CampoCaixa>
    <CampoCaixa rotulo="Número" icone="cadeado" fixo nota={celular ? undefined : "o próximo"}><span class="valor">{form?.proximoNumero ?? ""}</span></CampoCaixa>
  </div>
  <BuscaPessoa id="area-pastor" rotulo="Pastor de área" lista="Quem pode ser pastor de área" vazio="Ninguém em comunhão com esse nome."
    escolhido={pastor} buscar={buscarPastor} onescolher={(p) => (pastor = p)} />
{/snippet}

{#snippet lista(alt: number)}
  <ul class="lista" class:rola={!celular}>
    {#each form?.congregacoes ?? [] as c (c.id)}
      <LinhaMarca titulo={tituloDa(c)} sub={subDa(c)} marcada={marcadas.has(c.id)} desligada={!!c.mudancaMarcada} {alt} onmudar={(sim) => marcar(c.id, sim)} />
    {/each}
  </ul>
{/snippet}

{#snippet confirmar()}
  <CampoSenha id="area-senha" titulo="Sua senha" sub="a mesma com que você entra no sistema" valor={senha} erro={erroSenha} {celular}
    oninput={(v) => (senha = v)} onenter={() => void criar()} />
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="ouro" icone="chave" tam={celular ? "grande" : "normal"} largo ocupado={enviando} desligado={!pronto} onclick={() => void criar()}>Criar a área com a minha senha</Botao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !form}
  <Estado tipo="carregando" linhas={5} />
{:else}
  <div class="nova" class:celular>
    {#if celular}
      {@render campos()}
      <Cartao titulo="As congregações da área">
        {#snippet direita()}<Etiq tom="azul">{n}</Etiq>{/snippet}
        {@render lista(40)}
      </Cartao>
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} celular /></Cartao>
      {@render confirmar()}
    {:else}
      <Cabecalho titulo="A área nova" sub={`só a Geral cria · nasce com o pastor e as congregações · ${dataBr(form.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "areas" })}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <div class="col">
          <Cartao titulo="A área"><div class="pilha">{@render campos()}</div></Cartao>
          <Cartao titulo="As congregações que passam para ela">
            {#snippet direita()}<Etiq tom="azul">{n === 1 ? "1 marcada" : `${n} marcadas`}</Etiq>{/snippet}
            {@render lista(42)}
          </Cartao>
        </div>
        <div class="col">
          <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
          {@render confirmar()}
          <p class="nota">Mudar uma congregação de área depois segue o caminho aprovado: só a Geral, e o passado fica com a antiga.</p>
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .nova { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .col { gap: 14px; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  .lista { list-style: none; margin: 0; padding: 0; }
  /* no computador, a lista de todas as congregações rola dentro do cartão */
  .lista.rola { max-height: 360px; overflow-y: auto; margin-right: -6px; padding-right: 6px; }
  .nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
