import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { closestEdible, twinsOf, type Species } from "./guide";
import { LANTERN_AT } from "./ramp";
import { CAP_HEX, describe, type TraitKey, type Traits } from "./traits";
import type { Actions, UiState } from "./ui";

const ORDER: TraitKey[] = ["color", "shape", "spots", "underside", "ring", "stem", "bruise", "substrate"];

const Icon = (props: { d: string; size?: number }) => (
  <svg class="fg-icon" width={props.size ?? 20} height={props.size ?? 20} viewBox="0 0 24 24" aria-hidden="true">
    <path d={props.d} />
  </svg>
);

const ICONS = {
  basket: "M4 10h16l-1.6 9.2a2 2 0 0 1-2 1.8H7.6a2 2 0 0 1-2-1.8L4 10Zm3-1 5-6 5 6",
  book: "M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Zm0 13a3 3 0 0 1 3-3h9M19 7v13",
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4v-9Z",
  sound: "M5 9h3l5-4v14l-5-4H5V9Zm11 0a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12",
  mute: "M5 9h3l5-4v14l-5-4H5V9Zm11 1 5 5m0-5-5 5",
  pause: "M9 5v14M15 5v14",
  differs: "M5 9.5h14M5 14.5h14M15 5 9 19",
};

function Chip(props: { k: TraitKey; traits: Traits; odd?: boolean }) {
  return (
    <span class="fg-chip" classList={{ "fg-chip-odd": props.odd }}>
      <Show when={props.k === "color"}>
        <i class="fg-swatch" style={{ background: CAP_HEX[props.traits.color] }} />
      </Show>
      {describe(props.k, props.traits)}
    </span>
  );
}

function SpeciesCard(props: { ui: UiState; species: Species }) {
  const twins = () => twinsOf(props.ui.guide!, props.species);
  return (
    <article class="fg-species" data-testid="forage-species">
      <header class="fg-species-head">
        <Show when={props.ui.thumbs[props.species.id]} fallback={<div class="fg-thumb fg-thumb-wait" />}>
          <img class="fg-thumb" src={props.ui.thumbs[props.species.id]} alt="" />
        </Show>
        <div>
          <h3>{props.species.name}</h3>
          <span class="fg-safe">Edible</span>
        </div>
      </header>
      <div class="fg-chips">
        <For each={ORDER}>{(k) => <Chip k={k} traits={props.species.traits} />}</For>
      </div>
      <p class="fg-twins-label">Deadly twins, one detail off</p>
      <ul class="fg-twins">
        <For each={twins()}>
          {(twin) => (
            <li>
              <Show when={props.ui.thumbs[twin.id]}>
                <img class="fg-mini" src={props.ui.thumbs[twin.id]} alt="" />
              </Show>
              <span class="fg-twin-name">{twin.name}</span>
              <Chip k={twin.differs!} traits={twin.traits} />
            </li>
          )}
        </For>
      </ul>
    </article>
  );
}

function GuideBook(props: { ui: UiState }) {
  return (
    <div class="fg-book">
      <For each={props.ui.guide!.edible}>{(sp) => <SpeciesCard ui={props.ui} species={sp} />}</For>
    </div>
  );
}

function DuskMeter(props: { t: number }) {
  return (
    <div class="fg-dusk" role="img" aria-label="Daylight left">
      <div class="fg-dusk-track">
        <div class="fg-dusk-fill" style={{ width: `${(1 - props.t) * 100}%` }} />
        <i class="fg-dusk-lantern" style={{ left: `${(1 - LANTERN_AT) * 100}%` }} />
      </div>
      <span class="fg-dusk-sun" style={{ left: `${(1 - props.t) * 100}%` }} classList={{ "fg-dusk-moon": props.t >= LANTERN_AT }} />
    </div>
  );
}

function TopBar(props: { ui: UiState; act: Actions }) {
  return (
    <div class="fg-top">
      <div class="fg-basket" data-testid="forage-basket">
        <Icon d={ICONS.basket} size={22} />
        <span class="fg-grams">
          <Show when={props.ui.count + 1} keyed>
            {(n) => <b classList={{ "fg-bump": n > 1 }}>{props.ui.grams}</b>}
          </Show>
          <small> g</small>
        </span>
        <Show when={props.ui.gain} keyed>
          {(gain) => (
            <span class="fg-float">
              +{gain.grams} g {gain.name}
            </span>
          )}
        </Show>
      </div>
      <DuskMeter t={props.ui.t} />
      <div class="fg-tools">
        <button class="fg-tool" data-testid="forage-guide-toggle" onClick={() => props.act.toggleGuide()} aria-label="Field guide">
          <Icon d={ICONS.book} />
          <span class="fg-tool-label">Guide</span>
        </button>
        <button class="fg-tool" onClick={() => props.act.toggleMute()} aria-label={props.ui.muted ? "Unmute" : "Mute"}>
          <Icon d={props.ui.muted ? ICONS.mute : ICONS.sound} />
        </button>
        <button class="fg-tool" data-testid="forage-pause" onClick={() => props.act.pause()} aria-label="Pause">
          <Icon d={ICONS.pause} />
        </button>
        <button class="fg-tool" data-testid="forage-home" onClick={() => props.act.askHome()} aria-label="Head home">
          <Icon d={ICONS.home} />
          <span class="fg-tool-label">Head home</span>
        </button>
      </div>
    </div>
  );
}

function GuideSheet(props: { ui: UiState; act: Actions }) {
  const starting = () => props.ui.phase === "guide";
  let go!: HTMLButtonElement;
  onMount(() => {
    if (!props.ui.touch) go.focus({ preventScroll: true });
  });
  return (
    <div class="fg-veil">
      <section class="fg-card fg-sheet" data-testid="forage-guide">
        <div class="fg-sheet-body">
          <header class="fg-sheet-head">
            <p class="fg-eyebrow">Field guide, woods no. {props.ui.seed}</p>
            <h2>Three edible species grow here</h2>
          </header>
          <GuideBook ui={props.ui} />
          <p class="fg-fine">Every species here is invented. Not a real identification guide.</p>
        </div>
        <footer class="fg-sheet-foot">
          <button ref={go} class="fg-go" data-testid="forage-enter" onClick={() => (starting() ? props.act.enter() : props.act.toggleGuide())}>
            {starting() ? "Into the woods" : "Back to the woods"}
          </button>
        </footer>
      </section>
    </div>
  );
}

function verdict(ui: UiState) {
  const end = ui.end!;
  const lost = ui.grams - ui.banked;
  if (end.reason === "night") return { title: "Night fell.", body: lost ? `You found the trail by the last of the lantern, but spilled ${lost} g in the dark.` : "You found the trail by the last of the lantern." };
  if (end.reason === "home") return { title: "You headed home.", body: "Everything in the basket is yours. A careful forager lives to forage again." };
  const species = end.spawn!.species;
  if (!species) return { title: "That one wasn't in your guide.", body: "Anything you cannot match exactly is deadly in these woods. The basket is lost." };
  const parent = ui.guide!.edible.find((e) => e.id === species.parent)!;
  return { title: `That was a ${species.name}.`, body: `A deadly twin of the ${parent.name}. The basket is lost.` };
}

const MAX_OFF = 3;

function Culprit(props: { ui: UiState }) {
  const spawn = props.ui.end!.spawn!;
  const match = () => closestEdible(props.ui.guide!, spawn.traits);
  const shown = () => ORDER.filter((k) => match().off.includes(k)).slice(0, MAX_OFF);
  return (
    <div class="fg-culprit" data-testid="forage-culprit">
      <div class="fg-pair">
        <figure>
          <img class="fg-thumb" src={props.ui.culprit!} alt="The mushroom you picked" />
          <figcaption>You picked</figcaption>
        </figure>
        <figure>
          <img class="fg-thumb" src={props.ui.thumbs[match().species.id]} alt={`The guide's ${match().species.name}`} />
          <figcaption>Guide: {match().species.name}</figcaption>
        </figure>
      </div>
      <p class="fg-twins-label">{match().off.length === 1 ? "The detail that was off" : `${match().off.length} details were off`}</p>
      <ul class="fg-off">
        <For each={shown()}>
          {(k) => (
            <li data-testid="forage-off" data-key={k}>
              <Chip k={k} traits={spawn.traits} odd />
              <Icon d={ICONS.differs} size={14} />
              <Chip k={k} traits={match().species.traits} />
            </li>
          )}
        </For>
      </ul>
      <Show when={match().off.length > MAX_OFF}>
        <p class="fg-fine">and {match().off.length - MAX_OFF} more.</p>
      </Show>
    </div>
  );
}

function Over(props: { ui: UiState; act: Actions }) {
  const v = () => verdict(props.ui);
  const reason = () => props.ui.end!.reason;
  let go!: HTMLButtonElement;
  onMount(() => {
    if (!props.ui.touch) go.focus({ preventScroll: true });
  });
  return (
    <div class="fg-veil" classList={{ "fg-veil-poison": reason() === "deadly" }}>
      <section class="fg-card fg-over" data-testid="forage-over" data-reason={reason()}>
        <p class="fg-eyebrow">Woods no. {props.ui.seed}</p>
        <h2>{v().title}</h2>
        <p class="fg-lede">{v().body}</p>
        <Show when={reason() === "deadly"}>
          <Culprit ui={props.ui} />
        </Show>
        <div class="fg-score">
          <b data-testid="forage-score">{props.ui.banked}</b>
          <span>g banked</span>
          <Show when={props.ui.grams > props.ui.banked}>
            <s class="fg-lost">{props.ui.grams} g picked</s>
          </Show>
        </div>
        <p class="fg-best">
          {props.ui.count} {props.ui.count === 1 ? "mushroom" : "mushrooms"} picked.{" "}
          <Show when={props.ui.newBest} fallback={<>Best {props.ui.best} g.</>}>
            <span class="fg-newbest">New best!</span>
          </Show>
        </p>
        <div class="fg-row">
          <button ref={go} class="fg-go" data-testid="forage-again" onClick={() => props.act.again(false)}>
            New woods
          </button>
          <button class="fg-soft" data-testid="forage-retry" onClick={() => props.act.again(true)}>
            Same woods
          </button>
          <button class="fg-soft" data-testid="forage-exit" onClick={() => props.act.exit()}>
            Back to arcade
          </button>
        </div>
      </section>
    </div>
  );
}

const ARM_MS = 500;

function armed() {
  const [ready, setReady] = createSignal(false);
  const timer = setTimeout(() => setReady(true), ARM_MS);
  onCleanup(() => clearTimeout(timer));
  const guard = (fn: () => void) => (e: MouseEvent) => {
    if (e.detail === 0 || ready()) fn();
  };
  return { ready, guard };
}

function Confirm(props: { ui: UiState; act: Actions }) {
  const arm = armed();
  let go!: HTMLButtonElement;
  onMount(() => {
    if (!props.ui.touch) go.focus({ preventScroll: true });
  });
  return (
    <div class="fg-veil fg-veil-low">
      <section class="fg-card fg-confirm" data-testid="forage-confirm" data-armed={arm.ready() ? "1" : "0"}>
        <h2>Head home with {props.ui.grams} g?</h2>
        <div class="fg-row">
          <button class="fg-soft" onClick={arm.guard(() => props.act.cancelHome())}>
            Keep foraging
          </button>
          <button ref={go} class="fg-go" data-testid="forage-confirm-home" onClick={arm.guard(() => props.act.goHome())}>
            Head home
          </button>
        </div>
      </section>
    </div>
  );
}

function Paused(props: { ui: UiState; act: Actions }) {
  const arm = armed();
  let go!: HTMLButtonElement;
  onMount(() => {
    if (!props.ui.touch) go.focus({ preventScroll: true });
  });
  return (
    <div class="fg-veil fg-veil-low">
      <section class="fg-card fg-confirm" data-testid="forage-paused" data-armed={arm.ready() ? "1" : "0"}>
        <p class="fg-eyebrow">Paused</p>
        <h2>The woods will wait.</h2>
        <p class="fg-lede">{props.ui.grams} g in the basket.</p>
        <div class="fg-row">
          <button ref={go} class="fg-go" data-testid="forage-resume" onClick={arm.guard(() => props.act.resume())}>
            Keep foraging
          </button>
          <button class="fg-soft" data-testid="forage-pause-home" onClick={arm.guard(() => props.act.goHome())}>
            Head home
          </button>
          <button class="fg-leave" data-testid="forage-abandon" onClick={arm.guard(() => props.act.exit())}>
            Leave the woods
          </button>
        </div>
      </section>
    </div>
  );
}

export function Hud(props: { ui: UiState; act: Actions }) {
  const ui = props.ui;
  return (
    <>
      <Show when={ui.phase === "play"}>
        <TopBar ui={ui} act={props.act} />
      </Show>
      <div class="fg-notes">
        <Show when={ui.phase === "play" && !ui.confirmHome && !ui.paused && ui.toast}>
          <div class="fg-toast" role="status" data-testid="forage-toast">
            {ui.toast}
          </div>
        </Show>
      </div>
      <Show when={ui.phase === "guide" || (ui.guideOpen && ui.phase === "play")}>
        <GuideSheet ui={ui} act={props.act} />
      </Show>
      <Show when={ui.phase === "over"}>
        <Over ui={ui} act={props.act} />
      </Show>
      <Show when={ui.confirmHome}>
        <Confirm ui={ui} act={props.act} />
      </Show>
      <Show when={ui.paused}>
        <Paused ui={ui} act={props.act} />
      </Show>
    </>
  );
}
