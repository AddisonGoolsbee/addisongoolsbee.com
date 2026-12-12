#!/usr/bin/env node
import http from "node:http";
import { join } from "node:path";

const [cmd, arg] = process.argv.slice(2);
const dir = process.env.PLAYTEST_DIR ?? process.cwd();
const body = { cmd };
if (cmd === "act") body.steps = JSON.parse(arg ?? "[]");

const req = http.request({ socketPath: join(dir, "sock"), path: "/", method: "POST", headers: { "content-type": "application/json" } }, (res) => {
  let out = "";
  res.on("data", (c) => (out += c));
  res.on("end", () => {
    process.stdout.write(out + "\n");
  });
});
req.on("error", (e) => {
  process.stdout.write(JSON.stringify({ error: e.message }) + "\n");
  process.exit(1);
});
req.end(JSON.stringify(body));
