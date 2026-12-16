const EDGE = 24;
const TOP = 110;

export function createBubble(testid: string) {
  const el = document.createElement("div");
  el.dataset.testid = testid;
  el.className = "fixed left-0 top-0 z-20 pointer-events-none select-none transition-opacity duration-200";
  el.style.opacity = "0";
  const card = document.createElement("div");
  card.className = "paper rounded-2xl px-4 py-2.5 max-w-[min(20rem,78vw)] text-ink text-sm sm:text-base font-semibold leading-snug -translate-x-1/2 -translate-y-full";
  const text = document.createElement("p");
  text.className = "min-h-[1.4em]";
  const tail = document.createElement("i");
  tail.className = "absolute left-1/2 -bottom-1.5 w-3.5 h-3.5 bg-moonlit rotate-45 -translate-x-1/2";
  card.append(text, tail);
  el.append(card);
  document.body.append(el);
  return {
    show(at: { x: number; y: number } | null, line: string) {
      if (at) el.style.transform = `translate(${Math.min(innerWidth - EDGE, Math.max(EDGE, at.x))}px, ${Math.min(innerHeight - EDGE, Math.max(TOP, at.y))}px)`;
      el.style.opacity = at && line ? "1" : "0";
      if (text.textContent !== line) text.textContent = line;
    },
    hide() {
      el.style.opacity = "0";
    },
    remove() {
      el.remove();
    },
  };
}

export type Bubble = ReturnType<typeof createBubble>;
