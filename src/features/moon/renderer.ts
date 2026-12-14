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
uniform float u_aspect;
out vec3 v_normal;
out vec3 v_color;
void main() {
  vec3 p = u_rot * (a_pos + a_hull * u_hull) * u_scale + u_offset;
  v_normal = u_rot * a_normal;
  v_color = a_color;
  gl_Position = vec4(p.x * u_aspect, p.y, -p.z * 0.25, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 v_normal;
in vec3 v_color;
uniform float u_hull;
uniform float u_glow;
uniform vec3 u_ink;
uniform vec3 u_light;
out vec4 o_color;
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
  lit = mix(lit, u_light, u_glow);
  o_color = vec4(lit, 1.0);
}`;

export interface Body {
  rot: Float32Array;
  offset: [number, number, number];
  scale: number;
  glow?: number;
  mesh?: number;
}

export interface MoonRenderer {
  resize(cssSize: number, dpr: number, cssHeight?: number): void;
  draw(bodies: Body[]): void;
  set(index: number, mesh: Mesh): void;
  destroy(): void;
}

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
  return sh;
}

export function createMoonRenderer(canvas: HTMLCanvasElement, meshes: Mesh[], readable = false): MoonRenderer | null {
  const gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true, alpha: true, depth: true, preserveDrawingBuffer: readable });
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
  const uGlow = u("u_glow");
  const uAspect = u("u_aspect");
  gl.useProgram(prog);
  gl.uniform3fv(u("u_ink"), rgb("ink"));
  gl.uniform3fv(u("u_light"), rgb("cream"));
  gl.uniform1f(uAspect, 1);

  const ATTRS = ["a_pos", "a_normal", "a_color", "a_hull"] as const;
  const slots: { vao: WebGLVertexArrayObject; buffers: WebGLBuffer[]; count: number }[] = [];
  const upload = (index: number, mesh: Mesh) => {
    const slot = (slots[index] ??= { vao: gl.createVertexArray()!, buffers: ATTRS.map(() => gl.createBuffer()!), count: 0 });
    gl.bindVertexArray(slot.vao);
    [mesh.positions, mesh.normals, mesh.colors, mesh.hull].forEach((data, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, slot.buffers[i]);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, ATTRS[i]);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    });
    gl.bindVertexArray(null);
    slot.count = mesh.count;
  };
  meshes.forEach((mesh, i) => upload(i, mesh));

  let px = 1;

  return {
    resize(cssSize, dpr, cssHeight = cssSize) {
      const width = Math.max(1, Math.round(cssSize * dpr));
      const height = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      px = 2 / cssHeight;
      gl.useProgram(prog);
      gl.uniform1f(uAspect, cssHeight / cssSize);
    },
    draw(bodies) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.useProgram(prog);
      bodies.forEach((body, i) => {
        const { vao, count } = slots[body.mesh ?? i];
        gl.bindVertexArray(vao);
        gl.uniformMatrix3fv(uRot, false, body.rot);
        gl.uniform3fv(uOffset, body.offset);
        gl.uniform1f(uScale, body.scale);
        gl.uniform1f(uGlow, body.glow ?? 0);
        gl.cullFace(gl.FRONT);
        gl.uniform1f(uHull, (3 * px) / body.scale);
        gl.drawArrays(gl.TRIANGLES, 0, count);
        gl.cullFace(gl.BACK);
        gl.uniform1f(uHull, 0);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      });
      gl.bindVertexArray(null);
    },
    set: upload,
    destroy() {
      for (const { vao, buffers } of slots) {
        buffers.forEach((b) => gl.deleteBuffer(b));
        gl.deleteVertexArray(vao);
      }
      gl.deleteProgram(prog);
    },
  };
}
