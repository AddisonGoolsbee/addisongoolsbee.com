import { BufferGeometry, Group, Mesh, MeshToonMaterial, PlaneGeometry } from "three";
import { color, hash, toon, withOutline } from "../../../engine/style";
import { assemble, chamferBox, lathe, part, rgb, rod } from "../../../engine/style/shapes";
import { ramps } from "../../../palette";
import { at, EVIDENCE, facing } from "./layout";
import { canvasTexture, hand, ink } from "./text";
import { mix } from "./tint";

const hex = (h: string) => {
  const c = color(h);
  return [c.r, c.g, c.b] as [number, number, number];
};

const NOTES: { x: number; y: number; text: string; tilt: number; size: number }[] = [
  { x: 0.05, y: 0.46, text: "THE CLAPPER", tilt: -0.03, size: 34 },
  { x: -0.18, y: -0.44, text: "AGAIN?? 3AM", tilt: 0.08, size: 26 },
  { x: 0.34, y: -0.48, text: "WHY", tilt: -0.1, size: 40 },
];

export interface Evidence {
  group: Group;
  frame(now: number, dt: number, level: number, claps: number): void;
}

export function createEvidence(): Evidence {
  const group = new Group();
  group.name = "evidence";
  group.position.copy(at(EVIDENCE.angle, 6.84, EVIDENCE.height));
  group.rotation.y = facing(EVIDENCE.angle);
  const mat = toon("#ffffff", { vertexColors: true });
  const BW = 2.1;
  const BH = 1.3;
  const cork = hex(ramps.leather[1]);
  const frame = mix("gold-deep", "ink", 0.35);
  const board: BufferGeometry[] = [part(chamferBox(BW, BH, 0.035, 0.008), cork, { jitter: 0.04 })];
  for (let i = 0; i < 40; i++) board.push(part(chamferBox(0.03, 0.03, 0.004, 0), hex(ramps.leather[2 + (i % 2)]), { at: [(hash(i, 1, 1) - 0.5) * BW * 0.95, (hash(i, 2, 1) - 0.5) * BH * 0.95, 0.019] }));
  board.push(part(chamferBox(BW + 0.12, 0.06, 0.06, 0.015), frame, { at: [0, BH / 2 + 0.03, 0.01] }));
  board.push(part(chamferBox(BW + 0.12, 0.06, 0.06, 0.015), frame, { at: [0, -BH / 2 - 0.03, 0.01] }));
  board.push(part(chamferBox(0.06, BH, 0.06, 0.015), frame, { at: [-BW / 2 - 0.03, 0, 0.01] }));
  board.push(part(chamferBox(0.06, BH, 0.06, 0.015), frame, { at: [BW / 2 + 0.03, 0, 0.01] }));

  const pinParts: BufferGeometry[] = [];
  const pin = (x: number, y: number, tint: [number, number, number]) => {
    pinParts.push(part(rod(0.004, 0.03, 4), rgb("moonlit-lo"), { at: [x, y, 0.035], rot: [Math.PI / 2, 0, 0] }));
    pinParts.push(part(lathe([[0, 0], [0.016, 0.002], [0.017, 0.012], [0.008, 0.016], [0.006, 0.03], [0, 0.032]], 7), tint, { at: [x, y, 0.045], rot: [Math.PI / 2, 0, 0] }));
  };

  const notes = canvasTexture(512, 256, (g) => {
    g.fillStyle = ink("paper");
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = ink("gold-hi");
    g.fillRect(0, 128, 256, 128);
    g.fillRect(256, 128, 256, 128);
    hand(g, NOTES[0].text, 256, 64, NOTES[0].size * 2, ink("ink"));
    hand(g, NOTES[1].text, 128, 192, NOTES[1].size * 1.6, ink("ink"), -0.04);
    hand(g, NOTES[2].text, 384, 192, NOTES[2].size * 2, ink("berry"), 0.05);
  }).texture;
  const noteMat = new MeshToonMaterial({ map: notes });
  const noteUv = [
    [0, 0.5, 1, 1],
    [0, 0, 0.5, 0.5],
    [0.5, 0, 1, 0.5],
  ];
  const noteMeshes = NOTES.map((n, i) => {
    const g = i === 0 ? new PlaneGeometry(0.5, 0.125) : new PlaneGeometry(0.24, 0.12);
    const uv = g.getAttribute("uv");
    const [u0, v0, u1, v1] = noteUv[i];
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * (u1 - u0), v0 + uv.getY(k) * (v1 - v0));
    const m = new Mesh(g, noteMat);
    m.position.set(n.x, n.y, 0.03 + i * 0.002);
    m.rotation.z = n.tilt;
    if (i > 0) pin(n.x, n.y + 0.09, rgb("lagoon-deep"));
    return m;
  });
  pin(NOTES[0].x - 0.2, NOTES[0].y + 0.03, mix("berry", "plum", 0.2));

  let heard = 0;
  const counter = canvasTexture(256, 112, (g) => {
    g.fillStyle = ink("moonlit-hi");
    g.fillRect(0, 0, 256, 112);
    g.fillStyle = ink("ink");
    g.font = "800 18px Nunito";
    g.textAlign = "center";
    g.fillText("CLAPS HEARD", 128, 28);
    hand(g, heard.toLocaleString("en-US"), 128, 72, heard > 99_999_999 ? 34 : 44, ink("berry"));
  });
  const counterMesh = new Mesh(new PlaneGeometry(0.42, 0.184), new MeshToonMaterial({ map: counter.texture }));
  counterMesh.position.set(BW / 2 + 0.36, 0.36, 0.18);
  counterMesh.rotation.y = -0.2;

  const gauge = new Group();
  gauge.position.set(BW / 2 + 0.36, -0.14, 0.16);
  gauge.rotation.y = -0.2;
  const face = canvasTexture(256, 256, (g) => {
    g.fillStyle = ink("moonlit-hi");
    g.beginPath();
    g.arc(128, 128, 124, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (0.8 + i * 0.14);
      g.strokeStyle = i >= 7 ? ink("berry") : ink("ink");
      g.lineWidth = i % 5 === 0 ? 7 : 4;
      g.beginPath();
      g.moveTo(128 + Math.cos(a) * 96, 150 + Math.sin(a) * 96);
      g.lineTo(128 + Math.cos(a) * 112, 150 + Math.sin(a) * 112);
      g.stroke();
    }
    hand(g, "hush", 70, 196, 28, ink("lagoon-deep"));
    hand(g, "NO", 190, 196, 30, ink("berry"));
    g.font = "800 18px Nunito";
    g.fillStyle = ink("muted");
    g.textAlign = "center";
    g.fillText("dB", 128, 112);
  }).texture;
  const dial = new Mesh(new PlaneGeometry(0.34, 0.34), new MeshToonMaterial({ map: face, transparent: true, alphaTest: 0.5 }));
  dial.position.z = 0.032;
  const bezel = withOutline(new Mesh(part(lathe([[0, -0.02], [0.18, -0.02], [0.19, 0.0], [0.185, 0.03], [0.17, 0.032], [0, 0.028]], 16), frame), mat));
  bezel.rotation.x = Math.PI / 2;
  const needle = new Group();
  needle.position.set(0, -0.022, 0.04);
  needle.add(new Mesh(part(chamferBox(0.012, 0.13, 0.006, 0.002), rgb("ink"), { at: [0, 0.065, 0] }), mat));
  needle.add(new Mesh(part(rod(0.016, 0.012, 8), rgb("gold"), { rot: [Math.PI / 2, 0, 0] }), mat));
  gauge.add(bezel, dial, needle);

  const boardMesh = new Mesh(assemble([...board, ...pinParts]), mat);
  group.add(withOutline(boardMesh), ...noteMeshes, counterMesh, gauge);

  let shown = -1;
  let shownAt = 0;
  let needleAngle = 1.1;
  let needleVel = 0;

  return {
    group,
    frame(now, dt, level, claps) {
      if (claps !== shown && now - shownAt > 0.25) {
        shown = claps;
        shownAt = now;
        heard = claps;
        counter.repaint();
      }
      const target = 1.1 - level * 2.0 - Math.sin(now * 0.7) * 0.02;
      const h = Math.min(dt, 1 / 30);
      needleVel += ((target - needleAngle) * 80 - needleVel * 9) * h;
      needleAngle += needleVel * h;
      needle.rotation.z = needleAngle;
    },
  };
}
