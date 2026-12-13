import { NAMES, type Entry } from "./names";

export const DEX = NAMES.length;
export const GENERATIONS = [151, 251, 386, 493, 649, 721, 809];
export const HEARTS = 3;

export type Phase = "intro" | "play" | "over";
export type Verdict = "right" | "wrong" | "typo" | "again" | "typing";
export type QuizEvent =
  | { kind: "right"; names: string[]; named: number }
  | { kind: "milestone"; named: number; generation: number | null }
  | { kind: "wrong"; guess: string; hearts: number }
  | { kind: "typo" }
  | { kind: "again"; guess: string }
  | { kind: "hint"; hint: string; hearts: number }
  | { kind: "over"; named: number; won: boolean };

export const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/♀/g, "f")
    .replace(/♂/g, "m")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const alnum = (s: string) => fold(s).replace(/[^a-z0-9]/g, "");

export const keyOf = (e: Entry) => alnum(e.name).slice(0, e.length);

const KEYS = NAMES.map(keyOf);

export function nameFor(typed: string) {
  let best = -1;
  KEYS.forEach((k, i) => {
    if (typed.startsWith(k) && (best < 0 || k.length > KEYS[best].length)) best = i;
  });
  return best;
}

const SPECIAL: Record<string, string> = { "ho-oh": "Ho-Oh", "porygon-z": "Porygon-Z", "nidoran-f": "Nidoran♀", "nidoran-m": "Nidoran♂" };

export const display = (name: string) => SPECIAL[name] ?? name.replace(/(^|\s)(\S)/g, (_m, a: string, b: string) => a + b.toUpperCase());

export function setAt(index: number) {
  const out = [index];
  if (!NAMES[index].set) return out;
  for (let i = index + 1; i < DEX && !NAMES[i].set; i++) out.push(i);
  return out;
}

export const generationOf = (number: number) => GENERATIONS.findIndex((cut) => number <= cut) + 1;

export class Quiz {
  phase: Phase = "intro";
  index = 0;
  named = 0;
  hearts = HEARTS;
  hint = "";
  hintsUsed = 0;
  right = 0;
  wrong = 0;
  missed: number | null = null;
  private done = new Set<number>();
  private events: QuizEvent[] = [];

  get number() {
    return this.index + 1;
  }

  get answers() {
    return setAt(this.index);
  }

  get answer() {
    return NAMES[this.index].name;
  }

  start() {
    this.phase = "play";
    this.index = 0;
    this.named = 0;
    this.hearts = HEARTS;
    this.hint = "";
    this.hintsUsed = 0;
    this.right = 0;
    this.wrong = 0;
    this.missed = null;
    this.done.clear();
  }

  private credit(set: number[]) {
    for (const i of set) this.done.add(i);
    this.named += set.length;
    this.index = set[set.length - 1] + 1;
  }

  private accept() {
    const before = this.named;
    let set = this.answers;
    const names = set.map((i) => NAMES[i].name);
    this.credit(set);
    while (NAMES[set[0]].skipNextSet && this.index < DEX) {
      set = this.answers;
      names.push(...set.map((i) => NAMES[i].name));
      this.credit(set);
    }
    this.right++;
    this.hint = "";
    this.events.push({ kind: "right", names, named: this.named });
    const gen = GENERATIONS.findIndex((cut) => before < cut && this.named >= cut);
    if (gen >= 0) {
      this.hearts = Math.min(HEARTS, this.hearts + 1);
      this.events.push({ kind: "milestone", named: this.named, generation: gen + 1 });
    } else if (Math.floor(this.named / 25) > Math.floor(before / 25)) this.events.push({ kind: "milestone", named: this.named, generation: null });
    if (this.index >= DEX) this.end(true);
  }

  private end(won: boolean) {
    this.phase = "over";
    this.missed = won ? null : this.index;
    this.events.push({ kind: "over", named: this.named, won });
  }

  check(input: string, enter: boolean): Verdict {
    if (this.phase !== "play") return "typing";
    const typed = alnum(input);
    if (!typed) return "typing";
    const set = this.answers;
    if (set.some((i) => typed.startsWith(KEYS[i]))) {
      this.accept();
      return "right";
    }
    const named = nameFor(typed);
    if (!enter && KEYS.some((k) => k.length > typed.length && k.startsWith(typed))) return "typing";
    if (named < 0) {
      this.events.push({ kind: "typo" });
      return "typo";
    }
    if (this.done.has(named)) {
      this.events.push({ kind: "again", guess: NAMES[named].name });
      return "again";
    }
    this.wrong++;
    this.hearts--;
    this.events.push({ kind: "wrong", guess: NAMES[named].name, hearts: this.hearts });
    if (this.hearts <= 0) this.end(false);
    return "wrong";
  }

  canHint() {
    return this.phase === "play" && this.hint.length < this.answer.length && (this.hint.length > 0 || this.hearts > 1);
  }

  askHint() {
    if (!this.canHint()) return false;
    if (!this.hint) {
      this.hearts--;
      this.hintsUsed++;
    }
    this.hint = this.answer.slice(0, this.hint.length + 1);
    this.events.push({ kind: "hint", hint: this.hint, hearts: this.hearts });
    return true;
  }

  take() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
