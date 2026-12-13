export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const reader = (page, id) => {
  const el = page.locator(`[data-testid=${id}]`);
  return () => el.evaluate((e) => ({ ...e.dataset }));
};
