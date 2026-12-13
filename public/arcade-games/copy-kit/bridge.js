(() => {
  const post = (message) => parent.postMessage(message, location.origin);
  addEventListener("keydown", (e) => e.key === "Escape" && post({ arcade: "exit" }), true);
  window.arcadeScore = (score) => post({ arcade: "score", score: Math.round(score * 100) / 100 });
})();
