import type { Area } from "./engine";

export interface Card {
  left: number;
  top: number;
  bottom: number;
  radius: number;
}

export function wallOf(card: Card) {
  return (y: number) => {
    const { left, top, bottom, radius } = card;
    const above = top + radius - y;
    const below = y - (bottom - radius);
    const into = above > 0 ? above : below > 0 ? below : 0;
    if (into <= 0 || into > radius) return left;
    return left + radius - Math.sqrt(radius * radius - into * into);
  };
}

export function readCard(): Card | null {
  const el = document.querySelector<HTMLElement>('[data-testid="blurb"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, bottom: r.bottom, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) };
}

export const MIN_ROOM = 160;

export function readArea(): Area | null {
  const card = readCard();
  if (!card) return null;
  const h = window.innerHeight;
  if (card.left >= MIN_ROOM) return { w: card.left, h, wall: wallOf(card) };
  const w = window.innerWidth;
  return { w, h, wall: () => w };
}

export const ballRadius = (area: Area, finger: boolean) => Math.round(Math.max(finger ? 26 : 20, Math.min(46, area.h * 0.05, area.w * 0.09)));
