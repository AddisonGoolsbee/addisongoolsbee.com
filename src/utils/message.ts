import { createSignal } from "solid-js";

export const [message, setMessage] = createSignal("");
export const [messageVisible, setMessageVisible] = createSignal(false);

export const FOUND_LINE = "You found something.";
export const FOUND_MS = 2200;
export const LINE_GRACE_MS = 700;
export const FIND_LINES_STORE = "find-lines";

const FADE_MS = 300;

type Line = { text: string; duration: number; path: string };

let timer: number | undefined;
let queue: Line[] = [];
let held = false;
let turnLine: string | undefined;
let unsaid: { ids: string[]; timer: number } | undefined;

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
  queue = [];
  setMessageVisible(false);
  timer = window.setTimeout(() => setMessage(""), fadeMs);
}

function display(text: string, duration: number) {
  setMessage(text);
  setMessageVisible(true);
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    setMessageVisible(false);
    timer = window.setTimeout(() => {
      setMessage("");
      queue = queue.filter((l) => l.path === location.pathname);
      const next = queue.shift();
      if (next && !held) display(next.text, next.duration);
    }, FADE_MS);
  }, duration);
}

function enqueue(line: Line) {
  if (held || line.path !== location.pathname) return;
  if ((messageVisible() && message() === line.text) || queue.some((l) => l.text === line.text)) return;
  if (messageVisible() || queue.length) queue.push(line);
  else display(line.text, line.duration);
}

export const findLine = (id: string): string | undefined => (JSON.parse(localStorage.getItem(FIND_LINES_STORE) ?? "{}") as Record<string, string>)[id];

function remember(ids: string[], text: string) {
  const lines = JSON.parse(localStorage.getItem(FIND_LINES_STORE) ?? "{}") as Record<string, string>;
  for (const id of ids) lines[id] ??= text;
  localStorage.setItem(FIND_LINES_STORE, JSON.stringify(lines));
}

function said(text: string) {
  if (turnLine === undefined) queueMicrotask(() => (turnLine = undefined));
  turnLine ??= text;
  if (!unsaid) return;
  clearTimeout(unsaid.timer);
  remember(unsaid.ids, text);
  unsaid = undefined;
}

export function noteFind(id: string) {
  if (turnLine !== undefined) return remember([id], turnLine);
  if (unsaid) return void unsaid.ids.push(id);
  const path = location.pathname;
  unsaid = {
    ids: [id],
    timer: window.setTimeout(() => {
      unsaid = undefined;
      enqueue({ text: FOUND_LINE, duration: FOUND_MS, path });
    }, LINE_GRACE_MS),
  };
}

export function showSecretMessage(text: string, duration = 3000) {
  if (held) return;
  said(text);
  display(text, duration);
}

export function queueMessage(text: string, duration = 3000) {
  if (held) return;
  said(text);
  const line = { text, duration, path: location.pathname };
  queueMicrotask(() => enqueue(line));
}
