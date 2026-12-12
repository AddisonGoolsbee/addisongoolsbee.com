import * as THREE from "three";
import { faceted, jitter, mix, radialTexture, shade, toon, type Tint } from "./look";
import { rockGeometry } from "./props";

const lathe = (points: [number, number][], segments: number, color: Tint) =>
  faceted(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments), (_c, f) => shade(color, jitter(f * 0.7)));

const glowSprite = (color: string, size: number) => {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialTexture([
        [0, "rgba(255,255,255,1)"],
        [0.25, color],
        [1, "rgba(0,0,0,0)"],
      ]),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  s.scale.setScalar(size);
  return s;
};

export function buildPod() {
  const group = new THREE.Group();
  const shell = new THREE.Mesh(
    lathe(
      [
        [0, 0.12],
        [0.5, 0.16],
        [0.74, 0.45],
        [0.78, 1.0],
        [0.64, 1.5],
        [0.32, 1.76],
        [0, 1.82],
      ],
      10,
      "cream",
    ),
    toon({ vertexColors: true }),
  );
  group.add(shell);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.79, 0.05, 4, 10), toon({ color: "berry" }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 1.02;
  group.add(band);
  const window = new THREE.Mesh(new THREE.CircleGeometry(0.2, 8), toon({ color: "night", glow: 0.2 }));
  window.position.set(0, 1.42, 0.62);
  window.rotation.x = -0.45;
  group.add(window);
  const hinge = new THREE.Group();
  hinge.position.set(-0.34, 0.62, -0.77);
  group.add(hinge);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.9, 0.06), toon({ color: mix("cream", "dusk", 0.25) }));
  door.position.set(0.34, 0, 0);
  hinge.add(door);
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.84), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...shade("night", 0.6), THREE.SRGBColorSpace) }));
  dark.position.set(0, 0.62, -0.745);
  dark.rotation.y = Math.PI;
  group.add(dark);
  const legMat = toon({ color: "dusk" });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.7, 5), legMat);
    leg.position.set(Math.sin(a) * 0.7, 0.22, Math.cos(a) * 0.7);
    leg.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
    group.add(leg);
  }
  const flame = glowSprite("rgba(255,170,90,0.8)", 1.6);
  flame.position.y = -0.2;
  group.add(flame);
  group.visible = false;
  return { group, shell, hinge, flame };
}

export function buildPodCrater() {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(2.3, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...mix("muted", "moon", 0.35), THREE.SRGBColorSpace), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.04;
  group.add(floor);
  const rim = toon({ vertexColors: true });
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + jitter(i) * 0.2;
    const lump = new THREE.Mesh(rockGeometry(0x90d0 + i, 0.28 + 0.12 * jitter(i * 3.1), 0, "moon", 0.4), rim);
    lump.position.set(Math.sin(a) * 2.4, -0.05, Math.cos(a) * 2.4);
    lump.scale.y = 0.55;
    group.add(lump);
  }
  group.visible = false;
  return group;
}

export function buildStation() {
  const group = new THREE.Group();
  const hull = toon({ color: mix("starlight", "dusk", 0.2) });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 7, 10), hull);
  hub.rotation.z = Math.PI / 2;
  group.add(hub);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.7, 6, 18), toon({ color: mix("starlight", "gold", 0.15) }));
  ring.rotation.y = Math.PI / 2;
  group.add(ring);
  const truss = new THREE.Mesh(new THREE.BoxGeometry(34, 0.5, 0.5), toon({ color: "dusk" }));
  group.add(truss);
  const panelMat = toon({ color: mix("dusk", "crystal", 0.25), glow: 0.15 });
  for (const x of [-12.5, -7, 7, 12.5])
    for (const z of [-2.6, 2.6]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 4), panelMat);
      panel.position.set(x, 0, z);
      group.add(panel);
    }
  const lights = [
    ["rgba(255,207,63,0.9)", new THREE.Vector3(17.2, 0, 0)],
    ["rgba(255,77,109,0.9)", new THREE.Vector3(-17.2, 0, 0)],
    ["rgba(255,207,63,0.9)", new THREE.Vector3(0, 2.4, 0)],
    ["rgba(111,233,255,0.9)", new THREE.Vector3(0, -5.4, 0)],
  ].map(([color, at]) => {
    const s = glowSprite(color as string, 3);
    s.position.copy(at as THREE.Vector3);
    group.add(s);
    return s;
  });
  return { group, lights };
}
