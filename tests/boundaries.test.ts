// Which folder of src/ may import which. A shortcut that crosses a layer (data code reaching into a page, say) fails
// here, in CI, with the file and the import to change. Need a new link? Add it below, in the same change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize, relative, sep } from 'node:path';

const src = join(import.meta.dirname, '..', 'src');

// The files at the root of src/ count as folders of their own name: platform.ts is "platform".
const may: Record<string, string[]> = {
  // No layer below these
  platform: [],
  i18n: [],
  themes: [],
  // Data and settings: never an interface
  api: ['platform'],
  state: ['api', 'platform', 'themes'],
  reco: ['api', 'i18n'],
  // Sound, effects, remote control
  fx: ['api', 'platform', 'router', 'state'],
  nav: ['fx', 'platform'],
  router: ['fx'],
  // Interface: pages use the rest, nothing but app.tsx uses pages
  home: ['api', 'i18n', 'ui'],
  ui: ['api', 'fx', 'i18n', 'nav', 'platform', 'player', 'router', 'state'],
  player: ['api', 'fx', 'i18n', 'nav', 'platform', 'router', 'ui'],
  pages: ['api', 'fx', 'home', 'i18n', 'nav', 'platform', 'player', 'reco', 'router', 'state', 'themes', 'ui'],
  app: ['api', 'i18n', 'nav', 'pages', 'platform', 'player', 'router', 'state', 'ui'],
  main: ['api', 'app', 'fx', 'nav', 'platform', 'state', 'styles'],
};

const layer = (file: string) => relative(src, file).split(sep)[0].split('.')[0];

test('no import crosses a layer', () => {
  const wrong: string[] = [];
  let seen = 0;
  for (const name of readdirSync(src, { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(name) || name.endsWith('.d.ts')) continue;
    const file = join(src, name);
    const from = layer(file);
    for (const [, path] of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      const target = normalize(join(dirname(file), path));
      const to = layer(target);
      if (relative(src, target).startsWith('..') || from === to) continue;
      seen++;
      if (!may[from]?.includes(to)) wrong.push(`src/${name} imports ${path}: "${from}" may not use "${to}" (tests/boundaries.test.ts)`);
    }
  }
  assert.ok(seen > 50, `only ${seen} imports read: the check no longer sees the code`);
  assert.deepEqual(wrong, []);
});
