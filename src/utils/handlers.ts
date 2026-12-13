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
import { hideMoves, movesOn, showMoves, toggleMoves, type Move } from "../secrets/look";
import { forgetEverything } from "../secrets/forget";
import { RESET_EVENT } from "../secrets/resetEvent";
import { decryptWithPassword } from "./cryptography";
import { beginPortraitSwap } from "../features/portrait/bus";

let gnocchiLoopActive = false;
let gnocchiLoopTimeout: ReturnType<typeof setTimeout> | null = null;
let gnocchiFirstPlayTimeout: ReturnType<typeof setTimeout> | null = null;

export const setProfileImage = async (newSrc: string) => {
  if (newSrc === profileSrc()) {
    return;
  }

  const portraitSwap = beginPortraitSwap(newSrc);
  const profileImages = document.querySelectorAll<HTMLElement>('img[alt="Addison"], [data-rides]');

  // Animate current images sliding down/out
  if (profileImages.length > 0) {
    profileImages.forEach((img) => {
      delete img.dataset.settled;
      img.classList.remove("animate-slide-up");
      img.classList.add("animate-slide-down-out");
    });

    const leaving = [...profileImages].flatMap((img) => img.getAnimations().filter((a) => a instanceof CSSAnimation && a.animationName.startsWith("slideDownOut")));
    await Promise.allSettled(leaving.map((a) => a.finished));
  }

  // Set the new src
  setProfileSrc(newSrc);

  // Wait until ALL new images are loaded
  const newProfileImages = document.querySelectorAll<HTMLImageElement>('img[alt="Addison"]');

  await Promise.all(
    Array.from(newProfileImages).map((img) => {
      return new Promise<void>((resolve) => {
        if (img.complete && img.naturalWidth !== 0) {
          resolve(); // already loaded
        } else {
          img.addEventListener("load", () => resolve(), { once: true });
          img.addEventListener("error", () => resolve(), { once: true }); // fail gracefully
        }
      });
    })
  );

  await portraitSwap?.finish();

  document.querySelectorAll<HTMLElement>('img[alt="Addison"], [data-rides]').forEach((img) => {
    img.classList.remove("animate-slide-down-out");
    img.classList.add("animate-slide-up");
  });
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
  forgetEverything();
  setPartyModeActive(false);
  setChangelogVisible(false);
  setRecursionLevel(0);
  const url = new URL(window.location.href);
  url.hash = "";
  url.searchParams.delete("recursion");
  window.history.replaceState({}, document.title, url);
  stopTune();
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
export const preloadSandwich = () => void (new Image().src = sandwichSrc(nextSandwich));

export const SANDWICH = (): Move[] => {
  const n = nextSandwich;
  nextSandwich = pickSandwich(n);
  return [{ channel: "persona", id: "sandwich", data: { name: "Sandwich", portrait: sandwichSrc(n), blurb: SANDWICH_BLURB } }];
};

const SANDWICH_BLURB = "Howdy! I'm a sandwich. A good one, too. Fresh bread, everything stacked right, nothing falling out the back. I don't code, I don't hike, I don't juggle. I just spin here and wait for someone to eat me.";

const PRINTER_BLURB = "Howdy! I'm a printer. You tried to print the page so now you get me instead. I do paper. I jam a little, mostly when you're in a hurry. Low on cyan, always. My resume is a PDF of a printer, which is weird for both of us.";

export const PRINTER: Move[] = [{ channel: "persona", id: "printer", data: { name: "Printer", portrait: "/images/printer.png", resume: "printer.pdf", blurb: PRINTER_BLURB } }];

export const sandwich = () => toggleMoves(SANDWICH());

export const printer = () => showMoves(PRINTER);

export const carbonara = async () => {
  try {
    const link = await decryptWithPassword(
      "1fe475d0667b7aa49932d3dfb4e1b5763eb88d75f4405fc09dee131b5cc961e36366664c48a02435a0d4c089ba51aa1c573324f6e4253bc96fe2eda63dbb0b46a56c153cb8355c128cef057693c683df1622b3cc7c4fa9d4591b0b9945c1f838ca954b5508097dfca3a093206986bd2280505e40ce652ae3e77abf",
      currentDecoderSecret()
    );
    window.open(link, "_blank");
  } catch (error) {
    console.error("Failed to unlock carbonara secret:", error);
  }
};

const BLUR: Move = { channel: "filter", id: "blur" };
let blurryFace: Promise<Move[]> | null = null;

export const cremebrulee = async () => {
  const secret = currentDecoderSecret();
  blurryFace ??= Promise.all([
    decryptWithPassword(
      "f249ab4ab0b1dc6eaa9932d1ecc9bbd1a2d34638951c7c702aae7bff16e4de7d84e506e6d924358f723bf436aa1900de64767576cfa4b054dfdd53144323d573243a139efc01",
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

export const eggshell = () => toggleMoves([{ channel: "name", id: "rainbow" }]);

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
const kumquatSound = new Audio("/sounds/kumquat.mp3");
kumquatSound.load();

export const kumquat = async () => {
  const image = await decryptWithPassword(
    "a79f4c68742d82ba1ae8032339f548b281d945c97ac615c3036d9cb48540abb059b31ae433ee0ff9d2f0004ea74fce96874902652758e670d5a25e65c6305348ede785d4646cbe7aeb23ab56760ce631a57be6396f0c034afe0662f21da2b2fefb55bd929855e60ed3fbcd",
    currentDecoderSecret()
  );
  const img = document.createElement("img");
  img.src = image;
  img.style.position = "fixed";
  img.style.pointerEvents = "none";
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
        "6a70a356222bbf6b3c322591a8b0c21c9552814771a75594f35792f15b415a0eea6765e4f4516160762f3eeafca83742278cadbbd40f",
        "740f64c46cb6640b48f5351cbb55eebe98e948d6ac5e56a9ae563fa17f818f2fc11b8125c62d1152865f6e4fb5a92c5cd0ebf5",
        "7862662757bf235b0a81c6048b35444957c8fc23acc9252bf3bff8643c7677cdd438a6a9c81775ba5c342de5d2aefed2f4479327b787db2a4be61a2ed7d8fb9ca458bae52141f8c411d0f7c5ceb9230edfeb8acd4f",
      ].map((blob) => decryptWithPassword(blob, currentDecoderSecret())),
    );
    showMoves([{ channel: "persona", id: "kumquat", data: { name: newName, blurb: newBlurb, portrait: newProfileSrc, turn: true } }]);
    void import("../secrets/honk").then((m) => m.honk());
    kumquatSound.currentTime = 0;
    kumquatSound.volume = 0.7;
    kumquatSound.playbackRate = 0.2;

    kumquatSound.play().catch((err) => console.error("Failed to play sound:", err));
  } else {
    kumquatSound.currentTime = 0;
    kumquatSound.volume = 0.5;
    kumquatSound.playbackRate = 1;
    kumquatSound.play().catch((err) => console.error("Failed to play sound:", err));
  }
};

const gnocchiSound = new Audio("/sounds/gnocchi.mp3");
gnocchiSound.load();
const TUNE = "/sounds/gnocchi.mp3";

export function stopTune() {
  gnocchiLoopActive = false;
  if (gnocchiLoopTimeout) {
    clearTimeout(gnocchiLoopTimeout);
    gnocchiLoopTimeout = null;
  }
  if (gnocchiFirstPlayTimeout) {
    clearTimeout(gnocchiFirstPlayTimeout);
    gnocchiFirstPlayTimeout = null;
  }
  try {
    gnocchiSound.pause();
    gnocchiSound.currentTime = 0;
  } catch {
    // ignore
  }
}

export const gnocchi = async () => {
  try {
    const newProfileSrc = await decryptWithPassword(
      "d812810726df0a7aaa9477aaa71132e40aa2c691fed5952fb139f85e7182edef644f5f6fafe5881ef3439df43adfaf68a819e18f272da6980cdeca72ac71b8ec1c24e8dfe615d2203e18aceb80a616064d2fe0b103d3317b88bfe495bfac32388c6ba87922e7f23252691d",
      currentDecoderSecret()
    );
    const moves: Move[] = [{ channel: "persona", id: "tune", data: { portrait: newProfileSrc, sound: TUNE } }];
    if (movesOn(moves)) {
      hideMoves(moves);
      stopTune();
      return;
    }
    showMoves(moves);
    gnocchiSound.currentTime = 0;
    gnocchiSound.volume = 0.7;
    if (!gnocchiLoopActive) {
      gnocchiLoopActive = true;
      gnocchiFirstPlayTimeout = setTimeout(() => {
        gnocchiSound.play().catch((err) => console.error("Failed to play sound:", err));
      }, 1000);
      scheduleGnocchiLoop();
    } else {
      gnocchiSound.play().catch((err) => console.error("Failed to play sound:", err));
    }
  } catch (error) {
    console.error("Failed to unlock gnocchi secret:", error);
  }
};

function scheduleGnocchiLoop() {
  const delay = Math.random() * (10_000 - 5_000) + 5_000;
  gnocchiLoopTimeout = setTimeout(async () => {
    try {
      gnocchiSound.currentTime = 0;
      await gnocchiSound.play();
    } catch (e) {
      console.error("Gnocchi play failed:", e);
    }
    if (gnocchiLoopActive) scheduleGnocchiLoop();
  }, delay);
}

export const cheesecake0 = async () => {
  const name = await decryptWithPassword(
    "0b7a54cd9be71c79083042b3ae4c33337aeeb9868c787fcc620913dd6a15d1217cb1a20f12ae6197bda2fb53ae95b672cf291958c37a",
    currentDecoderSecret()
  );
  const blurb = await decryptWithPassword(
    "7d92414779e26a89d7efea85c151e4244015cdb18055a028f913b881d15073813b503083a68a384d2b7105b2d9770dc3041ff82ff210b4a06d689e136cbd517dae0277643da8ddd63b9f64981f26b46da4962743ab9722263ebd6e521eb225eddecbc923033f8d451f3a08ebcc7863a6f80f58d119b6fbc92c767efdded13fd71952b2c4e8d0ea756aedec4a401b91763c2e8b91a6447cadb122deb83c63e6e6ddd75e249b8d166c72bd032063343ed8b8",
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
    "b8efb9ce79af39f8258e09b656c8b277e7fa3bd987731705dfdcdffc5899a72e73d5685de494043916c9eac8f97692d2cafa691656239ec7bb7f62e76b1bb489e9d2e08a9b38282f1c0b66",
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
    "75412929a23057a49c9f13d825c89646b6dcb7abb753fec04988fb4a0a3d9fb0cd8120878c8d5043a184f6316159cf780eb2a56b37e212ae22f4b1229b1eb58063a299ed82f6b5",
    currentDecoderSecret()
  );
  const image = await decryptWithPassword(
    "8eda3b574a0b37ce9af641d428cd63605a1c53c57721103adad6018ab1aa520214d4316d96c61a6a09344392864ae4d741e3e91f624c4e7c7625872df721e5ccce137c8f3f68a8583220fd84531d4070d29aea63be47739abd0c8b2434eeaa7ed76cb6c72e2397f2ffc86d",
    currentDecoderSecret()
  );
  toggleMoves([{ channel: "persona", id: "persona2", data: { name, blurb, portrait: image, title: "Slungus Slim" } }]);
};

export const cheesecake3 = async () => {
  const name = await decryptWithPassword(
    "2835b551a74ebc790fdd1a4ba6a79f950b8a7594bd0ff8f3a52a129355a4457bd819f677b79c1d79e28c433f1bd740c7874632ea79353fc4bf9785898b3f817e4b11",
    currentDecoderSecret()
  );
  const blurb = await decryptWithPassword(
    "65ca6c325d52d0515f898968e00bbe754a69e534192b9802568e9c7db64643e2aebfdad507b1b232244ed5ebe103a765920e27ee3587f2ca7ea2d3508a1221dae25d915ac63adddc4ae4548734a5e53e311b3f56fe6c78184d9547edde8dd32e27f82cbadaed0e3a4e65831c7dd0708bba5b14bdd68f61e595d9",
    currentDecoderSecret()
  );
  const image = await decryptWithPassword(
    "32e787c67563a0708e040b5a030c7b6a0fd78ab427455b66bcbe908a46ac1b74a107f627aae437558d3f72f4cffde3f9bfde7c118ec6231f925fdaf2340a4b01db77e2fa33ec1d9450c1f181beacb7e48590dc3d977de066fafb016842b4834137845605a4c57a800fc8e3",
    currentDecoderSecret()
  );
  toggleMoves([{ channel: "persona", id: "persona3", data: { name, blurb, portrait: image } }]);
};
