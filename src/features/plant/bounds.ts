import { createSignal } from "solid-js";

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PlantRoom {
  plant: Box[];
  card: Box | null;
}

const key = (room: PlantRoom | null) => JSON.stringify(room, (_, v) => (typeof v === "number" ? Math.round(v) : v));

export const [plantRoom, setPlantRoom] = createSignal<PlantRoom | null>(null, { equals: (a, b) => key(a) === key(b) });
