import { createMemo, createRoot } from "solid-js";
import { blurbStart, isBlurry, isRainbowName, myName, partyModeActive, particleMode, profileSrc, recursionLevel } from "../../utils/state";
import type { Look } from "./look";

export const stateLook = createRoot(() =>
  createMemo<Look>(() => ({
    persona: { name: myName(), blurb: blurbStart() ?? "", portrait: profileSrc() },
    filters: isBlurry() ? ["blur"] : [],
    nameStyles: isRainbowName() ? ["rainbow"] : [],
    particles: particleMode(),
    backdrop: "space",
    marks: [],
    scene: { party: partyModeActive(), slow: false, gravity: false, app: false, recursion: recursionLevel() },
    guests: [],
  })),
);

const none: ReadonlySet<string> = new Set();
export const nothingFound = () => none;
