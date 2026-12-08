import { signal } from '@preact/signals';
import { APP_VERSION, load, persist } from '../api/client';
import { isFresh, isNewer, versionFromRelease, versionFromTag } from './versions';

/**
 * New versions of Lantern: GitHub's latest release, asked at most once a day, per device.
 *
 * The question is a plain GET of the public releases API, without cookies or referrer: nothing
 * about this device or the library is sent, and nothing is downloaded. Turned off in Settings.
 */
const LATEST_URL = 'https://api.github.com/repos/Bouliw/lantern/releases/latest';
const TIMEOUT = 8_000;
const MAX_ANSWER = 512 * 1024;
const CHECK_KEY = 'lantern.updates.check';
const LATEST_KEY = 'lantern.updates.latest';

interface Kept {
  checked: number;
  latest: string;
}

/** Whether this device asks GitHub about new versions. */
export const checkUpdates = signal<boolean>(load<boolean>(CHECK_KEY, true) !== false);
/** A newer version than this one, once known. */
export const newerVersion = signal<string | null>(null);

export function setCheckUpdates(on: boolean) {
  checkUpdates.value = on;
  persist(CHECK_KEY, on);
  void checkForUpdates();
}

async function fetchLatest(): Promise<string | null> {
  const abort = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = abort ? setTimeout(() => abort.abort(), TIMEOUT) : undefined;
  try {
    const res = await fetch(LATEST_URL, {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: abort?.signal,
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text.length > MAX_ANSWER ? null : versionFromRelease(text);
  } catch {
    return null; // offline, blocked or slow: the next launch asks again
  } finally {
    clearTimeout(timer);
  }
}

let running: Promise<void> | null = null;

/** Updates `newerVersion` from the answer kept for a day, or from a new question. */
export function checkForUpdates(): Promise<void> {
  if (!checkUpdates.value) {
    newerVersion.value = null;
    return Promise.resolve();
  }
  if (!running) {
    running = (async () => {
      const kept = load<Kept | null>(LATEST_KEY, null);
      let latest = kept ? versionFromTag(kept.latest) : null;
      if (!isFresh(kept?.checked, Date.now())) {
        const answer = await fetchLatest();
        if (answer) {
          latest = answer;
          persist(LATEST_KEY, { checked: Date.now(), latest: answer } satisfies Kept);
        }
      }
      newerVersion.value = checkUpdates.value && latest && isNewer(latest, APP_VERSION) ? latest : null;
    })().finally(() => {
      running = null;
    });
  }
  return running;
}
