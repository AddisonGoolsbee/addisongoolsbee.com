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

export const PREFETCH_MS = 3000;

const frugal = () => {
  const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!net && (!!net.saveData || net.effectiveType === "2g" || net.effectiveType === "slow-2g");
};

export function prefetchWhenIdle() {
  if (frugal()) return () => {};
  let idle = 0;
  const timer = setTimeout(() => {
    if ("requestIdleCallback" in window) idle = requestIdleCallback(prefetchProjects);
    else prefetchProjects();
  }, PREFETCH_MS);
  return () => {
    clearTimeout(timer);
    if (idle) cancelIdleCallback(idle);
  };
}
