import "../features/party/news";
import "../secrets/spots/highfives";
import { useLocation } from "@solidjs/router";
import { pocketName } from "./name";
import { createEffect, createSignal, lazy, onCleanup, onMount, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { borrowLook, looking, typing } from "../engine/look/bind";
import { pocket } from ".";
import { carriesKey, locksVersion } from "./locks";
import { handBusy } from "../engine/hand/props";
import { sfx } from "../engine/sound";
import { noteFind, showSecretMessage } from "../utils/message";
import { PAYOFF } from "./payoff";
import {
  effects,
  hands,
  loadChain,
  opened,
  reveals,
  cursor,
  setCursor,
  setCornerEl,
  setEffects,
  setOpened,
  setReveals,
  snapshot,
  takeFree,
  thumbs,
  universe,
} from "./live";
import { takeover } from "../utils/takeover";
import { midWord } from "../secrets/typing";
import { HOME_FINDS, home } from "./home";
import Pouch from "./Pouch";
import Speaker from "../engine/sound/Speaker";
import { unlocked } from "../engine/audio/context";
import { JukeboxButton, JukeboxPanel, jukeboxOpen, setJukeboxOpen } from "../features/jukebox/Jukebox";
import { jukeboxUnlocked } from "../secrets/spots/highfives";
import css from "./pouch.css?inline";
import jukeboxCss from "../features/jukebox/jukebox.css?inline";

const Layer = lazy(() => import("./ui/Layer"));

pocket.register(home);

export default function Pocket() {
  const location = useLocation();
  const route = () => location.pathname.split("/")[1] || "home";
  const past = () => /^v\d/.test(route());
  const aside = () => takeover() === "backstage" && (snapshot(), locksVersion(), !carriesKey("stage-door"));
  const [awake, setAwake] = createSignal(false);
  const [seen, setSeen] = createSignal(pocket.count());
  let host: HTMLDivElement | undefined;

  createEffect(() => {
    const r = route();
    if (r !== "pocket-test") pocket.enter(r);
    setOpened(false);
  });

  createEffect(() => {
    if (opened() || reveals().length || effects().length || universe() || snapshot().held) setAwake(true);
  });

  createEffect(() => {
    if (opened()) setSeen(snapshot().count);
  });

  const juke = () => (snapshot(), jukeboxUnlocked());

  createEffect(() => {
    if (opened() || !juke()) setJukeboxOpen(false);
  });

  createEffect(() => {
    if (!jukeboxOpen()) return;
    setOpened(false);
    const giveBack = borrowLook();
    onCleanup(() => giveBack());
  });

  createEffect(() => {
    const s = snapshot();
    if (!host) return;
    host.dataset.count = String(s.count);
    host.dataset.items = s.items.join(" ");
    host.dataset.held = s.held ?? "";
    host.dataset.open = opened() ? "1" : "0";
    host.dataset.world = s.world;
    host.dataset.hands = String(hands());
  });

  createEffect(() => {
    if (!opened()) return;
    const giveBack = borrowLook();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpened(false);
    };
    window.addEventListener("keydown", esc, true);
    onCleanup(() => {
      window.removeEventListener("keydown", esc, true);
      giveBack(!takeFree());
      if (looking() && document.activeElement === host) host.blur();
    });
  });

  createEffect(() => {
    const t = takeover();
    if (t === "collapse" || t === "backstage") pocket.unlock(HOME_FINDS[t]);
  });

  createEffect(() => {
    const hide = aside();
    if (!host) return;
    Object.assign(host.style, { visibility: hide ? "hidden" : "", pointerEvents: hide ? "none" : "" });
  });

  onMount(() => {
    const offs = [
      pocket.on("discover", ({ id }) => {
        void loadChain();
        setReveals((q) => [...q, id]);
        if (id !== PAYOFF) noteFind(id);
      }),
      pocket.on("use", (ctx) => setEffects((q) => [...q, ctx])),
      pocket.on("hint", ({ text }) => showSecretMessage(text, 4200)),
      pocket.on("give", ({ id, fresh }) => {
        if (!fresh) void loadChain().then(() => showSecretMessage(`${pocket.item(id)?.name ?? id}, again.`, 2600));
      }),
    ];
    const wake = pocket.items().length ? window.setTimeout(() => void loadChain(), 1200) : 0;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || midWord()) return;
      if (e.code === "KeyQ" && pocket.held() && !handBusy()) {
        e.preventDefault();
        putAway();
        return;
      }
      if (e.code !== "KeyI" || !looking()) return;
      e.preventDefault();
      setOpened(!opened());
    };
    const point = (e: PointerEvent) => {
      if (pocket.held()) setCursor({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointermove", point, { passive: true });
    window.addEventListener("pointerdown", point, { passive: true, capture: true });
    onCleanup(() => {
      offs.forEach((off) => off());
      clearTimeout(wake);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointermove", point);
      window.removeEventListener("pointerdown", point, true);
    });
  });

  const putAway = () => {
    pocket.hold(null);
    sfx("pocket.close");
  };

  const shake = () => {
    if (!pocket.give("lint")) showSecretMessage(pocket.has("lint") ? "Just more lint." : "Nothing falls out.", 2200);
  };

  const label = () => {
    const n = snapshot().count;
    return opened() ? `Close your ${pocketName}` : n ? `Your ${pocketName}, ${n} found` : `Your ${pocketName}`;
  };

  const sound = () => (
    <Show
      when={juke()}
      fallback={
        <Show when={unlocked()}>
          <Speaker />
        </Show>
      }
    >
      <JukeboxButton />
    </Show>
  );

  const jukebox = () => (
    <Show when={juke() && jukeboxOpen()}>
      <JukeboxPanel />
    </Show>
  );

  const styles = () => (
    <>
      <style>{css}</style>
      <style>{jukeboxCss}</style>
    </>
  );

  return (
    <Show when={!past()}>
    <Show
      when={snapshot().count > 0}
      fallback={
        <Portal
          useShadow
          ref={(el: HTMLDivElement) => {
            el.dataset.testid = "sound-corner";
            el.addEventListener("keydown", (e) => (jukeboxOpen() || e.defaultPrevented) && e.stopPropagation());
          }}
        >
          {styles()}
          <div class="pk pk-bl" style={{ visibility: aside() ? "hidden" : undefined }}>
            <div class="pk-corner">{sound()}</div>
            {jukebox()}
          </div>
        </Portal>
      }
    >
      <Portal
        useShadow
        ref={(el: HTMLDivElement) => {
          host = el;
          el.dataset.testid = "pocket";
          el.addEventListener("keydown", (e) => (opened() || jukeboxOpen() || e.defaultPrevented) && e.stopPropagation());
        }}
      >
        {styles()}
        <div class="pk pk-bl">
          <div class="pk-corner" ref={setCornerEl}>
            <Pouch
              golden={pocket.found("pocket-universe") && snapshot().count > 0}
              open={opened()}
              fresh={snapshot().count > seen() && !opened()}
              label={label()}
              onToggle={() => setOpened(!opened())}
              onShake={shake}
            />
            {sound()}
            <Show when={snapshot().held}>
              {(id) => (
                <button
                  type="button"
                  class="pk-held"
                  data-testid="pocket-held"
                  aria-label={`Put it back in your ${pocketName}`}
                  onClick={putAway}
                >
                  <span class="pk-held-in">
                    <Show when={thumbs()[id()]} fallback={<span class="pk-held-dot" />}>
                      {(src) => <img src={src()} alt="" width="40" height="40" />}
                    </Show>
                  </span>
                </button>
              )}
            </Show>
          </div>
          {jukebox()}
          <Show when={!hands() && snapshot().held && cursor()}>
            {(at) => (
              <div class="pk-follow" data-testid="pocket-follow" aria-hidden="true" style={{ transform: `translate(${at().x + 12}px, ${at().y + 8}px)` }}>
                <Show when={thumbs()[snapshot().held!]} fallback={<span class="pk-held-dot" />}>
                  {(src) => <img src={src()} alt="" width="56" height="56" />}
                </Show>
              </div>
            )}
          </Show>
          <Show when={awake()}>
            <Layer />
          </Show>
        </div>
      </Portal>
    </Show>
    </Show>
  );
}
