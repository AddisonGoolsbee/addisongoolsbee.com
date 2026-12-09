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
      <div class="paper font-display font-medium text-ink shadow-[0_24px_60px_-14px_rgba(0,0,0,.85),0_0_44px_-8px_rgba(255,207,63,.45)] text-2xl sm:text-4xl px-7 pt-3 pb-4 rounded-3xl max-w-[83.333%] text-center">
        {secretMessage()}
      </div>
    </div>
  );
};

export default SecretMessage;
