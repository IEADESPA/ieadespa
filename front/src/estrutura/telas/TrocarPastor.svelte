<!-- TROCAR O PASTOR DE ÁREA (rodada 36, r36Trocar, aprovada em 08/12; só a Geral): a área e o pastor de hoje (fixos), o pastor novo, a partir de
     quando e quem decidiu; "O que vai acontecer" e "Trocar". A troca tem data: o pastor de hoje segue até a véspera, com o acesso, e o novo recebe o
     termo de posse a partir do dia. "Com o meu PIN" virou "com a minha senha" (03/12). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import CampoSenha from "../partes/CampoSenha.svelte";
  import BuscaPessoa from "../partes/BuscaPessoa.svelte";
  import Vai from "../partes/Vai.svelte";
  import { pedir, avisarFalha, qs } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { ir, voltar } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import { pastorNaBusca, comArtigo, congregacoes, diaMes, type FormTroca, type TrocaFeita, type PastorAchado, type PessoaDaBusca } from "../igrejas";

  interface Props { areaId: number; celular: boolean }
  let { areaId, celular }: Props = $props();

  let form = $state<FormTroca | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let novo = $state<PessoaDaBusca | null>(null);
  let desde = $state("");
  let decididoPor = $state("a Presidência");
  let senha = $state("");
  $effect(() => {
    void tentativa;
    const id = areaId;
    const ctl = new AbortController();
    form = null; erro = "";
    void (async () => {
      const r = await pedir<FormTroca>(`/estrutura-igrejas/trocar-pastor/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      form = r.dados;
      if (!desde) desde = r.dados.hoje;
    })();
    return () => ctl.abort();
  });

  // a busca do pastor novo: o pastor de hoje vem com o cadeado (trocar por ele mesmo não muda nada)
  async function buscarPastor(t: string, sinal: AbortSignal): Promise<readonly PessoaDaBusca[]> {
    const r = await pedir<{ pessoas: readonly PastorAchado[] }>(`/estrutura-igrejas/pastor${qs({ q: t })}`, { sinal });
    if (!r.ok) return [];
    return r.dados.pessoas.map((p) => (p.membroId === form?.pastor?.membroId ? { ...pastorNaBusca(p), bloqueio: "É o pastor de hoje desta área." } : pastorNaBusca(p)));
  }
  const umAno = (iso: string) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 365); return d.toISOString().slice(0, 10); };
  const dataOk = $derived(!!form && /^\d{4}-\d{2}-\d{2}$/.test(desde) && desde >= form.hoje && desde <= umAno(form.hoje));
  const pronto = $derived(novo !== null && dataOk && decididoPor.trim().length > 0 && senha.length > 0);

  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  /** "o Pr. Natan" → "do Pr. Natan" */
  const de = (t: string) => (t.startsWith("a ") ? `da ${t.slice(2)}` : `do ${t.slice(2)}`);
  const quando = $derived(form && desde === form.hoje ? "hoje" : desde ? diaMes(desde) : "");
  const vai = $derived.by(() => {
    if (!form) return [];
    const area = form.area.nome;
    const itens = [
      { icone: "doc", texto: `${novo ? cap(comArtigo(novo.nome)) : "O pastor novo"} recebe o termo de posse de pastor da ${area}. O acesso de pastor vale desde o aceite, a partir de ${quando}.` }
    ];
    if (form.pastor) {
      const antigo = comArtigo(form.pastor.nome);
      itens.push({ icone: "relogio", texto: `O cargo ${de(antigo)} acaba ${quando === "hoje" ? "hoje" : `em ${quando}`}. Se ${antigo.startsWith("a ") ? "ela" : "ele"} tem outro cargo, esse continua.` });
    }
    // PARA CONFERIR (fora do desenho): a troca que já estava marcada é desfeita a partir do dia escolhido
    if (form.marcada) itens.push({ icone: "relogio", texto: `Já havia uma troca marcada (${form.marcada.proximo.nome}, a partir de ${diaMes(form.marcada.proximo.desde)}): a nova vale por cima dela.` });
    const n = form.area.congregacoes;
    itens.push({ icone: "igreja", texto: n === 1 ? "A congregação da área vê o pastor novo na ficha e no site." : `As ${n} congregações da área veem o pastor novo na ficha e no site.` });
    return itens;
  });

  let enviando = $state(false);
  let falha = $state("");
  let erroSenha = $state("");
  async function trocar() {
    if (!pronto || enviando || !novo) return;
    falha = ""; erroSenha = "";
    enviando = true;
    const r = await pedir<TrocaFeita>(`/estrutura-igrejas/trocar-pastor/${areaId}`, { metodo: "POST", corpo: { membroId: novo.membroId, desde, decididoPor, senha } });
    enviando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 429) erroSenha = r.mensagem;
      else falha = r.mensagem;
      avisarFalha(r);
      return;
    }
    senha = "";
    const t = r.dados;
    const feito = `Pronto: ${comArtigo(t.nome)} é o pastor da ${t.area} a partir de ${dataBr(t.desde)}. O termo de posse já está com ele.`;
    ponte().avisar(t.acessoDeAntes ? `${feito} ${t.acessoDeAntes}` : feito, "sucesso");
    ir({ tela: "areas" }, true);
  }
</script>

{#snippet campos()}
  {@const f = form!}
  <CampoCaixa rotulo="A área" icone="cadeado" fixo><span class="valor">{`${f.area.nome} · ${congregacoes(f.area.congregacoes)}`}</span></CampoCaixa>
  <CampoCaixa rotulo="O pastor de hoje" icone="cadeado" fixo>
    <span class="valor">{f.pastor ? `${f.pastor.nome} · desde ${f.pastor.desde.slice(0, 4)}` : "sem pastor de área"}</span>
  </CampoCaixa>
  <BuscaPessoa id="troca-novo" rotulo="O pastor novo" lista="Quem pode ser pastor de área" vazio="Ninguém em comunhão com esse nome."
    escolhido={novo} buscar={buscarPastor} onescolher={(p) => (novo = p)} />
  <div class="par">
    <CampoCaixa rotulo="A partir de" para="troca-desde" icone="calendario">
      <input id="troca-desde" type="date" min={f.hoje} max={umAno(f.hoje)} value={desde} aria-invalid={dataOk ? undefined : "true"} oninput={(e) => (desde = e.currentTarget.value)} />
    </CampoCaixa>
    <CampoCaixa rotulo="Decidido por" para="troca-decidido" icone="escudo">
      <input id="troca-decidido" type="text" maxlength="100" autocomplete="off" value={decididoPor} oninput={(e) => (decididoPor = e.currentTarget.value)} />
    </CampoCaixa>
  </div>
  {#if desde && !dataOk}<p class="falha">A data vai de hoje até um ano para a frente: o passado fica como estava.</p>{/if}
{/snippet}

{#snippet confirmar()}
  <CampoSenha id="troca-senha" titulo="Sua senha" sub="a mesma com que você entra no sistema" valor={senha} erro={erroSenha} {celular}
    oninput={(v) => (senha = v)} onenter={() => void trocar()} />
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="ouro" icone="chave" tam={celular ? "grande" : "normal"} largo ocupado={enviando} desligado={!pronto} onclick={() => void trocar()}>Trocar com a minha senha</Botao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !form}
  <Estado tipo="carregando" linhas={5} />
{:else}
  <div class="troca" class:celular>
    {#if celular}
      {@render campos()}
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} celular /></Cartao>
      {@render confirmar()}
    {:else}
      <Cabecalho titulo={`Trocar o pastor da ${form.area.nome}`} sub={`só a Geral · a troca tem data · ${dataBr(form.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "areas" })}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="A troca"><div class="pilha">{@render campos()}</div></Cartao>
        <div class="col">
          <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
          {@render confirmar()}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .troca { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .col { gap: 14px; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
