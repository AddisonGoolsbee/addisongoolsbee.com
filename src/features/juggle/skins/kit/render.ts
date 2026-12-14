import { BackSide, Mesh, Object3D, OrthographicCamera, Scene, ShaderMaterial, Vector3, Vector4, WebGLRenderer } from "three";
import { rgb } from "../../../../palette";
import type { Skin } from "./look";

const BODY_VERT = `
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  vNormal = normalize(normalMatrix * normal);
  vColor = color;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const BODY_FRAG = `
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  vec3 l = normalize(vec3(-0.55, 0.6, 0.6));
  float u = dot(normalize(vNormal), l) * 0.5 + 0.5;
  float tone = u < 0.5 ? 0.12 : u < 0.625 ? 0.5 : u < 0.75 ? 0.78 : 1.0;
  vec3 light = vec3(1.0, 0.953, 0.863) * tone * 0.7 + vec3(0.706, 0.753, 1.0) * 0.42;
  gl_FragColor = vec4(min(vColor * light, vec3(1.0)), 1.0);
}`;

const INK_VERT = `
attribute vec3 hull;
uniform float uPx;
uniform float uHeight;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  mat3 m = mat3(modelViewMatrix);
  float w = projectionMatrix[3][3] > 0.5 ? 1.0 : -view.z;
  view.xyz += m * hull / length(m[0]) * uPx * 2.0 * w / (projectionMatrix[1][1] * uHeight);
  gl_Position = dot(hull, hull) < 1e-6 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * view;
}`;

const INK_FRAG = `
uniform vec3 uInk;
void main() { gl_FragColor = vec4(uInk, 1.0); }`;

const viewport = new Vector4();
let body: ShaderMaterial | null = null;
let ink: ShaderMaterial | null = null;

function materials() {
  body ??= new ShaderMaterial({ vertexShader: BODY_VERT, fragmentShader: BODY_FRAG, vertexColors: true });
  ink ??= new ShaderMaterial({
    uniforms: { uPx: { value: 3 }, uHeight: { value: 900 }, uInk: { value: new Vector3(...rgb("ink")) } },
    vertexShader: INK_VERT,
    fragmentShader: INK_FRAG,
    side: BackSide,
  });
  return { body, ink };
}

export function dress(root: Object3D) {
  const { body, ink } = materials();
  const meshes: Mesh[] = [];
  root.traverse((o) => {
    if ((o as Mesh).isMesh) meshes.push(o as Mesh);
  });
  for (const mesh of meshes) {
    mesh.material = body;
    const line = new Mesh(mesh.geometry, ink);
    line.onBeforeRender = (renderer: WebGLRenderer) => {
      renderer.getCurrentViewport(viewport);
      ink!.uniforms.uHeight.value = viewport.w;
    };
    mesh.add(line);
  }
  return root;
}

let shared: { renderer: WebGLRenderer; canvas: HTMLCanvasElement } | null = null;
const thumbs = new Map<string, string>();

export const THUMB_PX = 128;

export function thumbnail(skin: Skin) {
  const done = thumbs.get(skin.id);
  if (done) return done;
  if (!shared) {
    const canvas = document.createElement("canvas");
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(THUMB_PX * 2, THUMB_PX * 2, false);
    renderer.setClearColor(0x000000, 0);
    shared = { renderer, canvas };
  }
  const scene = new Scene();
  const spots: [number, number, number][] = [
    [-0.95, -0.55, 0.78],
    [0.95, -0.55, 0.78],
    [0, 0.75, 0.9],
  ];
  spots.forEach(([x, y, s], i) => {
    const ball = dress(skin.ball(i, 7));
    ball.position.set(x, y, 0);
    ball.scale.setScalar(s);
    ball.rotation.set(0.35, 0.6 + i * 0.9, 0.1);
    scene.add(ball);
  });
  const camera = new OrthographicCamera(-2, 2, 2, -2, -10, 10);
  camera.position.z = 5;
  shared.renderer.render(scene, camera);
  const url = shared.canvas.toDataURL("image/png");
  thumbs.set(skin.id, url);
  return url;
}
