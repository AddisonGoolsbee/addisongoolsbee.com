const CHANNEL = "site:total-reset";
const settled = (r: IDBOpenDBRequest) => new Promise<void>((done) => (r.onsuccess = r.onerror = r.onblocked = () => done()));

async function forgetAll() {
  const jar = Object.getOwnPropertyDescriptor(Document.prototype, "cookie")!;
  Storage.prototype.setItem = () => {};
  Object.defineProperty(document, "cookie", { configurable: true, get: () => jar.get!.call(document), set: () => {} });
  for (const k of Object.keys(localStorage)) localStorage.removeItem(k);
  sessionStorage.clear();
  for (const c of String(jar.get!.call(document)).split(";")) {
    const name = c.split("=")[0].trim();
    if (name) jar.set!.call(document, `${name}=; path=/; max-age=0`);
  }
  const [dbs, stores] = await Promise.all([indexedDB.databases(), caches.keys()]);
  await Promise.all([...dbs.flatMap((d) => (d.name ? [settled(indexedDB.deleteDatabase(d.name))] : [])), ...stores.map((k) => caches.delete(k))]);
}

let line: BroadcastChannel | undefined;

export async function totalReset() {
  line?.postMessage("reset");
  await forgetAll();
  location.replace("/");
}

export function followTotalResets() {
  line = new BroadcastChannel(CHANNEL);
  line.onmessage = () => void forgetAll().then(() => location.replace("/"));
  return () => {
    line?.close();
    line = undefined;
  };
}
