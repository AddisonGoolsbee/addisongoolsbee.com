const A = "a".charCodeAt(0);
const letters = (s: string, f: (n: number, i: number) => number) => {
  let i = 0;
  return s.toLowerCase().replace(/[a-z]/g, (c) => String.fromCharCode(A + f(c.charCodeAt(0) - A, i++)));
};
const mod = (n: number) => ((n % 26) + 26) % 26;

export const ARISTOCRAT_KEY = "phqgiumeaylnofdxjkrcvstzwb";
export const aristocrat = (s: string) => letters(s, (n) => ARISTOCRAT_KEY.charCodeAt(n) - A).toUpperCase();

export const AFFINE = { a: 5, b: 8 };
export const affine = (s: string) => letters(s, (n) => mod(AFFINE.a * n + AFFINE.b));

export const vigenere = (s: string, key: string) => {
  const k = key.toLowerCase().replace(/[^a-z]/g, "");
  return letters(s, (n, i) => mod(n + k.charCodeAt(i % k.length) - A));
};

export const BACON = ["🍪", "🥛"];
export const baconian = (s: string) =>
  s
    .toLowerCase()
    .split(/\s+/)
    .map((w) => [...w.replace(/[^a-z]/g, "")].map((c) => [...(c.charCodeAt(0) - A).toString(2).padStart(5, "0")].map((b) => BACON[+b]).join("")).join(" "))
    .join(" / ");

export const railFence = (s: string, rails: number) => {
  const rows: string[] = Array(rails).fill("");
  const cycle = 2 * rails - 2;
  [...s].forEach((c, i) => (rows[Math.min(i % cycle, cycle - (i % cycle))] += c));
  return rows.join("");
};

const SQUARE = "abcdefghiklmnopqrstuvwxyz";
const HAN = ["一", "二", "三", "四", "五"];
export const polybius = (s: string) =>
  s
    .toLowerCase()
    .replace(/j/g, "i")
    .split(/\s+/)
    .map((w) => [...w.replace(/[^a-z]/g, "")].map((c) => SQUARE.indexOf(c)).map((n) => HAN[Math.floor(n / 5)] + HAN[n % 5]).join(" "))
    .join(" / ");
