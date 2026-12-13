import { useSearchParams } from "@solidjs/router";
import { Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, type Component } from "solid-js";
import Card from "./Card";
import { languageColor } from "./colors";
import { decode, featured, listOrder, yearsActive, type RawData } from "./data";
import raw from "./data/projects.json";
import Popup, { type Tip } from "./Popup";
import ProjectList from "./ProjectList";
import { css } from "./style";
import { createWorld, type HoverInfo, type World } from "./world";
import HomePill from "../../components/HomePill";
import { dissolve, take } from "../../engine/handoff";

const projects = decode(raw as RawData);
const picks = featured(projects.repos, 8, "addisongoolsbee.com");
const CARD_W = 400;

const Projects: Component = () => {
  const handoff = take();
  const entry = handoff?.edge === "ring" ? handoff : null;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [params, setParams] = useSearchParams<{ project?: string }>();
  const linked = projects.repos.find((r) => r.name === params.project) ?? null;
  const [phone, setPhone] = createSignal(window.innerWidth < 640);
  const [ready, setReady] = createSignal(false);
  const [selected, setSelected] = createSignal(-1);
  const [query, setQuery] = createSignal("");
  const [listOpen, setListOpen] = createSignal(false);
  const [hover, setHover] = createSignal<HoverInfo | null>(null);
  const [control, setControl] = createSignal<Tip | null>(null);

  let canvas!: HTMLCanvasElement;
  let root!: HTMLDivElement;
  let cardHeading: HTMLElement | undefined;
  let search: HTMLInputElement | undefined;
  let cardEl: HTMLElement | undefined;
  let returnFocus: HTMLElement | null = null;
  let world: World | undefined;
  let pushed = false;

  const repo = () => (selected() >= 0 ? projects.repos[selected()] : null);

  const remember = (index: number | null) => {
    const r = index === null ? null : projects.repos[index];
    if (r?.name === params.project) return;
    if (!r && pushed) {
      pushed = false;
      history.back();
      return;
    }
    const opening = !!r && !params.project;
    setParams({ project: r?.name }, { replace: !opening });
    if (opening) pushed = true;
  };

  const show = (index: number | null) => {
    setSelected(index ?? -1);
    setHover(null);
    world?.select(index);
  };

  const pick = (index: number | null, focusCard: boolean) => {
    if (index !== null && selected() < 0) returnFocus = document.activeElement as HTMLElement | null;
    show(index);
    remember(index);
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
      repos: projects.repos,
      calm,
      entry,
      events: {
        select: (index) => pick(index, false),
        hover: setHover,
        ready: () => {
          setReady(true);
          dissolve();
        },
      },
    });
    if (linked) show(linked.index);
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
        else if (query()) setQuery("");
        return;
      }
      if (field || e.metaKey || e.ctrlKey || e.altKey) return;
      const free = target === document.body || target === canvas || !!target.closest("[data-testid=project-card]");
      if (selected() >= 0 && free && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        step(e.key === "ArrowLeft" ? -1 : 1);
        return;
      }
      if ((e.key === "r" || e.key === "R") && free) world?.resetView();
      else if ((e.key === "=" || e.key === "+") && free) world?.zoomBy(-0.2);
      else if (e.key === "-" && free) world?.zoomBy(0.2);
      else if (e.key === "/") {
        e.preventDefault();
        setListOpen(true);
        queueMicrotask(() => search?.focus());
      } else if (e.key === "[" && selected() >= 0) step(-1);
      else if (e.key === "]" && selected() >= 0) step(1);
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
      () => params.project,
      (name) => {
        if (!world) return;
        const r = projects.repos.find((x) => x.name === name) ?? null;
        if ((r?.index ?? -1) === selected()) return;
        if (!r) pushed = false;
        show(r?.index ?? null);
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
    world?.dispose();
    world = undefined;
  });

  createEffect(
    on([selected, listOpen, phone], () => {
      requestAnimationFrame(() => {
        if (!world) return;
        if (phone()) {
          const h = selected() >= 0 && cardEl ? cardEl.getBoundingClientRect().height : 0;
          world.setPanel(0, -h / 2, 0, h);
        } else {
          const right = selected() >= 0 ? CARD_W + 24 : 0;
          const left = listOpen() ? 350 : 0;
          world.setPanel((left - right) / 2, 0, left + right, 0);
        }
      });
    }),
  );

  const skyTip = createMemo((): Tip | null => {
    const h = hover();
    if (!h) return null;
    const r = projects.repos[h.repo];
    return {
      key: `tile:${h.repo}`,
      box: h.box,
      body: () => (
        <span data-testid="popup-tile" class="flex items-center gap-2 w-max max-w-full font-display text-base font-medium leading-tight">
          <i class="block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: languageColor(r.language) }} />
          <span class="break-words min-w-0">{r.name}</span>
          <span class="text-xs font-semibold text-starlight/50 shrink-0">{yearsActive(r)}</span>
        </span>
      ),
    };
  });

  const tipFor = (el: Element | null) => {
    const owner = el?.closest<HTMLElement>("[data-tip]");
    if (!owner?.dataset.tip) return null;
    const r = owner.getBoundingClientRect();
    const text = owner.dataset.tip;
    return {
      right: owner.dataset.tipSide === "right",
      key: `control:${text}`,
      box: [r.left, r.top, r.right, r.bottom] as Tip["box"],
      body: () => (
        <span data-testid="popup-control" class="block w-max max-w-full text-[0.8rem] font-semibold">
          {text}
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
      data-arrived={entry?.edge ?? ""}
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
        aria-label={`The inside of a sphere covered in pictures of Addison's public GitHub projects, ${totals}, in time order around you with the bigger ones at eye level. Use the project list to explore.`}
        class="absolute inset-0 w-full h-full touch-none outline-none focus-visible:shadow-[inset_0_0_0_3px_rgba(255,207,63,.55)]"
        style={{ cursor: "grab" }}
        tabindex="0"
      />

      <div aria-hidden="true" class="absolute inset-x-0 top-0 h-28 pointer-events-none bg-gradient-to-b from-space/90 to-transparent" />

      <header class="pj-in absolute top-0 inset-x-0 z-20 flex items-start gap-2 sm:gap-3 p-3 sm:p-5 pointer-events-none">
        <HomePill
          scene={() => root}
          toward="ring"
          testid="projects-home"
          class="press paper pointer-events-auto shrink-0 flex items-center gap-1.5 rounded-full pl-3 pr-4 py-2 font-display font-medium text-ink"
        >
          <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <span class="max-[359px]:sr-only">Home</span>
        </HomePill>
        <div class="min-w-0 pt-0.5">
          <h1 class="font-display font-semibold text-2xl sm:text-[1.7rem] leading-none text-starlight drop-shadow-[0_2px_10px_rgba(0,0,0,.8)]">Projects</h1>
          <p data-testid="projects-totals" class="text-xs sm:text-sm font-semibold text-starlight/60 mt-1 truncate drop-shadow-[0_2px_8px_rgba(0,0,0,.9)]">{totals}</p>
        </div>
        <button
          type="button"
          data-testid="project-list-toggle"
          aria-expanded={listOpen()}
          aria-label="All projects"
          data-tip={listOpen() ? "Hide the list" : "Search and browse every project"}
          class={`press pointer-events-auto ml-auto shrink-0 flex items-center gap-1.5 rounded-full px-3 sm:pl-3.5 sm:pr-4 py-2 font-display font-medium ${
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
            phone={phone()}
            onClose={closeCard}
            onStep={step}
            stepLabel={stepLabel()}
            ref={(el) => (cardHeading = el)}
            frame={(el) => (cardEl = el)}
          />
        )}
      </Show>

      <Popup tip={tip()} />
    </div>
  );
};

export default Projects;
