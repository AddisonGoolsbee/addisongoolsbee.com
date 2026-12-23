// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMoonRenderer } from "../../src/features/moon/renderer";
import { potMesh } from "../../src/features/plant/mesh";

function fakeGl() {
  const made = new Set<object>();
  const deleted = new Set<object>();
  const create = () => {
    const handle = {};
    made.add(handle);
    return handle;
  };
  const gl = new Proxy(
    {
      createVertexArray: create,
      createBuffer: create,
      deleteVertexArray: (h: object) => deleted.add(h),
      deleteBuffer: (h: object) => deleted.add(h),
      createShader: () => ({}),
      createProgram: () => ({}),
      getShaderParameter: () => true,
      getProgramParameter: () => true,
      getUniformLocation: () => ({}),
      getAttribLocation: () => 0,
    } as Record<string | symbol, unknown>,
    { get: (target, key) => (key in target ? target[key] : typeof key === "string" && /^[A-Z_0-9]+$/.test(key) ? 0 : () => undefined) },
  );
  return { gl, made, deleted };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("moon renderer teardown", () => {
  it("releases every mesh slot the plant filled, even with gaps between them", () => {
    const { gl, made, deleted } = fakeGl();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(gl as unknown as WebGL2RenderingContext);
    const renderer = createMoonRenderer(document.createElement("canvas"), [potMesh()], true)!;
    const mesh = potMesh();
    renderer.set(1, mesh);
    for (const j of [3, 4]) renderer.set(2 + j, mesh);
    for (const k of [7, 12]) renderer.set(200 + k, mesh);

    expect(() => renderer.destroy()).not.toThrow();
    expect(made.size).toBe(6 * 5);
    expect([...made].filter((h) => !deleted.has(h))).toEqual([]);
  });
});
