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

import { profileSrc, partyModeActive, setRecursionLevel, recursionLevel } from "../utils/state";
import { printer } from "../utils/handlers";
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

  const sandwichURL = "/images/sandwich.webp";
  const printerURL = "/images/printer.png";

  const [topPoint, setTopPoint] = createSignal(window.innerHeight);
  const [imageLoaded, setImageLoaded] = createSignal(false);
  const [isProfileLoaded, setIsProfileLoaded] = createSignal(false);
  const [frontImage, setFrontImage] = createSignal<HTMLImageElement>();

  // Read initial recursion level from URL
  createEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const level = parseInt(params.get("recursion") || "0");
    const isMobile = window.innerWidth < 640;
    setRecursionLevel(Math.min(level, isMobile ? 10 : 10));
  });

  const handleRecursion = () => {
    const currentLevel = recursionLevel();
    const newLevel = Math.min(currentLevel + 1, 10);
    setRecursionLevel(newLevel);
    const url = new URL(window.location.href);
    url.searchParams.set("recursion", newLevel.toString());
    window.location.href = url.toString();

    // Force reload if we're already at max recursion
    if (currentLevel === 10) {
      window.location.reload();
    }
  };

  onMount(() => {
    const img = new Image();
    img.onload = () => setIsProfileLoaded(true);
    img.src = profileSrc();

    setTimeout(() => {
      const img = new Image();
      img.src = sandwichURL;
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
      <Show when={partyModeActive()}>
        <Party />
      </Show>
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
            <Moon image={frontImage()} />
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
