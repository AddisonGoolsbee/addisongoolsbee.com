import type { ArcadeMount } from "../types";

export type FrameMessage = { arcade: "score"; score: number } | { arcade: "exit" };

const isMessage = (data: unknown): data is FrameMessage =>
  typeof data === "object" && data !== null && ((data as FrameMessage).arcade === "exit" || ((data as FrameMessage).arcade === "score" && typeof (data as { score?: unknown }).score === "number"));

export function frameUrl(src: string, o: { reducedMotion: boolean; touch: boolean; best: number | null }) {
  const url = new URL(src, location.origin);
  url.searchParams.set("reduced", o.reducedMotion ? "1" : "0");
  url.searchParams.set("touch", o.touch ? "1" : "0");
  if (o.best !== null) url.searchParams.set("best", String(o.best));
  return url.origin === location.origin ? url.pathname + url.search : url.href;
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
    const origin = new URL(src, location.origin).origin;
    const focus = () => frame.contentWindow?.focus();
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.contentWindow || e.origin !== origin || !isMessage(e.data)) return;
      if (e.data.arcade === "score") host.submit(e.data.score);
      else host.exit();
    };
    window.addEventListener("message", onMessage);
    frame.addEventListener("load", focus);
    root.addEventListener("pointerdown", focus);
    root.append(frame);
    return () => {
      window.removeEventListener("message", onMessage);
      root.removeEventListener("pointerdown", focus);
      frame.removeEventListener("load", focus);
      frame.src = "about:blank";
      frame.remove();
    };
  };
