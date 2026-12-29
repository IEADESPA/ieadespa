<!-- OS CULTOS E PONTOS DE UMA IGREJA (rodada 34, r34-cultos, aprovada: Vila Nova e a Sede). À esquerda, a agenda padrão que a Geral mandou, só com
     os cultos desta igreja (a congregação não mexe: pede mudança), e os domingos do mês; à direita, os cultos que ela acrescentou (entram na hora), os
     pontos de culto, como o site mostra e o "Está tudo certo" (a cada 6 meses). No celular, a mesma ordem numa coluna só.
     A congregação vem da rota; sem ela, a da pessoa (a Geral escolhe no seletor, como na ficha; no celular, no "Vendo:" da ficha, #163). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Linha from "../partes/Linha.svelte";
  import Mais from "../partes/Mais.svelte";
  import Lapis from "../partes/Lapis.svelte";
  import SiteVista from "../partes/SiteVista.svelte";
  import Vendo from "../partes/Vendo.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { ir, inicio } from "../estado.svelte";
  import { DIAS, DIAS_MIN, horaBr, dataBr, type CultosCongregacao, type CultoDaIgreja } from "../agenda";

  interface Props { congregacaoId: number | null; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, celular, onnome }: Props = $props();

  const outras = $derived(inicio.dados && inicio.dados.nivel !== "area" ? inicio.dados.congregacoes : []);
  const alvo = $derived(congregacaoId ?? inicio.dados?.congregacoes[0]?.id ?? null);

  let dados = $state<CultosCongregacao | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let todosOsPontos = $state(false);
  let conferindo = $state(false);
  $effect(() => {
    const id = alvo;
    void tentativa;
    if (!id) return;
    const ctl = new AbortController();
    dados = null; erro = "";
    void (async () => {
      const r = await pedir<CultosCongregacao>(`/estrutura-agenda/congregacao/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { dados = r.dados; onnome(r.dados.congregacao.nome); }
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  const minusculaSeCulto = (n: string) => (/^Culto /.test(n) ? `c${n.slice(1)}` : n);
  const artigo = (n: string) => (/^(Escola|Santa|Ceia|Reunião|Consagração|Vigília)\b/.test(n) ? "A" : "O");
  const juntar = (l: string[]) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l.at(-1)}`);
  // "Os 2 cultos que são só da Sede (quarta e sábado) não aparecem aqui." / "O culto de oração de terça é só das congregações e não aparece aqui."
  const notaFora = $derived.by(() => {
    if (!dados || !dados.fora.length) return "";
    const de = dados.congregacao.ehSede ? "das congregações" : "da Sede";
    if (dados.fora.length === 1) {
      const f = dados.fora[0]!;
      return `${artigo(f.nome)} ${minusculaSeCulto(f.nome)} de ${DIAS_MIN[f.dia]} é só ${de} e não aparece aqui.`;
    }
    return `Os ${dados.fora.length} cultos que são só ${de} (${juntar([...new Set(dados.fora.map((f) => DIAS_MIN[f.dia] ?? ""))])}) não aparecem aqui.`;
  });
  const subDoCulto = (c: CultoDaIgreja): string => {
    if (c.naoFaz) return "não se faz aqui · aceito pela Geral";
    if (c.mudou) return `mudança aceita pela Geral · era ${c.eraDia !== c.dia ? `${DIAS_MIN[c.eraDia]}, ` : ""}${horaBr(c.eraHora)}`;
    if (c.recusa) return `pedido recusado: ${c.recusa.motivo}`;
    if (c.porDomingo) return celular ? "o tipo, abaixo" : "o tipo de cada domingo está abaixo";
    // no celular, a etiqueta "Congreg." ou "Sede" já diz; com o pedido esperando, a etiqueta é a do pedido, e quem diz é esta linha (#204)
    if ((!celular || c.pedido) && c.paraQuem === "CONG") return "só das congregações";
    if ((!celular || c.pedido) && c.paraQuem === "SEDE") return "só da Sede";
    return "";
  };
  const horaDoDomingo = $derived(dados?.mes.domingos[0] ? horaBr(dados.mes.domingos[0].hora) : "");
  const pontosVistos = $derived(dados ? (celular && !todosOsPontos ? dados.pontos.slice(0, 2) : dados.pontos) : []);
  const quandoPonto = (dia: number | null, hora: string | null) => [dia === null ? "" : DIAS[dia], horaBr(hora)].filter(Boolean).join(", ");

  const pedirMudanca = (c: CultoDaIgreja) => { if (dados) ir({ tela: "pedirMudanca", congregacaoId: dados.congregacao.id, chave: c.chave }); };
  const acrescentar = (id: number | null) => { if (dados) ir({ tela: "acrescentar", congregacaoId: dados.congregacao.id, acrescentadoId: id }); };
  const trocar = (id: number) => ir({ tela: "cultos", congregacaoId: id }, true);
  const ponto = (id: number | null) => { if (dados) ir({ tela: "ponto", congregacaoId: dados.congregacao.id, pontoId: id }); };

  async function conferir() {
    if (!dados || conferindo) return;
    conferindo = true;
    const r = await pedir<{ conferidoEm: string }>(`/estrutura-agenda/conferir/${dados.congregacao.id}`, { metodo: "POST" });
    conferindo = false;
    if (!r.ok) { avisarFalha(r); return; }
    dados = { ...dados, congregacao: { ...dados.congregacao, conferidoEm: r.dados.conferidoEm } };
    ponte().avisar(`Pronto: os cultos e os pontos ${dados.congregacao.ehSede ? "da Sede" : `de ${dados.congregacao.nome}`} estão conferidos.`, "sucesso");
  }
</script>

{#if !alvo}
  <Estado tipo="vazio" texto="Nenhuma congregação no seu alcance." />
{:else if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={5} />
{:else}
  {@const c = dados.congregacao}
  {@const d = dados}
  {#snippet padrao()}
    <Cartao titulo="Agenda padrão da Geral">
      {#snippet direita()}{#if celular}<span class="trava" title="Não se mexe aqui"><Icone nome="cadeado" tam={15} traco={2} /></span>{:else}<Etiq tom="azul">não se mexe aqui</Etiq>{/if}{/snippet}
      {#if !d.temAgenda}
        <p class="vazio">A Secretaria Geral ainda não mandou a agenda padrão.</p>
      {:else}
        <ul class="lista">
          {#each d.padrao as x (x.chave)}
            <Linha icone="relogio" alt={celular ? 34 : 42} titulo={celular ? `${DIAS[x.dia]}, ${horaBr(x.hora)}` : `${DIAS[x.dia]}, ${horaBr(x.hora)} · ${x.nome}`}
              sub={celular ? [x.nome, subDoCulto(x)].filter(Boolean).join(" · ") : subDoCulto(x)}
              onabrir={celular && !x.pedido ? () => pedirMudanca(x) : undefined} rotulo={`Pedir mudança: ${DIAS[x.dia]}, ${horaBr(x.hora)}, ${x.nome}`}>
              {#snippet direita()}
                {#if x.pedido}<Etiq tom="ouro">{celular ? x.pedido.etiqueta : `${x.pedido.etiqueta} · esperando a Geral`}</Etiq>
                {:else if celular}
                  {#if x.paraQuem === "TODAS"}<span class="trava" aria-hidden="true"><Icone nome="cadeado" tam={15} traco={2} /></span>
                  {:else if x.paraQuem === "SEDE"}<Etiq tom="roxo">Sede</Etiq>{:else}<Etiq tom="verde">Congreg.</Etiq>{/if}
                {:else}<Mais onclick={() => pedirMudanca(x)} rotulo={`Pedir mudança: ${DIAS[x.dia]}, ${horaBr(x.hora)}, ${x.nome}`}>Pedir mudança</Mais>{/if}
              {/snippet}
            </Linha>
          {/each}
        </ul>
        {#if notaFora}<p class="nota">{notaFora}</p>{/if}
      {/if}
    </Cartao>
  {/snippet}
  {#snippet domingos()}
    {#if d.temAgenda && d.mes.domingos.length}
      <Cartao titulo={celular ? `Os domingos de ${d.mes.curto} · ${horaDoDomingo}` : `Os domingos de ${d.mes.curto} · culto das ${horaDoDomingo}`}>
        {#snippet direita()}<Etiq tom="azul">veio da Geral</Etiq>{/snippet}
        <ul class="doms">
          {#each d.mes.domingos as x (x.data)}
            <li class:alt={x.alternativo}><strong>{celular ? x.data.slice(8, 10) : dataBr(x.data, true)}</strong><span>{x.nome}</span></li>
          {/each}
        </ul>
        <!-- PARA CONFERIR (fora do desenho): o caminho para "Os domingos de Vila Nova" (r36AgLocal), com o fim de semana da ceia geral -->
        <div class="rodape"><Mais onclick={() => ir({ tela: "domingosLocal", congregacaoId: c.id })}>{d.fds || d.ceiaAvulsa ? "Os próximos domingos e a ceia geral ›" : "Os próximos domingos ›"}</Mais></div>
      </Cartao>
    {/if}
  {/snippet}
  {#snippet acrescentados()}
    <Cartao titulo={`Acrescentados ${c.ehSede ? "pela Sede" : `por ${c.nome}`}`}>
      {#snippet direita()}<Mais onclick={() => acrescentar(null)}>{celular ? "+ Acrescentar" : "+ Acrescentar culto"}</Mais>{/snippet}
      {#if !d.acrescentados.length}<p class="vazio">Nenhum culto acrescentado. Os acrescentados entram na hora, sem esperar a Geral.</p>
      {:else}
        <ul class="lista">
          {#each d.acrescentados as x (x.id)}
            <Linha icone="relogio" alt={celular ? 34 : 44} titulo={celular ? `${DIAS[x.dia]}, ${horaBr(x.hora)}` : `${DIAS[x.dia]}, ${horaBr(x.hora)} · ${x.nome} · ${x.repeteTexto}`}
              sub={celular ? `${x.nome} · ${x.repeteTexto}` : x.criadoEm ? `acrescentado em ${dataBr(x.criadoEm)}` : ""}
              onabrir={celular ? () => acrescentar(x.id) : undefined} rotulo={`Mudar: ${DIAS[x.dia]}, ${horaBr(x.hora)}, ${x.nome}`}>
              {#snippet direita()}{#if !celular}<Lapis rotulo={`Mudar: ${DIAS[x.dia]}, ${horaBr(x.hora)}, ${x.nome}`} onclick={() => acrescentar(x.id)} />{/if}{/snippet}
            </Linha>
          {/each}
        </ul>
      {/if}
    </Cartao>
  {/snippet}
  {#snippet pontos()}
    <Cartao titulo={celular ? `Pontos de culto · ${d.pontos.length}` : "Pontos de culto"}>
      {#snippet direita()}
        {#if celular && d.pontos.length > 2 && !todosOsPontos}<Mais onclick={() => (todosOsPontos = true)}>{`Ver os ${d.pontos.length} ›`}</Mais>
        {:else}<Mais onclick={() => ponto(null)}>+ Novo ponto</Mais>{/if}
      {/snippet}
      {#if !d.pontos.length}<p class="vazio">Nenhum ponto de culto.</p>
      {:else}
        <ul class="lista">
          {#each pontosVistos as x (x.id)}
            <Linha icone="casa" alt={celular ? 34 : 42} titulo={[x.bairro ?? x.nome, quandoPonto(x.dia, x.hora)].filter(Boolean).join(" · ")}
              sub={[x.responsavel?.nome, x.endereco].filter(Boolean).join(" · ")}
              onabrir={celular ? () => ponto(x.id) : undefined} rotulo={`Mudar o ponto: ${x.bairro ?? x.nome}`}>
              {#snippet direita()}{#if !celular}<Lapis rotulo={`Mudar o ponto: ${x.bairro ?? x.nome}`} onclick={() => ponto(x.id)} />{/if}{/snippet}
            </Linha>
          {/each}
        </ul>
      {/if}
    </Cartao>
  {/snippet}

  <div class="cultos" class:celular>
    {#if celular}
      <!-- #163: a troca de congregação do notebook, no "Vendo:" da ficha -->
      {#if outras.length > 1}<div class="vendo-cel"><Vendo nome={c.nome} valor={alvo} opcoes={outras} compacto onescolher={trocar} /></div>{/if}
      {@render padrao()}
      {@render domingos()}
      {@render acrescentados()}
      {@render pontos()}
      {#if d.site && c.site}<SiteVista endereco={c.site} texto={d.site} />{/if}
      <Botao tipo="ouro" icone="check" tam="grande" largo ocupado={conferindo} onclick={() => void conferir()}>Está tudo certo</Botao>
      <p class="conf">{c.conferidoEm ? `Conferido pela última vez em ${dataBr(c.conferidoEm)}` : "Ainda não conferido"}</p>
    {:else}
      <Cabecalho titulo={`Cultos e pontos de culto ${c.ehSede ? "da Sede" : `de ${c.nome}`}`}
        sub={`a agenda padrão vem da Geral, só com os cultos ${c.ehSede ? "da Sede" : "das congregações"} · ${dataBr(d.hoje)}`}>
        {#snippet acoes()}
          {#if outras.length > 1}
            <!-- PARA CONFERIR (fora do desenho): a Geral troca de congregação por aqui, como na ficha -->
            <label class="trocar"><span>Congregação</span>
              <select value={alvo} onchange={(e) => trocar(Number(e.currentTarget.value))}>
                {#each outras as o (o.id)}<option value={o.id}>{o.numero ? `${o.numero} · ` : ""}{o.nome}</option>{/each}
              </select>
            </label>
          {/if}
        {/snippet}
      </Cabecalho>
      <div class="dois">
        <div class="col">{@render padrao()}{@render domingos()}</div>
        <div class="col">
          {@render acrescentados()}
          {@render pontos()}
          {#if d.site && c.site}<SiteVista endereco={c.site} texto={d.site} />{/if}
          <div class="conferir">
            <span>{c.conferidoEm ? `Conferido pela última vez em ${dataBr(c.conferidoEm)}` : "Ainda não conferido"}</span>
            <Botao tipo="ouro" icone="check" ocupado={conferindo} onclick={() => void conferir()}>Está tudo certo</Botao>
          </div>
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .cultos { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .vazio { margin: 0; font-size: 13px; color: var(--sv-suave); }
  .trava { width: 30px; height: 30px; border-radius: 8px; flex: none; background: var(--sv-fundo); color: var(--sv-suave); display: flex; align-items: center; justify-content: center; }
  .doms { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; column-gap: 16px; }
  .doms li { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 6px 0; }
  .celular .doms li { padding: 5px 0; }
  .doms li:nth-child(n + 3) { border-top: 1px solid var(--sv-linha); }
  .doms strong { flex: none; font-size: 13px; color: #15803D; }
  .doms span { min-width: 0; font-size: 13px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .doms li.alt strong { color: #8A5A00; }
  .rodape { display: flex; justify-content: flex-end; margin-top: -4px; }
  .conferir { display: flex; align-items: center; gap: 10px; }
  .conferir span { flex: 1; font-size: 12.5px; color: var(--sv-suave); }
  .conf { margin: -4px 0 0; text-align: center; font-size: 12px; color: var(--sv-suave); }
  .vendo-cel { display: flex; }
  .trocar { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--sv-suave); }
  .trocar select { font: inherit; font-size: 14px; height: 40px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); padding: 0 10px; max-width: 260px; }
  .trocar select:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
