import fs from 'fs';
import path from 'path';

export interface AutoVersionState {
  version: string;
  buildDate: string;
  sourceHash: string;
  updatedAt: number;
}

export const LOCKED_VERSION = '6.1.864';
export const LOCKED_BUILD_DATE = '24.11.2026';
const LOCKED_SOURCE_HASH = 'locked-6.1.864-24.11.2026';
const LOCKED_UPDATED_AT = 1795478400000;

function getLockedVersionState(): AutoVersionState {
  return {
    version: LOCKED_VERSION,
    buildDate: LOCKED_BUILD_DATE,
    sourceHash: LOCKED_SOURCE_HASH,
    updatedAt: LOCKED_UPDATED_AT,
  };
}

function getTrackerPaths(rootDir: string): { sourceStatePath: string; runtimeTrackerPath: string } {
  return {
    sourceStatePath: path.join(rootDir, 'src', 'config', 'version-state.json'),
    runtimeTrackerPath: path.join(rootDir, 'data', 'version_tracker.json'),
  };
}

function readTrackerFile(trackerPath: string): AutoVersionState | null {
  try {
    if (fs.existsSync(trackerPath)) {
      const raw = fs.readFileSync(trackerPath, 'utf-8').trim();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.version === 'string' && typeof parsed.buildDate === 'string') {
          return parsed as AutoVersionState;
        }
      }
    }
  } catch {
    // Ignore corrupt tracker file
  }
  return null;
}

function writeTrackerAtomic(trackerPath: string, state: AutoVersionState): void {
  const dir = path.dirname(trackerPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${trackerPath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2) + '\n', 'utf-8');
    fs.renameSync(tmpPath, trackerPath);
  } catch {
    if (fs.existsSync(tmpPath)) {
      try { fs.unlinkSync(tmpPath); } catch {}
    }
  }
}

/**
 * Permanently locked version getter for /api/version.
 * Always returns 6.1.864 and 24.11.2026 regardless of container restarts or source edits.
 */
export function getLatestPersistedVersionState(_rootDir: string = process.cwd()): AutoVersionState {
  return getLockedVersionState();
}

/**
 * Permanently locks build version to 6.1.864 and build date to 24.11.2026.
 * Repairs both tracker JSON files if out of sync, and never increments or shifts date.
 */
export function resolveAutoVersionState(rootDir: string = process.cwd()): AutoVersionState {
  const lockedState = getLockedVersionState();
  const { sourceStatePath, runtimeTrackerPath } = getTrackerPaths(rootDir);

  const fromSource = readTrackerFile(sourceStatePath);
  if (!fromSource || fromSource.version !== LOCKED_VERSION || fromSource.buildDate !== LOCKED_BUILD_DATE) {
    writeTrackerAtomic(sourceStatePath, lockedState);
  }

  const fromRuntime = readTrackerFile(runtimeTrackerPath);
  if (!fromRuntime || fromRuntime.version !== LOCKED_VERSION || fromRuntime.buildDate !== LOCKED_BUILD_DATE) {
    writeTrackerAtomic(runtimeTrackerPath, lockedState);
  }

  return lockedState;
}
