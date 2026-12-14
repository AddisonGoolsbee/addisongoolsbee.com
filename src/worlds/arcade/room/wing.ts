import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box, type World } from "../../../engine/physics3d";
import { berryPlanet, palette } from "../../../palette";
import { AXIS, BACK, BRIDGE, CAGE, EAVES, GIRDER, HALL, SIGN_BOX, SIGN_TOP, WELL } from "./layout";
import { canvasTexture } from "./textures";

type Paint = "floor" | "wall" | "slab" | "trim" | "gold" | "plum" | "glass" | "dark" | "stair";

const PAINTS: Record<Paint, () => THREE.Material> = {
  floor: () => new THREE.MeshLambertMaterial({ map: gridTexture(), flatShading: true }),
  wall: () => new THREE.MeshLambertMaterial({ color: "#232a5c", flatShading: true }),
  slab: () => new THREE.MeshLambertMaterial({ color: "#2a3366", flatShading: true }),
  stair: () => new THREE.MeshLambertMaterial({ color: "#4a5596", flatShading: true }),
  dark: () => new THREE.MeshLambertMaterial({ color: "#141a3d", flatShading: true }),
  trim: () => new THREE.MeshBasicMaterial({ color: "#2dd4bf" }),
  gold: () => new THREE.MeshBasicMaterial({ color: palette.gold }),
  plum: () => new THREE.MeshBasicMaterial({ color: palette[berryPlanet.light] }),
  glass: () => new THREE.MeshBasicMaterial({ color: "#6fe9ff", transparent: true, opacity: 0.08, depthWrite: false }),
};

function gridTexture() {
  const texture = canvasTexture(128, 128, (c) => {
    c.fillStyle = "#151b42";
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#1c2454";
    c.fillRect(0, 0, 64, 64);
    c.fillRect(64, 64, 64, 64);
    c.fillStyle = "#2dd4bf33";
    c.fillRect(0, 0, 128, 2);
    c.fillRect(0, 0, 2, 128);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

type Range = readonly [number, number];

const STAIR_FOOT = 0.7;
const ANNEX_LIGHTS: [number, number, number][] = [
  [29.1, 2.5, 2.6],
  [26.2, 2.5, AXIS],
];

export function buildWing(physics: World) {
  const parts = new Map<Paint, THREE.BufferGeometry[]>();
  const add = (paint: Paint, geo: THREE.BufferGeometry) => {
    if (!parts.has(paint)) parts.set(paint, []);
    parts.get(paint)!.push(geo);
  };
  const block = (paint: Paint, [x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range, solid = true) => {
    const size = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0);
    const at = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const geo = new THREE.BoxGeometry(size.x, size.y, size.z).translate(at.x, at.y, at.z);
    if (paint === "floor") {
      const uv = geo.attributes.uv;
      const pos = geo.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 2, pos.getZ(i) / 2);
    }
    add(paint, geo);
    if (solid) physics.add({ shape: box(size.x, size.y, size.z), kind: "static", position: at, friction: 0.7 });
  };
  const beam = (paint: Paint, from: THREE.Vector3, to: THREE.Vector3, width: number, thick: number, solid = true) => {
    const d = to.clone().sub(from);
    const length = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize());
    const flat = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const roll = new THREE.Quaternion().setFromUnitVectors(flat, new THREE.Vector3(-d.z, 0, d.x).normalize());
    q.premultiply(roll);
    const at = from.clone().add(to).multiplyScalar(0.5).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(q), -thick / 2);
    const geo = new THREE.BoxGeometry(width, thick, length).applyQuaternion(q).translate(at.x, at.y, at.z);
    add(paint, geo);
    if (solid) physics.add({ shape: box(width, thick, length), kind: "static", position: at, quaternion: q, friction: 0.8 });
  };

  const { x0, x1, z0, z1, wall: w, part } = HALL;
  const top = HALL.roof.y + HALL.roof.slab;
  const loftTop = HALL.loft.y;
  const loftBottom = loftTop - HALL.loft.slab;
  const railTop = loftTop + HALL.loft.rail;
  const rw = HALL.loft.railW / 2;
  const door = HALL.door;

  block("slab", [BRIDGE.x0, BRIDGE.x1], [-BRIDGE.slab, 0], [BRIDGE.z0, BRIDGE.z1]);
  for (const z of [BRIDGE.z0, BRIDGE.z1]) {
    block("dark", [BRIDGE.x0 + 0.3, BRIDGE.x1], [0, BRIDGE.rail], [z - 0.03, z + 0.03]);
    block("trim", [BRIDGE.x0 + 0.3, BRIDGE.x1], [BRIDGE.rail, BRIDGE.rail + 0.04], [z - 0.04, z + 0.04], false);
  }
  block("trim", [BRIDGE.x0, BRIDGE.x1], [-BRIDGE.slab - 0.03, -BRIDGE.slab], [BRIDGE.z0, BRIDGE.z1], false);

  block("floor", [x0, x1], [-HALL.floor, 0], [z0, z1]);
  block("dark", [x0 + 0.3, x1 - 0.3], [-HALL.floor - 0.6, -HALL.floor], [z0 + 0.3, z1 - 0.3], false);

  const long = (z: Range) => {
    block("wall", [x0, x1], [0, HALL.windows.y0], z);
    block("wall", [x0, x1], [HALL.windows.y1, top], z);
    block("wall", [part - w, x1], [HALL.windows.y0, HALL.windows.y1], z);
    for (let x = x0 + 2; x < part - 1; x += 2) block("wall", [x - 0.08, x + 0.08], [HALL.windows.y0, HALL.windows.y1], z);
    block("glass", [x0, part - w], [HALL.windows.y0, HALL.windows.y1], [(z[0] + z[1]) / 2 - 0.01, (z[0] + z[1]) / 2 + 0.01]);
  };
  long([z0, z0 + w]);
  long([z1 - w, z1]);

  const cross = (x: Range, z: Range, holes: { z: Range; y: Range }[], height: number) => {
    const edges = [z[0], ...holes.flatMap((h) => [h.z[0], h.z[1]]), z[1]].sort((a, b) => a - b);
    for (let k = 0; k < edges.length - 1; k++) {
      const seg: Range = [edges[k], edges[k + 1]];
      const hole = holes.find((h) => h.z[0] === seg[0] && h.z[1] === seg[1]);
      if (!hole) block("wall", x, [0, height], seg);
      else {
        if (hole.y[0] > 0) block("wall", x, [0, hole.y[0]], seg);
        block("wall", x, [hole.y[1], height], seg);
      }
    }
  };
  cross([x0, x0 + w], [z0 + w, z1 - w], [{ z: [door.z0, door.z1], y: [0, door.h] }], top);
  cross([x1 - w, x1], [z0 + w, z1 - w], [], top);
  cross([part - w / 2, part + w / 2], [z0 + w, z1 - w], [{ z: [door.z0, door.z1], y: [0, 2.4] }, { z: [BACK.upper.z0, BACK.upper.z1], y: [loftBottom, BACK.upper.y1] }], top);
  block("plum", [x0 - 0.02, x0], [door.h, door.h + 0.06], [door.z0 - 0.1, door.z1 + 0.1], false);
  block("trim", [x0 - 0.02, x0], [0, door.h], [door.z0 - 0.1, door.z0 - 0.04], false);
  block("trim", [x0 - 0.02, x0], [0, door.h], [door.z1 + 0.04, door.z1 + 0.1], false);

  const lofts: Range[] = [
    [z0 + w, WELL.z0],
    [WELL.z1, z1 - w],
  ];
  const cat = HALL.catwalk;
  for (const z of lofts) {
    block("slab", [x0 + w, part - w / 2], [loftBottom, loftTop], z);
    const edge = z[0] === z0 + w ? z[1] : z[0];
    block("trim", [x0 + w, cat.x0], [loftBottom - 0.05, loftBottom], [edge - 0.03, edge + 0.03], false);
    block("dark", [x0 + w, cat.x0], [loftTop, railTop], [edge - rw, edge + rw]);
    block("gold", [x0 + w, cat.x0], [railTop, railTop + 0.02], [edge - rw, edge + rw], false);
  }
  block("slab", [cat.x0, cat.x1], [loftBottom, loftTop], [WELL.z0, WELL.z1]);
  for (const x of [cat.x0, cat.x1]) block("dark", [x - rw, x + rw], [loftTop, railTop], [WELL.z0, WELL.z1]);

  block("slab", [x0, x1], [HALL.roof.y, top], [z0, EAVES.z0]);
  block("slab", [x0, x1], [HALL.roof.y, top], [EAVES.z1, z1]);
  block("slab", [part, x1], [HALL.roof.y, top], [EAVES.z0, EAVES.z1]);
  for (const x of HALL.beams) block("dark", [x - HALL.beamW / 2, x + HALL.beamW / 2], [top - HALL.beamH, top], [EAVES.z0, EAVES.z1]);
  block("trim", [x0, x1], [top, top + 0.03], [z0, z0 + 0.04], false);
  block("trim", [x0, x1], [top, top + 0.03], [z1 - 0.04, z1], false);

  block("plum", [SIGN_BOX.x0, SIGN_BOX.x1], [SIGN_BOX.y0, SIGN_BOX.y1], [SIGN_BOX.z0, SIGN_BOX.z1]);
  for (const x of [SIGN_BOX.x0 + 0.1, SIGN_BOX.x1 - 0.1]) beam("dark", new THREE.Vector3(x, SIGN_BOX.y1, SIGN_BOX.z0 + 0.1), new THREE.Vector3(x, HALL.roof.y, EAVES.z0 - 0.1), 0.02, 0.02, false);

  const walk = BACK.walk;
  const stair = BACK.stair;
  block("slab", [walk.x0, stair.x0], [loftBottom, loftTop], [walk.z0, walk.z1]);
  const landingEnd = z1 - w - stair.steps * stair.tread;
  block("slab", [stair.x0, stair.x1], [loftBottom, loftTop], [walk.z0, landingEnd]);
  block("dark", [walk.x0, stair.x0], [loftTop, railTop], [walk.z1 - rw, walk.z1 + rw]);
  block("stair", [stair.x0 - STAIR_FOOT, stair.x0], [0, stair.rise], [z1 - w - 2 * stair.tread, z1 - w]);
  block("gold", [stair.x0 - STAIR_FOOT, stair.x0], [stair.rise, stair.rise + 0.01], [z1 - w - 2 * stair.tread, z1 - w - 2 * stair.tread + 0.03], false);
  block("gold", [stair.x0 - STAIR_FOOT, stair.x0 - STAIR_FOOT + 0.03], [stair.rise, stair.rise + 0.01], [z1 - w - 2 * stair.tread, z1 - w], false);
  for (let k = 0; k < stair.steps; k++) {
    const far = z1 - w - k * stair.tread;
    block("stair", [stair.x0, stair.x1], [0, (k + 1) * stair.rise], [far - stair.tread, far]);
    block("trim", [stair.x0, stair.x1], [(k + 1) * stair.rise, (k + 1) * stair.rise + 0.01], [far - stair.tread, far - stair.tread + 0.03], false);
  }
  const nose = (k: number) => new THREE.Vector3(stair.x0 + rw, (k + 1) * stair.rise + stair.rail, z1 - w - k * stair.tread - stair.tread / 2);
  const railFrom = nose(stair.foot);
  const railTo = nose(stair.steps - 1).setZ(landingEnd);
  beam("dark", railFrom, railTo, HALL.loft.railW, 0.06);
  beam("gold", railFrom.clone().setY(railFrom.y + 0.02), railTo.clone().setY(railTo.y + 0.02), HALL.loft.railW, 0.02, false);
  for (let k = stair.foot; k < stair.steps; k += 4) {
    const top = nose(k);
    block("dark", [stair.x0, stair.x0 + 2 * rw], [(k + 1) * stair.rise, top.y - 0.06], [top.z - 0.04, top.z + 0.04]);
  }
  block("dark", [stair.x0, stair.x0 + 2 * rw], [loftTop, railTop], [walk.z1 - rw, landingEnd + 0.04]);

  block("slab", [CAGE.x0, CAGE.x1], [CAGE.floor - CAGE.slab, CAGE.floor], [CAGE.z0, CAGE.z1]);
  block("wall", [CAGE.x0, CAGE.x1], [CAGE.floor, CAGE.roof], [CAGE.z0, CAGE.z0 + CAGE.wall]);
  block("wall", [CAGE.x0, CAGE.x0 + CAGE.wall], [CAGE.floor, CAGE.roof], [CAGE.z0, CAGE.z1]);
  block("wall", [CAGE.x1 - CAGE.wall, CAGE.x1], [CAGE.floor, CAGE.roof], [CAGE.z0, CAGE.z1]);
  const h = CAGE.hole;
  const hx: Range = [h.x - h.sx / 2, h.x + h.sx / 2];
  const hz: Range = [h.z - h.sz / 2, h.z + h.sz / 2];
  const roof: Range = [CAGE.roof, CAGE.roof + CAGE.slab];
  block("slab", [CAGE.x0, CAGE.x1], roof, [CAGE.z0, hz[0]]);
  block("slab", [CAGE.x0, CAGE.x1], roof, [hz[1], CAGE.z1]);
  block("slab", [CAGE.x0, hx[0]], roof, hz);
  block("slab", [hx[1], CAGE.x1], roof, hz);
  block("trim", [CAGE.x0, CAGE.x1], [CAGE.floor - CAGE.slab - 0.03, CAGE.floor - CAGE.slab], [CAGE.z0, CAGE.z1], false);
  for (const x of [CAGE.x0 + 0.15, CAGE.x1 - 0.15])
    beam("dark", new THREE.Vector3(x, roof[1], CAGE.z1 - 0.1), new THREE.Vector3(x, -BRIDGE.slab, BRIDGE.z0 + 0.05), 0.03, 0.03, false);

  block("slab", [SIGN_TOP.x0, SIGN_TOP.x1], [SIGN_TOP.y - SIGN_TOP.slab, SIGN_TOP.y], [SIGN_TOP.z0, SIGN_TOP.z1]);
  block("gold", [SIGN_TOP.x0, SIGN_TOP.x1], [SIGN_TOP.y - SIGN_TOP.slab - 0.03, SIGN_TOP.y - SIGN_TOP.slab], [SIGN_TOP.z1 - 0.04, SIGN_TOP.z1], false);
  beam("dark", new THREE.Vector3(...GIRDER.from), new THREE.Vector3(...GIRDER.to), GIRDER.width, GIRDER.thick);
  for (const s of [-1, 1]) {
    const lift = new THREE.Vector3(0, 0.02, 0);
    const side = new THREE.Vector3(...GIRDER.to).sub(new THREE.Vector3(...GIRDER.from)).cross(new THREE.Vector3(0, 1, 0)).setLength((GIRDER.width / 2) * s);
    beam("trim", new THREE.Vector3(...GIRDER.from).add(side).add(lift), new THREE.Vector3(...GIRDER.to).add(side).add(lift), 0.03, 0.02, false);
  }

  const group = new THREE.Group();
  const materials: THREE.Material[] = [];
  for (const [paint, geos] of parts) {
    const material = PAINTS[paint]();
    materials.push(material);
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    if (paint === "glass") mesh.renderOrder = 2;
    group.add(mesh);
    geos.forEach((g) => g.dispose());
  }
  for (const at of ANNEX_LIGHTS) {
    const light = new THREE.PointLight("#ffe2b8", 10, 10, 1.1);
    light.position.set(...at);
    group.add(light);
  }
  group.updateMatrixWorld(true);
  return { group, axis: AXIS };
}
