export interface NeighborHud {
  root: HTMLElement;
  fade(color: string, opacity: number, ms: number): void;
}
