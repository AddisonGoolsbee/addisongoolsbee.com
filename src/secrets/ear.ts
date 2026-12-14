import type { Heard } from "./speak";

export const CHAIN_WAIT = 700;

export function createEar(o: { hear: (raw: string) => Promise<Heard | null>; fire: (h: Heard, at: number) => void; wait?: number }) {
  let buffer = "";
  let mark = 0;
  let pending: { heard: Heard; at: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queue: Promise<boolean> = Promise.resolve(false);

  const fire = (heard: Heard, at: number) => {
    mark = at;
    o.fire(heard, at);
  };

  const flush = () => {
    clearTimeout(timer);
    const p = pending;
    pending = null;
    if (p) fire(p.heard, p.at);
  };

  const step = async (text: string): Promise<boolean> => {
    let heard: Heard | null = null;
    for (const t of mark > 0 && mark < text.length ? [text, text.slice(mark)] : [text]) if ((heard = await o.hear(t))) break;
    if (!heard) {
      flush();
      return false;
    }
    clearTimeout(timer);
    if (heard.secret.chain) {
      pending = { heard, at: text.length };
      timer = setTimeout(flush, o.wait ?? CHAIN_WAIT);
    } else {
      pending = null;
      fire(heard, text.length);
    }
    return true;
  };

  const set = (text: string) => {
    buffer = text;
    mark = Math.min(mark, text.length);
    return (queue = queue.then(() => step(text)));
  };

  return {
    set,
    type: (s: string) => set(buffer + s),
    back: () => set(buffer.slice(0, -1)),
    text: () => buffer,
    reset() {
      flush();
      buffer = "";
      mark = 0;
    },
  };
}
