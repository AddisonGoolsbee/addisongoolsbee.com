import { A } from "@solidjs/router";
import { palette } from "../palette";

export default function BackArrow() {
  return (
    <A
      href="/"
      aria-label="Back to the site"
      data-past-wrapper
      style={{
        position: "fixed",
        top: "16px",
        left: "16px",
        "z-index": "50",
        width: "44px",
        height: "44px",
        display: "flex",
        "align-items": "center",
        "justify-content": "center",
        "border-radius": "9999px",
        background: `${palette.abyss}99`,
        color: palette["moonlit-hi"],
      }}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M19 12H5" />
        <path d="M12 19l-7-7 7-7" />
      </svg>
    </A>
  );
}
