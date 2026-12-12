import { createMemo, createSignal, For, Match, Show, Switch, type Component } from "solid-js";
import type { Layer } from "./discover";
import Loose from "./Loose";
import { Dust, Floor, Haze, Ladder, PropTable, RoadCase, StageDoor, WorkLight, type Breakers } from "./props";
import { at, mirror } from "./room";
import { apply, planeToScreen } from "./plane";
import { plan } from "./set";
import { Batten, CanvasFlat, Curtain, Cutouts, Header, HungProp, SkyRoll } from "./skins";
import type { Sound } from "./sound";
import type { Metrics } from "./spring";
import { MouseHole } from "../../worlds/desk/hole";

type Props = {
  layers: Layer[];
  metrics: Metrics;
  breakers: Breakers;
  reduced: boolean;
  live: boolean;
  sound: Sound;
  onBreaker: (key: keyof Breakers) => void;
  onDoor: () => void;
  arrived: "stage-door" | "mouse-hole" | null;
};

const Backstage: Component<Props> = (props) => {
  const p = createMemo(() => plan(props.metrics, props.layers));
  const [holding, setHolding] = createSignal(false);
  const orbs = createMemo(() =>
    props.layers.flatMap((l) => {
      const h = planeToScreen(props.metrics, Math.PI, -l.z + 40);
      return l.props.map((prop) => {
        const r = mirror(prop.rect, props.metrics.width);
        const half = prop.rect.w * 0.235;
        const cx = r.x + r.w / 2;
        const cy = prop.rect.y + prop.rect.h / 2;
        const a = apply(h, cx - half, cy - half);
        const b = apply(h, cx + half, cy + half);
        return { x0: a.x, x1: b.x, y0: a.y, y1: b.y };
      });
    }),
  );
  const rigKey = createMemo(() => `${props.metrics.width}x${props.metrics.height}:${!!p().ladder}`);
  const slotOf = (layer: Layer) => props.layers.filter((l) => l.kind !== "none" && l.z <= layer.z).length;
  const gauzeRow = (layer: Layer) => props.layers.filter((l) => (l.kind === "gauze" || l.kind === "drop") && l.z < layer.z).length;
  return (
    <div
      class="bs-room"
      style={{ "--u": `${p().u}px` }}
      classList={{ "bs-lit": props.breakers.house, "bs-still": !props.breakers.motion, "bs-lamp-off": !props.breakers.stars, "bs-holding": holding() }}
    >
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
              <Curtain layer={layer} m={props.metrics} u={p().u} lit={props.breakers.stars} />
            </Match>
            <Match when={layer.kind === "flat"}>
              <CanvasFlat layer={layer} m={props.metrics} u={p().u} slot={slotOf(layer)} />
            </Match>
            <Match when={layer.kind === "cutout"}>
              <Cutouts layer={layer} m={props.metrics} u={p().u} />
            </Match>
            <Match when={layer.kind === "header"}>
              <Header layer={layer} m={props.metrics} u={p().u} avoid={orbs()} />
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
      <Haze m={props.metrics} z={36} lit={props.breakers.house} />
      <div class="bs-plane" style={at({ x: 0, y: 0, w: props.metrics.width, h: props.metrics.height }, p().z, false)}>
        <Show when={p().ladder}>{(r) => <Ladder rect={r()} />}</Show>
        <PropTable rect={p().table} u={p().k} />
        <RoadCase rect={p().roadCase} u={p().k} columns={p().wide ? 4 : 2} breakers={props.breakers} onBreaker={props.onBreaker} />
        <Show when={rigKey()} keyed>
          {(_key) => (
            <Loose
              plan={p()}
              metrics={props.metrics}
              live={props.live}
              frozen={!props.breakers.motion}
              reduced={props.reduced}
              sound={props.sound}
              onHold={setHolding}
            />
          )}
        </Show>
      </div>
      <Dust m={props.metrics} z={p().z + 24} on={props.breakers.dust} />
      <StageDoor rect={p().door.rect} z={p().door.z} u={p().k} narrow={!p().wide} reduced={props.reduced} sound={props.sound} shut={props.arrived === "stage-door"} live={props.live} onThrough={props.onDoor}>
        <MouseHole emerge={props.arrived === "mouse-hole"} reduced={props.reduced} />
      </StageDoor>
    </div>
  );
};

export default Backstage;
