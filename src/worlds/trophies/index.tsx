import { useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, onMount, type Component } from "solid-js";
import { createStore } from "solid-js/store";
import HomePill from "../../components/HomePill";
import { dissolve, leave, take } from "../../engine/handoff";
import { createTrophyRoom, type RoomStatus, type TrophyRoom } from "./world";

declare global {
  interface Window {
    __trophyRoom?: TrophyRoom["probe"];
  }
}

const PAGE = "Trophy room | Addison Goolsbee";

const TrophyHall: Component = () => {
  const navigate = useNavigate();
  const arrival = take();
  const [status, setStatus] = createStore<RoomStatus>({ earned: "", shown: "", well: "shut", door: "shut", area: "room" });
  const [fade, setFade] = createSignal(!arrival || arrival.edge === "home-hall");
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let room: TrophyRoom | undefined;
  const previous = document.title;

  onMount(() => {
    document.title = PAGE;
    room = createTrophyRoom({
      root,
      canvas,
      reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      arrival,
      onStatus: (s) => setStatus(s),
      onTravel: (route, h) => leave(navigate, route, h, canvas),
    });
    if (import.meta.env.DEV) window.__trophyRoom = room.probe;
    requestAnimationFrame(() => {
      setFade(false);
      dissolve();
    });
  });

  onCleanup(() => {
    if (import.meta.env.DEV) delete window.__trophyRoom;
    room?.dispose();
    room = undefined;
    document.title = previous;
  });

  return (
    <div
      ref={root}
      data-testid="trophy-room"
      data-arrived={arrival?.edge ?? ""}
      data-earned={status.earned}
      data-shown={status.shown}
      data-well={status.well}
      data-door={status.door}
      data-area={status.area}
      class="fixed inset-0 overflow-hidden bg-space text-starlight font-display select-none"
      style={{ "touch-action": "none" }}
    >
      <canvas ref={canvas} data-testid="trophy-room-canvas" class="absolute inset-0 w-full h-full block outline-none" />
      <div class="absolute top-4 left-4 right-24 flex items-center gap-3 pointer-events-none">
        <HomePill scene={() => root} testid="trophy-room-home" />
      </div>
      <div class="absolute inset-0 pointer-events-none bg-space transition-opacity duration-700 ease-in-out" style={{ opacity: fade() ? 1 : 0 }} />
    </div>
  );
};

export default TrophyHall;
