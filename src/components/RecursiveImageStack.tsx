import { type Component, createSignal, For, onCleanup, Show } from "solid-js";
import { recursionLevel } from "../utils/state";
import { copyDelay, copyOffset, copyStep, setStackFrame, stackFrame } from "../utils/recursion";
import { PortraitProps } from "../secrets/spots/Props";
import { look } from "../secrets/look";
import { portraitCss } from "../secrets/render";
import { portraitHidesImage } from "../features/portrait/ParticlePortrait";
import { isSandwich } from "../utils/handlers";

type Props = {
  src: string;
  ref: (el: HTMLImageElement) => void;
  onLoad: () => void;
  firstImageRef?: (el: HTMLImageElement) => void;
};

type Box = { left: number; top: number; width: number; height: number };

const pageTop = (el: HTMLElement) => {
  let top = 0;
  for (let at: HTMLElement | null = el; at; at = at.offsetParent as HTMLElement | null) top += at.offsetTop;
  return top;
};

const RecursiveImageStack: Component<Props> = (props) => {
  const [showInput, setShowInput] = createSignal(false);
  const [box, setBox] = createSignal<Box | null>(null);
  const [landed, setLanded] = createSignal(false);
  const ro = new ResizeObserver(([e]) => measure(e.target as HTMLImageElement));
  onCleanup(() => ro.disconnect());
  const measure = (img: HTMLImageElement) => {
    setBox({ left: img.offsetLeft, top: img.offsetTop, width: img.offsetWidth, height: img.offsetHeight });
    setStackFrame({
      step: copyStep(innerWidth),
      bottom: pageTop(img) + img.offsetHeight,
      height: img.offsetHeight,
      screen: innerHeight,
    });
  };

  const handleTripleTap = () => {
    const now = Date.now();
    if (!(handleTripleTap as any).taps) (handleTripleTap as any).taps = [];
    const taps: number[] = (handleTripleTap as any).taps;
    while (taps.length && now - taps[0] > 500) taps.shift();
    taps.push(now);

    if (taps.length >= 3) {
      setShowInput(!showInput());
      (handleTripleTap as any).taps = [];
      setTimeout(() => document.getElementById("secret-input")?.focus(), 0);
    }
  };

  return (
    <div class="relative w-full h-full select-none flex items-end" data-landed={landed() ? "" : undefined} onTouchEnd={handleTripleTap}>
      <Show when={showInput()}>
        <div class="absolute top-80 inset-0 flex items-center justify-center z-30">
          <input
            id="secret-input"
            type="text"
            class="w-3/4 bg-moonlit-hi text-ink font-semibold placeholder:text-muted px-4 py-2.5 rounded-full border-0 shadow-float focus:ring-2 focus:ring-gold"
            placeholder="Type secret here..."
            onBlur={() => setShowInput(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                (e.target as HTMLInputElement).value = "";
              }
            }}
          />
        </div>
      </Show>
      <For each={Array(stackFrame() ? Math.max(recursionLevel(), 0) + 1 : 1)}>
        {(_, index) => {
          const delay = () => `animation-delay: ${copyDelay(index(), recursionLevel()).toFixed(3)}s;`;
          const at = () => (index() ? copyOffset(index(), stackFrame()!) : { x: 0, y: 0 });
          const css = () => Object.entries(portraitCss(look().filters)).map(([k, v]) => `${k}: ${v};`).join(" ");
          return (
            <div
              style={`transform: translate(${at().x}px, ${at().y}px); z-index: ${-index()};`}
              class="absolute w-full h-full flex items-end justify-center"
            >
              <img
                src={props.src}
                alt="Addison"
                data-portrait={index() === 0 ? (portraitHidesImage() ? "particles" : "plain") : undefined}
                data-echo={index() > 0 && portraitHidesImage() ? "" : undefined}
                data-back={index() > 0 ? "" : undefined}
                data-turned={look().persona.turn && props.src === look().persona.portrait ? "" : undefined}
                class="w-5/6 sm:w-full h-auto max-h-full object-contain opacity-0 animate-slide-up transition-opacity duration-500"
                classList={{ "max-w-[440px]": isSandwich(props.src) }}
                style={`${delay()} ${index() ? `--unfold: ${stackFrame()!.step}px;` : ""} ${css()}`}
                decoding="async"
                fetchpriority={index() === 0 ? "high" : "low"}
                draggable="false"
                onAnimationStart={(e) => index() === 0 && e.animationName.startsWith("slideUp") && setLanded(false)}
                onAnimationEnd={(e) => {
                  if (!e.animationName.startsWith("slideUp")) return;
                  e.currentTarget.dataset.settled = "";
                  if (index() === 0) setLanded(true);
                }}
                ref={(el) => {
                  if (index() === 0) {
                    props.ref?.(el);
                    props.firstImageRef?.(el);
                    ro.observe(el);
                  }
                }}
                onLoad={
                  index() === 0
                    ? (e) => {
                        measure(e.currentTarget);
                        props.onLoad();
                      }
                    : undefined
                }
              />
              <Show when={look().props.length && box()}>
                {(b) => <PortraitProps box={b()} front={index() === 0} delay={delay()} />}
              </Show>
            </div>
          );
        }}
      </For>
    </div>
  );
};

export default RecursiveImageStack;
