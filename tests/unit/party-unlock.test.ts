import { beforeEach, describe, expect, it, vi } from "vitest";

const said: string[] = [];
vi.mock("../../src/utils/handlers", () => ({ showSecretMessage: (text: string) => said.push(text) }));
vi.mock("../../src/secrets/look", () => ({ showMoves: () => {} }));

const HIGH_FIVES = "high-fives";
let clock = 0;

async function load() {
  vi.resetModules();
  const highfives = await import("../../src/secrets/spots/highfives");
  const keys = await import("../../src/secrets/keys");
  const unlock = await import("../../src/features/party/unlock");
  const { RESET_EVENT } = await import("../../src/secrets/resetEvent");
  const press = () => highfives.countHighFive((clock += 1000));
  return { ...highfives, ...keys, ...unlock, RESET_EVENT, press };
}

describe("party tab unlock", () => {
  beforeEach(() => {
    localStorage.clear();
    said.length = 0;
  });

  it("stays hidden below 400 high fives and pops in with a message on the 400th", async () => {
    localStorage.setItem(HIGH_FIVES, "398");
    const site = await load();
    expect(site.PARTY_HIGH_FIVES).toBe(400);
    expect(site.partyTab()).toBe(false);
    site.press();
    expect(site.partyTab()).toBe(false);
    expect(said).not.toContain("Party mode unlocked");
    site.press();
    expect(site.partyUnlocked()).toBe(true);
    expect(site.partyTab()).toBe(true);
    expect(site.partyTabArrived()).toBe(true);
    expect(said.at(-1)).toBe("Party mode unlocked");
    site.partyTabSettled();
    site.press();
    expect(said.filter((s) => s === "Party mode unlocked")).toHaveLength(1);
    expect(site.partyTabArrived()).toBe(false);
  });

  it("is already there on the next load, with no message and no entrance", async () => {
    localStorage.setItem(HIGH_FIVES, "399");
    (await load()).press();
    said.length = 0;
    const site = await load();
    expect(site.partyTab()).toBe(true);
    expect(site.partyTabArrived()).toBe(false);
    expect(said).toEqual([]);
  });

  it("shows once the word is typed and keeps it across loads, without a high five message later", async () => {
    let site = await load();
    expect(site.partyTab()).toBe(false);
    site.grant("party");
    expect(site.partyTab()).toBe(true);
    expect(site.partyUnlocked()).toBe(false);
    site = await load();
    expect(site.partyTab()).toBe(true);
    localStorage.setItem(HIGH_FIVES, "399");
    site.readHighFives();
    site.press();
    expect(said).not.toContain("Party mode unlocked");
    expect(site.partyTabArrived()).toBe(false);
  });

  it("goes away again when everything is forgotten", async () => {
    localStorage.setItem(HIGH_FIVES, "500");
    const site = await load();
    expect(site.partyTab()).toBe(true);
    localStorage.clear();
    site.forgetKeys();
    window.dispatchEvent(new Event(site.RESET_EVENT));
    expect(site.partyTab()).toBe(false);
  });
});
