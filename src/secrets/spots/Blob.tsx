export default function Blob() {
  return (
    <svg data-testid="party-blob" viewBox="0 0 200 200" aria-hidden="true" class="fixed left-[10vw] top-[20vh] z-[540] w-40 pointer-events-none animate-blob print:hidden">
      <defs>
        <radialGradient id="blob-fill" cx="40%" cy="35%">
          <stop offset="0%" stop-color="#ff9ad5" />
          <stop offset="100%" stop-color="#7b5cff" />
        </radialGradient>
      </defs>
      <path fill="url(#blob-fill)">
        <animate
          attributeName="d"
          dur="6s"
          repeatCount="indefinite"
          values="M100 20 C150 20 180 60 180 100 C180 150 140 180 100 180 C55 180 20 150 20 100 C20 55 50 20 100 20 Z;M100 30 C160 10 190 70 170 110 C150 160 130 190 90 170 C40 160 10 130 30 90 C40 50 60 40 100 30 Z;M100 20 C150 20 180 60 180 100 C180 150 140 180 100 180 C55 180 20 150 20 100 C20 55 50 20 100 20 Z"
        />
      </path>
      <circle cx="78" cy="88" r="8" fill="#1b1836" />
      <circle cx="122" cy="88" r="8" fill="#1b1836" />
    </svg>
  );
}
