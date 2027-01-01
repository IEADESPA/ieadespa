<!-- QUEM LIDERA CADA DEPARTAMENTO E SECRETARIA (r41-deptos "ficha", "area" e "local", aprovada em 22/12/2026), no nível de quem vê: a congregação vê todos, com o
     líder local; a área, um por vez, com o líder de área e os locais; a Geral, um por vez, com o líder geral, os de área e quantas congregações têm o local (e
     abre a área, onde põe os locais). A ficha da Geral foi desenhada em Configurações e mora aqui: a resposta dele em 22/12 foi que quem lidera se põe na Estrutura.
     "Trocar ›" é o "Tirar do cargo" de sempre; vago o cargo, a linha mostra "Pôr ›". O servidor diz em `acao` o que a pessoa pode. -->
<script lang="ts">
  import Avatar from "../../comum/Avatar.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Tabela from "../../comum/Tabela.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { dataBr, numero } from "../../comum/formato";
  import Abas from "../../departamentos/partes/Abas.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import Linha from "../partes/Linha.svelte";
  import Mais from "../partes/Mais.svelte";
  import Vendo from "../partes/Vendo.svelte";
  import { ir, nav } from "../estado.svelte";
  import { congregacoes } from "../igrejas";
  import type { DepartamentoCurto, DepartamentosDaArea, DepartamentosDaGeral, DepartamentosDoNivel, LiderancaDoLugar, LugarDoCargo } from "../tipos";

  interface Props { departamentoId: number | null; areaId: number | null; congregacaoId: number | null; celular: boolean; onnome: (nome: string) => void; onlista: () => void }
  let { departamentoId, areaId, congregacaoId, celular, onnome, onlista }: Props = $props();

  let d = $state<DepartamentosDoNivel | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let todas = $state(false);
  $effect(() => {
    void tentativa;
    const q = new URLSearchParams();
    if (departamentoId) q.set("departamento", String(departamentoId));
    if (areaId) q.set("area", String(areaId));
    if (congregacaoId) q.set("congregacao", String(congregacaoId));
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<DepartamentosDoNivel>(`/estrutura/departamentos?${q}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { d = null; erro = r.mensagem; avisarFalha(r); return; }
      d = r.dados; todas = false;
      onnome(r.dados.nivel === "local" ? r.dados.lugar.nome : r.dados.nivel === "geral" ? r.dados.departamento.nome : r.dados.departamento.curto);
    })();
    return () => ctl.abort();
  });

  // trocar de departamento (ou de congregação) não empilha: o ← sai da tela
  const trocarPara = (mudanca: { departamentoId?: number; congregacaoId?: number }) => { nav.rota = { tela: "departamentos", departamentoId, areaId, congregacaoId, ...mudanca }; };
  const abrirArea = (id: number, dep: number) => ir({ tela: "departamentos", departamentoId: dep, areaId: id, congregacaoId: null });
  function mudar(l: LiderancaDoLugar, lugarTipo: LugarDoCargo, lugarId: number | null, lugarNome: string) {
    if (l.acao === "TROCAR" && l.lider) ir({ tela: "tirar", mandatoId: l.lider.mandatoId, de: "departamentos" });
    else if (l.cargoId && l.cargoNome) ir({ tela: "preencher", de: "departamentos", alvo: { cargoId: l.cargoId, posicao: 1, lugarTipo, lugarId, rotulo: l.cargoNome, lugarNome, vagoDesde: null } });
  }
  const pessoas = (n: number) => `${numero(n)} ${n === 1 ? "pessoa" : "pessoas"}`;
  const comeca = (l: LiderancaDoLugar) => (l.lider && !l.lider.comecou ? `a partir de ${dataBr(l.lider.inicio)}` : "");
  // na congregação, a secretaria vai pelo nome curto ("EBD", "Família"), como no desenho
  const naLinha = (x: DepartamentoCurto) => (x.tipo === "DEPARTAMENTO" ? x.nome : x.curto);
  const minusculas = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  const tipos = (linhas: readonly (DepartamentoCurto & LiderancaDoLugar & { pessoas: number })[]) => [
    { titulo: "departamentos · por idade", itens: linhas.filter((x) => x.tipo === "DEPARTAMENTO") }, { titulo: "secretarias · por serviço", itens: linhas.filter((x) => x.tipo !== "DEPARTAMENTO") }];
  const CARGOS = [["Na congregação", "Líder local"], ["Na área", "Líder de área"], ["Na Geral", "Líder geral"], ["Na EBD", "Superintendente local, de área e geral"]] as const;
</script>

{#snippet acao(l: LiderancaDoLugar, tipo: LugarDoCargo, id: number | null, nome: string, dep: string)}
  {#if l.acao}<Mais rotulo={`${l.acao === "POR" ? "Pôr" : "Trocar"} ${minusculas(l.cargo)}, ${dep}, ${nome}`} onclick={() => mudar(l, tipo, id, nome)}>{l.acao === "POR" ? "Pôr ›" : "Trocar ›"}</Mais>{/if}
{/snippet}
{#snippet quem(l: LiderancaDoLugar, comCargo: boolean)}
  {#if l.lider}{l.lider.nome}{:else}<Etiq tom="verm">sem líder</Etiq>{/if}{#if comCargo || comeca(l)}<small>{[comCargo ? l.cargo : "", comeca(l)].filter(Boolean).join(" · ")}</small>{/if}
{/snippet}
{#snippet doAlto(titulo: string, l: LiderancaDoLugar, tipo: LugarDoCargo, id: number | null, nome: string, dep: string, sub: string)}
  <Cartao {titulo}>
    <div class="alto">
      {#if l.lider}<Avatar nome={l.lider.nome.replace(/^(Pr|Pb|Ev|Dc)\.\s+/, "")} tam={28} /><span class="textos"><strong>{l.lider.nome}</strong><small>{l.lider.comecou ? "desde" : "a partir de"} {dataBr(l.lider.inicio)} · {sub || `até ${dataBr(l.lider.fim)}`}</small></span>
      {:else}<span class="textos"><span><Etiq tom="verm">sem líder</Etiq></span>{#if sub}<small>{sub}</small>{/if}</span>{/if}
      {@render acao(l, tipo, id, nome, dep)}
    </div>
  </Cartao>
{/snippet}
{#snippet pilulas(x: DepartamentosDaArea | DepartamentosDaGeral)}
  <Abas rotulo="O departamento ou a secretaria" itens={x.pilulas.map((p) => ({ chave: p.id, rotulo: p.curto }))} ativa={x.departamento.id} onescolher={(id) => trocarPara({ departamentoId: id })} />
{/snippet}

{#if erro}<Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !d}<Estado tipo="carregando" linhas={8} />
{:else if d.nivel === "local"}
  {@const x = d}
  {@const vagos = x.linhas.filter((l) => !l.lider).length}
  <div class="deps" class:celular>
    {#if celular}
      <h2 class="lugar">{x.lugar.nome}: quem lidera</h2>
      {#if x.lugares.length > 1}{@render vendo(x.lugar, x.lugares, true)}{/if}
      <Cartao pad="justo">
        <ul>
          {#each x.linhas as l (l.id)}
            <Linha titulo={naLinha(l)} alt={50}
              sub={`${l.lider ? `${l.lider.nome} · ${l.cargo}${comeca(l) ? ` · ${comeca(l)}` : ""}` : `sem ${minusculas(l.cargo)}`} · ${pessoas(l.pessoas)}`} subVerm={!l.lider}>
              {#snippet direita()}{@render acao(l, "CONGREGACAO", x.lugar.id, x.lugar.nome, l.nome)}{/snippet}
            </Linha>
          {/each}
        </ul>
      </Cartao>
    {:else}
      <Cabecalho titulo={`Departamentos de ${x.lugar.nome}`} sub={`quem lidera cada um na congregação${vagos ? ` · ${vagos} sem líder` : ""}`}>
        {#snippet acoes()}{#if x.lugares.length > 1}{@render vendo(x.lugar, x.lugares, false)}{/if}{/snippet}
      </Cabecalho>
      <div class="dois iguais">
        {#each tipos(x.linhas) as g (g.titulo)}
          <Cartao titulo={`${g.titulo.startsWith("sec") ? "As" : "Os"} ${g.itens.length} ${g.titulo}`}>
            <ul>
              {#each g.itens as l (l.id)}
                <li class="tres"><span class="textos"><strong>{naLinha(l)}</strong><small>{pessoas(l.pessoas)}</small></span><span class="textos">{@render quem(l, true)}</span>
                  <span class="fim">{@render acao(l, "CONGREGACAO", x.lugar.id, x.lugar.nome, l.nome)}</span></li>
              {/each}
            </ul>
          </Cartao>
        {/each}
      </div>
    {/if}
    <p class="nota">Os 8 vêm da Igreja: a congregação não cria nem muda o nome; só põe quem lidera. Falta alguém? A Secretaria Geral também pode pôr.</p>
  </div>
{:else if d.nivel === "area"}
  {@const x = d}
  {@const dep = x.departamento.nome}
  {@const gente = x.departamento.gente}
  <div class="deps" class:celular>
    {#if !celular}<Cabecalho titulo={`Departamentos da ${x.area.nome}`} sub={`${congregacoes(x.linhas.length)} · ${dep}`} />{/if}
    {@render pilulas(x)}
    {#if celular}
      {@render doAlto("Líder de área", x.lider, "AREA", x.area.id, x.area.nome, dep, `${numero(x.pessoas)} ${minusculas(gente)} na área`)}
      <Cartao titulo={`Líderes locais · ${x.linhas.filter((l) => l.lider).length} de ${x.linhas.length}`}>
        <ul>
          {#each todas ? x.linhas : x.linhas.slice(0, 9) as l (l.id)}
            <Linha titulo={l.nome} sub={l.lider ? `${l.lider.nome}${comeca(l) ? ` · ${comeca(l)}` : ""}` : "sem líder local"} subVerm={!l.lider} alt={41}
              rotulo={`Trocar o líder local de ${l.nome}`} onabrir={l.acao === "TROCAR" ? () => mudar(l, "CONGREGACAO", l.id, l.nome) : undefined}>
              {#snippet direita()}<span class="n" title={gente}>{numero(l.pessoas)}</span>{#if l.acao === "TROCAR"}<span class="seta" aria-hidden="true">›</span>{:else}{@render acao(l, "CONGREGACAO", l.id, l.nome, dep)}{/if}{/snippet}
            </Linha>
          {/each}
        </ul>
      </Cartao>
      {#if x.linhas.length > 9 && !todas}<span><Mais onclick={() => (todas = true)}>Ver as {x.linhas.length} ›</Mais></span>{/if}
      {@render notaDaArea()}
    {:else}
      <div class="dois largo">
        <Tabela rotulo={`Os líderes locais, ${dep}`} cab={["Congregação", "Líder local", gente, ""]} larguras={["", "42%", "84px", "88px"]} alt={35}>
          {#each x.linhas as l (l.id)}
            <tr><td>{l.nome}</td><td>{@render quem(l, false)}</td><td>{numero(l.pessoas)}</td><td>{@render acao(l, "CONGREGACAO", l.id, l.nome, dep)}</td></tr>
          {/each}
        </Tabela>
        <div class="col">
          {@render doAlto("Líder de área", x.lider, "AREA", x.area.id, x.area.nome, dep, `${numero(x.pessoas)} ${minusculas(gente)} na área`)}
          {@render notaDaArea()}
        </div>
      </div>
    {/if}
  </div>
{:else}
  {@const x = d}
  {@const dep = x.departamento.nome}
  {@const sub = `${x.departamento.sigla !== dep ? `${x.departamento.sigla} · ` : ""}${x.departamento.quem} · ${pessoas(x.pessoas)} · ${numero(x.comLider)} de ${congregacoes(x.congregacoes)} com líder local`}
  <div class="deps" class:celular>
    {#if celular}<p class="nota">{sub}</p>
    {:else}
      <Cabecalho titulo={dep} {sub}>{#snippet acoes()}<Botao icone="voltar" onclick={onlista}>Voltar</Botao>{/snippet}</Cabecalho>
    {/if}
    {@render pilulas(x)}
    {#if celular}
      {@render doAlto("Líder geral", x.lider, "GLOBAL", null, "a Geral", dep, "")}
      <Cartao titulo="Líderes de área">
        {#snippet direita()}{#if x.linhas.length > 6 && !todas}<Mais onclick={() => (todas = true)}>Ver as {x.linhas.length} ›</Mais>{/if}{/snippet}
        <ul>
          {#each todas ? x.linhas : x.linhas.slice(0, 6) as l (l.id)}
            <Linha titulo={`${l.nome} · ${l.lider?.nome ?? ""}`} tituloVerm={l.lider ? "" : "sem líder"} sub={`${l.comLider} de ${congregacoes(l.congregacoes)} com líder local${comeca(l) ? ` · ${comeca(l)}` : ""}`} alt={41}
              rotulo={`Abrir a ${l.nome}`} onabrir={() => abrirArea(l.id, x.departamento.id)}>
              {#snippet direita()}{#if l.lider}<span class="seta" aria-hidden="true">›</span>{:else}{@render acao(l, "AREA", l.id, l.nome, dep)}{/if}{/snippet}
            </Linha>
          {/each}
        </ul>
      </Cartao>
      <Cartao titulo="Como se chama cada cargo"><Fatos linhas={CARGOS} celular /></Cartao>
      {@render notaDaGeral()}
    {:else}
      <div class="dois meio">
        <Tabela rotulo={`Os líderes de área, ${dep}`} cab={["Área", "Líder de área", "Líderes locais", ""]} larguras={["96px", "36%", "", "88px"]}>
          {#each x.linhas as l (l.id)}
            <tr><td><button type="button" class="area" title="Ver as congregações" onclick={() => abrirArea(l.id, x.departamento.id)}>{l.nome}</button></td><td>{@render quem(l, false)}</td>
              <td>{l.comLider} de {l.congregacoes}</td><td>{@render acao(l, "AREA", l.id, l.nome, dep)}</td></tr>
          {/each}
        </Tabela>
        <div class="col">
          {@render doAlto("Líder geral", x.lider, "GLOBAL", null, "a Geral", dep, "")}
          <Cartao titulo="Como se chama cada cargo"><Fatos linhas={CARGOS} /></Cartao>
          {@render notaDaGeral()}
        </div>
      </div>
    {/if}
  </div>
{/if}

{#snippet notaDaArea()}<p class="nota">O pastor da área põe o líder de área. O líder local quem põe é o dirigente; onde não há dirigente, o pastor da área.</p>{/snippet}
{#snippet notaDaGeral()}<p class="nota">A Secretaria Geral põe qualquer líder, em qualquer área e congregação: toque na área para ver as congregações dela. O pastor da área e o dirigente põem os deles.</p>{/snippet}
{#snippet vendo(lugar: { id: number; nome: string }, lugares: readonly { id: number; nome: string }[], compacto: boolean)}
  <Vendo nome={lugar.nome} valor={lugar.id} opcoes={lugares.map((o) => ({ ...o, numero: null }))} onescolher={(id) => trocarPara({ congregacaoId: id })} {compacto} />
{/snippet}

<style>
  .deps { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; gap: 14px; align-items: start; }
  .iguais { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .largo { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); }
  .meio { grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  ul { list-style: none; margin: 0; padding: 0; }
  .tres { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.3fr) 66px; gap: 10px; align-items: center; min-height: 54px; font-size: 13.5px; color: var(--sv-texto); }
  .tres + .tres { border-top: 1px solid var(--sv-linha); }
  .fim { text-align: right; }
  .alto { display: flex; align-items: center; gap: 10px; min-height: 44px; }
  .textos { flex: 1; min-width: 0; line-height: 1.3; overflow-wrap: anywhere; }
  .textos strong { display: block; font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); }
  .textos small { display: block; font-size: 12px; color: var(--sv-suave); }
  .lugar { font-size: 16px; font-weight: 700; color: var(--sv-titulo); }
  .n { font-size: 12.5px; color: var(--sv-suave); }
  .seta { font-size: 18px; font-weight: 700; color: var(--sv-link); }
  .area { font: inherit; font-weight: 600; color: inherit; background: transparent; border: 0; padding: 6px 0; cursor: pointer; text-align: left; }
  .area:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 6px; }
  @media (hover: hover) { .area:hover { color: var(--sv-link); text-decoration: underline; } }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.4; color: var(--sv-suave); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
