const LANGUAGES: Record<string, string> = {
  TypeScript: "#4fd8c8",
  JavaScript: "#ffcf3f",
  Python: "#7d9dff",
  Rust: "#ff8656",
  "C#": "#b07cff",
  "C++": "#ff5d7a",
  C: "#ff9fc0",
  HTML: "#ffad5e",
  CSS: "#d2b6ff",
  Shell: "#86ea8a",
  Lua: "#6fe9ff",
  Hack: "#f0e6c8",
  "Jupyter Notebook": "#ff87e1",
};

const OTHER = "#9aa6d6";

export const languageColor = (language: string) => LANGUAGES[language] ?? OTHER;

export function rgbOf(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
}
