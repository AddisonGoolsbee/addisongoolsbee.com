export const normalize = (raw: string) => raw.normalize("NFKC").toLowerCase().replace(/\s+/g, "");

const PAD: Record<string, string> = { "2": "abc", "3": "def", "4": "ghi", "5": "jkl", "6": "mno", "7": "pqrs", "8": "tuv", "9": "wxyz" };

export function t9(raw: string): string | null {
  const text = raw.trim();
  if (!/^[2-9]+( +[2-9]+)*$/.test(text)) return null;
  let out = "";
  for (const group of text.split(/ +/)) {
    for (const run of group.match(/(\d)\1*/g)!) {
      const letters = PAD[run[0]];
      if (run.length > letters.length) return null;
      out += letters[run.length - 1];
    }
  }
  return out;
}

const QWERTY = "qwertyuiop[]asdfghjkl;'zxcvbnm,./";
const DVORAK = "',.pyfgcrl/=aoeuidhtns-;qjkxbmwvz";

export const dvorak = (word: string) => [...word].map((c) => DVORAK[QWERTY.indexOf(c)] ?? c).join("");

export function candidates(raw: string): string[] {
  const plain = normalize(raw);
  const out = [plain];
  const pad = t9(raw);
  if (pad) out.push(pad);
  const dv = dvorak(plain);
  if (dv !== plain) out.push(dv);
  return out;
}
