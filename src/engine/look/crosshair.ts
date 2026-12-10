export interface Crosshair {
  readonly el: HTMLElement;
  set(visible: boolean, hot: boolean): void;
  dispose(): void;
}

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
  el.style.opacity = "0";
  parent.append(el);
  let state = "";
  return {
    el,
    set(visible, hot) {
      const next = `${visible}${hot}`;
      if (next === state) return;
      state = next;
      el.style.opacity = visible ? "1" : "0";
      el.dataset.hot = String(hot);
      el.style.color = hot ? "#ffcf3f" : "rgba(232,237,255,0.8)";
      el.style.transform = hot ? "scale(1.35) rotate(45deg)" : "scale(1)";
    },
    dispose() {
      el.remove();
    },
  };
}
