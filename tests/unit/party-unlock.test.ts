// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const said: string[] = [];
vi.mock("../../src/utils/handlers", () => ({ showSecretMessage: (text: string) => said.push(text) }));

let clock = 0;

async function load() {
  vi.resetModules();
  const { pocket } = await import("../../src/pocket");
  const highfives = await import("../../src/secrets/spots/highfives");
  const keys = await import("../../src/secrets/keys");
  const unlock = await import("../../src/features/party/unlock");
  const press = (times = 1) => {
    for (let i = 0; i < times; i++) highfives.countHighFive((clock += 1000));
  };
  return { pocket, ...highfives, ...keys, ...unlock, press };
}

describe("party tab unlock", () => {
  beforeEach(() => {
    localStorage.clear();
    said.length = 0;
  });

  it("gates on the 400 rung of the ladder", async () => {
    const site = await load();
    expect(site.PARTY_RUNG).toBe(site.stepId(400));
    expect(site.LADDER.some((r) => r.id === site.PARTY_RUNG)).toBe(true);
  });

  it("stays hidden until the 400th high five, then arrives with the rung's message", async () => {
    const site = await load();
    site.press(399);
    expect(site.myHighFives()).toBe(399);
    expect(site.partyTab()).toBe(false);
    expect(site.partyTabArrived()).toBe(false);
    site.press();
    expect(site.partyTab()).toBe(true);
    expect(site.partyTabArrived()).toBe(true);
    expect(said.at(-1)).toBe("Party mode unlocked");
    site.partyTabSettled();
    site.press();
    expect(site.partyTabArrived()).toBe(false);
  });

  it("is already there on the next load, with no entrance", async () => {
    (await load()).press(400);
    const site = await load();
    expect(site.partyTab()).toBe(true);
    expect(site.partyTabArrived()).toBe(false);
  });

  it("keeps the tab when the count is lost, because the rung is what counts", async () => {
    (await load()).press(400);
    localStorage.removeItem("high-fives");
    localStorage.removeItem("high-fives-seal");
    const site = await load();
    site.readHighFives();
    expect(site.myHighFives()).toBe(0);
    expect(site.partyTab()).toBe(true);
  });

  it("shows once the word is typed and keeps it across loads, with no entrance at 400 later", async () => {
    let site = await load();
    site.grant("party");
    expect(site.partyTab()).toBe(true);
    expect(site.partyUnlocked()).toBe(false);
    site = await load();
    expect(site.partyTab()).toBe(true);
    site.press(400);
    expect(site.partyUnlocked()).toBe(true);
    expect(site.partyTabArrived()).toBe(false);
  });

  it("goes away again when the pouch is wiped", async () => {
    const site = await load();
    site.press(400);
    expect(site.partyTab()).toBe(true);
    site.pocket.reset();
    expect(site.partyTab()).toBe(false);
  });
});
