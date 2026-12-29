<!-- O PONTO DE CULTO NOVO (rodada 35, r35Ponto, aprovada; a congregação cadastra): o bairro da lista, o dia e a hora, o responsável e o endereço da
     casa (só a liderança vê); ao lado, os pontos da congregação, "como aparece no site" (sem o endereço da casa) e "Cadastrar o ponto". Com `pontoId`,
     MUDAR UM PONTO QUE JÁ EXISTE (rodada 37, r37Ponto, aprovada em 08/12): "Mudar o ponto de culto de {bairro}", "ligado a {congregação} desde {ano}",
     o formulário com a etiqueta "mudando", a casa de antes ("Antes: …"), "Guardar o ponto"; ao lado, como aparece no site, "O ponto parou de
     acontecer?" (a data "A partir de" e "Encerrar este ponto": tira do site e da agenda; os membros continuam na congregação) e quem muda. No celular,
     "Encerrar este ponto ›" abre o cartão do encerramento embaixo. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import Linha from "../partes/Linha.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import SiteVista from "../partes/SiteVista.svelte";
  import BuscaPessoa from "../partes/BuscaPessoa.svelte";
  import Mais from "../partes/Mais.svelte";
  import { pedir, avisarFalha, qs } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { voltar } from "../estado.svelte";
  import { DIAS, DIAS_MIN, horaBr, dataBr } from "../agenda";
  import type { BairroParaEscolher } from "../mapa";
  import type { FormPonto, PessoaAchada } from "../igrejas";

  interface Props { congregacaoId: number; pontoId: number | null; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, pontoId, celular, onnome }: Props = $props();

  let form = $state<FormPonto | null>(null);
  let bairros = $state<readonly BairroParaEscolher[]>([]);
  let erro = $state("");
  let tentativa = $state(0);
  let bairroId = $state<number | null>(null);
  let dia = $state<number | null>(null);
  let hora = $state("");
  let responsavel = $state<PessoaAchada | null>(null);
  let endereco = $state("");
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    form = null; erro = "";
    void (async () => {
      const [f, b] = await Promise.all([
        pedir<FormPonto>(`/estrutura-igrejas/ponto/${congregacaoId}`, { sinal: ctl.signal }),
        pedir<{ bairros: readonly BairroParaEscolher[] }>("/estrutura-mapa/escolher", { sinal: ctl.signal })
      ]);
      if (ctl.signal.aborted) return;
      if (!f.ok) { erro = f.mensagem; avisarFalha(f); return; }
      form = f.dados;
      bairros = b.ok ? b.dados.bairros : [];
      onnome(f.dados.congregacao.nome);
      const atual = pontoId ? f.dados.pontos.find((p) => p.id === pontoId) : null;
      if (atual) {
        bairroId = atual.bairroId; dia = atual.dia; hora = atual.hora ?? ""; endereco = atual.endereco ?? "";
        responsavel = atual.responsavel;
      }
    })();
    return () => ctl.abort();
  });
  const editando = $derived(pontoId !== null);
  const achou = $derived(!editando || !!form?.pontos.some((p) => p.id === pontoId));
  const atualDoForm = $derived(editando ? form?.pontos.find((p) => p.id === pontoId) ?? null : null);
  const bairro = $derived(bairros.find((b) => b.bairroId === bairroId) ?? null);

  // a busca do responsável: os membros da congregação, em comunhão
  async function buscarResponsavel(t: string, sinal: AbortSignal): Promise<readonly PessoaAchada[]> {
    const r = await pedir<{ pessoas: readonly PessoaAchada[] }>(`/estrutura-igrejas/responsavel/${congregacaoId}${qs({ q: t })}`, { sinal });
    return r.ok ? r.dados.pessoas : [];
  }

  const pronto = $derived(bairroId !== null && dia !== null && /^\d{2}:\d{2}$/.test(hora) && responsavel !== null);
  // o site (r35Ponto: "no Jardim Canadá"; r37Ponto, ao mudar: "em Altamira")
  const siteTexto = $derived(`Ponto de culto ${editando ? "em" : "no"} ${bairro?.nome ?? "bairro"}${dia !== null && hora ? ` · ${DIAS_MIN[dia]}, às ${horaBr(hora)}` : ""}\nSem o endereço da casa.`);
  const outros = $derived(form ? form.pontos.filter((p) => p.id !== pontoId) : []);
  const etiqueta = $derived(editando ? `${form?.pontos.length ?? 0}` : `${outros.length} + o novo`);
  const quando = (p: FormPonto["pontos"][number]) => (p.dia !== null && p.hora ? `${DIAS[p.dia]}, ${horaBr(p.hora)}` : "sem dia marcado");
  const subPonto = (p: FormPonto["pontos"][number]) => [p.responsavel?.nome ?? "sem responsável", p.endereco].filter(Boolean).join(" · ");

  let enviando = $state(false);
  let falha = $state("");
  async function cadastrar() {
    if (!pronto || enviando) return;
    falha = "";
    enviando = true;
    const corpo = { ...(editando ? { pontoId } : {}), bairroId, dia, hora, responsavelMembroId: responsavel?.membroId, endereco };
    const r = await pedir(`/estrutura-igrejas/ponto/${congregacaoId}`, { metodo: "POST", corpo });
    enviando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    ponte().avisar(editando ? `Guardado. O site já mostra o ponto de culto no ${bairro?.nome ?? "bairro"}.` : `Cadastrado. O site já mostra o ponto de culto no ${bairro?.nome ?? "bairro"}, sem o endereço da casa.`, "sucesso");
    voltar();
  }

  // "Encerrar este ponto" (r37Ponto): a data "A partir de" é o primeiro dia sem o ponto; hoje, na hora; depois, marcado (a rotina das 7h encerra no dia)
  let desde = $state("");
  let encerrando = $state(false);
  let falhaEnc = $state("");
  let abrirEnc = $state(false);
  async function encerrar(data: string | null) {
    if (encerrando || !form || !atualDoForm) return;
    if (data !== null && !/^\d{4}-\d{2}-\d{2}$/.test(data)) { falhaEnc = "Escolha a data em que o ponto para."; return; }
    falhaEnc = "";
    encerrando = true;
    const r = await pedir<{ encerrado: boolean; encerraEm: string | null }>(`/estrutura-igrejas/ponto-encerrar/${congregacaoId}`, { metodo: "POST", corpo: { pontoId, desde: data } });
    encerrando = false;
    if (!r.ok) { falhaEnc = r.mensagem; avisarFalha(r); return; }
    const nome = atualDoForm.bairro ?? atualDoForm.nome;
    if (r.dados.encerrado) { ponte().avisar(`Encerrado. O ponto de culto de ${nome} saiu do site e da agenda.`, "sucesso"); voltar(); return; }
    ponte().avisar(r.dados.encerraEm ? `Marcado: o ponto de culto de ${nome} para em ${dataBr(r.dados.encerraEm)}.` : `Desmarcado: o ponto de culto de ${nome} continua.`, "sucesso");
    desde = "";
    tentativa += 1;
  }
</script>

{#snippet campos()}
  <div class="par">
    <CampoCaixa rotulo="Bairro*" para="ponto-bairro" icone="casas" nota={celular ? undefined : "da lista"}>
      <select id="ponto-bairro" value={bairroId ?? ""} onchange={(e) => (bairroId = e.currentTarget.value === "" ? null : Number(e.currentTarget.value))}>
        <option value="" disabled>Escolha na lista</option>
        {#each bairros as b (b.bairroId)}<option value={b.bairroId}>{b.nome}</option>{/each}
      </select>
    </CampoCaixa>
    <CampoCaixa rotulo="Dia e hora*" para="ponto-dia" icone="relogio">
      <select id="ponto-dia" class="dia" aria-label="Dia" value={dia ?? ""} onchange={(e) => (dia = e.currentTarget.value === "" ? null : Number(e.currentTarget.value))}>
        <option value="" disabled>Dia</option>
        {#each DIAS as d, i (i)}<option value={i}>{d}</option>{/each}
      </select>
      <input type="time" class="hora" aria-label="Hora" step="300" value={hora} oninput={(e) => (hora = e.currentTarget.value)} />
    </CampoCaixa>
  </div>
  <BuscaPessoa id="ponto-resp" rotulo="Responsável*" icone="pessoa" lista="Membros da congregação" vazio="Nenhum membro em comunhão da congregação com esse nome."
    escolhido={responsavel} buscar={buscarResponsavel} onescolher={(p) => (responsavel = p)} />
  <CampoCaixa rotulo="Endereço da casa" para="ponto-casa" icone="cadeado" nota="só a liderança vê">
    <input id="ponto-casa" type="text" maxlength="300" autocomplete="off" value={endereco} oninput={(e) => (endereco = e.currentTarget.value)} />
  </CampoCaixa>
{/snippet}

{#snippet antes()}
  {#if atualDoForm?.antes}<p class="nota">{atualDoForm.antes}</p>{/if}
{/snippet}

{#snippet encerramento(f: FormPonto)}
  <Cartao titulo="O ponto parou de acontecer?">
    <div class="pilha">
      <p class="texto">Encerrar tira o ponto do site e da agenda. Os membros que vão a ele continuam em {f.congregacao.nome}. Se ele virou congregação, quem cadastra é a Geral.</p>
      {#if atualDoForm?.encerraEm}
        <!-- PARA CONFERIR (fora do desenho): o ponto já marcado para parar -->
        <p class="marcado">Marcado: o ponto para em {dataBr(atualDoForm.encerraEm)} (sai do site e da agenda nesse dia).</p>
        <Botao tipo="linha" ocupado={encerrando} onclick={() => void encerrar(null)}>Desmarcar</Botao>
      {:else}
        <div class="enc">
          <CampoCaixa rotulo="A partir de" para="ponto-desde" icone="calendario">
            <input id="ponto-desde" type="date" min={f.hoje} value={desde} oninput={(e) => (desde = e.currentTarget.value)} />
          </CampoCaixa>
          <Botao tipo="perigo" ocupado={encerrando} onclick={() => void encerrar(desde)}>Encerrar este ponto</Botao>
        </div>
      {/if}
      {#if falhaEnc}<p class="falha" role="alert">{falhaEnc}</p>{/if}
    </div>
  </Cartao>
{/snippet}

{#snippet botao()}
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="ouro" icone="check" tam={celular ? "grande" : "normal"} largo ocupado={enviando} desligado={!pronto} onclick={() => void cadastrar()}>{editando ? "Guardar o ponto" : "Cadastrar o ponto"}</Botao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !form}
  <Estado tipo="carregando" linhas={4} />
{:else if !achou}
  <Estado tipo="vazio" texto="Este ponto de culto não está mais na lista." />
{:else}
  {@const f = form}
  {#snippet osPontos(f: FormPonto)}
    <!-- os pontos que a congregação já tem; no celular também, embaixo do botão (#163, portão do PR #190) -->
    <Cartao titulo={`Os pontos de ${f.congregacao.nome}`}>
      {#snippet direita()}<Etiq tom="azul">{etiqueta}</Etiq>{/snippet}
      {#if outros.length}
        <ul class="lista">
          {#each outros as p (p.id)}<Linha icone="casa" titulo={`${p.bairro ?? p.nome} · ${quando(p)}`} sub={subPonto(p)} alt={42} />{/each}
        </ul>
      {:else}<p class="dica">{editando ? "Só este ponto de culto." : "Este é o primeiro ponto de culto da congregação."}</p>{/if}
    </Cartao>
  {/snippet}
  <div class="ponto" class:celular>
    {#if celular}
      {@render campos()}
      {#if editando}{@render antes()}{/if}
      <SiteVista texto={siteTexto} corte=" · " />
      {@render botao()}
      {#if !editando}{@render osPontos(f)}{/if}
      {#if editando}
        {#if abrirEnc || atualDoForm?.encerraEm}{@render encerramento(f)}
        {:else}<div class="link-enc"><Mais onclick={() => (abrirEnc = true)}>Encerrar este ponto ›</Mais></div>{/if}
      {/if}
    {:else if editando}
      <Cabecalho titulo={`Mudar o ponto de culto de ${atualDoForm?.bairro ?? atualDoForm?.nome ?? ""}`}
        sub={`ligado a ${f.congregacao.nome}${atualDoForm?.desdeAno ? ` desde ${atualDoForm.desdeAno}` : ""} · ${dataBr(f.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar()}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="O ponto de culto">
          {#snippet direita()}<Etiq tom="ouro">mudando</Etiq>{/snippet}
          <div class="pilha">{@render campos()}{@render antes()}{@render botao()}</div>
        </Cartao>
        <div class="col">
          <SiteVista texto={siteTexto} corte=" · " />
          {@render encerramento(f)}
          <p class="nota">Muda: o dirigente e a secretaria de {f.congregacao.nome}, a área e a Geral. O site muda sozinho quando guarda.</p>
        </div>
      </div>
    {:else}
      <Cabecalho titulo="Ponto de culto novo" sub={`um culto no lar, ligado a ${f.congregacao.nome} · ${dataBr(f.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar()}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="O ponto de culto"><div class="pilha">{@render campos()}</div></Cartao>
        <div class="col">
          {@render osPontos(f)}
          <SiteVista texto={siteTexto} corte=" · " />
          {@render botao()}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .ponto { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  .dia { flex: 1.2 !important; }
  .hora { flex: 1 !important; }
  .lista { list-style: none; margin: 0; padding: 0; }
  .dica { margin: 0; font-size: 12.5px; color: var(--sv-suave); }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  .nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .texto { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .marcado { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-pend); }
  .enc { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; align-items: end; }
  .link-enc { display: flex; justify-content: center; }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
