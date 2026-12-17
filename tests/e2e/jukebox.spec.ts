import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { navButton, openHome } from "../support/site";

declare global {
  interface Window {
    __sfx: { fired: string[]; state: () => AudioContextState | null };
    __osc: number;
    __jukebox: { songs(): string[]; fresh(): string[] };
    __outs: { since: () => number; level: () => number }[];
  }
}

const jukebox = (page: Page) => page.getByTestId("jukebox");
const panel = (page: Page) => page.getByTestId("jukebox-panel");
const songs = (page: Page) => page.evaluate(() => window.__jukebox.songs());
const seed = (page: Page, found: string[]) =>
  page.addInitScript((found) => {
    if (sessionStorage.getItem("__jukeboxSeeded")) return;
    sessionStorage.setItem("__jukeboxSeeded", "1");
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found, held: null }));
  }, found);

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    window.__osc = 0;
    const make = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      window.__osc++;
      return make.call(this);
    };
  });
});

test("the speaker gives way to a jukebox on the hundred rung", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "99");
    localStorage.setItem("high-fives-seal", (100 * 7919).toString(36));
  });
  await seed(page, ["high-five-25"]);
  await openHome(page);
  await page.mouse.click(10, 500);
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
  await expect(jukebox(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Clap", exact: true }).click();
  await expect(jukebox(page)).toBeVisible();
  await expect(page.getByTestId("sound-toggle")).toHaveCount(0);
  await jukebox(page).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const j = (await jukebox(page).boundingBox())!;
  const p = (await page.getByTestId("pocket-pouch").boundingBox())!;
  expect(j.x).toBeGreaterThan(p.x + p.width - 2);
  expect(Math.abs(j.y + j.height / 2 - (p.y + p.height / 2))).toBeLessThan(6);
  await page.reload();
  await expect(jukebox(page)).toBeVisible();
});

test("a brand new visitor's jukebox holds the seven starters and links the recording credits", async ({ page }) => {
  await openHome(page);
  expect(await songs(page)).toEqual(["comet-hop", "five-moons", "saucer-lounge", "soft-landing", "the-plant", "clair-de-lune", "moonlight-sonata"]);
  await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100"], held: null })));
  await page.reload();
  await jukebox(page).click();
  await expect(panel(page).getByTestId("jukebox-songs").locator("[data-song]")).toHaveCount(7);
  await expect(panel(page).getByRole("link", { name: "Recording credits" })).toBeVisible();
});

test.describe("with the jukebox", () => {
  test.beforeEach(async ({ page }) => seed(page, ["high-five-25", "high-five-100"]));

  test("a song heard somewhere else lands in it once, with a shine and a soft ding", async ({ page }) => {
    await openHome(page);
    expect(await songs(page)).toEqual(expect.arrayContaining(["low-orbit", "comet-hop", "night-shift", "moonlight-sonata"]));
    expect(await songs(page)).not.toContain("party");
    await expect(jukebox(page)).toHaveAttribute("data-shines", "0");
    await expect(jukebox(page).locator(".jb-glint")).toHaveCount(0);
    await navButton(page, "party").click();
    await expect.poll(() => songs(page)).toContain("party");
    await expect(jukebox(page)).toHaveAttribute("data-shines", "1");
    await expect(jukebox(page).locator(".jb-glint")).toHaveCount(1);
    await expect(jukebox(page)).toHaveAttribute("data-fresh", "1");
    expect(await page.evaluate(() => window.__sfx.fired.filter((id) => id === "jukebox.add").length)).toBe(1);
    await navButton(page, "party").click();
    await expect(page.getByTestId("party-container")).toHaveCount(0);
    await navButton(page, "party").click();
    await page.waitForTimeout(800);
    await expect(jukebox(page)).toHaveAttribute("data-shines", "1");
    expect(await page.evaluate(() => window.__sfx.fired.filter((id) => id === "jukebox.add").length)).toBe(1);
    await navButton(page, "party").click();
    await jukebox(page).click();
    await expect(panel(page).locator('[data-song="party"]')).toContainText("Party Mode");
    await expect(panel(page).locator('[data-song="party"] .jb-new')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(jukebox(page)).toHaveAttribute("data-fresh", "0");
  });

  test("opening it lists the songs, and a song plays until you stop it", async ({ page }) => {
    await openHome(page);
    await jukebox(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(panel(page).getByTestId("jukebox-songs").locator("[data-song]")).toContainText(["Low Orbit", "Comet Hop", "Night Shift", "Moonlight Sonata"]);
    const before = await page.evaluate(() => window.__osc);
    const song = panel(page).locator('[data-song="comet-hop"]');
    await song.click();
    await expect(song).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => page.evaluate(() => window.__osc)).toBeGreaterThan(before + 5);
    await panel(page).locator('[data-song="night-shift"]').click();
    await expect(song).toHaveAttribute("aria-pressed", "false");
    await expect(panel(page).locator('[data-song="night-shift"]')).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("jukebox-close").click();
    await expect(panel(page)).toHaveCount(0);
    await jukebox(page).click();
    const playing = panel(page).locator('[data-song="night-shift"]');
    await expect(playing).toHaveAttribute("aria-pressed", "true");
    await playing.click();
    await expect(playing).toHaveAttribute("aria-pressed", "false");
    const stopped = await page.evaluate(() => window.__osc);
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => window.__osc)).toBe(stopped);
  });

  test("a piano recording streams through the jukebox only once it is played, and stops", async ({ page }) => {
    const asked: string[] = [];
    page.on("request", (r) => r.url().includes("/sounds/jukebox/") && asked.push(new URL(r.url()).pathname));
    await page.addInitScript(() => {
      if (location.protocol === "about:") return;
      const w = window as unknown as { __media: { el: HTMLMediaElement; node: AudioNode }[] };
      w.__media = [];
      // The fixtures stub play() everywhere but about: frames, so borrow the real one from a blank frame.
      let real: typeof HTMLMediaElement.prototype.play | undefined;
      HTMLMediaElement.prototype.play = function () {
        if (!real) {
          const frame = document.createElement("iframe");
          frame.hidden = true;
          document.documentElement.append(frame);
          real = (frame.contentWindow as typeof window).HTMLMediaElement.prototype.play;
        }
        return real.call(this);
      };
      const make = AudioContext.prototype.createMediaElementSource;
      AudioContext.prototype.createMediaElementSource = function (el) {
        const node = make.call(this, el);
        w.__media.push({ el, node });
        return node;
      };
      const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;
      AudioNode.prototype.connect = function (this: AudioNode & { __to?: AudioNode[] }, to: AudioNode) {
        (this.__to ??= []).push(to);
        return connect.call(this, to);
      } as typeof AudioNode.prototype.connect;
    });
    await openHome(page);
    await jukebox(page).click();
    const song = panel(page).locator('[data-song="moonlight-sonata"]');
    await expect(song).toHaveText("Moonlight Sonata");
    expect(asked).toEqual([]);
    await song.click();
    await expect(song).toHaveAttribute("aria-pressed", "true");
    const media = () => (window as unknown as { __media: { el: HTMLMediaElement }[] }).__media.map((m) => ({ t: m.el.currentTime, paused: m.el.paused, src: m.el.getAttribute("src"), empty: m.el.networkState === m.el.NETWORK_EMPTY }));
    await expect.poll(() => page.evaluate(media)).toEqual([expect.objectContaining({ paused: false, src: "/sounds/jukebox/moonlight-sonata.mp3" })]);
    const t0 = (await page.evaluate(media))[0].t;
    await expect.poll(async () => (await page.evaluate(media))[0].t).toBeGreaterThan(t0 + 0.5);
    await page.evaluate(() => {
      const w = window as unknown as { __media: { node: AudioNode & { __to: (AudioNode & { __to: AudioNode[] })[] } }[]; __level: () => number };
      const out = w.__media[0].node.__to[0].__to[0];
      const tap = out.context.createAnalyser();
      out.connect(tap);
      const buf = new Float32Array(tap.fftSize);
      w.__level = () => {
        tap.getFloatTimeDomainData(buf);
        return Math.max(...buf.map(Math.abs));
      };
    });
    const level = () => page.evaluate(() => (window as unknown as { __level: () => number }).__level());
    await expect.poll(level).toBeGreaterThan(1e-4);
    expect([...new Set(asked)]).toEqual(["/sounds/jukebox/moonlight-sonata.mp3"]);
    await song.click();
    await expect(song).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => page.evaluate(media)).toEqual([{ t: 0, paused: true, src: null, empty: true }]);
    await expect.poll(level).toBe(0);
  });

  test("switching songs mid note silences the old song within 300 ms while the new one sounds", async ({ page }) => {
    await page.addInitScript(() => {
      window.__outs = [];
      const make = AudioContext.prototype.createGain;
      AudioContext.prototype.createGain = function () {
        const out = make.call(this);
        if (new Error().stack?.split("\n")[2]?.includes("/jukebox/player.ts")) {
          const tap = this.createAnalyser();
          out.connect(tap);
          const buf = new Float32Array(tap.fftSize);
          const at = this.currentTime;
          window.__outs.push({ since: () => (this.getOutputTimestamp().contextTime! - at) * 1000, level: () => (tap.getFloatTimeDomainData(buf), Math.max(...buf.map(Math.abs))) });
        }
        return out;
      };
    });
    await openHome(page);
    await jukebox(page).click();
    const level = (i: number) => page.evaluate((i) => window.__outs[i].level(), i);
    await panel(page).locator('[data-song="saucer-lounge"]').click();
    await expect.poll(() => level(0)).toBeGreaterThan(0.01);
    await panel(page).locator('[data-song="five-moons"]').click();
    const quietAfter = await page.evaluate(
      () =>
        new Promise<number | null>((done) => {
          const [old, next] = window.__outs;
          const check = () => {
            if (old.level() < 1e-3) done(next.since());
            else if (next.since() > 300) done(null);
            else setTimeout(check, 5);
          };
          check();
        }),
    );
    expect(quietAfter).not.toBeNull();
    await expect.poll(() => level(1)).toBeGreaterThan(0.01);
    expect(await level(0)).toBeLessThan(1e-3);
    expect(await page.evaluate(() => window.__outs.length)).toBe(2);
  });

  test("the one mute lives inside it and the choice survives a reload and a trip to the moon", async ({ page }) => {
    await openHome(page);
    await page.mouse.click(10, 500);
    await expect(page.getByTestId("sound-toggle")).toHaveCount(0);
    await jukebox(page).click();
    const mute = page.getByTestId("jukebox-mute");
    await expect(mute).toHaveAttribute("aria-pressed", "false");
    await expect(mute).toHaveText("Sound on");
    await mute.click();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await expect(mute).toHaveText("Sound off");
    await expect(jukebox(page)).toHaveAccessibleName(/sound off/);
    await page.keyboard.press("Escape");
    await page.evaluate(() => void (window.__sfx.fired.length = 0));
    await navButton(page, "changelog").click();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => [...window.__sfx.fired])).toEqual([]);
    await page.reload();
    await openHome(page, "/", null);
    await jukebox(page).click();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await page.goto("/moon");
    await jukebox(page).click();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await mute.click();
    await expect(mute).toHaveAttribute("aria-pressed", "false");
    await page.goto("/");
    await openHome(page, "/", null);
    await jukebox(page).click();
    await expect(mute).toHaveAttribute("aria-pressed", "false");
    await expect(mute).toHaveText("Sound on");
  });

  test("sits in the same corner on the moon and opens there too", async ({ page }) => {
    await page.goto("/moon");
    await expect(jukebox(page)).toBeVisible();
    const j = (await jukebox(page).boundingBox())!;
    expect(j.x).toBeLessThan(120);
    expect(j.y + j.height).toBeGreaterThan(900 - 90);
    await jukebox(page).click();
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
  });

  test("Escape pressed in the same tick it opens still closes it", async ({ page }) => {
    await page.goto("/moon");
    await expect(jukebox(page)).toBeVisible();
    const opened = await jukebox(page).evaluate((button: HTMLElement) => {
      button.focus();
      button.click();
      const open = !!(button.getRootNode() as ShadowRoot).querySelector("[data-testid=jukebox-panel]");
      button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true, cancelable: true }));
      return open;
    });
    expect(opened).toBe(true);
    await expect(panel(page)).toHaveCount(0);
    await jukebox(page).click();
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
  });

  test("the recordings' credits are one link away, on a page a phone can read", async ({ page }) => {
    await openHome(page);
    await jukebox(page).click();
    const link = panel(page).getByRole("link", { name: "Recording credits" });
    await expect(link).toHaveAttribute("target", "_blank");
    const href = new URL((await link.getAttribute("href"))!, page.url()).href;
    const res = await page.request.get(href);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/html");
    const body = await res.text();
    for (const fact of ["Laurens Goedhart", "https://creativecommons.org/licenses/by/3.0/", "Gymnopédie", "Frédéric Chopin"]) expect(body).toContain(fact);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(href);
    await expect(page.getByText("Gymnopédie No. 1, Lent et douloureux")).toBeVisible();
    const fit = await page.evaluate(() => {
      const text = [...document.querySelectorAll("p, dt, dd, a")].filter((el) => el.textContent!.trim());
      return {
        count: text.length,
        smallest: Math.min(...text.map((el) => parseFloat(getComputedStyle(el).fontSize))),
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    });
    expect(fit.count).toBeGreaterThan(40);
    expect(fit.smallest).toBeGreaterThanOrEqual(14);
    expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth);
  });

  test("fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openHome(page);
    await jukebox(page).click();
    const box = (await panel(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y).toBeGreaterThanOrEqual(0);
  });
});
