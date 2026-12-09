import { A, useSearchParams } from "@solidjs/router";
import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, type Component } from "solid-js";
import Card from "./Card";
import { languageColor } from "./colors";
import { decode, featured, formatDay, formatMonth, listOrder, matches, pictureUrl, yearsActive, type RawData } from "./data";
import raw from "./data/projects.json";
import { buildLayout } from "./layout";
import Legend from "./Legend";
import Popup, { type Tip } from "./Popup";
import ProjectList from "./ProjectList";
import Scrubber from "./Scrubber";
import { css } from "./style";
import { createTimeline } from "./timeline";
import { createWorld, type HoverInfo, type World } from "./world";

const projects = decode(raw as RawData);
const timeline = createTimeline(
  projects.commits.map((c) => c.time),
  Date.UTC(2019, 0, 1) / 1000,
  projects.generated,
);
const layout = buildLayout(projects, timeline);
const commitTimes = projects.commits.map((c) => timeline.toU(c.time));
const biggest = Math.max(...projects.repos.map((r) => r.commits.length));
const picks = featured(projects.repos, 8, "addisongoolsbee.com");
const SEEN = "projects-intro-seen";
const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${n === 1 ? word : `${word}s`}`;

const Projects: Component = () => {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const [params, setParams] = useSearchParams<{ project?: string; commit?: string }>();
  const linked = projects.repos.find((r) => r.name === params.project) ?? null;
  const linkedCommit = linked && params.commit ? linked.commits.findIndex((c) => c.hash === params.commit) : -1;
  const playIntro = !calm && !linked && !sessionStorage.getItem(SEEN);
  sessionStorage.setItem(SEEN, "1");
  const still = !playIntro;
  const [phone, setPhone] = createSignal(window.innerWidth < 640);
  const [u, setU] = createSignal(still ? 1 : 0);
  const [playing, setPlaying] = createSignal(!still);
  const [intro, setIntro] = createSignal(!still);
  const [ready, setReady] = createSignal(false);
  const [selected, setSelected] = createSignal(-1);
  const [star, setStar] = createSignal<number | null>(null);
  const [query, setQuery] = createSignal("");
  const [listOpen, setListOpen] = createSignal(false);
  const [hover, setHover] = createSignal<HoverInfo | null>(null);
  const [control, setControl] = createSignal<Tip | null>(null);
  const [hint, setHint] = createSignal(false);
  const [sound, setSound] = createSignal(false);
  const [legend, setLegend] = createSignal(window.innerWidth >= 1320);

  let canvas!: HTMLCanvasElement;
  let root!: HTMLDivElement;
  let cardHeading: HTMLElement | undefined;
  let search: HTMLInputElement | undefined;
  let cardEl: HTMLElement | undefined;
  let returnFocus: HTMLElement | null = null;
  const labels: HTMLDivElement[] = [];
  const years: HTMLDivElement[] = [];
  let now!: HTMLDivElement;
  let world: World | undefined;
  let hintTimer = 0;

  const repo = () => (selected() >= 0 ? projects.repos[selected()] : null);

  const dismissHint = () => {
    clearTimeout(hintTimer);
    setHint(false);
  };

  const showHint = () => {
    setHint(true);
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => setHint(false), 7000);
  };

  let pushed = false;

  const remember = (index: number | null, commit: number | null) => {
    const r = index === null ? null : projects.repos[index];
    if (r?.name === params.project && (r && commit !== null ? r.commits[commit].hash : undefined) === params.commit) return;
    if (!r && pushed) {
      pushed = false;
      history.back();
      return;
    }
    const opening = !!r && !params.project;
    setParams({ project: r?.name, commit: r && commit !== null ? r.commits[commit].hash : undefined }, { replace: !opening });
    if (opening) pushed = true;
  };

  const show = (index: number | null, commit: number | null) => {
    setStar(commit);
    setSelected(index ?? -1);
    setHover(null);
    world?.select(index);
  };

  const pick = (index: number | null, focusCard: boolean, commit: number | null = null) => {
    if (index !== null && selected() < 0) returnFocus = document.activeElement as HTMLElement | null;
    show(index, commit);
    remember(index, commit);
    dismissHint();
    if (index !== null && (phone() || window.innerWidth < 1200)) setListOpen(false);
    if (index !== null && focusCard) queueMicrotask(() => cardHeading?.focus({ preventScroll: true }));
  };

  const closeCard = () => {
    pick(null, false);
    returnFocus?.focus({ preventScroll: true });
    returnFocus = null;
  };

  const filtered = createMemo(() => listOrder(projects.repos, query()).map((r) => r.index));
  const stepOrder = () => (filtered().includes(selected()) && filtered().length > 1 ? filtered() : listOrder(projects.repos, "").map((r) => r.index));
  const stepLabel = () => (stepOrder().length < projects.repos.length ? "match" : "project");

  const step = (dir: 1 | -1) => {
    const order = stepOrder();
    const i = order.indexOf(selected());
    pick(order[(i + dir + order.length) % order.length], true);
  };

  onMount(() => {
    world = createWorld({
      canvas,
      labels,
      years,
      now,
      projects,
      timeline,
      layout,
      calm,
      intro: playIntro,
      blockers: () => [...root.querySelectorAll("[data-blocks]"), ...document.querySelectorAll("[data-testid=pocket-pouch]")],
      events: {
        select: (index, commit) => pick(index, false, commit),
        hover: setHover,
        clock(value, isPlaying, isIntro) {
          setU(value);
          setPlaying(isPlaying);
          if (intro() && !isIntro) showHint();
          setIntro(isIntro);
        },
        ready: () => setReady(true),
      },
    });
    if (still) showHint();
    if (linked) show(linked.index, linkedCommit >= 0 ? linkedCommit : null);
    const title = document.title;
    document.title = "Projects | Addison Goolsbee";
    onCleanup(() => (document.title = title));
    const onResize = () => {
      setPhone(window.innerWidth < 640);
      world?.resize();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(canvas);
    window.addEventListener("orientationchange", onResize);
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const field = target.tagName === "INPUT" || target.tagName === "TEXTAREA";
      if (e.key === "Escape") {
        setControl(null);
        if (selected() >= 0) closeCard();
        else if (listOpen()) setListOpen(false);
        else if (intro()) world?.skipIntro();
        else if (query()) setQuery("");
        return;
      }
      if (field || e.metaKey || e.ctrlKey || e.altKey) return;
      const free = target === document.body || target === canvas || !!target.closest("[data-testid=project-card]");
      if (selected() >= 0 && free && (e.key === "ArrowLeft" || e.key === "ArrowRight") && target.getAttribute("role") !== "slider") {
        e.preventDefault();
        step(e.key === "ArrowLeft" ? -1 : 1);
        return;
      }
      if ((e.key === "r" || e.key === "R") && free) world?.resetView();
      else if ((e.key === "=" || e.key === "+") && free) world?.zoomBy(0.12);
      else if (e.key === "-" && free) world?.zoomBy(-0.12);
      if (e.key === "/") {
        e.preventDefault();
        setListOpen(true);
        queueMicrotask(() => search?.focus());
      } else if (e.key === " " && (target === document.body || target === canvas)) {
        e.preventDefault();
        world?.togglePlay();
      } else if (e.key === "[" && selected() >= 0) step(-1);
      else if (e.key === "]" && selected() >= 0) step(1);
      dismissHint();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => {
      ro.disconnect();
      window.removeEventListener("orientationchange", onResize);
      window.removeEventListener("keydown", onKey);
    });
  });

  createEffect(
    on(
      () => [params.project, params.commit] as const,
      ([name, hash]) => {
        if (!world) return;
        const r = projects.repos.find((x) => x.name === name) ?? null;
        const commit = r && hash ? r.commits.findIndex((c) => c.hash === hash) : -1;
        if ((r?.index ?? -1) === selected() && (commit >= 0 ? commit : null) === star()) return;
        if (!r) pushed = false;
        show(r?.index ?? null, commit >= 0 ? commit : null);
      },
      { defer: true },
    ),
  );

  onMount(() => {
    if (!import.meta.env.DEV) return;
    const hooks = window as unknown as { __projects?: World["test"] };
    hooks.__projects = world!.test;
    onCleanup(() => delete hooks.__projects);
  });

  onCleanup(() => {
    clearTimeout(hintTimer);
    world?.dispose();
    world = undefined;
  });

  createEffect(() => {
    const q = query();
    world?.setMatches(projects.repos.map((r) => matches(r, q)));
  });

  createEffect(
    on([selected, listOpen, phone], () => {
      requestAnimationFrame(() => {
        if (!world) return;
        let x = 0;
        let y = 0;
        if (phone()) {
          if (selected() >= 0 && cardEl) y = Math.max(0, (cardEl.getBoundingClientRect().height - 70) / 2);
        } else {
          if (selected() >= 0) x += 212;
          if (listOpen()) x -= 175;
        }
        world.setPanel(x, y);
      });
    }),
  );

  const skyTip = createMemo((): Tip | null => {
    const h = hover();
    if (!h) return null;
    const r = projects.repos[h.repo];
    const action = h.touch ? "Tap again to open" : selected() === h.repo ? "Open now" : "Click to open";
    if (h.commit !== null) {
      const c = r.commits[h.commit];
      return {
        key: `star:${h.repo}:${h.commit}`,
        box: h.box,
        body: () => (
          <div data-testid="popup-star" class="w-max max-w-full">
            <span class="block font-semibold leading-snug break-words">{c.subject}</span>
            <span class="block mt-0.5 text-xs font-semibold text-starlight/60">
              {formatDay(c.time)}, {c.files ? plural(c.files, "file") : "no file changes"}
            </span>
            <span class="flex items-center gap-1.5 mt-1.5 text-xs font-bold">
              <i class="block w-2 h-2 rounded-full" style={{ background: languageColor(r.language) }} />
              {r.name}
              <span class="ml-auto pl-3 text-gold/80">{action}</span>
            </span>
          </div>
        ),
      };
    }
    const pic = r.images[0];
    return {
      key: `region:${h.repo}`,
      box: h.box,
      body: () => (
        <div data-testid="popup-region" class="w-[min(270px,calc(100vw-42px))]">
          <Show when={pic}>
            <img src={pictureUrl(pic, "thumb")} alt="" class="block w-full aspect-[16/9] object-cover object-top rounded-xl mb-2 bg-white/5" />
          </Show>
          <span class="flex items-center gap-2 font-display text-base font-medium leading-tight">
            <i class="block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: languageColor(r.language) }} />
            <span class="break-words min-w-0">{r.name}</span>
          </span>
          <span class="block mt-0.5 text-xs font-semibold text-starlight/60">
            {r.language || "Mixed"}, {yearsActive(r)}, {plural(r.commits.length, "commit")}
          </span>
          <Show when={r.description}>
            <span class="block mt-1.5 text-[0.8rem] leading-snug text-starlight/85 line-clamp-2">{r.description}</span>
          </Show>
          <span class="block mt-1.5 text-xs font-bold text-gold/80">{action}</span>
        </div>
      ),
    };
  });

  const tipFor = (el: Element | null) => {
    const owner = el?.closest<HTMLElement>("[data-tip]");
    if (!owner?.dataset.tip) return null;
    const r = owner.getBoundingClientRect();
    const text = owner.dataset.tip;
    const kbd = owner.dataset.kbd;
    return {
      right: owner.dataset.tipSide === "right",
      key: `control:${text}`,
      box: [r.left, r.top, r.right, r.bottom] as Tip["box"],
      body: () => (
        <span data-testid="popup-control" class="flex items-center gap-2 w-max max-w-full text-[0.8rem] font-semibold">
          <span>{text}</span>
          <Show when={kbd}>
            <kbd class="shrink-0 rounded-md bg-white/10 px-1.5 py-px font-sans text-[0.7rem] text-starlight/75">{kbd}</kbd>
          </Show>
        </span>
      ),
    };
  };

  const tip = () => control() ?? skyTip();
  const totals = `${projects.repos.length} projects, ${projects.commits.length.toLocaleString("en-US")} commits`;

  return (
    <div
      data-testid="projects"
      data-ready={String(ready())}
      data-time={u().toFixed(4)}
      data-playing={String(playing())}
      data-intro={String(intro())}
      data-selected={repo()?.name ?? ""}
      ref={root}
      class="sky fixed inset-0 overflow-hidden text-starlight select-none"
      onPointerOver={(e) => e.pointerType === "mouse" && setControl(tipFor(e.target as Element))}
      onPointerDown={() => setControl(null)}
      onFocusIn={(e) => setControl((e.target as Element).matches(":focus-visible") ? tipFor(e.target as Element) : null)}
      onFocusOut={() => setControl(null)}
    >
      <style>{css}</style>
      <canvas
        ref={canvas}
        data-testid="projects-canvas"
        role="img"
        aria-label={`A sphere of every commit Addison has pushed to his public GitHub projects, ${totals}. Use the project list to explore.`}
        class="absolute inset-0 w-full h-full touch-none outline-none focus-visible:shadow-[inset_0_0_0_3px_rgba(255,207,63,.55)]"
        style={{ cursor: "grab" }}
        tabindex="0"
        onPointerDown={dismissHint}
        onWheel={dismissHint}
      />

      <div aria-hidden="true" class="absolute inset-0 pointer-events-none overflow-hidden">
        <For each={projects.repos}>
          {(r, i) => (
            <div
              ref={(el) => (labels[i()] = el)}
              class="pj-label"
              data-testid={`project-label-${r.name}`}
              data-shown="false"
              data-active={String(selected() === r.index)}
              style={{ "font-size": `${11 + 5 * Math.sqrt(r.commits.length / biggest)}px` }}
            >
              <i style={{ background: languageColor(r.language) }} />
              {r.name}
            </div>
          )}
        </For>
        <div ref={now} class="pj-now" style={{ opacity: 0 }}>
          next commit lands here<b />
        </div>
        <For each={timeline.years}>
          {(y, i) => (
            <div ref={(el) => (years[i()] = el)} class="pj-year" style={{ opacity: 0 }}>
              {y.year}
            </div>
          )}
        </For>
      </div>

      <header class="pj-in absolute top-0 inset-x-0 z-20 flex items-start gap-2 sm:gap-3 p-3 sm:p-5 pointer-events-none">
        <A
          href="/"
          data-testid="projects-home"
          data-blocks
          data-tip="Back to the home page"
          class="press paper pointer-events-auto shrink-0 flex items-center gap-1.5 rounded-full pl-3 pr-4 py-2 font-display font-medium text-ink"
        >
          <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <span class="max-[359px]:sr-only">Home</span>
        </A>
        <div data-blocks class="min-w-0 pt-0.5">
          <h1 class="font-display font-semibold text-2xl sm:text-[1.7rem] leading-none text-starlight">
            Projects
          </h1>
          <p class="text-xs sm:text-sm font-semibold text-starlight/55 mt-1 truncate">{totals}</p>
        </div>
        <button
          type="button"
          data-testid="project-list-toggle"
          data-blocks
          aria-expanded={listOpen()}
          aria-label="All projects"
          data-tip={listOpen() ? "Hide the list" : "Search and browse every project"}
          data-kbd="/"
          class={`press pointer-events-auto shrink-0 flex items-center sm:ml-2 gap-1.5 rounded-full px-3 sm:pl-3.5 sm:pr-4 py-2 font-display font-medium ${
            listOpen() ? "bg-gold text-ink" : "pj-glass text-starlight"
          }`}
          onClick={() => setListOpen(!listOpen())}
        >
          <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true">
            <path d="M4 5.5h12M4 10h12M4 14.5h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          </svg>
          <span class="sm:hidden">List</span>
          <span class="hidden sm:inline">All projects</span>
        </button>
        <button
          type="button"
          data-testid="legend-toggle"
          data-blocks
          aria-expanded={legend()}
          aria-label="Key to the sky"
          data-tip={legend() ? "Hide the key" : "What the stars, dust and lines mean"}
          class={`press pointer-events-auto ml-auto shrink-0 flex items-center gap-1.5 rounded-full px-3 py-2 font-display font-medium ${
            legend() ? "bg-gold text-ink" : "pj-glass text-starlight"
          }`}
          onClick={() => setLegend(!legend())}
        >
          <svg viewBox="0 0 20 20" class="w-4 h-4 max-sm:hidden" aria-hidden="true">
            <path d="M10 2.5 11.8 8l5.7.2-4.5 3.5 1.6 5.5L10 14l-4.6 3.2L7 11.7 2.5 8.2 8.2 8z" fill="currentColor" />
          </svg>
          <span class="max-sm:hidden">Key</span>
          <span class="sm:hidden w-4 text-center font-bold" aria-hidden="true">?</span>
        </button>
      </header>

      <Show when={listOpen()}>
        <ProjectList
          repos={projects.repos}
          picks={picks}
          query={query()}
          selected={selected()}
          phone={phone()}
          onQuery={setQuery}
          onPick={(i) => pick(i, true)}
          onClose={() => setListOpen(false)}
          searchRef={(el) => (search = el)}
        />
      </Show>

      <Show when={!(phone() && listOpen()) && repo()} keyed>
        {(r) => (
          <Card
            repo={r}
            star={star() === null ? null : r.commits[star()!]}
            phone={phone()}
            onClose={closeCard}
            onStep={step}
            onStar={(c) => {
              setStar(c);
              remember(r.index, c);
            }}
            stepLabel={stepLabel()}
            ref={(el) => (cardHeading = el)}
            frame={(el) => (cardEl = el)}
          />
        )}
      </Show>

      <Show when={!listOpen() && query().trim()}>
        <div data-blocks data-testid="filter-chip" class="pj-rise absolute z-20 left-3 sm:left-5 top-[72px] sm:top-[84px] flex items-center gap-1 rounded-full pj-glass pl-3.5 pr-1 py-1 text-sm font-semibold text-starlight">
          <span class="truncate max-w-[60vw]">
            Showing {filtered().length} {filtered().length === 1 ? "match" : "matches"} for “{query().trim()}”
          </span>
          <button
            type="button"
            aria-label="Clear the search"
            data-tip="Show every project again"
            data-kbd="Esc"
            class="w-7 h-7 rounded-full grid place-items-center hover:bg-white/10 transition-transform duration-300 ease-spring hover:rotate-90 active:scale-90"
            onClick={() => setQuery("")}
          >
            <svg viewBox="0 0 20 20" class="w-3.5 h-3.5" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
          </button>
        </div>
      </Show>

      <Show when={playing() && !repo() && u() < 1}>
        <div aria-hidden="true" class="absolute top-[18%] inset-x-0 text-center pointer-events-none z-10">
          <span data-blocks class="font-display font-semibold text-5xl sm:text-7xl text-starlight/80 tracking-wide drop-shadow-[0_4px_24px_rgba(0,0,0,.8)]">
            {formatMonth(timeline.toTime(u()))}
          </span>
        </div>
      </Show>

      <Show when={hint() && !repo()}>
        <div class="pj-rise absolute inset-x-0 bottom-[118px] z-10 flex justify-center pointer-events-none px-4">
          <p data-blocks class="pj-glass rounded-full px-5 py-2.5 text-sm font-semibold text-starlight/85 text-center">
            {coarse ? "Drag to look around, pinch to fly in, tap any glow" : "Move the mouse to look, scroll to fly in, click any glow. WASD drifts."}
          </p>
        </div>
      </Show>

      <Show when={legend() && !listOpen() && !(phone() && repo())}>
        <Legend phone={phone()} onClose={() => setLegend(false)} />
      </Show>

      <Popup tip={tip()} />

      <div
        data-blocks
        inert={phone() && (!!repo() || listOpen()) ? true : undefined}
        class={`absolute z-20 bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 w-[calc(100%-16px)] sm:w-[min(760px,calc(100%-40px))] transition-[opacity,transform] duration-500 ease-spring ${
          phone() && (repo() || listOpen()) ? "opacity-0 translate-y-6 pointer-events-none" : "opacity-100"
        } ${!phone() && repo() ? "[@media(max-height:500px)]:left-3 [@media(max-height:500px)]:translate-x-0 [@media(max-height:500px)]:w-[calc(100%-492px)]" : ""}`}
      >
        <Show when={intro()}>
          <div class="absolute -top-14 right-1 pj-in">
            <button
              type="button"
              data-testid="skip-intro"
              data-blocks
              data-tip="Skip to the whole sky"
              data-kbd="Esc"
              class="press press-gold rounded-full px-5 py-2 font-display font-medium text-ink"
              onClick={() => world?.skipIntro()}
            >
              Skip intro
            </button>
          </div>
        </Show>
        <Scrubber
          timeline={timeline}
          times={commitTimes}
          u={u()}
          playing={playing()}
          sound={sound()}
          onSeek={(v) => world?.seek(v)}
          onZoom={(d) => world?.zoomBy(d)}
          onReset={() => world?.resetView()}
          phone={phone()}
          beside={!phone() && !!repo()}
          onToggle={() => world?.togglePlay()}
          onSound={() => {
            setSound(!sound());
            world?.setSound(sound());
          }}
        />
      </div>
    </div>
  );
};

export default Projects;
