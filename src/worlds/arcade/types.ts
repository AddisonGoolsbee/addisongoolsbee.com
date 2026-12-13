export interface ArcadeShowcase {
  title: string;
  caption: string;
  image?: string;
}

export type ScoreOrder = "high" | "low";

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
}

export interface ArcadeHost {
  readonly reducedMotion: boolean;
  readonly touch: boolean;
  best(): number;
  record?(): number | null;
  submit(score: number): void;
  exit(): void;
}

export type ArcadeMount = (root: HTMLElement, host: ArcadeHost) => () => void;
