import { createSignal, onCleanup, onMount, Show } from "solid-js";
import { acquireStage, joinStage, releaseStage, wakeStage } from "../../engine/physics2d/loop";
import { LAYERS } from "../../engine/physics2d/layers";
import type { Handle, Stage } from "../../engine/physics2d/stage";
import { palette } from "../../palette";
import { pocket } from "../../pocket";
import { snapshot } from "../../pocket/live";
import { moonFree } from "./moonFree";
import { play } from "../../engine/sound";
import { partyModeActive } from "../../utils/state";

export const BELL = "service-bell";
const OWNER = "card-bell";
export const LOOSE_AFTER = 3;
const HIT = 90;
const LOW = 0.06;
const LOOSE_MASK = LAYERS.wall | LAYERS.planet | LAYERS.piece;

pocket.register({
  items: [{ id: BELL, name: "Service Bell", blurb: "It was hiding behind the card the whole time. Ring for the moon.", model: { shape: "orb", color: "#ffcf3f", accent: "#fff5dc" } }],
});

export function bellSpot(card: { left: number; top: number; width: number; height: number }) {
  const size = Math.min(96, Math.max(44, Math.min(card.width, card.height) * 0.2));
  const x = Math.min(card.left + card.width * 0.72, card.left + card.width - size * 1.2);
  const y = Math.min(Math.max(card.top + card.height * 0.5, card.top + size * 1.2), card.top + card.height - size * 1.2);
  return { x: Math.round(x), y: Math.round(y), size: Math.round(size) };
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
  let el!: HTMLDivElement;
  const [spot, setSpot] = createSignal<ReturnType<typeof bellSpot> | null>(null);
  const [hits, setHits] = createSignal(0);
  const [loose, setLoose] = createSignal(false);
  const [ding, setDing] = createSignal(0);
  let body: Handle | null = null;
  let held = false;
  let pose = { x: 0, y: 0, a: 0 };

  const card = () => document.querySelector<HTMLElement>('[data-testid="blurb"]');
  const measure = () => {
    const c = card();
    if (!c || loose()) return;
    const r = c.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const next = bellSpot(r);
    const was = spot();
    if (!was || was.x !== next.x || was.y !== next.y || was.size !== next.size) setSpot(next);
  };

  const taken = () => snapshot().found.includes(BELL);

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

  const free = (stage: Stage) => {
    if (!body) return;
    const { Body } = stage.matter;
    Body.setStatic(body.body, false);
    stage.matter.Sleeping.set(body.body, false);
    body.gravityScale = 1;
    body.body.collisionFilter.mask = LOOSE_MASK | LAYERS.moon;
    Body.setVelocity(body.body, { x: (Math.random() - 0.5) * 3, y: 1 });
    Body.setAngularVelocity(body.body, (Math.random() - 0.5) * 0.2);
  };

  const join = (stage: Stage) => {
    const { Bodies, Body } = stage.matter;
    const make = () => {
      const s = spot();
      if (!s || taken()) return;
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
    });
    const offFrame = stage.onFrame(() => {
      place();
      return !!body && loose() && !body.body.isSleeping;
    });
    const offHit = stage.onCollide(OWNER, (c) => {
      if (c.other.layer !== "moon" || c.speed < HIT) return;
      ring(c.speed / 1500);
      setDing((n) => n + 1);
      if (loose()) return;
      const n = hits() + 1;
      setHits(n);
      if (n < LOOSE_AFTER) return;
      setLoose(true);
      held = true;
      void acquireStage(OWNER);
      free(stage);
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
      if (!loose() && !taken()) raf = requestAnimationFrame(watch);
    };
    watch();
    const leave = joinStage(join);
    onCleanup(() => {
      cancelAnimationFrame(raf);
      leave();
      if (held) releaseStage(OWNER);
    });
  });

  const collect = () => {
    if (!loose()) return;
    ring(1);
    pocket.give(BELL);
    if (held) releaseStage(OWNER);
    held = false;
  };

  return (
    <Show when={!snapshot().found.includes(BELL) && spot()}>
      {(s) => (
        <div
          ref={el}
          data-testid="card-bell"
          data-hits={hits()}
          data-loose={loose() ? "" : undefined}
          data-dings={ding()}
          aria-hidden={loose() ? undefined : "true"}
          role={loose() ? "button" : undefined}
          aria-label={loose() ? "A bell" : undefined}
          onClick={collect}
          class="fixed z-[590]"
          classList={{ "pointer-events-none": !loose(), "cursor-pointer": loose(), invisible: !loose() && partyModeActive() }}
          style={{ left: `${s().x - s().size / 2}px`, top: `${s().y - s().size / 2}px`, width: `${s().size}px`, height: `${s().size}px` }}
        >
          <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible" classList={{ "animate-bell": ding() > 0 }} style={{ "animation-name": ding() % 2 ? "bellA" : "bellB" }}>
            <path d="M50 14 L54 24 L46 24 Z" fill={palette.gold} stroke={palette.ink} stroke-width="5" stroke-linejoin="round" />
            <path d="M14 70 L18 52 L30 36 L50 28 L70 36 L82 52 L86 70 Z" fill={palette.gold} stroke={palette.ink} stroke-width="6" stroke-linejoin="round" />
            <path d="M30 44 L44 36 L40 56 L26 60 Z" fill={palette["moonlit-hi"]} opacity="0.75" />
            <path d="M6 70 L94 70 L90 84 L10 84 Z" fill={palette.dusk} stroke={palette.ink} stroke-width="6" stroke-linejoin="round" />
          </svg>
        </div>
      )}
    </Show>
  );
}
