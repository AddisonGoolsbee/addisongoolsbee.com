import { describe, expect, it } from "vitest";
import { createChat } from "../../src/features/neighbor/chat";
import { conversation, dwell, KNOCKS, WELCOME } from "../../src/features/neighbor/dialogue";
import { LETTERS, MITTENS, POSTCARD, RUNGS } from "../../src/features/neighbor/ids";
import { LETTER_TEXT, plainText } from "../../src/features/neighbor/letters";
import { createStory, nextMail, parseStory, STORY_KEY, talkFor, type Facts } from "../../src/features/neighbor/story";
import { POSTCARD_TEXT } from "../../src/features/neighbor/postcard";
import { GREETING, TIRED } from "../../src/features/neighbor/far/lines";
import { across, frameOf } from "../../src/engine/portals";
import { doorFrame } from "../../src/worlds/moon/neighborBase";

const facts = (o: Partial<Facts> = {}): Facts => ({ letters: [], heard: [], knocks: 0, open: false, welcomed: false, moved: false, ...o });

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

  it("remembers what was said, opens the door, and keeps the mittens for the welcome", () => {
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
    expect(s.found.has(MITTENS)).toBe(false);
    expect(story.facts().open).toBe(true);
    expect(story.waiting()).toBe(true);
    expect(story.stage()).toBe("open");
    expect(story.talk()).toBeNull();
    story.welcome();
    expect(s.found.has(MITTENS)).toBe(true);
    expect(story.waiting()).toBe(false);
  });

  it("ignores junk in storage", () => {
    for (const raw of [null, "", "{", "[]", '{"v":2,"heard":[]}', '{"v":1,"heard":"x"}']) expect(parseStory(raw)).toEqual({ v: 1, heard: [], knocks: 0 });
    expect(parseStory('{"v":1,"heard":["cease","bogus"],"knocks":-3}')).toEqual({ v: 1, heard: ["cease"], knocks: 0 });
  });

  it("the intercom talks about the cease and desist, and the mittens come in person", () => {
    const intercom = conversation("cease").map((l) => l.text);
    expect(intercom).toContain("Let's stop the clapping.");
    expect(intercom.some((t) => /mittens/i.test(t))).toBe(false);
    expect(WELCOME[0].text).toBe("Hi.");
    expect(WELCOME.at(-1)!.text).toMatch(/mittens/);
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

describe("neighbor moves out", () => {
  it("mail comes one piece at a time, in order, and the postcard waits for the cease and desist", () => {
    const found = new Set<string>();
    const has = (id: string) => found.has(id);
    expect(nextMail(RUNGS.complaint - 1, has)).toBeNull();
    expect(nextMail(RUNGS.postcard + 5, has)).toBe("complaint");
    found.add(LETTERS.complaint);
    expect(nextMail(RUNGS.cease - 1, has)).toBeNull();
    expect(nextMail(RUNGS.postcard + 5, has)).toBe("cease");
    found.add(LETTERS.cease);
    expect(nextMail(RUNGS.postcard - 1, has)).toBeNull();
    expect(nextMail(RUNGS.postcard, has)).toBe("postcard");
    found.add(POSTCARD);
    expect(nextMail(RUNGS.invite - 1, has)).toBeNull();
    expect(nextMail(RUNGS.invite, has)).toBe("invite");
    found.add(LETTERS.invite);
    expect(nextMail(1e12, has)).toBeNull();
    expect(RUNGS.postcard).toBe(1_638_400);
    expect(RUNGS.invite).toBe(6_553_600);
  });

  it("the postcard moves him out: door open, no more talk through it", () => {
    const s = setup();
    const story = createStory(s.storage, s.pocket);
    s.found.add(LETTERS.complaint);
    s.found.add(LETTERS.cease);
    s.found.add(POSTCARD);
    expect(story.stage()).toBe("moved");
    expect(story.facts().open).toBe(true);
    s.hold(LETTERS.cease);
    expect(story.talk()).toBeNull();
    s.found.add(MITTENS);
    expect(story.stage()).toBe("moved");
  });

  it("says it on the card and sounds tired, not angry", () => {
    expect(POSTCARD_TEXT.message).toBe("I MOVED. DON'T.");
    expect(POSTCARD_TEXT.door).toBe("Left the door open. Still don't.");
    expect(POSTCARD_TEXT.name).toBe("Postcard");
    const all = [...GREETING, ...TIRED.flat()];
    expect(all.map((l) => l.text)).toContain("Light years. LIGHT YEARS.");
    expect(all.every((l) => l.mood !== "loud" && l.mood !== "cross")).toBe(true);
    expect(all.some((l) => /high.?five/i.test(l.text))).toBe(false);
  });

  it("the back door of the old house comes out of the crate door on Hush, walking the same way", () => {
    const out = across("neighbor-move", "neighbor", { position: [0.2, 0, -7.06], look: [0, 0, -1], velocity: [0, 0, -2] });
    expect(out.position[0]).toBeCloseTo(0.2, 6);
    expect(out.position[2]).toBeCloseTo(13.94, 6);
    expect(out.velocity[2]).toBeCloseTo(-2, 6);
    const back = across("neighbor-move", "hush", out);
    back.position.forEach((v, i) => expect(v).toBeCloseTo([0.2, 0, -7.06][i], 6));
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
