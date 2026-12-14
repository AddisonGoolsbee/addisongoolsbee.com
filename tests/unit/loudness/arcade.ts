import { createRoomSound } from "../../../src/worlds/arcade/room/sfx";
import { createSound as caromiteSound } from "../../../src/worlds/arcade/games/caromite/sound";
import { sounds as flinch } from "../../../src/worlds/arcade/games/flinch/sound";
import { sounds as skyfork } from "../../../src/worlds/arcade/games/skyfork/sound";
import { voice as tidewarden } from "../../../src/worlds/arcade/games/tidewarden/sound";
import { Sound as ForageSound } from "../../../src/worlds/arcade/games/forage/audio";
import { createSound as hopspireSound } from "../../../src/worlds/arcade/games/hopspire/audio";
import { createSound as juggleSound } from "../../../src/worlds/arcade/games/juggle/audio";
import { Sound as JugsSound } from "../../../src/worlds/arcade/games/jugs/audio";
import { AudioEngine } from "../../../src/vendor/pulsegrid/audio";
import { renderSong, SONGS } from "../../../src/vendor/pulsegrid/songs";
import type { Category, Entry } from "./kit";

const lazy = <T>(make: () => T) => {
  let v: T | undefined;
  return () => (v ??= make());
};

const room = lazy(createRoomSound);
const forage = lazy(() => {
  const s = new ForageSound();
  s.start();
  return s;
});

const own =
  <T>(make: () => T, close: (s: T) => void) =>
  (use: (s: T) => void | (() => void)) =>
  () => {
    const s = make();
    const stop = use(s);
    return () => {
      if (stop) stop();
      close(s);
    };
  };

const caromite = own(
  () => {
    const s = caromiteSound();
    s.unlock();
    return s;
  },
  (s) => s.dispose(),
);
const hopspire = own(hopspireSound, (s) => s.dispose());
const juggle = own(
  () => {
    const s = juggleSound();
    s.unlock();
    return s;
  },
  (s) => s.dispose(),
);
const jugs = own(
  () => {
    const s = new JugsSound();
    s.unlock();
    return s;
  },
  (s) => s.close(),
);
const pulse = own(
  () => new AudioEngine(),
  (s) => s.close(),
);

const seeded = (fire: () => void | (() => void)) => () => {
  const real = Math.random;
  let s = 7;
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  try {
    return fire();
  } finally {
    Math.random = real;
  }
};

const e = (id: string, category: Category, fire: () => void | (() => void), seconds?: number): Entry => ({ id, category, fire: seeded(fire), seconds });
const carom = (ev: object) => caromite((s) => s.play([ev as never]));
const tide = (ev: object) => () => tidewarden(ev as never);

export const arcade: Entry[] = [
  e("room.tick", "tick", () => room().tick()),
  e("room.coin", "feedback", () => room().coin()),
  e("room.chime", "feedback", () => room().chime()),
  e("room.clack", "tick", () => room().clack()),
  e("room.clink", "feedback", () => room().clink()),
  e("room.thunk", "impact", () => room().thunk()),
  e("room.whirr", "feedback", () => room().whirr(1)),
  e("room.buzz", "feedback", () => room().buzz()),
  e("room.whoosh", "feedback", () => room().whoosh(true)),

  e("caromite.fire", "impact", carom({ type: "fire", rocket: false, player: true })),
  e("caromite.rocket", "impact", carom({ type: "fire", rocket: true, player: true })),
  e("caromite.bounce", "tick", carom({ type: "bounce" })),
  e("caromite.clash", "feedback", carom({ type: "clash" })),
  e("caromite.break", "impact", carom({ type: "break" })),
  e("caromite.boom", "event", carom({ type: "boom" })),
  e("caromite.pop", "impact", carom({ type: "pop", player: false })),
  e("caromite.mine", "feedback", carom({ type: "mine" })),
  e("caromite.clear", "event", carom({ type: "clear" })),
  e("caromite.dead", "event", carom({ type: "dead" })),
  e("caromite.start", "event", caromite((s) => s.start(1))),

  e("flinch.beat", "music", () => flinch.heartbeat(0.5)),
  e("flinch.flare", "feedback", () => flinch.flare(false)),
  e("flinch.flare red", "feedback", () => flinch.flare(true)),
  e("flinch.decoy crow", "feedback", () => flinch.decoy("crow")),
  e("flinch.decoy twitch", "feedback", () => flinch.decoy("twitch")),
  e("flinch.decoy chime", "feedback", () => flinch.decoy("chime")),
  e("flinch.bang", "impact", () => flinch.bang(1)),
  e("flinch.win", "feedback", () => flinch.win(2)),
  e("flinch.hit", "impact", () => flinch.hit()),
  e("flinch.life", "feedback", () => flinch.life()),
  e("flinch.stage", "event", () => flinch.stage()),
  e("flinch.over", "event", () => flinch.over()),

  e("skyfork.crackle", "tick", () => skyfork.crackle()),
  e("skyfork.strike", "impact", () => skyfork.strike(0.5)),
  e("skyfork.stun", "feedback", () => skyfork.stun(false)),
  e("skyfork.stun mine", "feedback", () => skyfork.stun(true)),
  e("skyfork.spark", "feedback", () => skyfork.spark(true, 2, false)),
  e("skyfork.spark rival", "feedback", () => skyfork.spark(false, 2, true)),
  e("skyfork.charge", "feedback", () => skyfork.charge()),
  e("skyfork.jump", "feedback", () => skyfork.jump()),
  e("skyfork.hop", "feedback", () => skyfork.hop()),
  e("skyfork.lantern", "feedback", () => skyfork.lantern()),
  e("skyfork.lanternPick", "feedback", () => skyfork.lanternPick(true)),
  e("skyfork.lanternPick rival", "feedback", () => skyfork.lanternPick(false)),
  e("skyfork.dash", "feedback", () => skyfork.dash()),
  e("skyfork.gust", "impact", () => skyfork.gust()),
  e("skyfork.ball", "impact", () => skyfork.ball()),
  e("skyfork.hail", "impact", () => skyfork.hail()),
  e("skyfork.rod", "feedback", () => skyfork.rod()),
  e("skyfork.storm", "event", () => skyfork.storm()),
  e("skyfork.win", "event", () => skyfork.win()),
  e("skyfork.lose", "event", () => skyfork.lose()),

  e("tidewarden.shot", "tick", tide({ kind: "shot" })),
  e("tidewarden.hurt", "feedback", tide({ kind: "hurt" })),
  e("tidewarden.kill", "impact", tide({ kind: "kill", foe: "skiff", mult: 2 })),
  e("tidewarden.kill warden", "event", tide({ kind: "kill", foe: "warden", mult: 2 })),
  e("tidewarden.hit", "impact", tide({ kind: "hit" })),
  e("tidewarden.pickup", "feedback", tide({ kind: "pickup", drop: "power" })),
  e("tidewarden.drop", "feedback", tide({ kind: "drop" })),
  e("tidewarden.fade", "tick", tide({ kind: "fade" })),
  e("tidewarden.bomb", "impact", tide({ kind: "bomb" })),
  e("tidewarden.volley", "tick", tide({ kind: "volley" })),
  e("tidewarden.mine", "feedback", tide({ kind: "mine" })),
  e("tidewarden.boom", "impact", tide({ kind: "boom" })),
  e("tidewarden.phase", "event", tide({ kind: "phase", phase: 1 })),
  e("tidewarden.combo", "feedback", tide({ kind: "combo", mult: 3 })),
  e("tidewarden.shard", "tick", tide({ kind: "shard", mult: 2 })),
  e("tidewarden.beacon", "feedback", tide({ kind: "beacon" })),
  e("tidewarden.lit", "event", tide({ kind: "lit" })),
  e("tidewarden.dim", "feedback", tide({ kind: "dim" })),
  e("tidewarden.formation", "feedback", tide({ kind: "formation" })),
  e("tidewarden.chip", "tick", tide({ kind: "chip" })),
  e("tidewarden.over", "event", tide({ kind: "over" })),

  e("forage.step", "tick", () => forage().step()),
  e("forage.pluck", "feedback", () => forage().pluck()),
  e("forage.squish", "impact", () => forage().squish()),
  e("forage.turn", "tick", () => forage().turn()),
  e("forage.pop", "feedback", () => forage().pop()),
  e("forage.open", "feedback", () => forage().open()),
  e("forage.lantern", "feedback", () => forage().lantern()),
  e("forage.deadly", "event", () => forage().deadly()),
  e("forage.chime", "feedback", () => forage().chime()),
  e("forage.birds", "music", () => forage().ambience(99, 1)),
  e("forage.night", "music", () => forage().ambience(99, 0)),

  e("hopspire.hop", "feedback", hopspire((s) => s.hop(6, "rock", false))),
  e("hopspire.hop charged", "feedback", hopspire((s) => s.hop(6, "rock", true))),
  e("hopspire.hop ice", "feedback", hopspire((s) => s.hop(6, "ice", false))),
  e("hopspire.hop drum", "impact", hopspire((s) => s.hop(6, "drum", false))),
  e("hopspire.plant", "tick", hopspire((s) => s.plant(6, "rock"))),
  e("hopspire.plant ice", "tick", hopspire((s) => s.plant(6, "ice"))),
  e("hopspire.bonk", "impact", hopspire((s) => s.bonk(6, "rock"))),
  e("hopspire.slip", "feedback", hopspire((s) => s.slip())),
  e(
    "hopspire.charge",
    "feedback",
    hopspire((s) => {
      s.charge(0.6);
      return () => s.charge(null);
    }),
  ),
  e(
    "hopspire.fall",
    "music",
    hopspire((s) => {
      s.fall(22);
      return () => s.fall(0);
    }),
    4,
  ),
  e("hopspire.thud", "impact", hopspire((s) => s.thud(20))),
  e("hopspire.bell", "event", hopspire((s) => s.bell()), 4),
  e("hopspire.camp", "event", hopspire((s) => s.camp())),
  e("hopspire.catch", "feedback", hopspire((s) => s.catch())),
  e("hopspire.spark", "feedback", hopspire((s) => s.spark())),

  e("juggle.caught", "feedback", juggle((s) => s.caught(3, false))),
  e("juggle.caught perfect", "feedback", juggle((s) => s.caught(3, true))),
  e("juggle.whiff", "tick", juggle((s) => s.whiff())),
  e("juggle.added", "feedback", juggle((s) => s.added())),
  e("juggle.dropped", "feedback", juggle((s) => s.dropped())),
  e("juggle.bounce", "tick", juggle((s) => s.bounce(3))),

  e("jugs.thunk", "impact", jugs((s) => void setTimeout(() => s.thunk(10, 0.5, false), 100))),
  e("jugs.thunk hard", "impact", jugs((s) => void setTimeout(() => s.thunk(10, 0.5, true), 100))),
  e("jugs.pop", "feedback", jugs((s) => s.pop())),
  e("jugs.glug", "tick", jugs((s) => s.glug())),
  e("jugs.gust", "impact", jugs((s) => s.gust(2, 0.7)), 3),
  e("jugs.chime", "feedback", jugs((s) => s.chime())),

  e("backbeat.hit", "feedback", pulse((p) => p.hitSfx(1))),
  e("backbeat.miss", "feedback", pulse((p) => p.missSfx())),
  e("backbeat.tick", "tick", pulse((p) => p.tick(p.now + 0.001))),
  e("backbeat.select", "tick", pulse((p) => void p.pluck(p.now + 0.001, 69, 0.15, 0.094, p.sfxBus))),
  ...SONGS.map((song) =>
    e(
      `backbeat.song ${song.id}`,
      "music",
      pulse((p) => p.playTimeline(renderSong(song).events, p.now - 16, 16)),
      6,
    ),
  ),
];
