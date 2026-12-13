import type { ArcadeMount } from "../../types";
import { Sound } from "./audio";
import { Critic, FEET } from "./critic";
import { Effects } from "./effects";
import { JUG, JUG_COM, PLINTH, rotate, UNITS_PER_CM } from "./geometry";
import { Held } from "./held";
import { Hud } from "./hud";
import { bindInput, TURN } from "./input";
import { beatsMasterpiece, clearDraft, readDraft, readMasterpiece, writeDraft, writeMasterpiece, type Draft, type KeptJug, type Masterpiece } from "./keep";
import { FILL, FLOOR_Y, World, type Jug } from "./physics";
import { CEILING_CM, placard } from "./placard";
import { dealJugs, forecastFor, gustProfile, windForce, type Forecast, type Upcoming } from "./queue";
import { artworkFrame, Scene, type Artwork, type Camera, type JugLook } from "./render";
import { seeded } from "./rng";
import { isSettled, scorePiece, type Sample } from "./score";
import { localWater } from "./slosh";
import { analyze, overhangOf, standingSet, type Features } from "./structure";

type Phase = "aim" | "settle" | "gust" | "judge" | "result";

const STEP = 1 / 60;
const GUST_SECONDS = 3;
const AIM_TOP = -330;
const FRAME_STEP = 200;
const BANNERS: Partial<Record<Phase, string>> = {
  settle: "Settle check",
  gust: "Here comes the wind",
  judge: "The critic approaches",
};

const mount: ArcadeMount = (root, host) => {
  const reduced = host.reducedMotion;
  const wrap = document.createElement("div");
  wrap.className = "absolute inset-0 overflow-hidden select-none";
  wrap.dataset.testid = "jugs";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 w-full h-full touch-none";
  canvas.dataset.testid = "jugs-canvas";
  canvas.setAttribute("aria-label", "Gallery plinth. Drop water jugs to build a sculpture.");
  const hud = new Hud();
  const vignette = document.createElement("div");
  vignette.className = "absolute inset-0 pointer-events-none";
  vignette.style.background = "radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(5,7,15,0.4))";
  wrap.append(canvas, vignette, hud.el);
  root.append(wrap);

  const scene = new Scene(canvas);
  const world = new World();
  const effects = new Effects(reduced ? 0.4 : 1);
  const sound = new Sound();
  const critic = new Critic();
  const listen = new AbortController();
  const signal = listen.signal;

  let w = 1;
  let h = 1;
  let wide = true;
  const camera: Camera = { scale: 1, x: 0, y: 0, shakeX: 0, shakeY: 0 };
  let shake = 0;
  let phase: Phase = "aim";
  let phaseTime = 0;
  let piece = 0;
  let queue: Upcoming[] = [];
  let forecast: Forecast = { dir: 1, strength: 3 };
  let held: Held | undefined;
  let aimX = 0;
  let rotTarget = 0;
  let nextIn = 0;
  let placed = 0;
  let features: Features = analyze([], [], PLINTH);
  let upright = new Set<number>();
  let frameTop = AIM_TOP;
  let pointer: number | undefined;
  let cardLeft = 0;
  let shown = 0;
  let before = 0;
  let samples: Sample[][] = [];
  let slowmo = 0;
  let slowmoUsed = false;
  let recentStanding: number[] = [];
  let wind = 0;
  let time = 0;
  let light = reduced ? 1 : 0;
  let rise = reduced ? 1 : 0;
  let riseV = 0;
  let glug = 0;
  let firstDrop = true;
  let stepCount = 0;
  let intro = 2.6;
  let pierced = false;
  let snapped = false;
  let viewing = false;
  let masterpiece = readMasterpiece(localStorage);
  let artwork = masterpiece && artworkOf(masterpiece);
  let artworkKey = "";
  const keys = new Set<string>();

  const setPhase = (next: Phase) => {
    phase = next;
    phaseTime = 0;
    samples = [];
    wrap.dataset.phase = next;
    hud.say(BANNERS[next] ?? null);
    hud.showPlay(next !== "result");
    if (next === "judge") {
      const to = clearSpot(wide ? -160 : 165);
      const edge = w / 2 / camera.scale + 90;
      critic.arrive(reduced ? to : to < 0 ? camera.x - edge : camera.x + edge, to);
    }
    controls();
  };

  const controls = () => {
    hud.exhibit.disabled = phase !== "aim" || placed === 0;
    hud.rotate.disabled = phase !== "aim";
    hud.restart.disabled = phase !== "aim" || placed === 0;
  };

  const holdY = () => {
    const touching = new Set(world.contacts().flatMap((c) => [c.a, c.b]));
    return Math.min(-110, topOf(world.jugs.filter((j) => touching.has(j.id) && j.body.speed < RESTING_SPEED)) - 82);
  };
  const topOfAll = () => topOf(world.jugs);

  const reframe = () => {
    while (holdY() - 200 < frameTop) frameTop -= FRAME_STEP;
  };

  const spawnHeld = () => {
    const item = queue[0];
    if (!item) {
      held = undefined;
      return;
    }
    reframe();
    held = new Held(item, aimX, holdY() - 320, rotTarget, reduced ? 1 : 0.42);
  };

  const newPiece = (draft?: Draft, again = true) => {
    world.clear();
    effects.clear();
    const rand = seeded(Date.now() ^ (piece * 7919));
    piece = draft ? draft.piece : again ? piece + 1 : piece;
    frameTop = AIM_TOP;
    queue = draft ? draft.queue : dealJugs(rand);
    forecast = draft ? draft.forecast : forecastFor(rand);
    placed = draft ? draft.placed : 0;
    if (placed > 0) {
      firstDrop = false;
    }
    for (const k of draft?.jugs ?? []) {
      const jug = world.add(k.kind, k.gilded, { x: k.x, y: k.y }, k.angle, { x: 0, y: 0 }, 0);
      world.setFill(jug, k.fill);
      jug.capped = k.capped;
    }
    aimX = 0;
    rotTarget = 0;
    wrap.dataset.turns = "0";
    slowmoUsed = false;
    slowmo = 0;
    pierced = false;
    features = analyze([], [], PLINTH);
    upright = new Set();
    hud.hideCard();
    critic.leave();
    hud.setPiece(piece, forecast);
    hud.setHeight(0);
    hud.setOverhang(0);
    setPhase("aim");
    wrap.dataset.placed = String(placed);
    wrap.dataset.score = "";
    spawnHeld();
    hud.setQueue(queue, true);
    controls();
  };

  const keepDraft = () => {
    if (phase !== "aim" || placed === 0) return;
    writeDraft(sessionStorage, { v: 1, piece, queue, forecast, placed, jugs: world.jugs.map(kept) });
  };

  const showBest = () => {
    if (phase !== "aim" || !masterpiece) return;
    viewing = true;
    hud.showPlay(false);
    hud.showCard({
      kicker: `Your best · Piece No. ${masterpiece.piece}`,
      placard: masterpiece.placard,
      year: masterpiece.year,
      lines: masterpiece.lines,
      total: masterpiece.score,
      note: `${(masterpiece.heightCm / 100).toFixed(2)} m when the critic saw it`,
      record: false,
      animate: false,
      actions: [hud.close],
    });
  };

  const closeBest = () => {
    if (!viewing) return;
    viewing = false;
    hud.hideCard();
    hud.showPlay(true);
  };

  const framed = () => {
    const target = cameraTarget();
    return Math.abs(camera.scale - target.scale) < target.scale * 0.01 && Math.abs(camera.y - target.y) < 3;
  };

  const canDrop = () => phase === "aim" && !viewing && !!held && held.release === undefined && held.ready <= 0 && framed();
  const letting = () => held?.release !== undefined;

  const drop = () => {
    if (!canDrop() || !held) return;
    held.release = aimX;
  };

  const release = (h0: Held) => {
    const jug = world.add(
      h0.item.kind,
      h0.item.gilded,
      { x: h0.x, y: h0.y },
      h0.angle,
      { x: clamp(h0.vx / 60, 7), y: clamp(h0.vy / 60, 7) },
      clamp((h0.spin + h0.leanRate) / 60, 0.12),
    );
    jug.slosh = { ...h0.slosh };
    wrap.dataset.dropped = String(Math.round(h0.x));
    queue.shift();
    placed++;
    wrap.dataset.placed = String(placed);
    controls();
    held = undefined;
    nextIn = queue.length ? 0.32 : 1.7;
    hud.setQueue(queue, false);
    if (firstDrop) {
      firstDrop = false;
    }
  };

  const exhibit = () => {
    if (phase !== "aim" || viewing || placed === 0 || letting()) return;
    clearDraft(sessionStorage);
    held = undefined;
    shown = features.standing;
    world.wake();
    setPhase("settle");
  };

  const finish = () => {
    const after = features.standing;
    const scored = scorePiece(features, before, after, placed);
    const card = placard({ features, placed, before: Math.max(shown, before), after }, seeded(scored.total + piece * 31), piece);
    const best = host.best();
    const year = new Date().getFullYear();
    if (beatsMasterpiece(localStorage, scored.total, best)) {
      const jugs = world.jugs.filter((j) => Math.abs(j.body.position.x) < 420).map(kept);
      masterpiece = {
        v: 1,
        score: scored.total,
        piece,
        year,
        placard: card,
        lines: scored.lines,
        heightCm: features.heightCm,
        jugs,
        image: snapshot(jugs),
      };
      writeMasterpiece(localStorage, masterpiece);
      artwork = artworkOf(masterpiece);
    }
    host.submit(Math.max(0, scored.total));
    wrap.dataset.score = String(scored.total);
    wrap.dataset.mood = card.mood;
    setPhase("result");
    const record = scored.total > best && scored.total > 0;
    hud.showCard({
      kicker: `Gallery 5 · Piece No. ${piece}`,
      placard: card,
      year,
      lines: scored.lines,
      total: scored.total,
      note: record ? "A new personal best" : `Best ${best.toLocaleString("en-US")}`,
      record,
      animate: !reduced,
      actions: [hud.again, hud.leave],
    });
    cardLeft = hud.cardLeft();
    sound.chime();
  };

  const turn = (dir: number) => {
    if (phase !== "aim" || letting()) return;
    rotTarget += dir * TURN;
    wrap.dataset.turns = String(Math.round(rotTarget / TURN));
  };

  const restart = () => {
    if (phase !== "aim" || viewing || placed === 0) return;
    clearDraft(sessionStorage);
    newPiece(undefined, false);
  };

  const toggleMute = () => {
    sound.setMuted(!sound.muted);
    hud.setMuted(sound.muted);
  };

  const announce = (text: string, seconds: number) => {
    hud.say(text);
    intro = seconds;
  };

  world.onImpact = ({ jug, other, speed, at }) => {
    if (speed < 1.5) return;
    sound.thunk(speed, jug.fill, typeof other !== "number");
    jug.slosh.rate += (Math.random() - 0.5) * speed * 0.6;
    if (typeof other !== "number" && speed > 4) effects.dust(at, Math.min(10, speed), Math.min(2, speed / 8));
    if (!reduced && speed > 6) shake = Math.min(14, Math.max(shake, speed * 0.7));
    if (other === "floor" && jug.capped && jug.fill > 0.2 && speed > 10.5) popCap(jug);
  };

  const popCap = (jug: Jug) => {
    jug.capped = false;
    const b = jug.body;
    const tip = rotate({ x: -jug.offset.x, y: JUG.capTop + 4 - jug.offset.y }, b.angle);
    const up = rotate({ x: 0, y: -1 }, b.angle);
    effects.popCap({ x: b.position.x + tip.x, y: b.position.y + tip.y }, { x: up.x * 320 + b.velocity.x * 30, y: up.y * 320 - 260 }, jug.gilded);
    sound.pop();
  };

  const drain = (jug: Jug, dt: number) => {
    if (jug.capped || jug.fill <= 0) return;
    const b = jug.body;
    const mouth = { x: 0, y: JUG.capBottom };
    const depth = mouth.y * jug.water.down.y - jug.water.level;
    if (depth < 0) return;
    world.setFill(jug, jug.fill - dt * (0.16 + Math.min(0.3, depth / 140)));
    const local = rotate({ x: mouth.x - jug.offset.x, y: mouth.y - jug.offset.y }, b.angle);
    const out = rotate({ x: 0, y: -1 }, b.angle);
    const speed = 160 + Math.min(220, depth * 4);
    effects.splash(
      { x: b.position.x + local.x, y: b.position.y + local.y },
      { x: out.x + b.velocity.x * 0.02, y: out.y },
      reduced ? 1 : 2,
      speed,
    );
    glug -= dt;
    if (glug <= 0) {
      glug = 0.16 + Math.random() * 0.1;
      sound.glug();
    }
  };

  const cameraTarget = () => {
    const span = wide ? 480 : 420;
    const bottom = FLOOR_Y + 70;
    if (phase === "result" && wide) {
      const top = Math.min(AIM_TOP, topOfAll() - 160);
      const room = cardLeft - 2 * MARGIN;
      const scale = Math.min(room / (GALLERY.right - GALLERY.left), h / (bottom - top), 3);
      const inset = MARGIN + (room - (GALLERY.right - GALLERY.left) * scale) / 2;
      return { scale, x: GALLERY.left + (w / 2 - inset) / scale, y: bottom - h / 2 / scale };
    }
    if (phase === "result") {
      const top = Math.min(AIM_TOP, topOfAll() - 160);
      const scale = Math.min(w / span, (h * 0.42) / (FLOOR_Y + 20 - top), 3);
      return { scale, x: 0, y: FLOOR_Y + 20 - (h * 0.42) / scale + h / 2 / scale };
    }
    if (wide) {
      const scale = Math.min(w / span, h / (bottom - frameTop), 3);
      return { scale, x: 0, y: bottom - h / 2 / scale };
    }
    const above = hud.insets.top + 8;
    const below = hud.insets.bottom + 16;
    const scale = Math.min(w / span, (h - above - below) / (FLOOR_Y - frameTop), 3);
    return { scale, x: 0, y: FLOOR_Y - (h / 2 - below) / scale };
  };

  const ground = (x: number) => {
    let lift = 0;
    for (const j of world.jugs) {
      const bb = j.body.bounds;
      if (bb.max.y > FLOOR_Y - 12 && bb.max.x > x - FEET && bb.min.x < x + FEET) lift = Math.max(lift, FLOOR_Y - bb.min.y);
    }
    return lift;
  };

  const clearSpot = (to: number) => {
    const out = Math.sign(to);
    for (let x = to; Math.abs(x - to) <= 240; x += out * 8) if (ground(x) === 0) return x;
    return to;
  };

  const surfaceBelow = (x: number, from: number) => {
    let to = x > PLINTH.left && x < PLINTH.right ? PLINTH.top : FLOOR_Y;
    for (const j of world.jugs) {
      const bb = j.body.bounds;
      if (x > bb.min.x && x < bb.max.x && bb.min.y > from) to = Math.min(to, bb.min.y);
    }
    return to;
  };

  const tick = (dt: number) => {
    time += dt;
    phaseTime += dt;
    stepCount++;
    if (intro > 0) {
      intro -= dt;
      if (intro <= 0) hud.say(BANNERS[phase] ?? null);
    }
    if (light < 1) light = Math.min(1, light + dt * 1.6);
    if (rise < 1 || riseV !== 0) {
      riseV += (170 * (1 - rise) - 15 * riseV) * dt;
      rise += riseV * dt;
      if (Math.abs(1 - rise) < 0.001 && Math.abs(riseV) < 0.01) {
        rise = 1;
        riseV = 0;
      }
    }
    const dir = (keys.has("ArrowRight") || keys.has("d") ? 1 : 0) - (keys.has("ArrowLeft") || keys.has("a") ? 1 : 0);
    const reach = w / 2 / camera.scale - 40;
    if (dir) pointer = undefined;
    if (pointer !== undefined) aimX = scene.toWorld(camera, pointer, 0).x;
    if (dir) aimX += dir * 320 * dt;
    aimX = Math.max(-reach, Math.min(reach, aimX));
    if (phase === "aim") {
      reframe();
      if (!held && queue.length) {
        nextIn -= dt;
        if (nextIn <= 0) {
          spawnHeld();
          hud.setQueue(queue, true);
        }
      }
      if (!held && !queue.length) {
        nextIn -= dt;
        if (nextIn <= 0) exhibit();
      }
      held?.step(dt, aimX, holdY(), rotTarget);
      if (held?.steady) release(held);
    }
    const scale = slowmo > 0 ? 0.35 : 1;
    slowmo = Math.max(0, slowmo - dt);
    wind = phase === "gust" ? forecast.dir * windForce(forecast.strength) * gustProfile(phaseTime / GUST_SECONDS) : 0;
    if (wind !== 0 && stepCount % 20 === 0) world.wake();
    world.step(wind, scale);
    effects.update(dt * scale);
    critic.update(dt, phase === "result", ground);
    for (const j of [...world.jugs]) {
      drain(j, dt * scale);
      if (Math.abs(j.body.position.x) > 3000) world.remove(j);
    }
    if (stepCount % 6 === 0) {
      features = analyze(world.poses(), world.contacts(), PLINTH);
      upright = standingSet(world.poses(), world.contacts(), PLINTH);
      hud.setHeight(features.heightCm);
      const overhang = features.overhangs.reduce((a, o) => a + o.cm, 0);
      hud.setOverhang(overhang);
      wrap.dataset.overhang = String(overhang);
      if (!pierced && features.heightCm >= CEILING_CM) {
        pierced = true;
        announce("Through the ceiling!", 2.4);
      }
      wrap.dataset.standing = String(features.standing);
      wrap.dataset.height = String(features.heightCm);
      if (phase === "gust" || phase === "judge") {
        recentStanding.push(features.standing);
        if (recentStanding.length > 7) recentStanding.shift();
        if (!reduced && !slowmoUsed && Math.max(...recentStanding) - features.standing >= 2) {
          slowmo = 1.1;
          slowmoUsed = true;
        }
      } else recentStanding = [];
    }
    if (phase === "settle" || phase === "judge") {
      samples.push(
        world.jugs.filter((j) => !j.floored).map((j) => ({ id: j.id, x: j.body.position.x, y: j.body.position.y, angle: j.body.angle })),
      );
      if (samples.length > 30) samples.shift();
      const done = (phaseTime > 1.2 && isSettled(samples) && (phase === "settle" || critic.standing)) || phaseTime > 4;
      if (done && phase === "settle") {
        before = analyze(world.poses(), world.contacts(), PLINTH).standing;
        world.wake();
        setPhase("gust");
        sound.gust(GUST_SECONDS, windForce(forecast.strength));
      } else if (done) {
        features = analyze(world.poses(), world.contacts(), PLINTH);
        finish();
      }
    }
    if (phase === "gust" && phaseTime >= GUST_SECONDS) setPhase("judge");
    const target = cameraTarget();
    const ease = 1 - Math.exp(-dt * (reduced ? 12 : 3.5));
    camera.scale += (target.scale - camera.scale) * ease;
    camera.x += (target.x - camera.x) * ease;
    camera.y += (target.y - camera.y) * ease;
    shake *= Math.exp(-dt * 9);
    camera.shakeX = (Math.random() - 0.5) * shake;
    camera.shakeY = (Math.random() - 0.5) * shake;
    wrap.dataset.ready = canDrop() ? "1" : "0";
    const aim = held ? String(Math.round(held.x)) : "";
    if (wrap.dataset.aim !== aim) wrap.dataset.aim = aim;
    if (stepCount % 60 === 0) keepDraft();
  };

  const look = (j: Jug): JugLook => ({
    x: j.body.position.x,
    y: j.body.position.y,
    angle: j.body.angle,
    offset: j.offset,
    fill: j.fill,
    water: j.water,
    wave: j.wave,
    gilded: j.gilded,
    capped: j.capped,
  });

  const render = () => {
    const heldLook = held && {
      x: held.x,
      y: held.y,
      angle: held.angle,
      offset: JUG_COM,
      fill: FILL[held.item.kind],
      water: held.water,
      wave: held.wave,
      gilded: held.item.gilded,
      capped: true,
      rope: -held.vx * 0.12,
    };
    const bottomY = held ? held.y + JUG.bottom - JUG_COM.y : 0;
    const guide = held ? { x: held.x, from: bottomY + 6, to: surfaceBelow(held.x, bottomY) } : undefined;
    const art: Artwork | undefined = artwork && { ...artwork, wide };
    placeArtwork(art);
    scene.draw({
      camera,
      jugs: world.jugs.filter((j) => upright.has(j.id)).map(look),
      rubble: world.jugs.filter((j) => !upright.has(j.id)).map(look),
      held: heldLook,
      guide,
      overhangs: features.overhangs,
      preview: held && guide && phase === "aim" && guide.to < FLOOR_Y ? overhangOf(held.x, held.y, PLINTH) : undefined,
      artwork: art,
      wind,
      t: time,
      effects,
      critic: critic.look(),
      top: features.heightCm > 0 ? { y: PLINTH.top - features.heightCm * UNITS_PER_CM, cm: features.heightCm } : undefined,
      light: reduced ? 1 : light < 1 ? light * (0.75 + 0.25 * Math.sin(time * 60)) : 1,
      rise,
    });
  };

  const placeArtwork = (art: Artwork | undefined) => {
    const box = artworkFrame(wide);
    const rect =
      art && phase === "aim" && !viewing
        ? {
            x: Math.round((box.x - box.w / 2 - camera.x) * camera.scale + w / 2),
            y: Math.round((box.y - box.h / 2 - camera.y) * camera.scale + h / 2),
            w: Math.round(box.w * camera.scale),
            h: Math.round((box.h + 40) * camera.scale),
          }
        : undefined;
    const key = rect ? `${rect.x},${rect.y},${rect.w},${rect.h}` : "";
    if (key === artworkKey) return;
    artworkKey = key;
    hud.placeArtwork(rect, art?.title ?? "");
  };

  let raf = 0;
  let last = 0;
  let acc = 0;
  const frame = (now: number) => {
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    let steps = 0;
    while (acc >= STEP && steps < 4) {
      tick(STEP);
      acc -= STEP;
      steps++;
    }
    if (steps === 4) acc = 0;
    render();
    raf = requestAnimationFrame(frame);
  };
  const start = () => {
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    w = Math.max(1, root.clientWidth);
    h = Math.max(1, root.clientHeight);
    wide = w >= 720;
    scene.resize(w, h, Math.min(2, window.devicePixelRatio || 1));
    hud.layout(wide, w, h);
    cardLeft = hud.cardLeft();
    if (!snapped) Object.assign(camera, cameraTarget());
    snapped = true;
    wrap.dataset.size = `${w}x${h}`;
    render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(root);

  bindInput(canvas, hud, keys, signal, {
    aim: (sx, sy) => {
      pointer = sx;
      aimX = scene.toWorld(camera, sx, sy).x;
    },
    drop,
    turn,
    exhibit,
    restart,
    mute: toggleMute,
    again: () => newPiece(),
    press: () => {
      if (!viewing) return false;
      closeBest();
      return true;
    },
    leave: () => host.exit(),
    unlock: () => sound.unlock(),
    judged: () => phase === "result",
    viewing: () => viewing,
    visible: (shown) => {
      if (shown) {
        sound.resume();
        start();
      } else {
        cancelAnimationFrame(raf);
        sound.suspend();
      }
    },
  });

  hud.artwork.addEventListener("click", showBest, { signal });
  hud.close.addEventListener("click", closeBest, { signal });
  window.addEventListener("pagehide", keepDraft, { signal });

  const draft = readDraft(sessionStorage);
  newPiece(draft);
  resize();
  start();

  return () => {
    cancelAnimationFrame(raf);
    listen.abort();
    observer.disconnect();
    sound.close();
    world.dispose();
    hud.dispose();
    wrap.remove();
  };
};

const kept = (j: Jug): KeptJug => ({
  kind: j.kind,
  gilded: j.gilded,
  capped: j.capped,
  fill: j.fill,
  x: j.body.position.x,
  y: j.body.position.y,
  angle: j.body.angle,
});

const looksOf = (jugs: KeptJug[]): JugLook[] =>
  jugs.map((k) => ({
    x: k.x,
    y: k.y,
    angle: k.angle,
    offset: JUG_COM,
    fill: k.fill,
    water: localWater(k.fill, 0, k.angle),
    wave: 0,
    gilded: k.gilded,
    capped: k.capped,
  }));

function snapshot(jugs: KeptJug[]) {
  const canvas = document.createElement("canvas");
  const scene = new Scene(canvas);
  scene.resize(320, 240, 1);
  scene.snapshot(looksOf(jugs));
  return canvas.toDataURL("image/jpeg", 0.82);
}

const artworkOf = (m: Masterpiece): Omit<Artwork, "wide"> => ({
  title: m.placard.title,
  score: m.score,
  jugs: looksOf(m.jugs),
});

const MARGIN = 24;
const RESTING_SPEED = 1.5;
const GALLERY = { left: -430, right: artworkFrame(true).x + artworkFrame(true).w / 2 + 16 };

const topOf = (jugs: Jug[]) => jugs.reduce((top, j) => Math.min(top, j.body.bounds.min.y), PLINTH.top);

const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));

export default mount;
