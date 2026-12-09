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
.pj-scroll { scrollbar-width: thin; scrollbar-color: rgba(232, 237, 255, 0.2) transparent; }
.pj-card-scroll { scrollbar-width: thin; scrollbar-color: rgba(26, 33, 56, 0.2) transparent; }
@media (prefers-reduced-motion: reduce) {
  .pj-pop, .pj-in, .pj-rise { animation-duration: 0.01s; }
  .pj-now b { animation: none; }
}
`;
