import type { ArcadeMount } from "../types";

export type FrameMessage = { arcade: "score"; score: number } | { arcade: "exit" } | { arcade: "legend"; open: boolean };

export function isMessage(data: unknown): data is FrameMessage {
  if (typeof data !== "object" || data === null) return false;
  const m = data as Record<string, unknown>;
  return m.arcade === "exit" || (m.arcade === "score" && typeof m.score === "number") || (m.arcade === "legend" && typeof m.open === "boolean");
}

export function frameUrl(src: string, o: { reducedMotion: boolean; touch: boolean; best: number | null }) {
  const url = new URL(src, location.origin);
  url.searchParams.set("reduced", o.reducedMotion ? "1" : "0");
  url.searchParams.set("touch", o.touch ? "1" : "0");
  if (o.best !== null) url.searchParams.set("best", String(o.best));
  return url.pathname + url.search;
}

export const frameMount =
  (src: string): ArcadeMount =>
  (root, host) => {
    const frame = document.createElement("iframe");
    frame.dataset.testid = "arcade-frame";
    frame.title = root.dataset.title ?? "";
    frame.allow = "autoplay; fullscreen; gamepad";
    frame.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#04060d";
    frame.src = frameUrl(src, { reducedMotion: host.reducedMotion, touch: host.touch, best: host.record?.() ?? null });
    const focus = () => frame.contentWindow?.focus();
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.contentWindow || e.origin !== location.origin || !isMessage(e.data)) return;
      if (e.data.arcade === "score") host.submit(e.data.score);
      else if (e.data.arcade === "legend") host.legend(e.data.open);
      else host.exit();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Escape" && !["Shift", "Control", "Alt", "Meta"].includes(e.key)) host.legend(false);
    };
    const onPress = () => host.legend(false);
    const loaded = () => {
      focus();
      frame.contentWindow?.addEventListener("keydown", onKey, true);
      frame.contentWindow?.addEventListener("pointerdown", onPress, true);
    };
    window.addEventListener("message", onMessage);
    frame.addEventListener("load", loaded);
    root.addEventListener("pointerdown", focus);
    root.append(frame);
    return () => {
      window.removeEventListener("message", onMessage);
      root.removeEventListener("pointerdown", focus);
      frame.removeEventListener("load", loaded);
      frame.contentWindow?.removeEventListener("keydown", onKey, true);
      frame.contentWindow?.removeEventListener("pointerdown", onPress, true);
      frame.src = "about:blank";
      frame.remove();
    };
  };
