import { For, Show, createMemo, type Component } from "solid-js";
import { GemShape } from "../../components/Gem";
import { palette } from "../../palette";
import { languageColor } from "./colors";
import Gallery from "./Gallery";
import { activity, commitUrl, formatDay, highlights, yearsActive, type Commit, type Repo } from "./data";

const SITE = "addisongoolsbee.com";

const Spark: Component<{ repo: Repo }> = (props) => {
  const counts = createMemo(() => activity(props.repo, 48));
  const max = () => Math.max(...counts());
  const w = 300;
  const h = 44;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} class="w-full h-11 block" aria-hidden="true" preserveAspectRatio="none">
      <For each={counts()}>
        {(n, i) => {
          const bw = w / counts().length;
          const bh = n ? 3 + (Math.sqrt(n / max()) * (h - 4)) : 1.5;
          return (
            <rect
              x={i() * bw + bw * 0.12}
              y={h - bh}
              width={Math.max(1, bw * 0.76)}
              height={bh}
              rx={Math.min(2, bw * 0.3)}
              fill={n ? palette.turquoise : palette["moonlit-lo"]}
            />
          );
        }}
      </For>
    </svg>
  );
};

const fileCount = (c: Commit) => (c.files ? `, ${c.files} ${c.files === 1 ? "file" : "files"}` : "");

const Card: Component<{
  repo: Repo;
  phone: boolean;
  onClose: () => void;
  onStep: (dir: 1 | -1) => void;
  stepLabel: string;
  ref: (el: HTMLElement) => void;
  frame: (el: HTMLElement) => void;
}> = (props) => {
  const r = () => props.repo;
  const picks = createMemo(() => highlights(r()));
  const homepage = () => r().homepage.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const store = () => /^https:\/\/chromewebstore\.google\.com\//.test(r().homepage);
  const shell = () =>
    props.phone
      ? "fixed inset-x-2 bottom-2 max-h-[min(62dvh,560px)] rounded-[1.75rem]"
      : "fixed right-6 top-[152px] w-[400px] max-h-[calc(100dvh-290px)] min-[1608px]:max-h-[calc(100dvh-176px)] [@media(max-height:500px)]:top-[72px] [@media(max-height:500px)]:right-[86px] [@media(max-height:500px)]:w-[380px] [@media(max-height:500px)]:max-h-[calc(100dvh-84px)] rounded-3xl";
  const button = () => (props.phone ? "w-10 h-10" : "w-8 h-8");
  let drag: { y: number; id: number } | null = null;
  let sheet: HTMLElement | undefined;
  const swipe = {
    onPointerDown: (e: PointerEvent) => {
      if (!props.phone || (e.target as HTMLElement).closest("button")) return;
      drag = { y: e.clientY, id: e.pointerId };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent) => {
      if (drag?.id !== e.pointerId || !sheet) return;
      sheet.style.transform = `translateY(${Math.max(0, e.clientY - drag.y)}px)`;
    },
    onPointerUp: (e: PointerEvent) => {
      if (drag?.id !== e.pointerId || !sheet) return;
      const moved = e.clientY - drag.y;
      drag = null;
      if (moved > 70) props.onClose();
      else sheet.animate([{ transform: sheet.style.transform }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.34,1.56,.64,1)" });
      sheet.style.transform = "";
    },
  };

  return (
    <section
      ref={(el) => {
        sheet = el;
        props.frame(el);
      }}
      data-testid="project-card"
      data-blocks
      data-repo={r().name}
      aria-labelledby="project-card-title"
      class={`${shell()} paper z-30 flex flex-col overflow-hidden`}
    >
      <div class="pj-pop relative flex flex-col min-h-0 rounded-[inherit]">
        <div
          class={`sheet relative flex items-center gap-2 pt-3.5 pb-3 text-sm font-semibold touch-none ${props.phone ? "px-4" : "px-6"}`}
          onPointerDown={swipe.onPointerDown}
          onPointerMove={swipe.onPointerMove}
          onPointerUp={swipe.onPointerUp}
          onPointerCancel={swipe.onPointerUp}
        >
          <Show when={props.phone}>
            <span aria-hidden="true" class="absolute left-1/2 top-1.5 -translate-x-1/2 w-10 h-1 rounded-full bg-moonlit/40" />
          </Show>
          <span class="flex items-center gap-1.5 min-w-0 truncate text-moonlit/80">
            <i class="pj-hex block w-3 h-3 shrink-0" style={{ background: languageColor(r().language) }} />
            <span class="truncate">{r().language || "Mixed"}</span>
            <span class="opacity-50">/</span>
            <span class="shrink-0">{yearsActive(r())}</span>
          </span>
          <div class="ml-auto flex items-center gap-1 -mr-2 shrink-0">
            <button
              type="button"
              aria-label="Previous project"
              data-tip={`Previous ${props.stepLabel}`}
              class={`${button()} pill press`}
              onClick={() => props.onStep(-1)}
            >
              <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
            <button
              type="button"
              aria-label="Next project"
              data-tip={`Next ${props.stepLabel}`}
              class={`${button()} pill press`}
              onClick={() => props.onStep(1)}
            >
              <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="m7.5 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
            <button
              type="button"
              data-testid="project-card-close"
              aria-label="Back to the sphere"
              data-tip="Back to the sphere"
              class={`${props.phone ? "h-10" : "h-8"} pill press ml-1 pl-2.5 pr-3.5`}
              onClick={() => props.onClose()}
            >
              <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
              Back
            </button>
          </div>
        </div>
        <div class={`relative scrollbar-custom pj-fade overflow-y-auto pt-4 pb-8 min-h-0 ${props.phone ? "px-4" : "px-6"}`}>
          <Show when={r().images.length}>
            <Gallery repo={r()} phone={props.phone} />
          </Show>
          <h2
            id="project-card-title"
            ref={props.ref}
            tabindex="-1"
            class={`font-display font-semibold text-turquoise leading-tight mt-1 break-words outline-none ${props.phone ? "text-[1.5rem]" : "text-[1.9rem]"}`}
          >
            {r().name}
          </h2>
          <Show when={r().name === SITE}>
            <span class="inline-block mt-1 px-2 py-0.5 rounded-md bg-gold text-ink text-xs font-display font-medium border-2 border-ink">You are here</span>
          </Show>
          <Show when={r().description}>
            <p data-testid="project-card-about" class="mt-1.5 text-[0.95rem] leading-relaxed">{r().description}</p>
          </Show>
          <Show when={r().also.length}>
            <p data-testid="project-card-also" class="mt-1.5 text-sm text-muted">
              Also{" "}
              <For each={r().also}>
                {(part, i) => (
                  <>
                    {i() ? ", " : ""}
                    <a href={part.url} target="_blank" rel="noopener noreferrer" class="link">
                      {part.name}
                    </a>
                    {` (${part.fork ? "a fork, " : ""}${part.commits} commits)`}
                  </>
                )}
              </For>
            </p>
          </Show>
          <div class="flex flex-wrap gap-2.5 mt-4">
            <Show when={r().homepage}>
              <a
                data-testid="project-card-site"
                href={r().homepage}
                target="_blank"
                rel="noopener noreferrer"
                data-tip={`Open ${homepage()} in a new tab`}
                class="gem inline-block relative font-display font-semibold text-ink px-6 py-2 max-w-full"
              >
                <GemShape />
                <span class="relative">{store() ? "Get the extension" : "Visit the site"}</span>
              </a>
            </Show>
            <a
              href={r().url}
              target="_blank"
              rel="noopener noreferrer"
              data-tip="Read the code on GitHub"
              class={`relative font-display font-semibold px-6 py-2 ${r().homepage ? "pill press" : "gem inline-block text-ink"}`}
            >
              <Show when={!r().homepage}>
                <GemShape />
              </Show>
              <span class="relative">View on GitHub</span>
            </a>
          </div>
          <div class="h-[2px] rounded-full bg-ink/10 my-4" />
          <dl class={`grid gap-2 text-center ${r().stars ? "grid-cols-3" : "grid-cols-2"}`}>
            <div class="well py-2">
              <dt class="text-[0.7rem] font-bold uppercase tracking-wider text-muted">Commits</dt>
              <dd data-testid="project-card-commits" class="font-display text-2xl font-medium">{r().commits.length}</dd>
            </div>
            <div class="well py-2">
              <dt class="text-[0.7rem] font-bold uppercase tracking-wider text-muted">Files changed</dt>
              <dd class="font-display text-2xl font-medium">{r().files.toLocaleString("en-US")}</dd>
            </div>
            <Show when={r().stars}>
              <div class="well py-2">
                <dt class="text-[0.7rem] font-bold uppercase tracking-wider text-muted">GitHub stars</dt>
                <dd class="font-display text-2xl font-medium">{r().stars}</dd>
              </div>
            </Show>
          </dl>
          <div class="mt-4">
            <Spark repo={r()} />
            <div class="flex justify-between text-xs font-semibold text-muted mt-1.5">
              <span>
                First commit <span class="text-ink">{formatDay(r().first)}</span>
              </span>
              <span>
                Last <span class="text-ink">{formatDay(r().last)}</span>
              </span>
            </div>
          </div>
          <Show when={picks().length}>
            <h3 class="font-display text-lg font-medium mt-5 mb-2">The story</h3>
            <ol data-testid="project-card-story" class="space-y-2">
              <For each={picks()}>
                {(h) => (
                  <li class="flex gap-3 items-baseline">
                    <span class="shrink-0 w-14 text-[0.7rem] font-bold uppercase tracking-wider text-muted">{h.label}</span>
                    <span class="min-w-0">
                      <a
                        href={commitUrl(r(), h.commit)}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-tip="Open this commit on GitHub"
                        class="block font-semibold leading-snug break-words rounded hover:text-turquoise hover:underline decoration-2 underline-offset-2 first-letter:uppercase"
                      >
                        {h.commit.subject}
                      </a>
                      <span class="block text-xs text-muted">
                        {formatDay(h.commit.time)}
                        {fileCount(h.commit)}
                      </span>
                    </span>
                  </li>
                )}
              </For>
            </ol>
          </Show>
        </div>
      </div>
    </section>
  );
};

export default Card;
