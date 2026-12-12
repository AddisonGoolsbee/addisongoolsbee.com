import type { ArcadeMeta, ArcadeMount } from "./types";

export interface ArcadeGame {
  meta: ArcadeMeta;
  load: () => Promise<ArcadeMount>;
}

const folder = (path: string) => path.split("/").at(-2)!;

export const FRAME_ROOT = "/arcade-games/";

export function catalog(
  metas: Record<string, ArcadeMeta>,
  mounts: Record<string, () => Promise<ArcadeMount>>,
  framed: (src: string) => () => Promise<ArcadeMount> = (src) => () => import("./room/frame").then((m) => m.frameMount(src)),
): ArcadeGame[] {
  const loaders = new Map(Object.entries(mounts).map(([path, load]) => [folder(path), load]));
  return Object.entries(metas)
    .map(([path, meta]) => {
      const id = folder(path);
      if (meta.id !== id) throw new Error(`arcade game in games/${id} declares id "${meta.id}"`);
      if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`arcade game id "${id}" must be lowercase letters, digits and dashes`);
      if (!/^#[0-9a-f]{6}$/i.test(meta.accent)) throw new Error(`arcade game ${id} accent must be #rrggbb`);
      const load = loaders.get(id);
      if (meta.frame !== undefined) {
        if (load) throw new Error(`arcade game ${id} has both a frame and a game.ts`);
        if (!meta.frame.startsWith(`${FRAME_ROOT}${id}/`)) throw new Error(`arcade game ${id} frame must live under ${FRAME_ROOT}${id}/`);
        return { meta, load: framed(meta.frame) };
      }
      if (!load) throw new Error(`arcade game ${id} has no game.ts`);
      return { meta, load };
    })
    .sort((a, b) => a.meta.title.localeCompare(b.meta.title));
}
