import { type Component, createSignal, For, onCleanup, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { recursionLevel } from "../utils/state";
import { copyDelay, copyOffset, copyStep, setStackFrame, stackFrame } from "../utils/recursion";
import { PortraitProps } from "../secrets/spots/Props";
import { look } from "../secrets/look";
import { portraitCss } from "../secrets/render";
import { portraitHidesImage } from "../features/portrait/bus";
import { isSandwich, shownSrc } from "../utils/handlers";
import { sandwichFit } from "../utils/sandwichFit";

type Props = {
  src: string;
  ref: (el: HTMLImageElement) => void;
  onLoad: () => void;
  firstImageRef?: (el: HTMLImageElement) => void;
};

type Box = { left: number; top: number; width: number; height: number };

const TRIPLE_TAP_MS = 900;

const pageTop = (el: HTMLElement) => {
  let top = 0;
  for (let at: HTMLElement | null = el; at; at = at.offsetParent as HTMLElement | null) top += at.offsetTop;
  return top;
};

const turnedPortraits = new Set<string>();
const isTurned = (src: string) => {
  const p = look().persona;
  if (p.turn) turnedPortraits.add(p.portrait);
  return turnedPortraits.has(src);
};

const RecursiveImageStack: Component<Props> = (props) => {
  const quad = () => look().filters.includes("quad");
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
  const [frame, setFrame] = createSignal({ w: 0, h: 0 });
  const [aspect, setAspect] = createSignal(0);
  const fo = new ResizeObserver(([e]) => setFrame({ w: e.contentRect.width * (innerWidth < 640 ? 5 / 6 : 1), h: e.contentRect.height }));
  onCleanup(() => fo.disconnect());
  const sandwichCss = () => {
    if (!isSandwich(props.src) || !aspect() || !frame().w) return "";
    const f = sandwichFit(frame().w, frame().h, aspect());
    return `width: ${f.width.toFixed(1)}px; height: ${f.height.toFixed(1)}px; margin-bottom: ${f.lift.toFixed(1)}px;`;
  };

  let input!: HTMLInputElement;
  const taps: number[] = [];
  const onMoon = (t: Touch) => {
    const r = document.querySelector('canvas[data-testid="moon"]')?.getBoundingClientRect();
    return !!r && t.clientX >= r.left && t.clientX <= r.right && t.clientY >= r.top && t.clientY <= r.bottom;
  };
  const handleTripleTap = (e: TouchEvent) => {
    if (onMoon(e.changedTouches[0])) return;
    while (taps.length && e.timeStamp - taps[0] > TRIPLE_TAP_MS) taps.shift();
    taps.push(e.timeStamp);
    if (taps.length < 3) return;
    taps.length = 0;
    e.preventDefault();
    setShowInput(true);
    input.focus();
  };

  return (
    <div ref={(el) => fo.observe(el)} class="relative w-full h-full select-none flex items-end" data-landed={landed() ? "" : undefined} onTouchEnd={handleTripleTap}>
      <Portal>
        <div data-testid="secret-box" class="fixed inset-x-0 top-16 flex justify-center z-[1500] pointer-events-none" classList={{ invisible: !showInput() }}>
          <input
            ref={input}
            id="secret-input"
            type="text"
            autocomplete="off"
            autocapitalize="off"
            autocorrect="off"
            spellcheck={false}
            class="pointer-events-auto w-3/4 max-w-sm bg-moonlit-hi text-ink font-semibold placeholder:text-muted px-4 py-2.5 rounded-full border-0 shadow-lg focus:ring-2 focus:ring-gold"
            placeholder="Type secret here..."
            onBlur={(e) => {
              e.currentTarget.value = "";
              setShowInput(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.value = "";
            }}
          />
        </div>
      </Portal>
      <For each={Array(stackFrame() ? Math.max(recursionLevel(), 0) + 1 : 1)}>
        {(_, index) => {
          const delay = () => `animation-delay: ${copyDelay(index(), recursionLevel()).toFixed(3)}s;`;
          const at = () => (index() ? copyOffset(index(), stackFrame()!) : { x: 0, y: 0 });
          const css = () => Object.entries(portraitCss(look().filters)).map(([k, v]) => `${k}: ${v};`).join(" ");
          return (
            <div
              style={`transform: translate(${at().x}px, ${at().y}px); z-index: ${-index()};`}
              class="absolute w-full h-full flex items-end justify-center"
              data-quad={quad() ? "" : undefined}
            >
              <img
                src={shownSrc(props.src)}
                alt="Addison"
                data-portrait={index() === 0 ? (portraitHidesImage() ? "particles" : "plain") : undefined}
                data-echo={index() > 0 && portraitHidesImage() ? "" : undefined}
                data-back={index() > 0 ? "" : undefined}
                data-turned={isTurned(props.src) ? "" : undefined}
                data-sandwich={isSandwich(props.src) ? "" : undefined}
                class="w-5/6 sm:w-full h-auto max-h-full object-contain opacity-0 animate-slide-up transition-opacity duration-500"
                style={`${delay()} ${index() ? `--unfold: ${stackFrame()!.step}px;` : ""} ${css()} ${sandwichCss()}`}
                decoding="async"
                fetchpriority={index() === 0 ? "high" : "low"}
                draggable="false"
                onAnimationStart={(e) => index() === 0 && e.animationName.startsWith("slide") && setLanded(false)}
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
                        setAspect(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight);
                        measure(e.currentTarget);
                        props.onLoad();
                      }
                    : undefined
                }
              />
              <Show when={quad()}>
                <For each={[1, 2, 3]}>
                  {() => (
                    <img
                      src={shownSrc(props.src)}
                      alt="Addison"
                      data-twin=""
                      data-portrait={index() === 0 ? (portraitHidesImage() ? "particles" : "plain") : undefined}
                      class="w-5/6 sm:w-full h-auto max-h-full object-contain opacity-0 animate-slide-up transition-opacity duration-500"
                      style={`${delay()} ${css()} ${sandwichCss()}`}
                      decoding="async"
                      draggable="false"
                    />
                  )}
                </For>
              </Show>
              <Show when={index() > 0 && look().props.length && box()}>
                {(b) => <PortraitProps box={b()} aspect={aspect()} src={shownSrc(props.src)} front={false} delay={delay()} />}
              </Show>
            </div>
          );
        }}
      </For>
    </div>
  );
};

export default RecursiveImageStack;
