import { CHARS_PER_SECOND, dwell, typed, type Line, type Mood } from "./dialogue";

export interface ChatHooks {
  blip(char: string, mood: Mood, loud: boolean): void;
  act(act: NonNullable<Line["act"]>): void;
  end(): void;
}

const BLIP_EVERY = 2;

export function createChat(lines: readonly Line[], hooks: ChatHooks) {
  let index = 0;
  let t = 0;
  let shown = 0;
  let blipped = 0;
  let done = false;

  const begin = () => {
    t = 0;
    shown = 0;
    blipped = 0;
    const act = lines[index]?.act;
    if (act) hooks.act(act);
  };
  const next = () => {
    index++;
    if (index >= lines.length) {
      done = true;
      hooks.end();
      return;
    }
    begin();
  };
  begin();

  const say = (upTo: number) => {
    const line = lines[index];
    for (let i = shown; i < upTo; i++) {
      const ch = line.text[i];
      if (!/[\p{L}\p{N}]/u.test(ch)) continue;
      if (blipped++ % BLIP_EVERY === 0) hooks.blip(ch, line.mood ?? "flat", ch !== ch.toLowerCase());
    }
    shown = upTo;
  };

  return {
    step(dt: number) {
      if (done) return;
      t += dt;
      const line = lines[index];
      const want = typed(line, t);
      if (want > shown) say(want);
      if (shown === line.text.length && t > line.text.length / CHARS_PER_SECOND + dwell(line)) next();
    },
    again() {
      if (done) return;
      t = 0;
      shown = 0;
      blipped = 0;
    },
    skip() {
      if (done) return;
      const line = lines[index];
      if (shown < line.text.length) {
        shown = line.text.length;
        t = line.text.length / CHARS_PER_SECOND;
      } else next();
    },
    get line() {
      return done ? null : lines[index];
    },
    get index() {
      return index;
    },
    get text() {
      return done ? "" : lines[index].text.slice(0, shown);
    },
    get done() {
      return done;
    },
  };
}

export type Chat = ReturnType<typeof createChat>;
