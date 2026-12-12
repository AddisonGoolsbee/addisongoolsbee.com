import { useNavigate } from "@solidjs/router";
import { onCleanup, onMount, type Component } from "solid-js";
import { dissolve, still } from "../../engine/handoff";
import { carryLock } from "../../engine/look/carry";
import { edgeOpen } from "../../secrets/keys";

export const SENDER = "lost:sender";
export const UNCLAIMED = "/unclaimed";

const ClaimTag: Component<{ returned: boolean }> = (props) => {
  const navigate = useNavigate();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let tag!: HTMLSpanElement;
  let gone = false;

  onMount(() => {
    if (props.returned) {
      requestAnimationFrame(dissolve);
      if (!calm)
        tag.animate(
          [
            { transform: "translateY(-70vh) rotate(-24deg)", easing: "cubic-bezier(.55,0,1,.45)" },
            { transform: "translateY(0) rotate(14deg)", offset: 0.55, easing: "ease-out" },
            { transform: "translateY(0) rotate(-7deg)", offset: 0.75, easing: "ease-in-out" },
            { transform: "translateY(0) rotate(3deg)", offset: 0.9 },
            { transform: "translateY(0) rotate(0deg)" },
          ],
          { duration: 1300 },
        );
    }
    if (calm) return;
    const sway = tag.animate([{ rotate: "-5deg" }, { rotate: "5deg" }], { duration: 2300, direction: "alternate", iterations: Infinity, easing: "ease-in-out" });
    onCleanup(() => sway.cancel());
  });

  const claim = async () => {
    if (gone) return;
    if (!edgeOpen("claim-tag", "notFound")) {
      if (!calm) tag.animate([{ transform: "translateY(0)" }, { transform: "translateY(-6px)", offset: 0.3 }, { transform: "translateY(0)" }], { duration: 380, easing: "ease-out" });
      return;
    }
    gone = true;
    carryLock("/lost");
    sessionStorage.setItem(SENDER, location.pathname + location.search);
    const go = () => navigate("/lost", { state: { handoff: still("claim-tag") } });
    if (calm) return go();
    const page = tag.closest("main") as HTMLElement;
    tag.animate([{ transform: "translateY(0)" }, { transform: "translateY(-8px)", offset: 0.2 }, { transform: "translateY(-130vh) rotate(-18deg)" }], { duration: 760, easing: "cubic-bezier(.6,0,.8,.3)", fill: "forwards" });
    await page.animate([{ transform: "translateY(0)" }, { transform: "translateY(105vh)" }], { duration: 760, delay: 140, easing: "cubic-bezier(.55,0,.9,.4)", fill: "forwards" }).finished;
    go();
  };

  return (
    <span class="absolute right-[0.16em] bottom-[0.08em] h-0 w-0">
      <button
        type="button"
        data-testid="not-found-tag"
        aria-label="Claim tag No. 404"
        onClick={claim}
        class="absolute -left-7 top-0 block w-14 outline-none focus-visible:ring-2 focus-visible:ring-gold/70 [-webkit-tap-highlight-color:transparent]"
      >
        <span ref={tag} class="block origin-top drop-shadow-[0_3px_5px_rgba(0,0,0,0.5)]">
          <span class="mx-auto block h-5 w-px bg-starlight/50" />
          <span
            class="relative block rounded-[3px] px-2 pt-2 pb-1 font-sans text-[0.62rem] font-bold leading-tight tracking-wider text-[#5a4320]"
            style={{ background: "linear-gradient(#f3dfae, #e4c88a)", "clip-path": "polygon(18% 0, 82% 0, 100% 14%, 100% 100%, 0 100%, 0 14%)" }}
          >
            <span class="absolute left-1/2 top-[3px] -ml-[3px] block h-[6px] w-[6px] rounded-full bg-[#05070f]" />
            <span class="mt-1 block whitespace-nowrap">No. 404</span>
          </span>
        </span>
      </button>
    </span>
  );
};

export default ClaimTag;
