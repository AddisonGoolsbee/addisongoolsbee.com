import { describe, expect, it } from "vitest";
import { createChat } from "../../src/features/neighbor/chat";
import { conversation, dwell, KNOCKS } from "../../src/features/neighbor/dialogue";
import { LETTERS, MITTENS } from "../../src/features/neighbor/ids";
import { LETTER_TEXT, plainText } from "../../src/features/neighbor/letters";
import { createStory, parseStory, STORY_KEY, talkFor, type Facts } from "../../src/features/neighbor/story";
import { frameOf } from "../../src/engine/portals";
import { doorFrame } from "../../src/worlds/moon/neighborBase";

const facts = (o: Partial<Facts> = {}): Facts => ({ letters: [], heard: [], knocks: 0, open: false, ...o });

function setup() {
  const store = new Map<string, string>();
  const found = new Set<string>();
  let held: string | null = null;
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const pocket = {
    found: (id: string) => found.has(id),
    give: (id: string) => (found.has(id) ? false : (found.add(id), true)),
    held: () => held,
  };
  return { store, found, storage, pocket, hold: (id: string | null) => (held = id) };
}

describe("neighbor story", () => {
  it("stages follow the letters and the mittens", () => {
    const s = setup();
    const story = createStory(s.storage, s.pocket);
    expect(story.stage()).toBe("quiet");
    s.found.add(LETTERS.complaint);
    expect(story.stage()).toBe("complaint");
    s.found.add(LETTERS.cease);
    expect(story.stage()).toBe("cease");
    s.found.add(MITTENS);
    expect(story.stage()).toBe("open");
  });

  it("picks the conversation for the letter in hand", () => {
    expect(talkFor(facts(), null)).toBeNull();
    expect(talkFor(facts({ letters: ["complaint"] }), null)).toBeNull();
    expect(talkFor(facts({ letters: ["complaint"] }), "complaint")).toBe("complaint");
    expect(talkFor(facts({ letters: ["complaint"], heard: ["complaint"] }), "complaint")).toBe("complaint-again");
    expect(talkFor(facts({ letters: ["complaint"], heard: ["complaint"] }), null)).toBe("knock");
    expect(talkFor(facts({ letters: ["complaint", "cease"] }), "complaint")).toBe("old-letter");
    expect(talkFor(facts({ letters: ["complaint", "cease"] }), "cease")).toBe("cease");
    expect(talkFor(facts({ letters: ["complaint", "cease"], open: true }), "cease")).toBeNull();
  });

  it("remembers what was said and opens with the mittens", () => {
    const s = setup();
    s.found.add(LETTERS.complaint);
    s.hold(LETTERS.complaint);
    const story = createStory(s.storage, s.pocket);
    story.finish(story.talk()!);
    expect(createStory(s.storage, s.pocket).talk()).toBe("complaint-again");
    s.hold(null);
    story.finish("knock");
    story.finish("knock");
    expect(parseStory(s.store.get(STORY_KEY)!)).toEqual({ v: 1, heard: ["complaint", "knock"], knocks: 2 });
    s.found.add(LETTERS.cease);
    s.hold(LETTERS.cease);
    expect(story.talk()).toBe("cease");
    story.finish("cease");
    expect(s.found.has(MITTENS)).toBe(true);
    expect(story.stage()).toBe("open");
    expect(story.talk()).toBeNull();
  });

  it("ignores junk in storage", () => {
    for (const raw of [null, "", "{", "[]", '{"v":2,"heard":[]}', '{"v":1,"heard":"x"}']) expect(parseStory(raw)).toEqual({ v: 1, heard: [], knocks: 0 });
    expect(parseStory('{"v":1,"heard":["cease","bogus"],"knocks":-3}')).toEqual({ v: 1, heard: ["cease"], knocks: 0 });
  });

  it("the cease and desist opens the door before it gives the mittens", () => {
    const lines = conversation("cease");
    const open = lines.findIndex((l) => l.act === "open");
    const give = lines.findIndex((l) => l.act === "give");
    expect(open).toBeGreaterThan(-1);
    expect(give).toBeGreaterThan(open);
    expect(lines.map((l) => l.text)).toContain("Let's stop the clapping.");
  });

  it("knocks rotate", () => {
    expect(conversation("knock", 0)[0]).toBe(KNOCKS[0]);
    expect(conversation("knock", KNOCKS.length + 1)[0]).toBe(KNOCKS[1]);
  });

  it("the letters say it", () => {
    const complaint = plainText(LETTER_TEXT.complaint);
    expect(complaint).toContain("Dear neighbor,");
    expect(complaint).toContain("I've been very upset with the sound you've been making. I can hear it all the way out here on the moon. I'M PISSED.");
    expect(plainText(LETTER_TEXT.cease)).toContain("CEASE AND DESIST");
  });
});

describe("neighbor chat", () => {
  it("types, blips, fires acts and ends", () => {
    const blips: string[] = [];
    const acts: string[] = [];
    let ended = 0;
    const lines = [{ text: "Hi there." }, { text: "Door.", act: "open" as const }];
    const chat = createChat(lines, { blip: (c) => blips.push(c), act: (a) => acts.push(a), end: () => ended++ });
    chat.step(0.1);
    expect(chat.text.length).toBeGreaterThan(0);
    expect(blips.length).toBeGreaterThan(0);
    chat.step(dwell(lines[0]) + 1);
    expect(chat.index).toBe(1);
    expect(acts).toEqual(["open"]);
    chat.skip();
    expect(chat.text).toBe("Door.");
    chat.skip();
    expect(chat.done).toBe(true);
    expect(ended).toBe(1);
  });
});

describe("neighbor door frame", () => {
  it("portals.ts matches the base as built", () => {
    const built = doorFrame();
    const listed = frameOf("neighbor-door", "moon");
    for (const k of ["origin", "up", "forward"] as const) built[k].forEach((v, i) => expect(listed[k][i]).toBeCloseTo(v, 6));
  });
});
