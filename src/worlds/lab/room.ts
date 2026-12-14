import {
  AdditiveBlending,
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { box, convex, type World } from "../../engine/physics3d";
import { color, faceted, paint, toon, withOutline } from "../../engine/style";
import { assemble, box as slab, chamferBox, lathe, part, rgb, ring as torus, rod } from "../../engine/style/shapes";
import { CROSS, HATCH_H, HATCH_OPEN, HATCH_W, TUBE } from "../station/passage";

export const ROOM = { halfX: 6, halfZ: 8, height: 5, bayHalf: 4.2, bayTop: 4.3, rail: 1.45 };

export interface Room {
  group: Group;
  pad: Vector3;
  door: Mesh;
  ring: Mesh;
  drop: { feather: Vector3; ball: Vector3 };
}

export const DOOR = { x: 3.6, half: HATCH_W / 2, height: 2.3, open: 1.25 };
export const PASSAGE = { x0: DOOR.x - DOOR.half, x1: DOOR.x + DOOR.half, cross: ROOM.halfZ + CROSS, end: ROOM.halfZ + TUBE };
const PANE = { x0: -0.8, x1: 0.8, z0: -3.4, z1: -1 };

export const DROP = { x: 3.6, z: -5.2, gap: 0.65, release: 3.9 };

export const RAMP = { low: -3.7, high: -5.7, rise: 0.5, z0: 3.8, z1: 5 };

export const rampAt = (x: number) => (RAMP.rise * (RAMP.low - x)) / (RAMP.low - RAMP.high);

function solid(world: World, group: Group, size: [number, number, number], at: [number, number, number], tint: string, outline = false) {
  const mesh = new Mesh(paint(faceted(new BoxGeometry(...size)), tint, 0.035), toon("#ffffff", { vertexColors: true }));
  mesh.position.set(...at);
  if (outline) withOutline(mesh);
  group.add(mesh);
  world.add({ shape: box(...size), kind: "static", position: new Vector3(...at), friction: 0.8, restitution: 0.1 });
  return mesh;
}

function sign(text: string, w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext("2d")!;
  g.fillStyle = "#121838";
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "#ffcf3f";
  g.lineWidth = 8;
  g.strokeRect(10, 10, c.width - 20, c.height - 20);
  g.fillStyle = "#fff1c9";
  g.font = `600 ${Math.round(c.height * 0.42)}px Fredoka, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, c.width / 2, c.height / 2 + 4);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: t, toneMapped: false }));
}

function floor(world: World, g: Group) {
  const { halfX: X, halfZ: Z } = ROOM;
  const x0 = -X - 0.5;
  const x1 = X + 0.5;
  const z0 = -Z - 0.5;
  const z1 = Z + 0.5;
  const slab = (a: number, b: number, c: number, d: number) => solid(world, g, [b - a, 1, d - c], [(a + b) / 2, -0.5, (c + d) / 2], "dusk");
  slab(x0, PANE.x0, z0, z1);
  slab(PANE.x1, x1, z0, z1);
  slab(PANE.x0, PANE.x1, z0, PANE.z0);
  slab(PANE.x0, PANE.x1, PANE.z1, z1);
  const w = PANE.x1 - PANE.x0;
  const d = PANE.z1 - PANE.z0;
  const glass = new Mesh(new BoxGeometry(w, 0.04, d), new MeshToonMaterial({ color: color("crystal"), transparent: true, opacity: 0.12, depthWrite: false }));
  glass.position.set((PANE.x0 + PANE.x1) / 2, -0.02, (PANE.z0 + PANE.z1) / 2);
  g.add(glass);
  world.add({ shape: box(w, 0.04, d), kind: "static", position: glass.position.clone(), friction: 0.8, restitution: 0.1 });
  for (const [sx, sz, px, pz] of [
    [w + 0.16, 0.08, 0, PANE.z0 - 0.04],
    [w + 0.16, 0.08, 0, PANE.z1 + 0.04],
    [0.08, d, PANE.x0 - 0.04, (PANE.z0 + PANE.z1) / 2],
    [0.08, d, PANE.x1 + 0.04, (PANE.z0 + PANE.z1) / 2],
  ]) {
    const rim = new Mesh(new BoxGeometry(sx, 0.02, sz), toon("gold"));
    rim.position.set(px, 0.01, pz);
    g.add(rim);
  }
}

function backWall(world: World, g: Group) {
  const { halfX: X, halfZ: Z, height: H } = ROOM;
  const z = Z + 0.25;
  solid(world, g, [PASSAGE.x0 + X + 0.5, H, 0.5], [(PASSAGE.x0 - X - 0.5) / 2, H / 2, z], "night");
  solid(world, g, [X + 0.5 - PASSAGE.x1, H, 0.5], [(PASSAGE.x1 + X + 0.5) / 2, H / 2, z], "night");
  solid(world, g, [HATCH_W, H - HATCH_H, 0.5], [DOOR.x, (H + HATCH_H) / 2, z], "night");
}

const HUB_FLOOR = "#3f4562";
const HUB_WALL = "#dcd8cc";
const HUB_CEIL = "#c8c9cf";
const HUB_TRIM = "#2fc6b3";

function passage(world: World, g: Group) {
  const z0 = ROOM.halfZ + 0.5;
  const z1 = PASSAGE.end;
  const zc = (z0 + z1) / 2;
  const len = z1 - z0;
  solid(world, g, [HATCH_W, 1, len], [DOOR.x, -0.5, zc], HUB_FLOOR);
  solid(world, g, [0.08, HATCH_H, len], [PASSAGE.x0 - 0.04, HATCH_H / 2, zc], HUB_CEIL);
  solid(world, g, [0.08, HATCH_H, len], [PASSAGE.x1 + 0.04, HATCH_H / 2, zc], HUB_CEIL);
  solid(world, g, [HATCH_W + 0.16, 0.08, len], [DOOR.x, HATCH_H + 0.04, zc], HUB_CEIL);
  for (const z of [z1 - 0.6, z1 - 1.4]) {
    const strip = new Mesh(new BoxGeometry(HATCH_W, 0.06, 0.1), new MeshBasicMaterial({ color: color(HUB_TRIM) }));
    strip.position.set(DOOR.x, HATCH_H - 0.03, z);
    g.add(strip);
  }
  world.add({ shape: box(HATCH_W, HATCH_H, 0.1), kind: "static", position: new Vector3(DOOR.x, HATCH_H / 2, z1 + 0.08) });

  const part = (size: [number, number, number], at: [number, number, number], tint: string) => {
    const m = new Mesh(new BoxGeometry(...size), toon(tint));
    m.position.set(...at);
    g.add(m);
    return m;
  };
  part([0.16, HATCH_H + 0.16, 0.22], [PASSAGE.x0 - 0.08, (HATCH_H + 0.16) / 2, z1 + 0.09], HUB_TRIM);
  part([0.16, HATCH_H + 0.16, 0.22], [PASSAGE.x1 + 0.08, (HATCH_H + 0.16) / 2, z1 + 0.09], HUB_TRIM);
  part([HATCH_W + 0.32, 0.16, 0.22], [DOOR.x, HATCH_H + 0.08, z1 + 0.09], "#262b40");
  const hub = z1 + 0.2;
  const deep = 4;
  part([6, 0.02, deep], [DOOR.x, -0.01, hub + deep / 2], HUB_FLOOR);
  part([6, 4.5, 0.1], [DOOR.x, 2.25, hub + deep], HUB_WALL);
  part([0.1, 4.5, deep], [DOOR.x - 3, 2.25, hub + deep / 2], HUB_WALL);
  part([0.1, 4.5, deep], [DOOR.x + 3, 2.25, hub + deep / 2], HUB_WALL);
  part([6, 0.1, deep], [DOOR.x, 4.5, hub + deep / 2], HUB_CEIL);
  part([6, 0.12, 0.02], [DOOR.x, 0.38, hub + deep - 0.06], HUB_TRIM);
  const hinge = new Group();
  hinge.position.set(PASSAGE.x0, 0, z1 + 0.1);
  hinge.rotation.y = HATCH_OPEN;
  g.add(hinge);
  const hatch = new Mesh(new BoxGeometry(HATCH_W, HATCH_H - 0.04, 0.06), toon(HUB_TRIM));
  hatch.position.set(HATCH_W / 2, HATCH_H / 2, 0);
  hinge.add(hatch);
}

export function buildRoom(world: World): Room {
  const g = new Group();
  const { halfX: X, halfZ: Z, height: H, bayHalf, bayTop, rail } = ROOM;
  floor(world, g);
  for (let i = -X + 1; i < X; i += 2) {
    const strip = new Mesh(new BoxGeometry(0.04, 0.01, Z * 2 - 0.4), new MeshBasicMaterial({ color: color("lagoon-deep") }));
    strip.position.set(i, 0.006, 0);
    g.add(strip);
  }
  solid(world, g, [0.5, H, Z * 2 + 1], [-X - 0.25, H / 2, 0], "night");
  solid(world, g, [0.5, H, Z * 2 + 1], [X + 0.25, H / 2, 0], "night");
  backWall(world, g);
  passage(world, g);
  solid(world, g, [X * 2 + 1, 0.4, Z * 2 + 1], [0, H + 0.2, 0], "abyss");
  const side = X - bayHalf;
  solid(world, g, [side, H, 0.5], [-X + side / 2, H / 2, -Z - 0.25], "night");
  solid(world, g, [side, H, 0.5], [X - side / 2, H / 2, -Z - 0.25], "night");
  solid(world, g, [bayHalf * 2, H - bayTop, 0.5], [0, bayTop + (H - bayTop) / 2, -Z - 0.25], "night");
  for (let z = -Z + 1.5; z < Z; z += 3) {
    for (const x of [-X + 0.12, X - 0.12]) {
      const rib = new Mesh(paint(faceted(new BoxGeometry(0.24, H, 0.3)), "muted", 0.03), toon("#ffffff", { vertexColors: true }));
      rib.position.set(x, H / 2, z);
      g.add(rib);
    }
    const beam = new Mesh(new BoxGeometry(X * 2, 0.2, 0.26), toon("muted"));
    beam.position.set(0, H - 0.1, z);
    g.add(beam);
  }
  const gap = 1.3;
  const span = bayHalf - gap;
  for (const sideX of [-1, 1]) {
    const x = sideX * (gap + span / 2);
    const glass = new Mesh(new BoxGeometry(span, rail, 0.06), new MeshToonMaterial({ color: color("crystal"), transparent: true, opacity: 0.16, depthWrite: false }));
    glass.position.set(x, rail / 2, -Z + 0.4);
    g.add(glass);
    world.add({ shape: box(span, rail, 0.06), kind: "static", position: glass.position.clone(), friction: 0.3 });
    const railTop = new Mesh(new BoxGeometry(span, 0.06, 0.1), toon("gold"));
    railTop.position.set(x, rail, -Z + 0.4);
    const post = new Mesh(new BoxGeometry(0.08, rail, 0.1), toon("gold"));
    post.position.set(sideX * gap, rail / 2, -Z + 0.4);
    g.add(railTop, post);
  }
  const lip = new Mesh(new BoxGeometry(bayHalf * 2, 0.05, 0.4), new MeshBasicMaterial({ color: color("gold") }));
  lip.position.set(0, 0.03, -Z + 0.05);
  g.add(lip);
  const field = new Mesh(
    new PlaneGeometry(bayHalf * 2, bayTop),
    new MeshBasicMaterial({ color: color("lagoon"), transparent: true, opacity: 0.05, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
  );
  field.position.set(0, bayTop / 2, -Z - 0.02);
  g.add(field);

  solid(world, g, [2, 0.08, 0.9], [-1.8, 0.82, 1.2], "paper-dim", true);
  for (const [lx, lz] of [
    [-2.7, 0.85],
    [-0.9, 0.85],
    [-2.7, 1.55],
    [-0.9, 1.55],
  ]) {
    const leg = new Mesh(new BoxGeometry(0.07, 0.78, 0.07), toon("muted"));
    leg.position.set(lx, 0.39, lz);
    g.add(leg);
  }
  world.add({ shape: box(1.9, 0.78, 0.8), kind: "static", position: new Vector3(-1.8, 0.39, 1.2), friction: 0.8 });
  solid(world, g, [0.9, 0.06, 4], [-X + 0.45, 1.25, -2.5], "paper-dim", true);
  solid(world, g, [0.9, 0.06, 4], [-X + 0.45, 2.3, -2.5], "paper-dim", true);
  solid(world, g, [0.9, 0.06, 3], [X - 0.45, 1.1, 3.6], "paper-dim", true);

  const wedge = [RAMP.low, RAMP.high].flatMap((x) => [RAMP.z0, RAMP.z1].map((z) => new Vector3(x, 0, z)));
  wedge.push(new Vector3(RAMP.high, RAMP.rise, RAMP.z0), new Vector3(RAMP.high, RAMP.rise, RAMP.z1));
  const ramp = withOutline(new Mesh(paint(faceted(new ConvexGeometry(wedge)), "plum-deep", 0.05), toon("#ffffff", { vertexColors: true })));
  g.add(ramp);
  const hull = convex(wedge);
  world.add({ shape: hull.shape, kind: "static", position: hull.center, friction: 0.8, restitution: 0.1 });

  const title = sign("PHYSICS LAB", 3.2, 0.7);
  title.position.set(0, 3.3, Z - 0.01);
  title.rotation.y = Math.PI;
  g.add(title);
  const dressed = toon("#ffffff", { vertexColors: true });
  const door = new Mesh(part(chamferBox(HATCH_W, DOOR.height, 0.08, 0.015), rgb("turquoise"), { jitter: 0.03 }), dressed);
  door.position.set(DOOR.x, DOOR.height / 2, Z - 0.05);
  withOutline(door);
  g.add(door);
  const doorSign = sign("STATION", 1.2, 0.32);
  doorSign.position.set(DOOR.x, 2.55, Z - 0.02);
  doorSign.rotation.y = Math.PI;
  g.add(doorSign);
  const leaf: BufferGeometry[] = [];
  const GOLD = rgb("gold");
  const panel = rgb("turquoise").map((c) => c * 1.3) as [number, number, number];
  for (const f of [-1, 1]) {
    const rot: [number, number, number] = [(f * Math.PI) / 2, 0, 0];
    leaf.push(
      part(chamferBox(HATCH_W - 0.3, 0.8, 0.02, 0.006), panel, { at: [0, -0.57, f * 0.045] }),
      part(slab(HATCH_W - 0.1, 0.16, 0.012), rgb("muted"), { at: [0, -1.04, f * 0.046] }),
      part(torus(0.2, 0.03, 4, 8), rgb("ink"), { at: [0, 0.5, f * 0.045], rot: [0, 0, Math.PI / 8] }),
      part(lathe([[0.2, 0], [0, 0.004]], 8, Math.PI / 8), rgb("night"), { at: [0, 0.5, f * 0.04], rot }),
      part(lathe([[0, 0], [0.045, 0], [0.04, 0.02], [0, 0.02]], 8), GOLD, { at: [DOOR.half - 0.2, -0.05, f * 0.04], rot }),
      part(rod(0.014, 0.05, 6, 0), GOLD, { at: [DOOR.half - 0.2, -0.05, f * 0.075], rot }),
      part(chamferBox(0.15, 0.028, 0.028, 0.008), GOLD, { at: [DOOR.half - 0.26, -0.05, f * 0.1] }),
    );
  }
  door.add(new Mesh(assemble(leaf), dressed));

  const pad = new Vector3(0, 0, -Z + 1.7);
  const base = new Mesh(faceted(new CylinderGeometry(0.9, 1, 0.12, 8)), toon("night"));
  base.position.set(pad.x, 0.06, pad.z);
  g.add(base);
  world.add({ shape: box(1.6, 0.12, 1.6), kind: "static", position: new Vector3(pad.x, 0.06, pad.z), friction: 0.8 });
  const ring = new Mesh(new RingGeometry(0.55, 0.78, 8), new MeshBasicMaterial({ color: color("gold"), transparent: true, opacity: 0.9, side: DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(pad.x, 0.13, pad.z);
  g.add(ring);
  const glow = new Mesh(new CircleGeometry(0.5, 8), new MeshBasicMaterial({ color: color("gold"), transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(pad.x, 0.125, pad.z);
  g.add(glow);

  const dispenser = solid(world, g, [1.5, 0.32, 0.5], [DROP.x, H - 0.6, DROP.z], "muted", true);
  const label = sign("DROP TEST", 1.2, 0.22);
  label.position.set(DROP.x, H - 0.6, DROP.z + 0.26);
  g.add(label);
  for (const dx of [-DROP.gap / 2, DROP.gap / 2]) {
    const mouth = new Mesh(new CircleGeometry(0.13, 8), new MeshBasicMaterial({ color: color("gold") }));
    mouth.rotation.x = Math.PI / 2;
    mouth.position.set(DROP.x + dx, dispenser.position.y - 0.165, DROP.z);
    const beam = new Mesh(
      new CylinderGeometry(0.16, 0.16, H - 0.8, 8, 1, true),
      new MeshBasicMaterial({ color: color("lagoon"), transparent: true, opacity: 0.06, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
    );
    beam.position.set(DROP.x + dx, (H - 0.8) / 2, DROP.z);
    const mark = new Mesh(new RingGeometry(0.2, 0.26, 8), new MeshBasicMaterial({ color: color("gold"), side: DoubleSide }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(DROP.x + dx, 0.007, DROP.z);
    g.add(mouth, beam, mark);
  }
  const zone = new Mesh(new PlaneGeometry(1.5, 0.8), new MeshBasicMaterial({ color: color("night"), transparent: true, opacity: 0.6 }));
  zone.rotation.x = -Math.PI / 2;
  zone.position.set(DROP.x, 0.004, DROP.z);
  g.add(zone);

  for (const [x, z, tint] of [
    [-3, -4, "#ffd08a"],
    [3, 3, "#ffd08a"],
    [0, -6.5, "#ffcf3f"],
  ] as const) {
    const lamp = new PointLight(tint, 9, 9, 1.4);
    lamp.position.set(x, H - 0.5, z);
    g.add(lamp);
    const bulb = new Mesh(new CircleGeometry(0.22, 8), new MeshBasicMaterial({ color: tint }));
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set(x, H - 0.21, z);
    g.add(bulb);
  }
  const release = (dx: number) => new Vector3(DROP.x + dx, DROP.release, DROP.z);
  return { group: g, pad: pad.setY(0.12), door, ring, drop: { feather: release(-DROP.gap / 2), ball: release(DROP.gap / 2) } };
}
