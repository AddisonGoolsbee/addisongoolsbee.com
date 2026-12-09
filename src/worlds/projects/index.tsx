import { A } from "@solidjs/router";
import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, type Component } from "solid-js";
import Card from "./Card";
import { languageColor } from "./colors";
import { decode, formatDay, formatMonth, matches, type RawData } from "./data";
import raw from "./data/projects.json";
import { buildLayout } from "./layout";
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
const byFirst = [...projects.repos].sort((a, b) => a.first - b.first).map((r) => r.index);

const Projects: Component = () => {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const [phone, setPhone] = createSignal(window.innerWidth < 640);
  const [u, setU] = createSignal(calm ? 1 : 0);
  const [playing, setPlaying] = createSignal(!calm);
  const [intro, setIntro] = createSignal(!calm);
  const [ready, setReady] = createSignal(false);
  const [selected, setSelected] = createSignal(-1);
  const [star, setStar] = createSignal<number | null>(null);
  const [query, setQuery] = createSignal("");
  const [listOpen, setListOpen] = createSignal(false);
  const [hover, setHover] = createSignal<HoverInfo | null>(null);
  const [hint, setHint] = createSignal(false);
  const [sound, setSound] = createSignal(false);

  let canvas!: HTMLCanvasElement;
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

  const pick = (index: number | null, focusCard: boolean, commit: number | null = null) => {
    if (index !== null && selected() < 0) returnFocus = document.activeElement as HTMLElement | null;
    setStar(commit);
    setSelected(index ?? -1);
    world?.select(index);
    dismissHint();
    if (index !== null && phone()) setListOpen(false);
    if (index !== null && focusCard) queueMicrotask(() => cardHeading?.focus({ preventScroll: true }));
  };

  const closeCard = () => {
    pick(null, false);
    returnFocus?.focus({ preventScroll: true });
    returnFocus = null;
  };

  const step = (dir: 1 | -1) => {
    const i = byFirst.indexOf(selected());
    pick(byFirst[(i + dir + byFirst.length) % byFirst.length], true);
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
    if (calm) showHint();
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
        if (selected() >= 0) closeCard();
        else if (listOpen()) setListOpen(false);
        else if (intro()) world?.skipIntro();
        return;
      }
      if (field || e.metaKey || e.ctrlKey || e.altKey) return;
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

  const hoverCommit = createMemo(() => {
    const h = hover();
    return h ? { info: h, repo: projects.repos[h.repo], commit: projects.repos[h.repo].commits[h.commit] } : null;
  });

  const totals = `${projects.repos.length} projects, ${projects.commits.length.toLocaleString("en-US")} commits`;

  return (
    <div
      data-testid="projects"
      data-ready={String(ready())}
      data-time={u().toFixed(4)}
      data-playing={String(playing())}
      data-intro={String(intro())}
      data-selected={repo()?.name ?? ""}
      class="sky fixed inset-0 overflow-hidden text-starlight select-none"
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

      <Show when={hoverCommit()}>
        {(h) => (
          <div
            class="absolute z-20 pointer-events-none max-w-[280px] pj-glass rounded-2xl px-3.5 py-2.5 text-starlight"
            style={{ left: `${h().info.x}px`, top: `${h().info.y}px`, transform: "translate(-50%, calc(-100% - 16px))" }}
          >
            <span class="block font-semibold leading-snug break-words">{h().commit.subject}</span>
            <span class="flex items-center gap-1.5 mt-1 text-xs font-semibold text-starlight/60">
              <i class="block w-2 h-2 rounded-full" style={{ background: languageColor(h().commit.language || h().repo.language) }} />
              {h().repo.name}, {formatDay(h().commit.time)}
            </span>
          </div>
        )}
      </Show>

      <header class="pj-in absolute top-0 inset-x-0 z-20 flex items-start gap-3 p-4 sm:p-5 pointer-events-none">
        <A
          href="/"
          data-testid="projects-home"
          class="press paper pointer-events-auto shrink-0 flex items-center gap-1.5 rounded-full pl-3 pr-4 py-2 font-display font-medium text-ink"
        >
          <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          Home
        </A>
        <div class="min-w-0 pt-0.5">
          <h1 class="font-display font-semibold text-2xl sm:text-[1.7rem] leading-none text-starlight">
            Projects
          </h1>
          <p class="text-xs sm:text-sm font-semibold text-starlight/55 mt-1 truncate">{totals}</p>
        </div>
        <button
          type="button"
          data-testid="project-list-toggle"
          aria-expanded={listOpen()}
          aria-label="All projects"
          class={`press pointer-events-auto ml-auto shrink-0 flex items-center gap-2 rounded-full p-3 sm:pl-3.5 sm:pr-4 sm:py-2 font-display font-medium ${
            listOpen() ? "bg-gold text-ink" : "pj-glass text-starlight"
          }`}
          onClick={() => setListOpen(!listOpen())}
        >
          <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true">
            <path d="M4 5.5h12M4 10h12M4 14.5h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          </svg>
          <span class="hidden sm:inline">All projects</span>
        </button>
      </header>

      <Show when={listOpen()}>
        <ProjectList
          repos={projects.repos}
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
            ref={(el) => (cardHeading = el)}
            frame={(el) => (cardEl = el)}
          />
        )}
      </Show>

      <Show when={playing() && !repo() && u() < 1}>
        <div aria-hidden="true" class="absolute top-[18%] inset-x-0 text-center pointer-events-none z-10">
          <span class="font-display font-semibold text-5xl sm:text-7xl text-starlight/80 tracking-wide drop-shadow-[0_4px_24px_rgba(0,0,0,.8)]">
            {formatMonth(timeline.toTime(u()))}
          </span>
        </div>
      </Show>

      <Show when={hint() && !repo()}>
        <div class="pj-rise absolute inset-x-0 bottom-[118px] z-10 flex justify-center pointer-events-none px-4">
          <p class="pj-glass rounded-full px-5 py-2.5 text-sm font-semibold text-starlight/85 text-center">
            {coarse ? "Drag to look around, pinch to fly in, tap any glow" : "Drag to look around, scroll to fly in, click any glow. WASD drifts."}
          </p>
        </div>
      </Show>

      <div
        class={`absolute z-20 bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 w-[calc(100%-16px)] sm:w-[min(760px,calc(100%-40px))] transition-[opacity,transform] duration-500 ease-spring ${
          phone() && (repo() || listOpen()) ? "opacity-0 translate-y-6 pointer-events-none" : "opacity-100"
        }`}
      >
        <Show when={intro()}>
          <div class="absolute -top-12 right-1 pj-in">
            <button
              type="button"
              data-testid="skip-intro"
              class="press pj-glass rounded-full px-4 py-1.5 font-display font-medium text-starlight text-sm"
              onClick={() => world?.skipIntro()}
            >
              Skip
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
