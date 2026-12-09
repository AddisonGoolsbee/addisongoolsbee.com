import { createSignal, onCleanup, onMount } from "solid-js";
import { pocket } from "..";
import { pouchEl, reducedMotion, setPulse, setReveals } from "../live";
import { sounds } from "./sound";
import { addView } from "./stage";

export default function Reveal(props: { id: string }) {
  const def = pocket.item(props.id);
  const unlock = pocket.isUnlock(props.id);
  const number = pocket.discovered().indexOf(props.id) + 1;
  const [leaving, setLeaving] = createSignal<{ x: number; y: number } | null>(null);
  let slot!: HTMLDivElement;
  let card!: HTMLDivElement;
  let ok!: HTMLButtonElement;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const done = () => {
    setReveals((q) => q.slice(1));
    setPulse((p) => p + 1);
  };

  const dismiss = () => {
    if (leaving()) return;
    const pouch = pouchEl()?.getBoundingClientRect();
    const box = card.getBoundingClientRect();
    if (!pouch || reducedMotion()) return done();
    setLeaving({ x: pouch.left + pouch.width / 2 - (box.left + box.width / 2), y: pouch.top + pouch.height / 2 - (box.top + box.height / 2) });
    timer = setTimeout(done, 560);
  };

  onMount(() => {
    const view = addView(slot, props.id, { spin: 1.3, tilt: 0.25 });
    sounds.reveal();
    requestAnimationFrame(() => ok.focus({ preventScroll: true }));
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", key, true);
    onCleanup(() => {
      clearTimeout(timer);
      window.removeEventListener("keydown", key, true);
      view.remove();
    });
  });

  return (
    <div
      class="pk-reveal"
      classList={{ "pk-reveal-out": !!leaving(), "pk-reveal-unlock": unlock }}
      data-testid="pocket-reveal"
      data-id={props.id}
      role="dialog"
      aria-label={`${unlock ? "Secret" : "Found"}: ${def?.name}`}
      on:pointerdown={(e) => e.target === e.currentTarget && dismiss()}
    >
      <div class="pk-rays" aria-hidden="true" />
      <div
        ref={card}
        class="pk-card"
        style={leaving() ? { transform: `translate(${leaving()!.x}px, ${leaving()!.y}px) scale(0.08) rotate(-25deg)` } : undefined}
      >
        <div class="pk-big" ref={slot} />
        <p class="pk-kind">{unlock ? "Secret unlocked" : "New find"}</p>
        <h3 class="pk-title">{def?.name}</h3>
        <p class="pk-desc">{def?.blurb}</p>
        <p class="pk-no" data-testid="pocket-reveal-number">
          No. {String(number).padStart(2, "0")}
        </p>
        <button ref={ok} type="button" class="pk-ok" data-testid="pocket-reveal-ok" onClick={dismiss}>
          {unlock ? "Oh!" : "Pocket it"}
        </button>
      </div>
    </div>
  );
}
