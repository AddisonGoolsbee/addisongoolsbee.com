import { createSignal } from "solid-js";

export const [message, setMessage] = createSignal("");
export const [messageVisible, setMessageVisible] = createSignal(false);

const FADE_MS = 300;

let timer: number | undefined;
let waiting: [string, number] | undefined;
let announced: readonly string[] = [];
let held = false;

export function holdMessages(on: boolean) {
  held = on;
}

export const messagesHeld = () => held;

export function pinMessage(text: string, duration = 3000, announces: readonly string[] = []) {
  held = false;
  showSecretMessage(text, duration, announces);
  held = true;
}

export function hideMessage(fadeMs = 300) {
  clearTimeout(timer);
  waiting = undefined;
  announced = [];
  setMessageVisible(false);
  timer = window.setTimeout(() => setMessage(""), fadeMs);
}

export function showSecretMessage(text: string, duration = 3000, announces: readonly string[] = []) {
  if (held) return;
  setMessage(text);
  setMessageVisible(true);
  announced = announces;
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    setMessageVisible(false);
    timer = window.setTimeout(() => {
      setMessage("");
      announced = [];
      const next = waiting;
      waiting = undefined;
      if (next) showSecretMessage(...next);
    }, FADE_MS);
  }, duration);
}

export type Find = { id: string; name: string };

export function queueFinds(finds: Find[], duration = 3000) {
  queueMicrotask(() => {
    const text = finds
      .filter((f) => !announced.includes(f.id))
      .map((f) => f.name)
      .join(", ");
    if (!text) return;
    if (messageVisible()) waiting = [text, duration];
    else showSecretMessage(text, duration);
  });
}
