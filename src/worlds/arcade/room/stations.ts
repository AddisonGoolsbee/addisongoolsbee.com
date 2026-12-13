import type { ArcadeGame } from "../catalog";
import { PLACE, ROTUNDA_SLOTS, SPARE, SPOTS, type Slot } from "./layout";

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

export function spotsFor(ids: string[], place: Record<string, string> = PLACE, spare: string[] = SPARE) {
  const used = new Set(ids.map((id) => place[id]));
  const free = spare.filter((s) => !used.has(s));
  return ids.map((id) => {
    const spot = place[id] ?? free.shift();
    if (!spot) throw new Error(`the arcade has no cabinet slots left for ${id}`);
    if (!SPOTS[spot]) throw new Error(`arcade spot ${spot} for ${id} does not exist`);
    return SPOTS[spot];
  });
}

export function layout(games: ArcadeGame[], resident: (id: string) => boolean = () => false): Station[] {
  const order = [...games.filter((g) => resident(g.meta.id)), ...games.filter((g) => !resident(g.meta.id))];
  const front = order.slice(0, ROTUNDA_SLOTS);
  const rest = order.slice(ROTUNDA_SLOTS);
  const byTitle = (a: ArcadeGame, b: ArcadeGame) => a.meta.title.localeCompare(b.meta.title);
  const spots = spotsFor(rest.map((g) => g.meta.id));
  return [
    { kind: "door", place: onArc(0) },
    ...front.sort(byTitle).map((game, k) => ({ kind: "game" as const, game, place: onArc(k + 1) })),
    { kind: "board", place: onArc(ARC - 1) },
    ...rest.map((game, k) => ({ kind: "game" as const, game, place: spots[k] })),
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
