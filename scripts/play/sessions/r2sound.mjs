import { centre } from "./common.mjs";

const find = async (h, pred, label) => (await h.census(label)).find(pred);

async function pass(h, tag) {
  const hf = await find(h, (i) => i.text === "High five", "hf");
  const ch = await find(h, (i) => i.text === "changelog", "ch");
  const name = await find(h, (i) => i.id === "name", "nm");
  await h.sound(`${tag} quiet before anything`);
  await h.sleep(1500);
  await h.sound(`${tag} first High five`);
  await h.click(...centre(hf));
  await h.sleep(1500);
  await h.sound(`${tag} hover changelog`);
  await h.move(...centre(ch));
  await h.sleep(900);
  await h.sound(`${tag} press changelog (opens)`);
  await h.click(...centre(ch));
  await h.sleep(1500);
  await h.shot(`${tag}-changelog`);
  await h.sound(`${tag} changelog closes (Escape)`);
  await h.page.keyboard.press("Escape");
  await h.sleep(1500);
  await h.sound(`${tag} name click`);
  await h.click(...centre(name));
  await h.sleep(1800);
  await h.shot(`${tag}-name`);
  const sec = await find(h, (i) => /secret/i.test(i.text + i.label + i.id) && i.box[1] < 120, "sec");
  h.mark(`${tag} secrets control`, sec && { text: sec.text, label: sec.label, id: sec.id, box: sec.box });
  if (sec) {
    await h.sound(`${tag} secrets opens`);
    await h.click(...centre(sec));
    await h.sleep(1500);
    await h.shot(`${tag}-secrets`);
    await h.sound(`${tag} secrets closes`);
    await h.click(...centre(sec));
    await h.sleep(1500);
  }
  await h.page.mouse.click(8, h.H - 12);
  await h.sleep(600);
  await h.sound(`${tag} typing qwzx`);
  await h.type("qwzx", 150);
  await h.sleep(600);
  await h.sound(`${tag} idle after typing`);
  await h.sleep(2500);
}

async function sound(h) {
  await h.goto("/");
  await h.sleep(7000);
  await pass(h, "on");
  const mute = await find(h, (i) => i.id === "sound-toggle" || /sound|mute/i.test(i.label), "mute");
  h.mark("mute control", mute && { id: mute.id, label: mute.label, box: mute.box });
  await h.sound("press mute");
  await h.click(...centre(mute));
  await h.sleep(1200);
  await h.shot("muted");
  await pass(h, "muted");
  await h.audioFlush();
  await h.page.reload();
  await h.sleep(8000);
  await h.shot("reloaded");
  const mute2 = await find(h, (i) => i.id === "sound-toggle" || /sound|mute/i.test(i.label), "mute2");
  h.mark("mute after reload", mute2 && { label: mute2.label });
  await pass(h, "muted-after-reload");
  const mute3 = await find(h, (i) => i.id === "sound-toggle", "mute3");
  h.mark("toggle after gestures", mute3 && { label: mute3.label });
  await h.sound("press unmute");
  await h.click(...centre(mute3));
  await h.sleep(1500);
  await h.sound("unmuted High five");
  const hf = await find(h, (i) => i.text === "High five", "hf3");
  await h.click(...centre(hf));
  await h.sleep(1500);
  await h.sound("end");
  h.mark("storage", await h.storage());
}

export const sessions = [{ name: "sound", audio: true, run: sound }];
