import {
  AdditiveBlending,
  BoxGeometry,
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

export const ROOM = { halfX: 6, halfZ: 8, height: 5, bayHalf: 4.2, bayTop: 4.3, rail: 1.45 };

export interface Room {
  group: Group;
  pad: Vector3;
  door: Mesh;
  ring: Mesh;
  drop: { feather: Vector3; ball: Vector3 };
}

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

export function buildRoom(world: World): Room {
  const g = new Group();
  const { halfX: X, halfZ: Z, height: H, bayHalf, bayTop, rail } = ROOM;
  solid(world, g, [X * 2 + 1, 1, Z * 2 + 1], [0, -0.5, 0], "dusk");
  for (let i = -X + 1; i < X; i += 2) {
    const strip = new Mesh(new BoxGeometry(0.04, 0.01, Z * 2 - 0.4), new MeshBasicMaterial({ color: color("lagoon-deep") }));
    strip.position.set(i, 0.006, 0);
    g.add(strip);
  }
  solid(world, g, [0.5, H, Z * 2 + 1], [-X - 0.25, H / 2, 0], "night");
  solid(world, g, [0.5, H, Z * 2 + 1], [X + 0.25, H / 2, 0], "night");
  solid(world, g, [X * 2 + 1, H, 0.5], [0, H / 2, Z + 0.25], "night");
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
  const door = new Mesh(paint(faceted(new BoxGeometry(1.4, 2.3, 0.08)), "turquoise", 0.03), toon("#ffffff", { vertexColors: true }));
  door.position.set(3.6, 1.15, Z - 0.05);
  withOutline(door);
  g.add(door);
  const doorSign = sign("HOME", 1, 0.32);
  doorSign.position.set(3.6, 2.55, Z - 0.02);
  doorSign.rotation.y = Math.PI;
  g.add(doorSign);
  const knob = new Mesh(new CylinderGeometry(0.05, 0.05, 0.08, 8), toon("gold"));
  knob.rotation.x = Math.PI / 2;
  knob.position.set(3.1, 1.1, Z - 0.12);
  g.add(knob);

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
