import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs";
import "./vendor/sync-message.js";

onmessage = async ({ data: { channel, cmd, script, files, size: start } }) => {
  let size = start;
  let pending = new Uint8Array(0);
  let leaving = false;
  const encoder = new TextEncoder();
  const py = await loadPyodide();
  const out = { isatty: true, getTerminalSize: () => size, write: (bytes) => (postMessage({ out: bytes.slice() }), bytes.length) };
  py.setStdout(out);
  py.setStderr(out);
  py.setStdin({
    isatty: true,
    read(buffer) {
      if (!pending.length) {
        const id = syncMessage.uuidv4();
        postMessage({ want: id });
        let message;
        try {
          message = syncMessage.readMessage(channel, id);
        } catch (error) {
          if (error.name !== "NetworkError") throw error;
          leaving = true;
          throw { code: "EIO" };
        }
        size = message.size;
        pending = encoder.encode(message.keys);
      }
      const n = Math.min(buffer.length, pending.length);
      buffer.set(pending.subarray(0, n));
      pending = pending.subarray(n);
      return n;
    },
  });
  py.FS.mkdirTree("/game");
  for (const url of files) py.FS.writeFile(`/game/${url.split("/").pop()}`, new Uint8Array(await (await fetch(url)).arrayBuffer()));
  self.status = (state) => postMessage({ state });
  try {
    py.runPython(`import sys\nsys.path.insert(0, "/game")\nimport shim\nshim.run(${JSON.stringify(script)}, ${JSON.stringify(cmd)})`);
  } catch (error) {
    if (!leaving) throw error;
  }
};
