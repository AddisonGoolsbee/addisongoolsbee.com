// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  blurbStart,
  blurbType,
  changelogVisible,
  myName,
  particleEmoji,
  particleImageSrc,
  particleMode,
  partyModeActive,
  setBlurbStart,
  setBlurbType,
  setChangelogVisible,
  setMyName,
  setParticleEmoji,
  setParticleImageSrc,
  setParticleMode,
  setPartyModeActive,
  toggleChangelog,
  togglePartyMode,
} from "../../src/utils/state";

describe("particle mode helpers", () => {
  beforeEach(() => {
    setParticleMode({ kind: "circle" });
  });

  it("starts as circles", () => {
    expect(particleMode()).toEqual({ kind: "circle" });
    expect(particleEmoji()).toBe("");
    expect(particleImageSrc()).toBe("");
  });

  it("switches to a trimmed emoji and back to circles on blank input", () => {
    setParticleEmoji("  🥞 ");
    expect(particleMode()).toEqual({ kind: "emoji", emoji: "🥞" });
    expect(particleEmoji()).toBe("🥞");
    expect(particleImageSrc()).toBe("");
    setParticleEmoji("   ");
    expect(particleMode()).toEqual({ kind: "circle" });
  });

  it("switches to a trimmed image source and back to circles on blank input", () => {
    setParticleImageSrc(" /images/a.png ");
    expect(particleMode()).toEqual({ kind: "image", src: "/images/a.png" });
    expect(particleImageSrc()).toBe("/images/a.png");
    expect(particleEmoji()).toBe("");
    setParticleImageSrc("");
    expect(particleMode()).toEqual({ kind: "circle" });
  });

  it("replaces an emoji with an image and vice versa", () => {
    setParticleEmoji("🧇");
    setParticleImageSrc("/x.png");
    expect(particleEmoji()).toBe("");
    setParticleEmoji("🧇");
    expect(particleImageSrc()).toBe("");
  });
});

describe("blurb helpers", () => {
  it("setting the name or blurb returns to the default blurb", () => {
    setBlurbType("secrets");
    setMyName("Sandwich");
    expect(myName()).toBe("Sandwich");
    expect(blurbType()).toBe("default");

    setBlurbType("secrets");
    setBlurbStart("new blurb");
    expect(blurbStart()).toBe("new blurb");
    expect(blurbType()).toBe("default");
  });
});

describe("toggles", () => {
  it("toggleChangelog flips visibility", () => {
    setChangelogVisible(false);
    toggleChangelog();
    expect(changelogVisible()).toBe(true);
    toggleChangelog();
    expect(changelogVisible()).toBe(false);
  });

  it("togglePartyMode flips party mode", () => {
    setPartyModeActive(false);
    togglePartyMode();
    expect(partyModeActive()).toBe(true);
    togglePartyMode();
    expect(partyModeActive()).toBe(false);
  });
});
