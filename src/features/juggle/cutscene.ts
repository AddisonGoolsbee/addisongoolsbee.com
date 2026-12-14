export const FLY = 1.15;
export const STAGGER = 0.1;
export const POP = 0.6;
const TO_PROFILE = 0.55;

export interface Body {
  id: string;
  wrapper: HTMLElement;
  canvas: HTMLElement;
}

export function homeBodies(): Body[] {
  return [...document.querySelectorAll<HTMLElement>('[data-testid="moon"], [data-testid^="planet-"]')]
    .filter((canvas) => canvas.parentElement && canvas.getBoundingClientRect().width > 0)
    .map((canvas) => ({ id: canvas.dataset.testid!.replace(/^planet-/, ""), wrapper: canvas.parentElement!, canvas }));
}

export function profileCenter() {
  const img = document.querySelector<HTMLElement>("img[data-portrait]");
  if (!img) throw new Error("juggle cutscene needs the portrait");
  const r = img.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height * 0.4 };
}

const center = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height };
};

function driven(anims: Animation[]) {
  for (const a of anims) a.pause();
  return (t: number) => {
    for (const a of anims) a.currentTime = Math.max(0, t * 1000);
  };
}

export function flyAway(bodies: Body[], calm: boolean) {
  const target = profileCenter();
  const speed = calm ? 0 : 1;
  const anims = bodies.flatMap((b, i) => {
    const from = center(b.wrapper);
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const up = -(from.y + from.h);
    const timing = { duration: FLY * 1000 * speed, delay: i * STAGGER * 1000 * speed, fill: "both" as const, composite: "add" as const };
    const move = b.wrapper.animate(
      [
        { translate: "0px 0px", easing: "cubic-bezier(.45,0,.3,1)" },
        { translate: `${dx}px ${dy}px`, offset: TO_PROFILE, easing: "cubic-bezier(.6,0,.85,.35)" },
        { translate: `${dx}px ${up}px` },
      ],
      timing,
    );
    const hide = b.wrapper.animate([{ visibility: "visible" }, { visibility: "visible", offset: 0.999 }, { visibility: "hidden" }], { ...timing, composite: "replace" });
    return [move, hide];
  });
  const seek = driven(anims);
  return {
    length: (FLY + Math.max(0, bodies.length - 1) * STAGGER) * speed,
    seek,
    cancel: () => anims.forEach((a) => a.cancel()),
  };
}

export function popBack(bodies: Body[], calm: boolean) {
  const speed = calm ? 0 : 1;
  const anims = bodies.map((b, i) =>
    b.canvas.animate([{ scale: "0" }, { scale: "1.15", offset: 0.6 }, { scale: "1" }], {
      duration: POP * 1000 * speed,
      delay: i * STAGGER * 1000 * speed,
      fill: "backwards",
      easing: "cubic-bezier(.34,1.56,.64,1)",
    }),
  );
  const seek = driven(anims);
  return {
    length: (POP + Math.max(0, bodies.length - 1) * STAGGER) * speed,
    seek,
    cancel: () => anims.forEach((a) => a.cancel()),
  };
}
