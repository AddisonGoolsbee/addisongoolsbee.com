import { RAMP_IDS, RAMPS, SHAPE_IDS, SHAPES, type ShapeId } from "./shapes";
import { STRIDE, type Group } from "./sim";

const VERT = `#version 300 es
in vec3 a_p;
in vec4 a_i0;
in vec4 a_i1;
uniform vec2 u_view;
uniform vec3 u_ramp[${RAMP_IDS.length * 3}];
uniform float u_glint;
out vec4 v_color;
void main() {
  float cf = cos(a_i1.y);
  vec2 p = a_p.xy * vec2(a_i1.x, cf) * a_i0.w;
  float c = cos(a_i0.z);
  float s = sin(a_i0.z);
  vec2 w = a_i0.xy + vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  int tone = int(a_p.z + 0.5);
  if (cf < 0.0) tone = 2 - tone;
  float face = abs(cf);
  vec3 col = u_ramp[int(a_i1.w + 0.5) * 3 + tone] * mix(0.8, 1.0, face);
  col = mix(col, vec3(1.0), u_glint * pow(face, 28.0));
  v_color = vec4(col * a_i1.z, a_i1.z);
  vec2 clip = w / u_view * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision mediump float;
in vec4 v_color;
out vec4 o_color;
void main() {
  o_color = v_color;
}`;

export interface SkinRenderer {
  resize(cssW: number, cssH: number, dpr: number): void;
  ready(): boolean;
  clear(): void;
  draw(data: Float32Array, count: number, groups: readonly Group[], glint: number): void;
  finish(): void;
  readonly lost: boolean;
  destroy(): void;
}

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
  return sh;
}

export function createSkinRenderer(canvas: HTMLCanvasElement): SkinRenderer | null {
  const gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true, alpha: true, depth: false });
  if (!gl) return null;
  let lost = false;
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
  };
  canvas.addEventListener("webglcontextlost", onLost);

  const prog = gl.createProgram()!;
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  const uView = gl.getUniformLocation(prog, "u_view");
  const uGlint = gl.getUniformLocation(prog, "u_glint");
  gl.useProgram(prog);
  gl.uniform3fv(gl.getUniformLocation(prog, "u_ramp"), new Float32Array(RAMP_IDS.flatMap((id) => RAMPS[id].flat())));

  const first = new Map<ShapeId, [number, number]>();
  const verts: number[] = [];
  for (const id of SHAPE_IDS) {
    first.set(id, [verts.length / 3, SHAPES[id].length * 3]);
    for (const t of SHAPES[id]) verts.push(t[0], t[1], t[6], t[2], t[3], t[6], t[4], t[5], t[6]);
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const shapeBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, shapeBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  const aP = gl.getAttribLocation(prog, "a_p");
  gl.enableVertexAttribArray(aP);
  gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 12, 0);
  const instBuf = gl.createBuffer();
  const aI0 = gl.getAttribLocation(prog, "a_i0");
  const aI1 = gl.getAttribLocation(prog, "a_i1");
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
  for (const loc of [aI0, aI1]) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribDivisor(loc, 1);
  }
  gl.bindVertexArray(null);

  let viewW = 1;
  let viewH = 1;
  let size = 0;
  let fence: WebGLSync | null = null;

  return {
    get lost() {
      return lost;
    },
    resize(cssW, cssH, dpr) {
      viewW = cssW;
      viewH = cssH;
      const w = Math.max(1, Math.round(cssW * dpr));
      const h = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    },
    ready() {
      if (lost) return false;
      if (!fence) return true;
      if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
      gl.deleteSync(fence);
      fence = null;
      return true;
    },
    clear() {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    draw(data, count, groups, glint) {
      if (!count) return;
      const bytes = count * STRIDE * 4;
      gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
      if (size < bytes) {
        size = data.byteLength;
        gl.bufferData(gl.ARRAY_BUFFER, size, gl.DYNAMIC_DRAW);
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * STRIDE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog);
      gl.uniform2f(uView, viewW, viewH);
      gl.uniform1f(uGlint, glint);
      gl.bindVertexArray(vao);
      for (const g of groups) {
        const [start, n] = first.get(g.shape)!;
        const at = g.offset * STRIDE * 4;
        gl.vertexAttribPointer(aI0, 4, gl.FLOAT, false, STRIDE * 4, at);
        gl.vertexAttribPointer(aI1, 4, gl.FLOAT, false, STRIDE * 4, at + 16);
        gl.drawArraysInstanced(gl.TRIANGLES, start, n, g.count);
      }
      gl.bindVertexArray(null);
    },
    finish() {
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    },
    destroy() {
      canvas.removeEventListener("webglcontextlost", onLost);
      if (fence) gl.deleteSync(fence);
      gl.deleteBuffer(shapeBuf);
      gl.deleteBuffer(instBuf);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(prog);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
  };
}
