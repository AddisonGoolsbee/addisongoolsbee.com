const A = 97;
const mod = (n: number) => ((n % 26) + 26) % 26;
const letters = (s: string, f: (n: number, i: number) => number) => {
  let i = 0;
  return s.toLowerCase().replace(/[a-z]/g, (c) => String.fromCharCode(A + f(c.charCodeAt(0) - A, i++)));
};
const inverse = (a: number) => [...Array(26).keys()].find((x) => mod(a * x) === 1)!;
const SQUARE = "abcdefghiklmnopqrstuvwxyz";
const HAN = ["一", "二", "三", "四", "五"];

export const decode = {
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
  railFence: (s: string, rails: number) => {
    const cycle = 2 * rails - 2;
    const rowOf = (i: number) => Math.min(i % cycle, cycle - (i % cycle));
    const order = [...s].map((_, i) => i).sort((x, y) => rowOf(x) - rowOf(y) || x - y);
    const out: string[] = [];
    order.forEach((pos, k) => (out[pos] = s[k]));
    return out.join("");
  },
  polybius: (s: string) =>
    s
      .split(" / ")
      .map((w) =>
        w
          .split(" ")
          .map((p) => SQUARE[HAN.indexOf(p[0]) * 5 + HAN.indexOf(p[1])])
          .join(""),
      )
      .join(" "),
};
