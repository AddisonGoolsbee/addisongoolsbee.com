import { createSignal } from "solid-js";

export const [message, setMessage] = createSignal("");
export const [messageVisible, setMessageVisible] = createSignal(false);

let timer: number | undefined;

export function showSecretMessage(text: string, duration = 3000, fadeMs = 300) {
  setMessage(text);
  setMessageVisible(true);
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    setMessageVisible(false);
    timer = window.setTimeout(() => setMessage(""), fadeMs);
  }, duration);
}
