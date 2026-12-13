import { type Component, createSignal, For, onCleanup, onMount } from "solid-js";
import { unseal } from "../secrets/places";
import { Transition } from "solid-transition-group";
import { changelogVisible, toggleChangelog } from "../utils/state";
import { useLocation, useNavigate } from "@solidjs/router";

type Props = {
  handleRecursion?: () => void;
};

type VersionProps = {
  version: string;
  date?: string;
  description: string;
  changes: string[];
  url: string;
  onRecursionClick?: () => void;
};

const ChangelogInk = () => {
  const [ink, setInk] = createSignal("");
  onMount(() => void unseal("changelog-ink").then(setInk));
  return (
    <p data-testid="changelog-ink" class="text-abyss select-text text-xs text-center mt-2">
      {ink()}
    </p>
  );
};

const ChangelogVersionCard: Component<VersionProps> = (props) => {
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = props.url === "" ? location.pathname === "/" : location.pathname.endsWith(`/${props.url}`);

  return (
    <button
      data-testid={isActive ? "changelog-card-active" : "changelog-card"}
      class={`press px-4 pt-3 pb-3.5 select-none bg-night border-2 border-dusk/70 rounded-2xl mb-6 cursor-pointer block w-full text-left ${
        isActive ? "press-active" : ""
      }`}
      onClick={() => {
        const targetPath = props.url ? `/${props.url}` : "/";
        const shouldRecurse = props.onRecursionClick && location.pathname === targetPath;
        navigate(targetPath);
        if (shouldRecurse) props.onRecursionClick();
        toggleChangelog();
      }}
    >
      <div class="flex justify-between items-center flex-row">
        <p class="font-display text-xl font-semibold text-starlight">Version {props.version}</p>
        <p class="text-xs font-extrabold uppercase tracking-[0.08em] text-starlight/55">{props.date}</p>
      </div>
      <p class="text-sm font-bold text-lagoon">{props.description}</p>
      <ul class="list-outside list-disc marker:text-gold mt-2 text-sm pl-4 leading-snug">
        <For each={props.changes}>{(change) => <li class="text-starlight/85 mb-1 pl-0.5">{change}</li>}</For>
      </ul>
    </button>
  );
};

const Changelog: Component<Props> = (props) => {
  const changelogKeyframes = [{ transform: "translateX(100%)" }, { transform: "translateX(0%)" }];
  const changelogAnimation = { duration: 550, easing: "cubic-bezier(.22,1.2,.36,1)" };
  const dimmerKeyFrames = [{ opacity: "0" }, { opacity: "0.5" }];
  const dimmerAnimation = { duration: 600, easing: "ease-in-out" };

  const hold = (el: HTMLDivElement) => {
    const opener = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => el.querySelector<HTMLElement>("[data-testid=changelog-close]")?.focus({ preventScroll: true }));
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return toggleChangelog();
      if (e.key !== "Tab") return;
      const stops = [...el.querySelectorAll<HTMLElement>("button, a[href]")];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const edge = e.shiftKey ? 0 : stops.length - 1;
      if (at >= 0 && at !== edge) return;
      e.preventDefault();
      stops[e.shiftKey ? stops.length - 1 : 0].focus();
    };
    window.addEventListener("keydown", key);
    onCleanup(() => {
      window.removeEventListener("keydown", key);
      if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
    });
  };

  return (
    <>
      <Transition
        onEnter={(el, done) => {
          const a = el.animate(changelogKeyframes, changelogAnimation);
          a.finished.then(done);
        }}
        onExit={(el, done) => {
          const a = el.animate(changelogKeyframes, {
            ...changelogAnimation,
            direction: "reverse",
          });
          a.finished.then(done);
        }}
      >
        {changelogVisible() && (
          <div
            data-testid="changelog"
            class="fixed top-0 right-0 w-1/3 min-w-[330px] max-w-[100vw] h-full bg-abyss border-l-2 border-dusk/60 shadow-[-24px_0_70px_-16px_rgba(0,0,0,.7)] px-6 pt-5 pb-3 overflow-y-auto overflow-x-hidden scrollbar-dark max-h-fit z-[3000] text-starlight"
            ref={hold}
            role="dialog"
            aria-label="Changelog"
          >
            <button
              data-testid="changelog-close"
              onClick={toggleChangelog}
              aria-label="Close changelog"
              class="press absolute top-4 left-4 w-9 h-9 rounded-full bg-night border-2 border-dusk/70 text-starlight font-display font-medium text-lg leading-none"
            >
              ✕
            </button>
            <p class="w-fit mx-auto font-display font-semibold text-3xl text-lagoon mt-1 mb-6 after:block after:h-[3px] after:w-10 after:mx-auto after:mt-1.5 after:rounded-full after:bg-gold">
              Changelog
            </p>
            <p class="text-sm text-starlight/80 mb-7">
              Click the cards to see how the site used to be! The full source code is available on&nbsp;
              <a class="link link-dark" href="https://github.com/addisongoolsbee/addisongoolsbee.com" target="_blank">
                Github
              </a>
              .
            </p>
            <ChangelogVersionCard
              version="1.3"
              date="December 2026"
              description="Redesign"
              changes={["Deep space look with a calmer typeface", "Low-poly planets you can grab and throw"]}
              url=""
              onRecursionClick={props.handleRecursion}
            />
            <ChangelogVersionCard
              version="1.2"
              date="August 2025"
              description="Secrets"
              changes={[
                "Hidden secrets tab",
                "Encrypted password system",
                "One billion secrets (more or less)",
                "New blurb",
              ]}
              url="v1_2"
              onRecursionClick={props.handleRecursion}
            />
            <ChangelogVersionCard
              version="1.1"
              date="May 2025"
              description="Stuff"
              changes={[
                "Party mode",
                "Printer mode & pdf spoof",
                "Recursion mode",
                "Improved mobile layout",
                "High five button",
                "Google search improvements & analytics",
                "Hash-based navigation",
                "Miscellaneous improvements",
              ]}
              url="v1_1"
              onRecursionClick={props.handleRecursion}
            />
            <ChangelogVersionCard
              version="1.0"
              date="November 2023"
              description="Fully-functional MVP built in Solid.js"
              changes={[
                "Home page layout: cutout of myself on left, blurb on right",
                "Rewritten blurb",
                "Glowing dots in the background",
                "Changelog",
                "Site logo",
                "Blurb footer link icons with animations",
                "Responsive layout",
                "Initial page load animations",
                "Mobile layout",
                "Sandwich mode",
              ]}
              url="v1_0"
            />
            <ChangelogVersionCard
              version="0.2"
              date="October 2023"
              description="Host change, restarting from scratch"
              changes={[
                "addisongoolsbee.com repository created",
                "Hosting changed from Nixihost to GitHub Pages",
                "Domain name shennanigans",
                "Solid.js/TailwindCSS/Vite base for the website with a small message",
                "GitHub action for deploying site",
              ]}
              url="v0_2"
            />
            <ChangelogVersionCard
              version="0.1"
              date="August 2023"
              description="Template-based site created in 1 hour"
              changes={[
                "Domain name and hosting purchased from Nixihost",
                "cPanel template website",
                "Google Analytics",
              ]}
              url="v0_1"
            />
            <ChangelogInk />
          </div>
        )}
      </Transition>
      <Transition
        onEnter={(el, done) => {
          const a = el.animate(dimmerKeyFrames, dimmerAnimation);
          a.finished.then(done);
        }}
        onExit={(el, done) => {
          const a = el.animate(dimmerKeyFrames, {
            ...dimmerAnimation,
            direction: "reverse",
          });
          a.finished.then(done);
        }}
      >
        {changelogVisible() && (
          <div
            data-testid="changelog-dimmer"
            class="absolute w-full h-full top-0 left-0 bg-space z-[2500] opacity-50"
            onClick={toggleChangelog}
          ></div>
        )}
      </Transition>
    </>
  );
};
export default Changelog;
