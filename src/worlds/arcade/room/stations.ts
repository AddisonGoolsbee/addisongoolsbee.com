import type { ArcadeGame } from "../catalog";

export type Station = { kind: "door" } | { kind: "game"; game: ArcadeGame } | { kind: "board" };

export const SPACING = 0.62;
export const RADIUS = 4.3;

export const layout = (games: ArcadeGame[]): Station[] => [
  { kind: "door" },
  ...games.map((game) => ({ kind: "game" as const, game })),
  { kind: "board" },
];

export const stationAngle = (i: number, n: number) => (i - (n - 1) / 2) * SPACING;

export const nearestStation = (yaw: number, n: number) =>
  Math.min(n - 1, Math.max(0, Math.round(yaw / SPACING + (n - 1) / 2)));

export const flickStation = (yaw: number, velocity: number, n: number) => nearestStation(yaw + velocity * 0.16, n);

export function rubberBand(yaw: number, n: number) {
  const edge = stationAngle(n - 1, n) + SPACING * 0.15;
  const over = Math.abs(yaw) - edge;
  if (over <= 0) return yaw;
  return Math.sign(yaw) * (edge + over / (1 + over * 3));
}

export const homeStation = (stations: Station[]) => {
  const first = stations.findIndex((s) => s.kind === "game");
  return first < 0 ? 0 : first;
};

export const gameStation = (stations: Station[], id: string) =>
  stations.findIndex((s) => s.kind === "game" && s.game.meta.id === id);
