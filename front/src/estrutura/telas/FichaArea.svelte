<!-- A FICHA DA ÁREA (rodada 32, r32-ficha, o pastor de área; aprovada sem mudança): a diretoria da área com o vago, "A área" (o número, os pontos
     de culto e as pessoas) e as congregações pela ordem do número de abertura, com o dirigente, os cargos vagos e a situação de cada uma.
     No celular: a diretoria e a lista curta das congregações, com o "Ver todas". A linha abre a ficha da congregação.
     F10b (r35MuArea): a congregação que chega numa mudança de área marcada aparece no fim da lista, marcada, com "chega em 01/03, vinda da Área 2" (ainda
     não abre: até o dia, ela é da outra área), e o subtítulo diz "e Recanto chega em 01/03". -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import CartaoDiretoria from "../partes/CartaoDiretoria.svelte";
  import Chip from "../../comum/Chip.svelte";
  import type { TomChip } from "../../comum/tipos";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ir, inicio } from "../estado.svelte";
  import type { FichaArea, LinhaDiretoria, Tom } from "../tipos";
  import { diaMes, type Chegando } from "../igrejas";
  // F10 (ramo v10-estrutura-f8): o aviso da congregação nova na área (r35IgArea) e a marca "nova" na linha
  import AvisoAreaNova from "../partes/AvisoAreaNova.svelte";
  import Mais from "../partes/Mais.svelte";

  interface Props { areaId: number | null; celular: boolean; onnome: (n: string) => void }
  let { areaId, celular, onnome }: Props = $props();

  const alvo = $derived(areaId ?? inicio.dados?.areas[0]?.id ?? null);
  let ficha = $state<FichaArea | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let todas = $state(false);
  let novas = $state<ReadonlySet<number>>(new Set());
  let chegando = $state<readonly Chegando[]>([]);
  $effect(() => {
    const id = alvo;
    void tentativa;
    if (!id) return;
    const ctl = new AbortController();
    ficha = null; erro = ""; todas = false;
    void (async () => {
      const r = await pedir<FichaArea>(`/estrutura/areas/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { ficha = r.dados; onnome(r.dados.area.nome); }
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  // o "Preencher ›" da diretoria da área leva ao formulário do cargo vago (r32-posse), com o cargo e a área já escritos
  const preencher = (l: LinhaDiretoria) => {
    if (!ficha) return;
    ir({ tela: "preencher", alvo: { cargoId: l.cargoId, posicao: l.posicao, lugarTipo: "AREA", lugarId: ficha.area.id, rotulo: l.rotulo, lugarNome: ficha.area.nome,
      vagoDesde: l.vagoDesde ?? null } });
  };

  const n = (v: number) => v.toLocaleString("pt-BR");
  const hoje = new Date().toLocaleDateString("pt-BR");
  const qtd = (v: number, um: string, varios: string) => `${n(v)} ${v === 1 ? um : varios}`;
  // no celular a situação vem curta (como no desenho): sem a data do "sem dirigente", o "conferir" no lugar dos meses e o "termo" sem o "pendente"
  const curta = (t: string) => t.replace(/^sem dirigente desde .*$/, "sem dirigente").replace(/^(sem conferir|conferido) há \d+ meses$/, "conferir")
    .replace(/^(\d+ termos|termo) pendentes?$/, "$1");
  const tomDosVagos = (tom: Tom): Tom => (tom === "verm" ? "verm" : "ouro");
  // as etiquetas do desenho (vermelho, ouro claro, verde) nas cores do Chip comum
  const TOM: Record<Tom, TomChip> = { verm: "atrasado", ouro: "pendente", verde: "ok" };
  const abrir = (id: number) => ir({ tela: "ficha", congregacaoId: id, aba: "resumo" });
  const chegaTexto = $derived(chegando.length === 1 ? `, e ${chegando[0]!.nome} chega em ${diaMes(chegando[0]!.em)}` : chegando.length > 1 ? `, e chegam mais ${chegando.length}` : "");
  const chegaSub = (x: Chegando) => [`chega em ${diaMes(x.em)}${x.de ? `, vinda da ${x.de}` : ""}`, x.dirigente].filter(Boolean).join(" · ");
  const visiveis = $derived(ficha ? (celular && !todas ? ficha.congregacoes.slice(0, 6) : ficha.congregacoes) : []);
</script>

{#if !alvo}
  <Estado tipo="vazio" texto="Nenhuma área no seu alcance." />
{:else if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !ficha}
  <Estado tipo="carregando" linhas={5} />
{:else}
  {@const f = ficha}
  <div class="ficha" class:celular>
    {#if celular}
      <AvisoAreaNova areaId={f.area.id} areaNome={f.area.nome} onnovas={(ids) => (novas = ids)} onchegando={(l) => (chegando = l)} />
      <CartaoDiretoria titulo={`Diretoria da ${f.area.nome}`} diretoria={f.diretoria} {celular} semQuem onpreencher={preencher} />
      <!-- no celular, a Geral muda o pastor daqui (no computador, pelo "Mudar o pastor" de Áreas e números; r36-area) -->
      {#if inicio.dados?.nivel === "geral"}<div class="troca-cel"><Mais onclick={() => ir({ tela: "trocarPastor", areaId: f.area.id })}>Mudar o pastor da área ›</Mais></div>{/if}
      <div class="faixa">
        <strong>{f.congregacoes.length === 1 ? "A congregação" : `As ${f.congregacoes.length} congregações`}</strong>
        {#if f.congregacoes.length > 6 && !todas}<button type="button" class="mais" onclick={() => (todas = true)}>Ver todas ›</button>{/if}
      </div>
      <Cartao pad="justo">
        <ul class="lista-cel">
          {#each visiveis as c (c.id)}
            <li><button type="button" onclick={() => abrir(c.id)}>
              <span class="txt"><strong>{c.numero ?? "—"} · {c.nome}</strong><small>{novas.has(c.id) ? "nova · " : ""}{c.dirigente ?? "sem dirigente"}</small></span>
              <Chip tom={TOM[c.situacao.tom]}>{curta(c.situacao.texto)}</Chip>
            </button></li>
          {/each}
          {#if todas || f.congregacoes.length <= 6}
            {#each chegando as x (x.id)}
              <li class="chega"><span class="txt"><strong>{x.numero ?? "—"} · {x.nome}</strong><small>{chegaSub(x)}</small></span></li>
            {/each}
          {/if}
        </ul>
      </Cartao>
    {:else}
      <Cabecalho titulo={`${f.area.nome} · ficha da área`} sub={`${qtd(f.congregacoes.length, "congregação", "congregações")}, pela ordem do número de abertura${chegaTexto} · ${hoje}`}>
        {#snippet acoes()}
          <button type="button" class="botao-linha" onclick={() => ir({ tela: "mapa" })}><Icone nome="mapa" tam={17} traco={2} />Ver no mapa</button>
        {/snippet}
      </Cabecalho>
      <AvisoAreaNova areaId={f.area.id} areaNome={f.area.nome} onnovas={(ids) => (novas = ids)} onchegando={(l) => (chegando = l)} />
      <div class="dois">
        <div class="col">
          <CartaoDiretoria titulo={`Diretoria da ${f.area.nome}`} diretoria={f.diretoria} {celular} onpreencher={preencher}
            nota="A diretoria da área, o pastor de área põe; o dirigente que falta, você ou a Geral." />
          <Cartao titulo="A área">
            <dl class="dados">
              <dt>Número</dt><dd>{f.area.nome} · {qtd(f.congregacoes.length, "congregação", "congregações")}</dd>
              <dt>Pontos de culto</dt><dd>{n(f.pontos.total)}{f.pontos.total ? `, em ${qtd(f.pontos.congregacoes, "congregação", "congregações")}` : ""}</dd>
              <dt>Pessoas</dt><dd>{qtd(f.pessoas.membros, "membro", "membros")} e {qtd(f.pessoas.congregados, "congregado", "congregados")}</dd>
            </dl>
          </Cartao>
        </div>
        <Cartao pad="nenhum">
          <table class="tab">
            <thead><tr><th class="num">Nº</th><th>Congregação</th><th>Dirigente</th><th class="vagos">Vagos</th><th>Situação</th></tr></thead>
            <tbody>
              {#each f.congregacoes as c (c.id)}
                <tr>
                  <td class="num">{c.numero ?? "—"}</td>
                  <td><button type="button" class="link" onclick={() => abrir(c.id)}>{c.nome}</button>{#if novas.has(c.id)}{" "}<Chip tom="pendente">nova</Chip>{/if}</td>
                  <td>{#if c.dirigente}{c.dirigente}{:else}<Chip tom="atrasado">sem dirigente</Chip>{/if}</td>
                  <td class="vagos">{#if c.vagos}<Chip tom={TOM[tomDosVagos(c.situacao.tom)]}>{String(c.vagos)}</Chip>{:else}0{/if}</td>
                  <td><Chip tom={TOM[c.situacao.tom]}>{c.situacao.texto}</Chip></td>
                </tr>
              {/each}
              {#each chegando as x (x.id)}
                <tr class="chega">
                  <td class="num">{x.numero ?? "—"}</td>
                  <td>{x.nome}{" "}<Chip tom="pendente">{`chega em ${diaMes(x.em)}`}</Chip></td>
                  <td>{#if x.dirigente}{x.dirigente}{:else}<Chip tom="atrasado">sem dirigente</Chip>{/if}</td>
                  <td class="vagos">—</td>
                  <td class="suave">{x.de ? `vinda da ${x.de}` : "vinda de outra área"}</td>
                </tr>
              {/each}
            </tbody>
          </table>
          {#if f.congregacoes.length === 0}<p class="vazio">Nenhuma congregação nesta área.</p>{/if}
        </Cartao>
      </div>
    {/if}
  </div>
{/if}

<style>
  .troca-cel { display: flex; justify-content: flex-end; margin-top: -4px; }
  .ficha { display: flex; flex-direction: column; gap: 14px; }
  .celular.ficha { gap: 10px; }
  .botao-linha { font: inherit; display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border-radius: 10px; border: 1px solid var(--sv-campo-borda);
    background: var(--sv-sup); color: var(--sv-titulo); font-size: 14px; font-weight: 600; cursor: pointer; }
  .botao-linha:focus-visible, .link:focus-visible, .mais:focus-visible, .lista-cel button:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  .dois { display: grid; grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.6fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .dados { display: grid; grid-template-columns: minmax(80px, auto) 1fr; margin: 0; }
  .dados dt, .dados dd { font-size: 13px; padding: 8px 0; border-bottom: 1px solid var(--sv-linha); margin: 0; }
  .dados dt { color: var(--sv-suave); padding-right: 12px; }
  .dados dd { color: var(--sv-titulo); font-weight: 600; }
  .tab { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  .tab th { text-align: left; font-size: 12px; font-weight: 700; color: var(--sv-suave); padding: 10px 12px; border-bottom: 1px solid var(--sv-borda); background: var(--sv-fundo-leve, transparent); }
  .tab td { padding: 9px 12px; border-bottom: 1px solid var(--sv-linha); color: var(--sv-texto); vertical-align: middle; }
  .tab tr:last-child td { border-bottom: 0; }
  .tab .num { width: 40px; font-weight: 700; color: var(--sv-titulo); }
  .tab .vagos { width: 56px; }
  .link { font: inherit; font-weight: 400; color: var(--sv-titulo); background: transparent; border: 0; padding: 0; cursor: pointer; text-align: left; }
  .link:hover { color: var(--sv-link); text-decoration: underline; }
  .tab tr.chega td, .lista-cel li.chega { background: #FFFBEB; }
  .tab td.suave { color: var(--sv-suave); }
  .lista-cel li.chega { display: flex; padding: 9px 8px; margin: 0 -8px; border-radius: 8px; }
  .vazio { font-size: 13px; color: var(--sv-suave); padding: 12px 16px; margin: 0; }
  .faixa { display: flex; align-items: center; }
  .faixa strong { flex: 1; font-size: 14.5px; color: var(--sv-titulo); }
  .mais { font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 4px 0; }
  .lista-cel { list-style: none; margin: 0; padding: 0; }
  .lista-cel li + li { border-top: 1px solid var(--sv-linha); }
  .lista-cel button { font: inherit; width: 100%; display: flex; align-items: center; gap: 10px; padding: 9px 0; background: transparent; border: 0; text-align: left; cursor: pointer; }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); }
  .txt small { font-size: 12px; color: var(--sv-suave); }
  @media (max-width: 1100px) { .dois { grid-template-columns: 1fr; } }
</style>
