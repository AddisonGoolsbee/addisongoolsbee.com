const boxOf = async (h, id) => {
  const b = await h.page.getByTestId(id).first().boundingBox({ timeout: 4000 }).catch(() => null);
  return b && [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)];
};
const plain = (h) =>
  h.page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem("pocket") ?? "{}");
    const f = p.found ?? [];
    return { items: p.items ?? [], found: f.filter((x) => !x.startsWith("word:")), words: f.filter((x) => x.startsWith("word:")).length, keys: (document.documentElement.dataset.keys ?? "").split(" ").filter(Boolean).length };
  });
const present = (h) =>
  h.page.evaluate(() =>
    ["page-blink", "page-bottom", "page-deep", "page-wide", "page-machine", "machine", "machine-note", "machine-switch", "secrets-extras", "secrets-found", "secrets-last"].map((id) => {
      const el = document.querySelector(`[data-testid=${id}]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { id, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], len: (el.textContent ?? "").trim().length };
    }).filter(Boolean),
  );
const scroller = (h) =>
  h.page.evaluate(() => {
    let el = document.querySelector("[data-testid=page-bottom]")?.parentElement;
    while (el && el !== document.body) {
      const cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (el.scrollHeight > el.clientHeight + 4 || el.scrollWidth > el.clientWidth + 4)) break;
      el = el.parentElement;
    }
    if (!el || el === document.body) return null;
    return { top: el.scrollTop, h: el.scrollHeight, ch: el.clientHeight, left: el.scrollLeft, w: el.scrollWidth, cw: el.clientWidth };
  });
const blurbStart = async (h) => {
  await h.page.getByTestId("blurb").first().waitFor({ timeout: 60000 });
  await h.sleep(5000);
};
const typeQuiet = async (h, w) => {
  await h.page.keyboard.type(w, { delay: 140 });
};
const toasts = (h) =>
  h.page.evaluate(() => [...document.querySelectorAll("[role=status], [data-toast], .toast")].map((e) => (e.textContent ?? "").trim().length).filter(Boolean));

async function openSecrets(h) {
  const nav = await h.page.getByRole("button", { name: "secrets" }).first().boundingBox();
  await h.click(nav.x + nav.width / 2, nav.y + nav.height / 2, { steps: 6 });
  await h.sleep(2500);
}

async function scrollToBottom(h) {
  const b = (await boxOf(h, "blurb")) ?? [524, 100, 681, 532];
  await h.move(b[0] + b[2] / 2, b[1] + b[3] / 2, 6);
  for (let i = 0; i < 40; i++) {
    await h.page.mouse.wheel(0, 120);
    await h.sleep(60);
  }
  await h.sleep(800);
}

async function snapshotStores(h) {
  return h.page.evaluate(async () => {
    const out = {};
    for (const c of document.cookie.split(";").map((s) => s.trim()).filter(Boolean)) {
      const i = c.indexOf("=");
      out["cookie:" + c.slice(0, i)] = c.slice(i + 1);
    }
    for (const k of Object.keys(localStorage)) if (k !== "pocket") out["local:" + k] = localStorage.getItem(k);
    for (const k of Object.keys(sessionStorage)) out["session:" + k] = sessionStorage.getItem(k);
    try {
      for (const d of await indexedDB.databases()) {
        const db = await new Promise((res, rej) => {
          const r = indexedDB.open(d.name);
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
        for (const s of db.objectStoreNames) {
          const all = await new Promise((res) => {
            const tx = db.transaction(s, "readonly");
            const st = tx.objectStore(s);
            const keys = st.getAllKeys();
            const vals = st.getAll();
            tx.oncomplete = () => res(keys.result.map((k, i) => [k, vals.result[i]]));
            tx.onerror = () => res([]);
          });
          for (const [k, v] of all) out[`idb:${d.name}/${s}/${k}`] = typeof v === "string" ? v : JSON.stringify(v);
        }
        db.close();
      }
    } catch {}
    try {
      for (const n of await caches.keys()) {
        const c = await caches.open(n);
        for (const r of await c.keys()) out[`cache:${n}/${r.url}`] = await (await c.match(r)).text();
      }
    } catch {}
    return out;
  });
}

const decoders = [
  ["uri", (s) => decodeURIComponent(s)],
  ["base64", (s) => Buffer.from(s, "base64").toString("utf8")],
  ["hex", (s) => (/^[0-9a-f\s]+$/i.test(s) ? Buffer.from(s.replace(/\s/g, ""), "hex").toString("utf8") : "")],
  ["rot13", (s) => s.replace(/[a-z]/gi, (c) => String.fromCharCode(((c.toLowerCase().charCodeAt(0) - 97 + 13) % 26) + (c === c.toLowerCase() ? 97 : 65)))],
  ["binary", (s) => (/^[01\s]+$/.test(s) ? s.trim().split(/\s+/).map((b) => String.fromCharCode(parseInt(b, 2))).join("") : "")],
  ["caesar", (s) => {
    const common = new Set(["the", "and", "is", "to", "of", "a", "you", "in", "it", "your", "this", "that", "next", "word", "type", "for", "on", "at", "be", "where", "with"]);
    let best = { score: 0, text: "" };
    for (let k = 1; k < 26; k++) {
      const t = s.replace(/[a-z]/gi, (c) => {
        const base = c === c.toLowerCase() ? 97 : 65;
        return String.fromCharCode(((c.charCodeAt(0) - base + k) % 26) + base);
      });
      const score = (t.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => common.has(w)).length;
      if (score > best.score) best = { score, text: t };
    }
    return best.score >= 2 ? best.text : "";
  }],
  ["plain", (s) => s],
];

function candidates(raw) {
  const out = [];
  for (const [name, f] of decoders) {
    let v = "";
    try {
      v = f(raw);
    } catch {}
    v = (v ?? "").trim();
    if (!v || !/^[\x20-\x7e]+$/.test(v)) continue;
    if (/^[a-z][a-z ]{2,30}$/i.test(v)) out.push({ how: name, word: v.toLowerCase().replace(/\s+/g, "") });
    else if (v.length <= 160 && name !== "plain") {
      const stop = new Set(["the", "and", "you", "your", "this", "that", "next", "word", "type", "for", "with", "where", "have", "are", "was", "but", "not", "its", "into", "from", "what", "will"]);
      const toks = [...new Set(v.toLowerCase().match(/[a-z]{3,}/g) ?? [])].filter((t) => !stop.has(t)).sort((a, b) => b.length - a.length);
      for (const t of toks.slice(0, 6)) out.push({ how: name + "-token", word: t });
    }
  }
  return out;
}

async function cookies(h) {
  await h.goto("/");
  await blurbStart(h);
  let before = await snapshotStores(h);
  h.mark("stores at start", Object.keys(before).map((k) => k.split(":")[0]));
  await openSecrets(h);
  await h.shot("opened");
  const tried = new Set();
  for (let step = 1; step <= 8; step++) {
    await h.sleep(1500);
    const now = await snapshotStores(h);
    const fresh = Object.keys(now).filter((k) => !(k in before) || before[k] !== now[k]);
    const kinds = fresh.map((k) => ({ store: k.split(":")[0], nameLen: k.length, pct20: k.includes("%20"), valueLen: (now[k] ?? "").length }));
    h.mark("step " + step + " new entries", kinds);
    before = now;
    let typed = false;
    for (const k of fresh) {
      for (const c of [...candidates(k.slice(k.indexOf(":") + 1)), ...candidates(now[k] ?? "")]) {
        if (tried.has(c.word)) continue;
        tried.add(c.word);
        const p0 = await plain(h);
        await h.page.mouse.click(5, h.H - 10);
        await h.sleep(300);
        await typeQuiet(h, c.word);
        await h.sleep(2500);
        const p1 = await plain(h);
        const after = await snapshotStores(h);
        const grew = Object.keys(after).filter((x) => !(x in now)).length;
        h.mark("step " + step + " typed a " + c.how + " decode", { letters: c.word.length, newFinds: p1.found.filter((x) => !p0.found.includes(x)), newItems: p1.items.filter((x) => !p0.items.includes(x)), words: p1.words - p0.words, newStoreEntries: grew });
        await h.shot(`step-${step}-${c.how}`);
        if (grew || p1.words > p0.words || p1.found.length > p0.found.length) {
          typed = true;
          break;
        }
      }
      if (typed) break;
    }
    if (!typed) {
      const shape = fresh.map((k) => {
        const v = now[k] ?? "";
        return { store: k.split(":")[0], letters: (v.match(/[a-z]/gi) ?? []).length, digits: (v.match(/[0-9]/g) ?? []).length, spaces: (v.match(/\s/g) ?? []).length, punct: (v.match(/[!-/:-@[-`{-~]/g) ?? []).length, nonAscii: (v.match(/[^\x00-\x7f]/g) ?? []).length, only01: /^[01\s]+$/.test(v), hexish: /^[0-9a-f\s]+$/i.test(v) };
      });
      h.mark("stopped at step " + step, { freshEntries: fresh.length, shape });
      await h.shot("stopped-" + step);
      break;
    }
  }
  h.mark("pocket at end", await plain(h));
}

async function bottomWord(h) {
  await h.goto("/");
  await blurbStart(h);
  await openSecrets(h);
  await scrollToBottom(h);
  await h.shot("bottom");
  const tokens = await h.page.evaluate(() => (document.querySelector("[data-testid=page-bottom]")?.textContent ?? "").toLowerCase().match(/[a-z]+/g) ?? []);
  h.mark("bottom tokens", tokens.map((t) => t.length));
  const tries = [...tokens, tokens.join("")];
  for (const [i, w] of tries.entries()) {
    const p0 = await present(h);
    const s0 = await scroller(h);
    await h.page.mouse.click(5, h.H - 10);
    await h.sleep(300);
    await typeQuiet(h, w);
    await h.sleep(2500);
    const p1 = await present(h);
    const s1 = await scroller(h);
    h.mark("try " + i, { letters: w.length, newIds: p1.map((x) => x.id).filter((x) => !p0.some((y) => y.id === x)), wider: s1 && s0 ? s1.w - s0.w : null, scroll: s1 });
    await h.shot("try-" + i);
    if (p1.some((x) => x.id === "page-wide") || (s1 && s0 && s1.w > s0.w + 4)) break;
  }
  const s = await scroller(h);
  h.mark("after tries", { s, present: await present(h) });
  const b = (await boxOf(h, "blurb")) ?? [524, 100, 681, 532];
  await h.move(b[0] + b[2] / 2, b[1] + b[3] / 2, 6);
  for (let i = 0; i < 40; i++) {
    await h.page.mouse.wheel(120, 0);
    await h.sleep(60);
  }
  await h.sleep(800);
  h.mark("after sideways wheel", { s: await scroller(h), present: await present(h) });
  await h.shot("sideways");
  await h.page.keyboard.down("Shift");
  for (let i = 0; i < 30; i++) {
    await h.page.mouse.wheel(0, 120);
    await h.sleep(60);
  }
  await h.page.keyboard.up("Shift");
  await h.sleep(800);
  h.mark("after shift wheel", { s: await scroller(h), present: await present(h) });
  await h.shot("shift-wheel");
  const wide = await h.page.evaluate(() => {
    const el = document.querySelector("[data-testid=page-wide]");
    if (!el) return null;
    const r = document.createRange();
    r.selectNodeContents(el);
    const rects = [...r.getClientRects()].map((q) => [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)]);
    const cs = getComputedStyle(el);
    return { rects, color: cs.color, align: cs.textAlign, size: cs.fontSize };
  });
  h.mark("wide text rects", wide);
  await h.shot("wide-end");
  const wtoks = await h.page.evaluate(() => (document.querySelector("[data-testid=page-wide]")?.textContent ?? "").toLowerCase().match(/[a-z]+/g) ?? []);
  h.mark("wide tokens", wtoks.map((t) => t.length));
  for (const [i, w] of [wtoks.join(""), ...wtoks].entries()) {
    if (!w) continue;
    const p0 = await present(h);
    await h.page.mouse.click(5, h.H - 10);
    await h.sleep(300);
    await typeQuiet(h, w);
    await h.sleep(2500);
    const p1 = await present(h);
    h.mark("wide try " + i, { letters: w.length, newIds: p1.map((x) => x.id).filter((x) => !p0.some((y) => y.id === x)), pocket: await plain(h) });
    await h.shot("wide-try-" + i);
    if (p1.some((x) => x.id === "page-machine")) break;
  }
  const target = async () =>
    h.page.evaluate(() => {
      const row = document.querySelector("[data-testid=page-machine]");
      const el = row?.querySelector("a, button, [role=button]") ?? row;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { tag: el.tagName, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] };
    });
  await h.move(860, 380, 6);
  for (let i = 0; i < 90; i++) {
    const q = (await target())?.box;
    if (!q) break;
    const dx = q[0] < 545 ? -120 : q[0] + q[2] > 1190 ? 120 : 0;
    const dy = q[1] < 110 ? -120 : q[1] + q[3] > 620 ? 120 : 0;
    if (!dx && !dy) break;
    await h.page.mouse.wheel(dx, dy);
    await h.sleep(60);
  }
  await h.sleep(800);
  await h.shot("machine-in-view");
  const tg = await target();
  h.mark("machine link", tg && { tag: tg.tag, box: tg.box });
  if (tg && tg.box[0] >= 540 && tg.box[0] < h.W) {
    await h.click(tg.box[0] + Math.min(tg.box[2] / 2, 60), tg.box[1] + tg.box[3] / 2, { steps: 5 });
    await h.sleep(3500);
    await h.shot("machine");
    h.mark("after machine click", { present: (await present(h)).filter((x) => /machine/.test(x.id)), pages: h.page.context().pages().length, url: new URL(h.page.url()).pathname });
    const mp = h.page.context().pages().at(-1);
    if (mp !== h.page) {
      await mp.waitForLoadState().catch(() => null);
      await mp.waitForTimeout(2500);
      await mp.screenshot({ path: `${h.dir}/machine-page.png` });
      h.mark("machine page", { path: new URL(mp.url()).pathname, host: new URL(mp.url()).host === new URL(h.page.url()).host });
    }
    let lastNote = -1;
    for (let i = 1; i <= 30; i++) {
      const b = await mp.getByTestId("machine-switch").first().boundingBox({ timeout: 3000 }).catch(() => null);
      if (!b) {
        h.mark("no switch", i);
        break;
      }
      await mp.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
      await mp.mouse.down();
      await mp.waitForTimeout(90);
      await mp.mouse.up();
      await mp.waitForTimeout(i < 4 ? 2000 : 900);
      const st = await mp.evaluate(() => ({ note: (document.querySelector("[data-testid=machine-note]")?.textContent ?? "").length, kids: document.querySelector("[data-testid=machine]")?.querySelectorAll("*").length ?? 0, text: (document.querySelector("[data-testid=machine]")?.textContent ?? "").trim().length }));
      if (i % 5 === 0 || st.note !== lastNote) await mp.screenshot({ path: `${h.dir}/switch-${i}.png` });
      lastNote = st.note;
      h.mark("switch " + i, { ...st, pocket: await plain(h) });
      if (st.note > 0) break;
    }
    if (lastNote > 0) {
      const look = async (label) => {
        const st = await mp.evaluate(() => ({ note: (document.querySelector("[data-testid=machine-note]")?.textContent ?? "").length, kids: document.querySelector("[data-testid=machine]")?.querySelectorAll("*").length ?? 0, url: location.pathname }));
        await mp.screenshot({ path: `${h.dir}/${label}.png` });
        h.mark(label, { ...st, pocket: await plain(h) });
      };
      await mp.waitForTimeout(15000);
      await look("left-off-15s");
      const note = await mp.evaluate(() => (document.querySelector("[data-testid=machine-note]")?.textContent ?? "").toLowerCase().match(/[a-z]+/g) ?? []);
      await mp.mouse.click(5, h.H - 10);
      await mp.waitForTimeout(300);
      await mp.keyboard.type(note.join(""), { delay: 140 });
      await mp.waitForTimeout(3000);
      await look("typed-note-joined");
      await mp.mouse.click(5, h.H - 10);
      await mp.keyboard.type(note.join(" "), { delay: 140 });
      await mp.waitForTimeout(3000);
      await look("typed-note-spaced");
    }
  }
  h.mark("pocket at end", await plain(h));
}

async function phoneFace(h) {
  await h.goto("/");
  await blurbStart(h);
  const pts = [
    [195, 740],
    [195, 690],
  ];
  for (const [k, pt] of pts.entries()) {
    const el = await h.page.evaluate(([x, y]) => {
      const e = document.elementFromPoint(x, y);
      return e && { tag: e.tagName, id: e.dataset?.testid ?? "", cls: String(e.className).slice(0, 40) };
    }, pt);
    h.mark("under finger " + k, el);
    for (let i = 0; i < 3; i++) {
      await h.tap(...pt);
      await h.sleep(150);
    }
    await h.sleep(1500);
    await h.shot("triple-" + k);
    const st = await h.page.evaluate(() => {
      const a = document.activeElement;
      return { tag: a?.tagName, type: a?.getAttribute("type"), mode: a?.getAttribute("inputmode"), vv: Math.round(visualViewport?.height ?? 0) };
    });
    h.mark("after triple tap " + k, st);
    if (st.tag === "INPUT" || st.tag === "TEXTAREA") {
      await h.type("moon", 160);
      await h.sleep(300);
      await h.page.keyboard.press("Enter");
      await h.sleep(2500);
      await h.shot("typed-moon");
      h.mark("pocket after moon", await plain(h));
      h.mark("moon box", await boxOf(h, "moon"));
      break;
    }
  }
}

async function homeSpeaker(h) {
  await h.goto("/");
  await blurbStart(h);
  const census = async (label) => {
    const r = await h.page.evaluate(() => {
      const out = { speakers: [], pouch: null };
      const walk = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.shadowRoot) walk(el.shadowRoot);
          const r = el.getBoundingClientRect();
          if (r.width < 2) continue;
          const cs = getComputedStyle(el);
          if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) continue;
          const b = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
          if (el.dataset?.testid === "sound-toggle") out.speakers.push(b);
          if (el.dataset?.testid === "pocket-pouch") out.pouch = b;
        }
      };
      walk(document);
      return out;
    });
    h.mark(label, r);
    await h.shot(label.replace(/\W+/g, "-"));
  };
  await census("home before any click");
  await h.click(300, 600, { steps: 5 });
  await h.sleep(1500);
  await census("home after a click on the sky");
  await h.page.mouse.click(5, h.H - 10);
  await h.type("moon", 140);
  await h.sleep(2500);
  await census("home after the moon word");
}

export const sessions = [
  { name: "bottom-word", audio: true, run: bottomWord },
  { name: "cookies", run: cookies },
];
export const machineOnly = [{ name: "machine", audio: true, run: bottomWord }];
