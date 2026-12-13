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
