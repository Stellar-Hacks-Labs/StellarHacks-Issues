import type { ArchiveHackathon, ImportAdapter } from "./archive.ts";
import { archiveProblems } from "./archive.ts";
import { mergeArchive, type Checkpoint, type ImportStore } from "./store.ts";

/**
 * A rate-limited, resumable import.
 *
 * Public gallery pages are fetched one after another with a pause, because a
 * burst against Devpost is how an import gets blocked halfway through. The
 * checkpoint records how far the job got, so a stop is a resume rather than a
 * second copy of the projects already written. Dry-run maps everything and
 * writes nothing.
 */

export interface ImportReport {
  dryRun: boolean;
  sourceUrl: string;
  created: string[];
  updated: string[];
  unchanged: string[];
  skipped: string[];
  problems: string[];
  projectCount: number;
}

export interface ImportJobOptions {
  adapter: ImportAdapter;
  sourceUrl: string;
  body: string;
  store: ImportStore;
  dryRun?: boolean;
  intervalMs?: number;
  checkpoint?: Checkpoint | null;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** Called after each project is considered, so a caller can persist progress. */
  onProgress?: (checkpoint: Checkpoint) => Promise<void> | void;
  /** Enrich a mapped project, for example by fetching its public page. */
  enrich?: (archive: ArchiveHackathon, index: number) => Promise<ArchiveHackathon>;
}

export async function runImport(options: ImportJobOptions): Promise<ImportReport> {
  const dryRun = options.dryRun === true;
  const intervalMs = options.intervalMs ?? 0;
  const sleep = options.sleep ?? ((ms) => new Promise((wake) => setTimeout(wake, ms)));
  const mapped = options.adapter.parse({ sourceUrl: options.sourceUrl, body: options.body });
  const problems = archiveProblems(mapped);

  const report: ImportReport = {
    dryRun,
    sourceUrl: options.sourceUrl,
    created: [],
    updated: [],
    unchanged: [],
    skipped: [],
    problems,
    projectCount: mapped.projects.length,
  };

  if (problems.length > 0) {
    return report;
  }

  const existing = await options.store.get(mapped.provider, mapped.sourceId);
  const start = options.checkpoint?.sourceUrl === options.sourceUrl ? options.checkpoint.nextIndex : 0;
  const completed = new Set(options.checkpoint?.completed ?? []);

  let working: ArchiveHackathon = existing === null ? { ...mapped, projects: [] } : { ...existing };
  let lastAt: number | null = null;

  for (let index = start; index < mapped.projects.length; index += 1) {
    if (intervalMs > 0 && lastAt !== null) {
      const wait = intervalMs - ((options.now ?? Date.now)() - lastAt);
      if (wait > 0) {
        await sleep(wait);
      }
    }

    lastAt = (options.now ?? Date.now)();

    let snapshot = mapped;
    if (options.enrich !== undefined) {
      snapshot = await options.enrich(mapped, index);
    }

    const project = snapshot.projects[index];
    if (project === undefined) {
      continue;
    }

    if (completed.has(project.sourceId) && existing !== null) {
      report.skipped.push(project.sourceId);
      continue;
    }

    const previous = existing?.projects.find((one) => one.sourceId === project.sourceId) ?? null;
    working = mergeArchive(working, { ...snapshot, projects: [project] });

    if (previous === null) {
      report.created.push(project.sourceId);
    } else if (sameProject(previous, project)) {
      report.unchanged.push(project.sourceId);
    } else {
      report.updated.push(project.sourceId);
    }

    completed.add(project.sourceId);

    if (!dryRun) {
      await options.store.put(working);
    }

    await options.onProgress?.({
      sourceUrl: options.sourceUrl,
      nextIndex: index + 1,
      completed: [...completed],
    });
  }

  if (!dryRun && mapped.projects.length === 0) {
    await options.store.put(mapped);
  }

  return report;
}

function sameProject(a: ArchiveHackathon["projects"][number], b: ArchiveHackathon["projects"][number]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
