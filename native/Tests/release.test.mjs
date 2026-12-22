import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../../', import.meta.url));
const run = (...args) => spawnSync('bash', args, { cwd, encoding: 'utf8' });
const digest = 'ed'.repeat(32);
const notes = (tag, ...args) => run('native/release/notes.sh', tag, digest, ...args);

test('only public playtest notes advertise the playtest ZIP, always with a warning', () => {
  const draft = notes('v0.1.0-playtest.9');
  assert.equal(draft.status, 0, draft.stderr);
  assert.match(draft.stdout, /\[!WARNING\]/);
  assert.doesNotMatch(draft.stdout, /releases\/download|axe-and-acre:macos/);
  const published = notes('v0.1.0-playtest.9', 'public');
  assert.equal(published.status, 0, published.stderr);
  assert.match(published.stdout, /Open Anyway/);
  assert.ok(published.stdout.includes('releases/download/v0.1.0-playtest.9/Axe-and-Acre-macOS-playtest.zip'));
  assert.ok(published.stdout.includes(`<!-- axe-and-acre:macos-playtest sha256:${digest} -->`));
});

test('stable builds and local playtests cannot be interchanged', () => {
  const published = notes('v1.0.2', 'public');
  assert.equal(published.status, 0, published.stderr);
  assert.match(published.stdout, /releases\/download\/v1\.0\.2\/Axe-and-Acre-macOS\.zip/);
  assert.ok(published.stdout.includes(`<!-- axe-and-acre:macos-notarized sha256:${digest} -->`));
  assert.doesNotMatch(published.stdout, /Open Anyway|playtest/);
  const result = run('native/release.sh', 'v1.0.2', '--publish-playtest');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Use a playtest tag/);
});

test('invalid release input is rejected before any build or upload', () => {
  for (const tag of ['v1.0', 'v0.1.0-beta', 'v1.2.3-playtest.0', 'v1.2.3\nextra=value', '../v1.2.3']) {
    assert.notEqual(notes(tag).status, 0, tag);
  }
  assert.notEqual(run('native/release/notes.sh', 'v1.2.3', 'bad-digest').status, 0);
});

test('a corrupted archive fails before extraction', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'mac release '));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const zip = 'Axe-and-Acre-macOS-playtest.zip';
  writeFileSync(join(directory, zip), 'changed');
  writeFileSync(join(directory, zip + '.sha256'), `${digest}  ${zip}\n`);
  const result = run('native/release/package.sh', 'verify', 'v0.1.0-playtest.1', directory);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /SHA-256 mismatch/);
});
