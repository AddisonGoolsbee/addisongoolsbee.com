export const css = `
@keyframes pj-pop {
  0% { opacity: 0; transform: translateY(18px) scale(0.9); }
  40% { opacity: 1; }
  100% { opacity: 1; transform: none; }
}
@keyframes pj-in {
  0% { opacity: 0; transform: translateY(-10px); }
  100% { opacity: 1; transform: none; }
}
@keyframes pj-rise {
  0% { opacity: 0; transform: translateY(24px); }
  100% { opacity: 1; transform: none; }
}
.pj-pop { animation: pj-pop 0.55s cubic-bezier(.34,1.56,.64,1) both; }
.pj-in { animation: pj-in 0.6s cubic-bezier(.34,1.56,.64,1) both; }
.pj-rise { animation: pj-rise 0.7s cubic-bezier(.34,1.56,.64,1) both; }
.pj-glass {
  background: linear-gradient(180deg, rgba(18, 24, 56, 0.82), rgba(10, 14, 31, 0.86));
  box-shadow: 0 0 0 1px rgba(232, 237, 255, 0.09), 0 24px 60px -18px rgba(0, 0, 0, 0.8);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.pj-tip {
  max-width: min(300px, calc(100vw - 16px));
  padding: 9px 13px 10px;
  border-radius: 16px;
  background: rgba(12, 16, 38, 0.95);
  color: #e8edff;
  font-size: 13px;
  box-shadow: 0 0 0 1px rgba(232, 237, 255, 0.12), 0 18px 40px -14px rgba(0, 0, 0, 0.9);
  transform-origin: 50% 100%;
  animation: pj-tip 0.34s cubic-bezier(.34,1.56,.64,1) both;
}
.pj-tip[data-side="below"] { transform-origin: 50% 0; --pj-dy: -6px; }
.pj-tip[data-side="right"] { transform-origin: 0 50%; }
.pj-tip[data-side="left"] { transform-origin: 100% 50%; }
@keyframes pj-tip {
  0% { opacity: 0; transform: translateY(var(--pj-dy, 6px)) scale(0.84); }
  100% { opacity: 1; transform: none; }
}
.pj-round {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 999px;
  display: grid;
  place-items: center;
  background: rgba(232, 237, 255, 0.1);
  transition: transform 0.3s cubic-bezier(.34,1.56,.64,1), background-color 0.2s;
}
.pj-round:hover { background: rgba(232, 237, 255, 0.2); transform: scale(1.08); }
.pj-round:active { transform: scale(0.9); }
.pj-fade {
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 26px), transparent);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 26px), transparent);
}
[data-testid="project-card"] h2:focus-visible { outline: none; box-shadow: none; }
[data-testid="project-search"]::-webkit-search-cancel-button { -webkit-appearance: none; display: none; }
.pj-scroll { scrollbar-width: thin; scrollbar-color: rgba(232, 237, 255, 0.2) transparent; }
.pj-card-scroll { scrollbar-width: thin; scrollbar-color: rgba(232, 237, 255, 0.22) transparent; }
.pj-hex { clip-path: polygon(25% 3%, 75% 3%, 100% 50%, 75% 97%, 25% 97%, 0 50%); }
.pj-gem, .pj-plain { display: inline-block; transition: transform 0.35s cubic-bezier(.34,1.56,.64,1), border-color 0.2s; }
.pj-gem:hover, .pj-plain:hover { transform: translateY(-3px) scale(1.06) rotate(-2deg); }
.pj-gem:active, .pj-plain:active { transform: translateY(1px) scale(0.93); transition-duration: 0.1s; }
.pj-gem-shape { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.pj-gem-shape polygon { stroke-width: 1; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.pj-gem-shape .pj-gem-edge { fill: none; stroke: #1a2138; stroke-width: 3; }
.pj-plain { border-radius: 9999px; background: #121838; border: 2px solid #303f6f; color: #e8edff; }
.pj-plain:hover { border-color: #2fc6b3; }
[data-testid="project-card"] a:focus-visible, [data-testid="project-card"] button:focus-visible { outline: 3px solid #ffcf3f; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  .pj-pop, .pj-in, .pj-rise, .pj-tip { animation-duration: 0.01s; }
  .pj-gem, .pj-plain { transition: none; }
  .pj-gem:hover, .pj-plain:hover, .pj-gem:active, .pj-plain:active { transform: none; }
}
`;
