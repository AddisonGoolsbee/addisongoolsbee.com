import { onMount, type Component, onCleanup, createSignal, Show, createEffect } from "solid-js";
import { useLocation } from "@solidjs/router";
import Particles from "../components/Particles";
import Starfield from "../components/Starfield";
import Blurb from "../components/Blurb";
import Changelog from "../components/Changelog";
import Navbar from "../components/Navbar";
import { useCanonical } from "../utils/canonical";
import Party, { partyShowing } from "../components/Party";
import RecursiveImageStack from "../components/RecursiveImageStack";
import ParticlePortrait from "../features/portrait/ParticlePortrait";
import Moon from "../features/moon/Moon";
import Planets from "../features/space/Planets";
import Destinations from "../features/space/Destinations";
import Cord from "../features/collapse/Cord";
import BackstageCorner from "../features/backstage/Corner";
import { take } from "../engine/handoff";
import { keys } from "../secrets/keys";
import { hidePlaces, printBack } from "../secrets/places";
import { look } from "../secrets/look";
import { sizeOf } from "../secrets/render";
import { settleCard } from "../features/space/settle";
import { takePointArrival } from "../features/space/arrive";

import { profileSrc, partyModeActive, setRecursionLevel, recursionLevel, MAX_RECURSION } from "../utils/state";
import { preloadSandwich, printer, showPortraitNow } from "../utils/handlers";
import LookDriver, { applyLookNow } from "../secrets/Driver";
import LookDefs from "../secrets/LookDefs";
import KumquatHint from "../components/KumquatHint";
import HomeSpots from "../secrets/spots/HomeSpots";
import { FrontProps } from "../secrets/spots/Props";
import PlantSpot from "../features/plant/PlantSpot";

const Home: Component = () => {
  useCanonical();
  applyLookNow();
  const arrival = take();
  let sky!: HTMLDivElement;
  let veil: HTMLDivElement | undefined;
  const point = takePointArrival();
  const [entering, setEntering] = createSignal(point);
  onMount(() => {
    if (arrival?.edge === "card") void settleCard(sky);
    if (point) void enter();
  });
  const frame = () => new Promise((done) => requestAnimationFrame(done));
  const mounted = () =>
    new Promise<void>((done) => {
      const card = () => sky.querySelector("[data-testid=blurb]");
      if (card()) return done();
      const watch = new MutationObserver(() => card() && (watch.disconnect(), done()));
      watch.observe(sky, { childList: true, subtree: true });
    });
  const enter = async () => {
    await mounted();
    await frame();
    await frame();
    const stars = sky.querySelector<HTMLElement>("[data-testid=starfield]")!;
    const timing = { duration: 650, easing: "cubic-bezier(.3,0,.4,1)", fill: "both" } as const;
    const fade = stars.animate([{ opacity: 0 }, { opacity: 1 }], timing);
    veil!.animate([{ opacity: 1 }, { opacity: 0 }], timing);
    await fade.finished;
    setEntering(false);
    fade.cancel();
  };
  let imgRef;
  let hats: HTMLDivElement | undefined;
  const frameClass = () =>
    `absolute -bottom-1 flex items-end left-1/2 transform -translate-x-1/2 transition-all duration-1000 ease-in-out ${partyModeActive() ? "sm:left-1/2" : "sm:left-[min(22%,36dvh)]"}`;
  const frameStyle = () => ({ width: `${(500 / 6) * sizeOf(look().filters)}%`, height: `${90 * sizeOf(look().filters)}%` });
  const follow = new MutationObserver(([m]) => {
    const style = (m.target as HTMLElement).getAttribute("style");
    if (!hats) return;
    if (style === null) hats.removeAttribute("style");
    else hats.setAttribute("style", style);
  });
  onCleanup(() => follow.disconnect());

  const printerURL = "/images/printer.png";

  const [topPoint, setTopPoint] = createSignal(window.innerHeight);
  const [imageLoaded, setImageLoaded] = createSignal(false);
  const [isProfileLoaded, setIsProfileLoaded] = createSignal(false);
  const [frontImage, setFrontImage] = createSignal<HTMLImageElement>();

  const fromUrl = new URLSearchParams(window.location.search).get("recursion");
  if (fromUrl !== null) setRecursionLevel(Number(fromUrl));
  const location = useLocation();
  createEffect(() => {
    const level = recursionLevel();
    if (location.pathname !== "/") return;
    const url = new URL(window.location.href);
    if (level) url.searchParams.set("recursion", String(level));
    else url.searchParams.delete("recursion");
    if (url.href !== window.location.href) history.replaceState(history.state, "", url);
  });

  const handleRecursion = () => {
    if (recursionLevel() >= MAX_RECURSION) return window.location.reload();
    setRecursionLevel(recursionLevel() + 1);
  };

  onMount(() => {
    const img = new Image();
    img.onload = () => setIsProfileLoaded(true);
    img.src = profileSrc();

    setTimeout(() => {
      preloadSandwich();
      const printerImg = new Image();
      printerImg.src = printerURL;
    }, 0);

    window.addEventListener("resize", updateTopPoint);
    window.addEventListener("beforeprint", handlePrint);
    updateTopPoint();

    onCleanup(hidePlaces());

    console.log("blurry face");
  });

  onCleanup(() => {
    window.removeEventListener("resize", updateTopPoint);
    window.removeEventListener("beforeprint", handlePrint);
  });

  const [back, setBack] = createSignal<string[]>([]);
  const handlePrint = () => {
    const t = printBack();
    if (t) setBack(look().persona.id === "printer" ? [t.plain, t.printer] : [t.plain]);
    showPortraitNow(printerURL);
    printer();
  };

  const updateTopPoint = () => {
    if (imgRef) {
      const rect = imgRef.getBoundingClientRect();
      if (window.innerWidth >= 640) {
        setTopPoint(0);
      } else {
        setTopPoint(rect.height);
      }
    }
  };

  const onImageLoad = () => {
    updateTopPoint();
    setImageLoaded(true);
  };

  return (
    <div ref={sky} data-enter={entering() ? "point" : undefined} class="sky h-[100dvh] overflow-hidden relative">
      <Show when={entering()}>
        <div ref={veil} data-enter-veil class="absolute inset-0 bg-space" />
      </Show>
      <LookDriver />
      <LookDefs />
      <Starfield />
      <KumquatHint />
      <Party />
      <Particles />
      <Planets />
      <Destinations />

      <Navbar handleRecursion={handleRecursion} />

      <Show when={isProfileLoaded()}>
        <div ref={(el) => follow.observe(el, { attributes: true, attributeFilter: ["style"] })} data-party-plane class="absolute inset-0 z-[500] overflow-clip pointer-events-none">
          <div class={`${frameClass()} z-[500] pointer-events-auto`} style={frameStyle()}>
            <Show when={!partyModeActive() && !partyShowing()}>
              <Moon image={frontImage()} />
            </Show>
            <RecursiveImageStack src={profileSrc()} ref={imgRef} onLoad={onImageLoad} firstImageRef={setFrontImage} />
          </div>
        </div>
      </Show>
      <ParticlePortrait image={frontImage()} />
      <Show when={isProfileLoaded()}>
        <div ref={hats} data-hat-plane class="absolute inset-0 z-[551] pointer-events-none">
          <div class={frameClass()} style={frameStyle()}>
            <div class="relative w-full h-full">
              <FrontProps image={frontImage()} />
            </div>
          </div>
        </div>
      </Show>
      <HomeSpots image={frontImage()} />
      <PlantSpot page={sky} />
      <Show when={imageLoaded()}>
        <Blurb imgTop={topPoint()} />
      </Show>
      <Changelog handleRecursion={handleRecursion} />
      <Show when={back().length}>
        <section aria-hidden="true" class="hidden print:flex flex-col items-center justify-center gap-6 h-screen break-before-page text-ink font-display text-7xl">
          {back().map((line) => (
            <p>{line}</p>
          ))}
        </section>
      </Show>
      <Show when={keys().has("cord")}>
        <Cord />
      </Show>
      <Show when={keys().has("backstage")}>
        <BackstageCorner arrive={arrival?.edge === "stage-door" || arrival?.edge === "mouse-hole" ? arrival.edge : undefined} />
      </Show>
    </div>
  );
};

export default Home;
