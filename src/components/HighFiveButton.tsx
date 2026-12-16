import { createEffect, createSignal, lazy, Match, on, onCleanup, onMount, Show, Switch } from "solid-js";
import type { Burst } from "../features/portrait/burst";
import type { SkinBurst } from "../features/clapskins/burst";
import { clapEffect, skinsUnlocked, type EffectId } from "../features/clapskins/choice";
import { highFivePortrait } from "../features/portrait/bus";
import { globalCount } from "../utils/globalCount";
import { takeover } from "../utils/takeover";
import { autoClapperRunning, autoClapPress, countHighFive, myHighFives, nextStep, readHighFives } from "../secrets/spots/highfives";
import { autoClapping, hasAutoClapper, hushed, multiplier, muted, setAutoClapping, setMuted } from "../secrets/spots/upgrades";
import { GemShape } from "./Gem";
import ClapClock from "../features/speedclap/ClapClock";
import { speedClapperUnlocked } from "../features/speedclap/source";
import JuggleCounters from "../features/juggle/Counters";

const ClapSkins = lazy(() => import("../features/clapskins/ClapSkins"));

interface HighFiveButtonProps {
  key: string;
}

export default function HighFiveButton(props: HighFiveButtonProps) {
  const shared = globalCount(props.key, { load: "Failed to fetch initial count:", hit: "Failed to increment count:" });
  const count = shared.shown;
  let buttonRef: HTMLButtonElement | undefined;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let confetti: Promise<typeof import("../features/portrait/burst")> | undefined;
  let burst: Promise<Burst | null> | undefined;
  let skins: Promise<SkinBurst | null> | undefined;
  const [kit, setKit] = createSignal<typeof import("../features/portrait/burst")>();
  onCleanup(() => void burst?.then((b) => b?.destroy()));
  onCleanup(() => void skins?.then((b) => b?.destroy()));

  createEffect(() => {
    const m = kit();
    const card = buttonRef?.closest<HTMLElement>('[data-testid="blurb"]');
    if (!m || !buttonRef || !card || takeover() !== null) return;
    onCleanup(m.joinFurniture(card, buttonRef));
  });

  const throwAt = (effect: EffectId, x: number, y: number, amount = 1) => {
    if (!confetti) return;
    if (effect === "confetti") {
      burst ??= confetti.then((m) => m.createBurst());
      void burst.then((b) => b?.fire(x, y, amount));
    } else {
      skins ??= import("../features/clapskins/burst").then((m) => m.createSkinBurst());
      void skins.then((b) => b?.fire(effect, x, y, amount));
    }
  };

  const fire = () => {
    if (!buttonRef) return;
    const rect = buttonRef.getBoundingClientRect();
    throwAt(clapEffect(), rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  createEffect(on(autoClapPress, fire, { defer: true }));

  onMount(async () => {
    readHighFives();
    if (!calm) {
      confetti = import("../features/portrait/burst");
      void confetti.then(setKit);
    }
    await shared.load();
  });

  const handleClick = (at: number) => {
    const quiet = muted();
    const counted = countHighFive(at);
    if (!quiet && !highFivePortrait()) fire();
    if (counted !== null) shared.add();
  };

  const mineClass = "text-xs sm:text-sm text-muted/60 font-semibold tabular-nums";
  const MineSlot = () => (
    <p aria-hidden="true" class={mineClass}>
      {"\u00a0"}
    </p>
  );

  const switchClass = (on: boolean) => `pill press px-3 py-1 text-xs font-semibold ${on ? "pill-gold" : ""}`;

  return (
    <div data-testid="clap-block" class="clap-block">
      <button
        ref={buttonRef}
        data-high-five
        data-sfx={hushed() ? "off" : undefined}
        data-auto-clapping={autoClapperRunning() ? "" : undefined}
        class="gem relative px-9 pt-2 pb-2.5 text-xl sm:text-2xl font-display font-semibold text-ink select-none"
        style={{ touchAction: "manipulation" } as any}
        onPointerDown={(e) => handleClick(e.timeStamp)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          if (e.repeat) return;
          handleClick(e.timeStamp);
        }}
      >
        <GemShape />
        <span class="relative alt-hide">Clap</span>
        <span class="relative alt-show">Juggle</span>
      </button>
      <JuggleCounters />
      <div data-testid="clap-stats" class="clap-stats">
        <Switch>
          <Match when={count() === "loading"}>
            <p class="text-sm sm:text-base text-muted font-semibold">{"\u00a0"}</p>
            <MineSlot />
          </Match>
          <Match when={typeof count() === "number"}>
            <p class="text-sm sm:text-base text-muted font-semibold tabular-nums">{count().toLocaleString()} global claps</p>
            <Show when={myHighFives() > 0} fallback={<MineSlot />}>
              <p data-testid="my-high-fives" class={mineClass}>
                {myHighFives().toLocaleString()} yours
                <Show when={multiplier() > 1}>
                  <span class="text-gold-deep"> ×{multiplier().toLocaleString()}</span>
                </Show>
                <Show when={nextStep(myHighFives())}>
                  {(next) => (
                    <>
                      {" \u00b7 "}
                      <span class="whitespace-nowrap">{`next at ${next().toLocaleString()}`}</span>
                    </>
                  )}
                </Show>
              </p>
            </Show>
          </Match>
        </Switch>
        <Show when={speedClapperUnlocked()}>
          <ClapClock />
        </Show>
      </div>
      <Show when={hasAutoClapper()}>
        <div class="clap-switches">
          <button type="button" role="switch" aria-checked={autoClapping()} data-testid="auto-clapper" class={switchClass(autoClapping())} onClick={() => setAutoClapping(!autoClapping())}>
            Auto clapper
          </button>
          <button type="button" role="switch" aria-checked={muted()} data-testid="clapper-mute" class={switchClass(muted())} onClick={() => setMuted(!muted())}>
            Mute
          </button>
        </div>
      </Show>
      <Show when={skinsUnlocked()}>
        <ClapSkins throwAt={throwAt} />
      </Show>
    </div>
  );
}
