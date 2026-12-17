import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(here).filter((name) => /^_test_.*\.mjs$/.test(name)).sort();
if (files.length === 0) {
  console.error('No test files found.');
  process.exit(1);
}

let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, [file], {
    cwd: here,
    encoding: 'utf8',
    timeout: 120000,
  });
  if (result.status === 0) {
    console.log(`PASS ${file}`);
  } else {
    failed += 1;
    console.error(`FAIL ${file} (status ${result.status}${result.signal ? `, ${result.signal}` : ''})`);
    if (result.stdout) console.error(result.stdout.trim());
    if (result.stderr) console.error(result.stderr.trim());
  }
}
console.log(`${files.length - failed}/${files.length} passed`);
process.exit(failed ? 1 : 0);
