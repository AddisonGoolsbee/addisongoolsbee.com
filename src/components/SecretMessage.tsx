import { Component } from "solid-js";
import { secretMessage, secretMessageVisible } from "../utils/state";

const SecretMessage: Component = () => {
  return (
    <div
      class="fixed bottom-0 mb-5 w-full flex justify-center z-[1000] pointer-events-none"
      style={{
        opacity: secretMessageVisible() ? 1 : 0,
        transition: "opacity 0.3s",
      }}
      role="status"
      aria-live="polite"
    >
      <div class="font-display font-bold bg-ink text-paper border-[3px] border-paper shadow-[4px_5px_0_theme(colors.gold)] -rotate-1 text-2xl sm:text-4xl px-6 pt-3 pb-4 rounded-2xl max-w-[83.333%] text-center tracking-wide">
        {secretMessage()}
      </div>
    </div>
  );
};

export default SecretMessage;
