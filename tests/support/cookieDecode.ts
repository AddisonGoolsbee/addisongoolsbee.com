const A = 97;
const mod = (n: number) => ((n % 26) + 26) % 26;
const letters = (s: string, f: (n: number, i: number) => number) => {
  let i = 0;
  return s.toLowerCase().replace(/[a-z]/g, (c) => String.fromCharCode(A + f(c.charCodeAt(0) - A, i++)));
};
const inverse = (a: number) => [...Array(26).keys()].find((x) => mod(a * x) === 1)!;

const bytes = (s: string, base: number) => new TextDecoder().decode(new Uint8Array(s.trim().split(/\s+/).map((b) => parseInt(b, base))));

export const decode = {
  hex: (s: string) => bytes(s, 16),
  binary: (s: string) => bytes(s, 2),
  rot13: (s: string) => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97)),
  aristocrat: (s: string) => letters(s, (n) => "phqgiumeaylnofdxjkrcvstzwb".indexOf(String.fromCharCode(A + n))),
  affine: (s: string, a: number, b: number) => letters(s, (n) => mod(inverse(a) * (n - b))),
  vigenere: (s: string, key: string) => {
    const k = key.toLowerCase().replace(/[^a-z]/g, "");
    return letters(s, (n, i) => mod(n - (k.charCodeAt(i % k.length) - A)));
  },
  baconian: (s: string) =>
    s
      .split(" / ")
      .map((w) =>
        w
          .split(" ")
          .map((g) => String.fromCharCode(A + parseInt([...g].map((c) => (c === "🍪" ? "0" : "1")).join(""), 2)))
          .join(""),
      )
      .join(" "),
};
