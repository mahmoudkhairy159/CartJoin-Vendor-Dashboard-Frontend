import { afterEach, beforeEach, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let root;
let output;
let source;
let manifest;

function generate(...flags) {
  return spawnSync(
    process.execPath,
    ['scripts/generate-backend-types.mjs', '--backend', 'backend', ...flags],
    {
      cwd: root,
      encoding: 'utf8',
    },
  );
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vendor-enums-'));
  output = join(root, 'src/app/domain/enums');
  source = join(root, 'backend/Modules/Sample/App/Enums');
  manifest = join(root, 'scripts/vendor-enums.json');
  for (const path of ['scripts', 'backend/Modules/Sample/config', 'src/app/core/authorization']) {
    mkdirSync(join(root, path), { recursive: true });
  }
  mkdirSync(source, { recursive: true });
  mkdirSync(output, { recursive: true });
  copyFileSync(
    new URL('./generate-backend-types.mjs', import.meta.url),
    join(root, 'scripts/generate-backend-types.mjs'),
  );
  writeFileSync(manifest, JSON.stringify(['Sample/Mode.php', 'Sample/Stage.php']));
  for (const name of ['Mode', 'Stage', 'Unused']) {
    writeFileSync(
      join(source, name + '.php'),
      '<?php\nenum ' + name + ': int {\n  case ACTIVE = 1;\n}\n',
    );
  }
  writeFileSync(
    join(root, 'backend/Modules/Sample/config/vendor_acl.php'),
    "<?php return [['key' => 'sample.show']];",
  );
  writeFileSync(
    join(root, 'src/app/core/authorization/permission-keys.ts'),
    "export const view = 'sample.show';",
  );
  writeFileSync(join(output, 'mode.ts'), '');
  writeFileSync(join(output, 'stage.ts'), '');
  expect(generate().status).toBe(0);
  expect(generate('--check').status).toBe(0);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

test('a missing generated file fails the read-only check and can be restored from the manifest', () => {
  const file = join(output, 'mode.ts');
  rmSync(file);
  const check = generate('--check');
  expect(check.status).toBe(1);
  expect(check.stderr).toContain('mode.ts');
  expect(existsSync(file)).toBe(false);
  expect(generate().status).toBe(0);
  expect(generate('--check').status).toBe(0);
  expect(existsSync(file)).toBe(true);
});

test.each(['unexpected.ts', 'unused.ts'])(
  'extra output %s is rejected without deleting or adopting it',
  (name) => {
    const file = join(output, name);
    writeFileSync(file, '// unrelated file');
    for (const flags of [[], ['--check']]) {
      const result = generate(...flags);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(name);
      expect(existsSync(file)).toBe(true);
    }
  },
);

test('a missing backend source fails even when other contracts match', () => {
  rmSync(join(source, 'Mode.php'));
  const check = generate('--check');
  expect(check.status).toBe(1);
  expect(check.stderr).toContain('Sample/Mode.php');
});

test('duplicate manifest entries cannot silently replace a contract', () => {
  writeFileSync(
    manifest,
    JSON.stringify(['Sample/Mode.php', 'Sample/Stage.php', 'Sample/Stage.php']),
  );
  const check = generate('--check');
  expect(check.status).toBe(1);
  expect(check.stderr).toContain('stage.ts');
});

test('checking does not write over a changed generated contract', () => {
  const file = join(output, 'mode.ts');
  writeFileSync(file, '// edited locally');
  expect(generate('--check').status).toBe(1);
  expect(readFileSync(file, 'utf8')).toBe('// edited locally');
  expect(generate().status).toBe(0);
  expect(generate('--check').status).toBe(0);
});
