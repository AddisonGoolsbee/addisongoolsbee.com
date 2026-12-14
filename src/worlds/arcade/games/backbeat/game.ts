import { sfx } from "../../../../engine/sound";
import { heard } from "../../../../features/jukebox/songs";
import { palette } from "../../../../palette";
import { buildChart, HARD, NORMAL, type Judge } from "../../../../vendor/pulsegrid/chart";
import { renderSong, SONGS } from "../../../../vendor/pulsegrid/songs";
import type { ArcadeMount } from "../../types";
import { cabinet, type Cabinet, type Press } from "../hew/kit/cabinet";
import { card, darken, gem, lighten, poly, rounded, Shake, Shards, sky, Spring, text, type Ctx } from "../hew/kit/paint";
import { LIFE_MAX, Run } from "./run";
import { INTERVAL, Sync, TOTAL, WARMUP } from "./sync";

const LANES = [palette.lagoon, palette.gold, palette.berry, palette.plum];
const KEYS: Record<string, string> = {
  KeyD: "lane0",
  KeyF: "lane1",
  KeyJ: "lane2",
  KeyK: "lane3",
  ArrowLeft: "lane0",
  ArrowDown: "lane1",
  ArrowUp: "lane2",
  ArrowRight: "lane3",
  Space: "go",
  Enter: "go",
};
const OFFSET = "arcade:backbeat:offset";
const songBest = (id: string) => `arcade:backbeat:song:${id}`;
const APPROACH = 1.5;
const DEPTH = 4.2;
const JUDGE_COLOR: Record<Judge["id"], string> = { PERFECT: palette.gold, GREAT: palette.lagoon, GOOD: palette.seafoam, MISS: palette.berry };
const JUDGE_WORD: Record<Judge["id"], string> = { PERFECT: "Perfect", GREAT: "Great", GOOD: "Good", MISS: "Miss" };
const CAPS = [["D", "←"], ["F", "↓"], ["J", "↑"], ["K", "→"]];

const TRACKS = [
  { song: SONGS[0], diff: NORMAL, level: "Normal" },
  { song: SONGS[2], diff: NORMAL, level: "Normal" },
  { song: SONGS[1], diff: NORMAL, level: "Normal" },
  { song: SONGS[3], diff: HARD, level: "Hard" },
].map((t) => {
  const rendered = renderSong(t.song);
  return { ...t, rendered, chart: buildChart(rendered, t.diff) };
});

type Phase = "menu" | "play" | "result" | "sync";

const mount: ArcadeMount = (root, host) =>
  cabinet(
    root,
    host,
    {
      id: "backbeat",
      label: "A four lane rhythm highway",
      keys: KEYS,
      tap: (x, _y, c) => `lane${Math.min(3, Math.max(0, Math.floor((x / c.w) * 4)))}`,
    },
    (c: Cabinet) => {
      let phase: Phase = "menu";
      let sel = 0;
      let offset = Number(localStorage.getItem(OFFSET)) || 0;
      let run: Run | null = null;
      let track = TRACKS[0];
      let audioStart = 0;
      let clockAudio = 0;
      let clockPerf = 0;
      let songT = -9;
      let clock = 0;
      let since = 0;
      let sync: Sync | null = null;
      let synced: number | null = null;
      let best = host.best();
        let lastBest = 0;
      const flash = [0, 0, 0, 0];
      const carousel = new Spring(0, 0, 260, 20);
      const comboPop = new Spring(1, 1, 500, 14);
      const judgePop = new Spring(0, 0, 500, 16);
      const cardPop = new Spring(0, 0, 260, 15);
      const beatPulse = new Spring(0, 0, 300, 18);
      const shake = new Shake(c.calm);
      const shards = new Shards(700);
      let judged: [string, string] | null = null;
      const wrong = [0, 0, 0, 0];
      const rings: { lane: number; age: number; color: string }[] = [];

      const songTimeAt = (audioTime: number) => audioTime - audioStart - c.audio!.latency + offset / 1000;
      const audioAtEvent = (ms: number) => clockAudio + (ms - clockPerf) / 1000;

      const geom = () => {
        const line = c.h * 0.84;
        const vy = c.h * 0.02;
        const W = Math.min(c.w * 0.86, c.h * 1.05);
        return { line, vy, W, cx: c.w / 2 };
      };

      const project = (ahead: number) => {
        const { line, vy } = geom();
        const z = 1 + (Math.max(-0.25, ahead) / APPROACH) * (DEPTH - 1);
        const s = 1 / z;
        return { s, y: vy + (line - vy) * s };
      };

      const laneX = (lane: number, s: number) => {
        const { W, cx } = geom();
        return cx + (lane - 1.5) * (W / 4) * s;
      };

      const start = (i: number) => {
        track = TRACKS[i];
        run = new Run(track.chart);
        const a = c.audio!;
        audioStart = a.now + Math.max(APPROACH + 0.9, 2.4);
        a.playTimeline(track.rendered.events, audioStart, 0);
        heard(track.song.id);
        lastBest = Number(localStorage.getItem(songBest(track.song.id))) || 0;
        phase = "play";
        judged = null;
        sfx("arcade.start");
        cardPop.target = 0;
        cardPop.x = 0;
      };

      const finish = () => {
        const a = c.audio!;
        a.stopTimeline();
        const r = run!;
        host.submit(r.score);
        best = host.best();
        if (r.score > lastBest) localStorage.setItem(songBest(track.song.id), String(r.score));
        phase = "result";
        since = 0;
        cardPop.target = 1;
        if (r.state === "finished") [0, 4, 7, 12].forEach((n, i) => a.pluck(a.now + 0.05 + i * 0.09, 72 + n, 0.3, 0.2, a.sfxBus));
        else a.blip(330, 0.6, "sawtooth", 0.1, 82);
      };

      const stray = (lane: number) => {
        judged = ["Extra press", palette.berry];
        judgePop.x = 0.5;
        judgePop.target = 1;
        wrong[lane] = 1;
        sfx("arcade.wrong");
        shake.hit(2 * c.u);
      };

      const hit = (lane: number, j: Judge) => {
        judged = [JUDGE_WORD[j.id], JUDGE_COLOR[j.id]];
        judgePop.x = 0.5;
        judgePop.target = 1;
        if (j.id === "MISS") {
          c.audio?.missSfx();
          shake.hit(3 * c.u);
          return;
        }
        c.audio?.hitSfx(j.id === "PERFECT" ? 1 : j.id === "GREAT" ? 0.5 : 0);
        comboPop.x = 1.3;
        rings.push({ lane, age: 0, color: JUDGE_COLOR[j.id] });
        const { line } = geom();
        shards.burst(laneX(lane, 1), line, j.id === "PERFECT" ? 9 : 5, [LANES[lane], palette.cream], 260 * c.u, 5 * c.u, 220 * c.u);
      };

      const tickDue = () => {
        const b = sync!.beat(clockAudio - c.audio!.latency);
        const k = Math.round(b);
        return k >= 0 && k < TOTAL && Math.abs(b - k) * INTERVAL <= 0.04 ? "0" : "";
      };

      const startSync = () => {
        const a = c.audio!;
        sync = new Sync(a.now + 1.2);
        synced = null;
        phase = "sync";
      };

      const press = (p: Press) => {
        if (!p.down) return;
        const lane = p.action === "go" ? -1 : Number(p.action.slice(4));
        if (phase === "menu") {
          if (lane === 0) sel = (sel + TRACKS.length) % (TRACKS.length + 1);
          else if (lane === 3) sel = (sel + 1) % (TRACKS.length + 1);
          else return sel === TRACKS.length ? startSync() : start(sel);
          c.audio?.pluck(c.audio.now + 0.001, 67 + (sel % 5) * 2, 0.15, 0.094, c.audio.sfxBus);
          return;
        }
        if (phase === "result") {
          if (since > 0.8) phase = "menu";
          return;
        }
        if (lane >= 0) flash[lane] = 1;
        if (phase === "sync") {
          const a = c.audio!;
          sync!.tap(audioAtEvent(p.time) - a.latency);
          return;
        }
        if (phase === "play" && lane >= 0 && run) {
          const r = run.press(lane, songTimeAt(audioAtEvent(p.time)));
          if (r === "stray") stray(lane);
          else if (r) hit(lane, r.judge);
        }
      };

      const drawHighway = (ctx: Ctx, t: number, bpm: number, accent: string) => {
        const { line, vy, W, cx } = geom();
        const far = project(APPROACH);
        const near = 1 + (c.h - line) / (line - vy);
        const glow = ctx.createLinearGradient(0, far.y - c.h * 0.16, 0, far.y + 2);
        glow.addColorStop(0, "rgba(0,0,0,0)");
        glow.addColorStop(1, accent);
        ctx.globalAlpha = 0.35 + beatPulse.x * 0.15;
        ctx.fillStyle = glow;
        ctx.fillRect(0, far.y - c.h * 0.16, c.w, c.h * 0.16 + 2);
        ctx.globalAlpha = 1;
        const peaks = 11;
        const ridge: [number, number][] = [[0, far.y + 1]];
        for (let i = 0; i <= peaks; i++) ridge.push([(i / peaks) * c.w, far.y - c.h * (i % 2 ? 0.07 : 0.025) * (1 + ((i * 7) % 3) * 0.3)]);
        ridge.push([c.w, far.y + 1]);
        poly(ctx, ridge, darken(accent, 0.72));
        poly(ctx, [[0, far.y], [c.w, far.y], [c.w, c.h], [0, c.h]], "#070a1a");
        for (let lane = 0; lane < 4; lane++) {
          const x0f = cx + (lane - 2) * (W / 4) * far.s;
          const x1f = cx + (lane - 1) * (W / 4) * far.s;
          const x0n = cx + (lane - 2) * (W / 4) * near;
          const x1n = cx + (lane - 1) * (W / 4) * near;
          poly(ctx, [[x0f, far.y], [x1f, far.y], [x1n, c.h], [x0n, c.h]], lane % 2 ? "#141b3e" : "#10163a");
          ctx.globalAlpha = flash[lane] * 0.35;
          poly(ctx, [[x0f, far.y], [x1f, far.y], [x1n, c.h], [x0n, c.h]], LANES[lane]);
          ctx.globalAlpha = wrong[lane] * 0.5;
          poly(ctx, [[x0f, far.y], [x1f, far.y], [x1n, c.h], [x0n, c.h]], palette.berry);
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = "rgba(232,237,255,0.14)";
        ctx.lineWidth = 1;
        for (let k = 0; k <= 4; k++) {
          ctx.beginPath();
          ctx.moveTo(cx + (k - 2) * (W / 4) * far.s, far.y);
          ctx.lineTo(cx + (k - 2) * (W / 4) * near, c.h);
          ctx.stroke();
        }
        const spb = 60 / bpm;
        const first = Math.ceil((t - 0.2) / spb);
        for (let k = first; k * spb < t + APPROACH; k++) {
          const p = project(k * spb - t);
          const half = (W / 2) * p.s;
          ctx.globalAlpha = (k % 4 === 0 ? 0.5 : 0.18) * Math.min(1, p.s * 2);
          ctx.fillStyle = k % 4 === 0 ? accent : palette.starlight;
          ctx.fillRect(cx - half, p.y - 0.5, half * 2, k % 4 === 0 ? 2 : 1);
        }
        ctx.globalAlpha = 1;
        for (let k = first; k * spb < t + APPROACH; k++) {
          const p = project(k * spb - t);
          for (const side of [-1, 1]) gem(ctx, cx + side * (W / 2 + 14 * c.u) * p.s, p.y - 6 * c.u * p.s, 7 * c.u * p.s, k % 4 === 0 ? accent : palette.dusk, 4, 0);
        }
        const pulse = 0.5 + beatPulse.x * 0.5;
        ctx.fillStyle = lighten(accent, 0.2);
        ctx.globalAlpha = 0.35 + pulse * 0.4;
        ctx.fillRect(cx - W / 2, line - 2 * c.u, W, 4 * c.u);
        ctx.globalAlpha = 1;
        for (let lane = 0; lane < 4; lane++) {
          const x = laneX(lane, 1);
          const r = (W / 4) * 0.34;
          ctx.save();
          ctx.translate(x, line);
          ctx.scale(1 + flash[lane] * 0.12, 0.6 * (1 + flash[lane] * 0.12));
          ctx.globalAlpha = 0.35 + flash[lane] * 0.65;
          gem(ctx, 0, 0, r, LANES[lane], 6, Math.PI / 6);
          ctx.globalAlpha = 1;
          gem(ctx, 0, 0, r * 0.45, darken(LANES[lane], 0.5), 6, Math.PI / 6);
          ctx.restore();
          const kw = Math.min(r * 1.25, 46 * c.u);
          const ky = line + (c.h - line) * 0.5;
          const pressed = flash[lane] > 0.5 ? 2 * c.u : 0;
          rounded(ctx, x - kw / 2 - 2.5 * c.u, ky - 15 * c.u - 2.5 * c.u + pressed, kw + 5 * c.u, 30 * c.u + 5 * c.u, 10 * c.u, palette.ink);
          rounded(ctx, x - kw / 2, ky - 15 * c.u + pressed, kw, 30 * c.u, 8 * c.u, wrong[lane] > 0.3 ? palette.berry : flash[lane] > 0.3 ? LANES[lane] : palette.moonlit);
          text(ctx, `${CAPS[lane][0]} ${CAPS[lane][1]}`, x, ky + pressed, 15 * c.u, palette.ink, "center", 600);
        }
      };

      const drawNotes = (ctx: Ctx, t: number) => {
        if (!run) return;
        const { W } = geom();
        const visible = run.notes.filter((n) => n.state === "idle" && n.t - t < APPROACH && n.t - t > -0.25);
        for (let i = visible.length - 1; i >= 0; i--) {
          const n = visible[i];
          const p = project(n.t - t);
          const x = laneX(n.lane, p.s);
          const r = (W / 4) * 0.36 * p.s;
          ctx.save();
          ctx.translate(x, p.y);
          ctx.scale(1, 0.58);
          ctx.globalAlpha = Math.min(1, (1 - (n.t - t) / APPROACH) * 3);
          gem(ctx, 0, 0, r, LANES[n.lane], 6, Math.PI / 6);
          gem(ctx, 0, -r * 0.1, r * 0.42, lighten(LANES[n.lane], 0.55), 6, Math.PI / 6);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        const { line } = geom();
        for (const ring of rings) {
          const k = ring.age / 0.35;
          ctx.globalAlpha = Math.max(0, 1 - k);
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = 3 * c.u;
          ctx.beginPath();
          ctx.ellipse(laneX(ring.lane, 1), line, (W / 8) * (0.7 + k * 0.8), (W / 8) * (0.4 + k * 0.45), 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      };

      const drawPlayHud = (ctx: Ctx, t: number) => {
        const { w, h, u } = c;
        const r = run!;
        const prog = Math.max(0, Math.min(1, t / track.chart.duration));
        ctx.fillStyle = "rgba(232,237,255,0.12)";
        ctx.fillRect(0, 0, w, 3 * u);
        ctx.fillStyle = track.song.accent;
        ctx.fillRect(0, 0, w * prog, 3 * u);
        const lw = Math.min(w * 0.28, 160 * u);
        rounded(ctx, 16 * u, 16 * u, lw, 10 * u, 5 * u, "rgba(5,7,15,0.6)");
        const life = r.life / LIFE_MAX;
        rounded(ctx, 16 * u, 16 * u, Math.max(10 * u, lw * life), 10 * u, 5 * u, life < 0.3 ? palette.berry : palette.go);
        text(ctx, r.score.toLocaleString("en-US"), w - 18 * u, 22 * u, 22 * u, palette.cream, "right", 700);
        if (r.combo >= 4) {
          ctx.save();
          ctx.translate(w / 2, h * 0.36);
          ctx.scale(comboPop.x, comboPop.x);
          ctx.globalAlpha = 0.85;
          text(ctx, String(r.combo), 0, 0, 46 * u, palette.cream, "center", 700);
          ctx.restore();
          ctx.globalAlpha = 1;
        }
        if (judged && judgePop.x > 0.05) {
          ctx.save();
          ctx.translate(w / 2, h * 0.62);
          ctx.scale(judgePop.x, judgePop.x);
          text(ctx, judged[0], 0, 0, 26 * u, judged[1], "center", 700);
          ctx.restore();
        }
        if (t < 0) {
          ctx.globalAlpha = Math.min(1, -t);
          text(ctx, track.song.title, w / 2, h * 0.3, 38 * u, palette.cream, "center", 700);
          ctx.globalAlpha = 1;
        }
      };

      const drawMenu = (ctx: Ctx) => {
        const { w, h, u } = c;
        text(ctx, "Backbeat", w / 2, h * 0.13, 44 * u, palette.gold, "center", 700);
        if (best > 0) text(ctx, `Best ${best.toLocaleString("en-US")}`, w / 2, h * 0.13 + 34 * u, 16 * u, palette.seafoam);
        const items = TRACKS.length + 1;
        for (let i = 0; i < items; i++) {
          let d = i - carousel.x;
          if (d > items / 2) d -= items;
          if (d < -items / 2) d += items;
          if (Math.abs(d) > 1.6) continue;
          const scale = 1 - Math.min(1, Math.abs(d)) * 0.3;
          const x = w / 2 + d * w * 0.42;
          const y = h * 0.5;
          const cw = 250 * u;
          const ch = 150 * u;
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(scale, scale);
          ctx.globalAlpha = 1 - Math.min(1, Math.abs(d)) * 0.55;
          const accent = i < TRACKS.length ? TRACKS[i].song.accent : palette.crystal;
          rounded(ctx, -cw / 2, -ch / 2 + 6 * u, cw, ch, 24 * u, "rgba(5,7,15,0.5)");
          rounded(ctx, -cw / 2, -ch / 2, cw, ch, 24 * u, palette.night);
          rounded(ctx, -cw / 2, -ch / 2, cw, 8 * u, 4 * u, accent);
          if (i < TRACKS.length) {
            const tr = TRACKS[i];
            text(ctx, tr.song.title, 0, -ch * 0.16, 26 * u, palette.cream, "center", 700);
            text(ctx, `${tr.song.bpm} bpm · ${tr.level}`, 0, ch * 0.08, 15 * u, lighten(accent, 0.3));
            const mine = Number(localStorage.getItem(songBest(tr.song.id))) || 0;
            if (mine) text(ctx, mine.toLocaleString("en-US"), 0, ch * 0.3, 17 * u, palette.gold);
          } else {
            const beat = (clock / INTERVAL) % 1;
            gem(ctx, 0, -ch * 0.12, 26 * u * (1 + (c.calm ? 0 : Math.max(0, 1 - beat * 4) * 0.25)), palette.crystal, 8, 0.3);
            text(ctx, `${offset > 0 ? "+" : ""}${offset} ms`, 0, ch * 0.28, 18 * u, palette.cream);
          }
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        for (const dir of [-1, 1]) {
          const x = w / 2 + dir * w * 0.44;
          const y = h * 0.86;
          poly(ctx, [[x + dir * 10 * u, y], [x - dir * 6 * u, y - 10 * u], [x - dir * 6 * u, y + 10 * u]], "rgba(232,237,255,0.5)");
        }
      };

      const drawSync = (ctx: Ctx) => {
        const { w, h, u } = c;
        const s = sync!;
        const a = c.audio!;
        const b = s.beat(a.now - a.latency);
        const k = b - Math.floor(b);
        const pulse = b >= 0 && b < TOTAL ? Math.max(0, 1 - k * 5) : 0;
        gem(ctx, w / 2, h * 0.42, 54 * u * (1 + pulse * 0.25), Math.floor(b) % 4 === 0 && pulse > 0 ? palette.gold : palette.crystal, 8, 0.3);
        const need = TOTAL - WARMUP;
        for (let i = 0; i < need; i++) {
          const x = w / 2 + (i - (need - 1) / 2) * 16 * u;
          gem(ctx, x, h * 0.72, 5 * u, i < s.taps.length ? palette.gold : palette.dusk, 4, 0);
        }
        if (synced !== null) text(ctx, `${synced > 0 ? "+" : ""}${synced} ms`, w / 2, h * 0.86, 26 * u, palette.cream, "center", 700);
      };

      return {
        frame(dt, now) {
          clock += dt;
          since += dt;
          const a = c.audio;
          if (a) {
            clockAudio = a.now;
            clockPerf = now;
          }
          for (let i = 0; i < 4; i++) {
            flash[i] = Math.max(0, flash[i] - dt * 6);
            wrong[i] = Math.max(0, wrong[i] - dt * 4);
          }
          for (const r of rings) r.age += dt;
          while (rings.length && rings[0].age > 0.35) rings.shift();
          carousel.target = sel;
          if (Math.abs(carousel.target - carousel.x) > (TRACKS.length + 1) / 2) carousel.x += Math.sign(carousel.target - carousel.x) * (TRACKS.length + 1);
          carousel.step(dt);
          comboPop.step(dt);
          judgePop.step(dt);
          cardPop.step(dt);
          shake.step(dt);
          shards.step(dt);

          let bpm = 100;
          let accent: string = palette.lagoon;
          if (phase === "play" && run && a) {
            songT = songTimeAt(clockAudio);
            for (const m of run.update(songT)) hit(m.note.lane, m.judge);
            if (run.state !== "playing") finish();
          }
          if (phase === "play" || phase === "result") {
            bpm = track.song.bpm;
            accent = track.song.accent;
          }
          const beatT = phase === "play" ? songT : clock;
          const b = beatT / (60 / bpm);
          beatPulse.target = c.calm ? 0 : Math.max(0, 1 - (b - Math.floor(b)) * 4);
          beatPulse.step(dt);

          if (phase === "sync" && a && sync) {
            sync.schedule(a.now, (time, accentTick) => a.tick(time, accentTick));
            if (synced === null && sync.done(a.now - a.latency)) {
              synced = sync.suggestion() ?? offset;
              offset = synced;
              localStorage.setItem(OFFSET, String(offset));
              since = 0;
            }
            if (synced !== null && since > 1.4) phase = "menu";
          }

          const { ctx } = c;
          sky(ctx, c.w, c.h, clock, "#05070f", darken(accent, 0.7), c.calm);
          ctx.save();
          ctx.translate(shake.x, shake.y);
          drawHighway(ctx, phase === "play" ? songT : clock, bpm, accent);
          if (phase === "play") drawNotes(ctx, songT);
          shards.draw(ctx);
          ctx.restore();
          if (phase === "menu") drawMenu(ctx);
          else if (phase === "sync") drawSync(ctx);
          else if (run) drawPlayHud(ctx, songT);
          if (phase === "result" && run) {
            const fresh = run.score > lastBest && run.score > 0;
            card(ctx, c.w, c.h, c.u, cardPop.x, [
              [run.state === "failed" ? "Lost the beat" : track.song.title, 20, run.state === "failed" ? palette.berry : palette.turquoise],
              [run.grade, 60, palette.ink],
              [run.score.toLocaleString("en-US"), 28, palette.ink],
              [`${run.accuracy.toFixed(1)}% · combo ${run.maxCombo}`, 15, palette.muted],
              [fresh ? "New best!" : `Best ${lastBest.toLocaleString("en-US")}`, 17, palette.turquoise],
            ]);
          }
        },
        press,
        busy: () => phase === "play" || phase === "sync",
        data: () => ({
          state: phase,
          sel,
          song: phase === "menu" ? (TRACKS[sel]?.song.id ?? "sync") : track.song.id,
          score: run?.score ?? 0,
          combo: run?.combo ?? 0,
          life: Math.round(run?.life ?? LIFE_MAX),
          strays: run?.strays ?? 0,
          due: phase === "play" && run ? run.due(songT).join(",") : phase === "sync" && sync && synced === null ? tickDue() : "",
          grade: phase === "result" && run ? run.grade : "",
          offset,
        }),
      };
    },
  );

export default mount;
