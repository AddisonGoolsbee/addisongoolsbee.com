import { onCleanup, onMount } from "solid-js";

const SOUND = "/sounds/gnocchi.mp3";

export default function Gnome() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  onMount(() => {
    const sound = new Audio(SOUND);
    sound.volume = 0.7;
    const next = (ms: number) => {
      timer = setTimeout(() => {
        sound.currentTime = 0;
        void sound.play().catch(() => {});
        next(5000 + Math.random() * 5000);
      }, ms);
    };
    next(1000);
    onCleanup(() => {
      clearTimeout(timer);
      sound.pause();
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
