import { For, Show, createMemo, type Component } from "solid-js";
import { languageColor } from "./colors";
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
  ref: (el: HTMLElement) => void;
  frame: (el: HTMLElement) => void;
}> = (props) => {
  const r = () => props.repo;
  const picks = createMemo(() => highlights(r()));
  const homepage = () => r().homepage.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const shell = () =>
    props.phone
      ? "fixed inset-x-2 bottom-2 max-h-[min(62dvh,560px)] rounded-[1.75rem]"
      : "fixed right-6 top-1/2 -translate-y-1/2 w-[400px] max-h-[calc(100dvh-180px)] rounded-3xl";

  return (
    <section
      ref={props.frame}
      data-testid="project-card"
      data-repo={r().name}
      aria-labelledby="project-card-title"
      class={`${shell()} z-30 flex flex-col overflow-hidden shadow-float`}
    >
      <div class="pj-pop paper text-ink flex flex-col min-h-0 rounded-[inherit]">
        <div class="flex items-center gap-2 px-6 pt-5 text-sm font-semibold text-muted">
          <span class="flex items-center gap-1.5">
            <i class="block w-2.5 h-2.5 rounded-full" style={{ background: languageColor(r().language) }} />
            {r().language || "Mixed"}
          </span>
          <span class="opacity-50">/</span>
          <span>{yearsActive(r())}</span>
          <Show when={r().name === SITE}>
            <span class="ml-1 px-2 py-0.5 rounded-full bg-gold text-ink text-xs font-display font-medium">You are here</span>
          </Show>
          <div class="ml-auto flex items-center gap-1 -mr-2">
            <button
              type="button"
              aria-label="Previous project"
              class="w-8 h-8 rounded-full grid place-items-center hover:bg-ink/10 transition-transform duration-300 ease-spring active:scale-90"
              onClick={() => props.onStep(-1)}
            >
              <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
            <button
              type="button"
              aria-label="Next project"
              class="w-8 h-8 rounded-full grid place-items-center hover:bg-ink/10 transition-transform duration-300 ease-spring active:scale-90"
              onClick={() => props.onStep(1)}
            >
              <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="m7.5 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
            <button
              type="button"
              data-testid="project-card-close"
              aria-label="Close project"
              class="w-8 h-8 rounded-full grid place-items-center hover:bg-ink/10 transition-transform duration-300 ease-spring hover:rotate-90 active:scale-90"
              onClick={() => props.onClose()}
            >
              <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
            </button>
          </div>
        </div>
        <div class="pj-card-scroll overflow-y-auto px-6 pb-6 min-h-0">
          <h2
            id="project-card-title"
            ref={props.ref}
            tabindex="-1"
            class="font-display font-semibold text-turquoise text-[1.9rem] leading-tight mt-1 break-words outline-none"
          >
            {r().name}
          </h2>
          <Show when={r().description}>
            <p class="mt-1.5 text-[0.95rem] leading-relaxed">{r().description}</p>
          </Show>
          <Show when={props.star}>
            {(c) => (
              <a
                data-testid="project-card-star"
                href={commitUrl(r(), c())}
                target="_blank"
                rel="noopener noreferrer"
                class="group mt-3 flex gap-3 items-start rounded-2xl bg-gold/25 px-3.5 py-2.5 transition-transform duration-300 ease-spring hover:-rotate-1 hover:scale-[1.02]"
              >
                <svg viewBox="0 0 20 20" class="w-5 h-5 shrink-0 mt-0.5 text-gold-deep" aria-hidden="true">
                  <path d="M10 1.5 12 8l6.5 2-6.5 2-2 6.5L8 12l-6.5-2L8 8z" fill="currentColor" />
                </svg>
                <span class="min-w-0">
                  <span class="block text-[0.7rem] font-bold uppercase tracking-wider text-gold-deep">The star you picked</span>
                  <span class="block font-semibold leading-snug break-words">{c().subject}</span>
                  <span class="block text-xs text-muted">
                    {formatDay(c().time)}
                    {fileCount(c())}, <span class="underline decoration-2 underline-offset-2 group-hover:text-turquoise">view commit {c().hash}</span>
                  </span>
                </span>
              </a>
            )}
          </Show>
          <div class="h-[2px] rounded-full bg-ink/10 my-4" />
          <dl class="grid grid-cols-3 gap-2 text-center">
            <div class="rounded-2xl bg-ink/[.05] py-2">
              <dt class="text-[0.7rem] font-bold uppercase tracking-wider text-muted">Commits</dt>
              <dd data-testid="project-card-commits" class="font-display text-2xl font-medium">{r().commits.length}</dd>
            </div>
            <div class="rounded-2xl bg-ink/[.05] py-2">
              <dt class="text-[0.7rem] font-bold uppercase tracking-wider text-muted">Files</dt>
              <dd class="font-display text-2xl font-medium">{r().files.toLocaleString("en-US")}</dd>
            </div>
            <div class="rounded-2xl bg-ink/[.05] py-2">
              <dt class="text-[0.7rem] font-bold uppercase tracking-wider text-muted">Stars</dt>
              <dd class="font-display text-2xl font-medium">{r().stars}</dd>
            </div>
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
          <h3 class="font-display text-lg font-medium mt-5 mb-2">From the log</h3>
          <ul class="space-y-2">
            <For each={picks()}>
              {(h) => (
                <li class="flex gap-3 items-baseline">
                  <span class="shrink-0 w-14 text-[0.7rem] font-bold uppercase tracking-wider text-muted">{h.label}</span>
                  <span class="min-w-0">
                    <a
                      href={commitUrl(r(), h.commit)}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="block font-semibold leading-snug break-words rounded hover:text-turquoise hover:underline decoration-2 underline-offset-2"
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
          </ul>
          <div class="flex flex-wrap gap-3 mt-6">
            <a
              href={r().url}
              target="_blank"
              rel="noopener noreferrer"
              class="press press-gold font-display font-medium text-ink rounded-full px-5 py-2"
            >
              View on GitHub
            </a>
            <Show when={r().homepage}>
              <a
                href={r().homepage}
                target="_blank"
                rel="noopener noreferrer"
                class="press bg-moonlit-hi font-display font-medium text-turquoise rounded-full px-5 py-2 max-w-full truncate"
              >
                {homepage()}
              </a>
            </Show>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Card;
