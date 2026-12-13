import { CylinderGeometry, Quaternion, Vector3 } from "three";
import type { Kit } from "./kit";
import { DECK, EXIT, GANGWAY, IN, LEVEL, SHELL } from "./layout";

export const TONE = { wall: "#3a3266", trim: "gold", wood: "#a87a4e", plank: "#c79a62", rope: "#e8d4b0", dark: "#1a2138", inner: "#4a3f7d", flat: "#efe0b8" };

export function* buildShell(kit: Kit) {
  const { x0, x1, z0, z1, bottom, top, wall } = SHELL;
  const t = wall;
  kit.wallX(z1, x0 - t / 2, x1 + t / 2, bottom, top, t, TONE.wall, [
    { a: GANGWAY.x - 0.55, b: GANGWAY.x + 0.55, c: LEVEL.l3, d: LEVEL.l3 + 2.3 },
    { a: EXIT.x - EXIT.w / 2, b: EXIT.x + EXIT.w / 2, c: LEVEL.l1, d: LEVEL.l1 + EXIT.h },
    { a: -6.6, b: -3.2, c: 12.9, d: 14.5 },
  ]);
  yield;
  kit.wallX(z0, x0 - t / 2, x1 + t / 2, bottom, top, t, TONE.wall);
  yield;
  kit.wallZ(x0, z0, z1, bottom, top, t, TONE.wall);
  yield;
  kit.wallZ(x1, z0, z1, bottom, top, t, TONE.wall);
  yield;
  kit.block([x1 - x0 + 0.6, 0.25, z1 - z0 + 0.6], [0, top + 0.1, (z0 + z1) / 2], TONE.dark);
  kit.block([x1 - x0, 0.4, z1 - z0], [0, bottom + 0.2, (z0 + z1) / 2], TONE.dark);
  yield;
  for (const y of [LEVEL.l1 - 0.1, LEVEL.l3 - 0.1, top - 0.35]) {
    kit.block([x1 - x0 + 0.5, 0.14, 0.1], [0, y, z1 + 0.2], TONE.trim, { solid: false });
    kit.block([x1 - x0 + 0.5, 0.14, 0.1], [0, y, z0 - 0.2], TONE.trim, { solid: false });
    kit.block([0.1, 0.14, z1 - z0 + 0.5], [x0 - 0.2, y, (z0 + z1) / 2], TONE.trim, { solid: false });
    kit.block([0.1, 0.14, z1 - z0 + 0.5], [x1 + 0.2, y, (z0 + z1) / 2], TONE.trim, { solid: false });
    yield;
  }
  for (const [x, w] of [[GANGWAY.x, 1.1], [EXIT.x, EXIT.w]]) {
    const y = x === EXIT.x ? LEVEL.l1 : LEVEL.l3;
    const h = x === EXIT.x ? EXIT.h : 2.3;
    kit.block([w + 0.3, 0.16, 0.2], [x, y + h + 0.08, z1 + 0.2], TONE.trim, { solid: false });
    for (const s of [-1, 1]) kit.block([0.14, h, 0.2], [x + s * (w / 2 + 0.07), y + h / 2, z1 + 0.2], TONE.trim, { solid: false });
  }
  walk(kit, GANGWAY.x, GANGWAY.w, GANGWAY.z0, GANGWAY.z1, LEVEL.l3, 0.12, TONE.plank);
  yield;
  walk(kit, DECK.x, DECK.w, DECK.z0, DECK.z1, LEVEL.l1, 0.2, TONE.wood);
  yield;
}

function walk(kit: Kit, x: number, w: number, z0: number, z1: number, y: number, thick: number, tint: string) {
  const len = z1 - z0;
  kit.block([w, thick, len], [x, y - thick / 2, (z0 + z1) / 2], tint);
  const posts = Math.max(2, Math.round(len / 1.2) + 1);
  for (const s of [-1, 1]) {
    const px = x + s * (w / 2 - 0.04);
    kit.block([0.06, 1.0, len], [px, y + 0.5, (z0 + z1) / 2], null);
    for (let i = 0; i < posts; i++) kit.block([0.07, 1.0, 0.07], [px, y + 0.5, z0 + 0.1 + ((len - 0.2) * i) / (posts - 1)], TONE.dark, { solid: false });
    const rope = new CylinderGeometry(0.025, 0.025, len, 5);
    rope.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(0, 0, 1)));
    rope.translate(px, y + 0.95, (z0 + z1) / 2);
    kit.shape(rope, TONE.rope, false);
  }
}

export const inside = (p: Vector3, pad = 0) => p.x > SHELL.x0 - pad && p.x < SHELL.x1 + pad && p.z > SHELL.z0 - pad && p.z < SHELL.z1 - IN + pad && p.y > SHELL.bottom - pad && p.y < SHELL.top + pad;
