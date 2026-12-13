import { describe, expect, it } from "vitest";
import { NAMES } from "../../src/worlds/arcade/games/pokemon-quiz/names";
import { alnum, DEX, display, HEARTS, Quiz, setAt } from "../../src/worlds/arcade/games/pokemon-quiz/rules";

const typeIn = (q: Quiz, word: string) => {
  let v = "";
  let verdict = "typing";
  for (const ch of word) {
    v += ch;
    verdict = q.check(v, false);
    if (verdict !== "typing") return verdict;
  }
  return q.check(v, true);
};

const play = () => {
  const q = new Quiz();
  q.start();
  return q;
};

describe("name all 809", () => {
  it("has all 809 in order with his families", () => {
    expect(DEX).toBe(809);
    expect(NAMES[0].name).toBe("bulbasaur");
    expect(NAMES[808].name).toBe("melmetal");
    expect(setAt(0)).toEqual([0, 1, 2]);
    expect(NAMES[28]).toMatchObject({ name: "nidoran-f", length: 9, skipNextSet: true });
  });

  it("counts a name the moment its first five letters are right, with the whole family", () => {
    const q = play();
    expect(q.check("bulb", false)).toBe("typing");
    expect(q.check("bulba", false)).toBe("right");
    expect(q.named).toBe(3);
    expect(q.number).toBe(4);
    expect(typeIn(q, "charmeleon")).toBe("right");
    expect(q.named).toBe(6);
  });

  it("ignores case, spaces, punctuation, accents and the gender signs", () => {
    expect(alnum("Mr. Mime")).toBe("mrmime");
    expect(alnum("Flabébé")).toBe("flabebe");
    expect(alnum("Nidoran♀")).toBe("nidoranf");
    const q = play();
    q.index = 121;
    expect(typeIn(q, "MR MIME")).toBe("right");
    q.index = 28;
    expect(typeIn(q, "Nidoran♀")).toBe("right");
    expect(q.index).toBe(34);
    expect(display("mr. mime")).toBe("Mr. Mime");
    expect(display("nidoran-m")).toBe("Nidoran♂");
    expect(display("ho-oh")).toBe("Ho-Oh");
  });

  it("a wrong real name costs a heart and says where it belongs; nonsense and repeats cost nothing", () => {
    const q = play();
    expect(typeIn(q, "zzq")).toBe("typo");
    expect(q.hearts).toBe(HEARTS);
    expect(typeIn(q, "pikachu")).toBe("wrong");
    expect(q.hearts).toBe(HEARTS - 1);
    expect(q.take().find((e) => e.kind === "wrong")).toMatchObject({ guess: "pikachu" });
    typeIn(q, "bulbasaur");
    expect(typeIn(q, "ivysaur")).toBe("again");
    expect(q.hearts).toBe(HEARTS - 1);
  });

  it("waits on a short name that starts a longer one until Enter", () => {
    const q = play();
    expect(q.check("mew", false)).toBe("typing");
    expect(q.check("mew", true)).toBe("wrong");
    expect(q.check("abra", false)).toBe("wrong");
  });

  it("three wrong names end the run and remember the one you missed", () => {
    const q = play();
    typeIn(q, "bulbasaur");
    for (const w of ["pikachu", "eevee", "ditto"]) typeIn(q, w);
    expect(q.phase).toBe("over");
    expect(q.named).toBe(3);
    expect(q.missed).toBe(3);
    expect(q.take().at(-1)).toEqual({ kind: "over", named: 3, won: false });
  });

  it("a hint shows a letter more each time, the first one costs a heart, never the last", () => {
    const q = play();
    expect(q.askHint()).toBe(true);
    expect(q.hint).toBe("b");
    expect(q.hearts).toBe(HEARTS - 1);
    q.askHint();
    expect(q.hint).toBe("bu");
    expect(q.hearts).toBe(HEARTS - 1);
    typeIn(q, "bulbasaur");
    expect(q.hint).toBe("");
    typeIn(q, "pikachu");
    expect(q.hearts).toBe(1);
    expect(q.askHint()).toBe(false);
  });

  it("finishing a generation gives a heart back, and naming all 809 wins", () => {
    const q = play();
    typeIn(q, "pikachu");
    while (q.phase === "play") {
      const before = q.named;
      expect(typeIn(q, NAMES[q.index].name)).toBe("right");
      if (before < 151 && q.named >= 151) expect(q.hearts).toBe(HEARTS);
    }
    expect(q.named).toBe(809);
    expect(q.take().at(-1)).toEqual({ kind: "over", named: 809, won: true });
  });
});
