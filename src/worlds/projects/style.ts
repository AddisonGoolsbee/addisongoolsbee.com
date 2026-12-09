export const css = `
.pj-label {
  position: absolute;
  left: 0;
  top: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px 3px 7px;
  border-radius: 999px;
  white-space: nowrap;
  font-family: Fredoka, Nunito, ui-rounded, system-ui, sans-serif;
  font-weight: 500;
  font-size: 13px;
  color: #e8edff;
  background: rgba(10, 14, 31, 0.55);
  box-shadow: 0 0 0 1px rgba(232, 237, 255, 0.08);
  opacity: 0;
  transition: opacity 0.4s, background-color 0.2s;
  will-change: transform;
}
.pj-label[data-shown="true"] { opacity: 1; }
.pj-label[data-active="true"] { background: rgba(255, 207, 63, 0.92); color: #1a2138; }
.pj-label i { width: 7px; height: 7px; border-radius: 99px; display: block; }
.pj-year {
  position: absolute;
  left: 0;
  top: 0;
  font-family: Fredoka, Nunito, ui-rounded, system-ui, sans-serif;
  font-weight: 600;
  font-size: 15px;
  letter-spacing: 0.12em;
  color: rgba(190, 205, 255, 0.55);
  transition: opacity 0.4s;
  will-change: transform;
}
.pj-now {
  position: absolute;
  left: 0;
  top: 0;
  display: flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
  font-family: Fredoka, Nunito, ui-rounded, system-ui, sans-serif;
  font-weight: 500;
  font-size: 13px;
  color: rgba(255, 207, 63, 0.85);
  transition: opacity 0.6s;
  will-change: transform;
}
.pj-now b {
  width: 8px;
  height: 15px;
  border-radius: 2px;
  background: #ffcf3f;
  box-shadow: 0 0 12px rgba(255, 207, 63, 0.8);
  animation: pj-blink 1.1s steps(1) infinite;
}
@keyframes pj-blink {
  50% { opacity: 0; }
}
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
.pj-tip-pop { animation: pj-tip 0.3s cubic-bezier(.34,1.56,.64,1) both; transform-origin: 50% 100%; }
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
.pj-card-scroll { scrollbar-width: thin; scrollbar-color: rgba(26, 33, 56, 0.2) transparent; }
@media (prefers-reduced-motion: reduce) {
  .pj-pop, .pj-in, .pj-rise, .pj-tip, .pj-tip-pop { animation-duration: 0.01s; }
  .pj-now b { animation: none; }
}
`;
