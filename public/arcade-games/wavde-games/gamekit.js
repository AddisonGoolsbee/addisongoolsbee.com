/* ============================================================
   gamekit.js: tiny shared helpers for the new games.
   Exposes `window.Gamekit`.
   ============================================================ */
(function (global) {
  "use strict";

  // Deterministic 32-bit PRNG (Mulberry32)
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // FNV-1a style 32-bit string hash
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    s = String(s);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function todayISO() {
    const d = new Date();
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const da = String(d.getUTCDate()).padStart(2, "0");
    return y + "-" + m + "-" + da;
  }

  function dailySeed(game, difficulty) {
    return hashStr(todayISO() + "|" + difficulty + "|" + game);
  }

  function randomSeed() {
    return (Math.random() * 0x100000000) >>> 0;
  }

  // Shuffle in-place (Fisher-Yates) with a given rng
  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // Minimal localStorage wrapper that never throws
  function storage(prefix) {
    prefix = prefix || "";
    return {
      get: function (key, fallback) {
        try { const v = localStorage.getItem(prefix + key); return v === null ? fallback : v; }
        catch (e) { return fallback; }
      },
      set: function (key, value) {
        try { localStorage.setItem(prefix + key, String(value)); } catch (e) { /* storage unavailable or full */ }
      },
      getInt: function (key, fallback) {
        const v = this.get(key, null);
        if (v === null || v === undefined) return fallback;
        const n = parseInt(v, 10);
        return Number.isFinite(n) ? n : fallback;
      },
      getJSON: function (key, fallback) {
        const v = this.get(key, null);
        if (v === null) return fallback;
        try { return JSON.parse(v); } catch (e) { return fallback; }
      },
      setJSON: function (key, obj) {
        try { this.set(key, JSON.stringify(obj)); } catch (e) { /* unserialisable value */ }
      },
      remove: function (key) {
        try { localStorage.removeItem(prefix + key); } catch (e) { /* storage unavailable */ }
      },
    };
  }

  function fmtTime(seconds) {
    seconds = Math.max(0, Math.floor(seconds));
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return m + ":" + String(s).padStart(2, "0");
  }

  // Wire the standard difficulty-chip pattern. opts = { el, difficulties, initial, onChange, storage, storageKey }
  function wireDifficultyChips(opts) {
    const el = opts.el;
    const diffs = opts.difficulties;
    const store = opts.storage;
    const key   = opts.storageKey || "diff";
    let current = opts.initial;
    if (store) {
      const saved = store.get(key, null);
      if (saved && diffs.indexOf(saved) !== -1) current = saved;
    }
    function apply(d, fire) {
      current = d;
      el.querySelectorAll(".chip").forEach(c => {
        const on = c.getAttribute("data-diff") === current;
        c.classList.toggle("active", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      if (store) store.set(key, current);
      if (fire && opts.onChange) opts.onChange(current);
    }
    el.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      const d = btn.getAttribute("data-diff");
      if (!d || !diffs.includes(d) || d === current) return;
      apply(d, true);
    });
    apply(current, false);
    return {
      get: () => current,
      set: (d) => { if (diffs.includes(d)) apply(d, true); },
    };
  }

  // Long-press helper: calls onLong if the user presses for > ms without moving much.
  // Returns a detach() fn.
  function onLongPress(el, ms, onLong) {
    let timer = null;
    let sx = 0, sy = 0;
    const CANCEL = 8;
    function start(x, y) {
      sx = x; sy = y;
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        onLong();
      }, ms);
    }
    function cancel() { clearTimeout(timer); timer = null; }
    function move(x, y) {
      if (!timer) return;
      if (Math.abs(x - sx) > CANCEL || Math.abs(y - sy) > CANCEL) cancel();
    }
    const td = (e) => start(e.touches[0].clientX, e.touches[0].clientY);
    const tm = (e) => move(e.touches[0].clientX, e.touches[0].clientY);
    const tu = () => cancel();
    const md = (e) => start(e.clientX, e.clientY);
    const mm = (e) => move(e.clientX, e.clientY);
    const mu = () => cancel();
    el.addEventListener("touchstart", td, { passive: true });
    el.addEventListener("touchmove",  tm, { passive: true });
    el.addEventListener("touchend",   tu);
    el.addEventListener("touchcancel",tu);
    el.addEventListener("mousedown",  md);
    el.addEventListener("mousemove",  mm);
    el.addEventListener("mouseup",    mu);
    el.addEventListener("mouseleave", mu);
    return function detach() {
      el.removeEventListener("touchstart", td);
      el.removeEventListener("touchmove", tm);
      el.removeEventListener("touchend", tu);
      el.removeEventListener("touchcancel", tu);
      el.removeEventListener("mousedown", md);
      el.removeEventListener("mousemove", mm);
      el.removeEventListener("mouseup", mu);
      el.removeEventListener("mouseleave", mu);
    };
  }

  // Keyboard play for a board: the board is a single Tab stop (roving tabindex), arrow keys
  // move to the nearest cell in that direction by on-screen position (so sparse layouts work
  // too), Home/End jump to the first/last cell, Enter/Space activates, and F or X runs the
  // optional secondary action (flag / mark). Survives games re-rendering their cells.
  // opts = { selector, onActivate(el, i)?, onSecondary(el, i)?, cross?, next(el, key)? }
  //   cross: weight of sideways offset when choosing a neighbour (higher = stay in line).
  //   next:  custom arrow-key move; return the element to focus (or null to stay).
  function gridKeys(boardEl, opts) {
    const cross = opts.cross === undefined ? 2 : opts.cross;
    let active = 0, inside = false;

    const cells = () => Array.prototype.filter.call(boardEl.querySelectorAll(opts.selector), el => el.getClientRects().length > 0);

    function sync() {
      const list = cells();
      if (!list.length) return list;
      if (active >= list.length) active = list.length - 1;
      list.forEach((el, i) => el.setAttribute("tabindex", i === active ? "0" : "-1"));
      return list;
    }

    function focusCell(list, i) {
      active = i;
      sync();
      list[i].focus({ preventScroll: false });
    }

    function step(list, key) {
      const r0 = list[active].getBoundingClientRect();
      const cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
      let best = -1, bestScore = Infinity, bestSide = Infinity;
      list.forEach((el, i) => {
        if (i === active) return;
        const r = el.getBoundingClientRect();
        const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
        const main = key === "ArrowRight" ? dx : key === "ArrowLeft" ? -dx : key === "ArrowDown" ? dy : -dy;
        const side = Math.abs(key === "ArrowRight" || key === "ArrowLeft" ? dy : dx);
        if (main < 1) return;
        const score = main + cross * side;
        if (score < bestScore - 0.5 || (Math.abs(score - bestScore) <= 0.5 && side < bestSide)) {
          best = i; bestScore = score; bestSide = side;
        }
      });
      return best;
    }

    function own(el) { return opts.onActivate ? true : !(el instanceof HTMLButtonElement); }

    boardEl.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const list = cells();
      const i = list.indexOf(e.target);
      if (i < 0) return;
      active = i;
      const k = e.key;
      if (k.indexOf("Arrow") === 0 || k === "Home" || k === "End") {
        e.preventDefault();
        const next = k === "Home" ? 0 : k === "End" ? list.length - 1 : opts.next ? list.indexOf(opts.next(e.target, k)) : step(list, k);
        if (next >= 0) focusCell(list, next);
      } else if ((k === "Enter" || k === " ") && own(e.target)) {
        e.preventDefault();
        (opts.onActivate || (el => el.click()))(e.target, i);
      } else if ((k === "f" || k === "F" || k === "x" || k === "X") && opts.onSecondary) {
        e.preventDefault();
        opts.onSecondary(e.target, i);
      }
    });
    // Space activates native buttons on keyup; suppress that when we handled keydown ourselves.
    boardEl.addEventListener("keyup", (e) => { if (e.key === " " && opts.onActivate && cells().indexOf(e.target) >= 0) e.preventDefault(); });

    boardEl.addEventListener("focusin", (e) => {
      const i = cells().indexOf(e.target);
      if (i >= 0) { active = i; inside = true; sync(); }
    });
    boardEl.addEventListener("focusout", (e) => {
      if (e.relatedTarget && !boardEl.contains(e.relatedTarget)) inside = false;
    });
    document.addEventListener("pointerdown", (e) => { if (!boardEl.contains(e.target)) inside = false; }, true);

    // Games often rebuild their cells; keep exactly one tab stop and keep keyboard focus on the board.
    new MutationObserver(() => {
      const list = sync();
      if (inside && list.length && !boardEl.contains(document.activeElement)) list[active].focus({ preventScroll: true });
    }).observe(boardEl, { childList: true, subtree: true });

    sync();
    return { refresh: sync };
  }

  // Timer + best time for the timed puzzles. opts = { timeEl, bestEl, store, key: () => storage key }.
  // start() on every new or reset board, stop() on a win (records a new best, returns seconds),
  // showBest() when the key changes without a new board.
  function puzzleClock(opts) {
    let t0 = 0, iv = null;
    const secs = () => Math.floor((Date.now() - t0) / 1000);
    function showBest() {
      const b = opts.store.getInt(opts.key(), null);
      opts.bestEl.textContent = b === null ? "-" : fmtTime(b);
    }
    return {
      start() {
        clearInterval(iv);
        t0 = Date.now();
        opts.timeEl.textContent = fmtTime(0);
        iv = setInterval(() => { opts.timeEl.textContent = fmtTime(secs()); }, 500);
        showBest();
      },
      stop() {
        clearInterval(iv);
        iv = null;
        const s = secs(), b = opts.store.getInt(opts.key(), null);
        opts.timeEl.textContent = fmtTime(s);
        if (b === null || s < b) opts.store.set(opts.key(), s);
        showBest();
        return s;
      },
      showBest,
      seconds: secs,
    };
  }

  // Which of today's daily puzzles were solved; the hub reads this to tick its cards.
  // `date` is the day the puzzle was dealt, so a board finished after midnight UTC doesn't count.
  const dailyStore = storage("daily:");
  function dailySolved(game) {
    const d = dailyStore.getJSON(game, null);
    return d && d.date === todayISO() && Array.isArray(d.diffs) ? d.diffs : [];
  }
  function markDailySolved(game, diff, date) {
    if (!date || date !== todayISO()) return;
    const diffs = dailySolved(game);
    if (diffs.indexOf(diff) < 0) diffs.push(diff);
    dailyStore.setJSON(game, { date: date, diffs: diffs });
    const days = dailyStore.getJSON("_days", []);
    if (days.indexOf(date) < 0) dailyStore.setJSON("_days", days.concat(date).sort().slice(-400));
  }

  // Days in a row with at least one daily puzzle solved, counting back from today (or from
  // yesterday while today's is still open). { days, today }.
  function dailyStreak() {
    const days = new Set(dailyStore.getJSON("_days", []));
    const iso = (t) => new Date(t).toISOString().slice(0, 10);
    let t = Date.parse(todayISO() + "T00:00:00Z");
    const today = days.has(iso(t));
    if (!today) t -= 864e5;
    let n = 0;
    for (; days.has(iso(t)); t -= 864e5) n++;
    return { days: n, today: today };
  }

  // Recently opened games, newest first (each game page's body carries class g-<name>).
  const recentStore = storage("games:");
  function recentGames() { return recentStore.getJSON("recent", []); }
  (function noteVisit() {
    const m = document.body && /(?:^|\s)g-([\w-]+)/.exec(document.body.className);
    if (!m) return;
    recentStore.setJSON("recent", [m[1]].concat(recentGames().filter((g) => g !== m[1])).slice(0, 8));
  })();

  // Run fn once the browser has painted (so a "Generating…" line shows before heavy work).
  // The timeout covers background tabs, where animation frames don't fire.
  function afterPaint(fn) {
    let done = false;
    const go = () => { if (!done) { done = true; fn(); } };
    requestAnimationFrame(() => setTimeout(go, 0));
    setTimeout(go, 250);
  }

  // Puzzle objects to and from JSON-safe values: plain objects and arrays, typed arrays, Sets,
  // and Maps. Anything else (functions, class instances) throws, so it is never cached.
  const TYPED = ["Int8Array", "Uint8Array", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float64Array"];
  function pack(v) {
    if (v === null || typeof v !== "object") {
      if (typeof v === "function" || typeof v === "symbol" || typeof v === "bigint") throw new Error("can't pack");
      return v;
    }
    if (Array.isArray(v)) return v.map(pack);
    const t = Object.prototype.toString.call(v).slice(8, -1);
    if (TYPED.indexOf(t) >= 0) return { $t: t, v: Array.from(v) };
    if (v instanceof Set) return { $t: "Set", v: Array.from(v, pack) };
    if (v instanceof Map) return { $t: "Map", v: Array.from(v, ([k, x]) => [pack(k), pack(x)]) };
    if (Object.getPrototypeOf(v) !== Object.prototype) throw new Error("can't pack");
    const o = {};
    for (const k of Object.keys(v)) o[k] = pack(v[k]);
    return o;
  }
  function unpack(v) {
    if (v === null || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map(unpack);
    if (v.$t === "Set") return new Set(v.v.map(unpack));
    if (v.$t === "Map") return new Map(v.v.map(([k, x]) => [unpack(k), unpack(x)]));
    if (v.$t) return new global[v.$t](v.v);
    const o = {};
    for (const k of Object.keys(v)) o[k] = unpack(v[k]);
    return o;
  }

  // A "share" button after a solved daily: the game, level, date, and result line (no board,
  // so no spoilers), shared through the system sheet on phones or copied to the clipboard.
  function shareButton(statusEl, opts) {
    const name = document.title.split(" · ")[0];
    const chip = document.querySelector(".chip.active");
    const text = name + " · daily" + (chip ? " " + chip.textContent.trim().toLowerCase() : "") + " · " + opts.date + "\n" +
      statusEl.textContent.trim() + "\n" + location.origin + location.pathname;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn ghost tool-btn share-btn";
    b.textContent = "share";
    b.addEventListener("click", async () => {
      const said = (t) => { b.textContent = t; setTimeout(() => { b.textContent = "share"; }, 1500); };
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        try { await navigator.share({ text: text }); return; } catch (e) { if (e && e.name === "AbortError") return; }
      }
      try { await navigator.clipboard.writeText(text); said("copied"); }
      catch (e) {
        const t = document.createElement("textarea");
        t.value = text; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0";
        document.body.appendChild(t); t.select();
        const ok = document.execCommand("copy");
        t.remove();
        said(ok ? "copied" : "copy failed");
      }
    });
    statusEl.append(" ", b);
    return text;
  }

  // The shared page shell for the daily puzzles. It owns the difficulty chips (#chips), today's
  // seed, generating after a paint with the board (#board) marked aria-busy, the clock and best
  // time per level (#time, #best), New and Reset (#new-btn, optional #reset-btn), and the status line
  // (#status). The game keeps its rules, rendering, and undo.
  // opts = {
  //   id,                  storage prefix and daily-seed name
  //   status,              status text for a fresh board (string, or function of the puzzle)
  //   generate(level, seed, day) → puzzle; day (days since 1970, UTC) is set only for the
  //                        daily board, so banked games can step through their bank
  //   start(P, level),     set up a fresh board for puzzle P
  //   reset?(),            clear the player's progress (default: start(P, level) again)
  //   levels?, initial?,   chip values (default easy/medium/hard) and the first-visit level
  //   clock?               false for untimed puzzles
  //   cache?               true to keep today's daily board in localStorage, for slow generators;
  //                        start(P) must then rebuild everything from P alone
  // }
  // Returns { level(), win(fmt?), store, daily() }. win stops the clock, records today's daily,
  // and shows fmt(time) (default "Solved in m:ss."); it returns the seconds taken.
  function puzzlePage(opts) {
    const $ = (id) => document.getElementById(id);
    const boardEl = $("board"), statusEl = $("status"), store = storage(opts.id + ":");
    let level = opts.initial || "medium", P = null, dailyDate = null, ticket = 0;
    const clock = opts.clock === false ? null :
      puzzleClock({ timeEl: $("time"), bestEl: $("best"), store, key: () => "best:" + level });

    function fresh() {
      if (clock) clock.start();
      statusEl.textContent = typeof opts.status === "function" ? opts.status(P) : opts.status;
    }

    function cached(lv, date) {
      if (!opts.cache) return null;
      const c = store.getJSON("today:" + lv, null);
      if (!c || c.date !== date) return null;
      try { return unpack(c.P); } catch (e) { return null; }
    }

    function load(seed) {
      const mine = ++ticket;
      boardEl.setAttribute("aria-busy", "true");
      statusEl.textContent = "Generating…";
      afterPaint(() => {
        if (mine !== ticket) return;
        const daily = seed === undefined;
        dailyDate = daily ? todayISO() : null;
        P = daily ? cached(level, dailyDate) : null;
        if (!P) {
          performance.mark("puzzle-generate");
          P = daily ? opts.generate(level, dailySeed(opts.id, level), Math.floor(Date.parse(dailyDate) / 864e5))
            : opts.generate(level, seed);
          if (daily && opts.cache) {
            try { store.setJSON("today:" + level, { date: dailyDate, P: pack(P) }); } catch (e) { /* not cacheable or full */ }
          }
        }
        opts.start(P, level);
        boardEl.removeAttribute("aria-busy");
        fresh();
      });
    }

    $("new-btn").addEventListener("click", () => load(randomSeed()));
    const resetBtn = $("reset-btn");
    if (resetBtn) resetBtn.addEventListener("click", () => {
      if (!P || boardEl.getAttribute("aria-busy")) return;
      if (opts.reset) opts.reset(); else opts.start(P, level);
      fresh();
    });

    const chips = wireDifficultyChips({
      el: $("chips"),
      difficulties: opts.levels || ["easy", "medium", "hard"],
      initial: level,
      storage: store,
      storageKey: "diff",
      onChange: (d) => { level = d; load(); },
    });
    level = chips.get();
    load();

    return {
      level: () => level,
      store,
      daily: () => dailyDate,
      win(fmt) {
        const s = clock ? clock.stop() : 0;
        if (dailyDate) markDailySolved(opts.id, level, dailyDate);
        statusEl.innerHTML = '<span class="ok">' + (fmt ? fmt(fmtTime(s)) : "Solved in " + fmtTime(s) + ".") + "</span>";
        if (dailyDate) shareButton(statusEl, { date: dailyDate });
        return s;
      },
    };
  }

  // ---------- Shared by the digit puzzles (calcudoku, skyscrapers, futoshiki, jigsaw-sudoku) ----------

  const bitCount = (m) => { let k = 0; for (; m; m &= m - 1) k++; return k; };

  // Random n×n Latin square of 1..n, filled cell by cell with shuffled candidates.
  function latinSquare(n, rng) {
    const g = new Int8Array(n * n);
    (function fill(i) {
      if (i === n * n) return true;
      const r = Math.floor(i / n), c = i % n;
      for (const d of shuffle(Array.from({ length: n }, (_, k) => k + 1), rng)) {
        let ok = true;
        for (let k = 0; k < c && ok; k++) if (g[r * n + k] === d) ok = false;
        for (let k = 0; k < r && ok; k++) if (g[k * n + c] === d) ok = false;
        if (!ok) continue;
        g[i] = d;
        if (fill(i + 1)) return true;
      }
      g[i] = 0;
      return false;
    })(0);
    return g;
  }

  // Solver over bitmask domains (bit d set = value d still possible), built from a game's
  // propagate(P, dom, cell) → false on contradiction and fresh(P) → starting domains.
  // When `cell` is given, dom was a fixpoint of propagate before that one cell was set or
  // narrowed, so a propagate may start from that cell alone; it is free to ignore the hint.
  // opts.cells(P) lists the cells that take values (default: every index of the domain array).
  //   basicSolve: propagation alone finishes the board.
  //   logicSolve: propagation plus single-value probing ("if this were a 4…"), no guessing.
  //   findSolutions(P, limit, budget, first): up to `limit` solutions by search on the smallest
  //     domain; { sols, complete }, complete = false if the node budget ran out first. An optional
  //     `first` (a known answer, value per cell) is tried first at each guess. That changes which
  //     solutions turn up first, not the search tree, so "complete with exactly one solution" comes
  //     out the same either way; a second solution just tends to show up sooner.
  function domainSolver(opts) {
    const { propagate, fresh } = opts;
    const ranges = [];
    const cellsOf = opts.cells || ((P, dom) => ranges[dom.length] || (ranges[dom.length] = Array.from({ length: dom.length }, (_, i) => i)));
    const solved = (P, dom) => { for (const i of cellsOf(P, dom)) if (bitCount(dom[i]) !== 1) return false; return true; };

    function basicSolve(P) { const dom = fresh(P); return propagate(P, dom) && solved(P, dom); }

    function logicSolve(P) {
      const dom = fresh(P);
      if (!propagate(P, dom)) return false;
      let progress = true;
      while (progress && !solved(P, dom)) {
        progress = false;
        for (const i of cellsOf(P, dom)) {
          if (bitCount(dom[i]) === 1) continue;
          for (let m = dom[i]; m; m &= m - 1) {
            const bit = m & -m, t = dom.slice();
            t[i] = bit;
            if (!propagate(P, t, i)) {
              dom[i] &= ~bit;
              if (!propagate(P, dom, i)) return false;
              progress = true;
            }
          }
        }
      }
      return solved(P, dom);
    }

    function findSolutions(P, limit, budget, first) {
      const sols = [];
      let ok = true;
      (function search(dom, cell) {
        if (sols.length >= limit || !ok) return;
        if (--budget < 0) { ok = false; return; }
        if (!propagate(P, dom, cell)) return;
        // First cell with the fewest values (two is the fewest an open cell can have).
        let best = -1, bestK = 99;
        for (const i of cellsOf(P, dom)) {
          const m = dom[i];
          if (!(m & (m - 1))) continue;
          const k = bitCount(m);
          if (k < bestK) { bestK = k; best = i; if (k === 2) break; }
        }
        if (best < 0) { sols.push(dom); return; }
        // The known answer's value first (if given and still possible), then the rest from
        // lowest up. The last guess reuses this node's array, which nothing reads after it.
        const lead = first ? dom[best] & (1 << first[best]) : 0;
        let rest = dom[best] & ~lead, b = lead;
        if (!b) { b = rest & -rest; rest &= rest - 1; }
        while (b) {
          const t = rest ? dom.slice() : dom;
          t[best] = b;
          search(t, best);
          b = rest & -rest;
          rest &= rest - 1;
        }
      })(fresh(P));
      return { sols, complete: ok };
    }

    return { solved, basicSolve, logicSolve, findSolutions };
  }

  // Digit buttons 1..n plus ⌫ (erase, reported as 0); onDigit(d) on every press.
  function numberPad(padEl, n, onDigit) {
    padEl.innerHTML = "";
    padEl.style.gridTemplateColumns = "repeat(" + (n + 1) + ", 1fr)";
    for (let d = 0; d <= n; d++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn";
      b.textContent = d ? d : "⌫";
      if (!d) b.setAttribute("aria-label", "Erase");
      b.addEventListener("click", () => onDigit(d));
      padEl.appendChild(b);
    }
    padEl.appendChild(padEl.firstChild);
  }

  global.Gamekit = {
    bitCount,
    latinSquare,
    domainSolver,
    numberPad,
    mulberry32,
    hashStr,
    todayISO,
    dailySeed,
    randomSeed,
    shuffle,
    storage,
    fmtTime,
    wireDifficultyChips,
    onLongPress,
    gridKeys,
    puzzleClock,
    afterPaint,
    puzzlePage,
    shareButton,
    pack,
    unpack,
    dailySolved,
    markDailySolved,
    dailyStreak,
    recentGames,
  };
})(window);
