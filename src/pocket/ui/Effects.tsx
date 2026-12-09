import { For, onCleanup, onMount, Show, type JSX } from "solid-js";
import { pocket, type UseContext } from "..";
import { DELAYS } from "../chain";
import { effects, pouchEl, reducedMotion, setEffects, thumbs } from "../live";
import { consumes } from "../rules";
import { sounds } from "./sound";
import { addView } from "./stage";

function useEnd(ctx: UseContext, ms: number) {
  const t = setTimeout(() => setEffects((q) => q.filter((c) => c !== ctx)), ms);
  onCleanup(() => clearTimeout(t));
}

function Model(props: { id: string; class: string; style?: JSX.CSSProperties; spin?: number }) {
  let el!: HTMLDivElement;
  onMount(() => {
    const view = addView(el, props.id, { spin: props.spin ?? 2 });
    onCleanup(() => view.remove());
  });
  return <div ref={el} class={props.class} style={props.style} />;
}

const origin = () => {
  const r = pouchEl()?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: window.innerWidth / 2, y: 40 };
};

function Comet(props: { ctx: UseContext }) {
  useEnd(props.ctx, DELAYS.streak);
  const o = origin();
  sounds.whoosh();
  return (
    <div class="pk-fx-comet" style={{ "--ox": `${o.x}px`, "--oy": `${o.y}px`, "--ms": `${DELAYS.streak}ms` }}>
      <div class="pk-fx-tail" />
      <Model id="comet" class="pk-fx-body" spin={4} />
    </div>
  );
}

function Drop(props: { ctx: UseContext }) {
  useEnd(props.ctx, DELAYS.drop);
  return (
    <div class="pk-fx-drop" style={{ "--ms": `${DELAYS.drop}ms` }}>
      <Model id="feather" class="pk-fx-fall pk-fx-left" spin={0.6} />
      <Model id="hammer" class="pk-fx-fall pk-fx-right" spin={0.6} />
      <div class="pk-fx-puff" />
    </div>
  );
}

function Polish(props: { ctx: UseContext }) {
  useEnd(props.ctx, DELAYS.polish);
  const sparks = Array.from({ length: 34 }, (_, i) => ({
    x: (i * 37) % 100,
    y: (i * 61) % 92,
    d: ((i * 13) % 100) / 100,
  }));
  return (
    <div class="pk-fx-polish" style={{ "--ms": `${DELAYS.polish}ms` }}>
      <Model id="duster" class="pk-fx-sweep" spin={3} />
      <For each={sparks}>{(s) => <i style={{ left: `${s.x}%`, top: `${s.y}%`, "animation-delay": `${s.x * 9 + s.d * 200}ms` }} />}</For>
    </div>
  );
}

function Unfold(props: { ctx: UseContext }) {
  useEnd(props.ctx, DELAYS.unfold + 400);
  sounds.whoosh();
  return <div class="pk-fx-unfold" style={{ "--ms": `${DELAYS.unfold + 400}ms` }} />;
}

function Spend(props: { ctx: UseContext }) {
  const ms = props.ctx.rule.delay ?? 700;
  useEnd(props.ctx, ms);
  const o = origin();
  return (
    <Show when={thumbs()[props.ctx.item]}>
      {(src) => <img class="pk-fx-spend" src={src()} alt="" style={{ "--ox": `${o.x}px`, "--oy": `${o.y}px`, "--ms": `${ms}ms` }} />}
    </Show>
  );
}

const SPECIAL: Record<string, (p: { ctx: UseContext }) => JSX.Element> = {
  comet: Comet,
  "drop-kit": Drop,
  duster: Polish,
  spacetime: Unfold,
};

function Effect(props: { ctx: UseContext }) {
  if (!consumes(props.ctx.rule)) {
    useEnd(props.ctx, 0);
    return null;
  }
  if (reducedMotion()) {
    useEnd(props.ctx, props.ctx.rule.delay ?? 700);
    return null;
  }
  const Special = SPECIAL[props.ctx.item];
  return Special ? <Special ctx={props.ctx} /> : <Spend ctx={props.ctx} />;
}

export default function Effects() {
  return (
    <div class="pk-fx" data-testid="pocket-effects" data-active={effects().map((c) => c.item).join(" ")}>
      <For each={effects()}>{(ctx) => (pocket.item(ctx.item) ? <Effect ctx={ctx} /> : null)}</For>
    </div>
  );
}
