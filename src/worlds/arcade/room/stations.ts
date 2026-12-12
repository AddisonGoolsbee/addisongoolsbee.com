import type { ArcadeGame } from "../catalog";
import { ROTUNDA_SLOTS, SLOTS, type Slot } from "./layout";

export type Place = Slot & { arc?: number };
export type Station = ({ kind: "door" } | { kind: "game"; game: ArcadeGame } | { kind: "board" }) & { place: Place };

export const SPACING = 0.62;
export const RADIUS = 4.3;
const ARC = ROTUNDA_SLOTS + 2;

export const stationAngle = (i: number, n: number) => (i - (n - 1) / 2) * SPACING;

const onArc = (arc: number): Place => {
  const a = stationAngle(arc, ARC);
  return { zone: "rotunda", at: [Math.sin(a) * RADIUS, 0, -Math.cos(a) * RADIUS], yaw: -a, arc };
};

export function layout(games: ArcadeGame[], resident: (id: string) => boolean = () => false): Station[] {
  const order = [...games.filter((g) => resident(g.meta.id)), ...games.filter((g) => !resident(g.meta.id))];
  const front = order.slice(0, ROTUNDA_SLOTS);
  const rest = order.slice(ROTUNDA_SLOTS);
  if (rest.length > SLOTS.length) throw new Error(`the arcade has ${ROTUNDA_SLOTS + SLOTS.length} cabinet slots and ${games.length} games`);
  const byTitle = (a: ArcadeGame, b: ArcadeGame) => a.meta.title.localeCompare(b.meta.title);
  return [
    { kind: "door", place: onArc(0) },
    ...front.sort(byTitle).map((game, k) => ({ kind: "game" as const, game, place: onArc(k + 1) })),
    { kind: "board", place: onArc(ARC - 1) },
    ...rest.map((game, k) => ({ kind: "game" as const, game, place: SLOTS[k] })),
  ];
}

export function homeStation(stations: Station[]) {
  const middle = (ARC - 1) / 2;
  return stations.reduce((best, s, i) => {
    if (s.kind !== "game" || s.place.arc === undefined) return best;
    return best < 0 || Math.abs(s.place.arc - middle) < Math.abs(stations[best].place.arc! - middle) ? i : best;
  }, -1);
}

export const gameStation = (stations: Station[], id: string) =>
  stations.findIndex((s) => s.kind === "game" && s.game.meta.id === id);
