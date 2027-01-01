<!-- CRIAR OUTRO DEPARTAMENTO OU SECRETARIA (r41-deptos "novo", aprovada em 22/12/2026): o nome, a idade (ou o serviço da secretaria) e o porquê, que fica guardado.
     Com a idade escrita, o servidor diz de quem ela já é e quantas pessoas mudam (GET departamentos-igreja/previa). No celular, a mesma tela em coluna. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Vai from "../../comum/Vai.svelte";
  import { pedir } from "../../comum/api";
  import { dataBr, numero } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import Abas from "../../departamentos/partes/Abas.svelte";
  import CampoCaixa from "../../estrutura/partes/CampoCaixa.svelte";
  import { ir } from "../estado.svelte";

  interface Choque { readonly nome: string; readonly curto: string; readonly faixa: string; readonly saem: number; readonly fica: string }
  interface Previa { readonly recusa?: string; readonly choques?: readonly Choque[]; readonly semDepartamento?: number; readonly total?: number }
  let { celular }: { celular: boolean } = $props();

  let tipo = $state<"DEPARTAMENTO" | "SECRETARIA_ADJUNTA">("DEPARTAMENTO");
  let nome = $state(""), de = $state(""), ate = $state(""), paraQuem = $state("TODOS"), servico = $state(""), porQue = $state("");
  const secretaria = $derived(tipo === "SECRETARIA_ADJUNTA");
  const soNumero = (v: string) => v.replace(/\D/g, "").slice(0, 3);
  const hoje = new Date();
  const dia = dataBr(`${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`);

  // de quem já é a idade escrita: pergunta quando a pessoa para de digitar
  let previa = $state<Previa | null>(null);
  $effect(() => {
    const q = `de=${de}&ate=${ate}&paraQuem=${paraQuem}`;
    previa = null;
    if (secretaria || !de || !ate) return;
    const ctl = new AbortController();
    const espera = setTimeout(async () => {
      const r = await pedir<Previa>(`/departamentos-igreja/previa?${q}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      previa = r.ok ? r.dados : { recusa: r.mensagem };
    }, 400);
    return () => { clearTimeout(espera); ctl.abort(); };
  });

  // os quatro da Igreja, com o artigo de cada um; o criado pela tela, pelo nome
  const ARTIGO: Record<string, { de: string; fica: string }> = { Crianças: { de: "das", fica: "As Crianças ficam" }, Mocidade: { de: "da", fica: "A Mocidade fica" },
    Senhoras: { de: "das", fica: "As Senhoras ficam" }, Homens: { de: "dos", fica: "Os Homens ficam" } };
  const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const pessoas = (n: number) => `${numero(n)} ${n === 1 ? "pessoa" : "pessoas"}`;
  const jaE = (c: Choque) => (c.faixa ? `${maiuscula(c.faixa)} já é ${ARTIGO[c.curto]?.de ?? "de"} ${c.curto}.` : `${ARTIGO[c.curto] ? maiuscula(ARTIGO[c.curto]?.de ?? "") : "De"} ${c.curto} também sai gente.`);
  const depois = (c: Choque) => {
    const sai = c.saem ? `Se criar, ${pessoas(c.saem)} ${c.saem === 1 ? "sai" : "saem"} ${/^União /.test(c.nome) ? "da" : "de"} ${c.nome} e ${c.saem === 1 ? "passa" : "passam"} para o novo.` : "Hoje não há ninguém dessa idade.";
    return `${sai}${c.faixa && c.fica ? ` ${ARTIGO[c.curto]?.fica ?? `${c.nome} fica`} ${c.fica.replace(/^(mulheres|homens), /, "")}.` : ""}`;
  };

  let erro = $state("");
  let enviando = $state(false);
  async function criar() {
    if (enviando) return;
    enviando = true; erro = "";
    const r = await pedir<{ nome: string; passaram: number }>("/departamentos-igreja/criar", { metodo: "POST", corpo: secretaria ? { tipo, nome, servico, porQue } : { tipo, nome, de, ate, paraQuem, porQue } });
    enviando = false;
    if (!r.ok) { if (!r.jaAvisado) erro = r.mensagem; return; }
    ponte().avisar(`${r.dados.nome}: criado.${secretaria ? "" : r.dados.passaram ? ` ${pessoas(r.dados.passaram)} ${r.dados.passaram === 1 ? "passou" : "passaram"} para ele.` : " Ninguém mudou de departamento."}`, "sucesso");
    ir("departamentos");
  }
  const vai = $derived([
    { icone: "pessoas", texto: secretaria ? "Ninguém muda de departamento: a secretaria cuida de um serviço." : "Cada pessoa vai para o departamento da idade dela. Ninguém fica em dois." },
    { icone: "dinheiro", texto: `No Financeiro, ${secretaria ? "ela ganha o centro de custo dela" : "ele ganha o centro de custo dele"}, com saldo zero.` },
    { icone: "relogio", texto: "O porquê fica guardado, com a data e quem criou." },
    { icone: "pasta", texto: "Criou por engano? Enquanto não tiver líder nem relatório, dá para excluir, e as pessoas voltam." }
  ]);
</script>

{#snippet oQueAcontece()}<Cartao titulo="O que acontece se criar"><Vai itens={vai} {celular} /></Cartao>{/snippet}

{#if !celular}
  <Cabecalho titulo="Criar outro departamento ou secretaria" sub={`só a Secretaria Geral · ${dia}`}>
    {#snippet acoes()}<Botao icone="voltar" onclick={() => ir("departamentos")}>Cancelar</Botao>{/snippet}
  </Cabecalho>
{/if}
<div class="duas" class:celular>
  <div class="col">
    <Cartao titulo="O que é">
      <div class="tipos"><Abas rotulo="O que é" itens={[{ chave: "DEPARTAMENTO", rotulo: "Departamento" }, { chave: "SECRETARIA_ADJUNTA", rotulo: "Secretaria" }]} ativa={tipo}
        onescolher={(k) => { tipo = k as typeof tipo; erro = ""; }} /></div>
      <CampoCaixa rotulo="Nome" para="depNome" obrig><input id="depNome" maxlength="60" required autocomplete="off" bind:value={nome} /></CampoCaixa>
      {#if secretaria}
        <CampoCaixa rotulo="Que serviço ela vai fazer?" para="depServico" obrig><input id="depServico" maxlength="100" required autocomplete="off" bind:value={servico} /></CampoCaixa>
      {:else}
        <div class="idade">
          <CampoCaixa rotulo="De (anos)" para="depDe" obrig><input id="depDe" inputmode="numeric" required autocomplete="off" value={de} oninput={(e) => { de = e.currentTarget.value = soNumero(e.currentTarget.value); }} /></CampoCaixa>
          <CampoCaixa rotulo="Até (anos)" para="depAte" obrig><input id="depAte" inputmode="numeric" required autocomplete="off" value={ate} oninput={(e) => { ate = e.currentTarget.value = soNumero(e.currentTarget.value); }} /></CampoCaixa>
          <div class="quem"><CampoCaixa rotulo="Para quem" para="depQuem"><select id="depQuem" bind:value={paraQuem}>
            <option value="TODOS">Homens e mulheres</option><option value="MULHERES">Só mulheres</option><option value="HOMENS">Só homens</option></select></CampoCaixa></div>
        </div>
      {/if}
      <CampoCaixa rotulo="Por que criar" para="depPorQue" nota="fica guardado" obrig texto><textarea id="depPorQue" rows="2" maxlength="500" required bind:value={porQue}></textarea></CampoCaixa>
      {#if !secretaria && !celular}<p class="nota">Se for <strong>secretaria</strong>, no lugar da idade o sistema pergunta: “Que serviço ela vai fazer?”</p>{/if}
    </Cartao>
    <div class="col" aria-live="polite">
      {#if previa?.recusa}<Aviso tom="alerta">{previa.recusa}</Aviso>
      {:else if previa}
        {#each previa.choques ?? [] as c (c.nome)}
          <Aviso tom="alerta"><strong>{jaE(c)}</strong> {celular && previa.choques?.length === 1 ? `${pessoas(c.saem)} ${c.saem === 1 ? "mudaria" : "mudariam"} de departamento.` : depois(c)}</Aviso>
        {/each}
        {#if previa.semDepartamento}<Aviso tom="info">{pessoas(previa.semDepartamento)} sem departamento {previa.semDepartamento === 1 ? "passa" : "passam"} para o novo.</Aviso>{/if}
      {/if}
      {#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
    </div>
    <Botao tipo="ouro" icone="check" largo ocupado={enviando} desligado={!!previa?.recusa} onclick={() => void criar()}>{secretaria ? "Criar a secretaria" : "Criar o departamento"}</Botao>
    {#if celular}<p class="nota">Departamento é sempre por idade. Para casais, coral ou banda, use “Equipes”.</p>{/if}
  </div>
  <div class="col">
    {@render oQueAcontece()}
    {#if !celular}<Aviso><strong>“Departamento de casais”?</strong> O sistema não deixa: casal não é uma idade, e tiraria gente das Senhoras e dos Homens. Casais, coral e banda são “Equipes”.</Aviso>{/if}
  </div>
</div>

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .duas.celular { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .col:empty { display: none; }
  .celular .col { gap: 10px; }
  .tipos :global(button) { flex: 1; }
  .idade { display: grid; grid-template-columns: 1fr 1fr 1.4fr; gap: 10px; }
  .celular .idade { grid-template-columns: 1fr 1fr; }
  .celular .quem { grid-column: 1 / -1; }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.4; color: var(--sv-suave); }
</style>
