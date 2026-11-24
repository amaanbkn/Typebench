import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadEnvFile } from './load-env.js';

const existingKey = 'TYPEBENCH_ENV_LOADER_EXISTING_TEST';
const newKey = 'TYPEBENCH_ENV_LOADER_NEW_TEST';
const previousValues = new Map([
  [existingKey, process.env[existingKey]],
  [newKey, process.env[newKey]],
]);
const tempDir = await mkdtemp(path.join(os.tmpdir(), 'typebench-env-test-'));

try {
  const envFile = path.join(tempDir, '.env');
  process.env[existingKey] = 'from-shell';
  delete process.env[newKey];
  await writeFile(envFile, `${existingKey}=from-file\n${newKey}=loaded\n`, 'utf8');

  loadEnvFile(envFile);
  assert.equal(process.env[existingKey], 'from-shell');
  assert.equal(process.env[newKey], 'loaded');
  loadEnvFile(path.join(tempDir, 'missing.env'));
  console.log('Environment loader tests passed.');
} finally {
  for (const [key, value] of previousValues) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await rm(tempDir, { recursive: true, force: true });
}
