import { BufferAttribute, BufferGeometry, Group, Mesh, ShaderMaterial, Vector3, Vector4 } from "three";
import { color, hash, toon, withOutline } from "../../../engine/style";
import { assemble, lathe, part, rgb, rod } from "../../../engine/style/shapes";
import { CALM, surface, type Calm } from "./calm";
import { POND, SPOUT } from "./layout";
import { mix } from "./tint";

const VERT = `
#define SLOTS ${CALM.slots}
uniform vec4 uR[SLOTS];
uniform float uTime;
uniform float uLevel;
attribute float aEdge;
varying vec3 vWorld;
float ripple(vec4 r, vec2 p) {
  float age = uTime - r.z;
  if (age < 0.0 || age > ${CALM.life.toFixed(1)}) return 0.0;
  float d = distance(p, r.xy);
  float off = d - ${CALM.speed.toFixed(3)} * age;
  float w = 0.16 + 0.12 * age;
  return r.w * exp(-age / ${CALM.fade.toFixed(3)}) * exp(-off * off / (2.0 * w * w)) * cos(${CALM.wave.toFixed(1)} * off) / (1.0 + 1.5 * d);
}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  float h = 0.004 * sin(0.55 * uTime + w.x * 1.3 + w.z * 0.7) + uLevel * 0.014 * sin(uTime * 9.3 + w.x * 6.1 + w.z * 4.7);
  for (int i = 0; i < SLOTS; i++) h += ripple(uR[i], w.xz);
  w.y += h * aEdge;
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = `
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uCrest;
uniform vec3 uGlint;
uniform vec3 uLamp;
varying vec3 vWorld;
void main() {
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (n.y < 0.0) n = -n;
  vec3 toLamp = normalize(uLamp - vWorld);
  vec3 toEye = normalize(cameraPosition - vWorld);
  float tilt = dot(n.xz, toLamp.xz) * 9.0 + dot(n.xz, toEye.xz) * 3.0;
  float band = clamp(floor(tilt * 2.0 + 1.0) / 3.0, -0.4, 1.0);
  vec3 c = mix(uDeep, uMid, 0.45 + 0.35 * band);
  c = mix(c, uCrest, step(0.99, band) * 0.6);
  float glint = pow(max(dot(reflect(-toLamp, n), toEye), 0.0), 60.0);
  c = mix(c, uGlint, step(0.55, glint) * 0.85);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

function pondGeometry(rings: number, segs: number) {
  const pos: number[] = [0, 0, 0];
  const edge: number[] = [1];
  for (let r = 1; r <= rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2 + (r % 2) * (Math.PI / segs);
      const k = r / rings;
      const wob = r === rings ? 1 + 0.06 * (hash(s, 3, 7) - 0.5) : 1;
      const rad = POND.radius * 1.04 * k * wob;
      pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad);
      edge.push(1 - k ** 4);
    }
  }
  const index: number[] = [];
  for (let s = 0; s < segs; s++) index.push(0, 1 + ((s + 1) % segs), 1 + s);
  for (let r = 1; r < rings; r++) {
    const a0 = 1 + (r - 1) * segs;
    const b0 = 1 + r * segs;
    for (let s = 0; s < segs; s++) {
      const s1 = (s + 1) % segs;
      const odd = r % 2 === 1;
      if (odd) {
        index.push(a0 + s, a0 + s1, b0 + s);
        index.push(a0 + s1, b0 + s1, b0 + s);
      } else {
        index.push(a0 + s, b0 + s1, b0 + s);
        index.push(a0 + s, a0 + s1, b0 + s1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("aEdge", new BufferAttribute(new Float32Array(edge), 1));
  g.setIndex(index);
  return g;
}

function padGeometry(r: number, seed: number) {
  const g = lathe(
    [
      [0, -0.006],
      [r * 0.9, -0.006],
      [r, 0.0],
      [r * 0.92, 0.012],
      [0, 0.012],
    ],
    9,
    seed,
  );
  return part(g, mix("lagoon-deep", "go", 0.35), { jitter: 0.08, seed });
}

function flowerGeometry() {
  const petals: BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    petals.push(part(rod(0.03, 0.11, 4, 0.01, 0.012), mix("berry", "cream", 0.62), { at: [Math.cos(a) * 0.04, 0.05, Math.sin(a) * 0.04], rot: [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7], jitter: 0.06, seed: i }));
  }
  petals.push(part(rod(0.025, 0.05, 5), rgb("gold-hi"), { at: [0, 0.04, 0] }));
  return assemble(petals);
}

export interface Pond {
  group: Group;
  frame(now: number, lamp: Vector3): void;
  landing: Vector3;
}

export function createPond(calm: Calm, o: { onDrip(at: Vector3): void; reduced: boolean; still?: boolean; spout?: boolean }): Pond {
  const group = new Group();
  const uniforms = {
    uR: { value: Array.from({ length: CALM.slots }, () => new Vector4(0, 0, -100, 0)) },
    uTime: { value: 0 },
    uLevel: { value: 0 },
    uDeep: { value: color("turquoise-deep").clone().lerp(color("ink"), 0.35) },
    uMid: { value: color("lagoon-deep") },
    uCrest: { value: color("seafoam") },
    uGlint: { value: color("cream") },
    uLamp: { value: new Vector3() },
  };
  const water = new Mesh(pondGeometry(9, 40), new ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG }));
  water.position.set(POND.x, POND.water, POND.z);
  water.name = "pond";
  water.frustumCulled = false;
  group.add(water);

  const padMat = toon("#ffffff", { vertexColors: true });
  const pads = [
    { x: 0.55, z: 0.35, r: 0.26, spin: 0.4, flower: true },
    { x: -0.7, z: -0.25, r: 0.2, spin: 2.1, flower: false },
    { x: 0.1, z: -1.05, r: 0.17, spin: 4.2, flower: false },
    { x: -0.25, z: 0.9, r: 0.14, spin: 5.3, flower: false },
  ].map((p, i) => {
    const holder = new Group();
    const pad = withOutline(new Mesh(padGeometry(p.r, i), padMat));
    holder.add(pad);
    if (p.flower) holder.add(withOutline(new Mesh(flowerGeometry(), padMat)));
    holder.rotation.y = p.spin;
    group.add(holder);
    return { ...p, holder, x: POND.x + p.x, z: POND.z + p.z, drift: hash(i, 9, 1) * Math.PI * 2 };
  });

  const stone = toon("#ffffff", { vertexColors: true });
  const lipY = 0.92;
  const lip = new Vector3(SPOUT.x + 0.32, lipY, SPOUT.z - 0.24);
  const spout = withOutline(
    new Mesh(
      assemble([
        part(rod(0.09, lipY, 7, 0.02, 0.07), mix("moonlit-lo", "dusk", 0.35), { at: [SPOUT.x, lipY / 2, SPOUT.z], jitter: 0.07 }),
        part(rod(0.05, 0.48, 6, 0.012, 0.035), mix("moonlit-lo", "dusk", 0.25), { at: [SPOUT.x + 0.16, lipY, SPOUT.z - 0.12], rot: [0.72, -0.64, 1.1], jitter: 0.06, seed: 2 }),
      ]),
      stone,
    ),
  );
  spout.visible = o.spout ?? true;
  group.add(spout);
  const drop = new Mesh(lathe([[0, -0.03], [0.014, -0.012], [0.01, 0.012], [0, 0.03]], 5), toon("seafoam"));
  drop.visible = false;
  group.add(drop);
  const landing = new Vector3(lip.x, POND.water, lip.z);
  let nextDrip = 2.5;
  let dropT = -1;
  const fallTime = Math.sqrt((2 * (lipY - POND.water)) / 9.8);

  const tick = (now: number) => {
    if (o.still || !spout.visible) return;
    if (now >= nextDrip && dropT < 0) {
      dropT = now;
      nextDrip = now + 5.5 + hash(now, 1, 2) * 2.5;
    }
    drop.visible = dropT >= 0;
    if (dropT < 0) return;
    const t = now - dropT;
    if (t >= fallTime) {
      dropT = -1;
      drop.visible = false;
      calm.ripple(landing.x, landing.z, now, CALM.drip);
      o.onDrip(landing);
      return;
    }
    drop.position.set(lip.x, lipY - 0.5 * 9.8 * t * t, lip.z);
  };

  return {
    group,
    landing,
    frame(now, lamp) {
      tick(now);
      uniforms.uTime.value = now;
      uniforms.uLevel.value = o.reduced ? calm.level * 0.4 : calm.level;
      uniforms.uLamp.value.copy(lamp);
      const slots = uniforms.uR.value;
      for (let i = 0; i < CALM.slots; i++) {
        const r = calm.ripples[i];
        if (r) slots[i].set(r.x, r.z, r.t, r.amp);
        else slots[i].set(0, 0, -100, 0);
      }
      for (const p of pads) {
        const x = p.x + Math.sin(now * 0.05 + p.drift) * 0.05;
        const z = p.z + Math.cos(now * 0.04 + p.drift) * 0.05;
        const h = surface(calm.ripples, x, z, now, calm.level);
        const dx = surface(calm.ripples, x + 0.08, z, now, calm.level) - h;
        const dz = surface(calm.ripples, x, z + 0.08, now, calm.level) - h;
        p.holder.position.set(x, POND.water + h + 0.004, z);
        p.holder.rotation.set(dz * 6, p.spin + now * 0.02, -dx * 6, "YXZ");
      }
    },
  };
}
