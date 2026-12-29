<!-- FECHAR OU JUNTAR (rodada 35, r35Juntar e r35Numeros, aprovadas; só a Geral): a congregação que fecha (fixa), quem recebe e em que dia; "{nome}
     hoje" (os membros, os pontos de culto, os cargos e o número que sai da lista) e "Ver a numeração nova ›"; "O que vai acontecer" e "Fechar e juntar".
     A numeração nova (r35Numeros) abre aqui mesmo, sem perder o que já foi escolhido: o antes e o depois de cada congregação que desce e "E o passado";
     "Está certo" e "Voltar" voltam ao formulário. Com data (hoje: vale na hora; depois: a rotina das 7h do dia); a numeração desce no dia seguinte.
     "Com o meu PIN" virou "com a minha senha" (03/12). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Icone from "../../comum/Icone.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import CampoSenha from "../partes/CampoSenha.svelte";
  import Vai from "../../comum/Vai.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import Mais from "../partes/Mais.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import MudancaMarcada from "../partes/MudancaMarcada.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { ir, voltar } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import { comNumero, congregacoes, diaMes, mesDe, somaDias, type FormJuntar, type MudancaFeita } from "../igrejas";

  interface Props { congregacaoId: number; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, celular, onnome }: Props = $props();

  let form = $state<FormJuntar | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let recebeId = $state(0);
  let em = $state("");
  let senha = $state("");
  let vendoNumeros = $state(false);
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
  // o caminho do topo: "Áreas e números › Monte Sião › Fechar ou juntar"; na numeração, "Áreas e números › A numeração nova"
  $effect(() => { if (form) onnome(vendoNumeros ? "A numeração nova" : form.congregacao.nome); });

  const dataOk = $derived(!!form && /^\d{4}-\d{2}-\d{2}$/.test(em) && em >= form.hoje && em <= somaDias(form.hoje, 365));
  const recebe = $derived(form?.recebem.find((x) => x.id === recebeId) ?? null);
  const travada = $derived(!!form?.vaiReceber);
  const pronto = $derived(!!recebe && !recebe.fecha && dataOk && !travada && senha.length > 0);
  const dia = $derived(dataOk ? em : form?.hoje ?? "");
  const nomeDoPassado = $derived(form ? `${form.congregacao.nome} (${form.congregacao.numero !== null ? `nº ${form.congregacao.numero}, ` : ""}fechada em ${dataBr(dia)})` : "");

  const fatos = $derived.by((): (readonly [string, string])[] => {
    if (!form) return [];
    const f = form.fatos, c = form.congregacao;
    const pontos = f.pontos.length === 0 ? "nenhum" : f.pontos.length === 1 ? `1, no ${f.pontos[0]!.nome}` : `${f.pontos.length}: ${f.pontos.map((p) => p.nome).join(", ")}`;
    const cargos = f.cargos === 0 ? (f.semDirigente ? "nenhum (o dirigente está vago)" : "nenhum") : `${f.cargos} com acesso${f.semDirigente ? " (o dirigente está vago)" : ""}`;
    const linhas: (readonly [string, string])[] = [
      ["Membros", f.pessoas === 0 ? "nenhum" : `${f.membros}${f.congregados ? ` e ${f.congregados} ${f.congregados === 1 ? "congregado" : "congregados"}` : ""}, todos passam`],
      ["Ponto de culto", pontos],
      ["Cargos", cargos]
    ];
    if (c.numero !== null) linhas.push(["Número", `${c.numero}, que sai da lista`]);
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
    if (f.cargos === 1) itens.push({ icone: "chave", texto: `O cargo de ${c.nome} acaba, e o acesso acaba junto.` });
    else if (f.cargos > 1) itens.push({ icone: "chave", texto: `Os ${f.cargos} cargos de ${c.nome} acabam, e o acesso deles acaba junto.` });
    itens.push({ icone: "doc", texto: `O histórico e o dinheiro de antes ficam com o nome “${nomeDoPassado}”.` });
    const k = form.numeracao.length;
    if (c.numero !== null) {
      itens.push({ icone: "igreja", texto: k === 0 ? `Nenhuma congregação vem depois da ${c.numero}: a numeração não muda.`
        : `A numeração desce: ${k === 1 ? "a congregação" : `as ${k} congregações`} depois da ${c.numero} ${k === 1 ? "desce" : "descem"} um número.` });
    }
    return itens;
  });

  // a numeração nova (r35Numeros): as 6 primeiras, "… e mais N …" e a última
  const desde = $derived(dia ? somaDias(dia, 1) : "");
  const linhasNum = $derived.by(() => {
    if (!form) return { primeiras: [], mais: 0, ultima: null };
    const t = form.numeracao;
    if (t.length <= 7) return { primeiras: t, mais: 0, ultima: null };
    return { primeiras: t.slice(0, 6), mais: t.length - 7, ultima: t.at(-1) ?? null };
  });
  const passado = $derived.by(() => {
    if (!form) return [];
    const c = form.congregacao;
    const ex = form.numeracao[Math.min(2, form.numeracao.length - 1)];
    const itens: { icone: string; forte?: string; texto: string }[] = [];
    if (ex && desde) {
      const depois = desde.slice(8, 10) === "01" ? `${mesDe(desde)} de ${desde.slice(0, 4)}` : dataBr(desde);
      itens.push({ icone: "doc", forte: "O histórico guarda o número de cada época:",
        texto: `o relatório de ${Number(dia.slice(0, 4)) - 1} mostra ${ex.nome} como nº ${ex.de}; o de ${depois} em diante, como nº ${ex.para}.` });
    }
    if (c.numero !== null && c.numero > 1) {
      const fica = recebe && recebe.numero !== null && recebe.numero < c.numero ? ` (${recebe.nome} continua a ${recebe.numero})` : "";
      itens.push({ icone: "igreja", texto: `Os números de 1 a ${c.numero - 1} não mudam${fica}.` });
    }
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

{#snippet numeros()}
  <ul class="num-lista">
    {#each linhasNum.primeiras as x (x.id)}
      <li><span class="num">{x.de}</span><span class="seta" aria-hidden="true"><Icone nome="seta" tam={16} traco={2} /></span><span class="num novo">{x.para}</span><strong>{x.nome}</strong></li>
    {/each}
    {#if linhasNum.ultima}
      <li class="mais-n">… e mais {linhasNum.mais} …</li>
      <li class="sem-borda"><span class="num">{linhasNum.ultima.de}</span><span class="seta" aria-hidden="true"><Icone nome="seta" tam={16} traco={2} /></span><span class="num novo">{linhasNum.ultima.para}</span><strong>{linhasNum.ultima.nome}</strong></li>
    {/if}
  </ul>
  {#if form!.numeracao.length === 0}<p class="vazio">Nenhuma congregação vem depois desta: a numeração não muda.</p>{/if}
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !form}
  <Estado tipo="carregando" linhas={5} />
{:else if vendoNumeros}
  {@const c = form.congregacao}
  <div class="juntar" class:celular>
    {#if celular}
      <Aviso tom="info">{comNumero(c.nome, c.numero)} fecha em {diaMes(dia)}. Desde {diaMes(desde)}, as que vêm depois descem um número.</Aviso>
      <Cartao titulo="Antes e depois">{@render numeros()}</Cartao>
      {#if passado.length}<Vai itens={passado} celular />{/if}
      <Botao tipo="linha" icone="voltar" tam="grande" largo onclick={() => (vendoNumeros = false)}>Voltar</Botao>
    {:else}
      <Cabecalho titulo={`A numeração nova, depois de ${c.nome}`} sub={`vale desde ${dataBr(desde)} · ${congregacoes(form.totalDepois)} · ${dataBr(form.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => (vendoNumeros = false)}>Voltar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois iguais">
        <Cartao titulo="Antes e depois">
          {#snippet direita()}{#if form!.numeracao.length}<Etiq tom="ouro">{form!.numeracao.length === 1 ? "1 desce um número" : `${form!.numeracao.length} descem um número`}</Etiq>{/if}{/snippet}
          {@render numeros()}
        </Cartao>
        <div class="col">
          {#if passado.length}<Cartao titulo="E o passado"><Vai itens={passado} /></Cartao>{/if}
          <Botao tipo="ouro" icone="check" largo onclick={() => (vendoNumeros = false)}>Está certo</Botao>
        </div>
      </div>
    {/if}
  </div>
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
      {#if c.numero !== null}<Mais onclick={() => (vendoNumeros = true)}>Ver a numeração nova ›</Mais>{/if}
      {@render confirmar("Fechar com a minha senha")}
    {:else}
      <Cabecalho titulo={`Fechar ou juntar: ${c.nome}`} sub={`só a Secretaria Geral · a Geral escolhe a que recebe · ${dataBr(form.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "ficha", congregacaoId, aba: "resumo" })}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <div class="col">
          <Cartao titulo="O que fecha e quem recebe"><div class="pilha">{@render campos()}</div></Cartao>
          <Cartao titulo={`${c.nome} hoje`}><Fatos linhas={fatos} /></Cartao>
          {#if c.numero !== null}<div class="ver"><Mais onclick={() => (vendoNumeros = true)}>Ver a numeração nova ›</Mais></div>{/if}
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
  .dois.iguais { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .col { gap: 14px; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  .ver { margin-top: -6px; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  .vazio { margin: 0; font-size: 13px; color: var(--sv-suave); }
  .num-lista { list-style: none; margin: 0; padding: 0; }
  .num-lista li { display: flex; align-items: center; gap: 10px; min-height: 40px; }
  .num-lista li + li:not(.sem-borda) { border-top: 1px solid var(--sv-linha); }
  .celular .num-lista li { min-height: 38px; }
  /* r35Numeros (o r35Num do desenho): o número de antes em verde e o novo em ouro, 46 × 28 */
  .num { min-width: 46px; height: 28px; padding: 0 6px; border-radius: 8px; box-sizing: border-box; background: #DCFCE7; color: #15803D; font-size: 12.5px; font-weight: 800;
    display: inline-flex; align-items: center; justify-content: center; flex: none; }
  .num.novo { background: #FFF4D1; color: #8A5A00; }
  .seta { color: var(--sv-suave); display: flex; }
  .num-lista strong { flex: 1; min-width: 0; font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .num-lista li.mais-n { font-size: 12px; color: var(--sv-suave); min-height: 0; padding: 4px 0; }
  @media (max-width: 1000px) { .dois, .dois.iguais { grid-template-columns: minmax(0, 1fr); } }
</style>
