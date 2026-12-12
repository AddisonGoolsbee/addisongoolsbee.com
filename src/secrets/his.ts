const files = import.meta.glob<string>("../assets/his/*.{webp,png,jpg}", { eager: true, query: "?url", import: "default" });

export const his = (name: string): string | undefined => Object.entries(files).find(([path]) => path.replace(/^.*\//, "").replace(/\.\w+$/, "") === name)?.[1];
