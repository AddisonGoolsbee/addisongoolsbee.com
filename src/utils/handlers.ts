import { createSignal } from "solid-js";
import {
  profileSrc,
  setProfileSrc,
  currentDecoderSecret,
  setPartyModeActive,
  setChangelogVisible,
  setRecursionLevel,
  setSecretMessage,
  setSecretMessageVisible,
} from "./state";
import { clearLooks, currentLooks, hideMoves, movesOn, setLooks, showMoves, toggleMoves, type Move } from "../secrets/look";
import { honk, quack } from "../secrets/honk";
import { TUNE } from "../secrets/tune";
import { RESET_EVENT } from "../secrets/resetEvent";
import { decryptWithPassword } from "./cryptography";
import { beginPortraitSwap, resetPortrait } from "../features/portrait/bus";
import { portraitHidesImage, portraitMoving } from "../features/portrait/ParticlePortrait";


const portraitLayers = () => document.querySelectorAll<HTMLElement>('img[alt="Addison"], [data-rides]');
const arrive = () =>
  portraitLayers().forEach((el) => {
    el.classList.remove("animate-slide-down-out");
    el.classList.add("animate-slide-up");
  });

const formed = () =>
  new Promise<void>((resolve) => {
    const check = () => (portraitHidesImage() && portraitMoving() ? requestAnimationFrame(check) : resolve());
    check();
  });

const hideRider = (el: HTMLElement) => {
  delete el.dataset.settled;
  el.classList.add("opacity-0");
};

let swapping = 0;

export const showPortraitNow = (src: string) => {
  const my = ++swapping;
  const portraitSwap = beginPortraitSwap(src);
  setProfileSrc(src);
  portraitLayers().forEach((el) => {
    el.classList.remove("animate-slide-down-out", "animate-slide-up");
    if (portraitSwap && el.hasAttribute("data-rides")) return hideRider(el);
    el.classList.add("animate-slide-up");
    el.dataset.settled = "";
  });
  void portraitSwap
    ?.finish()
    .then(formed)
    .then(() => my === swapping && arrive());
};

export const setProfileImage = async (newSrc: string) => {
  if (newSrc === profileSrc()) return;
  const my = ++swapping;
  const faceted = portraitHidesImage();
  const portraitSwap = beginPortraitSwap(newSrc);
  const leaving = portraitLayers();
  leaving.forEach((el) => {
    el.classList.remove("animate-slide-up");
    if (faceted && el.hasAttribute("data-rides")) return hideRider(el);
    delete el.dataset.settled;
    el.classList.add("animate-slide-down-out");
  });
  const out = [...leaving].flatMap((el) => el.getAnimations().filter((a) => a instanceof CSSAnimation && a.animationName.startsWith("slideDownOut")));
  await Promise.allSettled(out.map((a) => a.finished));
  if (my !== swapping) return;

  setProfileSrc(newSrc);
  await Promise.all(
    [...document.querySelectorAll<HTMLImageElement>('img[alt="Addison"]')].map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth !== 0) return resolve();
          img.addEventListener("load", () => resolve(), { once: true });
          img.addEventListener("error", () => resolve(), { once: true });
        }),
    ),
  );
  if (my !== swapping) return;
  await portraitSwap?.finish();
  await formed();
  if (my !== swapping) return;
  arrive();
};

let secretTimer: number | undefined;

export function showSecretMessage(text: string, duration = 3000, fadeMs = 300) {
  setSecretMessage(text);
  setSecretMessageVisible(true);

  if (secretTimer) clearTimeout(secretTimer);
  secretTimer = window.setTimeout(() => {
    setSecretMessageVisible(false);
    window.setTimeout(() => setSecretMessage(""), fadeMs);
  }, duration);
}

export function giveHint(encryptedHint: string) {
  decryptWithPassword(encryptedHint, currentDecoderSecret()).then((hint) => {
    showSecretMessage(hint);
  });
}

export const reset = () => {
  clearLooks();
  resetPortrait();
  setPartyModeActive(false);
  setChangelogVisible(false);
  setRecursionLevel(0);
  const url = new URL(window.location.href);
  url.hash = "";
  url.searchParams.delete("recursion");
  window.history.replaceState({}, document.title, url);
  if (typeof document !== "undefined") {
    document.title = "Addison Goolsbee";
  }
  window.dispatchEvent(new Event(RESET_EVENT));
};

export const SANDWICHES = 50;
export const sandwichSrc = (n: number) => `/images/sandwiches/${n}.webp`;
export const isSandwich = (src: string) => src.startsWith("/images/sandwiches/");
const pickSandwich = (not = -1) => {
  const n = Math.floor(Math.random() * (SANDWICHES - 1));
  return not >= 0 && n >= not ? n + 1 : n;
};
let nextSandwich = Math.floor(Math.random() * SANDWICHES);
const fullSrc = (src: string) => src.replace("/images/sandwiches/", "/images/sandwiches/full/");
const [sharp, setSharp] = createSignal<ReadonlySet<string>>(new Set());
const fetching = new Set<string>();
const sharpen = (src: string) => {
  if (fetching.has(src)) return;
  fetching.add(src);
  const full = new Image();
  full.onload = () => setSharp((s) => new Set(s).add(src));
  full.src = fullSrc(src);
};
export const shownSrc = (src: string) => {
  if (!isSandwich(src)) return src;
  sharpen(src);
  return sharp().has(src) ? fullSrc(src) : src;
};
export const preloadSandwich = () => {
  const src = sandwichSrc(nextSandwich);
  new Image().src = src;
  sharpen(src);
};

export const SANDWICH = (): Move[] => {
  const n = nextSandwich;
  nextSandwich = pickSandwich(n);
  preloadSandwich();
  return [{ channel: "persona", id: "sandwich", data: { name: "Sandwich", portrait: sandwichSrc(n), blurb: SANDWICH_BLURB } }];
};

const SANDWICH_BLURB = "I'm a sandwich. A good one, too. Fresh bread, everything stacked right, nothing falling out the back. I don't code, I don't hike, I don't juggle. I just spin here and wait for someone to eat me.";

const PRINTER_BLURB = "I'm a printer. You tried to print the page so now you get me instead. I do paper. I jam a little, mostly when you're in a hurry. Low on cyan, always. If you can find my résumé, I printed a PDF with a secret in it. It's the name across the top.";

export const PRINTER: Move[] = [{ channel: "persona", id: "printer", data: { name: "Printer", portrait: "/images/printer.png", resume: "printer.pdf", blurb: PRINTER_BLURB } }];

export const sandwich = () => toggleMoves(SANDWICH());

export const printer = () => showMoves(PRINTER);

const BLUR: Move = { channel: "filter", id: "blur" };
let blurryFace: Promise<Move[]> | null = null;

export const cremebrulee = async () => {
  const secret = currentDecoderSecret();
  blurryFace ??= Promise.all([
    decryptWithPassword(
      "3cd715d04641b531566ef22a3ba795c976e679fef3d1495ee80e1572caa6816ccae8a5747b88890202b654da33763f0b23a15480f10cd35d25d03d0df3a4d90ea2e3844c6258f5f329e83b5f903bd22f011ef085e396",
      secret
    ),
    decryptWithPassword(
      "8cfe20a759d28689943f98cea4faa0af43cc9bacadefaed4088b369a7c77261f94c9fc19d9cab8be953efca0997ecf18a4610286ccd64f",
      secret
    ),
  ]).then(([blurb, name]): Move[] => [{ channel: "persona", id: "mask", data: { name, blurb } }, BLUR]);
  try {
    const face = await blurryFace;
    (movesOn([BLUR]) ? hideMoves : showMoves)(face);
  } catch (error) {
    blurryFace = null;
    console.error("Failed to unlock cremebrulee secret:", error);
  }
};

const RAINBOW: Move = { channel: "name", id: "rainbow" };

export const eggshell = () => {
  if (!currentLooks().persona.length) return toggleMoves([RAINBOW]);
  setLooks({ ...currentLooks(), persona: [] });
  showMoves([RAINBOW]);
};

export const pancake = async () => {
  try {
    const newParticleEmoji = await decryptWithPassword(
      "5b9d01ba01e779641e653e4b7256d50ac6e2ad59bfbdc242eddcf228b3cfbbd2f2fb9339c727068e1b4dc83f003c7d7767894e1701ad0d82c2",
      currentDecoderSecret()
    );
    toggleMoves([{ channel: "particles", id: "emoji", data: { kind: "emoji", emoji: newParticleEmoji.trim() } }]);
  } catch (error) {
    console.error("Failed to unlock pancake secret:", error);
  }
};

export const waffle = async () => {
  try {
    const imageSrc = await decryptWithPassword(
      "78cc4d1d337efb59d5976866607036b320d4743a2acdb0984ec3f458353df7870864e9a8c3f1920d450c55075ce5b6606a19969e888ff18483a269e6a0cb32fc97237ab7e5b83d9cd1f1a7527b6ccc942001f43565afafa1d80f104a0e2a19f13c8fbe93b38b26d2596d11",
      currentDecoderSecret()
    );
    toggleMoves([{ channel: "particles", id: "image", data: { kind: "image", src: imageSrc.trim() } }]);
  } catch (error) {
    console.error("Failed to unlock waffle secret:", error);
  }
};

let kumquatTriggers = 0;

export const kumquat = async () => {
  const image = await decryptWithPassword(
    "a79f4c68742d82ba1ae8032339f548b281d945c97ac615c3036d9cb48540abb059b31ae433ee0ff9d2f0004ea74fce96874902652758e670d5a25e65c6305348ede785d4646cbe7aeb23ab56760ce631a57be6396f0c034afe0662f21da2b2fefb55bd929855e60ed3fbcd",
    currentDecoderSecret()
  );
  const img = document.createElement("img");
  img.src = image;
  img.style.position = "fixed";
  img.style.pointerEvents = "none";
  img.style.zIndex = "560";
  img.style.left = `${Math.random() * (window.innerWidth + 100) - 50}px`;
  img.style.top = `${Math.random() * (window.innerHeight + 100) - 50}px`;
  const scale = 1 + Math.random() * 0.5;
  const rotation = Math.random() * 360;
  const pose = `translate(-50%, -50%) scale(${scale}) rotate(${rotation}deg)`;
  img.style.transform = pose;
  img.style.willChange = "transform";
  img.style.width = "500px";
  img.style.height = "500px";
  img.style.objectFit = "contain";
  img.style.borderRadius = "50%";
  document.body.appendChild(img);

  // Movement logic (+90deg offset)
  const angleRad = ((rotation + 90) * Math.PI) / 180;
  let x = 0;
  let y = 0;
  let velocity = 0; // initial velocity
  const acceleration = 0.02; // px/frame^2
  const duration = 10000; // ms
  const start = performance.now();

  function animate(now: number) {
    const elapsed = now - start;
    if (elapsed > duration) {
      img.remove();
      return;
    }
    velocity += acceleration * (elapsed / duration);
    x += Math.cos(angleRad) * velocity;
    y += Math.sin(angleRad) * velocity;
    img.style.transform = `translate(${x}px, ${y}px) ${pose}`;
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  kumquatTriggers++;
  if (kumquatTriggers % 10 === 0) {
    const [newBlurb, newName, newProfileSrc] = await Promise.all(
      [
        "6609d70d18cb22790bd40668cb1898f3d29e10f0384b8c0c6213520469ad10998517993ddf7942534212a0dd32b9b7e29faa9a8fbf36",
        "740f64c46cb6640b48f5351cbb55eebe98e948d6ac5e56a9ae563fa17f818f2fc11b8125c62d1152865f6e4fb5a92c5cd0ebf5",
        "7862662757bf235b0a81c6048b35444957c8fc23acc9252bf3bff8643c7677cdd438a6a9c81775ba5c342de5d2aefed2f4479327b787db2a4be61a2ed7d8fb9ca458bae52141f8c411d0f7c5ceb9230edfeb8acd4f",
      ].map((blob) => decryptWithPassword(blob, currentDecoderSecret())),
    );
    showMoves([{ channel: "persona", id: "kumquat", data: { name: newName, blurb: newBlurb, portrait: newProfileSrc, turn: true } }]);
    honk();
  } else {
    quack();
  }
};

const GNOME_BLURB = "My name is Suspicious Gnome. I was here the whole time. You just never looked down.";

export const gnocchi = async () => {
  try {
    const newProfileSrc = await decryptWithPassword(
      "d812810726df0a7aaa9477aaa71132e40aa2c691fed5952fb139f85e7182edef644f5f6fafe5881ef3439df43adfaf68a819e18f272da6980cdeca72ac71b8ec1c24e8dfe615d2203e18aceb80a616064d2fe0b103d3317b88bfe495bfac32388c6ba87922e7f23252691d",
      currentDecoderSecret()
    );
    const moves: Move[] = [{ channel: "persona", id: "tune", data: { name: "Suspicious Gnome", blurb: GNOME_BLURB, portrait: newProfileSrc, sound: TUNE } }];
    toggleMoves(moves);
  } catch (error) {
    console.error("Failed to unlock gnocchi secret:", error);
  }
};

export const cheesecake0 = async () => {
  const name = await decryptWithPassword(
    "0b7a54cd9be71c79083042b3ae4c33337aeeb9868c787fcc620913dd6a15d1217cb1a20f12ae6197bda2fb53ae95b672cf291958c37a",
    currentDecoderSecret()
  );
  const blurb = await decryptWithPassword(
    "649847ef74adee680d050be9740d38bc29ed8bf99e65fba4c4b10f8a278702efc9ea9e1adcc3afee10a74d5eed4bc147e4119ccffe1da7c4519b53a0910083fae50c3c02ededebae7c09f20bdde5b02dccfa24156c06891eb9c8032f188467005dfd6eb9346a829a4308d22ce58008b48a2a93749d19b79b961428cf4b8e816de653c6622f53a10ed1826c6965f1b8f4a67afb16cdd42a1f110b7bebc7d19ce8ca22535ed339f67fd2f2e047178d186b04",
    currentDecoderSecret()
  );
  const image = await decryptWithPassword(
    "ea842171dfe2f9de68869dc4b868554768f7b5518f20da97adce0228de0beee3538000dce1448d0617ed5b5f39b69e776452c017803a6504abfc8f3a757da161b08e2c035bcd273c0e3f2b5c1fed1fdcf2aa453492bb57e6275a7feb3597a9e809232ca2e6f5188b10d160",
    currentDecoderSecret()
  );
  toggleMoves([{ channel: "persona", id: "persona0", data: { name, blurb, portrait: image } }]);
};

export const cheesecake1 = async () => {
  const name = await decryptWithPassword(
    "839d8a178d9427cf9ec5b21cec63840d8de29af0a3d4c8d7eef3006a51853511f6806c4abd988dc76103359e92f9327d16d262679b66f67b70635d4b0c10eec19809f9",
    currentDecoderSecret()
  );
  const blurb = await decryptWithPassword(
    "d3084991528ffecda9d996bfc6e85c369f759f2cc297dba63f83e401aea3f697c5683d141fefab65a800ae6e291b98765af62f02f25fc28a6f731bc2368407d7ae736ca7d7977d9b7810d4",
    currentDecoderSecret()
  );
  const image = await decryptWithPassword(
    "87ee071b96daeef3aafc54275c191aa75eee1c86a857061d8fb9936d18b7da7af9114e40478069f39a3d9703a8d164dc3d669a685624f8e776408565337b8d418771240527a8880ab5c5460f860239f8bbfe77b7025e1071d6283cf46824569a5642c7c248f38a155f941c",
    currentDecoderSecret()
  );
  toggleMoves([{ channel: "persona", id: "persona1", data: { name, blurb, portrait: image } }]);
};

export const cheesecake2 = async () => {
  const name = await decryptWithPassword(
    "998a77ddefd0557b65d58ad25d2ae37c03adb17b602ecb32f2296048bed327bb0e327b6e7c6da35c7e58a1aa4050739553c6411db15ce5a5d5a785a211",
    currentDecoderSecret()
  );
  const blurb = await decryptWithPassword(
    "6a6131a235eb5ead4ac9083a1c5501c5d42c643aa32ac3e54b89454ce0241f75eb681451086f6f4569b66eb86fed3be8d3034dc1b15715ab831aec91e01a30609cb1eedb3227b0",
    currentDecoderSecret()
  );
  const image = await decryptWithPassword(
    "8eda3b574a0b37ce9af641d428cd63605a1c53c57721103adad6018ab1aa520214d4316d96c61a6a09344392864ae4d741e3e91f624c4e7c7625872df721e5ccce137c8f3f68a8583220fd84531d4070d29aea63be47739abd0c8b2434eeaa7ed76cb6c72e2397f2ffc86d",
    currentDecoderSecret()
  );
  toggleMoves([{ channel: "persona", id: "persona2", data: { name, blurb, portrait: image, title: "Slim Pickings" } }]);
};

export const cheesecake3 = async () => {
  const name = await decryptWithPassword(
    "cf37ab5fbcd6cb1a2ea61ed73c6c527d689a1fc72d9c26f1dc8e1653a8dcbef9929e9a8421fc7e4cb5e6c86ba8bb7f6c29ec1772a4d68fd9b446159ff1a9175d36e7",
    currentDecoderSecret()
  );
  const blurb = await decryptWithPassword(
    "f89ce2bbc1fb9fe8b0cf1c38846f609ba50ffe9b5b6a1d2129fb5024748121a2d4565fde3dae14246ed22742d5433031907adce10c0aaf37d49d21d2860e59ca7fd5e0d8e07dec6fa44f9731e08e3d8771c8d8681442528358a37e015aa5bcd2941d7f1bcf0d0401cb94b0e04b17c1cc84cc32387b59bbae7ba6",
    currentDecoderSecret()
  );
  const image = await decryptWithPassword(
    "dd4d2cbb324dc5e1c61942f4081ac54df4d8080ca238c490015e6af031dbb4287523620e93beff826a691b1b207a6613f290908c19b4f941d8801c2027b442ee995c2a69ff4b6785517624bbb5ff934483ba03a6cb2d299957ec3d0bae5d6f1e48e4fd1c526ed065822e60",
    currentDecoderSecret()
  );
  toggleMoves([{ channel: "persona", id: "persona3", data: { name, blurb, portrait: image } }]);
};

export const cheesecake4 = async () => {
  const name = await decryptWithPassword(
    "d9557fda13c0066e712ff8b72c1275570cda7e22a452920c62eabb8df28908e9eb4644c303c69b0598adff246fbceeb5aecb653ad8618566",
    currentDecoderSecret()
  );
  const blurb = await decryptWithPassword(
    "ffe69a986b168bab77355ef621b88564a1d12444fca6aa80a9b7be87a9f89a683a1772105c950c5f8b93d73a417541937dab9ee3eac137479fe4a1b84000c06998bd5e4047b55e6de4e6c5b6c34ab0fe8aec3023970e5cfbd8b018f02762d012db18c8fc1eff1ba648bc8169959ad65ddc2bfa1303907aa3338bd9798ee75cccb4ab89492e89a678cfae8640d080b034515b08b5e998a393fdab8a",
    currentDecoderSecret()
  );
  const image = await decryptWithPassword(
    "c6d1f1a037c348c38cc12cf51549fe1fa04a1dfcc18f2eaf0c2db3e722f2a451647170c294fc34318f04f67a88ac22742ba80181f94d669d1247d78855cbd259a631e7817cc0c32597e2465c67108c2972658aa9e7db957b9898460088a23ec6f497d364a69b5cd2dafe2c",
    currentDecoderSecret()
  );
  toggleMoves([{ channel: "persona", id: "persona4", data: { name, blurb, portrait: image } }]);
};
