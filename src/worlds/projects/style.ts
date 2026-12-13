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
.pj-tip {
  max-width: min(300px, calc(100vw - 16px));
  padding: 9px 13px 10px;
  border-radius: 16px;
  background: var(--c-night);
  color: var(--c-starlight);
  font-size: 13px;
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
.pj-fade {
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 26px), transparent);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 26px), transparent);
}
[data-testid="project-card"] h2:focus-visible { outline: none; box-shadow: none; }
[data-testid="project-search"]::-webkit-search-cancel-button { -webkit-appearance: none; display: none; }
.pj-scroll { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--c-moonlit) 30%, transparent) transparent; }
.pj-hex { clip-path: polygon(25% 3%, 75% 3%, 100% 50%, 75% 97%, 25% 97%, 0 50%); }
@media (prefers-reduced-motion: reduce) {
  .pj-pop, .pj-in, .pj-rise, .pj-tip { animation-duration: 0.01s; }
}
`;
