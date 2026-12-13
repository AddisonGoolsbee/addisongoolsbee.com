import type { Vector3 } from "three";
import type { PlaceSpec, Probe } from "./driver";
import { walker } from "./nav";
import { matches, type Thing } from "../places/things";

export interface Reached {
  id: string;
  reached: boolean;
  used: boolean;
  changed: boolean;
}

export function tour(spec: PlaceSpec, p: Probe, things: Thing[], only: (id: string) => boolean = () => true, o: { settle?: number; hop?: () => boolean; sprint?: boolean; near?: (at: Vector3) => void; click?: boolean; drag?: boolean; walk?: number } = {}) {
  const settle = o.settle ?? 14;
  const w = walker(spec, p, { hop: o.hop, sprint: o.sprint });
  w.wait(0.5);
  const all = p.targets!();
  const undeclared = all.filter((t) => !things.some((x) => matches(x, t.id))).map((t) => t.id);
  const todo = all.filter((t) => only(t.id) && things.some((x) => matches(x, t.id)));
  const done = new Set<string>();
  const results: Reached[] = [];
  const thingOf = (id: string) => things.find((x) => matches(x, id))!;
  while (todo.length && !w.violation) {
    const ready = todo.filter((t) => (t.enabled?.() ?? true) && !thingOf(t.id).gated && (!thingOf(t.id).after || done.has(thingOf(t.id).after!)));
    if (!ready.length) break;
    const t = ready.reduce((a, b) => (w.flat(w.point(a)) <= w.flat(w.point(b)) ? a : b));
    const thing = thingOf(t.id);
    o.near?.(w.point(t));
    thing.start?.(p, w, t.id);
    const reached = w.walkTo(w.point(t), 1.6, o.walk ?? 45);
    let used = false;
    if (thing.how === "grip") {
      used = w.hover(t);
      if (used) {
        p.mouse!("down");
        let k = 0;
        const stroke = [[0, 8], [0, -8], [8, 0], [-8, 0]];
        w.wait(settle, () => thing.done(p, w, t.id), () => {
          if (!o.drag) return ["KeyD"];
          const [dx, dy] = stroke[Math.floor(k++ / 40) % 4];
          p.mouse!("move", dx, dy);
          return [];
        });
        p.mouse!("up");
      }
    } else used = o.click ? w.click(t) : w.use(t);
    const changed = w.wait(settle, () => thing.done(p, w, t.id));
    results.push({ id: t.id, reached: reached || used, used, changed });
    done.add(t.id);
    todo.splice(todo.indexOf(t), 1);
    if (changed) thing.then?.(p, w);
  }
  for (const t of todo) if (!thingOf(t.id).gated) results.push({ id: t.id, reached: false, used: false, changed: false });
  const gated = todo.filter((t) => thingOf(t.id).gated).map((t) => `${t.id}: ${thingOf(t.id).gated}`);
  return { results, undeclared, gated, violation: w.violation, frames: w.frame };
}

export const failed = (r: Reached[]) => r.filter((x) => !x.reached || !x.used || !x.changed);
