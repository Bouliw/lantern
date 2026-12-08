import { signal } from '@preact/signals';
import { APP_VERSION, load, persist } from '../api/client';
import { isFresh, isNewer, versionFromRelease, versionFromTag } from './versions';

/**
 * New versions of Lantern: GitHub's latest release, asked at most once a day, per device.
 *
 * The question is a plain GET of the public releases API, without cookies or referrer: nothing
 * about the user or the library is sent (the browser adds its usual headers, Origin included),
 * and nothing is downloaded. A question that got no answer waits an hour before the next one.
 * Turned off in Settings.
 */
const LATEST_URL = 'https://api.github.com/repos/Bouliw/lantern/releases/latest';
const TIMEOUT = 8_000;
const RETRY_AFTER = 3_600_000;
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

/** The body, read up to MAX_ANSWER bytes: a larger answer is dropped without being read whole. */
async function readCapped(res: Response): Promise<string | null> {
  if (Number(res.headers.get('content-length') ?? 0) > MAX_ANSWER) return null;
  if (!res.body) return null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_ANSWER) {
      void reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.byteLength;
  }
  return new TextDecoder().decode(all);
}

async function fetchLatest(): Promise<string | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT);
  try {
    const res = await fetch(LATEST_URL, {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: abort.signal,
    });
    if (!res.ok) return null;
    const text = await readCapped(res);
    return text === null ? null : versionFromRelease(text);
  } catch {
    return null; // offline, blocked or slow
  } finally {
    clearTimeout(timer);
  }
}

let running: Promise<void> | null = null;
let failedAt = -Infinity;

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
      if (!isFresh(kept?.checked, Date.now()) && !isFresh(failedAt, Date.now(), RETRY_AFTER)) {
        const answer = await fetchLatest();
        if (answer) {
          latest = answer;
          persist(LATEST_KEY, { checked: Date.now(), latest: answer } satisfies Kept);
        } else {
          failedAt = Date.now();
        }
      }
      newerVersion.value = checkUpdates.value && latest && isNewer(latest, APP_VERSION) ? latest : null;
    })().finally(() => {
      running = null;
    });
  }
  return running;
}
