import { createEffect, on, onCleanup, onMount, untrack } from "solid-js";
import { Portal } from "solid-js/web";
import { onTick, wakeStage } from "../../engine/physics2d/loop";
import { sfx, warm } from "../../engine/sound";
import { palette } from "../../palette";
import { highFivePress, myHighFives } from "../../secrets/spots/highfives";
import { takeover } from "../../utils/takeover";
import { keys } from "../../secrets/keys";
import { flatAway } from "../../pages/flatStage";
import { message } from "../../utils/message";
import { createMoonRenderer, type Body } from "../moon/renderer";
import { entranceEnd, LEAF_OPEN, potPose, REST, stemHeight } from "./entrance";
import { clearFx, dewdrop, noteMark, paperPlane } from "./fx";
import { eventTris, isSeed, leafBase, POT, potMesh, SECTION, SEED_Y, SEEDS, sectionTris, tipStart, tipTris, toMesh, type Hit, type Open } from "./mesh";
import { FLOWER_AT, heightAt, leaf, leafY, leavesAt, setBand } from "./model";
import { center, pick, toScreen, type View } from "./pick";
import { leafPerches, setPlantPerches } from "./perches";
import { plantBoxes, plantSpot, potRight } from "./spot";
import { setPlantRoom, type Box } from "./bounds";
import { onPlantSongPlayed } from "./greenThumb";
import { degree, leafStep, PLANT_TUNE, SEED_STEPS, SONG_GAP, songEar } from "./song";

const TILT = 0.22;
const UNFURL = 0.75;
const STAGGER = 0.09;
const TOP_ROOM = 0.35;
const MARGIN = 320;
const SLOT = 200;
const REGROW = 2.2;
const IDLE = 1200;
const AGAIN = 7000;
const GREETS = 3;
const RETRY = 500;
const NOTE_CLEAR = 16;
const TAPPED = "plant-tapped";
const GLIDE = 16;
const COVER = "button,a,input,textarea,select,label,summary,[role=button],[contenteditable],[data-testid=blurb],[data-hat-plane] *,nav";

declare global {
  interface Window {
    __plant?: { point(part: Hit["part"] | "pot", k?: number): number[] | null; bounces(): number; stem(): number[][] };
  }
}

interface Act {
  swing?: { t: number; amp: number };
  hop?: number;
  roll?: number;
  paper?: number;
  dew?: number;
  chime?: number;
  bob?: number;
}

type Target = Hit | "pot";

const smooth = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
const swingAt = (s: Act["swing"]) => (!s || s.t < 0 ? 0 : s.amp * Math.exp(-4 * s.t) * Math.sin(15 * s.t));
const hopAt = (t?: number) => (t === undefined || t < 0 ? 0 : t < 0.4 ? 14 * Math.sin((Math.PI * t) / 0.4) : t < 0.65 ? 5 * Math.sin((Math.PI * (t - 0.4)) / 0.25) : 0);
const rollAt = (t?: number) => {
  if (t === undefined) return 0;
  if (t < 0.5) return smooth(t / 0.5);
  if (t < 4.5) return 0.93 + 0.07 * Math.cos((t - 0.5) * 2.2);
  return Math.max(-0.12, 1 - smooth((t - 4.5) / 0.8) * 1.12) * Math.min(1, (5.4 - t) / 0.1);
};
const bobAt = (t?: number) => (t === undefined || t < 0 || t > 0.9 ? 0 : 0.3 * Math.exp(-3.5 * t) * Math.sin((Math.PI * t) / 0.22));
const dewAt = (t?: number) => (t === undefined ? 1 : Math.min(1, Math.max(0, t - 4)));
const over = (a: Act) => (a.chime ?? 1) < 0 || (a.bob ?? 1) < 0.9 || (a.swing ? a.swing.t < 1.4 : false) || (a.hop ?? 1) < 0.8 || (a.roll ?? 6) < 5.4 || (a.paper ?? 9) < REGROW + 0.75 || (a.dew ?? 6) < 5;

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
  let safe!: HTMLDivElement;

  onMount(() => {
    let renderer: ReturnType<typeof createMoonRenderer> = null;
    try {
      renderer = createMoonRenderer(canvas, [potMesh()], true);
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
    let entry: { t: number; passed: number[] } | null = calm || untrack(flatAway) ? null : { t: 0, passed: [] };
    let shown = entry ? 0 : target;
    let built = -1;
    const sections = new Map<number, { h: number; key: string; hits: Hit[] }>();
    const acts = new Map<number, Act>();
    let flowerAct: number | null = null;
    let tipHits: Hit[] = [];
    let liveHits: Hit[] = [];
    let view: View = { x: 0, y: 0, tilt: TILT, fit: 1 };
    const unfurling = new Map<number, number>();
    const squash = spring(3.2, 0.32);
    let bounces = 0;
    const sway = spring(1.7, 0.25);
    const pop = spring(2.6, 0.3);
    const wobble = spring(2.2, 0.18);
    let bloom: number | null = count >= FLOWER_AT ? UNFURL : null;
    let side = 1;
    let climb = 0;
    let glide = 0;
    let goal: number | null = null;
    let dirty = true;
    let w = 0;
    let vh = 0;
    let right = potRight(1);
    let fit = 1;
    let ground = 0;
    let bottom = 0;
    let lifted = 0;
    let invite = localStorage.getItem(TAPPED) === null;
    for (const id of ["plant.bloop", "plant.pot", "plant.rustle"]) warm(id);
    if (props.fresh) sfx("plant.bloop");

    const measure = () => {
      const vw = window.innerWidth;
      vh = window.innerHeight;
      ground = POT.depth + 6 + safe.offsetHeight;
      w = Math.min(vw, 640);
      layer.style.width = `${w}px`;
      layer.style.height = `${vh}px`;
      gl.resize(w, dpr, vh);
      stale = dirty = true;
    };

    const reach = () => vh - bottom + 40;
    const drawn = () => (entry ? Math.min(leaves, Math.max(0, entry.passed.length - 1)) : leaves);
    const opening = () => {
      const out = new Map<number, Open>();
      if (!entry) return out;
      for (const [k, at] of entry.passed.entries()) if (entry.t - at < LEAF_OPEN) out.set(k, grown(((entry.t - at) * UNFURL) / LEAF_OPEN));
      return out;
    };

    const most = () => Math.max(0, shown * fit + bottom + TOP_ROOM * vh - vh);
    const tipInView = () => {
      const fromBottom = bottom - climb + shown * fit;
      return fromBottom >= 0 && fromBottom <= vh;
    };
    const setClimb = (c: number) => {
      const next = Math.min(most(), Math.max(0, c));
      if (next === climb) return;
      climb = next;
      dirty = true;
      wakeStage();
    };
    let applied = -1;
    const applyClimb = () => {
      const page = props.page;
      const c = Math.round(climb);
      lifted = c;
      if (c === applied) return;
      applied = c;
      if (page) page.style.top = c ? `${c}px` : "";
      document.documentElement.style.background = c ? palette.space : "";
      canvas.dataset.climb = String(c);
    };

    const pose = (a: Act): Open => {
      const base: Open = a.paper === undefined || a.paper >= REGROW + 0.75 ? { grow: 1, open: 1 } : a.paper < REGROW ? { grow: 0.02, open: 0 } : calm ? { grow: 1, open: 1 } : grown(a.paper - REGROW);
      return { ...base, grow: base.grow * (1 + bobAt(a.bob)), swing: swingAt(a.swing), hop: hopAt(a.hop), roll: rollAt(a.roll), dew: dewAt(a.dew) };
    };
    const flowerPose = (): Open | null => {
      if (bloom === null) return null;
      const open = bloom >= UNFURL ? { grow: 1, open: 1 } : grown(bloom);
      if (flowerAct === null) return open;
      const t = flowerAct;
      return { ...open, grow: open.grow * (1 + 0.16 * Math.exp(-5 * t) * Math.sin(14 * t)), swing: 0.7 * Math.exp(-2.5 * t) * Math.sin(5 * t) };
    };
    let tipKey = "";
    const rebuildTip = () => {
      const key = [shown, drawn(), pop.x, bloom, flowerAct, entry?.t, [...unfurling].join(), [...acts.keys()].join()].join("|");
      if (key === tipKey) return;
      tipKey = key;
      const open = new Map([...opening(), ...[...unfurling].map(([k, t]) => [k, grown(t)] as const)]);
      const flower = flowerPose();
      const tip = tipTris(tipStart(shown), drawn(), shown, open, pop.x, flower, new Set(acts.keys()));
      tipHits = tip.hits;
      gl.set(1, toMesh(tip));
    };

    const card = () => {
      const el = document.querySelector<HTMLElement>('[data-testid="blurb"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const x = (r.left + r.right) / 2;
      const y = (r.top + r.bottom) / 2 - lifted;
      return { left: x - el.offsetWidth / 2, right: x + el.offsetWidth / 2, top: y - el.offsetHeight / 2, bottom: y + el.offsetHeight / 2 };
    };
    const taken = () => {
      const el = document.querySelector("[data-testid=backstage-corner]");
      return el ? Math.round(window.innerHeight - el.getBoundingClientRect().top) : 0;
    };
    let stale = true;
    let box: Box | null = null;
    let corner = 0;
    let asked = "";
    let placedFor = "";
    const place = () => {
      const now = `${leaves}|${target}`;
      if (!stale && now === placedFor) return;
      placedFor = now;
      if (stale) {
        box = card();
        corner = taken();
        stale = false;
      }
      const ask = JSON.stringify([window.innerWidth, vh, ground, corner, box && [box.left, box.top, box.right, box.bottom].map(Math.round), leaves, target]);
      if (ask === asked) return;
      asked = ask;
      const spot = plantSpot(window.innerWidth, vh, ground + corner, box);
      if (setBand(spot.band)) {
        sections.clear();
        posed.clear();
        tipKey = "";
        perched = null;
      }
      setPlantRoom({ plant: plantBoxes(window.innerWidth, vh, leaves, target, spot), card: box });
      right = spot.right;
      bottom = spot.bottom;
      fit = spot.fit;
    };
    let watched: Element | null = null;
    const cardWatch = new ResizeObserver(() => {
      stale = dirty = true;
      wakeStage();
    });
    const onCardMove = (e: Event) => {
      const el = document.querySelector('[data-testid="blurb"]');
      if (el !== watched) {
        if (watched) cardWatch.unobserve(watched);
        if (el) cardWatch.observe(el);
        watched = el;
      }
      if (!el || !(e.target as Node).contains?.(el)) return;
      stale = dirty = true;
      wakeStage();
    };

    const visible = () => {
      if (!fit) return [];
      const low = (climb - bottom) / fit - MARGIN;
      const high = (climb - bottom + vh) / fit + MARGIN;
      const cut = tipStart(shown);
      const out: number[] = [];
      for (let j = Math.max(0, Math.floor(low / SECTION)); j * SECTION < Math.min(cut, high); j++) out.push(j);
      return out;
    };

    const posed = new Map<number, { key: string; hits: Hit[] }>();
    let perched: string | null = null;
    const tag = (name: string, value: string) => {
      if (canvas.dataset[name] !== value) canvas.dataset[name] = value;
    };
    const draw = () => {
      place();
      const cut = tipStart(shown);
      if (cut !== built) {
        for (const j of [...sections.keys()]) if (j * SECTION >= cut) sections.delete(j);
        built = cut;
      }
      const near = visible();
      const open = opening();
      for (const j of near) {
        const mine = [...acts.keys()].filter((k) => Math.floor(leafBase(k) / SECTION) === j && leafBase(k) < cut);
        const key = entry ? `${mine.join()}|${entry.t}` : mine.join();
        const at = sections.get(j);
        if (at && at.key === key && Math.abs(shown - at.h) <= at.h * 0.015) continue;
        const built = sectionTris(j, cut, drawn(), shown, new Set(mine), open);
        gl.set(2 + j, toMesh(built));
        sections.set(j, { h: shown, key, hits: built.hits });
      }
      rebuildTip();
      liveHits = [];
      for (const k of posed.keys()) if (!acts.has(k)) posed.delete(k);
      for (const [k, a] of acts) {
        const o = pose(a);
        const key = [shown, o.grow, o.open, o.swing, o.hop, o.roll, o.dew].join("|");
        let at = posed.get(k);
        if (at?.key !== key) {
          const ev = eventTris(k, shown, o);
          gl.set(SLOT + k, toMesh(ev));
          posed.set(k, (at = { key, hits: ev.hits }));
        }
        liveHits.push(...at.hits);
      }

      const k = 2 / vh;
      const aspect = vh / w;
      const baseX = ((w - right) / w) * 2 - 1;
      const baseY = ((bottom - climb) / vh) * 2 - 1;
      const pivot = Math.max(0, (climb - bottom) / fit);
      const span = Math.min(Math.max(60, shown - pivot), vh / fit);
      const kf = k * fit;
      const a = (squash.x - pop.x * 0.4) / span;
      const th = sway.x / span;
      const rot = new Float32Array([1 + a / 2, 0, 0, th, 1 - a, 0, 0, -TILT * (1 + a / 2), 1 + a / 2]);
      const p = entry ? potPose(entry.t, bottom + 16) : REST;
      const drop = ((p.sy - 1) * POT.depth + p.rise) * kf;
      const plant = (mesh: number): Body => ({ rot, offset: [baseX / aspect - th * pivot * kf, baseY + a * pivot * kf + drop, 0], scale: kf, mesh });
      const [c, sn] = [Math.cos(wobble.x), Math.sin(wobble.x)];
      const lift = POT.depth * kf;
      const pot: Body = {
        rot: new Float32Array([c * p.sx, sn * p.sx, 0, -sn * p.sy, c * p.sy, 0, 0, -TILT * p.sx, p.sx]),
        offset: [baseX / aspect - sn * p.sy * lift, baseY + (c * p.sy - 1) * lift + p.rise * kf, 0],
        scale: kf,
        mesh: 0,
      };
      const bodies: Body[] = !fit ? [] : shown > 0 ? [pot, plant(1), ...near.map((j) => plant(2 + j)), ...[...acts.keys()].map((key) => plant(SLOT + key))] : [pot];
      view = { x: window.innerWidth - right, y: vh - bottom + climb, tilt: TILT, fit };
      gl.draw(bodies);
      const hidden = away() || !!entry || !fit;
      const perchKey = hidden ? "" : [leaves, shown, climb, fit, view.x, view.y].join("|");
      if (perchKey !== perched) {
        perched = perchKey;
        setPlantPerches(hidden ? [] : leafPerches(leaves, shown, (climb - bottom) / fit - 60, (climb - bottom + vh) / fit + 60, (p) => toScreen(view, p)));
      }
      tag("fit", fit.toFixed(3));
      tag("leaves", String(leaves));
      tag("height", String(Math.round(shown)));
      tag("unfurling", String(unfurling.size));
      tag("acting", String(acts.size));
      tag("entering", entry ? "1" : "0");
      applyClimb();
    };

    const tick = (dt: number) => {
      let busy = false;
      if (entry) {
        entry.t += dt;
        shown = stemHeight(entry.t, target, reach());
        const { passed } = entry;
        while (passed.length <= leaves && (passed.length ? leafY(passed.length) : SEED_Y) <= shown) passed.push(entry.t);
        if (entry.t >= entranceEnd(target, reach())) {
          entry = null;
          shown = target;
          sections.clear();
        }
        busy = dirty = true;
      } else if (Math.abs(target - shown) > 0.05) {
        const before = shown;
        const follow = climb > 0 && tipInView();
        shown = calm ? target : shown + (target - shown) * (1 - Math.exp(-dt * 12));
        if (Math.abs(target - shown) <= 0.05) shown = target;
        if (follow) setClimb(climb + shown - before);
        busy = dirty = true;
      }
      for (const s of [squash, sway, pop, wobble]) if (step(s, dt)) busy = dirty = true;
      for (const [k, a] of acts) {
        if (a.swing) a.swing.t += dt;
        if (a.chime !== undefined) {
          if (a.chime <= 0 && a.chime + dt > 0) mark(k, "leaf");
          a.chime += dt;
        }
        if (a.bob !== undefined) a.bob += dt;
        if (a.hop !== undefined) {
          if (a.hop <= 0 && a.hop + dt > 0) sfx("plant.chirp");
          a.hop += dt;
        }
        if (a.roll !== undefined) {
          if (a.roll < 4.5 && a.roll + dt >= 4.5) sfx("plant.yawn", { kind: "wake" });
          a.roll += dt;
        }
        if (a.paper !== undefined) a.paper += dt;
        if (a.dew !== undefined) a.dew += dt;
        if (!over(a)) acts.delete(k);
        busy = dirty = true;
      }
      if (flowerAct !== null) {
        flowerAct += dt;
        if (flowerAct > 1.6) flowerAct = null;
        busy = dirty = true;
      }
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
        const next = climb + (goal - climb) * (1 - Math.exp(-dt * GLIDE));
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
            if (!leaves) wait(IDLE);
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
          if (timer || hushed) wait(IDLE);
          if (calm) return;
          bounces++;
          squash.v += 160;
          sway.v += 40 * (side = -side);
          wakeStage();
        },
        { defer: true },
      ),
    );

    createEffect(
      on(
        () => keys().has("backstage"),
        () => {
          stale = dirty = true;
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

    const blocked = () => layer.inert || (untrack(takeover) !== null && untrack(takeover) !== "collapse");

    const hits = () => [...visible().flatMap((j) => sections.get(j)?.hits ?? []), ...tipHits, ...liveHits];
    const aim = (x: number, y: number): Target | null => {
      const el = document.elementFromPoint(x, y);
      if (!el || el.shadowRoot || el.closest(COVER) || !fit) return null;
      if (Math.abs(x - view.x) <= (POT.rim + 4) * fit && y >= view.y - 2 && y <= view.y + (POT.depth + 4) * fit) return "pot";
      return pick(hits(), view, x, y);
    };
    const act = (k: number, fn: (a: Act) => void) => {
      const a = acts.get(k) ?? {};
      fn(a);
      acts.set(k, a);
      dirty = true;
      wakeStage();
    };
    const sway1 = (k: number, amp: number, delay = 0) => !calm && act(k, (a) => (a.swing = { t: -delay, amp }));
    const hop = (k: number, delay = 0) => act(k, (a) => (a.hop = calm ? 0.0001 : -delay));
    const birdsInView = () => [...new Set(hits().filter((h) => h.part === "bird").map((h) => h.k))];
    const leafHits = () => hits().filter((h) => h.part === "leaf");
    const leafKeys = () => [...new Set(leafHits().map((h) => h.k))].sort((a, b) => a - b);
    const stepOf = (k: number) => (isSeed(k) ? SEED_STEPS[SEEDS.indexOf(k)] : leafStep(k));
    const mark = (k: number, part: Hit["part"]) => {
      const hit = hits().find((h) => h.k === k && h.part === part);
      if (!hit) return;
      const [bx] = toScreen(view, hit.pts[0]);
      const [x, y] = toScreen(view, hit.pts[hit.pts.length - 1]);
      const out = x >= bx ? 1 : -1;
      noteMark(bx + out * Math.max(Math.abs(x - bx), NOTE_CLEAR), y, stepOf(k), out, calm);
    };
    const bob = (k: number, delay = 0) => !calm && act(k, (a) => (a.bob = -delay));
    let greets = 0;
    let timer = 0;
    let hushed = false;
    const wait = (ms: number) => {
      clearTimeout(timer);
      hushed = false;
      timer = invite && greets < GREETS ? window.setTimeout(greet, ms) : 0;
    };
    const greet = () => {
      timer = 0;
      if (!invite) return;
      if (untrack(message)) return void (hushed = true);
      if (entry || away() || blocked()) return wait(RETRY);
      const keys = leafKeys().filter((k) => !leaves || !isSeed(k)).slice(0, 10);
      if (!keys.length) return;
      greets++;
      canvas.dataset.invited = String(keys.length);
      keys.forEach((k, i) => {
        const at = 0.1 + i * 0.14;
        act(k, (a) => (a.chime = -at));
        sway1(k, 0.3 * (i % 2 ? -1 : 1), at);
        bob(k, at);
      });
      wait(AGAIN);
    };
    wait(IDLE);
    onCleanup(() => clearTimeout(timer));
    createEffect(on(message, (m) => !m && hushed && greet(), { defer: true }));
    const cheer = () => {
      sfx("plant.chime");
      if (calm) return;
      pop.v += 220;
      leafKeys().forEach((k, i) => sway1(k, 0.3 * (i % 2 ? -1 : 1), 0.1 + i * 0.07));
      for (const k of birdsInView()) hop(k, 0.2 + Math.random() * 0.3);
    };
    const ear = songEar(PLANT_TUNE, SONG_GAP);
    const note = (k: number, part: Hit["part"]) => {
      const step = stepOf(k);
      sfx("plant.leaf", { value: step });
      mark(k, part);
      bob(k);
      if (invite) localStorage.setItem(TAPPED, "1");
      invite = false;
      wait(0);
      if (ear(degree(step), performance.now() / 1000)) {
        onPlantSongPlayed();
        cheer();
      }
    };
    const press = (hit: Target, x: number, y: number) => {
      side = -side;
      if (hit === "pot") {
        sfx("plant.pot");
        if (!calm) {
          wobble.v += 2.4 * side;
          sway.v += 70 * side;
        }
      } else if (hit.part === "stem") {
        sfx("plant.rustle");
        if (!calm) {
          sway.v += 300 * side;
          squash.v += 90;
        }
        for (const h of leafHits()) {
          const [hx, hy] = center(view, h);
          const d = Math.hypot(hx - x, hy - y);
          if (d < 260) sway1(h.k, (0.12 + Math.random() * 0.12) * (Math.random() < 0.5 ? -1 : 1), d / 900);
        }
        for (const k of birdsInView()) hop(k, 0.05 + Math.random() * 0.25);
      } else if (hit.part === "bird") hop(hit.k);
      else if (hit.part === "flower") {
        sfx("plant.chime");
        flowerAct = calm ? null : 0;
        wakeStage();
      } else if (hit.part === "branch") {
        sway1(hit.k, 0.3 * side);
        if (leaf(hit.k).bird) hop(hit.k, 0.08);
        note(hit.k, "branch");
      } else if (isSeed(hit.k)) {
        note(hit.k, "leaf");
        sway1(hit.k, 0.35 * side);
      } else {
        note(hit.k, "leaf");
        const spec = leaf(hit.k);
        const a = acts.get(hit.k);
        const [mx, my] = center(view, hit);
        if (spec.special === "dew" && a?.dew === undefined) {
          dewdrop(mx, my, calm, () => sfx("plant.plip"));
          act(hit.k, (x) => (x.dew = 0));
          sway1(hit.k, 0.15 * side);
        } else if (spec.special === "paper" && a?.paper === undefined) {
          sfx("plant.fold");
          paperPlane(mx, my, spec.tone, calm);
          act(hit.k, (x) => (x.paper = 0));
        } else if (spec.special === "sleepy" && !calm) {
          if (a?.roll === undefined) {
            sfx("plant.yawn");
            act(hit.k, (x) => (x.roll = 0));
          } else if (a.roll > 0.5 && a.roll < 4.5) act(hit.k, (x) => (x.roll = 4.5 - 1e-6));
        } else sway1(hit.k, 0.35 * side);
      }
    };

    if (import.meta.env.DEV)
      window.__plant = {
        point: (part: Hit["part"] | "pot", k?: number) => {
          if (entry) return null;
          if (part === "pot") return [view.x, view.y + (POT.depth * fit) / 2];
          for (const h of hits()) {
            if (h.part !== part || (k !== undefined && h.k !== k)) continue;
            for (const p of h.pts) {
              const [x, y] = toScreen(view, p);
              const at = aim(x, y);
              if (at !== "pot" && at?.part === part && at.k === h.k) return [x, y];
            }
          }
          return null;
        },
        bounces: () => bounces,
        stem: () => hits().filter((h) => h.part === "stem").flatMap((h) => h.pts.map((p) => toScreen(view, p))),
      };

    let down: { id: number; x: number; y: number; hit: Target } | null = null;
    let eating = false;
    let until = 0;
    let hovered: number | null = null;
    const eat = (e: Event) => {
      e.stopImmediatePropagation();
      e.stopPropagation();
    };
    const onDown = (e: PointerEvent) => {
      eating = false;
      if (e.button > 0 || entry || blocked()) return;
      const hit = aim(e.clientX, e.clientY);
      if (!hit) return;
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, hit };
      eating = true;
      eat(e);
    };
    let pointing = false;
    const pointAt = (on: boolean) => {
      if (on === pointing) return;
      pointing = on;
      const html = document.documentElement.style;
      if (on) html.cursor = "pointer";
      else if (html.cursor === "pointer") html.cursor = "";
    };
    const onMove = (e: PointerEvent) => {
      if (down?.id === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) down = null;
      if (e.pointerType !== "mouse" || e.buttons) return;
      if (entry || blocked()) return pointAt(false);
      const hit = aim(e.clientX, e.clientY);
      pointAt(hit !== null);
      const k = hit && hit !== "pot" && hit.part === "leaf" ? hit.k : null;
      if (k !== null && k !== hovered && !acts.get(k)?.swing) sway1(k, 0.1 * (side = -side));
      hovered = k;
    };
    const onUp = (e: PointerEvent) => {
      if (!eating) return;
      eat(e);
      until = performance.now() + 600;
      if (down?.id === e.pointerId) press(down.hit, down.x, down.y);
      down = null;
    };
    const onSwallow = (e: Event) => {
      if (!eating) return;
      if (e.type === "mousedown") e.preventDefault();
      if (e.type === "click") {
        eating = false;
        if (performance.now() > until) return;
      }
      eat(e);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || blocked() || scrollable(e, e.deltaY)) return;
      glide = 0;
      const to = Math.min(most(), Math.max(0, (goal ?? climb) - e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vh : 1)));
      if (calm) return setClimb(to);
      goal = to;
      wakeStage();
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
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    for (const type of ["mousedown", "mouseup", "click"]) window.addEventListener(type, onSwallow, true);
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("touchcancel", onTouchEnd);
    window.addEventListener("resize", onResize);
    document.addEventListener("animationend", onCardMove);
    document.addEventListener("transitionend", onCardMove);

    onCleanup(() => {
      document.removeEventListener("animationend", onCardMove);
      document.removeEventListener("transitionend", onCardMove);
      cardWatch.disconnect();
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      for (const type of ["mousedown", "mouseup", "click"]) window.removeEventListener(type, onSwallow, true);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("resize", onResize);
      climb = 0;
      applyClimb();
      pointAt(false);
      setPlantPerches([]);
      setPlantRoom(null);
      clearFx();
      gl.destroy();
    });
  });

  return (
    <Portal>
      <div ref={layer} aria-hidden="true" data-flat-follow class="fixed right-0 bottom-0 z-[552] pointer-events-none print:hidden">
        <canvas ref={canvas} data-testid="plant" class="block w-full h-full" />
        <div ref={safe} class="absolute invisible" style={{ height: "env(safe-area-inset-bottom)" }} />
      </div>
    </Portal>
  );
}
