import type { ArcadeMeta, ArcadeMount } from "./types";

export interface ArcadeGame {
  meta: ArcadeMeta;
  load: () => Promise<ArcadeMount>;
}

const folder = (path: string) => path.split("/").at(-2)!;

export const FRAME_ROOT = "/arcade-games/";
export const TITLE_MAX = 24;
export const GOAL_MAX = 80;
export const LEGEND_ROWS = 6;

export function catalog(
  metas: Record<string, ArcadeMeta>,
  mounts: Record<string, () => Promise<ArcadeMount>>,
  builds: ReadonlySet<string> = new Set(),
  framed: (src: string) => () => Promise<ArcadeMount> = (src) => () => import("./room/frame").then((m) => m.frameMount(src)),
): ArcadeGame[] {
  const loaders = new Map(Object.entries(mounts).map(([path, load]) => [folder(path), load]));
  return Object.entries(metas)
    .flatMap(([path, meta]) => {
      const id = folder(path);
      if (meta.id !== id) throw new Error(`arcade game in games/${id} declares id "${meta.id}"`);
      if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`arcade game id "${id}" must be lowercase letters, digits and dashes`);
      if (meta.title.length > TITLE_MAX) throw new Error(`arcade game ${id} title is over ${TITLE_MAX} characters`);
      if (!/^#[0-9a-f]{6}$/i.test(meta.accent)) throw new Error(`arcade game ${id} accent must be #rrggbb`);
      if (!meta.legend) throw new Error(`arcade game ${id} has no legend`);
      if (meta.legend.goal.length > GOAL_MAX) throw new Error(`arcade game ${id} legend goal is over ${GOAL_MAX} characters`);
      if (meta.legend.keys.length === 0 || meta.legend.keys.length > LEGEND_ROWS || meta.legend.touch.length > LEGEND_ROWS) throw new Error(`arcade game ${id} legend needs 1 to ${LEGEND_ROWS} rows`);
      const load = loaders.get(id);
      if (meta.frame === undefined) {
        if (meta.optional) throw new Error(`arcade game ${id} is optional but has no frame`);
        if (!load) throw new Error(`arcade game ${id} has no game.ts`);
        return [{ meta, load }];
      }
      if (load) throw new Error(`arcade game ${id} has both a frame and a game.ts`);
      if (!meta.frame.startsWith(`${FRAME_ROOT}${id}/`)) throw new Error(`arcade game ${id} frame must live under ${FRAME_ROOT}${id}/`);
      if (!builds.has(id)) {
        if (meta.optional) return [];
        throw new Error(`arcade game ${id} has no public${FRAME_ROOT}${id}/index.html`);
      }
      return [{ meta, load: framed(meta.frame) }];
    })
    .sort((a, b) => a.meta.title.localeCompare(b.meta.title));
}
