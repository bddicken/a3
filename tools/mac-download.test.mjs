import test from 'node:test';
import assert from 'node:assert/strict';
import { currentMacDownload, macDownload } from '../src/mac-download.js';

function build(tag = 'v0.1.0-playtest.1', day = 1) {
  const prerelease = tag.includes('playtest');
  const name = prerelease ? 'Axe-and-Acre-macOS-playtest.zip' : 'Axe-and-Acre-macOS.zip';
  const digest = 'sha256:' + 'ef'.repeat(32);
  return {
    tag_name: tag, published_at: `2026-12-${String(day).padStart(2, '0')}T00:00:00Z`, prerelease, draft: false,
    body: `<!-- axe-and-acre:macos-${prerelease ? 'playtest' : 'notarized'} ${digest} -->`,
    assets: [
      { name, state: 'uploaded', size: 333629830, digest, browser_download_url: 'https://example.com/untrusted' },
      { name: name + '.sha256', state: 'uploaded', size: 98 },
    ],
  };
}

test('select the latest opted-in playtest, preserving the warning and fixed GitHub destination', () => {
  const latest = build('v0.1.0-playtest.2', 2);
  for (const list of [[latest, build()], [build(), latest]]) {
    const item = macDownload(list);
    assert.ok(item.playtest);
    assert.equal(item.bytes, 333629830);
    assert.equal(item.href, 'https://github.com/bddicken/a3/releases/download/v0.1.0-playtest.2/Axe-and-Acre-macOS-playtest.zip');
    assert.equal(item.notes, 'https://github.com/bddicken/a3/releases/tag/v0.1.0-playtest.2');
  }
});

test('a notarized build takes precedence over a newer playtest', () => {
  const stable = build('v0.1.0', 2);
  const playtest = build('v0.2.0-playtest.1', 3);
  for (const list of [[stable, playtest], [playtest, stable]]) {
    const item = macDownload(list);
    assert.equal(item.playtest, false);
    assert.equal(item.href, 'https://github.com/bddicken/a3/releases/download/v0.1.0/Axe-and-Acre-macOS.zip');
  }
});

test('never link a draft, unmarked release, mismatched ZIP or untrusted tag', () => {
  const release = build();
  for (const patch of [
    { draft: true }, { prerelease: false }, { published_at: null },
    { tag_name: '../other' }, { tag_name: 'v1.0.0-playtest.2/foo' },
    { body: '' }, { body: build('v0.1.0').body },
    { assets: [release.assets[0]] }, { assets: build('v0.1.0').assets },
    ...[{ digest: 'sha256:' + 'ab'.repeat(32) }, { size: 0 }, { state: 'starter' }]
      .map(update => ({ assets: [{ ...release.assets[0], ...update }, release.assets[1]] })),
  ]) assert.equal(macDownload([{ ...release, ...patch }]), null);
  assert.equal(macDownload([null, {}, { assets: [null] }]), null);
});

test('request only public data and keep the ordinary release link when GitHub is unavailable', async () => {
  const release = await currentMacDownload(async (url, options) => {
    assert.equal(url, 'https://api.github.com/repos/bddicken/a3/releases?per_page=30');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    return Response.json([build()]);
  });
  assert.equal(release.tag, 'v0.1.0-playtest.1');
  assert.equal(await currentMacDownload(async () => Response.error()), null);
  assert.equal(await currentMacDownload(async () => { throw new Error('offline'); }), null);
  assert.equal(await currentMacDownload(async () => Response.json({ message: 'rate limited' })), null);
});
