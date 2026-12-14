import { For, onCleanup, onMount } from "solid-js";
import { Group, Mesh, OrthographicCamera, Scene, WebGLRenderer, type Object3D } from "three";
import Starfield from "../../../components/Starfield";
import Stylesheet from "../../../components/Stylesheet";
import liveCss from "../../../index.css?inline";
import { triangles, type Skin } from "../skins/kit/look";
import { homePlanet, juggleOnlyPlanet, JUGGLE_PLANETS } from "../skins/kit/planets";
import { dress, thumbnail } from "../skins/kit/render";

const modules = import.meta.glob<{ default: Skin }>("../skins/*.ts", { eager: true });
const skins = Object.entries(modules)
  .filter(([path]) => !/\/(index|types)\.ts$/.test(path) && typeof modules[path].default?.ball === "function")
  .map(([, m]) => m.default);

const HOME = ["moon", "ring", "berry"] as const;

const query = new URLSearchParams(location.search);
const only = query.get("only")?.split(",");

const rows: { skin: Skin; count: number }[] = [
  ...skins.map((skin) => ({ skin, count: 7 })),
  { skin: { id: "home-planets", name: "Home planets (reused)", ball: (i, seed) => homePlanet(HOME[i % 3], seed) }, count: 3 },
  { skin: { id: "juggle-planets", name: "Juggle-only planets", ball: (i, seed) => juggleOnlyPlanet(i, seed) }, count: JUGGLE_PLANETS.length },
].filter((row) => !only || only.includes(row.skin.id));

const BIG = Number(query.get("r") ?? 50);
const SMALL = 23;

export default function SkinPreview() {
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let info!: HTMLParagraphElement;
  const frozen = query.has("t") ? Number(query.get("t")) : null;

  onMount(() => {
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.setClearColor(0x000000, 0);
    const scene = new Scene();
    const camera = new OrthographicCamera(0, 1, 0, -1, -500, 500);
    const balls: { el: HTMLElement; ball: Object3D; r: number; k: number }[] = [];
    for (const slot of root.querySelectorAll<HTMLElement>("[data-slot]")) {
      const row = rows.find((r) => r.skin.id === slot.dataset.skin)!;
      const k = Number(slot.dataset.slot);
      const ball = dress(row.skin.ball(k, 1));
      const holder = new Group();
      holder.add(ball);
      scene.add(holder);
      balls.push({ el: slot, ball: holder, r: Number(slot.dataset.r), k });
    }

    const layout = () => {
      const w = root.scrollWidth;
      const h = root.scrollHeight;
      renderer.setSize(w, h, false);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      camera.right = w;
      camera.bottom = -h;
      camera.updateProjectionMatrix();
      const base = root.getBoundingClientRect();
      for (const b of balls) {
        const r = b.el.getBoundingClientRect();
        b.ball.position.set(r.left - base.left + r.width / 2, -(r.top - base.top + r.height / 2), 0);
        b.ball.scale.setScalar(b.r);
      }
    };

    let frame = 0;
    let fps = 0;
    let last = performance.now();
    let count = 0;
    const draw = (now: number) => {
      const t = frozen ?? now / 1000;
      for (const b of balls) {
        b.ball.rotation.set(0.45 + Math.sin(t * 0.6 + b.k) * 0.35, t * (0.7 + 0.09 * b.k) + b.k * 0.8, Math.sin(t * 0.4 + b.k * 1.7) * 0.25);
      }
      renderer.render(scene, camera);
      count++;
      if (now - last > 1000) {
        fps = Math.round((count * 1000) / (now - last));
        last = now;
        count = 0;
      }
      info.textContent = `${balls.length} balls, ${renderer.info.render.calls} draw calls, ${renderer.info.render.triangles.toLocaleString()} triangles${frozen === null ? `, ${fps} fps` : ""}`;
      if (frozen === null) frame = requestAnimationFrame(draw);
    };

    const refresh = () => {
      layout();
      if (frozen !== null) draw(performance.now());
    };
    refresh();
    addEventListener("resize", refresh);
    void document.fonts.ready.then(refresh);
    if (frozen === null) frame = requestAnimationFrame(draw);
    root.dataset.ready = "true";

    onCleanup(() => {
      cancelAnimationFrame(frame);
      removeEventListener("resize", refresh);
      renderer.dispose();
      scene.traverse((o) => (o as Mesh).isMesh && (o as Mesh).geometry.dispose());
    });
  });

  return (
    <>
      <Stylesheet css={liveCss} />
      <div ref={root} data-testid="skin-preview" class="sky relative min-h-screen text-starlight">
        <Starfield />
        <canvas ref={canvas} class="absolute left-0 top-0 z-10 pointer-events-none" />
        <div class="relative px-5 sm:px-10 pt-8 pb-10">
          <h1 class="font-display font-semibold text-3xl">Juggle skins</h1>
          <p ref={info} class="text-sm text-starlight/70 mt-1" />
          <For each={rows}>
            {(row) => (
              <section class="flex flex-wrap items-center gap-x-6 gap-y-2 mt-3" data-row={row.skin.id}>
                <div class="w-48 shrink-0">
                  <p class="font-display font-semibold text-xl">{row.skin.name}</p>
                  <p class="text-xs font-extrabold uppercase tracking-[0.08em] text-starlight/60">
                    {row.skin.id} · {Math.round(Array.from({ length: row.count }, (_, i) => triangles(row.skin.ball(i, 1))).reduce((a, b) => a + b) / row.count)} tris avg
                  </p>
                </div>
                <img src={thumbnail(row.skin)} alt={`${row.skin.name} thumbnail`} data-thumb={row.skin.id} class="w-16 h-16 shrink-0 rounded-2xl bg-turquoise" />
                <div class="flex flex-wrap gap-4">
                  <For each={Array.from({ length: row.count }, (_, i) => i)}>
                    {(k) => <div data-slot={k} data-skin={row.skin.id} data-r={BIG} style={{ width: `${BIG * 2 + 8}px`, height: `${BIG * 2 + 8}px` }} />}
                  </For>
                </div>
                <div class="flex flex-wrap gap-1">
                  <For each={Array.from({ length: Math.min(row.count, 7) }, (_, i) => i)}>
                    {(k) => <div data-slot={k} data-skin={row.skin.id} data-r={SMALL} style={{ width: `${SMALL * 2 + 4}px`, height: `${SMALL * 2 + 4}px` }} />}
                  </For>
                </div>
              </section>
            )}
          </For>
        </div>
      </div>
    </>
  );
}
