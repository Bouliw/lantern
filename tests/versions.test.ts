// What Lantern reads from GitHub's answer about new versions. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isFresh, isNewer, releasePage, versionFromRelease, versionFromTag } from '../src/state/versions.ts';

test('only plain version numbers are read', () => {
  assert.equal(versionFromTag('v0.2.0'), '0.2.0');
  assert.equal(versionFromTag('0.2.0'), '0.2.0');
  assert.equal(versionFromTag('v1.2.3.4'), '1.2.3.4');
  for (const bad of ['v0.2.0-beta', 'v0.2.0\n', 'v0.2.0/../../x', 'v0.2.0@evil.example', 'v١.٢', 'v1.2.3.4.5', 'nightly', '', 2, null, undefined]) {
    assert.equal(versionFromTag(bad), null, String(bad));
  }
});

test('only published releases count', () => {
  const answer = (release: object) => JSON.stringify(release);
  assert.equal(versionFromRelease(answer({ tag_name: 'v0.2.0', draft: false, html_url: 'https://example.com' })), '0.2.0');
  assert.equal(versionFromRelease(answer({ tag_name: 'v0.2.0', prerelease: true })), null);
  assert.equal(versionFromRelease(answer({ tag_name: 'v0.2.0', draft: true })), null);
  assert.equal(versionFromRelease(answer({ message: 'Not Found' })), null);
  assert.equal(versionFromRelease('[1, 2]'), null);
  assert.equal(versionFromRelease('<html>captive portal</html>'), null);
});

test('versions compare number by number', () => {
  assert.ok(isNewer('0.1.1', '0.1.0'));
  assert.ok(isNewer('0.10.0', '0.9.9'));
  assert.ok(isNewer('1.0', '0.99.0'));
  assert.ok(!isNewer('1.0', '1.0.0'));
  assert.ok(!isNewer('0.1.0', '0.1.0'));
  assert.ok(!isNewer('0.0.9', '0.1.0'));
});

test('the page is built here, on github.com', () => {
  assert.equal(releasePage('0.2.0'), 'https://github.com/Bouliw/lantern/releases/tag/v0.2.0');
  assert.equal(releasePage('0.2.0@evil.example'), null);
});

test('the answer is kept for a day', () => {
  const now = 1_800_000_000_000;
  assert.ok(isFresh(now - 3_600_000, now));
  assert.ok(!isFresh(now - 86_400_000, now));
  assert.ok(!isFresh(now + 3_600_000, now)); // the clock went back
  assert.ok(!isFresh(undefined, now));
  assert.ok(!isFresh('yesterday', now));
  assert.ok(!isFresh(Number.NaN, now));
});
