// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { ATTR, css, cursorSvg, kindOf, startMittenCursors } from "../../src/features/neighbor/mittens/cursors";

describe("mitten cursors", () => {
  it("map every everyday cursor to a mitten and leave the rest alone", () => {
    const div = document.createElement("div");
    const input = document.createElement("input");
    expect(["pointer", "grab", "move", "grabbing", "text", "default", "auto", "none", "crosshair", "not-allowed"].map((c) => kindOf(c, div))).toEqual(["pointer", "grab", "grab", "grabbing", "text", "default", "default", null, null, null]);
    expect(kindOf("auto", input)).toBe("text");
    for (const k of ["default", "pointer", "text", "grab", "grabbing"] as const) {
      expect(cursorSvg(k)).toMatch(/^<svg [^>]*width="32" height="32"/);
      expect(css()).toContain(`[${ATTR}="${k}"]{cursor:url("data:image/svg+xml,`);
    }
  });

  it("dress whatever the pointer is over, follow its cursor changes, and undress on stop", async () => {
    const stop = startMittenCursors();
    expect(document.head.querySelector("style[data-mitten-cursors]")).not.toBeNull();
    const knob = document.createElement("span");
    knob.style.cursor = "grab";
    const plain = document.createElement("p");
    plain.style.cursor = "auto";
    document.body.append(knob, plain);
    knob.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
    expect(knob.getAttribute(ATTR)).toBe("grab");
    knob.style.cursor = "grabbing";
    await Promise.resolve();
    expect(knob.getAttribute(ATTR)).toBe("grabbing");
    plain.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
    expect(knob.hasAttribute(ATTR)).toBe(false);
    expect(plain.getAttribute(ATTR)).toBe("default");
    stop();
    expect(plain.hasAttribute(ATTR)).toBe(false);
    expect(document.head.querySelector("style[data-mitten-cursors]")).toBeNull();
  });
});
