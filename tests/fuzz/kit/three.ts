import { stub } from "./canvas";

export function stubRenderer(canvas?: HTMLCanvasElement) {
  const el = canvas ?? document.createElement("canvas");
  const base = {
    domElement: el,
    getPixelRatio: () => 1,
    getSize: (out: { set(x: number, y: number): unknown }) => out.set(el.width || 1280, el.height || 800),
    getDrawingBufferSize: (out: { set(x: number, y: number): unknown }) => out.set(el.width || 1280, el.height || 800),
    setSize: (w: number, h: number) => {
      el.width = w;
      el.height = h;
    },
    capabilities: { isWebGL2: true, maxTextureSize: 4096, getMaxAnisotropy: () => 1 },
    info: { programs: [], render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 } },
    shadowMap: {},
    xr: { enabled: false, isPresenting: false },
    getContext: () => stub,
    getRenderTarget: () => null,
    getClearColor: (c: unknown) => c,
    getClearAlpha: () => 1,
  };
  return new Proxy(base as Record<PropertyKey, unknown>, {
    get: (t, k) => (k in t ? t[k] : stub),
    set: (t, k, v) => {
      t[k] = v;
      return true;
    },
  });
}

export async function mocked() {
  const three = await import("three");
  class WebGLRenderer {
    constructor(o: { canvas?: HTMLCanvasElement } = {}) {
      return stubRenderer(o.canvas) as never;
    }
  }
  return { ...three, WebGLRenderer };
}
