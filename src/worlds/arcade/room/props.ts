import * as THREE from "three";
import { berryPlanet, palette, rgb as paletteRgb } from "../../../palette";
import type { Kit } from "./cabinet";
import { FLOOR_R, GAPS, inGap } from "./site";
import { BOARD_SIZE, canvasTexture, floorTexture, paintBoard, signTexture, type Score } from "./textures";

const RING = paletteRgb(berryPlanet.lit).map((v) => Math.round(v * 255)).join(",");

export const RAIL_H = 0.8;
export const RAIL_POSTS = 36;

function rand(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

export function lowPoly(geo: THREE.BufferGeometry, jitter: number, seed: number, keep?: (v: THREE.Vector3) => boolean) {
  const r = rand(seed);
  const pos = geo.attributes.position;
  const moved = new Map<string, THREE.Vector3>();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let to = moved.get(key);
    if (!to) {
      to = keep?.(v) ? v.clone() : v.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(jitter));
      moved.set(key, to);
    }
    pos.setXYZ(i, to.x, to.y, to.z);
  }
  const flat = geo.index ? geo.toNonIndexed() : geo;
  flat.computeVertexNormals();
  return flat;
}

export function buildIsland() {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(FLOOR_R, 72),
    new THREE.MeshBasicMaterial({ map: floorTexture(), transparent: true }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = 1;
  group.add(floor);

  const teal = new THREE.MeshBasicMaterial({ color: "#2dd4bf" });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(FLOOR_R, 0.035, 6, 96), teal);
  rim.rotation.x = Math.PI / 2;
  group.add(rim);
  const gaps = [...GAPS].sort((p, q) => p.angle - q.angle);
  gaps.forEach((gap, k) => {
    const next = gaps[(k + 1) % gaps.length];
    const start = gap.angle + gap.width / 2;
    const end = next.angle - next.width / 2 + (k === gaps.length - 1 ? Math.PI * 2 : 0);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(FLOOR_R - 0.06, 0.035, 6, Math.ceil(((end - start) / (Math.PI * 2)) * 96), end - start), teal);
    rail.rotation.set(Math.PI / 2, 0, start - Math.PI / 2);
    rail.position.y = RAIL_H;
    group.add(rail);
  });
  const angles = [
    ...Array.from({ length: RAIL_POSTS }, (_, k) => (k / RAIL_POSTS) * Math.PI * 2).filter((a) => !inGap(a, 0.01)),
    ...GAPS.flatMap((gap) => [gap.angle - gap.width / 2, gap.angle + gap.width / 2]),
  ];
  const post = new THREE.CylinderGeometry(0.018, 0.018, RAIL_H, 5).translate(0, RAIL_H / 2, 0);
  const posts = new THREE.InstancedMesh(post, new THREE.MeshLambertMaterial({ color: "#1e2650", flatShading: true }), angles.length);
  const m = new THREE.Matrix4();
  angles.forEach((a, k) => posts.setMatrixAt(k, m.makeTranslation(Math.sin(a) * (FLOOR_R - 0.06), 0, -Math.cos(a) * (FLOOR_R - 0.06))));
  group.add(posts);
  const lip = new THREE.Mesh(
    new THREE.CylinderGeometry(FLOOR_R, FLOOR_R - 0.05, 0.16, 72, 1, true),
    new THREE.MeshLambertMaterial({ color: "#1e2650", flatShading: true }),
  );
  lip.position.y = -0.08;
  group.add(lip);
  return group;
}

export function buildSky(kit: Kit) {
  const group = new THREE.Group();
  const r = rand(42);
  const layer = (count: number, size: number, radius: number) => {
    const pos: number[] = [];
    const col: number[] = [];
    const tints = [new THREE.Color(palette.starlight), new THREE.Color("#fff0d4"), new THREE.Color("#c4d4ff")];
    for (let i = 0; i < count; i++) {
      const u = r() * 2 - 1;
      const a = r() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      pos.push(Math.cos(a) * s * radius, u * radius, Math.sin(a) * s * radius);
      const c = tints[Math.floor(r() * 3)].clone().multiplyScalar(0.35 + r() * 0.65);
      col.push(c.r, c.g, c.b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, map: kit.dot, transparent: true, depthWrite: false }),
    );
  };
  group.add(layer(1600, 2.2, 700), layer(140, 4.5, 690));

  const moon = new THREE.Mesh(
    lowPoly(new THREE.IcosahedronGeometry(9, 1), 1.2, 3),
    new THREE.MeshLambertMaterial({ color: palette.moon, flatShading: true }),
  );
  moon.position.set(-62, 30, -30);
  const moonlet = new THREE.Mesh(
    lowPoly(new THREE.IcosahedronGeometry(1.6, 0), 0.5, 5),
    new THREE.MeshLambertMaterial({ color: palette.gold, flatShading: true }),
  );
  group.add(moon, moonlet);

  const rocks: THREE.Mesh[] = [];
  const rockMat = new THREE.MeshLambertMaterial({ color: "#4a4f80", flatShading: true });
  for (let i = 0; i < 7; i++) {
    const rock = new THREE.Mesh(lowPoly(new THREE.IcosahedronGeometry(0.25 + r() * 0.5, 0), 0.25, 11 + i), rockMat);
    const a = (i / 7) * Math.PI * 2 + r();
    const d = 9 + r() * 7;
    rock.position.set(Math.cos(a) * d, -2 + r() * 5, Math.sin(a) * d);
    rock.userData.spin = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5);
    rock.userData.bob = r() * 6;
    rocks.push(rock);
    group.add(rock);
  }

  return {
    group,
    update(t: number) {
      const a = t * 0.08 + 2;
      moonlet.position.set(moon.position.x + Math.cos(a) * 15, moon.position.y + Math.sin(a) * 5, moon.position.z + Math.sin(a) * 15);
      moonlet.rotation.set(t * 0.4, t * 0.3, 0);
      moon.rotation.y = t * 0.01;
      for (const rock of rocks) {
        rock.rotation.x += rock.userData.spin.x * 0.004;
        rock.rotation.y += rock.userData.spin.y * 0.004;
        rock.position.y += Math.sin(t * 0.5 + rock.userData.bob) * 0.0015;
      }
    },
  };
}

export function buildDust(kit: Kit) {
  const r = rand(77);
  const pos: number[] = [];
  for (let i = 0; i < 160; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * (FLOOR_R - 0.4);
    pos.push(Math.cos(a) * d, 0.2 + r() * 3.6, Math.sin(a) * d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 0.035,
      map: kit.dot,
      color: "#9fe8dd",
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
}

const starRand = rand(4242);
const SKY_STARS = Array.from({ length: 26 }, () => [Math.floor(starRand() * 124), Math.floor(starRand() * 200), starRand() > 0.8 ? 2 : 1] as const);

export function buildDoor(kit: Kit) {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshLambertMaterial({ color: palette.moonlit, flatShading: true });
  const post = new THREE.BoxGeometry(0.16, 2.3, 0.22);
  for (const x of [-0.62, 0.62]) {
    const p = new THREE.Mesh(post, frameMat);
    p.position.set(x, 1.15, 0);
    group.add(p);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 0.26), frameMat);
  lintel.position.y = 2.38;
  group.add(lintel);
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.6), new THREE.MeshLambertMaterial({ color: "#2a3366", flatShading: true }));
  step.position.set(0, 0.03, 0.12);
  group.add(step);

  const portalCanvas = document.createElement("canvas");
  portalCanvas.width = 128;
  portalCanvas.height = 256;
  const pc = portalCanvas.getContext("2d")!;
  const portalTex = new THREE.CanvasTexture(portalCanvas);
  portalTex.colorSpace = THREE.SRGBColorSpace;
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 2.28), new THREE.MeshBasicMaterial({ map: portalTex, toneMapped: false }));
  portal.position.set(0, 1.15, 0);
  group.add(portal);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.34),
    new THREE.MeshBasicMaterial({ map: signTexture("LAUNCH", palette.gold, "#fff3c2", 512, 160), transparent: true, depthWrite: false, toneMapped: false }),
  );
  sign.position.set(0, 2.7, 0.05);
  group.add(sign);

  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.8),
    new THREE.MeshBasicMaterial({ map: kit.glow, color: "#2dd4bf", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.012, 0.7);

  let last = -1;
  let refused = -Infinity;
  let shut: boolean | null = null;
  return {
    group,
    pool,
    refuse(t: number) {
      refused = t;
    },
    update(t: number, fps: number, open: boolean) {
      const r = t - refused;
      portal.position.x = r < 0.4 ? Math.sin(r * 60) * 0.025 * (1 - r / 0.4) : 0;
      if (!open) {
        if (shut) return;
        shut = true;
        pc.fillStyle = "#070a18";
        pc.fillRect(0, 0, 128, 256);
        for (const [x, y, size] of SKY_STARS) {
          pc.fillStyle = "rgba(232,237,255,0.18)";
          pc.fillRect(x, y, size, size);
        }
        (pool.material as THREE.MeshBasicMaterial).opacity = 0.08;
        portalTex.needsUpdate = true;
        return;
      }
      if (shut) (pool.material as THREE.MeshBasicMaterial).opacity = 0.35;
      shut = false;
      if (t - last < 1 / fps) return;
      last = t;
      const g = pc.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, palette.space);
      g.addColorStop(0.5, palette[berryPlanet.deep]);
      g.addColorStop(0.82, palette[berryPlanet.base]);
      g.addColorStop(1, palette[berryPlanet.light]);
      pc.fillStyle = g;
      pc.fillRect(0, 0, 128, 256);
      for (const [x, y, s] of SKY_STARS) {
        pc.fillStyle = `rgba(232,237,255,${0.35 + 0.35 * Math.sin(t * 1.7 + x)})`;
        pc.fillRect(x, (y + t * 6) % 200, s, s);
      }
      for (let i = 0; i < 4; i++) {
        const u = (i / 4 + t * 0.1) % 1;
        pc.strokeStyle = `rgba(${RING},${0.4 * (1 - u)})`;
        pc.lineWidth = 2;
        pc.beginPath();
        pc.ellipse(64, 256 - u * 150, 60 * (1 - u * 0.6), 8, 0, 0, Math.PI * 2);
        pc.stroke();
      }
      portalTex.needsUpdate = true;
    },
  };
}

export const RESET_OUT = 0.1;
export const RESET_TRAVEL = 0.035;

export function buildBoard(kit: Kit) {
  const group = new THREE.Group();
  const darkMat = new THREE.MeshLambertMaterial({ color: "#1e2650", flatShading: true });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.36, 0.1), darkMat);
  panel.position.y = 1.62;
  group.add(panel);
  for (const x of [-0.7, 0.7]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.08), darkMat);
    post.position.set(x, 0.5, 0);
    group.add(post);
  }
  const texture = canvasTexture(BOARD_SIZE[0] * 2, BOARD_SIZE[1] * 2, () => undefined);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.275), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  face.position.set(0, 1.62, 0.052);
  group.add(face);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: kit.glow, color: palette.gold, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.18 }),
  );
  halo.position.set(0, 1.62, 0.3);
  halo.scale.set(2.6, 2, 1);
  group.add(halo);
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.8),
    new THREE.MeshBasicMaterial({ map: kit.glow, color: palette.gold, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.25 }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.012, 0.7);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.06), darkMat);
  housing.position.set(0.7, 0.78, 0.05);
  const reset = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12),
    new THREE.MeshLambertMaterial({ color: palette.berry, emissive: "#4a0a18", flatShading: true }),
  );
  reset.rotation.x = Math.PI / 2;
  reset.position.set(0.7, 0.78, RESET_OUT);
  group.add(housing, reset);
  return {
    group,
    pool,
    reset,
    setScores(scores: Score[]) {
      paintBoard(texture.image.getContext("2d"), scores, 2);
      texture.needsUpdate = true;
    },
  };
}

export function buildSign() {
  const material = new THREE.MeshBasicMaterial({
    map: signTexture("ARCADE", palette.gold, "#ffe58a", 1024, 256),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), material);
  return { sign, material };
}
