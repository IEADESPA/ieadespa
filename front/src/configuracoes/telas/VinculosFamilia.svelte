<!-- OS VÍNCULOS DE FAMÍLIA até o 2º grau (r41-familia, aprovada em 22/12/2026): a lista com os dois lados, o grau e quantas ligações há na Igreja toda; ao
     lado, como o vínculo fica na ficha (um exemplo, com pessoas inventadas) e para que serve o grau. Só lê. No celular, o desenho não tem as ligações nem a
     nota do tio: entram pela regra dele de 11/12 (tudo do notebook vai ao celular), as ligações na linha de baixo, como na rodada 40. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import GrauParente from "../../comum/GrauParente.svelte";
  import { pedir } from "../../comum/api";

  interface Tipo { readonly tipoVinculoId: number; readonly codigo: string; readonly umLado: string; readonly outroLado: string | null; readonly grau: number | null; readonly ligacoes: number }
  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let tipos = $state<readonly Tipo[] | null>(null);
  let erro = $state("");
  async function ler() {
    erro = "";
    const r = await pedir<{ tipos: Tipo[] }>("/vinculos-tipos");
    if (r.ok) tipos = r.dados.tipos;
    else erro = r.mensagem;
  }
  void ler();

  const EXEMPLO = [{ nome: "Pedro Alencar", oQueE: "neto dela", grau: 2 }, { nome: "Sônia Alencar", oQueE: "filha dela", grau: 1 }, { nome: "Gerson Brito", oQueE: "cunhado dela", grau: 2 }];
  const ligacoes = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "ligação" : "ligações"}`;
</script>

{#if !celular}<Cabecalho titulo="Vínculos de família" sub="como uma pessoa é parente da outra, até o 2º grau" />{/if}
<div class="duas" class:celular>
  {#if erro}<Estado tipo="erro" texto={erro} ontentar={ler} />
  {:else if !tipos}<Estado tipo="carregando" linhas={8} />
  {:else if celular}
    <Cartao pad="justo">
      <ul>
        {#each tipos as t (t.tipoVinculoId)}
          <li><span class="textos"><strong>{t.umLado}</strong><small>{t.outroLado ?? "igual dos dois lados"} · {ligacoes(t.ligacoes)}</small></span><GrauParente codigo={t.codigo} grau={t.grau} /></li>
        {/each}
      </ul>
    </Cartao>
  {:else}
    <Cartao pad="nenhum">
      <table>
        <thead><tr><th>De um lado</th><th>Do outro lado</th><th>Grau</th><th>Ligações</th></tr></thead>
        <tbody>
          {#each tipos as t (t.tipoVinculoId)}
            <tr><td><strong>{t.umLado}</strong></td><td>{#if t.outroLado}{t.outroLado}{:else}<span class="suave">igual</span>{/if}</td>
              <td><GrauParente codigo={t.codigo} grau={t.grau} /></td><td>{t.ligacoes.toLocaleString("pt-BR")}</td></tr>
          {/each}
        </tbody>
      </table>
    </Cartao>
  {/if}
  <div class="lado">
    <Cartao titulo="Como fica na ficha">
      <ul>
        {#each celular ? EXEMPLO.slice(0, 1) : EXEMPLO as e (e.nome)}
          <li><Avatar nome={e.nome} tam={28} /><span class="textos"><strong>{e.nome}</strong><small>{e.oQueE}</small></span><GrauParente codigo="" grau={e.grau} /></li>
        {/each}
      </ul>
      <p class="nota">Liga-se de um lado só. Na ficha do Pedro, aparece sozinho: “avó: Rute Alencar”.</p>
    </Cartao>
    <Aviso><strong>Para que serve o grau:</strong> quando a Geral põe alguém no Conselho Fiscal ou na Ética, o sistema avisa se é parente até o 2º grau de alguém da Diretoria.</Aviso>
    <p class="nota">Tio, sobrinho e primo passam do 2º grau: não entram agora.</p>
  </div>
</div>

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .duas.celular { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .lado { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .celular .lado { gap: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; color: var(--sv-texto); }
  th { text-align: left; font-size: 13px; font-weight: 700; color: var(--sv-suave); padding: 9px 4px 9px 14px; background: var(--sv-fundo); }
  td { padding: 0 4px 0 14px; height: 43px; border-top: 1px solid var(--sv-linha); }
  td strong, .textos strong { font-weight: 600; color: var(--sv-titulo); }
  .suave { color: var(--sv-suave); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; min-height: 45px; }
  li + li { border-top: 1px solid var(--sv-linha); }
  .textos { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .textos strong { font-size: 14px; }
  small { font-size: 12.5px; color: var(--sv-suave); }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.4; color: var(--sv-suave); }
</style>
