export interface ArcadeShowcase {
  title: string;
  caption: string;
  image?: string;
}

export type ScoreOrder = "high" | "low";

export type ArcadeInput = "arrows" | "left-right" | "ad" | "wasd" | "space" | "z" | "x" | "enter" | "shift" | "mouse" | "click" | "right-click" | "drag" | "wheel" | `key:${string}`;
export type ArcadeTouch = "tap" | "hold" | "swipe" | "drag" | "stick" | `button:${string}`;

export interface ArcadeControl<I extends string> {
  input: I[];
  does: string;
}

export interface ArcadeLegend {
  goal: string;
  keys: ArcadeControl<ArcadeInput>[];
  touch: ArcadeControl<ArcadeTouch>[];
}

export interface ArcadeMeta {
  id: string;
  title: string;
  unit?: string;
  accent: string;
  sharedAudio?: boolean;
  showcase?: (storage: Storage) => ArcadeShowcase | undefined;
  frame?: string;
  optional?: boolean;
  order?: ScoreOrder;
  key?: string;
  fill?: boolean;
  legend: ArcadeLegend;
}

export interface ArcadeHost {
  readonly reducedMotion: boolean;
  readonly touch: boolean;
  best(): number;
  record?(): number | null;
  submit(score: number): void;
  exit(): void;
  legend(open: boolean): void;
}

export type ArcadeMount = (root: HTMLElement, host: ArcadeHost) => () => void;
