import { createEffect, on, onCleanup, onMount, untrack } from "solid-js";
import { Portal } from "solid-js/web";
import { onTick, wakeStage } from "../../engine/physics2d/loop";
import { sfx } from "../../engine/sound";
import { palette } from "../../palette";
import { highFivePress, myHighFives } from "../../secrets/spots/highfives";
import { takeover } from "../../utils/takeover";
import { createMoonRenderer, type Body } from "../moon/renderer";
import { rockMesh, SECTION, sectionTris, tipStart, tipTris, toMesh, type Open } from "./mesh";
import { FLOWER_AT, heightAt, leavesAt, radius, stemAt } from "./model";
import { leafPerches, setPlantPerches } from "./perches";

const TILT = 0.22;
const UNFURL = 0.75;
const STAGGER = 0.09;
const TOP_ROOM = 0.35;
const MARGIN = 320;

interface Spring {
  x: number;
  v: number;
  w: number;
  z: number;
}

const spring = (hz: number, z: number): Spring => ({ x: 0, v: 0, w: Math.PI * 2 * hz, z });

function step(s: Spring, dt: number) {
  const n = Math.ceil(dt * 240);
  for (let i = 0; i < n; i++) {
    s.v += (-s.w * s.w * s.x - 2 * s.z * s.w * s.v) * (dt / n);
    s.x += s.v * (dt / n);
  }
  if (Math.abs(s.x) < 0.01 && Math.abs(s.v) < 0.05) s.x = s.v = 0;
  return s.x !== 0 || s.v !== 0;
}

const grown = (t: number): Open => (t < 0 ? { grow: 0.02, open: 0 } : { grow: 1 - Math.exp(-4.5 * t) * Math.cos(7 * t), open: t / UNFURL });

function scrollable(e: Event, dy: number) {
  return e.composedPath().some((el) => {
    if (!(el instanceof HTMLElement) || el.scrollHeight <= el.clientHeight + 1) return false;
    if (!/auto|scroll/.test(getComputedStyle(el).overflowY)) return false;
    return dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1;
  });
}

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

const away = () => takeover() === "backstage" || takeover() === "travel";

export default function ClappyPlant(props: { fresh: boolean; page?: HTMLElement }) {
  let layer!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;

  onMount(() => {
    let renderer: ReturnType<typeof createMoonRenderer> = null;
    try {
      renderer = createMoonRenderer(canvas, [rockMesh()]);
    } catch (error) {
      console.warn("plant unavailable", error);
    }
    if (!renderer) return;
    const gl = renderer;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let count = untrack(myHighFives);
    let leaves = leavesAt(count);
    let target = heightAt(count);
    let shown = props.fresh && !calm ? 0 : target;
    let built = -1;
    const sections = new Map<number, number>();
    const unfurling = new Map<number, number>();
    const squash = spring(3.2, 0.32);
    const sway = spring(1.7, 0.25);
    const pop = spring(2.6, 0.3);
    const rock = spring(2.4, 0.35);
    let bloom: number | null = count >= FLOWER_AT ? UNFURL : null;
    let side = 1;
    let climb = 0;
    let glide = 0;
    let goal: number | null = null;
    let dirty = true;
    let w = 0;
    let vh = 0;
    let right = 0;
    let bottom = 0;
    if (props.fresh && !calm) rock.x = -1;
    if (props.fresh) sfx("plant.bloop");

    const measure = () => {
      const vw = window.innerWidth;
      vh = window.innerHeight;
      const phone = vw < 640;
      right = phone ? 66 : 70;
      bottom = phone ? 74 : 72;
      w = Math.min(vw, 640);
      layer.style.width = `${w}px`;
      layer.style.height = `${vh}px`;
      gl.resize(w, dpr, vh);
      dirty = true;
    };

    const most = () => Math.max(0, shown + bottom + TOP_ROOM * vh - vh);
    const tipInView = () => {
      const fromBottom = bottom - climb + shown;
      return fromBottom >= 0 && fromBottom <= vh;
    };
    const setClimb = (c: number) => {
      const next = Math.min(most(), Math.max(0, c));
      if (next === climb) return;
      climb = next;
      dirty = true;
      wakeStage();
    };
    const applyClimb = () => {
      const page = props.page;
      const c = Math.round(climb);
      if (page) page.style.top = c ? `${c}px` : "";
      document.documentElement.style.background = c ? palette.space : "";
      canvas.dataset.climb = String(c);
    };

    const rebuildTip = () => {
      const open = new Map([...unfurling].map(([k, t]) => [k, grown(t)]));
      gl.set(1, toMesh(tipTris(tipStart(shown), leaves, shown, open, pop.x, bloom === null ? null : bloom >= UNFURL ? { grow: 1, open: 1 } : grown(bloom))));
    };

    const visible = () => {
      const low = climb - bottom - MARGIN;
      const high = climb - bottom + vh + MARGIN;
      const cut = tipStart(shown);
      const out: number[] = [];
      for (let j = Math.max(0, Math.floor(low / SECTION)); j * SECTION < Math.min(cut, high); j++) out.push(j);
      return out;
    };

    const draw = () => {
      const cut = tipStart(shown);
      if (cut !== built) {
        for (const j of [...sections.keys()]) if (j * SECTION >= cut) sections.delete(j);
        built = cut;
      }
      const near = visible();
      for (const j of near) {
        const at = sections.get(j);
        if (at !== undefined && Math.abs(shown - at) <= at * 0.015) continue;
        gl.set(2 + j, toMesh(sectionTris(j, cut, leaves, shown)));
        sections.set(j, shown);
      }
      rebuildTip();

      const k = 2 / vh;
      const aspect = vh / w;
      const vw = window.innerWidth;
      const middle = Math.min(shown, Math.max(0, climb - bottom + vh / 2));
      const room = vw - Math.min(240, vw * 0.45) - (vw - right + stemAt(middle)[0]);
      const pan = Math.min(0, room) * Math.min(1, climb / 400);
      const baseX = ((w - right + pan) / w) * 2 - 1;
      const baseY = ((bottom - climb) / vh) * 2 - 1;
      const pivot = Math.max(0, climb - bottom);
      const span = Math.min(Math.max(60, shown - pivot), vh);
      const a = (squash.x - pop.x * 0.4) / span;
      const th = sway.x / span;
      const rot = new Float32Array([1 + a / 2, 0, 0, th, 1 - a, 0, 0, -TILT * (1 + a / 2), 1 + a / 2]);
      const plant = (mesh: number): Body => ({ rot, offset: [baseX / aspect - th * pivot * k, baseY + a * pivot * k, 0], scale: k, mesh });
      const rr = Math.max(15, 2.4 * radius(0, shown) + 9) * Math.max(0, 1 + rock.x);
      const bodies: Body[] = [
        { rot: new Float32Array([1, 0, 0, 0, 0.55, 0, 0, -TILT, 1]), offset: [baseX / aspect, baseY - 0.42 * rr * k, 0], scale: Math.max(1e-4, rr * k), mesh: 0 },
        plant(1),
        ...near.map((j) => plant(2 + j)),
      ];
      gl.draw(bodies);
      const offX = baseX / aspect - th * pivot * k;
      const offY = baseY + a * pivot * k;
      const project = ([x, y, z]: [number, number, number]): [number, number] => [
        vw - w + (((rot[0] * x + rot[3] * y + rot[6] * z) * k + offX) * aspect + 1) * w * 0.5,
        (1 - ((rot[1] * x + rot[4] * y + rot[7] * z) * k + offY)) * vh * 0.5,
      ];
      setPlantPerches(away() ? [] : leafPerches(leaves, shown, climb - bottom - 60, climb - bottom + vh + 60, project));
      canvas.dataset.leaves = String(leaves);
      canvas.dataset.height = String(Math.round(shown));
      canvas.dataset.unfurling = String(unfurling.size);
      applyClimb();
    };

    const tick = (dt: number) => {
      let busy = false;
      if (Math.abs(target - shown) > 0.05) {
        const before = shown;
        const follow = climb > 0 && tipInView();
        shown = calm ? target : shown + (target - shown) * (1 - Math.exp(-dt * 12));
        if (Math.abs(target - shown) <= 0.05) shown = target;
        if (follow) setClimb(climb + shown - before);
        busy = dirty = true;
      }
      for (const s of [squash, sway, pop, rock]) if (step(s, dt)) busy = dirty = true;
      for (const [k, t] of unfurling) {
        const next = t + dt;
        if (t <= 0 && next > 0) sfx("plant.bloop", { value: k });
        if (next >= UNFURL) unfurling.delete(k);
        else unfurling.set(k, next);
        busy = dirty = true;
      }
      if (bloom !== null && bloom < UNFURL) {
        if (bloom === 0) sfx("plant.bloop", { value: 3 });
        bloom = Math.min(UNFURL, bloom + dt);
        busy = dirty = true;
      }
      if (goal !== null) {
        const next = climb + (goal - climb) * (1 - Math.exp(-dt * 10));
        setClimb(Math.abs(goal - next) < 0.5 ? goal : next);
        if (climb === Math.min(most(), Math.max(0, goal))) goal = null;
        busy = true;
      }
      if (glide) {
        setClimb(climb + glide * dt);
        glide *= Math.exp(-dt * 5);
        if (Math.abs(glide) < 8) glide = 0;
        busy = true;
      }
      if (dirty) draw();
      dirty = false;
      return busy;
    };

    measure();
    draw();
    onCleanup(onTick(tick));

    createEffect(
      on(
        myHighFives,
        (n) => {
          const more = leavesAt(n);
          if (more > leaves && !calm) for (let k = leaves + 1; k <= more; k++) unfurling.set(k, -(k - leaves - 1) * STAGGER);
          if (more > leaves) {
            if (calm) sfx("plant.bloop", { value: more });
            else pop.v += 260;
          }
          if (more < leaves || n < count) {
            unfurling.clear();
            sections.clear();
          }
          if (n < FLOWER_AT) bloom = null;
          else if (bloom === null) bloom = calm ? UNFURL : 0;
          count = n;
          leaves = more;
          target = heightAt(n);
          dirty = true;
          wakeStage();
        },
        { defer: true },
      ),
    );

    createEffect(
      on(
        highFivePress,
        () => {
          if (calm) return;
          squash.v += 160;
          sway.v += 40 * (side = -side);
          wakeStage();
        },
        { defer: true },
      ),
    );

    createEffect(() => {
      const gone = away();
      layer.style.visibility = gone ? "hidden" : "";
      if (gone) {
        climb = 0;
        applyClimb();
      }
      dirty = true;
      wakeStage();
    });

    const blocked = () => untrack(takeover) !== null && untrack(takeover) !== "collapse";
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || blocked() || scrollable(e, e.deltaY)) return;
      goal = null;
      glide = 0;
      setClimb(climb - e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vh : 1));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || blocked() || typing(e.target)) return;
      const jump = { PageUp: vh * 0.8, PageDown: -vh * 0.8, Home: -Infinity, End: Infinity }[e.key];
      if (jump === undefined || (jump > 0 ? climb >= most() : climb <= 0)) return;
      e.preventDefault();
      const to = Math.min(most(), Math.max(0, (goal ?? climb) + jump));
      if (calm) setClimb(to);
      else {
        goal = to;
        wakeStage();
      }
    };
    let touch: { id: number; x: number; y: number; t: number; live: boolean } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      const el = e.target as Element | null;
      if (e.touches.length > 1 || blocked() || most() === 0) return (touch = null);
      if (el?.closest?.("button,a,input,textarea,select,[role=button],[data-testid=blurb],img") && climb === 0) return (touch = null);
      if (climb === 0 && t.clientX < window.innerWidth - w * 0.6) return (touch = null);
      touch = { id: t.identifier, x: t.clientX, y: t.clientY, t: performance.now(), live: false };
      glide = 0;
      goal = null;
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = [...e.changedTouches].find((c) => c.identifier === touch?.id);
      if (!t || !touch) return;
      const dy = t.clientY - touch.y;
      if (!touch.live && (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(t.clientX - touch.x) || scrollable(e, -dy))) return;
      touch.live = true;
      const now = performance.now();
      glide = (dy / Math.max(1, now - touch.t)) * 1000;
      touch.y = t.clientY;
      touch.x = t.clientX;
      touch.t = now;
      setClimb(climb + dy);
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!touch || ![...e.changedTouches].some((c) => c.identifier === touch!.id)) return;
      if (!touch.live || performance.now() - touch.t > 80 || calm) glide = 0;
      touch = null;
      wakeStage();
    };
    const onResize = () => {
      measure();
      setClimb(climb);
      wakeStage();
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("touchcancel", onTouchEnd);
    window.addEventListener("resize", onResize);

    onCleanup(() => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("resize", onResize);
      climb = 0;
      applyClimb();
      setPlantPerches([]);
      gl.destroy();
    });
  });

  return (
    <Portal>
      <div ref={layer} aria-hidden="true" class="fixed right-0 bottom-0 z-[520] pointer-events-none print:hidden">
        <canvas ref={canvas} data-testid="plant" class="block w-full h-full" />
      </div>
    </Portal>
  );
}
