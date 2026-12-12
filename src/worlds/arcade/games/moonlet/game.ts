import type { ArcadeMount } from "../../types";

export const SERVER = "https://moonlet.spotflop.dev/";

const mount: ArcadeMount = (root) => {
  const screen = document.createElement("div");
  screen.dataset.testid = "moonlet";
  screen.dataset.state = "connecting";
  screen.style.cssText = "position:absolute;inset:0;display:grid;place-items:center;container-type:size";

  const frame = document.createElement("iframe");
  frame.title = "Moonlet";
  frame.src = SERVER;
  frame.allow = "autoplay; gamepad";
  frame.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0;display:block";

  const probe = document.createElement("link");
  probe.rel = "stylesheet";
  probe.media = "not all";
  probe.href = `${SERVER}style.css`;
  probe.addEventListener("load", () => (screen.dataset.state = "up"));
  probe.addEventListener("error", () => {
    frame.remove();
    screen.dataset.state = "down";
    const note = document.createElement("p");
    note.className = "font-display";
    note.textContent = "Moonlet's server is down.";
    note.style.cssText = "margin:0;padding:0 8%;text-align:center;color:#e8edff;font-size:clamp(16px, 5cqw, 34px)";
    screen.append(note);
  });

  const focus = () => frame.contentWindow?.focus();
  frame.addEventListener("load", focus);
  root.addEventListener("pointerdown", focus);
  screen.append(frame);
  root.append(screen);
  document.head.append(probe);

  return () => {
    probe.remove();
    root.removeEventListener("pointerdown", focus);
    frame.removeEventListener("load", focus);
    frame.src = "about:blank";
    screen.remove();
  };
};

export default mount;
