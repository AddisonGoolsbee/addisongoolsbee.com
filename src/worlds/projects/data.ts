export interface RawRepo {
  name: string;
  description: string;
  language: string;
  homepage: string;
  url: string;
  stars: number;
  created: string;
  pushed: string;
  base: number;
  dt: number[];
  files: number[];
  lang: number[];
  subjects: string[];
  hashes: string[];
  images?: Picture[];
}

export interface Picture {
  file: string;
  w: number;
  h: number;
  alt: string;
  kind?: "site" | "code";
}

export interface RawData {
  login: string;
  generated: string;
  languages: string[];
  repos: RawRepo[];
}

export interface Commit {
  repo: number;
  index: number;
  time: number;
  files: number;
  language: string;
  subject: string;
  hash: string;
}

export interface Repo {
  index: number;
  name: string;
  description: string;
  language: string;
  homepage: string;
  url: string;
  stars: number;
  commits: Commit[];
  first: number;
  last: number;
  files: number;
  images: Picture[];
}

export interface Projects {
  generated: number;
  repos: Repo[];
  commits: Commit[];
}

const DAY = 86400;

const languageOf = (raw: RawData, repo: RawRepo, i: number) => {
  const l = repo.lang[i];
  return l >= 0 ? raw.languages[l] : "";
};

export function decode(raw: RawData): Projects {
  const repos = raw.repos.map((r, index): Repo => {
    let time = r.base;
    const commits = r.dt.map((dt, i): Commit => {
      time += dt;
      return {
        repo: index,
        index: i,
        time,
        files: r.files[i],
        language: languageOf(raw, r, i),
        subject: r.subjects[i],
        hash: r.hashes[i],
      };
    });
    const counts = new Map<string, number>();
    for (const c of commits) if (c.language) counts.set(c.language, (counts.get(c.language) ?? 0) + 1);
    const dominant = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
    return {
      index,
      name: r.name,
      description: r.description,
      language: r.language || dominant,
      homepage: r.homepage,
      url: r.url,
      stars: r.stars,
      commits,
      first: commits[0].time,
      last: commits[commits.length - 1].time,
      files: commits.reduce((n, c) => n + c.files, 0),
      images: r.images ?? [],
    };
  });
  const commits = repos.flatMap((r) => r.commits).sort((a, b) => a.time - b.time);
  return { generated: Date.parse(`${raw.generated}T23:59:59Z`) / 1000, repos, commits };
}

const yearOf = (t: number) => new Date(t * 1000).getUTCFullYear();

const years = (repo: Repo) => [...new Set(repo.commits.map((c) => String(yearOf(c.time))))];

export function yearsActive(repo: Repo) {
  const a = yearOf(repo.first);
  const b = yearOf(repo.last);
  return a === b ? `${a}` : `${a}–${b}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatMonth(t: number) {
  const d = new Date(t * 1000);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatDay(t: number) {
  const d = new Date(t * 1000);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export interface Highlight {
  label: string;
  commit: Commit;
}

const NOISE = [
  /^(merge|merged|wip|revert|squash|bump|release|initial|init|first commit|readme|version|update|updated|updates|remove|removed|drop|tweak|migrate)\b/i,
  /^(strip|trim|shorten|document|record|log|note|bring|tidy|polish|lint|format|comment|ignore|move|moved|resolve|delete|clean|cleaned|cleanup|need|needs|working on|attempt|give up)\b/i,
  /\b(wip|session limit|watchdog|typo|oops|asdf|lol|todo|readme|gitignore|index\.html|ip address|url|license|dependencies|deps|formatting|comments?|docstrings?|notes|decision log|changelog|deviations|debug|conflicts?|stuff|crappy|buggy|again|failed|failure|doesn't work|still|folder|files|vscode|if statement|env\.example|requirements\.txt)\b/i,
  /secret|hint|kumquat|easter|hidden|unlock|password|cheat|konami/i,
  /(.)\1\1|[:;][()]|\?\?|!!/,
];
const VAGUE = new Set(
  "a an the and or of to for in on at with by from it its this that some more all any new old few bit lot little up out down off as is are be was were not now just also again still very really back into over code file files folder folders directory directories stuff thing things change changes changed update updates updated fix fixes fixed refactor refactored optimize improve improved improvements add added create created make made remove removed implement implemented enable enabled finish finished work works working progress functionality function functions organization structure redundancy validation input user experience broken features feature minor small misc various relevant utils util utility utilities script scripts error errors handling codes messages data model missing naming conventions edge cases processing name if statement project app setup set scaffold skeleton template base basic test tests testing variable variables instructions page site version git main branch write wrote edit tweak tweaks issue issues bug bugs error errors style styles none".split(" "),
);

const words = (subject: string) => subject.replace(/[…]+$/, "").toLowerCase().match(/[a-z0-9][a-z0-9.+#'-]*/g) ?? [];

export const quotable = (subject: string) => {
  const w = words(subject);
  return w.length >= 3 && w.some((x) => !VAGUE.has(x)) && !NOISE.some((re) => re.test(subject));
};

const weight = (c: Commit) => Math.log2(2 + c.files) - (c.subject.endsWith("…") ? 0.5 : 0);

export function highlights(repo: Repo): Highlight[] {
  const { commits } = repo;
  const seen = new Set<string>();
  const good = commits.filter((c) => {
    if (!quotable(c.subject) || (/^fix(e[sd])?\b/i.test(c.subject) && words(c.subject).length < 5)) return false;
    const key = words(c.subject).slice(0, 3).join(" ").replace(/\d+/g, "#");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!good.length) return [];
  const n = commits.length;
  const start = good[0].index < Math.max(3, n * 0.15) ? good[0] : null;
  const end = good[good.length - 1];
  const lately = end !== start && end.index >= n * 0.75 ? end : null;
  const turns = good
    .filter((c) => c !== start && c !== lately)
    .sort((a, b) => weight(b) - weight(a))
    .slice(0, start || lately ? 2 : 3)
    .sort((a, b) => a.index - b.index);
  return [
    ...(start ? [{ label: "Started", commit: start }] : []),
    ...turns.map((commit) => ({ label: "Then", commit })),
    ...(lately ? [{ label: "Lately", commit: lately }] : []),
  ];
}

export function activity(repo: Repo, bins: number) {
  const span = Math.max(repo.last - repo.first, DAY);
  const counts = new Array<number>(bins).fill(0);
  for (const c of repo.commits) counts[Math.min(bins - 1, Math.floor(((c.time - repo.first) / span) * bins))]++;
  return counts;
}

export function countUpTo(sorted: number[], value: number) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export const pictureUrl = (picture: Picture, size: "thumb" | "large") =>
  `/project-media/${picture.file}${size === "thumb" ? "-t" : ""}.webp`;

export const commitUrl = (repo: Repo, commit: Commit) => `${repo.url}/commit/${commit.hash}`;

export function matches(repo: Repo, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [repo.name, repo.description, repo.language, yearsActive(repo), ...years(repo)].some((s) => s.toLowerCase().includes(q));
}

export function substance(repo: Repo) {
  return (
    Math.log2(1 + repo.commits.length) +
    0.5 * Math.log2(1 + repo.files) +
    (repo.homepage ? 2 : 0) +
    (repo.images.length ? 2 : 0) +
    Math.min(repo.description.length, 120) / 30
  );
}

export const shown = (repo: Repo) => repo.images.some((p) => p.kind !== "code");

export function featured(repos: Repo[], count: number, skip: string) {
  return repos
    .filter((r) => r.name !== skip && shown(r))
    .sort((a, b) => substance(b) - substance(a))
    .slice(0, count);
}

export const listOrder = (repos: Repo[], query: string) => repos.filter((r) => matches(r, query)).sort((a, b) => b.last - a.last);
