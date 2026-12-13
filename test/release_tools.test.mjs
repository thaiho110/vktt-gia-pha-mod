import test from 'node:test';
import assert from 'node:assert/strict';
import { bumpKind, nextVersion } from '../tools/bump_version.mjs';

const c = (subject, body = '') => ({ subject, body });

test('the bump follows Conventional Commits', () => {
  assert.equal(bumpKind([c('fix: a'), c('docs: b')]), 'patch');
  assert.equal(bumpKind([c('fix: a'), c('feat(chronicle): b')]), 'minor');
  assert.equal(bumpKind([c('feat: a'), c('refactor!: b')]), 'major');
  assert.equal(bumpKind([c('fix: a', 'BREAKING CHANGE: storage format')]), 'major');
});

test('a Release-As line pins the version, the highest one wins', () => {
  assert.equal(bumpKind([c('feat: a', 'Release-As: 0.1.0'), c('fix: b', 'Release-As: 0.3.0')]), '0.3.0');
});

test('next version from the current one', () => {
  assert.equal(nextVersion('0.1.0', 'patch'), '0.1.1');
  assert.equal(nextVersion('0.1.3', 'minor'), '0.2.0');
  assert.equal(nextVersion('0.9.9', 'major'), '1.0.0');
  assert.equal(nextVersion('0.1.0', '0.1.0'), '0.1.0');
});

// The real tool in a throwaway git repo: mod.yaml, version.js and package.json, like the mod's.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function repoAt(version) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gp-rel-'));
  const w = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
  w('mod.yaml', `id: gia_pha\nversion: ${version}\n`);
  w('src/core/version.js', `export const VERSION = '${version}';\n`);
  w('package.json', JSON.stringify({ name: 'x', version }) + '\n');
  fs.copyFileSync(new URL('../tools/bump_version.mjs', import.meta.url), path.join(dir, 'x.mjs'));
  w('tools/bump_version.mjs', fs.readFileSync(path.join(dir, 'x.mjs'), 'utf8'));
  fs.rmSync(path.join(dir, 'x.mjs'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, encoding: 'utf8' });
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'chore: scaffold');
  const commit = (msg) => { git('add', '-A'); git('commit', '-q', '--allow-empty', '-m', msg); };
  const bump = () => execFileSync(process.execPath, ['tools/bump_version.mjs', 'auto'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  return { dir, commit, bump, read: (f) => fs.readFileSync(path.join(dir, f), 'utf8') };
}

test('before the first tag, a merged release PR is not bumped again', () => {
  const r = repoAt('0.1.0');
  r.commit('feat: a');
  assert.equal(r.bump(), '0.2.0');
  r.commit('chore(release): v0.2.0'); // the release PR, merged; no tag until main publishes it
  assert.equal(r.bump(), '0.2.0');
  assert.match(r.read('mod.yaml'), /version: 0\.2\.0/);
  r.commit('fix: b'); // more work before publishing goes into the same release
  assert.equal(r.bump(), '0.2.0');
});
