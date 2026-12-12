const QUICK = 350;

export function tapper(still: number) {
  let at = 0;
  let moved = 0;
  return {
    start() {
      at = performance.now();
      moved = 0;
    },
    move(amount: number) {
      moved += Math.abs(amount);
    },
    tapped: () => performance.now() - at < QUICK && moved < still,
  };
}
