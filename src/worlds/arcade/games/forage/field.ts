import {
  AdditiveBlending,
  Color,
  DirectionalLight,
  DoubleSide,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Ray,
  RingGeometry,
  Scene,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from "three";
import { Atmosphere } from "./atmosphere";
import { buildFloor, heightAt, type Floor } from "./floor";
import { PLAY_RADIUS, type Log, type Spawn } from "./forest";
import { Forager } from "./forager";
import { Jug } from "./jug";
import { buildMushroom, type MushroomModel } from "./mushroom";
import { lanternLit, lightRadius, sunlight } from "./ramp";
import type { Run } from "./run";
import { Spring } from "./spring";

const SPEED = 4.2;
export const REACH = 1.9;
const PITCH = 0.8;
const END_GAP = 0.32;

function alongLog(log: Log, x: number, z: number) {
  const ax = Math.cos(log.angle);
  const az = Math.sin(log.angle);
  return { ax, az, along: (x - log.x) * ax + (z - log.z) * az, side: -(x - log.x) * az + (z - log.z) * ax };
}

export interface Shroom {
  spawn: Spawn;
  mesh: Mesh;
  model: MushroomModel;
  grow: Spring;
  squash: Spring;
  shown: boolean;
  leaving: number;
  brushed: boolean;
  delay: number;
}

export interface Steer {
  dir: [number, number] | null;
  goal: [number, number] | null;
  stopAt: number;
}

const DAY_FOG = new Color("#5d6a45");
const DUSK_FOG = new Color("#3a2c4a");
const NIGHT_FOG = new Color("#05070f");
const SKY_DAY = new Color("#ffe9c4");
const SKY_NIGHT = new Color("#26335e");
const GROUND_DAY = new Color("#4a3a22");
const GROUND_NIGHT = new Color("#080a14");
const SUN_HIGH = new Color("#fff0d0");
const SUN_LOW = new Color("#ff7a3a");

export class Field {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(40, 1, 0.1, 140);
  readonly forager = new Forager();
  readonly jug: Jug;
  readonly height: (x: number, z: number) => number;
  readonly shrooms = new Map<number, Shroom>();
  readonly player = { x: 0, z: 1.2, vx: 0, vz: 0, facing: 0 };
  private floor: Floor;
  private atmosphere: Atmosphere;
  private hemi = new HemisphereLight("#ffffff", "#000000", 1);
  private sun = new DirectionalLight("#ffffff", 2);
  private fog = new Fog("#000000", 20, 60);
  private shroomMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  private ring: Mesh;
  private ringMaterial = new MeshBasicMaterial({ color: "#ffcf3f", transparent: true, opacity: 0.8, depthWrite: false, blending: AdditiveBlending });
  private focus = new Vector3();
  private zoom: Spring;
  private lift: Spring;
  private cutaway = { cam: { value: new Vector3() }, player: { value: new Vector3() } };
  private aspect = 1;
  target: Shroom | null = null;
  speed = 0;

  constructor(
    private run: Run,
    private reduced: boolean,
    private onEmerge: (spawn: Spawn) => void,
  ) {
    const forest = run.forest;
    this.height = heightAt(forest.seed);
    this.floor = buildFloor(forest);
    this.atmosphere = new Atmosphere(forest, reduced);
    this.jug = new Jug(forest, this.height(forest.jug.x, forest.jug.z), reduced);
    this.scene.add(this.floor.group, this.atmosphere.group, this.forager.group, this.jug.group, this.hemi, this.sun, this.sun.target);
    this.scene.fog = this.fog;
    this.scene.background = new Color();
    this.ring = new Mesh(new RingGeometry(0.46, 0.56, 40), this.ringMaterial);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.scene.add(this.ring);
    this.zoom = Spring.make(1, reduced, 60, 12);
    this.lift = Spring.make(0, reduced, 220, 14);
    this.installCutaway();
    for (const spawn of forest.spawns) {
      const model = buildMushroom(spawn.traits, spawn.variant, spawn.size, "field", spawn.traits.substrate !== "wood");
      const mesh = new Mesh(model.geometry, this.shroomMaterial);
      mesh.position.set(spawn.x, this.height(spawn.x, spawn.z) + spawn.y, spawn.z);
      mesh.rotation.y = spawn.yaw;
      mesh.visible = false;
      mesh.scale.setScalar(0.001);
      this.scene.add(mesh);
      this.shrooms.set(spawn.id, { spawn, mesh, model, grow: Spring.make(0, reduced, 120, 9), squash: Spring.make(1, reduced, 260, 9), shown: false, leaving: 0, brushed: false, delay: spawn.emerge === 0 && !reduced ? 0.35 + 0.08 * Math.hypot(spawn.x - this.player.x, spawn.z - this.player.z) : 0 });
    }
    this.focus.set(this.player.x, 0, this.player.z);
    this.update(0, 0, false, 1);
  }

  private installCutaway() {
    const u = this.cutaway;
    this.floor.trunkMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uCam = u.cam;
      shader.uniforms.uPlayer = u.player;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vFgWorld;")
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nvec4 fgW = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nfgW = instanceMatrix * fgW;\n#endif\nvFgWorld = (modelMatrix * fgW).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vFgWorld;\nuniform vec3 uCam;\nuniform vec3 uPlayer;")
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
          vec3 fgSeg = uPlayer - uCam;
          float fgH = clamp(dot(vFgWorld - uCam, fgSeg) / dot(fgSeg, fgSeg), 0.0, 1.0);
          float fgD = length(vFgWorld - uCam - fgSeg * fgH);
          float fgR = 2.4 * smoothstep(0.0, 0.25, fgH) * (1.0 - smoothstep(0.92, 1.0, fgH));
          float fgAlpha = fgR > 0.0 ? smoothstep(fgR * 0.5, fgR, fgD) : 1.0;
          if (fgAlpha < 0.02) discard;`,
        )
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= fgAlpha;");
    };
    this.floor.trunkMaterial.transparent = true;
    this.floor.trunks.renderOrder = -1;
  }

  setSize(width: number, height: number) {
    this.aspect = width / Math.max(1, height);
    this.camera.aspect = this.aspect;
    this.camera.fov = this.aspect < 0.8 ? 46 : 40;
    this.camera.updateProjectionMatrix();
  }

  get distance() {
    return (this.aspect < 0.8 ? 21 : this.aspect < 1.2 ? 15.5 : 13.5) * this.zoom.x;
  }

  available(s: Shroom) {
    return s.shown && s.leaving === 0 && this.run.available(s.spawn);
  }

  move(dt: number, steer: Steer, frozen: boolean) {
    const p = this.player;
    let dx = 0;
    let dz = 0;
    if (!frozen && steer.dir) [dx, dz] = steer.dir;
    else if (!frozen && steer.goal) {
      const gx = steer.goal[0] - p.x;
      const gz = steer.goal[1] - p.z;
      const d = Math.hypot(gx, gz);
      if (d > steer.stopAt) {
        const k = Math.min(1, (d - steer.stopAt) / 0.5) / d;
        dx = gx * k;
        dz = gz * k;
      }
    }
    const rate = 1 - Math.exp(-dt * 11);
    const pace = SPEED * (this.lift.target > 0.3 ? 0.7 : 1);
    p.vx += (dx * pace - p.vx) * rate;
    p.vz += (dz * pace - p.vz) * rate;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    this.collide();
    this.speed = Math.hypot(p.vx, p.vz);
    this.lift.target = this.climbHeight();
    this.lift.step(dt);
    this.brush();
    if (this.speed > 0.3) {
      const want = Math.atan2(p.vx, p.vz);
      let delta = want - p.facing;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      p.facing += delta * (1 - Math.exp(-dt * 12));
    }
  }

  face(x: number, z: number, dt: number) {
    const p = this.player;
    const want = Math.atan2(x - p.x, z - p.z);
    const delta = Math.atan2(Math.sin(want - p.facing), Math.cos(want - p.facing));
    p.facing += delta * (1 - Math.exp(-dt * 10));
  }

  private collide() {
    const p = this.player;
    const forest = this.run.forest;
    const push = (cx: number, cz: number, r: number) => {
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d = Math.hypot(dx, dz);
      if (d >= r || d < 1e-5) return;
      const nx = dx / d;
      const nz = dz / d;
      p.x = cx + nx * r;
      p.z = cz + nz * r;
      const into = p.vx * nx + p.vz * nz;
      if (into < 0) {
        const side = p.vx * -nz + p.vz * nx >= 0 ? 1 : -1;
        p.vx -= into * nx - side * nz * into * 0.8;
        p.vz -= into * nz + side * nx * into * 0.8;
      }
    };
    for (const t of forest.trees) push(t.x, t.z, t.r + 0.32);
    for (const r of forest.rocks) push(r.x, r.z, r.r + 0.3);
    for (const s of forest.stumps) push(s.x, s.z, s.r + 0.3);
    for (const log of forest.logs) this.capLog(log);
    if (Math.hypot(p.x - forest.jug.x, p.z - forest.jug.z) < 0.68 && this.speed > 0.5) this.jug.bump(this.reduced ? 0 : 2.5);
    push(forest.jug.x, forest.jug.z, 0.66);
    const d = Math.hypot(p.x, p.z);
    if (d > PLAY_RADIUS) {
      p.x *= PLAY_RADIUS / d;
      p.z *= PLAY_RADIUS / d;
    }
  }

  private capLog(log: Log) {
    const p = this.player;
    const { along, side, ax, az } = alongLog(log, p.x, p.z);
    const half = log.length / 2;
    const out = half + END_GAP;
    if (Math.abs(along) <= half || Math.abs(along) >= out || Math.abs(side) >= log.r + 0.1 || this.lift.x > log.r) return;
    const sign = Math.sign(along);
    p.x = log.x + ax * sign * out - az * side;
    p.z = log.z + az * sign * out + ax * side;
    const into = (p.vx * ax + p.vz * az) * sign;
    if (into < 0) {
      p.vx -= into * ax * sign;
      p.vz -= into * az * sign;
    }
  }

  private climbHeight() {
    const p = this.player;
    let top = 0;
    for (const log of this.run.forest.logs) {
      const { along, side } = alongLog(log, p.x, p.z);
      const d = Math.abs(side);
      const reach = log.r + 0.25;
      if (d >= reach || Math.abs(along) > log.length / 2) continue;
      const k = Math.min(d, log.r * 0.999);
      const surface = log.r + Math.sqrt(log.r * log.r - k * k);
      top = Math.max(top, surface * Math.min(1, (reach - d) / 0.35));
    }
    return top;
  }

  private brush() {
    const p = this.player;
    for (const s of this.shrooms.values()) {
      if (!this.available(s)) continue;
      const near = Math.hypot(s.spawn.x - p.x, s.spawn.z - p.z) < 0.45 + s.model.radius;
      if (near && !s.brushed && this.speed > 1) this.poke(s);
      s.brushed = near;
    }
  }

  nearest(reach = REACH) {
    let best: Shroom | null = null;
    let bestD = reach;
    for (const s of this.shrooms.values()) {
      if (!this.available(s)) continue;
      const d = Math.hypot(s.spawn.x - this.player.x, s.spawn.z - this.player.z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private ray(ndc: Vector2) {
    this.camera.updateMatrixWorld();
    const origin = this.camera.position.clone();
    return new Ray(origin, new Vector3(ndc.x, ndc.y, 0.5).unproject(this.camera).sub(origin).normalize());
  }

  groundAt(ndc: Vector2): [number, number] | null {
    const { origin, direction: dir } = this.ray(ndc);
    if (dir.y >= -1e-3) return null;
    const t = (this.focus.y - origin.y) / dir.y;
    return [origin.x + dir.x * t, origin.z + dir.z * t];
  }

  pickAt(ndc: Vector2): { shroom: Shroom } | { ground: [number, number] } | null {
    const ray = this.ray(ndc);
    const { origin, direction: dir } = ray;
    let best: Shroom | null = null;
    let bestT = Infinity;
    const centre = new Vector3();
    for (const s of this.shrooms.values()) {
      if (!this.available(s)) continue;
      centre.copy(s.mesh.position).y += s.model.height * 0.55;
      const r = Math.max(0.5, s.model.radius * 1.5);
      if (ray.distanceSqToPoint(centre) < r * r) {
        const t = centre.clone().sub(origin).dot(dir);
        if (t < bestT) {
          bestT = t;
          best = s;
        }
      }
    }
    if (best) return { shroom: best };
    const ground = this.groundAt(ndc);
    return ground ? { ground } : null;
  }

  project(s: Shroom, width: number, height: number): [number, number] | null {
    const v = s.mesh.position.clone();
    v.y += s.model.height * 0.5;
    v.project(this.camera);
    if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
    return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
  }

  projectPoint(x: number, y: number, z: number, width: number, height: number): [number, number] {
    const v = new Vector3(x, y, z).project(this.camera);
    return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
  }

  remove(id: number) {
    const s = this.shrooms.get(id);
    if (!s) return;
    s.leaving = 1e-3;
    s.grow.target = 0;
    s.squash.v -= 6;
  }

  poke(s: Shroom) {
    s.squash.v += this.reduced ? 0 : 5;
  }

  update(dt: number, time: number, inspecting: boolean, zoom: number) {
    const t = this.run.t;
    const sun = sunlight(t);
    const lit = lanternLit(t);
    const radius = lightRadius(t);
    const p = this.player;

    for (const s of this.shrooms.values()) {
      if (!s.shown && s.spawn.emerge <= t) {
        s.delay -= dt;
        if (s.delay > 0) continue;
        s.shown = true;
        s.mesh.visible = true;
        s.grow.target = 1;
        if (s.spawn.emerge > 0) this.onEmerge(s.spawn);
        else if (this.reduced) s.grow.x = 1;
      }
      if (!s.mesh.visible) continue;
      const g = s.grow.step(dt);
      const q = s.squash.step(dt);
      if (s.leaving > 0) {
        s.leaving += dt;
        s.mesh.position.y += dt * 1.5;
        if (s.leaving > 0.6 || g < 0.02) {
          s.mesh.visible = false;
          continue;
        }
      }
      const k = Math.max(0.001, g);
      s.mesh.scale.set(k * (2 - q) ** 0.5, k * q, k * (2 - q) ** 0.5);
    }

    this.target = inspecting ? this.target : this.nearest();
    this.ring.visible = !!this.target && !inspecting && this.run.end === null;
    if (this.target) {
      const tp = this.target.mesh.position;
      this.ring.position.set(tp.x, tp.y + 0.05, tp.z);
      const pulse = this.reduced ? 1 : 1 + 0.06 * Math.sin(time * 6);
      this.ring.scale.setScalar(Math.max(0.8, this.target.model.radius * 2.4) * pulse);
      this.ringMaterial.opacity = 0.45 + 0.35 * (1 - sun);
    }

    const ground = this.height(p.x, p.z);
    this.forager.group.position.set(p.x, ground + Math.max(0, this.lift.x), p.z);
    this.forager.group.rotation.y = p.facing;
    const flicker = this.reduced ? 1 : 0.92 + 0.08 * Math.sin(time * 13) * Math.sin(time * 7.3);
    this.forager.setLantern(lit, lit ? 30 : 0);
    this.forager.light.distance = radius * 1.7;
    this.forager.update(dt, this.speed, inspecting, this.reduced, flicker);

    this.hemi.color.copy(SKY_NIGHT).lerp(SKY_DAY, sun);
    this.hemi.groundColor.copy(GROUND_NIGHT).lerp(GROUND_DAY, sun);
    this.hemi.intensity = 0.42 + 1.15 * sun;
    this.sun.color.copy(SUN_LOW).lerp(SUN_HIGH, Math.pow(sun, 0.6));
    this.sun.intensity = 2.3 * Math.pow(sun, 1.3);
    this.sun.position.set(p.x - 8, 3 + 9 * sun, p.z - 4);
    this.sun.target.position.set(p.x, 0, p.z);
    const fogColor = sun > 0.5 ? DUSK_FOG.clone().lerp(DAY_FOG, (sun - 0.5) * 2) : NIGHT_FOG.clone().lerp(DUSK_FOG, sun * 2);
    this.fog.color.copy(fogColor);
    (this.scene.background as Color).copy(fogColor);

    this.zoom.target = zoom;
    this.zoom.step(dt);
    const dist = this.distance;
    this.fog.near = lit ? dist * 0.92 : 24 + 10 * sun;
    this.fog.far = lit ? dist + radius * 1.5 : 52 + 20 * sun;

    const lead = this.reduced ? 0 : 0.35;
    const fx = p.x + p.vx * lead;
    const fz = p.z + p.vz * lead;
    const follow = 1 - Math.exp(-dt * (this.reduced ? 12 : 4.5));
    this.focus.x += (fx - this.focus.x) * follow;
    this.focus.z += (fz - this.focus.z) * follow;
    this.focus.y = ground;
    this.camera.position.set(this.focus.x, this.focus.y + Math.sin(PITCH) * dist, this.focus.z + Math.cos(PITCH) * dist);
    this.camera.lookAt(this.focus.x, this.focus.y + 0.5, this.focus.z);
    this.cutaway.cam.value.copy(this.camera.position);
    this.cutaway.player.value.set(p.x, ground + 0.9, p.z);

    this.atmosphere.update(time, sun, this.focus.x, this.focus.z, this.camera);
    this.jug.update(dt);
  }

  render(renderer: WebGLRenderer) {
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    for (const s of this.shrooms.values()) s.model.geometry.dispose();
    this.shroomMaterial.dispose();
    this.ring.geometry.dispose();
    this.ringMaterial.dispose();
    this.floor.dispose();
    this.atmosphere.dispose();
    this.forager.dispose();
    this.jug.dispose();
    this.hemi.dispose();
    this.sun.dispose();
  }
}
