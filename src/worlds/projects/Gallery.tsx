import { For, Show, createSignal, onCleanup, onMount, type Component } from "solid-js";
import { Portal } from "solid-js/web";
import { pictureUrl, type Picture, type Repo } from "./data";

const SPRING = "cubic-bezier(.34,1.56,.64,1)";
const KIND: Record<string, string> = {
  readme: ", from its README",
  site: ", a screenshot of the live site",
  earlier: ", an earlier version of the site",
  app: ", the app running from its own code",
  video: ", a frame from its video",
  terminal: ", its real output in a terminal",
  diagram: ", a diagram of what it does",
  game: ", drawn from the game's own art",
  code: ", drawn from its code",
};
const CHIP: Record<string, string> = { site: "Live site", earlier: "Earlier version", app: "Running app", video: "Video", terminal: "Terminal", diagram: "Diagram", game: "Game art", code: "From the code" };
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const Lightbox: Component<{
  repo: Repo;
  index: number;
  from: () => HTMLElement | undefined;
  onIndex: (i: number) => void;
  onClose: () => void;
}> = (props) => {
  let dialog!: HTMLDivElement;
  let frame!: HTMLDivElement;
  let closeButton!: HTMLButtonElement;
  let swipe: { x: number; id: number } | null = null;
  const pics = () => props.repo.images;
  const pic = () => pics()[props.index];
  const many = () => pics().length > 1;

  const flip = (reverse: boolean) => {
    const source = props.from();
    if (!source || calm()) return null;
    const a = source.getBoundingClientRect();
    const b = frame.getBoundingClientRect();
    const from = `translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height / 2 - (b.top + b.height / 2)}px) scale(${a.width / b.width}, ${a.height / b.height})`;
    const frames = [{ transform: from, borderRadius: "18px" }, { transform: "none", borderRadius: "20px" }];
    return frame.animate(reverse ? frames.reverse() : frames, { duration: reverse ? 280 : 560, easing: reverse ? "ease-in" : SPRING, fill: "both" });
  };

  const go = (dir: 1 | -1) => {
    if (!many()) return;
    props.onIndex((props.index + dir + pics().length) % pics().length);
    if (!calm()) frame.animate([{ transform: `translateX(${dir * 48}px) scale(.96)`, opacity: 0.4 }, { transform: "none", opacity: 1 }], { duration: 480, easing: SPRING });
  };

  const close = () => {
    const anim = flip(true);
    dialog.animate([{ backgroundColor: "rgba(5,7,15,.88)" }, { backgroundColor: "rgba(5,7,15,0)" }], { duration: anim ? 280 : 1, fill: "both" });
    if (anim) anim.onfinish = () => props.onClose();
    else props.onClose();
  };

  const onKey = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") close();
    else if (e.key === "ArrowRight") go(1);
    else if (e.key === "ArrowLeft") go(-1);
    else if (e.key === "Tab") {
      const stops = [...dialog.querySelectorAll<HTMLElement>("button")];
      const i = stops.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
    } else return;
    e.preventDefault();
  };

  onMount(() => {
    window.addEventListener("keydown", onKey, true);
    closeButton.focus({ preventScroll: true });
    flip(false);
    if (!calm()) dialog.animate([{ backgroundColor: "rgba(5,7,15,0)" }, { backgroundColor: "rgba(5,7,15,.88)" }], { duration: 300, fill: "both" });
  });
  onCleanup(() => {
    window.removeEventListener("keydown", onKey, true);
    props.from()?.focus({ preventScroll: true });
  });

  const fit = (p: Picture) => {
    const w = Math.min(window.innerWidth - 32, 1400, p.w);
    const h = Math.min(window.innerHeight - 170, p.h);
    const s = Math.min(w / p.w, h / p.h);
    return { width: `${Math.round(p.w * s)}px`, height: `${Math.round(p.h * s)}px` };
  };

  return (
    <Portal>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={`Pictures of ${props.repo.name}`}
        data-testid="lightbox"
        class="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 px-4 py-6 backdrop-blur-sm select-none"
        style={{ "background-color": "rgba(5,7,15,.88)" }}
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div
          ref={frame}
          class="relative overflow-hidden rounded-[20px] bg-cover bg-center border-2 border-dusk touch-pan-y"
          style={{ ...fit(pic()), "background-image": `url(${pictureUrl(pic(), "thumb")})` }}
          onPointerDown={(e) => (swipe = { x: e.clientX, id: e.pointerId })}
          onPointerUp={(e) => {
            if (swipe?.id === e.pointerId && Math.abs(e.clientX - swipe.x) > 50) go(e.clientX < swipe.x ? 1 : -1);
            swipe = null;
          }}
        >
          <img
            data-testid="lightbox-image"
            src={pictureUrl(pic(), "large")}
            alt={pic().alt}
            width={pic().w}
            height={pic().h}
            draggable={false}
            class="block w-full h-full object-contain"
          />
        </div>
        <div class="flex items-center gap-3 max-w-[min(720px,100%)] text-starlight" onClick={(e) => e.stopPropagation()}>
          <Show when={many()}>
            <button type="button" aria-label="Previous picture" data-tip="Previous picture" class="pill press w-10 h-10 shrink-0 grid place-items-center" onClick={() => go(-1)}>
              <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          </Show>
          <p class="min-w-0 flex-1 text-center text-sm font-semibold leading-snug">
            <span class="block text-starlight/90">{pic().alt}</span>
            <span class="block text-xs text-starlight/50 mt-0.5">
              {props.repo.name}
              {many() ? `, ${props.index + 1} of ${pics().length}` : ""}
              {KIND[pic().kind ?? "readme"]}
            </span>
          </p>
          <Show when={many()}>
            <button type="button" aria-label="Next picture" data-tip="Next picture" class="pill press w-10 h-10 shrink-0 grid place-items-center" onClick={() => go(1)}>
              <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="m7.5 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          </Show>
          <button
            ref={closeButton}
            type="button"
            data-testid="lightbox-close"
            aria-label="Close pictures"
            data-tip="Back to the card"
            class="pill press w-10 h-10 shrink-0 grid place-items-center"
            onClick={close}
          >
            <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
          </button>
        </div>
      </div>
    </Portal>
  );
};

const Gallery: Component<{ repo: Repo; phone: boolean }> = (props) => {
  const [lead, setLead] = createSignal(0);
  const [open, setOpen] = createSignal(false);
  const [loaded, setLoaded] = createSignal(false);
  let leadButton: HTMLButtonElement | undefined;
  const pics = () => props.repo.images;
  const pic = () => pics()[lead()];
  const ratio = () => Math.min(1.9, Math.max(1.3, pic().w / pic().h));

  const choose = (i: number) => {
    if (i === lead()) return;
    setLoaded(false);
    setLead(i);
  };

  return (
    <div data-testid="project-gallery" class="mt-1 mb-4">
      <button
        ref={leadButton}
        type="button"
        data-testid="project-gallery-lead"
        aria-label={`Open picture: ${pic().alt}`}
        data-tip="Open full size"
        class="well group relative block w-full overflow-hidden transition-transform duration-500 ease-spring hover:scale-[1.015] active:scale-[.98]"
        style={{ "aspect-ratio": String(ratio()), "max-height": props.phone ? "22dvh" : "min(260px, 34dvh)" }}
        onClick={() => setOpen(true)}
      >
        <img
          src={pictureUrl(pic(), "thumb")}
          srcset={`${pictureUrl(pic(), "thumb")} 480w, ${pictureUrl(pic(), "large")} ${pic().w}w`}
          sizes="(max-width: 640px) 94vw, 352px"
          alt={pic().alt}
          width={pic().w}
          height={pic().h}
          class={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-500 ${loaded() ? "opacity-100" : "opacity-0"}`}
          onLoad={() => setLoaded(true)}
        />
        <Show when={pic().kind}>
          {(kind) => <span class="absolute left-2.5 top-2.5 rounded-lg bg-moonlit text-ink text-[0.7rem] font-extrabold uppercase tracking-[0.08em] px-2 py-0.5">{CHIP[kind()]}</span>}
        </Show>
        <span class="absolute right-2.5 bottom-2.5 w-8 h-8 rounded-full grid place-items-center bg-moonlit text-ink transition-transform duration-300 ease-spring group-hover:scale-110">
          <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true">
            <path d="M11.5 3.5h5v5M8.5 16.5h-5v-5M16.5 3.5 11 9M3.5 16.5 9 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
      </button>
      <Show when={pics().length > 1}>
        <div class="flex gap-2 mt-2 overflow-x-auto scrollbar-custom pb-1">
          <For each={pics()}>
            {(p, i) => (
              <button
                type="button"
                data-testid="project-gallery-thumb"
                aria-label={`Show picture ${i() + 1}: ${p.alt}`}
                aria-pressed={lead() === i()}
                data-tip={p.alt}
                class={`shrink-0 w-14 h-10 rounded-lg overflow-hidden bg-moonlit-lo border-[3px] transition-transform duration-300 ease-spring hover:scale-110 active:scale-95 ${
                  lead() === i() ? "border-gold" : "border-transparent opacity-75 hover:opacity-100"
                }`}
                onClick={() => choose(i())}
              >
                <img src={pictureUrl(p, "thumb")} alt="" loading="lazy" class="w-full h-full object-cover" />
              </button>
            )}
          </For>
        </div>
      </Show>
      <Show when={open()}>
        <Lightbox repo={props.repo} index={lead()} from={() => leadButton} onIndex={choose} onClose={() => setOpen(false)} />
      </Show>
    </div>
  );
};

export default Gallery;
