// =========================================================================
//  GIA PHẢ - ENV (tuTien + mod handle, set in boot and ready)
// =========================================================================
export const env = { TT: null, MOD: null };

export function setEnv(tuTien, mod) {
  env.TT = tuTien;
  env.MOD = mod;
}

// Developer log through MOD.log; never throws.
export function logRecord(message) {
  try {
    if (env.MOD && env.MOD.log) env.MOD.log('[Gia Phả] ' + message);
  } catch (e) {
    console.error('[Gia Phả] logging failed:', e);
  }
}

// Short game-style notice at the bottom of the screen.
export function toast(text) {
  try { env.MOD.ui.toast(text); } catch (e) { logRecord('toast failed: ' + e); }
}

// Current run from live state (UI side); null outside a run.
export function getRun() {
  try { return env.TT.state().run || null; } catch (e) { return null; }
}

// The game's meta (progress across lives); null if unreadable.
export function getMeta() {
  try { return env.TT.state().meta || null; } catch (e) { return null; }
}

// Internal game module, e.g. gameModule('core/kernel/context'); null if missing.
export function gameModule(path) {
  return (env.TT && env.TT.src && env.TT.src[path]) || null;
}
