import { createSignal, onCleanup, onMount, Show } from "solid-js";
import { Motion } from "@motionone/solid";
import { hear, normalize, obey, type Heard } from "../secrets/speak";
import { createEar } from "../secrets/ear";
import { nearMiss } from "../secrets/near";
import { showSecretMessage } from "../utils/handlers";

const NEAR_WAIT = 800;
const SHOWN = 0.25;
import { setMidWord } from "../secrets/typing";
import { sfx } from "../engine/sound";

export type TypingMode = "free" | "off";

const SecretTypingOverlay = (props: { mode?: () => TypingMode }) => {
  const mode = () => props.mode?.() ?? "free";
  const listening = () => mode() === "free";

  const [typed, setTypedSignal] = createSignal("");
  const setTyped = (next: string | ((prev: string) => string)) => setMidWord(setTypedSignal(next) !== "");
  const [visible, setVisible] = createSignal(false);
  const [fading, setFading] = createSignal(false);
  const [pulsing, setPulsing] = createSignal(false);

  let timeout: ReturnType<typeof setTimeout> | undefined;
  let fadeTimeout: ReturnType<typeof setTimeout> | undefined;
  let pulseTimeout: ReturnType<typeof setTimeout> | undefined;

  const resetTyping = () => {
    firedAt = null;
    ear.reset();
    setTyped("");
    setVisible(false);
    setFading(false);
    setPulsing(false);
  };

  const fadeOut = () => {
    if (!pulsing() && typed().trim()) sfx("type.wrong");
    setFading(true);
    fadeTimeout = setTimeout(resetTyping, 300);
  };

  const resetTimeout = () => {
    clearTimeout(timeout);
    clearTimeout(fadeTimeout);
    timeout = setTimeout(fadeOut, 1000);
  };

  const [lift, setLift] = createSignal(0);
  const sitOnCard = () => {
    const card = document.querySelector('[data-testid="blurb"]')?.getBoundingClientRect();
    const top = Math.max(0, card?.top ?? 0);
    const bottom = Math.min(innerHeight, card?.bottom ?? 0);
    setLift(bottom > top ? (top + bottom) / 2 - innerHeight / 2 : 0);
  };

  const show = (text: string) => {
    if (!visible()) sitOnCard();
    setTyped(text);
    setVisible(text.length > 0);
    setFading(false);
    resetTimeout();
  };

  const isEditableEl = (el: Element | null) => !!el && !!el.closest?.('input, textarea, [contenteditable="true"]');

  let firedAt: number | null = null;

  const heardIt = (heard: Heard, at: number) => {
    firedAt = at;
    sfx("type.right");
    setPulsing(true);
    clearTimeout(pulseTimeout);
    pulseTimeout = setTimeout(() => setPulsing(false), 600);
    obey(heard);
    const box = document.getElementById("secret-input") as HTMLInputElement | null;
    if (box?.value) {
      box.value = "";
      firedAt = null;
      ear.reset();
    }
  };

  const ear = createEar({ hear, fire: heardIt });

  let nearTimer: ReturnType<typeof setTimeout> | undefined;
  const listen = (text: string) => {
    clearTimeout(nearTimer);
    void ear.set(text).then((heard) => {
      if (heard) return;
      nearTimer = setTimeout(() => void nearMiss(text).then((reply) => reply && ear.text() === text && showSecretMessage(reply)), NEAR_WAIT);
    });
  };

  const handleKey = (e: KeyboardEvent) => {
    if (!listening()) return;
    const target = e.target as Element | null;
    const active = document.activeElement as HTMLElement | null;

    if (isEditableEl(target) || (active && (isEditableEl(active) || active.id === "secret-input"))) return;
    if (e.metaKey || e.ctrlKey) return;
    if (e.key === "Tab" || (e.key === "Enter" && active && active !== document.body && mode() === "free")) return;
    if (typed() === "" && e.key === " ") return;

    const key = e.key;
    const printable = [...key].length === 1 && /^[\p{L}\p{M}\p{N}\s\p{P}\p{S}]$/u.test(key);
    if (!printable && key !== "Backspace" && key !== "Escape" && key !== "Enter") return;

    e.preventDefault();

    if (printable) {
      const kept = fading() || !visible() ? "" : firedAt === null ? typed() : typed().slice(firedAt);
      if (kept !== typed()) ear.reset();
      firedAt = null;
      const next = kept + key.toLowerCase();
      sfx("type.key");
      show(next);
      listen(next);
    } else if (key === "Backspace") {
      firedAt = null;
      const next = typed().slice(0, -1);
      sfx("type.erase");
      setTyped(next);
      setFading(false);
      resetTimeout();
      listen(next);
    } else if (key === "Escape" || key === "Enter") {
      resetTyping();
    }
  };

  const mirror = (e: Event) => {
    const target = e.target as HTMLInputElement | null;
    if (!target || target.id !== "secret-input") return;
    show(target.value);
    listen(target.value);
  };

  const paste = (e: ClipboardEvent) => {
    if (!listening() || isEditableEl(e.target as Element | null)) return;
    const text = e.clipboardData?.getData("text") ?? "";
    if (!normalize(text)) return;
    e.preventDefault();
    show(text.trim().toLowerCase());
    void hear(text).then((heard) => heard && heardIt(heard, typed().length));
  };

  const fragment = async () => {
    if (mode() === "off" || location.hash.length < 2) return;
    let raw: string;
    try {
      raw = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }
    const heard = await hear(raw);
    if (!heard) return;
    history.replaceState(history.state, "", location.pathname + location.search);
    obey(heard);
  };

  onMount(() => {
    window.addEventListener("keydown", handleKey, true);
    window.addEventListener("input", mirror, { passive: true });
    window.addEventListener("paste", paste);
    window.addEventListener("hashchange", fragment);
    void fragment();
  });

  onCleanup(() => {
    window.removeEventListener("keydown", handleKey, true);
    window.removeEventListener("input", mirror);
    window.removeEventListener("paste", paste);
    window.removeEventListener("hashchange", fragment);
    clearTimeout(timeout);
    clearTimeout(fadeTimeout);
    clearTimeout(pulseTimeout);
    clearTimeout(nearTimer);
  });

  const letters = "text-moonlit text-[2.75rem] sm:text-[4rem] leading-[1.1] tracking-[-0.01em] font-display font-semibold whitespace-pre-wrap [overflow-wrap:anywhere] max-w-[90vw] text-center px-[0.45em] pt-[0.12em] pb-[0.34em]";

  return (
    <Show when={visible()}>
      <Motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3 }}
        class="fixed inset-0 z-[9999] flex items-center justify-center pointer-events-none mix-blend-difference"
      >
        <div class="relative flex items-center justify-center" style={{ translate: `0 ${lift()}px` }}>
          <Show when={pulsing()}>
            <Motion.div
              data-testid="secret-unlock-pulse"
              aria-hidden="true"
              initial={{ scale: 1, opacity: 0.4 }}
              animate={{ scale: 1.3, opacity: 0 }}
              transition={{ duration: 1, easing: "ease-out" }}
              class={`absolute inset-0 ${letters}`}
            >
              {typed()}
            </Motion.div>
          </Show>

          <Motion.div
            data-testid="secret-typing-text"
            initial={{ opacity: SHOWN }}
            animate={{ opacity: fading() ? 0 : SHOWN }}
            transition={{ duration: 0.3 }}
            class={`${letters} relative`}
          >
            {typed()}
          </Motion.div>
        </div>
      </Motion.div>
    </Show>
  );
};

export default SecretTypingOverlay;
