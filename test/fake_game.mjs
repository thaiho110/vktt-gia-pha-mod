// Shared fake game for unit tests and tools/smoke.mjs: a minimal DOM, the kit as a proxy, tuTien and the mod
// handle. makeFakeGame({ state, content, src }) → { tt, mod, actions, panels, toasts, logs, clicks, setState, el }.
class El {
  constructor(tag) { this.tag = tag; this.children = []; this.style = { cssText: '' }; this.textContent = ''; this.className = ''; this.props = {}; }
  append(...k) { this.children.push(...k.filter((x) => x !== null && x !== undefined)); }
  replaceChildren(...k) { this.children = [...k]; }
  addEventListener() {}
  click() {}
  remove() {}
}

export function installDom() {
  globalThis.window = globalThis;
  if (!globalThis.document) globalThis.document = { createElement: (t) => new El(t), body: new El('body') };
  if (!globalThis.CustomEvent) globalThis.CustomEvent = class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } };
  if (!globalThis.dispatchEvent) globalThis.dispatchEvent = () => true;
}

export function makeFakeGame({ state = { run: undefined, meta: {} }, content = {}, src = {} } = {}) {
  installDom();
  const clicks = [];
  const kitFn = (name) => (p) => {
    const e = new El('kit-' + name);
    e.props = typeof p === 'object' && p !== null ? { ...p } : { text: p };
    e.update = (q) => Object.assign(e.props, q);
    e.destroy = () => {};
    if (name === 'button' && p && p.onClick) clicks.push([p.text, p.onClick]);
    return e;
  };
  const kit = new Proxy({}, { get: (_, k) => kitFn(String(k)) });
  const subs = new Set();
  const actions = {};
  const panels = [];
  const toasts = [];
  const logs = [];
  let current = state;
  const setState = (s) => { current = s; subs.forEach((f) => f(current)); };
  const fullContent = { items: new Map(), ...content };
  const fullSrc = {
    'core/kernel/context': { log: (ctx, text) => { (ctx.run.log ??= []).push({ nam: ctx.run.nam, text }); } },
    ...src,
  };
  const mod = {
    id: 'gia_pha',
    log: (m) => logs.push(m),
    addAction: (n, f) => { actions[n] = f; },
    ui: { toast: (t) => toasts.push(t), addPanel: (p) => panels.push(p), openPanel: () => {}, kit },
  };
  const tt = {
    content: fullContent,
    src: fullSrc,
    gameVersion: '0.3.3',
    ui: { kit },
    state: () => current,
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    on: () => () => {},
    game: {
      modAction(id, name, arg) {
        const run = structuredClone(current.run);
        const r = actions[name]({ content: fullContent, run }, arg);
        if (r !== 'khong_tick') throw new Error('bad tick ' + r);
        setState({ ...current, run });
      },
    },
  };
  return { tt, mod, actions, panels, toasts, logs, clicks, setState, el: (t) => new El(t) };
}
