export interface PortraitSwap {
  finish(): Promise<void>;
}

export interface PortraitHandle {
  beginSwap(src: string): PortraitSwap;
  fling(x: number, y: number): void;
  nudge(): void;
}

let handle: PortraitHandle | null = null;

export function connectPortrait(h: PortraitHandle) {
  handle = h;
  return () => {
    if (handle === h) handle = null;
  };
}

export const beginPortraitSwap = (src: string) => handle?.beginSwap(src) ?? null;

export const flingPortrait = (x: number, y: number) => handle?.fling(x, y);

export const nudgePortrait = () => handle?.nudge();
