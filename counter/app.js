import { createServer } from "node:http";
import { clientKey, createLimiter, DEFAULT_LIMITS } from "./limiter.js";

const SITE_ORIGINS = new Set(["https://addisongoolsbee.com"]);
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d{1,5}$/;
const MAX_URL_LENGTH = 200;
const ROUTE = /^\/(get|hit)\/([a-z0-9-]{1,32})$/;

export function allowedOrigin(origin) {
  return typeof origin === "string" && (SITE_ORIGINS.has(origin) || DEV_ORIGIN.test(origin));
}

export function createApp({ store, counters, clientIpHeader, limits = DEFAULT_LIMITS, now = Date.now }) {
  const limiter = createLimiter(limits, now);

  function send(req, res, status, body, headers = {}) {
    const origin = req.headers.origin;
    if (allowedOrigin(origin)) res.setHeader("Access-Control-Allow-Origin", origin);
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
    const ip = clientIpHeader ? req.headers[clientIpHeader] : req.socket.remoteAddress;
    return typeof ip === "string" ? clientKey(ip.trim()) : null;
  }

  function handle(req, res) {
    if (req.url.length > MAX_URL_LENGTH) return send(req, res, 414, { error: "URL too long" });
    const length = Number(req.headers["content-length"] ?? 0);
    if (req.headers["transfer-encoding"] || !Number.isFinite(length) || length > 0) {
      res.setHeader("Connection", "close");
      return send(req, res, 413, { error: "No request body allowed" });
    }

    const path = req.url.split("?")[0];
    if (path === "/health") {
      if (req.method !== "GET" && req.method !== "HEAD") return send(req, res, 405, { error: "Method not allowed" });
      return send(req, res, 200, { ok: true });
    }

    const match = path.match(ROUTE);
    if (!match || !counters.includes(match[2])) return send(req, res, 404, { error: "Not found" });
    const [, action, key] = match;
    const method = action === "get" ? "GET" : "POST";

    if (req.method === "OPTIONS") {
      if (!allowedOrigin(req.headers.origin)) return send(req, res, 403, { error: "Origin not allowed" });
      return send(req, res, 204, undefined, { "Access-Control-Allow-Methods": method, "Access-Control-Max-Age": "86400" });
    }
    if (req.method !== method && !(method === "GET" && req.method === "HEAD")) {
      return send(req, res, 405, { error: "Method not allowed" }, { Allow: method });
    }
    if (action === "get") return send(req, res, 200, { value: store.get(key) });

    if (!allowedOrigin(req.headers.origin)) return send(req, res, 403, { error: "Origin not allowed" });
    const client = clientOf(req);
    if (!client) return send(req, res, 400, { error: "Unknown client address" });
    const verdict = limiter.take(client);
    if (!verdict.ok) {
      return send(req, res, 429, { error: "Too many high fives", value: store.get(key) }, { "Retry-After": String(verdict.retryAfter) });
    }
    try {
      return send(req, res, 200, { value: store.hit(key) });
    } catch (err) {
      console.error("Failed to save hit:", err);
      return send(req, res, 500, { error: "Could not save" });
    }
  }

  const server = createServer({ maxHeaderSize: 8192, requestTimeout: 10_000, headersTimeout: 10_000 }, handle);
  server.keepAliveTimeout = 5_000;
  server.maxRequestsPerSocket = 1000;
  return { server, limiter };
}
