import {
  AlwaysDepth,
  BufferGeometry,
  Color,
  DecrementStencilOp,
  EqualStencilFunc,
  Float32BufferAttribute,
  Frustum,
  IncrementStencilOp,
  KeepStencilOp,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Plane,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  type Camera,
  type Material,
  type StencilOp,
  type WebGLRenderer,
} from "three";
import { clipPlane, local, oblique } from "./math";
import type { Portal } from "./portal";

export const PORTAL_VIEW = { depth: 3, budget: 24, nearZone: 0.35, nearPad: 0.25, box: 0.5, small: 0.07 };

const FAR_VERT = /* glsl */ `
void main() {
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  p.z = p.w * 0.99999;
  gl_Position = p;
}`;
const FAR_FRAG = /* glsl */ `
uniform vec3 uColor;
void main() { gl_FragColor = vec4(uColor, 1.0); }`;

function quads(points: number[][][]) {
  const pos: number[] = [];
  for (const [a, b, c, d] of points) pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  return g;
}

export function openingGeometry(w: number, h: number, depth = 0) {
  const x = w / 2;
  const plane = [
    [-x, 0, 0],
    [x, 0, 0],
    [x, h, 0],
    [-x, h, 0],
  ];
  if (!depth) return quads([plane]);
  const d = -depth;
  return quads([
    plane,
    [
      [-x, 0, d],
      [x, 0, d],
      [x, h, d],
      [-x, h, d],
    ],
    [
      [-x, 0, 0],
      [-x, 0, d],
      [-x, h, d],
      [-x, h, 0],
    ],
    [
      [x, 0, d],
      [x, 0, 0],
      [x, h, 0],
      [x, h, d],
    ],
    [
      [-x, 0, 0],
      [x, 0, 0],
      [x, 0, d],
      [-x, 0, d],
    ],
    [
      [x, h, 0],
      [-x, h, 0],
      [-x, h, d],
      [x, h, d],
    ],
  ]);
}

const stencil = <M extends Material>(m: M, op: StencilOp, writeMask: number) => {
  m.stencilWrite = true;
  m.stencilFunc = EqualStencilFunc;
  m.stencilFail = KeepStencilOp;
  m.stencilZFail = KeepStencilOp;
  m.stencilZPass = op;
  m.stencilWriteMask = writeMask;
  m.stencilFuncMask = 0xff;
  return m;
};

export interface Pass {
  level: number;
  cell: string;
  camera: Camera;
}

const eye = new Vector3();
const centre = new Vector3();
const at = new Vector3();
const plane = new Vector4();
const view = new Matrix4();

export class PortalRenderer {
  depth = PORTAL_VIEW.depth;
  budget = PORTAL_VIEW.budget;
  passes = 0;
  deepest = 0;
  private stage = new Scene();
  private mesh: Mesh;
  private shapes = new Map<string, { plane: BufferGeometry; box: BufferGeometry }>();
  private cams: PerspectiveCamera[] = [];
  private lead = new PerspectiveCamera();
  private frustum = new Frustum();
  private corners = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  private edges = [new Plane(), new Plane(), new Plane(), new Plane()];
  private mark = stencil(new MeshBasicMaterial({ colorWrite: false, depthWrite: false }), IncrementStencilOp, 0xff);
  private restore = stencil(new MeshBasicMaterial({ colorWrite: false, depthFunc: AlwaysDepth }), DecrementStencilOp, 0xff);
  private flat = stencil(new MeshBasicMaterial({ toneMapped: false }), KeepStencilOp, 0);
  private far = stencil(new ShaderMaterial({ uniforms: { uColor: { value: new Color() } }, vertexShader: FAR_VERT, fragmentShader: FAR_FRAG, depthFunc: AlwaysDepth }), KeepStencilOp, 0);
  private base!: Camera;
  private renderer!: WebGLRenderer;
  private scene!: Scene;
  private portals: Portal[] = [];
  private show!: (pass: Pass) => void;

  constructor() {
    this.mesh = new Mesh(new BufferGeometry(), this.mark);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.stage.add(this.mesh);
    for (const cam of [this.lead]) this.fixed(cam);
  }

  private fixed(cam: PerspectiveCamera) {
    cam.matrixAutoUpdate = false;
    cam.matrixWorldAutoUpdate = false;
    return cam;
  }

  private shape(p: Portal) {
    const key = `${p.width}x${p.height}`;
    let s = this.shapes.get(key);
    if (!s) {
      s = { plane: openingGeometry(p.width, p.height), box: openingGeometry(p.width, p.height, PORTAL_VIEW.box) };
      this.shapes.set(key, s);
    }
    return s;
  }

  private near(p: Portal, cam: Camera) {
    const l = local(p.inverse, eye.setFromMatrixPosition(cam.matrixWorld), at);
    const pad = PORTAL_VIEW.nearPad;
    return l.z < PORTAL_VIEW.nearZone && Math.abs(l.x) < p.width / 2 + pad && l.y > -pad && l.y < p.height + pad;
  }

  private aperture(through: Portal, eye: Vector3) {
    if (local(through.toInverse, eye, at).z > -PORTAL_VIEW.nearZone) return false;
    const w = through.width / 2;
    const h = through.height;
    for (const [i, [x, y]] of ([[-w, 0], [w, 0], [w, h], [-w, h]] as const).entries()) this.corners[i].set(x, y, 0).applyMatrix4(through.to);
    centre.set(0, h / 2, 0).applyMatrix4(through.to);
    for (let i = 0; i < 4; i++) {
      const edge = this.edges[i].setFromCoplanarPoints(eye, this.corners[i], this.corners[(i + 1) % 4]);
      if (edge.distanceToPoint(centre) < 0) edge.negate();
    }
    return true;
  }

  visible(cam: Camera, cell: string, through: Portal | null = null) {
    this.frustum.setFromProjectionMatrix(view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    eye.setFromMatrixPosition(cam.matrixWorld);
    const narrow = through !== null && this.aperture(through, eye);
    const out: [Portal, number][] = [];
    for (const p of this.portals) {
      if (p.from !== cell || !p.shown || !p.open()) continue;
      if (local(p.inverse, eye, at).z <= 0) continue;
      if (!this.frustum.intersectsSphere(p.sphere)) continue;
      if (narrow && this.edges.some((e) => e.distanceToPoint(p.sphere.center) < -p.sphere.radius)) continue;
      out.push([p, p.sphere.distanceToPoint(eye)]);
    }
    return out.sort((a, b) => a[1] - b[1]).map((e) => e[0]);
  }

  private small(p: Portal, cam: Camera) {
    return p.sphere.radius < PORTAL_VIEW.small * p.sphere.center.distanceTo(eye.setFromMatrixPosition(cam.matrixWorld));
  }

  private draw(p: Portal, cam: Camera, material: Material, ref: number) {
    const s = this.shape(p);
    this.mesh.geometry = this.near(p, cam) ? s.box : s.plane;
    this.mesh.material = material;
    this.mesh.matrix.copy(p.at);
    material.stencilRef = ref;
    if (material === this.far) this.far.uniforms.uColor.value.set(p.fill);
    if (material === this.flat) this.flat.color.set(p.fill);
    this.renderer.render(this.stage, cam);
  }

  private sceneAt(cam: Camera, level: number) {
    const st = this.renderer.state.buffers.stencil;
    const gl = this.renderer.getContext();
    st.setTest(true);
    st.setMask(0);
    st.setFunc(gl.EQUAL, level, 0xff);
    st.setOp(gl.KEEP, gl.KEEP, gl.KEEP);
    st.setLocked(true);
    this.renderer.render(this.scene, cam);
    st.setLocked(false);
    this.passes++;
  }

  private virtual(level: number, parent: Camera, p: Portal) {
    const v = (this.cams[level] ??= this.fixed(new PerspectiveCamera()));
    v.matrixWorld.multiplyMatrices(p.link, parent.matrixWorld);
    v.matrixWorldInverse.copy(v.matrixWorld).invert();
    v.projectionMatrix.copy(this.base.projectionMatrix);
    clipPlane(v.matrixWorldInverse, p.to, plane);
    if (plane.w < -1e-4) oblique(v.projectionMatrix, plane);
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    v.layers.mask = this.base.layers.mask;
    return v;
  }

  private level(cam: Camera, cell: string, level: number, list: Portal[]) {
    this.deepest = Math.max(this.deepest, level);
    this.show({ level, cell, camera: cam });
    this.sceneAt(cam, level);
    for (const p of list) {
      if (level >= this.depth || this.passes >= this.budget || (level > 0 && this.small(p, cam))) {
        this.draw(p, cam, this.flat, level);
        continue;
      }
      this.draw(p, cam, this.mark, level);
      this.draw(p, cam, this.far, level + 1);
      const v = this.virtual(level + 1, cam, p);
      this.level(v, p.into, level + 1, this.visible(v, p.into, p));
      this.draw(p, cam, this.restore, level + 1);
    }
  }

  render(renderer: WebGLRenderer, scene: Scene, camera: Camera, portals: Portal[], cell: string, crossed: Portal | null, show: (pass: Pass) => void) {
    this.renderer = renderer;
    this.scene = scene;
    this.portals = portals;
    this.show = show;
    this.base = camera;
    this.passes = 0;
    this.deepest = 0;
    let cam = camera;
    if (crossed) {
      cam = this.lead;
      this.lead.matrixWorld.multiplyMatrices(crossed.link, camera.matrixWorld);
      this.lead.matrixWorldInverse.copy(this.lead.matrixWorld).invert();
      this.lead.projectionMatrix.copy(camera.projectionMatrix);
      this.lead.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      this.lead.layers.mask = camera.layers.mask;
      cell = crossed.into;
    }
    const list = this.visible(cam, cell);
    if (!list.length) {
      show({ level: 0, cell, camera: cam });
      renderer.render(scene, cam);
      this.passes = 1;
      return cell;
    }
    const auto = renderer.autoClear;
    const background = scene.background;
    const tracking = scene.matrixWorldAutoUpdate;
    const clear = renderer.getClearColor(new Color());
    const alpha = renderer.getClearAlpha();
    if (background instanceof Color) renderer.setClearColor(background, 1);
    scene.background = null;
    renderer.autoClear = false;
    renderer.clear(true, true, true);
    scene.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false;
    this.level(cam, cell, 0, list);
    scene.matrixWorldAutoUpdate = tracking;
    scene.background = background;
    renderer.autoClear = auto;
    renderer.setClearColor(clear, alpha);
    renderer.state.buffers.stencil.setTest(false);
    show({ level: 0, cell, camera: cam });
    return cell;
  }

  dispose() {
    for (const s of this.shapes.values()) {
      s.plane.dispose();
      s.box.dispose();
    }
    this.shapes.clear();
    for (const m of [this.mark, this.restore, this.flat, this.far]) m.dispose();
  }
}
