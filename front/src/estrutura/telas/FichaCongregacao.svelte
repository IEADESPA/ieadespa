<!-- A FICHA DA CONGREGAÇÃO (rodada 32, r32-ficha, aprovada sem mudança): o número de abertura, a área, quando abriu e quando conferiu os dados; as
     abas (Resumo, Diretoria, Cultos e pontos de culto, Endereço e site, Histórico); no Resumo, a diretoria do ano com o
     vago, os cultos, os pontos de culto, o endereço e o contato, e as pessoas. No celular: a diretoria e a lista curta (cultos, pontos, pessoas).
     A congregação vem da rota; sem ela, a da pessoa (local) ou a primeira do alcance (a Geral escolhe no seletor).
     F10b (r32-ficha e r35-mudar): a Geral tem os dois botões só dela, "Mudar de área" e "Fechar ou juntar"; a congregação que recebeu os membros de outra
     que fechou vê o aviso "chegaram de …" no resumo, com "Ver quem chegou" (r35MuLocal). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Opcoes from "../../comum/Opcoes.svelte";
  import EmConstrucao from "../../comum/EmConstrucao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import CartaoDiretoria from "../partes/CartaoDiretoria.svelte";
  import TrocaDaArea from "../partes/TrocaDaArea.svelte";
  import AvisoChegaram from "../partes/AvisoChegaram.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Mais from "../partes/Mais.svelte";
  import EnderecoESite from "./EnderecoESite.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ir, inicio, type AbaFicha } from "../estado.svelte";
  import type { FichaCongregacao, LinhaDiretoria } from "../tipos";
  import { DIAS_MIN } from "../agenda";

  interface Props { congregacaoId: number | null; aba: AbaFicha; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, aba, celular, onnome }: Props = $props();

  const geral = $derived(inicio.dados?.nivel === "geral");
  // r37FichaCab: a área e a Geral escolhem a congregação no "Vendo: X ▾" (a área, as dela); a congregação não tem a escolha
  const outras = $derived(inicio.dados && inicio.dados.nivel !== "local" ? inicio.dados.congregacoes : []);
  const alvo = $derived(congregacaoId ?? inicio.dados?.congregacoes[0]?.id ?? null);

  let ficha = $state<FichaCongregacao | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    const id = alvo;
    void tentativa;
    if (!id) return;
    const ctl = new AbortController();
    ficha = null; erro = "";
    void (async () => {
      const r = await pedir<FichaCongregacao>(`/estrutura/congregacoes/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { ficha = r.dados; onnome(r.dados.congregacao.nome); }
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  const dataBr = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
  const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const horaBr = (h: string | null) => (h ? h.replace(/^0/, "").replace(":00", "h").replace(":", "h") : "");
  const quando = (dia: number | null, hora: string | null) => [dia === null ? "" : DIAS[dia], horaBr(hora)].filter(Boolean).join(", ");
  const n = (v: number) => v.toLocaleString("pt-BR");

  const titulo = $derived(ficha ? `${ficha.congregacao.nome}${ficha.congregacao.numero ? ` · congregação nº ${ficha.congregacao.numero}` : ""}` : "Ficha da congregação");
  const linhaSub = $derived.by(() => {
    if (!ficha) return "";
    const c = ficha.congregacao;
    const partes = [c.area?.nome ?? "sem área",
      c.abertaEm ? `aberta em ${dataBr(c.abertaEm)}` : c.fundacaoAno ? `aberta em ${c.fundacaoAno}` : "",
      c.conferidoEm ? `dados conferidos em ${dataBr(c.conferidoEm)}` : "dados ainda não conferidos"];
    if (geral) partes.push("você vê tudo, como a Geral");
    return partes.filter(Boolean).join(" · ");
  });
  const subCelular = $derived(ficha ? [ficha.congregacao.area?.nome ?? "sem área", ficha.congregacao.conferidoEm ? `conferida em ${dataBr(ficha.congregacao.conferidoEm)}` : "dados sem conferir"].join(" · ") : "");
  const abas: { chave: AbaFicha; rotulo: string }[] = [
    { chave: "resumo", rotulo: "Resumo" }, { chave: "diretoria", rotulo: "Diretoria" }, { chave: "cultos", rotulo: "Cultos e pontos de culto" },
    { chave: "endereco", rotulo: "Endereço e site" }, { chave: "historico", rotulo: "Histórico" }
  ];
  // #163 (o notebook é o padrão, 11/12/2026): o celular tem as mesmas 5 partes; o Histórico, como no notebook
  const abasCelular: { valor: AbaFicha; rotulo: string }[] = [{ valor: "resumo", rotulo: "Resumo" }, { valor: "diretoria", rotulo: "Diretoria" }, { valor: "cultos", rotulo: "Cultos" },
    { valor: "endereco", rotulo: "Endereço" }, { valor: "historico", rotulo: "Histórico" }];
  // "Ver no site": a congregação e a área sempre; a Geral, na aba do endereço (r37; nas outras, as ações dela, da r32). O mesmo no celular (#163).
  const verSite = $derived(!!ficha?.congregacao.site && (!geral || aba === "endereco"));
  // "Cultos e pontos de culto" abre a tela dos cultos (r34-cultos), a mesma do menu
  const irAba = (a: AbaFicha) => (a === "cultos" ? ir({ tela: "cultos", congregacaoId: alvo }) : ir({ tela: "ficha", congregacaoId: alvo, aba: a }));
  // o "Preencher ›" leva ao formulário do cargo vago (r32-posse), com o cargo e o lugar já escritos
  const preencher = (l: LinhaDiretoria) => {
    if (!ficha) return;
    ir({ tela: "preencher", alvo: { cargoId: l.cargoId, posicao: l.posicao, lugarTipo: "CONGREGACAO", lugarId: ficha.congregacao.id, rotulo: l.rotulo,
      lugarNome: ficha.congregacao.nome, vagoDesde: l.vagoDesde ?? null } });
  };
  const resumoPontos = $derived(ficha ? ficha.pontos.map((p) => p.bairro ?? p.nome).join(" e ") : "");
  // F2: a linha curta do celular (r32-ficha): "5 por semana · domingo, terça, quinta e sábado", dos cultos da agenda; sem agenda, o texto antigo
  const resumoCultos = $derived.by(() => {
    if (!ficha) return "";
    if (!ficha.cultos.length) return ficha.congregacao.horariosTexto ?? "ainda sem os cultos na agenda";
    const dias = [...new Set(ficha.cultos.map((x) => x.dia))].sort((a, b) => a - b).map((d) => DIAS_MIN[d]);
    const lista = dias.length > 1 ? `${dias.slice(0, -1).join(", ")} e ${dias.at(-1)}` : dias[0];
    return `${ficha.cultos.length} por semana · ${lista}`;
  });
</script>

<!-- r37FichaCab: "Vendo: Vila Nova ▾" (o ícone da igreja; a lista mostra o número de abertura); a área e a Geral, no notebook e no celular (#163) -->
{#snippet vendo(nome: string)}
  <label class="vendo">
    <Icone nome="igreja" tam={16} traco={2} /><span class="suave">Vendo:</span><strong>{nome}</strong><Icone nome="setaBaixo" tam={14} traco={2} />
    <select aria-label="Ver outra congregação" value={alvo} onchange={(e) => ir({ tela: "ficha", congregacaoId: Number(e.currentTarget.value), aba }, true)}>
      {#each outras as o (o.id)}<option value={o.id}>{o.numero ? `${o.numero} · ` : ""}{o.nome}</option>{/each}
    </select>
  </label>
{/snippet}
{#snippet verNoSite(site: string)}
  <a class="botao-linha" href={"https://" + site} target="_blank" rel="noopener noreferrer"><Icone nome="globo" tam={17} traco={2} />Ver no site</a>
{/snippet}

{#if !alvo}
  <Estado tipo="vazio" texto="Nenhuma congregação no seu alcance." />
{:else if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !ficha}
  <Estado tipo="carregando" linhas={5} />
{:else}
  {@const c = ficha.congregacao}
  <div class="ficha" class:celular>
    {#if celular}
      <div class="topo-cel">
        <h1>{c.nome}{c.numero ? ` · nº ${c.numero}` : ""}</h1>
        <p>{subCelular}</p>
        <!-- #163: o "Vendo:" e o "Ver no site" do alto do notebook, embaixo do nome -->
        {#if outras.length > 1 || verSite}
          <div class="acoes-cel">{#if outras.length > 1}{@render vendo(c.nome)}{/if}{#if verSite && c.site}{@render verNoSite(c.site)}{/if}</div>
        {/if}
      </div>
      <Opcoes rotulo="Partes da ficha" pequenas opcoes={abasCelular} valor={aba} onescolher={irAba} />
    {:else}
      <Cabecalho {titulo} sub={linhaSub}>
        {#snippet acoes()}
          {#if outras.length > 1}{@render vendo(c.nome)}{/if}
          <!-- r32-ficha: os dois botões que só a Geral tem (F10b); na aba do endereço, o "Ver no site" (r37) -->
          {#if geral && aba !== "endereco"}
            <Botao tipo="linha" icone="transferir" onclick={() => ir({ tela: "mudar", congregacaoId: c.id })}>Mudar de área</Botao>
            <Botao tipo="linha" icone="saida" onclick={() => ir({ tela: "juntar", congregacaoId: c.id })}>Fechar ou juntar</Botao>
          {/if}
          {#if verSite && c.site}{@render verNoSite(c.site)}{/if}
        {/snippet}
      </Cabecalho>
      <nav class="abas" aria-label="Partes da ficha">
        {#each abas as a (a.chave)}
          <button type="button" class:ativa={a.chave === aba} aria-current={a.chave === aba ? "page" : undefined} onclick={() => irAba(a.chave)}>{a.rotulo}</button>
        {/each}
      </nav>
    {/if}

    {#if aba === "resumo"}
      <!-- r36AreaLocal: a troca do pastor de área marcada (só quando há) -->
      <TrocaDaArea congregacaoId={c.id} titulo={`${c.nome}${c.numero ? ` (nº ${c.numero})` : ""}`} {celular} />
      <AvisoChegaram congregacaoId={c.id} />
      {#if celular}
        <CartaoDiretoria titulo={`Diretoria de ${ficha.ano}`} diretoria={ficha.diretoria} {celular} onpreencher={preencher} />
        <Cartao pad="justo">
          <ul class="lista-cel">
            <li><button type="button" onclick={() => irAba("cultos")}><span><strong>Cultos</strong><small>{resumoCultos}</small></span><Icone nome="seta" tam={16} traco={2} /></button></li>
            <li><button type="button" onclick={() => irAba("cultos")}><span><strong>Pontos de culto</strong><small>{ficha.pontos.length ? resumoPontos : "nenhum"}</small></span><Icone nome="seta" tam={16} traco={2} /></button></li>
            <li class="so-ler"><span><strong>As pessoas</strong><small>{n(ficha.pessoas.membros)} membros · {n(ficha.pessoas.congregados)} congregados</small></span></li>
          </ul>
        </Cartao>
        {#if geral}
          <!-- PARA CONFERIR (o desenho do celular não mostra): os dois botões da Geral no fim do resumo -->
          <Cartao pad="justo">
            <ul class="lista-cel">
              <li><button type="button" onclick={() => ir({ tela: "mudar", congregacaoId: c.id })}><span><strong>Mudar de área</strong><small>o passado fica com a área antiga</small></span><Icone nome="seta" tam={16} traco={2} /></button></li>
              <li><button type="button" onclick={() => ir({ tela: "juntar", congregacaoId: c.id })}><span><strong>Fechar ou juntar</strong><small>os membros passam para outra congregação</small></span><Icone nome="seta" tam={16} traco={2} /></button></li>
            </ul>
          </Cartao>
        {/if}
      {:else}
        <div class="grade">
          <div class="col">
            <CartaoDiretoria titulo={`Diretoria de ${ficha.ano}`} diretoria={ficha.diretoria} {celular} onpreencher={preencher}
              nota={`Todo cargo vence em 31/12. Em janeiro, o dirigente cadastra a diretoria de ${ficha.ano + 1}.`} />
          </div>
          <div class="col">
            <!-- F2: as linhas dos cultos vêm da agenda (a mesma fonte do site); sem agenda mandada, o texto antigo da congregação -->
            <Cartao titulo="Cultos">
              {#snippet direita()}<Mais onclick={() => irAba("cultos")} rotulo="Editar os cultos">Editar ›</Mais>{/snippet}
              {#if ficha.cultos.length}
                <ul class="cultos">
                  {#each ficha.cultos as x, i (i)}<li><strong>{quando(x.dia, x.hora)}</strong><span>{x.nome}</span></li>{/each}
                </ul>
              {:else if c.horariosTexto}<p class="texto">{c.horariosTexto}</p>{:else}<p class="vazio">Os cultos ainda não estão na agenda.</p>{/if}
            </Cartao>
            <Cartao titulo="Pontos de culto">
              {#snippet direita()}<Chip tom="ok">{ficha!.pontos.length}</Chip>{/snippet}
              {#if ficha.pontos.length === 0}<p class="vazio">Nenhum ponto de culto.</p>{:else}
                <ul class="pontos">
                  {#each ficha.pontos as p (p.id)}
                    <li>
                      <span class="ic-ponto" aria-hidden="true"><Icone nome="casa" tam={17} traco={2} /></span>
                      <span class="txt"><strong>{p.bairro ?? p.nome}{quando(p.diaSemana, p.hora) ? ` · ${quando(p.diaSemana, p.hora)}` : ""}</strong>
                        <small>{[p.responsavel, p.endereco].filter(Boolean).join(" · ")}</small></span>
                    </li>
                  {/each}
                </ul>
              {/if}
            </Cartao>
          </div>
          <div class="col">
            <Cartao titulo="Endereço e contato">
              {#snippet direita()}<Mais onclick={() => irAba("endereco")} rotulo="Editar o endereço e o contato">Editar ›</Mais>{/snippet}
              <dl class="dados">
                <dt>Endereço</dt><dd>{[c.endereco, c.bairro ? `bairro ${c.bairro}` : null].filter(Boolean).join(" · ") || "—"}</dd>
                <dt>Cidade</dt><dd>{[[c.cidade, c.estado].filter(Boolean).join(" - "), c.cep].filter(Boolean).join(" · ") || "—"}</dd>
                <dt>Telefone</dt><dd>{c.telefone ? `${c.telefone} · secretaria` : "—"}</dd>
                <dt>No site</dt><dd>{c.site ?? "—"}</dd>
              </dl>
            </Cartao>
            <!-- o título fica inteiro numa linha; a nota é que quebra, à direita (PARA CONFERIR da f6: "As pessoas" quebrava em 2 linhas a 1280 px) -->
            <div class="pessoas"><Cartao titulo="As pessoas" nota="o dirigente e a secretaria veem">
              <dl class="dados">
                {#if geral}
                  <dt>Pessoas</dt><dd>{n(ficha.pessoas.membros)} membros · {n(ficha.pessoas.congregados)} congregados · {n(ficha.pessoas.criancas)} crianças</dd>
                {:else}
                  <dt>Membros</dt><dd>{n(ficha.pessoas.membros)}, em comunhão {n(ficha.pessoas.emComunhao)}</dd>
                  <dt>Congregados</dt><dd>{n(ficha.pessoas.congregados)}</dd>
                  <dt>Crianças</dt><dd>{n(ficha.pessoas.criancas)}</dd>
                {/if}
              </dl>
            </Cartao></div>
            {#if !geral}
              <p class="info"><Icone nome="ajudaQ" tam={17} traco={2} /><span>O dinheiro e o patrimônio de {c.nome} ficam no Financeiro, para a tesouraria e a Geral.</span></p>
            {/if}
          </div>
        </div>
      {/if}
    {:else if aba === "endereco"}
      <EnderecoESite {ficha} {celular} onguardado={() => (tentativa += 1)} />
    {:else if aba === "diretoria"}
      <CartaoDiretoria titulo={`Diretoria de ${ficha.ano}`} diretoria={ficha.diretoria} {celular} onpreencher={preencher} nota={`Todo cargo vence em 31/12. Em janeiro, o dirigente cadastra a diretoria de ${ficha.ano + 1}.`} />
    {:else}
      <EmConstrucao titulo={abas.find((a) => a.chave === aba)?.rotulo ?? "Esta parte"} texto="Esta parte da ficha já foi aprovada e está sendo construída. Até lá, o que estava nas telas de hoje continua valendo." />
    {/if}
  </div>
{/if}

<style>
  .ficha { display: flex; flex-direction: column; gap: 14px; }
  .topo-cel h1 { font-size: 19px; font-weight: 700; color: var(--sv-titulo); }
  .topo-cel p { font-size: 12.5px; color: var(--sv-suave); }
  .botao-linha { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup);
    color: var(--sv-titulo); font-size: 14px; font-weight: 600; text-decoration: none; }
  .botao-linha:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  .vendo { position: relative; display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda);
    font-size: 13.5px; color: var(--sv-titulo); white-space: nowrap; background: var(--sv-sup); cursor: pointer; }
  .vendo :global(svg) { color: var(--sv-icone, var(--sv-suave)); }
  .vendo .suave { color: var(--sv-suave); }
  .vendo strong { max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
  /* o select de verdade por cima, transparente: o teclado, o leitor de tela e a lista do sistema continuam */
  .vendo select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; font-size: 16px; }
  .vendo:focus-within { outline: 3px solid #FFB800; outline-offset: 2px; }
  .acoes-cel { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .acoes-cel .vendo, .acoes-cel .botao-linha { height: 36px; font-size: 13px; }
  .acoes-cel .vendo { flex: 1 1 auto; min-width: 0; }
  .acoes-cel .vendo strong { max-width: none; flex: 1; min-width: 0; white-space: nowrap; }
  .acoes-cel .botao-linha { padding: 0 12px; }
  .pessoas :global(.topo h2) { flex: none; }
  .pessoas :global(.topo .nota) { flex: 1; min-width: 0; white-space: normal; text-align: right; line-height: 1.3; }
  .abas { display: flex; gap: 4px; border-bottom: 1px solid var(--sv-borda); overflow-x: auto; scrollbar-width: none; }
  .abas button { font: inherit; font-size: 14px; font-weight: 500; color: var(--sv-suave); background: transparent; border: 0; border-bottom: 3px solid transparent; padding: 8px 12px 9px;
    cursor: pointer; white-space: nowrap; }
  .abas button.ativa { color: var(--sv-titulo); font-weight: 700; border-bottom-color: #15803D; }
  .abas button:focus-visible { outline: 3px solid #FFB800; outline-offset: -3px; }
  .grade { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr) minmax(0, 0.9fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .texto { font-size: 13.5px; color: var(--sv-texto); line-height: 1.45; margin: 0; }
  .vazio { font-size: 13px; color: var(--sv-suave); margin: 0; }
  .pontos { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .cultos { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .cultos li { display: flex; align-items: center; gap: 10px; min-height: 38px; }
  .cultos li + li { border-top: 1px solid var(--sv-linha); }
  .cultos strong { width: 112px; flex: none; font-size: 13px; font-weight: 700; color: var(--sv-titulo); }
  .cultos span { flex: 1; min-width: 0; font-size: 13px; color: var(--sv-texto); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pontos li { display: flex; gap: 10px; align-items: center; padding: 6px 0; }
  .pontos li + li { border-top: 1px solid var(--sv-linha); }
  .ic-ponto { width: 32px; height: 32px; border-radius: 9px; flex: none; background: #DCFCE7; color: #15803D; display: flex; align-items: center; justify-content: center; }
  .txt { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); }
  .txt small { font-size: 12px; color: var(--sv-suave); }
  .dados { display: grid; grid-template-columns: minmax(80px, auto) 1fr; gap: 0; margin: 0; }
  .dados dt, .dados dd { font-size: 13px; padding: 8px 0; border-bottom: 1px solid var(--sv-linha); margin: 0; }
  .dados dt { color: var(--sv-suave); padding-right: 12px; }
  .dados dd { color: var(--sv-titulo); font-weight: 600; overflow-wrap: anywhere; }
  .info { display: flex; gap: 10px; align-items: flex-start; font-size: 13px; line-height: 1.45; color: var(--sv-texto); background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda);
    border-radius: 12px; padding: 12px 14px; margin: 0; }
  .info :global(svg) { flex: none; color: var(--sv-link); }
  .lista-cel { list-style: none; margin: 0; padding: 0; }
  .lista-cel li + li { border-top: 1px solid var(--sv-linha); }
  .lista-cel .so-ler { display: flex; padding: 10px 0; }
  .lista-cel button { font: inherit; width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 0; background: transparent; border: 0; text-align: left; color: var(--sv-link); cursor: pointer; }
  .lista-cel span { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .lista-cel strong { font-size: 14px; color: var(--sv-titulo); }
  .lista-cel small { font-size: 12px; color: var(--sv-suave); }
  @media (max-width: 1100px) { .grade { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
