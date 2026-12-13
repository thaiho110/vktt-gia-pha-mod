// Release tool: bump the mod version everywhere it is written.
//   node tools/bump_version.mjs <patch|minor|major|auto|X.Y.Z> [--since <git ref>]
// "auto" picks the bump from the commit messages since the last v* tag (Conventional Commits):
//   "type!:" or "BREAKING CHANGE" → major, "feat" → minor, anything else → patch.
//   A "Release-As: X.Y.Z" line in a commit body overrides that (the highest one wins).
// Files: mod.yaml (version), src/core/version.js (VERSION = '…'), package.json + package-lock.json.
// Prints the new version on stdout (last line) so CI can read it.
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const write = (f, s) => fs.writeFileSync(path.join(ROOT, f), s);
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

// Highest release tag (optionally the highest one below `below`, e.g. '1.2.0'), or null.
// By version, not by ancestry: release tags sit on main's merge commits, which beta never contains.
export function lastTag(below) {
  const cmp = (x, y) => { const p = x.split('.').map(Number); const q = y.split('.').map(Number); return p[0] - q[0] || p[1] - q[1] || p[2] - q[2]; };
  let tags = [];
  try { tags = git('tag', '--list', 'v[0-9]*').split('\n').filter((t) => /^v\d+\.\d+\.\d+$/.test(t)); } catch (e) { return null; }
  if (below) tags = tags.filter((t) => cmp(t.slice(1), below) < 0);
  tags.sort((a, b) => cmp(b.slice(1), a.slice(1)));
  return tags[0] || null;
}

// Commits in ref..until (all history up to `until` when ref is null): [{ hash, subject, body }], oldest first,
// release commits and "Merge branch …" commits skipped. PR merge commits ("<PR title> (#N)") stay, flagged
// merge: true: the version bump needs them (a "feat!:" title or a Release-As line lives only there), while the
// changelog drops them because the commits they bring in are listed already. Squash merges are ordinary commits.
export function commitsSince(ref, until = 'HEAD') {
  const SEP = '\u001e';
  const END = '\u001f';
  const range = ref ? [`${ref}..${until}`] : [until];
  const raw = git('log', '--reverse', `--format=%H${SEP}%P${SEP}%s${SEP}%b${END}`, ...range);
  return raw.split(END).map((c) => c.trim()).filter(Boolean).map((c) => {
    const [hash, parents, subject, body = ''] = c.split(SEP);
    return { hash, merge: parents.trim().split(/\s+/).length > 1, subject: subject.trim(), body: body.trim() };
  }).filter((c) => !/^(chore\(release\)|docs\(changelog\)|Merge )/.test(c.subject));
}

export function bumpKind(commits) {
  const pinned = commits.flatMap((c) => [...c.body.matchAll(/^Release-As:\s*(\d+\.\d+\.\d+)\s*$/gim)].map((m) => m[1]));
  if (pinned.length) return pinned.sort((x, y) => { const p = x.split('.').map(Number); const q = y.split('.').map(Number); return q[0] - p[0] || q[1] - p[1] || q[2] - p[2]; })[0];
  if (commits.some((c) => /^\w+(\([^)]*\))?!:/.test(c.subject) || /BREAKING CHANGE/.test(c.body))) return 'major';
  if (commits.some((c) => /^feat(\([^)]*\))?:/.test(c.subject))) return 'minor';
  return 'patch';
}

export function nextVersion(current, kind) {
  if (/^\d+\.\d+\.\d+$/.test(kind)) return kind;
  const [ma, mi, pa] = current.split('.').map(Number);
  if (kind === 'major') return `${ma + 1}.0.0`;
  if (kind === 'minor') return `${ma}.${mi + 1}.0`;
  return `${ma}.${mi}.${pa + 1}`;
}

// Before the first tag: the version mod.yaml had just before the oldest release commit, or null when no
// release commit exists. The release is only tagged once main publishes it, so without this "auto" would
// bump the already bumped version again on every push to beta.
export function versionBeforeFirstRelease() {
  try {
    const first = git('log', '--reverse', '--format=%H %s').split('\n').find((l) => / chore\(release\)/.test(l));
    if (!first) return null;
    const m = git('show', first.split(' ')[0] + '^:mod.yaml').match(/^version:\s*['"]?([\d.]+)['"]?\s*$/m);
    return m ? m[1] : null;
  } catch (e) { return null; }
}

export function currentVersion() {
  const m = read('mod.yaml').match(/^version:\s*['"]?([\d.]+)['"]?\s*$/m);
  if (!m) throw new Error('mod.yaml has no version');
  return m[1];
}

export function setVersion(v) {
  write('mod.yaml', read('mod.yaml').replace(/^version:.*$/m, `version: ${v}`));
  const vjs = read('src/core/version.js');
  if (!/VERSION = '[^']*'/.test(vjs)) throw new Error("src/core/version.js has no VERSION = '…'");
  write('src/core/version.js', vjs.replace(/VERSION = '[^']*'/, `VERSION = '${v}'`));
  const pkg = JSON.parse(read('package.json'));
  pkg.version = v;
  write('package.json', JSON.stringify(pkg, null, 2) + '\n');
  if (fs.existsSync(path.join(ROOT, 'package-lock.json'))) {
    const lock = JSON.parse(read('package-lock.json'));
    lock.version = v;
    if (lock.packages && lock.packages['']) lock.packages[''].version = v;
    write('package-lock.json', JSON.stringify(lock, null, 2) + '\n');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2] || 'auto';
  const sinceIdx = process.argv.indexOf('--since');
  const since = sinceIdx > 0 ? process.argv[sinceIdx + 1] : lastTag();
  // "auto" counts from the last release, so re-running it on an already bumped beta gives the same version.
  const fromRelease = arg === 'auto' && sinceIdx < 0 ? (since ? since.slice(1) : versionBeforeFirstRelease()) : null;
  const from = fromRelease || currentVersion();
  let kind = arg;
  if (arg === 'auto') {
    const commits = commitsSince(since);
    if (!commits.length) { console.error('No commits since ' + (since || 'the start') + ': nothing to release.'); process.exit(2); }
    kind = bumpKind(commits);
    console.error(`${commits.length} commits since ${since || 'the start'} → ${kind}`);
  } else if (!['patch', 'minor', 'major'].includes(arg) && !/^\d+\.\d+\.\d+$/.test(arg)) {
    console.error('usage: bump_version.mjs <patch|minor|major|auto|X.Y.Z> [--since <ref>]');
    process.exit(1);
  }
  const to = nextVersion(from, kind);
  setVersion(to);
  console.error(`version ${from} → ${to}`);
  console.log(to);
}
