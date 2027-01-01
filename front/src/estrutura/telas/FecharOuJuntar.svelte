<!-- FECHAR OU JUNTAR (rodada 35, r35Juntar, aprovada; só a Geral): a congregação que fecha (fixa), quem recebe e em que dia; "{nome} hoje" (os membros, os
     pontos de culto, os cargos e o número); "O que vai acontecer" e "Fechar e juntar". Com data (hoje: vale na hora; depois: a rotina das 7h do dia).
     A NUMERAÇÃO NÃO MUDA (decisão dele de 30/12/2026, no lugar da r35Numeros): a fechada guarda o número dela, e nenhuma outra desce.
     "Com o meu PIN" virou "com a minha senha" (03/12). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import CampoSenha from "../../comum/CampoSenha.svelte";
  import Vai from "../../comum/Vai.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import MudancaMarcada from "../partes/MudancaMarcada.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { ir, voltar } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import { comNumero, diaMes, somaDias, type FormJuntar, type MudancaFeita } from "../igrejas";

  interface Props { congregacaoId: number; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, celular, onnome }: Props = $props();

  let form = $state<FormJuntar | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let recebeId = $state(0);
  let em = $state("");
  let senha = $state("");
  $effect(() => {
    void tentativa;
    const id = congregacaoId;
    const ctl = new AbortController();
    form = null; erro = "";
    void (async () => {
      const r = await pedir<FormJuntar>(`/estrutura-igrejas/juntar/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      form = r.dados;
      if (!em) em = r.dados.hoje;
    })();
    return () => ctl.abort();
  });
  // o caminho do topo: "Áreas e números › Monte Sião › Fechar ou juntar"
  $effect(() => { if (form) onnome(form.congregacao.nome); });

  const dataOk = $derived(!!form && /^\d{4}-\d{2}-\d{2}$/.test(em) && em >= form.hoje && em <= somaDias(form.hoje, 365));
  const recebe = $derived(form?.recebem.find((x) => x.id === recebeId) ?? null);
  const travada = $derived(!!form?.vaiReceber);
  const pronto = $derived(!!recebe && !recebe.fecha && dataOk && !travada && senha.length > 0);
  const dia = $derived(dataOk ? em : form?.hoje ?? "");
  const nomeDoPassado = $derived(form ? `${form.congregacao.nome} (${form.congregacao.numero !== null ? `nº ${form.congregacao.numero}, ` : ""}fechada em ${dataBr(dia)})` : "");

  const fatos = $derived.by((): (readonly [string, string])[] => {
    if (!form) return [];
    const f = form.fatos;
    const pontos = f.pontos.length === 0 ? "nenhum" : f.pontos.length === 1 ? `1, no ${f.pontos[0]!.nome}` : `${f.pontos.length}: ${f.pontos.map((p) => p.nome).join(", ")}`;
    const cargos = f.cargos === 0 ? (f.semDirigente ? "nenhum (o dirigente está vago)" : "nenhum") : `${f.cargos} com acesso${f.semDirigente ? " (o dirigente está vago)" : ""}`;
    const linhas: (readonly [string, string])[] = [
      ["Membros", f.pessoas === 0 ? "nenhum" : `${f.membros}${f.congregados ? ` e ${f.congregados} ${f.congregados === 1 ? "congregado" : "congregados"}` : ""}, todos passam`],
      ["Ponto de culto", pontos],
      ["Cargos", cargos]
    ];
    if (f.cadastros > 0) linhas.push(["Fila de cadastros", f.cadastros === 1 ? "1 esperando, que passa" : `${f.cadastros} esperando, todos passam`]);
    if (form.numero !== null) linhas.push(["Número", `${form.numero}, que continua dela`]);
    return linhas;
  });

  const vai = $derived.by(() => {
    if (!form) return [];
    const f = form.fatos, c = form.congregacao;
    const quem = recebe?.nome ?? "a congregação que recebe";
    const itens: { icone: string; forte?: string; texto: string }[] = [];
    if (f.pessoas > 0) {
      const gente = `${f.membros === 1 ? "O membro" : `Os ${f.membros} membros`}${f.congregados ? ` e ${f.congregados === 1 ? "o congregado" : `os ${f.congregados} congregados`}` : ""}`;
      itens.push({ icone: "pessoas", forte: `${gente} ${f.pessoas === 1 ? "passa" : "passam"} de uma vez para ${quem},`, texto: "com a ficha inteira." });
    }
    if (f.pontos.length === 1) itens.push({ icone: "casa", texto: `O ponto de culto de ${c.nome} passa para ${quem}.` });
    else if (f.pontos.length > 1) itens.push({ icone: "casa", texto: `Os ${f.pontos.length} pontos de culto de ${c.nome} passam para ${quem}.` });
    if (f.cadastros === 1) itens.push({ icone: "pessoa", texto: `O cadastro que espera na Fila de ${c.nome} passa para a Fila de ${quem}.` });
    else if (f.cadastros > 1) itens.push({ icone: "pessoa", texto: `Os ${f.cadastros} cadastros que esperam na Fila de ${c.nome} passam para a Fila de ${quem}.` });
    if (f.cargos === 1) itens.push({ icone: "chave", texto: `O cargo de ${c.nome} acaba, e o acesso acaba junto.` });
    else if (f.cargos > 1) itens.push({ icone: "chave", texto: `Os ${f.cargos} cargos de ${c.nome} acabam, e o acesso deles acaba junto.` });
    itens.push({ icone: "doc", texto: `O histórico e o dinheiro de antes ficam com o nome “${nomeDoPassado}”.` });
    itens.push({ icone: "igreja", forte: "Nenhuma outra congregação muda de número.",
      texto: form.numero === null ? "" : `${c.nome} guarda o nº ${form.numero}, e nenhuma outra usa esse número.` });
    return itens;
  });

  let enviando = $state(false);
  let falha = $state("");
  let erroSenha = $state("");
  async function fechar() {
    if (!pronto || enviando || !form) return;
    falha = ""; erroSenha = "";
    enviando = true;
    const r = await pedir<MudancaFeita>(`/estrutura-igrejas/juntar/${congregacaoId}`, { metodo: "POST", corpo: { recebeId, em, senha } });
    enviando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 429) erroSenha = r.mensagem;
      else falha = r.mensagem;
      avisarFalha(r);
      return;
    }
    senha = "";
    const t = r.dados;
    if (t.aplicada) {
      const gente = t.pessoas ? ` ${t.pessoas === 1 ? "A pessoa do rol já está" : `As ${t.pessoas} pessoas do rol já estão`} em ${t.recebe}.` : "";
      ponte().avisar(`Pronto: ${t.congregacao} fechou e se juntou a ${t.recebe}.${gente}`, "sucesso");
      ir({ tela: "areas" }, true);
    } else {
      ponte().avisar(`Marcado: ${t.congregacao} fecha e se junta a ${t.recebe} em ${dataBr(t.em ?? em)}.`, "sucesso");
      voltar({ tela: "ficha", congregacaoId, aba: "resumo" });
    }
  }
</script>

{#snippet campos()}
  {@const f = form!}
  {@const c = f.congregacao}
  <CampoCaixa rotulo="Fecha" icone="cadeado" fixo>
    <span class="valor">{[comNumero(c.nome, c.numero), c.area?.nome, f.fatos.semDirigente ? "sem dirigente" : null].filter(Boolean).join(" · ")}</span>
  </CampoCaixa>
  <div class="par">
    <CampoCaixa rotulo="Quem recebe" para="ju-recebe" icone="igreja" obrig
      erro={recebe?.fecha ? `${recebe.nome} também está marcada para fechar em ${dataBr(recebe.fecha)}. Escolha outra.` : undefined}>
      <select id="ju-recebe" value={recebeId} onchange={(e) => (recebeId = Number(e.currentTarget.value))}>
        <option value={0} disabled>Escolha a congregação</option>
        {#each f.recebem as x (x.id)}<option value={x.id} disabled={!!x.fecha}>{comNumero(x.nome, x.numero)}{x.fecha ? ` · fecha em ${diaMes(x.fecha)}` : ""}</option>{/each}
      </select>
    </CampoCaixa>
    <CampoCaixa rotulo="Em" para="ju-em" icone="calendario" obrig>
      <input id="ju-em" type="date" min={f.hoje} max={somaDias(f.hoje, 365)} value={em} aria-invalid={dataOk ? undefined : "true"} oninput={(e) => (em = e.currentTarget.value)} />
    </CampoCaixa>
  </div>
  {#if em && !dataOk}<p class="falha">A data vai de hoje até um ano para a frente: o passado fica como estava.</p>{/if}
{/snippet}

{#snippet confirmar(rotulo: string)}
  <CampoSenha id="ju-senha" titulo="Sua senha" sub="a mesma com que você entra no sistema" valor={senha} erro={erroSenha} {celular}
    oninput={(v) => (senha = v)} onenter={() => void fechar()} />
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="ouro" icone="chave" tam={celular ? "grande" : "normal"} largo ocupado={enviando} desligado={!pronto} onclick={() => void fechar()}>{rotulo}</Botao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !form}
  <Estado tipo="carregando" linhas={5} />
{:else}
  {@const c = form.congregacao}
  <div class="juntar" class:celular>
    {#if form.marcada}<MudancaMarcada {congregacaoId} marcada={form.marcada} hoje={form.hoje} ondesmarcada={() => (tentativa += 1)} />{/if}
    {#if form.vaiReceber}
      <Aviso tom="erro">{c.nome} vai receber {form.vaiReceber.nome} em {dataBr(form.vaiReceber.em)}. Desmarque aquele fechamento antes de fechar esta.</Aviso>
    {/if}
    {#if celular}
      {@render campos()}
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} celular /></Cartao>
      {@render confirmar("Fechar com a minha senha")}
    {:else}
      <Cabecalho titulo={`Fechar ou juntar: ${c.nome}`} sub={`só a Secretaria Geral · a Geral escolhe a que recebe · ${dataBr(form.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "ficha", congregacaoId, aba: "resumo" })}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <div class="col">
          <Cartao titulo="O que fecha e quem recebe"><div class="pilha">{@render campos()}</div></Cartao>
          <Cartao titulo={`${c.nome} hoje`}><Fatos linhas={fatos} /></Cartao>
        </div>
        <div class="col">
          <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
          {@render confirmar("Fechar e juntar com a minha senha")}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .juntar { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .col { gap: 14px; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
