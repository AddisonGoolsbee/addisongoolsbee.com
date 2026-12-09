import { createSignal, onCleanup } from "solid-js";
import { counterUrl } from "../../utils/counter";

const POLL_MS = 10_000;

export const readCount = (body: unknown) => {
  const value = (body as { value?: unknown } | null)?.value;
  return Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : null;
};

export function tallyDigits(value: number | null, min = 7) {
  if (value === null) return Array.from({ length: min }, () => null);
  return String(value).padStart(min, "0").split("").map(Number);
}

export function createTally() {
  const [count, setCount] = createSignal<number | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let alive = true;

  const poll = async () => {
    timer = undefined;
    const value = await fetch(`${counterUrl}/get/highfive`)
      .then((res) => (res.ok ? res.json() : null))
      .then(readCount, () => null);
    if (alive && value !== null) setCount(value);
    schedule();
  };

  const schedule = () => {
    if (alive && !document.hidden && timer === undefined) timer = setTimeout(poll, POLL_MS);
  };

  const onVisibility = () => {
    if (document.hidden) {
      clearTimeout(timer);
      timer = undefined;
    } else if (timer === undefined) void poll();
  };

  void poll();
  document.addEventListener("visibilitychange", onVisibility);
  onCleanup(() => {
    alive = false;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisibility);
  });
  return count;
}
