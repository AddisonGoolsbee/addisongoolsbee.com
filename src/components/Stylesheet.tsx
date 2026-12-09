import { onCleanup } from "solid-js";

export default function Stylesheet(props: { css: string }) {
  const style = document.createElement("style");
  style.textContent = props.css;
  document.head.append(style);
  onCleanup(() => style.remove());
  return null;
}
