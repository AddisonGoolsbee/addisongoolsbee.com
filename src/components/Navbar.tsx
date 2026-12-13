import { Component, Show } from "solid-js";
import { keys } from "../secrets/keys";
import Logo from "../features/logo/Logo";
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
      <Logo />
      <div data-nav class="flex flex-row items-center space-x-3 max-[399px]:space-x-1 max-[399px]:text-base max-[359px]:text-sm sm:space-x-7 sm:pr-2">
        <button
          class="navbarButton"
          onClick={() => setBlurbType(blurbType() === "secrets" ? "default" : "secrets")}
          classList={{ active: blurbType() === "secrets", "text-transparent": blurbType() !== "secrets" && !keys().has("tab") }}
        >
          secrets
        </button>
        <Show when={keys().has("party")}>
          <button class="navbarButton" onClick={togglePartyMode} classList={{ active: partyModeActive() }}>
            party
          </button>
        </Show>
        <button class="navbarButton" onClick={toggleChangelog} classList={{ active: changelogVisible() }}>
          changelog
        </button>
        <A href="/projects" class="navbarButton" activeClass="" inactiveClass="">
          projects
        </A>
      </div>
    </div>
  );
};

export default Navbar;
