(async () => {
  const game = document.body.dataset;
  const params = new URLSearchParams(location.search);
  const box = document.getElementById("term");
  const term = new Terminal({
    convertEol: true,
    cursorBlink: params.get("reduced") !== "1",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    theme: { background: "#04060d", foreground: "#e8edff", cursor: "#ffcf3f", cursorAccent: "#04060d", selectionBackground: "#303f6f" },
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.open(box);
  const resize = () => {
    term.options.fontSize = Math.max(11, Math.floor(box.clientHeight / 22));
    fit.fit();
  };
  resize();
  new ResizeObserver(resize).observe(box);
  term.write(`$ ${game.cmd}\r\n`);

  addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      parent.postMessage({ arcade: "exit" }, location.origin);
    },
    true,
  );
  addEventListener("focus", () => term.focus());

  let keys = "";
  let want = null;
  const size = () => ({ rows: term.rows, columns: term.cols });
  const send = (data) => {
    keys += data;
    if (!want) return;
    syncMessage.writeMessage(channel, { keys, size: size() }, want);
    keys = "";
    want = null;
  };
  term.onData(send);

  if (params.get("touch") === "1") {
    const pad = { up: ["↑", "\x1b[A"], down: ["↓", "\x1b[B"], dot: ["•", "."], dash: ["−", "-"], back: ["⌫", "\x7f"], enter: ["⏎", "\r"], end: ["end", "\x03"] };
    const row = document.createElement("div");
    row.id = "keys";
    for (const name of game.keys.split(" ")) {
      const [label, data] = pad[name];
      const button = document.createElement("button");
      button.textContent = label;
      button.dataset.key = name;
      button.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        send(data);
      });
      row.append(button);
    }
    document.body.append(row);
    document.body.classList.add("touch");
  }

  const registration = await navigator.serviceWorker.register("sw.js");
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    const claimed = new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
    registration.active.postMessage("claim");
    await claimed;
  }
  const channel = syncMessage.makeChannel({ serviceWorker: { scope: registration.scope } });

  const worker = new Worker("term/worker.js", { type: "module" });
  addEventListener("pagehide", () => worker.terminate());
  worker.onmessage = ({ data }) => {
    if (data.out) term.write(data.out);
    if (data.state) box.dataset.state = data.state;
    if (data.want) {
      want = data.want;
      if (keys) send("");
    }
  };
  const files = [...game.files.split(" "), "term/shim.py"].map((file) => new URL(file, location.href).href);
  worker.postMessage({ channel, cmd: game.cmd, script: game.script, files, size: size() });
  term.focus();
})();
