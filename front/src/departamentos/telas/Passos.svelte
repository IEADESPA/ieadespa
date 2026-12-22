<!-- Quem faz cada passo (r39-campos-cargos): o cargo de cada passo do relatório. O acesso vem do cargo, posto na Estrutura; aqui só se lê. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import { ponte } from "../../comum/ponte";
  import { base } from "../estado.svelte";
  import Etiqueta from "../partes/Etiqueta.svelte";
  let { celular }: { celular: boolean } = $props();
  const PASSOS = [
    { n: "1", passo: "Preenche e envia", quem: "Dirigente da congregação · Líder local do departamento (na EBD, Superintendente local)", curto: "Dirigente · líder local", nivel: "local" },
    { n: "2", passo: "Confere e pode corrigir", quem: "Líder de área do departamento", curto: "Líder de área", nivel: "área" },
    { n: "3", passo: "Confirma ou corrige", quem: "Líder geral do departamento", curto: "Líder geral", nivel: "Geral" },
    { n: "4", passo: "Conferência simples e trava", quem: "Secretaria Geral", curto: "Secretaria Geral", nivel: "Geral" },
    { n: "$", passo: "Confere os comprovantes e lança", quem: "Tesouraria Geral", curto: "Tesouraria Geral", nivel: "Geral" }
  ] as const;
  const deps = $derived(base.dados?.departamentos ?? []), sem = $derived(base.dados?.numeros.semLider ?? 0), lim = $derived(base.dados?.limites);
  const dia = (iso: string | undefined) => Number(iso?.slice(8) ?? 0);
  const perfis = ponte().abrirEstrutura;
</script>

{#snippet abrir()}{#if perfis}<Botao icone="seta" largo={celular} onclick={() => perfis({ tela: "perfis" })}>Abrir os perfis de acesso</Botao>{/if}{/snippet}
{#snippet vago()}<Aviso><strong>Cargo vago:</strong> quem está acima preenche. {#if sem}{sem === 1 ? "Um lugar está" : `${sem} lugares estão`} sem líder local neste mês: o dirigente preenche até o dia {dia(lim?.local)}; se não, a área, até o dia {dia(lim?.area)}.{:else}Sem o líder local, o dirigente preenche; se não, a área.{/if}</Aviso>{/snippet}

{#if celular}
  <Cartao><ul>{#each PASSOS as p (p.n)}<li><span class="tx"><strong>{p.passo}</strong><small>{p.curto}</small></span><Etiqueta tom="azul">{p.nivel}</Etiqueta></li>{/each}</ul></Cartao>
  <Aviso>O acesso vem do cargo, na Estrutura. A Geral muda o ver e o editar pela tela.</Aviso>
  {@render vago()}{@render abrir()}
{:else}
  <Cabecalho titulo="Quem faz cada passo" sub="o acesso vem do cargo, na Estrutura; ninguém ganha acesso pelo nome" acoes={abrir} />
  <div class="quadro"><table>
    <thead><tr><th scope="col"><span class="sv-escondido">Número</span></th><th scope="col">O passo</th><th scope="col">Quem faz (o cargo)</th><th scope="col">Nível</th></tr></thead>
    <tbody>{#each PASSOS as p (p.n)}<tr><td><span class="bola">{p.n}</span></td><td>{p.passo}</td><td>{p.quem}</td><td><Etiqueta tom="azul">{p.nivel}</Etiqueta></td></tr>{/each}</tbody>
  </table></div>
  <div class="duas">
    <Cartao titulo="Os cargos novos na Estrutura">
      {#snippet direita()}<Etiqueta tom="azul">{deps.length * 3}</Etiqueta>{/snippet}
      <p>Para cada um dos {deps.length}: o líder local, o líder de área e o líder geral (o nome do cargo se muda na Estrutura; na EBD, “Superintendente”).</p>
      <div class="siglas">{#each deps as d (d.id)}<Etiqueta tom="roxo">{d.sigla}</Etiqueta>{/each}</div>
    </Cartao>
    {@render vago()}
  </div>
  <Aviso>Ver e editar de cada cargo se mudam em Estrutura › Perfis de acesso, pela Geral, sem programador.</Aviso>
{/if}

<style>
  .quadro { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; color: var(--sv-titulo); }
  th, td { padding: 6px 14px; height: 44px; text-align: left; }
  thead th { height: 35px; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  tbody tr { border-top: 1px solid var(--sv-linha); }
  .bola { width: 24px; height: 24px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; background: #166534; color: #FFFFFF; }
  .duas { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  p { font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .siglas { display: flex; flex-wrap: wrap; gap: 6px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 5px 0; }
  li + li { border-top: 1px solid var(--sv-linha); }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.4; }
  strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); }
  small { font-size: 12px; color: var(--sv-suave); }
</style>
