import { createServer } from "node:http";
import { clientKey, createLimiter, DEFAULT_LIMITS } from "./limiter.js";

export const COUNTERS = ["highfive", "juggle"];
const SITE_ORIGIN = "https://addisongoolsbee.com";
const MAX_URL_LENGTH = 200;
const ROUTE = /^\/(get|hit)\/([a-z0-9-]{1,32})$/;
export const MOST_PER_HIT = 50;

const siteOnly = (origin) => origin === SITE_ORIGIN;

export function createHandler({ store, counters, clientIpHeader, allowOrigin = siteOnly, limits = DEFAULT_LIMITS, now = Date.now }) {
  const limiter = createLimiter(limits, now);
  const allowedOrigin = (req) => typeof req.headers.origin === "string" && allowOrigin(req.headers.origin, req);

  function send(req, res, status, body, headers = {}) {
    if (allowedOrigin(req)) res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      Vary: "Origin",
      ...headers,
    });
    res.end(body === undefined ? undefined : JSON.stringify(body));
  }

  function clientOf(req) {
    if (!clientIpHeader) return clientKey(req.socket.remoteAddress ?? "");
    const value = req.headers[clientIpHeader];
    if (typeof value !== "string" || !value.trim()) {
      console.warn(`Refused a hit without a ${clientIpHeader} header from ${req.socket.remoteAddress}`);
      return null;
    }
    return clientKey(value.split(",").at(-1).trim());
  }

  return function handle(req, res) {
    if (req.url.length > MAX_URL_LENGTH) return send(req, res, 414, { error: "URL too long" });
    const length = Number(req.headers["content-length"] ?? 0);
    if (req.headers["transfer-encoding"] || !Number.isFinite(length) || length > 0) {
      res.setHeader("Connection", "close");
      return send(req, res, 413, { error: "No request body allowed" });
    }

    const [path, search = ""] = req.url.split("?");
    if (path === "/health") {
      if (req.method !== "GET" && req.method !== "HEAD") return send(req, res, 405, { error: "Method not allowed" });
      return send(req, res, 200, { ok: true });
    }

    const match = path.match(ROUTE);
    if (!match || !counters.includes(match[2])) return send(req, res, 404, { error: "Not found" });
    const [, action, key] = match;
    const method = action === "get" ? "GET" : "POST";

    if (req.method === "OPTIONS") {
      if (!allowedOrigin(req)) return send(req, res, 403, { error: "Origin not allowed" });
      return send(req, res, 204, undefined, { "Access-Control-Allow-Methods": method, "Access-Control-Max-Age": "86400" });
    }
    if (req.method !== method && !(method === "GET" && req.method === "HEAD")) {
      return send(req, res, 405, { error: "Method not allowed" }, { Allow: method });
    }
    if (action === "get") return send(req, res, 200, { value: store.get(key) });

    if (!allowedOrigin(req)) return send(req, res, 403, { error: "Origin not allowed" });
    const n = new URLSearchParams(search).get("n");
    const fives = n === null ? 1 : /^[1-9][0-9]?$/.test(n) ? Number(n) : 0;
    if (fives < 1 || fives > MOST_PER_HIT) return send(req, res, 400, { error: `n must be a whole number from 1 to ${MOST_PER_HIT}` });
    const client = clientOf(req);
    if (!client) return send(req, res, 400, { error: "Unknown client address" });
    const verdict = limiter.take(client, fives);
    if (!verdict.ok) {
      return send(req, res, 429, { error: "Too many high fives", value: store.get(key) }, { "Retry-After": String(verdict.retryAfter) });
    }
    try {
      return send(req, res, 200, { value: store.hit(key, fives) });
    } catch (err) {
      console.error("Failed to save hit:", err);
      return send(req, res, 500, { error: "Could not save" });
    }
  };
}

export function createApp(options) {
  const server = createServer({ maxHeaderSize: 8192, requestTimeout: 10_000, headersTimeout: 10_000 }, createHandler(options));
  server.keepAliveTimeout = 5_000;
  server.maxRequestsPerSocket = 1000;
  return { server };
}
