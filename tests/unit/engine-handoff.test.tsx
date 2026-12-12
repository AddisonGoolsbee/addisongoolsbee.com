import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "solid-js/web";
import { Route, Router, useNavigate, type Navigator } from "@solidjs/router";
import { lazy, onMount } from "solid-js";
import { DISSOLVE_MS, OVERLAY_TIMEOUT_MS, dissolve, leave, take, type Handoff } from "../../src/engine/handoff";

const handoff = (t = 0.25): Handoff => ({ edge: "shaft", offset: [0.1, -3, 0.2], yaw: 0.4, pitch: -0.3, velocity: [0, -4.1, 0], phase: "fall", t });

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const overlays = () => document.querySelectorAll("[data-testid=handoff-overlay]");

let drawn: unknown[] = [];

beforeEach(() => {
  history.replaceState(null, "", "/");
  window.scrollTo = () => {};
  drawn = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    return { drawImage: (src: unknown) => drawn.push(src) } as unknown as RenderingContext;
  } as typeof HTMLCanvasElement.prototype.getContext);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.innerHTML = "";
});

function mount() {
  let navigate!: Navigator;
  const got: (Handoff | null)[] = [];
  const From = () => {
    navigate = useNavigate();
    return <p>from</p>;
  };
  const To = () => {
    got.push(take());
    onMount(() => got.push(take()));
    return <p>to</p>;
  };
  const Lazy = lazy(async () => {
    await tick(5);
    return { default: To };
  });
  const root = document.body.appendChild(document.createElement("div"));
  const dispose = render(
    () => (
      <Router>
        <Route path="/" component={From} />
        <Route path="/to" component={To} />
        <Route path="/lazy" component={Lazy} />
      </Router>
    ),
    root,
  );
  return { navigate: () => navigate, got, dispose };
}

describe("take", () => {
  for (const route of ["/to", "/lazy"]) {
    it(`hands the handoff to the destination once and removes it from history (${route})`, async () => {
      const app = mount();
      const canvas = document.body.appendChild(document.createElement("canvas"));
      const h = handoff();
      leave(app.navigate(), route, h, canvas);
      await tick(30);
      expect(location.pathname).toBe(route);
      expect(app.got[0]).toEqual(h);
      expect(app.got.slice(1)).toEqual([null]);
      expect(history.state.handoff).toBeUndefined();
      expect(history.state._depth).toBeTypeOf("number");
      app.dispose();
    });
  }

  it("never replays on reload or when Back returns to the entry", async () => {
    const app = mount();
    leave(app.navigate(), "/to", handoff(), document.body.appendChild(document.createElement("canvas")));
    await tick(30);
    expect(app.got[0]).not.toBeNull();
    app.dispose();

    const reloaded = mount();
    await tick(10);
    expect(location.pathname).toBe("/to");
    expect(reloaded.got).toEqual([null, null]);

    history.back();
    await tick(30);
    expect(location.pathname).toBe("/");
    history.forward();
    await tick(30);
    expect(location.pathname).toBe("/to");
    expect(reloaded.got).toEqual([null, null, null, null]);
    reloaded.dispose();
  });

  it("finds nothing on a plain visit", async () => {
    const app = mount();
    app.navigate()("/to");
    await tick(30);
    expect(app.got).toEqual([null, null]);
    app.dispose();
  });
});

describe("overlay", () => {
  it("covers the source canvas with its last frame without taking input, then dissolves", () => {
    vi.useFakeTimers();
    const canvas = document.body.appendChild(document.createElement("canvas"));
    const navigate = vi.fn() as unknown as Navigator;
    const h = handoff();
    leave(navigate, "/vault", h, canvas);
    expect(navigate).toHaveBeenCalledWith("/vault", { state: { handoff: h } });
    expect(drawn).toEqual([canvas]);
    const [el] = overlays() as NodeListOf<HTMLCanvasElement>;
    expect(el.style.position).toBe("fixed");
    expect(el.style.pointerEvents).toBe("none");
    expect(el.getAttribute("aria-hidden")).toBe("true");
    dissolve();
    expect(el.style.opacity).toBe("0");
    vi.advanceTimersByTime(DISSOLVE_MS);
    expect(overlays().length).toBe(0);
    dissolve();
  });

  it("removes itself when the destination never dissolves it", () => {
    vi.useFakeTimers();
    leave(vi.fn() as unknown as Navigator, "/moon", handoff(), document.body.appendChild(document.createElement("canvas")));
    vi.advanceTimersByTime(OVERLAY_TIMEOUT_MS - 1);
    expect(overlays().length).toBe(1);
    vi.advanceTimersByTime(1 + DISSOLVE_MS);
    expect(overlays().length).toBe(0);
  });

  it("keeps one overlay when leave fires twice", () => {
    vi.useFakeTimers();
    const canvas = document.body.appendChild(document.createElement("canvas"));
    leave(vi.fn() as unknown as Navigator, "/moon", handoff(), canvas);
    leave(vi.fn() as unknown as Navigator, "/moon", handoff(), canvas);
    expect(overlays().length).toBe(1);
    vi.advanceTimersByTime(OVERLAY_TIMEOUT_MS + DISSOLVE_MS);
    expect(overlays().length).toBe(0);
  });
});
