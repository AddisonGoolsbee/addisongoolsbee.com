import { Component, createEffect, on, onCleanup, Show } from "solid-js";
import { wholePage } from "../secrets/wholePage";
import Logo from "../features/logo/Logo";
import { partyTab, partyTabArrived, partyTabSettled } from "../features/party/unlock";
import { celebrate } from "../features/party/arrival";
import { A } from "@solidjs/router";
import { prefetchProjects } from "../pages/flatStage";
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
  let stop: (() => void) | undefined;
  onCleanup(() => stop?.());
  const arrive = (tab: HTMLButtonElement) =>
    createEffect(
      on(partyTabArrived, (now) => {
        if (!now) return;
        stop?.();
        stop = celebrate(tab);
      }),
    );
  return (
    <div class="relative flex flex-row items-center z-[2000] justify-between animate-navBar m-[0.95rem] sm:mx-6 sm:text-xl text-lg">
      <Logo />
      <div data-nav class="flex flex-row items-center space-x-3 max-[399px]:space-x-1 max-[399px]:text-base max-[359px]:text-sm sm:space-x-7 sm:pr-2">
        <button
          class="navbarButton"
          onClick={() => setBlurbType(blurbType() === "secrets" ? "default" : "secrets")}
          classList={{ active: blurbType() === "secrets", "text-transparent": blurbType() !== "secrets" && !wholePage(), "text-gold": wholePage() }}
        >
          secrets
          <Show when={wholePage()}>
            <span aria-hidden="true" class="ml-0.5 align-super text-[0.6em]">
              ★
            </span>
          </Show>
        </button>
        <Show when={partyTab()}>
          <button
            ref={arrive}
            class="navbarButton"
            onClick={togglePartyMode}
            classList={{ active: partyModeActive() }}
            data-arrived={partyTabArrived() ? "" : undefined}
            onAnimationEnd={(e) => e.animationName === "partyTabGold" && partyTabSettled()}
          >
            party
          </button>
        </Show>
        <A href="/projects" class="navbarButton" activeClass="" inactiveClass="" onPointerEnter={prefetchProjects} onFocus={prefetchProjects}>
          projects
        </A>
        <button class="navbarButton" onClick={toggleChangelog} classList={{ active: changelogVisible() }}>
          changelog
        </button>
      </div>
    </div>
  );
};

export default Navbar;
