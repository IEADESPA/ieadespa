<!-- A Tesouraria Geral recebe o repasse e dá o recibo (rodada 27, "r27-repasse", opção 1, os perfis "semana" e "fim"): os repasses do mês no alto
     e os passos numerados, cada um com a conta pronta — 1. o que a congregação lançou; 2. o Pix; 3. a espécie, contada na hora (o caixa digita);
     4. aceitar e dar o recibo (a miniatura do papel e "Ver o recibo inteiro"); 5. no último do mês, o relatório que fecha (sai do saldo só a parte
     da Geral). No celular, os 4 primeiros numa lista e o 5º embaixo.
     O 2º passo: o desenho mostra cada Pix "achado no extrato"; o extrato da conta geral entra com a conciliação (parte 7/9). Até lá, a tela mostra
     os Pix lançados para conferir no extrato do banco (diferença anotada no diário). O servidor confere tudo de novo ao aceitar. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icone from "../../../comum/Icone.svelte";
  import { primeiroNome } from "../../../comum/formato";
  import type { DadosDoRecibo, PainelRepasses, PixDoRepasse } from "../../tipos";
  import { emReais, folhaTxt, nomeDoMes, NomeDoMes, reais } from "../../lancamentos";
  import { cartoesDoMes, contaEspecie, reciboCurto, reciboPrevisto, valorDigitado } from "../../repasses";
  import Bola from "./Bola.svelte";
  import Conta from "./Conta.svelte";
  import Passo from "./Passo.svelte";
  import ReciboPapel from "./ReciboPapel.svelte";

  interface Props {
    celular: boolean;
    painel: PainelRepasses;
    /** "agora" na hora de Belém ("quinta, 03/12/2026, 10h20") */
    quando: string;
    /** quem está aceitando (o nome da sessão), para a prévia do recibo */
    quem: string;
    seletor: Snippet;
    gravando: boolean;
    erro: string;
    onaceitar: (entregue: string) => void;
    onprevia: (d: DadosDoRecibo) => void;
  }
  let { celular, painel, quando, quem, seletor, gravando, erro, onaceitar, onprevia }: Props = $props();

  let entregue = $state("");
  const R = $derived(painel.esperando!);
  const C = $derived(painel.congregacao?.nome ?? "");
  const mes = $derived(nomeDoMes(R.mes));
  const ent = $derived(valorDigitado(entregue));
  const esp = $derived(contaEspecie(R.especie, ent));
  const rec = $derived(R.pix + (ent ?? 0));
  const f = $derived(R.ultimo ? R.fechamento : null);
  const antes = $derived((painel.naGeral ?? 0) + (ent ?? 0));
  const quemTrouxe = $derived(R.mandadoPor ? primeiroNome(R.mandadoPor) : "");
  const cartoes = $derived(cartoesDoMes(painel.repasses ?? []));
  /** o próximo repasse do mês, quando o de agora não é o último (o cartão "depois") */
  const proximo = $derived(cartoes.find((c) => c.estado === "depois") ?? null);
  const nRepasses = $derived((painel.repasses ?? []).length);
  const restoPix = $derived(R.pix - R.pixes.reduce((t, x) => t + x.valor, 0));
  const previa = $derived(reciboPrevisto(painel, ent, quem, location.host));
  const textoBotao = $derived(f ? `Aceitar, fechar ${mes} e dar o recibo` : "Aceitar e dar o recibo");

  const diaHora = (x: PixDoRepasse): string => (x.dia ? `${x.dia.slice(8, 10)}/${x.dia.slice(5, 7)}` : "—");
  function digitar(v: string): void { entregue = v.replace(/[^\d.,]/g, "").slice(0, 14); }
</script>

{#snippet campoEspecie(larg: number, rs: boolean)}
  <label class="caixa" style:width="{larg}px">
    {#if rs}<span class="rs" aria-hidden="true">R$</span>{/if}
    <input class="entrada" value={entregue} inputmode="decimal" autocomplete="off" placeholder="0,00"
      aria-label="Quanto foi entregue em espécie, contado agora" oninput={(e) => digitar((e.currentTarget as HTMLInputElement).value)}
      onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); onaceitar(entregue); } }} />
  </label>
{/snippet}
{#snippet campoGrande()}{@render campoEspecie(130, true)}{/snippet}

{#snippet mesNoAlto()}
  <div class="mes" class:cel={celular}>
    {#if !celular}<span class="mes-tit">{NomeDoMes(R.mes)} de {C}{#if painel.comoRepassa}<br /><span>repassa {painel.comoRepassa}</span>{/if}</span>{/if}
    {#each cartoes as c (c.id)}
      <div class="cartao-mes" class:agora={c.estado === "agora"}>
        <Bola n={c.numero} estado={c.estado} marca tam={20} />
        <div class="cm-txt"><strong>{celular ? c.curto : c.titulo}</strong>{#if !celular}<span>{c.sub}</span>{/if}</div>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet botao()}
  <button type="button" class="ouro" disabled={gravando} aria-busy={gravando} onclick={() => onaceitar(entregue)}><Icone nome="check" tam={18} traco={2.2} />{textoBotao}</button>
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
{/snippet}

{#if celular}
  <div class="pilha">
    {@render seletor()}
    {@render mesNoAlto()}
    <section class="cartao lista-cel" aria-label="{C} · {R.periodo}">
      <h2>{C} · {R.periodo}</h2>
      <div class="lc"><Bola n={1} estado="ok" tam={22} /><div class="lc-txt"><strong>Lançado</strong><span>Pix {reais(R.pix)} · espécie {reais(R.especie)}</span></div><span class="v">{emReais(R.lancado)}</span></div>
      <div class="lc"><Bola n={2} estado="ok" tam={22} /><div class="lc-txt"><strong>Pix: {R.nPix} {R.nPix === 1 ? "lançado" : "lançados"}</strong><span>confira no extrato da conta geral</span></div><span class="v verde">{reais(R.pix)}</span></div>
      <div class="lc"><Bola n={3} estado="ok" tam={22} /><div class="lc-txt"><strong>Espécie: {quemTrouxe ? `${quemTrouxe} entregou` : "entregue"}</strong><span>{esp.bate ? "bate com o lançado" : esp.fica < 0 ? `${reais(-esp.fica)} a mais, do que tinha ficado` : `ficam ${reais(esp.fica)} com ${C}`}</span></div>{@render campoEspecie(92, false)}</div>
      <div class="lc"><Bola n={4} estado="agora" tam={22} /><div class="lc-txt"><strong>Recebido neste repasse</strong><span>recibo {reciboCurto(R.reciboPrevisto)} · uma via, com o QR</span></div><span class="v grande">{emReais(rec)}</span></div>
    </section>
    {#if f}
      <section class="cartao quinto" aria-label="O relatório de {mes} fecha">
        <h2>5. O relatório de {mes} fecha</h2>
        <Conta fs={12.5} alt={24} linhas={[{ op: "", rotulo: "Arrecadado no mês", valor: f.arrecadado }, { op: "−", rotulo: "Despesas congregacionais", valor: f.despesas },
          { op: "=", rotulo: "Líquido", valor: f.liquido }, { op: "", rotulo: "A parte da Geral do mês (60%)", valor: f.parteGeral, forte: true },
          { op: "", rotulo: `Fica de ${C} na Geral`, valor: antes - R.fixas - R.parteGeral }]} />
      </section>
    {:else}
      <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>Não é o último do mês:</strong> o relatório só fecha no {proximo ? `repasse de ${proximo.curto}` : `último repasse de ${mes}`}. {#if R.fixas}Antes de dividir, saem {emReais(R.fixas)} de despesas congregacionais.{" "}{/if}Do saldo sai {R.fixas ? "também" : "só"} a parte da Geral deste repasse ({emReais(R.parteGeral)}).</p></div>
    {/if}
    {@render botao()}
  </div>
{:else}
  <div class="pilha">
    <header class="cab-pag">
      <div class="textos"><h1>Receber o repasse: {C}</h1><p>o {R.numero}º de {mes} ({R.periodo}){R.ultimo ? ", o último do mês" : ""} · {quando}</p></div>
      <div class="acoes">{@render seletor()}</div>
    </header>
    {@render mesNoAlto()}
    <div class="dois">
      <div class="col">
        <Passo n={1} estado="ok" titulo="O que {C} lançou" sub="{R.periodo} · em Pix {emReais(R.pix)} e em espécie {emReais(R.especie)}">
          <Conta linhas={[{ op: "", rotulo: "Dízimos", valor: R.dizimos }, { op: "+", rotulo: "Oferta de culto", valor: R.ofertaCulto },
            { op: "+", rotulo: "Oferta voluntária", valor: R.ofertaVoluntaria }, { op: "=", rotulo: "Lançado no período", valor: R.lancado }]} />
        </Passo>
        <Passo n={2} estado="ok" titulo="O Pix: {R.nPix} {R.nPix === 1 ? 'lançado' : 'lançados'}, para conferir no extrato" sub="sem comprovante pelo telefone">
          {#snippet dir()}<span class="num verde">{emReais(R.pix)}</span>{/snippet}
          <div class="pixes">
            {#each R.pixes as x (x.folha)}
              <div class="pl"><span class="d">{diaHora(x)}</span><strong>{x.quem}</strong><span class="n">{reais(x.valor)}</span><span class="fo">folha {folhaTxt(x.folha)}</span></div>
            {/each}
            {#if R.nPix > R.pixes.length}<div class="pl resto"><span>+ {R.nPix - R.pixes.length} Pix</span><span class="n">{reais(restoPix)}</span></div>{/if}
            {#if !R.nPix}<p class="nota">Nenhum Pix neste repasse: tudo em espécie.</p>{/if}
          </div>
          <span class="nota">O extrato da conta geral entra no sistema com a conciliação: até lá, confira cada Pix no extrato do banco. Cada Pix entra no saldo de {C} quando é lançado.</span>
        </Passo>
        <Passo n={3} estado="ok" titulo="A espécie: contada na hora" sub="o caixa conta o que {R.mandadoPor ?? C} trouxe e digita">
          <Conta alt={esp.fica ? 28 : 30} linhas={[{ op: "", rotulo: "Lançado em espécie", valor: R.especie },
            { op: "−", rotulo: `${quemTrouxe || C} entregou (contado agora)`, campo: campoGrande },
            { op: "=", rotulo: esp.bate ? `Bate: nada fica com ${C}` : esp.fica < 0 ? `A mais: do que tinha ficado com ${C}` : `Fica com ${C}, em espécie`, valor: Math.abs(esp.fica), cor: esp.bate ? "verde" : "ouro" }]} />
          {#if ent !== null && esp.fica > 0}<span class="nota">O recibo diz quanto ficou. Não é dívida: o gasto desse dinheiro não se lança, e a parte da Geral continua sobre tudo o que entrou.</span>{/if}
        </Passo>
      </div>
      <div class="col">
        <Passo n={4} estado="agora" titulo="Aceitar e dar o recibo" sub="recibo {reciboCurto(R.reciboPrevisto)} · uma via, com as assinaturas e o QR">
          <div class="p4">
            <button type="button" class="mini" aria-label="Ver o recibo inteiro" onclick={() => onprevia(previa)}><ReciboPapel d={previa} largura={92} /></button>
            <div class="p4-txt">
              <Conta linhas={[{ op: "", rotulo: "O Pix (já estava no saldo)", valor: R.pix }, { op: "+", rotulo: "A espécie, que entra agora", valor: ent ?? 0 },
                { op: "=", rotulo: "Recebido neste repasse", valor: rec }]} />
              <button type="button" class="link" onclick={() => onprevia(previa)}>Ver o recibo inteiro ›</button>
            </div>
          </div>
        </Passo>
        {#if f}
          <Passo n={5} estado="depois" titulo="O último de {mes}: o relatório fecha" sub={R.fixas ? "ao aceitar, saem do saldo as despesas e a parte da Geral" : `ao aceitar, sai do saldo de ${C} só a parte da Geral deste repasse`}>
            <Conta linhas={[{ op: "", rotulo: `Arrecadado em ${mes} (${nRepasses} ${nRepasses === 1 ? "repasse" : "repasses"})`, valor: f.arrecadado },
              { op: "−", rotulo: "Despesas congregacionais", valor: f.despesas }, { op: "=", rotulo: "Líquido", valor: f.liquido },
              { op: "", rotulo: "A parte da Geral do mês (60% do líquido)", valor: f.parteGeral, forte: true }]} />
            <div class="saldo"><Icone nome="banco" tam={16} traco={2.2} /><span>Saldo de {C} na Geral: <strong>{emReais(antes)}{R.fixas ? ` − ${emReais(R.fixas)}` : ""} − {emReais(R.parteGeral)} = {emReais(antes - R.fixas - R.parteGeral)}</strong>, que já são dela.</span></div>
          </Passo>
        {:else}
          <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>Ainda não é o último de {mes}.</strong> O relatório só fecha {proximo ? `no ${proximo.numero}º repasse (${proximo.curto})` : "no último repasse do mês"}. {#if R.fixas}Antes de dividir, saem deste repasse {emReais(R.fixas)} de despesas congregacionais.{" "}{/if}Do saldo de {C} na Geral sai {R.fixas ? "também" : "só"} a parte da Geral deste repasse ({emReais(R.parteGeral)}); a espécie de hoje soma.</p></div>
        {/if}
        {@render botao()}
      </div>
    </div>
  </div>
{/if}

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .pilha { display: flex; flex-direction: column; gap: 12px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .acoes { display: flex; gap: 10px; align-items: center; flex: none; }
  .mes { display: flex; align-items: center; gap: 8px; }
  .mes.cel { gap: 6px; }
  .mes-tit { font-size: 12.5px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; line-height: 1.25; }
  .mes-tit span { font-weight: 400; color: var(--sv-suave); }
  .cartao-mes { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 10px; border: 1px solid var(--sv-borda); background: var(--sv-sup); }
  .cel .cartao-mes { padding: 5px 8px; }
  .cartao-mes.agora { background: #FFF4D1; border-color: #FFB800; }
  :global(html[data-tema="escuro"]) .cartao-mes.agora { background: #3A2E0B; }
  .cm-txt { min-width: 0; line-height: 1.2; display: flex; flex-direction: column; }
  .cm-txt strong { font-size: 12.5px; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cm-txt span { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dois { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .num { font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 700; font-size: 14px; color: var(--sv-titulo); }
  .verde { color: #166534; }
  :global(html[data-tema="escuro"]) .verde { color: #86EFAC; }
  .pixes { display: flex; flex-direction: column; }
  .pl { display: grid; grid-template-columns: 52px minmax(0, 1fr) 80px 82px; gap: 8px; align-items: center; min-height: 25px; border-top: 1px solid var(--sv-linha); font-size: 12.5px; color: var(--sv-texto); }
  .pl .d { color: var(--sv-suave); font-variant-numeric: tabular-nums; }
  .pl strong { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--sv-titulo); font-weight: 600; }
  .pl .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .pl .fo { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; }
  .pl.resto { grid-template-columns: minmax(0, 1fr) auto; font-size: 12px; color: var(--sv-suave); min-height: 24px; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  /* a caixa da espécie (o r27Entrada): no notebook o "R$" fica dentro, junto do número */
  .caixa { height: 32px; border: 1.5px solid #0A2342; border-radius: 8px; background: var(--sv-campo); padding: 0 10px; box-sizing: border-box; flex: none;
    display: inline-flex; align-items: center; justify-content: flex-end; gap: 4px; font-size: 14px; font-weight: 700; color: var(--sv-titulo); cursor: text; }
  .caixa:focus-within { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  :global(html[data-tema="escuro"]) .caixa { border-color: #FFC933; }
  .rs { flex: none; }
  .entrada { field-sizing: content; flex: 0 1 auto; min-width: 3ch; height: 100%; border: 0; background: transparent; padding: 0; text-align: right; font: inherit;
    color: inherit; font-variant-numeric: tabular-nums; outline: none; }
  .entrada::placeholder { color: var(--sv-suave); font-weight: 500; }
  .p4 { display: flex; gap: 12px; align-items: center; }
  .mini { border: 0; padding: 0; background: transparent; border-radius: 4px; flex: none; }
  .mini:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  .p4-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .link { border: 0; background: transparent; padding: 0; text-align: left; font-size: 12.5px; font-weight: 700; color: var(--sv-link); }
  .saldo { display: flex; align-items: center; gap: 9px; padding: 7px 10px; border-radius: 10px; background: #DDF3EF; font-size: 12.5px; color: var(--sv-texto); line-height: 1.35; }
  .saldo :global(svg) { color: var(--fin-forte); flex: none; }
  .saldo span { flex: 1; min-width: 0; }
  .saldo strong { color: var(--sv-titulo); }
  :global(html[data-tema="escuro"]) .saldo { background: #0F3D3A; }
  .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto);
    background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-info strong { color: var(--sv-titulo); }
  .ouro { height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: flex; align-items: center;
    justify-content: center; gap: 8px; white-space: nowrap; }
  .ouro:disabled { opacity: .6; cursor: default; }
  .erro { font-size: 12.5px; font-weight: 600; color: var(--sv-atr); background: var(--sv-atr-fundo); padding: 8px 10px; border-radius: 10px; line-height: 1.4; }
  /* o celular */
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; display: flex; flex-direction: column; }
  .lista-cel { padding: 9px 12px 4px; gap: 2px; }
  .cartao h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .lc { display: flex; align-items: center; gap: 9px; min-height: 42px; border-top: 1px solid var(--sv-linha); }
  .lista-cel h2 + .lc { border-top: 0; }
  .lc-txt { flex: 1; min-width: 0; line-height: 1.25; display: flex; flex-direction: column; }
  .lc-txt strong { font-size: 13px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lc-txt span { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .v { font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 700; font-size: 13.5px; color: var(--sv-titulo); }
  .v.grande { font-size: 14px; }
  .v.verde { color: #166534; }
  :global(html[data-tema="escuro"]) .v.verde { color: #86EFAC; }
  .quinto { padding: 9px 12px; gap: 4px; }
</style>
