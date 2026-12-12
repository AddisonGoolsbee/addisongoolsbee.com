import { render } from "solid-js/web";
import { Route, Router } from "@solidjs/router";
import { Color, WebGLRenderer } from "three";
import HomePill from "../../src/components/HomePill";
import type { DestinationId } from "../../src/features/space/destinations";

export { dissolve, leave } from "../../src/engine/handoff";

export function paint(canvas: HTMLCanvasElement, color: string) {
  const renderer = new WebGLRenderer({ canvas });
  renderer.setClearColor(new Color(color), 1);
  renderer.clear();
  return renderer;
}

export function mountPill(toward: DestinationId) {
  const host = document.body.appendChild(document.createElement("div"));
  let scene!: HTMLDivElement;
  render(
    () => (
      <Router>
        <Route
          path="*"
          component={() => (
            <div ref={scene} data-testid="pill-scene" style={{ position: "fixed", inset: "0", background: "#2fc6b3", "z-index": "10" }}>
              <HomePill scene={() => scene} toward={toward} testid="pill" class="absolute left-4 top-4">
                Home
              </HomePill>
            </div>
          )}
        />
      </Router>
    ),
    host,
  );
}
