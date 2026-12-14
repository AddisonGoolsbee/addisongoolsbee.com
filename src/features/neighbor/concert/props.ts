import { Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, PointLight, Quaternion, Vector3, type BufferGeometry } from "three";
import { convex, type Body, type World } from "../../../engine/physics3d";
import { color, toon, withOutline } from "../../../engine/style";
import { assemble, chamferBox, lathe, part, rgb, rod } from "../../../engine/style/shapes";
import { palette, ramps } from "../../../palette";
import type { Spot } from "../far/stage";
import { canvasTexture } from "../house/text";
import { mix } from "../house/tint";

export interface Show {
  pulse: number;
  cue: number;
  bloom: number;
  flash: number;
}

export interface Wall {
  position: Vector3;
  normal: Vector3;
}

const UP = new Vector3(0, 1, 0);
const BUDS = 10;
const STAGE_H = 0.16;
const LIGHTS = 3;
const POST = 1.15;

function flower(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    parts.push(part(chamferBox(0.07, 0.016, 0.13, 0.006), rgb("moonlit-hi"), { at: [Math.sin(a) * 0.075, 0, Math.cos(a) * 0.075], rot: [0.35, a, 0], jitter: 0.06, seed: i }));
  }
  parts.push(part(lathe([[0, -0.01], [0.04, 0], [0.035, 0.025], [0, 0.03]], 7), rgb("gold"), {}));
  return assemble(parts);
}

const bud = () => part(lathe([[0, -0.02], [0.045, 0.02], [0.05, 0.07], [0.025, 0.12], [0, 0.14]], 6), mix("lagoon-deep", "turquoise-deep", 0.3), { jitter: 0.07 });

function portrait() {
  return canvasTexture(
    320,
    240,
    (g) => {
      const poly = (fill: string, ...pts: number[]) => {
        g.fillStyle = fill;
        g.strokeStyle = fill;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
        g.closePath();
        g.fill();
        g.stroke();
      };
      const edge = (...pts: number[]) => {
        g.strokeStyle = palette.ink;
        g.lineWidth = 4;
        g.lineJoin = "round";
        g.beginPath();
        g.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
        g.closePath();
        g.stroke();
      };
      poly(palette["turquoise-deep"], 0, 0, 320, 0, 320, 240, 0, 240);
      poly(palette.turquoise, 0, 0, 180, 0, 0, 150);
      poly(palette.moon, 250, 30, 278, 38, 286, 64, 266, 84, 240, 78, 230, 52);
      poly(palette["lagoon-deep"], 0, 190, 120, 170, 320, 184, 320, 240, 0, 240);
      poly(palette.seafoam, 0, 190, 120, 170, 90, 200, 0, 214);

      const [skinLit, skin] = ramps.leather;
      poly(palette.lagoon, 70, 222, 76, 150, 92, 138, 126, 138, 138, 150, 144, 222);
      poly(palette.seafoam, 70, 222, 76, 150, 92, 138, 108, 138, 100, 222);
      edge(70, 222, 76, 150, 92, 138, 126, 138, 138, 150, 144, 222);
      poly(skin, 109, 86, 126, 92, 132, 110, 126, 128, 109, 134, 92, 128, 86, 110, 92, 92);
      poly(skinLit, 109, 86, 92, 92, 86, 110, 100, 106, 109, 94);
      edge(109, 86, 126, 92, 132, 110, 126, 128, 109, 134, 92, 128, 86, 110, 92, 92);
      poly(palette.dusk, 90, 92, 109, 78, 128, 92, 120, 86, 100, 86);
      poly(skin, 134, 148, 152, 112, 162, 92, 170, 96, 160, 116, 142, 154);
      edge(134, 148, 152, 112, 162, 92, 170, 96, 160, 116, 142, 154);

      const alien = mix("portal", "moonlit", 0.42).map((v) => Math.round(v * 255));
      const alienDark = mix("portal", "plum-deep", 0.3).map((v) => Math.round(v * 255));
      const knit = mix("gold-deep", "paper-dim", 0.3).map((v) => Math.round(v * 255));
      const css = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;
      poly(css(knit), 196, 222, 200, 158, 216, 146, 250, 146, 264, 158, 268, 222);
      edge(196, 222, 200, 158, 216, 146, 250, 146, 264, 158, 268, 222);
      poly(css(alien), 233, 78, 256, 88, 264, 112, 256, 136, 233, 144, 210, 136, 202, 112, 210, 88);
      poly(css(alienDark), 233, 144, 256, 136, 264, 112, 246, 120);
      edge(233, 78, 256, 88, 264, 112, 256, 136, 233, 144, 210, 136, 202, 112, 210, 88);
      poly(palette["moonlit-hi"], 224, 104, 242, 104, 246, 116, 233, 124, 220, 116);
      poly(palette.ink, 231, 108, 237, 108, 238, 115, 230, 115);
      g.strokeStyle = css(alienDark);
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(222, 84);
      g.lineTo(212, 58);
      g.moveTo(244, 84);
      g.lineTo(254, 58);
      g.stroke();
      poly(palette.gold, 206, 60, 218, 56, 214, 66);
      poly(palette.gold, 248, 56, 260, 60, 252, 66);
      poly(css(alien), 198, 152, 180, 118, 172, 96, 164, 100, 172, 122, 190, 158);
      edge(198, 152, 180, 118, 172, 96, 164, 100, 172, 122, 190, 158);
      poly(palette["gold-hi"], 164, 80, 168, 70, 172, 80, 182, 78, 174, 86, 176, 96, 167, 90, 158, 94, 162, 86, 154, 78);
    },
    false,
  );
}

export function buildProps(spot: Spot, wall: Wall, toward: Vector3, world: World) {
  const group = new Group();
  group.name = "concert";
  const radius = Math.max(0.8, Math.min(1.4, spot.radius - 0.45));
  const mat = toon("#ffffff", { vertexColors: true });

  const wood = mix("gold-deep", "paper-dim", 0.45);
  const rim = mix("gold-deep", "ink", 0.3);
  const deck = withOutline(
    new Mesh(
      assemble([
        part(lathe([[0, 0], [radius, 0], [radius, STAGE_H - 0.03], [radius - 0.03, STAGE_H], [0, STAGE_H]], 14), wood, { jitter: 0.05 }),
        part(lathe([[radius - 0.1, STAGE_H - 0.004], [radius - 0.02, STAGE_H - 0.004], [radius - 0.02, STAGE_H + 0.006], [radius - 0.1, STAGE_H + 0.006]], 14), rim, {}),
      ]),
      mat,
    ),
  );
  deck.position.copy(spot.position).setY(0);
  group.add(deck);
  const hull = convex(Array.from({ length: 28 }, (_, i) => {
    const a = ((i % 14) / 14) * Math.PI * 2;
    return new Vector3(spot.position.x + Math.sin(a) * radius, i < 14 ? 0 : STAGE_H, spot.position.z + Math.cos(a) * radius);
  }));
  const bodies: Body[] = [world.add({ kind: "static", shape: hull.shape, position: hull.center, friction: 0.9, restitution: 0.05, grabbable: false })];

  const glow = toon("#ffffff", { vertexColors: true, emissive: "gold-hi" });
  glow.emissiveIntensity = 0;
  const ahead = new Vector3(toward.x - spot.position.x, 0, toward.z - spot.position.z).normalize();
  const beside = new Vector3().crossVectors(UP, ahead);
  const base = spot.position.clone().addScaledVector(ahead, Math.min(spot.radius - 0.15, radius + 0.35)).addScaledVector(beside, 0.75).setY(0);
  const top = base.clone().setY(POST);
  const iron = mix("ink", "dusk", 0.35);
  const post: BufferGeometry[] = [
    part(lathe([[0, 0], [0.11, 0], [0.12, 0.025], [0.07, 0.05], [0.03, 0.07], [0, 0.07]], 8), iron, { at: base }),
    part(rod(0.022, POST, 6), iron, { at: base.clone().setY(POST / 2) }),
    part(chamferBox(0.5, 0.035, 0.05, 0.01), iron, { at: top, rot: [0, Math.atan2(-beside.z, beside.x), 0] }),
  ];
  const globes: BufferGeometry[] = [];
  for (let i = 0; i < LIGHTS; i++) {
    const p = top.clone().addScaledVector(beside, (i - (LIGHTS - 1) / 2) * 0.2).setY(top.y + 0.015);
    post.push(part(lathe([[0, 0], [0.035, 0], [0.04, 0.02], [0, 0.03]], 8), iron, { at: p }));
    globes.push(part(lathe([[0, 0], [0.04, 0.008], [0.052, 0.048], [0.04, 0.088], [0, 0.1]], 8), rgb("cream"), { at: p.clone().setY(p.y + 0.025) }));
  }
  group.add(withOutline(new Mesh(assemble(post), mat)));
  const lamps = withOutline(new Mesh(assemble(globes), glow));
  group.add(lamps);

  const warm = new PointLight(color("gold-hi"), 0, 6, 1.5);
  warm.position.copy(spot.position).setY(2.3);
  group.add(warm);

  const stems: BufferGeometry[] = [];
  const spots: Vector3[] = [];
  for (let i = 0; i < BUDS; i++) {
    const a = (i / BUDS) * Math.PI * 2 + 0.3;
    const r = radius + 0.2 + (i % 2) * 0.08;
    const p = spot.position.clone().add(new Vector3(Math.sin(a) * r, 0, Math.cos(a) * r));
    const h = 0.32 + ((i * 7) % 5) * 0.05;
    stems.push(part(rod(0.012, h, 5), mix("lagoon-deep", "ink", 0.2), { at: [p.x, h / 2, p.z] }));
    stems.push(part(chamferBox(0.09, 0.012, 0.04, 0.004), rgb("lagoon"), { at: [p.x + 0.04, h * 0.45, p.z], rot: [0, a, 0.5] }));
    spots.push(p.setY(h));
  }
  group.add(new Mesh(assemble(stems), mat));
  const budMesh = new InstancedMesh(bud(), mat, BUDS);
  const flowerMesh = new InstancedMesh(flower(), mat, BUDS);
  const tints = ["berry", "gold-hi", "seafoam", "plum", "moonlit-hi"] as const;
  for (let i = 0; i < BUDS; i++) flowerMesh.setColorAt(i, new Color(palette[tints[i % tints.length]]));
  group.add(budMesh, flowerMesh);

  const paper = portrait();
  const photo = new Group();
  const frameGeo = assemble([
    part(chamferBox(0.92, 0.72, 0.045, 0.014), mix("gold-deep", "ink", 0.35), { jitter: 0.04 }),
    part(chamferBox(0.82, 0.62, 0.006, 0.002), rgb("moonlit-hi"), { at: [0, 0, 0.024] }),
  ]);
  photo.add(withOutline(new Mesh(frameGeo, mat)));
  const picture = new Mesh(new PlaneGeometry(0.74, 0.555), new MeshBasicMaterial({ map: paper.texture }));
  picture.position.z = 0.029;
  photo.add(picture);
  const nail = new Group();
  nail.position.copy(wall.position).addScaledVector(wall.normal, 0.03).setY(wall.position.y + 0.36);
  nail.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), wall.normal);
  photo.position.set(0, -0.36, 0);
  const pivot = new Group();
  pivot.add(photo);
  nail.add(pivot);
  nail.visible = false;
  group.add(nail);

  const open = new Float32Array(BUDS);
  const vel = new Float32Array(BUDS);
  const m = new Matrix4();
  const q = new Quaternion();
  const s = new Vector3();
  let wiggle = 0;
  let hang = -1;
  let swing = 0;
  let swingV = 0;

  const lampAt = top.clone().setY(top.y + 0.09);

  return {
    group,
    lamp: lampAt,
    pop() {
      wiggle = 1;
    },
    hang(now: number) {
      nail.visible = true;
      hang = now;
      swing = 0.35;
      swingV = 0;
    },
    get hung() {
      return nail.visible;
    },
    set hung(on: boolean) {
      nail.visible = on;
    },
    frame(now: number, dt: number, show: Show, reduced: boolean) {
      glow.emissiveIntensity = 0.25 + 0.5 * show.pulse + 1.6 * show.cue + 0.6 * show.flash;
      glow.emissive.copy(color("gold-hi")).lerp(color("gold"), show.cue);
      warm.intensity = show.bloom * 3.2 + show.flash * 0.8;
      wiggle *= Math.exp(-dt * 5);
      for (let i = 0; i < BUDS; i++) {
        const want = show.bloom * BUDS > i + 0.35 ? 1 : 0;
        if (reduced) open[i] = want;
        else {
          vel[i] += ((want - open[i]) * 70 - vel[i] * 9) * dt;
          open[i] = Math.max(0, open[i] + vel[i] * dt);
        }
        const o = open[i];
        const sway = reduced ? 0 : Math.sin(now * 1.3 + i) * 0.06 + wiggle * 0.25 * Math.sin(now * 18 + i * 2);
        q.setFromAxisAngle(spot.front, sway);
        m.compose(spots[i], q, s.setScalar(Math.max(0.001, 1 - o)));
        budMesh.setMatrixAt(i, m);
        m.compose(spots[i], q, s.setScalar(Math.max(0.001, o)));
        flowerMesh.setMatrixAt(i, m);
      }
      budMesh.instanceMatrix.needsUpdate = true;
      flowerMesh.instanceMatrix.needsUpdate = true;
      if (hang >= 0 && !reduced) {
        swingV += (-swing * 40 - swingV * 3.2) * Math.min(dt, 1 / 30);
        swing += swingV * Math.min(dt, 1 / 30);
        pivot.rotation.z = swing;
        photo.position.y = -0.36 + Math.max(0, 0.12 * (1 - (now - hang) / 0.25));
      }
    },
    dispose() {
      for (const b of bodies) world.remove(b);
      paper.texture.dispose();
    },
  };
}

export type Props = ReturnType<typeof buildProps>;
