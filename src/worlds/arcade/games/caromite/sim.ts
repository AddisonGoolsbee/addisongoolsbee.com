import { buildFlow, updateAI } from "./ai";
import { drive, stampTread, stepMines, stepShells, type Input, type World } from "./world";

export const IDLE: Input = { mx: 0, my: 0, aim: null, fire: false, mine: false };

export function step(w: World, input: Input, dt: number) {
  w.time += dt;
  w.budget = 1;
  if (w.freeze > 0) w.freeze -= dt;
  w.flowT -= dt;
  if (w.flowT <= 0 && w.player.alive) {
    buildFlow(w, w.player);
    w.flowT = 0.3;
  }
  for (const t of w.tanks) {
    if (t.cool > 0) t.cool -= dt;
    if (t.seen > 0) t.seen -= dt;
    if (!t.alive) continue;
    const ox = t.x;
    const oy = t.y;
    if (w.freeze <= 0) {
      if (t.player) {
        if (w.over !== "dead") drive(w, t, input, dt);
      } else updateAI(w, t, dt);
    }
    t.vx = (t.x - ox) / dt;
    t.vy = (t.y - oy) / dt;
    stampTread(w, t);
  }
  stepShells(w, dt);
  stepMines(w, dt);
  if (w.over) return;
  if (!w.player.alive) {
    w.over = "dead";
    w.events.push({ type: "dead" });
  } else if (w.tanks.every((t) => t.player || !t.alive)) {
    w.over = "clear";
    w.player.guard = Infinity;
    w.events.push({ type: "clear" });
  }
}
