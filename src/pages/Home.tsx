import { onMount, type Component, onCleanup, createSignal, Show, createEffect } from "solid-js";
import Particles from "../components/Particles";
import Starfield from "../components/Starfield";
import Blurb from "../components/Blurb";
import Changelog from "../components/Changelog";
import Navbar from "../components/Navbar";
import { useCanonical } from "../utils/canonical";
import Party from "../components/Party";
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
import { settleCard } from "../features/space/settle";

import { profileSrc, partyModeActive, setRecursionLevel, recursionLevel, MAX_RECURSION } from "../utils/state";
import { preloadSandwich, printer } from "../utils/handlers";
import LookDriver, { applyLookNow } from "../secrets/Driver";
import LookDefs from "../secrets/LookDefs";
import KumquatHint from "../components/KumquatHint";
import SecretMessage from "../components/SecretMessage";
import HomeSpots from "../secrets/spots/HomeSpots";

const Home: Component = () => {
  useCanonical();
  applyLookNow();
  const arrival = take();
  let sky!: HTMLDivElement;
  onMount(() => {
    if (arrival?.edge === "card") void settleCard(sky);
  });
  let imgRef;

  const printerURL = "/images/printer.png";

  const [topPoint, setTopPoint] = createSignal(window.innerHeight);
  const [imageLoaded, setImageLoaded] = createSignal(false);
  const [isProfileLoaded, setIsProfileLoaded] = createSignal(false);
  const [frontImage, setFrontImage] = createSignal<HTMLImageElement>();

  const fromUrl = new URLSearchParams(window.location.search).get("recursion");
  if (fromUrl !== null) setRecursionLevel(Number(fromUrl));
  createEffect(() => {
    const level = recursionLevel();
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

    fetch("/suspicious.json");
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
    <div ref={sky} class="sky h-[100dvh] overflow-hidden relative">
      <LookDriver />
      <LookDefs />
      <Starfield />
      <KumquatHint />
      <SecretMessage />
      <Party />
      <Particles />
      <Planets />
      <Destinations />

      <Navbar handleRecursion={handleRecursion} />

      <Show when={isProfileLoaded()}>
        <div data-party-plane class="absolute inset-0 z-[500] pointer-events-none">
          <div
            class={`absolute w-5/6 h-9/10 -bottom-1 flex items-end left-1/2 transform -translate-x-1/2 transition-all duration-1000 ease-in-out z-[500] pointer-events-auto ${
              partyModeActive() ? "sm:left-1/2" : "sm:left-[min(22%,36dvh)]"
            }`}
          >
            <Show when={!partyModeActive()}>
              <Moon image={frontImage()} />
            </Show>
            <RecursiveImageStack src={profileSrc()} ref={imgRef} onLoad={onImageLoad} firstImageRef={setFrontImage} />
          </div>
        </div>
      </Show>
      <ParticlePortrait image={frontImage()} />
      <HomeSpots image={frontImage()} />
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
