(() => {
  const end = new RegExp(document.currentScript.dataset.end);
  const score = new RegExp(document.currentScript.dataset.score);
  const bar = document.getElementById("statusbar");
  let value = 0;
  let over = false;
  new MutationObserver(() => {
    const text = bar.textContent;
    const found = text.match(score);
    if (found) value = Number(found[1]);
    if (end.test(text) && !over) arcadeScore(value);
    over = end.test(text);
  }).observe(bar, { childList: true, characterData: true, subtree: true });
})();
