import { partyShowing } from "../../components/Party";
import { flatAway } from "../../pages/flatStage";
import { currentLooks } from "../../secrets/look";
import { changelogVisible, HOME_PORTRAIT, partyModeActive, profileSrc, recursionLevel } from "../../utils/state";
import { takeover } from "../../utils/takeover";
import { portraitSwapping } from "./bus";
import { sceneAllowsParticles } from "./scene";

export const portraitParticlesAllowed = () =>
  sceneAllowsParticles({
    src: profileSrc(),
    home: HOME_PORTRAIT,
    party: partyModeActive(),
    partyShowing: partyShowing(),
    takeover: takeover(),
    recursion: recursionLevel(),
    changelog: changelogVisible(),
    swapping: portraitSwapping(),
    looks: currentLooks(),
    away: flatAway(),
  });
