import { palette } from "../../palette";

const NS = "http://www.w3.org/2000/svg";
const LAYER = "position:fixed;left:0;top:0;pointer-events:none;z-index:2400;";
const live = new Set<Element>();

function svg(width: number, height: number, inner: string, testid: string) {
  const el = document.createElementNS(NS, "svg");
  el.setAttribute("width", String(width));
  el.setAttribute("height", String(height));
  el.setAttribute("viewBox", `0 0 ${width} ${height}`);
  el.setAttribute("aria-hidden", "true");
  el.dataset.testid = testid;
  el.style.cssText = `${LAYER}overflow:visible;`;
  el.innerHTML = inner;
  document.body.append(el);
  live.add(el);
  return el;
}

const done = (el: Element) => {
  el.remove();
  live.delete(el);
};

export function clearFx() {
  for (const el of live) el.remove();
  live.clear();
}

function landing(x: number, y: number) {
  const card = document.querySelector('[data-testid="blurb"]')?.getBoundingClientRect();
  if (card && x > card.left + 10 && x < card.right - 10 && card.top > y + 4) return card.top;
  return window.innerHeight - 4;
}

export function dewdrop(x: number, y: number, calm: boolean, splash: () => void) {
  const drop = svg(10, 13, `<path d="M5 1 L9 7.5 L7.4 11 L2.6 11 L1 7.5 Z" fill="${palette.crystal}" stroke="${palette.ink}" stroke-width="2" stroke-linejoin="round"/>`, "plant-drop");
  drop.style.transform = `translate(${x - 5}px, ${y - 6}px)`;
  const land = landing(x, y);
  const fall = Math.max(0, land - y);
  const ms = calm ? 1 : Math.max(120, Math.sqrt((2 * fall) / 2600) * 1000);
  const anim = drop.animate([{ transform: `translate(${x - 5}px, ${y - 6}px)` }, { transform: `translate(${x - 5}px, ${land - 12}px)` }], { duration: ms, easing: "cubic-bezier(.5,0,1,.6)", fill: "forwards" });
  anim.onfinish = () => {
    done(drop);
    splash();
    if (calm) return;
    const ring = svg(30, 8, `<ellipse cx="15" cy="4" rx="13" ry="3" fill="none" stroke="${palette.crystal}" stroke-width="2"/>`, "plant-splash");
    ring.animate([{ transform: `translate(${x - 15}px, ${land - 6}px) scale(.3)`, opacity: 1 }, { transform: `translate(${x - 15}px, ${land - 6}px) scale(1.2)`, opacity: 0 }], { duration: 420, easing: "ease-out", fill: "forwards" }).onfinish = () => done(ring);
    for (let i = 0; i < 6; i++) {
      const bead = svg(5, 5, `<circle cx="2.5" cy="2.5" r="2" fill="${palette.crystal}"/>`, "plant-splash");
      const dx = (i - 2.5) * 9;
      const up = 16 + (i % 3) * 7;
      bead.animate(
        [
          { transform: `translate(${x - 2}px, ${land - 4}px)`, opacity: 1 },
          { transform: `translate(${x - 2 + dx * 0.6}px, ${land - 4 - up}px)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${x - 2 + dx}px, ${land - 2}px)`, opacity: 0 },
        ],
        { duration: 480, easing: "ease-out", fill: "forwards" },
      ).onfinish = () => done(bead);
    }
  };
}

export function paperPlane(x: number, y: number, tone: string, calm: boolean) {
  const fill = (k: number) => `color-mix(in srgb, ${tone} ${k}%, ${palette.cream})`;
  const plane = svg(
    40,
    22,
    `<g stroke="${palette.ink}" stroke-width="2" stroke-linejoin="round">
      <path d="M38 9 L2 2 L24 13 Z" fill="${fill(35)}"/>
      <path d="M24 13 L2 2 L20 20 Z" fill="${fill(70)}"/>
      <path d="M38 9 L24 13 L27 16 Z" fill="${fill(55)}"/>
    </g>`,
    "paper-plane",
  );
  const vw = window.innerWidth;
  const frames: Keyframe[] = [];
  const steps = 28;
  const fly = (t: number) => [x - 20 - vw * 0.95 * t, y - 11 + 160 * t * t + 46 * Math.sin(t * Math.PI * 2.4)] as const;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [px, py] = fly(t);
    const [nx, ny] = fly(Math.min(1, t + 0.01));
    const angle = (Math.atan2(ny - py, nx - px) * 180) / Math.PI - 180;
    frames.push({ transform: `translate(${px}px, ${py}px) rotate(${angle.toFixed(1)}deg)`, opacity: t > 0.85 ? (1 - t) / 0.15 : 1 });
  }
  const anim = calm
    ? plane.animate([{ transform: `translate(${x - 20}px, ${y - 11}px)`, opacity: 1 }, { transform: `translate(${x - 20}px, ${y - 11}px)`, opacity: 0 }], { duration: 900, fill: "forwards" })
    : plane.animate(frames, { duration: 4200, easing: "cubic-bezier(.3,.1,.6,1)", fill: "forwards" });
  anim.onfinish = () => done(plane);
}

const NOTE_TONES = [palette.gold, palette.berry, palette.crystal, palette.moon, palette.portal];
const EDGE = 18;
const NOTE_SCALE = 1.3;
const NOTE_W = Math.round(27 * NOTE_SCALE);
const NOTE_H = Math.round(33 * NOTE_SCALE);
const mod = (a: number, n: number) => ((a % n) + n) % n;

export function noteMark(from: number, y: number, step: number, out: 1 | -1, calm: boolean) {
  const tone = NOTE_TONES[mod(step, NOTE_TONES.length)];
  const drift = out * (6 + mod(step, 3) * 3);
  const x = Math.min(window.innerWidth - EDGE - Math.max(0, drift), Math.max(EDGE - Math.min(0, drift), from));
  const shapes = `<path d="M12 2.5 C17 4.5 20 8.5 17.5 15 C16.5 11.5 15 10.5 12 9.5 Z"/>
      <rect x="9.5" y="2" width="4" height="17.5" rx="1.5"/>
      <ellipse cx="7.5" cy="20" rx="6" ry="4.4" transform="rotate(-20 7.5 20)"/>`;
  const note = svg(
    NOTE_W,
    NOTE_H,
    `<g transform="scale(${NOTE_SCALE}) translate(3 3)" stroke-linejoin="round">
      <g fill="${palette.cream}" stroke="${palette.cream}" stroke-width="7">${shapes}</g>
      <g fill="${palette.ink}" stroke="${palette.ink}" stroke-width="3.6">${shapes}</g>
      <g fill="${tone}">${shapes}</g>
    </g>`,
    "plant-note",
  );
  const at = (dx: number, dy: number, s: number, deg: number) => `translate(${x - NOTE_W / 2 + dx}px, ${y - NOTE_H * 0.75 + dy}px) rotate(${deg}deg) scale(${s})`;
  const anim = calm
    ? note.animate([{ transform: at(0, 0, 1, 0), opacity: 0 }, { transform: at(0, 0, 1, 0), opacity: 1, offset: 0.2 }, { transform: at(0, 0, 1, 0), opacity: 0 }], { duration: 900, fill: "forwards" })
    : note.animate(
        [
          { transform: at(0, 6, 0.4, 0), opacity: 0 },
          { transform: at(drift * 0.3, -8, 1.15, drift), opacity: 1, offset: 0.18 },
          { transform: at(drift * 0.7, -30, 1, -drift * 0.6), opacity: 1, offset: 0.6 },
          { transform: at(drift, -48, 0.9, drift * 0.4), opacity: 0 },
        ],
        { duration: 1100, easing: "ease-out", fill: "forwards" },
      );
  anim.onfinish = () => done(note);
}
