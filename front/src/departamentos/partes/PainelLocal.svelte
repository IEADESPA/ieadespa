<!-- O painel do líder local (r39-painel, "lucas"): o prazo, o que falta para enviar, o dinheiro pela regra, as pessoas dele e o mês de antes. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { avisarFalha } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { emReais } from "../../financeiro/lancamentos";
  import { lerRelatorio } from "../acoes";
  import { ir, trocarMes } from "../estado.svelte";
  import { foco, gente, passosDoLocal, passosDoMes, prazoDeAgora, Prazo, diasAte, mudou } from "../painel";
  import { caminho, contaDoMes, diaDaSemana, faltaParaEnviar, mesDeAntes, mostrar, quando, SITUACAO } from "../relatorio";
  import type { ItemDoPainel, PainelDoMes, RelatorioDoMes } from "../tipos";
  import Barras from "./Barras.svelte";
  import Caminho from "./Caminho.svelte";
  import EscolhaDoMes from "./EscolhaDoMes.svelte";
  import Etiqueta from "./Etiqueta.svelte";
  import Faixa from "./Faixa.svelte";
  import Fatos from "./Fatos.svelte";
  import Numeros from "./Numeros.svelte";
  import Origem from "./Origem.svelte";
  import Sigla from "./Sigla.svelte";
  import Situacao from "./Situacao.svelte";

  let { d, celular }: { d: PainelDoMes; celular: boolean } = $props();
  const dep = $derived(d.departamentos[0]), cong = $derived(d.congregacoes[0]), item = $derived<ItemDoPainel | undefined>(d.itens?.[0]), nomeMes = $derived(mesLongo(d.mes)), Mes = $derived(nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1));
  const passado = $derived(d.mes > "2027-01" ? mesDeAntes(d.mes) : null);
  let r = $state.raw<RelatorioDoMes | null>(null), antes = $state.raw<RelatorioDoMes | null>(null), erro = $state("");
  async function ler() {
    erro = "";
    const k = { departamento: dep?.id ?? 0, congregacao: cong?.id ?? 0 };
    const [x, y] = await Promise.all([lerRelatorio({ ...k, mes: d.mes }), passado ? lerRelatorio({ ...k, mes: passado }) : null]);
    if (!x.ok) { erro = x.mensagem || "Não deu para abrir o seu relatório agora."; avisarFalha(x); return; }
    antes = y?.ok ? y.dados : null;
    r = x.dados;
  }
  void ler();

  const conta = $derived(r && contaDoMes(r.campos, Object.fromEntries(r.campos.map((c) => [c.nome, c.valor])), r.dinheiro));
  const rascunho = $derived(r?.situacao === "RASCUNHO"), preenche = $derived(!!r?.acoes.includes("GUARDAR"));
  const passos = $derived(r && conta ? passosDoLocal(r, conta) : null);
  const doCadastro = $derived(r?.campos.filter((c) => c.origem === "CADASTRO") ?? []);
  const soma = (x: RelatorioDoMes | null, comeco: string) => (x ? x.eventosEIntegracao.filter((e) => e.nome.startsWith(comeco)).reduce((s, e) => s + e.valor, 0) : null);
  const prazo = $derived(prazoDeAgora(d));
  /** quantos são: as pessoas do cadastro ou, na secretaria, o primeiro número que ela conta */
  const quantosSao = $derived.by(() => {
    if (!r) return null;
    const nomes = doCadastro.length ? doCadastro.map((c) => c.nome) : r.campos.filter((c) => c.grupo === "CONTAGEM").slice(0, 1).map((c) => c.nome), total = (x: RelatorioDoMes) => x.campos.filter((c) => nomes.includes(c.nome)).reduce((s, c) => s + c.valor, 0);
    if (!nomes.length) return null;
    const agora = total(r), velho = antes && antes.situacao !== "RASCUNHO" ? total(antes) : null;
    return { rotulo: doCadastro.length ? gente(dep?.sigla ?? "") : r.campos.find((c) => c.nome === nomes[0])?.rotulo ?? "", valor: agora.toLocaleString("pt-BR"),
      nota: velho === null ? (doCadastro.length ? "do cadastro" : "") : `${agora === velho ? "igual a" : `${mudou(agora, velho)} desde`} ${mesLongo(passado ?? "")}${doCadastro.length ? " (do cadastro)" : ""}` };
  });
  const enviadoAntes = $derived(antes && antes.situacao !== "RASCUNHO" ? antes : null);
  const dinheiro = $derived.by((): [string, string][] => {
    if (!r || !conta) return [];
    const partes = r.campos.filter((c) => c.grupo === "FINANCEIRO" && c.tipo === "MOEDA").map((c) => [c.rotulo.toLowerCase(), c.nome === "mensalidades" ? conta.mensalidades : c.valor] as const).filter(([, v]) => v > 0);
    return [["Entradas", `${emReais(conta.total)}${partes.length ? ` (${partes.map(([n, v]) => `${n} ${mostrar("MOEDA", v)}`).join(" · ")})` : ""}`],
      ["Vai para a Geral", conta.semRegra ? "a Secretaria Geral ainda não cadastrou o rateio" : `${emReais(conta.geral ?? 0)}${conta.geral && r.dinheiro.regra ? ` (${r.dinheiro.regra})` : ""}`],
      ["Fica no local", conta.semRegra ? "—" : `${emReais(conta.local ?? 0)}${conta.local ? (r.dinheiro.naContaDaIgreja ? ", na conta da igreja" : ", no caixa do local") : ""}`]];
  });
  const aceite = $derived(antes?.trilha.filter((p) => p.acao === "ACEITOU").at(-1)?.quando ?? null);
  const abrir = () => ir({ tela: "relatorio", departamento: dep?.id ?? null, congregacao: cong?.id ?? null });
  const verAntes = () => { if (!passado) return; abrir(); trocarMes(passado); };
</script>

{#if !celular}
  <Cabecalho titulo="A {dep?.sigla} de {cong?.nome} · {nomeMes}" sub="o seu relatório do mês · hoje, {diaDaSemana(d.hoje)}/{d.hoje.slice(0, 4)}">
    {#snippet acoes()}<span class="sua"><Icone nome="cadeado" tam={15} traco={2} /><span><small>A sua congregação</small><strong>{cong?.nome}</strong></span></span><EscolhaDoMes />{/snippet}
  </Cabecalho>
{/if}
{#if erro}<Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
{:else if !r || !conta || !passos}<Estado tipo="carregando" linhas={5} />
{:else}
  {#if celular && rascunho && preenche}<Aviso tom="alerta"><strong>O prazo é {diasAte(d.hoje, prazo.limite) === 0 ? "hoje, " : diasAte(d.hoje, prazo.limite) === 1 ? "amanhã, " : ""}{diaDaSemana(prazo.limite)}.</strong> {faltaParaEnviar(r, conta)}</Aviso>{/if}
  {#if !celular}
    <Numeros {celular} itens={[
      { rotulo: d.vezDe === "LOCAL" ? "O seu prazo" : prazo.rotulo, valor: Prazo(d.hoje, prazo.limite), nota: d.vezDe === "LOCAL" ? "depois, a área confere" : prazo.nota, tom: d.vezDe === "LOCAL" && rascunho ? "ouro" : "" },
      ...(quantosSao ? [quantosSao] : []),
      { rotulo: "Entradas do mês", valor: emReais(conta.total), nota: enviadoAntes ? `${mesLongo(passado ?? "")}: ${emReais(enviadoAntes.dinheiro.total)}` : "" },
      { rotulo: "Integrações", valor: String(soma(r, "integracao")), nota: enviadoAntes ? `${mesLongo(passado ?? "")}: ${soma(enviadoAntes, "integracao")}` : "" }]} />
  {/if}
  <div class:duas={!celular}>
    <div class="col">
      <Cartao titulo={!rascunho ? `${Mes}: ${SITUACAO[r.situacao].rotulo}` : !item?.comecou ? `${Mes}: ainda não começou` : passos.faltam === 0 ? `${Mes}: pronto para enviar` : passos.faltam === 1 ? `${Mes}: falta só 1 coisa` : `${Mes}: faltam ${passos.faltam} coisas`}>
        {#snippet direita()}{#if item}<Situacao i={item} />{/if}{/snippet}
        <Caminho passos={rascunho ? passos.passos : caminho(r)} />
        {#if preenche}<Botao tipo="ouro" largo icone={passos.soAFoto ? "camera" : "lapis"} onclick={abrir}>{passos.soAFoto ? "Pôr a foto do Pix e enviar" : !item?.comecou ? "Começar o relatório" : passos.faltam === 0 ? "Conferir e enviar" : "Continuar o relatório"}</Botao>
        {:else if r.acoes.includes("CORRIGIR_DINHEIRO")}<Botao tipo="ouro" largo icone="alerta" onclick={abrir}>Corrigir o dinheiro</Botao>
        {:else}<Botao largo icone="doc" onclick={abrir}>Ver o relatório</Botao>{/if}
      </Cartao>
      {#if antes && !celular}{@render osAnteriores(antes)}{/if}
    </div>
    <div class="col">
      <Cartao titulo="O dinheiro de {nomeMes}">{#snippet direita()}<Etiqueta tom="roxo">pela regra</Etiqueta>{/snippet}<Fatos linhas={dinheiro} /></Cartao>
      {#if doCadastro.length}<Cartao titulo="{/^(as|a) |^$/.test(foco(dep?.sigla ?? '')) ? 'As suas' : 'Os seus'} {gente(dep?.sigla ?? '').toLowerCase()}">{#snippet direita()}<Origem de="cad" />{/snippet}
        <Barras itens={doCadastro.map((c) => ({ rotulo: c.rotulo, valor: c.valor }))} /><p class="nota">Mudou alguém? A secretaria acerta no cadastro de Membros.</p></Cartao>{/if}
      {#if antes && celular}{@render osAnteriores(antes)}{/if}
    </div>
  </div>
  {#if !celular}<Faixa passos={passosDoMes(d)} />{/if}
{/if}

{#snippet osAnteriores(a: RelatorioDoMes)}
  <Cartao titulo="Os meses anteriores">
    <div class="antes"><Sigla sigla={dep?.sigla ?? ""} tam={32} />
      <span class="tx"><strong>{mesLongo(a.mes).charAt(0).toUpperCase() + mesLongo(a.mes).slice(1)} de {a.mes.slice(0, 4)}</strong><small>{aceite ? `aceito pela Secretaria Geral em ${quando(aceite).slice(0, 5)}` : a.enviadoEm ? `enviado em ${quando(a.enviadoEm).slice(0, 5)}` : "não foi enviado"}{a.mes === "2027-01" ? " · o primeiro no sistema" : ""}</small></span>
      <Etiqueta tom={SITUACAO[a.situacao].tom}>{SITUACAO[a.situacao].rotulo}</Etiqueta><button type="button" onclick={verAntes} aria-label="Ver {mesLongo(a.mes)}">Ver</button></div>
  </Cartao>
{/snippet}

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  :global(.celular) .col + .col { margin-top: 10px; }
  .sua { display: flex; align-items: center; gap: 10px; padding: 5px 14px; border: 1px solid var(--sv-borda); border-radius: 12px; background: var(--sv-campo); color: var(--sv-suave); min-height: 44px; }
  .sua > span { display: flex; flex-direction: column; line-height: 1.2; }
  .sua small { font-size: 12px; } .sua strong { font-size: 14.5px; color: var(--sv-titulo); }
  .antes { display: flex; align-items: center; gap: 10px; }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .tx strong { font-size: 14px; font-weight: 600; color: var(--sv-titulo); } .tx small, .nota { font-size: 12.5px; color: var(--sv-suave); }
  .antes button { border: 0; background: transparent; color: var(--sv-link); font-size: 13.5px; font-weight: 700; padding: 6px 0; cursor: pointer; position: relative; }
  .antes button::after { content: ""; position: absolute; inset: -6px -10px; }
</style>
