import { Match, Switch, type Component } from "solid-js";
import type { LooseId } from "./looseItems";
import { Tally } from "./props";

const Jug: Component<{ water: number }> = (props) => (
  <svg viewBox="0 0 8.5 12.6" class="bs-fill">
    <defs>
      <clipPath id="bs-jug-in">
        <rect x="0.25" y="3.95" width="8" height="8.4" rx="1.6" />
      </clipPath>
    </defs>
    <rect x="0" y="3.7" width="8.5" height="8.9" rx="1.8" fill="rgba(120,190,255,.22)" stroke="rgba(180,225,255,.6)" stroke-width="0.18" />
    <g clip-path="url(#bs-jug-in)">
      <g data-testid="backstage-jug-water" transform={`rotate(${((props.water * 180) / Math.PI).toFixed(2)} 4.25 8.15)`}>
        <rect x="-8" y="6.2" width="24.5" height="18" fill="rgba(70,150,235,.45)" />
        <path d="M-8 6.2h24.5" stroke="rgba(200,235,255,.6)" stroke-width="0.16" />
      </g>
    </g>
    <path d="M.3 6.6h7.9M.3 9.6h7.9" stroke="rgba(200,235,255,.28)" stroke-width="0.15" />
    <rect x="2.95" y="1.3" width="2.6" height="2.6" fill="rgba(140,200,255,.3)" stroke="rgba(180,225,255,.5)" stroke-width="0.15" />
    <rect x="2.6" y="0" width="3.3" height="1.4" rx="0.3" fill="#2f7fd1" />
    <path d="M.95 5c-.25 2-.25 4.6 0 6.6" stroke="rgba(255,255,255,.35)" stroke-width="0.3" fill="none" stroke-linecap="round" />
    <g transform="rotate(-4 4.25 8.9)">
      <rect x="0.55" y="7.55" width="7.4" height="2.7" fill="#efe0b8" />
      <text x="4.25" y="8.65" font-size="0.95" text-anchor="middle" fill="#3a3326" font-family="Fredoka, sans-serif">
        INSTALLATION
      </text>
      <text x="4.25" y="9.85" font-size="1.1" text-anchor="middle" fill="#3a3326" font-family="Fredoka, sans-serif" font-weight="700">
        No. 5
      </text>
    </g>
  </svg>
);

const Ball: Component<{ color: string }> = (props) => (
  <svg viewBox="0 0 2.9 2.9" class="bs-fill">
    <circle cx="1.45" cy="1.45" r="1.45" fill={props.color} />
    <path d="M.35 1.2q1.1 .9 2.2 0M.6 2.2q.85-.6 1.7 0" stroke="rgba(255,255,255,.7)" stroke-width="0.22" fill="none" />
    <circle cx="0.95" cy="0.85" r="0.35" fill="rgba(255,255,255,.35)" />
  </svg>
);

const Soap: Component = () => (
  <svg viewBox="0 0 4.4 2.1" class="bs-fill">
    <rect x="0" y="0" width="4.4" height="2.1" rx="0.8" fill="#e6d3f0" />
    <rect x="0.35" y="0.25" width="3.7" height="0.5" rx="0.25" fill="rgba(255,255,255,.5)" />
    <text x="2.2" y="1.75" font-size="0.95" text-anchor="middle" fill="#b39ac4" font-family="Fredoka, sans-serif" font-weight="700">
      SOAP
    </text>
  </svg>
);

const Basket: Component = () => (
  <svg viewBox="0 0 6.4 5" class="bs-fill">
    <path d="M1.1 2.5q2.1-3.6 4.2 0" stroke="#6b4420" stroke-width="0.3" fill="none" />
    <rect x="2.55" y="0.95" width="0.75" height="1.7" rx="0.2" fill="#f1e3c6" />
    <ellipse cx="2.92" cy="0.95" rx="1.5" ry="0.75" fill="#d9822b" />
    <ellipse cx="2.55" cy="0.75" rx="0.5" ry="0.2" fill="rgba(255,255,255,.35)" />
    <path d="M0 2.4h6.4l-.8 2.6H.8z" fill="#8a5a2b" />
    <path d="M.35 3.2h5.7M.6 4.1h5.2" stroke="#5f3c1a" stroke-width="0.18" />
    <g transform="rotate(10 4.9 2.1)">
      <rect x="3.3" y="1.45" width="3.3" height="1.25" fill="#efe0b8" />
      <text x="4.95" y="2.35" font-size="0.75" text-anchor="middle" fill="#3a3326" font-family="Fredoka, sans-serif">
        FORAGED
      </text>
    </g>
  </svg>
);

const Ghost: Component = () => (
  <>
    <span class="bs-ghost-glow" />
    <svg viewBox="0 0 7.6 34" class="bs-fill">
      <path d="M3.8 27L.7 32.9M3.8 27l3.1 5.9M3.8 27v5.9" stroke="#2c2c30" stroke-width="0.45" stroke-linecap="round" />
      <rect x="0" y="32.6" width="7.6" height="1.4" rx="0.4" fill="#1c1c20" />
      <rect x="3.35" y="3.4" width="0.9" height="29.4" fill="#3a3a40" />
      <rect x="3.5" y="3.4" width="0.28" height="29.4" fill="#6a6a72" />
      <circle cx="3.8" cy="2" r="1.25" fill="#fff4cf" />
      <path d="M2.4 2a1.4 1.7 0 0 1 2.8 0M2.4 2a1.4 1.7 0 0 0 2.8 0M3.8 .3v3.4M2.6 1h2.4M2.6 3h2.4" stroke="#1c1c20" stroke-width="0.16" fill="none" />
      <rect x="3.05" y="3.3" width="1.5" height="0.7" fill="#2a2a2e" />
      <g transform="rotate(-3 3.8 21)">
        <rect x="0.5" y="20.2" width="6.6" height="1.6" fill="#efe0b8" />
        <text x="3.8" y="21.3" font-size="0.72" text-anchor="middle" fill="#3a3326" font-family="Fredoka, sans-serif">
          GHOST LIGHT
        </text>
      </g>
    </svg>
  </>
);

const Sandbag: Component = () => (
  <span class="bs-sandbag">
    <span class="bs-sandbag-text">25 LB</span>
  </span>
);

export const Art: Component<{ id: LooseId; k: number; water: number; reduced: boolean; onCount: () => void }> = (props) => (
  <Switch>
    <Match when={props.id === "jug"}>
      <Jug water={props.water} />
    </Match>
    <Match when={props.id === "ball-red"}>
      <Ball color="#ff4d6d" />
    </Match>
    <Match when={props.id === "ball-gold"}>
      <Ball color="#ffcf3f" />
    </Match>
    <Match when={props.id === "ball-teal"}>
      <Ball color="#2ec4b6" />
    </Match>
    <Match when={props.id === "soap"}>
      <Soap />
    </Match>
    <Match when={props.id === "basket"}>
      <Basket />
    </Match>
    <Match when={props.id === "ghost"}>
      <Ghost />
    </Match>
    <Match when={props.id === "sandbag-a" || props.id === "sandbag-b"}>
      <Sandbag />
    </Match>
    <Match when={props.id === "tally"}>
      <span class="bs-tally-box" style={{ "font-size": `${props.k * 1.9}px` }}>
        <Tally onCount={props.onCount} reduced={props.reduced} />
      </span>
    </Match>
  </Switch>
);
