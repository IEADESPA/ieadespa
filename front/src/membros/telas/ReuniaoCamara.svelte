<!-- A REUNIÃO DA CÂMARA DE LIDERANÇA (r31-abandono, a Geral): o resultado de cada caso, a data e o número da ata. Só o registro: a pauta e a ata ficam com a
     Câmara. Aprovado sai do rol no dia da reunião; "Outra reunião" continua esperando. -->
<script lang="ts">
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import Avatar from "../../comum/Avatar.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Caminho from "../../comum/Caminho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Campo from "../../comum/Campo.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { corDoDepartamento } from "../../comum/arrolamento";
  import { ir, voltar } from "../estado.svelte";
  import { diaCurto } from "../saidas";
  import { listaComE } from "../minha-vida/saida";
  import { lerPainel, registrarReuniao, somaDaReuniao, PASSOS, type CasoNaLista, type ResultadoDaReuniao } from "../abandono";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const RESULTADOS: readonly (readonly [ResultadoDaReuniao, string])[] = [["APROVADO", "Aprovado"], ["NAO_APROVADO", "Não aprovado"], ["OUTRA", "Outra reunião"]];
  let casos = $state<readonly CasoNaLista[] | null>(null);
  let hoje = $state("");
  let erroLer = $state("");
  // cada caso começa sem resultado: aprovar tira a pessoa do rol, então quem registra marca um por um
  let marcados = $state<Record<number, ResultadoDaReuniao>>({});
  let data = $state("");
  let ata = $state("");
  let erro = $state("");
  let enviando = $state(false);
  const eu = ponte().sessao().nome;

  async function ler(): Promise<void> {
    erroLer = "";
    const r = await lerPainel();
    if (!r.ok) { erroLer = r.mensagem; return; }
    hoje = r.dados.hoje;
    casos = r.dados.decide ? r.dados.casos.filter((c) => c.onde === "CAMARA" && c.membroId !== r.dados.euId) : [];
  }
  void ler();
  const soma = $derived(somaDaReuniao(Object.values(marcados)));
  const faltam = $derived((casos ?? []).filter((c) => !marcados[c.id]).length);
  const sai = () => voltar({ tela: "abandono" });

  async function registrar(): Promise<void> {
    if (enviando || !casos) return;
    erro = "";
    if (faltam) { erro = "Marque o resultado de cada caso."; return; }
    if (!data) { erro = "Escolha a data da reunião."; return; }
    if (!ata.trim()) { erro = "Escreva o número da ata."; return; }
    const lista = casos.flatMap((c) => { const resultado = marcados[c.id]; return resultado ? [{ id: c.id, resultado }] : []; });
    enviando = true;
    const r = await registrarReuniao({ data, ata: ata.trim(), casos: lista });
    enviando = false;
    if (!r.ok) { erro = r.mensagem; return; }
    const { aprovados, naoAprovados, semAviso } = r.dados, espera = lista.length - aprovados - naoAprovados;
    const partes = [aprovados ? `${aprovados} ${aprovados === 1 ? "abandono aprovado" : "abandonos aprovados"}` : "", naoAprovados ? `${naoAprovados} não ${naoAprovados === 1 ? "aprovado" : "aprovados"}` : "",
      espera ? `${espera} ${espera === 1 ? "fica" : "ficam"} para outra reunião` : ""].filter(Boolean);
    ponte().avisar(`Reunião de ${dataBr(data)} registrada: ${partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}` : partes[0] ?? ""}.${semAviso.length ? ` O e-mail não chegou a ${listaComE(semAviso)}: avise por outro meio.` : ""}`, "sucesso");
    ir({ tela: "abandono" }, true);
    const primeiro = lista.find((c) => c.resultado === "APROVADO");
    if (primeiro) ir({ tela: "casoAbandono", id: primeiro.id });
  }
</script>

{#snippet campos()}
  <div class="campos">
    <Campo rotulo="Data da reunião" tipo="date" obrigatorio valor={data} oninput={(v) => (data = v)} />
    <Campo rotulo="Ata nº" obrigatorio maxlength={20} valor={ata} oninput={(v) => (ata = v)} />
  </div>
{/snippet}
{#snippet fim()}
  <p class="soma"><strong>{soma.decididos}</strong>{soma.espera ? ` · ${soma.espera}` : ""}{faltam ? ` · ${faltam} sem resultado` : ""}</p>
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <Botao tipo="ouro" icone="check" largo ocupado={enviando} onclick={() => void registrar()}>Registrar a reunião</Botao>
{/snippet}

<div class="reuniao" class:celular>
  {#if erroLer && !casos}
    <Estado tipo="erro" texto={erroLer} ontentar={() => void ler()} />
  {:else if !casos}
    <Estado tipo="carregando" linhas={5} />
  {:else}
    {#if !celular}
      <Cabecalho titulo="A reunião da Câmara de liderança" sub={`Secretaria Geral · o resultado de cada caso, a data e o número da ata · ${dataBr(hoje)}`}>
        {#snippet acoes()}<Botao icone="voltar" onclick={sai}>Voltar</Botao>{/snippet}</Cabecalho>
      <Caminho passos={PASSOS} agora={4} {celular} rotulo="O caminho do abandono" />
    {/if}
    {#if !casos.length}
      <Estado tipo="vazio" texto="Nenhum caso aguardando a Câmara agora." />
    {:else}
      <div class="duas">
        <Cartao titulo="Aguardando a Câmara">
          {#snippet direita()}<Chip tom="pendente">{casos?.length}</Chip>{/snippet}
          <div class="casos">
            {#each casos as c (c.id)}
              <div class="caso">
                <span class="pessoa"><Avatar nome={c.nome} tam={30} cor={corDoDepartamento(c.departamento)} />
                  <span class="txt"><strong>{c.nome}</strong><small>{[c.area, c.congregacao, `conferido ${diaCurto(c.conferidoEm ?? "")}`].filter(Boolean).join(" · ")}</small></span></span>
                <span class="chips" role="group" aria-label="O resultado de {c.nome}">
                  {#each RESULTADOS as [valor, rotulo] (valor)}<button type="button" class="chip" class:on={marcados[c.id] === valor} aria-pressed={marcados[c.id] === valor}
                    onclick={() => { marcados[c.id] = valor; erro = ""; }}>{rotulo}</button>{/each}
                </span>
              </div>
            {/each}
          </div>
        </Cartao>
        {#if celular}
          {@render campos()}{@render fim()}
        {:else}
          <Cartao titulo="A reunião da Câmara de liderança">
            {@render campos()}
            <div class="auto"><span>Registrado por</span><p><Icone nome="cadeado" tam={16} traco={2} />{eu} · Secretaria Geral (quem está entrando)</p></div>
            {@render fim()}
            <p class="nota">Só o registro: a pauta e a ata ficam com a Câmara.</p>
          </Cartao>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .reuniao { display: flex; flex-direction: column; gap: 14px; }
  .celular.reuniao { gap: 10px; }
  .duas { display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .celular .duas { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .casos { display: flex; flex-direction: column; }
  .caso { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; min-height: 54px; padding: 6px 0; }
  .caso + .caso { border-top: 1px solid var(--sv-linha); }
  .celular .caso { flex-direction: column; align-items: stretch; padding: 8px 0; }
  .pessoa { flex: 1 1 200px; display: flex; align-items: center; gap: 10px; min-width: 0; }
  .celular .pessoa { flex: none; }
  .txt { min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .txt strong { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); }
  .txt small { font-size: 12px; color: var(--sv-suave); }
  .chips { display: flex; gap: 5px; flex: none; }
  .chip { min-height: 32px; padding: 0 10px; border: 1px solid var(--sv-borda); border-radius: 16px; background: var(--sv-sup); font: inherit; font-size: 12.5px; font-weight: 600; color: var(--sv-texto); cursor: pointer; white-space: nowrap; }
  .celular .chip { min-height: 44px; border-radius: 22px; }
  .chip.on { background: var(--sv-marinho); border-color: var(--sv-marinho); color: #FFFFFF; }
  .campos { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 10px; }
  .auto { display: flex; flex-direction: column; gap: 5px; font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .auto p { margin: 0; display: flex; align-items: center; gap: 8px; min-height: 42px; padding: 6px 11px; border: 1px dashed var(--sv-borda); border-radius: 12px; font-weight: 400; line-height: 1.3; color: var(--sv-texto); }
  .soma { margin: 0; font-size: 13px; color: var(--sv-texto); }
  .soma strong { color: var(--sv-titulo); }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .erro { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
