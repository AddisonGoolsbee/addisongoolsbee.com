const QUICK = 350;
export const SLOP = { mouse: 6, touch: 12 };

type Stamp = { timeStamp: number };

export function tapper(slop: number) {
  let at = 0;
  let travel = 0;
  return {
    start(e: Stamp) {
      at = e.timeStamp;
      travel = 0;
    },
    move(px: number) {
      travel += px;
    },
    tapped: (e: Stamp) => e.timeStamp - at < QUICK && travel < slop,
  };
}

export type Tapper = ReturnType<typeof tapper>;
