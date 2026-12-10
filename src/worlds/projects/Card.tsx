import { For, Show, createMemo, type Component } from "solid-js";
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
              fill={n ? "#115e59" : "rgba(26,33,56,.16)"}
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
  star: Commit | null;
  phone: boolean;
  onClose: () => void;
  onStep: (dir: 1 | -1) => void;
  onStar: (commit: number) => void;
  stepLabel: string;
  ref: (el: HTMLElement) => void;
  frame: (el: HTMLElement) => void;
}> = (props) => {
  const r = () => props.repo;
  const picks = createMemo(() => highlights(r()));
  const homepage = () => r().homepage.replace(/^https?:\/\//, "").replace(/\/$/, "");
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
  const star = () => props.star;
  const starIndex = () => star()?.index ?? -1;
  const walk = (dir: 1 | -1) => props.onStar((starIndex() + dir + r().commits.length) % r().commits.length);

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
      class={`${shell()} z-30 flex flex-col overflow-hidden shadow-float`}
    >
      <div class="pj-pop paper text-ink flex flex-col min-h-0 rounded-[inherit]">
        <div
          class={`relative flex items-center gap-2 pt-4 pb-2 text-sm font-semibold text-muted touch-none ${props.phone ? "px-4 border-b border-ink/10" : "px-6"}`}
          onPointerDown={swipe.onPointerDown}
          onPointerMove={swipe.onPointerMove}
          onPointerUp={swipe.onPointerUp}
          onPointerCancel={swipe.onPointerUp}
        >
          <Show when={props.phone}>
            <span aria-hidden="true" class="absolute left-1/2 top-1.5 -translate-x-1/2 w-10 h-1 rounded-full bg-ink/20" />
          </Show>
          <span class="flex items-center gap-1.5 min-w-0 truncate">
            <i class="block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: languageColor(r().language) }} />
            <span class="truncate">{r().language || "Mixed"}</span>
            <span class="opacity-50">/</span>
            <span class="shrink-0">{yearsActive(r())}</span>
          </span>
          <div class="ml-auto flex items-center gap-1 -mr-2 shrink-0">
            <button
              type="button"
              aria-label="Previous project"
              data-tip={`Previous ${props.stepLabel}`}
              data-kbd="["
              class={`${button()} rounded-full grid place-items-center hover:bg-ink/10 transition-transform duration-300 ease-spring active:scale-90`}
              onClick={() => props.onStep(-1)}
            >
              <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
            <button
              type="button"
              aria-label="Next project"
              data-tip={`Next ${props.stepLabel}`}
              data-kbd="]"
              class={`${button()} rounded-full grid place-items-center hover:bg-ink/10 transition-transform duration-300 ease-spring active:scale-90`}
              onClick={() => props.onStep(1)}
            >
              <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="m7.5 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
            <button
              type="button"
              data-testid="project-card-close"
              aria-label="Close project"
              data-tip="Close the card"
              data-kbd="Esc"
              class={`${button()} rounded-full grid place-items-center hover:bg-ink/10 transition-transform duration-300 ease-spring hover:rotate-90 active:scale-90`}
              onClick={() => props.onClose()}
            >
              <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
            </button>
          </div>
        </div>
        <div class={`pj-card-scroll pj-fade overflow-y-auto pt-2 pb-8 min-h-0 ${props.phone ? "px-4" : "px-6"}`}>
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
            <span class="inline-block mt-1 px-2 py-0.5 rounded-full bg-gold text-ink text-xs font-display font-medium">You are here</span>
          </Show>
          <Show when={r().description}>
            <p data-testid="project-card-about" class="mt-1.5 text-[0.95rem] leading-relaxed">{r().description}</p>
          </Show>
          <div class="flex flex-wrap gap-2.5 mt-4">
            <Show when={r().homepage}>
              <a
                data-testid="project-card-site"
                href={r().homepage}
                target="_blank"
                rel="noopener noreferrer"
                data-tip={`Open ${homepage()} in a new tab`}
                class="press press-gold font-display font-medium text-ink rounded-full px-5 py-2 max-w-full truncate"
              >
                Visit the site
              </a>
            </Show>
            <a
              href={r().url}
              target="_blank"
              rel="noopener noreferrer"
              data-tip="Read the code on GitHub"
              class={`press font-display font-medium rounded-full px-5 py-2 ${r().homepage ? "bg-moonlit-hi text-turquoise" : "press-gold text-ink"}`}
            >
              View on GitHub
            </a>
          </div>
          <Show
            when={star()}
            fallback={
              <button
                type="button"
                data-testid="project-card-walk"
                data-tip="Step through every commit, newest first"
                class="mt-3 text-sm font-semibold text-turquoise underline decoration-2 underline-offset-4 hover:text-ink"
                onClick={() => props.onStar(r().commits.length - 1)}
              >
                Walk through all {r().commits.length} {r().commits.length === 1 ? "commit" : "commits"}
              </button>
            }
          >
            {(c) => (
              <div data-testid="project-card-star" class="mt-4 rounded-2xl bg-gold/25 pl-3.5 pr-1.5 py-2.5 flex gap-2 items-start">
                <svg viewBox="0 0 20 20" class="w-5 h-5 shrink-0 mt-0.5 text-gold-deep" aria-hidden="true">
                  <path d="M10 1.5 12 8l6.5 2-6.5 2-2 6.5L8 12l-6.5-2L8 8z" fill="currentColor" />
                </svg>
                <a
                  href={commitUrl(r(), c())}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-tip="Open this commit on GitHub"
                  class="group min-w-0 flex-1"
                >
                  <span class="block text-[0.7rem] font-bold uppercase tracking-wider text-gold-deep">
                    Commit {c().index + 1} of {r().commits.length}
                  </span>
                  <span class="block font-semibold leading-snug break-words">{c().subject}</span>
                  <span class="block text-xs text-muted">
                    {formatDay(c().time)}
                    {fileCount(c())}, <span class="underline decoration-2 underline-offset-2 group-hover:text-turquoise">view {c().hash}</span>
                  </span>
                </a>
                <Show when={r().commits.length > 1}>
                  <div class="flex shrink-0">
                    <button type="button" aria-label="Earlier commit" data-tip="Earlier commit" class="w-8 h-8 rounded-full grid place-items-center hover:bg-ink/10 active:scale-90 transition-transform duration-300 ease-spring" onClick={() => walk(-1)}>
                      <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
                    </button>
                    <button type="button" aria-label="Later commit" data-tip="Later commit" class="w-8 h-8 rounded-full grid place-items-center hover:bg-ink/10 active:scale-90 transition-transform duration-300 ease-spring" onClick={() => walk(1)}>
                      <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="m7.5 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
                    </button>
                  </div>
                </Show>
              </div>
            )}
          </Show>
          <div class="h-[2px] rounded-full bg-ink/10 my-4" />
          <dl class={`grid gap-2 text-center ${r().stars ? "grid-cols-3" : "grid-cols-2"}`}>
            <div class="rounded-2xl bg-ink/[.05] py-2">
              <dt class="text-[0.7rem] font-bold uppercase tracking-wider text-muted">Commits</dt>
              <dd data-testid="project-card-commits" class="font-display text-2xl font-medium">{r().commits.length}</dd>
            </div>
            <div class="rounded-2xl bg-ink/[.05] py-2">
              <dt class="text-[0.7rem] font-bold uppercase tracking-wider text-muted">Files changed</dt>
              <dd class="font-display text-2xl font-medium">{r().files.toLocaleString("en-US")}</dd>
            </div>
            <Show when={r().stars}>
              <div class="rounded-2xl bg-ink/[.05] py-2">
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
