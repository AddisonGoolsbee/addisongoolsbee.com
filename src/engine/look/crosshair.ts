export type Mark = "" | "hot" | "grab" | "held";

export interface Crosshair {
  readonly el: HTMLElement;
  set(visible: boolean, mark: Mark): void;
  dispose(): void;
}

const SHAPE: Record<Mark, string> = { "": "scale(1)", hot: "scale(1.35) rotate(45deg)", grab: "scale(1)", held: "scale(0.85)" };

export function createCrosshair(parent: HTMLElement): Crosshair {
  const el = document.createElement("div");
  el.dataset.testid = "crosshair";
  el.setAttribute("aria-hidden", "true");
  el.className = "absolute left-1/2 top-1/2 -ml-2 -mt-2 w-4 h-4 pointer-events-none transition-transform duration-200 ease-spring";
  for (const bar of ["left-0 top-[7px] w-4 h-0.5", "left-[7px] top-0 w-0.5 h-4"]) {
    const line = document.createElement("div");
    line.className = `absolute rounded-full bg-current ${bar}`;
    line.style.boxShadow = "0 0 0 1px rgba(5,7,15,0.5)";
    el.append(line);
  }
  const ring = document.createElement("div");
  ring.className = "absolute rounded-full border-2 border-current";
  Object.assign(ring.style, { left: "-7px", top: "-7px", width: "30px", height: "30px", opacity: "0", transition: "opacity 0.15s, transform 0.2s", boxShadow: "0 0 0 1px rgba(5,7,15,0.5), inset 0 0 0 1px rgba(5,7,15,0.5)" });
  el.append(ring);
  el.style.opacity = "0";
  parent.append(el);
  let state = "";
  return {
    el,
    set(visible, mark) {
      const next = `${visible}${mark}`;
      if (next === state) return;
      state = next;
      const grip = mark === "grab" || mark === "held";
      el.style.opacity = visible ? "1" : "0";
      el.dataset.hot = String(mark !== "");
      el.dataset.grip = String(grip);
      el.style.color = mark ? "#ffcf3f" : "rgba(232,237,255,0.8)";
      el.style.transform = SHAPE[mark];
      ring.style.opacity = grip ? "1" : "0";
      ring.style.transform = mark === "held" ? "scale(0.7)" : "scale(1)";
    },
    dispose() {
      el.remove();
    },
  };
}
