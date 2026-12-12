import { For, onMount, Show, type Component, type JSX } from "solid-js";
import type { Layer, Prop } from "./discover";
import type { Rect } from "./layers";
import { at, mirror } from "./room";
import { apply, planeToScreen } from "./plane";
import { placeLabel, planeX, type Span } from "./set";
import type { Metrics } from "./spring";

export const Stencil: Component<{ class?: string; style?: JSX.CSSProperties; children: JSX.Element }> = (props) => (
  <span class={`bs-stencil ${props.class ?? ""}`} style={props.style}>
    {props.children}
  </span>
);

const Tape: Component<{ x: string; y: string; w: string; angle: number }> = (props) => (
  <span class="bs-tape" style={{ left: props.x, top: props.y, width: props.w, transform: `translate(-50%, -50%) rotate(${props.angle}deg)` }} />
);

const Legs: Component<{ rect: Rect; height: number; u: number }> = (props) => {
  const below = () => props.height - (props.rect.y + props.rect.h);
  return (
    <Show when={below() > 6}>
      <For each={[0.2, 0.8]}>
        {(f) => (
          <span class="bs-leg" style={{ left: `${f * 100}%`, top: "100%", height: `${below()}px`, width: `${props.u * 1.4}px` }}>
            <span class="bs-jack" style={{ width: `${Math.min(props.u * 16, below() * 1.6 + props.u * 4)}px` }} />
          </span>
        )}
      </For>
    </Show>
  );
};

const DRAW = 0.78;

export const Curtain: Component<{ layer: Layer; m: Metrics; u: number; lit: boolean }> = (props) => {
  const labelAt = (half: { side: "left" | "right"; x: number; w: number }) => {
    const edge = Math.max(14, props.m.width * 0.025);
    const x = planeX(props.m, -props.layer.z + 1, half.side === "left" ? edge : props.m.width - edge);
    return x - half.x + (half.side === "left" ? DRAW : -DRAW) * half.w;
  };
  const halves = () => {
    const w = props.m.width * 0.58;
    return [
      { side: "left" as const, x: props.m.width / 2 - w, w },
      { side: "right" as const, x: props.m.width / 2, w },
    ];
  };
  return (
    <For each={halves()}>
      {(half) => {
        let canvas!: HTMLCanvasElement;
        onMount(() => {
          const { width, height } = props.m;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.round(half.w * dpr);
          canvas.height = Math.round(height * 1.04 * dpr);
          const ctx = canvas.getContext("2d")!;
          ctx.scale(dpr, dpr);
          for (const star of props.layer.stars) {
            const x = width - star.x - half.x;
            if (x < -4 || x > half.w + 4) continue;
            const y = star.y + height * 0.04;
            const r = Math.min(2.4, Math.max(0.7, star.r * 0.22));
            const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
            glow.addColorStop(0, "rgba(255,244,214,.95)");
            glow.addColorStop(0.25, "rgba(255,226,170,.45)");
            glow.addColorStop(1, "rgba(255,210,140,0)");
            ctx.fillStyle = glow;
            ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
          }
        });
        return (
          <div
            class={`bs-curtain bs-curtain-${half.side}`}
            style={{ ...at({ x: half.x, y: -props.m.height * 0.04, w: half.w, h: props.m.height * 1.04 }, -props.layer.z + 1), "--bs-draw": `${DRAW * 100}%` }}
          >
            <div class="bs-cloth">
              <canvas ref={canvas} data-testid={`backstage-pinholes-${half.side}`} class="bs-pinholes" classList={{ "bs-dark": !props.lit }} />
              <Show when={half.side === "left"}>
                <div class="bs-pool" classList={{ "bs-dark": !props.lit }} />
              </Show>
              <div class="bs-hem" />
              <Stencil class="bs-curtain-label" style={{ left: `${labelAt(half)}px`, "font-size": `${Math.max(11, props.u * 2.4)}px` }}>
                {half.side === "left" ? props.layer.label : "STAGE LEFT"}
              </Stencil>
            </div>
          </div>
        );
      }}
    </For>
  );
};

export const SkyRoll: Component<{ m: Metrics; u: number }> = (props) => (
  <div class="bs-skyroll" style={at({ x: -props.m.width * 0.05, y: props.m.height * 0.02, w: props.m.width * 1.1, h: props.u * 3.6 }, 2)}>
    <span class="bs-rope" style={{ left: "18%" }} />
    <span class="bs-rope" style={{ left: "82%" }} />
    <For each={[0.3, 0.55, 0.78]}>
      {(f) => <Stencil style={{ left: `${f * 100}%`, "font-size": `${props.u * 2.4}px` }} class="bs-roll-label">SKY</Stencil>}
    </For>
  </div>
);

export const CanvasFlat: Component<{ layer: Layer; m: Metrics; u: number; slot: number }> = (props) => {
  const r = () => mirror(props.layer.rect, props.m.width);
  const hole = () => {
    const w = props.layer.wire;
    return w ? { x: r().w - (w.x - props.layer.rect.x), y: w.y - props.layer.rect.y } : null;
  };
  return (
    <div class="bs-skin bs-flat" style={at(r(), -props.layer.z + 1)}>
      <div class="bs-art">
      <div class="bs-muslin" style={{ "border-radius": props.layer.radius }} />
      <div class="bs-frame" style={{ "border-radius": props.layer.radius, "border-width": `${props.u * 1.5}px` }} />
      <div class="bs-toggle" style={{ top: "46%", height: `${props.u * 1.5}px` }} />
      <div class="bs-stile" style={{ left: "50%", width: `${props.u * 1.2}px` }} />
      <Stencil class="bs-flat-label" style={{ "font-size": `${Math.max(14, props.u * 4)}px` }}>
        {props.layer.label}
      </Stencil>
      <Stencil class="bs-flat-sub" style={{ "font-size": `${Math.max(9, props.u * 1.5)}px` }}>
        THIS SIDE AWAY FROM AUDIENCE · No. {props.slot}
      </Stencil>
      <Tape x="12%" y="8%" w={`${props.u * 9}px`} angle={-38} />
      <Tape x="86%" y="72%" w={`${props.u * 12}px`} angle={12} />
      <Show when={hole()}>
        {(h) => (
          <>
            <span class="bs-hole" style={{ left: `${h().x}px`, top: `${h().y}px`, width: `${props.u * 2.2}px`, height: `${props.u * 2.2}px` }} />
            <svg
              class="bs-wire"
              style={{ left: `${h().x - 40}px`, top: `${h().y}px`, width: "80px", height: `${props.m.height - props.layer.rect.y - h().y}px` }}
              viewBox={`0 0 80 ${props.m.height - props.layer.rect.y - h().y}`}
              preserveAspectRatio="none"
            >
              <path
                d={`M40 0 C 52 ${(props.m.height - props.layer.rect.y - h().y) * 0.35}, 18 ${(props.m.height - props.layer.rect.y - h().y) * 0.6}, 44 ${props.m.height - props.layer.rect.y - h().y}`}
              />
            </svg>
            <Stencil class="bs-hole-label" style={{ left: `${h().x}px`, top: `${h().y + props.u * 2.4}px`, "font-size": `${Math.max(9, props.u * 1.2)}px` }}>
              HIGH FIVE WIRE
            </Stencil>
          </>
        )}
      </Show>
      </div>
      <Legs rect={props.layer.rect} height={props.m.height} u={props.u} />
    </div>
  );
};

export const Cutouts: Component<{ layer: Layer; m: Metrics; u: number }> = (props) => (
  <For each={props.layer.images}>
    {(img, i) => {
      const r = () => mirror(img.rect, props.m.width);
      const count = () => props.layer.images.length;
      return (
        <div class="bs-skin bs-cutout" style={at(r(), -props.layer.z + 1 + i() * 3)}>
          <div class="bs-art">
          <div class="bs-ply-edge" style={{ "mask-image": `url("${img.src}")`, "-webkit-mask-image": `url("${img.src}")` }} />
          <div class="bs-ply" style={{ "mask-image": `url("${img.src}")`, "-webkit-mask-image": `url("${img.src}")` }}>
            <div class="bs-unmirror">
              <Stencil class="bs-cutout-label" style={{ "font-size": `${Math.max(13, props.u * 3.2)}px` }}>
                {props.layer.label.split(", ")[0]}
                <small>{props.layer.label.split(", ").slice(1).join(", ")}</small>
              </Stencil>
              <Stencil class="bs-cutout-up" style={{ "font-size": `${Math.max(9, props.u * 1.6)}px` }}>
                ↑ THIS WAY UP ↑
              </Stencil>
              <Stencil class="bs-cutout-count" style={{ "font-size": `${Math.max(9, props.u * 1.4)}px` }}>
                No. {i() + 1} OF {count()}
              </Stencil>
            </div>
          </div>
          </div>
          <span class="bs-brace" style={{ width: `${props.u * 1.3}px` }} />
        </div>
      );
    }}
  </For>
);

export const Header: Component<{ layer: Layer; m: Metrics; u: number; avoid: Span[] }> = (props) => {
  const r = () => mirror(props.layer.rect, props.m.width);
  const text = () => `${props.layer.label} · FLY ON CUE 1`;
  const size = () => Math.max(11, props.u * 2.2);
  const span = () => text().length * size() * 0.7;
  const under = () => span() > r().w * 0.9;
  const shift = () => {
    const h = planeToScreen(props.m, Math.PI, -props.layer.z + 1);
    const c = r().x + r().w / 2;
    const y = under() ? r().y + r().h + size() * 0.6 : r().y + r().h / 2 - size() / 2;
    const a = apply(h, c, y);
    const b = apply(h, c + span() / 2, y + size() * (under() ? 1.8 : 1));
    const scale = (b.x - a.x) / (span() / 2);
    return placeLabel(a.x, b.x - a.x, a.y, b.y, props.m.width, props.avoid) / scale;
  };
  return (
    <div class="bs-skin bs-header" style={at(r(), -props.layer.z + 1)}>
      <div class="bs-art">
        <span class="bs-cable-up" style={{ left: "8%", height: `${props.layer.rect.y + 60}px` }} />
        <span class="bs-cable-up" style={{ left: "92%", height: `${props.layer.rect.y + 60}px` }} />
        <div class="bs-ply bs-ply-strip" />
        <Stencil
          class={under() ? "bs-header-label bs-header-under" : "bs-header-label"}
          style={{ "font-size": `${size()}px`, "margin-left": `${shift()}px` }}
        >
          {text()}
        </Stencil>
      </div>
    </div>
  );
};

export const Batten: Component<{ layer: Layer; m: Metrics; u: number; row: number }> = (props) => {
  const y = () => props.m.height * (0.075 + props.row * 0.045);
  return (
    <div class="bs-skin bs-batten" style={at({ x: -props.m.width * 0.05, y: y(), w: props.m.width * 1.1, h: props.u * 1.2 }, -props.layer.z + 1)}>
      <span class="bs-tag" style={{ left: `${props.m.width > props.m.height ? 30 + props.row * 22 : 24 + props.row * 36}%`, "font-size": `${Math.max(9, props.u * 1.4)}px` }}>
        {props.layer.label}
      </span>
    </div>
  );
};

export const HungProp: Component<{ prop: Prop; layer: Layer; m: Metrics; u: number }> = (props) => {
  const r = () => mirror(props.prop.rect, props.m.width);
  const size = () => props.prop.rect.w * 0.47;
  const motorY = () => Math.max(props.u * 4, props.prop.rect.y + props.prop.rect.h / 2 - size() / 2 - Math.min(props.u * 18, props.prop.rect.y * 0.7));
  return (
    <div class="bs-hung" style={at({ x: r().x + r().w / 2, y: 0, w: 0, h: props.m.height }, -props.layer.z + 40)}>
      <span class="bs-wire-line" style={{ top: `${motorY()}px`, height: `${props.prop.rect.y + props.prop.rect.h / 2 - motorY()}px` }} />
      <span class="bs-wire-line" style={{ top: "-40px", height: `${motorY() + 40}px` }} />
      <div class="bs-motor" style={{ top: `${motorY() - props.u * 3}px`, width: `${props.u * 7}px`, height: `${props.u * 4.4}px` }}>
        <span class="bs-pulley" style={{ width: `${props.u * 3.2}px`, height: `${props.u * 3.2}px` }} />
        <span class="bs-motor-label" style={{ "font-size": `${Math.max(9, props.u * 0.95)}px` }}>
          {props.prop.label} MOTOR
        </span>
      </div>
      <div
        class="bs-orb"
        style={{
          top: `${props.prop.rect.y + props.prop.rect.h / 2 - size() / 2}px`,
          width: `${size()}px`,
          height: `${size()}px`,
        }}
      >
        <span class="bs-orb-facets" />
        <span class="bs-orb-shade" />
        <span class="bs-orb-tag" style={{ "font-size": `${Math.max(9, props.u * 1)}px` }}>
          FAR SIDE
        </span>
      </div>
    </div>
  );
};
