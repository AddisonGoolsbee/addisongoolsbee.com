import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3, type Material, type Object3D } from "three";
import { box, type World } from "../../engine/physics3d";
import { color, disposeTree, toon } from "../../engine/style";
import { assemble, chamferBox, lathe, part, ring, rgb } from "../../engine/style/shapes";
import type { Trophy, TrophyModel } from "../../trophies/registry";
import { PEDESTAL } from "./layout";

const PLATE = { w: 0.46, h: 0.2, y: 0.62 };

function body(earned: boolean) {
  const stone = rgb(earned ? "paper" : "paper-dim");
  const parts = [
    part(chamferBox(0.82, 0.12, 0.82, 0.03), rgb("turquoise"), { at: [0, 0.06, 0], seed: 1 }),
    part(chamferBox(0.72, 0.08, 0.72, 0.02), stone, { at: [0, 0.16, 0], seed: 2 }),
    part(chamferBox(0.56, 0.78, 0.56, 0.04), stone, { at: [0, 0.59, 0], jitter: 0.04, seed: 3 }),
    part(chamferBox(0.6, 0.06, 0.6, 0.015), rgb("turquoise"), { at: [0, 0.27, 0], seed: 4 }),
    part(chamferBox(0.74, 0.08, 0.74, 0.02), stone, { at: [0, 1.0, 0], seed: 5 }),
    part(chamferBox(0.68, 0.05, 0.68, 0.015), rgb(earned ? "gold" : "dusk"), { at: [0, 1.065, 0], seed: 6 }),
    part(lathe([[0, 0], [0.26, 0], [0.28, 0.012], [0.28, 0.024], [0.24, 0.034], [0, 0.034]], 16), rgb(earned ? "gold-hi" : "muted"), { at: [0, PEDESTAL.height - 0.01, 0], seed: 7 }),
    part(chamferBox(PLATE.w + 0.04, PLATE.h + 0.04, 0.03, 0.008), rgb(earned ? "gold-lo" : "dusk"), { at: [0, PLATE.y, 0.29], seed: 8 }),
  ];
  if (earned) parts.push(part(ring(0.29, 0.012, 3, 24), rgb("gold"), { rot: [Math.PI / 2, 0, 0], at: [0, 0.205, 0], scale: [1.24, 1.24, 1], seed: 9 }));
  return new Mesh(assemble(parts), toon("#ffffff", { vertexColors: true }));
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return [...lines, line];
}

async function plate(trophy: Trophy) {
  await Promise.all([document.fonts.load("600 60px Fredoka"), document.fonts.load("700 28px Nunito")]);
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 224;
  const g = c.getContext("2d")!;
  g.fillStyle = color("gold").getStyle();
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = color("ink").getStyle();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "600 52px Fredoka";
  g.fillText(trophy.name, c.width / 2, 70, c.width - 40);
  g.font = "700 26px Nunito";
  g.fillStyle = color("muted").getStyle();
  wrap(g, trophy.blurb, c.width - 70).forEach((l, i) => g.fillText(l, c.width / 2, 138 + i * 32));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  const m = new Mesh(new PlaneGeometry(PLATE.w, PLATE.h), new MeshBasicMaterial({ map: t }));
  m.position.set(0, PLATE.y, 0.307);
  return m;
}

function silhouette(model: TrophyModel) {
  const dark = new MeshBasicMaterial({ color: color("night").lerp(color("dusk"), 0.35) });
  model.root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const old = m.material as Material | Material[];
    for (const x of Array.isArray(old) ? old : [old]) x.dispose();
    m.material = dark;
  });
  return model.root;
}

export interface Pedestal {
  group: Group;
  trophy: Trophy;
  earned: boolean;
  display: Object3D | null;
  model: TrophyModel | null;
  spin: number;
  turn: number;
}

export function placePedestal(world: World, trophy: Trophy, at: Vector3, angle: number): Pedestal {
  const group = new Group();
  group.position.copy(at);
  group.rotation.y = angle + Math.PI;
  world.add({ shape: box(0.82, PEDESTAL.height, 0.82), kind: "static", position: at.clone().setY(PEDESTAL.height / 2), quaternion: group.quaternion.clone(), friction: 0.8 });
  return { group, trophy, earned: false, display: null, model: null, spin: 0, turn: 0 };
}

export async function dress(p: Pedestal, earned: boolean) {
  const model = await p.trophy.model();
  const parts: Object3D[] = [body(earned)];
  if (earned) parts.push(await plate(p.trophy));
  const display = new Group();
  display.position.y = PEDESTAL.height + 0.024;
  display.scale.setScalar(PEDESTAL.show);
  display.add(earned ? model.root : silhouette(model));
  parts.push(display);
  for (const c of [...p.group.children]) {
    p.group.remove(c);
    disposeTree(c);
  }
  p.group.add(...parts);
  p.earned = earned;
  p.display = display;
  p.model = earned ? model : null;
  if (!earned) model.tick(99);
}
