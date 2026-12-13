import { createSignal } from "solid-js";

export type StackFrame = { step: number; bottom: number; height: number; screen: number };

export const copyStep = (width: number) => (width < 640 ? 20 : 40);

export function copyOffset(index: number, frame: StackFrame) {
  const d = index * frame.step;
  if (d <= frame.bottom) return { x: d, y: 0 - d };
  const lap = frame.screen + frame.height;
  return { x: d, y: frame.screen - frame.bottom + frame.height - ((d - frame.bottom) % lap) };
}

export const copyDelay = (index: number, level: number) => index * Math.min(0.05, 0.6 / Math.max(level, 1));

export const [stackFrame, setStackFrame] = createSignal<StackFrame | null>(null);
