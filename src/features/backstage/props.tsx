import { createEffect, createSignal, For, Index, on, onCleanup, onMount, type Component, type JSX } from "solid-js";
import { edgeOpen } from "../../secrets/keys";
import { release } from "../../pocket/locks";
import FlatLock, { type FlatLockApi } from "../../pocket/ui/FlatLock";
import type { Rect } from "./layers";
import { at } from "./room";
import { RUNGS, rungSpan, type FloorCable, type FloorMark } from "./set";
import type { Sound } from "./sound";
import { Stencil } from "./skins";
import { createTally, tallyDigits } from "./tally";

export type Breakers = { house: boolean; stars: boolean; dust: boolean; motion: boolean };

const BREAKERS: { key: keyof Breakers; label: string }[] = [
  { key: "house", label: "HOUSE LIGHTS" },
  { key: "stars", label: "STAR LAMP" },
  { key: "dust", label: "DUST" },
  { key: "motion", label: "MOTION" },
];

export const RoadCase: Component<{ rect: Rect; u: number; columns: number; breakers: Breakers; onBreaker: (k: keyof Breakers) => void }> = (props) => (
  <div class="bs-case" classList={{ "bs-case-narrow": props.columns < 4 }} style={{ ...at(props.rect, 0, false), "--u": `${props.u}px` }}>
    <span class="bs-case-cap bs-tl" />
    <span class="bs-case-cap bs-tr" />
    <span class="bs-case-cap bs-bl" />
    <span class="bs-case-cap bs-br" />
    <Stencil class="bs-case-label">{props.columns < 4 ? "ELECTRIC" : "ELECTRIC · STAGE RIGHT"}</Stencil>
    <div class="bs-panel" style={{ "grid-template-columns": `repeat(${props.columns}, 1fr)` }}>
      <span class="bs-panel-title">BREAKERS</span>
      <For each={BREAKERS}>
        {(b) => (
          <button
            type="button"
            role="switch"
            class="bs-control bs-breaker"
            data-testid={`breaker-${b.key}`}
            aria-checked={props.breakers[b.key]}
            aria-label={b.label}
            onClick={() => props.onBreaker(b.key)}
          >
            <span class="bs-lamp" classList={{ "bs-on": props.breakers[b.key] }} />
            <span class="bs-slot">
              <span class="bs-lever" classList={{ "bs-on": props.breakers[b.key] }} />
            </span>
            <span class="bs-breaker-label">{b.label}</span>
          </button>
        )}
      </For>
    </div>
    <span class="bs-caster" style={{ left: "16%" }} />
    <span class="bs-caster" style={{ left: "84%" }} />
  </div>
);

export const Tally: Component<{ onCount: () => void; reduced: boolean }> = (props) => {
  const count = createTally();
  let box!: HTMLDivElement;
  createEffect(
    on(
      count,
      (value, prev) => {
        if (prev == null || value == null || value === prev) return;
        props.onCount();
        if (!props.reduced)
          box.animate([{ transform: "translateY(0)" }, { transform: "translateY(3px) rotate(-1deg)" }, { transform: "translateY(-1px)" }, { transform: "none" }], {
            duration: 360,
            easing: "ease-out",
          });
      },
      { defer: true },
    ),
  );
  return (
    <div ref={box} class="bs-tally" data-testid="backstage-tally" data-value={count() ?? ""} role="img" aria-label={`${count() ?? "unknown"} global high fives`}>
      <span class="bs-tally-ring" />
      <span class="bs-tally-plunger" />
      <div class="bs-tally-window">
        <Index each={tallyDigits(count())}>
          {(d) => (
            <span class="bs-wheel">
              <span class="bs-wheel-strip" style={{ transform: `translateY(${-(d() === null ? 0 : d()! + 1) * 1.25}em)` }}>
                <span>&nbsp;</span>
                <For each={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]}>{(n) => <span>{n}</span>}</For>
              </span>
            </span>
          )}
        </Index>
      </div>
      <span class="bs-tally-label">GLOBAL HIGH FIVES</span>
    </div>
  );
};

export const PropTable: Component<{ rect: Rect; u: number }> = (props) => (
  <div class="bs-table" style={{ ...at(props.rect, 0, false), "--u": `${props.u}px` }}>
    <svg class="bs-table-art" viewBox="0 110 300 90" preserveAspectRatio="none">
      <rect x="0" y="110" width="300" height="9" rx="1.5" fill="#c79a5e" />
      <rect x="0" y="110" width="300" height="2.5" fill="#e2b97c" />
      <rect x="8" y="119" width="284" height="10" fill="#8f6a3d" />
      <rect x="16" y="129" width="7" height="71" fill="#7a5a33" />
      <rect x="277" y="129" width="7" height="71" fill="#7a5a33" />
      <path d="M23 150l254 40M277 150l-254 40" stroke="#5f4526" stroke-width="3" />
    </svg>
    <span class="bs-table-sign">HANDS OFF</span>
  </div>
);

export const StageDoor: Component<{ rect: Rect; z: number; u: number; narrow: boolean; reduced: boolean; sound: Sound; shut: boolean; live: boolean; onThrough: () => void; children?: JSX.Element }> = (props) => {
  let door!: HTMLButtonElement;
  const [open, setOpen] = createSignal(false);
  const [closing, setClosing] = createSignal(props.shut && !props.reduced);
  const timers: number[] = [];
  const swings: Animation[] = [];
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
  const swing = (keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    const a = door.animate(keyframes, options);
    swings.push(a);
    return a.finished.then(
      () => true,
      (e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return false;
        throw e;
      },
    );
  };
  const halt = () => {
    timers.splice(0).forEach(clearTimeout);
    swings.splice(0).forEach((a) => a.cancel());
  };
  onCleanup(halt);
  createEffect(
    on(
      () => props.live,
      (live, was) => {
        if (live || !was) return;
        halt();
        setOpen(false);
      },
    ),
  );
  onMount(() => {
    if (props.shut) release("stage-door");
    if (!closing()) return;
    later(() => props.sound.thud(), 900);
    void swing(
      [
        { transform: "rotateY(-96deg)", offset: 0 },
        { transform: "rotateY(-96deg)", offset: 0.25, easing: "cubic-bezier(.5,0,.75,0)" },
        { transform: "rotateY(3deg)", offset: 0.82, easing: "ease-out" },
        { transform: "rotateY(0deg)", offset: 1 },
      ],
      { duration: 1100 },
    ).then(() => setClosing(false));
  });
  let lock: FlatLockApi | undefined;
  const enter = async () => {
    if (open()) return;
    const was = !lock || lock.open();
    if (!(was || lock!.use() === "open") || !edgeOpen("stage-door", "backstage")) {
      props.sound.latch();
      if (!props.reduced) door.animate([{ translate: "0 0" }, { translate: "2px 0" }, { translate: "-2px 0" }, { translate: "0 0" }], { duration: 220 });
      return;
    }
    setOpen(true);
    if (!was && !props.reduced) await new Promise((done) => later(() => done(null), 750));
    props.sound.latch();
    if (props.reduced) {
      later(props.onThrough, 250);
      return;
    }
    later(() => props.sound.creak(), 240);
    later(() => props.sound.thud(), 1060);
    const through = await swing(
      [
        { transform: "rotateY(0deg)", offset: 0 },
        { transform: "rotateY(-4deg)", offset: 0.12 },
        { transform: "rotateY(-1.5deg)", offset: 0.2, easing: "cubic-bezier(.55,0,.35,1)" },
        { transform: "rotateY(-104deg)", offset: 0.7, easing: "ease-out" },
        { transform: "rotateY(-91deg)", offset: 0.84, easing: "ease-in-out" },
        { transform: "rotateY(-96deg)", offset: 1 },
      ],
      { duration: 1500, fill: "forwards" },
    );
    if (through) props.onThrough();
  };
  return (
    <div class="bs-doorwall" classList={{ "bs-open": open() || closing(), "bs-door-narrow": props.narrow }} data-door={closing() ? "closing" : open() ? "open" : "shut"} style={{ ...at(props.rect, props.z, false), "--u": `${props.u}px`, "--dw": `${props.rect.w}px` }}>
      <svg class="bs-bricks" aria-hidden="true">
        <defs>
          <pattern id="bs-brick" width="44" height="28" patternUnits="userSpaceOnUse">
            <rect width="44" height="28" fill="#3d1f17" />
            <rect x="1" y="1" width="42" height="12" rx="1" fill="#6b3426" />
            <rect x="-21" y="15" width="42" height="12" rx="1" fill="#5e2d21" />
            <rect x="23" y="15" width="42" height="12" rx="1" fill="#73392a" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#bs-brick)" />
      </svg>
      <div class="bs-sign">
        <span class="bs-sign-text">STAGE DOOR</span>
      </div>
      <span class="bs-chalk">days since this page was turned: 0</span>
      <div class="bs-doorway">
        <div class="bs-beyond" />
        <button ref={door} type="button" class="bs-control bs-door" data-testid="backstage-stage-door" aria-label="Open the stage door" onClick={enter}>
          <span class="bs-door-window" />
          <span class="bs-door-bar" />
          <span class="bs-door-plate">KEEP CLOSED</span>
          <span class="bs-door-kick" />
          <span class="bs-hinge" style={{ top: "12%" }} />
          <span class="bs-hinge" style={{ top: "80%" }} />
          <span style={{ position: "absolute", left: "58%", top: "40%", width: "26%", "aspect-ratio": "60 / 72" }}>
            <FlatLock id="stage-door" ref={(api) => (lock = api)} />
          </span>
        </button>
        <div class="bs-spill" />
      </div>
      {props.children}
    </div>
  );
};

export const Ladder: Component<{ rect: Rect }> = (props) => {
  return (
    <div class="bs-prop" style={at(props.rect, 0, false)}>
      <svg viewBox="0 0 100 260" preserveAspectRatio="none" class="bs-fill">
        <For each={RUNGS}>
          {(y) => {
            const [a, b] = rungSpan(y);
            return (
              <>
                <rect x={a - 1} y={y} width={b - a + 2} height="6" fill="#9aa1aa" />
                <rect x={a - 1} y={y} width={b - a + 2} height="1.6" fill="#d4d9df" />
              </>
            );
          }}
        </For>
        <path d="M17 258L40 12h8L28 258z" fill="#e9a23b" />
        <path d="M83 258L60 12h-8l20 246z" fill="#c98422" />
        <path d="M19 250l2-20" stroke="#fff3" stroke-width="1.5" />
        <rect x="33" y="3" width="34" height="13" rx="2.5" fill="#34373d" />
        <rect x="35" y="5" width="30" height="3" rx="1.5" fill="#55595f" />
        <rect x="14" y="252" width="16" height="7" rx="2" fill="#1d1e21" />
        <rect x="70" y="252" width="16" height="7" rx="2" fill="#1d1e21" />
        <rect x="41" y="40" width="18" height="9" fill="#ffd23f" />
        <text x="50" y="44.4" font-size="2.6" text-anchor="middle" fill="#111" font-family="Nunito, sans-serif" font-weight="900">
          DO NOT STAND ON
        </text>
        <text x="50" y="47.4" font-size="2.6" text-anchor="middle" fill="#111" font-family="Nunito, sans-serif" font-weight="900">
          OR ABOVE THIS STEP
        </text>
        <circle cx="76" cy="122" r="8" fill="none" stroke="#1f2023" stroke-width="5" />
        <circle cx="76" cy="122" r="8" fill="none" stroke="#3a3c41" stroke-width="1" />
      </svg>
    </div>
  );
};

export const WorkLight: Component<{ rect: Rect; z: number; lit: boolean }> = (props) => (
  <div class="bs-prop bs-work" classList={{ "bs-dark": !props.lit }} style={at(props.rect, props.z)}>
    <span class="bs-work-halo" />
    <svg viewBox="0 0 120 260" preserveAspectRatio="xMidYMax meet" class="bs-fill">
      <path d="M60 210L26 256M60 210l34 46M60 210v48" stroke="#2a2a2e" stroke-width="4" stroke-linecap="round" />
      <rect x="57" y="58" width="6" height="154" fill="#33343a" />
      <rect x="58" y="58" width="1.6" height="154" fill="#5d5f66" />
      <path d="M24 46h72" stroke="#2c2d31" stroke-width="5" />
      <rect x="18" y="6" width="84" height="46" rx="5" fill="#25272b" />
      <path d="M28 12v34M36 12v34M44 12v34M52 12v34M60 12v34M68 12v34M76 12v34M84 12v34M92 12v34" stroke="#3b3e44" stroke-width="2.4" />
      <rect x="18" y="6" width="84" height="4" rx="2" fill="#4a4d54" />
      <path d="M60 212c-6 20 12 30 -4 48" stroke="#121214" stroke-width="2.5" fill="none" />
    </svg>
  </div>
);

export const BackCorner: Component<{ size: number; shown: boolean; onGrab: (e: PointerEvent) => void; onBack: () => void }> = (props) => (
  <button
    type="button"
    class="bs-control bs-back-corner"
    classList={{ "bs-shown": props.shown }}
    tabIndex={props.shown ? 0 : -1}
    data-testid="backstage-back-corner"
    aria-label="Turn the page back around"
    style={{ width: `${props.size}px`, height: `${props.size}px` }}
    onPointerDown={(e) => {
      if (e.button > 0) return;
      e.preventDefault();
      props.onGrab(e);
    }}
    onClick={(e) => {
      if (e.detail === 0) props.onBack();
    }}
  >
    <span class="bs-back-curl">
      <span class="bs-back-hole" />
      <span class="bs-back-flap-wrap">
        <span class="bs-back-flap" />
      </span>
    </span>
  </button>
);

export const Floor: Component<{ width: number; height: number; center: number; radius: number; marks: FloorMark[]; cables: FloorCable[]; pools: { x: number; z: number; r: number; color: string }[] }> = (
  props,
) => {
  const u = (x: number) => x - (props.width / 2 - props.radius);
  const t = (z: number) => z - (props.center - props.radius);
  const size = () => props.radius * 2;
  return (
    <div
      class="bs-floor"
      style={{
        left: `${props.width / 2 - props.radius}px`,
        top: `${props.height}px`,
        width: `${size()}px`,
        height: `${size()}px`,
        transform: `translateZ(${(props.center - props.radius).toFixed(1)}px) rotateX(90deg)`,
      }}
    >
      <div class="bs-boards" />
      <svg class="bs-floor-art" viewBox={`0 0 ${size()} ${size()}`}>
        <For each={props.pools}>
          {(p) => (
            <>
              <defs>
                <radialGradient id={`bs-pool-${Math.round(p.x)}-${Math.round(p.z)}`}>
                  <stop offset="0" stop-color={p.color} stop-opacity=".55" />
                  <stop offset="1" stop-color={p.color} stop-opacity="0" />
                </radialGradient>
              </defs>
              <ellipse cx={u(p.x)} cy={t(p.z)} rx={p.r} ry={p.r * 0.8} fill={`url(#bs-pool-${Math.round(p.x)}-${Math.round(p.z)})`} />
            </>
          )}
        </For>
        <For each={props.cables}>
          {(c) => {
            const [x0, z0] = c.from;
            const [x1, z1] = c.to;
            const mx = (u(x0) + u(x1)) / 2 + c.bend;
            const mz = (t(z0) + t(z1)) / 2 - c.bend * 0.6;
            const d = `M${u(x0)} ${t(z0)} Q${mx} ${mz} ${u(x1)} ${t(z1)}`;
            return (
              <>
                <path d={d} class="bs-floor-cable" />
                <path d={d} class="bs-floor-cable-hi" />
              </>
            );
          }}
        </For>
        <For each={props.marks}>
          {(m) => (
            <g transform={`translate(${u(m.x)} ${t(m.z)})`}>
              <rect x="-26" y="-3" width="52" height="6" fill={m.color} opacity=".9" />
              <rect x="-3" y="-3" width="6" height="22" fill={m.color} opacity=".9" />
              <text x="0" y="34" font-size="12" text-anchor="middle" fill={m.color} opacity=".75" font-family="Fredoka, sans-serif" font-weight="600">
                {m.label}
              </text>
            </g>
          )}
        </For>
      </svg>
      <div class="bs-rim" />
    </div>
  );
};

export const Dust: Component<{ m: { width: number; height: number }; z: number; on: boolean }> = (props) => (
  <div class="bs-dust" classList={{ "bs-dust-on": props.on }} data-testid="backstage-dust" style={at({ x: 0, y: 0, w: props.m.width, h: props.m.height }, props.z, false)}>
    <span class="bs-motes" />
    <span class="bs-motes bs-motes-far" />
  </div>
);

export const Haze: Component<{ m: { width: number; height: number }; z: number; lit: boolean }> = (props) => (
  <div
    class="bs-haze"
    classList={{ "bs-lit": props.lit }}
    style={at({ x: -props.m.width * 0.1, y: -props.m.height * 0.1, w: props.m.width * 1.2, h: props.m.height * 1.2 }, props.z, false)}
  />
);

