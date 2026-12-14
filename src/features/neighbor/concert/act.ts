import { createSignal } from "solid-js";
import { Vector3 } from "three";
import { sharedAudio } from "../../../engine/audio";
import { pocket } from "../../../pocket";
import { countHighFive } from "../../../secrets/spots/highfives";
import { playNotes, type Playing } from "../../jukebox/notes";
import type { Line } from "../dialogue";
import type { Act, FarHouse } from "../far/stage";
import { LETTERS } from "../ids";
import { deliver } from "../index";
import { POND } from "../house/layout";
import { mittensOn } from "../live";
import { mountHud, type ConcertHud } from "./Hud";
import { AFTER, AGAIN, ARRIVE, FIRST_CLAP, GREET, HUNG, MITTENS_OFF, MITTENS_ON } from "./lines";
import { buildProps, type Show } from "./props";
import { createRhythm } from "./rhythm";
import { BAR, BEAT, pieceNotes, SECTIONS, SOFT, type Hit } from "./score";
import { clapHit, clapMiss, hisClap } from "./sound";

export type Phase = "wait" | "greet" | "mittens" | "play" | "finale" | "after";

export interface ConcertState {
  phase: Phase;
  section: number;
  take: number;
  hits: number;
  need: number;
  bloom: number;
  total: number;
  misses: number;
  next: number | null;
  photo: boolean;
  earmuffs: boolean;
  his: number;
  cheering: boolean;
  stage: [number, number, number];
  photoAt: [number, number, number];
  neighborAt: [number, number, number];
  lamp: [number, number, number];
}

declare global {
  interface Window {
    __concert?: { state(): ConcertState; begin(): void; skip(section: number): void };
  }
}

const LOOK = 0.12;
const HIS_CLAPS = [1.2, 1.75, 2.25, 2.7, 3.1, 3.45];

const clock = () => performance.now() / 1000;
const latency = () => {
  const c = sharedAudio();
  return c ? c.baseLatency + (c.outputLatency || 0) : 0;
};

export function* concertAct(house: FarHouse): Generator<unknown, Act | null> {
  if (!pocket.found(LETTERS.invite)) return null;
  const { cues, neighbor, stage, ctx } = house;
  const { wall } = house;
  const props = buildProps(stage, wall, neighbor.group.position, house.world);
  house.scene.add(props.group);
  yield;

  const rhythm = createRhythm(SECTIONS);
  const [playing, setPlaying] = createSignal(false);
  const [cheering, setCheering] = createSignal(false);
  let phase: Phase = pocket.found(LETTERS.thanks) ? "after" : "wait";
  let hud: ConcertHud | null = null;
  const timers = new Set<number>();
  const sent = new Map<number, Set<number>>();
  let lastClock = 0;
  let flash = 0;
  let his = 0;
  let hisAt = -10;
  let finaleAt = -1;
  let afterTalks = 0;
  let agains = 0;
  let greets = 0;
  let loop: { out: GainNode; playing: Playing; timer: number } | null = null;
  const feet = new Vector3();
  const seen = new Vector3();
  let turn: { from: [number, number]; to: [number, number]; t: number } | null = null;

  const later = (ms: number, fn: () => void) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };
  const quiet = () => {
    for (const id of timers) clearTimeout(id);
    timers.clear();
    sent.clear();
  };

  const rest = () => {
    for (const arm of neighbor.arms) arm.rotation.set(0, 0, 0);
    neighbor.head.rotation.set(0, 0, 0);
    neighbor.body.position.y = 0;
    for (const c of neighbor.cup) c.visible = true;
    neighbor.hold(false);
  };
  const settle = () => {
    house.listen(false);
    neighbor.earmuffs.visible = false;
    props.hung = true;
  };
  if (phase === "after") settle();

  const fire = (h: Hit) => {
    if (h.voice === "chime") cues.chime(h.note, h.gain);
    else if (h.voice === "drip") cues.drip();
    else if (h.voice === "rattle") cues.rattle();
    else if (h.voice === "shh") cues.shh();
  };

  const pump = (now: number) => {
    for (const seg of rhythm.segments()) {
      let done = sent.get(seg.start);
      if (!done) sent.set(seg.start, (done = new Set()));
      const mine = done;
      SECTIONS[seg.index].band.forEach((h, i) => {
        const at = seg.start + h.t;
        if (mine.has(i) || at > now + LOOK) return;
        mine.add(i);
        if (at >= now - 0.03) later(Math.max(0, at - now) * 1000, () => fire(h));
      });
    }
  };

  const nextClap = (heard: number) => {
    let best: number | null = null;
    for (const seg of rhythm.segments()) for (const c of rhythm.clapsOf(seg)) if (c >= heard - 0.04 && (best === null || c < best)) best = c;
    return best;
  };

  const show = (now: number): Show => {
    if (phase !== "play") return { pulse: 0.3 + 0.3 * Math.sin(now * 1.4), cue: 0, bloom: phase === "after" || phase === "finale" ? 1 : rhythm.bloom, flash };
    const heard = now - latency();
    const seg = rhythm.segments()[0];
    const local = heard - seg.start;
    const frac = local / BEAT - Math.floor(local / BEAT);
    const c = nextClap(heard);
    const ahead = c === null ? Infinity : c - heard;
    return { pulse: local < 0 ? 0 : Math.exp(-frac * 5), cue: ahead < BEAT ? 1 - Math.max(0, ahead) / BEAT : 0, bloom: rhythm.bloom, flash };
  };

  const face = (target: Vector3, dt: number) => {
    const g = neighbor.group;
    const want = Math.atan2(target.x - g.position.x, target.z - g.position.z);
    let d = want - g.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    g.rotation.y += d * (1 - Math.exp(-dt * 4));
  };

  const conduct = (now: number, s: Show, dt: number) => {
    face(house.player.feet, dt);
    const heard = now - latency();
    const local = heard - rhythm.segments()[0].start;
    const inBar = Math.max(0, local % BAR) / BEAT;
    const sway = [0, -0.28, 0.28, 0][Math.floor(inBar) % 4];
    const [left, right] = neighbor.arms;
    right.rotation.x = -(0.75 + 0.6 * (1 - s.pulse));
    right.rotation.z += (sway - right.rotation.z) * (1 - Math.exp(-dt * 10));
    left.rotation.x = -(0.25 + 1.15 * s.cue);
    left.rotation.z = 0.25 * s.cue * Math.sign(left.position.x);
    neighbor.head.rotation.x = 0.16 * s.pulse;
    neighbor.body.position.y = 0.015 * s.pulse;
  };

  const applaud = (now: number, dt: number) => {
    const t = now - finaleAt;
    if (t > 4.6 && t < 6.4) {
      face(wall.position, dt);
      const up = Math.sin(Math.min(1, (t - 4.6) / 1.2) * Math.PI);
      for (const arm of neighbor.arms) arm.rotation.set(-0.6 - 1.6 * up, 0, 0);
      return;
    }
    face(house.player.feet, dt);
    const shut = Math.exp(-(now - hisAt) * 11);
    neighbor.arms.forEach((arm) => {
      const inward = -Math.sign(arm.position.x);
      arm.rotation.set(-1.25, 0, inward * (0.55 - 0.45 * shut) * (his ? 1 : 0.6));
    });
    neighbor.body.position.y = 0.02 * shut;
  };

  const softStart = () => {
    const c = sharedAudio();
    if (!c || loop) return;
    const out = c.createGain();
    out.gain.value = SOFT;
    out.connect(c.destination);
    const run = () => playNotes(out, pieceNotes(undefined, false));
    const mine = { out, playing: run(), timer: 0 };
    mine.timer = window.setInterval(() => {
      if (mine.playing.left() <= 0) mine.playing = run();
    }, 500);
    loop = mine;
  };
  const softStop = () => {
    if (!loop) return;
    const { out, playing: p, timer } = loop;
    loop = null;
    clearInterval(timer);
    p.stop();
    out.gain.setTargetAtTime(0, out.context.currentTime, 0.1);
    window.setTimeout(() => out.disconnect(), 600);
  };

  const lampShown = () => {
    seen.copy(props.lamp).project(ctx.camera);
    return seen.z < 1 && Math.abs(seen.x) < 0.85 && Math.abs(seen.y) < 0.85;
  };
  const faceLamp = () => {
    if (lampShown()) return;
    const eye = house.player.eye(1);
    const d = props.lamp.clone().sub(eye).normalize().add(neighbor.head.getWorldPosition(new Vector3()).sub(eye).normalize());
    turn = { from: [ctx.look.yaw, ctx.look.pitch], to: [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))], t: ctx.reduced ? 1 : 0 };
  };
  const turning = (dt: number) => {
    if (!turn) return;
    turn.t = Math.min(1, turn.t + dt / 0.7);
    const k = turn.t * turn.t * (3 - 2 * turn.t);
    const [y0, p0] = turn.from;
    const [y1, p1] = turn.to;
    ctx.look.set(y0 + Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0)) * k, p0 + (p1 - p0) * k);
    if (turn.t >= 1) turn = null;
  };

  const begin = () => {
    phase = "play";
    faceLamp();
    quiet();
    neighbor.hold(true);
    for (const c of neighbor.cup) c.visible = false;
    neighbor.earmuffs.visible = false;
    house.listen(false);
    rhythm.start(clock() + 0.6);
    lastClock = clock();
    agains = 0;
    setPlaying(true);
  };

  const thank = () => {
    if (!pocket.found(LETTERS.thanks)) deliver("thanks");
  };

  const toAfter = () => {
    phase = "after";
    setCheering(false);
    rest();
    settle();
    softStart();
  };

  const finale = () => {
    phase = "finale";
    finaleAt = house.time();
    setPlaying(false);
    setCheering(true);
    for (const at of HIS_CLAPS)
      later(at * 1000, () => {
        his++;
        hisAt = house.time();
        hisClap();
      });
    later(1500, () => house.say(FIRST_CLAP));
    later(5200, () => {
      props.hang(house.time());
      cues.chime(5, 0.03);
    });
    later(6200, () => house.say(HUNG));
    later(8200, thank);
    later(9800, toAfter);
  };

  const greet = (lines: Line[]) => {
    phase = "greet";
    const mine = ++greets;
    house.say(lines, () => mine === greets && phase === "greet" && begin());
  };
  const arrive = () => {
    if (!mittensOn()) return greet(GREET);
    phase = "mittens";
    house.say(MITTENS_ON);
  };

  const clap = (stamp: number) => {
    if (phase !== "play") return;
    const j = rhythm.tap(stamp / 1000 - latency());
    countHighFive(performance.now());
    hud?.pressed();
    if (j.kind === "hit") {
      clapHit();
      flash = 1;
      props.pop();
      const a = rhythm.total * 2.4;
      house.ripple(POND.x + Math.cos(a) * POND.radius * 0.5, POND.z + Math.sin(a) * POND.radius * 0.5, j.perfect ? 0.03 : 0.018);
    } else clapMiss();
  };

  const onPointer = (e: PointerEvent) => {
    if (phase !== "play" || e.button > 0) return;
    const t = e.target;
    if (t !== ctx.renderer.domElement && t !== document.pointerLockElement) return;
    if (e.pointerType === "touch" && ctx.touch.claim(e)) return;
    clap(e.timeStamp);
  };
  const onKey = (e: KeyboardEvent) => {
    if (phase !== "play" || (e.code !== "Space" && e.code !== "Enter") || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest("input,textarea,[role=dialog],[data-concert-clap]"))) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) clap(e.timeStamp);
  };

  const status = () => {
    const d = house.hud()?.dataset;
    if (!d) return;
    d.concert = phase;
    d.concertSection = String(rhythm.section);
    d.concertBloom = rhythm.bloom.toFixed(2);
    d.concertHits = String(rhythm.total);
  };

  const step = (dt: number) => {
    const now = clock();
    if (phase === "play") {
      if (now - lastClock > 0.4) {
        quiet();
        rhythm.restart(now + BEAT);
      }
      lastClock = now;
      for (const e of rhythm.step(now)) {
        if (e.kind === "end") {
          finale();
          break;
        }
        for (const k of sent.keys()) if (k < e.at) sent.delete(k);
        if (e.take > 0 && !house.talking()) house.say(AGAIN[agains++ % AGAIN.length]);
      }
      if (phase === "play") pump(now);
    }
    flash *= Math.exp(-dt * 6);
    const s = show(now);
    if (phase === "play") {
      turning(dt);
      conduct(now, s, dt);
    } else if (phase === "finale") applaud(house.time(), dt);
    props.frame(house.time(), dt, s, ctx.reduced);
    hud?.cue(s.cue);
  };

  const state = (): ConcertState => {
    const c = phase === "play" ? nextClap(clock() - latency()) : null;
    return {
      phase,
      section: rhythm.section,
      take: rhythm.take,
      hits: rhythm.hits,
      need: rhythm.need,
      bloom: rhythm.bloom,
      total: rhythm.total,
      misses: rhythm.misses,
      next: c === null ? null : (c + latency()) * 1000,
      photo: props.hung,
      earmuffs: neighbor.earmuffs.visible,
      his,
      cheering: cheering(),
      stage: stage.position.toArray() as [number, number, number],
      photoAt: wall.position.toArray() as [number, number, number],
      neighborAt: neighbor.head.getWorldPosition(new Vector3()).toArray() as [number, number, number],
      lamp: props.lamp.clone().project(ctx.camera).toArray() as [number, number, number],
    };
  };
  const probe: NonNullable<Window["__concert"]> = {
    state,
    begin,
    skip(section) {
      quiet();
      rhythm.skipTo(section, clock() + 0.3);
    },
  };

  let inside = false;
  let hudRoot: HTMLElement | null = null;
  const mount = () => {
    const root = inside ? house.hud() : null;
    if (root === hudRoot) return;
    hud?.dispose();
    hudRoot = root;
    hud = root ? mountHud(root, { playing, cheering, clap }) : null;
  };

  const stop = () => {
    window.removeEventListener("pointerdown", onPointer, true);
    window.removeEventListener("keydown", onKey, true);
    inside = false;
    mount();
    softStop();
  };

  yield;
  return {
    enter() {
      inside = true;
      mount();
      window.addEventListener("pointerdown", onPointer, true);
      window.addEventListener("keydown", onKey, true);
      if (phase === "after") softStart();
      if (import.meta.env.DEV) window.__concert = probe;
    },
    attach: mount,
    frame(dt) {
      if (phase === "wait") {
        feet.copy(house.player.feet);
        if (Math.hypot(feet.x - stage.position.x, feet.z - stage.position.z) < stage.radius * 0.6 && feet.y > 0.08) arrive();
      }
      if (phase === "mittens" && !mittensOn() && !house.talking()) greet([...MITTENS_OFF, ...GREET]);
      if (phase === "greet" && !house.talking()) {
        greets++;
        phase = "wait";
      }
      if (phase === "after" && !loop) softStart();
      step(dt);
      status();
    },
    idle(dt) {
      props.frame(house.time(), dt, show(clock()), ctx.reduced);
    },
    leave() {
      if (phase === "play" || phase === "greet" || phase === "mittens") {
        quiet();
        turn = null;
        setPlaying(false);
        rest();
        house.listen(true);
        phase = "wait";
      }
      if (phase === "finale") {
        quiet();
        props.hang(house.time());
        thank();
        toAfter();
      }
      stop();
      if (import.meta.env.DEV && window.__concert === probe) delete window.__concert;
    },
    greet() {
      if (phase === "wait") house.say(ARRIVE);
      else if (phase === "after") house.say(AFTER[afterTalks++ % AFTER.length]);
      return true;
    },
    talk() {
      if (house.talking()) return false;
      if (phase === "wait") arrive();
      else if (phase === "mittens") house.say(MITTENS_ON);
      else if (phase === "after") house.say(AFTER[afterTalks++ % AFTER.length]);
      return true;
    },
    intercept() {
      return phase === "play";
    },
    dispose() {
      quiet();
      stop();
      props.dispose();
      if (import.meta.env.DEV && window.__concert === probe) delete window.__concert;
    },
  };
}
