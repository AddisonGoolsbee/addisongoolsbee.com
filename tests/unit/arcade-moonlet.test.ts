import { describe, expect, it } from "vitest";
import mount, { SERVER } from "../../src/worlds/arcade/games/moonlet/game";
import type { ArcadeHost } from "../../src/worlds/arcade/types";

const host: ArcadeHost = { reducedMotion: false, touch: false, best: () => 0, record: () => null, submit: () => {}, exit: () => {} };

function setup() {
  const root = document.createElement("div");
  document.body.append(root);
  const cleanup = mount(root, host);
  const screen = root.querySelector<HTMLElement>("[data-testid=moonlet]")!;
  const probe = document.head.querySelector<HTMLLinkElement>(`link[href="${SERVER}style.css"]`)!;
  return { root, cleanup, screen, probe };
}

describe("moonlet cabinet", () => {
  it("frames the live server and checks it with a stylesheet that never applies", () => {
    const { root, cleanup, screen, probe } = setup();
    expect(root.querySelector("iframe")!.src).toBe(SERVER);
    expect(screen.dataset.state).toBe("connecting");
    expect(probe.media).toBe("not all");
    probe.dispatchEvent(new Event("load"));
    expect(screen.dataset.state).toBe("up");
    expect(root.querySelector("iframe")).not.toBeNull();
    cleanup();
  });

  it("says plainly that the server is down and drops the frame when the check fails", () => {
    const { root, cleanup, screen, probe } = setup();
    probe.dispatchEvent(new Event("error"));
    expect(screen.dataset.state).toBe("down");
    expect(root.querySelector("iframe")).toBeNull();
    expect(screen.textContent).toBe("Moonlet's server is down.");
    cleanup();
  });

  it("leaves no frame, probe or screen behind", () => {
    const { root, cleanup } = setup();
    cleanup();
    expect(root.childElementCount).toBe(0);
    expect(document.head.querySelector(`link[href="${SERVER}style.css"]`)).toBeNull();
  });
});
