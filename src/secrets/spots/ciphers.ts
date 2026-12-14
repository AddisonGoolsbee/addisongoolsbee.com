const A = "a".charCodeAt(0);

export const toHex = (s: string) => [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, "0")).join(" ");
export const rot13 = (s: string) => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97));
export const toBinary = (s: string) => [...new TextEncoder().encode(s)].map((b) => b.toString(2).padStart(8, "0")).join(" ");
const letters = (s: string, f: (n: number, i: number) => number) => {
  let i = 0;
  return s.toLowerCase().replace(/[a-z]/g, (c) => String.fromCharCode(A + f(c.charCodeAt(0) - A, i++)));
};
const mod = (n: number) => ((n % 26) + 26) % 26;

export const VIGENERE = "Vigenère cipher. The key is the cookie you just ate.";
export const ARISTOCRAT = "Every letter stands for a different one, the same way all through. It starts with Psst.";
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
