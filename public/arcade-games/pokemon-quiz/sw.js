importScripts("term/vendor/sync-message.js");

const listener = syncMessage.serviceWorkerFetchListener();
addEventListener("install", () => skipWaiting());
addEventListener("activate", (e) => e.waitUntil(clients.claim()));
addEventListener("message", (e) => e.waitUntil(clients.claim()));
addEventListener("fetch", listener);
