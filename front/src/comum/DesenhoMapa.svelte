<!-- O DESENHO DO MAPA (r32Mapa e r33-mapa, aprovados): o fundo, o nome de cada bairro no lugar dele, as igrejas (verde: a da congregação ou as da área;
     cinza: as outras), os pontos de culto (o quadradinho dourado), e conforme a tela: os membros (um ponto azul para cada um, o nome ao tocar) com o
     círculo dos 3 km, ou o círculo de cada bairro com quantos moram ali (sem nome de ninguém). Com `arrasto`, o alfinete vermelho que a secretaria leva até
     a casa (com o mouse, o dedo ou as setas do teclado), a linha tracejada desde onde estava e o rótulo. Sem ruas nem rio: seriam de mentira (PARA
     CONFERIR, diário F9 item 13). -->
<script lang="ts">
  import { projetar, temLugar, type Lugar } from "./projecao";

  interface Igreja { readonly nome: string; readonly lat: number; readonly lng: number; readonly verde: boolean; readonly principal?: boolean }
  interface Props {
    largura: number;
    altura: number;
    /** os lugares que têm de caber no quadro */
    moldura: readonly Lugar[];
    bairros?: readonly { readonly nome: string; readonly lat: number | null; readonly lng: number | null; readonly membros?: number }[];
    /** o círculo de cada bairro com a contagem (a área e a Geral) */
    contagem?: boolean;
    igrejas?: readonly Igreja[];
    pontos?: readonly { readonly lat: number | null; readonly lng: number | null }[];
    membros?: readonly { readonly membroId: number; readonly nome: string; readonly lat: number | null; readonly lng: number | null }[];
    raio?: { readonly lat: number; readonly lng: number; readonly km: number } | null;
    /** o bairro da ficha (r33MiniMapa): o círculo azul tracejado em volta do meio dele */
    area?: { readonly lat: number; readonly lng: number; readonly km: number } | null;
    /** o alfinete que se arrasta: onde está, de onde saiu e o rótulo */
    arrasto?: { readonly lugar: Lugar; readonly de: Lugar | null; readonly rotulo: string; readonly rotuloLargura: number } | null;
    rotulo: string;
    /** o menor pedaço da cidade que o quadro mostra, em km (o "Onde fica" da Geral mostra os bairros de perto) */
    minimoKm?: number;
    onescolher?: (membroId: number) => void;
    onmover?: (l: Lugar) => void;
  }
  let { largura, altura, moldura, bairros = [], contagem = false, igrejas = [], pontos = [], membros = [], raio = null, area = null, arrasto = null, rotulo, minimoKm = 1.2, onescolher, onmover }: Props = $props();

  const p = $derived(projetar(moldura, largura, altura, 0.08, minimoKm));
  const grande = $derived(largura > 600);
  const T = $derived(grande ? 11 : 9);
  const maximo = $derived(Math.max(1, ...bairros.map((b) => b.membros ?? 0)));
  const bairrosNoDesenho = $derived(bairros.filter(temLugar));
  const dentro = (x: number, y: number) => x >= -20 && x <= largura + 20 && y >= -20 && y <= altura + 20;
  const raioBairro = (n: number) => ((12 + 30 * Math.sqrt(n / maximo)) * largura) / 900;

  let svg: SVGSVGElement | undefined = $state();
  let segurando = $state(false);
  function lugarDoPonteiro(ev: PointerEvent): Lugar | null {
    const m = svg?.getScreenCTM();
    if (!svg || !m) return null;
    const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
    return p.lugar(Math.min(largura - 4, Math.max(4, pt.x)), Math.min(altura - 4, Math.max(30, pt.y)));
  }
  function pegar(ev: PointerEvent) {
    if (!onmover) return;
    segurando = true;
    (ev.currentTarget as Element).setPointerCapture(ev.pointerId);
    ev.preventDefault();
  }
  function mover(ev: PointerEvent) {
    if (!segurando || !onmover) return;
    const l = lugarDoPonteiro(ev);
    if (l) onmover(l);
  }
  const soltar = () => (segurando = false);
  // as setas levam o alfinete uns 10 m (com Shift, uns 50 m)
  function tecla(ev: KeyboardEvent) {
    if (!arrasto || !onmover) return;
    const passo = (ev.shiftKey ? 50 : 10) / 111320;
    const d: Record<string, [number, number]> = { ArrowUp: [passo, 0], ArrowDown: [-passo, 0], ArrowLeft: [0, -passo], ArrowRight: [0, passo] };
    const v = d[ev.key];
    if (!v) return;
    ev.preventDefault();
    const cos = Math.cos((arrasto.lugar.lat * Math.PI) / 180);
    onmover({ lat: arrasto.lugar.lat + v[0], lng: arrasto.lugar.lng + v[1] / cos });
  }
</script>

<svg bind:this={svg} class="desenho" viewBox="0 0 {largura} {altura}" style:max-width="{largura}px" role="img" aria-label={rotulo}
  onpointermove={mover} onpointerup={soltar} onpointercancel={soltar}>
  <rect width={largura} height={altura} fill="#EEF2E8" />
  {#if area}
    <circle cx={p.x(area)} cy={p.y(area)} r={area.km * p.porKm} fill="rgba(29,78,216,.08)" stroke="#1D4ED8" stroke-width="1.5" stroke-dasharray="6 5" />
  {/if}
  {#if raio}
    <circle cx={p.x(raio)} cy={p.y(raio)} r={raio.km * p.porKm} fill="rgba(21,128,61,.07)" stroke="#15803D" stroke-width="1.5" stroke-dasharray="6 5" />
  {/if}
  {#if contagem}
    {#each bairrosNoDesenho as b (b.nome)}
      {@const n = b.membros ?? 0}
      {#if n > 0 && dentro(p.x(b), p.y(b))}
        <circle cx={p.x(b)} cy={p.y(b)} r={raioBairro(n)} fill="rgba(29,78,216,{(0.12 + (0.4 * n) / maximo).toFixed(2)})" />
      {/if}
    {/each}
  {/if}
  {#each bairrosNoDesenho as b (b.nome)}
    {#if dentro(p.x(b), p.y(b))}
      <text x={p.x(b)} y={p.y(b) + (contagem ? -18 : -10) * (grande ? 1 : 0.8)} text-anchor="middle" font-size={grande ? 11 : 9} fill="#4B5563">{b.nome}</text>
    {/if}
  {/each}
  {#each membros.filter(temLugar) as m (m.membroId)}
    {#if onescolher}
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <circle class="membro" cx={p.x(m)} cy={p.y(m)} r="3.6" fill="#1D4ED8" stroke="#FFFFFF" stroke-width="1" role="presentation" onclick={() => onescolher?.(m.membroId)}><title>{m.nome}</title></circle>
    {:else}
      <circle cx={p.x(m)} cy={p.y(m)} r="3.6" fill="#1D4ED8" stroke="#FFFFFF" stroke-width="1"><title>{m.nome}</title></circle>
    {/if}
  {/each}
  {#each igrejas as g (g.nome)}
    {@const t = g.principal ? T + 3 : contagem && !igrejas.some((x) => !x.verde) ? T - 2 : T}
    {#if dentro(p.x(g), p.y(g))}
      <g transform="translate({p.x(g)} {p.y(g)})"><title>{g.nome}</title>
        <circle r={t} fill={g.verde ? "#15803D" : "#9CA3AF"} stroke="#FFFFFF" stroke-width="2" />
        <path d="M0 {-t * 0.5} V{t * 0.45} M{-t * 0.4} {-t * 0.15} H{t * 0.4}" stroke="#FFFFFF" stroke-width="2" />
      </g>
    {/if}
  {/each}
  {#each pontos.filter(temLugar) as q, i (i)}
    <rect x={p.x(q) - 7} y={p.y(q) - 7} width="14" height="14" rx="4" fill="#FFB800" stroke="#FFFFFF" stroke-width="2" />
  {/each}
  {#if contagem}
    <!-- o número da contagem por cima das igrejas e dos pontos: a igreja no meio do bairro não esconde a conta -->
    {#each bairrosNoDesenho as b (b.nome)}
      {@const n = b.membros ?? 0}
      {#if n > 0 && dentro(p.x(b), p.y(b))}
        <text x={p.x(b)} y={p.y(b) + 4} text-anchor="middle" font-size={grande ? 12 : 10} font-weight="800" fill="#13294A"
          stroke="#FFFFFF" stroke-width="3" stroke-linejoin="round" paint-order="stroke">{n.toLocaleString("pt-BR")}</text>
      {/if}
    {/each}
  {/if}
  {#if arrasto}
    {@const x = p.x(arrasto.lugar)}
    {@const y = p.y(arrasto.lugar)}
    {#if arrasto.de}
      <circle cx={p.x(arrasto.de)} cy={p.y(arrasto.de)} r="7" fill="none" stroke="#6B7280" stroke-width="2" stroke-dasharray="3 3" />
      <path d="M{p.x(arrasto.de)} {p.y(arrasto.de)} L{x} {y}" stroke="#6B7280" stroke-width="2" stroke-dasharray="5 4" fill="none" />
    {/if}
    <g class="alfinete" class:segurando transform="translate({x} {y}) scale({grande ? 1.1 : 0.9})" role="slider" tabindex="0" aria-label="O alfinete da casa: arraste ou use as setas"
      aria-valuetext="{arrasto.lugar.lat.toFixed(5)}, {arrasto.lugar.lng.toFixed(5)}" aria-valuenow={0} onpointerdown={pegar} onkeydown={tecla}>
      <circle cx="0" cy="-22" r="22" fill="transparent" />
      <path d="M0 0 C -9 -12, -12 -18, -12 -24 A 12 12 0 1 1 12 -24 C 12 -18, 9 -12, 0 0 Z" fill="#DC2626" stroke="#FFFFFF" stroke-width="2" />
      <circle cx="0" cy="-24" r="4.5" fill="#FFFFFF" />
    </g>
    <g transform="translate({x} {y - (grande ? 32 : 28)})" pointer-events="none">
      <rect x={-arrasto.rotuloLargura / 2} y="-26" width={arrasto.rotuloLargura} height="22" rx="7" fill="#0A2342" />
      <text x="0" y="-11" text-anchor="middle" font-size="11.5" font-weight="700" fill="#FFFFFF">{arrasto.rotulo}</text>
    </g>
  {/if}
</svg>

<style>
  .desenho { display: block; width: 100%; height: auto; flex: none; border-radius: 14px; border: 1px solid var(--sv-borda); user-select: none; }
  .membro { cursor: pointer; }
  .alfinete { cursor: grab; outline: none; touch-action: none; }
  .alfinete.segurando { cursor: grabbing; }
  .alfinete:focus-visible path { stroke: #FFB800; stroke-width: 3; }
</style>
