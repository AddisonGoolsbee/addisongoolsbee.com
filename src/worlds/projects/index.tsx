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
import type { FlatStage } from "../../pages/flatStage";
import { grab, render } from "./snapshot";
import { follow, followers, frame, hide, matrix, outside, pin, rooted, settled } from "./zoom";

declare global {
  interface Window {
    __projects?: World["test"];
  }
}

const projects = decode(raw as RawData);
const picks = featured(projects.repos, 8, "addisongoolsbee.com");
const CARD_W = 400;
const TRIP_MS = 1000;
const FADE_MS = 250;
const TITLE = "Projects | Addison Goolsbee";

const Projects: Component<{ stage: FlatStage }> = (props) => {
  const stage = props.stage;
  const handoff = take();
  const entry = handoff?.edge === "ring" || handoff?.edge === "hall-well" ? handoff : null;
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
  let header!: HTMLElement;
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

  const page = stage.page();
  const outsiders = outside();
  onCleanup(outsiders.remove);
  const unfollow = follow(page);
  onCleanup(unfollow);
  let fades: Animation[] = [];
  const fade = (from: number, to: number, fill: FillMode) => {
    fades = [page, ...followers()].map((el) => el.animate([{ opacity: from }, { opacity: to }], { duration: FADE_MS, fill }));
    return Promise.all(fades.map((a) => a.finished));
  };
  const unfade = () => fades.splice(0).forEach((a) => a.cancel());
  let title = document.title;
  let pinned = stage.intro === "zoom" && !calm;

  const place = (quad: number[], front: boolean) => {
    if (!pinned) return;
    page.style.transform = matrix(quad, window.innerWidth, window.innerHeight);
    hide(page, !front);
    page.toggleAttribute("inert", true);
  };

  const chrome = () => [header, document.querySelector<HTMLElement>("[data-testid=projects-home]")].filter((el): el is HTMLElement => !!el);
  const showChrome = (ms: number, delay: number) => chrome().forEach((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, delay, fill: "both" }));
  const hideChrome = (ms: number) => chrome().forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: "forwards" }));

  const snap = (home: HTMLElement) =>
    world!.shoot(async (g, x, y, w, h) => {
      const shot = await new Promise<ReturnType<typeof grab>>((done) => requestAnimationFrame(() => done(grab(home, Math.min(1, w / window.innerWidth)))));
      await render(home, shot, g, x, y, w, h);
    });

  const toSphere = async () => {
    const w = world!;
    if (calm) {
      hide(page, false);
      w.pin(false);
      void w.travel("sphere", 0);
      await Promise.all([snap(stage.root()!), w.pictured()]);
      await frame();
      if (stage.leaving()) return;
      showChrome(FADE_MS, 0);
      await fade(1, 0, "forwards");
      if (stage.leaving()) return;
      hide(page, true);
      outsiders.hide();
      return;
    }
    pinned = true;
    w.pin(true);
    showChrome(TRIP_MS * 0.35, TRIP_MS * 0.65);
    if (!(await w.travel("sphere", TRIP_MS))) return;
    await snap(stage.root()!);
    await frame();
    if (stage.leaving()) return;
    pinned = false;
    w.pin(false);
    hide(page, true);
    outsiders.hide();
  };

  const toPage = async () => {
    const w = world!;
    document.title = title;
    setListOpen(false);
    setControl(null);
    if (selected() >= 0) show(null);
    hideChrome(150);
    stage.mountHome();
    const home = await rooted(stage.root);
    if (!stage.leaving()) return;
    if (calm) {
      pinned = false;
      w.pin(false);
      pin(page, true);
      page.style.removeProperty("transform");
      unfade();
      hide(page, false);
      await fade(0, 1, "backwards");
      pin(page, false);
    } else {
      pin(page, true);
      const q = w.homeQuad();
      pinned = true;
      page.style.opacity = "0";
      page.style.willChange = "transform, opacity";
      place(q.quad, q.front);
      w.pin(true);
      const decoded = Promise.all(Array.from(home.querySelectorAll("img"), (img) => img.decode().catch(() => undefined)));
      for (let i = 0; i < 3; i++) await frame();
      await decoded;
      page.style.opacity = "";
      if (!stage.leaving()) return;
      if (!(await w.travel("page", TRIP_MS))) return;
      pinned = false;
      w.pin(false);
      page.style.transform = "none";
      await frame();
      await frame();
      if (!stage.leaving()) return;
      pin(page, false);
    }
    if (!stage.leaving() || !home.isConnected) return;
    hide(page, false);
    outsiders.remove();
    unfollow();
    stage.done();
  };

  createEffect(
    on(
      stage.leaving,
      (out, before) => {
        if (!world) return;
        if (out) void toPage();
        else if (before) {
          document.title = TITLE;
          void toSphere();
        }
      },
      { defer: true },
    ),
  );

  onMount(() => {
    if (stage.intro === "zoom") {
      pin(page, true);
      outsiders.fade();
    } else {
      pin(page, true);
      hide(page, true);
      outsiders.hide();
    }
    world = createWorld({
      canvas,
      repos: projects.repos,
      calm,
      entry,
      fromPage: stage.intro === "zoom",
      events: {
        select: (index) => pick(index, false),
        hover: setHover,
        ready: () => {
          setReady(true);
          dissolve();
        },
        home: () => stage.home(),
        pinned: place,
      },
    });
    if (linked) show(linked.index);
    document.title = TITLE;
    onCleanup(() => {
      unfade();
      pin(page, false);
      hide(page, false);
      document.title = title;
    });
    if (stage.leaving()) void toPage();
    else if (stage.intro === "zoom") {
      chrome().forEach((el) => (el.style.opacity = "0"));
      void toSphere().then(() => chrome().forEach((el) => (el.style.opacity = "")));
    } else
      void (async () => {
        await frame();
        await frame();
        stage.mountHome();
        const home = await rooted(stage.root);
        if (!stage.leaving() && document.title !== TITLE) {
          title = document.title;
          document.title = TITLE;
        }
        await settled(home);
        await frame();
        if (world && home.isConnected) await snap(home);
      })();
    const onResize = () => {
      setPhone(window.innerWidth < 640);
      world?.resize();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(canvas);
    window.addEventListener("orientationchange", onResize);
    const onKey = (e: KeyboardEvent) => {
      if (stage.leaving()) return;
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
    window.__projects = world!.test;
    onCleanup(() => delete window.__projects);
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
      class="sky fixed inset-0 z-0 overflow-hidden text-starlight select-none"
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
        class="absolute inset-0 w-full h-full touch-none outline-none focus-visible:ring-on"
        style={{ cursor: "grab" }}
        tabindex="0"
      />

      <header ref={header} class="pj-in absolute top-0 inset-x-0 z-20 flex items-start gap-2 sm:gap-3 p-3 sm:p-5 pointer-events-none">
        <HomePill scene={() => root} testid="projects-home" leave={stage.home} />
        <div class="sheet min-w-0 rounded-2xl px-3 py-1.5 sm:px-3.5 sm:py-2">
          <h1 class="font-display font-semibold text-xl sm:text-2xl leading-none">Projects</h1>
          <p data-testid="projects-totals" class="text-xs font-semibold text-moonlit/75 mt-1 truncate">{totals}</p>
        </div>
        <button
          type="button"
          data-testid="project-list-toggle"
          aria-expanded={listOpen()}
          aria-label="All projects"
          data-tip={listOpen() ? "Hide the list" : "Search and browse every project"}
          class={`pill press pointer-events-auto ml-auto shrink-0 gap-1.5 ${
            listOpen() ? "pill-gold px-[9px] sm:pl-[11px] sm:pr-[13px] py-[5px]" : "px-3 sm:pl-3.5 sm:pr-4 py-2"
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
