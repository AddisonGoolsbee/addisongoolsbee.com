import type { ComponentProps } from "solid-js";
import { insert } from "solid-js/web";
import Changelog from "../components/Changelog";
import liveCss from "../index.css?inline";

// The live changelog over a frozen page, in a shadow root so the live and frozen stylesheets never meet.
export default function LiveChangelog(props: ComponentProps<typeof Changelog>) {
  const host = (<div style={{ display: "contents" }} />) as HTMLDivElement;
  insert(
    host.attachShadow({ mode: "open" }),
    <>
      <style>{liveCss}</style>
      <Changelog {...props} />
    </>,
  );
  return host;
}
