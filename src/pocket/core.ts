import { consumes, findRecipe, matchUse, recipeOutcome } from "./rules";
import { empty, parse, serialize, STORE_KEY } from "./store";
import type { Defs, ItemDef, Outcome, PlaceDef, PocketEvents, Recipe, Saved, Use, UseContext } from "./types";

type Listener<T> = (detail: T) => void;
type EventName = keyof PocketEvents | (string & {});
type Detail<K> = K extends keyof PocketEvents ? PocketEvents[K] : unknown;

export interface PocketStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const copy = (s: Saved): Saved => ({ ...s, items: [...s.items], found: [...s.found] });

export function createPocket(storage: PocketStorage) {
  let state: Saved = parse(storage.getItem(STORE_KEY));
  let base: Saved = copy(state);
  const items = new Map<string, ItemDef>();
  const unlocks = new Map<string, ItemDef>();
  const places = new Map<string, PlaceDef>();
  const recipes: Recipe[] = [];
  const uses: Use[] = [];
  const holds = new Set<string>();
  const listeners = new Map<string, Set<Listener<never>>>();
  const useHandlers = new Map<string, Set<Listener<UseContext>>>();
  const here = new Set<string>();
  let world = "home";
  let pending: ReturnType<typeof setTimeout> | undefined;

  function emit<K extends EventName>(type: K, detail?: Detail<K>) {
    listeners.get(type)?.forEach((fn) => (fn as Listener<Detail<K>>)(detail as Detail<K>));
  }

  function on<K extends EventName>(type: K, fn: Listener<Detail<K>>) {
    let set = listeners.get(type);
    if (!set) listeners.set(type, (set = new Set()));
    set.add(fn as Listener<never>);
    return () => void set!.delete(fn as Listener<never>);
  }

  function merged(): Saved {
    const stored = parse(storage.getItem(STORE_KEY));
    const added = state.items.filter((id) => !base.items.includes(id));
    const removed = base.items.filter((id) => !state.items.includes(id));
    const items = [...new Set([...stored.items.filter((id) => !removed.includes(id)), ...added])];
    const held = state.held !== base.held ? state.held : stored.held;
    return {
      v: 1,
      items,
      found: [...new Set([...stored.found, ...state.found, ...items])],
      held: held && items.includes(held) ? held : null,
    };
  }

  function write(next: Saved) {
    state = next;
    base = copy(next);
    storage.setItem(STORE_KEY, serialize(next));
    emit("change");
  }

  const commit = () => write(merged());

  function discover(id: string, kind: "item" | "unlock") {
    if (state.found.includes(id)) return false;
    state.found.push(id);
    emit("discover", { id, kind, count: state.found.length });
    return true;
  }

  const has = (id: string) => state.items.includes(id);
  const found = (id: string) => state.found.includes(id);

  function add(id: string) {
    if (has(id)) return false;
    state.items.push(id);
    const fresh = discover(id, "item");
    emit("give", { id, fresh });
    return true;
  }

  function remove(id: string) {
    if (!has(id)) return false;
    state.items = state.items.filter((x) => x !== id);
    if (state.held === id) {
      state.held = null;
      emit("hold", { id: null });
    }
    emit("take", { id });
    return true;
  }

  function give(id: string) {
    const added = add(id);
    if (added) commit();
    return added;
  }

  function take(id: string) {
    const removed = remove(id);
    if (removed) commit();
    return removed;
  }

  function unlock(id: string) {
    if (discover(id, "unlock")) commit();
  }

  function hold(id: string | null) {
    const next = id && has(id) ? id : null;
    if (next === state.held) return;
    state.held = next;
    emit("hold", { id: next });
    commit();
  }

  function combine(a: string, b: string): Outcome {
    if (a === b || !has(a) || !has(b)) return { kind: "none" };
    const recipe = findRecipe(recipes, a, b);
    const outcome = recipeOutcome(recipe);
    if (recipe && outcome.kind === "made") {
      for (const id of [a, b]) if (!recipe.keep?.includes(id)) remove(id);
      if (recipe.makes) add(recipe.makes);
      if (recipe.unlock) discover(recipe.unlock, "unlock");
      commit();
    }
    emit("combine", { a, b, outcome });
    if (outcome.kind === "hint") emit("hint", { text: outcome.text });
    return outcome;
  }

  function apply(rule: Use) {
    pending = undefined;
    if (state.held === rule.item) {
      if (consumes(rule)) remove(rule.item);
      if (rule.makes) add(rule.makes);
      if (rule.unlock) discover(rule.unlock, "unlock");
      if (rule.hint !== undefined) emit("hint", { text: rule.hint });
      commit();
    }
  }

  function use(onTarget = false) {
    if (pending) return false;
    const rule = matchUse(uses.filter((u) => !u.word && (!onTarget || u.place)), { held: state.held, world, places: here, has });
    if (!rule) return false;
    const ctx: UseContext = { item: rule.item, world, place: rule.place, rule };
    useHandlers.get(rule.item)?.forEach((fn) => fn(ctx));
    useHandlers.get("*")?.forEach((fn) => fn(ctx));
    emit("use", ctx);
    pending = setTimeout(() => apply(rule), rule.delay ?? 700);
    return true;
  }

  function say(hash: string) {
    emit("say", { hash });
    if (pending) return false;
    const rule = matchUse(uses.filter((u) => u.word === hash), { held: state.held, world, places: here, has });
    if (!rule) return false;
    const ctx: UseContext = { item: rule.item, world, place: rule.place, rule };
    useHandlers.get(rule.item)?.forEach((fn) => fn(ctx));
    emit("use", ctx);
    apply(rule);
    return true;
  }

  function at(place: string, present: boolean) {
    if (present === here.has(place)) return;
    const def = places.get(place);
    if (present && def && def.world !== world) return;
    if (present) here.add(place);
    else here.delete(place);
    emit("place", { id: place, here: present });
  }

  function enter(next: string) {
    if (next === world) return;
    world = next;
    here.clear();
    emit("world", { id: next });
  }

  function register(defs: Defs) {
    defs.items?.forEach((d) => items.set(d.id, d));
    defs.unlocks?.forEach((d) => unlocks.set(d.id, d));
    defs.places?.forEach((d) => places.set(d.id, d));
    if (defs.recipes) recipes.push(...defs.recipes);
    if (defs.uses) uses.push(...defs.uses);
    defs.holds?.forEach((id) => holds.add(id));
  }

  const usable = (id: string) => holds.has(id) || uses.some((u) => u.item === id) || recipes.some((r) => r.a === id || r.b === id);

  function onUse(item: string, fn: Listener<UseContext>) {
    let set = useHandlers.get(item);
    if (!set) useHandlers.set(item, (set = new Set()));
    set.add(fn);
    return () => void set!.delete(fn);
  }

  function reload(raw: string | null) {
    state = parse(raw);
    base = copy(state);
    emit("change");
  }

  function reset() {
    if (pending) clearTimeout(pending);
    pending = undefined;
    here.clear();
    write(empty());
  }

  return {
    register,
    give,
    has,
    take,
    hold,
    held: () => state.held,
    combine,
    unlock,
    found,
    at,
    use,
    say,
    enter,
    world: () => world,
    onUse,
    on,
    emit,
    items: () => [...state.items],
    discovered: () => [...state.found],
    count: () => state.found.length,
    item: (id: string) => items.get(id) ?? unlocks.get(id),
    isUnlock: (id: string) => unlocks.has(id),
    usable,
    reload,
    reset,
  };
}

export type Pocket = ReturnType<typeof createPocket>;
