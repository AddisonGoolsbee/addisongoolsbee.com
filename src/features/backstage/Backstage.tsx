import { createMemo, For, Match, Show, Switch, type Component } from "solid-js";
import type { Layer } from "./discover";
import { area } from "./layers";
import { BackCorner, Floor, GhostLight, Haze, Ladder, PropTable, RoadCase, StageDoor, WorkLight, type Breakers, type FloorCable, type FloorMark } from "./props";
import { mirror, standing } from "./room";
import { Batten, CanvasFlat, Curtain, Cutouts, Header, HungProp, SkyRoll } from "./skins";
import type { Sound } from "./sound";
import type { Metrics } from "./spring";

type Props = {
  layers: Layer[];
  metrics: Metrics;
  breakers: Breakers;
  reduced: boolean;
  sound: Sound;
  onBreaker: (key: keyof Breakers) => void;
  onBack: () => void;
  onGrab: (e: PointerEvent) => void;
  onDoor: () => void;
};

const MARK_COLORS: Partial<Record<Layer["kind"], string>> = {
  flat: "#6fe9ff",
  cutout: "#ffcf3f",
  header: "#ff4d6d",
};

function plan(m: Metrics, layers: Layer[]) {
  const { width: W, height: H, depth: D } = m;
  const u = Math.min(W, H) / 100;
  const wide = W > H;
  const visible = layers.filter((l) => l.kind !== "none");
  const stars = layers.find((l) => l.kind === "stars");
  const card = layers.filter((l) => l.kind === "flat").sort((a, b) => area(b.rect) - area(a.rect))[0];
  const deepest = Math.max(D * 0.5, ...visible.map((l) => l.z));
  const cardRoom = card && mirror(card.rect, W);

  const roadCase = wide ? { rect: standing(m, W * 0.045, u * 30, u * 34, 110), z: 110 } : { rect: standing(m, W * 0.025, u * 36, u * 43, 90), z: 90 };
  const table = wide ? { rect: standing(m, W * 0.045 + u * 33, u * 38, u * 25.3, 60), z: 60 } : { rect: standing(m, W * 0.33, u * 34, u * 22.6, 30), z: 30 };
  const doorW = wide ? u * 27 : u * 31;
  const door = wide
    ? { rect: standing(m, W * 0.965 - doorW, doorW, u * 68, 80), z: 80 }
    : { rect: standing(m, W * 0.975 - doorW, doorW, u * 64, 70), z: 70 };
  const ladderW = wide ? u * 17 : u * 15;
  const ladder = {
    rect: { x: cardRoom ? cardRoom.x + cardRoom.w - ladderW * 0.55 : W * 0.55, y: H - ladderW * 2.6, w: ladderW, h: ladderW * 2.6 },
    z: -(card?.z ?? D * 0.8) + 45,
  };
  const ghostH = wide ? u * 46 : u * 38;
  const ghost = { rect: { x: W * (wide ? 0.47 : 0.4), y: H - ghostH, w: ghostH * 0.3, h: ghostH }, z: -deepest * 0.62 };
  const workH = wide ? u * 46 : u * 40;
  const work = { rect: { x: W * (wide ? 0.012 : -0.02), y: H - workH, w: workH * 0.46, h: workH }, z: -(stars?.z ?? 0) + 60 };

  const center = (r: { x: number; w: number }) => r.x + r.w / 2;
  const marks: FloorMark[] = visible
    .filter((l) => MARK_COLORS[l.kind])
    .map((l) => ({ x: center(mirror(l.rect, W)), z: -l.z + 30, label: l.label.split(",")[0], color: MARK_COLORS[l.kind]! }));
  const cases: [number, number] = [center(roadCase.rect), roadCase.z - 20];
  const cables: FloorCable[] = [
    { from: cases, to: [center(work.rect), work.z], bend: 60 },
    { from: cases, to: [center(ghost.rect), ghost.z], bend: -90 },
    { from: cases, to: [center(door.rect), door.z - 10], bend: 120 },
  ];
  if (card?.wire) {
    const hole = W - card.wire.x;
    cables.push({ from: [hole, -card.z + 4], to: [center(table.rect), table.z - 10], bend: -70 });
  }
  const pools = [
    { x: center(ghost.rect), z: ghost.z, r: u * 30, color: "#ffd28a" },
    { x: center(door.rect), z: door.z, r: u * 22, color: "#ffcf3f" },
  ];

  return {
    u,
    wide,
    roadCase,
    table,
    door,
    ladder,
    ghost,
    work,
    floor: { center: -D / 2, radius: Math.max(W * 0.78, D * 0.6 + 520), marks, cables, pools },
    showLadder: !!card,
  };
}

const Backstage: Component<Props> = (props) => {
  const p = createMemo(() => plan(props.metrics, props.layers));
  const slotOf = (layer: Layer) => props.layers.filter((l) => l.kind !== "none" && l.z <= layer.z).length;
  const gauzeRow = (layer: Layer) => props.layers.filter((l) => (l.kind === "gauze" || l.kind === "drop") && l.z < layer.z).length;
  return (
    <div class="bs-room" style={{ "--u": `${p().u}px` }} classList={{ "bs-lit": props.breakers.house, "bs-still": !props.breakers.motion }}>
      <Floor
        width={props.metrics.width}
        height={props.metrics.height}
        center={p().floor.center}
        radius={p().floor.radius}
        marks={p().floor.marks}
        cables={p().floor.cables}
        pools={p().floor.pools}
      />
      <SkyRoll m={props.metrics} u={p().u} />
      <For each={props.layers}>
        {(layer) => (
          <Switch>
            <Match when={layer.kind === "stars"}>
              <Curtain layer={layer} m={props.metrics} lit={props.breakers.stars} />
            </Match>
            <Match when={layer.kind === "flat"}>
              <CanvasFlat layer={layer} m={props.metrics} u={p().u} slot={slotOf(layer)} />
            </Match>
            <Match when={layer.kind === "cutout"}>
              <Cutouts layer={layer} m={props.metrics} u={p().u} />
            </Match>
            <Match when={layer.kind === "header"}>
              <Header layer={layer} m={props.metrics} u={p().u} />
            </Match>
            <Match when={layer.kind === "gauze" || layer.kind === "drop"}>
              <Batten layer={layer} m={props.metrics} u={p().u} row={gauzeRow(layer)} />
            </Match>
          </Switch>
        )}
      </For>
      <For each={props.layers.flatMap((layer) => layer.props.map((prop) => ({ layer, prop })))}>
        {(item) => <HungProp layer={item.layer} prop={item.prop} m={props.metrics} u={p().u} />}
      </For>
      <WorkLight rect={p().work.rect} z={p().work.z} lit={props.breakers.stars} />
      <GhostLight rect={p().ghost.rect} z={p().ghost.z} />
      <Show when={p().showLadder}>
        <Ladder rect={p().ladder.rect} z={p().ladder.z} />
      </Show>
      <Haze m={props.metrics} z={36} lit={props.breakers.house} />
      <PropTable rect={p().table.rect} z={p().table.z} u={p().u} reduced={props.reduced} onCount={() => props.sound.tally()} />
      <RoadCase
        rect={p().roadCase.rect}
        z={p().roadCase.z}
        u={p().u}
        columns={p().wide ? 4 : 2}
        breakers={props.breakers}
        onBreaker={props.onBreaker}
      />
      <StageDoor rect={p().door.rect} z={p().door.z} u={p().u} reduced={props.reduced} sound={props.sound} onThrough={props.onDoor} />
      <BackCorner size={p().wide ? 64 : 58} onGrab={props.onGrab} onBack={props.onBack} />
    </div>
  );
};

export default Backstage;
