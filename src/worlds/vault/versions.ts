export type DoorStyle = "template" | "blank" | "dots" | "slap" | "cipher";

export interface ArchiveVersion {
  version: string;
  date: string;
  description: string;
  route: string;
  style: DoorStyle;
  beyond: string;
}

const versionApps = import.meta.glob("../../previousVersions/*/App.tsx");

const eras: Record<string, Omit<ArchiveVersion, "version" | "route">> = {
  "0.1": { date: "August 2023", description: "Template-based site created in 1 hour", style: "template", beyond: "#1d2230" },
  "0.2": { date: "October 2023", description: "Host change, restarting from scratch", style: "blank", beyond: "#ffffff" },
  "1.0": { date: "November 2023", description: "Fully-functional MVP built in Solid.js", style: "dots", beyond: "#1e293b" },
  "1.1": { date: "May 2025", description: "Stuff", style: "slap", beyond: "#1b2333" },
  "1.2": { date: "August 2025", description: "Secrets", style: "cipher", beyond: "#18202e" },
};

export const archiveVersions: ArchiveVersion[] = Object.keys(versionApps)
  .map((path) => path.split("/")[3])
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  .map((version) => ({ version, route: `/v${version.replace(".", "_")}`, ...eras[version] }));
