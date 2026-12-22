const repo = 'bddicken/a3';
const releases = `https://github.com/${repo}/releases`;

// Only the release workflow's marked Mac ZIPs qualify for a direct link.
// Build the URL from the tag and a fixed filename, never from release prose.
export function macDownload(list) {
  if (!Array.isArray(list)) return null;
  let best = null;
  for (const release of list) {
    if (release?.draft !== false || !Array.isArray(release.assets)) continue;
    const tag = release.tag_name;
    if (typeof tag !== 'string' || !/^v\d+\.\d+\.\d+(-playtest\.[1-9]\d*)?$/.test(tag)) continue;
    const playtest = tag.includes('-playtest.');
    if (release.prerelease !== playtest) continue;
    const date = Date.parse(release.published_at);
    if (!Number.isFinite(date)) continue;
    const name = playtest ? 'Axe-and-Acre-macOS-playtest.zip' : 'Axe-and-Acre-macOS.zip';
    const asset = file => release.assets.find(a => a?.name === file && a.state === 'uploaded' && Number.isSafeInteger(a.size) && a.size > 0);
    const zip = asset(name);
    if (!zip || !asset(name + '.sha256') || !/^sha256:[0-9a-f]{64}$/.test(zip.digest)) continue;
    const kind = playtest ? 'playtest' : 'notarized';
    if (typeof release.body !== 'string' || !release.body.includes(`<!-- axe-and-acre:macos-${kind} ${zip.digest} -->`)) continue;
    // Prefer a notarized release once available. Until then show the newest public playtest.
    if (best && (best.playtest === playtest ? best.date >= date : !best.playtest)) continue;
    const href = `${releases}/download/${tag}/${name}`;
    best = { tag, playtest, date, href, bytes: zip.size, notes: `${releases}/tag/${tag}` };
  }
  return best;
}

export async function currentMacDownload(request = fetch) {
  try {
    const response = await request(`https://api.github.com/repos/${repo}/releases?per_page=30`, {
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6000),
    });
    return response.ok ? macDownload(await response.json()) : null;
  } catch {
    return null; // Keep the ordinary GitHub Releases link on timeout, offline or rate limited.
  }
}
