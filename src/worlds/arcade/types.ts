export interface ArcadeMeta {
  id: string;
  title: string;
  tagline: string;
  controls: string;
  touchControls?: string;
  unit?: string;
  accent: string;
}

export interface ArcadeHost {
  readonly reducedMotion: boolean;
  readonly touch: boolean;
  best(): number;
  submit(score: number): void;
  exit(): void;
}

export type ArcadeMount = (root: HTMLElement, host: ArcadeHost) => () => void;
