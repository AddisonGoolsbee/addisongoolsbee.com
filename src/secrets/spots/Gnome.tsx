import { onCleanup, onMount } from "solid-js";
import { acquireAudio, sharedAudio } from "../../engine/audio";

function hoot() {
  const ctx = sharedAudio();
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime;
  const kind = Math.floor(Math.random() * 3);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = kind === 2 ? "square" : "triangle";
  const base = 260 + Math.random() * 220;
  osc.frequency.setValueAtTime(base, t);
  if (kind === 0) osc.frequency.exponentialRampToValueAtTime(base * 1.6, t + 0.18);
  if (kind === 1) osc.frequency.exponentialRampToValueAtTime(base * 0.55, t + 0.3);
  if (kind === 2) osc.frequency.setValueCurveAtTime([base, base * 1.3, base, base * 1.3, base], t, 0.35);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(kind === 2 ? 0.02 : 0.05, t + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.45);
}

export default function Gnome() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  onMount(() => {
    const release = acquireAudio({ activation: true });
    const next = () => {
      timer = setTimeout(() => {
        hoot();
        next();
      }, 1800 + Math.random() * 4200);
    };
    next();
    onCleanup(() => {
      clearTimeout(timer);
      release();
    });
  });
  return (
    <svg data-testid="gnome" viewBox="0 0 60 90" aria-hidden="true" class="fixed bottom-0 left-[6vw] z-[650] w-16 sm:w-20 animate-gnome pointer-events-none print:hidden">
      <path d="M30 2 L50 46 H10 Z" fill="#e2384f" />
      <ellipse cx="30" cy="50" rx="17" ry="11" fill="#f2c9a5" />
      <circle cx="30" cy="52" r="4" fill="#e89a7e" />
      <circle cx="24" cy="47" r="1.6" fill="#1b1836" />
      <circle cx="36" cy="47" r="1.6" fill="#1b1836" />
      <path d="M13 54 Q30 92 47 54 Q30 64 13 54 Z" fill="#fff5dc" />
      <rect x="14" y="74" width="32" height="16" rx="6" fill="#2fc6b3" />
    </svg>
  );
}
