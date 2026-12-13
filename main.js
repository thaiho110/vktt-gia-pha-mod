// =========================================================================
//  GIA PHẢ - MAIN (ES module entry; the game resolves the relative imports in the pack)
//  boot : register every feature's actions + its boot hook.
//  ready: feature ready hooks + one panel per feature that has a mount.
// =========================================================================
import { setEnv, logRecord } from './src/core/env.js';
import { safeHandler } from './src/core/actions.js';
import { FEATURES } from './src/features/index.js';
import { MOD_ID, VERSION } from './src/core/version.js';

// Runs a feature hook; a thrown error or a rejected promise is logged, never passed to the game.
const guard = (label, fn) => {
  try {
    const r = fn();
    if (r && typeof r.then === 'function') r.then(null, (e) => logRecord(label + ' failed: ' + e));
  } catch (e) { logRecord(label + ' failed: ' + e); }
};

function boot(tuTien, mod) {
  setEnv(tuTien, mod);
  const registered = new Set();
  FEATURES.forEach((feature) => {
    Object.entries(feature.actions || {}).forEach(([name, handler]) => {
      if (registered.has(name)) { logRecord(`Duplicate action "${name}" in ${feature.id}, skipped.`); return; }
      registered.add(name);
      mod.addAction(name, safeHandler(name, handler));
    });
    if (feature.boot) guard(feature.id + '.boot', () => feature.boot(tuTien, mod));
  });
  logRecord(`Booted: ${FEATURES.length} features, ${registered.size} actions.`);
}

function ready(tuTien, mod) {
  setEnv(tuTien, mod);
  FEATURES.forEach((feature) => {
    if (feature.ready) guard(feature.id + '.ready', () => feature.ready(tuTien, mod));
    if (feature.mount) guard(feature.id + '.panel', () => mod.ui.addPanel({ id: feature.id, title: feature.title, mount: feature.mount }));
  });
  logRecord('Ready (game v' + (tuTien.gameVersion || '?') + ').');
}

(window.tuTienMods ??= []).push({ id: MOD_ID, name: 'Gia Phả', version: VERSION, apiVersion: 1, boot, ready });
