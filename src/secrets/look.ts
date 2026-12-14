import { batch, createSignal, type Accessor } from "solid-js";
import { partyModeActive, recursionLevel } from "../utils/state";

export type FilterId = "mirror" | "squircle" | "facets" | "sketch" | "blur" | "invert" | "prism" | "big" | "small" | "quad";
export type NameStyleId = "rainbow" | "echo" | "upside" | "segments";
export type ParticleMode =
  | { kind: "circle" }
  | { kind: "emoji"; emoji: string }
  | { kind: "image"; src: string }
  | { kind: "moons" }
  | { kind: "highlight" }
  | { kind: "commits" };
export type BackdropId = "space" | "eclipse" | "daylight" | "planetarium";
export type MarkId = "lines" | "choir" | "trail" | "gnome";
export type PropId = "hat" | "shades" | "brows" | "cap" | "sparkles" | "cloud";
export type SceneId = "slow" | "gravity" | "app";

export const FILTER_ORDER: readonly FilterId[] = ["mirror", "squircle", "facets", "sketch", "blur", "invert", "prism", "big", "small", "quad"];
export const NAME_ORDER: readonly NameStyleId[] = ["rainbow", "echo", "upside", "segments"];
export const MARK_ORDER: readonly MarkId[] = ["lines", "choir", "trail", "gnome"];
export const PROP_ORDER: readonly PropId[] = ["cloud", "cap", "hat", "brows", "shades", "sparkles"];
export const PROP_SLOT: Record<PropId, "head" | "face" | "aura"> = { hat: "head", cap: "head", cloud: "head", brows: "face", shades: "face", sparkles: "aura" };
export const SCENE_ORDER: readonly SceneId[] = ["slow", "gravity", "app"];

export interface PersonaFields {
  name?: string;
  blurb?: string;
  portrait?: string;
  title?: string;
  resume?: string;
  sound?: string;
  turn?: boolean;
}

export interface Persona {
  id: string;
  name: string;
  blurb: string | null;
  portrait: string;
  title: string;
  resume: string;
  sound: string | null;
  turn: boolean;
}

export const DEFAULT_PERSONA: Persona = {
  id: "default",
  name: "Addison Goolsbee",
  blurb: null,
  portrait: "/images/profile.webp",
  title: "Addison Goolsbee",
  resume: "resume.pdf",
  sound: null,
  turn: false,
};

export interface Entry<T> {
  id: string;
  data: T;
}

export interface Looks {
  v: 1;
  persona: Entry<PersonaFields>[];
  particles: Entry<ParticleMode>[];
  backdrop: Entry<BackdropId>[];
  filter: FilterId[];
  name: NameStyleId[];
  marks: MarkId[];
  props: PropId[];
  scene: SceneId[];
}

export interface Look {
  persona: Persona;
  filters: FilterId[];
  nameStyles: NameStyleId[];
  particles: ParticleMode;
  backdrop: BackdropId;
  marks: MarkId[];
  props: PropId[];
  scene: { party: boolean; slow: boolean; gravity: boolean; app: boolean; recursion: number };
  guests: string[];
}

export const PARTY_EXTRAS = ["disco-name", "two-moons", "loose-logo", "satellite"] as const;
export type PartyExtra = (typeof PARTY_EXTRAS)[number];

export interface PartyInput {
  look: Accessor<Look>;
  found: Accessor<ReadonlySet<string>>;
}

export type Move =
  | { channel: "persona"; id: string; data: PersonaFields }
  | { channel: "particles"; id: string; data: ParticleMode }
  | { channel: "backdrop"; id: BackdropId }
  | { channel: "filter"; id: FilterId }
  | { channel: "name"; id: NameStyleId }
  | { channel: "marks"; id: MarkId }
  | { channel: "props"; id: PropId }
  | { channel: "scene"; id: SceneId };

export const emptyLooks = (): Looks => ({ v: 1, persona: [], particles: [], backdrop: [], filter: [], name: [], marks: [], props: [], scene: [] });

const top = <T,>(stack: Entry<T>[]) => stack[stack.length - 1];

export function resolvePersona(stack: Entry<PersonaFields>[]): Persona {
  const p: Persona = { ...DEFAULT_PERSONA, id: top(stack)?.id ?? "default" };
  for (const field of ["name", "blurb", "portrait", "title", "resume", "sound"] as const) {
    for (let i = stack.length - 1; i >= 0; i--) {
      const v = stack[i].data[field];
      if (v !== undefined) {
        (p as unknown as Record<string, string>)[field] = v;
        if (field === "portrait") p.turn = !!stack[i].data.turn;
        break;
      }
    }
  }
  return p;
}

const ordered = <T,>(set: readonly T[], order: readonly T[]) => order.filter((x) => set.includes(x));

export function resolve(looks: Looks, extra: { party: boolean; recursion: number; guests: string[] }): Look {
  const persona = resolvePersona(looks.persona);
  return {
    persona,
    filters: ordered(looks.filter, FILTER_ORDER),
    nameStyles: ordered(looks.name, NAME_ORDER),
    particles: top(looks.particles)?.data ?? { kind: "circle" },
    backdrop: top(looks.backdrop)?.data ?? "space",
    marks: ordered(looks.marks, MARK_ORDER),
    props: ordered(looks.props, PROP_ORDER),
    scene: { party: extra.party, slow: looks.scene.includes("slow"), gravity: looks.scene.includes("gravity"), app: looks.scene.includes("app"), recursion: extra.recursion },
    guests: extra.guests.filter((src) => src !== persona.portrait),
  };
}

const stackOf = (looks: Looks, m: Move) =>
  m.channel === "persona" ? looks.persona : m.channel === "particles" ? looks.particles : m.channel === "backdrop" ? looks.backdrop : null;
const setOf = (looks: Looks, m: Move) =>
  (m.channel === "filter" ? looks.filter : m.channel === "name" ? looks.name : m.channel === "marks" ? looks.marks : m.channel === "props" ? looks.props : looks.scene) as string[];

export function moveOn(looks: Looks, m: Move) {
  const stack = stackOf(looks, m);
  return stack ? top(stack as Entry<unknown>[])?.id === m.id : setOf(looks, m).includes(m.id);
}

export const isOn = (looks: Looks, moves: readonly Move[]) => moves.length > 0 && moves.every((m) => moveOn(looks, m));

const clone = (l: Looks): Looks => ({
  v: 1,
  persona: [...l.persona],
  particles: [...l.particles],
  backdrop: [...l.backdrop],
  filter: [...l.filter],
  name: [...l.name],
  marks: [...l.marks],
  props: [...l.props],
  scene: [...l.scene],
});

export function apply(looks: Looks, moves: readonly Move[], on: boolean): Looks {
  const next = clone(looks);
  for (const m of moves) {
    const stack = stackOf(next, m) as Entry<unknown>[] | null;
    if (stack) {
      const at = stack.findIndex((e) => e.id === m.id);
      if (at >= 0) stack.splice(at, 1);
      if (on) stack.push({ id: m.id, data: "data" in m ? m.data : m.id });
    } else {
      const set = setOf(next, m);
      const at = set.indexOf(m.id);
      if (at >= 0) set.splice(at, 1);
      if (on && m.channel === "props") next.props = next.props.filter((p) => PROP_SLOT[p] !== PROP_SLOT[m.id]);
      if (on) setOf(next, m).push(m.id);
    }
  }
  return next;
}

export const toggle = (looks: Looks, moves: readonly Move[]) => apply(looks, moves, !isOn(looks, moves));

export const isClean = (l: Looks) => !l.persona.length && !l.particles.length && !l.backdrop.length && !l.filter.length && !l.name.length && !l.marks.length && !l.props.length && !l.scene.length;

export const LOOKS_STORE = "looks";

export function parseLooks(raw: string | null): Looks {
  if (!raw) return emptyLooks();
  try {
    const d = JSON.parse(raw) as Partial<Looks>;
    if (d?.v !== 1) return emptyLooks();
    const arr = <T,>(x: unknown) => (Array.isArray(x) ? (x as T[]) : []);
    return {
      v: 1,
      persona: arr(d.persona),
      particles: arr(d.particles),
      backdrop: arr(d.backdrop),
      filter: ordered(arr<FilterId>(d.filter), FILTER_ORDER),
      name: ordered(arr<NameStyleId>(d.name), NAME_ORDER),
      marks: ordered(arr<MarkId>(d.marks), MARK_ORDER),
      props: ordered(arr<PropId>(d.props), PROP_ORDER),
      scene: ordered(arr<SceneId>(d.scene), SCENE_ORDER),
    };
  } catch {
    return emptyLooks();
  }
}

const [looks, setLooksSignal] = createSignal<Looks>(parseLooks(sessionStorage.getItem(LOOKS_STORE)));

export const currentLooks = looks;

export const GUESTS_STORE = "guests";

const readGuests = (): string[] => {
  try {
    const g = JSON.parse(localStorage.getItem(GUESTS_STORE) ?? "[]");
    return Array.isArray(g) ? g.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};

const [guests, setGuests] = createSignal<string[]>(readGuests());

export function setLooks(next: Looks) {
  sessionStorage.setItem(LOOKS_STORE, JSON.stringify(next));
  const met = [...new Set(next.persona.map((e) => e.data.portrait).filter((src): src is string => !!src && !guests().includes(src)))];
  batch(() => {
    if (met.length) {
      const all = [...guests(), ...met];
      localStorage.setItem(GUESTS_STORE, JSON.stringify(all));
      setGuests(all);
    }
    setLooksSignal(next);
  });
}

export function forgetGuests() {
  localStorage.removeItem(GUESTS_STORE);
  setGuests([]);
}

export const look = (): Look => resolve(looks(), { party: partyModeActive(), recursion: recursionLevel(), guests: guests() });

export const toggleMoves = (moves: readonly Move[]) => setLooks(toggle(looks(), moves));
export const showMoves = (moves: readonly Move[]) => setLooks(apply(looks(), moves, true));
export const hideMoves = (moves: readonly Move[]) => setLooks(apply(looks(), moves, false));
export const movesOn = (moves: readonly Move[]) => isOn(looks(), moves);
export const clearLooks = () => setLooks(emptyLooks());
