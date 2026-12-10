import { Component } from "solid-js";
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
  const handleLogoClick = () => {
    // props.handleRecursion();
    window.location.reload();
  };

  return (
    <div class="relative flex flex-row items-center z-[2000] justify-between animate-navBar m-[0.95rem] sm:mx-6 sm:text-xl text-lg">
      <div
        class="relative h-[60%] cursor-pointer w-10 sm:w-12 z-[2000] transition-transform duration-300 ease-spring hover:-rotate-6 hover:scale-110 motion-reduce:transition-none"
        onClick={handleLogoClick}
      >
        <img
          src="/images/whiteLogo.svg"
          alt="logo"
          class="h-full w-full object-cover select-none drop-shadow-[0_2px_8px_rgba(0,0,0,.45)]"
          draggable="false"
        />
      </div>
      <div class="flex flex-row items-center space-x-3 sm:space-x-7 sm:pr-2">
        <button
          class="navbarButton"
          onClick={() => setBlurbType(blurbType() === "secrets" ? "default" : "secrets")}
          classList={{ active: blurbType() === "secrets", "text-transparent": blurbType() !== "secrets" }}
        >
          secrets
        </button>
        <button class="navbarButton" onClick={togglePartyMode} classList={{ active: partyModeActive() }}>
          party
        </button>
        <button class="navbarButton" onClick={toggleChangelog} classList={{ active: changelogVisible() }}>
          changelog
        </button>
        <A href="/projects" class="navbarButton max-[399px]:hidden" activeClass="" inactiveClass="">
          projects
        </A>
      </div>
    </div>
  );
};

export default Navbar;
