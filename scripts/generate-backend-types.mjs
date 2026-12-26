#!/usr/bin/env node
/**
 * generate-backend-types.mjs  (vendor dashboard variant)
 *
 * Generates TypeScript from the Laravel backend so the frontend never
 * hand-transcribes enum values, and drift-checks the hand-curated
 * permission-key catalogues against the vendor guard's ACL files.
 *
 *   Modules/<Mod>/App/Enums/*.php        -> src/app/domain/enums/<existing>.ts
 *   Modules/<Mod>/config/vendor_acl.php  -> drift check against
 *                                           src/app/core/authorization/permission-keys.ts
 *
 * Two deliberate differences from the Tenant dashboard's generator:
 *
 * 1. Enums are regenerated **in place, only for files that already exist**.
 *    The vendor surface uses a subset of the backend's modules; regenerating
 *    the full set would resurrect the ~55 dead clone enums that were purged
 *    from this repo. When you adopt a new backend enum, copy any generated
 *    file from the Tenant dashboard's `src/app/domain/enums` (same generator,
 *    same format) or add the file temporarily by emitting it below.
 *
 * 2. `permission-keys.ts` is hand-curated (three documented catalogues with
 *    per-block provenance comments) and is NOT overwritten. This script only
 *    checks it: a backend `vendor_acl.php` key missing from the frontend is
 *    a hard error; a frontend key no backend file declares is a warning
 *    (a few are deliberate — see the allowlist below).
 *
 * Usage:
 *   bun scripts/generate-backend-types.mjs [--check] [--backend <path>]
 *
 * Backend root resolution, first hit wins:
 *   1. --backend <path>
 *   2. $BACKEND_REPO_PATH
 *   3. ../CartJoin-Backend   (sibling checkout — the default)
 *
 *   --check  Verify committed output matches the backend; exit 1 on drift.
 *            Writes nothing. Wire this into CI alongside `bunx ng build`.
 *
 * Dependency-free: reads files only. No PHP runtime, no npm packages, no shell.
 */

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------------------
// args
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
const CHECK = argv.includes('--check');
const BACKEND_DIR_NAME = 'CartJoin-Backend';

/** Resolves the sibling backend checkout. */
function resolveBackend() {
  const flagIndex = argv.indexOf('--backend');
  const candidates = [];
  if (flagIndex !== -1 && argv[flagIndex + 1]) candidates.push(resolve(argv[flagIndex + 1]));
  if (process.env['BACKEND_REPO_PATH']) candidates.push(resolve(process.env['BACKEND_REPO_PATH']));
  candidates.push(resolve(ROOT, '..', BACKEND_DIR_NAME));
  candidates.push(join(ROOT, BACKEND_DIR_NAME));

  for (const candidate of candidates) {
    if (existsSync(join(candidate, 'Modules'))) return candidate;
  }

  console.error(
    '\x1b[31merror\x1b[0m  Backend not found. Looked in:\n' +
      candidates.map((c) => `         ${c}`).join('\n') +
      '\n\n       Pass --backend <path> or set BACKEND_REPO_PATH.',
  );
  process.exit(1);
  return '';
}

/** Short commit of the backend checkout, read from .git without spawning git. */
function backendCommit(root) {
  try {
    const head = readFileSync(join(root, '.git', 'HEAD'), 'utf8').trim();
    if (!head.startsWith('ref: ')) return head.slice(0, 8);

    const ref = head.slice(5).trim();
    const direct = join(root, '.git', ref);
    if (existsSync(direct)) return readFileSync(direct, 'utf8').trim().slice(0, 8);

    const packed = join(root, '.git', 'packed-refs');
    if (existsSync(packed)) {
      for (const line of readFileSync(packed, 'utf8').split('\n')) {
        const [sha, name] = line.trim().split(' ');
        if (name === ref) return sha.slice(0, 8);
      }
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

const BACKEND = resolveBackend();
const BACKEND_COMMIT = backendCommit(BACKEND);

const MODULES_DIR = join(BACKEND, 'Modules');
const ENUM_OUT = join(ROOT, 'src', 'app', 'domain', 'enums');
const PERM_KEYS_FILE = join(ROOT, 'src', 'app', 'core', 'authorization', 'permission-keys.ts');

const BANNER = `// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit ${BACKEND_COMMIT}. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
`;

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function fail(msg) {
  console.error(`\x1b[31merror\x1b[0m  ${msg}`);
  process.exit(1);
}

function listModules() {
  return readdirSync(MODULES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

/** snake/kebab/dot -> PascalCase */
function pascal(s) {
  return s
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join('');
}

/** SCREAMING_SNAKE -> "Title Case", used as a fallback display label. */
function humanize(name) {
  return name
    .toLowerCase()
    .split('_')
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

// ---------------------------------------------------------------------------
// PHP enum parsing
// ---------------------------------------------------------------------------

const ENUM_DECL = /^\s*enum\s+([A-Za-z_]\w*)\s*:\s*(int|string)\b/m;
const ENUM_CASE = /^[ \t]*case\s+([A-Za-z_]\w*)\s*=\s*(?:'([^']*)'|"([^"]*)"|(-?\d+))\s*;/gm;

/**
 * Parses a backed PHP enum. Returns null for non-backed (pure) enums and for
 * files that do not declare an enum at all.
 */
function parseEnum(source, filePath) {
  const decl = source.match(ENUM_DECL);
  if (!decl) return null;

  const [, name, backing] = decl;

  // Scan only the enum body so a `case` inside a match() in label() cannot leak in.
  const bodyStart = source.indexOf('{', decl.index);
  if (bodyStart === -1) return null;
  const body = source.slice(bodyStart);

  const cases = [...body.matchAll(ENUM_CASE)].map(([, caseName, single, dbl, num]) => {
    const raw = single ?? dbl ?? num;
    return { name: caseName, value: backing === 'int' ? Number(raw) : raw };
  });

  if (cases.length === 0) {
    console.warn(`\x1b[33mwarn\x1b[0m   ${basename(filePath)}: backed enum with no cases — skipped`);
    return null;
  }

  return { name, backing, cases };
}

function collectEnums(modules) {
  const found = [];
  for (const mod of modules) {
    const dir = join(MODULES_DIR, mod, 'App', 'Enums');
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.php')).sort()) {
      const path = join(dir, file);
      const parsed = parseEnum(readFileSync(path, 'utf8'), path);
      if (parsed) found.push({ ...parsed, module: mod, file });
    }
  }
  return found;
}

/**
 * Resolves the exported TS symbol for each enum, prefixing cross-module
 * collisions with their module name (same rule as the Tenant generator, so a
 * file can be copied from there verbatim).
 */
function resolveSymbols(enums) {
  const byName = new Map();
  for (const e of enums) {
    if (!byName.has(e.name)) byName.set(e.name, []);
    byName.get(e.name).push(e);
  }

  const collisions = [];
  for (const e of enums) {
    if (byName.get(e.name).length > 1) {
      e.symbol = `${pascal(e.module)}${e.name}`;
      if (!collisions.includes(e.name)) collisions.push(e.name);
    } else {
      e.symbol = e.name;
    }
  }
  return collisions;
}

/** PascalCase -> kebab-case file name. */
function fileNameFor(e) {
  return e.symbol
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

function emitEnum(e) {
  const lit = (v) => (e.backing === 'int' ? String(v) : `'${String(v).replace(/'/g, "\\'")}'`);
  const S = e.symbol;

  const members = e.cases.map((c) => `  ${c.name}: ${lit(c.value)},`).join('\n');
  const labels = e.cases.map((c) => `  [${S}.${c.name}]: '${humanize(c.name)}',`).join('\n');

  return `${BANNER}// Source: Modules/${e.module}/App/Enums/${e.file}  (backed by ${e.backing})

export const ${S} = {
${members}
} as const;

export type ${S} = (typeof ${S})[keyof typeof ${S}];

export const ${S}Values: readonly ${S}[] = Object.values(${S});

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ${S}Labels: Record<${S}, string> = {
${labels}
};

export function is${S}(value: unknown): value is ${S} {
  return (${S}Values as readonly unknown[]).includes(value);
}
`;
}

// ---------------------------------------------------------------------------
// ACL permission-key parsing (vendor guard)
// ---------------------------------------------------------------------------

/** Shape A — `['key' => 'orders.show', 'name' => '…']`. The common case. */
const ACL_KEY_LITERAL = /'key'\s*=>\s*'([^']+)'/g;

/**
 * Shape B — a concatenated key inside an `array_map` over an action list.
 * Captures the literal prefix and the trailing string-array literal, then
 * expands the cross product.
 */
const ACL_KEY_ARRAY_MAP =
  /array_map\(\s*fn\s*\([^)]*\)\s*=>\s*\[[^\]]*?'key'\s*=>\s*'([^']*)'\s*\.\s*\$\w+[^\]]*\]\s*,\s*\[([^\]]*)\]\s*,?\s*\)/g;

/**
 * Shape C — the key IS the array key, with no `'key' =>` entry at all.
 * Only applied to files with zero shape-A matches.
 */
const ACL_KEY_AS_ARRAY_KEY = /'([a-z0-9_-]+(?:\.[a-z0-9_-]+)+)'\s*=>\s*\[/g;

/** Extracts permission keys from one module's `vendor_acl.php`. */
function parseAcl(source, path) {
  const keys = [...source.matchAll(ACL_KEY_LITERAL)].map((m) => m[1]);

  const expandedPrefixes = new Set();
  for (const match of source.matchAll(ACL_KEY_ARRAY_MAP)) {
    const prefix = match[1];
    expandedPrefixes.add(prefix);
    const actions = [...match[2].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    for (const action of actions) keys.push(prefix + action);
  }

  const expanded = keys.filter((k) => !k.endsWith('.'));
  const dangling = keys.filter((k) => k.endsWith('.') && !expandedPrefixes.has(k));
  if (dangling.length) {
    fail(
      `Unexpanded concatenated permission key(s) in ${path}:\n` +
        dangling.map((k) => `         '${k}' . $var`).join('\n') +
        '\n\n       Teach parseAcl() this ACL shape before regenerating.',
    );
  }

  if (expanded.length === 0) {
    return [...source.matchAll(ACL_KEY_AS_ARRAY_KEY)].map((m) => m[1]);
  }
  return expanded;
}

function collectVendorPermissionKeys(modules) {
  const byModule = new Map();
  for (const mod of modules) {
    const path = join(MODULES_DIR, mod, 'config', 'vendor_acl.php');
    if (!existsSync(path)) continue;
    const keys = parseAcl(readFileSync(path, 'utf8'), path);
    if (keys.length) byModule.set(mod, keys);
  }
  return byModule;
}

/**
 * Frontend keys that no `vendor_acl.php` declares, on purpose. Each entry
 * carries its justification; `--check` keeps listing them as warnings so the
 * list cannot rot silently.
 */
const FE_ONLY_PERMISSION_KEYS = {
  // `Modules/Category` ships no vendor_acl.php; its vendor routes are gated by
  // `auth:vendor-api` only. The key is carried so ENTITY_DESTINATIONS stays
  // `satisfies`-checked uniformly — see permission-keys.ts' tail comment.
  'categories.show': 'typing-only catalog reference key (module ships no vendor_acl.php)',
};

/** Every quoted `x.y[.z]` literal in the hand-curated catalogue file. */
function collectFePermissionKeys() {
  const source = readFileSync(PERM_KEYS_FILE, 'utf8');
  return new Set([...source.matchAll(/'([a-z0-9_-]+(?:\.[a-z0-9_-]+)+)'/g)].map((m) => m[1]));
}

function checkPermissionKeys(modules) {
  const byModule = collectVendorPermissionKeys(modules);
  if (byModule.size === 0) fail('No vendor_acl.php files found in the backend.');

  const backendKeys = new Map(); // key -> module
  for (const [mod, keys] of byModule) {
    for (const key of keys) {
      if (!backendKeys.has(key)) backendKeys.set(key, mod);
    }
  }

  const feKeys = collectFePermissionKeys();

  const missingInFe = [...backendKeys.keys()].filter((k) => !feKeys.has(k)).sort();
  if (missingInFe.length) {
    console.error(
      `\x1b[31mdrift\x1b[0m  ${missingInFe.length} vendor_acl.php key(s) missing from permission-keys.ts:\n` +
        missingInFe
          .map((k) => `         ${k}  (Modules/${backendKeys.get(k)}/config/vendor_acl.php)`)
          .join('\n') +
        '\n\n       Add each key to the matching catalogue block in permission-keys.ts\n' +
        '       (with its provenance comment), then wire gating if the surface needs it.',
    );
    process.exit(1);
  }

  const feOnly = [...feKeys].filter(
    (k) => !backendKeys.has(k) && !(k in FE_ONLY_PERMISSION_KEYS),
  );
  for (const key of [...feOnly].sort()) {
    console.warn(
      `\x1b[33mwarn\x1b[0m   permission-keys.ts carries '${key}' but no vendor_acl.php declares it\n` +
        `         — document it in FE_ONLY_PERMISSION_KEYS in this script if it is deliberate.`,
    );
  }

  return { backendCount: backendKeys.size, moduleCount: byModule.size, feOnly };
}

// ---------------------------------------------------------------------------
// write / check
// ---------------------------------------------------------------------------

const pending = [];
const stage = (path, contents) => pending.push({ path, contents });
const rel = (p) => p.replace(ROOT + '\\', '').replace(ROOT + '/', '');

// Keep the revision that produced each file until its contents actually change.
// An unrelated backend commit must not invalidate every generated enum.
function comparableSource(path) {
  return readFileSync(path, 'utf8').replace(
    /^(\/\/ Source: Laravel backend \(Modules\/\*\*\) at commit )[a-f0-9]{8}(?=\. Regenerate with:$)/m,
    (_, prefix) => prefix + BACKEND_COMMIT,
  );
}

function flush() {
  const drifted = pending.filter(
    ({ path, contents }) => !existsSync(path) || comparableSource(path) !== contents,
  );

  if (CHECK) {
    if (drifted.length) {
      console.error(
        `\x1b[31mdrift\x1b[0m  ${drifted.length} generated file(s) are out of date:\n` +
          drifted.map((d) => `         ${rel(d.path)}`).join('\n') +
          `\n\n       Run: bun run gen:types`,
      );
      process.exit(1);
    }
    console.log(`\x1b[32mok\x1b[0m     ${pending.length} generated enum files match the backend.`);
    return;
  }

  for (const { path, contents } of drifted) {
    writeFileSync(path, contents, 'utf8');
  }
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

const modules = listModules();

const enums = collectEnums(modules);
if (enums.length === 0) fail(`No backed enums found under ${MODULES_DIR}.`);

const collisions = resolveSymbols(enums);

// Only regenerate enum files that already exist in the vendor tree — see the
// header note. Files with no backend counterpart are reported, never deleted.
const existing = new Set(readdirSync(ENUM_OUT).filter((f) => f.endsWith('.ts')));
const byFileName = new Map(enums.map((e) => [fileNameFor(e), e]));
const adopted = [];
for (const name of [...existing].sort()) {
  const e = byFileName.get(name.replace(/\.ts$/, ''));
  if (e) {
    stage(join(ENUM_OUT, name), emitEnum(e));
    adopted.push(name);
  } else {
    console.warn(
      `\x1b[33mwarn\x1b[0m   src/app/domain/enums/${name} has no matching backend enum — left untouched.\n` +
        `         If it is a clone leftover, verify references and delete it.`,
    );
  }
}
if (adopted.length === 0) fail('No existing enum file matched a backend enum.');

const perm = checkPermissionKeys(modules);

flush();

if (!CHECK) {
  const intCount = adopted.filter((n) => {
    const e = byFileName.get(n.replace(/\.ts$/, ''));
    return e?.backing === 'int';
  }).length;
  const strCount = adopted.length - intCount;

  console.log(`\x1b[32mgenerated\x1b[0m`);
  console.log(`  backend      ${BACKEND} @ ${BACKEND_COMMIT}`);
  console.log(`  enums        ${adopted.length} regenerated in place  (${intCount} int-backed, ${strCount} string-backed)`);
  console.log(`  permissions  ${perm.backendCount} vendor_acl keys across ${perm.moduleCount} modules checked against permission-keys.ts`);
  if (collisions.length) {
    console.log(`  collisions   ${collisions.join(', ')} — emitted with module prefixes`);
  }
}
