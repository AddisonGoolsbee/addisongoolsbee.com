import { createSignal, onCleanup, type Component } from "solid-js";

const RADIUS = 46;

const Stick: Component<{ onMove: (x: number, y: number) => void }> = (props) => {
  const [knob, setKnob] = createSignal({ x: 0, y: 0 });
  const [active, setActive] = createSignal(false);
  let pad!: HTMLDivElement;
  let id = -1;
  onCleanup(() => props.onMove(0, 0));

  const move = (e: PointerEvent) => {
    const r = pad.getBoundingClientRect();
    let x = e.clientX - (r.left + r.width / 2);
    let y = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(x, y);
    if (len > RADIUS) {
      x = (x / len) * RADIUS;
      y = (y / len) * RADIUS;
    }
    setKnob({ x, y });
    props.onMove(x / RADIUS, y / RADIUS);
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1;
    setActive(false);
    setKnob({ x: 0, y: 0 });
    props.onMove(0, 0);
  };

  return (
    <div
      ref={pad}
      data-testid="vault-stick"
      class="absolute left-6 bottom-8 z-10 w-32 h-32 rounded-full bg-starlight/10 border-2 border-starlight/25 touch-none"
      onPointerDown={(e) => {
        id = e.pointerId;
        pad.setPointerCapture(id);
        setActive(true);
        move(e);
      }}
      onPointerMove={(e) => e.pointerId === id && move(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div
        class="absolute left-1/2 top-1/2 w-14 h-14 -ml-7 -mt-7 rounded-full bg-moonlit-hi/90 shadow-float"
        classList={{ "transition-transform duration-300 ease-spring": !active() }}
        style={{ transform: `translate(${knob().x}px, ${knob().y}px)` }}
      />
    </div>
  );
};

export default Stick;
