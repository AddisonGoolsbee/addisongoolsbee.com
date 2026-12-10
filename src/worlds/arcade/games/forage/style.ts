const spring = "cubic-bezier(.34,1.56,.64,1)";

export const css = `
.fg { position: absolute; inset: 0; overflow: hidden; font-family: Nunito, ui-rounded, system-ui, sans-serif; color: #e8edff; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
.fg-field { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; outline: none; }
.fg-dark { position: absolute; inset: 0; pointer-events: none; }
.fg h1, .fg h2, .fg h3 { font-family: Fredoka, Nunito, system-ui, sans-serif; font-weight: 600; margin: 0; }
.fg button { font-family: Fredoka, Nunito, system-ui, sans-serif; -webkit-tap-highlight-color: transparent; }
.fg-icon { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.fg-key { font: 700 11px/1 Nunito, sans-serif; padding: 3px 6px; border-radius: 6px; background: rgba(26,33,56,.1); border-bottom: 2px solid rgba(26,33,56,.16); opacity: .8; }

.fg-top { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; align-items: center; justify-content: space-between; gap: 12px; pointer-events: none; z-index: 3; }
.fg-top > * { pointer-events: auto; }
.fg-basket { position: relative; display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 16px 0 12px; border-radius: 999px; background: rgba(10,14,31,.66); color: #ffcf3f; box-shadow: 0 8px 22px -10px rgba(0,0,0,.8); }
.fg-grams b { display: inline-block; font: 600 22px/1 Fredoka, sans-serif; color: #fffdf6; }
.fg-grams small { font: 600 14px Fredoka, sans-serif; color: #e8edff; opacity: .7; }
.fg-bump { animation: fg-bump .7s ${spring}; }
@keyframes fg-bump { 0% { transform: scale(1.7); color: #ffcf3f; } 100% { transform: scale(1); } }
.fg-float { position: absolute; left: 100%; margin-left: 10px; white-space: nowrap; font: 600 16px Fredoka, sans-serif; color: #ffcf3f; text-shadow: 0 2px 10px rgba(0,0,0,.6); animation: fg-float 1.8s ease-out forwards; pointer-events: none; }
@keyframes fg-float { 0% { opacity: 0; transform: translateY(10px) scale(.7); } 14% { opacity: 1; transform: translateY(0) scale(1.08); } 24% { transform: scale(1); } 72% { opacity: 1; } 100% { opacity: 0; transform: translateY(-16px); } }
.fg-dusk { position: relative; width: min(280px, 32%); height: 24px; flex: none; }
.fg-dusk-track { position: absolute; top: 9px; left: 0; right: 0; height: 6px; border-radius: 6px; background: rgba(10,14,31,.72); box-shadow: 0 0 0 1px rgba(232,237,255,.08); }
.fg-dusk-fill { height: 100%; border-radius: 6px; background: linear-gradient(90deg, #6d4bb8, #ff8a3d 55%, #ffcf3f); }
.fg-dusk-lantern { position: absolute; top: -4px; width: 2px; height: 14px; margin-left: -1px; border-radius: 2px; background: rgba(255,207,63,.75); }
.fg-dusk-sun { position: absolute; top: 2px; width: 20px; height: 20px; margin-left: -10px; border-radius: 50%; background: radial-gradient(circle at 40% 38%, #fff6c8, #ffcf3f 58%, #ff9a3d); box-shadow: 0 0 18px 5px rgba(255,180,70,.55); transition: background .9s, box-shadow .9s; }
.fg-dusk-moon { background: radial-gradient(circle at 36% 34%, #fffdf6, #e8edff 58%, #9aa6d6); box-shadow: 0 0 16px 4px rgba(170,190,255,.45); }
.fg-tools { display: flex; gap: 8px; }
.fg-tool { display: flex; align-items: center; gap: 7px; height: 44px; min-width: 44px; justify-content: center; padding: 0 14px; border-radius: 999px; border: 0; background: rgba(10,14,31,.66); color: #e8edff; font-weight: 500; font-size: 15px; cursor: pointer; box-shadow: 0 8px 22px -10px rgba(0,0,0,.8); transition: transform .35s ${spring}, background .2s; }
.fg-tool:hover { background: rgba(48,63,111,.85); transform: translateY(-2px) scale(1.05); }
.fg-tool:active { transform: scale(.92); }
.fg-tool .fg-key, .fg-prompt .fg-key { background: rgba(232,237,255,.12); border-bottom-color: rgba(232,237,255,.22); }
.fg-prompt .fg-key { margin-right: 6px; }

.fg-notes { position: absolute; top: 66px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: none; z-index: 6; }
.fg-prompt, .fg-toast { padding: 9px 18px; border-radius: 999px; font: 500 15px Fredoka, sans-serif; white-space: nowrap; animation: fg-pop .55s ${spring} both; }
.fg-prompt { background: rgba(10,14,31,.74); color: #fffdf6; box-shadow: 0 10px 26px -12px rgba(0,0,0,.9); }
.fg-prompt-hint { animation: fg-pop .55s ${spring} both, fg-hint-out .8s ease-in 8s forwards; }
@keyframes fg-hint-out { to { opacity: 0; transform: translateY(-8px) scale(.9); } }
.fg-toast { background: #ffcf3f; color: #1a2138; box-shadow: 0 12px 30px -12px rgba(185,138,0,.8); }
@keyframes fg-pop { from { opacity: 0; transform: translateY(-10px) scale(.8); } }
.fg-tool-late { background: #ffcf3f; color: #1a2138; animation: fg-late 1.4s ease-in-out infinite; }
.fg-tool-late:hover { background: #ffe07a; }
@keyframes fg-late { 50% { box-shadow: 0 0 0 7px rgba(255,207,63,.28), 0 8px 22px -10px rgba(0,0,0,.8); } }

.fg-veil { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 18px; background: rgba(5,7,15,.55); z-index: 5; animation: fg-fade .35s ease-out both; }
.fg-veil-soft { background: radial-gradient(80% 70% at 50% 50%, rgba(5,7,15,.15), rgba(5,7,15,.6)); }
.fg-veil-inspect { background: rgba(5,7,15,.6); }
.fg-veil-poison { background: radial-gradient(70% 60% at 50% 50%, rgba(90,20,110,.35), rgba(16,4,22,.88)); }
.fg-veil-poison::before { content: ""; position: absolute; inset: 0; background: radial-gradient(60% 50% at 50% 50%, transparent, rgba(150,40,160,.35)); animation: fg-throb 2.2s ease-in-out infinite; pointer-events: none; }
@keyframes fg-throb { 50% { opacity: .25; } }
@keyframes fg-fade { from { opacity: 0; } }
.fg-card { position: relative; box-sizing: border-box; max-height: 100%; overflow: auto; background: linear-gradient(180deg, #fbfbf9, rgba(251,251,249,0) 55%), #f3f2ee; color: #1a2138; border-radius: 28px; box-shadow: 0 30px 70px -18px rgba(0,0,0,.85), 0 12px 24px -12px rgba(0,0,0,.5), 0 0 80px -8px rgba(150,170,255,.14); animation: fg-rise .65s ${spring} both; user-select: text; -webkit-user-select: text; }
@keyframes fg-rise { from { opacity: 0; transform: translateY(34px) scale(.93); } }
.fg-card.fg-out { animation: fg-sink .3s cubic-bezier(.5,0,.75,0) forwards; pointer-events: none; }
@keyframes fg-sink { to { opacity: 0; transform: translateY(26px) scale(.94); } }
.fg-veil-out { animation: fg-unfade .3s ease-in forwards; }
@keyframes fg-unfade { to { opacity: 0; } }
.fg-eyebrow { margin: 0 0 4px; font: 800 12px Nunito, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #115e59; }
.fg-lede { margin: 8px 0 0; font-size: 16px; line-height: 1.45; color: #4f556e; }
.fg-fine { margin: 14px 0 0; font-size: 12.5px; color: #4f556e; font-style: italic; }
.fg-go, .fg-soft, .fg-leave { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 50px; padding: 0 22px; border: 0; border-radius: 999px; font-size: 18px; font-weight: 500; cursor: pointer; transition: transform .35s ${spring}, box-shadow .2s, background .2s; }
.fg-go { background: linear-gradient(180deg, #ffe07a, #ffcf3f); color: #1a2138; box-shadow: 0 12px 22px -10px rgba(185,138,0,.75); }
.fg-soft { background: rgba(17,94,89,.1); color: #115e59; font-size: 16px; }
.fg-leave { background: rgba(255,77,109,.13); color: #a3132f; }
.fg-go:hover, .fg-soft:hover, .fg-leave:hover { transform: translateY(-2px) scale(1.04); }
.fg-go:active, .fg-soft:active, .fg-leave:active { transform: scale(.94); }

.fg-title { width: min(580px, 100%); padding: 34px 38px 26px; }
.fg-title h1 { font-size: 72px; line-height: .95; color: #115e59; letter-spacing: -.01em; }
.fg-rules { margin: 20px 0 24px; padding: 0; list-style: none; display: grid; gap: 12px; counter-reset: rule; }
.fg-rules li { position: relative; padding-left: 42px; font-size: 15.5px; line-height: 1.4; color: #1a2138; }
.fg-rules li::before { counter-increment: rule; content: counter(rule); position: absolute; left: 0; top: -1px; width: 28px; height: 28px; border-radius: 50%; background: #115e59; color: #fffdf6; font: 600 15px/28px Fredoka, sans-serif; text-align: center; }
.fg-best { margin: 10px 0 0; font-size: 14.5px; color: #4f556e; }

.fg-sheet { width: min(1140px, 100%); display: flex; flex-direction: column; padding: 0; overflow: hidden; }
.fg-sheet-body { min-height: 0; overflow: auto; padding: 26px 28px 18px; }
.fg-sheet-head { margin-bottom: 18px; }
.fg-sheet-foot { flex: none; display: flex; justify-content: flex-end; padding: 14px 20px; border-top: 1px solid rgba(26,33,56,.07); background: #f7f6f2; }
.fg-sheet-foot .fg-go { min-width: 220px; }
.fg-sheet-head h2 { font-size: 30px; }
.fg-book { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.fg-species { background: #fffdf6; border-radius: 20px; padding: 14px; box-shadow: inset 0 0 0 1px rgba(26,33,56,.06); animation: fg-rise .65s ${spring} both; }
.fg-species:nth-child(2) { animation-delay: .07s; }
.fg-species:nth-child(3) { animation-delay: .14s; }
.fg-species-head { display: flex; align-items: center; gap: 12px; }
.fg-thumb { width: 104px; height: 104px; flex: none; border-radius: 16px; background: radial-gradient(circle at 50% 62%, #fff6dc, #ece4d2); }
.fg-thumb-wait { animation: fg-wait .9s ease-in-out infinite alternate; }
@keyframes fg-wait { to { opacity: .5; } }
.fg-species h3 { font-size: 23px; color: #1a2138; }
.fg-safe { display: inline-block; margin-top: 5px; padding: 2px 10px; border-radius: 999px; background: #115e59; color: #fffdf6; font: 800 11px Nunito, sans-serif; letter-spacing: .08em; text-transform: uppercase; }
.fg-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 12px; }
.fg-chip { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; background: rgba(17,94,89,.09); color: #14423f; font: 700 12.5px Nunito, sans-serif; white-space: nowrap; }
.fg-chip-odd { background: rgba(255,77,109,.15); color: #a3132f; }
.fg-swatch { width: 11px; height: 11px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(0,0,0,.22); }
.fg-twins-label { margin: 13px 0 6px; font: 800 11px Nunito, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: #a3132f; }
.fg-twins { margin: 0; padding: 0; list-style: none; display: grid; gap: 5px; }
.fg-twins li { display: flex; align-items: center; gap: 8px; font-size: 13.5px; flex-wrap: wrap; }
.fg-mini { width: 42px; height: 42px; border-radius: 10px; background: #ece4d2; }
.fg-twin-name { font-weight: 800; color: #1a2138; }

.fg-inspect { width: min(1200px, 100%); height: min(780px, 100%); display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(300px, 1fr); grid-template-rows: minmax(0, 1fr) auto; padding: 0; overflow: hidden; }
.fg-specimen { position: relative; display: flex; flex-direction: column; min-height: 0; background: radial-gradient(65% 58% at 50% 46%, #fffaf0, rgba(243,242,238,0) 72%); border-right: 1px solid rgba(26,33,56,.07); }
.fg-stage { position: relative; flex: 1; min-height: 0; cursor: grab; touch-action: none; }
.fg-stage:active { cursor: grabbing; }
.fg-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fg-checks { position: absolute; top: 16px; left: 16px; display: flex; gap: 6px; pointer-events: none; }
.fg-check { display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border-radius: 999px; background: rgba(26,33,56,.06); color: rgba(26,33,56,.42); font: 800 12px Nunito, sans-serif; transition: transform .5s ${spring}, background .3s, color .3s; }
.fg-check-on { background: #115e59; color: #fffdf6; transform: scale(1.06); }
.fg-outcome-slot { position: absolute; top: 50px; left: 16px; pointer-events: none; }
.fg-outcome { display: inline-flex; align-items: center; gap: 6px; margin: 0; padding: 6px 12px 6px 8px; border-radius: 999px; background: #1a2138; color: #fffdf6; font: 800 14px Nunito, sans-serif; box-shadow: 0 10px 22px -12px rgba(0,0,0,.7); animation: fg-pop-in .55s ${spring} both; }
.fg-outcome .fg-icon { opacity: .7; }
.fg-outcome-none { background: #115e59; }
.fg-dot { width: 18px; height: 18px; border-radius: 50%; box-shadow: 0 0 0 2px rgba(255,253,246,.9); }
@keyframes fg-pop-in { from { opacity: 0; transform: translateY(-6px) scale(.7); } }
.fg-stage-hint { position: absolute; top: 19px; right: 18px; margin: 0; font-size: 13px; color: #4f556e; pointer-events: none; }
.fg-handle { display: flex; gap: 10px; justify-content: center; padding: 0 16px 16px; }
.fg-compare { overflow: auto; padding: 20px 20px 12px; min-height: 0; }
.fg-book-compact { grid-template-columns: minmax(0, 1fr); gap: 10px; }
.fg-book-compact .fg-thumb { width: 64px; height: 64px; border-radius: 12px; }
.fg-book-compact .fg-species h3 { font-size: 19px; }
.fg-decide { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: 12px; padding: 14px 20px; border-top: 1px solid rgba(26,33,56,.07); background: #f7f6f2; }
.fg-decide .fg-go, .fg-decide .fg-leave { min-width: 160px; }

.fg-over { width: min(540px, 100%); padding: 30px 34px 26px; }
.fg-over h2 { font-size: 34px; line-height: 1.08; }
.fg-score { display: flex; align-items: baseline; gap: 10px; margin-top: 16px; }
.fg-score b { font: 600 68px/1 Fredoka, sans-serif; color: #115e59; animation: fg-bump .9s ${spring} .25s both; }
.fg-score span { font-size: 18px; color: #4f556e; }
.fg-newbest { color: #b98a00; font-weight: 800; }
.fg-lost { font: 600 17px Fredoka, sans-serif; color: #a3132f; text-decoration-thickness: 2px; }
.fg-culprit { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 16px; align-items: start; margin-top: 14px; padding: 12px 14px; border-radius: 20px; background: #fffdf6; box-shadow: inset 0 0 0 1px rgba(26,33,56,.06); }
.fg-culprit > :not(.fg-pair) { grid-column: 2; }
.fg-culprit .fg-twins-label { margin-top: 2px; }
.fg-culprit .fg-fine { margin: 2px 0 0; }
.fg-pair { grid-row: 1 / span 3; display: flex; gap: 10px; }
.fg-pair .fg-thumb { width: 76px; height: 76px; border-radius: 14px; }
.fg-pair figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; font: 800 12.5px Nunito, sans-serif; color: #4f556e; text-align: center; }
.fg-pair figure:first-child .fg-thumb { box-shadow: 0 0 0 3px #ff4d6d; }
.fg-off { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }
.fg-off li { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.fg-vs { font-size: 13px; color: #4f556e; }
.fg-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 22px; }
.fg-confirm { width: min(460px, 100%); padding: 26px 28px 22px; }
.fg-confirm h2 { font-size: 26px; }

.fg[data-narrow="1"] .fg-top { top: 8px; left: 8px; right: 8px; gap: 8px; }
.fg[data-narrow="1"] .fg-tool-label, .fg[data-narrow="1"] .fg-tool .fg-key { display: none; }
.fg[data-narrow="1"] .fg-tool { padding: 0; width: 44px; }
.fg[data-narrow="1"] .fg-dusk { width: 24%; }
.fg[data-narrow="1"] .fg-basket { padding: 0 12px 0 10px; }
.fg[data-narrow="1"] .fg-float { left: 4px; top: 100%; margin: 8px 0 0; }
.fg[data-narrow="1"] .fg-veil { padding: 8px; }
.fg[data-narrow="1"] .fg-title { padding: 24px 22px 20px; }
.fg[data-narrow="1"] .fg-title h1 { font-size: 52px; }
.fg[data-narrow="1"] .fg-sheet { height: 100%; border-radius: 22px; }
.fg[data-narrow="1"] .fg-sheet-body { padding: 18px 14px 12px; }
.fg[data-narrow="1"] .fg-sheet-foot { padding: 10px; }
.fg[data-narrow="1"] .fg-sheet-foot .fg-go { flex: 1; min-width: 0; }
.fg[data-narrow="1"] .fg-sheet-head h2 { font-size: 24px; }
.fg[data-narrow="1"] .fg-book { grid-template-columns: minmax(0, 1fr); }
.fg[data-narrow="1"] .fg-inspect { height: 100%; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1.15fr) minmax(0, 1fr) auto; border-radius: 22px; }
.fg[data-narrow="1"] .fg-specimen { border-right: 0; border-bottom: 1px solid rgba(26,33,56,.07); }
.fg[data-narrow="1"] .fg-stage-hint { display: none; }
.fg[data-narrow="1"] .fg-checks { top: 10px; left: 10px; }
.fg[data-narrow="1"] .fg-outcome-slot { top: 42px; left: 10px; }
.fg[data-narrow="1"] .fg-handle { padding: 0 10px 10px; }
.fg[data-narrow="1"] .fg-handle .fg-soft { flex: 1; min-height: 46px; }
.fg[data-narrow="1"] .fg-compare { padding: 12px 12px 8px; }
.fg[data-narrow="1"] .fg-decide { padding: 10px; }
.fg[data-narrow="1"] .fg-decide button { flex: 1; min-width: 0; }
.fg[data-narrow="1"] .fg-notes { top: 60px; width: 92%; }
.fg[data-narrow="1"] .fg-prompt { font-size: 14.5px; }
.fg[data-narrow="1"] .fg-toast { font-size: 14.5px; white-space: normal; text-align: center; }
.fg[data-narrow="1"] .fg-culprit { grid-template-columns: minmax(0, 1fr); }
.fg[data-narrow="1"] .fg-culprit > :not(.fg-pair) { grid-column: 1; }
.fg[data-narrow="1"] .fg-pair { grid-row: auto; }
.fg[data-narrow="1"] .fg-over { padding: 24px 22px 20px; }
.fg[data-narrow="1"] .fg-row button { flex: 1 1 auto; }
.fg[data-reduced="1"] *, .fg[data-reduced="1"] *::before { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
`;
