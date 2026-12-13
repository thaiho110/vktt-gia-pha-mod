// =========================================================================
//  GIA PHẢ - UI on top of the game's component kit (tt.ui.kit)
//
//  Every panel is built once in mount(); values that change are kept fresh by
//  ui.watch / ui.liveRow (tt.subscribe). Parts that must be rebuilt (lists) live
//  in a ui.region. Kit elements and subscriptions are tracked in a scope and
//  destroyed when the panel closes or the region rebuilds.
// =========================================================================
import { logRecord, getRun } from '../core/env.js';

const KIT_FUNCTIONS = [
  'button', 'select', 'combobox', 'checkbox', 'radio', 'input', 'toggle', 'textarea',
  'stepper', 'slider', 'tabs', 'collapse', 'section', 'row', 'richText', 'icon',
  'itemIcon', 'itemTile', 'itemCard', 'badge', 'progress', 'empty', 'price',
];

const FLEX_ROW = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0;';
const LIST_ROW = 'display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--vien-trong,rgba(43,43,43,.18));';

export function createScope() {
  let disposers = [];
  const scope = {
    // Register a cleanup; returns a function that unregisters it.
    add(fn) {
      disposers.push(fn);
      return () => { disposers = disposers.filter((d) => d !== fn); };
    },
    track(kitEl) {
      if (kitEl && typeof kitEl.destroy === 'function') scope.add(() => kitEl.destroy());
      return kitEl;
    },
    child() {
      const c = createScope();
      const off = scope.add(() => c.dispose());
      const dispose = c.dispose;
      c.dispose = () => { off(); dispose(); };
      return c;
    },
    dispose() {
      const list = disposers;
      disposers = [];
      for (let i = list.length - 1; i >= 0; i--) {
        try { list[i](); } catch (e) { /* already gone */ }
      }
    },
  };
  return scope;
}

function safeRead(fn) {
  try { return fn(); } catch (e) { return undefined; }
}

export function createUi(tt, scope) {
  const kit = tt.ui.kit;
  const ui = { tt, kit, scope };

  // Tracked kit wrappers: ui.button({...}), ui.select({...}), ...
  KIT_FUNCTIONS.forEach((name) => {
    ui[name] = (props) => scope.track(kit[name](props));
  });

  // ---- Plain DOM ------------------------------------------------------------
  ui.div = (style, ...kids) => {
    const d = document.createElement('div');
    if (style) d.style.cssText = style;
    d.append(...kids.filter((k) => k != null));
    return d;
  };
  ui.line = (...kids) => ui.div(FLEX_ROW, ...kids);
  ui.text = (text, style) => {
    const s = document.createElement('span');
    s.textContent = text;
    if (style) s.style.cssText = style;
    return s;
  };
  // Secondary (faded) text, the game's own class.
  ui.note = (text) => {
    const d = document.createElement('div');
    d.className = 'hud-phu';
    d.style.cssText = 'margin:2px 0;font-size:calc(12px * var(--co-chu, 1));';
    d.textContent = text;
    return d;
  };
  // A list row: main content grows, trailing kids (buttons) stay on the right.
  ui.listRow = (main, ...trailing) => {
    const left = typeof main === 'string' ? ui.text(main) : main;
    left.style.flex = '1';
    left.style.minWidth = '0';
    return ui.div(LIST_ROW, left, ...trailing);
  };
  ui.scrollBox = (maxHeight, ...kids) => ui.div(`max-height:${maxHeight}px;overflow:auto;margin-top:6px;`, ...kids);

  // ---- Live state -----------------------------------------------------------
  // Call onChange(value) whenever select(state) gives a different value.
  ui.watch = (select, onChange) => {
    let last = safeRead(select);
    const unsub = tt.subscribe(() => {
      const v = safeRead(select);
      if (v === last) return;
      last = v;
      try { onChange(v); } catch (e) { logRecord('watch callback failed: ' + e); }
    });
    if (typeof unsub === 'function') scope.add(unsub);
    return last;
  };
  // kit.row whose value follows get().
  ui.liveRow = (label, get) => {
    const show = () => String(safeRead(get) ?? '—');
    const r = ui.row({ label, value: show() });
    ui.watch(show, (value) => r.update({ value }));
    return r;
  };

  // A block rebuilt by refresh(): its kit elements are destroyed first.
  ui.region = (build) => {
    const box = ui.div('');
    let child = null;
    const refresh = () => {
      if (child) child.dispose();
      box.replaceChildren();
      child = scope.child();
      try { build(box, createUi(tt, child)); } catch (e) { logRecord('region build failed: ' + e); }
    };
    refresh();
    return { el: box, refresh };
  };

  return ui;
}

// Panel mount: (el, tt) => cleanup. With needsRun the body shows an empty state outside a run and
// is rebuilt when a run starts or ends.
export function panelMount(build, { needsRun = false } = {}) {
  return function mount(el, tt) {
    const scope = createScope();
    const ui = createUi(tt, scope);
    const inRun = () => !!getRun();
    const body = ui.region((box, inner) => {
      if (needsRun && !inRun()) {
        box.append(inner.empty({ text: 'Chưa vào kiếp chơi.' }));
        return;
      }
      build(box, inner);
    });
    if (needsRun) ui.watch(inRun, () => body.refresh());
    el.append(body.el);
    body.el.className = 'gp-panel';
    return () => scope.dispose();
  };
}
