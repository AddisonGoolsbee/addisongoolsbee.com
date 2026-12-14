import { isIPv4, isIPv6 } from "node:net";

export const DEFAULT_LIMITS = {
  burst: { capacity: 60, perSecond: 20 },
  sustained: { capacity: 20_000, perSecond: 20_000 / 3600 },
  global: { capacity: 100_000, perSecond: 100_000 / 3600 },
  maxClients: 50_000,
};

function refill(bucket, rule, t) {
  bucket.tokens = Math.min(rule.capacity, bucket.tokens + ((t - bucket.t) / 1000) * rule.perSecond);
  bucket.t = t;
}

function full(rule, t) {
  return { tokens: rule.capacity, t };
}

export function clientKey(ip) {
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  if (isIPv4(ip)) return ip;
  if (!isIPv6(ip)) return null;
  const [head, tail = ""] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = ip.includes("::") ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right] : left;
  return `${groups.slice(0, 4).map((g) => Number.parseInt(g, 16).toString(16)).join(":")}::/64`;
}

export function createLimiter(limits = DEFAULT_LIMITS, now = Date.now) {
  const clients = new Map();
  const global = full(limits.global, now());

  return {
    take(key, fives = 1) {
      const t = now();
      let client = clients.get(key);
      if (client) clients.delete(key);
      else client = { burst: full(limits.burst, t), sustained: full(limits.sustained, t) };
      clients.set(key, client);
      if (clients.size > limits.maxClients) clients.delete(clients.keys().next().value);

      refill(client.burst, limits.burst, t);
      refill(client.sustained, limits.sustained, t);
      refill(global, limits.global, t);
      const buckets = [client.burst, client.sustained, global];
      const costs = [1, fives, fives];
      if (buckets.some((b, i) => b.tokens < costs[i])) {
        const rules = [limits.burst, limits.sustained, limits.global];
        const wait = Math.max(...buckets.map((b, i) => (b.tokens < costs[i] ? (costs[i] - b.tokens) / rules[i].perSecond : 0)));
        return { ok: false, retryAfter: Math.ceil(wait) };
      }
      buckets.forEach((b, i) => (b.tokens -= costs[i]));
      return { ok: true };
    },
    get size() {
      return clients.size;
    },
  };
}
