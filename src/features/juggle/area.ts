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

export function readArea(): Area | null {
  const card = readCard();
  if (!card || card.left <= 0) return null;
  return { w: card.left, h: window.innerHeight, wall: wallOf(card) };
}

export const ballRadius = (area: Area) => Math.round(Math.max(20, Math.min(46, area.h * 0.05, area.w * 0.09)));
