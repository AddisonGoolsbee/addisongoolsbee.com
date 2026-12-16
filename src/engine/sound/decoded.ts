const decodeEarly = (url: string) =>
  fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      return r.arrayBuffer();
    })
    .then((a) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(a));

const cache = new Map<string, Promise<AudioBuffer>>();

export function decoded(url: string) {
  let b = cache.get(url);
  if (!b) cache.set(url, (b = decodeEarly(url)));
  return b;
}
