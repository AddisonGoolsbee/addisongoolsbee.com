(() => {
  const S = (window.__sheets = {});
  const scenes = new Map();
  let T;
  const tiles = [];

  S.init = async () => {
    const url = performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .find((n) => /\/deps\/three\.js(\?|$)/.test(n));
    if (!url) throw new Error("three dep not found");
    T = await import(url);
    const proto = T.Object3D.prototype;
    const orig = proto.onBeforeRender;
    proto.onBeforeRender = function (renderer, scene, camera) {
      if (this.isScene) scenes.set(this, { renderer, camera, at: performance.now() });
      return orig.apply(this, arguments);
    };
    await new Promise((r) => setTimeout(r, 600));
    return scenes.size;
  };

  const visibleMat = (m) => {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    return mats.some((x) => x && x.visible !== false && !(x.opacity === 0 && x.transparent));
  };
  const isSolid = (o) => o.isMesh && visibleMat(o) && !o.isSprite;
  const tris = (o) => {
    let n = 0;
    o.traverse((m) => {
      if (!isSolid(m) || !m.geometry) return;
      const g = m.geometry;
      const c = g.index ? g.index.count : g.getAttribute("position")?.count ?? 0;
      n += (Math.min(c, g.drawRange.count) / 3) * (m.isInstancedMesh ? m.count : 1);
    });
    return Math.round(n);
  };
  const meshes = (o) => {
    let n = 0;
    o.traverse((m) => isSolid(m) && n++);
    return n;
  };

  let pinned = null;
  function main() {
    if (pinned) return { scene: pinned, ...scenes.get(pinned) };
    let best = null;
    let bestN = -1;
    const now = performance.now();
    for (const [scene, cap] of scenes) {
      if (now - cap.at > 3000) continue;
      const n = meshes(scene);
      if (n > bestN) {
        best = { scene, ...cap };
        bestN = n;
      }
    }
    if (!best) throw new Error("no scene rendered");
    pinned = best.scene;
    return best;
  }

  function points(o) {
    const out = [];
    const v = new T.Vector3();
    o.updateWorldMatrix(true, true);
    o.traverse((m) => {
      if (!isSolid(m) || !m.geometry) return;
      if ([m.material].flat().every((x) => x.blending === T.AdditiveBlending)) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox;
      if (!b || b.isEmpty()) return;
      const inst = m.isInstancedMesh ? m.count : 1;
      const im = new T.Matrix4();
      for (let k = 0; k < inst; k++) {
        const mw = m.matrixWorld.clone();
        if (m.isInstancedMesh) {
          m.getMatrixAt(k, im);
          mw.multiply(im);
        }
        for (let i = 0; i < 8; i++) {
          v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(mw);
          out.push(v.clone());
        }
      }
    });
    return out;
  }

  function pathOf(o, root) {
    const p = [];
    while (o && o !== root) {
      p.unshift(o.parent ? o.parent.children.indexOf(o) : 0);
      o = o.parent;
    }
    return p.join(".");
  }
  S.byPath = (path) => {
    let o = main().scene;
    for (const i of path.split(".").filter(Boolean)) o = o.children[Number(i)];
    return o;
  };

  S.near = (x, y, z, r) => {
    const at = new T.Vector3(x, y, z);
    const out = [];
    main().scene.traverse((m) => {
      if (!m.isMesh || !m.geometry) return;
      const pts = points(m);
      if (!pts.length) return;
      const c = new T.Box3().setFromPoints(pts).getCenter(new T.Vector3());
      if (c.distanceTo(at) < r) out.push(`${pathOf(m, main().scene)} tris=${tris(m)} vis=${m.visible} c=${c.toArray().map((v) => v.toFixed(2))}`);
    });
    return out.join("\n");
  };

  S.list = (o = {}) => {
    const { scene } = main();
    const max = o.max ?? 25;
    const min = o.min ?? 0.12;
    const items = [];
    const seen = new Map();
    const visit = (obj, depth) => {
      if (!obj.visible && !o.hidden) return;
      if (obj.isLight || obj.isCamera) return;
      const pts = points(obj);
      if (!pts.length) return;
      const box = new T.Box3().setFromPoints(pts);
      const size = box.getSize(new T.Vector3());
      const diag = size.length();
      if (diag > max && obj.children.length && depth < 6) {
        for (const c of obj.children) visit(c, depth + 1);
        return;
      }
      if (diag < min || diag > max * 4) return;
      const t = tris(obj);
      const sig = `${t}|${meshes(obj)}|${obj.children.length}`;
      if (seen.has(sig)) {
        seen.get(sig).copies++;
        return;
      }
      const it = { path: pathOf(obj, scene), name: obj.name || "", type: obj.type, tris: t, meshes: meshes(obj), size: [size.x, size.y, size.z].map((x) => +x.toFixed(2)), copies: 1 };
      seen.set(sig, it);
      items.push(it);
    };
    for (const c of scene.children) visit(c, 0);
    return items;
  };

  S.stats = () => {
    const { scene, renderer, camera } = main();
    const before = { autoReset: renderer.info.autoReset, autoClear: renderer.autoClear, target: renderer.getRenderTarget() };
    renderer.info.autoReset = false;
    renderer.info.reset();
    renderer.autoClear = true;
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    const r = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, sceneMeshes: meshes(scene), sceneTris: tris(scene) };
    renderer.info.autoReset = before.autoReset;
    renderer.autoClear = before.autoClear;
    renderer.setRenderTarget(before.target);
    return r;
  };

  function frameFor(obj, upMode) {
    const pts = points(obj);
    const box = new T.Box3().setFromPoints(pts);
    const center = box.getCenter(new T.Vector3());
    const wq = obj.getWorldQuaternion(new T.Quaternion());
    let up;
    if (upMode === "radial") up = center.clone().normalize();
    else if (upMode === "local") up = new T.Vector3(0, 1, 0).applyQuaternion(wq);
    else if (upMode === "local-z") up = new T.Vector3(0, 0, -1).applyQuaternion(wq);
    else up = new T.Vector3(0, 1, 0);
    let fwd = new T.Vector3(0, upMode === "local-z" ? 1 : 0, upMode === "local-z" ? 0 : 1).applyQuaternion(wq);
    fwd.addScaledVector(up, -fwd.dot(up));
    if (fwd.lengthSq() < 1e-4) fwd = new T.Vector3(1, 0, 0).addScaledVector(up, -up.x);
    fwd.normalize();
    const right = new T.Vector3().crossVectors(up, fwd).normalize();
    let lo = Infinity;
    let hi = -Infinity;
    let rad = 0;
    for (const p of pts) {
      const d = p.clone().sub(center);
      const h = d.dot(up);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
      rad = Math.max(rad, d.addScaledVector(up, -h).length());
    }
    const axis = center.clone();
    const base = axis.clone().addScaledVector(up, lo);
    return { up, fwd, right, base, height: hi - lo, rad, mid: axis.clone().addScaledVector(up, (lo + hi) / 2) };
  }

  const neutral = () => ({
    ground: new T.MeshBasicMaterial({ color: new T.Color(0x3a4058) }),
    ring: new T.MeshBasicMaterial({ color: new T.Color(0x4f556e) }),
    figure: new T.MeshBasicMaterial({ color: new T.Color(0x8890a8) }),
  });

  function withIsolation(obj, frame, fn, o = {}) {
    const { scene, renderer, camera } = main();
    const keep = new Set();
    for (let p = obj; p; p = p.parent) keep.add(p);
    obj.traverse((c) => keep.add(c));
    const saved = [];
    const lights = [];
    scene.traverseVisible((c) => c.isLight && lights.push(c));
    if (!o.context) {
      scene.traverse((c) => {
        if (keep.has(c) || c.isLight) return;
        saved.push([c, c.visible]);
        c.visible = false;
      });
    }
    const extras = new T.Group();
    if (!o.context) {
      for (const l of lights) {
        if (keep.has(l)) continue;
        const copy = l.clone(false);
        l.updateWorldMatrix(true, false);
        l.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
        if (l.target) {
          const t = new T.Object3D();
          l.target.getWorldPosition(t.position);
          extras.add(t);
          copy.target = t;
        }
        extras.add(copy);
      }
      const m = neutral();
      const disc = new T.Mesh(new T.CircleGeometry(Math.max(4, frame.rad * 3), 48), m.ground);
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), frame.up);
      disc.quaternion.copy(q);
      disc.position.copy(frame.base).addScaledVector(frame.up, -0.005);
      const mark = new T.Mesh(new T.RingGeometry(0.98, 1.0, 64), m.ring);
      mark.quaternion.copy(q);
      mark.position.copy(frame.base).addScaledVector(frame.up, -0.002);
      const fig = new T.Mesh(new T.CapsuleGeometry(0.3, 1.75 - 0.6, 4, 10), m.figure);
      fig.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), frame.up);
      fig.position.copy(frame.base).addScaledVector(frame.right, frame.rad + 0.8).addScaledVector(frame.up, 0.875);
      const eye = new T.Mesh(new T.SphereGeometry(0.06, 8, 6), m.ring);
      eye.position.copy(frame.base).addScaledVector(frame.right, frame.rad + 0.8).addScaledVector(frame.up, 1.62).addScaledVector(frame.fwd, 0.28);
      extras.add(disc, mark, fig, eye);
    }
    scene.add(extras);
    const bg = scene.background;
    const fog = scene.fog;
    if (!o.context) {
      scene.background = new T.Color(0x141a33);
      scene.fog = null;
    }
    const state = { autoClear: renderer.autoClear, target: renderer.getRenderTarget(), scissor: renderer.getScissorTest() };
    renderer.autoClear = true;
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    try {
      return fn(scene, renderer, camera);
    } finally {
      renderer.autoClear = state.autoClear;
      renderer.setRenderTarget(state.target);
      renderer.setScissorTest(state.scissor);
      scene.background = bg;
      scene.fog = fog;
      scene.remove(extras);
      extras.traverse((c) => c.geometry?.dispose());
      for (const [c, v] of saved) c.visible = v;
    }
  }

  function cam(world, frame, az, dist, eye, aspect, fov = 50, target) {
    const c = new T.PerspectiveCamera(fov, aspect, 0.03, 4000);
    c.layers.mask = world.layers.mask;
    const dir = frame.fwd.clone().multiplyScalar(Math.cos(az)).addScaledVector(frame.right, Math.sin(az));
    c.position.copy(frame.base).addScaledVector(dir, frame.rad + dist).addScaledVector(frame.up, eye);
    c.up.copy(frame.up);
    c.lookAt(target ?? frame.mid);
    c.updateMatrixWorld();
    return c;
  }

  const views = (frame) => {
    const big = Math.max(frame.rad * 2, frame.height);
    const far = Math.min(30, Math.max(3, big * 1.4));
    const near = Math.max(0.6, big * 0.55);
    const eyeFar = Math.max(1.62, frame.height * 0.75);
    return [
      ["front-left, player distance", 0.6, far, eyeFar],
      ["back-right", 0.6 + (2 * Math.PI) / 3, far, eyeFar],
      ["side", 0.6 + (4 * Math.PI) / 3, far, eyeFar],
      ["close", 0.25, near, Math.max(1.62, frame.height + 0.3)],
    ];
  };

  S.tree = (path, depth = 2) => {
    const out = [];
    const walk = (o, p, d) => {
      out.push(`${p} ${o.type} ${o.name || ""} vis=${o.visible} tris=${tris(o)} meshes=${meshes(o)}`);
      if (d < depth) o.children.forEach((c, i) => walk(c, p ? `${p}.${i}` : String(i), d + 1));
    };
    walk(S.byPath(path), path, 0);
    return out.join("\n");
  };

  S.sheet = (path, o = {}) => {
    const obj = S.byPath(path);
    const shown = obj.visible;
    obj.visible = true;
    try {
      return sheetOf(obj, path, o);
    } finally {
      obj.visible = shown;
    }
  };

  function sheetOf(obj, path, o) {
    const frame = frameFor(o.frame ? S.byPath(o.frame) : obj, o.up ?? "y");
    const W = 1280;
    const H = 800;
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const g = out.getContext("2d");
    g.fillStyle = "#05070f";
    g.fillRect(0, 0, W, H);
    withIsolation(obj, frame, (scene, renderer, world) => {
      const el = renderer.domElement;
      const aspect = el.width / el.height;
      views(frame).forEach(([label, az, dist, eye], i) => {
        const c = cam(world, frame, (o.az ?? 0) + az, dist, eye, aspect);
        renderer.setViewport(0, 0, el.width / renderer.getPixelRatio(), el.height / renderer.getPixelRatio());
        renderer.render(scene, c);
        const tw = W / 2;
        const th = H / 2;
        const x = (i % 2) * tw;
        const y = Math.floor(i / 2) * th;
        const k = Math.min(tw / el.width, th / el.height);
        const dw = el.width * k;
        const dh = el.height * k;
        g.drawImage(el, x + (tw - dw) / 2, y + (th - dh) / 2, dw, dh);
        g.fillStyle = "#e8edff";
        g.font = "14px sans-serif";
        g.fillText(label, x + 8, y + th - 10);
      });
    });
    g.fillStyle = "#ffcf3f";
    g.font = "bold 18px sans-serif";
    g.fillText(`${o.title ?? path}  ${tris(obj)} tris  ${meshes(obj)} meshes  h ${frame.height.toFixed(2)} m  w ${(frame.rad * 2).toFixed(2)} m`, 10, 24);
    g.strokeStyle = "#303f6f";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(W / 2, 0);
    g.lineTo(W / 2, H);
    g.moveTo(0, H / 2);
    g.lineTo(W, H / 2);
    g.stroke();
    tiles.push(out);
    return out.toDataURL("image/png");
  }

  S.page = (from, to, cols = 3) => {
    const list = tiles.slice(from, to);
    const tw = 640;
    const th = 400;
    const rows = Math.ceil(list.length / cols);
    const c = document.createElement("canvas");
    c.width = tw * cols;
    c.height = th * rows;
    const g = c.getContext("2d");
    g.fillStyle = "#000";
    g.fillRect(0, 0, c.width, c.height);
    list.forEach((t, i) => g.drawImage(t, (i % cols) * tw, Math.floor(i / cols) * th, tw, th));
    return c.toDataURL("image/png");
  };

  S.inplace = (path, o = {}) => {
    const obj = S.byPath(path);
    const shown = obj.visible;
    const was = [obj.position.clone(), obj.quaternion.clone()];
    obj.visible = true;
    if (o.moveTo) {
      const target = S.byPath(o.moveTo);
      target.updateWorldMatrix(true, false);
      const q = target.getWorldQuaternion(new T.Quaternion());
      obj.position.copy(target.getWorldPosition(new T.Vector3())).addScaledVector(new T.Vector3(0, 1, 0).applyQuaternion(q), o.lift ?? 0);
      obj.quaternion.copy(q);
      obj.updateMatrixWorld(true);
    }
    try {
      return inplaceOf(obj, o);
    } finally {
      obj.visible = shown;
      obj.position.copy(was[0]);
      obj.quaternion.copy(was[1]);
      obj.updateMatrixWorld(true);
    }
  };

  function inplaceOf(obj, o) {
    const frame = frameFor(o.frame ? S.byPath(o.frame) : obj, o.up ?? "y");
    return withIsolation(
      obj,
      frame,
      (scene, renderer, world) => {
        const el = renderer.domElement;
        const big = Math.max(frame.rad * 2, frame.height);
        const c = cam(world, frame, o.az ?? 0.6, o.dist ?? Math.min(20, Math.max(2.5, big * 1.2)), o.eye ?? 1.62, el.width / el.height, world.fov ?? 60);
        if (o.camAt) {
          c.position.set(...o.camAt);
          c.lookAt(frame.mid);
          c.updateMatrixWorld();
        }
        renderer.setViewport(0, 0, el.width / renderer.getPixelRatio(), el.height / renderer.getPixelRatio());
        renderer.render(scene, c);
        return el.toDataURL("image/png");
      },
      { context: true },
    );
  }
})();
