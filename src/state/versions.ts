/**
 * Reading GitHub's answer about the latest release. Only the version number is trusted, and only
 * when it is plain digits and dots: the release page shown is built from it, on github.com.
 * No imports, so the tests run it as is (node --test).
 */

export const RELEASES_URL = 'https://github.com/Bouliw/lantern/releases';

const VERSION = /^v?([0-9]{1,6}(?:\.[0-9]{1,6}){0,3})$/;

/** "0.2.0" from "v0.2.0" or "0.2.0"; null for anything else. */
export function versionFromTag(tag: unknown): string | null {
  if (typeof tag !== 'string') return null;
  const match = VERSION.exec(tag);
  return match ? match[1] : null;
}

/** The version of the release GitHub answered with, or null when it is not a published release. */
export function versionFromRelease(text: string): string | null {
  let release: unknown;
  try {
    release = JSON.parse(text);
  } catch {
    return null;
  }
  if (!release || typeof release !== 'object' || Array.isArray(release)) return null;
  const r = release as Record<string, unknown>;
  if (r.draft || r.prerelease) return null;
  return versionFromTag(r.tag_name);
}

/** Whether `version` comes after `current`, number by number (0.10 after 0.9; 1.0 equals 1.0.0). */
export function isNewer(version: string, current: string): boolean {
  const numbers = (text: string) => text.split('.').map((part) => (/^[0-9]+$/.test(part) ? Number(part) : 0));
  const a = numbers(version);
  const b = numbers(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

/** The page of a release, or null when `version` is not a plain version number. */
export function releasePage(version: string): string | null {
  const v = versionFromTag(version);
  return v ? `${RELEASES_URL}/tag/v${v}` : null;
}

/** Whether the answer kept from the last question is still fresh: less than a day old. */
export function isFresh(checked: unknown, now: number, day = 86_400_000): boolean {
  if (typeof checked !== 'number' || !Number.isFinite(checked)) return false;
  const elapsed = now - checked;
  return elapsed >= 0 && elapsed < day;
}
