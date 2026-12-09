import type { ArcadeMeta, ArcadeMount } from "./types";

export interface ArcadeGame {
  meta: ArcadeMeta;
  load: () => Promise<ArcadeMount>;
}

const folder = (path: string) => path.split("/").at(-2)!;

export function catalog(
  metas: Record<string, ArcadeMeta>,
  mounts: Record<string, () => Promise<ArcadeMount>>,
): ArcadeGame[] {
  const loaders = new Map(Object.entries(mounts).map(([path, load]) => [folder(path), load]));
  return Object.entries(metas)
    .map(([path, meta]) => {
      const id = folder(path);
      if (meta.id !== id) throw new Error(`arcade game in games/${id} declares id "${meta.id}"`);
      const load = loaders.get(id);
      if (!load) throw new Error(`arcade game ${id} has no game.ts`);
      return { meta, load };
    })
    .sort((a, b) => a.meta.title.localeCompare(b.meta.title));
}
