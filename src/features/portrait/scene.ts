import type { Looks } from "../../secrets/look";
import type { Takeover } from "../../utils/takeover";

const QUIET_LOOKS = new Set<string>(["v", "props", "name", "particles", "backdrop"]);

export interface PortraitScene {
  src: string;
  home: string;
  party: boolean;
  partyShowing: boolean;
  takeover: Takeover | null;
  recursion: number;
  changelog: boolean;
  swapping: boolean;
  looks: Looks;
  away: boolean;
}

export const sceneAllowsParticles = (s: PortraitScene) =>
  s.src === s.home &&
  !s.party &&
  !s.partyShowing &&
  s.takeover === null &&
  s.recursion === 0 &&
  !s.changelog &&
  !s.swapping &&
  !s.away &&
  Object.entries(s.looks).every(([k, v]) => QUIET_LOOKS.has(k) || (Array.isArray(v) && v.length === 0));
