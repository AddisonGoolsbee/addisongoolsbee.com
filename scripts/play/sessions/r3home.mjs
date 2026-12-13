import { centre } from "./common.mjs";
import { sessions as home } from "./home.mjs";
import { sessions as r2home } from "./r2home.mjs";
import { sessions as moon } from "./moon.mjs";
import { sessions as secrets2 } from "./r2secrets2.mjs";
import { sessions as party } from "./r2party.mjs";

const pick = (list, name, as) => ({ ...list.find((s) => s.name === name), name: as ?? name });

async function recursion(h) {
  await h.goto("/");
  await h.sleep(6000);
  const ch = (await h.census("home")).find((i) => i.text === "changelog");
  await h.click(...centre(ch));
  await h.sleep(2500);
  await h.shot("changelog");
  const cands = (await h.census("changelog")).filter((i) => /1\.3/.test(i.text + i.label));
  h.mark("current candidates", cands.slice(0, 6).map((c) => ({ text: c.text.slice(0, 80), id: c.id, box: c.box })));
  for (let n = 1; n <= 106; n++) {
    const c = (await h.census()).filter((i) => /1\.3/.test(i.text + i.label)).sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3]);
    const target = c.find((i) => i.box[2] > 60 && i.box[3] > 30) ?? c[0];
    if (!target) {
      h.mark("no current card at", n);
      await h.shot("lost-" + n);
      break;
    }
    await h.click(...centre(target));
    await h.sleep(n < 95 ? 700 : 1800);
    if ([1, 2, 10, 50, 99, 100, 101, 102, 106].includes(n)) {
      await h.shot("depth-" + n);
      h.mark("depth " + n, { url: h.page.url(), text: (await h.text()).slice(0, 300), fps: await h.fpsNow(1500) });
    }
  }
}

async function reset(h) {
  h.page.on("dialog", async (d) => {
    h.mark("dialog", { type: d.type(), message: d.message() });
    await d.accept();
  });
  await h.goto("/");
  await h.sleep(6000);
  const btn = (await h.census()).find((i) => i.text === "High five");
  for (let n = 0; n < 26; n++) {
    await h.click(...centre(btn), { steps: 2 });
    await h.sleep(140);
  }
  await h.sleep(1500);
  h.mark("storage before reset", await h.storage());
  const bag = (await h.census("bag")).find((i) => /pocket/i.test(i.label + i.text));
  h.mark("pocket button", bag && { label: bag.label, box: bag.box });
  if (!bag) return;
  await h.click(...centre(bag));
  await h.sleep(1500);
  await h.shot("pocket-open");
  const rs = (await h.census("pocket")).filter((i) => /reset/i.test(i.text + i.label));
  h.mark("reset candidates", rs.map((r) => ({ text: r.text, label: r.label, box: r.box })));
  const r = rs.find((i) => /entire|website/i.test(i.text + i.label)) ?? rs[0];
  if (!r) return;
  await h.click(...centre(r));
  await h.sleep(1500);
  await h.shot("after-reset-click");
  const yes = (await h.census("confirm")).filter((i) => /yes|reset|confirm|lose/i.test(i.text + i.label) && i.tag === "button");
  h.mark("confirm candidates", yes.map((y) => ({ text: y.text, label: y.label })));
  const ok = yes.find((y) => y.text !== r.text) ?? null;
  if (ok) {
    await h.click(...centre(ok));
    await h.sleep(3000);
  }
  await h.shot("after-reset");
  h.mark("storage after reset", await h.storage());
  h.mark("url", h.page.url());
}

async function print(h) {
  await h.goto("/");
  await h.sleep(6000);
  await h.page.emulateMedia({ media: "print" });
  await h.sleep(1500);
  await h.shot("print-media");
  h.mark("print text", (await h.text()).slice(0, 400));
  await h.page.emulateMedia({ media: "screen" });
}

export const sessions = [
  pick(home, "home-clicks", "b001"),
  pick(r2home, "blurb-390", "b002"),
  pick(moon, "moon-phone", "b003"),
  pick(party, "party-exits", "b009"),
  pick(r2home, "moon-crack", "b010"),
  pick(secrets2, "normalize", "b011"),
  pick(home, "highfive-300", "highfive"),
  { name: "recursion", run: recursion },
  { name: "reset", run: reset },
  { name: "print", run: print },
];
