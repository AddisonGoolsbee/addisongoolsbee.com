const sink: ProxyHandler<object> = {
  get(target, key) {
    if (key in target) return (target as Record<PropertyKey, unknown>)[key];
    if (key === Symbol.toPrimitive) return () => 0;
    if (key === "then") return undefined;
    return anything;
  },
  set: () => true,
  apply: () => anything,
};
const anything: unknown = new Proxy(function () {}, sink);

const image = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)), colorSpace: "srgb" });

function context2d(canvas: HTMLCanvasElement) {
  const base = {
    canvas,
    measureText: (text: string) => ({ width: String(text).length * 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2, actualBoundingBoxLeft: 0, actualBoundingBoxRight: String(text).length * 8, fontBoundingBoxAscent: 9, fontBoundingBoxDescent: 3 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => image(w, h),
    createImageData: (w: number | { width: number; height: number }, h?: number) => (typeof w === "number" ? image(w, h ?? 1) : image(w.width, w.height)),
    getLineDash: () => [],
    isPointInPath: () => false,
    isPointInStroke: () => false,
    getTransform: () => new DOMMatrixStub(),
  };
  return new Proxy(base, sink);
}

class DOMMatrixStub {
  a = 1;
  b = 0;
  c = 0;
  d = 1;
  e = 0;
  f = 0;
}

const contexts = new WeakMap<HTMLCanvasElement, unknown>();
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
  if (kind !== "2d") return null;
  if (!contexts.has(this)) contexts.set(this, context2d(this));
  return contexts.get(this);
} as never;
HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";

class OffscreenCanvasStub {
  constructor(
    public width: number,
    public height: number,
  ) {}
  getContext(kind: string) {
    return kind === "2d" ? context2d(this as unknown as HTMLCanvasElement) : null;
  }
}
const g = globalThis as Record<string, unknown>;
g.OffscreenCanvas ??= OffscreenCanvasStub;
g.Path2D ??= class {};
g.ImageData ??= class {
  data: Uint8ClampedArray;
  constructor(
    a: number | Uint8ClampedArray,
    public width: number,
    public height = 1,
  ) {
    this.data = typeof a === "number" ? new Uint8ClampedArray(a * width * 4) : a;
    if (typeof a === "number") {
      this.height = width;
      this.width = a;
    }
  }
};
g.DOMMatrix ??= DOMMatrixStub;
export const heard = { starts: 0 };
const audioSink: ProxyHandler<object> = {
  get(_target, key) {
    if (key === Symbol.toPrimitive) return () => 0;
    if (key === "then") return undefined;
    if (key === "start") return () => void heard.starts++;
    return audio;
  },
  set: () => true,
  apply: () => audio,
};
const audio: unknown = new Proxy(function () {}, audioSink);
g.AudioContext ??= function () {
  return audio;
};
g.webkitAudioContext ??= g.AudioContext;
HTMLMediaElement.prototype.play = function () {
  heard.starts++;
  return Promise.resolve();
};
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as never;
g.fetch = () => new Promise(() => {});
g.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
if (!document.fonts) Object.defineProperty(document, "fonts", { value: { load: () => Promise.resolve([]), ready: Promise.resolve(), check: () => true, add() {}, addEventListener() {}, removeEventListener() {} } });
g.requestAnimationFrame ??= (fn: (t: number) => void) => setTimeout(() => fn(performance.now()), 16);

export const stub = anything;
