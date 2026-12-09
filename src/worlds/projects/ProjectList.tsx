import { For, Show, createMemo, type Component } from "solid-js";
import { languageColor } from "./colors";
import { listOrder, pictureUrl, yearsActive, type Repo } from "./data";

const ProjectList: Component<{
  repos: Repo[];
  picks: Repo[];
  query: string;
  selected: number;
  phone: boolean;
  onQuery: (q: string) => void;
  onPick: (repo: number) => void;
  onClose: () => void;
  searchRef: (el: HTMLInputElement) => void;
}> = (props) => {
  const most = createMemo(() => Math.max(...props.repos.map((r) => r.commits.length)));
  const shown = createMemo(() => listOrder(props.repos, props.query));
  const item = (repo: Repo, about: boolean) => (
    <li>
      <button
        type="button"
        data-testid={`project-${about ? "pick" : "item"}-${repo.name}`}
        aria-current={props.selected === repo.index ? "true" : undefined}
        data-tip={about ? undefined : repo.description || undefined}
        data-tip-side="right"
        class={`group w-full text-left rounded-2xl px-3 py-2 flex items-center gap-3 transition-[background-color,transform] duration-300 ease-spring hover:bg-white/[.07] active:scale-[.98] ${
          props.selected === repo.index ? "bg-gold/15 shadow-[inset_0_0_0_1.5px_rgba(255,207,63,.7)]" : ""
        }`}
        onClick={() => props.onPick(repo.index)}
      >
        <span class="min-w-0 flex-1">
          <span class="flex items-center gap-2">
            <i class="block w-2 h-2 rounded-full shrink-0" style={{ background: languageColor(repo.language) }} />
            <span class="font-display font-medium truncate group-hover:text-gold transition-colors">{repo.name}</span>
            <span class="ml-auto text-xs font-bold text-starlight/45 shrink-0">{yearsActive(repo)}</span>
          </span>
          {about ? (
            <span class="block mt-0.5 pl-4 text-xs font-semibold leading-snug text-starlight/60 line-clamp-2">{repo.description}</span>
          ) : (
            <span class="flex items-center gap-2 mt-1 pl-4">
              <span class="h-1 rounded-full bg-white/10 flex-1 overflow-hidden">
                <span
                  data-testid="commit-bar"
                  class="block h-full rounded-full"
                  style={{ width: `${Math.max(1.5, (repo.commits.length / most()) * 100)}%`, background: languageColor(repo.language) }}
                />
              </span>
              <span class="text-xs font-semibold text-starlight/60 w-[4.5rem] text-right shrink-0">
                {repo.commits.length} {repo.commits.length === 1 ? "commit" : "commits"}
              </span>
            </span>
          )}
        </span>
        <span class={`shrink-0 ${about ? "w-16 h-11" : "w-12 h-8"}`}>
          <Show when={repo.images[0]}>
            {(pic) => (
              <img
                src={pictureUrl(pic(), "thumb")}
                alt=""
                loading="lazy"
                width={pic().w}
                height={pic().h}
                class="w-full h-full rounded-lg object-cover object-top bg-white/5 transition-transform duration-300 ease-spring group-hover:scale-105"
              />
            )}
          </Show>
        </span>
      </button>
    </li>
  );
  const shell = () =>
    props.phone
      ? "fixed inset-x-2 bottom-2 top-[22dvh] rounded-[1.75rem]"
      : "fixed left-5 top-[88px] bottom-[120px] w-[330px] rounded-3xl";

  return (
    <nav
      data-testid="project-list"
      data-blocks
      aria-label="All projects"
      class={`${shell()} pj-glass pj-rise z-30 flex flex-col overflow-hidden text-starlight`}
    >
      <div class="flex items-center gap-2 px-4 pt-4 pb-3">
        <label class="relative flex-1">
          <span class="sr-only">Search projects</span>
          <svg viewBox="0 0 20 20" class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-starlight/50" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2" />
            <path d="m13 13 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
          <input
            ref={props.searchRef}
            data-testid="project-search"
            type="search"
            value={props.query}
            placeholder={`Search ${props.repos.length} projects`}
            autocomplete="off"
            spellcheck={false}
            class="w-full rounded-full border-0 bg-white/[.07] pl-9 pr-3 py-2 text-[0.95rem] font-semibold text-starlight placeholder:text-starlight/40 focus:ring-2 focus:ring-gold"
            onInput={(e) => props.onQuery(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && shown()[0]) props.onPick(shown()[0].index);
              if (e.key === "ArrowDown") {
                e.preventDefault();
                (e.currentTarget.closest("nav")?.querySelector("li button") as HTMLButtonElement | null)?.focus();
              }
            }}
          />
        </label>
        <button
          type="button"
          aria-label="Close project list"
          data-tip="Close the list"
          data-kbd="Esc"
          class="w-9 h-9 shrink-0 rounded-full grid place-items-center hover:bg-white/10 transition-transform duration-300 ease-spring hover:rotate-90 active:scale-90"
          onClick={() => props.onClose()}
        >
          <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
        </button>
      </div>
      <ul
        class="pj-scroll overflow-y-auto px-2 pb-3 min-h-0"
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          const buttons = [...e.currentTarget.querySelectorAll("button")];
          const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
          if (i < 0) return;
          e.preventDefault();
          buttons[Math.min(buttons.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))].focus();
        }}
      >
        <Show when={!props.query.trim()}>
          <li class="px-3 pt-1 pb-1 text-[0.7rem] font-bold uppercase tracking-wider text-gold/90">Start here</li>
          <For each={props.picks}>{(repo) => item(repo, true)}</For>
          <li class="px-3 pt-4 pb-1 text-[0.7rem] font-bold uppercase tracking-wider text-starlight/50">Everything, latest first</li>
        </Show>
        <For each={shown()}>{(repo) => item(repo, false)}</For>
        <Show when={!shown().length}>
          <li class="px-3 py-6 text-center text-starlight/50 font-semibold">Nothing matches that.</li>
        </Show>
      </ul>
    </nav>
  );
};

export default ProjectList;
