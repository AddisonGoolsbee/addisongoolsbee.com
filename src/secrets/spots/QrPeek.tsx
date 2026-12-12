import { createSignal, onMount, Show } from "solid-js";
import { his } from "../his";
import { unseal } from "../places";

export const qrRows = (bits: string) => bits.split("\n").map((row) => [...row].map((b) => b === "1"));

export default function QrPeek(props: { image?: HTMLImageElement }) {
  const [rows, setRows] = createSignal<boolean[][]>();
  const [out, setOut] = createSignal(false);
  onMount(() => void (his("apple-1") && unseal("qr").then((b) => setRows(qrRows(b)))));
  const box = () => props.image?.getBoundingClientRect();
  return (
    <Show when={rows() && box()}>
      <svg
        data-testid="qr-peek"
        viewBox={`-2 -2 ${rows()!.length + 4} ${rows()!.length + 4}`}
        class="fixed z-[499] bg-white rounded-md shadow-float transition-transform duration-500 ease-spring touch-none"
        style={{ left: `${box()!.left + box()!.width * 0.62}px`, top: `${box()!.top + box()!.height * 0.5}px`, width: `${box()!.width * 0.34}px`, transform: out() ? "translateX(70%)" : "none" }}
        onPointerDown={() => setOut(true)}
        onPointerUp={() => setOut(false)}
        onPointerLeave={() => setOut(false)}
      >
        {rows()!.flatMap((row, y) => row.map((on, x) => (on ? <rect x={x} y={y} width="1.02" height="1.02" fill="#000" /> : null)))}
      </svg>
    </Show>
  );
}
