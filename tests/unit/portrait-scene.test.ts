// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { emptyLooks, type Looks } from "../../src/secrets/look";
import { sceneAllowsParticles, type PortraitScene } from "../../src/features/portrait/scene";

const HOME = "/images/profile.webp";
const plain = (): PortraitScene => ({
  src: HOME,
  home: HOME,
  party: false,
  partyShowing: false,
  takeover: null,
  recursion: 0,
  changelog: false,
  swapping: false,
  looks: emptyLooks(),
  away: false,
});
const looks = (patch: Partial<Looks>): Looks => ({ ...emptyLooks(), ...patch });

describe("sceneAllowsParticles", () => {
  it("allows the plain home state, with hats, name styles, confetti shapes and backdrops", () => {
    expect(sceneAllowsParticles(plain())).toBe(true);
    expect(sceneAllowsParticles({ ...plain(), looks: looks({ props: ["hat", "shades"], name: ["rainbow" as never] }) })).toBe(true);
    expect(sceneAllowsParticles({ ...plain(), looks: looks({ particles: [{ id: "x", data: { kind: "circle" } } as never], backdrop: [{ id: "y", data: "space" } as never] }) })).toBe(true);
  });

  it.each<[string, Partial<PortraitScene>]>([
    ["another face", { src: "/images/other.webp" }],
    ["party", { party: true }],
    ["party still on screen", { partyShowing: true }],
    ["backstage", { takeover: "backstage" }],
    ["collapse", { takeover: "collapse" }],
    ["travel", { takeover: "travel" }],
    ["recursion", { recursion: 1 }],
    ["changelog", { changelog: true }],
    ["face swap", { swapping: true }],
    ["projects zoom", { away: true }],
    ["persona", { looks: looks({ persona: [{ id: "p", data: {} } as never] }) }],
    ["filter", { looks: looks({ filter: ["mirror"] }) }],
    ["marks", { looks: looks({ marks: ["lines"] }) }],
    ["scene", { looks: looks({ scene: ["gravity"] }) }],
    ["a new looks channel", { looks: { ...emptyLooks(), later: ["x"] } as Looks }],
  ])("turns particles off for %s", (_, patch) => {
    expect(sceneAllowsParticles({ ...plain(), ...patch })).toBe(false);
  });
});
