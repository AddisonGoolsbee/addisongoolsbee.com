import { createSignal, type Component, createEffect, createMemo, onMount, onCleanup, Show, Switch, Match } from "solid-js";
import { FaBrandsLinkedin, FaBrandsGithub } from "solid-icons/fa";
import { FiMail, FiFileText } from "solid-icons/fi";
import BlurbButton from "./BlurbButton";

import {
  blurbStart,
  blurbType,
  changelogVisible,
  myName,
  partyModeActive,
  setChangelogVisible,
} from "../utils/state";
import HighFiveButton from "./HighFiveButton";
import { sandwich, showSecretMessage } from "../utils/handlers";
import { nudgePortrait } from "../features/portrait/bus";
import { look } from "../secrets/look";
import { nameCss } from "../secrets/render";
import NameIs from "../secrets/spots/NameIs";
import { bold, italic, undone } from "../secrets/spots/shortcuts";
import SecretsPage from "../secrets/spots/SecretsPage";
import { cardSpan } from "../features/space/layout";
import SpeedClapPanel from "../features/speedclap/SpeedClapPanel";
import { SPEED_CLAPPER, SPEED_CLAPPER_STORY, type Run } from "../features/speedclap/constants";

const isRainbowName = () => look().nameStyles.includes("rainbow");
const someoneElse = () => look().persona.id !== "default" && !!look().persona.blurb && look().persona.name !== "Addison Goolsbee";

type Props = {
  imgTop: number;
};

export const GREETING = "Howdy!";

const greeted = (text: string) =>
  text.startsWith(GREETING) ? (
    <>
      <span data-greeting>{GREETING}</span>
      {text.slice(GREETING.length)}
    </>
  ) : (
    text
  );

const Story = (props: { story: Run[][]; shown: number; class: string; classList: Record<string, boolean> }) => {
  const starts = props.story.map((_, i) => props.story.slice(0, i).reduce((n, p) => n + p.reduce((m, r) => m + r.text.length, 0) + 1, 0));
  const cut = (runs: Run[], room: number) => {
    let left = room;
    return runs.flatMap((r) => {
      const text = r.text.slice(0, Math.max(0, left));
      left -= r.text.length;
      if (!text) return [];
      return [r.href ? <a href={r.href} class="link" target="_blank">{text}</a> : greeted(text)];
    });
  };
  return (
    <div data-testid="blurb-start" class={props.class} classList={props.classList}>
      {props.story.map((runs, i) => (
        <p class="mb-4">{cut(runs, props.shown - starts[i])}</p>
      ))}
    </div>
  );
};

export const defaultBlurbStart =
  "Howdy! I'm an Amazon software engineer living in Seattle with a love for building stuff. I've made web apps, video games, physical gadgets, five gallon water jug 'art installations', and more.";

const Blurb: Component<Props> = (props) => {
  const [windowWidth, setWindowWidth] = createSignal(window.innerWidth);
  const [windowHeight, setWindowHeight] = createSignal(window.innerHeight);
  const [partyUnlocked, setPartyUnlocked] = createSignal(false);
  const [rainbowOffset, setRainbowOffset] = createSignal(0);
  const [popped, setPopped] = createSignal(false);
  const [showSecretHint, setShowSecretHint] = createSignal(false);
  let secretTimer: number | undefined;
  onCleanup(() => secretTimer && clearTimeout(secretTimer));

  const isMobile = () => windowWidth() < 640;
  let scrollableContainerRef: HTMLDivElement;
  const [more, setMore] = createSignal(false);
  const [scrolled, setScrolled] = createSignal(false);
  const [gutter, setGutter] = createSignal(0);

  const watchEdges = (box: HTMLDivElement) => {
    scrollableContainerRef = box;
    const check = () => {
      setMore(box.scrollHeight - box.scrollTop - box.clientHeight > 4);
      setScrolled(box.scrollTop > 4);
      setGutter(box.offsetWidth - box.clientWidth);
    };
    const ro = new ResizeObserver(check);
    const watch = () => {
      ro.disconnect();
      ro.observe(box);
      for (const child of box.children) ro.observe(child);
    };
    const mo = new MutationObserver(watch);
    mo.observe(box, { childList: true });
    queueMicrotask(watch);
    box.addEventListener("scroll", check, { passive: true });
    onCleanup(() => {
      ro.disconnect();
      mo.disconnect();
      box.removeEventListener("scroll", check);
    });
  };

  createEffect(() => {
    blurbType();
    scrollableContainerRef?.scrollTo({ top: 0 });
  });

  const RainbowText = (props: { text: string; additionalClasses?: string; onClick?: () => void; testId?: string; style?: Record<string, string> }) => (
    <span
      data-testid={props.testId}
      class={`inline-block font-semibold ${props.additionalClasses || ""}`}
      onClick={props.onClick}
      style={{ display: "inline-flex", ...props.style }}
    >
      {props.text.split("").map((char, i) => (
        <span
          style={{
            color: `hsl(${(i * 360) / props.text.length + rainbowOffset()}, 80%, 50%)`,
            "white-space": "pre",
          }}
        >
          {char}
        </span>
      ))}
    </span>
  );

  createEffect(() => {
    if (partyModeActive() || partyUnlocked()) {
      setPartyUnlocked(true);
      const element = document.querySelector(".blurb-container");
      if (partyModeActive()) {
        element?.classList.remove("grow-animation");
        element?.classList.add("shrink-animation");
      } else {
        element?.classList.remove("shrink-animation");
        element?.classList.add("grow-animation");
      }
    }
  });

  const rainbowOn = createMemo(isRainbowName);
  createEffect(() => {
    if (!rainbowOn()) return;
    let id = 0;
    const animate = () => {
      setRainbowOffset((prev) => (prev + 2) % 360);
      id = requestAnimationFrame(animate);
    };
    id = requestAnimationFrame(animate);
    onCleanup(() => cancelAnimationFrame(id));
  });

  onMount(() => {
    nudgePortrait();

    const handleResize = () => {
      setWindowWidth(window.innerWidth);
      setWindowHeight(window.innerHeight);
    };
    window.addEventListener("resize", handleResize);
    onCleanup(() => window.removeEventListener("resize", handleResize));
  });

  const span = () => {
    if (isMobile()) return undefined;
    const { left, right } = cardSpan(windowWidth(), windowHeight());
    return { "margin-left": `${left}px`, "margin-right": `${windowWidth() - right}px`, "max-width": `${right - left}px` };
  };

  let first = true;
  createEffect(() => {
    blurbStart();

    if (first) {
      first = false;
      return;
    }

    setPopped(true);
    scrollableContainerRef?.scrollTo({ top: 0, behavior: "smooth" });

    const id = setTimeout(() => setPopped(false), 500);
    onCleanup(() => clearTimeout(id));
  });

  const clapUp = () => isMobile() && look().persona.id !== SPEED_CLAPPER;

  const below = () => ({ "order-1": clapUp() });

  const DefaultBlurb = () => (
    <div>
      <div class="px-5p pb-5p pt-[3.5%]" classList={{ "flex flex-col": clapUp() }}>
        <p class="font-display text-[1.7rem] sm:text-[2.2rem] font-medium leading-tight text-center sm:text-left">
          My name is
          {isMobile() ? <br /> : <span style={{ display: "inline-block", width: "0.3em" }}></span>}
          {isRainbowName() ? (
            <RainbowText
              text={myName()}
              testId="name"
              additionalClasses="cursor-pointer"
              style={nameCss(look().nameStyles)}
              onClick={sandwich}
            />
          ) : (
            <span
              data-testid="name"
              class={`text-turquoise inline-block font-semibold rounded-lg cursor-pointer ${
                popped() ? "animate-pop-blurb" : ""
              }`}
              style={nameCss(look().nameStyles)}
              onClick={sandwich}
            >
              {myName()}
            </span>
          )}
        </p>
        <NameIs />
        <div class="h-[2px] rounded-full bg-ink/10 w-full mt-3 mb-4 sm:mt-4 sm:mb-5"></div>
        <Show
          when={look().persona.id === SPEED_CLAPPER}
          fallback={
            <p data-testid="blurb-start" class="mb-4 rounded-md" classList={{ "animate-pop-blurb": popped(), ...below() }}>
              {blurbStart().startsWith(GREETING) ? (
                <>
                  <span data-greeting>{GREETING}</span>
                  {blurbStart().slice(GREETING.length, Math.max(GREETING.length, blurbStart().length - undone()))}
                </>
              ) : (
                blurbStart().slice(0, Math.max(0, blurbStart().length - undone()))
              )}
            </p>
          }
        >
          <Story story={SPEED_CLAPPER_STORY} shown={blurbStart().length - undone()} class="rounded-md" classList={{ "animate-pop-blurb": popped(), ...below() }} />
        </Show>
        <Show when={look().persona.id === SPEED_CLAPPER}>
          <SpeedClapPanel />
        </Show>
        <Show when={!someoneElse()}>
          <p class="mb-4" classList={below()}>
            When I'm not coding, you might find me hiking, juggling, foraging for mushrooms,{" "}
            <span class="text-xs">or locked away in a dark room playing video games.</span> I've also co-founded a soap
            company, created a viral{" "}
            <a
              href="https://yaledailynews.com/blog/2025/04/13/yales-facemash-students-react-to-site-ranking-yalies-popularity/"
              class="link"
              target="_blank"
            >
              popularity ranking website
            </a>
            , led the{" "}
            <a href="https://yalecomputersociety.org" class="link" target="_blank">
              Yale Computer Society
            </a>
            , and danced on stage with{" "}
            <a href="https://campuspress.yale.edu/danceworks/" class="link" target="_blank">
              Danceworks
            </a>
            . Oh, and I <em>love</em>{" "}
            <span
              data-testid="easter-eggs"
              class="cursor-pointer"
              onClick={() => {
                showSecretMessage("Have you found the secrets tab?");
              }}
            >
              easter eggs.
            </span>
          </p>
        </Show>
        <p class="mb-4" classList={below()}>
          Feeling nostalgic? You can interact with{" "}
          <button type="button" onClick={() => setChangelogVisible(!changelogVisible())} class="link">
            past versions of the site
          </button>{" "}
          in the changelog menu.
        </p>

        <div class="clap-room relative flex justify-center sm:mt-5" classList={{ "mt-6": !clapUp(), "mt-2 mb-4": clapUp() }}>
          <HighFiveButton key="highfive" />
        </div>
      </div>
      <p class="italic bottom-0 text-muted font-semibold text-[0.6rem] sm:text-xs text-center px-2 pb-2">
        This website has a few hidden secrets, try clicking my name
      </p>
    </div>
  );

  const SecretsBlurb = () => {
    let title!: HTMLParagraphElement;
    onMount(() => void import("../secrets/spots/chains").then((m) => m.startCookies()));
    return (
    <div class="p-5p">
      <p ref={title} class="font-display text-[1.7rem] sm:text-[2.2rem] font-medium leading-tight text-center sm:text-left">
        {isRainbowName() ? (
          <RainbowText text="Secrets" />
        ) : (
          <span class={`text-turquoise inline-block font-semibold`}>Secrets</span>
        )}
      </p>
      <div class="h-[2px] rounded-full bg-ink/10 w-full mt-3 mb-4 sm:mt-4 sm:mb-5"></div>
      <p class="mb-4">
        Nice job finding this! I've filled my website with a <em>lot</em> of secrets. Can you uncover them all?
      </p>
      <p class="mb-4">
        Most secrets are unlocked with a password—try typing 'bicycle man'.
        <span data-phone-hint class="hidden [@media(hover:none)_and_(pointer:coarse)]:inline">
          {" "}If you're on a phone, triple tap me to summon the keyboard, but beware, some puzzles can only be solved on a computer.
        </span>
      </p>
      {/* <p class="mb-4">
        Some secrets require a bit of technical know-how. Hover over a tech-hint
        to reveal a 🛠️ icon. Try it out:{" "}
        <span title="🛠️">there exists a secret buried in a network request</span>
      </p> */}
      <p>
        To keep you on the right trail, here's where <em>not</em> to look:
      </p>
      <ul class="space-y-2 ml-4 mt-2 mb-4">
        <li>
          <span class="font-bold">The Code:</span> Everything is encrypted, no clues are in the code or previous
          commits.
          {/* <span class="italic text-gray-400 text-xs" title="🛠️">
            Except for one.
          </span> */}
        </li>
        <li>
          <span class="font-bold">Previous Versions:</span> Older versions of the website in the changelog have no extra
          hints.
        </li>
        <li>
          <span class="font-bold">Other Websites:</span> It's all here unless a hint says otherwise.
        </li>
      </ul>
      <p class="mb-4">Type the name of the thing above my head, then give it a few clicks.</p>
      <p class="mb-4">Put the site back to normal with 'tidy'. Your finds stay put. I recommend having your sound on.</p>
      <p>
        Maybe there are some secrets hidden in this very window...&nbsp;
        <span class="text-transparent select-text secret-select">garbfpamfrlms</span>
      </p>
      <SecretsPage title={title} />
    </div>
    );
  };

  return (
    <div
      class={`absolute top-[75px] sm:top-0 flex flex-row items-start justify-end sm:bottom-0 sm:h-full sm:items-center`}
      style={{
        transition: "bottom 1s ease-out",
        bottom: `${props.imgTop + 10}px`,
      }}
    >
      <div
        data-testid="blurb"
        style={span()}
        class="blurb-container w-full max-h-full flex flex-col overflow-hidden rounded-3xl animate-pop-in transition-all z-[600] sm:max-h-[75dvh] mx-6 sm:mx-0">
        <div class="paper relative z-10 flex-grow min-h-0 flex flex-col">
          <div
            ref={watchEdges}
            data-more={more() && blurbType() !== "secrets" ? "1" : undefined}
            data-scrolled={scrolled() && blurbType() !== "secrets" ? "1" : undefined}
            class={`blurb-scroll text-ink text-sm sm:text-base [@media(min-width:1536px)_and_(min-height:1000px)]:text-lg leading-relaxed flex-grow min-h-0 overflow-y-auto ${blurbType() === "secrets" ? "overflow-x-auto no-scrollbar" : "overflow-x-hidden scrollbar-custom"} ${bold() ? "font-bold" : ""} ${italic() ? "italic" : ""} max-h-fit flex flex-col justify-between`}
          >
            <Switch fallback={<DefaultBlurb />}>
              <Match when={blurbType() === "default"}>
                <DefaultBlurb />
              </Match>
              <Match when={blurbType() === "secrets"}>
                <SecretsBlurb />
              </Match>
            </Switch>
          </div>
          <div aria-hidden="true" data-fade="top" class="blurb-fade top-0 bg-gradient-to-b" classList={{ "opacity-100": scrolled() && blurbType() !== "secrets" }} style={{ right: `${gutter()}px` }} />
          <div aria-hidden="true" data-fade="bottom" class="blurb-fade bottom-0 bg-gradient-to-t" classList={{ "opacity-100": more() && blurbType() !== "secrets" }} style={{ right: `${gutter()}px` }} />
        </div>
        <div class="w-full bg-turquoise p-3 sm:p-4 flex justify-center space-x-7p">
          <BlurbButton href="https://www.linkedin.com/in/addisongoolsbee" text="LinkedIn" icon={<FaBrandsLinkedin />} />
          <BlurbButton href="https://github.com/addisongoolsbee" text="GitHub" icon={<FaBrandsGithub />} />
          <BlurbButton href="mailto:addisongoolsbee@gmail.com" text="Email" icon={<FiMail />} />
          <BlurbButton
            href={look().persona.resume}
            text="Resume"
            icon={<FiFileText />}
          />
        </div>
      </div>
    </div>
  );
};
export default Blurb;
