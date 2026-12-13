export const moonFree = () => {
  const s = document.querySelector<HTMLElement>('canvas[data-testid="moon"]')?.dataset.state;
  return s === "flying" || s === "held";
};
