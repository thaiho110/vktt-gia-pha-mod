// =========================================================================
//  GIA PHẢ - ACTIONS
//  Handlers run inside the game: handler(actEnv, arg) mutates actEnv.run; the game commits it.
//  A returned string is written to the life log; a handler never throws into the game.
// =========================================================================
import { env, logRecord, toast, getRun, gameModule } from './env.js';

const NO_TICK = 'khong_tick';

// Write a line to the life log (inside an action only).
export function logToLife(actEnv, text, kind = 'system') {
  const context = gameModule('core/kernel/context');
  if (!context || typeof context.log !== 'function') { logRecord('logToLife: missing core/kernel/context.log'); return; }
  context.log(actEnv, text, kind);
}

export function safeHandler(name, fn) {
  return function (actEnv, arg) {
    try {
      const result = fn(actEnv, arg || {});
      if (typeof result === 'string' && result) logToLife(actEnv, result);
    } catch (e) {
      logRecord(`Action "${name}" failed: ${e}`);
    }
    return NO_TICK;
  };
}

// Run one of this mod's actions. { ok:true, run } or { ok:false, loi }.
export function callAction(name, arg) {
  const before = getRun();
  if (!before || !before.nhanVat) return { ok: false, loi: 'Chưa vào kiếp chơi' };
  try {
    env.TT.game.modAction(env.MOD.id, name, arg || {});
  } catch (e) {
    logRecord(`callAction ${name} failed: ${e}`);
    return { ok: false, loi: String(e) };
  }
  return { ok: true, run: getRun() };
}

// callAction + toast. message(result) builds the success toast (falsy for none).
export function runAction(name, arg, message) {
  const r = callAction(name, arg);
  if (!r.ok) { toast('Lỗi: ' + r.loi); return null; }
  const text = message ? message(r) : '';
  if (text) toast(text);
  return r;
}
