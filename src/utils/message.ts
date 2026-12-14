import { createSignal } from "solid-js";

export const [message, setMessage] = createSignal("");
export const [messageVisible, setMessageVisible] = createSignal(false);

let timer: number | undefined;
let waiting: [string, number] | undefined;

export function showSecretMessage(text: string, duration = 3000, fadeMs = 300) {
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

export function queueSecretMessage(text: string, duration = 3000) {
  queueMicrotask(() => {
    if (messageVisible()) waiting = [text, duration];
    else showSecretMessage(text, duration);
  });
}
