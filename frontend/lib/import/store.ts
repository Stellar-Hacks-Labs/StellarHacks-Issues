import type { ArchiveHackathon, ArchiveProject } from "./archive.ts";

/**
 * Where an import writes, and how a re-run finds what it already wrote.
 *
 * Identity is the source pair `(provider, sourceId)`, not the title. Titles
 * change on Devpost after a weekend; a re-run that keyed on the title would
 * insert a second copy of the same project.
 */

export interface StoredHackathon extends ArchiveHackathon {
  updatedAt: string;
}

export interface ImportStore {
  get(provider: string, sourceId: string): Promise<StoredHackathon | null>;
  put(archive: ArchiveHackathon): Promise<StoredHackathon>;
  list(): Promise<StoredHackathon[]>;
}

export interface Checkpoint {
  sourceUrl: string;
  nextIndex: number;
  completed: string[];
}

export function memoryStore(seed: StoredHackathon[] = []): ImportStore {
  const rows = new Map<string, StoredHackathon>();

  for (const row of seed) {
    rows.set(keyOf(row.provider, row.sourceId), structuredClone(row));
  }

  return {
    async get(provider, sourceId) {
      const found = rows.get(keyOf(provider, sourceId));
      return found === undefined ? null : structuredClone(found);
    },
    async put(archive) {
      const stored: StoredHackathon = {
        ...structuredClone(archive),
        updatedAt: new Date().toISOString(),
      };
      rows.set(keyOf(archive.provider, archive.sourceId), stored);
      return structuredClone(stored);
    },
    async list() {
      return [...rows.values()].map((row) => structuredClone(row));
    },
  };
}

function keyOf(provider: string, sourceId: string): string {
  return `${provider}:${sourceId}`;
}

export function projectKey(project: ArchiveProject): string {
  return project.sourceId;
}

/** Merge a freshly mapped archive onto what is already stored. */
export function mergeArchive(existing: ArchiveHackathon | null, incoming: ArchiveHackathon): ArchiveHackathon {
  if (existing === null) {
    return incoming;
  }

  const byId = new Map(existing.projects.map((project) => [project.sourceId, project]));

  for (const project of incoming.projects) {
    byId.set(project.sourceId, project);
  }

  return {
    ...incoming,
    projects: [...byId.values()],
  };
}
