import { createSignal, For } from "solid-js";
import { EFFECTS, pickedEffect, pickedSound, pickEffect, pickSound, skinsFresh, SOUNDS, type EffectId, type SoundId } from "./choice";
import { EFFECT_ICONS, SOUND_ICONS, type Part } from "./icons";
import Icon from "./Icon";
import { playClap } from "./sound";

interface Option<T extends string> {
  id: T;
  name: string;
}

interface RowProps<T extends string> {
  label: string;
  kind: "sound" | "effect";
  options: readonly Option<T>[];
  icons: Record<T, Part[]>;
  picked: () => T;
  pick: (id: T) => void;
  sample: (id: T, el: HTMLElement) => void;
  hover: (name: string | null) => void;
}

function Row<T extends string>(props: RowProps<T>) {
  const buttons: HTMLButtonElement[] = [];
  const choose = (i: number) => {
    const o = props.options[i];
    props.pick(o.id);
    props.sample(o.id, buttons[i]);
  };
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (i + step + props.options.length) % props.options.length;
    buttons[next].focus();
    choose(next);
  };
  return (
    <div role="radiogroup" aria-label={`Clap ${props.kind}`} class="flex items-center gap-2 sm:gap-2.5">
      <span class="w-12 sm:w-14 shrink-0 text-left text-xs font-extrabold uppercase tracking-[0.08em] text-muted">{props.label}</span>
      <div class="flex gap-1 sm:gap-1.5">
        <For each={props.options}>
          {(o, i) => (
            <button
              ref={(el) => (buttons[i()] = el)}
              type="button"
              role="radio"
              aria-checked={props.picked() === o.id}
              aria-label={o.name}
              tabIndex={props.picked() === o.id ? 0 : -1}
              data-testid={`clap-${props.kind}-${o.id}`}
              data-sfx={props.kind === "sound" ? "off" : undefined}
              class="press grid place-items-center w-[30px] h-[30px] sm:w-9 sm:h-9 p-[3px] sm:p-1 rounded-full bg-moonlit-lo"
              classList={{ "ring-on": props.picked() === o.id }}
              onPointerEnter={(e) => {
                props.hover(o.name);
                if (e.pointerType === "mouse") props.sample(o.id, e.currentTarget);
              }}
              onPointerLeave={() => props.hover(null)}
              onClick={() => choose(i())}
              onKeyDown={(e) => onKey(e, i())}
            >
              <Icon parts={props.icons[o.id]} />
            </button>
          )}
        </For>
      </div>
    </div>
  );
}

const centre = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2] as const;
};

export default function ClapSkins(props: { throwAt: (effect: EffectId, x: number, y: number, amount: number) => void }) {
  const [hovered, setHovered] = createSignal<string | null>(null);
  const name = <T extends string>(options: readonly Option<T>[], id: T) => options.find((o) => o.id === id)!.name;
  return (
    <div data-testid="clap-skins" data-sound={pickedSound()} data-effect={pickedEffect()} class="flex flex-col items-center gap-1.5 mt-3" classList={{ "animate-pop-in": skinsFresh() }}>
      <Row<SoundId> label="Sound" kind="sound" options={SOUNDS} icons={SOUND_ICONS} picked={pickedSound} pick={pickSound} sample={(id) => playClap(id)} hover={setHovered} />
      <Row<EffectId>
        label="Effect"
        kind="effect"
        options={EFFECTS}
        icons={EFFECT_ICONS}
        picked={pickedEffect}
        pick={pickEffect}
        sample={(id, el) => props.throwAt(id, ...centre(el), 0.4)}
        hover={setHovered}
      />
      <p data-testid="clap-skins-name" class="text-xs text-muted font-semibold h-4 leading-4">
        {hovered() ?? `${name(SOUNDS, pickedSound())} · ${name(EFFECTS, pickedEffect())}`}
      </p>
    </div>
  );
}
