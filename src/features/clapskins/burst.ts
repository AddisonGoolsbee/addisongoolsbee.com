import { acquireStage, releaseStage, wakeStage } from "../../engine/physics2d/loop";
import { plantPerches } from "../plant/perches";
import type { SkinId } from "./choice";
import type { EffectDef } from "./effects";
import { createSkinRenderer } from "./renderer";
import { LOOKS } from "./skins";
import { SkinSim } from "./sim";

const OWNER = "clap-skins";

export interface SkinBurst {
  fire(skin: SkinId, x: number, y: number, amount?: number): void;
  destroy(): void;
}

export async function createSkinBurst(): Promise<SkinBurst | null> {
  const canvas = document.createElement("canvas");
  canvas.dataset.testid = "clap-skin-burst";
  canvas.dataset.pieces = "0";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "2470" });
  const renderer = createSkinRenderer(canvas);
  if (!renderer) return null;
  const stage = await acquireStage(OWNER);
  document.body.append(canvas);
  const pools = new Map<SkinId, { sim: SkinSim; remove: () => void }>();
  let live = 0;
  let shown = false;
  let shownPieces = 0;
  let shownPerched = 0;

  const pool = (skin: SkinId, def: EffectDef) => {
    let p = pools.get(skin);
    if (p) return p;
    for (const [id, other] of pools) {
      if (other.sim.live || other.sim.perched) continue;
      other.remove();
      pools.delete(id);
    }
    const { field, remove } = stage.particles(def.pool, { radius: def.radius, restitution: def.restitution, friction: def.friction, gravityScale: def.gravity });
    p = { sim: new SkinSim(def, field), remove };
    p.sim.setView(window.innerWidth, window.innerHeight);
    pools.set(skin, p);
    return p;
  };

  const fit = () => {
    renderer.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2));
    for (const { sim } of pools.values()) sim.setView(window.innerWidth, window.innerHeight);
    shown = true;
    wakeStage();
  };

  const offStep = stage.onStep((dt) => {
    if (!live) return;
    const perches = plantPerches();
    let n = 0;
    let perched = 0;
    for (const { sim } of pools.values()) {
      if (sim.live || sim.perched) n += sim.step(dt, perches);
      perched += sim.perched;
    }
    live = n;
    if (n !== shownPieces) canvas.dataset.pieces = String((shownPieces = n));
    if (perched !== shownPerched) canvas.dataset.perched = String((shownPerched = perched));
  });

  const offFrame = stage.onFrame(() => {
    if ((!live && !shown) || renderer.lost) return false;
    if (!renderer.ready()) return true;
    renderer.clear();
    for (const { sim } of pools.values()) {
      if (!sim.live) continue;
      renderer.draw(sim.out, sim.write(), sim.groups, sim.def.glint);
    }
    renderer.finish();
    shown = live > 0;
    return shown;
  });

  fit();
  window.addEventListener("resize", fit);

  return {
    fire(skin, x, y, amount = 1) {
      const def = LOOKS[skin].fx;
      if (def === "confetti") throw new Error("confetti bursts from the portrait kit");
      if (renderer.lost) return;
      const { sim } = pool(skin, def);
      sim.burst(x, y, amount);
      sim.live = Math.max(sim.live, 1);
      live = Math.max(live, 1);
      canvas.dataset.effect = skin;
      wakeStage();
    },
    destroy() {
      offStep();
      offFrame();
      for (const p of pools.values()) p.remove();
      releaseStage(OWNER);
      window.removeEventListener("resize", fit);
      renderer.destroy();
      canvas.remove();
    },
  };
}
