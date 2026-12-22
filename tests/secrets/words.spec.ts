import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { blurb, nameEl, navButton, openHome, portraits, typeSecret, waitForEntrance } from "../support/site";
import { secretHashes, secretsSourcePath } from "../support/secretHashes";
import { candidates, normalize } from "../../src/secrets/spell";
import { sha256 } from "../../src/utils/cryptography";
import { decode } from "../support/cookieDecode";
import { ARISTOCRAT, VIGENERE } from "../../src/secrets/spots/ciphers";

const passwordsPath = resolve(__dirname, "..", "passwords.local.json");
const words: Record<string, string> = existsSync(passwordsPath) ? JSON.parse(readFileSync(passwordsPath, "utf8")) : {};

const entries = [...readFileSync(secretsSourcePath, "utf8").matchAll(/hash:\s*"([0-9a-f]{64})",\s*id:\s*"([^"]+)"(?:,\s*keys:\s*\[([^\]]*)\])?/g)].map((m) => ({
  hash: m[1],
  id: m[2],
  keys: m[3] ? [...m[3].matchAll(/"([^"]+)"/g)].map((k) => k[1]) : [],
}));
const byId = new Map(entries.map((e) => [e.id, e]));
const chained = new Set(
  readFileSync(secretsSourcePath, "utf8")
    .split(/(?=hash:\s*")/)
    .filter((block) => /chain:\s*true/.test(block.split(/onUnlock/)[0]))
    .map((block) => block.match(/hash:\s*"([0-9a-f]{64})"/)![1]),
);

function word(id: string) {
  const e = byId.get(id);
  if (!e) throw new Error(`no secret with id ${id}`);
  const w = words[e.hash];
  if (typeof w !== "string" || !w.trim()) throw new Error(`tests/passwords.local.json has no word for ${e.hash.slice(0, 6)}`);
  return w;
}

const PAD: Record<string, string> = { a: "2", b: "22", c: "222", d: "3", e: "33", f: "333", g: "4", h: "44", i: "444", j: "5", k: "55", l: "555", m: "6", n: "66", o: "666", p: "7", q: "77", r: "777", s: "7777", t: "8", u: "88", v: "888", w: "9", x: "99", y: "999", z: "9999" };
const onKeypad = (w: string) => [...normalize(w)].map((c) => PAD[c]).join(" ");
const QWERTY = "qwertyuiop[]asdfghjkl;'zxcvbnm,./";
const DVORAK = "',.pyfgcrl/=aoeuidhtns-;qjkxbmwvz";
const onDvorak = (w: string) => [...normalize(w)].map((c) => QWERTY[DVORAK.indexOf(c)] ?? c).join("");

const shows = (el: Locator, w: string) => expect.poll(async () => (await el.textContent()) === w, { message: "it does not show the expected word" }).toBe(true);
const bottomMessage = (page: Page) => page.locator('div[role="status"]');
const heldKeys = (page: Page) => page.evaluate(() => (document.documentElement.dataset.keys ?? "").split(" ").filter(Boolean));
const portraitStyle = (page: Page) => portraits(page).first().getAttribute("style");
const listening = (page: Page) =>
  expect(async () => {
    await typeSecret(page, "x");
    await expect(page.getByTestId("secret-typing-text")).toBeVisible({ timeout: 500 });
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("secret-typing-text")).toHaveCount(0, { timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
const say = async (page: Page, w: string) => {
  await listening(page);
  await page.evaluate(() => {
    const seen = () => !!document.querySelector('[data-testid="secret-unlock-pulse"]');
    const w = window as unknown as { __pulsed: boolean };
    w.__pulsed = false;
    const watch = new MutationObserver(() => seen() && ((w.__pulsed = true), watch.disconnect()));
    watch.observe(document.body, { childList: true, subtree: true });
  });
  await typeSecret(page, w);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __pulsed: boolean }).__pulsed), { message: "the unlock did not fire" }).toBe(true);
  await expect(page.getByTestId("secret-typing-text")).toHaveCount(0, { timeout: 3_000 });
};

const recordToasts = (page: Page) =>
  page.addInitScript(() => {
    const seen: string[] = ((window as unknown as { __toasts: string[] }).__toasts = []);
    new MutationObserver(() => {
      const t = document.querySelector<HTMLElement>("[data-testid=message]")?.textContent;
      if (t && seen.at(-1) !== t) seen.push(t);
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
const toasts = (page: Page) => page.evaluate(() => (window as unknown as { __toasts: string[] }).__toasts);
const saidOnly = async (page: Page, line: string, name: string) => {
  await expect.poll(() => toasts(page), { message: `never said "${line}"`, timeout: 10_000 }).toContain(line);
  await page.waitForTimeout(1500);
  expect(await toasts(page), `the find named itself: ${name}`).not.toContain(name);
};

test.use({ allowExternalRequests: true });

test("every word in the local file hashes to its entry, and no word fires early while another is typed, except inside a chain", async () => {
  const known = secretHashes.filter((h) => typeof words[h] === "string" && words[h].trim());
  expect(known.length, "tests/passwords.local.json is empty").toBeGreaterThan(0);
  const plain = new Map<string, string>();
  for (const h of known) {
    expect(await sha256(normalize(words[h])), `entry ${h.slice(0, 6)} does not hash to itself`).toBe(h);
    plain.set(normalize(words[h]), h);
  }
  const clashes: string[] = [];
  for (const [w, h] of plain) {
    const typed = [w, onKeypad(w)];
    for (const t of typed)
      for (let i = 1; i <= t.length; i++)
        for (const c of candidates(t.slice(0, i))) {
          const other = plain.get(c);
          if (other && other !== h && !(chained.has(other) && chained.has(h))) clashes.push(`${other.slice(0, 6)} fires while typing ${h.slice(0, 6)}`);
        }
  }
  expect([...new Set(clashes)]).toEqual([]);
});

test.describe("the raw site", () => {
  test.use({ access: "none" });

  test("shows only projects, the changelog and the hidden secrets tab until a word is found, with no ring planet, no arcade planet and no pouch", async ({ page }) => {
    await openHome(page);
    await expect(page.locator("button.navbarButton")).toHaveText(["secrets", "changelog"]);
    await expect(page.locator("a.navbarButton[href='/projects']")).toHaveCount(1);
    await expect(page.getByTestId("planet-ring")).toHaveCount(0);
    await expect(page.getByTestId("destination-ring")).toHaveCount(0);
    await expect(page.getByTestId("planet-berry")).toHaveCount(0);
    await expect(page.getByTestId("destination-berry")).toHaveCount(0);
    await expect(page.getByTestId("destination-moon")).toHaveCount(0);
    await expect(page.getByTestId("pocket")).toHaveCount(0);
    expect(await heldKeys(page)).toEqual([]);
  });

  for (const e of entries.filter((x) => x.keys.length && words[x.hash])) {
    test(`${e.hash.slice(0, 6)} hands over its keys`, async ({ page }) => {
      await openHome(page);
      await say(page, word(e.id));
      await expect.poll(() => heldKeys(page)).toEqual(expect.arrayContaining(e.keys));
      await expect(page.getByTestId("pocket")).toHaveCount(1);
    });
  }

  test("the moon word lets the moon fly, and the keys outlast a reload", async ({ page }) => {
    await openHome(page);
    await say(page, word("moon"));
    await expect(page.getByTestId("destination-moon")).toHaveCount(1);
    await openHome(page);
    expect(await heldKeys(page)).toContain("moon");
  });

  test("direct URLs still load without any key", async ({ page }) => {
    await page.goto("/moon");
    await expect(page.locator("canvas").first()).toBeVisible();
    expect(await heldKeys(page)).toEqual([]);
  });

  test("a word as the path is heard by the 404 page", async ({ page }) => {
    await page.goto(`/${encodeURIComponent(word("cord"))}`);
    await expect(page.getByTestId("not-found")).toBeVisible();
    await expect.poll(() => heldKeys(page)).toContain("cord");
  });

  test("a word as the fragment is heard and then taken out of the URL", async ({ page }) => {
    await page.goto(`/#${encodeURIComponent(word("cord"))}`);
    await expect.poll(() => heldKeys(page)).toContain("cord");
    expect(new URL(page.url()).hash).toBe("");
  });

  test("a pasted word is heard", async ({ page }) => {
    await openHome(page);
    await page.evaluate((w) => {
      const data = new DataTransfer();
      data.setData("text", w);
      window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, word("cord"));
    await expect.poll(() => heldKeys(page)).toContain("cord");
  });

  test("the 1,600 rung persona has its own word that waits for the claps and brings it back after the reset word", async ({ page }) => {
    await openHome(page);
    await say(page, word("speed-clapper"));
    await expect(bottomMessage(page)).toHaveText("Not yet.");
    await expect(nameEl(page)).not.toHaveText("Speed Clapper");
    await page.evaluate(() => {
      localStorage.setItem("high-fives", "1600");
      localStorage.setItem("high-fives-seal", (1601 * 7919).toString(36));
      localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100", "high-five-400", "high-five-1600"], held: null }));
    });
    await openHome(page, "/", "Speed Clapper");
    await say(page, word("normalize"));
    await expect(nameEl(page)).not.toHaveText("Speed Clapper");
    await say(page, word("speed-clapper"));
    await expect(nameEl(page)).toHaveText("Speed Clapper");
    await expect(page.getByTestId("blurb-start")).toContainText("My record is 1175 claps in one minute");
  });

  test("a first timer who never opened the secrets page still hears about the new way in", async ({ page }) => {
    await openHome(page);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("pocket"))).toBeNull();
    await say(page, word("moon"));
    await expect(bottomMessage(page).filter({ hasText: "new way in" })).toHaveText("A new way in is on the secrets page.", { timeout: 15_000 });
    await page.waitForTimeout(1000);
    await expect(bottomMessage(page).filter({ hasText: "new way in" })).toBeVisible();
  });
});

test.describe("looks", () => {
  test("two filter words stack, and saying one again takes only it off", async ({ page }) => {
    await openHome(page);
    await say(page, word("mirror"));
    await say(page, word("sketch"));
    await expect.poll(() => portraitStyle(page)).toMatch(/scale: -1 1.*url\("?#look-sketch"?\)/);
    await say(page, word("mirror"));
    await expect.poll(() => portraitStyle(page)).not.toMatch(/scale: -1 1/);
    expect(await portraitStyle(page)).toMatch(/url\("?#look-sketch"?\)/);
  });

  test("a look lasts through a reload in the same tab", async ({ page }) => {
    await openHome(page);
    await say(page, word("upside"));
    await expect(nameEl(page)).toHaveCSS("rotate", "180deg");
    await openHome(page);
    await expect(nameEl(page)).toHaveCSS("rotate", "180deg");
  });

  test("a word typed on a keypad is heard", async ({ page }) => {
    await openHome(page);
    await say(page, onKeypad(word("segments")));
    await expect(nameEl(page)).toHaveCSS("font-style", "italic");
  });

  test("Backspace and the last letter say a word again without retyping it", async ({ page }) => {
    await openHome(page);
    await listening(page);
    const w = word("mirror");
    await typeSecret(page, w);
    await expect.poll(() => portraitStyle(page)).toContain("scale: -1 1");
    await page.keyboard.press("Backspace");
    await page.keyboard.type(w.slice(-1));
    await expect.poll(() => portraitStyle(page)).not.toContain("scale: -1 1");
  });

  test("a word typed on a Dvorak layout is heard", async ({ page }) => {
    await openHome(page);
    await say(page, onDvorak(word("mirror")));
    await expect.poll(() => portraitStyle(page)).toContain("scale: -1 1");
  });
});

test("in a world, words are not heard even with the pocket open", async ({ page }) => {
  await page.addInitScript(() => localStorage.getItem("pocket") ?? localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["lint"], found: ["lint"], held: null })));
  await page.goto("/moon");
  await expect(page.getByTestId("pocket-pouch")).toBeVisible();
  await page.waitForTimeout(3_000);
  await page.getByTestId("pocket-pouch").click();
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-open", "1");
  await page.keyboard.type(word("mirror"));
  await page.waitForTimeout(500);
  await expect(page.getByTestId("secret-typing-text")).toHaveCount(0);
  await expect(page.getByTestId("secret-unlock-pulse")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("looks") ?? "")).not.toContain("mirror");
});

test.describe("from Addison's notes", () => {
  const keysOf = async (page: Page, text: string) => {
    await page.evaluate((t) => {
      for (const key of t) window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    }, text);
  };

  test("a word with a letter a US keyboard can't type is heard from another layout", async ({ page }) => {
    await openHome(page);
    await listening(page);
    await keysOf(page, word("foreign"));
    await expect(page.getByTestId("secret-unlock-pulse")).toBeAttached();
    await expect(page.getByTestId("cursor-trail")).toBeAttached();
  });

  test("a near miss gets a short reply at the bottom and nothing else", async ({ page }) => {
    await openHome(page);
    await listening(page);
    const before = await page.evaluate(() => sessionStorage.getItem("looks"));
    await typeSecret(page, words[Object.keys(words).find((h) => h.startsWith("e63cf3"))!]);
    await expect(bottomMessage(page)).toHaveText("Say it like you mean it.");
    expect(await page.evaluate(() => sessionStorage.getItem("looks"))).toBe(before);
  });

  test("select all picks only the greeting, and the greeting is a word that puts a hat on", async ({ page }) => {
    await openHome(page);
    await page.locator("body").click({ position: { x: 5, y: 300 } });
    await page.keyboard.press("ControlOrMeta+a");
    expect(await page.evaluate(() => getSelection()?.toString())).toBe("Howdy!");
    await say(page, word("howdy"));
    await expect(page.getByTestId("prop-hat")).toBeVisible();
  });

  test("the reversed name and last name first both turn the name upside down", async ({ page }) => {
    await openHome(page);
    await say(page, word("upside-back"));
    await expect(nameEl(page)).toHaveCSS("rotate", "180deg");
    await say(page, word("upside-swap"));
    await expect(nameEl(page)).not.toHaveCSS("rotate", "180deg");
  });

  test("the inverse word inverts the portrait", async ({ page }) => {
    await openHome(page);
    await say(page, word("invert"));
    await expect.poll(() => portraitStyle(page)).toContain("invert(1)");
  });

  test("every filter and name style on at once brings out a new look", async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem("looks")) return;
      const looks = { v: 1, persona: [], particles: [], backdrop: [], filter: ["mirror", "squircle", "facets", "sketch", "blur", "invert"], name: ["rainbow", "echo", "upside", "segments"], marks: [], props: [], scene: [] };
      sessionStorage.setItem("looks", JSON.stringify(looks));
    });
    await openHome(page);
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.look)).toContain("filter:prism");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? [])).toContain("all-at-once");
  });

  test("at the deepest recursion the name and blurb change and a word waits at the bottom", async ({ page }) => {
    await page.goto("/?recursion=100");
    await expect(nameEl(page)).toHaveText("Addison Goolsbee, all the way down");
    const text = (await page.getByTestId("blurb").textContent()) ?? "";
    expect(text).toContain(normalize(word("gnome")));
    await say(page, word("gnome"));
    await expect(page.getByTestId("gnome")).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired), { timeout: 15_000 }).toContain("gnome.tune");
  });

  test("ten kumquats bring the goose in upright", async ({ page }) => {
    test.setTimeout(150_000);
    await openHome(page);
    for (let i = 0; i < 10; i++) await say(page, word("flyer"));
    await expect(page.locator('img[alt="Addison"][data-turned]')).toHaveCount(1, { timeout: 20_000 });
    await expect(portraits(page).first()).toHaveCSS("rotate", "180deg");
  });

  test("emoji stars sit where the stars were, at star size", async ({ page }) => {
    await openHome(page);
    const stars = page.locator("[data-testid=starfield] .star");
    const before = await stars.count();
    await say(page, "bicycle man");
    await expect(page.locator("[data-testid=starfield] .star[data-sprite]")).toHaveCount(before);
    const size = await page.locator("[data-testid=starfield] .star[data-sprite]").evaluateAll((els) => Math.max(...els.map((el) => parseFloat((el as HTMLElement).style.width))));
    expect(size).toBeLessThanOrEqual(16);
  });

  test("the cookie quest runs from the secrets page through the easy cookies first, then back through every store with harder ciphers, each cookie opening the next", async ({ page }) => {
    test.setTimeout(90_000);
    await openHome(page);
    await navButton(page, "secrets").click();
    await expect(bottomMessage(page)).toHaveText("A cookie has been stored in the page.");
    const cookieJar = () => page.evaluate(() => document.cookie);
    expect(await cookieJar()).not.toContain("%20");
    const first = (await cookieJar()).match(/cookie=([^;]*)/)![1];
    await expect(page.getByTestId("secret-unlock-pulse")).toHaveCount(0);
    await typeSecret(page, word("cookie-2"));
    await page.waitForTimeout(400);
    await expect(page.getByTestId("secret-unlock-pulse"), "a later cookie opened before the first").toHaveCount(0);
    await page.keyboard.press("Escape");
    await say(page, first);
    const stored = () => page.evaluate(() => localStorage.getItem("cookie"));
    const session = () => page.evaluate(() => sessionStorage.getItem("cookie"));
    const cached = () =>
      page.evaluate(async () => {
        const r = await (await caches.open("cookie jar")).match("/cookie");
        return r ? { body: await r.text() } : null;
      });
    const jar = () =>
      page.evaluate(
        () =>
          new Promise<unknown>((done) => {
            const open = indexedDB.open("cookie jar");
            open.onsuccess = () => {
              if (!open.result.objectStoreNames.contains("jar")) return done(null);
              const get = open.result.transaction("jar").objectStore("jar").get("cookie");
              get.onsuccess = () => done(get.result ?? null);
            };
          }),
      );
    const second = atob((await stored())!);
    await say(page, second);
    const third = decode.hex((await session())!);
    await say(page, third);
    await expect.poll(jar).not.toBeNull();
    const fourth = decode.rot13((await jar()) as string);
    await say(page, fourth);
    await expect.poll(cached).not.toBeNull();
    const fifth = decode.binary((await cached())!.body);
    await say(page, fifth);
    await expect(bottomMessage(page)).toHaveText("Another cookie has been stored. Somewhere you've looked before.");
    const sixth = decode.baconian((await stored())!);
    await say(page, sixth);
    await expect.poll(async () => typeof (await jar())).toBe("object");
    const affine = (await jar()) as { a: number; b: number; cookie: string };
    const seventh = decode.affine(affine.cookie, affine.a, affine.b);
    await say(page, seventh);
    await expect.poll(async () => (await cached())?.body.split("\n")[0]).toBe(VIGENERE);
    const eighth = decode.vigenere((await cached())!.body.split("\n")[1], seventh);
    await say(page, eighth);
    await expect.poll(async () => /^[A-Z]/.test((await session()) ?? "")).toBe(true);
    expect(await page.evaluate(() => sessionStorage.getItem("cookie hint"))).toBe(ARISTOCRAT);
    const ninth = decode.aristocrat((await session())!).match(/next cookie is (.+?)\. eat/)![1];
    await say(page, ninth);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}").items ?? [])).toContain("cookie-jar");
    await page.evaluate(() => (document.cookie = "cookie=; path=/; max-age=0"));
    await openHome(page);
    await navButton(page, "secrets").click();
    await expect(blurb(page).getByText("Nice job finding this!")).toBeVisible();
    await page.waitForTimeout(800);
    await expect(bottomMessage(page)).not.toHaveText("A cookie has been stored in the page.");
  });

  test("the secrets page chain runs down, across, a useless machine, between the lines, a blink, numbers and a shift, and lights the tab", async ({ page }) => {
    test.setTimeout(60_000);
    await recordToasts(page);
    await openHome(page);
    await navButton(page, "secrets").click();
    await shows(page.getByTestId("page-bottom"), word("page-1"));
    await say(page, word("page-1"));
    await shows(page.getByTestId("page-wide"), word("page-2"));
    await say(page, word("page-2"));
    const flip = page.getByTestId("machine-switch");
    await flip.scrollIntoViewIfNeeded();
    for (let i = 0; i < 3; i++) {
      await expect(flip).toHaveAttribute("aria-checked", "false");
      await flip.click();
    }
    await shows(page.getByTestId("machine-word"), word("page-3"));
    await say(page, word("page-3"));
    const lit = () => page.evaluate(() => [...(CSS.highlights.get("page-letters") ?? [])].map((r) => r.toString()).join(""));
    await expect.poll(async () => (await lit()).toLowerCase() === normalize(word("page-4")), { message: "the lit letters do not spell the next word", timeout: 15_000 }).toBe(true);
    await say(page, await lit());
    await expect(page.getByTestId("page-blink")).toHaveAttribute("data-lit", "1");
    await expect(page.getByTestId("page-blink")).not.toHaveAttribute("data-lit", "1");
    const heard = (await toasts(page)).length;
    await say(page, word("page-5"));
    await expect.poll(async () => (await toasts(page)).length).toBeGreaterThan(heard);
    await page.waitForTimeout(1500);
    expect(await toasts(page)).not.toContain("Blinking");
    const count = (await page.getByTestId("page-count").textContent())!.split("…")[1];
    const counted = count.trim().split(/\s{3}/).map((w) => w.split(" ").map((n) => String.fromCharCode(96 + Number(n))).join("")).join(" ");
    expect(normalize(counted)).toBe(normalize(word("page-6")));
    await say(page, counted);
    const far = (await page.getByTestId("page-shift").textContent())!.split(":")[1].trim();
    const back = far.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 97 + 25) % 26) + 97));
    expect(normalize(back)).toBe(normalize(word("page-7")));
    await say(page, back);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? [])).toContain("the-whole-page");
    await navButton(page, "secrets").click();
    await expect(navButton(page, "secrets")).not.toHaveClass(/text-transparent/);
    await page.reload();
    await expect(navButton(page, "secrets")).toHaveClass(/text-gold/);
  });

  test("my name is: hidden, in the tab, in the font, then after a wait", async ({ page }) => {
    test.setTimeout(90_000);
    await openHome(page);
    await navButton(page, "changelog").click();
    const start = page.getByTestId("changelog-ink");
    await expect(start).not.toBeEmpty();
    const opener = (await start.textContent())!;
    await page.getByTestId("changelog-close").click();
    await say(page, opener);
    const hidden = page.getByTestId("name-is-hidden");
    await expect(hidden).not.toBeEmpty();
    await expect(hidden).toHaveCSS("color", "rgba(0, 0, 0, 0)");
    await say(page, (await hidden.textContent())!);
    await expect(page.getByTestId("name-is")).toHaveText("My name is in the browser tab");
    await say(page, await page.title());
    const font = await page.getByTestId("name-is").locator("span").evaluate((el) => getComputedStyle(el).fontFamily.replace(/"/g, ""));
    await say(page, font);
    await expect(page.getByTestId("name-is")).toHaveText(/^My name is wait for it\.*$/);
    await expect(page.getByTestId("name-is")).toHaveText(/wait for it [a-z ]+$/, { timeout: 25_000 });
    const last = (await page.getByTestId("name-is").textContent())!.replace("My name is wait for it ", "");
    await say(page, last);
    await expect(nameEl(page)).toHaveText(last.replace(/\b\w/g, (c) => c.toUpperCase()));
    await expect(blurb(page)).toContainText("Took you long enough");
    await expect(blurb(page)).not.toContainText("When I'm not coding");
    const tunes = () => page.evaluate(() => (window as unknown as { __jukebox: { songs(): string[] } }).__jukebox.songs());
    await expect.poll(tunes).toEqual(expect.arrayContaining(["moon-tune", "look-closer"]));
    await page.getByTestId("pocket-pouch").click();
    await expect(page.getByTestId("pocket-panel")).toBeVisible();
    await expect(page.getByTestId("pocket-panel").locator("[data-song], [data-track]")).toHaveCount(0);
  });

  test("high fives count up to rewards, and a rung with no prize message says where the next one is", async ({ page }) => {
    const seed = (n: number) =>
      page.evaluate((n) => {
        localStorage.setItem("high-fives", String(n));
        localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
      }, n);
    await openHome(page);
    await seed(24);
    const five = page.getByRole("button", { name: "Clap", exact: true });
    await five.click();
    await expect(bottomMessage(page)).toHaveText("You got the Clappy Plant");
    await seed(1599);
    await page.waitForTimeout(300);
    await five.click();
    await expect(bottomMessage(page)).toHaveText("Next thing at 6,400.");
  });

  for (const [id, prop] of [["glad", "sparkles"], ["rad", "shades"], ["grad", "cap"], ["sad", "cloud"]] as const)
    test(`the ${id} cast member takes the stage with a prop`, async ({ page }) => {
      await openHome(page);
      await say(page, word(`cast-${id}`));
      await expect(nameEl(page)).not.toHaveText("Addison Goolsbee");
      await expect(page.getByTestId(`prop-${prop}`)).toBeVisible();
    });

  test("the angry one hates the hat, then comes round to it", async ({ page }) => {
    await openHome(page);
    await say(page, word("cast-mad"));
    const angry = await blurb(page).textContent();
    await say(page, word("howdy"));
    await expect(page.getByTestId("prop-hat")).toBeVisible();
    await expect.poll(() => blurb(page).textContent()).not.toBe(angry);
    await say(page, word("howdy"));
    await expect.poll(() => blurb(page).textContent()).toBe(angry);
  });

  test("meeting the troll leaves his note on the 404 page", async ({ page }) => {
    await openHome(page);
    await say(page, word("cast-troll"));
    await expect(page.getByTestId("prop-brows")).toBeVisible();
    await page.goto("/not-a-real-page");
    await expect(page.getByTestId("troll-graffiti")).toBeVisible();
  });

  test("the troll's own site lives on his subdomain, with a fund, a roller, spoilers and his own 404", async ({ page }) => {
    const host = `${normalize(word("cast-troll"))}.addisongoolsbee.com`;
    const base = test.info().project.use.baseURL!;
    await page.routeWebSocket(new RegExp(host.replace(/\./g, "\\.")), () => {});
    await page.route(`https://${host}/**`, async (route) => {
      const u = new URL(route.request().url());
      await route.fulfill({ response: await route.fetch({ url: new URL(u.pathname + u.search, base).toString() }) });
    });
    await page.goto(`https://${host}/`);
    await expect(page.getByTestId("troll-site")).toBeVisible();
    await page.getByTestId("troll-fund").getByRole("button").click();
    await expect(page.getByTestId("troll-declined")).toBeVisible();
    await page.getByTestId("troll-roll").click();
    await expect(page.getByTestId("troll-rolled")).toHaveText(/^\d+$/);
    await expect(page.getByTestId("troll-spoiler")).toHaveCount(5);
    await page.goto(`https://${host}/nope`);
    await expect(page.getByTestId("troll-404")).toBeVisible();
  });

  test("the secrets page hides its hints, keeps the console quiet and lists what you've found in order", async ({ page }) => {
    const logs: string[] = [];
    page.on("console", (m) => m.type() === "info" && m.text().trim() && logs.push(m.text()));
    await openHome(page);
    await say(page, word("mirror"));
    await navButton(page, "secrets").click();
    await expect(page.getByTestId("secrets-found")).toContainText("Mirror Image");
    await expect(page.locator("[data-hint]")).toHaveCount(14);
    for (const n of [1, 2, 4, 8, 9, 12, 13, 14, 15, 16, 17, 26, 27]) await expect(page.locator(`[data-hint="${n}"]`)).not.toHaveText("");
    await expect(page.locator('[data-hint="5"]')).toHaveAttribute("aria-label", /\S/);
    await page.waitForTimeout(500);
    expect(logs).toEqual([]);
    await expect(page.locator('[data-hint="9"]')).toBeVisible();
    await page.getByTestId("blurb").locator("p").first().dblclick();
    await expect(page.locator('[data-hint="10"]')).toBeVisible();
  });

  test("the ways in open ring by ring as each place is found", async ({ page }) => {
    const shown = () => page.locator("[data-hint]").evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-hint"))).filter((n) => n > 12));
    await openHome(page);
    await navButton(page, "secrets").click();
    await expect.poll(shown).toEqual([13, 14, 15, 16, 17, 26, 27]);
    for (const [id, more] of [["moon", [18, 19]], ["galaxy", [20]], ["station", [21, 22, 23]], ["lighthouse", [24]], ["backstage", [25]]] as const) {
      const before = await shown();
      await say(page, word(id));
      await expect.poll(shown).toEqual([...before, ...more].sort((a, b) => a - b));
      await expect(bottomMessage(page).filter({ hasText: "new way in" })).toHaveText("A new way in is on the secrets page.", { timeout: 15_000 });
    }
    for (let n = 13; n <= 27; n++) await expect(page.locator(`[data-hint="${n}"]`)).toHaveText(/\S/);
  });

  test("the planets in the air hint spells out the start of its word, with no Alt in it", async ({ page }) => {
    await openHome(page);
    await navButton(page, "secrets").click();
    await expect(page.locator('[data-hint="26"]')).toHaveText(/[a-z]_{3}/i);
    const text = (await page.locator('[data-hint="26"]').textContent())!;
    expect(text).not.toMatch(/\balt\b/i);
    const stem = text.match(/([a-z]+)_{3}/i)![1].toLowerCase();
    expect(normalize(word("juggle")).startsWith(stem)).toBe(true);
  });

  test("the alias chain ends on a find, and its last answer means nothing before the last alias", async ({ page }) => {
    await openHome(page);
    await listening(page);
    await typeSecret(page, word("persona4"));
    await expect(page.getByTestId("secret-unlock-pulse")).toHaveCount(0);
    await page.keyboard.press("Enter");
    for (const id of ["persona0", "persona1", "persona2", "persona3", "persona4"]) await say(page, word(id));
    await navButton(page, "secrets").click();
    await expect(page.getByTestId("secrets-found")).toContainText("End of the Chain");
  });

  test("the last word only answers once everything else is found", async ({ page }) => {
    const ids = entries.map((e) => e.id);
    await openHome(page);
    await say(page, word("super"));
    await expect(bottomMessage(page)).toHaveText("Not yet.");
    await page.evaluate((all) => {
      const saved = JSON.parse(localStorage.getItem("pocket") ?? '{"v":1,"items":[],"found":[],"held":null}');
      saved.found = [...new Set([...saved.found, ...all.filter((id) => id !== "super").map((id) => `word:${id}`)])];
      localStorage.setItem("pocket", JSON.stringify(saved));
    }, ids);
    await openHome(page);
    await navButton(page, "secrets").click();
    await expect(page.getByTestId("secrets-last")).toContainText("One more");
    await say(page, word("super"));
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("pocket")!).found)).toContain("the-last-secret");
  });

  test("alt click gives the name a second action", async ({ page }) => {
    await openHome(page);
    await nameEl(page).click({ modifiers: ["Alt"] });
    await expect(nameEl(page)).toHaveAttribute("data-backwards", "1");
    await expect(nameEl(page)).toHaveCSS("unicode-bidi", "bidi-override");
    await expect(nameEl(page)).not.toHaveAttribute("data-backwards", "1", { timeout: 4_000 });
    await expect(nameEl(page)).toHaveText("Addison Goolsbee");
  });

  test("the shrink ray word shrinks the moon you can see, and saying it again puts it back", async ({ page }) => {
    await openHome(page);
    await waitForEntrance(page);
    const moon = page.getByTestId("moon");
    const width = async () => (await moon.boundingBox())!.width;
    const full = await width();
    await say(page, word("steal-moon"));
    await expect.poll(width).toBeLessThan(full * 0.4);
    await say(page, word("steal-moon"));
    await expect.poll(width).toBeGreaterThan(full * 0.95);
  });

  test("the moon and shrink ray words say their own lines and never their finds' names", async ({ page }) => {
    await recordToasts(page);
    await openHome(page);
    await waitForEntrance(page);
    await say(page, word("moon"));
    await saidOnly(page, "The moon noticed.", "The Moon");
    await say(page, word("steal-moon"));
    await saidOnly(page, "Shrink ray fired. The moon is yours now.", "Shrink Ray");
  });

  test("the spectrogram word brings the blob to the party", async ({ page }) => {
    await openHome(page);
    await say(page, word("spectrogram"));
    await expect(page.getByTestId("party-blob")).toBeVisible();
  });
});
