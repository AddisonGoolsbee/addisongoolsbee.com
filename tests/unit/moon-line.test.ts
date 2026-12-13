import { describe, expect, it } from "vitest";
import { Matrix4, Quaternion, Vector3 } from "three";
import { LINE, linePoint, steer, type LineEnds } from "../../src/worlds/moon/line";

const footUp = new Vector3(0.2, 1, -0.1).normalize();
const foot = footUp.clone().multiplyScalar(37.2);
const ends: LineEnds = { top: foot.clone().addScaledVector(footUp, 300).add(new Vector3(0, 0, -40)), foot, side: new Vector3(1, 0, 0), topUp: new Vector3(0, 0.3, -1).normalize(), footUp };

const facing = (at: Vector3, to: Vector3, up: Vector3) => new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(at, to, up));
const angle = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b))));

function ride(down: boolean, start: Quaternion, target: Vector3) {
  let view: Quaternion | null = null;
  let worst = 0;
  let last: Quaternion | null = null;
  let end = new Vector3();
  for (let t = 0, i = 0; i < 2000; i++) {
    t += 1 / 60;
    const p = linePoint(ends, down, t);
    view = steer(view ?? start.clone(), target.clone().sub(p.at).normalize(), p.up, 1 / 60);
    const j = Math.min(1, t / LINE.join);
    const camera = new Quaternion().slerpQuaternions(start, view, j * j * (3 - 2 * j));
    if (last) worst = Math.max(worst, angle(last, camera));
    last = camera;
    end = p.at;
    if (p.done) break;
  }
  return { worst: (worst * 180) / Math.PI, end, view: view! };
}

describe("the fly line", () => {
  for (const down of [true, false])
    for (const yaw of [0, 1.5, 3, 4.5])
      it(`rides ${down ? "down" : "up"} from a start facing ${yaw} rad without the view ever snapping`, () => {
        const from = down ? ends.top : ends.foot;
        const up = down ? ends.topUp : ends.footUp;
        const ahead = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)).projectOnPlane(up).normalize();
        const start = facing(from, from.clone().add(ahead), up);
        const target = down ? foot.clone().add(new Vector3(30, 0, 0)) : ends.top.clone().addScaledVector(ends.topUp, 1.6);
        const r = ride(down, start, target);
        expect(r.worst).toBeLessThan(6);
        expect(r.end.distanceTo(down ? foot : ends.top)).toBeLessThan(2);
        const camUp = new Vector3(0, 1, 0).applyQuaternion(r.view);
        expect(Number.isFinite(camUp.x)).toBe(true);
      });

  it("takes the line's time from end to end", () => {
    expect(linePoint(ends, true, LINE.time - 0.01).done).toBe(false);
    expect(linePoint(ends, true, LINE.time).done).toBe(true);
  });
});
