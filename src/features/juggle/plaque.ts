import { Box3, CanvasTexture, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3, type BufferGeometry } from "three";
import { color, toon } from "../../engine/style";
import { assemble, chamferBox, part, rgb, tube } from "../../engine/style/shapes";
import type { TrophyModel } from "../../trophies/registry";

const HEIGHT = 0.6;
const W = 0.42;
const H = 0.46;
const D = 0.04;
const BALLS = ["moon", "berry", "lagoon"] as const;

const painted = () => toon("#ffffff", { vertexColors: true });

async function label() {
  await document.fonts.load("600 64px Fredoka");
  const c = Object.assign(document.createElement("canvas"), { width: 512, height: 96 });
  const g = c.getContext("2d")!;
  g.fillStyle = color("gold").getStyle();
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = color("ink").getStyle();
  g.font = "600 58px Fredoka";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("MASTER JUGGLER", c.width / 2, c.height / 2 + 4);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const loop = (u: number) => new Vector3(Math.sin(u * Math.PI * 2) * W * 0.3, H * 0.62 + Math.sin(u * Math.PI * 4) * H * 0.16, D / 2 + 0.07);

export async function masterJuggler(): Promise<TrophyModel> {
  const parts: BufferGeometry[] = [
    part(chamferBox(W, H, D, 0.012), rgb("turquoise"), { at: [0, H / 2, 0], jitter: 0.05, seed: 1 }),
    part(chamferBox(W + 0.03, 0.03, D + 0.012, 0.008), rgb("gold-lo"), { at: [0, H, 0], seed: 2 }),
    part(chamferBox(W + 0.03, 0.03, D + 0.012, 0.008), rgb("gold-lo"), { at: [0, 0.015, 0], seed: 3 }),
    part(chamferBox(0.03, H, D + 0.012, 0.008), rgb("gold"), { at: [-W / 2, H / 2, 0], seed: 4 }),
    part(chamferBox(0.03, H, D + 0.012, 0.008), rgb("gold"), { at: [W / 2, H / 2, 0], seed: 5 }),
    part(chamferBox(0.08, 0.012, 0.16, 0.004), rgb("gold-deep"), { at: [0, 0.006, -0.05], seed: 6 }),
    part(tube(Array.from({ length: 33 }, (_, k) => loop(k / 32)), 0.0045, 48, 4, true), rgb("seafoam"), { seed: 7 }),
  ];
  const root = new Group();
  root.add(new Mesh(assemble(parts), painted()));
  const plate = new Mesh(new PlaneGeometry(W * 0.78, W * 0.78 * (96 / 512)), new MeshBasicMaterial({ map: await label() }));
  plate.position.set(0, H * 0.17, D / 2 + 0.004);
  root.add(plate);
  const balls = BALLS.map((name, i) => {
    const ball = new Mesh(assemble([part(new IcosahedronGeometry(0.038, 1), rgb(name), { jitter: 0.08, seed: 10 + i })]), painted());
    root.add(ball);
    return ball;
  });
  const size = new Box3().setFromObject(root).getSize(new Vector3());
  root.scale.setScalar(HEIGHT / Math.max(size.y, size.x * 0.9));
  const tick = (t: number) =>
    balls.forEach((b, i) => {
      b.position.copy(loop((t * 0.45 + i / 3) % 1));
      b.rotation.set(t * 1.3 + i, t * 0.9, 0);
    });
  tick(0);
  return { root, tick };
}
