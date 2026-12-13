const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function play(page, { deadline, note, game }) {
  const cdp = await page.context().newCDPSession(page);
  const box = await game.boundingBox();
  const right = { x: box.x + box.width * 0.85, y: box.y + box.height * 0.85 };
  const left = { x: box.x + box.width * 0.2, y: box.y + box.height * 0.85 };
  const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  const hold = (on) => (on ? touch("touchStart", [{ ...right, id: 1 }]) : touch("touchEnd", []));
  const lean = async (dx) => {
    await touch("touchStart", [{ ...left, id: 2 }]);
    for (let i = 1; i <= 6; i++) {
      await touch("touchMove", [{ x: left.x + (dx * i) / 6, y: left.y, id: 2 }]);
      await wait(30);
    }
    await touch("touchEnd", []);
  };
  let jumps = 0;
  while (Date.now() < deadline) {
    await lean(jumps % 2 ? -box.width * 0.12 : box.width * 0.12);
    await hold(true);
    await wait(900);
    await hold(false);
    jumps++;
    await wait(1400);
    note(`jump ${jumps}: height ${await game.getAttribute("data-height")} aim ${await game.getAttribute("data-aim")} mode ${await game.getAttribute("data-mode")}`);
  }
  return { jumps, peak: Number(await game.getAttribute("data-peak")) };
}
