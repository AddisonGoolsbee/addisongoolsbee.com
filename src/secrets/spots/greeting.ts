const editable = (el: Element | null) => !!el?.closest('input, textarea, [contenteditable="true"]');

export function selectGreeting() {
  const key = (e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "a" || editable(document.activeElement)) return;
    const el = document.querySelector("[data-greeting]");
    if (!el) return;
    e.preventDefault();
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  };
  window.addEventListener("keydown", key);
  return () => window.removeEventListener("keydown", key);
}
