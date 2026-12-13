const OFFSET = window.innerWidth < 640 ? 20 : 40;
const SPAN = OFFSET * 10;

export const copyStep = (level: number) => Math.min(OFFSET, SPAN / Math.max(level, 1));
export const copyDelay = (index: number, level: number) => index * Math.min(0.1, 1 / Math.max(level, 1));
