type Tick = (dt: number) => boolean;

const ticks = new Set<Tick>();
let raf = 0;
let last = -1;

function frame(now: number) {
  raf = 0;
  const dt = last < 0 ? 0 : Math.min((now - last) / 1000, 0.1);
  last = now;
  let busy = false;
  for (const tick of ticks) busy = tick(dt) || busy;
  if (busy && !document.hidden) raf = requestAnimationFrame(frame);
}

export function wake() {
  if (raf || document.hidden || !ticks.size) return;
  last = -1;
  raf = requestAnimationFrame(frame);
}

function onVisibility() {
  if (document.hidden) {
    cancelAnimationFrame(raf);
    raf = 0;
  } else wake();
}

export function subscribe(tick: Tick) {
  if (!ticks.size) document.addEventListener("visibilitychange", onVisibility);
  ticks.add(tick);
  wake();
  return () => {
    ticks.delete(tick);
    if (ticks.size) return;
    document.removeEventListener("visibilitychange", onVisibility);
    cancelAnimationFrame(raf);
    raf = 0;
  };
}
