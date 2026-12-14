import { createSignal, type Accessor } from "solid-js";

export interface FlatStage {
  intro: "zoom" | "cold";
  page(): HTMLDivElement;
  root(): HTMLElement | null;
  mountHome(): void;
  leaving: Accessor<boolean>;
  home(): void;
  done(): void;
}

export const [flatAway, setFlatAway] = createSignal(false);

export const loadProjects = () => import("../worlds/projects");

export const prefetchProjects = () => void loadProjects();
