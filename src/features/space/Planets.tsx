import { createMemo, createSignal, onCleanup, onMount, Show, type Component } from "solid-js";
import { look } from "../../secrets/look";
import { sizeOf } from "../../secrets/render";
import { partyModeActive } from "../../utils/state";
import { berryBeltMesh, berryLitMesh, berryMoonletMesh, berryPlanetMesh, CHASE, ringBandsMesh, ringPlanetMesh } from "./meshes";
import { knocks, unlocked } from "./destinations";
import { layout } from "./layout";
import Planet from "./Planet";
import { mul, rotX, rotY, rotZ } from "./toy";

const DIM = 0.2;

const Planets: Component = () => {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [size, setSize] = createSignal({ w: window.innerWidth, h: window.innerHeight });
  const homes = createMemo(() => layout(size().w, size().h, partyModeActive(), sizeOf(look().filters)));
  onMount(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    onCleanup(() => window.removeEventListener("resize", onResize));
  });

  return (
    <>
      <div
        data-testid="sky-dim"
        aria-hidden="true"
        class="fixed inset-0 z-0 bg-space pointer-events-none transition-opacity duration-700 ease-out motion-reduce:transition-none print:hidden"
        style={{ opacity: (knocks().moon ?? 0) * DIM }}
      />
      <Show when={unlocked("ring")}>
        <Planet
          name="ring"
          destination="ring"
          meshes={() => [ringPlanetMesh(), ringBandsMesh()]}
          frame={4.6}
          reach={1.3}
          delay={0.35}
          home={homes().ring}
          band={{ length: 3.6, thickness: 0.32, angle: 0.39 }}
          pose={({ t, toy, tilt }, scale) => {
            const rot = mul(
              rotZ(-0.38 + toy.wobX + tilt.x * 0.04),
              rotX(0.42 + toy.wobY + tilt.y * 0.25),
              rotY(0.3 + t * 0.22 + toy.angle + tilt.x * 0.4),
            );
            return [
              { rot, offset: [0, 0, 0], scale },
              { rot, offset: [0, 0, 0], scale },
            ];
          }}
        />
      </Show>
      <Show when={unlocked("berry")}>
        <Planet
          name="berry"
          destination="berry"
          meshes={() => [berryPlanetMesh(), berryMoonletMesh(), berryBeltMesh(), ...Array.from({ length: CHASE }, (_, k) => berryLitMesh(k))]}
          frame={4.2}
          reach={1.15}
          delay={0.5}
          home={homes().berry}
          pose={({ t, toy, tilt }, scale) => {
            const o = 1.2 + t * 0.6 + toy.angle * 0.3;
            const rot = mul(rotZ(0.2 + toy.wobX), rotX(0.3 + toy.wobY + tilt.y * 0.3), rotY(t * 0.35 + toy.angle + tilt.x * 0.5));
            const lit = calm ? 0 : Math.floor(t * 6) % CHASE;
            return [
              { rot, offset: [0, 0, 0], scale },
              {
                rot: mul(rotX(o * 1.7), rotY(o * 2.1)),
                offset: [Math.cos(o) * 1.6 * scale, Math.sin(o) * 0.45 * scale + tilt.y * -0.03, Math.sin(o) * 1.6 * scale],
                scale: scale * 0.22,
              },
              { rot, offset: [0, 0, 0], scale },
              ...Array.from({ length: CHASE }, (_, k) => ({ rot, offset: [0, 0, 0] as [number, number, number], scale: k === lit ? scale : 0 })),
            ];
          }}
        />
      </Show>
    </>
  );
};

export default Planets;
