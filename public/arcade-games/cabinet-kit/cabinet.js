(() => {
  const me = document.currentScript.dataset;
  const touch = new URLSearchParams(location.search).get("touch") === "1";
  const KEYS = { Space: [" ", 32], Enter: ["Enter", 13], ArrowUp: ["ArrowUp", 38], ArrowLeft: ["ArrowLeft", 37], ArrowDown: ["ArrowDown", 40], ArrowRight: ["ArrowRight", 39] };

  addEventListener("keydown", (e) => e.key === "Escape" && parent.postMessage({ arcade: "exit" }, location.origin), true);

  const key = (type, code) => {
    const [k, keyCode] = KEYS[code] ?? [code.slice(3).toLowerCase(), code.charCodeAt(3)];
    document.body.dispatchEvent(new KeyboardEvent(type, { key: k, code, keyCode, which: keyCode, bubbles: true, cancelable: true }));
  };

  let zoom = 0;
  const fit = () => {
    const el = document.querySelector(me.fit);
    Object.assign(el.style, { position: "absolute", left: "50%", top: "50%", margin: "0", translate: "-50% -50%", zoom: 1 });
    const next = Math.min(innerWidth / el.offsetWidth, innerHeight / el.offsetHeight);
    el.style.zoom = next;
    if (next === zoom) return;
    zoom = next;
    dispatchEvent(new Event("resize"));
  };

  const hold = (el, codes) => {
    let down = new Set();
    const set = (next) => {
      down.forEach((c) => next.has(c) || key("keyup", c));
      next.forEach((c) => down.has(c) || key("keydown", c));
      down = next;
    };
    const at = (e) => {
      if (codes.length === 1) return set(new Set(codes));
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      const [up, left, down, right] = codes;
      set(new Set([y < -0.15 && up, x < -0.15 && left, y > 0.15 && down, x > 0.15 && right].filter(Boolean)));
    };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      at(e);
    });
    el.addEventListener("pointermove", (e) => el.hasPointerCapture(e.pointerId) && at(e));
    for (const end of ["pointerup", "pointercancel"]) el.addEventListener(end, () => set(new Set()));
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) el.addEventListener(type, (e) => e.stopPropagation());
  };

  const pad = () => {
    const s = Math.round(Math.max(40, Math.min(innerWidth, innerHeight) * 0.17));
    const box = (css) => {
      const el = document.createElement("div");
      el.style.cssText = `position:fixed;z-index:9999;touch-action:none;user-select:none;-webkit-user-select:none;${css}`;
      document.body.append(el);
      return el;
    };
    const stick = box(`left:${s * 0.3}px;bottom:${s * 0.3}px;width:${s * 2.2}px;height:${s * 2.2}px;border-radius:50%;background:radial-gradient(circle,#ffffff40 0 22%,#ffffff1c 23% 100%);border:2px solid #ffffff55`);
    hold(stick, me.pad.split(" "));
    (me.buttons ?? "").split(" ").filter(Boolean).forEach((code, i, all) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const b = box(`right:${s * 0.3 + col * s * 1.15}px;bottom:${s * 0.3 + row * s * 1.15 + (col ? s * 0.5 : 0)}px;width:${s}px;height:${s}px;border-radius:50%;background:${["#ffcf3f", "#2dd4bf", "#ff7aa8", "#9b8cff"][i % 4]}66;border:2px solid #ffffff66`);
      hold(b, [code]);
      b.dataset.key = all[i];
    });
  };

  const aim = () => {
    document.documentElement.style.touchAction = "none";
    const send = (type, e) => {
      const target = document.elementFromPoint(e.clientX, e.clientY) ?? document.body;
      target.dispatchEvent(new MouseEvent(type, { clientX: e.clientX, clientY: e.clientY, button: 0, buttons: type === "mouseup" ? 0 : 1, bubbles: true, cancelable: true }));
    };
    addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch") return;
      e.preventDefault();
      send("mousemove", e);
      send("mousedown", e);
    });
    addEventListener("pointermove", (e) => e.pointerType === "touch" && send("mousemove", e));
    for (const end of ["pointerup", "pointercancel"]) addEventListener(end, (e) => e.pointerType === "touch" && send("mouseup", e));
  };

  const ready = () => {
    if (me.fit) {
      addEventListener("resize", fit);
      fit();
    }
    if (touch && me.pad) pad();
    if (touch && me.aim !== undefined) aim();
  };
  addEventListener("load", ready);
})();
