import { Component, Show } from "solid-js";
import { keys } from "../secrets/keys";
import { clearLooks } from "../secrets/look";
import { A } from "@solidjs/router";
import {
  togglePartyMode,
  toggleChangelog,
  partyModeActive,
  changelogVisible,
  setBlurbType,
  blurbType,
} from "../utils/state";

type Props = {
  handleRecursion: () => void;
};

const Navbar: Component<Props> = (props) => {
  return (
    <div class="relative flex flex-row items-center z-[2000] justify-between animate-navBar m-[0.95rem] sm:mx-6 sm:text-xl text-lg">
      <a
        href="/"
        rel="external"
        aria-label="home"
        onClick={clearLooks}
        class="relative h-[60%] w-10 sm:w-12 shrink-0 z-[2000] transition-transform duration-300 ease-spring hover:-rotate-6 hover:scale-110 motion-reduce:transition-none"
      >
        <img
          src="/images/whiteLogo.svg"
          alt="logo"
          class="h-full w-full object-cover select-none drop-shadow-[0_2px_8px_rgba(0,0,0,.45)]"
          draggable="false"
        />
      </a>
      <div data-nav class="flex flex-row items-center space-x-3 max-[399px]:space-x-1 max-[399px]:text-base max-[359px]:text-sm sm:space-x-7 sm:pr-2">
        <Show when={keys().has("tab")}>
          <button
            class="navbarButton"
            onClick={() => setBlurbType(blurbType() === "secrets" ? "default" : "secrets")}
            classList={{ active: blurbType() === "secrets", "text-transparent": blurbType() !== "secrets" }}
          >
            secrets
          </button>
        </Show>
        <Show when={keys().has("party")}>
          <button class="navbarButton" onClick={togglePartyMode} classList={{ active: partyModeActive() }}>
            party
          </button>
        </Show>
        <Show when={keys().has("past")}>
          <button class="navbarButton" onClick={toggleChangelog} classList={{ active: changelogVisible() }}>
            changelog
          </button>
        </Show>
        <A href="/projects" class="navbarButton" activeClass="" inactiveClass="">
          projects
        </A>
      </div>
    </div>
  );
};

export default Navbar;
