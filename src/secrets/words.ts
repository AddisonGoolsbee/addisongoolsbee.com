import { pocket } from "../pocket";
import type { ItemDef } from "../pocket/types";
import { showMoves, toggleMoves, type Move, type ParticleMode } from "./look";
import { setBlurbType, setPartyModeActive } from "../utils/state";
import { showSecretMessage } from "../utils/handlers";

const UNSTYLED_MS = 6000;

const flip = (...moves: Move[]) => () => toggleMoves(moves);
const stars = (id: ParticleMode["kind"]) => flip({ channel: "particles", id, data: { kind: id } as ParticleMode });

function unstyled() {
  const sheets = [...document.styleSheets].filter((s) => !s.disabled);
  sheets.forEach((s) => (s.disabled = true));
  document.documentElement.dataset.unstyled = "1";
  setTimeout(() => {
    sheets.forEach((s) => (s.disabled = false));
    delete document.documentElement.dataset.unstyled;
  }, UNSTYLED_MS);
}

const none = () => {};

export const WORDS: Record<string, () => void> = {
  moon: () => showSecretMessage("The moon noticed."),
  vault: none,
  arcade: none,
  galaxy: none,
  station: none,
  lab: none,
  projects: none,
  cord: none,
  backstage: none,
  desk: none,
  lost: none,
  inside: none,
  lighthouse: none,
  ringline: none,
  "drive-in": none,
  juggle: () => void import("../features/juggle/state").then((m) => m.startJuggle()),
  jugs: none,
  forage: none,
  tab: () => setBlurbType("secrets"),
  mirror: flip({ channel: "filter", id: "mirror" }),
  facets: flip({ channel: "filter", id: "facets" }),
  upside: flip({ channel: "name", id: "upside" }),
  moons: stars("moons"),
  lines: flip({ channel: "marks", id: "lines" }),
  slow: flip({ channel: "scene", id: "slow" }),
  gravity: flip({ channel: "scene", id: "gravity" }),
  echo: flip({ channel: "name", id: "echo" }),
  highlight: stars("highlight"),
  sketch: flip({ channel: "filter", id: "sketch" }),
  squircle: flip({ channel: "filter", id: "squircle" }),
  unstyled,
  "spare-key": () => void pocket.give("spare-key"),
  "test-page": () => void pocket.give("test-page"),
  "steal-moon": () => void import("./spots/stealMoon").then((m) => m.stealMoon()),
  choir: flip({ channel: "marks", id: "choir" }),
  commits: stars("commits"),
  segments: flip({ channel: "name", id: "segments" }),
  eclipse: flip({ channel: "backdrop", id: "eclipse" }),
  foreign: flip({ channel: "marks", id: "trail" }),
  howdy: flip({ channel: "props", id: "hat" }),
  "upside-back": flip({ channel: "name", id: "upside" }),
  "upside-swap": flip({ channel: "name", id: "upside" }),
  invert: flip({ channel: "filter", id: "invert" }),
  gnome: flip({ channel: "marks", id: "gnome" }),
  skein: () => void import("./spots/skein").then((m) => m.migrate()),
  "speed-clapper": () =>
    void import("../features/speedclap/constants").then((c) =>
      toggleMoves([{ channel: "persona", id: c.SPEED_CLAPPER, data: { name: "Speed Clapper", blurb: c.SPEED_CLAPPER_BLURB, portrait: c.SPEED_CLAP_GIF } }]),
    ),
  spectrogram: () => {
    pocket.unlock("party-blob");
    setPartyModeActive(true);
  },
  super: () => {
    pocket.unlock("the-last-secret");
    showMoves([
      { channel: "backdrop", id: "daylight" },
      { channel: "name", id: "rainbow" },
      { channel: "particles", id: "super", data: { kind: "emoji", emoji: "🏆" } },
    ]);
    setPartyModeActive(true);
  },
  ...Object.fromEntries(["chad", "mad", "glad", "grad", "plad", "dad", "sad", "troll", "rad", "quad"].map((id) => [`cast-${id}`, () => void import("./spots/cast").then((m) => m.persona(id as never))])),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`cookie-${n}`, () => void import("./spots/chains").then((m) => m.cookie(n))])),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`page-${n}`, () => void import("./spots/pageChain").then((m) => m.page(n))])),
  ...Object.fromEntries([0, 1, 2, 3, 4].map((n) => [n ? `name-${n}` : "my-name-is", () => void import("./spots/chains").then((m) => m.name(n))])),
};

const NAMES: Record<string, string> = {
  sandwich: "Lunch Break",
  past: "The Past",
  party: "Party Mode",
  mask: "Blurry",
  rainbow: "Rainbow Name",
  emoji: "Emoji Sky",
  image: "Picture Sky",
  flyer: "Flyer",
  hint: "A Hint",
  reset: "Clean Slate",
  normalize: "Back to Normal",
  tune: "A Tune",
  persona0: "Alias One",
  persona1: "Alias Two",
  persona2: "Alias Three",
  persona3: "Alias Four",
  persona4: "End of the Chain",
  moon: "The Moon",
  vault: "Down the Hatch",
  arcade: "Insert Coin",
  galaxy: "Liftoff",
  station: "Docking Clearance",
  lab: "Lab Access",
  projects: "The Ring",
  cord: "A Loose Cord",
  backstage: "Behind the Page",
  desk: "A Way In",
  lost: "Unclaimed",
  inside: "Message in a Jug",
  lighthouse: "The Beam",
  ringline: "Ticket Punched",
  "drive-in": "Now Showing",
  juggle: "Juggle Mode",
  jugs: "Jug Credits",
  forage: "Forage Credits",
  tab: "The Fine Print",
  mirror: "Mirror Image",
  facets: "Mosaic",
  upside: "Upside Down",
  moons: "Many Moons",
  lines: "Connected",
  slow: "Slow Motion",
  gravity: "Falling Stars",
  echo: "Echo",
  highlight: "Highlighted",
  sketch: "Sketched",
  squircle: "App Icon",
  unstyled: "No Styles",
  "spare-key": "Copied Key",
  "test-page": "Test Print",
  "steal-moon": "Shrink Ray",
  choir: "Star Choir",
  commits: "Commit Stars",
  segments: "Digital",
  eclipse: "Eclipse",
  foreign: "Other Keyboard",
  howdy: "Ten Gallon",
  "upside-back": "Backwards",
  "upside-swap": "Last Name First",
  invert: "Negative",
  gnome: "Gnome Home",
  "cast-chad": "The Chad One",
  "cast-mad": "The Angry One",
  "cast-glad": "The Glad One",
  "cast-grad": "The Graduate",
  "cast-plad": "The Flannel One",
  "cast-dad": "The Dad One",
  "cast-sad": "The Sad One",
  "cast-troll": "The Better Goolsbee",
  "cast-rad": "The Rad One",
  "cast-quad": "All Four",
  belly: "Blackmail",
  spectrogram: "Seen, Not Heard",
  skein: "Migration",
  "speed-clapper": "Encore",
  super: "The Last One",
  "cookie-1": "First Cookie",
  "cookie-2": "Second Cookie",
  "cookie-3": "Third Cookie",
  "cookie-4": "Fourth Cookie",
  "cookie-5": "Fifth Cookie",
  "cookie-6": "Sixth Cookie",
  "cookie-7": "Seventh Cookie",
  "cookie-8": "Eighth Cookie",
  "cookie-9": "Last Cookie",
  "page-1": "Bottom of the Page",
  "page-2": "Sideways",
  "page-3": "Useless Machine",
  "page-4": "Between the Lines",
  "page-5": "Blinking",
  "page-6": "By the Numbers",
  "page-7": "Shifted",
  "my-name-is": "Hi, My Name Is",
  "name-1": "Who?",
  "name-2": "What?",
  "name-3": "Chika Chika",
  "name-4": "The Real One",
};

export const wordUnlock = (id: string) => `word:${id}`;

const MODEL = { shape: "gem", color: "#ffcf3f", accent: "#2fc6b3" } as const;

export const WORD_UNLOCKS: ItemDef[] = Object.entries(NAMES).map(([id, name]) => ({ id: wordUnlock(id), name, blurb: "Said out loud.", model: MODEL }));

export const SPARE_KEY: ItemDef = {
  id: "spare-key",
  name: "Spare Key",
  blurb: "Cut from a riddle. It fits one door, once, and then it is just a riddle again.",
  model: "key-square",
};

export const TEST_PAGE: ItemDef = {
  id: "test-page",
  name: "Test Page",
  blurb: "Every ink, every line width, version 5.1. Nothing jammed.",
  model: "test-page",
};

pocket.register({ items: [SPARE_KEY, TEST_PAGE] });
