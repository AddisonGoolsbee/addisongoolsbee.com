import { DYN_STRIDE, STATIC_STRIDE } from "./simulation";

const VERT = `#version 300 es
in vec4 a_v01;
in vec4 a_v23;
in vec3 a_color;
in vec2 a_pos;
in vec4 a_xf;
uniform vec2 u_view;
uniform float u_shadow;
uniform int u_looseStart;
out vec4 v_color;
out vec3 v_bary;
out float v_rim;
const vec3 BARY[6] = vec3[6](vec3(1, 0, 0), vec3(0, 1, 0), vec3(0, 0, 1), vec3(1, 0, 0), vec3(0, 1, 0), vec3(0, 0, 1));
void main() {
  int k = gl_VertexID == 3 ? 0 : gl_VertexID == 4 ? 2 : gl_VertexID == 5 ? 3 : gl_VertexID;
  bool quad = a_v23.zw != a_v23.xy;
  v_bary = BARY[gl_VertexID];
  if (quad) v_bary += gl_VertexID < 3 ? vec3(0, 9, 0) : vec3(0, 0, 9);
  vec2 p = k == 0 ? a_v01.xy : k == 1 ? a_v01.zw : k == 2 ? a_v23.xy : a_v23.zw;
  float cf = cos(a_xf.y);
  p *= a_xf.w;
  p.x *= cf;
  float c = cos(a_xf.x);
  float s = sin(a_xf.x);
  vec2 w = a_pos + vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  float lift = clamp(a_xf.z, 0.0, 1.0);
  v_rim = clamp(lift * 1.6, 0.0, 1.0);
  if (u_shadow > 0.5) {
    if (lift <= 0.0 || a_xf.w <= 0.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      v_color = vec4(0.0);
      return;
    }
    w += vec2(1.0, 1.5) + lift * vec2(5.0, 8.0);
    v_color = vec4(0.102, 0.129, 0.22, 1.0) * (0.5 * lift);
  } else {
    float face = abs(cf);
    float light = cf >= 0.0 ? mix(0.78, 1.0, face) : mix(0.78, 0.6, face);
    vec3 base = mix(vec3(dot(a_color, vec3(0.299, 0.587, 0.114))), a_color, 1.12);
    vec3 col = clamp(base, 0.0, 1.0) * light + vec3(0.08) * (1.0 - face) * step(0.0, cf);
    v_color = vec4(col, 1.0);
  }
  vec2 clip = w / u_view * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, gl_InstanceID >= u_looseStart ? 0.5 : -0.5, 1.0);
}`;

const FRAG = `#version 300 es
precision mediump float;
in vec4 v_color;
in vec3 v_bary;
in float v_rim;
out vec4 o_color;
void main() {
  vec3 d = v_bary / max(fwidth(v_bary), vec3(1e-4));
  float edge = 1.0 - smoothstep(0.9, 1.9, min(d.x, min(d.y, d.z)));
  vec3 ink = vec3(0.102, 0.129, 0.22) * v_color.a;
  o_color = vec4(mix(v_color.rgb, ink, edge * v_rim), v_color.a);
}`;

export interface Renderer {
  resize(cssW: number, cssH: number, dpr: number): void;
  setStatic(data: Float32Array): void;
  draw(dyn: Float32Array, count: number, looseStart: number): boolean;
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

export function createRenderer(canvas: HTMLCanvasElement, onLost: () => void): Renderer | null {
  const gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true, alpha: true, depth: true });
  if (!gl) return null;
  let lost = false;
  const handleLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    onLost();
  };
  canvas.addEventListener("webglcontextlost", handleLost);

  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
  const uView = gl.getUniformLocation(prog, "u_view");
  const uShadow = gl.getUniformLocation(prog, "u_shadow");
  const uLooseStart = gl.getUniformLocation(prog, "u_looseStart");

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const staticBuf = gl.createBuffer();
  const dynBuf = gl.createBuffer();
  const attr = (name: string, size: number, buf: WebGLBuffer | null, stride: number, offset: number) => {
    const loc = gl.getAttribLocation(prog, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, offset * 4);
    gl.vertexAttribDivisor(loc, 1);
  };
  attr("a_v01", 4, staticBuf, STATIC_STRIDE, 0);
  attr("a_v23", 4, staticBuf, STATIC_STRIDE, 4);
  attr("a_color", 3, staticBuf, STATIC_STRIDE, 8);
  attr("a_pos", 2, dynBuf, DYN_STRIDE, 0);
  attr("a_xf", 4, dynBuf, DYN_STRIDE, 2);
  gl.bindVertexArray(null);

  let viewW = 1;
  let viewH = 1;
  let dynSize = 0;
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
    setStatic(data) {
      gl.bindBuffer(gl.ARRAY_BUFFER, staticBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    },
    draw(dyn, count, looseStart) {
      if (lost) return true;
      if (fence) {
        if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
        gl.deleteSync(fence);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
      if (dynSize !== dyn.byteLength) {
        gl.bufferData(gl.ARRAY_BUFFER, dyn, gl.DYNAMIC_DRAW);
        dynSize = dyn.byteLength;
      } else {
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, dyn);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog);
      gl.uniform2f(uView, viewW, viewH);
      gl.uniform1i(uLooseStart, looseStart);
      gl.bindVertexArray(vao);
      gl.disable(gl.DEPTH_TEST);
      gl.uniform1f(uShadow, 1);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.uniform1f(uShadow, 0);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
      gl.bindVertexArray(null);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      return true;
    },
    destroy() {
      canvas.removeEventListener("webglcontextlost", handleLost);
      if (fence) gl.deleteSync(fence);
      gl.deleteBuffer(staticBuf);
      gl.deleteBuffer(dynBuf);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(prog);
    },
  };
}
