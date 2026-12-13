export type Mark = "." | "-";
export type Phase = "ready" | "play" | "over";
export type MorseEvent =
  | { kind: "mark"; mark: Mark }
  | { kind: "right"; ch: string; combo: number; x: number }
  | { kind: "wrong"; ch: string; sent: string }
  | { kind: "hurt"; ch: string; lives: number }
  | { kind: "wave"; letters: string }
  | { kind: "over"; score: number };

export const CODE: Record<string, string> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--",
  N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
};
export const WAVES = ["ETANIM", "SODRKU", "GWHLF", "BVPCJ", "QXYZ"];
export const WAVE = 28;
export const GAP = 0.55;
export const DASH = 0.2;
export const LIVES = 3;
export const JUMP = 0.12;
export const LEARNED = 2;
export const MAX_MARKS = 5;

export const markFor = (held: number): Mark => (held < DASH ? "." : "-");
export const spawnFor = (t: number) => Math.max(0.8, 3.2 * Math.pow(0.9925, t));
export const travelFor = (t: number) => Math.max(6, 11 - t * 0.02);

export interface Letter {
  id: number;
  ch: string;
  x: number;
}

export class Morse {
  phase: Phase = "ready";
  letters: Letter[] = [];
  marks = "";
  score = 0;
  combo = 0;
  lives = LIVES;
  time = 0;
  wave = 0;
  holding = false;
  seen: Record<string, number> = {};
  private gap = 0;
  private spawn = 0;
  private ids = 0;
  private events: MorseEvent[] = [];

  constructor(private rnd: () => number = Math.random) {}

  get pool() {
    return WAVES.slice(0, this.wave + 1).join("");
  }

  get front(): Letter | null {
    return this.letters.length ? this.letters[0] : null;
  }

  hint(ch: string) {
    return (this.seen[ch] ?? 0) < LEARNED ? 1 : 0;
  }

  start() {
    if (this.phase !== "ready") return;
    this.phase = "play";
    this.events.push({ kind: "wave", letters: WAVES[0] });
    this.add();
  }

  private add() {
    const pool = this.pool;
    const last = this.letters[this.letters.length - 1]?.ch;
    let ch = pool[Math.floor(this.rnd() * pool.length)];
    if (ch === last) ch = pool[Math.floor(this.rnd() * pool.length)];
    if (this.wave > 0 && this.rnd() < 0.4) {
      const fresh = WAVES[this.wave];
      ch = fresh[Math.floor(this.rnd() * fresh.length)];
    }
    this.letters.push({ id: this.ids++, ch, x: 1 });
    this.spawn = spawnFor(this.time);
  }

  down() {
    if (this.phase === "play") this.holding = true;
  }

  up(held: number) {
    this.holding = false;
    this.mark(markFor(held));
  }

  mark(m: Mark) {
    if (this.phase !== "play") return;
    this.marks += m;
    this.gap = GAP;
    this.events.push({ kind: "mark", mark: m });
    if (this.marks.length >= MAX_MARKS) this.send();
  }

  private send() {
    const sent = this.marks;
    this.marks = "";
    const f = this.front;
    if (!f || !sent) return;
    if (CODE[f.ch] === sent) {
      this.letters.shift();
      this.score++;
      this.combo++;
      this.seen[f.ch] = (this.seen[f.ch] ?? 0) + 1;
      this.events.push({ kind: "right", ch: f.ch, combo: this.combo, x: f.x });
      if (!this.letters.length) this.spawn = Math.min(this.spawn, 0.6);
      return;
    }
    this.combo = 0;
    f.x = Math.max(0.001, f.x - JUMP);
    this.events.push({ kind: "wrong", ch: f.ch, sent });
  }

  advance(dt: number) {
    if (this.phase !== "play") return;
    this.time += dt;
    const wave = Math.min(WAVES.length - 1, Math.floor(this.time / WAVE));
    if (wave > this.wave) {
      this.wave = wave;
      this.events.push({ kind: "wave", letters: WAVES[wave] });
    }
    if (this.marks && !this.holding) {
      this.gap -= dt;
      if (this.gap <= 0) this.send();
    }
    const v = dt / travelFor(this.time);
    for (const l of this.letters) l.x -= v;
    while (this.front && this.front.x <= 0) {
      const l = this.letters.shift()!;
      this.lives--;
      this.combo = 0;
      this.marks = "";
      if (this.lives <= 0) {
        this.phase = "over";
        this.events.push({ kind: "over", score: this.score });
        return;
      }
      this.events.push({ kind: "hurt", ch: l.ch, lives: this.lives });
    }
    this.spawn -= dt;
    if (this.spawn <= 0) this.add();
  }

  take() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
