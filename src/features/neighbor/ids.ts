export const LETTERS = {
  complaint: "neighbor-noise-complaint",
  cease: "neighbor-cease-and-desist",
} as const;

export type Letter = keyof typeof LETTERS;

export const MITTENS = "quiet-power-mittens";

export const RUNGS: Record<Letter, number> = { complaint: 102_400, cease: 409_600 };

export const letterOf = (id: string | null): Letter | null => (id === LETTERS.complaint ? "complaint" : id === LETTERS.cease ? "cease" : null);
