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

export const [plantRoom, setPlantRoom] = createSignal<PlantRoom | null>(null);
