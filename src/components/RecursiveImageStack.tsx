import { type Component, createSignal, For, Show } from "solid-js";
import { recursionLevel } from "../utils/state";
import { look } from "../secrets/look";
import { portraitCss } from "../secrets/render";
import { portraitHidesImage } from "../features/portrait/ParticlePortrait";

type Props = {
  src: string;
  ref: (el: HTMLImageElement) => void;
  onLoad: () => void;
  firstImageRef?: (el: HTMLImageElement) => void;
};

const isMobile = window.innerWidth < 640;
const OFFSET = isMobile ? 20 : 40;

const RecursiveImageStack: Component<Props> = (props) => {
  const [showInput, setShowInput] = createSignal(false);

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
    <div class="relative w-full h-full select-none flex items-end" onTouchEnd={handleTripleTap}>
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
      <For each={Array(Math.max(recursionLevel(), 0) + 1)}>
        {(_, index) => {
          const wrapperStyle = `
          transform: translate(${index() * OFFSET}px, ${-index() * OFFSET}px);
          z-index: ${-index()};
        `;
          const baseImgStyle = `
  bottom: ${index() * OFFSET}px;          /* vertical offset on the bitmap */
  animation-delay: ${index() * 0.1}s;
`;
          return (
            <div
              style={wrapperStyle}
              class="absolute will-change-transform w-full h-full overflow-hidden flex items-end justify-center"
            >
              <img
                src={props.src}
                alt="Addison"
                data-portrait={index() === 0 ? (portraitHidesImage() ? "particles" : "plain") : undefined}
                class="w-5/6 sm:w-full h-auto max-h-full object-contain opacity-0 animate-slide-up transition-opacity duration-500"
                style={`${baseImgStyle} ${Object.entries(portraitCss(look().filters)).map(([k, v]) => `${k}: ${v};`).join(" ")}`}
                decoding="async"
                fetchpriority={index() === 0 ? "high" : "low"}
                draggable="false"
                ref={(el) => {
                  if (index() === 0) {
                    props.ref?.(el);
                    props.firstImageRef?.(el);
                  }
                }}
                onLoad={index() === 0 ? props.onLoad : undefined}
              />
            </div>
          );
        }}
      </For>
    </div>
  );
};

export default RecursiveImageStack;
