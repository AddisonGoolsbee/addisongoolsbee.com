import { launch } from "./harness.mjs";

const b = await launch();
const page = await b.newPage({ viewport: { width: 800, height: 600 } });
await page.setContent(`<canvas id=c width=800 height=600 style="display:block"></canvas><script>
window.ev=[];document.getElementById('c').addEventListener('click',e=>e.target.requestPointerLock());
document.addEventListener('mousemove',e=>ev.push([!!document.pointerLockElement,e.movementX,e.movementY,e.clientX,e.clientY]));
document.addEventListener('pointerlockchange',()=>ev.push(['lock',!!document.pointerLockElement]));</script>`);
await page.mouse.move(400, 300);
await page.mouse.click(400, 300);
await page.waitForTimeout(500);
await page.mouse.move(450, 300, { steps: 5 });
await page.mouse.move(500, 320, { steps: 5 });
const cdp = await page.context().newCDPSession(page);
for (let i = 1; i <= 5; i++) await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 500 + i * 10, y: 320 });
await page.waitForTimeout(300);
console.log(JSON.stringify(await page.evaluate(() => window.ev)));
await b.close();
