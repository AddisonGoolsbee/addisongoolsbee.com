export { LOOK, Look, type InputKind, type LookMode, type LookOptions } from "./look";
export { Controls, MOVE_KEYS, isMoveKey, type MoveInput } from "./controls";
export { bindLook, type BindOptions, type LookBinding, type LookHook } from "./bind";
export { createTouchControls, type TouchControls } from "./touch";
export { createCrosshair, type Crosshair } from "./crosshair";

export const LOOK_HINT = "Move the mouse to look, WASD to move, Space to jump, Esc frees the mouse";
export const TOUCH_HINT = "Left thumb moves, drag on the right to look, tap a thing to use it";
