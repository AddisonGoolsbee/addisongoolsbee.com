import { rgb } from "../../palette";
import type { Mesh } from "./mesh";

const VERT = `#version 300 es
in vec3 a_pos;
in vec3 a_normal;
in vec3 a_color;
in vec3 a_hull;
uniform mat3 u_rot;
uniform vec3 u_offset;
uniform float u_scale;
uniform float u_hull;
out vec3 v_normal;
out vec3 v_color;
out vec3 v_obj;
void main() {
  v_obj = a_pos;
  vec3 p = u_rot * (a_pos + a_hull * u_hull) * u_scale + u_offset;
  v_normal = u_rot * a_normal;
  v_color = a_color;
  gl_Position = vec4(p.xy, -p.z * 0.25, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 v_normal;
in vec3 v_color;
in vec3 v_obj;
uniform float u_hull;
uniform float u_crack;
uniform vec3 u_ink;
uniform vec3 u_light;
out vec4 o_color;
const float TAU = 6.2831853;
float tri(float x) { return abs(fract(x) * 2.0 - 1.0); }
float seam(vec3 n, float c) {
  float lon = atan(n.z, n.x);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float d = abs(lat - 0.09 * tri(lon * 5.0 / TAU) - 0.04 * tri(lon * 13.0 / TAU + 0.4) + 0.06);
  float reach = clamp(c - 0.4, 0.0, 3.6) * 0.22;
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float side = mod(fi, 2.0) * 2.0 - 1.0;
    float along = lat * side;
    float len = reach * (0.55 + 0.45 * fract(fi * 0.618));
    if (along < 0.0 || along > len) continue;
    float a = fi * TAU / 9.0 + 0.3;
    float dl = (mod(lon - a + TAU * 0.5, TAU) - TAU * 0.5) * cos(lat);
    d = min(d, abs(dl - along * 0.45 * side));
  }
  float w = 0.01 + 0.009 * c;
  float fw = fwidth(d);
  return 1.0 - smoothstep(w - fw, w + fw, d);
}
void main() {
  if (u_hull > 0.0) {
    o_color = vec4(u_ink, 1.0);
    return;
  }
  vec3 l = normalize(vec3(-0.55, 0.6, 0.6));
  float u = dot(normalize(v_normal), l) * 0.5 + 0.5;
  float tone = u < 0.5 ? 0.12 : u < 0.625 ? 0.5 : u < 0.75 ? 0.78 : 1.0;
  vec3 light = vec3(1.0, 0.953, 0.863) * tone * 0.7 + vec3(0.706, 0.753, 1.0) * 0.42;
  vec3 lit = min(v_color * light, vec3(1.0));
  if (u_crack > 0.0) lit = mix(lit, u_light, seam(normalize(v_obj), u_crack) * min(1.0, 0.75 + 0.08 * u_crack));
  o_color = vec4(lit, 1.0);
}`;

export interface Body {
  rot: Float32Array;
  offset: [number, number, number];
  scale: number;
  crack?: number;
}

export interface MoonRenderer {
  resize(cssSize: number, dpr: number): void;
  draw(bodies: Body[]): void;
  destroy(): void;
}

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
  return sh;
}

export function createMoonRenderer(canvas: HTMLCanvasElement, meshes: Mesh[]): MoonRenderer | null {
  const gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true, alpha: true, depth: true });
  if (!gl) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
  const u = (name: string) => gl.getUniformLocation(prog, name);
  const uRot = u("u_rot");
  const uOffset = u("u_offset");
  const uScale = u("u_scale");
  const uHull = u("u_hull");
  const uCrack = u("u_crack");
  gl.useProgram(prog);
  gl.uniform3fv(u("u_ink"), rgb("ink"));
  gl.uniform3fv(u("u_light"), rgb("gold-hi"));

  const buffers: WebGLBuffer[] = [];
  const vaos = meshes.map((mesh) => {
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    for (const [name, data] of [
      ["a_pos", mesh.positions],
      ["a_normal", mesh.normals],
      ["a_color", mesh.colors],
      ["a_hull", mesh.hull],
    ] as const) {
      const buf = gl.createBuffer()!;
      buffers.push(buf);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    return { vao, count: mesh.count };
  });

  let px = 1;

  return {
    resize(cssSize, dpr) {
      const size = Math.max(1, Math.round(cssSize * dpr));
      if (canvas.width !== size) canvas.width = canvas.height = size;
      px = 2 / cssSize;
    },
    draw(bodies) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.useProgram(prog);
      bodies.forEach((body, i) => {
        const { vao, count } = vaos[i];
        gl.bindVertexArray(vao);
        gl.uniformMatrix3fv(uRot, false, body.rot);
        gl.uniform3fv(uOffset, body.offset);
        gl.uniform1f(uScale, body.scale);
        gl.uniform1f(uCrack, body.crack ?? 0);
        gl.cullFace(gl.FRONT);
        gl.uniform1f(uHull, (3 * px) / body.scale);
        gl.drawArrays(gl.TRIANGLES, 0, count);
        gl.cullFace(gl.BACK);
        gl.uniform1f(uHull, 0);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      });
      gl.bindVertexArray(null);
    },
    destroy() {
      buffers.forEach((b) => gl.deleteBuffer(b));
      vaos.forEach(({ vao }) => gl.deleteVertexArray(vao));
      gl.deleteProgram(prog);
    },
  };
}
