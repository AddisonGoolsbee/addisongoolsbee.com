// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "solid-js/web";
import { Route, Router, useNavigate, type Navigator } from "@solidjs/router";
import { lazy, onMount } from "solid-js";
import { DISSOLVE_MS, OVERLAY_TIMEOUT_MS, dissolve, leave, take, type Handoff } from "../../src/engine/handoff";

const handoff = (t = 0.25): Handoff => ({ edge: "shaft", offset: [0.1, -3, 0.2], yaw: 0.4, pitch: -0.3, velocity: [0, -4.1, 0], phase: "fall", t });

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const stripped = () =>
  history.state?.handoff === undefined
    ? Promise.resolve()
    : new Promise<void>((done) => {
        const real = history.replaceState.bind(history);
        vi.spyOn(history, "replaceState").mockImplementation((...args) => {
          real(...args);
          if (history.state?.handoff === undefined) done();
        });
      });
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
  const counts = { from: 0, to: 0 };
  const waits: { page: keyof typeof counts; n: number; done: () => void }[] = [];
  const arrive = (page: keyof typeof counts) => {
    counts[page]++;
    for (const w of waits.filter((w) => counts[w.page] >= w.n)) {
      waits.splice(waits.indexOf(w), 1);
      w.done();
    }
  };
  const reached = (page: keyof typeof counts, n = 1) => (counts[page] >= n ? Promise.resolve() : new Promise<void>((done) => waits.push({ page, n, done })));
  const From = () => {
    navigate = useNavigate();
    onMount(() => arrive("from"));
    return <p>from</p>;
  };
  const To = () => {
    got.push(take());
    onMount(() => {
      got.push(take());
      arrive("to");
    });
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
  return { navigate: () => navigate, got, reached, dispose };
}

describe("take", () => {
  for (const route of ["/to", "/lazy"]) {
    it(`hands the handoff to the destination once and removes it from history (${route})`, async () => {
      const app = mount();
      const canvas = document.body.appendChild(document.createElement("canvas"));
      const h = handoff();
      leave(app.navigate(), route, h, canvas);
      await app.reached("to");
      await stripped();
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
    await app.reached("to");
    await stripped();
    expect(app.got[0]).not.toBeNull();
    app.dispose();

    const reloaded = mount();
    await reloaded.reached("to");
    expect(location.pathname).toBe("/to");
    expect(reloaded.got).toEqual([null, null]);

    history.back();
    await reloaded.reached("from");
    expect(location.pathname).toBe("/");
    history.forward();
    await reloaded.reached("to", 2);
    expect(location.pathname).toBe("/to");
    expect(reloaded.got).toEqual([null, null, null, null]);
    reloaded.dispose();
  });

  it("finds nothing on a plain visit", async () => {
    const app = mount();
    app.navigate()("/to");
    await app.reached("to");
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
