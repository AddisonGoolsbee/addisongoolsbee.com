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
  site?: boolean;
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
  quote: boolean;
}

export const quotable = (subject: string) =>
  subject.length >= 12 &&
  !/^(wip\b|merge\b|updates?\b|update\s+\S+$|fix(es|ed)?\b\S*$|finished|first commit|initial commit|init\b|minor\b|small\b|misc\b|cleanup$|test(ing)?$)/i.test(subject) &&
  !/interrupted by session limit/i.test(subject);

export function highlights(repo: Repo): Highlight[] {
  const { commits } = repo;
  const first = commits[0];
  const good = commits.filter((c) => quotable(c.subject));
  const picks: Highlight[] = [{ label: "Started", commit: first, quote: quotable(first.subject) }];
  const biggest = good.reduce<Commit | null>((a, b) => (!a || b.files > a.files ? b : a), null);
  const latest = good[good.length - 1];
  if (biggest && biggest !== first && biggest !== latest) picks.push({ label: "Biggest", commit: biggest, quote: true });
  if (latest && latest !== first) picks.push({ label: "Latest", commit: latest, quote: true });
  return picks;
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

export function featured(repos: Repo[], count: number, skip: string) {
  return repos
    .filter((r) => r.name !== skip)
    .sort((a, b) => substance(b) - substance(a))
    .slice(0, count);
}

export const listOrder = (repos: Repo[], query: string) => repos.filter((r) => matches(r, query)).sort((a, b) => b.last - a.last);
