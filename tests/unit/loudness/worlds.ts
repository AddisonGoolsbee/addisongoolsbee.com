import { Vector3 } from "three";
import { createWorldAudio, sharedAudio } from "../../../src/engine/audio";
import { acquireSound, clunk, glug, releaseSound, slosh } from "../../../src/engine/props/jug/sound";
import { createSynth } from "../../../src/engine/rig/synth";
import { createSound as backstage } from "../../../src/features/backstage/sound";
import { createSound as collapse } from "../../../src/features/collapse/sound";
import { band, beatAt, ding, knock, playNote, VOLUME } from "../../../src/features/party/band";
import { createHouseSound } from "../../../src/features/neighbor/house/sound";
import { NOTES } from "../../../src/features/neighbor/house/chimes";
import { pieceNotes, SECTIONS, SOFT } from "../../../src/features/neighbor/concert/score";
import { compose, type StageId } from "../../../src/features/party/slots";
import { bpm } from "../../../src/features/party/timeline";
import { ring } from "../../../src/secrets/spots/Bell";
import { playNotes, type Note } from "../../../src/features/jukebox/notes";
import { cometHopNotes, lowOrbitNotes } from "../../../src/features/jukebox/starters";
import { nightShiftNotes, playSpectrum, ROWS } from "../../../src/features/jukebox/tracks";
import { playCues, type Cue as SongCue } from "../../../src/features/jukebox/cues";
import { fiveMoonsCues } from "../../../src/features/jukebox/originals/five-moons";
import { outOfPhaseCues } from "../../../src/features/jukebox/originals/out-of-phase";
import { saucerLoungeCues } from "../../../src/features/jukebox/originals/saucer-lounge";
import { softLandingCues } from "../../../src/features/jukebox/originals/soft-landing";
import { tinParadeCues } from "../../../src/features/jukebox/originals/tin-parade";
import { twoSatellitesCues } from "../../../src/features/jukebox/originals/two-satellites";
import { sproutCues } from "../../../src/features/jukebox/originals/sprout";
import { hothouseCues } from "../../../src/features/jukebox/originals/hothouse";
import { plantTrack } from "../../../src/features/plant/song";
import { createSound as desk } from "../../../src/worlds/desk/sound";
import { createSound as galaxy } from "../../../src/worlds/galaxy/sound";
import { createSound as inside } from "../../../src/worlds/inside/sound";
import { createSound as lab } from "../../../src/worlds/lab/sound";
import { createSound as lost } from "../../../src/worlds/lost/sound";
import { GAIT } from "../../../src/worlds/moon/gait";
import { createSound as moon, type Surface } from "../../../src/worlds/moon/sound";
import { StationSound, type Cue } from "../../../src/worlds/station/sound";
import { VaultAudio, type Sound as VaultSound } from "../../../src/worlds/vault/audio";
import type { Category, Entry } from "./kit";

const HERE = { x: 0, y: 0, z: 0 };

const seeded = (id: string) => {
  let s = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const seed = (id: string, fire: Entry["fire"]) => () => {
  const random = Math.random;
  Math.random = seeded(id);
  const stop = fire();
  return () => {
    if (typeof stop === "function") stop();
    Math.random = random;
  };
};

const steady = (e: Entry): Entry => ({ ...e, fire: seed(e.id, e.fire), alone: e.alone && seed(e.id, e.alone) });

const group =
  <S>(name: string, make: () => S, close: (s: S) => void) =>
  (id: string, category: Category, run: (s: S) => void, seconds?: number): Entry => ({
    id: `${name}.${id}`,
    category,
    seconds,
    fire: () => {
      const s = make();
      run(s);
      return () => close(s);
    },
    alone:
      category === "ambience"
        ? undefined
        : () => {
            const s = make();
            return () => close(s);
          },
  });

const moonOf = group(
  "moon",
  () => {
    const s = moon();
    s.unlock();
    return s;
  },
  (s) => s.close(),
);
const SURFACES: Surface[] = ["dust", "stone", "metal", "wood", "moonlet", "rung"];
const moonEntries: Entry[] = [
  ...SURFACES.map((f) => moonOf(`step.${f}`, "typing", (s) => s.step(f, 1, 1))),
  moonOf("jump", "impact", (s) => s.jump()),
  moonOf("land after a jump", "impact", (s) => s.land(GAIT.jump * Math.sqrt(GAIT.fall))),
  moonOf("land from any height", "impact", (s) => s.land(40)),
  moonOf("kick", "impact", (s) => s.kick(4)),
  moonOf("kick, hard", "impact", (s) => s.kick(10)),
  moonOf("knock", "feedback", (s) => s.knock()),
  moonOf("plant", "event", (s) => s.plant()),
  moonOf("wheel", "feedback", (s) => s.wheel()),
  moonOf("latch", "feedback", (s) => s.latch()),
  moonOf("creak", "impact", (s) => s.creak()),
  moonOf("clang", "impact", (s) => s.clang(3)),
  moonOf("jug", "feedback", (s) => s.jug(2)),
  moonOf("tune", "event", (s) => s.tune()),
  moonOf("found", "feedback", (s) => s.found()),
  moonOf("tick", "tick", (s) => s.tick()),
  moonOf("cancel", "feedback", (s) => s.cancel()),
  moonOf("fizzle", "feedback", (s) => s.fizzle()),
  moonOf("boing", "impact", (s) => s.boing()),
  moonOf("whoosh", "event", (s) => s.whoosh(1.2)),
];

const stationOf = group(
  "station",
  () => {
    const s = new StationSound();
    s.wake();
    return s;
  },
  (s) => s.close(),
);
const STATION: [Cue, Category][] = [
  ["click", "tick"],
  ["stop", "feedback"],
  ["clunk", "impact"],
  ["bolt", "feedback"],
  ["deny", "feedback"],
  ["relief", "event"],
  ["equal", "feedback"],
  ["rumble", "event"],
  ["breaker", "feedback"],
  ["trip", "event"],
  ["dead", "feedback"],
  ["pry", "feedback"],
  ["clatter", "impact"],
  ["pickup", "feedback"],
  ["whoosh", "event"],
  ["thud", "impact"],
  ["chirp", "feedback"],
  ["purr", "feedback"],
  ["beep", "tick"],
  ["spin", "feedback"],
  ["launch", "event"],
  ["over", "feedback"],
  ["under", "feedback"],
  ["open", "feedback"],
];
const stationEntries: Entry[] = [
  ...STATION.map(([c, k]) => stationOf(c, k, (s) => s.play(c, 1))),
  stationOf("deny then over and open", "feedback", (s) => ["deny", "over", "open"].forEach((c) => s.play(c as Cue, 1))),
  stationOf("deny then under and open", "feedback", (s) => ["deny", "under", "open"].forEach((c) => s.play(c as Cue, 1))),
  stationOf("hiss", "ambience", (s) => s.setHiss(1), 4),
  stationOf("hum", "ambience", (s) => s.setHum(1), 4),
];

const deskOf = group(
  "desk",
  () => {
    const s = desk();
    s.unlock();
    return s;
  },
  (s) => s.dispose(),
);
const deskEntries: Entry[] = [
  deskOf("bed", "ambience", () => {}, 4),
  deskOf("key", "typing", (s) => s.key(3, 2)),
  deskOf("button", "feedback", (s) => s.button(true)),
  deskOf("lamp", "feedback", (s) => s.lamp()),
  deskOf("notch", "tick", (s) => s.notch()),
  deskOf("take", "feedback", (s) => s.take()),
  deskOf("tick", "tick", (s) => s.tick(2)),
  deskOf("impact", "impact", (s) => s.impact(8, 1)),
  deskOf("buzz", "ambience", (s) => s.buzz(1), 4),
];

const insideOf = group(
  "inside",
  () => {
    const s = inside();
    s.unlock();
    return s;
  },
  (s) => s.dispose(),
);
const insideEntries: Entry[] = [
  insideOf("bed", "ambience", () => {}, 4),
  insideOf("pop", "feedback", (s) => s.pop()),
  insideOf("creak", "impact", (s) => s.creak()),
  insideOf("crack", "event", (s) => s.crack()),
  insideOf("click", "tick", (s) => s.click()),
  insideOf("gush", "event", (s) => s.gush()),
  insideOf("plunge", "impact", (s) => s.plunge()),
  insideOf("surface", "impact", (s) => s.surface()),
  insideOf("take", "feedback", (s) => s.take()),
  insideOf("impact", "impact", (s) => s.impact(8, 1)),
];

const lostOf = group(
  "lost",
  () => {
    const s = lost();
    s.unlock();
    return s;
  },
  (s) => s.dispose(),
);
const lostEntries: Entry[] = [
  lostOf("bed", "ambience", () => {}, 4),
  lostOf("turning", "ambience", (s) => s.turning(0.4), 4),
  lostOf("ratchet", "tick", (s) => s.ratchet()),
  lostOf("creak", "impact", (s) => s.creak(0.5)),
  lostOf("balanced", "event", (s) => s.balanced()),
  lostOf("lid", "impact", (s) => s.lid()),
  lostOf("bell", "event", (s) => s.bell()),
  lostOf("gone", "event", (s) => s.gone()),
  lostOf("clatter", "impact", (s) => s.clatter()),
  lostOf("take", "feedback", (s) => s.take()),
  lostOf("grow", "event", (s) => s.grow(), 4),
  lostOf("impact", "impact", (s) => s.impact(6, 1)),
];

const labOf = group(
  "lab",
  () => {
    const s = lab();
    s.unlock();
    return s;
  },
  (s) => s.dispose(),
);
const labEntries: Entry[] = [labOf("impact", "impact", (s) => s.impact(8, 1)), labOf("whoosh", "impact", (s) => s.whoosh())];

const galaxyOf = group("galaxy", galaxy, (s) => s.dispose());
const galaxyEntries: Entry[] = [
  galaxyOf("jump", "typing", (s) => s.jump()),
  galaxyOf("long", "impact", (s) => s.long()),
  galaxyOf("high", "impact", (s) => s.high()),
  galaxyOf("spin", "typing", (s) => s.spin()),
  galaxyOf("pound", "typing", (s) => s.pound()),
  galaxyOf("slam", "typing", (s) => s.slam(1)),
  galaxyOf("kick", "impact", (s) => s.kick()),
  galaxyOf("hard land", "typing", (s) => s.land(10)),
  galaxyOf("bounce", "impact", (s) => s.bounce()),
  galaxyOf("bloom", "feedback", (s) => s.bloom()),
  galaxyOf("lit", "event", (s) => s.lit()),
  galaxyOf("glint", "feedback", (s) => s.glint(1)),
  galaxyOf("die", "event", (s) => s.die()),
  galaxyOf("crumble", "impact", (s) => s.crumble()),
  galaxyOf("click", "tick", (s) => s.click()),
  galaxyOf("petal", "feedback", (s) => s.petal(true)),
  ...([
    ["divot:cup:0", "feedback"],
    ["divot:cup:1", "feedback"],
    ["divot:cup:2", "feedback"],
    ["wick:rattle", "tick"],
    ["wick:pop", "impact"],
    ["squall:hit", "impact"],
    ["squall:bonk", "feedback"],
    ["orrery:tick", "tick"],
    ["orrery:chime", "feedback"],
    ["divot:hit:putt", "feedback"],
    ["divot:hit:drive", "feedback"],
    ["divot:lamp", "tick"],
    ["divot:gate", "tick"],
  ] as [string, Category][]).map(([e, c]) => galaxyOf(e, c, (s) => s.cue(e))),
];

const vaultOf = group(
  "vault",
  () => {
    const s = new VaultAudio();
    s.wake();
    return s;
  },
  (s) => s.destroy(),
);
const VAULT: [VaultSound, Category][] = [
  ["tick", "tick"],
  ["set", "feedback"],
  ["rattle", "feedback"],
  ["bolt", "impact"],
  ["hiss", "event"],
  ["ratchet", "feedback"],
  ["swing", "event"],
  ["thud", "impact"],
  ["step", "impact"],
  ["creak", "impact"],
  ["bang", "impact"],
  ["slide", "impact"],
  ["thump", "impact"],
  ["clap", "feedback"],
  ["iris", "event"],
  ["odometer", "tick"],
  ["lamp", "feedback"],
  ["chirp", "feedback"],
  ["rung", "feedback"],
  ["hatch", "event"],
  ["whoosh", "event"],
];
const vaultEntries: Entry[] = [vaultOf("bed", "ambience", () => {}, 6), ...VAULT.map(([v, k]) => vaultOf(v, k, (s) => s.play(v, 1), v === "swing" ? 5 : undefined))];

const jugOf = group(
  "jug",
  () => {
    acquireSound();
    return null;
  },
  () => releaseSound(),
);
const jugEntries: Entry[] = [
  jugOf("clunk", "impact", () => clunk(5, 0.5, HERE)),
  jugOf("slosh", "impact", () => slosh(0.8, 0.5, HERE)),
  jugOf("glug", "impact", () => glug(0.8, 0.5, HERE)),
];

const backstageOf = group("backstage", backstage, (s) => s.close());
const backstageEntries: Entry[] = [
  backstageOf("breaker", "feedback", (s) => s.breaker(true)),
  backstageOf("tally", "feedback", (s) => s.tally()),
  backstageOf("bump", "impact", (s) => s.bump(0.6, false)),
  backstageOf("bump heavy", "impact", (s) => s.bump(0.6, true)),
  backstageOf("knock", "impact", (s) => s.knock()),
  backstageOf("latch", "feedback", (s) => s.latch()),
  backstageOf("creak", "impact", (s) => s.creak()),
  backstageOf("thud", "impact", (s) => s.thud()),
];

const collapseOf = group("collapse", collapse, (s) => s.close());
const collapseEntries: Entry[] = [
  collapseOf("clack", "feedback", (s) => s.clack()),
  collapseOf("ping", "feedback", (s) => s.ping()),
  collapseOf("thud", "impact", (s) => s.thud(0.8)),
  collapseOf("tick", "tick", (s) => s.tick()),
  collapseOf("crack", "event", (s) => s.crack()),
  collapseOf("whoosh", "event", (s) => s.whoosh()),
];

const houseOf = group(
  "neighbor house",
  () => {
    const s = createHouseSound(createWorldAudio());
    s.set(true);
    return s;
  },
  (s) => s.dispose(),
);
const AT = new Vector3(0, 0, -1);
const houseEntries: Entry[] = [
  houseOf("bed", "ambience", (s) => s.frame(0, 0), 4),
  houseOf("bed, calm", "ambience", (s) => s.frame(0, 1), 4),
  houseOf("chime, hard clap", "feedback", (s) => s.chime(1318.5, 0.07, AT), 3),
  houseOf("drip", "tick", (s) => s.drip(AT)),
  houseOf("plop", "tick", (s) => s.plop(AT, 1)),
  houseOf("tsk", "tick", (s) => s.tsk(10, AT)),
  houseOf("rattle", "tick", (s) => s.rattle(AT)),
  houseOf("shh", "feedback", (s) => s.shh(AT)),
  houseOf(
    "concert band",
    "music",
    (s) => {
      SECTIONS[3].band.filter((h) => h.t < 7.5).forEach((h) =>
        setTimeout(() => {
          if (h.voice === "chime") s.chime(NOTES[h.note], h.gain, AT);
          else if (h.voice === "drip") s.drip(AT);
          else if (h.voice === "rattle") s.rattle(AT);
          else if (h.voice === "shh") s.shh(AT);
        }, h.t * 1000),
      );
    },
    8,
  ),
];

const partyOf = group("party", () => createSynth({ get ctx() { return sharedAudio(); } }, VOLUME), (s) => s.dispose());
const music = (stage: StageId) => (s: ReturnType<typeof createSynth>) => {
  const layers = compose([band]).layers;
  const step = 60 / bpm(0) / 4;
  for (let i = 0; i < 64; i++) {
    const beat = beatAt(i, { t: 0, beat: i / 4, bar: Math.floor(i / 16), stage, progress: 0.5, level: 0, reduced: false });
    for (const l of layers) for (const n of l.play(beat) ?? []) playNote(s, n, l.gain, i * step);
  }
};
const partyEntries: Entry[] = [
  partyOf("music globe", "music", music("globe"), 6),
  partyOf("music swarm", "music", music("swarm"), 6),
  partyOf("ball knock", "impact", (s) => knock(s, 400, 8)),
  partyOf("ball kick", "feedback", (s) => ding(s, 2)),
];

const site = (id: string, category: Category, play: (ctx: AudioContext) => void, seconds?: number): Entry => ({ id, category, seconds, fire: () => void play(sharedAudio()!) });
const slice = (notes: Note[], from: number, seconds: number) => notes.filter((n) => n.t >= from && n.t < from + seconds).map((n) => ({ ...n, t: n.t - from }));
const own = (play: (out: AudioNode) => { stop: () => void }) => () => {
  const ctx = sharedAudio()!;
  const out = ctx.createGain();
  out.connect(ctx.ui);
  const playing = play(out);
  return () => {
    playing.stop();
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    setTimeout(() => out.disconnect(), 300);
  };
};
const song = (id: string, notes: () => Note[], from: number): Entry => ({
  id,
  category: "music",
  seconds: 8,
  fire: own((out) => playNotes(out, slice(notes(), from, 8))),
});
const cueSong = (id: string, cues: () => SongCue[], from: number): Entry => ({
  id,
  category: "music",
  seconds: 8,
  fire: own((out) => playCues(out, cues().filter((c) => c.t >= from && c.t < from + 8).map((c) => ({ ...c, t: c.t - from })))),
});
const softly = (): Note[] => pieceNotes(undefined, false).map((n) => ({ ...n, gain: n.gain * SOFT }));
const jukebox: Entry[] = [
  song("jukebox quiet piece for claps", pieceNotes, 16),
  { ...song("quiet piece, softly on a visit", softly, 16), category: "ambience" },
  song("jukebox low orbit", lowOrbitNotes, 21), song("jukebox comet hop", cometHopNotes, 38), song("jukebox night shift", nightShiftNotes, 20),
  cueSong("jukebox five moons", fiveMoonsCues, 40), cueSong("jukebox saucer lounge", saucerLoungeCues, 34), cueSong("jukebox out of phase", outOfPhaseCues, 22),
  cueSong("jukebox soft landing", softLandingCues, 22), cueSong("jukebox two satellites", twoSatellitesCues, 34), cueSong("jukebox tin parade", tinParadeCues, 46),
  cueSong("jukebox sprout", sproutCues, 40), cueSong("jukebox hothouse", hothouseCues, 30)];

const spots: Entry[] = [
  { id: "card.bell", category: "feedback", fire: () => void ring(0.5) },
  site("jukebox the plant", "music", () => void plantTrack(sharedAudio()!.ui), 4),
  site("jukebox spectrum", "music", (ctx) => playSpectrum(ctx.destination, Array.from({ length: 30 }, (_, c) => Array.from({ length: ROWS }, (_, r) => (r + c) % 3 === 0))), 3),
];

export const worlds: Entry[] = [
  ...moonEntries,
  ...stationEntries,
  ...deskEntries,
  ...insideEntries,
  ...lostEntries,
  ...labEntries,
  ...galaxyEntries,
  ...vaultEntries,
  ...jugEntries,
  ...backstageEntries,
  ...collapseEntries,
  ...houseEntries,
  ...partyEntries,
  ...spots,
  ...jukebox,
].map(steady);
