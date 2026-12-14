import { LETTERS, letterOf, MITTENS, type Letter } from "./ids";

export type Stage = "quiet" | "complaint" | "cease" | "open";
export type Talk = "complaint" | "complaint-again" | "old-letter" | "cease" | "knock";

export const STORY_KEY = "neighbor";

export interface Facts {
  letters: Letter[];
  heard: Talk[];
  knocks: number;
  open: boolean;
}

interface Saved {
  v: 1;
  heard: Talk[];
  knocks: number;
}

const TALKS: readonly Talk[] = ["complaint", "complaint-again", "old-letter", "cease", "knock"];

export function parseStory(raw: string | null): Saved {
  const none: Saved = { v: 1, heard: [], knocks: 0 };
  if (!raw) return none;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return none;
  }
  if (!data || typeof data !== "object") return none;
  const { v, heard, knocks } = data as Record<string, unknown>;
  if (v !== 1 || !Array.isArray(heard)) return none;
  return { v: 1, heard: TALKS.filter((t) => heard.includes(t)), knocks: Number.isSafeInteger(knocks) && (knocks as number) >= 0 ? (knocks as number) : 0 };
}

export const stageOf = (f: Facts): Stage => (f.open ? "open" : f.letters.includes("cease") ? "cease" : f.letters.includes("complaint") ? "complaint" : "quiet");

export function talkFor(f: Facts, held: Letter | null): Talk | null {
  const stage = stageOf(f);
  if (stage === "open") return null;
  if (held === "cease") return "cease";
  if (held === "complaint") return stage === "cease" ? "old-letter" : f.heard.includes("complaint") ? "complaint-again" : "complaint";
  return f.heard.some((t) => t !== "knock") ? "knock" : null;
}

export interface StoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface StoryPocket {
  found(id: string): boolean;
  give(id: string): boolean;
  held(): string | null;
}

export function createStory(storage: StoryStorage, pocket: StoryPocket) {
  const read = () => parseStory(storage.getItem(STORY_KEY));
  const facts = (): Facts => {
    const s = read();
    return {
      letters: (Object.keys(LETTERS) as Letter[]).filter((l) => pocket.found(LETTERS[l])),
      heard: s.heard,
      knocks: s.knocks,
      open: pocket.found(MITTENS),
    };
  };
  const held = () => letterOf(pocket.held());
  return {
    facts,
    stage: () => stageOf(facts()),
    talk: () => talkFor(facts(), held()),
    finish(talk: Talk) {
      const s = read();
      const next: Saved = { v: 1, heard: s.heard.includes(talk) ? s.heard : [...s.heard, talk], knocks: s.knocks + (talk === "knock" ? 1 : 0) };
      storage.setItem(STORY_KEY, JSON.stringify(next));
      if (talk === "cease") pocket.give(MITTENS);
    },
  };
}

export type Story = ReturnType<typeof createStory>;
