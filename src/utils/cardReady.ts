const CARD = "[data-testid=blurb]";

export function cardReady(sky: HTMLElement): Promise<HTMLElement> {
  const settled = (card: HTMLElement) =>
    Promise.all(
      card
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished),
    ).then(() => card);
  const now = sky.querySelector<HTMLElement>(CARD);
  if (now) return settled(now);
  return new Promise((resolve) => {
    const watch = new MutationObserver(() => {
      const card = sky.querySelector<HTMLElement>(CARD);
      if (!card) return;
      watch.disconnect();
      resolve(settled(card));
    });
    watch.observe(sky, { childList: true, subtree: true });
  });
}
