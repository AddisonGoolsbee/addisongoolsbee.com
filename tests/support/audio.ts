import type { Page } from "@playwright/test";

type Site = AudioContext & { world?: GainNode };

export const markWorldBus = (page: Page, list: string) =>
  page.evaluate((key) => {
    const w = window as unknown as Record<string, Site[]> & { __worldBus: Map<Site, GainNode | undefined> };
    w.__worldBus = new Map((w[key] ?? []).map((c) => [c, c.world]));
  }, list);

export const audioReleased = (page: Page, list: string) =>
  page.evaluate((key) => {
    const w = window as unknown as Record<string, Site[]> & { __worldBus: Map<Site, GainNode | undefined> };
    return (w[key] ?? []).every((c) => (c.world ? c.state === "running" && w.__worldBus.has(c) && c.world !== w.__worldBus.get(c) : c.state === "closed"));
  }, list);
