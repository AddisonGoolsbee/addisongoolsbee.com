import { Box3, Vector3, type Mesh, type Object3D } from "three";
import type { Target } from "../../../src/engine/interact";
import { REACH } from "../../../src/engine/reach";
import { DT, checker, type PlaceSpec, type Probe, type Violation } from "./driver";

const Y = new Vector3(0, 1, 0);
const NZ = new Vector3(0, 0, -1);

export const centre = (o: Object3D) => {
  o.updateWorldMatrix(true, true);
  const box = new Box3().setFromObject(o);
  return box.isEmpty() ? o.getWorldPosition(new Vector3()) : box.getCenter(new Vector3());
};

export function walker(spec: PlaceSpec, p: Probe, o: { hop?: () => boolean; sprint?: boolean } = {}) {
  const check = checker(spec);
  let frame = 0;
  let violation: Violation | null = null;
  const held = new Set<string>();

  const frameOf = () => {
    const s = p.state()!;
    const up = Y.clone().applyQuaternion(s.body.quaternion);
    const fwd = NZ.clone().applyQuaternion(s.body.quaternion);
    return { s, up, fwd, eye: s.body.position.clone().addScaledVector(up, 0.6) };
  };

  const face = (target: Vector3, pitch = true) => {
    const { up, fwd, eye } = frameOf();
    const d = target.clone().sub(eye);
    const vertical = d.dot(up);
    const flat = d.clone().addScaledVector(up, -vertical);
    const right = fwd.clone().cross(up);
    const yaw = Math.atan2(-flat.dot(right), flat.dot(fwd));
    p.aim!(yaw, pitch ? Math.atan2(vertical, flat.length()) : 0);
  };

  const flat = (target: Vector3) => {
    const { s, up } = frameOf();
    return target.clone().sub(s.feet).projectOnPlane(up).length();
  };

  const keys = (want: string[]) => {
    for (const k of [...held]) if (!want.includes(k)) {
      p.key(k, false);
      held.delete(k);
    }
    for (const k of want) if (!held.has(k)) {
      p.key(k, true);
      held.add(k);
    }
  };

  const trail: string[] = [];
  const tick = (pick = false) => {
    p.tick(DT, pick);
    const was = violation;
    violation ??= check(p.state(), frame);
    if (process.env.FUZZ_TRACE && frame % 15 === 0) {
      const st = p.state()!;
      trail.push(`${frame} r=${st.feet.length().toFixed(2)} v=${st.body.velocity.dot(st.feet.clone().normalize()).toFixed(2)} keys=${[...held].join("+")} ${p.status?.().place ?? ""} ${p.status?.().grounded ?? ""}`);
      if (trail.length > 30) trail.shift();
    }
    if (process.env.FUZZ_TRACE && violation && !was) console.log(trail.join("\n"));
    frame++;
  };

  const wait = (seconds: number, done: () => boolean = () => false, input: () => string[] = () => []) => {
    for (let i = 0; i < seconds / DT; i++) {
      if (done() || p.done?.()) return true;
      keys(input());
      tick(true);
    }
    keys([]);
    return done();
  };

  const walkTo = (target: Vector3, within = 1.2, seconds = 30) => {
    let best = Infinity;
    let since = 0;
    let hop = 0;
    const ok = wait(seconds, () => flat(target) < within, () => {
      face(target, false);
      const d = flat(target);
      if (d < best - 0.05) {
        best = d;
        since = 0;
      } else since += DT;
      if (since > 0.8) {
        since = 0;
        if (o.hop?.() ?? true) hop = 3;
        best = d;
      }
      const jump = hop-- > 0 ? ["Space"] : [];
      return [d > 6 && o.sprint !== false ? "ShiftLeft" : "", "KeyW", ...jump].filter(Boolean);
    });
    keys([]);
    return ok;
  };

  const point = (t: Target) => centre(t.object);

  const parts = (t: Target) => {
    const out = [point(t)];
    t.object.traverse((o) => {
      if (o !== t.object && (o as Mesh).isMesh && o.visible) out.push(centre(o));
    });
    return out;
  };

  const hover = (t: Target, seconds = 6) => {
    const aims = parts(t);
    let k = 0;
    return wait(seconds, () => p.hovered!()?.id === t.id, () => {
      const at = aims[Math.floor(k / 20) % aims.length];
      face(at);
      const { eye } = frameOf();
      if (eye.distanceTo(at) > REACH * 0.8) return ["KeyW"];
      return k++ > 20 * aims.length + 40 ? ["KeyA"] : [];
    });
  };

  const use = (t: Target) => {
    if (!hover(t)) return false;
    p.use();
    tick(true);
    return true;
  };

  const click = (t: Target) => {
    if (!hover(t)) return false;
    p.mouse!("down");
    tick(true);
    p.mouse!("up");
    tick(true);
    return true;
  };

  return {
    face,
    walkTo,
    wait,
    hover,
    use,
    click,
    point,
    keys,
    tick,
    flat,
    frameOf,
    get violation() {
      return violation;
    },
    get frame() {
      return frame;
    },
  };
}
