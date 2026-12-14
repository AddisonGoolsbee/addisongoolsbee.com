import { useLocation, useNavigate } from "@solidjs/router";
import { createEffect, createRenderEffect, createSignal, lazy, on, onCleanup, onMount, Show, Suspense, untrack } from "solid-js";
import Stylesheet from "../components/Stylesheet";
import liveCss from "../index.css?inline";
import { flatAway, loadProjects, prefetchProjects, setFlatAway, type FlatStage } from "./flat";

const Home = lazy(() => import("./Home"));
const Projects = lazy(loadProjects);

const PREFETCH_MS = 3000;

export default function Flat() {
  const location = useLocation<{ handoff?: unknown } | null>();
  const navigate = useNavigate();
  const atProjects = () => location.pathname.replace(/\/+$/, "") === "/projects";
  const [homeOn, setHomeOn] = createSignal(!untrack(atProjects));
  const [sphere, setSphere] = createSignal<FlatStage | null>(null);
  const [leaving, setLeaving] = createSignal(false);
  let page!: HTMLDivElement;
  let focus: Element | null = null;

  createRenderEffect(() => setFlatAway(!!sphere()));

  const root = () => page.querySelector<HTMLElement>(":scope > .sky");

  const done = () => {
    setSphere(null);
    setLeaving(false);
    if (focus instanceof HTMLElement && focus.isConnected) focus.focus({ preventScroll: true });
    focus = null;
  };

  const stage = (intro: FlatStage["intro"]): FlatStage => ({
    intro,
    page: () => page,
    root,
    mountHome: () => setHomeOn(true),
    leaving,
    home: () => navigate("/"),
    done,
  });

  createEffect(
    on(atProjects, (here, before) => {
      if (before === undefined) {
        if (here) setSphere(stage("cold"));
        return;
      }
      if (here === before) return;
      if (here) {
        if (sphere()) return void setLeaving(false);
        const zoom = homeOn() && !untrack(() => location.state?.handoff) && !!root();
        if (zoom) focus = document.activeElement;
        else setHomeOn(false);
        setSphere(stage(zoom ? "zoom" : "cold"));
      } else {
        setHomeOn(true);
        if (sphere()) setLeaving(true);
      }
    }),
  );

  onMount(() => {
    const t = setTimeout(prefetchProjects, PREFETCH_MS);
    onCleanup(() => clearTimeout(t));
  });

  return (
    <>
      <Stylesheet css={liveCss} />
      <div ref={page} data-flat-page data-flat-away={flatAway() ? "" : undefined}>
        <Show when={homeOn()}>
          <Home />
        </Show>
      </div>
      <Show when={sphere()} keyed>
        {(s) => (
          <Suspense>
            <Projects stage={s} />
          </Suspense>
        )}
      </Show>
    </>
  );
}
