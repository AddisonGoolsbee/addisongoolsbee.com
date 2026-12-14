import { createResource, For, Match, onCleanup, Show, Switch, type Component } from "solid-js";
import "./juggle.css";
import { bestRun, globalJuggles, juggleSkin, juggling, myJuggles, nextJuggleStep, setJuggleSkin, skinsOpen, stopJuggle } from "./state";

const Picker: Component = () => {
  const [skins] = createResource(() => Promise.all([import("./skins"), import("./skins/kit/render")]).then(([m, r]) => m.SKINS.map((s) => ({ ...s, thumb: r.thumbnail(s) }))));
  return (
    <div data-testid="juggle-skins" role="radiogroup" aria-label="Juggle skin" class="flex flex-wrap justify-center gap-2 mt-2">
      <For each={skins()}>
        {(s) => (
          <button
            type="button"
            role="radio"
            aria-checked={juggleSkin() === s.id}
            data-skin={s.id}
            class={`pill press flex items-center gap-1 pl-1 pr-3 py-0.5 text-xs font-semibold ${juggleSkin() === s.id ? "pill-gold" : ""}`}
            onClick={() => setJuggleSkin(s.id)}
          >
            <img src={s.thumb} alt="" class="h-8 w-8" />
            {s.name}
          </button>
        )}
      </For>
    </div>
  );
};

const JuggleCounters: Component = () => {
  onCleanup(stopJuggle);
  return (
    <Show when={juggling()}>
      <div data-juggle-counters class="flex flex-col items-center">
        <Switch>
          <Match when={globalJuggles() === "loading"}>
            <p class="text-sm sm:text-base text-muted font-semibold mt-3">{"\u00a0"}</p>
          </Match>
          <Match when={typeof globalJuggles() === "number"}>
            <p data-testid="global-juggles" class="text-sm sm:text-base text-muted font-semibold tabular-nums mt-3">
              {globalJuggles().toLocaleString()} global juggles
            </p>
          </Match>
        </Switch>
        <p data-testid="my-juggles" class="text-xs sm:text-sm text-muted/60 font-semibold tabular-nums mt-0.5">
          {myJuggles().toLocaleString()} yours · best {bestRun().toLocaleString()}
          <Show when={nextJuggleStep(myJuggles())}>
            {(next) => <>{` · ${next().last ? "last" : "next"} at ${next().at.toLocaleString()}`}</>}
          </Show>
        </p>
        <Show when={skinsOpen()}>
          <Picker />
        </Show>
      </div>
    </Show>
  );
};

export default JuggleCounters;
