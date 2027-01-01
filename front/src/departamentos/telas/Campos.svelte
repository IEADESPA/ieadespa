<!-- As regras da Secretaria Geral (r39-campos): os campos que cada relatório pede e, noutra vista, o rateio de cada um. O que já começou não muda: cada
     mudança vale do mês que o servidor diz em diante. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { avisarFalha } from "../../comum/api";
  import { mesCurto, mesLongo } from "../../comum/formato";
  import { ir, voltar } from "../estado.svelte";
  import { marca } from "../painel";
  import { juntar } from "../relatorio";
  import { CONTRIBUINTES_DO_EXEMPLO, exemplo, lerRegras, mensalidade, NOME_DO_GRUPO, NOME_DO_TIPO, ORIGEM, type CampoDaRegra, type Regras } from "../regras";
  import Abas from "../partes/Abas.svelte";
  import Etiqueta from "../partes/Etiqueta.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import FormularioDoCampo from "../partes/FormularioDoCampo.svelte";
  import FormularioDoRateio from "../partes/FormularioDoRateio.svelte";
  import Sigla from "../partes/Sigla.svelte";

  let { rateio, celular, ontitulo }: { rateio: boolean; celular: boolean; ontitulo: (t: string) => void } = $props();
  let r = $state.raw<Regras | null>(null), erro = $state(""), escolhido = $state(0);
  let campo = $state.raw<CampoDaRegra | "novo" | null>(null), mudandoRateio = $state(0);
  const d = $derived(r?.departamentos.find((x) => x.id === escolhido) ?? r?.departamentos[0] ?? null);
  // com o mês de agora já começado, a lista que se muda é a que vale do mês seguinte
  const lista = $derived(d ? d.depois ?? d.formulario : null);
  const doRateio = $derived(r?.departamentos.find((x) => x.id === mudandoRateio) ?? null);
  const porContribuinte = $derived((r?.departamentos ?? []).filter((x) => x.rateios[0]?.tipo === "POR_CONTRIBUINTE").map((x) => x.sigla));
  $effect(() => ontitulo(rateio ? "O rateio de cada um" : `Campos · ${d?.sigla ?? ""}`));

  async function ler() {
    erro = "";
    const x = await lerRegras();
    if (!x.ok) { erro = x.mensagem || "Não deu para ler as regras agora."; avisarFalha(x); return; }
    r = x.dados;
  }
  void ler();
  function guardou() { campo = null; mudandoRateio = 0; void ler(); }
  const grupos = $derived((["DEPARTAMENTO", "SECRETARIA"] as const).map((tipo) => ({ nome: tipo === "DEPARTAMENTO" ? "Departamentos" : "Secretarias", itens: (r?.departamentos ?? []).filter((x) => x.tipo === tipo) })).filter((g) => g.itens.length));
</script>

{#snippet origem(c: CampoDaRegra)}{@const o = ORIGEM[c.vem]}<Etiqueta tom={o.tom} contorno={c.vem === "ANOTA"}>{#if o.icone}<Icone nome={o.icone} tam={12} traco={2.2} />{/if}{c.porDomingo && c.vem === "ANOTA" ? "anota todo domingo" : o.rotulo}</Etiqueta>{/snippet}
{#snippet iguais()}<Aviso><strong>Iguais nos {r?.departamentos.length}, não se mudam aqui:</strong> Eventos (local, área, Geral), Integração (conversão, reconciliação, de outra igreja), os totais e “Foi para a Geral / Ficou no local”, com o comprovante.</Aviso>{/snippet}
{#snippet quandoVale()}{#if d?.depois}<Aviso>Esta é a lista que vale a partir de {mesLongo(d.depois.valeDesde)} de {d.depois.valeDesde.slice(0, 4)}. O relatório que já começou fica como estava.</Aviso>{/if}{/snippet}

{#if erro && !r}<Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
{:else if !r || !d || !lista}<Estado tipo="carregando" linhas={6} />
{:else}
  {#if campo && celular}<!-- no celular, o formulário toma a tela -->
  {:else if doRateio && celular}<!-- idem -->
  {:else if rateio}
    {#if celular}
      <div class="sem-pilulas"><Cartao><ul class="linhas">
        {#each r.departamentos as x (x.id)}{@const g = x.rateios[0]}<li><span class="tx"><strong>{x.sigla}</strong><small>{g ? `mensalidade ${mensalidade(g)} · ${g.texto}` : "falta cadastrar"}</small></span>{#if r.editar}<Botao tipo="texto" rotulo="Mudar o rateio: {x.sigla}" onclick={() => (mudandoRateio = x.id)}>{g ? "Mudar" : "Cadastrar"}</Botao>{/if}</li>{/each}
      </ul></Cartao></div>
      <p class="nota">O local é sempre o total menos a Geral. Mudou? Vale no mês seguinte.</p>
    {:else}
      <Cabecalho titulo="O rateio de cada um" sub="quanto do total do mês vai para a Geral; o resto fica no local · a Secretaria Geral muda pela tela">{#snippet acoes()}<Botao icone="voltar" onclick={voltar}>Campos dos departamentos</Botao>{/snippet}</Cabecalho>
      <div class="duas larga">
        <div class="quadro"><table>
          <thead><tr><th scope="col"><span class="sv-escondido">De quem</span></th><th scope="col">Mensalidade</th><th scope="col">Vai para a Geral</th><th scope="col">Exemplo: R$ 200,00</th><th scope="col"><span class="sv-escondido">Mudar</span></th></tr></thead>
          <tbody>{#each grupos as g (g.nome)}<tr class="grupo"><th scope="colgroup" colspan="5">{g.nome}</th></tr>
            {#each g.itens as x (x.id)}{@const y = x.rateios[0]}<tr><th scope="row"><span class="com-sigla"><Sigla sigla={x.sigla} tam={28} />{x.sigla}</span></th><td>{y ? mensalidade(y) : "—"}</td><td><strong>{y ? y.texto : "falta cadastrar"}</strong></td><td>{y ? exemplo(y) : "—"}</td>
              <td>{#if r.editar}<Botao tipo="texto" rotulo="Mudar o rateio: {x.sigla}" onclick={() => (mudandoRateio = x.id)}>{y ? "Mudar" : "Cadastrar"}</Botao>{/if}</td></tr>{/each}{/each}</tbody>
        </table></div>
        <Cartao titulo="A conta, sempre igual">
          {#snippet direita()}<Etiqueta tom="azul">os {r?.departamentos.length}</Etiqueta>{/snippet}
          <Fatos linhas={[["Mensalidades", "contribuintes × a mensalidade"], ["Total do mês", "mensalidades + ofertas de culto + campanhas + outros"], ["Vai para a Geral", "o rateio"], ["Fica no local", "o total − a Geral"]]} />
          <p class="nota">Ninguém digita a Geral nem o local: é conta. Mudou o rateio? Vale a partir do mês seguinte.{#if porContribuinte.length}{" "}O exemplo da {juntar(porContribuinte)} é com {CONTRIBUINTES_DO_EXEMPLO} contribuintes.{/if}</p>
        </Cartao>
      </div>
    {/if}
  {:else if celular}
    <Abas itens={r.departamentos.map((x) => ({ chave: x.id, rotulo: marca(x.sigla), nota: x.sigla }))} ativa={d.id} onescolher={(id) => (escolhido = id)} rotulo="De quem são os campos" cabem={4} />
    <Cartao titulo="Os campos da {d.sigla}">
      {#snippet direita()}<Etiqueta tom="azul">{lista.campos.length}</Etiqueta>{/snippet}
      <ul class="linhas">{#each lista.campos as c (c.nome)}<li>{#if c.mudavel && r.editar}<button type="button" class="linha" aria-label="Mudar o campo: {c.rotulo}" onclick={() => (campo = c)}>{@render conteudo(c)}</button>{:else}<div class="linha">{@render conteudo(c)}</div>{/if}</li>{/each}</ul>
    </Cartao>
    {#if r.editar}<Botao tipo="ouro" icone="mais" largo onclick={() => (campo = "novo")}>Campo novo</Botao>{/if}
    <Botao icone="balanca" largo onclick={() => ir({ tela: "campos", rateio: true })}>O rateio de cada um</Botao>
    {@render quandoVale()}{@render iguais()}
  {:else}
    <Cabecalho titulo="Campos dos departamentos" sub="o que cada relatório pede; a Secretaria Geral muda pela tela, sem programador">
      {#snippet acoes()}<Botao icone="balanca" onclick={() => ir({ tela: "campos", rateio: true })}>O rateio de cada um</Botao>{#if r?.editar}<Botao tipo="ouro" icone="mais" onclick={() => (campo = "novo")}>Campo novo</Botao>{/if}{/snippet}
    </Cabecalho>
    <div class="duas">
      <Cartao titulo="Os {r.departamentos.length}"><ul class="oito">
        {#each r.departamentos as x (x.id)}{@const l = x.depois ?? x.formulario}<li><button type="button" class:sel={x.id === d.id} aria-current={x.id === d.id ? "true" : undefined} onclick={() => (escolhido = x.id)}><Sigla sigla={x.sigla} tam={30} /><span class="tx"><strong>{x.sigla}</strong><small>{l.campos.length} campos · desde {mesCurto(l.valeDesde)}/{l.valeDesde.slice(0, 4)}</small></span></button></li>{/each}
      </ul></Cartao>
      <div class="col">
        <div class="quadro"><div class="alto"><h2>Os campos da {d.sigla}</h2><Etiqueta tom="azul">{lista.campos.length}</Etiqueta></div><table>
          <thead><tr><th scope="col">Campo</th><th scope="col">Grupo</th><th scope="col">De onde vem</th><th scope="col">Tipo</th><th scope="col"><span class="sv-escondido">Mudar</span></th></tr></thead>
          <tbody>{#each lista.campos as c (c.nome)}<tr><th scope="row">{c.rotulo}</th><td>{NOME_DO_GRUPO[c.grupo]}</td><td>{@render origem(c)}</td><td>{NOME_DO_TIPO[c.tipo]}</td><td>{#if c.mudavel && r.editar}<Botao tipo="texto" rotulo="Mudar o campo: {c.rotulo}" onclick={() => (campo = c)}>Mudar</Botao>{/if}</td></tr>{/each}</tbody>
        </table></div>
        {@render quandoVale()}{@render iguais()}
      </div>
    </div>
  {/if}
  {#if campo}<FormularioDoCampo {d} campo={campo === "novo" ? null : campo} {celular} onfechar={() => (campo = null)} onguardou={guardou} />{/if}
  {#if doRateio}<FormularioDoRateio d={doRateio} {celular} onfechar={() => (mudandoRateio = 0)} onguardou={guardou} />{/if}
{/if}
{#snippet conteudo(c: CampoDaRegra)}<span class="tx"><strong>{c.rotulo}</strong><small>{NOME_DO_GRUPO[c.grupo]} · {NOME_DO_TIPO[c.tipo]}</small></span>{@render origem(c)}{/snippet}

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2.6fr); gap: 14px; align-items: start; }
  .larga { grid-template-columns: minmax(0, 2.6fr) minmax(0, 1fr); }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .oito, .linhas { list-style: none; margin: 0 -16px; padding: 0; }
  .oito button, .linha, .linhas li:not(:has(.linha)) { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 5px 16px 5px 13px; border: 0; border-left: 3px solid transparent; background: transparent; text-align: left; }
  .oito li + li, .linhas li + li, .linhas li + li:not(:has(.linha)) { border-top: 1px solid var(--sv-linha); }
  button.linha, .oito button { cursor: pointer; }
  .oito button:hover, button.linha:hover { background: var(--sv-campo); }
  .oito .sel, .oito .sel:hover { background: var(--sv-alerta-fundo); border-left-color: var(--sv-ouro); }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .tx strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); overflow-wrap: anywhere; }
  .tx small { font-size: 12px; color: var(--sv-suave); }
  .quadro { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  .alto { display: flex; align-items: center; gap: 10px; padding: 11px 14px; }
  .alto h2 { flex: 1; font-size: 16px; font-weight: 700; color: var(--sv-titulo); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; color: var(--sv-texto); }
  th, td { padding: 2px 14px; height: 34px; text-align: left; }
  .larga th, .larga td { height: 40px; }
  thead th { font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  .larga td { white-space: nowrap; }
  .larga th, .larga td { padding-inline: 10px; }
  .larga thead th { white-space: nowrap; }
  tbody tr { border-top: 1px solid var(--sv-linha); }
  tbody th { font-weight: 600; color: var(--sv-titulo); }
  td strong { color: var(--sv-titulo); }
  .grupo th { font-weight: 800; color: var(--sv-suave); font-size: 12.5px; }
  .com-sigla { display: flex; align-items: center; gap: 9px; }
  .nota { font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
</style>
