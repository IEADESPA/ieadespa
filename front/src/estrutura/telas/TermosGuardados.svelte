<!-- OS TERMOS GUARDADOS (rodada 35, r35-guardados, aprovada): os termos de posse de cada ano ficam guardados e se acham pelo nome, pelo ano e pela situação.
     Três jeitos de ver, pelo nível de quem vê (o servidor decide: GET /api/termos-posse/guardados):
      - a Geral (r35GuGeral): os números, a busca pelo nome, as pílulas do ano e da situação e a tabela de todos (Quem, Cargo, Onde, Ano, Situação, o PDF);
      - a área (r35GuArea): os números e a tabela por congregação e por ano, com a que fechou ("fechada em"); a linha abre os termos da congregação;
      - a congregação (r35GuLocal): "Por ano" e os termos do ano escolhido, com "guardados até"; a área abre uma congregação do mesmo jeito.
     O PDF (CPF e endereço) só para os quatro da r34 (a pessoa, quem a pôs no cargo, o Presidente e o Secretário Geral), depois do aceite; dos outros,
     "Só o QR" (a tela do termo). Pela regra dele de 11/12 (#163: toda função do notebook vai ao celular), o celular também tem os números e as
     pílulas da situação da Geral (e o ano em cada linha), e na área o 3º número, a linha da diretoria da área e a observação de cada congregação. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Linha from "../partes/Linha.svelte";
  import Mais from "../partes/Mais.svelte";
  import Numeros from "../partes/Numeros.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { dataBr, numero, plural } from "../../comum/formato";
  import { ir } from "../estado.svelte";
  import { baixarPdf } from "../termos";
  import { caminhoDosGuardados, linhaDaSituacao, nomeComNumero, type FiltroSituacao, type Guardados, type GuardadosGeral, type TermoGuardado } from "../guardados";

  interface Props { congregacaoId: number | null; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, celular, onnome }: Props = $props();

  // o pedido (a Geral filtra; a congregação escolhe o ano); a busca pelo nome vai ao servidor depois de uma pausa curta
  let ano = $state<number | null>(null);
  let situacao = $state<FiltroSituacao | null>(null);
  let busca = $state("");
  let q = $state("");
  let pagina = $state(1);
  let espera: ReturnType<typeof setTimeout> | undefined;
  function buscar(texto: string) {
    busca = texto;
    clearTimeout(espera);
    espera = setTimeout(() => { q = texto.trim(); pagina = 1; }, 300);
  }
  $effect(() => () => clearTimeout(espera));

  let dados = $state<Guardados | null>(null);
  // a Geral: as páginas já lidas, uma atrás da outra ("Ver mais")
  let lidas = $state<readonly TermoGuardado[]>([]);
  let erro = $state("");
  let tentativa = $state(0);
  let lendoMais = $state(false);
  // a troca de filtro ou de ano relê com a tela de pé (a busca não perde o foco); só a primeira leitura mostra o "carregando"
  let lendo = $state(false);
  $effect(() => {
    void tentativa;
    const caminho = caminhoDosGuardados({ ano, situacao, q, pagina, congregacaoId });
    const maisUma = pagina > 1;
    const ctl = new AbortController();
    erro = "";
    lendo = true;
    if (maisUma) lendoMais = true;
    void (async () => {
      const r = await pedir<Guardados>(caminho, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      lendoMais = false;
      lendo = false;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      const d = r.dados;
      if (d.vista === "geral") lidas = maisUma ? [...lidas, ...d.lista] : d.lista;
      dados = d;
      if (d.vista === "congregacao" && d.lugar && congregacaoId) onnome(d.lugar.nome);
    })();
    return () => ctl.abort();
  });

  const SITUACOES: readonly { valor: FiltroSituacao | null; rotulo: string }[] = [
    { valor: null, rotulo: "Todas as situações" }, { valor: "VALENDO", rotulo: "Valendo" }, { valor: "ENCERRADOS", rotulo: "Encerrados" },
    { valor: "NAO_ACEITOS", rotulo: "Não aceitos" }
  ];
  const escolherAno = (a: number | null) => { ano = a; pagina = 1; };
  const escolherSituacao = (s: FiltroSituacao | null) => { situacao = s; pagina = 1; };

  let baixando = $state<number | null>(null);
  let erroPdf = $state("");
  async function baixar(t: TermoGuardado) {
    if (baixando) return;
    baixando = t.termoId; erroPdf = "";
    erroPdf = await baixarPdf(t.termoId);
    baixando = null;
  }
  const abrirTermo = (t: TermoGuardado) => ir({ tela: "termo", termoId: t.termoId, de: "termos" });
  const abrirCongregacao = (id: number) => ir({ tela: "guardados", congregacaoId: id });
  const termos = (n: number) => `${numero(n)} ${plural(n, "termo", "termos")}`;
</script>

{#snippet acao(t: TermoGuardado, curto = false)}
  {#if t.pdf}<Mais onclick={() => void baixar(t)} rotulo={`Baixar o PDF do termo de ${t.pessoa}`}>{curto ? "PDF" : "Baixar PDF"}</Mais>
  {:else if t.qr && !curto}<Mais onclick={() => abrirTermo(t)} rotulo={`Abrir o termo de ${t.pessoa}`}>Só o QR</Mais>
  {:else if curto}<span class="cad" title="O PDF tem CPF e endereço"><Icone nome="cadeado" tam={15} traco={2} /></span>{/if}
{/snippet}

{#snippet pilsSituacao(rola: boolean)}
  <div class="pils" class:rola role="group" aria-label="A situação">
    {#each SITUACOES as s (s.rotulo)}
      <button type="button" class:on={situacao === s.valor} aria-pressed={situacao === s.valor} onclick={() => escolherSituacao(s.valor)}>{s.rotulo}</button>
    {/each}
  </div>
{/snippet}

<!-- ---------- a Geral (r35GuGeral) ---------- -->
{#snippet geral(d: GuardadosGeral)}
  {@const anos = d.anos}
  {#if celular}
    <Numeros itens={[{ n: d.numeros.doAno, rotulo: `termos de ${d.anoAtual}` }, { n: d.numeros.encerradosAnoPassado, rotulo: `de ${d.anoAtual - 1}, encerrados` },
      { n: d.numeros.naoAceitosAnoPassado, rotulo: `não aceitos em ${d.anoAtual - 1}` }]} />
    <label class="procurar"><Icone nome="busca" tam={15} traco={2} /><input type="search" placeholder="Buscar pelo nome" aria-label="Buscar pelo nome"
      autocomplete="off" maxlength={80} value={busca} oninput={(e) => buscar(e.currentTarget.value)} /></label>
    <div class="pils rola" role="group" aria-label="O ano">
      {#each anos as a (a)}<button type="button" class:on={ano === a} aria-pressed={ano === a} onclick={() => escolherAno(a)}>{a}</button>{/each}
      <button type="button" class:on={ano === null} aria-pressed={ano === null} onclick={() => escolherAno(null)}>Todos os anos</button>
    </div>
    {@render pilsSituacao(true)}
    {#if erroPdf}<p class="erro" role="alert">{erroPdf}</p>{/if}
    <Cartao pad="justo">
      {#if lidas.length}
        <ul class="lista">
          {#each lidas as t (t.termoId)}
            <Linha titulo={`${t.pessoa} · ${t.rotulo}`} sub={`${t.onde} · ${t.ano} · ${t.situacao.texto}`} alt={48}>
              {#snippet direita()}{@render acao(t, true)}{/snippet}
            </Linha>
          {/each}
        </ul>
        {#if lidas.length < d.total}<button type="button" class="link mais" disabled={lendoMais} onclick={() => (pagina += 1)}>Ver mais ({numero(d.total - lidas.length)}) ›</button>{/if}
      {:else}<p class="vazio">Nenhum termo com essa busca.</p>{/if}
    </Cartao>
    <p class="nota">Guardados por {d.guardaAnos} anos depois do fim do mandato.</p>
  {:else}
    <Cabecalho titulo="Os termos guardados" sub={`todos os anos, de todo mundo que trabalha e usa o sistema · ${dataBr(d.hoje)}`} />
    <div class="nums">
      <div><strong>{numero(d.numeros.doAno)}</strong><small>termos de {d.anoAtual}</small></div>
      <div><strong>{numero(d.numeros.encerradosAnoPassado)}</strong><small>termos de {d.anoAtual - 1}, encerrados</small></div>
      <div><strong>{numero(d.numeros.naoAceitosAnoPassado)}</strong><small>não aceitos em {d.anoAtual - 1}</small></div>
      <div><strong>{d.guardaAnos} anos</strong><small>guardados depois do fim</small></div>
    </div>
    <div class="filtros">
      <label class="procurar largo"><Icone nome="busca" tam={15} traco={2} /><input type="search" placeholder="Buscar pelo nome" aria-label="Buscar pelo nome"
        autocomplete="off" maxlength={80} value={busca} oninput={(e) => buscar(e.currentTarget.value)} /></label>
      <div class="pils" role="group" aria-label="O ano">
        <button type="button" class:on={ano === null} aria-pressed={ano === null} onclick={() => escolherAno(null)}>Todos os anos</button>
        {#each anos as a (a)}<button type="button" class:on={ano === a} aria-pressed={ano === a} onclick={() => escolherAno(a)}>{a}</button>{/each}
      </div>
      {@render pilsSituacao(false)}
    </div>
    {#if erroPdf}<p class="erro" role="alert">{erroPdf}</p>{/if}
    <div class="tab geral">
      <div class="cab"><span>Quem</span><span>Cargo</span><span>Onde</span><span>Ano</span><span>Situação</span><span></span></div>
      {#each lidas as t (t.termoId)}
        <div class="lin">
          <strong>{t.pessoa}</strong><span>{t.rotulo}</span><span>{t.onde}</span><span>{t.ano}</span>
          <span class="etq"><Etiq tom={t.situacao.tom}>{t.etiqueta}</Etiq></span>
          <span class="fim">{@render acao(t)}</span>
        </div>
      {:else}
        <p class="vazio">Nenhum termo com esse filtro.</p>
      {/each}
    </div>
    {#if lidas.length < d.total}<button type="button" class="link mais" disabled={lendoMais} onclick={() => (pagina += 1)}>Ver mais {numero(Math.min(d.porPagina, d.total - lidas.length))} ›</button>{/if}
    <p class="nota">Mostra {numero(lidas.length)} de {numero(d.total)}. O termo encerrado continua conferível pelo QR, que mostra “encerrado em” com a data. Depois dos
      {d.guardaAnos} anos, o termo se apaga, e fica só o registro de que existiu.</p>
  {/if}
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  {@const d = dados}
  <div class="guardados" class:celular class:lendo aria-busy={lendo}>
    {#if d.vista === "geral"}
      {@render geral(d)}

    <!-- ---------- a área (r35GuArea) ---------- -->
    {:else if d.vista === "area"}
      {@const [anoPassado, anoAtual] = d.anos}
      {@const fechadas = d.congregacoes.filter((c) => c.fechadaEm)}
      {@const deHoje = d.congregacoes.filter((c) => !c.fechadaEm && !c.obs.startsWith("hoje "))}
      {#if celular}
        <Numeros itens={[{ n: d.numeros.doAno, rotulo: `de ${anoAtual}` }, { n: d.numeros.doAnoPassado, rotulo: `de ${anoPassado}` },
          { n: d.numeros.meus, rotulo: "que você pôs no cargo" }]} />
        <Cartao pad="justo">
          <ul class="lista">
            {#each d.diretorias as a (a.areaId)}
              <Linha titulo="Diretoria da área" sub={`${anoPassado}: ${a.porAno[anoPassado] ?? 0} · ${anoAtual}: ${a.porAno[anoAtual] ?? 0}${a.obs ? ` · ${a.obs}` : ""}`} alt={48} />
            {/each}
            {#each d.congregacoes as c (c.id)}
              <Linha titulo={nomeComNumero(c.nome, c.numero)} sub={`${anoPassado}: ${c.porAno[anoPassado] ?? 0} · ${anoAtual}: ${c.porAno[anoAtual] ?? 0}${c.obs ? ` · ${c.obs}` : ""}`} alt={48}
                rotulo={`Abrir os termos de ${c.nome}`} onabrir={() => abrirCongregacao(c.id)}>
                {#snippet direita()}<span class="seta" aria-hidden="true">›</span>{/snippet}
              </Linha>
            {/each}
          </ul>
        </Cartao>
        <p class="nota">O PDF só de quem você pôs no cargo; dos outros, a situação e o QR.</p>
      {:else}
        <Cabecalho titulo={`Os termos guardados da ${d.nome}`} sub={`por congregação e por ano · ${dataBr(d.hoje)}`} />
        <div class="nums">
          <div><strong>{numero(d.numeros.doAno)}</strong><small>termos de {anoAtual} na área</small></div>
          <div><strong>{numero(d.numeros.doAnoPassado)}</strong><small>termos de {anoPassado}</small></div>
          <div><strong>{numero(d.numeros.meus)}</strong><small>que você pôs no cargo</small></div>
        </div>
        <div class="tab area">
          <div class="cab"><span>Congregação</span><span>Termos {anoPassado}</span><span>Termos {anoAtual}</span><span>Observação</span></div>
          {#each d.diretorias as a (a.areaId)}
            <div class="lin"><strong>Diretoria da área</strong><span>{a.porAno[anoPassado] ?? 0}</span><span>{a.porAno[anoAtual] ?? 0}</span><span>{a.obs}</span></div>
          {/each}
          {#each d.congregacoes as c (c.id)}
            <div class="lin">
              <button type="button" class="link nome" onclick={() => abrirCongregacao(c.id)}>{nomeComNumero(c.nome, c.numero)}</button>
              <span>{c.porAno[anoPassado] ?? 0}</span><span>{c.porAno[anoAtual] ?? 0}</span><span>{c.obs}</span>
            </div>
          {/each}
        </div>
        <p class="nota">Mostra as {numero(deHoje.length)} de hoje{#if fechadas.length}, com {fechadas.map((c) => c.nome).join(", ")}, {plural(fechadas.length, "fechada", "fechadas")}{/if}.
          O PDF você baixa só de quem pôs no cargo; dos outros, vê a situação e a página do QR.</p>
      {/if}

    <!-- ---------- a congregação (r35GuLocal) ---------- -->
    {:else if !d.lugar}
      <Estado tipo="vazio" texto="Nenhuma congregação no seu alcance." />
    {:else}
      {@const lugar = d.lugar}
      {@const soQr = d.lista.some((t) => t.qr && !t.pdf)}
      {#snippet listaDoAno(alt: number, cel: boolean)}
        {#if d.lista.length}
          <ul class="lista">
            {#each d.lista as t (t.termoId)}
              <Linha icone="doc" tom={t.situacao.chave === "NAO_ACEITO" ? "verm" : "verde"} titulo={`${t.pessoa} · ${t.rotulo}`} sub={linhaDaSituacao(t.situacao)} {alt}
                rotulo={cel && t.qr ? `Abrir o termo de ${t.pessoa}` : undefined} onabrir={cel && t.qr ? () => abrirTermo(t) : undefined}>
                {#snippet direita()}{#if !cel}{@render acao(t)}{/if}{/snippet}
              </Linha>
            {/each}
          </ul>
        {:else}<p class="vazio">Nenhum termo de {d.ano} ainda: o termo nasce quando alguém é posto num cargo.</p>{/if}
      {/snippet}
      {#if celular}
        {#if d.porAno.length}<Numeros itens={d.porAno.slice(0, 3).map((x) => ({ n: x.total, rotulo: `termos de ${x.ano}` }))} />{/if}
        {#if d.porAno.length > 1}
          <div class="pils rola" role="group" aria-label="O ano">
            {#each d.porAno as x (x.ano)}<button type="button" class:on={d.ano === x.ano} aria-pressed={d.ano === x.ano} onclick={() => escolherAno(x.ano)}>{x.ano}</button>{/each}
          </div>
        {/if}
        <Cartao titulo={`${d.ano} em ${lugar.nome}`}>{@render listaDoAno(44, true)}</Cartao>
        {#if lugar.fechadaEm}<p class="nota">{lugar.nome} fechou em {dataBr(lugar.fechadaEm)}.</p>{/if}
      {:else}
        <Cabecalho titulo={`Os termos de posse de ${lugar.nome}`}
          sub={`de cada ano · o PDF de quem você pôs no cargo${lugar.fechadaEm ? ` · fechada em ${dataBr(lugar.fechadaEm)}` : ""} · ${dataBr(d.hoje)}`} />
        {#if erroPdf}<p class="erro" role="alert">{erroPdf}</p>{/if}
        <div class="dois">
          <Cartao titulo="Por ano">
            {#if d.porAno.length}
              <ul class="lista">
                {#each d.porAno as x (x.ano)}
                  <Linha num={String(x.ano)} tom={x.ano === d.ano ? "ouro" : "verde"} sel={x.ano === d.ano} titulo={termos(x.total)} sub={x.resumo} alt={50}
                    rotulo={`Ver os termos de ${x.ano}`} onabrir={() => escolherAno(x.ano)} />
                {/each}
              </ul>
            {:else}<p class="vazio">Nenhum termo guardado ainda.</p>{/if}
          </Cartao>
          <div class="col">
            <Cartao titulo={d.encerrado ? `${d.ano}, encerrados` : String(d.ano)}>
              {#snippet direita()}{#if d.guardadoAte}<Etiq tom="azul">guardados até {d.guardadoAte}</Etiq>{/if}{/snippet}
              {@render listaDoAno(46, false)}
            </Cartao>
            {#if soQr}
              <p class="nota">“Só o QR”: o termo foi dado por outra pessoa. Você vê a situação e o QR; o PDF baixam a própria pessoa, quem a pôs no cargo, o Presidente
                e o Secretário Geral.</p>
            {/if}
          </div>
        </div>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .guardados { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .lendo { opacity: .65; transition: opacity .15s; }
  /* os números (r29Nums, no computador) */
  .nums { display: flex; gap: 10px; }
  .nums div { flex: 1; min-width: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 10px 14px; line-height: 1.25; display: flex; flex-direction: column; }
  .nums strong { font-size: 24px; color: var(--sv-titulo); white-space: nowrap; }
  .nums small { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* a busca (r17Campo com a lupa) e as pílulas (r32Pils) */
  .filtros { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .procurar { min-width: 0; height: 38px; border: 1px solid var(--sv-campo-borda); border-radius: 9px; background: var(--sv-campo); display: flex; align-items: center; gap: 8px; padding: 0 11px; color: var(--sv-suave); }
  .procurar.largo { width: 300px; flex: none; }
  .procurar input { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; font-size: 13.5px; color: var(--sv-texto); outline: none; height: 100%; }
  .celular .procurar input { font-size: 16px; }
  .procurar:focus-within { outline: 3px solid #FFB800; outline-offset: 1px; }
  .pils { display: flex; gap: 6px; flex: none; }
  .pils.rola { overflow-x: auto; scrollbar-width: none; }
  .pils.rola::-webkit-scrollbar { display: none; }
  .pils button { font: inherit; flex: none; height: 28px; padding: 0 10px; border-radius: 14px; border: 1px solid var(--sv-borda); background: transparent; color: var(--sv-texto); font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }
  .pils button.on { background: var(--sv-escolha); color: var(--sv-escolha-texto); border-color: var(--sv-escolha); }
  .celular .pils button { height: 32px; }
  /* a tabela (r16aTab) */
  .tab { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; }
  .cab, .lin { display: grid; gap: 10px; padding: 0 16px; align-items: center; }
  .geral .cab, .geral .lin { grid-template-columns: minmax(0, 1fr) minmax(0, .95fr) minmax(0, .85fr) 46px minmax(0, 1.6fr) 90px; }
  .area .cab, .area .lin { grid-template-columns: minmax(0, 1.4fr) 110px 110px minmax(0, 1.3fr); }
  .cab { height: 38px; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  .lin { min-height: 46px; border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-texto); }
  .area .lin { min-height: 44px; }
  .lin > * { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lin strong { font-weight: 600; color: var(--sv-titulo); }
  .etq { display: flex; }
  .fim { display: flex; justify-content: flex-start; }
  .link { font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 4px 0; text-align: left; }
  .link.nome { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); }
  .link.nome:hover { color: var(--sv-link); text-decoration: underline; }
  .mais { align-self: flex-start; padding: 6px 0 2px; }
  .mais:disabled { opacity: .5; cursor: default; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .lista { list-style: none; margin: 0; padding: 0; }
  .seta { font-size: 18px; font-weight: 700; color: var(--sv-link); }
  .cad { color: var(--sv-suave); display: flex; }
  .nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .erro { margin: 0; font-size: 12.5px; font-weight: 600; color: var(--sv-atr); }
  .vazio { font-size: 13px; color: var(--sv-suave); padding: 14px 16px; margin: 0; }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
