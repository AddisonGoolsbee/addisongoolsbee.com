import { sfx } from "../../../../engine/sound";
import type { ArcadeMount } from "../../types";
import { NAMES } from "./names";
import { DEX, display, generationOf, HEARTS, Quiz, type QuizEvent } from "./rules";

const SPRING = "cubic-bezier(.34,1.56,.64,1)";
const SHELF = 80;

const css = `
.pq{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--c-space);color:var(--c-starlight);font-family:Fredoka,Nunito,ui-rounded,sans-serif;font-weight:500;overflow:hidden;user-select:none}
.pq *{box-sizing:border-box}
.pq-top{display:flex;align-items:center;gap:.8em;padding:.45em .9em;background:var(--c-turquoise);color:var(--c-moonlit);font-weight:600}
.pq-top .t{font-size:1.15em;flex:1}
.pq-hearts{letter-spacing:.12em;font-size:1.2em}
.pq-hearts .off{opacity:.25}
.pq-count{font-size:1.15em;color:var(--c-gold)}
.pq-clock{color:var(--c-seafoam);min-width:3.2em;text-align:right}
.pq-main{display:flex;flex-direction:column;align-items:center;padding:.5em 1em 0}
.pq-ask{font-size:3.4em;font-weight:600;line-height:1;color:var(--c-gold)}
.pq-gen{font-size:.8em;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--c-seafoam);margin:.25em 0 .45em}
.pq-in{width:min(16em,80%);font:inherit;font-size:1.4em;font-weight:600;text-align:center;padding:.25em .8em;border-radius:999px;border:3px solid var(--c-ink);background:var(--c-moonlit-hi);color:var(--c-ink);outline:none}
.pq-in:focus{box-shadow:inset 0 0 0 3px var(--c-gold)}
.pq-say{height:1.4em;margin-top:.35em;font-size:.95em;color:var(--c-moonlit)}
.pq-say.bad{color:var(--c-berry)}
.pq-say.hint{color:var(--c-gold)}
.pq-shelf{flex:1;min-height:0;margin:.4em .8em 0;display:flex;flex-wrap:wrap;align-content:flex-end;justify-content:center;gap:.3em;overflow:hidden}
.pq-chip{background:var(--c-moonlit);color:var(--c-ink);border-radius:999px;padding:.08em .6em;font-size:.82em;font-weight:600;white-space:nowrap}
.pq-chip b{color:var(--c-muted);font-weight:500;margin-right:.3em}
.pq-keys{display:flex;justify-content:center;flex-wrap:wrap;gap:.25em 1em;padding:.45em .6em .55em;font-size:.78em;color:var(--c-moonlit)}
.pq-keys span{white-space:nowrap}
.pq-cap{display:inline-block;min-width:1.6em;text-align:center;padding:0 .4em;margin-right:.3em;border-radius:.4em;background:var(--c-moonlit);color:var(--c-ink);font-weight:600}
.pq-hint{font:inherit;cursor:pointer;border:0;background:none;color:inherit;padding:0}
.pq-flash{position:absolute;inset:0;background:var(--c-gold);opacity:0;pointer-events:none}
.pq-veil{position:absolute;inset:0;display:grid;place-items:center;background:rgba(5,7,15,.5)}
.pq-veil[hidden]{display:none}
.pq-card{width:min(24em,88%);background:var(--c-moonlit);color:var(--c-ink);border-radius:1.2em;padding:1em 1.2em;text-align:center}
.pq-card h2{margin:0;font-size:1.7em;font-weight:600;color:var(--c-turquoise)}
.pq-card .big{font-size:2.8em;font-weight:600;line-height:1.1;color:var(--c-ink)}
.pq-card p{margin:.35em 0;font-family:Nunito,ui-rounded,sans-serif;font-weight:600;font-size:.92em;line-height:1.35}
.pq-card .lo{color:var(--c-muted);font-size:.85em}
.pq-card .keys{display:flex;flex-wrap:wrap;justify-content:center;gap:.3em .9em;margin:.6em 0;font-size:.85em}
.pq-card .pq-cap{background:var(--c-moonlit-lo)}
.pq-go{display:inline-block;margin-top:.4em;padding:.3em 1.1em;border-radius:999px;background:var(--c-gold);border:3px solid var(--c-ink);color:var(--c-ink);font:inherit;font-weight:600;font-size:1em;cursor:pointer}
`;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = "") => {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.append(e);
  return e;
};

const cap = (k: string, what: string) => `<span><span class="pq-cap">${k}</span>${what}</span>`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const RULES = `<p>Name every one in order, starting at #1.</p><p>Type a name. It counts the moment it is right, and one name counts for its whole family.</p><p class="lo">A wrong name costs a heart. Finish a generation to win one back.</p>`;
const KEYS_HTML = `<div class="keys">${cap("abc", "type")}${cap("Enter", "check")}${cap("?", "hint, costs ♥")}${cap("Esc", "pause")}</div>`;

const mount: ArcadeMount = (root, host) => {
  const quiz = new Quiz();
  const box = el("div", "pq", root);
  box.dataset.testid = "pokemon-quiz";
  el("style", "", box).textContent = css;
  const top = el("div", "pq-top", box);
  el("div", "t", top, "Name All 809");
  const hearts = el("div", "pq-hearts", top);
  const count = el("div", "pq-count", top);
  const time = el("div", "pq-clock", top);
  const main = el("div", "pq-main", box);
  const ask = el("div", "pq-ask", main);
  const gen = el("div", "pq-gen", main);
  const input = el("input", "pq-in", main);
  input.type = "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("autocapitalize", "off");
  input.setAttribute("autocorrect", "off");
  input.setAttribute("aria-label", "Name");
  input.maxLength = 24;
  const say = el("div", "pq-say", main);
  const shelf = el("div", "pq-shelf", box);
  const keys = el("div", "pq-keys", box, `${cap("abc", "type the name")}${cap("Enter", "check")}`);
  const hintBtn = el("button", "pq-hint", keys, cap("?", "hint, costs ♥"));
  hintBtn.type = "button";
  keys.insertAdjacentHTML("beforeend", cap("Esc", "pause"));
  const flash = el("div", "pq-flash", box);
  const veil = el("div", "pq-veil", box);
  const card = el("div", "pq-card", veil);

  let paused = false;
  let elapsed = 0;
  let since = 0;
  let ticker = 0;
  let sayTimer = 0;
  let lastLen = 0;
  let best = host.best();
  let overAt = 0;
  let spill = false;
  let lastKey = 0;

  const running = () => quiz.phase === "play" && !paused && !document.hidden;

  const sync = () => {
    box.dataset.state = quiz.phase === "play" && paused ? "paused" : quiz.phase;
    box.dataset.next = String(quiz.phase === "over" && quiz.missed !== null ? quiz.missed + 1 : Math.min(DEX, quiz.number));
    box.dataset.score = String(quiz.named);
    box.dataset.strikes = String(HEARTS - quiz.hearts);
    box.dataset.hearts = String(quiz.hearts);
    hearts.innerHTML = Array.from({ length: HEARTS }, (_, i) => `<span class="${i < quiz.hearts ? "" : "off"}">♥</span>`).join("");
    count.textContent = `${quiz.named} / ${DEX}`;
    ask.textContent = `#${Math.min(DEX, quiz.number)}`;
    gen.textContent = `Generation ${generationOf(Math.min(DEX, quiz.number))}`;
    hintBtn.style.opacity = quiz.canHint() ? "1" : "0.4";
  };

  const tick = () => {
    const now = performance.now();
    if (running()) elapsed += (now - since) / 1000;
    since = now;
    time.textContent = clock(elapsed);
  };

  const animate = (e: HTMLElement, frames: Keyframe[], ms: number, easing = "ease-out") => {
    if (!host.reducedMotion) e.animate(frames, { duration: ms, easing });
  };

  const tell = (text: string, kind = "") => {
    say.textContent = text;
    say.className = `pq-say ${kind}`;
    clearTimeout(sayTimer);
    if (kind !== "hint") sayTimer = window.setTimeout(() => (say.textContent = quiz.hint ? `Hint: ${display(quiz.hint)}…` : ""), 1800);
  };

  const shake = () =>
    animate(input, [{ transform: "translateX(0)" }, { transform: "translateX(-0.5em)" }, { transform: "translateX(0.45em)" }, { transform: "translateX(-0.3em)" }, { transform: "translateX(0)" }], 320);

  const shelve = (names: string[], start: number) => {
    names.forEach((name, k) => {
      const chip = el("span", "pq-chip", shelf, `<b>${start + k}</b>${display(name)}`);
      animate(chip, [{ transform: "scale(0.4) translateY(1em)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], 500 + k * 80, SPRING);
    });
    while (shelf.childElementCount > SHELF) shelf.firstElementChild!.remove();
  };

  const showCard = (html: string) => {
    card.innerHTML = html;
    veil.hidden = false;
    animate(card, [{ transform: "scale(0.6)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], 500, SPRING);
  };

  const intro = () =>
    showCard(`<h2>Name All 809</h2>${RULES}${KEYS_HTML}<button class="pq-go" type="button">Enter to start</button>`);

  const over = (won: boolean) => {
    overAt = performance.now();
    host.submit(quiz.named);
    const fresh = quiz.named > best;
    best = Math.max(best, quiz.named);
    const miss = quiz.missed !== null ? `<p>#${quiz.missed + 1} was <b>${display(NAMES[quiz.missed].name)}</b></p>` : "";
    showCard(
      `<h2>${won ? "All 809!" : "Out of hearts"}</h2><div class="big">${quiz.named}</div><p class="lo">named in ${clock(elapsed)} · ${quiz.right} right · ${quiz.wrong} wrong · ${quiz.hintsUsed} hints</p>${miss}<p>${fresh ? "New best!" : `Best ${best}`}</p><button class="pq-go" type="button">Enter to play again</button>`,
    );
    sfx(won ? "arcade.win" : "arcade.over");
  };

  const handle = (e: QuizEvent) => {
    if (e.kind === "right") {
      shelve(e.names, e.named - e.names.length + 1);
      sfx("arcade.pickup", { value: Math.min(5, e.names.length - 1) });
      animate(count, [{ transform: "scale(1.35)" }, { transform: "scale(1)" }], 400, SPRING);
      tell(e.names.length > 1 ? `${e.names.map(display).join(", ")}` : "");
    } else if (e.kind === "milestone") {
      sfx("arcade.level");
      animate(flash, [{ opacity: 0.45 }, { opacity: 0 }], 600);
      animate(ask, [{ transform: "scale(1.5) rotate(-4deg)" }, { transform: "scale(1)" }], 700, SPRING);
      tell(e.generation ? `Generation ${e.generation} done, a heart back` : `${e.named} named!`, "hint");
      sayTimer = window.setTimeout(() => (say.textContent = ""), 2200);
    } else if (e.kind === "wrong") {
      sfx("arcade.hurt");
      shake();
      animate(hearts, [{ transform: "scale(1.5)", color: "var(--c-berry)" }, { transform: "scale(1)" }], 450, SPRING);
      animate(box, [{ transform: "translate(3px,-2px)" }, { transform: "translate(-3px,2px)" }, { transform: "none" }], 200);
      tell(`${display(e.guess)} is #${NAMES.findIndex((n) => n.name === e.guess) + 1}`, "bad");
    } else if (e.kind === "again") {
      sfx("arcade.wrong");
      shake();
      tell(`${display(e.guess)} is already named`, "bad");
    } else if (e.kind === "typo") {
      sfx("arcade.wrong");
      shake();
      tell("No name starts like that", "bad");
    } else if (e.kind === "hint") {
      sfx("arcade.move", { value: 4 });
      tell(`Hint: ${display(e.hint)}…`, "hint");
    } else if (e.kind === "over") over(e.won);
  };

  const flush = () => {
    for (const e of quiz.take()) handle(e);
    sync();
  };

  const start = () => {
    quiz.start();
    shelf.replaceChildren();
    elapsed = 0;
    since = performance.now();
    paused = false;
    veil.hidden = true;
    input.value = "";
    lastLen = 0;
    spill = false;
    tell("");
    sfx("arcade.start");
    sync();
    input.focus();
  };

  const submit = (enter: boolean) => {
    const v = quiz.check(input.value, enter);
    if (v !== "typing") {
      input.value = "";
      lastLen = 0;
      spill = true;
      lastKey = performance.now();
    }
    flush();
  };

  const hint = () => {
    if (!running()) return;
    if (!quiz.askHint()) {
      sfx("arcade.wrong");
      tell(quiz.hint ? "That is the whole name" : "No hint on your last heart", "bad");
    }
    flush();
    input.focus();
  };

  const resume = () => {
    paused = false;
    since = performance.now();
    veil.hidden = true;
    sync();
    input.focus();
  };

  const onInput = () => {
    if (!running()) {
      input.value = "";
      return;
    }
    if (input.value.includes("?")) {
      input.value = input.value.replace(/\?/g, "");
      hint();
      return;
    }
    const now = performance.now();
    if (spill && now - lastKey < 250) {
      lastKey = now;
      input.value = "";
      lastLen = 0;
      return;
    }
    spill = false;
    lastKey = now;
    if (input.value.length > lastLen) sfx("type.key");
    lastLen = input.value.length;
    submit(false);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.repeat) return;
    e.preventDefault();
    if (quiz.phase !== "play") return performance.now() - overAt > 700 ? start() : undefined;
    if (paused) return resume();
    if (spill) {
      spill = false;
      return;
    }
    submit(true);
  };

  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== "Escape" || quiz.phase !== "play" || paused) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    tick();
    paused = true;
    showCard(`<h2>Paused</h2>${RULES}${KEYS_HTML}<button class="pq-go" type="button">Enter to go on</button><p class="lo">Esc again to leave</p>`);
    sync();
  };

  const onCard = (e: MouseEvent) => {
    if (!(e.target as HTMLElement).closest(".pq-go")) return;
    if (quiz.phase !== "play") start();
    else if (paused) resume();
  };

  const onDown = (e: PointerEvent) => {
    if (e.target !== input) {
      e.preventDefault();
      input.focus();
    }
  };

  const onVisibility = () => {
    tick();
    clearInterval(ticker);
    if (!document.hidden) ticker = window.setInterval(tick, 250);
  };

  const fit = () => {
    box.style.fontSize = `${Math.max(9, Math.min(root.clientWidth / 30, root.clientHeight / 24))}px`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(root);
  fit();

  input.addEventListener("input", onInput);
  hintBtn.addEventListener("click", hint);
  veil.addEventListener("click", onCard);
  box.addEventListener("pointerdown", onDown);
  window.addEventListener("keydown", onEscape, true);
  window.addEventListener("keydown", onKey);
  document.addEventListener("visibilitychange", onVisibility);
  onVisibility();
  sync();
  intro();
  input.focus();

  return () => {
    clearInterval(ticker);
    clearTimeout(sayTimer);
    ro.disconnect();
    input.removeEventListener("input", onInput);
    hintBtn.removeEventListener("click", hint);
    veil.removeEventListener("click", onCard);
    box.removeEventListener("pointerdown", onDown);
    window.removeEventListener("keydown", onEscape, true);
    window.removeEventListener("keydown", onKey);
    document.removeEventListener("visibilitychange", onVisibility);
    box.remove();
  };
};

export default mount;
