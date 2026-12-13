// Dev tool / CI: static checks that need no game. Usage: npm run check
//  1. every .js / .mjs parses (node --check); every relative import has .js and resolves
//  2. mod.yaml / src/core/version.js / package.json agree on id and version
//  3. the mod never touches the engine patch hook or the game's meta save (see CLAUDE.md)
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as yaml from 'js-yaml';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];
const fail = (msg) => problems.push(msg);

function walk(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
    const rel = dir + '/' + d.name;
    if (d.isDirectory()) return d.name === 'node_modules' ? [] : walk(rel);
    return /\.m?js$/.test(d.name) ? [rel] : [];
  });
}

// ---- 1. syntax and imports --------------------------------------------------------
const modFiles = ['main.js', ...walk('src')];
const scripts = [...modFiles, ...walk('tools'), ...walk('test')];
for (const f of scripts) {
  try { execFileSync(process.execPath, ['--check', path.join(ROOT, f)], { stdio: 'pipe' }); } catch (e) { fail(`syntax ${f}: ${String(e.stderr).trim().split('\n').slice(0, 4).join(' | ')}`); }
}
for (const f of modFiles) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const m of src.matchAll(/^\s*import[^'"]*['"](\.{1,2}\/[^'"]+)['"]/gm)) {
    const target = path.join(ROOT, path.dirname(f), m[1]);
    if (!m[1].endsWith('.js')) fail(`${f}: import "${m[1]}" needs the .js extension`);
    else if (!fs.existsSync(target)) fail(`${f}: import "${m[1]}" not found`);
  }
  // ---- 3. coexistence -------------------------------------------------------------
  if (src.includes('__tuTienPatch')) fail(`${f}: must not use __tuTienPatch`);
  if (/\bmeta\s*\.\s*[A-Za-z_$][\w$]*\s*=[^=]/.test(src)) fail(`${f}: must not write to the game's meta`);
}

// ---- 2. manifest ------------------------------------------------------------------
const manifest = yaml.load(fs.readFileSync(path.join(ROOT, 'mod.yaml'), 'utf8'));
const versionJs = fs.readFileSync(path.join(ROOT, 'src/core/version.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
if (!versionJs.includes(`MOD_ID = '${manifest.id}'`)) fail(`src/core/version.js MOD_ID differs from mod.yaml id ${manifest.id}`);
if (!versionJs.includes(`VERSION = '${manifest.version}'`)) fail(`src/core/version.js VERSION differs from mod.yaml ${manifest.version}`);
if (pkg.version !== String(manifest.version)) fail(`package.json version ${pkg.version} differs from mod.yaml ${manifest.version}`);

if (problems.length) {
  console.error(`FAIL (${problems.length}):\n  ` + problems.join('\n  '));
  process.exit(1);
}
console.log(`OK: ${scripts.length} scripts parse, imports resolve, manifest consistent`);
