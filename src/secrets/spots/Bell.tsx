import { createEffect, createSignal, onCleanup, onMount, Show } from "solid-js";
import { acquireStage, joinStage, releaseStage, wakeStage } from "../../engine/physics2d/loop";
import { LAYERS } from "../../engine/physics2d/layers";
import type { Handle, Stage } from "../../engine/physics2d/stage";
import { pocket } from "../../pocket";
import { nudge, pouchEl, reducedMotion, snapshot } from "../../pocket/live";
import { moonFree } from "./moonFree";
import { play } from "../../engine/sound";
import { partyModeActive } from "../../utils/state";
import type { BellView } from "./bellView";

export const BELL = "service-bell";
const OWNER = "card-bell";
const HIT = 90;
const LAND = 220;
const FLIGHT_MS = 700;
const LOW = 0.06;
const LOOSE_MASK = LAYERS.wall | LAYERS.planet | LAYERS.piece;

pocket.register({
  items: [{ id: BELL, name: "Service Bell", blurb: "It was hiding behind the card the whole time. Ring for the moon.", model: BELL }],
  holds: [BELL],
});

export function bellSpot(card: { left: number; top: number; width: number; height: number }) {
  const size = Math.min(96, Math.max(44, Math.min(card.width, card.height) * 0.2));
  const x = Math.min(card.left + card.width * 0.72, card.left + card.width - size * 1.2);
  const y = Math.min(Math.max(card.top + card.height * 0.5, card.top + size * 1.2), card.top + card.height - size * 1.2);
  return { x: Math.round(x), y: Math.round(y), size: Math.round(size) };
}

export function knock(bell: { x: number; y: number }, from: { x: number; y: number }, speed: number) {
  const dx = bell.x - from.x;
  const dy = bell.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const push = Math.min(9, Math.max(2.5, (speed / 60) * 0.3));
  return { x: (dx / len) * push, y: Math.min(-3.5, (dy / len) * push - 4), spin: Math.sign(dx || 1) * Math.min(0.14, 0.04 + push * 0.012) };
}

export const BELL_PARTIALS = [1, 2.76, 5.4, 8.93];

export const ring = (strength: number) =>
  play("card.bell", (ctx, dest, t) => {
    const out = ctx.createGain();
    out.gain.value = 0.08 * Math.min(1, 0.35 + strength);
    out.connect(dest);
    BELL_PARTIALS.forEach((k, i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.frequency.value = 1240 * k;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(1 / (i + 1), t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.6 / (i + 1));
      osc.connect(env).connect(out);
      osc.start(t);
      osc.stop(t + 1.7);
    });
    return t + 1.7;
  });

export default function Bell() {
  let el: HTMLDivElement | undefined;
  const [spot, setSpot] = createSignal<ReturnType<typeof bellSpot> | null>(null);
  const [loose, setLoose] = createSignal(pocket.dropped(BELL));
  const [flying, setFlying] = createSignal(false);
  const [ding, setDing] = createSignal(0);
  const [view, setView] = createSignal<BellView>();
  let body: Handle | null = null;
  let held = false;
  let loading = false;
  let gone = false;
  let fallen = loose();
  const [waiting, setWaiting] = createSignal(fallen);
  let lastRing = 0;
  let was = { x: 0, y: 0 };
  let pose = { x: 0, y: 0, a: 0 };

  const card = () => document.querySelector<HTMLElement>('[data-testid="blurb"]');
  const measure = () => {
    const c = card();
    if (!c || (loose() && !fallen)) return;
    const r = c.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const next = bellSpot(r);
    const was = spot();
    if (!was || was.x !== next.x || was.y !== next.y || was.size !== next.size) setSpot(next);
  };

  const taken = () => snapshot().found.includes(BELL);

  let asked = 0;
  const show = () => {
    const s = spot();
    if (loading || !el || !s) return;
    loading = true;
    const host = el;
    const ask = ++asked;
    void import("./bellView").then((m) => {
      if (gone || ask !== asked) return;
      setView(m.createBellView(host, s.size, reducedMotion()));
    });
  };
  const hide = () => {
    if (!loading) return;
    loading = false;
    asked++;
    view()?.dispose();
    setView(undefined);
  };

  createEffect(() => {
    const s = spot();
    if (s) view()?.resize(s.size);
  });

  const chime = (strength: number, side: number) => {
    ring(strength);
    view()?.ring(strength, side);
    setDing((n) => n + 1);
  };

  const place = () => {
    const s = spot();
    if (!s || !body || !el) return;
    if (!loose()) {
      body.body.collisionFilter.mask = moonFree() ? LAYERS.moon : 0;
      pose = { x: s.x, y: s.y, a: 0 };
      return;
    }
    body.body.collisionFilter.mask = LOOSE_MASK | (moonFree() ? LAYERS.moon : 0);
    pose = { x: body.body.position.x, y: body.body.position.y - s.size * LOW, a: body.body.angle };
    el.style.transform = `translate3d(${(pose.x - s.x).toFixed(2)}px, ${(pose.y - s.y).toFixed(2)}px, 0) rotate(${pose.a.toFixed(3)}rad)`;
  };

  const free = (stage: Stage, from?: { x: number; y: number; speed: number }) => {
    if (!body) return;
    const { Body } = stage.matter;
    Body.setStatic(body.body, false);
    stage.matter.Sleeping.set(body.body, false);
    body.gravityScale = 1;
    body.body.collisionFilter.mask = LOOSE_MASK | LAYERS.moon;
    was = { x: body.body.velocity.x, y: body.body.velocity.y };
    if (!from) return;
    const k = knock(body.body.position, from, from.speed);
    Body.setVelocity(body.body, { x: k.x, y: k.y });
    was = { x: k.x, y: k.y };
    Body.setAngularVelocity(body.body, k.spin);
    view()?.spin(k.spin * 40);
  };

  const fly = () => {
    const target = pouchEl();
    const s = spot();
    if (gone || !el || !s) return;
    if (!target?.isConnected) return void requestAnimationFrame(fly);
    const node = el;
    const from = { x: pose.x - s.x, y: pose.y - s.y };
    const turn = pose.a;
    view()?.spin(14);
    const done = () => {
      if (gone) return;
      nudge(BELL);
      view()?.dispose();
      setView(undefined);
      setFlying(false);
    };
    if (reducedMotion()) return done();
    const began = performance.now();
    const frame = (now: number) => {
      if (gone) return;
      const t = Math.min(1, (now - began) / FLIGHT_MS);
      const e = t * t * (3 - 2 * t);
      const to = target.getBoundingClientRect();
      const end = { x: to.left + to.width / 2 - s.x, y: to.top + to.height / 2 - s.y };
      const mid = { x: (from.x + end.x) / 2, y: Math.min(from.y, end.y) - Math.max(60, s.size) * 2 };
      const u = 1 - e;
      const x = u * u * from.x + 2 * u * e * mid.x + e * e * end.x;
      const y = u * u * from.y + 2 * u * e * mid.y + e * e * end.y;
      const scale = e < 0.45 ? 1 + (e / 0.45) * 0.15 : 1.15 - ((e - 0.45) / 0.55) * 0.85;
      node.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${(turn * u).toFixed(3)}rad) scale(${scale.toFixed(3)})`;
      if (t < 1) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  };

  const collect = () => {
    if (!loose() || flying() || taken()) return;
    setFlying(true);
    ring(1);
    pocket.give(BELL);
    if (held) releaseStage(OWNER);
    held = false;
    fly();
  };

  const join = (stage: Stage) => {
    const { Bodies, Body } = stage.matter;
    const make = () => {
      const s = spot();
      if (!s || taken()) return;
      if (fallen) {
        if (card()?.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations !== Infinity)) return;
        fallen = false;
        pose = { x: s.x, y: window.innerHeight - s.size * (0.34 + LOW), a: 0 };
        setWaiting(false);
      }
      const at = loose() ? pose : s;
      const b = Bodies.rectangle(at.x, at.y + s.size * LOW, s.size * 0.9, s.size * 0.68, { chamfer: { radius: s.size * 0.18 }, restitution: 0.35, friction: 0.6, density: 0.002 });
      Body.setStatic(b, true);
      body = stage.add(b, { owner: OWNER, layer: "card", collides: [], gravityScale: 0 });
      if (loose()) free(stage);
    };
    const drop = () => {
      if (body) stage.remove(body);
      body = null;
    };
    const offStep = stage.onStep(() => {
      if (taken()) return drop();
      if (!body) make();
      if (body && !loose() && spot()) Body.setPosition(body.body, { x: spot()!.x, y: spot()!.y + spot()!.size * LOW });
      if (!body || !loose()) return;
      const v = body.body.velocity;
      const jolt = Math.hypot(v.x - was.x, v.y - was.y) * 60;
      const side = Math.sign(v.x - was.x);
      was = { x: v.x, y: v.y };
      const now = performance.now();
      if (jolt > LAND && now - lastRing > 90) {
        lastRing = now;
        chime(jolt / 2600, side);
      }
    });
    const offFrame = stage.onFrame(() => {
      place();
      return !!body && loose() && !body.body.isSleeping;
    });
    const offHit = stage.onCollide(OWNER, (c) => {
      if (loose() || c.other.layer !== "moon" || c.speed < HIT) return;
      chime(c.speed / 1500, Math.sign(c.self.body.position.x - c.other.body.position.x));
      setLoose(true);
      pocket.drop(BELL);
      show();
      held = true;
      void acquireStage(OWNER);
      free(stage, { x: c.other.body.position.x, y: c.other.body.position.y, speed: c.speed });
      wakeStage();
    });
    return () => {
      offStep();
      offFrame();
      offHit();
      drop();
    };
  };

  onMount(() => {
    let raf = 0;
    const watch = () => {
      if (!partyModeActive()) measure();
      if (loose() || moonFree() || card()?.style.visibility === "hidden") show();
      else hide();
      if ((!loose() || fallen) && !taken()) raf = requestAnimationFrame(watch);
    };
    watch();
    if (loose() && !taken()) {
      held = true;
      void acquireStage(OWNER);
    }
    const leave = joinStage(join);
    onCleanup(() => {
      gone = true;
      cancelAnimationFrame(raf);
      leave();
      view()?.dispose();
      if (held) releaseStage(OWNER);
    });
  });

  return (
    <Show when={(!taken() || flying()) && spot()}>
      {(s) => (
        <div
          ref={el}
          data-testid="card-bell"
          data-loose={loose() ? "" : undefined}
          data-flying={flying() ? "" : undefined}
          data-dings={ding()}
          data-model={view() ? "3d" : undefined}
          aria-hidden={loose() ? undefined : "true"}
          role={loose() ? "button" : undefined}
          aria-label={loose() ? "A bell" : undefined}
          onClick={collect}
          class="fixed"
          classList={{ "z-[590]": !loose(), "z-[610]": loose() && !flying(), "z-[2450]": flying(), "pointer-events-none": !loose() || flying(), "cursor-pointer": loose() && !flying(), invisible: (!loose() && partyModeActive()) || waiting() }}
          style={{ left: `${s().x - s().size / 2}px`, top: `${s().y - s().size / 2}px`, width: `${s().size}px`, height: `${s().size}px` }}
        />
      )}
    </Show>
  );
}
