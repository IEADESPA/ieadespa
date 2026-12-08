<!-- O PONTO DE CULTO NOVO (rodada 35, r35Ponto, aprovada; a congregação cadastra): o bairro da lista, o dia e a hora, o responsável e o endereço da
     casa (só a liderança vê); ao lado, os pontos da congregação, "como aparece no site" (sem o endereço da casa) e "Cadastrar o ponto". Com `pontoId`,
     a mesma tela muda um ponto que já existe (PARA CONFERIR: o desenho mostra o lápis na lista dos cultos, não a tela de mudar; aqui é o mesmo
     formulário com "Guardar o ponto"). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import Linha from "../partes/Linha.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import SiteVista from "../partes/SiteVista.svelte";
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
  let busca = $state("");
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
        responsavel = atual.responsavel; busca = atual.responsavel?.nome ?? "";
      }
    })();
    return () => ctl.abort();
  });
  const editando = $derived(pontoId !== null);
  const achou = $derived(!editando || !!form?.pontos.some((p) => p.id === pontoId));
  const bairro = $derived(bairros.find((b) => b.bairroId === bairroId) ?? null);

  // a busca do responsável: os membros da congregação, em comunhão (a partir de 2 letras, depois de uma pausa curta)
  let achados = $state<readonly PessoaAchada[]>([]);
  let buscando = $state(false);
  $effect(() => {
    const t = busca.trim();
    if (responsavel && t === responsavel.nome) { achados = []; return; }
    if (t.length < 2) { achados = []; return; }
    const ctl = new AbortController();
    const espera = setTimeout(() => {
      buscando = true;
      void (async () => {
        const r = await pedir<{ pessoas: readonly PessoaAchada[] }>(`/estrutura-igrejas/responsavel/${congregacaoId}${qs({ q: t })}`, { sinal: ctl.signal });
        if (ctl.signal.aborted) return;
        buscando = false;
        achados = r.ok ? r.dados.pessoas : [];
      })();
    }, 250);
    return () => { clearTimeout(espera); ctl.abort(); };
  });
  function digitar(t: string) {
    busca = t;
    if (responsavel && t !== responsavel.nome) responsavel = null;
  }
  function escolher(p: PessoaAchada) { responsavel = p; busca = p.nome; achados = []; }

  const pronto = $derived(bairroId !== null && dia !== null && /^\d{2}:\d{2}$/.test(hora) && responsavel !== null);
  const siteTexto = $derived(`Ponto de culto no ${bairro?.nome ?? "bairro"}${dia !== null && hora ? ` · ${DIAS_MIN[dia]}, às ${horaBr(hora)}` : ""}\nSem o endereço da casa.`);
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
  <div class="resp">
    <CampoCaixa rotulo="Responsável*" para="ponto-resp" icone="pessoa">
      <input id="ponto-resp" type="text" maxlength="80" autocomplete="off" placeholder="Digite o nome" role="combobox" aria-expanded={achados.length > 0}
        aria-controls="ponto-resp-lista" aria-autocomplete="list" value={busca} oninput={(e) => digitar(e.currentTarget.value)} />
    </CampoCaixa>
    {#if achados.length}
      <ul class="achados" id="ponto-resp-lista" role="listbox" aria-label="Membros da congregação">
        {#each achados as p (p.membroId)}<li role="option" aria-selected="false"><button type="button" onclick={() => escolher(p)}>{p.nome}</button></li>{/each}
      </ul>
    {:else if busca.trim().length >= 2 && !responsavel && !buscando}
      <p class="dica">Nenhum membro em comunhão da congregação com esse nome.</p>
    {/if}
  </div>
  <CampoCaixa rotulo="Endereço da casa" para="ponto-casa" icone="cadeado" nota="só a liderança vê">
    <input id="ponto-casa" type="text" maxlength="300" autocomplete="off" value={endereco} oninput={(e) => (endereco = e.currentTarget.value)} />
  </CampoCaixa>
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
  <div class="ponto" class:celular>
    {#if celular}
      {@render campos()}
      <SiteVista texto={siteTexto} corte=" · " />
      {@render botao()}
    {:else}
      <Cabecalho titulo={editando ? "Mudar o ponto de culto" : "Ponto de culto novo"} sub={`um culto no lar, ligado a ${f.congregacao.nome} · ${dataBr(f.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar()}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="O ponto de culto"><div class="pilha">{@render campos()}</div></Cartao>
        <div class="col">
          <Cartao titulo={`Os pontos de ${f.congregacao.nome}`}>
            {#snippet direita()}<Etiq tom="azul">{etiqueta}</Etiq>{/snippet}
            {#if outros.length}
              <ul class="lista">
                {#each outros as p (p.id)}<Linha icone="casa" titulo={`${p.bairro ?? p.nome} · ${quando(p)}`} sub={subPonto(p)} alt={42} />{/each}
              </ul>
            {:else}<p class="dica">{editando ? "Só este ponto de culto." : "Este é o primeiro ponto de culto da congregação."}</p>{/if}
          </Cartao>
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
  .resp { position: relative; display: flex; flex-direction: column; gap: 4px; }
  .achados { list-style: none; margin: 0; padding: 4px; border: 1px solid var(--sv-borda); border-radius: 10px; background: var(--sv-sup); box-shadow: 0 6px 18px rgba(10, 35, 66, .08); }
  .achados button { font: inherit; width: 100%; text-align: left; padding: 8px 10px; border: 0; border-radius: 8px; background: transparent; color: var(--sv-titulo); font-size: 13.5px; cursor: pointer; min-height: 40px; }
  .achados button:hover, .achados button:focus-visible { background: #FFF8E1; outline: none; }
  .lista { list-style: none; margin: 0; padding: 0; }
  .dica { margin: 0; font-size: 12.5px; color: var(--sv-suave); }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
