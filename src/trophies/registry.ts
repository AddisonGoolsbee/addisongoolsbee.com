import type { BufferGeometry, Group } from "three";

export interface TrophyModel {
  root: Group;
  tick(t: number): void;
  spark?: () => BufferGeometry;
}

export interface Trophy {
  id: string;
  name: string;
  blurb: string;
  model: () => Promise<TrophyModel>;
}

const models = () => import("./models");

export const TROPHIES = [
  {
    id: "faster-than-addison",
    name: "Faster Than Addison",
    blurb: "Beat Addison's 19.5 claps a second.",
    model: () => models().then((m) => m.clappers()),
  },
  {
    id: "ten-million",
    name: "Ten Million Claps",
    blurb: "Ten million claps, one hand.",
    model: () => models().then((m) => m.odometer()),
  },
  {
    id: "every-beacon",
    name: "Every Beacon",
    blurb: "Lit every lamp in the shoal.",
    model: () => models().then((m) => m.lantern()),
  },
  {
    id: "last-secret",
    name: "The Last Secret",
    blurb: "Everything, then one more thing.",
    model: () => models().then((m) => m.lastKey()),
  },
  {
    id: "master-juggler",
    name: "Master Juggler",
    blurb: "A thousand juggles.",
    model: () => import("../features/juggle/plaque").then((m) => m.masterJuggler()),
  },
] as const satisfies readonly Trophy[];

export type TrophyId = (typeof TROPHIES)[number]["id"];

export const trophyOf = (id: string): Trophy | undefined => TROPHIES.find((t) => t.id === id);

export const isTrophy = (id: string): id is TrophyId => TROPHIES.some((t) => t.id === id);
