import type { Component, JSX } from "solid-js";

const Row: Component<{ icon: JSX.Element; children: JSX.Element }> = (props) => (
  <li class="flex items-center gap-3">
    <svg viewBox="0 0 32 20" class="w-8 h-5 shrink-0" aria-hidden="true">
      {props.icon}
    </svg>
    <span class="leading-snug">{props.children}</span>
  </li>
);

const Legend: Component<{ phone: boolean; onClose: () => void }> = (props) => (
  <aside
    data-testid="legend"
    data-blocks
    aria-label="Key to the sky"
    class={`pj-glass pj-rise fixed z-30 rounded-3xl text-starlight text-[0.8rem] font-semibold px-4 pt-3 pb-3.5 ${
      props.phone ? "left-2 right-[78px] top-[76px]" : "left-5 bottom-5 w-[250px]"
    }`}
  >
    <div class="flex items-center mb-2">
      <h2 class="font-display text-base font-medium">Key</h2>
      <button
        type="button"
        aria-label="Close the key"
        data-tip="Hide the key"
        class="ml-auto -mr-1.5 w-7 h-7 rounded-full grid place-items-center hover:bg-white/10 transition-transform duration-300 ease-spring hover:rotate-90 active:scale-90"
        onClick={() => props.onClose()}
      >
        <svg viewBox="0 0 20 20" class="w-3.5 h-3.5" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
      </button>
    </div>
    <ul class="space-y-2 text-starlight/80">
      <Row
        icon={
          <>
            <circle cx="16" cy="10" r="7" fill="#4fd8c8" opacity=".25" />
            <circle cx="16" cy="10" r="3.2" fill="#e8fffb" />
          </>
        }
      >
        A star is one commit. Bigger stars changed more files.
      </Row>
      <Row
        icon={
          <>
            <circle cx="16" cy="10" r="2" fill="#4fd8c8" />
            {[[8, 6], [24, 5], [11, 15], [22, 14], [6, 11], [27, 10], [16, 3], [17, 17]].map(([x, y]) => (
              <circle cx={x} cy={y} r=".9" fill="#4fd8c8" opacity=".8" />
            ))}
          </>
        }
      >
        Dust around it is the files that commit touched.
      </Row>
      <Row
        icon={
          <>
            <path d="M5 14 15 7l12 5" fill="none" stroke="#4fd8c8" stroke-width="1.4" opacity=".75" />
            <circle cx="5" cy="14" r="2" fill="#e8fffb" />
            <circle cx="15" cy="7" r="2" fill="#e8fffb" />
            <circle cx="27" cy="12" r="2" fill="#e8fffb" />
          </>
        }
      >
        Lines join a commit to the one before it in the same project.
      </Row>
      <Row
        icon={
          <>
            <circle cx="7" cy="10" r="3.5" fill="#4fd8c8" />
            <circle cx="16" cy="10" r="3.5" fill="#ffcf3f" />
            <circle cx="25" cy="10" r="3.5" fill="#ff8656" />
          </>
        }
      >
        Color is the language, like TypeScript, JavaScript or Rust.
      </Row>
      <Row icon={<path d="M3 10h26" stroke="#ffcf3f" stroke-width="2" stroke-dasharray="4 3" stroke-linecap="round" />}>
        Time runs around the sphere from 2019 to today. The dashed gold seam is where they meet.
      </Row>
    </ul>
  </aside>
);

export default Legend;
