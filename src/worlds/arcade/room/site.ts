import type { V3 } from "../../../engine/portals";

export const FLOOR_R = 6.4;
export const RAIL_SEGMENTS = 48;

export const PLANET = { radius: 50, ground: 6 };
export const SHELTER = { min: [-8, -5, -8.5] as V3, max: [31.5, 9, 8.5] as V3, falloff: 3 };
export const SPIRE = { base: 3.4, sink: 0.6 };

export const GAP = { angle: (17 * Math.PI * 2) / RAIL_SEGMENTS, width: (2 * Math.PI * 2) / RAIL_SEGMENTS };
export const STAIRS = { blocks: 23, tread: 0.32, width: 1.6 };
export const DOCK = { angle: -GAP.angle, face: 6.2, depth: 2.15, width: 1.2, height: 2.3 };

export const around = (angle: number, r: number, y = 0): V3 => [Math.sin(angle) * r, y, -Math.cos(angle) * r];
export const inward = (angle: number): V3 => [-Math.sin(angle), 0, Math.cos(angle)];

export const planetCenter = (): V3 => [0, -PLANET.ground - PLANET.radius, 0];
export const groundAt = (r: number) => -PLANET.ground - PLANET.radius + Math.sqrt(PLANET.radius ** 2 - r * r);

export const BRIDGE_GAP = { angle: (13 * Math.PI * 2) / RAIL_SEGMENTS, width: GAP.width };
export const GAPS = [GAP, BRIDGE_GAP];

const within = (angle: number, gap: { angle: number; width: number }, pad: number) => Math.abs(Math.atan2(Math.sin(angle - gap.angle), Math.cos(angle - gap.angle))) < gap.width / 2 + pad;
export const inGap = (angle: number, pad = 0) => GAPS.some((gap) => within(angle, gap, pad));

export function stairs() {
  const foot = FLOOR_R + STAIRS.blocks * STAIRS.tread;
  const rise = -groundAt(foot) / (STAIRS.blocks + 1);
  const blocks = Array.from({ length: STAIRS.blocks }, (_, i) => {
    const r0 = FLOOR_R + i * STAIRS.tread;
    const r1 = r0 + STAIRS.tread;
    return { r0, r1, top: -(i + 1) * rise, bottom: groundAt(r1) - 0.4 };
  });
  return { foot, rise, blocks };
}

export const LANDING = (() => {
  const r = stairs().foot + 1.4;
  return { r, origin: around(GAP.angle, r, groundAt(r)) };
})();
