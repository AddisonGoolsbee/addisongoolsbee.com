import { createSignal } from "solid-js";

export const [message, setMessage] = createSignal("");
export const [messageVisible, setMessageVisible] = createSignal(false);

let timer: number | undefined;
let waiting: [string, number] | undefined;
let held = false;

export function holdMessages(on: boolean) {
  held = on;
}

export const messagesHeld = () => held;

export function pinMessage(text: string, duration = 3000) {
  held = false;
  showSecretMessage(text, duration);
  held = true;
}

export function hideMessage(fadeMs = 300) {
  clearTimeout(timer);
  waiting = undefined;
  setMessageVisible(false);
  timer = window.setTimeout(() => setMessage(""), fadeMs);
}

export function showSecretMessage(text: string, duration = 3000, fadeMs = 300) {
  if (held) return;
  setMessage(text);
  setMessageVisible(true);
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    setMessageVisible(false);
    timer = window.setTimeout(() => {
      setMessage("");
      const next = waiting;
      waiting = undefined;
      if (next) showSecretMessage(...next);
    }, fadeMs);
  }, duration);
}

const named = (said: string, name: string) => new RegExp(`(^|\\W)${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\W|$)`, "i").test(said);

export function queueFinds(finds: string[], duration = 3000) {
  queueMicrotask(() => {
    const said = `${message()}\n${waiting?.[0] ?? ""}`;
    const text = finds.filter((name) => !named(said, name)).join(", ");
    if (!text) return;
    if (messageVisible()) waiting = [text, duration];
    else showSecretMessage(text, duration);
  });
}
