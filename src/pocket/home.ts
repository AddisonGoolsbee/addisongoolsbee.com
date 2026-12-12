import type { Defs } from "./types";

export const HOME_FINDS = { collapse: "home-collapse", backstage: "home-backstage" } as const;

export const home: Defs = {
  unlocks: [
    { id: HOME_FINDS.collapse, name: "The Fallen Page", blurb: "Every word came down at once and nothing broke.", model: { shape: "shard", color: "#ffcf3f", accent: "#fffdf6" } },
    { id: HOME_FINDS.backstage, name: "Backstage", blurb: "The back of the page, where the lights are kept.", model: { shape: "box", color: "#a26bff", accent: "#ffcf3f" } },
  ],
};
